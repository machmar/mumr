// THE POINT A LEANED CONTROLLER STANDS ON: for a line-up by somebody who cannot see the crosses (docs/superpowers/specs/2026-12-31-vr-players-design.md,
// section 4). The end of its handle is put on a cross and the controller is leaned round in a circle. The end stays while everything else moves, so
// one point fits all the poses: the cross. Nobody has to know the controller's shape. No THREE and no DOM.
//
//   const P = new Pivot(); P.add(t (s), p, q)     the grip's place and turn (any one frame, z up); the last WINDOW s are kept
//   P.solve(last = WINDOW) -> { c: [x, y, z], t, rms, spread, secs } | null      over the last `last` seconds
//     c the point, t the same seen from the grip, rms how well it fits (m), spread how far round it was leaned (the smaller standard deviation of
//     the handle's flat direction: 0 when it was leaned one way only, 0.24 for a circle at 20 degrees)
//
// The sum: R_i t + p_i = c for every pose i. Without the means: (sum dR_i' dR_i) t = -sum dR_i' dp_i, then c = mean p + mean R t.
(function (M) {
  const WINDOW = 6, EVERY = 1 / 31;       // s; about 30 poses a second are enough

  const matOf = ([x, y, z, w]) => [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), 2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)];
  const apply = (R, v) => [0, 3, 6].map((r) => R[r] * v[0] + R[r + 1] * v[1] + R[r + 2] * v[2]);
  const det = (m) => m[0] * (m[4] * m[8] - m[5] * m[7]) - m[1] * (m[3] * m[8] - m[5] * m[6]) + m[2] * (m[3] * m[7] - m[4] * m[6]);

  class Pivot {
    constructor() { this.s = []; }
    clear() { this.s = []; }
    add(t, p, q) {
      const S = this.s;
      if (S.length && t - S[S.length - 1].t < EVERY) return;
      if (![t, ...p, ...q].every(Number.isFinite)) return;
      S.push({ t, p: p.slice(), R: matOf(q) });
      while (t - S[0].t > WINDOW) S.shift();
    }
    solve(last = WINDOW) {
      const end = this.s.length ? this.s[this.s.length - 1].t : 0, S = this.s.filter((k) => end - k.t <= last), n = S.length;
      if (n < 10) return null;
      const mp = [0, 0, 0], mR = new Array(9).fill(0);
      for (const k of S) { for (let i = 0; i < 3; i++) mp[i] += k.p[i] / n; for (let i = 0; i < 9; i++) mR[i] += k.R[i] / n; }
      const A = new Array(9).fill(0), b = [0, 0, 0];
      for (const k of S) for (let i = 0; i < 3; i++) for (let r = 0; r < 3; r++) {
        const di = k.R[r * 3 + i] - mR[r * 3 + i];
        b[i] -= di * (k.p[r] - mp[r]) / n;
        for (let j = 0; j < 3; j++) A[i * 3 + j] += di * (k.R[r * 3 + j] - mR[r * 3 + j]) / n;
      }
      const D = det(A);
      if (!(D > 1e-12)) return null;                                      // (not turned enough to say anything)
      const t = [0, 1, 2].map((c) => { const m = A.slice(); for (let r = 0; r < 3; r++) m[r * 3 + c] = b[r]; return det(m) / D; }), L = Math.hypot(...t);
      const e = apply(mR, t), c = [0, 1, 2].map((i) => mp[i] + e[i]);
      let err = 0, xx = 0, yy = 0, xy = 0;
      for (const k of S) {
        const v = apply(k.R, t);
        for (let i = 0; i < 3; i++) err += (v[i] + k.p[i] - c[i]) ** 2 / n;
        const x = (v[0] - e[0]) / L, y = (v[1] - e[1]) / L;
        xx += x * x / n; yy += y * y / n; xy += x * y / n;
      }
      const low = (xx + yy) / 2 - Math.sqrt(((xx - yy) / 2) ** 2 + xy * xy);
      return { c, t, rms: Math.sqrt(err), spread: Math.sqrt(Math.max(0, low)), secs: end - S[0].t };
    }
  }

  M.pivot = { Pivot, WINDOW };
})(typeof module !== 'undefined' ? (module.exports = require('./ns.js')) : (globalThis.MUMR = globalThis.MUMR || {}));
