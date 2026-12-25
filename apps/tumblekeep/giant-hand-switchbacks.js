// The switchbacks: the other hand of each giant, that sleeps in the mountain under its start, makes the boulder (what the words mean: giant-hand.js). The rock behind the pad splits, the hand comes up through it,
// takes rubble from beside the pad, makes the boulder over the start, sets it on the pad and sinks back; while it is up, slim pillars close round its forearm. Everything is measured from the pad (the middle of
// a boulder that lies on it), in its giant's directions: x to the right wall, y the way the boulder rolls, z up, 1 = 10 cm. So one set of places serves every table and height; the other side is turned half round.
(function (T) {
  const node = typeof module !== 'undefined', K = node ? require('./course.js') : T, hand = () => (node ? require('./giant-hand.js') : T), rot = (node ? require('../../engine/client/index.js') : globalThis.MUMR).physics.quat.rotate;
  const O = [0, 0, 14], BALL = 0.015, RIM = -0.9, BEND = 0.21, at = (p) => p.map((v, i) => v + O[i]), add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k), len = (a) => Math.hypot(...a), unit = (a) => a.map((v) => v / len(a));
  // the forearm always comes out of the same hole, leaning a little back; the elbow is deep in the rock and always a little bent, the rest of the arm goes down under the table
  const out = (z) => [N.hole[0], N.hole[1] + N.lean * (z - RIM), z];
  function arm(a, W) {
    // (the elbow goes up and down in one line, a little to the side g of the hole, so it always bends that way: were it to change sides, it would swing through the rock. The upper arm hangs as straight as its least bend lets it)
    const g = [Math.cos(N.side), Math.sin(N.side)], l = len(add(a.W, a.E, -1)), x = N.hole[0] + g[0] * N.elbow, y = N.hole[1] + g[1] * N.elbow, far = Math.hypot(W[0] - x, W[1] - y), E = at([x, y, W[2] - Math.sqrt(l * l - far * far)]);
    const e = [(W[0] - x) / l, (W[1] - y) / l], u = Math.max(0, e[0] * g[0] + e[1] * g[1] + Math.sqrt(Math.max(0, BEND * BEND - (e[0] * g[1] - e[1] * g[0]) ** 2)));
    return { wrist: at(W), pole: E, up: add(add(E, unit([g[0] * u, g[1] * u, 1]), -len(add(a.E, a.S, -1))), a.S, -1) };
  }
  // where the ball is on its way, and which way the fingers (f) and the palm (p) look there: found by search (off the flick hand, the walls, the other road, the table's edge; the wrist bent little)
  const N = { scoop: [0.46, -0.4, 0.05], fDig: [0.07, -0.15, 0.99], pDig: [-0.33, 0.94, -0.06], roll: [-0.07, -0.34, 1.72], fShow: [0.08, 0.13, 0.99], pShow: [-0.99, -0.06, 0.09],
    puff: [0.62, -0.64, 0.94], fBlow: [-0.04, 0.05, 1], pBlow: [0.77, 0.39, -0.5], fSet: [-0.33, 0.55, 0.77], pSet: [-0.55, 0.5, -0.67], hole: [0.46, -0.84], lean: 0, side: 0.4, elbow: 0.35 };
  const DROP = 0.46, ROAD = [0, 1, 0.2], BACK = [-0.3, 1, 0.2], DIG = { f: N.fDig, p: N.pDig }, SHOW = { f: N.fShow, p: N.pShow }, BLOW = { f: N.fBlow, p: N.pBlow }, SET = { f: N.fSet, p: N.pSet };
  // the rock: which of the land's columns stand in the way (those right under the start's floor stay: down there the arm just comes out of the rock), and the slim pillars that close round the forearm, a ring of them
  const WAY = [0.47, -0.82, 0.84, 0.72], THICK = 0.62, RING = { x: 0.55, y: -0.8, n: 16, r: 0.08, far: 0.73, top: -1.0 }, SLIM = 12, DROPS = [0.3, 0.6, 1, 1.4, 1.8, 2.3, 2.8, 3.5, 4.4], chance = (i) => (i * 0.618) % 1, soft = (v) => { const f = Math.max(0, Math.min(1, v)); return f * f * (3 - 2 * f); };
  const from = (c, k, p) => { const h = T.moves_switchbacks.place(null, c, k), s = k ? -10 : 10; return [(p.x - h.x) * s, (p.y - h.y) * s, h]; };
  const inWay = (c, k, q) => { const [x, y] = from(c, k, q); return Math.hypot((x - WAY[0]) / WAY[2], (y - WAY[1]) / WAY[3]) < 1 && q.d > 0.0156 && !q.foot; };
  function ring(x) {
    const c = x.course, k = x.k, [, , h] = from(c, k, { x: 0, y: 0 }), s = k ? -0.1 : 0.1, ground = -h.z * 10, other = c.lanes[1 - k].main, out = [];
    const edge = (h.y * (k ? 1 : -1) - c.table.hy) * 10 + RING.r + 0.02;      // (in front of the arm they stand along the table's edge, if there is room)
    for (let i = 0; i < RING.n; i++) {
      const a = (2 * Math.PI * (i + 0.5)) / RING.n, X = RING.x + RING.far * Math.cos(a), Y = Math.max(RING.y + RING.far * Math.sin(a), edge), p = { x: h.x + X * s, y: h.y + Y * s }, top = RING.top - 0.3 * chance(i + 1);
      if (Math.abs(p.y) > c.table.hy - RING.r / 10 || Math.hypot(X - RING.x, Y - RING.y) < 0.52 || x.land.columns.some((q) => !q.taken && Math.hypot(q.x - p.x, q.y - p.y) < 0.0155 && q.h > h.z + top / 10) || other.some((q) => Math.hypot(q[0] - p.x, q[1] - p.y) < K.C.LANE_W / 2 + K.C.RAIL_T + 0.02) || top < ground + 0.1) continue;
      out.push({ set: SLIM + (i % 4), ...p, r: RING.r / 10, yaw: k * Math.PI + a, top: h.z + top / 10, foot: h.z + ground / 10, v: i % 4 });
    }
    return out;
  }
  // how high a column at x, y may stand again once the hand is through: under every part of the arm that comes over it while it works (the arm goes straight from key to key)
  function roof(keys, X, Y) {
    let z = RING.top - 0.3;
    for (let i = 1; i < keys.length; i++) for (const f of [0, 0.25, 0.5, 0.75]) { const [W, E, S] = [0, 1, 2].map((j) => add(keys[i - 1][j], add(keys[i][j], keys[i - 1][j], -1), f)); for (const [A, B] of [[W, E], [E, S]]) for (let g = 0; g <= 1; g += 0.04) { const p = add(A, add(B, A, -1), g), e = Math.hypot(p[0] - X, p[1] - Y); if (e < THICK) z = Math.min(z, p[2] - 0.35); } }
    return z;
  }
  T.moves_switchbacks = {
    numbers: N, tail: 5.2, back: 4.1, blow: -3.5, blows: 0.9, flight: Math.sqrt((2 * 0.1 * DROP) / 9.81), turns: 0, settle: 1.1, under: -9,
    place(land, c, k) { const p = K.fromCommon(c, K.padAt(c, k, BALL)); return { x: p[0], y: p[1], z: p[2], yaw: k * Math.PI, s: 1 }; },
    takes: (q, c) => inWay(c, 0, q) || inWay(c, 1, q),
    stones(x) { const mine = x.land.columns.filter((q) => q.taken && inWay(x.course, x.k, q)); // (a column that comes back: the set that stands low enough; the last three: those that stay down)
      const a = x.arm, keys = this.keys(x).filter((q) => q.wrist && q.g !== 'flat').map((q) => [q.wrist, q.pole, add(a.S, q.up)].map((p) => add(p, O, -1)));
      return mine.map((q, i) => { const [X, Y, h] = from(x.course, x.k, q), top = (q.h - h.z) * 10, z = roof(keys, X, Y), n = DROPS.findIndex((v) => top - v < z); return { ...q, set: n < 0 || top - DROPS[n] < -h.z * 10 ? 9 + (i % 3) : n, top: q.h, foot: 0 }; }).concat(ring(x)); },
    // open: before the hand comes, shut: after it has gone; the ring closes once the hand is through and is down again before it goes back
    lifts(m, x) {
      const D = hand().landAt(m.secs || 40) - T.moves_switchbacks.tail, u = m.rest ? 0 : m.t / D, late = m.rest ? 9 : m.t - m.secs, all = (O[2] - x.ground) / 10, down = all + RING.top / 10, out = [];      // (all: down to the table, every column)
      const back = (i) => (m.rest ? 0 : Math.min(soft((u - 0.1 - 0.005 * (i % 4)) / 0.03), 1 - soft((late - 0.55 - 0.08 * (i % 4)) / 0.6)));
      for (let i = 0; i < 16; i++) out.push(i < SLIM ? -all * Math.min(soft((u - 0.003 * (i % 3)) / 0.037), 1 - soft((late - 2.9 - 0.08 * (i % 3)) / 0.9)) + (i < DROPS.length ? back(i) * Math.max(0, all - DROPS[i]) : 0) : (back(i) - 1) * down);
      return out;
    },
    keys(x) {
      const a = x.arm, G = a.grips, held = (size) => { const r = Math.max(G.R[0], x.R * size); let i = 0; while (i < G.R.length - 2 && r > G.R[i + 1]) i++; const t = Math.min(1, (r - G.R[i]) / (G.R[i + 1] - G.R[i])); return add(G.knead.c[i], add(G.knead.c[i + 1], G.knead.c[i], -1), t); };
      const wrist = (when, W, o) => ({ ...when, ...arm(a, W), ...o }), ball = (when, p, o, size = 1) => wrist(when, add(p, rot(hand().handTurn(a, o.f, o.p), add(a.W, held(size), -1))), o);
      const deep = (when, z, g) => wrist(when, out(z), { f: [0, N.lean, 1], p: BACK, g }), f = T.moves_switchbacks.flight;
      return [
        deep({ at: 0.04 }, -10.2, 'flat'), deep({ at: 0.06, e: 'go' }, -4.6, 'flat'), { ...deep({ at: 0.071 }, -0.8, 'flat'), e: 'pass' }, wrist({ at: 0.086 }, out(-0.3), { f: [0, N.lean + 0.1, 1], p: ROAD, g: 'claw' }),
        ball({ at: 0.115 }, add(N.scoop, [0.02, -0.05, 0.45]), { ...DIG, g: 'claw' }, 0.3), ball({ at: 0.13 }, N.scoop, { ...DIG, g: 'claw' }, 0.4), ball({ at: 0.148 }, add(N.scoop, [0.06, -0.06, 0.25]), { ...DIG, g: 'hold' }, 0.5),
        ball({ at: 0.17 }, add(N.scoop, [-0.02, -0.07, 0.65]), DIG, 0.6), ball({ at: 0.21 }, N.roll, SHOW, 0.6), ball({ at: 0.6 }, N.roll, SHOW), ball({ at: 1 }, N.roll, SHOW),
        ball({ end: -3.7 }, N.puff, BLOW), ball({ end: -2.6 }, N.puff, BLOW), ball({ end: -1.4 }, [0, -0.05, DROP + 0.5], SET), ball({ end: -0.5 }, [0, 0, DROP], SET), ball({ end: -f - 0.02 }, [0, 0, DROP], SET),
        { ...ball({ end: -f + 0.03 }, [0, 0, DROP + 0.04], { ...SET, g: 'open' }), e: 'pass' }, ball({ after: 0.35 }, [-0.04, -0.1, DROP + 0.6], { ...SET, g: 'open' }),
        wrist({ after: 1.1 }, out(-0.3), { f: [0, N.lean + 0.1, 1], p: BACK, g: 'flat' }), deep({ after: 1.6 }, -0.8, 'flat'), { ...deep({ after: 2.3 }, -4.6, 'flat'), e: 'pass' }, deep({ after: 2.9 }, -10.2, 'flat'), { after: 4.1, rest: true, g: 'still' },
      ];
    },
    high: () => DROP / 4,      // (it falls as a stone does)
    fingers: {
      still: {}, flat: { index: [-0.02, 0.1, 0.1, 0.05], middle: [0, 0.08, 0.1, 0.05], ring: [0.02, 0.1, 0.1, 0.05], little: [0.06, 0.12, 0.1, 0.05], thumb: [-0.15, 0, 0.65, 0.25, 0.1] },
      claw: { index: [0.1, 0.25, 0.55, 0.3], middle: [0.02, 0.15, 0.5, 0.3], ring: [-0.05, 0.25, 0.55, 0.3], little: [-0.16, 0.35, 0.6, 0.3], thumb: [0, 0, 0, 0.15, 0.2] },
      open: { index: [0.08, 0.1, 0.25, 0.1], middle: [0.02, 0.1, 0.25, 0.1], ring: [-0.05, 0.12, 0.3, 0.15], little: [-0.14, 0.2, 0.35, 0.15], thumb: [0, 0, 0, -0.1, 0] },
    },
  };
})(typeof module !== 'undefined' ? module.exports : (globalThis.TUMBLE = globalThis.TUMBLE || {}));
