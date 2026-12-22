// Moving the virtual table with fists (tabledrag.js).
const test = require('node:test');
const assert = require('node:assert');
const { TableDrag } = require('./tabledrag.js');
const TABLE = { cx: 1, cy: 0, hx: 0.7, hy: 0.35, ang: 0, z: 0.74, virtual: true };
const f = (id, x, y, o = {}) => Object.assign({ id, at: [x, y, 0.8], start: false, mine: true }, o);
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} and ${b}`);

test('one fist inside the table moves it and does not turn it; let go, that is its place', () => {
  const d = new TableDrag();
  assert.strictEqual(d.update(TABLE, [f('l', 1.2, 0.1)]), null, 'a fist that was closed already does not take it');
  assert.ok(d.update(TABLE, [f('l', 1.2, 0.1, { start: true })]));
  const p = d.update(TABLE, [f('l', 1.5, 0.3)]); near(p.cx, 1.3); near(p.cy, 0.2); near(p.ang, 0);
  assert.strictEqual(d.update(TABLE, []), null); near(d.take().cx, 1.3); assert.strictEqual(d.take(), null, 'told once');
});
test('two fists turn it with the line between them, and nothing jumps when the second comes or the first goes', () => {
  const d = new TableDrag();
  d.update(TABLE, [f('l', 0.5, 0, { start: true })]);
  let p = d.update(TABLE, [f('l', 0.5, 0), f('r', 1.5, 0, { start: true })]); near(p.cx, 1); near(p.ang, 0);
  p = d.update(TABLE, [f('l', 1, -0.5), f('r', 1, 0.5)]); near(p.cx, 1); near(p.cy, 0); near(p.ang, Math.PI / 2);
  p = d.update(TABLE, [f('r', 1, 0.5)]); near(p.cx, 1); near(p.ang, Math.PI / 2);
  p = d.update(TABLE, [f('r', 1.1, 0.5)]); near(p.cx, 1.1); near(p.ang, Math.PI / 2);
});
test('only a fist inside the table, of this page\'s player, on a virtual table; another player\'s hand may be the second', () => {
  const d = new TableDrag(), s = { start: true };
  assert.strictEqual(d.update(TABLE, [f('l', 2.2, 0, s)]), null, 'beside it');
  assert.strictEqual(d.update(TABLE, [Object.assign(f('l', 1, 0, s), { at: [1, 0, 1.4] })]), null, 'high over it');
  assert.strictEqual(d.update(TABLE, [Object.assign(f('l', 1.71, 0, s))]), null, 'just outside its edge'); assert.strictEqual(d.update(TABLE, [Object.assign(f('l', 1, 0, s), { at: [1, 0, 0.95] })]), null, 'at the height of a panel');
  assert.strictEqual(d.update(TABLE, [f('p1-left', 1, 0, { start: true, mine: false })]), null, 'their page does that');
  assert.strictEqual(d.update(Object.assign({}, TABLE, { virtual: false }), [f('l', 1, 0, s)]), null, 'a real table stays');
  d.update(TABLE, [f('l', 0.6, 0, s)]);
  const p = (d.update(TABLE, [f('l', 0.6, 0), f('p1-left', 1.4, 0, { start: true, mine: false })]), d.update(TABLE, [f('l', 0.6, 0), f('p1-left', 0.6, 0.8, { mine: false })])); near(p.ang, Math.PI / 2);
});
