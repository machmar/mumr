// Props (engine/client/props.js): shared things to pick up, in the common frame. Ported from the cube's tests (2026-10-23..26) and the lab's.
const test = require('node:test');
const assert = require('node:assert');
const M = require('../client/index.js');
const C = require('../../apps/cube/cube.js');
const { Hub } = require('./hubfake.js');

const H = C.HALF, pt = (name, x, y, z) => ({ name, x, y, z });
const finger = (id, x, y, z) => ({ id, points: [pt('index', x, y, z)] });
const cube = () => { const P = new M.props.Props(C.PROPS); P.place(0, [0.5, 0]); return P; };
const handAt = (id, x, y, z, yaw, pinch) => {                      // a hand with 25 joints turned `yaw`, thumb and index at (x, y, z)
  const f = [Math.cos(yaw), Math.sin(yaw), 0], s = [-Math.sin(yaw), Math.cos(yaw), 0], j = Array.from({ length: 25 }, () => [x, y, z]);
  const at = (a, b) => [x + f[0] * a + s[0] * b, y + f[1] * a + s[1] * b, z];
  j[0] = at(-0.08, 0); j[6] = at(0, 0.04); j[11] = at(0.01, 0); j[21] = at(0, -0.04); j[9] = at(0.08, 0.03); j[14] = at(0.09, 0);
  return { id, pinch, joints: j, points: [pt('thumb', x - 0.005, y, z), pt('index', x + 0.005, y, z)] };
};

test('a fingertip that moves into a prop pushes it along, and it slides to a stop', () => {
  const P = cube(); let t = 0;
  for (let k = 0; k < 30; k++) { t += 1 / 60; P.step(1 / 60, t, [finger('right', 0.40 + k * 0.004, 0, 0.05)]); }
  assert.ok(P.drawn(0).x > 0.52, `moved: ${P.drawn(0).x}`);
  for (let k = 0; k < 300; k++) { t += 1 / 60; P.step(1 / 60, t, []); }
  assert.strictEqual(P.moving(), false);
});

test('only a pinch that starts at a prop holds it; it goes up with the hand, falls when the fingers part; a foot does not push it', () => {
  const P = cube(); P.place(0, [0, 0]);
  const hand = (x, z, pinch) => ({ id: 'left', pinch, points: [pt('thumb', x - 0.005, 0, z), pt('index', x + 0.005, 0, z)] });
  let t = 0;
  P.step(0.016, t += 0.016, [hand(H + 0.01, H, false)]);
  P.step(0.016, t += 0.016, [hand(H + 0.01, H, true)]);
  assert.deepStrictEqual(P.events.map((e) => [e.kind, e.id, e.by]), [['grab', 'cube', 'left']]);
  for (let k = 1; k <= 20; k++) P.step(0.016, t += 0.016, [hand(H + 0.01, H + k * 0.01, true)]);
  for (let k = 0; k < 30; k++) P.step(0.016, t += 0.016, [hand(H + 0.01, H + 0.2, true)]);
  assert.ok(Math.abs(P.drawn(0).z - (H + 0.2)) < 2e-3, `lifted 20 cm: ${P.drawn(0).z}`);
  P.step(0.016, t += 0.016, [hand(H + 0.01, H + 0.2, false)]);
  assert.strictEqual(P.events[0].kind, 'throw');
  for (let k = 0; k < 200; k++) P.step(0.016, t += 0.016, []);
  assert.ok(Math.abs(P.drawn(0).z - H) < 3e-3, 'on the floor again');
  P.step(0.016, t += 0.016, [hand(0.3, H, true)]); P.step(0.016, t += 0.016, [hand(H + 0.01, H, true)]);
  assert.ok(!P.drawn(0).held, 'the pinch has to start at it');
  P.place(0, [0, 0]);
  P.step(0.016, t += 0.016, [{ id: 'leg', foot: true, points: [pt('ankle', 0.05, 0, 0.05)] }]);
  assert.ok(Math.abs(P.drawn(0).x) < 1e-3, 'a leg does not push it');
});

test('a pinch holds it at the angle of the hand, and parting the fingers throws it with the hand\'s speed', () => {
  const P = cube(); P.place(0, [0, 0]); let t = 0;
  P.step(0.016, t += 0.016, [handAt('left', H + 0.01, 0, H, 0, false)]);
  P.step(0.016, t += 0.016, [handAt('left', H + 0.01, 0, H, 0, true)]);
  for (let k = 1; k <= 60; k++) { const a = (k / 60) * (Math.PI / 2); P.step(0.016, t += 0.016, [handAt('left', H + 0.01 + k * 0.01, 0, H + k * 0.0075, a, true)]); }
  assert.ok(Math.abs(P.drawn(0).yaw - Math.PI / 2) < 0.2, `turned with the hand: ${P.drawn(0).yaw}`);
  P.step(0.016, t += 0.016, [handAt('left', H + 0.01 + 0.61, 0, 0.5, Math.PI / 2, false)]);
  assert.ok(P.list[0].body.v[0] > 0.4, `thrown: ${P.list[0].body.v[0]}`);
});

test('a controller\'s trigger picks it up and it turns with the controller', () => {
  const P = cube(); P.place(0, [0, 0]); let t = 0;
  const sp = new M.align.Space({ x: 0, y: 0, yaw: 0, z: 0 }, 0), turn = (a) => [0, Math.sin(a / 2), 0, Math.cos(a / 2)];      // (about XR's Y: the vertical)
  const ctl = (x, z, a, trig) => M.hands.controller('right', [x, z, 0], sp, { pinch: trig, pad: { t: trig ? 1 : 0, s: 0, x: 0, y: 0, b: 16 } }, [x, z, 0.06], turn(a));      // (the grip 6 cm behind the tip: it faces XR -Z, the floor plan's +y)
  P.step(0.016, t += 0.016, [ctl(H + 0.01, H, 0, false)]);
  P.step(0.016, t += 0.016, [ctl(H + 0.01, H, 0, true)]);
  assert.strictEqual(P.events[0] && P.events[0].kind, 'grab');
  for (let k = 1; k <= 60; k++) P.step(0.016, t += 0.016, [ctl(H + 0.01, H + k * 0.005, (k / 60) * (Math.PI / 2), true)]);
  assert.ok(Math.abs(Math.abs(P.drawn(0).yaw) - Math.PI / 2) < 0.25 && P.drawn(0).z > 0.25, `turned ${P.drawn(0).yaw}, up ${P.drawn(0).z}`);
});

test('dropped from 1 m it bounces, tumbles and comes to rest on a face', () => {
  const P = cube(); P.place(0, [0.5, 0, 1.06]);
  let t = 0, apex = 0, bounced = false;
  for (let k = 0; k < 60 * 6; k++) { t += 1 / 60; P.step(1 / 60, t, []); const b = P.list[0].body; if (b.v[2] > 0.5) bounced = true; if (bounced) apex = Math.max(apex, b.p[2]); }
  assert.ok(bounced && apex > 0.12, `bounced to ${apex}`);
  assert.ok(Math.abs(P.drawn(0).z - H) < 0.003 && !P.moving());
});

test('two headsets: B pushes it, takes the token by touching, A sees it where B has it; a place request goes to the holder', () => {
  const hub = new Hub({ bodies: ['cube'], owned: { 16: 'cube' } });
  const mk = (name, frame) => {
    const S = new M.session.Session(hub.link(name), C.session), sp = new M.align.Space(frame, 0), P = new M.props.Props(C.PROPS);
    const toC = (own) => own.map((s) => Object.assign({}, s, { points: s.points.map((p) => { const c = sp.toCommon([p.x, p.y, p.z]); return pt(p.name, c[0], c[1], c[2]); }) }));
    const body = new M.body.Body(S, { token: 'cube', type: 'cube', adapter: P.adapter(null, toC) });
    S.link.onBin = (b) => body.receive(M.wire.decode(b), 0);
    return { S, sp, P, body, toC };
  };
  const a = mk('A', { x: 0, y: 0, yaw: 0, z: 0 }), b = mk('B', { x: 2, y: 1, yaw: 1.2, z: 0.02 });
  hub.flush(); a.S.setLined({ dist: 3 }); b.S.setLined({ dist: 3 }); hub.flush();
  let t = 0;
  for (let k = 0; k < 40; k++) {
    t += 1 / 60;
    const tip = b.sp.fromCommon([0.36 + k * 0.004, 0, 0.05]), own = [finger('right', tip[0], tip[1], tip[2])];
    b.body.frame(t * 1000, own); hub.flush();
    b.P.step(1 / 60, t, b.toC(own)); b.body.send(t * 1000); hub.flush();
    a.P.step(1 / 60, t, []);
  }
  assert.strictEqual(b.body.mine, true);
  assert.ok(b.P.drawn(0).x > 0.52 && Math.hypot(a.P.drawn(0).x - b.P.drawn(0).x, a.P.drawn(0).y - b.P.drawn(0).y) < 0.02, `${a.P.drawn(0).x} ${b.P.drawn(0).x}`);
  a.S.press(null, 'colour'); hub.flush();
  assert.strictEqual(b.S.doc.game.colour, 1, 'the settings table works for everybody');
  a.body.ask('place', { id: 'cube', at: [-1, -1] }); hub.flush();
  assert.ok(Math.hypot(b.P.drawn(0).x + 1, b.P.drawn(0).y + 1) < 1e-6);
});

test('the packet carries only what moves (and what rested a while), a watcher reads it, a reset lays out again', () => {
  const P = new M.props.Props({ name: 'testpile', type: 200, items: (a) => Array.from({ length: a.n || 3 }, (_, i) => ({ id: `b${i}`, size: 0.1, at: [i * 0.3, 0, 0.05] })) });
  const ad = P.adapter();
  for (const p of P.list) p.body.asleep = true;
  const first = ad.pack();
  assert.strictEqual(first.length, 1 + 3 * 15, 'all three the first time');
  assert.strictEqual(ad.pack().length, 1, 'then nothing while they rest');
  P.list[1].body.v = [1, 0, 0]; P.list[1].body.asleep = false;
  const s = ad.pack();
  assert.deepStrictEqual([s.length, s[1]], [16, 1]);
  const back = M.wire.decode(M.wire.encode('testpile', first, 1)).data, u = M.props.unpack(back);
  assert.deepStrictEqual(u.map((q) => q.i), [0, 1, 2]); assert.ok(Math.abs(u[2].x - 0.6) < 1e-6);
  assert.ok(Math.abs(M.wire.spec('testpile').blend(first, first.map((v, i) => (i === 2 ? v + 1 : v)), 0.25)[2] - 0.25) < 1e-6, 'the watcher glides');
  P.request('reset', { n: 5 });
  assert.strictEqual(P.length, 5);
});
