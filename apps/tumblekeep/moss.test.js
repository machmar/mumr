// The moss on an overgrown hand (moss.js): a glove on the tracked hand that bends with every finger, spreads from the palm and wears off again, on the shared clock.
const { test } = require('node:test'), assert = require('node:assert');
const M = require('../../engine/client/index.js'), T = require('./moss.js'), Q = M.physics.quat;
// a right hand, open: the 25 joints of the hand model that the engine's cutouts use (m)
const HAND = [[0.0391, 0.0558, 0.0092], [0.02, 0.0198, -0.0189], [0.0048, -0.0034, -0.0358], [-0.0046, -0.0273, -0.0578], [-0.0098, -0.0359, -0.0687], [0.0321, 0.0266, -0.001], [0.0318, -0.0328, -0.0144], [0.0286, -0.078, -0.0129],
  [0.0264, -0.1021, -0.0115], [0.027, -0.1136, -0.0103], [0.0331, 0.0267, 0.0057], [0.0366, -0.0359, 0.0074], [0.0321, -0.0823, 0.0118], [0.0293, -0.1096, 0.0148], [0.0304, -0.1216, 0.0165], [0.0331, 0.0288, 0.0173], [0.0326, -0.0289, 0.0266],
  [0.0282, -0.0705, 0.0359], [0.025, -0.0961, 0.0423], [0.0242, -0.1078, 0.0447], [0.0297, 0.0217, 0.0322], [0.0254, -0.0181, 0.0442], [0.021, -0.0516, 0.0515], [0.0182, -0.0706, 0.0581], [0.0174, -0.0821, 0.0611]];
// ... and points all over the skin of its palm and wrist, as the engine's cutout has them (mm)
const PALM = [[1, -15, -21], [41, 74, 37], [27, -6, 55], [54, 24, -8], [48, -46, 8], [8, 36, 18], [39, 75, -16], [13, 28, -32], [46, 31, 38], [41, -21, -24], [15, -24, 16], [51, -5, 20], [60, 55, 12], [18, 78, 13], [20, -2, -44], [37, -33, 40], [12, 21, 46], [-5, 15, -9], [18, 48, -7], [17, -39, -23], [7, -4, 34], [41, 45, -20], [23, 55, 34], [37, 9, -28], [-5, 10, -36], [52, -22, 0], [9, -4, 2], [44, -44, -16], [43, 8, 43], [51, 1, -8], [13, -25, -6], [7, 15, 14], [13, -22, 53], [57, 34, 13], [52, 16, 22], [43, 53, 39], [3, 34, -10], [48, -26, 24], [41, -12, 41], [17, 56, 15], [20, -21, -31], [59, 68, -3], [27, 39, 45], [56, 69, 26], [58, 47, -5], [23, 69, -8], [57, 47, 29], [12, 2, 50], [31, 17, 50], [9, 32, 34], [12, -26, 32], [33, -35, -27], [21, 70, 28], [6, 14, 30], [-9, -5, -32], [54, 7, 9], [27, 32, -26], [-4, 22, -26], [9, 16, -41], [14, -8, 16]];
const add = (a, b) => a.map((v, i) => v + b[i]), sub = (a, b) => a.map((v, i) => v - b[i]), len = (a) => Math.hypot(...a), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => a.map((v) => v / len(a));
// a finger (the joints first to first + 4) bent towards the palm by a at each of its three knuckles
function bend(joints, first, a) {
  const out = joints.map((j) => j.slice()), axis = unit(sub(joints[6], joints[21]));
  for (let k = first + 1; k < first + 4; k++) for (let j = k + 1; j <= first + 4; j++) out[j] = add(out[k], Q.rotate(Q.fromAxisAngle(axis, a), sub(out[j], out[k])));
  return out;
}
const fist = [5, 10, 15, 20].reduce((h, f) => bend(h, f, 1.2), HAND), far = (a, b) => Math.max(...a.map((x, i) => len(sub(x.p, b[i].p))));
const inside = (p, l) => len(Q.rotate(Q.conj(l.q), sub(p, l.p)).map((v, i) => v / (l.s[i] * T.MOSS.SOLID))) < 1;

test('the moss bends with the fingers: bend the index and the moss on it goes with it, the rest stays; it follows the hand wherever it goes and turns', () => {
  const open = T.mossOn({ joints: HAND }), bent = T.mossOn({ joints: bend(HAND, 5, 1.2) }); assert.strictEqual(open.length, bent.length);
  const tip = open.map((l, i) => [len(sub(l.p, HAND[9])), i]).sort((a, b) => a[0] - b[0])[0][1], at = bend(HAND, 5, 1.2)[9];
  assert.ok(len(sub(bent[tip].p, at)) < 0.015, 'the moss at its tip is at its tip still'); assert.ok(len(sub(bent[tip].p, open[tip].p)) > 0.05);
  open.forEach((l, i) => { if (HAND.every((j, n) => (n > 5 && n < 10) || len(sub(l.p, j)) > 0.001) && len(sub(l.p, HAND[17])) < 0.02) assert.ok(len(sub(l.p, bent[i].p)) < 0.001, 'the ring finger did not move'); });
  const turn = Q.fromAxisAngle(unit([1, 2, 3]), 1.1), moved = T.mossOn({ joints: fist.map((j) => add(Q.rotate(turn, j), [5, 6, 7])) }), here = T.mossOn({ joints: fist });
  assert.ok(far(here.map((l) => ({ p: add(Q.rotate(turn, l.p), [5, 6, 7]) })), moved) < 1e-6);
  for (const [i, l] of here.entries()) { const a = Q.rotate(turn, Q.rotate(l.q, [0, 0, 1])), b = Q.rotate(moved[i].q, [0, 0, 1]); assert.ok(len(sub(a, b)) < 1e-6, `lump ${i} turns with the hand`); }
});
test('closing the fingers all the way, no lump jumps or flips over', () => {
  let was = null; for (let a = 0; a <= 1.65; a += 0.01) {
    const now = T.mossOn({ joints: [5, 10, 15, 20].reduce((h, f) => bend(h, f, a), HAND) });
    if (was) now.forEach((l, i) => { assert.ok(len(sub(l.p, was[i].p)) < 0.006, `lump ${i} at ${a}`); for (const x of [[1, 0, 0], [0, 1, 0]]) assert.ok(len(sub(Q.rotate(l.q, x), Q.rotate(was[i].q, x))) < 0.05, `lump ${i} turns at ${a}`); });
    was = now;
  }
});
test('it covers the whole hand, as thick as it looks in the camera picture and to the ends of its fingers, open and as a fist: nothing of the table is seen through a gap', () => {
  // (how thick the fingers of the engine's cutout are (m, half) from the knuckle to the tip, and how far they reach past the tracked tip: xr/handmask.js)
  const REACH = 0.024, R = (first, i) => (first === 1 ? [0.0145, 0.013, 0.012] : [0.0135, 0.012, 0.0107, 0.0103])[i] * (first === 20 ? 0.92 : 1);
  for (const [name, hand, m] of [['open', HAND, 1], ['a fist', fist, 1], ['a left hand', HAND, -1]]) {
    const J = hand.map(([x, y, z]) => [m * x, y, z]);      // (a left hand is a right one in a mirror)
    const moss = T.mossOn({ joints: J }), bare = PALM.filter(([x, y, z]) => (hand === HAND || y > -40) && !moss.some((l) => inside([m * x, y, z].map((v) => v / 1000), l))).map((p) => `the palm at ${p}`);      // (past the knuckles the skin goes with the fingers)
    for (const [first, n] of [[1, 4], [5, 5], [10, 5], [15, 5], [20, 5]]) {
      const end = add(J[first + n - 1], unit(sub(J[first + n - 1], J[first + n - 2])).map((v) => v * (REACH - R(first, n - 2)))), chain = Array.from({ length: n - 1 }, (_, i) => [J[first + 1 + i], R(first, i)]).concat([[end, R(first, n - 2)]]);
      for (let k = 1; k < chain.length; k++) {
        const [[a, r0], [b, r1]] = [chain[k - 1], chain[k]], d = unit(sub(b, a)), x = unit(cross(d, Math.abs(d[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0])), y = cross(d, x);
        for (let f = 0; f <= 1; f += 0.125) for (let u = 0; u < 6.28; u += 0.52) { const r = (r0 + (r1 - r0) * f), p = a.map((v, i) => v + (b[i] - v) * f + r * (Math.cos(u) * x[i] + Math.sin(u) * y[i])); if (!moss.some((l) => inside(p, l))) bare.push(`${first}, bone ${k} at ${f}`); }
      }
    }
    assert.deepStrictEqual([...new Set(bare)], [], name);
  }
});
test('it spreads from the palm to the fingertips and wears off from the tips back to the palm, from the shared clock alone', () => {
  const m = { from: 50000, secs: 10 }, at = (s) => T.mossCover(m, 50000 + 1000 * s), PALM = 11, TIP = 14;
  assert.ok(at(-1).every((v) => v === 0) && at(0).every((v) => v === 0)); assert.ok(at(0.45)[PALM] > 0.5 && at(0.45)[TIP] === 0, 'the palm first'); assert.ok(at(1.2).every((v) => v === 1), 'all of it'); assert.ok(at(8.5).every((v) => v === 1));
  assert.ok(at(9.5)[PALM] > 0.5 && at(9.5)[TIP] === 0, 'the palm last'); assert.ok(at(10).every((v) => v === 0) && at(12).every((v) => v === 0));
  let was = at(0); for (let s = 0.05; s < 5; s += 0.05) { const now = at(s); now.forEach((v, i) => assert.ok(v >= was[i], 'never back while it grows')); was = now; }
  // the cutout gives way only where the moss is already as thick as it gets there, or nearly: the hand is never bare for a moment
  for (let s = 0; s < 10; s += 0.02) at(s).forEach((v, i) => { if (v > 0.5) assert.ok(T.mossSize(m, 50000 + 1000 * s, T.MOSS.WAY[i]) > 0.7, `joint ${i} at ${s} s`); });
});
test('a controller is overgrown too, round where it is held; a hand has few enough lumps to draw', () => {
  // (its fingers stay fingers: held apart, there is air between them)
  const spread = T.mossOn({ joints: HAND }).filter((l) => len(sub(l.p, HAND[8])) < 0.02 || len(sub(l.p, HAND[13])) < 0.02); assert.ok(spread.every((l) => Math.min(...l.s) < 0.016));
  const c = T.mossOn({ points: [{ name: 'index', x: 0, y: 0, z: 1 }, { name: 'palm', x: 1, y: 2, z: 3 }], q: [0, 0, 0, 1] }); assert.ok(c.length >= 8 && c.every((l) => len(sub(l.p, [1, 2, 3])) < 0.06));
  assert.ok(T.mossOn({ joints: HAND }).length <= T.MOSS.MOST && c.length <= T.MOSS.MOST);
});
