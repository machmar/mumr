// Tumblekeep's packet (net.js): everything that moves, from the host to the pages.
const test = require('node:test');
const assert = require('node:assert');
const N = require('./net.js');

const O = { sticks: [[0.5, -1], [0, 0]], boulders: [2, 0], build: [1, 0.25], pulls: [0.5, 0], drag: { slot: 1, cx: 1.5, cy: -0.25, ang: 0.5, hx: 0.75, hy: 0.375, z: 0.625 }, items: [
  { i: 0, kind: 0, side: 0, p: [1, 2, 0.8], q: [0, 0, 0, 1] }, { i: 7, kind: 4, side: 1, val: 90, p: [1.1, 2, 0.75], q: [0, 0, 0.7071, 0.7071] }] };

test('pack and unpack round-trip; a short or lying packet is refused', () => {
  const u = N.unpack(new DataView(N.pack(O).buffer));
  assert.strictEqual(u.items.length, 2); assert.strictEqual(u.items[1].i, 7); assert.strictEqual(u.items[1].kind, 4); assert.strictEqual(u.items[1].side, 1); assert.strictEqual(u.items[1].val, 90);
  assert.ok(Math.abs(u.items[0].p[2] - 0.8) < 1e-6 && Math.abs(u.items[1].q[3] - 0.7071) < 1e-3);
  assert.ok(Math.abs(u.sticks[0][1] + 1) < 0.01 && Math.abs(u.sticks[0][0] - 0.5) < 0.01);
  assert.ok(Math.abs(u.build[1] - 0.25) < 0.01); assert.deepStrictEqual(u.boulders, [2, 0]); assert.ok(Math.abs(u.pulls[0] - 0.5) < 0.01 && u.pulls[1] === 0);
  assert.deepStrictEqual(u.drag, O.drag); assert.strictEqual(N.unpack(new DataView(N.pack(Object.assign({}, O, { drag: null })).buffer)).drag, null);
  assert.strictEqual(N.unpack(new DataView(new ArrayBuffer(3))), null);
  const b = N.pack(O); b[0] = 9;                                         // says 9 items, has 2
  assert.strictEqual(N.unpack(new DataView(b.buffer)), null);
});
test('blend moves the items between two states and keeps the newer header', () => {
  const a = N.unpack(new DataView(N.pack(O).buffer));
  const O2 = JSON.parse(JSON.stringify(O)); O2.items[0].p = [2, 2, 0.8]; O2.build = [1, 0.5]; O2.drag.hx = 1.25;
  const b = N.unpack(new DataView(N.pack(O2).buffer)), m = N.blend(a, b, 0.5);
  assert.ok(Math.abs(m.items[0].p[0] - 1.5) < 1e-6); assert.ok(Math.abs(m.build[1] - 0.5) < 0.01); assert.strictEqual(m.drag.hx, 1);
});
test('the millstone\'s turn is in the packet', () => {
  const T = require('./net.js'), b = T.pack({ items: [{ i: 60200, kind: T.KIND.mill, side: 0, val: 0, p: [1, 2, 0.8], q: [0, 0, Math.sin(0.4), Math.cos(0.4)] }] }), u = T.unpack(new DataView(b.buffer));
  assert.strictEqual(u.items[0].kind, T.KIND.mill); assert.ok(Math.abs(2 * Math.atan2(u.items[0].q[2], u.items[0].q[3]) - 0.8) < 1e-3);
});
test('every kind of thing gets through the packet, and one that nobody knows does not', () => {
  for (const [name, kind] of Object.entries(N.KIND)) { const u = N.unpack(new DataView(N.pack({ items: [{ i: 60030, kind, side: 1, val: 5, p: [1, 2, 0.8], q: [0, 0, 0, 1] }] }).buffer)); assert.ok(u && u.items[0].kind === kind, name); }
  const turned = N.unpack(new DataView(N.pack({ items: [{ i: 60301, kind: N.KIND.spin, side: 1, val: 0, p: [-17.25, 0, 0], q: [0, 0, 0, 1] }] }).buffer)).items[0]; assert.deepStrictEqual([turned.side, turned.p[0]], [1, -17.25], 'the turn of a row of traps, also after many turns');
  assert.strictEqual(N.unpack(new DataView(N.pack({ items: [{ i: 1, kind: 99, side: 0, p: [0, 0, 0], q: [0, 0, 0, 1] }] }).buffer)), null);
});
