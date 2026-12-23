// The boulder's pattern (marble.js): ten uneven glowing sections that fail one after another, in no order, and the cracks that grow.
const test = require('node:test');
const assert = require('node:assert');
const T = require('./marble.js');

test('ten uneven sections on two bands, that do not touch each other; every boulder is cut differently, and the same on every page', () => {
  const seen = new Set();
  for (let n = 1; n < 40; n++) {
    const m = T.marble(n); assert.deepStrictEqual(m, T.marble(n)); seen.add(JSON.stringify(m.sections)); assert.strictEqual(m.sections.length, 10);
    const long = m.sections.map((s) => s.to - s.from); assert.ok(Math.max(...long) > 1.6 * Math.min(...long) && Math.min(...long) > 0.25, long.join());
    for (const b of [0, 1]) { const s = m.sections.filter((x) => x.band === b); assert.strictEqual(s.length, 5); s.forEach((x, i) => assert.ok((i < 4 ? s[i + 1].from : s[0].from + 2 * Math.PI) - x.to > 0.05)); }
  }
  assert.strictEqual(seen.size, 39);
});
test('a whole boulder shines all over, a finished one not at all; in between the sections go out one by one at uneven health, not in a row', () => {
  let inRow = 0;
  for (let n = 1; n < 40; n++) {
    const m = T.marble(n), lit = (hp) => m.sections.filter((s) => hp > s.dies).length; assert.strictEqual(lit(100), 10); assert.strictEqual(lit(1), 0);
    const d = m.sections.map((s) => s.dies).sort((a, b) => b - a), gaps = d.slice(1).map((x, i) => d[i] - x); assert.ok(Math.min(...gaps) > 1.5 && Math.max(...gaps) > 1.3 * Math.min(...gaps)); assert.ok(Math.abs(lit(50) - 5) <= 1);
    if (m.sections.every((s, i) => !i || s.dies < m.sections[i - 1].dies)) inRow++;
  }
  assert.strictEqual(inRow, 0);
});
test('cracks: none on a whole one, more, longer and wider ones at 70, 40 and 15%', () => {
  assert.deepStrictEqual([100, 71, 70, 41, 40, 16, 15, 1].map(T.crackLevel), [0, 0, 1, 1, 2, 2, 3, 3]);
  const c = T.marble(5).cracks; assert.strictEqual(c.length, 3);
  for (let i = 1; i < 3; i++) { assert.ok(c[i].width > c[i - 1].width); assert.ok(c[i].paths.length > c[i - 1].paths.length); assert.ok(c[i].paths[0].length > c[i - 1].paths[0].length); assert.deepStrictEqual(c[i].paths[0][0], c[0].paths[0][0], 'they grow from where they began'); }
  for (const p of c[2].paths.flat()) assert.ok(Math.abs(Math.hypot(...p) - 1) < 1e-9);
});
