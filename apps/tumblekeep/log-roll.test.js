// How boulders roll through the double spiral's hollow trees (referee.js on Jolt); the trees themselves: log.test.js.
const { test, before } = require('node:test');
const assert = require('node:assert');
const M = require('../../engine/client/index.js'), jolt = require('../../engine/client/physics-jolt.js'), K = require('./course.js'), W = require('./log.js'), { Referee } = require('./referee.js');
let ok = true; before(async () => { try { await jolt.load(); } catch (e) { ok = false; } });
let made = []; const roll = (name, fn) => test(name, (t) => { if (!ok) return t.skip('jolt-physics is not installed'); try { return fn(); } finally { made.forEach((r) => r.destroy()); made = []; } });
const hand = (id, slot, at) => ({ id, slot, pinch: false, points: ['thumb', 'index', 'palm'].map((name) => ({ name, x: at[0], y: at[1], z: at[2] })) });
const run = (ref, s, hands = () => []) => { for (let i = 0; i < Math.round(s * 60); i++) { ref.clock = (ref.clock || 0) + 1 / 60; ref.step(1 / 60, ref.clock * 1000, hands()); } };
function started(name, [l, w] = [1.4, 0.7], height = 1) {
  const T_ = { cx: 0, cy: 0, hx: l / 2, hy: w / 2, ang: 0, z: 0.74 }, session = { peers: new Map([[0, {}], [1, {}]]), doc: {}, emit(e) { if (e.k === 'tkstate') this.doc.tumble = e.s; } };
  const ref = new Referee({ Engine: M.physics.JoltWorld, session, room: { local: () => ({ planes: [M.room.tablePlane(T_)] }) }, life: () => {} }); made.push(ref); run(ref, 0.1);
  while (ref.rules.s.set.height !== height) assert.ok(ref.command('set', { id: 'height' })); ref.rules.random = () => Object.keys(W.TREES).indexOf(name) / 3 + 0.1; assert.ok(ref.command('map', { id: 'spiral' }));
  ref.command('page', { id: 'tables' }); assert.ok(ref.command('table', { id: M.room.tables(ref.realRoom(), K.minTable('spiral')).find((x) => x.ok).id })); run(ref, 0.1, () => [hand('p0-left', 0, [-l / 2 - 0.3, 0, 1]), hand('p1-left', 1, [l / 2 + 0.3, 0, 1])]); assert.ok(ref.command('start')); return ref;
}
const next = (ref) => { ref.breaks = []; ref.clearSide(0); ref.rules.s.gates = [100, 100]; ref.sticks[0].tilt = [0, 0]; Object.assign(ref.rules.s.boulders[0], { state: 'building', since: -1e3 }); run(ref, 0.05); };
const before_ = (ref, u, sd = 0) => { const c = ref.course, l = c.lanes[0], b = ref.boulderBody(0), at = K.locate(c, 0, K.along(l.main, l.cumMain, c.trees[0].at - 0.03)), v = u * ref.full(0); b.p = [at.x - at.dir[1] * sd, at.y + at.dir[0] * sd, at.z + 0.0155]; b.v = [at.dir[0] * v, at.dir[1] * v, at.grade * v]; b.w = [-b.v[1] / 0.015, b.v[0] / 0.015, 0]; };

for (const [name, size, height, pull] of [['short', [1.4, 0.7], 1, 0.04], ['long', [1.4, 0.7], 1, 0.1], ['sides', [1.4, 0.7], 1, 0.04], ['short', [2.4, 1], 1.5, 0.2], ['long', [1.2, 0.6], 0.5, 0.04], ['sides', [1.2, 0.6], 0.5, 0.2]]) roll(`${name}, ${size.join(' x ')} m, course height ${height}: a boulder nobody steers rolls through the tree and on to the gate`, () => {
  const ref = started(name, size, height); next(ref); ref.flick(0, pull); let inside = 0; for (let t = 0; t < 45 && !ref.breaks.length; t += 1 / 60) { const b = ref.boulderBody(0); if (b && W.inTree(ref.course, 0, b.p)) inside += 1 / 60; run(ref, 1 / 60); }
  assert.deepStrictEqual(ref.breaks.map((x) => x.why), ['gate']); assert.ok(inside > 0.2 && inside < 8, `${inside} s in the tree`);
});
for (const name of Object.keys(W.TREES)) roll(`${name}: whoever leans on the stick at the fork chooses the way; the boulder comes out where that way ends, whole and on the road`, () => {
  const ref = started(name), c = ref.course, t = c.trees[0], ax = ref.stickAxes(0);
  for (const [limb, side] of [[0, -1], [1, 1]]) for (const u of [0.2, 0.7]) {
    next(ref); ref.flick(0, 0.05); before_(ref, u); let took = null, out = false;
    for (let i = 0; i < 600 && !out; i++) {
      const b = ref.boulderBody(0), at = b && W.inTree(c, 0, b.p); assert.ok(b, `${limb}, ${u}: broke: ${ref.breaks.map((x) => x.why)}`); if (at && at.limb !== null) took = at.limb; const push = at && at.limb === null ? side : 0, d = t.left.map((v) => v * push);
      ref.sticks[0].tilt = [d[0] * ax.f[0] + d[1] * ax.f[1], d[0] * ax.r[0] + d[1] * ax.r[1]]; const P = t.limbs[limb].P, [s] = W.treeSpot(t, b.p); out = took !== null && !at && s > P[P.length - 1][0] - 0.02; run(ref, 1 / 60);
    }
    assert.strictEqual(took, limb, `${u}`); assert.ok(out, `${limb}, ${u}: never came out`); run(ref, 0.3); const at = K.locate(c, 0, ref.boulderBody(0).p); assert.ok(at.d < 0.027 && Math.abs(ref.boulderBody(0).p[2] - at.z - 0.015) < 0.008, `${limb}, ${u}: ${at.d}`);
  }
});
roll('the host draws the trees and lays them for everybody: they are in the shared state, the course is built from them, and a host that comes back has the same two', () => {
  const ref = started('sides'), s = ref.session.doc.tumble; assert.deepStrictEqual(s.trees, ['sides', 'sides']); assert.deepStrictEqual(K.courseOf(s).fixtures, ref.course.fixtures);
  const session = { peers: new Map(), doc: { tumble: JSON.parse(JSON.stringify(s)) }, emit(e) { this.doc.tumble = e.s; } }, again = new Referee({ Engine: M.physics.JoltWorld, session, room: { local: () => null }, life: () => {} }); made.push(again); again.adopt(JSON.parse(JSON.stringify(s))); assert.deepStrictEqual(again.rules.s.trees, ['sides', 'sides']);
});
