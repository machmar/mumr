// Moving the virtual table with fists (tabledrag.js).
const test = require('node:test');
const assert = require('node:assert');
const { TableDrag, TablePick, nearSlab, boardAt, tableGap } = require('./tabledrag.js'), { MAPS, MAX_TABLE, minTable, tableSize } = require('./maps.js');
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

test('two fists that go apart or together make it bigger or smaller, in the same shape, and the hands keep their places on it', () => {
  const d = new TableDrag(), two = (w) => [f('l', 1 - w / 2, 0), f('r', 1 + w / 2, 0)];
  d.update(TABLE, two(1).map((x) => ({ ...x, start: true })));
  let p = d.update(TABLE, two(1.04)); near(p.hx, 0.7); near(p.hy, 0.35);                       // (hands that only turn it are never just as far apart)
  p = d.update(TABLE, two(1.55)); near(p.hx, 1.05); near(p.hy, 0.525); near(p.cx, 1);
  p = d.update(TABLE, two(0.65)); near(p.hx, 0.49); near(p.hy, 0.245);
  d.update(TABLE, two(1.55)); p = d.update(TABLE, [f('r', 1.775, 0)]); near(p.hx, 1.05); p = d.update(TABLE, [f('r', 1.975, 0)]); near(p.hx, 1.05); near(p.cx, 1.2);
  d.update(TABLE, []); near(d.take().hx, 1.05);
});
test('the fists cannot make it smaller than the map needs or bigger than the biggest table', () => {
  const d = new TableDrag(), two = (w) => [f('l', 1 - w / 2, 0), f('r', 1 + w / 2, 0)], min = { l: 1.2, w: 0.65 };
  d.update(TABLE, two(1).map((x) => ({ ...x, start: true })), min);
  let p = d.update(TABLE, two(0.1), min); near(2 * p.hy, 0.65); near(2 * p.hx, 1.3); p = d.update(TABLE, two(9), min); near(2 * p.hx, MAX_TABLE.l); near(2 * p.hy, MAX_TABLE.w);
});
test('the size a virtual table gets: whole centimetres, never less than the map needs, never more than the biggest, and never wider than long', () => {
  for (const { id } of MAPS) { const m = minTable(id); assert.deepStrictEqual(tableSize(id, 0, 0), { l: m.l, w: m.w }, id); assert.deepStrictEqual(tableSize(id, 9, 9), MAX_TABLE, id); }
  assert.deepStrictEqual(tableSize('s', 1.604, 0.8049), { l: 1.6, w: 0.8 }); assert.deepStrictEqual(tableSize('s', 1.5, 1.8), { l: 1.5, w: 1.5 }); assert.deepStrictEqual(tableSize('s', 1.4, 1.5), { l: 1.4, w: 1.4 });
});
// ---- picking a real table: a table at x 2 to 3, this player at x 0 points down at it
const REAL = { id: 'table:1', cx: 2.5, cy: 0, hx: 0.5, hy: 0.4, ang: 0, z: 0.7, ok: true }, SLAB = { x: 0.6, y: 0, h: 1.3, yaw: Math.PI, pitch: 0, w: 0.56, tall: 0.42 };
const aim = (o = {}) => ({ id: 'right', mine: true, point: { from: [0, 0, 1.5], dir: [2.5, 0, -0.8] }, ...o }), pinch = (o = {}) => ({ id: 'right', mine: true, start: true, at: [0, 0, 1.4], ...o });
const pick = (p, hands, now, o = {}) => p.update({ open: true, tables: [REAL], slabs: [], ...o }, hands, now);
test('point at a real table, then pinch: that table; only while the page is open, and only soon after', () => {
  let p = new TablePick(), r = pick(p, [aim()], 0); assert.deepStrictEqual([...r.pointed], ['table:1']); assert.strictEqual(r.ask, null); assert.strictEqual(pick(p, [pinch()], 300).ask, 'table:1'); assert.strictEqual(pick(p, [pinch()], 310).ask, null, 'asked once');
  pick(p, [aim()], 1000); assert.strictEqual(pick(p, [pinch()], 1700).ask, null, 'too late');
  r = pick(p, [aim()], 2000, { open: false }); assert.strictEqual(r.pointed.size, 0, 'nothing lights up while the page is closed'); assert.strictEqual(pick(p, [pinch()], 2100, { open: false }).ask, null); assert.strictEqual(pick(p, [pinch()], 2200).ask, null, 'pointed at before the page was open');
  pick(p, [aim()], 3000); pick(p, [], 3100, { open: false }); assert.strictEqual(pick(p, [pinch()], 3200).ask, null, 'closed in between');
  pick(p, [aim()], 3500); pick(p, [aim({ point: { from: [0, 0, 1.5], dir: [1, 3, 0.2] } })], 3550); assert.strictEqual(pick(p, [pinch()], 3600).ask, 'table:1', 'the finger slips off it as it closes');
  pick(p, [aim()], 4000); assert.strictEqual(pick(p, [pinch({ start: false })], 4100).ask, null, 'a pinch that began before');
});
test('a hand at a board, or one that points at a board, means the board and not the table behind it', () => {
  let p = new TablePick(); const slabs = [SLAB], r = pick(p, [aim({ point: { from: [0, 0, 1.4], dir: [2.5, 0, -0.7] } })], 0, { slabs }); assert.strictEqual(r.pointed.size, 0); assert.strictEqual(pick(p, [pinch()], 100, { slabs }).ask, null);
  pick(p, [aim({ point: { from: [0, 1, 1.5], dir: [2.5, -1, -0.8] } })], 1000, { slabs }); assert.strictEqual(pick(p, [pinch({ at: [0.55, 0, 1.3] })], 1100, { slabs }).ask, null, 'pinched at the board'); assert.strictEqual(pick(p, [pinch({ at: [0, 1, 1.4] })], 1200, { slabs }).ask, null, 'and then it has to point again');
  pick(p, [aim({ point: { from: [0, 1, 1.5], dir: [2.5, -1, -0.8] } })], 2000, { slabs }); assert.strictEqual(pick(p, [pinch({ at: [0, 1, 1.4] })], 2100, { slabs }).ask, 'table:1', 'past the board it counts');
  assert.ok(nearSlab([0.5, 0.35, 1.5], SLAB)); assert.ok(!nearSlab([0.6, 0.6, 1.3], SLAB)); assert.ok(!nearSlab([0.3, 0, 1.3], SLAB));
});
test('everybody\'s pointing lights a table up, only this page\'s player\'s pinch picks here; the virtual table hides what is behind it', () => {
  const p = new TablePick(); assert.strictEqual(pick(p, [aim({ id: 'p1-right', mine: false })], 0).pointed.size, 1); assert.strictEqual(pick(p, [pinch({ id: 'p1-right', mine: false })], 100).ask, null, 'their page asks');
  const r = pick(p, [aim()], 1000, { over: { ...TABLE, cx: 1.9, z: 0.9 } }); assert.strictEqual(r.pointed.size, 0); assert.strictEqual(pick(p, [pinch()], 1100).ask, null);
});
test('the board beside a table, and how far a point is from a table', () => {
  const t = { ...TABLE, ang: Math.PI / 2 }, b = boardAt(t); near(b[0], 1.65); near(b[1], 0); near(tableGap(t, b), 0.3); near(tableGap(t, [1, 0]), 0); near(tableGap(TABLE, [2, 0.75]), 0.5);
});
test('the PC view lights up what the players\' pages do: the same tables of the shared room and the same pointing, from everybody\'s hands, and it picks nothing', () => {
  const M = require('../../engine/client/index.js'), room = { planes: [M.room.tablePlane({ cx: 2, cy: 0, hx: 0.8, hy: 0.45, ang: 0, z: 0.74 })] }, s = { phase: 'setup', page: 'tables', map: 's', table: null }, g = (id, turn = (p) => p) => { const from = turn([0, 0, 1.5]), tip = turn([2.5, 0, 0.55]); return { id, kind: null, point: { from, dir: from.map((v, i) => tip[i] - v) } }; };
  const view = new TablePick(), v = view.see(s, room, [], [g('p0-right')], 0); assert.strictEqual(v.tables.length, 1); assert.deepStrictEqual([...v.pointed], [v.tables[0].id]);
  const away = (p) => [-p[1] + 3, p[0], p[2]], back = (p) => [p[1], 3 - p[0], p[2]], page = new TablePick(), mine = { toCommon: back, mine: (id) => id === 'right' }, p = page.see(s, room, [], [g('right', away)], 0, mine); assert.deepStrictEqual([p.tables, p.pointed], [v.tables, v.pointed], 'a page with a floor plan of its own');
  const shut = { kind: 'pinch', start: true }; assert.strictEqual(view.see(s, room, [], [{ ...shut, id: 'p0-right', at: [0, 0, 1.4] }], 100).ask, null); assert.strictEqual(page.see(s, room, [], [{ ...shut, id: 'right', at: away([0, 0, 1.4]) }], 100, mine).ask, v.tables[0].id);
  for (const o of [{ page: 'main' }, { phase: 'match' }]) { const r = view.see({ ...s, ...o }, room, [], [g('p0-right')], 200); assert.deepStrictEqual([r.tables, r.pointed.size], [[], 0]); } assert.deepStrictEqual(view.see(null, null, [], [], 300).tables, []);
});
