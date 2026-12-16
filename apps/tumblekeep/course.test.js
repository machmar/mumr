// The course fitted to a table (course.js): no THREE, no DOM.
const test = require('node:test');
const assert = require('node:assert');
const T = require('./course.js');

test('a 1.4 x 0.7 table fits a course; a 0.9 x 0.4 one does not', () => {
  assert.strictEqual(T.fitCourse({ cx: 0, cy: 0, hx: 0.45, hy: 0.2, ang: 0, z: 0.74 }), null);
  const c = T.fitCourse({ cx: 2, cy: 1, hx: 0.7, hy: 0.35, ang: 0.5, z: 0.74 });
  assert.ok(c.len >= T.C.LEN_MIN && c.len <= T.C.LEN_MAX);
  assert.ok(Math.abs(c.len - (1.4 - 2 * T.C.END)) < 1e-6);
});
test('lane 0 runs down from side 0 to side 1, lane 1 the other way, both on the table', () => {
  const c = T.fitCourse({ cx: 0, cy: 0, hx: 0.8, hy: 0.35, ang: 0, z: 0.7 });
  const [a, b] = c.lanes;
  assert.ok(a.from[0] < a.to[0] && a.from[2] === T.C.RISE && a.to[2] === 0);
  assert.ok(b.from[0] > b.to[0]);
  const top = T.toCommon(c, a.from);
  assert.ok(Math.abs(top[2] - (0.7 + T.C.RISE)) < 1e-6);
  assert.ok(Math.abs(T.along(c, 0, T.toCommon(c, a.to)) - 1) < 1e-6);
  assert.ok(Math.abs(T.along(c, 1, T.toCommon(c, b.from))) < 1e-6);
});
test('a very long table is clamped to LEN_MAX', () => {
  assert.strictEqual(T.fitCourse({ cx: 0, cy: 0, hx: 1.5, hy: 0.4, ang: 0, z: 0.7 }).len, T.C.LEN_MAX);
});
test('toCommon and fromCommon undo each other on a turned table', () => {
  const c = T.fitCourse({ cx: 2, cy: 1, hx: 0.7, hy: 0.35, ang: 0.5, z: 0.74 });
  const back = T.fromCommon(c, T.toCommon(c, [0.3, -0.1, 0.05]));
  [0.3, -0.1, 0.05].forEach((v, i) => assert.ok(Math.abs(back[i] - v) < 1e-9));
});
test('fixtures: two floors, three rails, two gates, all finite; each side has a gate, a stick and a tray', () => {
  const c = T.fitCourse({ cx: 0, cy: 0, hx: 0.8, hy: 0.35, ang: 0, z: 0.7 });
  assert.strictEqual(c.fixtures.length, 7);
  for (const f of c.fixtures) assert.ok(f.size.concat(f.p, f.q).every(Number.isFinite));
  for (const k of [0, 1]) for (const p of [c.gates[k], c.sticks[k], c.trays[k]]) assert.ok(p.every(Number.isFinite));
  assert.ok(c.gates[0][0] < 0 && c.gates[1][0] > 0, 'side 0 gate at its own (-x) end');
  assert.ok(c.sticks[0][0] < 0 && c.sticks[1][0] > 0);
});
