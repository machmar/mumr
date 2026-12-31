// The point a leaned controller stands on (pivot.js), and taking the line-up's spots with it (align.js, lineup.js).
const test = require('node:test');
const assert = require('node:assert');
const M = require('../client/index.js');

// a made-up controller: the end of its handle is at T seen from the grip; it stands on `cross` and is leaned `deg` round in a circle (one turn in
// `turn` s), or as `lean(s)` says -> [azimuth, angle]. noise: [m, rad] at random (a fixed seed)
const T = [0.01, -0.02, -0.11], mul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const turned = (axis, a) => axis.map((v) => v * Math.sin(a / 2)).concat(Math.cos(a / 2));
function rng(seed) { let s = seed; return () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; }; }
function stand(cross, { deg = 20, turn = 3, noise = [0, 0], lean = null, slide = null, seed = 7 } = {}) {
  const r = rng(seed), g = () => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  return (s) => {
    const [az, a] = lean ? lean(s) : [2 * Math.PI * s / turn, deg * Math.PI / 180];
    let q = mul(turned([-Math.sin(az), Math.cos(az), 0], a), turned([0, 0, 1], 0.4));
    const e = M.align.quatApply(q, T), c = slide ? slide(s) : cross, p = [0, 1, 2].map((i) => c[i] - e[i] + noise[0] * g());
    const n = [g(), g(), g()].map((v) => v * noise[1] / 2); q = mul(n.concat(1), q); const l = Math.hypot(...q);
    return { id: 'right', p, q: q.map((v) => v / l), pinch: false };
  };
}
const NOISE = [0.001, 0.5 * Math.PI / 180], C = [1.2, 0.4, 0.0];
function feed(f, secs = 5) { const P = new M.pivot.Pivot(); for (let s = 0; s <= secs; s += 1 / 30) { const h = f(s); P.add(s, h.p, h.q); } return P.solve(); }
const off = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

test('leaned 20 degrees round: the cross to 2 mm', () => {
  for (const seed of [1, 2, 3, 4, 5]) { const r = feed(stand(C, { noise: NOISE, seed })); assert.ok(off(r.c, C) < 0.002, `${off(r.c, C) * 1000} mm`); assert.ok(r.rms < 0.004 && r.spread > 0.2, `${r.rms} ${r.spread}`); }
});
test('without noise: exact', () => { const r = feed(stand(C)); assert.ok(off(r.c, C) < 1e-6 && r.rms < 1e-6 && Math.abs(r.secs - 5) < 0.05); });
test('only turned on the spot, or leaned one way: not enough to tell', () => {
  const enough = (r) => !!r && r.spread >= 0.1;
  assert.ok(!enough(feed(stand(C, { lean: () => [0, 0], noise: NOISE }))), 'held still');
  const f = stand(C, { lean: () => [0, 0] }); assert.ok(!enough(feed((s) => { const h = f(s), q = turned([0, 0, 1], s), e = M.align.quatApply(q, T); return { p: C.map((v, i) => v - e[i]), q }; })), 'turned');
  assert.ok(!enough(feed(stand(C, { lean: (s) => [0.7, 0.35 * Math.sin(s * 2)], noise: NOISE }))), 'to and fro one way');
});
test('the end slid 3 cm half way: the leftover error says so', () => { assert.ok(feed(stand(C, { slide: (s) => (s < 2.5 ? C : [C[0] + 0.03, C[1], C[2]]) })).rms > 0.004); });

// ---- taking the spots. run(aligner, f, secs): every result that came
const DT = 1 / 72;
function run(A, f, secs) { const out = []; for (let s = 0; s < secs; s += DT) { const r = A.update(DT, [], [f(s)]); if (r) out.push(r); } return out; }
const lifted = (x, y) => stand([x, y, 0.5], { lean: () => [0, 0.1] });

test('two leaned spots line a player up; each needs the controller lifted first', () => {
  const A = new M.align.Aligner(), one = stand([0, 0, 0.01], { noise: NOISE });
  assert.deepEqual(run(A, one, 8), ['took1'], 'and it does not take spot 2 at the same place');
  run(A, lifted(0.7, 0), 1);
  assert.deepEqual(run(A, stand([1.5, 0, 0.01], { noise: NOISE, seed: 3 }), 12), ['took2']);
  assert.ok(Math.abs(A.frame.dist - 1.5) < 0.005 && Math.abs(A.frame.yaw) < 0.005 && Math.abs(A.frame.z - 0.01) < 0.005);
});
test('a controller leaned about in the air, or with its trigger pulled, takes nothing', () => {
  const A = new M.align.Aligner();
  assert.deepEqual(run(A, stand([0, 0, 1]), 10), []);
  const f = stand([0, 0, 0]); assert.deepEqual(run(A, (s) => Object.assign(f(s), { pinch: true }), 10), []);
});
test('an end that slides is said, and nothing is taken', () => {
  const A = new M.align.Aligner(), r = run(A, stand(null, { slide: (s) => [0.006 * s, 0, 0] }), 6);
  assert.ok(r.includes('slipped')); assert.equal(A.points[0], null);
});
test('a controller tip resting takes nothing, a fingertip still does', () => {
  const tip = (ctrl) => { const A = new M.align.Aligner(), t = Object.assign({ id: 'right', x: 0, y: 0, z: 0.02, pinch: false }, ctrl ? { ctrl: true } : {}); let got = null; for (let s = 0; s < 11; s += DT) got = A.update(DT, [t]) || got; return got; };
  assert.equal(tip(true), null); assert.equal(tip(false), 'took1');
  const src = M.hands.controller('right', [0, 0, 0], null, { q: [0, 0, 0, 1] }, [0, 0.1, 0]);
  assert.equal(M.hands.tips([src])[0].ctrl, true);
  assert.deepEqual(M.hands.stands([src, { id: 'left', points: [] }]), [{ id: 'right', p: [0, -0, 0.1], q: [0, 0, 0, 1], pinch: false }]);
});
test('the words are about the controller when that is what the player holds', () => {
  const S = { me: 0, doc: { checks: {} }, setLined() {}, setCheck() {} }, L = new M.lineup.LineUp(S, new M.align.Space(null, 0)), f = stand([0, 0, 0]);
  L.update(0, DT, [], [f(0)]); L.press('lineUp');
  assert.equal(L.note(), 'stand the controller on spot 1 and lean it round in a circle');
  for (let s = 0; s < 2; s += DT) L.update(s * 1000, DT, [], [f(s)]);
  assert.match(L.note(), /^keep leaning: \d+ %$/);
  assert.match(M.lineup.stateText(L.aligner.fields()[0], 0), /^keep leaning: \d+ %$/);
});
test('a slow circle (6 s a turn) after being put down takes the spot too', () => {
  const A = new M.align.Aligner(), f = stand([0, 0, 0], { turn: 6, noise: NOISE, slide: (s) => [0, 0, Math.max(0, 0.4 - s)] });
  assert.deepEqual(run(A, f, 8), ['took1']);
});
