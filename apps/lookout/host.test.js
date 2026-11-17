// The whole host with pretend headsets on the pretend server: the host runs the core and sends the flock; two pages (lined up differently) and a PC view
// get the same flock in the common frame, the Document things the host keeps, and a newcomer has them at once.
const { test } = require('node:test');
const assert = require('node:assert');
const M = require('../../engine/client/index.js');
const { Hub } = require('../../engine/test/hubfake.js');
const D = require('./doc.js');
const N = require('./net.js');
const Fl = require('./flight.js');
const HOST = require('./host.js');

const OPTS = HOST.session;
function player(hub, name, frame) {
  const sess = new M.session.Session(hub.link(name), OPTS), stream = new N.Stream(), sp = new M.align.Space(frame, 0);
  const body = new M.body.Body(sess, { token: 'flock', type: 'flock', policy: 'host', slowEvery: 0, adapter: N.pageAdapter(stream) });
  sess.link.onBin = (b) => { const p = M.wire.decode(b); if (p && p.name === 'flock') body.receive(p, performance.now()); };
  sess.setLined({ dist: 3 });
  return { sess, stream, body, sp };
}
async function host(hub) {
  const sess = new M.session.Session(hub.link('host', 'host'), HOST.session), space = new M.align.Space({ x: 0, y: 0, yaw: 0, z: 0 }, 0);
  sess.setLined({ dist: 0, how: 'host' });
  const presence = new M.presence.Presence(sess, space), logs = [];
  const w = await HOST.setup({ M, session: sess, space, presence, room: null, life: (x) => logs.push(x) });
  sess.link.onBin = (b) => { const p = M.wire.decode(b); if (p && p.name === 'presence') presence.receive(p, performance.now()); else w.bodies[0].receive(p, performance.now()); };
  return { sess, w, logs };
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function run(h, hub, ms) {
  const t0 = performance.now();
  while (performance.now() - t0 < ms) { const now = performance.now(); h.w.bodies[0].frame(now, []); h.w.step(0.011, now / 1000, []); h.w.bodies[0].send(now); hub.flush(); await sleep(11); }
}

test('the host sends the flock; two pages lined up differently and a PC view get the same birds in the common frame', async () => {
  Object.assign(process.env, { LOOKOUT_SPEED: '30', LOOKOUT_FF: '20', LOOKOUT_PERCHES: '3', LOOKOUT_SEED: '7' });
  const hub = new Hub({ bodies: ['flock'], owned: { 40: 'props', 41: 'flock' } });
  const h = await host(hub); hub.flush(); h.sess.notify('first'); hub.flush();
  const a = player(hub, 'A', { x: 0, y: 0, yaw: 0, z: 0 }), b = player(hub, 'B', { x: 1, y: 0.5, yaw: 0.7, z: 0 });
  hub.flush();
  const feed = new M.worldfeed.WorldFeed({ link: hub.link('view', 'viewer'), session: OPTS }); hub.flush();
  await run(h, hub, 1500);
  assert.strictEqual(a.sess.holder('flock'), 15, 'the host holds the flock');
  assert.ok(a.stream.count >= 3 && b.stream.count >= 3, `packets arrived (birds sitting still: two a second) (${a.stream.count}, ${b.stream.count})`);
  // the Document things the host keeps
  for (const p of [a, b]) {
    assert.deepStrictEqual(p.sess.doc.feeder, D.DEFAULT_FEEDER); assert.ok(p.sess.doc.branch, 'a branch'); assert.ok(p.sess.doc.clock && p.sess.doc.clock.speed === 30, 'the clock');
    assert.ok(p.sess.doc.asnap && p.sess.doc.asnap.live, 'the app snapshot'); assert.ok(p.sess.doc.wstate && p.sess.doc.wstate.seed > 0, 'what is so at the feeder');
  }
  assert.deepStrictEqual(a.sess.doc.branch, Fl.defaultBranch(D.DEFAULT_FEEDER), 'the branch is behind-left of the feeder');
  assert.ok(feed.session.doc.asnap, 'the PC view has them too');
  // the same newest flock on both pages and on the PC view (the common frame is the same for everybody)
  assert.strictEqual(JSON.stringify(a.stream.newest()), JSON.stringify(b.stream.newest()));
  const v = feed.sample('flock', null);
  assert.ok(v && v.data.birds.length > 0, 'the PC view has birds');
  assert.strictEqual(v.data.seq, a.stream.newest().seq);
  // birds on perches are at the perches, mapped through F (the feeder is at the origin facing +x): the perch rail is at x = +0.14 m in front of the house centre
  const perched = a.stream.newest().birds.filter((x) => x.state === N.STATE.perch || x.state === N.STATE.peck);
  assert.ok(perched.length >= 1, 'birds are on the perches');
  for (const x of perched) { assert.ok(x.x > 0.03 && x.x < 0.25, `in front of the house (x ${x.x})`); assert.ok(Math.abs(x.y) < 0.12, `along the perch rail (y ${x.y})`); assert.ok(x.z > 1.3 && x.z < 1.6, `at the perch height (z ${x.z})`); assert.ok(x.perch >= 0 && x.perch < 4); }
  // a newcomer has the document at once
  const c = player(hub, 'C', { x: 0, y: 0, yaw: 0, z: 0 }); hub.flush();
  assert.ok(c.sess.doc.clock && c.sess.doc.asnap && c.sess.doc.feeder, 'a newcomer has the things');
  assert.ok(h.logs.some((l) => /garden for the feeder/.test(l)), 'the host logged its garden');
});

test('moving the feeder in the Document moves the host\'s garden: the birds then wait at the branch where it stands now', async () => {
  Object.assign(process.env, { LOOKOUT_SPEED: '30', LOOKOUT_FF: '5', LOOKOUT_PERCHES: '0', LOOKOUT_SEED: '9' });
  const hub = new Hub({ bodies: ['flock'], owned: { 40: 'props', 41: 'flock' } });
  const h = await host(hub); hub.flush(); h.sess.notify('first'); hub.flush();
  const a = player(hub, 'A', { x: 0, y: 0, yaw: 0, z: 0 }); hub.flush();
  await run(h, hub, 200);
  a.sess.emit({ k: 'feeder', x: 4, y: 2, yaw: 1 }); a.sess.emit({ k: 'branch', x: 3, y: -1, yaw: 1 }); hub.flush();
  await run(h, hub, 300);
  assert.ok(h.logs.some((l) => /feeder at \(4\.00, 2\.00\) turned 57 deg, branch at \(3\.00, -1\.00\)/.test(l)), `the garden followed: ${h.logs.filter((l) => /garden/.test(l)).join(' | ')}`);
  const L = require('./core/index.js');
  const F = Fl.makeF({ x: 4, y: 2, yaw: 1 }), tip = F.toCommon(L.GARDEN.TREE.branches[0]);
  assert.ok(Math.hypot(tip[0] - 3, tip[1] + 1) < 0.5, `a tip of the tree is over the branch (${tip.map((v) => v.toFixed(2))})`);
});

test('the console and the phone through the host: speed, jump, a fault, a phone command and its status, the defaults of the document', async () => {
  Object.assign(process.env, { LOOKOUT_SPEED: '1', LOOKOUT_FF: '5', LOOKOUT_PERCHES: '0', LOOKOUT_SEED: '5' });
  const hub = new Hub({ bodies: ['flock'], owned: { 40: 'props', 41: 'flock' } });
  const h = await host(hub); hub.flush(); h.sess.notify('first'); hub.flush();
  const a = player(hub, 'A', { x: 0, y: 0, yaw: 0, z: 0 }), b = player(hub, 'B', { x: 1, y: 0.5, yaw: 0.7, z: 0 }); hub.flush();
  await run(h, hub, 1300);
  for (const p of [a, b]) { assert.ok(p.sess.doc.console && p.sess.doc.bigphone, 'the console and the phone have a place'); assert.strictEqual(p.sess.doc.bigphone.tab, 'live'); }
  const c0 = a.sess.doc.console;
  assert.ok(Math.hypot(c0.x - 0.72, c0.y + 0.62) < 1e-9, 'the console floats in front of the feeder, to its left');
  assert.ok(Math.hypot(a.sess.doc.bigphone.x - (c0.x + 0.62 * Math.sin(c0.yaw)), a.sess.doc.bigphone.y - (c0.y - 0.62 * Math.cos(c0.yaw))) < 1e-9, 'the phone stands to the right of the console');
  a.body.ask('speed', { i: 3 }); hub.flush(); await run(h, hub, 300);
  assert.strictEqual(b.sess.doc.clock.speed, 60, 'a press on one page is the clock on the other');
  a.body.ask('speed', { i: 1 }); hub.flush(); await run(h, hub, 200);
  const t0 = b.sess.doc.clock.t; a.body.ask('jump', { v: '0900' }); hub.flush(); await run(h, hub, 500);
  assert.ok(b.sess.doc.clock.t > t0 || b.sess.doc.clock.ff, 'the jump runs');
  for (let i = 0; i < 200 && b.sess.doc.clock.ff; i++) await run(h, hub, 100);
  assert.ok(!b.sess.doc.clock.ff, 'and ends'); assert.ok(Math.abs(((b.sess.doc.clock.t % 86400) / 3600) - 9) < 0.5, `at 09:00 (${((b.sess.doc.clock.t % 86400) / 3600).toFixed(2)} h)`);
  a.body.ask('fault', { id: 'v12' }); hub.flush(); await run(h, hub, 1300);
  assert.strictEqual(b.sess.doc.wstate.faults.v12, false, 'the 12 V is pulled, on both pages');
  // a phone command: sending, then confirmed, and the core has it
  a.body.ask('speed', { i: 3 }); hub.flush(); await run(h, hub, 100);
  const seen = []; b.sess.on('pstatus', (p) => seen.push(p.state));
  a.body.ask('phonecmd', { cmd: { type: 'limit80', on: true } }); hub.flush(); await run(h, hub, 2500);
  const run2 = seen.filter((x, i) => x !== seen[i - 1]); assert.deepStrictEqual(run2.slice(0, 2), ['sending', 'confirmed'], `the status goes sending, confirmed (${seen})`);
  assert.ok(b.sess.doc.wstate.limit80, 'battery care is on in the core, and the page sees it');
  assert.strictEqual(a.body.ask('phonecmd', { cmd: { type: 'format' } }) && false, false);
});
