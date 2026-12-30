// The moss on an overgrown hand (state.numb): a glove on the tracked hand as it is now, so it bends with every finger, laid out from the hand's joints alone, the same on every page (Rule 1). It spreads from the
// palm to the fingertips, and wears off from the tips back to the palm, by the clock everybody shares. No THREE, no DOM (nature.js draws it; app.js tells the engine which parts of the hand it covers).
//   mossOn(source: a hand's joints, or a controller's points) -> its lumps [{ p, q (its long axis is x), s: half sizes, way: how far from the palm it is, along the hand, tone: how light its green is }], always as many, in the same order
//   mossSize(m, clock, way) -> 0..1 how far the moss that far from the palm has grown; m: state.numb's { from (ms), secs }      mossCover(m, clock) -> for each of the 25 joints, 0..1: how much of the hand is hidden there
(function (T) {
  const M = typeof module !== 'undefined' ? require('../../engine/client/index.js') : globalThis.MUMR, Q = M.physics.quat;
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mix = (a, b, f) => a.map((v, i) => v + (b[i] - v) * f), clamp = (v) => Math.max(0, Math.min(1, v)), rnd = (n, i) => { const x = Math.sin(n * 12.9898 + i * 78.233) * 43758.5453; return x - Math.floor(x); };
  // WAY: m from the middle of the palm to each joint, on any hand (measured along the hand, not through the air: a finger that bends stays covered). SPREAD: s a metre of it takes, SWELL: s a lump takes to grow.
  // SOLID: the part of a lump that is filled all round, between its bumps. MOST: lumps on one hand. PAST: how far past the tracked tip the finger in the camera picture ends (the engine's cutout, xr/handmask.js)
  const MOSS = { SPREAD: 5, SWELL: 0.25, SOLID: 0.86, MOST: 116, PAST: 0.024,
    WAY: [0.06, 0.05, 0.045, 0.07, 0.09, 0.05, 0.04, 0.075, 0.1, 0.12, 0.045, 0.035, 0.075, 0.105, 0.125, 0.045, 0.04, 0.075, 0.1, 0.12, 0.05, 0.045, 0.07, 0.09, 0.105],
    // how thick it is round each joint (m, half): the hand as the engine's cutout has it, and a little more
    THICK: [0.0295, 0.031, 0.0225, 0.0178, 0.016, 0.0315, 0.0225, 0.0152, 0.0138, 0.0132, 0.032, 0.0238, 0.0158, 0.0141, 0.0132, 0.0305, 0.0243, 0.0166, 0.0138, 0.0138, 0.0315, 0.0212, 0.0138, 0.0126, 0.0127] };
  // the hand's bones as [from joint, to joint, lumps]; 'end': past a fingertip; 'arm': back from the wrist, two beside each other. The last ones close the palm between two fingers and the web of the thumb
  const BONES = [[0, 'arm', 2, 0.013], [0, 'arm', 2, -0.013], [0, 1, 1], [1, 2, 3], [2, 3, 2], [3, 4, 2], [4, 'end', 1]];
  for (const f of [5, 10, 15, 20]) BONES.push([0, f, 1], [f, f + 1, 4], [f + 1, f + 2, 4], [f + 2, f + 3, 2], [f + 3, f + 4, 2], [f + 4, 'end', 1]);
  BONES.push([2, 6, 2], [1, 5, 1], [1, 6, 2]);
  // the joints lie nearer the back of the hand: so far towards the palm (m) is the middle of its flesh there
  const PAD = { 1: 0.009, 2: 0.004 }; for (const f of [5, 10, 15, 20]) { PAD[f] = 0.0015; PAD[f + 1] = 0.003; }
  const TUFTS = 40;
  // the shortest turn from direction a to direction b (unit)
  const turnTo = (a, b) => { const w = 1 + a[0] * b[0] + a[1] * b[1] + a[2] * b[2], q = w < 1e-6 ? [0, 0, 1, 0] : [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0], w], l = Math.hypot(...q); return q.map((v) => v / l); };

  function mossOn(h) {
    const J = h.joints && h.joints.length >= 25 ? h.joints : null, hand = M.physics.handQuat(h) || [0, 0, 0, 1], out = [];
    if (!J) {      // (a controller: a ball of moss where it is held)
      const a = (h.points || []).find((p) => p.name === 'palm') || h.points[0], at = [a.x, a.y, a.z];
      for (let i = 0; i < 16; i++) out.push({ p: Q.rotate(hand, [0, 1, 2].map((k) => 0.05 * (rnd(3 + i, k) - 0.5))).map((v, k) => v + at[k]), q: hand, s: [0.022, 0.022, 0.019], way: 0.04 * rnd(i, 9), tone: 0.7 + 0.6 * rnd(i, 8) });
      return out;
    }
    // (the palm's side of the hand is where the thumb's root is: a left hand is a right one in a mirror)
    const ahead = Q.rotate(hand, [1, 0, 0]), side = Q.rotate(hand, [0, 1, 0]), up = Q.rotate(hand, [0, 0, 1]), t = sub(J[1], J[5]), down = up.map((v) => (t[0] * up[0] + t[1] * up[1] + t[2] * up[2] < 0 ? -v : v));
    const at0 = J.map((j, i) => (PAD[i] ? j.map((v, k) => v + PAD[i] * down[k]) : j)), bones = []; for (const [a, b, n, aside] of BONES) {
      const from = aside ? at0[a].map((v, i) => v + aside * side[i]) : at0[a], r = MOSS.THICK[a], arm = b === 'arm', past = arm ? ahead.map((v) => -v) : b === 'end' ? sub(from, at0[a - 1]) : null, to = past ? from.map((v, i) => v + (past[i] / (Math.hypot(...past) || 1)) * (arm ? 0.024 : MOSS.PAST - 0.35 * r)) : at0[b], d = sub(to, from), l = Math.hypot(...d) || 1e-6;
      // (turned with the hand; along a finger each bone from the one before it, so that a closed fist turns nothing over)
      const u = d.map((v) => v / l), before = bones.length && bones[bones.length - 1], on = before && before.b === a ? before : { u: ahead, q: hand };
      bones.push({ b, u, from, to, n, l, r, r1: past ? r : MOSS.THICK[b], w: MOSS.WAY[a], w1: past ? MOSS.WAY[a] : MOSS.WAY[b], q: arm ? hand : Q.mul(turnTo(on.u, u), on.q) });
    }
    const at = (o, f) => ({ p: mix(o.from, o.to, f), q: o.q, r: o.r + (o.r1 - o.r) * f, way: o.w + (o.w1 - o.w) * f });
    for (const o of bones) for (let i = 0; i < o.n; i++) { const x = at(o, (i + 0.5) / o.n); const r = x.r * (1 + 0.08 * rnd(out.length, 4)), turn = 6.283 * rnd(out.length, 6); out.push({ p: x.p, q: Q.mul(x.q, Q.fromAxisAngle([1, 0, 0], turn)), s: [Math.max(r, (0.68 * o.l) / o.n), r, r], way: x.way, tone: 0.7 + 0.35 * rnd(out.length, 7) }); }
    // small tufts that stand out of it, each at its own place on its bone and round it
    for (let i = 0; i < TUFTS; i++) {
      const o = bones[(i * 7) % bones.length], x = at(o, rnd(i, 1)), u = 6.283 * rnd(i, 2), r = 0.0045 + x.r * (0.12 + 0.12 * rnd(i, 3)), e = Q.rotate(o.q, [0, Math.cos(u) * x.r * 0.92, Math.sin(u) * x.r * 0.92]);
      out.push({ p: x.p.map((v, k) => v + e[k]), q: Q.mul(o.q, Q.fromAxisAngle([1, 0, 0], u)), s: [r * 1.3, r, r], way: x.way, tone: 1.1 + 0.5 * rnd(i, 8) });
    }
    return out;
  }
  function mossSize(m, clock, way) { const t = (clock - m.from) / 1000; return clamp((Math.min(t, m.secs - t) - MOSS.SPREAD * way) / MOSS.SWELL); }
  // (only where the moss is about as thick as the hand already: before that it would let the table be seen through the hand)
  const mossCover = (m, clock) => MOSS.WAY.map((w) => clamp((mossSize(m, clock, w) - 0.75) / 0.25));
  Object.assign(T, { MOSS, mossOn, mossSize, mossCover });
})(typeof module !== 'undefined' ? module.exports : (globalThis.TUMBLE = globalThis.TUMBLE || {}));
