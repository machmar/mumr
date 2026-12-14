// Working out how a camera's lens bends straight lines (lens.js: a1, a2) from pictures of the marker board that the screen shows (screencodes.js). No THREE and no DOM.
//
// The board is flat and its layout is known, so the corners of its markers seen through a perfect (pinhole) camera are a plane homography of the board's corners. A lens spoils that:
// the picture's corners are not a homography of the board's. For a candidate lens the picture corners of each snapshot are taken to ideal points (lens.toIdeal), a homography is fitted to
// them by least squares (webcam.homography), and the **reprojection errors in pixels** are summed over all snapshots. Levenberg-Marquardt over (a1, a2) minimises that, from several
// starting lenses. The focal length does not enter (lens.js normalises by the picture's diagonal), so the field of view is a by-product: webcam.fovFromPlane on the ideal points of each
// snapshot (it needs views that are not face-on), the median of the snapshots that give one; the page only shows it as a cross-check against the sheet.
//
//   fit(snapshots, { W, H, board })  snapshots: [{ markers: [{ id, corners: [[u, v] x 4] }] }] (the detector's output, the picture's own pixels); board: the layout that was on the screen
//                                    (screencodes.board(...)) -> { ok: true, a1, a2, rmsBefore, rmsAfter, fovDeg | null, n, why } | { ok: false, why }
//                                    `why` on an ok answer is 'no measurable distortion' when the lens made no real difference (a1 = a2 = 0 is then returned)
//   diversity(snapshots, { W, H, board })  -> { ok, why, usable }: at least 5 snapshots with at least 12 markers each, taken at distances that differ by a quarter, and with
//                                    markers that reach towards the edges of the picture (a lens shows at the edges)
(function (M) {
  const WC = () => M.webcam, LN = () => M.lens, SC = () => M.screencodes;
  const MIN_MARKERS = 12, MIN_SNAPSHOTS = 5, MIN_RATIO = 1.25, MIN_REACH = 0.5;
  const STARTS = [[0, 0], [-0.1, 0], [0.1, 0], [-0.2, 0.05], [0.2, -0.05], [-0.3, 0.1]];
  const median = (a) => { const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

  // what each snapshot gives: the board's corners and the picture's corners that go with them, for the markers the board has
  function prepare(snapshots, board) {
    const byId = new Map((board && board.markers ? board.markers : []).map((m) => [m.id, m])), out = [];
    for (const s of Array.isArray(snapshots) ? snapshots : []) {
      const src = [], dst = [], sides = [];
      for (const m of s && Array.isArray(s.markers) ? s.markers : []) {
        const b = byId.get(m && m.id);
        if (!b || !Array.isArray(m.corners) || m.corners.length !== 4 || !m.corners.every((p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite))) continue;
        for (let i = 0; i < 4; i++) { src.push(SC().cornerPoint(b, i)); dst.push(m.corners[i]); }
        sides.push((Math.hypot(m.corners[1][0] - m.corners[0][0], m.corners[1][1] - m.corners[0][1]) + Math.hypot(m.corners[3][0] - m.corners[0][0], m.corners[3][1] - m.corners[0][1])) / 2);
      }
      if (src.length >= MIN_MARKERS * 4) out.push({ src, dst, side: median(sides) });
    }
    return out;
  }

  function diversity(snapshots, opts) {
    const data = prepare(snapshots, opts.board), W = opts.W, H = opts.H, R = 0.5 * Math.hypot(W, H);
    const total = Array.isArray(snapshots) ? snapshots.length : 0;
    if (data.length < MIN_SNAPSHOTS) return { ok: false, usable: data.length, why: total < MIN_SNAPSHOTS ? `At least ${MIN_SNAPSHOTS} snapshots are needed (there are ${total})` : `At least ${MIN_SNAPSHOTS} snapshots with ${MIN_MARKERS} markers or more are needed (${data.length} of ${total} have that many)` };
    const sides = data.map((d) => d.side);
    if (Math.max(...sides) < MIN_RATIO * Math.min(...sides)) return { ok: false, usable: data.length, why: 'The snapshots are alike: move the camera nearer, and then farther, between them' };
    let reach = 0;
    for (const d of data) for (const p of d.dst) reach = Math.max(reach, Math.hypot(p[0] - W / 2, p[1] - H / 2) / R);
    if (reach < MIN_REACH) return { ok: false, usable: data.length, why: 'The markers never come near the edges of the picture: bring the camera nearer, so that the board reaches the edges' };
    return { ok: true, usable: data.length, why: null };
  }

  // the residuals (dx, dy for every corner of every snapshot) for a lens, or null when the lens is not a lens
  function residuals(data, W, H, a1, a2) {
    const lens = { a1, a2, W, H };
    if (!LN().valid(lens)) return null;
    const res = [];
    for (const d of data) {
      const ideal = d.dst.map((p) => LN().toIdeal(lens, p[0], p[1])), Hm = WC().homography(d.src, ideal);
      if (!Hm) return null;
      for (let i = 0; i < d.src.length; i++) { const q = WC().applyH(Hm, d.src[i][0], d.src[i][1]); res.push(q[0] - ideal[i][0], q[1] - ideal[i][1]); }
    }
    return res;
  }
  const sumsq = (r) => { let s = 0; for (const v of r) s += v * v; return s; };

  function lm(data, W, H, start) {
    let th = start.slice(), r = residuals(data, W, H, th[0], th[1]);
    if (!r) return null;
    let c = sumsq(r), lam = 1e-3;
    for (let it = 0; it < 60; it++) {
      const h = 1e-5, J = [0, 1].map((k) => { const t = th.slice(); t[k] += h; const rk = residuals(data, W, H, t[0], t[1]); return rk ? rk.map((v, i) => (v - r[i]) / h) : null; });
      if (!J[0] || !J[1]) break;
      const a = sumsq(J[0]), b = J[0].reduce((s, v, i) => s + v * J[1][i], 0), d = sumsq(J[1]);
      const g0 = J[0].reduce((s, v, i) => s + v * r[i], 0), g1 = J[1].reduce((s, v, i) => s + v * r[i], 0);
      let moved = false;
      for (let tries = 0; tries < 12 && !moved; tries++) {
        const A = a * (1 + lam), D = d * (1 + lam), det = A * D - b * b;
        if (Math.abs(det) < 1e-30) { lam *= 10; continue; }
        const s0 = -(D * g0 - b * g1) / det, s1 = -(A * g1 - b * g0) / det, t = [th[0] + s0, th[1] + s1], rt = residuals(data, W, H, t[0], t[1]);
        if (rt && sumsq(rt) < c) { th = t; r = rt; const was = c; c = sumsq(rt); lam = Math.max(lam / 3, 1e-9); moved = Math.abs(s0) + Math.abs(s1) > 1e-10 || was - c > 1e-12; if (Math.abs(s0) + Math.abs(s1) < 1e-9) return { th, c }; }
        else lam *= 4;
      }
      if (!moved) break;
    }
    return { th, c };
  }

  // ---- THE FIELD OF VIEW FROM ALL SNAPSHOTS AT ONCE (2026-12-14: the angle from each snapshot alone, then their median, came out anywhere from 63 to 72
  // degrees for one webcam: a snapshot that faces the camera nearly square says almost nothing about the focal length, and its closed-form answer is wild).
  // One focal length f (pixels; the middle of the picture is the axis, pixels are square) and, for each snapshot, where the board was (a turn, Rodrigues, and
  // a shift) are fitted to every marker corner of every snapshot together by Levenberg-Marquardt, the lens (a1, a2) as the fit above found it. The board's own
  // size does not matter (a board twice as big twice as far looks the same: the shifts take it). Its spread (sigmaDeg) comes from the fit's own residuals:
  // views that are not tilted give a wide one, and the page then asks for more tilt.
  const rot = (w) => {                                                     // a Rodrigues vector -> the 3 x 3 turn, row by row
    const th = Math.hypot(w[0], w[1], w[2]);
    if (th < 1e-12) return [1, -w[2], w[1], w[2], 1, -w[0], -w[1], w[0], 1];
    const k = w.map((v) => v / th), c = Math.cos(th), s = Math.sin(th), C = 1 - c;
    return [c + k[0] * k[0] * C, k[0] * k[1] * C - k[2] * s, k[0] * k[2] * C + k[1] * s,
      k[1] * k[0] * C + k[2] * s, c + k[1] * k[1] * C, k[1] * k[2] * C - k[0] * s,
      k[2] * k[0] * C - k[1] * s, k[2] * k[1] * C + k[0] * s, c + k[2] * k[2] * C];
  };
  const unrot = (R) => {                                                   // the 3 x 3 turn -> its Rodrigues vector
    const c = Math.max(-1, Math.min(1, (R[0] + R[4] + R[8] - 1) / 2)), th = Math.acos(c);
    if (th < 1e-9) return [0, 0, 0];
    const s = 2 * Math.sin(th);
    return [(R[7] - R[5]) / s * th, (R[2] - R[6]) / s * th, (R[3] - R[1]) / s * th];
  };
  // a snapshot's pose from its homography (board -> ideal picture, centred) for a focal length f: K^-1 H = [r1 r2 t] up to scale
  function poseFrom(Hm, f) {
    const c = (i) => [Hm[i] / f, Hm[3 + i] / f, Hm[6 + i]], n = (v) => Math.hypot(v[0], v[1], v[2]);
    let r1 = c(0), r2 = c(1), t = c(2);
    const l = 2 / (n(r1) + n(r2)); r1 = r1.map((v) => v * l); r2 = r2.map((v) => v * l); t = t.map((v) => v * l);
    if (t[2] < 0) { r1 = r1.map((v) => -v); r2 = r2.map((v) => -v); t = t.map((v) => -v); }
    const u1 = r1.map((v) => v / n(r1)), d = u1[0] * r2[0] + u1[1] * r2[1] + u1[2] * r2[2], u2a = r2.map((v, i) => v - d * u1[i]), u2 = u2a.map((v) => v / n(u2a));
    const u3 = [u1[1] * u2[2] - u1[2] * u2[1], u1[2] * u2[0] - u1[0] * u2[2], u1[0] * u2[1] - u1[1] * u2[0]];
    return unrot([u1[0], u2[0], u3[0], u1[1], u2[1], u3[1], u1[2], u2[2], u3[2]]).concat(t);
  }
  // residuals of one snapshot in the camera's own picture (pixels): the board's corners through its pose p = [w (3), t (3)], the focal length f and the lens
  // (ideal -> picture, lens.js toPicture), less where the detector saw them
  function viewRes(v, f, p, lens, out, o) {
    const R = rot(p), W = lens.W, H = lens.H;
    for (let i = 0; i < v.src.length; i++) {
      const X = v.src[i][0], Y = v.src[i][1], xc = R[0] * X + R[1] * Y + p[3], yc = R[3] * X + R[4] * Y + p[4], zc = R[6] * X + R[7] * Y + p[5];
      const q = zc > 1e-9 ? LN().toPicture(lens, W / 2 + f * xc / zc, H / 2 + f * yc / zc) : null;
      out[o++] = q ? q[0] - v.dst[i][0] : 1e3; out[o++] = q ? q[1] - v.dst[i][1] : 1e3;
    }
    return o;
  }
  // solve A x = b (A n x n, symmetric positive, row by row) by Gaussian elimination; null when singular
  function solve(A, b, n) {
    const M2 = A.map((row, i) => row.concat([b[i]]));
    for (let c = 0; c < n; c++) {
      let piv = c; for (let r = c + 1; r < n; r++) if (Math.abs(M2[r][c]) > Math.abs(M2[piv][c])) piv = r;
      if (Math.abs(M2[piv][c]) < 1e-18) return null;
      [M2[c], M2[piv]] = [M2[piv], M2[c]];
      for (let r = c + 1; r < n; r++) { const k = M2[r][c] / M2[c][c]; if (k) for (let j = c; j <= n; j++) M2[r][j] -= k * M2[c][j]; }
    }
    const x = new Array(n);
    for (let r = n - 1; r >= 0; r--) { let s = M2[r][n]; for (let j = r + 1; j < n; j++) s -= M2[r][j] * x[j]; x[r] = s / M2[r][r]; }
    return x;
  }
  // G global parameters: s = f / W, a1, a2 (the lens is fitted with the focal length: one held fixed where the first fit put it pulls the focal length off)
  const G = 3;
  function focal(data, W, H, lens0, startDeg) {
    const views = data.map((d) => ({ src: d.src, dst: d.dst, ideal: d.dst.map((p) => { const q = LN().toIdeal(lens0, p[0], p[1]); return [q[0] - W / 2, q[1] - H / 2]; }) }));
    views.forEach((v) => { v.Hm = WC().homography(v.src, v.ideal); });
    if (views.some((v) => !v.Hm)) return null;
    const m = views.reduce((s, v) => s + v.src.length * 2, 0), nv = views.length, np = G + 6 * nv;
    const fOf = (deg) => (W / 2) / Math.tan((deg * Math.PI) / 360);
    const lensOf = (g) => ({ a1: g[1], a2: g[2], W, H });
    const resAll = (g, poses) => { const out = new Float64Array(m), L = lensOf(g); let o = 0; views.forEach((v, k) => { o = viewRes(v, g[0] * W, poses[k], L, out, o); }); return out; };
    const cost = (r) => { let c = 0; for (const x of r) c += x * x; return c; };
    let best = null;
    for (const deg of startDeg) {
      let g = [fOf(deg) / W, lens0.a1 || 0, lens0.a2 || 0], poses = views.map((v) => poseFrom(v.Hm, g[0] * W)), r = resAll(g, poses), c = cost(r), lam = 1e-3;
      for (let it = 0; it < 80; it++) {
        // the Jacobian, one column at a time: the focal length and the lens touch every residual, a snapshot's pose only its own
        const cols = [], h = 1e-6;
        for (let j = 0; j < G; j++) { const g2 = g.slice(); g2[j] += h; const rp = resAll(g2, poses); cols.push({ k: j, d: rp.map((v, i) => (v - r[i]) / h), from: 0, to: m }); }
        let o = 0;
        const L = lensOf(g);
        views.forEach((v, k) => {
          const len = v.src.length * 2;
          for (let j = 0; j < 6; j++) {
            const p2 = poses[k].slice(), hh = j < 3 ? 1e-6 : 1e-6 * Math.max(1, Math.abs(poses[k][5])); p2[j] += hh;
            const part = new Float64Array(len); viewRes(v, g[0] * W, p2, L, part, 0);
            cols.push({ k: G + 6 * k + j, d: part.map((x, i) => (x - r[o + i]) / hh), from: o, to: o + len });
          }
          o += len;
        });
        const A = Array.from({ length: np }, () => new Array(np).fill(0)), grad = new Array(np).fill(0);
        for (const a of cols) {
          for (let i = a.from; i < a.to; i++) grad[a.k] += a.d[i - a.from] * r[i];
          for (const b of cols) {
            const lo = Math.max(a.from, b.from), hi = Math.min(a.to, b.to);
            if (lo >= hi || b.k < a.k) continue;
            let sum = 0; for (let i = lo; i < hi; i++) sum += a.d[i - a.from] * b.d[i - b.from];
            A[a.k][b.k] = sum; A[b.k][a.k] = sum;
          }
        }
        let moved = false;
        for (let tries = 0; tries < 10 && !moved; tries++) {
          const Ad = A.map((row, i) => row.map((v, j) => (i === j ? v * (1 + lam) + 1e-12 : v))), step = solve(Ad, grad.map((v) => -v), np);
          if (!step) { lam *= 10; continue; }
          const g2 = g.map((v, j) => v + step[j]), p2 = poses.map((p, k) => p.map((v, j) => v + step[G + 6 * k + j]));
          if (!(g2[0] > 0.05 && g2[0] < 20) || !LN().valid(lensOf(g2))) { lam *= 10; continue; }
          const r2 = resAll(g2, p2), c2 = cost(r2);
          if (c2 < c) { const done = c - c2 < 1e-10 * c; g = g2; poses = p2; r = r2; c = c2; lam = Math.max(lam / 3, 1e-9); moved = !done; }
          else lam *= 4;
        }
        if (!moved || it === 79) {
          // the spread of the focal length: the fit's variance per residual times the inverse of the normal matrix (its first entry)
          const sig2 = c / Math.max(1, m - np), e0 = new Array(np).fill(0); e0[0] = 1;
          const inv0 = solve(A.map((row) => row.slice()), e0, np), sdS = inv0 ? Math.sqrt(Math.max(0, inv0[0] * sig2)) : Infinity;
          const f = g[0] * W, fovDeg = (2 * Math.atan((W / 2) / f) * 180) / Math.PI, dDeg = ((2 * (W / 2)) / (f * f + (W / 2) * (W / 2))) * (180 / Math.PI) * sdS * W;
          const out = { fovDeg, sigmaDeg: dDeg, a1: g[1], a2: g[2], rms: Math.sqrt(c / (m / 2)), c };
          if (!best || c < best.c) best = out;
          break;
        }
      }
    }
    return best;
  }

  function fit(snapshots, opts) {
    const W = opts && opts.W, H = opts && opts.H, board = opts && opts.board;
    if (!(W > 0 && H > 0) || !board || !Array.isArray(board.markers)) return { ok: false, why: 'The picture and the board are not known' };
    const div = diversity(snapshots, { W, H, board });
    if (!div.ok) return { ok: false, why: div.why };
    const data = prepare(snapshots, board), count = data.reduce((s, d) => s + d.src.length, 0);
    const rms = (r) => Math.sqrt(sumsq(r) / count);                // (per corner: the distance in pixels)
    const r0 = residuals(data, W, H, 0, 0);
    if (!r0) return { ok: false, why: 'The markers cannot be fitted to a flat board: is the board the one that was on the screen?' };
    let best = null;
    for (const s of STARTS) { const f = lm(data, W, H, s); if (f && (!best || f.c < best.c)) best = f; }
    if (!best) return { ok: false, why: 'The lens could not be worked out from these snapshots' };
    const before = rms(r0), after = Math.sqrt(best.c / count);
    const real = Math.abs(best.th[0]) >= 0.01 || Math.abs(best.th[1]) >= 0.01;
    const better = after < 0.85 * before && before - after > 0.3;
    let a1 = best.th[0], a2 = best.th[1], why = null;
    if (!real || !better) { a1 = 0; a2 = 0; why = 'no measurable distortion'; }
    if (Math.abs(a1) >= LN().LIMIT || Math.abs(a2) >= LN().LIMIT) return { ok: false, why: 'The distortion came out larger than a lens can have: the markers were probably misread. Try again with a steadier hand.' };
    const lens = { a1, a2, W, H }, fovs = [];
    for (const d of data) {
      const f = WC().fovFromPlane(d.src.map((p, i) => { const q = LN().toIdeal(lens, d.dst[i][0], d.dst[i][1]); return [p[0], p[1], q[0], q[1]]; }), W, H);
      if (Number.isFinite(f)) fovs.push(f * 180 / Math.PI);
    }
    // the field of view: all snapshots fitted together (focal above), started from the snapshots' own guesses and from a few usual angles; the per-snapshot
    // median only when that fit fails
    const starts = [fovs.length ? median(fovs) : null, 50, 65, 80, 95].filter((v) => Number.isFinite(v) && v > 20 && v < 150);
    const joint = focal(data, W, H, { a1: best.th[0], a2: best.th[1], W, H }, starts);          // (the lens starts where the first fit found it, before any rounding to none)
    const fovDeg = joint ? joint.fovDeg : fovs.length ? median(fovs) : null, fovSigmaDeg = joint ? joint.sigmaDeg : null;
    // the lens of the joint fit (with the focal length, in the picture's own pixels: the better one when the field of view is measured from the board too);
    // a bend too small to matter is none, as above
    const jointLens = joint && Number.isFinite(joint.a1) && Number.isFinite(joint.a2) ? (Math.abs(joint.a1) < 0.01 && Math.abs(joint.a2) < 0.01 ? { a1: 0, a2: 0 } : { a1: joint.a1, a2: joint.a2 }) : null;
    return { ok: true, a1, a2, rmsBefore: before, rmsAfter: why ? before : after, fovDeg, fovSigmaDeg, jointLens, jointRms: joint ? joint.rms : null, fovEach: fovs, n: data.length, why };
  }

  M.lensfit = { fit, focal, diversity, MIN_MARKERS, MIN_SNAPSHOTS };
})(typeof module !== 'undefined' ? (module.exports = require('../ns.js')) : (globalThis.MUMR = globalThis.MUMR || {}));
