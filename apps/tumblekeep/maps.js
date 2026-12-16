// The maps: orange's lane drawn in the 190 x 115 frame of the maps picture (docs/superpowers/specs/2026-12-16-tumblekeep-maps.svg; x to the
// right, y down, side 0's end on the left). Blue's lane is made from it by symmetry (course.js): `rot` turns it half a turn about the middle,
// `mirror` flips it end for end, so both lanes always have the same length and shape. No THREE, no DOM.
//   A path: ['M', x, y, h?], ['L', x, y, h?], ['H', x, h?], ['V', y, h?], ['Q', cx, cy, x, y, h?], ['C', c1x, c1y, c2x, c2y, x, y, h?].
//   h: the height there as a fraction of the course's rise (1 at the start, 0 at the gate); points without one are interpolated by length.
//   round: the radius (frame units) the sharp corners of straight runs are rounded with. side: the fork's side route (it starts on the main
//   route and ends at the gate). plazas: flat open floors { x, y, w, h (frame units), z (height fraction) }. open: spots without rails, where
//   lanes meet on the level { x, y, r }.
(function (T) {
  const MAPS = [
    { id: 's', label: 'The S', sym: 'rot', round: 10, min: { l: 1.4, w: 0.7 },
      main: [['M', 15, 6], ['H', 55], ['C', 75, 6, 75, 40, 95, 40], ['C', 115, 40, 115, 78, 135, 78], ['H', 176]] },
    { id: 'crossing', label: 'The crossing', sym: 'rot', round: 10, min: { l: 1.1, w: 0.55 },
      main: [['M', 15, 28], ['C', 55, 28, 55, 85, 95, 85], ['C', 135, 85, 135, 28, 175, 28]] },
    { id: 'switchbacks', label: 'Switchbacks', sym: 'rot', round: 12,
      main: [['M', 15, 10], ['H', 165], ['V', 70], ['H', 64]] },
    { id: 'spiral', label: 'The double spiral', sym: 'rot', round: 6, min: { l: 1.2, w: 0.6 },
      main: [['M', 8, 60], ['V', 8], ['H', 167], ['V', 87], ['H', 38], ['V', 48], ['H', 132]] },
    { id: 'fork', label: 'The fork', sym: 'mirror', round: 8,
      main: [['M', 25, 32, 1], ['L', 72.3, 54.1, 0.5], ['L', 117.7, 75.3, 0.5], ['L', 157, 93.6, 0]],
      side: [['M', 55, 46, 0.683], ['L', 130, 10], ['H', 170], ['Q', 186, 10, 186, 26], ['V', 69, 0.683], ['L', 157, 93.6, 0]],
      plazas: [{ x: 95, y: 64.7, w: 52, h: 36, z: 0.5 }, { x: 95, y: 26.8, w: 26, h: 18, z: 0.683 }],
      open: [{ x: 95, y: 64.7, r: 34 }, { x: 95, y: 26.8, r: 12 }] },
  ];
  const byId = (id) => MAPS.find((m) => m.id === id) || MAPS[0];
  // the smallest table a map fits on with its lanes kept apart (lane and both rails)
  const minTable = (id) => byId(id).min || { l: 1.0, w: 0.5 };

  // a path's points in frame units, each [x, y, h | undefined]; curves sampled every `step` frame units, sharp corners rounded
  function samplePath(cmds, round = 0, step = 3) {
    const out = [];
    let x = 0, y = 0;
    const push = (px, py, h) => out.push([px, py, h]);
    for (const c of cmds) {
      const t = c[0];
      if (t === 'M') { x = c[1]; y = c[2]; push(x, y, c[3]); }
      else if (t === 'L') { x = c[1]; y = c[2]; push(x, y, c[3]); }
      else if (t === 'H') { x = c[1]; push(x, y, c[2]); }
      else if (t === 'V') { y = c[1]; push(x, y, c[2]); }
      else if (t === 'Q' || t === 'C') {
        const P = t === 'Q' ? [[x, y], [c[1], c[2]], [c[3], c[4]]] : [[x, y], [c[1], c[2]], [c[3], c[4]], [c[5], c[6]]];
        const h = c[t === 'Q' ? 5 : 7], end = P[P.length - 1], n = Math.max(2, Math.ceil(Math.hypot(end[0] - x, end[1] - y) * 1.3 / step));
        for (let i = 1; i <= n; i++) {
          const s = i / n, u = 1 - s;
          const b = t === 'Q' ? [u * u * P[0][0] + 2 * u * s * P[1][0] + s * s * P[2][0], u * u * P[0][1] + 2 * u * s * P[1][1] + s * s * P[2][1]]
            : [u * u * u * P[0][0] + 3 * u * u * s * P[1][0] + 3 * u * s * s * P[2][0] + s * s * s * P[3][0], u * u * u * P[0][1] + 3 * u * u * s * P[1][1] + 3 * u * s * s * P[2][1] + s * s * s * P[3][1]];
          push(b[0], b[1], i === n ? h : undefined);
        }
        x = end[0]; y = end[1];
      }
    }
    return round > 0 ? roundCorners(out, round, step) : out;
  }
  // a sharp corner (more than 20 degrees) becomes a curve of radius about r, as a quadratic through the corner
  function roundCorners(pts, r, step) {
    const out = [pts[0]];
    for (let i = 1; i < pts.length - 1; i++) {
      const a = pts[i - 1], b = pts[i], c = pts[i + 1];
      const d1 = [b[0] - a[0], b[1] - a[1]], d2 = [c[0] - b[0], c[1] - b[1]], l1 = Math.hypot(...d1), l2 = Math.hypot(...d2);
      const turn = l1 && l2 ? Math.acos(Math.max(-1, Math.min(1, (d1[0] * d2[0] + d1[1] * d2[1]) / (l1 * l2)))) : 0;
      if (turn < 0.35 || l1 < 1e-6 || l2 < 1e-6) { out.push(b); continue; }
      const k = Math.min(r, l1 / 2, l2 / 2), p0 = [b[0] - (d1[0] / l1) * k, b[1] - (d1[1] / l1) * k], p2 = [b[0] + (d2[0] / l2) * k, b[1] + (d2[1] / l2) * k];
      const n = Math.max(3, Math.ceil((k * turn) / step) + 1);
      for (let j = 0; j <= n; j++) { const s = j / n, u = 1 - s; out.push([u * u * p0[0] + 2 * u * s * b[0] + s * s * p2[0], u * u * p0[1] + 2 * u * s * b[1] + s * s * p2[1], j === Math.floor(n / 2) ? b[2] : undefined]); }
    }
    out.push(pts[pts.length - 1]);
    return out;
  }

  Object.assign(T, { MAPS, mapById: byId, minTable, samplePath });
})(typeof module !== 'undefined' ? module.exports : (globalThis.TUMBLE = globalThis.TUMBLE || {}));
