// How boulders roll through the S's valley and over its banked bends (referee.js on Jolt); the road itself: valley.test.js.
const { test, before } = require('node:test');
const assert = require('node:assert');
const M = require('../../engine/client/index.js'), jolt = require('../../engine/client/physics-jolt.js'), K = require('./course.js'), { Referee } = require('./referee.js');
const mid = (c, k, s) => { const l = c.lanes[k]; return K.along(l.main, l.cumMain, s * l.length); };

let ok = true; before(async () => { try { await jolt.load(); } catch (e) { ok = false; } });
let made = []; const roll = (name, fn) => test(name, (t) => { if (!ok) return t.skip('jolt-physics is not installed'); try { return fn(); } finally { made.forEach((r) => r.destroy()); made = []; } });
const hand = (id, slot, at) => ({ id, slot, pinch: false, points: ['thumb', 'index', 'palm'].map((name) => ({ name, x: at[0], y: at[1], z: at[2] })) });
const run = (ref, s, hands = () => []) => { for (let i = 0; i < Math.round(s * 60); i++) { ref.clock = (ref.clock || 0) + 1 / 60; ref.step(1 / 60, ref.clock * 1000, hands()); } };
function started([l, w] = [1.4, 0.7], height = 1, pull = 0.07) {
  const T_ = { cx: 0, cy: 0, hx: l / 2, hy: w / 2, ang: 0, z: 0.74 }, session = { peers: new Map([[0, {}], [1, {}]]), doc: {}, emit(e) { if (e.k === 'tkstate') this.doc.tumble = e.s; } };
  const ref = new Referee({ Engine: M.physics.JoltWorld, session, room: { local: () => ({ planes: [M.room.tablePlane(T_)] }) }, life: () => {} }); made.push(ref); run(ref, 0.1);
  assert.ok(ref.command('map', { id: 's' })); while (ref.rules.s.set.height !== height) assert.ok(ref.command('set', { id: 'height' }));
  ref.command('page', { id: 'tables' }); assert.ok(ref.command('table', { id: M.room.tables(ref.realRoom(), K.MIN_TABLE).find((x) => x.ok).id })); run(ref, 0.1, () => [hand('p0-left', 0, [-l / 2 - 0.3, 0, 1]), hand('p1-left', 1, [l / 2 + 0.3, 0, 1])]); assert.ok(ref.command('start'));
  ref.rules.s.boulders[0].since = -1e3; run(ref, 0.05); ref.flick(0, pull / 0.7); return ref;
}
const steer = (ref) => { const b = ref.boulderBody(0), c = ref.course, l = c.lanes[0], q = K.along(l.main, l.cumMain, K.locate(c, 0, b.p).at + 0.08), d = [q[0] - b.p[0], q[1] - b.p[1]], n = Math.hypot(...d) || 1, a = ref.stickAxes(0); ref.sticks[0].tilt = [(d[0] * a.f[0] + d[1] * a.f[1]) / n, (d[0] * a.r[0] + d[1] * a.r[1]) / n]; };
const putAt = (ref, s, u) => { const c = ref.course, at = K.locate(c, 0, mid(c, 0, s)), v = u * ref.full(0), b = ref.boulderBody(0); b.p = [at.x, at.y, at.z + 0.0152]; b.v = [at.dir[0] * v, at.dir[1] * v, at.grade * v]; b.w = [-b.v[1] / 0.015, b.v[0] / 0.015, 0]; ref.world.wake(b); };

for (const [size, height] of [[[1.4, 0.7], 0.5], [[1.4, 0.7], 1], [[1.4, 0.7], 1.5], [[2.4, 1.0], 1.5], [[3.0, 1.5], 0.5]]) roll(`${size.join(' x ')} m, course height ${height}: a boulder nobody steers gets to the gate from the softest flick on, and one that is steered too; neither leaves the road`, () => {
  for (const [pull, held] of [[0.02, false], [0.12, true], [0.3, false]]) {
    const ref = started(size, height, pull); let air = 0;
    for (let t = 0; t < 40 && !ref.breaks.length; t += 1 / 60) { const b = ref.boulderBody(0); if (b) { const at = K.locate(ref.course, 0, b.p); assert.ok(at.d < 0.045, `off the road at ${at.s}`); air = Math.max(air, b.p[2] - at.z - 0.015); if (held) steer(ref); } run(ref, 1 / 60); }
    assert.deepStrictEqual(ref.breaks.map((x) => x.why), ['gate'], `pull ${pull}`); assert.ok(air < 0.02, `pull ${pull}: ${(air * 1000).toFixed(0)} mm over the road`); ref.destroy(); made.pop();
  }
});
roll('in the first bend a fast boulder rides at the outer wall and a slow one at the inner', () => {
  const where = (u) => { const ref = started(); putAt(ref, 0.2, u); let y = null; for (let t = 0; t < 6 && y === null; t += 1 / 60) { run(ref, 1 / 60); const at = K.locate(ref.course, 0, ref.boulderBody(0).p); if (at.s > 0.31) y = at.sd; } return y; };
  const fast = where(1.3), slow = where(0.12); assert.ok(fast > 0.015, `fast: ${fast}`); assert.ok(slow < -0.015, `slow: ${slow}`);
});
roll('a boulder that has stopped at the bottom of the valley stays there, and its player gets it out with the stick', () => {
  const ref = started(), c = ref.course, l = c.lanes[0]; putAt(ref, c.climb[0].from / l.length, 0); run(ref, 5); assert.ok(ref.boulderBody(0), 'still whole'); const s = () => K.locate(c, 0, ref.boulderBody(0).p).at; assert.ok(Math.abs(s() - c.climb[0].from) < 0.03, `it rolled ${s() - c.climb[0].from}`);
  let t = 0; for (; t < 8 && !ref.breaks.length && s() < c.climb[0].to + 0.02; t += 1 / 60) { steer(ref); run(ref, 1 / 60); } assert.ok(t < 5, `${t} s to get out`);
});
roll('an owl beside a leaning bend knows where a boulder on it will be: so high, and to which side of the road', () => {
  for (const [s, u] of [[0.2, 1.2], [0.22, 0.3], [0.62, 0.9]]) {
    const ref = started(), c = ref.course; putAt(ref, s, u); run(ref, 1 / 60); const where = ref.owls.foresee(0, ref.boulderBody(0));
    for (const off of [-0.02, 0.02]) { const p = where(0.3, off); assert.ok(Math.abs(p[2] - K.locate(c, 0, p).z - 0.015) < 0.0025, `${s}: ${((p[2] - K.locate(c, 0, p).z - 0.015) * 1000).toFixed(1)} mm off`); }
    const y = where.side(0.4), p = where(0.4); run(ref, 0.4); const at = K.locate(c, 0, ref.boulderBody(0).p), b = ref.boulderBody(0).p; assert.ok(Math.abs(at.sd - y) < 0.02, `${s}: ${y} to the side, really ${at.sd}`); assert.ok(Math.hypot(p[0] - b[0], p[1] - b[1]) < 0.045, `${s}: ${Math.hypot(p[0] - b[0], p[1] - b[1])} from it`); ref.destroy(); made.pop();
  }
});
roll('a loose block dropped anywhere on the leaning road comes to lie on it: it does not sink in, and is not thrown off', () => {
  const ref = started(), c = ref.course, bad = [];
  for (const turned of [false, true]) for (let s = 0.14; s < 0.83; s += 0.01) {
    const p = mid(c, 0, s); ref.take({ id: 'q', at: [p[0], p[1], p[2] + 0.03], kind: 'pinch' }, [], 'loose', 1); ref.holds.clear(); const b = ref.blocks[0].body; b.p = [p[0], p[1], p[2] + 0.03]; b.v = [0, 0, 0];
    if (turned) { b.q = M.physics.quat.normalize([0.3, 0.2, 0.4, 1]); b.w = [1, 2, 0]; }
    ref.world.wake(b); run(ref, 1.5); const at = K.locate(c, 0, b.p), h = b.p[2] - at.z; if (h < 0.009 || at.d > K.C.LANE_W / 2) bad.push(`${turned ? 'turned, ' : ''}${s.toFixed(2)}: ${(h * 1000).toFixed(0)} mm up, ${(at.d * 1000).toFixed(0)} mm off the middle`); ref.drop(ref.blocks[0]);
  }
  assert.deepStrictEqual(bad, []);
});
roll('no owl throws a stone at a boulder at the bottom of the valley or on its way out: knocked back each time, it would never get out', () => {
  for (const i of [0, 1, 2]) { const ref = started(), c = ref.course; assert.ok(ref.owls.stand(1, i, 'screecher')); for (const at of [c.climb[0].from - 0.02, c.climb[0].from, (c.climb[0].from + c.climb[0].to) / 2]) { putAt(ref, at / c.lanes[0].length, 0); for (let n = 0; n < 150; n++) { const b = ref.boulderBody(0), p = mid(c, 0, at / c.lanes[0].length); b.p = [p[0], p[1], p[2] + 0.0152]; b.v = [0, 0, 0]; run(ref, 1 / 60); assert.strictEqual(ref.owls.pebbles.length, 0, `pedestal ${i}, at ${at}`); } } ref.destroy(); made.pop(); }
  const ref = started(); ref.rules.set('weight', 22); ref.rules.resetBoulders(0); ref.owls.stand(1, 1, 'screecher'); ref.rules.s.boulders[0].since = -1e3; run(ref, 0.05); ref.flick(0, 0.1); let t = 0; for (; t < 12 && !ref.breaks.length; t += 1 / 60) run(ref, 1 / 60); assert.strictEqual(ref.breaks[0] && ref.breaks[0].why, 'gate', 'a heavy one that nobody steers gets past it');
});
