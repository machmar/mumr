// loco.js: the loco and the balls as an engine Body (token sim, packet 1), with pretend headsets on the pretend server. Every page runs
// its own Sim all the time; the holder's state goes to the others (rewritten from Project2 test/mr_share.test.js and mr_replica.test.js).
const test = require('node:test');
const assert = require('node:assert');
const M = require('../../engine/client/index.js');
const { Hub } = require('../../engine/test/hubfake.js');
const N = require('./mr/index.js');
const L = require('./loco.js');

L.register();
const FA = { x: 0, y: 0, yaw: 0, z: 0 }, FB = { x: 1, y: 0.5, yaw: 40 * Math.PI / 180, z: 0 }, FC = { x: -0.5, y: 1, yaw: -1, z: 0 };
const finger = (x, y, z) => ({ id: 'right', points: [{ name: 'index', x, y, z }] });

function page(hub, name, frame) {
  const S = new M.session.Session(hub.link(name), { game: {}, player: {}, actions: [], press: () => null });
  const space = new M.align.Space(frame, 0), sim = new N.mr.Sim(), replica = new N.mr.replica.Replica(sim);
  const p = { S, space, sim, replica, hands: [], t: 0 };
  p.body = new M.body.Body(S, { token: 'sim', type: 'sim', adapter: L.adapter(sim, replica, space) });
  S.link.onBin = (b) => p.body.receive(M.wire.decode(b), p.t);
  return p;
}
function world(names = ['A', 'B']) {
  const hub = new Hub({ bodies: ['sim', 'holo'], owned: { 1: 'sim', 3: 'holo' } }), frames = { A: FA, B: FB, C: FC };
  const pages = names.map((n) => page(hub, n, frames[n]));
  hub.flush();
  for (const p of pages) p.S.setLined({ dist: 3 });
  hub.flush();
  const w = { hub, pages, t: 0 };
  w.step = (n = 1) => {
    for (let i = 0; i < n; i++) {
      w.t += 1000 / 60;
      for (const p of w.pages) { p.t = w.t; p.body.frame(w.t, p.hands); }
      hub.flush();
      for (const p of w.pages) { p.sim.advance(1 / 60, p.hands); p.body.send(w.t); }
      hub.flush();
    }
  };
  return w;
}
const common = (p) => p.space.toCommon([p.sim.plant.x, p.sim.plant.y]);
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

test('a hand that reaches takes the token', () => {
  const w = world(), [a, b] = w.pages;
  w.step(5);
  assert.strictEqual(a.body.mine, true, 'the first page in holds it');
  const at = b.space.fromCommon(common(a));
  b.hands = [finger(at[0], at[1], 0.05)];
  w.step(5);
  assert.strictEqual(b.body.mine, true, 'B reached for the loco and holds it now');
  assert.strictEqual(a.body.mine, false);
});

test('the other page\'s loco follows the holder\'s within 2 mm after 60 frames', () => {
  const w = world(), [a, b] = w.pages;
  w.step(2);
  b.body.ask('place', { x: 0.7, y: 0.3, th: 0.5 }); w.hub.flush();
  w.step(60);
  assert.ok(dist(common(a), [0.7, 0.3]) < 0.01, `A placed it: ${common(a)}`);
  assert.ok(dist(common(a), common(b)) < 0.002, `B has it where A has it: ${common(a)} ${common(b)}`);
});

test('joiner takes the holder\'s keyframe', () => {
  const w = world(), [a] = w.pages;
  a.body.ask('place', { x: -0.4, y: 0.6, th: 1 });
  w.step(200);
  const c = page(w.hub, 'C', FC); c.t = w.t;
  w.hub.flush(); c.S.setLined({ dist: 3 }); w.hub.flush(); w.hub.flush();
  assert.ok(dist(common(a), common(c)) < 1e-4, `C's loco is A's: ${common(a)} ${common(c)}`);
  const ha = N.mr.capture.snapshot(a.sim), hc = N.mr.capture.snapshot(c.sim);
  assert.ok(ha.h.length > 0 && ha.h.length === hc.h.length && ha.h.every((v, i) => Math.abs(v - hc.h[i]) < 1e-6), 'the network\'s hidden state came too');
});

test('a keyframe that comes before the line-up is taken once this page is lined up', () => {
  const w = world(), [a] = w.pages;
  a.body.ask('place', { x: -0.4, y: 0.6, th: 1 });
  w.step(30);
  const c = page(w.hub, 'C', null); c.t = w.t;
  w.hub.flush(); w.hub.flush();                           // (C has the keyframe, but no frame yet)
  c.space.set(FC, 0); c.S.setLined({ dist: 3 }); w.hub.flush();
  c.body.frame(w.t, []);                                  // (one frame of C's: what came early is put in its place)
  assert.ok(dist(common(a), common(c)) < 1e-4, `C's loco is A's: ${common(a)} ${common(c)}`);
});

test('holder leaves: the other carries on from the last packet', () => {
  const w = world(), [a, b] = w.pages;
  a.body.ask('place', { x: 0.9, y: -0.2, th: 0 });
  w.step(60);
  const last = common(a);
  w.hub.leave(a.S.me); w.pages = [b]; w.hub.flush();
  assert.strictEqual(b.body.mine, true, 'the server gave B the token');
  w.step(10);
  assert.ok(dist(common(b), last) < 0.005, `B carried on from where A left it: ${common(b)} vs ${last}`);
  assert.ok(dist(common(b), [0, 0]) > 0.5, 'not back at the origin');
});

test('a ball dropped by B appears for A', () => {
  const w = world(), [a, b] = w.pages;
  w.step(2);
  b.body.ask('ball', { x: 0.5, y: -0.3, z: 0.4 }); w.hub.flush();
  w.step(30);
  assert.strictEqual(a.sim.things.balls.length, 1);
  assert.strictEqual(b.sim.things.balls.length, 1, 'and B has it from A\'s packets');
  b.body.ask('clearBalls', {}); w.hub.flush(); w.step(5);
  assert.strictEqual(a.sim.things.balls.length, 0);
  assert.strictEqual(b.sim.things.balls.length, 0);
});

test('alone, not lined up, a request is done here at once', () => {
  const hub = new Hub({ bodies: ['sim'], owned: { 1: 'sim' } }), a = page(hub, 'A', null);
  a.body.ask('place', { x: 0.3, y: 0.1, th: 0 });
  assert.ok(Math.abs(a.sim.plant.x - 0.3) < 1e-9 && Math.abs(a.sim.plant.y - 0.1) < 1e-9);
});
