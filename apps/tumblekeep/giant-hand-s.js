// The S: how each giant's own hand makes its boulder (what the words mean: giant-hand.js). It lies on its back beside its lane; its right hand lies on its belly and digs there, works over its chest,
// brings the boulder to its mouth and tosses it over its own head onto the start pad. Places in models/build.py's units (1 = 10 cm, z up): x from its head to its feet, y to the middle of the table.
(function (T) {
  const away = (x) => { const d = [x.pad[0] + 3.3, x.pad[1] + 2.9], l = Math.hypot(...d); return [d[0] / l, d[1] / l]; };      // from its shoulder to the pad, level
  T.moves_s = {
    elbow: true,
    ground: true,      // (no shade of the ground is painted on the arm: the page gives it while the arm lies there)
    part: 'giant', tail: 5.4, back: 2.6, blow: -3.5, blows: 0.9, mouth: [-4.67, -1.60, 1.31],
    keys(x) {
      const [u, v] = away(x), f = x.flight;
      return [
        { at: 0.035, wrist: [-1.85, -2.70, 1.62], f: [0.75, 0.45, -0.35], p: [-0.3, -0.25, -0.9], pole: [-2.4, -4.2, 2.2], g: 'loose' },
        { at: 0.07, wrist: [-1.90, -2.86, 1.72], f: [0.78, 0.30, -0.45], p: [-0.40, -0.30, -0.8], pole: [-2.0, -4.6, 2.6], g: 'claw' },
        { at: 0.10, ball: [-1.40, -2.62, 1.03], g: 'claw' },
        { at: 0.13, ball: [-1.52, -2.66, 1.00], g: 'hold' },
        { at: 0.16, ball: [-1.55, -2.70, 1.20] },
        { at: 0.21, ball: [-2.0, -2.85, 2.42], f: [0.55, 0, 0.84], p: [-0.42, 0.86, 0.28], pole: [-0.8, -3.6, 0.0] },
        { at: 0.60, ball: [-2.0, -2.82, 2.46] },
        { at: 0.63, ball: [-2.0, -2.82, 2.48], f: [0.58, -0.05, 0.81], p: [-0.38, 0.86, 0.32] },
        { at: 1, ball: [-2.0, -2.85, 2.50] },
        { end: -3.7, ball: [-4.45, -1.92, 2.14], f: [-0.56, 0.66, 0.50], p: [0.77, 0.18, 0.61], pole: [-3.2, -5.4, 2.4] },
        { end: -2.5, ball: [-4.45, -1.92, 2.16] },
        { end: -f - 0.45, wrist: [-3.3 + 0.5 * u, -2.9 + 0.5 * v, 2.0], f: [u, v, 0.35], p: [-0.2 * u, -0.2 * v, 1], pole: [-3.2, -5.4, 2.4] },
        { end: -f, wrist: [-3.3 + 1.15 * u, -2.9 + 1.15 * v, 1.95], f: [u, v, 1.0], p: [-u, -v, 1], pole: [-4.2, -4.7, 2.7], e: 'go' },
        { end: -f + 0.25, wrist: [-3.3 + 1.25 * u, -2.9 + 1.25 * v, 1.95], f: [u, v, 1.4], g: 'open', e: 'pass' },
        { after: 0.3 },
        { after: 1.6, wrist: [-1.9, -2.75, 1.5], f: [0.6, 0.7, -0.2], p: [-0.2, -0.2, -0.95], pole: [-2.4, -4.2, 1.6], g: 'loose', elbow: false },
        { after: 2.6, rest: true, g: 'flat' },
      ];
    },
    high: (x) => 0.5 + 0.12 * Math.hypot(x.pad[0] + 3.3, x.pad[1] + 2.9),
    fingers: {
      flat: {}, loose: { index: [0.05, -0.05, 0.3], middle: [0, 0.05, 0.3], ring: [0, 0.15, 0.35], little: [-0.08, 0.25, 0.4], thumb: [0, -0.15, 0, 0.1] },
      claw: { index: [0.10, 0.1, 0.75], middle: [0.03, 0.1, 0.75], ring: [-0.05, 0.15, 0.75], little: [-0.12, 0.2, 0.8], thumb: [0, 0.2, 0, 0.3] },
      open: { index: [0.12, -0.15, 0.1], middle: [0.02, -0.1, 0.12], ring: [-0.08, -0.05, 0.15], little: [-0.2, 0, 0.2], thumb: [0, -0.35, 0, 0] },
    },
  };
})(typeof module !== 'undefined' ? module.exports : (globalThis.TUMBLE = globalThis.TUMBLE || {}));
