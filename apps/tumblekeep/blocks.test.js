// The blocks' model (models/blocks.glb) against the rules: each fills the box that the host moves and hits, and what stays of a broken one is so low that a boulder still rolls over it.
const { test } = require('node:test'), assert = require('node:assert'), path = require('node:path');
const { BLOCK } = require('./rules.js'), m = require('./models/glb.js')(path.join(__dirname, 'models', 'blocks.glb'));
const span = (n) => { const { p } = m.part(n); return [0, 1, 2].map((a) => { let lo = 9, hi = -9; for (let i = a; i < p.length; i += 3) { lo = Math.min(lo, p[i]); hi = Math.max(hi, p[i]); } return [lo, hi]; }); };

test('blocks: every state fills its box, to 3 mm', () => {
  for (const [n, kind] of [['whole', 'fixed'], ['cracked', 'fixed'], ['worn', 'fixed'], ['loose', 'loose']]) span(n).forEach(([lo, hi], a) => { for (const v of [-lo, hi]) assert.ok(Math.abs(v - BLOCK[kind][a] / 2) < 0.003, `${n}, axis ${a}: ${(v * 1000).toFixed(1)} mm of ${BLOCK[kind][a] * 500}`); });
});
test('blocks: the foot stands on the road where the block stood, and is low', () => {
  const [x, y, z] = span('foot'), b = BLOCK.fixed; assert.ok(Math.abs(z[0] + b[2] / 2) < 0.002, `its bottom ${z[0]}`); assert.ok(z[1] + b[2] / 2 < 0.0075, `its height ${z[1] + b[2] / 2}`); assert.ok(y[1] - y[0] > b[1] * 0.9 && x[1] - x[0] > b[0] * 0.8);
});
test('blocks: light enough for a headset, and nine pieces to fall into', () => {
  for (const n of ['whole', 'cracked', 'worn', 'foot', 'loose']) assert.ok(m.part(n).i.length / 3 <= 460, `${n}: ${m.part(n).i.length / 3}`);
  assert.equal(m.names.filter((n) => /^bit\d/.test(n)).length, 9);
});
