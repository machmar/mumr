// The crossing: how each giant's own hand makes its boulder (what the words mean: giant-hand.js). The hand lies loose in the middle of the table, its forearm half under the giant's own road. Between the
// two roads there is one free shaft (shaft(): on each table at another place): the arm slides into it under the grass, stands up in it, works over the walls and throws from there; its fingers never
// come over a road. Places in models/build.py's units (1 = 10 cm, z up), from O on: x to the middle of the table, y to its giant's start.
(function (T) {
  const node = typeof module !== 'undefined', K = node ? require('./course.js') : T, hand = () => (node ? require('./giant-hand.js') : T), rot = (node ? require('../../engine/client/index.js') : globalThis.MUMR).physics.quat.rotate;
  const C = K.C, WALL = C.LANE_W / 2 + C.RAIL_T, O = [7.2, 0, 0], COLUMN = 0.0147, ARCH = 0.01, PINE = [0.03, 0.1], BEND = 0.23, STEPS = [0, 0.5, 1], add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k), far = (a, b) => Math.hypot(...add(a, b, -1)), unit = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); };
  // what stands round the hand (x, y, how wide, how high; nothing of it may hang over a road, so a road counts as endlessly high), where most room is between it, and how high the walls are there
  function shaft(x) {
    const g = x.land.giants.find((q) => q.part === 'reach' && q.side === x.k), h = { x: g.x, y: g.y, z: g.z, yaw: g.yaw, s: g.s, o: O }, m = 10 / g.s, at = (p) => add(hand().toHand(h, p), O, -1), mid = at([0, 0, 0])[0], P = []; let wall = 0;
    x.course.lanes.forEach((l, i) => { const gap = x.course.cross[x.k].p; for (const p of l.main) { const q = at(K.fromCommon(x.course, p)); if (q[0] > -0.5 && q[0] < 4 && Math.abs(q[1]) < 2.4) P.push([q[0], q[1], m * (WALL + (i === x.k && Math.hypot(p[0] - gap[0], p[1] - gap[1]) < 0.14 ? ARCH : 0)), 99, q[2] + m * C.RAIL_H, i === x.k]); } });
    for (const e of x.land.place) if (e.part === 'pine') { const q = at([e.x, e.y, 0]); P.push([q[0], q[1], m * PINE[0] * e.s + 0.06, m * PINE[1] * e.s, 0]); }
    for (const e of x.land.columns) { const q = at([e.x, e.y, e.h]); if (q[0] > 0.4 && q[0] < 3 && Math.abs(q[1]) < 1.4 && q[2] > 0.04) P.push([q[0], q[1], m * COLUMN, q[2], 0]); }
    let best = [-9]; for (let a = 1.3; a < 1.81; a += 0.025) for (let b = -0.3; b < 0.26; b += 0.025) { let r = mid - a; for (const p of P) r = Math.min(r, Math.hypot(p[0] - a, p[1] - b) - p[2]); if (r > best[0] + 1e-9) best = [r, a, b]; }
    const near = P.filter((p) => Math.hypot(p[0] - best[1], p[1] - best[2]) < (p[3] < 99 ? 1.3 : 1.3) + p[2]); for (const p of near) wall = Math.max(wall, p[4]); return { r: best[0], x: best[1], y: best[2], wall, P: near, mid };
  }
  // the arm's round pieces in a pose, [where, how thick], from O on (the forearm's stone follows the wrist's turn more and more towards the hand, as giant_hand.py weighs it)
  function pieces(a, pose, some = [0.5, 1]) {
    const b = hand().bendHand(a, pose).bones, on = (n, p) => add(rot(b[n].q, p), b[n].p), e0 = unit(add(a.W, a.E, -1)), l2 = far(a.E, a.W), D = [];
    const put = (n, p, r) => { const w = add(p, a.E, -1), k = n === 'fore' || n === 'twist' ? Math.max(0, Math.min(1, ((w[0] * e0[0] + w[1] * e0[1] + w[2] * e0[2]) / l2 - 0.12) / 0.8)) : -1; D.push([add(k < 0 ? on(n, p) : on('fore', p).map((v, i) => v * (1 - k) + on('twist', p)[i] * k), O, -1), r]); };
    for (const [n, s, e, r0, r1] of a.shapes) if (b[n]) for (const f of ['upper', 'fore', 'twist'].includes(n) ? STEPS : some) put(n, s.map((v, i) => v + (e[i] - v) * f), r0 + (r1 - r0) * f);
    if (pose.g === a.grips.knead.still[a.grips.R.length - 1]) put('hand', a.grips.knead.c[a.grips.R.length - 1], a.grips.R[a.grips.R.length - 1]);
    return D;
  }
  // a pose near the ground, moved aside as little as it takes to touch no column, pine or road (its own road only where the arm is over it: it lies under that one)
  function aside(H, a, o) {
    const D = pieces(a, { W: o.wrist, pole: o.pole, up: o.up, R: hand().handTurn(a, o.f, o.p), g: o.g === 'hold' ? a.grips.knead.still[a.grips.R.length - 1] : a.row(FINGERS[o.g]) }, STEPS).filter(([c, r]) => c[2] + r > 0), own = H.P.filter((e) => e[5]), P = H.P.filter((e) => e[5] || !own.some((q) => Math.hypot(q[0] - e[0], q[1] - e[1]) < q[2]));
    const room = (u, v) => { let m = 0.05; for (const [c, r] of D) for (const e of P) if (e[5] ? c[2] + r > e[4] : e[3] > c[2] - r * 0.7) m = Math.min(m, Math.hypot(e[0] - c[0] - u, e[1] - c[1] - v) - e[2] - r); return m; };
    let best = [-9, 0, 0]; for (let i = -10; i <= 10; i++) for (let j = -10; j <= 10; j++) { const u = i * 0.02, v = j * 0.02, q = room(u, v) - 0.3 * Math.hypot(u, v); if (q > best[0] + 1e-9) best = [q, u, v]; }
    const by = (p) => add(p, [best[1], best[2], 0]); return { ...o, wrist: by(o.wrist), pole: by(o.pole), up: by(o.up) };
  }
  // the arm upright in the shaft, its wrist at height z, the hand turned along f and p: the wrist and the elbow that leave most room, all the arm's round pieces as they are bent then
  function stand(H, a, z, f, p, g, from) {
    const l1 = far(a.S, a.E), l2 = far(a.E, a.W), R = hand().handTurn(a, f, p), row = g === 'hold' ? a.grips.knead.still[a.grips.R.length - 1] : g;
    const pose = ([x, y, u, v]) => { const E = [x + u, y + v, z - Math.sqrt(l2 * l2 - u * u - v * v)], e = unit([-u, -v, z - E[2]]), S = add(E, unit([e[0] - BEND, e[1], e[2]]), -l1); return { W: add(O, [x, y, z]), pole: add(O, E), up: add(add(O, S), a.S, -1), R, g: row }; };
    const q0 = from || [H.x, H.y, 0, 0], D = [];
    for (const [c, r] of pieces(a, pose(q0))) if (c[2] > (H.r > 0.42 ? -r : -0.1)) { const k_ = Math.max(0, (z - c[2]) / l2); D.push([c[0] - q0[0] - q0[2] * k_, c[1] - q0[1] - q0[3] * k_, c[2], r, k_]); }
    // (what is under the grass there only has to keep clear of the columns and pines, and on the smallest table not even of those: no room is left for it)
    const room = (q) => { let least = 9, all = 0; for (const [cx, cy, cz, r, k] of D) { const X = q[0] + cx + q[2] * k, Y = q[1] + cy + q[3] * k; const w = H.mid - X, low = cz < -0.1; let n = low ? 9 : (w > 0 ? Math.sqrt(w * w + Y * Y) : w) - r - 0.02; for (const e of H.P) if (e[3] > cz - r * 0.7 && (!low || e[3] < 99)) { const i = e[0] - X, j = e[1] - Y, most = n + e[2] + r - (low ? 0.03 : 0); if (most > 0 && i * i + j * j < most * most) n = Math.sqrt(i * i + j * j) - e[2] - r + (low ? 0.03 : 0); } if (n < least) least = n; if (n < 0.03) all += 0.03 - n; } return least - 0.2 * all - (from ? 0.15 : 0.02) * Math.hypot(q[0] - q0[0], q[1] - q0[1], q[2] - q0[2], q[3] - q0[3]); };
    let q = q0, r = room(q); for (let step = 0.08; step > 0.008; step /= 2) for (let on = true; on;) { on = false; for (let i = 0; i < 4; i++) for (const s of [step, -step]) { const n = q.slice(); n[i] += s; if (Math.abs(n[2]) > 0.9 || Math.abs(n[3]) > 0.9) continue; const v = room(n); if (v > r + 1e-6) { q = n; r = v; on = true; } } }
    const o = pose(q); return { wrist: o.W, pole: o.pole, up: o.up, f, p, room: r };
  }
  const FINGERS = {
    flat: {}, claw: { index: [0.06, 0.2, 0.7], middle: [0, 0.2, 0.75], ring: [-0.02, 0.25, 0.75], little: [-0.08, 0.3, 0.8], thumb: [0.2, -0.2, -0.2, 0.4] },
    fist: { index: [0.02, 0.8, 0.9], middle: [0, 0.8, 0.95], ring: [0, 0.85, 1], little: [-0.03, 0.9, 1], thumb: [0.4, -0.5, -0.5, 0.4] },
    open: { index: [0.12, -0.15, 0.1], middle: [0.02, -0.1, 0.12], ring: [-0.08, -0.05, 0.15], little: [-0.2, 0, 0.2], thumb: [0, 0.35, 0, 0] },
  };
  T.moves_crossing = {
    ground: true,      // (no shade of the ground is painted on the arm: the page gives it while the arm lies there)
    left: (m) => ({ ...m, i: m.i.filter((_, j) => m.p[3 * m.i[j - (j % 3)]] < 0) }),      // (the lump at the arch's other foot is in that part too: it stays with the map)
    part: 'reach', tail: 5.2, back: 3.9, blow: -3.4, blows: 0.9, shaft, stand, fingers: FINGERS,
    keys(x) {
      const H = shaft(x), t = x.flight, a = x.arm, z = Math.max(0.8, H.wall - 0.4), go = unit([x.pad[0] - O[0] - H.x, x.pad[1] - H.y]), u = go[0], v = go[1], up = (when, h, f, p, g = 'hold', from) => ({ ...when, ...stand(H, a, h, f, p, g === 'hold' ? g : a.row(FINGERS[g]), from), g });
      // lying: the elbow is down already, under the grass, so that it comes up beside the road and not through it
      const e = unit([0.4, 0.45, 1.05]), W = [1.08, -0.17, 0.34], E = add(W, e, -far(a.E, a.W)), up0 = add(add(O, add(E, unit([-0.06, 0.2, 1]), -far(a.S, a.E))), a.S, -1), low = { wrist: add(O, W), pole: add(O, E), up: up0, f: [1, 0.06, -0.18], p: [-0.1, -0.32, -1], g: 'claw' }, down = aside(H, a, low),
        // the fingers up first, then forward: on a narrow table the other hand does the same
        w1 = [1.3, -0.18, 0.28], e1 = add(w1, unit(add(w1, [0.9, -0.7, -1.4], -1)), -far(a.E, a.W)), lift = { wrist: add(O, w1), pole: add(O, e1), up: add(add(O, add(e1, unit([-0.1, 0.1, 1]), -far(a.S, a.E))), a.S, -1), f: [0.487, 0.3, 1], p: [0.612, -0.6, -0.55] },
        // past the low columns: straight up, or the elbow further back, whichever leaves more room
        rise = (when, g) => [null, [H.x - 0.1, H.y + 0.02, 0.2, -0.75]].map((from) => up(when, 0.6, [0, 0, 1], [-0.7, -0.7, 0], g, from)).reduce((m, n) => (n.room > m.room ? n : m)),
        over = (when, g) => up(when, 0.5, [-0.1, 0, 0.98], [-0.9, -0.4, 0], g, [1.34, -0.1, -0.45, -0.4]);
      return [
        { at: 0.03, ...down },
        { at: 0.135, g: 'hold' },
        { at: 0.146, ...lift, g: 'hold' },
        over({ at: 0.172 }, 'hold'),
        rise({ at: 0.2 }, 'hold'),
        up({ at: 0.24 }, z, [-0.05, 0, 1], [-0.92, 0.39, 0]),
        up({ at: 0.35 }, z + 0.03, [-0.05, -0.12, 0.99], [-0.82, 0.56, 0]),
        up({ at: 0.48 }, z, [-0.05, 0.12, 0.99], [-0.97, 0.19, 0]),
        up({ at: 0.6 }, z + 0.02, [-0.05, 0, 1], [-0.92, 0.39, 0]),
        up({ at: 1 }, z + 0.03, [-0.05, -0.08, 0.99], [-0.82, 0.56, 0]),
        up({ end: -3.6 }, z + 0.06, [-0.2, 0.05, 0.98], [-0.85, 0.47, -0.1]),
        { end: -2.4 },
        up({ end: -t - 0.4 }, z - 0.05, [-0.4 * u, -0.4 * v, 0.9], [0.9 * u, 0.9 * v, 0.4]),
        up({ end: -t, e: 'go' }, z + 0.1, [0.1 * u, 0.1 * v, 0.99], [u, v, -0.1]),
        { ...up({ end: -t + 0.25 }, z + 0.1, [0.1 * u, 0.1 * v, 0.99], [u, v, -0.1], 'open'), e: 'pass' },
        { after: 0.2 },
        up({ after: 1 }, z - 0.1, [0, 0, 1], [-1, 0, 0], 'fist'),
        rise({ after: 1.7 }, 'fist'),
        over({ after: 2.2 }, 'fist'),
        { after: 2.75, ...lift, g: 'fist' },
        { after: 3.05, ...down },
        { after: 3.9, rest: true, g: 'flat' },
      ];
    },
    high: (x) => 0.45 + 0.25 * Math.max(0, x.pad[2]),
  };
})(typeof module !== 'undefined' ? module.exports : (globalThis.TUMBLE = globalThis.TUMBLE || {}));
