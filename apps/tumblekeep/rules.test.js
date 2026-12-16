// The rules (rules.js): phases, the boulders' cycle, sides, where a wall may go, the joystick's push.
const test = require('node:test');
const assert = require('node:assert');
const T = require('./course.js');
const R = require('./rules.js');
const TABLE = { id: 't', cx: 0, cy: 0, hx: 0.8, hy: 0.35, ang: 0, z: 0.7, virtual: false };

test('a boulder builds for 20 s, launches once, breaks at the gate and counts a hit for its side', () => {
  const r = new R.Rules(); r.setTable(TABLE); r.start([0, 1], () => 0, 0);
  assert.strictEqual(r.launch(0, 5), false);
  r.tick(20.1); assert.strictEqual(r.s.boulders[0].state, 'ready');
  assert.strictEqual(r.launch(0, 21), true);
  assert.strictEqual(r.launch(0, 21.5), false);
  r.broke(0, 'gate', 23);
  assert.deepStrictEqual(r.s.hits, [1, 0]);
  assert.strictEqual(r.s.boulders[0].state, 'building');
});
test('the table is locked during a match, and Again goes back to building with the same table', () => {
  const r = new R.Rules(); r.setTable(TABLE); r.start([0], () => 0, 0);
  assert.strictEqual(r.setTable(Object.assign({}, TABLE, { id: 'u' })), false);
  assert.strictEqual(r.s.table.id, 't');
  r.broke(0, 'gate', 3); r.again(10);
  assert.deepStrictEqual(r.s.hits, [0, 0]); assert.strictEqual(r.s.phase, 'match'); assert.strictEqual(r.s.table.id, 't');
});
test('placeWall snaps and refuses the wrong lane, the zones and right ahead of a boulder', () => {
  const c = T.fitCourse(TABLE);
  const mid = T.toCommon(c, [0, c.lanes[1].v, 0.08]);
  const ok = R.placeWall(c, 0, [mid[0] + 0.007, mid[1], mid[2] + 0.05], 0.5, null);
  assert.ok(ok.ok, ok.why); assert.ok(Math.abs(ok.yaw - Math.PI / 4) < 1e-9);
  assert.ok(Math.abs(Math.round(T.fromCommon(c, ok.p)[0] / R.T.GRID) * R.T.GRID - T.fromCommon(c, ok.p)[0]) < 1e-9, 'on the grid');
  assert.strictEqual(R.placeWall(c, 0, T.toCommon(c, [0, c.lanes[0].v, 0.08]), 0, null).why, 'lane');
  assert.strictEqual(R.placeWall(c, 0, T.toCommon(c, c.lanes[1].from), 0, null).why, 'zone');
  assert.strictEqual(R.placeWall(c, 0, mid, 0, [mid[0] + 0.1, mid[1], mid[2]]).why, 'ahead');
  assert.ok(R.placeWall(c, 0, mid, 0, [mid[0] - 0.1, mid[1], mid[2]]).ok, 'a boulder already past is no reason');
  assert.strictEqual(R.placeWall(c, 0, [5, 5, 0.8], 0, null).why, 'lane');
});
test('stickForce: gentle at first, full after 1.5 s, never over the cap', () => {
  const f0 = R.stickForce([0, 1], 0), f1 = R.stickForce([0, 1], 1.5), f2 = R.stickForce([1, 1], 9);
  assert.ok(Math.abs(Math.hypot(...f0) - 0.3 * R.T.G_CAP) < 1e-9);
  assert.ok(Math.abs(Math.hypot(...f1) - R.T.G_CAP) < 1e-9);
  assert.ok(Math.hypot(...f2) <= R.T.G_CAP + 1e-9);
  assert.deepStrictEqual(R.stickForce([0, 0], 3), [0, 0]);
});
test('sideOf: the nearer end', () => {
  const c = T.fitCourse(TABLE);
  assert.strictEqual(R.sideOf(c, [-1.2, 0]), 0); assert.strictEqual(R.sideOf(c, [1.2, 0.3]), 1);
});
test('placeWall keeps the whole wall inside the rails, whatever the drop and the turn (review #1)', () => {
  const c = T.fitCourse(TABLE), l = c.lanes[1];
  for (const [dv, yaw] of [[0.07, 0], [-0.07, 0], [0.03, Math.PI / 4], [0.06, Math.PI / 2]]) {
    const r = R.placeWall(c, 0, T.toCommon(c, [0, l.v + dv, 0.1]), yaw, null);
    assert.ok(r.ok, r.why);
    const v = T.fromCommon(c, r.p)[1] - l.v, half = R.wallHalf(r.yaw);
    assert.ok(Math.abs(v) + half[1] <= T.C.LANE_W / 2 - 0.004 + 1e-9, `dv ${dv} yaw ${yaw}: off ${v}, half ${half[1]}`);
  }
});
