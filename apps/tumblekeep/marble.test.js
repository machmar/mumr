// The boulder's pattern (marble.js): two solid glowing lines that crack apart and go dark, and the cracks in the stone that grow.
const test = require('node:test');
const assert = require('node:assert');
const T = require('./marble.js');
// the pieces of a line that still shine
const pieces = (l, hp) => l.filter((x, i) => x.dies[1] < hp && !(l[(i + l.length - 1) % l.length].dies[1] < hp)).length, share = (l, hp) => l.filter((x) => x.dies[1] < hp).length / l.length;

test('two solid lines all the way round; every boulder\'s crack differently, and the same on every page', () => {
  const seen = new Set();
  for (let n = 1; n < 40; n++) {
    const m = T.marble(n); for (let i = 100; i < 120; i++) T.marble(i); assert.notStrictEqual(m, T.marble(n)); assert.deepStrictEqual(m, T.marble(n)); seen.add(JSON.stringify(m.lines)); assert.strictEqual(m.lines.length, 2);
    for (const l of m.lines) { l.forEach((x, i) => assert.ok(Math.abs(x.u - (i * 2 * Math.PI) / l.length) < 1e-9)); assert.ok(l.length >= 48 && l.every((x) => x.dies.length === 4 && x.dies.every((d) => d < 100 && d > 0)), 'whole when the boulder is'); }
  }
  assert.strictEqual(seen.size, 39);
});
test('as it wears each line cracks into several pieces, which shrink and go out; what still shines is about what is left of its health', () => {
  let alike = 0; for (let n = 1; n < 40; n++) for (const l of T.marble(n).lines) {
    for (const hp of [90, 70, 50, 30, 10]) assert.ok(Math.abs(share(l, hp) - hp / 100) < 0.1, `${n}: ${share(l, hp)} at ${hp}`); assert.strictEqual(share(l, 1), 0); assert.ok(pieces(l, 88) >= 1);
    assert.ok(pieces(l, 50) >= 3, `${n}: ${pieces(l, 50)} pieces`); const long = []; let run = 0; const first = l.findIndex((x) => x.dies[1] >= 50); for (let i = 1; i <= l.length; i++) { if (l[(first + i) % l.length].dies[1] < 50) run++; else if (run) { long.push(run); run = 0; } } if (Math.max(...long) < 1.3 * Math.min(...long)) alike++;
  }
  assert.ok(alike < 8, `the pieces of ${alike} of 78 lines are all alike`);
});
test('cracks: none on a whole one, more, longer and wider ones at 70, 40 and 15%', () => {
  assert.deepStrictEqual([100, 71, 70, 41, 40, 16, 15, 1].map(T.crackLevel), [0, 0, 1, 1, 2, 2, 3, 3]);
  const c = T.marble(5).cracks; assert.strictEqual(c.length, 3);
  for (let i = 1; i < 3; i++) { assert.ok(c[i].width > c[i - 1].width); assert.ok(c[i].paths.length > c[i - 1].paths.length); assert.ok(c[i].paths[0].length > c[i - 1].paths[0].length); assert.deepStrictEqual(c[i].paths[0][0], c[0].paths[0][0], 'they grow from where they began'); }
  for (const p of c[2].paths.flat()) assert.ok(Math.abs(Math.hypot(...p) - 1) < 1e-9);
});
