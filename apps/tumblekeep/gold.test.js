// The smoke a nugget leaves on its way down (gold.js): thick, soft, and there two to three times as long as the fall itself (Marek, headset run 5). No THREE, no DOM.
const test = require('node:test'), assert = require('node:assert'), G = require('./gold.js'), { SKY } = require('./rules.js').T;
const P = [0.3, -0.2, 0.8], far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), at = (t, r = SKY.R[20], n = 7) => G.goldSmoke(n, P, r, t);

test('the trail lasts two to three times as long as the fall, and then it is gone', () => {
  assert.deepStrictEqual(at(-10), []); const seen = []; for (let t = 0; t < 5000; t += 20) if (at(t).some((q) => q[4] > 0.02)) seen.push(t);
  const long = seen.at(-1) - seen[0]; assert.ok(long > 2 * G.GOLD.FALL && long < 3 * G.GOLD.FALL, `${long} ms`); assert.deepStrictEqual(at(4000), []);
});
test('it is one trail without a gap from where the nugget came to where it is, thicker for a bigger nugget, and at least three times as thick as the old streak', () => {
  for (const sum of SKY.SUMS) for (const t of [300, 600, 900]) {
    const r = SKY.R[sum], list = at(t, r); assert.ok(far(list.at(-1), G.goldAt(7, P, t)) < 0.05, `${far(list.at(-1), G.goldAt(7, P, t))}`); assert.ok(far(list[0], G.goldAt(7, P, 0)) < 0.06);
    list.slice(1).forEach((q, i) => assert.ok(far(q, list[i]) < 1.7 * (q[3] + list[i][3]), `a gap of ${far(q, list[i])} at ${i}, ${sum}`));
    const wide = list.reduce((a, q) => a + q[3], 0) / list.length; assert.ok(wide > 3 * 0.35 * r, `${wide}`);
  }
});
test('every page has the same smoke; it spreads and thins as it hangs there, and never goes into the table', () => {
  assert.deepStrictEqual(at(700), at(700)); const one = (t) => at(t)[0]; for (let t = 100; t < 1400; t += 100) { assert.ok(one(t + 50)[3] > one(t)[3]); assert.ok(one(t + 50)[4] < one(t)[4]); }
  for (let n = 0; n < 40; n++) for (let t = 0; t < 2500; t += 50) for (const q of at(t, SKY.R[40], n)) assert.ok(q[2] >= P[2] && q[4] >= 0 && q[4] <= 1); assert.strictEqual(far(G.goldAt(3, P, G.GOLD.FALL), P), 0);
});
