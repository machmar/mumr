// sources.js: everybody's hands (and feet) as Nudgy's simulation takes them.
const test = require('node:test');
const assert = require('node:assert');
require('./mr/index.js');
const S = require('./sources.js');

const TIPS = { thumb: 4, index: 9, middle: 14, ring: 19, pinky: 24 };
// Project2 test/mr_share.test.js flatHand: 25 joints of a hand held out flat at height z
function flatHand(id, cx, cy, z) {
  const at = (dx, dy) => [cx + dx, cy + dy, z], joints = [];
  for (let i = 0; i < 25; i++) joints.push(at(-0.08 + 0.17 * (i % 5) / 4, -0.04 + 0.08 * Math.floor(i / 5) / 4));
  joints[0] = at(-0.08, 0); joints[6] = at(-0.01, 0.04); joints[11] = at(-0.005, 0); joints[21] = at(-0.01, -0.04); joints[14] = at(0.09, 0);
  const points = [];
  for (const [name, i] of Object.entries(TIPS)) points.push({ name, x: joints[i][0], y: joints[i][1], z });
  return { id, points, joints };
}
const foot = (side) => ({ id: `${side}-foot`, foot: true, points: [{ name: 'toe', x: 0.1, y: 0, z: 0.02 }, { name: 'heel', x: -0.1, y: 0, z: 0.01 }] });

test('every hand gets its palm platform, feet only when they kick', () => {
  const all = [flatHand('right', 0.3, 0.2, 0.1), foot('left'), foot('right')];
  const show = S.forSim(all, { feet: 'show' });
  assert.strictEqual(show.length, 1);
  assert.ok(show[0].plat && Math.abs(show[0].plat.z - 0.112) < 0.01, `plat ${JSON.stringify(show[0].plat)}`);
  assert.strictEqual(S.forSim(all, { feet: 'kick' }).filter((s) => s.foot).length, 2);
  assert.strictEqual(S.forSim(all, { feet: 'off' }).filter((s) => s.foot).length, 0);
});

test('a hand without joints, or that already has its platform, is passed as it is', () => {
  const bare = { id: 'mouse', points: [{ name: 'index', x: 0, y: 0, z: 0.02 }] }, had = Object.assign(flatHand('left', 0, 0, 0.1), { plat: null });
  const out = S.forSim([bare, had], {});
  assert.strictEqual(out[0], bare); assert.strictEqual(out[1].plat, null);
});
