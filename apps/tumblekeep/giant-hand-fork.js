// The fork: how the giants' joined hands, which carry the big plaza, make the boulders (what the words mean: giant-hand.js). Before a hand lets go, a pillar rises out of the ground under its giant's
// half of the plaza, and it sinks again once the hand holds it again; each giant has its own, so the plaza stands when both hands are away. As the hand clears the plaza's front edge, slimmer pillars rise
// one after another right where its fingers held it, and sink again just before it comes back. The hand draws back from under the plaza, scoops rubble out of
// the moss at its own wrist, works before the plaza, where no road is, and throws over the road onto its start pad. Units: models/build.py's (1 = 10 cm), from O, the middle of the plaza's long edge.
(function (T) {
  const node = typeof module !== 'undefined', K = node ? require('./course.js') : T, turnTo = (...q) => (node ? require('./giant-hand.js') : T).handTurn(...q), rot = (node ? require('../../engine/client/index.js') : globalThis.MUMR).physics.quat.rotate;
  const O = [3.0, 1.2, 2.2], at = (x, y, z) => [O[0] + x, O[1] + y, O[2] + z], DEEP = 0.6, BACK = 4.3, HELD = 3.6, RISE = [0.003, 0.026];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k), unit = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); };
  // its way out from under the plaza, back past the rock at the plaza's corner, and home again: the wrist, the ways of the fingers and the palm, the fingers
  const OUT = [
    [[-1.04, -0.244, -1.102], [0.753, 0.149, 0.64], [-0.429, 0.85, 0.307], { index: [0, 0, 0], middle: [0, 0, 0], ring: [0, 0, 0], little: [0, 0, 0], thumb: [-0.266, -0.527, -0.598, 0, 0] }],
    [[-1.266, -0.622, -1.345], [0.626, 0.509, 0.591], [-0.736, 0.635, 0.233], { index: [0, 0, 0], middle: [0, 0, 0], ring: [0, 0, 0], little: [0, 0, 0], thumb: [-0.004, -0.298, -0.466, 0, 0] }],
    [[-1.589, -1.228, -1.382], [0.888, 0.393, 0.238], [-0.378, 0.331, 0.864], { index: [0, 0, 0], middle: [0, 0, 0], ring: [0, 0, 0], little: [0, 0, 0], thumb: [-0.007, -0.112, -0.221, 0, 0] }],
  ];
  // the forearm always comes out of the ground at about the same place, as it does at rest: its line goes through a point of the resting one, DEEP under the grass -> where the elbow is, and how far the shoulder goes with it
  function elbow(x, W) { const a = x.arm, w = unit(add(a.W, a.E, -1)), z = Math.min(x.ground - DEEP, a.W[2] - 2.05), E = add(W, unit(add(W, add(a.W, w, (z - a.W[2]) / w[2]), -1)), -Math.hypot(...add(a.W, a.E, -1))); return { pole: E, up: add(E, a.E, -1) }; }
  // the pillar that holds side k's half of the plaza: where under it there is most room between what grows and stands there, behind the hand's way; its top meets the stone that hangs from the plaza
  const PILLAR = { r: 0.17, at: [-0.9, 2.6, -0.3], hung: 0.09, pine: 0.03 };      // (at: the middle of its top as models/giant_hand_fork.py made it, from O; hung: a hanging column's radius on a giant of size 1)
  function pillar(x) {
    if (x.pillar) return x.pillar; const g = x.land.giants.find((q) => q.part === 'cradle' && q.side === x.k), m = 10 / g.s, on = (p, z) => [(g.flip ? -1 : 1) * (p.x - g.x) * m, (p.y - g.y) * m, (z - g.z) * m], wide = x.course.plazas[0].size[1] * m;
    const grown = x.land.place.filter((p) => p.part === 'pine').map((p) => [...on(p, 0), PILLAR.pine * p.s * m]), stone = x.land.columns.map((c) => [...on(c, c.foot || 0), c.foot]), stand = stone.filter((c) => !c[3]), hung = stone.filter((c) => c[3]); let best = [-9];
    for (let a = -1.3; a < -0.39; a += 0.05) for (let b = 1.0; b <= Math.max(1.0, wide - 0.3); b += 0.05) { let r = 9; for (const p of grown) r = Math.min(r, Math.hypot(p[0] - a, p[1] - b) - p[3]); for (const p of stand) r = Math.min(r, Math.hypot(p[0] - a, p[1] - b) - PILLAR.hung * m / 10); if (r > best[0] + 1e-9) best = [r, a, b]; }
    const feet = hung.filter((p) => Math.hypot(p[0] - best[1], p[1] - best[2]) < PILLAR.r).map((p) => p[2]).sort((p, q) => p - q); return (x.pillar = { room: best[0], at: [best[1], best[2], feet.length ? feet[0] + 0.03 : -0.1] });
  }
  // the pillars at the front: where (from O), how thick, from which share of the time until the drawing ends the hand is clear of the place, and how long after the boulder is ready (s) it comes back there
  const FRONT = [[-0.14, 0.12, 0.085, 0.053, 2.9], [-0.4, 0.11, 0.075, 0.061, 2.65], [-0.68, 0.12, 0.09, 0.078, 2.05], [-0.96, 0.13, 0.08, 0.081, 1.95]], UP = 0.03, DOWN = 0.7;
  // how far it is up, 0 to 1: up before the hand lets go, down only when it holds the plaza again; and up as long as the hand is anywhere else (a making that is broken off)
  const ease = (v) => { const f = Math.max(0, Math.min(1, v)); return f * f * (3 - 2 * f); };
  function risen(m, x) {
    const off = Math.hypot(...add(m.P.W, x.arm.W, -1)) / 0.03, t = m.t, D = 0.994 * m.secs - T.moves_fork.tail; if (m.rest || !m.secs) return ease(off);
    return Math.max(ease(off), ease(t < m.secs ? (t / D - RISE[0]) / (RISE[1] - RISE[0]) : 1 - (t - m.secs - HELD) / (BACK - HELD)));
  }
  T.moves_fork = {
    part: 'cradle', tail: 5.6, back: BACK, blow: -3.6, blows: 0.9, pillar, risen,
    stones(x) { const g = x.land.giants.find((q) => q.part === 'cradle' && q.side === x.k), s = g.s / 10; return FRONT.map(([u, v, r], i) => ({ set: i, x: g.x + (g.flip ? -1 : 1) * u * s, y: g.y + v * s, r: r * s, yaw: 0.4 * i, top: x.course.plazas[0].z - K.C.FLOOR_T + 0.002, foot: 0, v: i })); },
    lifts(m, x) {
      const D = m.rest ? 1 : 0.994 * m.secs - T.moves_fork.tail, down = x.course.plazas[0].z, out = new Array(16).fill(0);
      FRONT.forEach(([, , , clear, back], i) => { out[i] = -down * (m.rest ? 1 : 1 - Math.min(ease((m.t / D - clear - 0.002) / UP), 1 - ease((m.t - m.secs - back + DOWN + 0.05) / DOWN))); }); return out;
    },
    extra(m, x) { const p = pillar(x), low = x.ground - O[2] - 0.03; return { pillar: { q: [0, 0, 0, 1], p: [p.at[0] - PILLAR.at[0], p.at[1] - PILLAR.at[1], low + (p.at[2] - low) * risen(m, x) - PILLAR.at[2]] } }; },
    keys(x) {
      const g = x.ground - O[2], f = x.flight, high = Math.max(0.62, g + 1.45);
      const G = x.arm.grips, held = (size) => { const r = Math.max(G.R[0], Math.min(G.R.at(-1), x.R * size)); let i = 0; while (i < G.R.length - 2 && r > G.R[i + 1]) i++; const t = (r - G.R[i]) / (G.R[i + 1] - G.R[i]); return G.knead.c[i].map((v, j) => v + (G.knead.c[i + 1][j] - v) * t); };
      const wrist = (when, p, o = {}) => ({ ...when, wrist: at(...p), ...elbow(x, at(...p)), ...o });
      const ball = (when, p, o = {}, size = 1) => { const R = turnTo(x.arm, o.f, o.p), W = add(at(...p), rot(R, add(x.arm.W, held(size), -1))); return { ...when, ball: at(...p), ...elbow(x, W), ...o }; };
      const SHOW = { f: [0.40, -0.02, 0.92], p: [-0.69, -0.67, 0.28] }, BLOW = { f: [0.25, -0.34, 0.91], p: [-0.97, -0.08, 0.23] }, WIND = { f: [0.39, -0.53, 0.76], p: [-0.58, 0.50, 0.64] }, THROW = { f: [-0.48, -0.39, 0.78], p: [-0.72, 0.69, -0.10] }, RAKE = { f: [0.95, -0.21, 0.23], p: [-0.16, -0.97, -0.20] };
      const way = (i, when) => wrist(when, OUT[i][0], { f: OUT[i][1], p: OUT[i][2], g: `out${i}` });
      const sink = (when, o) => wrist(when, [-1.261, -0.162, -1.608], o);            // (straight down and straight up at first, as it lies: the plaza's rim is close to its thumb)
      return [
        { at: RISE[1], rest: true }, sink({ at: 0.039 }), way(0, { at: 0.0545 }), way(1, { at: 0.0684 }), way(2, { at: 0.082 }),
        wrist({ at: 0.096 }, [-1.80, -0.75, g + 0.30], { ...RAKE, g: 'claw' }),
        ball({ at: 0.11 }, [-1.06, -1.70, g + 0.11], { ...RAKE, g: 'claw' }, 0.3),
        ball({ at: 0.13 }, [-1.06, -1.70, g + 0.13], { ...RAKE, g: 'hold' }, 0.5),
        ball({ at: 0.16 }, [-1.10, -1.58, g + 0.45], { ...RAKE }, 0.6),
        ball({ at: 0.21 }, [-1.32, -1.26, high + 0.35], SHOW, 0.6),
        ball({ at: 1 }, [-1.32, -1.26, high + 0.35], SHOW),
        ball({ end: -3.8 }, [-1.32, -1.22, high + 0.51], BLOW),
        ball({ end: -2.6 }, [-1.32, -1.22, high + 0.51], BLOW),
        ball({ end: -f - 0.45 }, [-1.02, -1.20, high + 0.40], WIND),
        ball({ end: -f }, [-2.45, -1.075, high + 0.58], { ...THROW, e: 'go' }),
        { end: -f + 0.25, g: 'open', e: 'pass' },
        { after: 0.2 }, wrist({ after: 0.8 }, [-1.45, -1.24, high - 0.3], { e: 'pass' }), way(2, { after: 1.8 }), way(1, { after: 2.4 }), way(0, { after: 2.85 }), sink({ after: 3.2 }, { f: [1, 0, 0], p: [0, 0, 1], g: 'flat' }),
        { after: HELD, rest: true },
      ];
    },
    high: (x) => 1.0 + 0.1 * Math.hypot(x.pad[0] - x.arm.W[0], x.pad[1] - x.arm.W[1]),
    fingers: {
      flat: {},
      ...Object.fromEntries(OUT.map((q, i) => [`out${i}`, q[3]])),
      open: { index: [0.04, -0.05, 0.05], middle: [0, -0.05, 0.05], ring: [-0.03, 0, 0.08], little: [-0.08, 0, 0.1], thumb: [0, -0.2, 0, 0, 0] }, claw: { index: [0.08, 0.35, 0.7], middle: [0.02, 0.4, 0.75], ring: [-0.05, 0.45, 0.8], little: [-0.12, 0.5, 0.85], thumb: [0, 0.1, 0, 0.3] } },
  };
})(typeof module !== 'undefined' ? module.exports : (globalThis.TUMBLE = globalThis.TUMBLE || {}));
