// The double spiral: a giant's hidden hand, asleep under the grass beside each stone screw, makes the boulders (what the words mean: giant-hand.js). The rock over it splits, the hand comes up and works right
// there, inside the mountain, lets the boulder roll down the screw's lowest step to where the ride begins (screw.js) and sinks, and the rock shuts over it. The making ends there (SCREW.MADE); the rest is the ride.
// Units: 1 = 10 cm, from the screw's axis (AXIS) at the grass; x: the way the start goes on some tables, a quarter turn on from that on others (screwHand); the model's own places are AT further.
(function (T) {
  const node = typeof module !== 'undefined', SC = node ? require('./screw.js') : T, K = node ? require('./course.js') : T, H = () => (node ? require('./giant-hand.js') : T), Q = (node ? require('../../engine/client/index.js') : globalThis.MUMR).physics.quat;
  const AT = [0.1, 4.0, 3.6], R = 0.015, FLIGHT = 1.0, BACK = 2.9, TAIL = 4.6, RAD = Math.PI / 180, TURN = 2 * Math.PI, HOP = 0.28, at = (p) => p.map((v, i) => v + AT[i]);
  const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k), len = (a) => Math.hypot(...a), unit = (a) => { const l = len(a); return a.map((v) => v / l); }, clamp = (v) => Math.max(0, Math.min(1, v)), ease = (v) => { const f = clamp(v); return f * f * (3 - 2 * f); };
  const HOLE = [-0.1, -1], AXIS = [HOLE[0] - 10 * SC.SCREW.HOLE[0], HOLE[1] - 10 * SC.SCREW.HOLE[1], 0], DEEP = -2.3;      // (the forearm always comes up through one point, that far under the middle of the rock)
  // the poses: the ball's place, the palm's way (degrees, 0: x), how far the fingers lean towards where it looks, and to the thumb's side; for a low course and for the others
  const POSES = {
    rise: [[0.438, -0.932, 0.433, 10.58, 1.508, -6.865], [0.43, -1.038, 0.713, -10.176, 5.848, -2.784]],
    scoop: [[0.436, -0.853, 0.23, 23.42, 28.341, 8.613], [0.442, -0.978, 0.23, 0.785, 27.608, 0.048]],
    show: [[0.349, -0.878, 0.769, 2.641, 3.509, -17.572], [0.311, -1.041, 1.241, -13.453, 10.313, -1.776]],
    draw: [[0.342, -0.842, 0.817, 4.886, 2.479, -5.898], [0.342, -1.027, 1.233, -15.3, 10.76, 1.218]],
    blow: [[0.207, -0.831, 0.908, 2.287, -7.175, -27.952], [0.305, -1.075, 1.267, -22.656, 9.3, -2.383]],
    set: [[-0.019, -0.52, 0.585, 91.989, 10.265, 4.168], [-0.019, -0.52, 0.585, 91.989, 10.265, 4.168]],
    sink: [[-0.01, -0.745, 0.094, 91.729, 15.038, 8.161], [0.07, -0.7, 0.002, 90.711, 1.174, 6.178]],
    v1: [[0.269, -1.031, -0.584, 5.29, 0.754, -3.433]], v2: [[0.427, -0.916, 0.321, 22.359, 9.335, 1.579]], v3: [[0.302, -0.938, 0.312, -5.107, 6.958, -12.211], [0.382, -1.123, 0.724, -6.443, 17.672, -5.496]],
    v6: [[0.32, -0.875, 0.532, 15.207, -10.038, -27.781], [0.357, -0.884, 1.128, 15.938, 9.402, -5.492]], v7: [[0.3, -0.693, 0.292, 72.732, -17.367, 6.891], [0.11, -0.868, 0.94, 82.268, -11.092, 0.041]], v8: [[0.194, -0.627, 0.159, 73.732, 7.372, -10.817]],
    deep: [[0.10, -0.95, -1.6, 0, 0, 0], [0.10, -0.95, -1.6, 0, 0, 0]],
  };
  // a pose as a key: the hand's turn, and the elbow and the shoulder for a forearm that comes up through the middle of the rock
  function pose(x, name, size = 1) {
    const q = POSES[name][x.course.height < 0.8 ? 0 : 1]; if (!q) return null; const a = x.arm, [bx, by, bz, yaw, tilt, roll] = q, y = yaw * RAD, t = tilt * RAD, d = [Math.cos(y), Math.sin(y), 0], p = add(d.map((v) => v * Math.cos(t)), [0, 0, -Math.sin(t)]); let f = add(d.map((v) => v * Math.sin(t)), [0, 0, Math.cos(t)]); f = Q.rotate(Q.fromAxisAngle(p, roll * RAD), f);
    const G = a.grips, r = Math.max(G.R[0], Math.min(G.R.at(-1), x.R * size)); let i = 0; while (i < G.R.length - 2 && r > G.R[i + 1]) i++; const u = (r - G.R[i]) / (G.R[i + 1] - G.R[i]), c = G.knead.c[i].map((v, j) => v + (G.knead.c[i + 1][j] - v) * u);
    const ball = at([bx, by, bz]), W = add(ball, Q.rotate(H().handTurn(a, f, p), add(a.W, c, -1))), low = at([HOLE[0], HOLE[1], DEEP]), E = add(W, unit(add(W, low, -1)), -len(add(a.W, a.E, -1))), S = add(E, [0, 0, -0.98 * len(add(a.E, a.S, -1))]);
    return { ball, f, p, pole: E, up: add(S, a.S, -1) };
  }
  const sizeOf = (u) => (u < 0.21 ? 0.12 + 0.48 * ease((u - 0.07) / 0.09) : 0.6 + 0.4 * ease((u - 0.21) / 0.33));
  // the rock over it: the eight stones of its rim: the middle of its outer edge, which way that looks (degrees), and how it lies when the rock is wide open and when it stands round the wrist while the hand kneads
  // and draws: how far it is tipped up over that edge (degrees; below 0: down into the hole), pushed outwards and lifted. The five in the middle fall in. Found by search: off the arm, whatever it does
  const RIM = [[-0.637, -1.241, -155.835, [80, 0.16, 0.02], [65, 0.1, 0.02]], [-0.269, -1.601, -105.67, [80, 0.09, 0.02], [75, 0.1, 0.02]], [0.274, -1.554, -55.98, [-10, 0, -0.05], [28, 0, 0.02]], [0.557, -1.166, -14.144, [-20, 0, -0.02], [28, 0, 0.02]], [0.405, -0.603, 38.167, [-20, 0, -0.02], [28, 0, 0.02]], [0.056, -0.419, 74.916, [-10, 0, -0.05], [28, 0.05, 0.02]], [-0.212, -0.446, 101.468, [-20, 0, -0.05], [-20, 0, -0.05]], [-0.576, -0.738, 151.169, [-20, 0, -0.05], [-20, 0, -0.05]]], STONES = 13, SHUT = { q: [0, 0, 0, 1], p: [0, 0, 0] };
  function stone(i, open, round) {
    if (!open) return SHUT; if (i >= RIM.length) return { q: SHUT.q, p: [0, 0, -0.3 * open] };
    const [x, y, way, wide, close] = RIM[i], [tip, out, lift] = wide.map((v, j) => v + (close[j] - v) * round), u = [Math.cos(way * RAD), Math.sin(way * RAD)], q = Q.fromAxisAngle([-u[1], u[0], 0], tip * RAD * open), edge = at([x, y, 0]); return { q, p: add(add(edge, [u[0] * out, u[1] * out, lift], open), Q.rotate(q, edge), -1) };
  }
  T.moves_spiral = {
    part: 'rock', tail: TAIL, back: BACK, blow: -3.75, blows: 0.9, flight: FLIGHT, turns: 1.1, POSES, STONES,
    place(L, c, k) { const h = SC.screwHand(c, k), [x, y] = K.fromCommon(c, [h.x, h.y, c.table.z]), a = h.yaw - c.table.ang, [u, v] = HOLE.map((q) => q / 10); return { x: x - Math.cos(a) * u + Math.sin(a) * v, y: y - Math.sin(a) * u - Math.cos(a) * v, z: 0, yaw: a, s: 1 }; },
    target: (c, k) => SC.screwRide(c, k, 0, R).p,
    keys(x) {
      const key = (when, name, o = {}) => { const p = pose(x, name, when.at === undefined ? 1 : sizeOf(when.at)); return p ? [{ ...when, ...p, ...o }] : []; }, f = FLIGHT;
      return [
        ...key({ at: 0.012 }, 'deep', { g: 'fist' }), ...key({ at: 0.03 }, 'v1', { g: 'fist' }), ...key({ at: 0.05 }, 'rise', { g: 'loose' }), ...key({ at: 0.075 }, 'v2', { g: 'claw' }), ...key({ at: 0.10 }, 'scoop', { g: 'claw' }), ...key({ at: 0.13 }, 'scoop', { g: 'hold' }), ...key({ at: 0.16 }, 'scoop'), ...key({ at: 0.185 }, 'v3'),
        ...key({ at: 0.21 }, 'show'), ...key({ at: 0.60 }, 'show'), ...key({ at: 0.63 }, 'draw'), ...key({ at: 1 }, 'draw'),
        ...key({ end: -3.95 }, 'blow'), ...key({ end: -2.8 }, 'blow'), ...key({ end: -2.35 }, 'v6'), ...key({ end: -1.9 }, 'v7'), ...key({ end: -1.6 }, 'v8'), ...key({ end: -f - 0.15 }, 'set'), ...key({ end: -f }, 'set'),
        ...key({ end: -f + 0.3 }, 'set', { g: 'open' }), ...key({ end: 0.1 }, 'set', { g: 'open' }), ...key({ after: 0.7 }, 'sink', { g: 'blade' }), ...key({ after: 1.5 }, 'deep', { g: 'fist' }), { after: 1.9, rest: true },
      ];
    },
    high: () => 0,
    // out of the fingers: a hop onto the step, then down it round the core to the foot
    fly(f, from, h) {
      const s = SC.screwOf(h.course, h.k), t = h.pad, m = at(AXIS), way = (p) => [Math.hypot(p[0] - m[0], p[1] - m[1]), Math.atan2(p[1] - m[1], p[0] - m[0])], [far, a1] = way(t), [d0, b0] = way(from), a0 = a1 + ((((b0 - a1) % TURN) + TURN) % TURN), on = a0 - 0.35, z = (a) => t[2] + (10 * s.pitch * (a - a1)) / TURN;
      const u = f < HOP ? f / HOP : (f - HOP) / (1 - HOP), a = f < HOP ? a0 + (on - a0) * u : on + (a1 - on) * u * (2 - u), r = f < HOP ? d0 + (far - d0) * u : far; return [m[0] + r * Math.cos(a), m[1] + r * Math.sin(a), f < HOP ? from[2] + (z(on) - from[2]) * u + 0.2 * u * (1 - u) : z(a)];
    },
    // (open as soon as the hand is close under it, also when a making is broken off: only where the wrist is counts)
    extra(m, x) { const o = { hole: SHUT }, end = H().landAt(m.secs), D = end - TAIL, open = ease((m.P.W[2] - AT[2] + 2.1) / 0.7) * ease(m.t / (0.03 * D)), round = ease((m.t / D - 0.2) / 0.05) * (1 - ease((m.t - end + 3.25) / 0.45)); for (let i = 0; i < STONES; i++) o[`stone${i}`] = stone(i, open, round); const rune = o.stone1; for (const k of [0, 1]) o[`rune${k}`] = k === x.k ? rune : { q: SHUT.q, p: [0, 0, -9] }; return o; },
    fingers: {
      open: { index: [0.05, 0.05, 0.1, 0.05], middle: [0, 0.05, 0.1, 0.05], ring: [-0.04, 0.1, 0.15, 0.05], little: [-0.1, 0.15, 0.15, 0.05], thumb: [0, 0, 0, 0, 0] },
      blade: { index: [0.02, 0.05, 0.1, 0.05], middle: [0, 0.05, 0.1, 0.05], ring: [-0.02, 0.1, 0.12, 0.05], little: [-0.04, 0.15, 0.15, 0.05], thumb: [0.36, -0.69, -0.25, 0.3, 0.3] },
      loose: { index: [0.05, 0.2, 0.25, 0.1], middle: [0, 0.2, 0.25, 0.1], ring: [-0.04, 0.25, 0.3, 0.1], little: [-0.1, 0.3, 0.3, 0.1], thumb: [0, 0, 0, 0.1, 0.1] },
      claw: { index: [0.08, 0.35, 0.45, 0.2], middle: [0.02, 0.35, 0.45, 0.2], ring: [-0.05, 0.4, 0.5, 0.25], little: [-0.12, 0.45, 0.5, 0.25], thumb: [0, 0, 0, 0.2, 0.15] },
      fist: { index: [0.03, 0.35, 0.5, 0.2], middle: [0, 0.3, 0.45, 0.2], ring: [-0.03, 0.4, 0.5, 0.25], little: [-0.05, 0.5, 0.55, 0.3], thumb: [0, 0, 0, 0.25, 0.2] },
    },
  };
})(typeof module !== 'undefined' ? module.exports : (globalThis.TUMBLE = globalThis.TUMBLE || {}));
