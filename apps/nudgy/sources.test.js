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

test('the hand that starts a mark draws it to the end; the other hand only takes over once it is finished', () => {
  const L = (pinch) => ({ id: 'left', pinch }), R = (pinch) => ({ id: 'right', pinch });
  const A = S;
  let h = A.markHand(null, [L(false), R(true)], false);
  assert.strictEqual(h, 'right', 'the pinching hand starts it');
  h = A.markHand(h, [L(true), R(false)], true);
  assert.strictEqual(h, 'right', 'mid-mark (between a box\'s steps) the other hand\'s pinch does not take it');
  h = A.markHand(h, [L(true)], true);
  assert.strictEqual(h, 'right', 'nor when the marking hand is out of sight');
  h = A.markHand(h, [L(true), R(false)], false);
  assert.strictEqual(h, 'left', 'finished: a pinch of the other hand starts the next one');
  assert.strictEqual(A.markHand('left', [L(false), R(false)], false), 'left', 'nobody pinches: the last one aims');
  assert.strictEqual(A.markHand('left', [R(false)], false), 'right', 'it is gone: the one that is there aims');
  assert.strictEqual(A.markHand(null, [], false), null);
});

test('the marking ray stops on the first top it comes down on, else on the floor', () => {
  const table = { cx: 1, cy: 0, hx: 0.4, hy: 0.3, ang: 0, z: 0.74 };
  // from 1.4 m up at x 0.4, aiming down and forward along x: it comes down on the table (x 0.6 to 1.4) at 0.9
  const d = [0.6, 0, -0.8], hit = S.aimHit([0.4, 0, 1.4], d, [table]);
  const t = (1.4 - 0.74) / 0.8;
  assert.ok(Math.abs(hit.to[0] - (0.4 + 0.6 * t)) < 1e-9 && Math.abs(hit.z - 0.74) < 1e-9, `on the table at ${hit.to[0]}, ${hit.z}`);
  const miss = S.aimHit([0, 0, 1.4], [0.3, 0, -0.95], [table]);
  assert.ok(Math.abs(miss.z) < 1e-9 && Math.abs(miss.to[0] - 0.3 * 1.4 / 0.95) < 1e-9, 'short of the table: the floor');
  const under = S.aimHit([1, 0, 0.5], [0, 0.6, -0.8], [table]);
  assert.strictEqual(under.z, 0, 'from under the table: the floor under it');
  assert.strictEqual(S.aimHit([0, 0, 1.4], [1, 0, 0.01], [table]), null, 'not coming down: nothing');
});
