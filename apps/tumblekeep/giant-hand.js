// How a sleeping giant makes a boulder with its own hand (STYLE.md, "Making the boulder"): it lets go, scoops rubble, rolls the lump round between thumb and fingers, turns it while its glowing
// fingertip draws the two bands, blows the dust off, throws it onto the start pad and goes back to rest. Worked out from how far the boulder is made alone, so every page has the same pose at
// the same moment (Rule 1). No THREE, no DOM (giant-hand-draw.js draws it). The arm: models/giant_hand_<map>.glb; its movement: giant-hand-<map>.js, which is all that differs from map to map.
//   handMoves(map) -> that map's movement (giant-hand-<map>.js puts it at `moves_<map>`), or null: no hand of a giant there (draw.js lets the boulder grow by itself)
//     { part: the piece of the giants the arm belongs to (land.js), tail: s from the end of the drawing until the boulder lies on the pad, back: s it takes to rest again,
//       keys(x) -> [{ at (0..1: a share of the time until the drawing ends) | end (s before the boulder lands, 0 or less) | after (s after it is ready), ball (the ball's middle, as the hand holds it)
//                     or wrist, f: the way the fingers point, p: the way the palm looks, pole: the elbow is towards there, up: how far the shoulder has come up (or [x, y, z]: how far it has moved), g: 'hold' or an entry of `fingers`,
//                     e: how it gets there: 'stop' (soft at both ends), 'go' (faster and faster), 'pass' (evenly) }]; what is left out is as in the key before; at rest at both ends by itself
//       elbow: true: the arm is turned about its own length so that its elbow bends the way a real one does (the S; without it, or in a key with elbow: false: so that its skin is twisted least)
//       mouth: where its breath comes from (arm units; the S: only there the hand holds the boulder over the giant's mouth), at blow for blows s
//       high(x): how high the throw goes over the straight line, fingers: { name: { index: [spread, bend, bend ..], .., thumb: [turn x, y, z, bend ..] } },
//       extra(m, x) -> { bone: { q, p } }: for more bones of its own (the fork's pillars): where each is at the moment m }
//       and, all optional, for a hand that comes out of the rock and sets the boulder down (the switchbacks, the double spiral):
//       place(land, course, k) -> { x, y, z, yaw, s, flip }: where its own frame stands (course frame, metres), instead of `part`; target(course, k, r) -> where the boulder ends (common frame), instead of the start pad;
//       flight: how long it is on its way there, s; fly(f, from, plan) -> where it is then (arm units; f 0..1; plan.pad: the end), instead of the throw's arc; turns: how often it tumbles on the way (1.5);
//       settle: so many s before it is let go it is turned in the fingers until it lies as the host has it;
//       takes(column, course) -> true: this column of the land's (land.js) is the hand's to move: it is left out of the land's mesh and marked `taken`, with r, v and yaw as in a stone below;
//       stones(x) -> [{ set, x, y, r, yaw, top, foot, v }]: columns that move, drawn for it (land.js pillars(); course frame), and lifts(m, x) -> [m up (below 0: sunk) of set 0, 1 .. up to 15] at the moment m }
//     x: { pad, R (the boulder's radius), s, flight (s the throw takes), arm, k, ground (how high the table's top is) }: all in the arm's own units and places: models/build.py's (1 = 10 cm, z up); and land, course: landscape() and fitCourse() as they are
//   makeArm(data) -> the arm as models/giant_hand.py wrote it (the glb's own notes), ready to be bent
//   planHand(arm, moves, landscape, course, k) -> side k's hand on this table;  handAt(plan, t, secs) -> the moment t (s since the making began; secs: how long it takes; null: at rest) ->
//     { P: what is mixed from one moment to the next, away: 0 (at rest) to 1, tip: how bright its fingertip is, size, rough, near: the boulder's, a share of 1 (0: none yet), free: it has left the hand,
//       spin: how it is turned in the hand, lit(band, u): is the band drawn at that angle of the boulder, stroke: the number of the stroke, blow: 0..1 while it blows, land: it is on the pad }
//   poseHand(plan, h) -> { bones: { name: { q, p } }: where each takes the points that lie on it at rest (arm units), ball: { p, q } in the common frame or null, at: the same in arm units }
//   breath(plan, h, pose) -> [[x, y, z, radius (common frame, m), how thick (0 to 1), true: dust off the boulder], ..]: the puffs that are in the air then: out of the giant's mouth, round the boulder and on (none
//     without a `mouth` in its moves). pose: poseHand's: no puff goes through the boulder
//   aimHand(plan, course): the table is somewhere else now
//   toHand(plan, p), fromHand(plan, p): course frame <-> arm units
//   asleep(data, P, by, high) -> { p, q, dark }: each of the arm's points P (arm units, as the .glb has them; by: the bones each hangs on, [[name, share], ..]) as it lies asleep: where, how it is turned, and how
//     much of the ground's shade (high: how high the ground is; left out: none) or of the hand's own it has then, 0 to 1
//   wholeGiant(giant, data, arm) -> the giant whose arm this is, asleep, in one piece with it: { p, n, t, i, dark, limb: the first triangle of the arm's, which have a picture of their own }: what falls to stones (ending.js)
//     giant, arm: { p, n, t, i } (metres round the giant's own middle, z up), the arm with `by`; the pines on it are left out
(function (T) {
  const node = typeof module !== 'undefined', K = node ? require('./course.js') : T, Q = (node ? require('../../engine/client/index.js') : globalThis.MUMR).physics.quat, LAT = (node ? require('./marble.js') : T).BAND_LAT;
  // the stages, as shares of the time until the drawing ends
  const MAKING = { DIG: 0.07, SCOOPED: 0.16, KNEAD: 0.21, ROUND: 0.6, DRAW: 0.63, HALF: 0.815 }, STROKE = { knead: 1.5, draw: 0.6 }, SOFT = 0.16, TURN = 2 * Math.PI, BALL = 0.015;
  const clamp = (v) => Math.max(0, Math.min(1, v)), ease = (v) => { const x = clamp(v); return x * x * (3 - 2 * x); }, mix = (a, b, f) => a + (b - a) * f, mixed = (a, b, f) => a.map((v, i) => v + (b[i] - v) * f);
  const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => add(a, b, -1), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a) => Math.hypot(a[0], a[1], a[2]), unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], about = Q.fromAxisAngle, mul = Q.mul, turn = Q.rotate, inv = Q.conj;
  const align = (a, b) => { const c = cross(a, b), s = len(c); return s < 1e-9 ? [0, 0, 0, 1] : about(c, Math.atan2(s, dot(a, b))); };      // the smallest turn that brings a's way to b's
  const rigid = (q, p, to) => ({ q, p: sub(to, turn(q, p)) }), on = (M, p) => add(turn(M.q, p), M.p), join = (A, B) => ({ q: mul(A.q, B.q), p: on(A, B.p) });
  function fromAxes(x, y, z) {                                                              // a turn from its three columns
    const t = x[0] + y[1] + z[2]; if (t > 0) { const s = Math.sqrt(t + 1) * 2; return [(y[2] - z[1]) / s, (z[0] - x[2]) / s, (x[1] - y[0]) / s, s / 4]; }
    if (x[0] > y[1] && x[0] > z[2]) { const s = Math.sqrt(1 + x[0] - y[1] - z[2]) * 2; return [s / 4, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s]; }
    if (y[1] > z[2]) { const s = Math.sqrt(1 + y[1] - x[0] - z[2]) * 2; return [(y[0] + x[1]) / s, s / 4, (z[1] + y[2]) / s, (z[0] - x[2]) / s]; }
    const s = Math.sqrt(1 + z[2] - x[0] - y[1]) * 2; return [(z[0] + x[2]) / s, (z[1] + y[2]) / s, s / 4, (x[1] - y[0]) / s];
  }
  const twist = (q, w) => { let a = 2 * Math.atan2(dot(q, w), q[3]); while (a > Math.PI) a -= TURN; while (a < -Math.PI) a += TURN; return a; };      // how far q turns about w

  // ---- the arm. Fingers are bent by one row of numbers: for each finger its spread and a bend a bone, for the thumb a turn (3 numbers) and a bend a bone but the first
  function makeArm(d) {
    const a = Object.assign({}, d), bones = Object.fromEntries(d.bones.map(([n, parent, from, to]) => [n, { parent, from, to }])); let n = 0;
    const slot = [...d.fingers, d.thumb].map((B, i) => { const o = { name: B[0].slice(0, -1), B, from: n, thumb: i === d.fingers.length }; n += B.length + (o.thumb ? 2 : 1); return o; });
    const row = (g = {}) => { const o = new Array(n).fill(0); for (const s of slot) (g[s.name] || []).forEach((v, i) => { if (i < s.B.length + (s.thumb ? 2 : 1)) o[s.from + i] = v; }); return o; }, rows = (G) => Object.fromEntries(Object.entries(G).map(([name, v]) => [name, Array.isArray(v) && v[0] && v[0].thumb ? v.map(row) : v]));
    const side = fromAxes(d.f, d.p, cross(d.f, d.p)), right = dot(cross(d.f, d.p), d.t) > 0 ? 1 : -1;
    return Object.assign(a, { bones, slot, row, right, side, grips: { R: d.grips.R, turn: d.grips.turn, knead: rows(d.grips.knead), draw: rows(d.grips.draw) } });
  }
  // the hand's turn that points its fingers along f and its palm along p
  function handTurn(a, f, p) { const x = unit(f), y = unit(sub(p, x.map((v) => v * dot(p, x)))); return mul(fromAxes(x, y, cross(x, y)), inv(a.side)); }
  function bend(a, P, elbow) {
    const S = add(a.S, P.up), l1 = len(sub(a.E, a.S)), l2 = len(sub(a.W, a.E)), v = sub(P.W, S), far = len(v), d = Math.max(Math.min(far, 0.995 * (l1 + l2)), Math.abs(l1 - l2) + 0.05), u = unit(v);
    const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), o = sub(P.pole, S), q = unit(add(o, u, -dot(o, u))), E = add(add(S, u, x), q, Math.sqrt(Math.max(0, l1 * l1 - x * x))), W = add(S, u, d), w = unit(sub(W, E));
    const e = unit(sub(E, S)), U0 = align(sub(a.E, a.S), e), fore = sub(a.W, a.E);
    // (the wrist's turn is shared: the shoulder rolls, the rest is spread along the forearm, as in a real arm)
    const at = (r) => { const U = mul(about(e, r), U0), F = mul(align(turn(U, fore), w), U), D0 = mul(P.R, inv(F)), D = mul(align(turn(D0, w), w), D0); return { U, F, k: twist(D, w), r }; };
    // (elbow: the upper arm is rolled so that the skin of its elbow lies the way the elbow bends)
    let b; if (P.roll === undefined) { const way_ = elbow ? twist(align(turn(U0, unit(cross(sub(a.E, a.S), fore))), unit(cross(e, w))), e) : 0; let best = 1e9; for (let i = -15; i <= 15; i++) { const c = at((i * Math.PI) / 18), cost = elbow ? 0.3 * c.k * c.k + (c.r - way_) ** 2 : c.k * c.k + 0.3 * c.r * c.r; if (cost < best) { best = cost; b = c; } } } else b = at(P.roll);
    let k = b.k; if (P.k !== undefined) while (Math.abs(k - P.k) > Math.PI) k += k < P.k ? TURN : -TURN;      // (the way round that is nearest to the one the keys agreed on)
    const out = { upper: rigid(b.U, a.S, S), fore: rigid(b.F, a.E, E), twist: rigid(mul(about(w, 0.85 * k), b.F), a.E, E), hand: rigid(P.R, a.W, W) };
    const g = P.g, ax = cross(a.f, a.p), way = dot(ax, a.t) > 0 ? -1 : 1;
    for (const s of a.slot) s.B.forEach((name, i) => {
      const { parent, from, to } = a.bones[name]; let R;
      if (s.thumb) { if (i) R = about(cross(sub(to, from), add(a.p, a.f, 0.6)), g[s.from + 2 + i]); else { const r = [0, 1, 2].map((j) => a.f[j] * g[s.from] + a.p[j] * g[s.from + 1] + a.t[j] * g[s.from + 2]), n = len(r); R = n > 1e-9 ? about(r, n) : [0, 0, 0, 1]; } }
      else { R = about(ax, g[s.from + 1 + i]); if (!i) R = mul(R, about(a.p, way * g[s.from])); }
      out[name] = join(out[parent], rigid(R, from, from));
    });
    return { bones: out, E, W, roll: b.r, k, short: Math.max(0, far - 0.995 * (l1 + l2)) };
  }

  // ---- as it lies asleep
  function asleep(d, P, by, high) {
    const back = Object.fromEntries(Object.entries(d.bind).map(([n, m]) => { const q = inv(m.slice(0, 4)); return [n, { q, p: turn(q, m.slice(4)).map((v) => -v) }]; })), STILL = { q: [0, 0, 0, 1], p: [0, 0, 0] }, over = d.shapes.filter((s) => s[0] !== 'upper');
    // (the body under the hand lies in its shade while it is there)
    const shade = (p) => 0.55 * (1 - ease(Math.min(...over.map(([, a, b, ra, rb]) => { const e = sub(b, a), l = dot(e, e), t = l ? clamp(dot(e, sub(p, a)) / l) : 0; return len(sub(p, add(a, e, t))) - ra - (rb - ra) * t; })) / 0.35));
    const o = { p: [], q: [], dark: [] };
    P.forEach((v, i) => {
      let p = [0, 0, 0], main = by[i][0]; for (const b of by[i]) if (b[1]) { p = add(p, on(back[b[0]] || STILL, v), b[1]); if (b[1] > main[1]) main = b; }
      o.p.push(p); o.q.push((back[main[0]] || STILL).q); o.dark.push((by[i][0][0] === 'still' && shade(v)) || (high === undefined ? 0 : 0.6 * (1 - ease((p[2] - high) / 0.3))));
    });
    return o;
  }
  function wholeGiant(giant, d, arm) {
    const at = (P, k) => [P[3 * k], P[3 * k + 1], P[3 * k + 2]], o = d.origin, n = giant.p.length / 3, m = arm.p.length / 3, gone = new Set(d.cut), R = asleep(d, Array.from({ length: m }, (_, k) => at(arm.p, k).map((v, j) => 10 * v + o[j])), arm.by, o[2]), P = R.p.map((p) => p.map((v, j) => (v - o[j]) / 10));
    // (a pine is made of pieces of its own; ending.js has the pines)
    const id = new Map(), piece = P.map((p, k) => { const s = p.map((v) => Math.round(v * 2e4)).join(); if (!id.has(s)) id.set(s, k); return id.get(s); }), root = (k) => { while (piece[k] !== k) k = piece[k] = piece[piece[k]]; return k; };
    for (let k = 0; k < arm.i.length; k += 3) for (const j of [1, 2]) piece[root(arm.i[k + j])] = root(arm.i[k]);
    const body = new Set(); P.forEach((p, k) => { if (!d.pines.some(([x, y, z, h]) => Math.hypot(p[0] - x, p[1] - y) < 0.04 * h && p[2] > z - 0.01 && p[2] < z + 0.11 * h)) body.add(root(k)); });
    const kept = giant.i.filter((_, k) => !gone.has(Math.floor(k / 3))), own = arm.i.filter((_, k) => body.has(root(arm.i[k - (k % 3)]))).map((k) => k + n);
    // (what lies under the table top is not drawn while it sleeps: here it is pressed flat)
    return { p: giant.p.concat(P.flatMap(([x, y, z]) => [x, y, Math.max(-0.003, z)])), n: giant.n.concat(R.q.flatMap((q, k) => turn(q, at(arm.n, k)))), t: giant.t.concat(arm.t), i: kept.concat(own), dark: new Array(n).fill(0).concat(R.dark), limb: kept.length / 3 };
  }

  // ---- where it is on the table
  const toHand = (h, p) => { const x = p[0] - h.x, y = p[1] - h.y, c = Math.cos(h.yaw), s = Math.sin(h.yaw), m = 10 / h.s; return [(h.flip ? -1 : 1) * (x * c + y * s) * m + h.o[0], (y * c - x * s) * m + h.o[1], (p[2] - h.z) * m + h.o[2]]; };
  const fromHand = (h, a) => { const m = h.s / 10, x = (a[0] - h.o[0]) * m * (h.flip ? -1 : 1), y = (a[1] - h.o[1]) * m, c = Math.cos(h.yaw), s = Math.sin(h.yaw); return [h.x + c * x - s * y, h.y + s * x + c * y, h.z + (a[2] - h.o[2]) * m]; };

  const endOf = (moves, c, k) => (moves.target ? moves.target(c, k, BALL) : K.padAt(c, k, BALL)), aimHand = (h, c) => { h.course = c; h.padAt = endOf(h.moves, c, h.k); };
  function planHand(arm, moves, L, c, k) {
    const g = moves.place ? moves.place(L, c, k) : L.giants.find((q) => q.part === moves.part && q.side === k), h = { arm, moves, k, course: c, o: arm.origin, x: g.x, y: g.y, z: g.z, yaw: g.yaw, s: g.s, flip: !!g.flip };
    const pad = endOf(moves, c, k); h.padAt = pad; h.pad = toHand(h, K.fromCommon(c, pad)); h.R = (10 * BALL) / g.s; h.flight = moves.flight !== undefined ? moves.flight : Math.min(1.4, 0.75 + 0.035 * len(sub(h.pad, arm.S))); h.x_ = { pad: h.pad, R: h.R, s: g.s, flight: h.flight, arm, k, ground: arm.origin[2] - (10 * g.z) / g.s, land: L, course: c };
    const rest = { W: arm.W, R: [0, 0, 0, 1], pole: arm.E, up: [0, 0, 0], g: arm.row(), hold: 0 }, F = Object.fromEntries(Object.entries(moves.fingers || {}).map(([n, v]) => [n, arm.row(v)])); let last = rest, was = { roll: 0, k: 0 };
    h.keys = [{ at: 0, e: 'stop', P: { ...rest, roll: 0, k: 0 } }].concat(moves.keys(h.x_).map((q) => {
      const P = { ...last }; if (q.rest) Object.assign(P, rest); if (q.f || q.p) P.R = handTurn(arm, q.f || turn(last.R, arm.f), q.p || turn(last.R, arm.p));
      if (q.g !== undefined) { P.hold = q.g === 'hold' ? 1 : 0; if (!P.hold) P.g = F[q.g]; } if (q.pole) P.pole = q.pole; if (q.up !== undefined) P.up = Array.isArray(q.up) ? q.up : [0, 0, q.up]; if (q.wrist) P.W = q.wrist;
      if (q.ball) P.W = add(q.ball, turn(P.R, sub(arm.W, heldAt(arm, h.R, q.at === undefined ? 1 : sizeAt(q.at)).c)));
      delete P.roll; delete P.k; const b = bend(arm, P, q.elbow === undefined ? moves.elbow : q.elbow), end = q.rest ? { roll: 0, k: 0 } : { roll: b.roll, k: b.k }; if (!q.rest) while (Math.abs(end.k - was.k) > Math.PI) end.k += end.k < was.k ? TURN : -TURN; Object.assign(P, end); was = end; last = P;
      return { ...q, e: q.e || 'stop', P, short: b.short };
    }));
    h.high = moves.high(h.x_); return h;
  }
  // when a key is (s since the making began)
  // the boulder is on the pad a moment before it is ready: a page that draws slowly must have it there when the host's real one comes
  const landAt = (secs) => secs - 0.3;
  // how far the making is, evenly: the host's number (goal) comes in steps of 1/255. dt: s since this page's last frame
  const smoothMade = (made, goal, dt, secs) => { const on = made + Math.max(0, dt) / secs; return made <= 0 || goal <= 0 || goal >= 1 || Math.abs(goal - on) > 0.02 ? goal : Math.max(made, on + (goal - on) * Math.min(1, 2 * dt)); };
  const timeOf = (h, q, secs) => (q.after !== undefined ? secs + q.after : q.end !== undefined ? landAt(secs) + q.end : q.at * (landAt(secs) - h.moves.tail));

  // ---- the boulder in the hand: how big, and which fingers hold it. u: the share of the time until the drawing ends
  const sizeAt = (u) => (u < MAKING.DIG ? 0 : u < MAKING.KNEAD ? mix(0.12, 0.6, ease((u - MAKING.DIG) / (MAKING.SCOOPED - MAKING.DIG))) : mix(0.6, 1, ease((u - MAKING.KNEAD) / (MAKING.ROUND - 0.06 - MAKING.KNEAD))));
  // (the grips were solved for a few sizes of ball: between them they are mixed)
  function heldAt(a, R, size) {
    const G = a.grips, r = Math.max(G.R[0], Math.min(G.R[G.R.length - 1], R * size)); let i = 0; while (i < G.R.length - 2 && r > G.R[i + 1]) i++; const f = clamp((r - G.R[i]) / (G.R[i + 1] - G.R[i]));
    const by = (list) => mixed(list[i], list[i + 1], f), all = (S) => ({ still: by(S.still), ahead: by(S.ahead), back: by(S.back), off: by(S.off) }); return { c: by(G.knead.c), knead: all(G.knead), draw: all(G.draw), tip: unit(by(G.draw.tip)) };
  }
  // a stroke: the fingers turn the ball on (0 to PUSH), let go a little and come back
  const PUSH = 0.6; function stroke(S, f) {
    if (f < PUSH) return mixed(S.back, S.ahead, ease(f / PUSH)); const x = (f - PUSH) / (1 - PUSH), way = mixed(S.ahead, S.back, ease(x)); return mixed(way, S.off, Math.sin(Math.PI * x));
  }
  const count = (s, stroke_) => Math.max(3, Math.round(s / stroke_));

  function handAt(h, t, secs) {
    const { arm, moves } = h, M = MAKING, D = landAt(secs) - moves.tail, over = secs + moves.back;
    if (t === null || t <= 0 || t >= over) return { P: h.keys[0].P, away: 0, tip: 0, size: 0, rough: 0, near: 0, free: true, spin: [0, 0, 0, 1], lit: () => true, stroke: 0, blow: 0, land: t !== null && t > 0, rest: true };
    // what the keys say, softened over a moment to each side
    const at = (s) => { let i = 0; while (i < h.keys.length - 1 && timeOf(h, h.keys[i + 1], secs) <= s) i++; const a = h.keys[i], b = h.keys[i + 1]; if (!b) return a.P; const from = timeOf(h, a, secs), x = clamp((s - from) / Math.max(1e-6, timeOf(h, b, secs) - from)); return mixP(a.P, b.P, b.e === 'pass' ? x : b.e === 'go' ? x * x : ease(x)); };
    const w = Math.min(SOFT, t, over - t); let P = null, all = 0; for (const [d, n] of [[-0.75, 1], [-0.375, 2], [0, 3], [0.375, 2], [0.75, 1]]) { all += n; const p = at(t + d * w); P = P ? mixP(P, p, n / all) : p; }
    const u = t / D, size = sizeAt(u), H = heldAt(arm, h.R, size), free = t >= landAt(secs) - h.flight, land = t >= landAt(secs), ax = arm.t;
    // the lump: strokes that turn it on about the thumb's side of the hand
    const kn = [M.KNEAD * D, M.ROUND * D], n = count(kn[1] - kn[0], STROKE.knead), s = clamp((t - kn[0]) / (kn[1] - kn[0])) * n, i = Math.min(n - 1, Math.floor(s)), kneads = u > M.KNEAD && u < M.ROUND, still = (u_) => Math.min(ease((u_ - M.KNEAD) / 0.02), ease((M.ROUND - u_) / 0.02));
    // the bands: the ball is turned once round for each, the fingertip stays where it is; in between it is tilted to the other one
    const draws = u >= M.DRAW && u < 1, A = [clamp((u - M.DRAW) / (M.HALF - 0.012 - M.DRAW)), clamp((u - M.HALF - 0.012) / (0.985 - M.HALF - 0.012))], tilt = ease((u - M.HALF + 0.012) / 0.024), nd = count((M.HALF - M.DRAW) * D, STROKE.draw), band = u < M.HALF ? 0 : 1, sd = A[band] * nd, id = Math.min(nd - 1, Math.floor(sd));
    const turned = A.map((x) => { const y = x * nd, j = Math.min(nd - 1, Math.floor(y)); return (TURN * (x >= 1 ? nd : j + ease((y - j) / PUSH))) / nd; });
    let g = H.knead.still; if (kneads) g = mixed(g, stroke(H.knead, s - i), still(u)); else if (u >= M.ROUND) { g = mixed(g, H.draw.still, ease((u - M.ROUND) / (M.DRAW - M.ROUND))); if (draws && A[band] > 0 && A[band] < 1) g = stroke(H.draw, sd - id); if (draws) g = mixed(H.draw.still, g, Math.min(1, 12 * A[band], 12 * (1 - A[band]))); }
    P = { ...P, g: mixed(P.g, g, P.hold) };
    if (P.hold > 0) { const b = P.hold * Math.sin((Math.PI * clamp(u - M.KNEAD)) / (1 - M.KNEAD)), y = t * 1.3; if (u > M.KNEAD && u < 1) P.W = add(P.W, [0.012 * Math.sin(y), 0.012 * Math.sin(1.7 * y), 0.014 * Math.sin(0.8 * y)], b); }      // (it is never quite still)
    // how the ball is turned in the hand: rolled about the thumb's side; then on the axis whose band the fingertip touches
    const d = H.tip, e = unit(add(ax, d, -dot(ax, d))), pole = (up) => add(e.map((v) => v * Math.cos(LAT)), d, up * Math.sin(LAT)), M_ = (z) => { const x = unit(add(d, z, -dot(d, z))); return fromAxes(x, cross(z, x), z); };
    const lean = pole(1 - 2 * tilt), spin = u < M.ROUND ? about(ax, 2 * arm.grips.turn * (i + ease((s - i) / PUSH))) : mul(about(unit(lean), turned[0] + turned[1]), M_(unit(lean)));
    const drawn = u >= 1 ? [1, 1] : turned.map((x) => x / TURN), lit = (b, a_) => { const a = h.flip ? a_ - Math.PI : -a_, r = ((a % TURN) + TURN) % TURN; return r < drawn[b] * TURN - 1e-6; };
    const off = len(sub(P.W, arm.W)) + 0.3 * Math.acos(Math.min(1, Math.abs(P.R[3]))), blow = clamp((t - (landAt(secs) + (moves.blow || -2.6))) / (moves.blows || 0.9));
    return { P, away: clamp(off / 0.15), tip: Math.min(ease((u - M.ROUND) / 0.03), 1 - ease((u - 1) / 0.03)), size, rough: 1 - ease((u - M.SCOOPED) / (M.ROUND - 0.03 - M.SCOOPED)), near: clamp((u - M.DIG) / (M.KNEAD - M.DIG)), free, spin, lit, stroke: kneads ? i : draws ? n + id + band * nd : 0, blow: blow > 0 && blow < 1 ? blow : 0, land, t, secs, c: H.c };
  }
  // from one pose to another (a key to the next, or when the making is broken off)
  function mixP(a, b, f) { if (f <= 0) return a; if (f >= 1) return b; return { W: mixed(a.W, b.W, f), R: Q.slerp(a.R, b.R, f), pole: mixed(a.pole, b.pole, f), up: mixed(a.up, b.up, f), g: mixed(a.g, b.g, f), hold: mix(a.hold, b.hold, f), roll: mix(a.roll, b.roll, f), k: mix(a.k, b.k, f) }; }

  // a turn in arm units as it is in the common frame (what is seen in a mirror is still a real ball)
  const outTurn = (h, q) => mul(about([0, 0, 1], h.course.table.ang + h.yaw), h.flip ? [q[0], -q[1], -q[2], q[3]] : q), outAt = (h, p) => K.toCommon(h.course, fromHand(h, p));
  function poseHand(h, m) {
    const b = bend(h.arm, m.P); if (h.moves.extra) Object.assign(b.bones, h.moves.extra(m, h.x_)); if (!m.size || m.rest) return Object.assign(b, { ball: null });
    const t0 = landAt(m.secs) - h.flight, S = h.moves.settle, held = (B, x) => { const q = outTurn(h, mul(x.P.R, x.spin)); return { at: on(B.hand, x.c), q: S ? Q.slerp(q, [0, 0, 0, 1], ease((x.t - t0 + S) / S)) : q }; };
    if (!m.free) { const o = held(b.bones, m); return Object.assign(b, { at: o.at, ball: { p: outAt(h, o.at), q: o.q } }); }
    if (m.t >= m.secs) return Object.assign(b, { ball: null });
    // thrown: from where it left the fingers over an arc to the middle of the pad, tumbling until it lies as the host has it
    const from = handAt(h, t0 - 1e-6, m.secs), o = held(bend(h.arm, from.P).bones, from), f = clamp((m.t - t0) / Math.max(1e-6, h.flight)), at = h.moves.fly ? h.moves.fly(f, o.at, h) : add(mixed(o.at, h.pad, f), [0, 0, 4 * h.high * f * (1 - f)]);
    const p0 = outAt(h, o.at), w = unit([p0[1] - h.padAt[1], h.padAt[0] - p0[0], 0]), spin = (h.moves.turns !== undefined ? h.moves.turns : 1.5) * TURN; return Object.assign(b, { at, ball: { p: f >= 1 ? h.padAt : outAt(h, at), q: mul(about(w, -(1 - f) * spin), Q.slerp(mul(about(w, spin), o.q), [0, 0, 0, 1], ease(f))) } });
  }

  const BREATH = { PUFFS: 130, AIR: 90, LIFE: 0.75, DUST: 0.9, LATE: 0.18 }, rnd = (i, j) => { const x = Math.sin(i * 78.233 + j * 37.719 + 4.1) * 43758.5453; return x - Math.floor(x); };      // (LATE: s until it is at the boulder)
  function breath(h, m, pose) {
    const { mouth, blow, blows } = h.moves, s = mouth && !m.rest ? m.t - landAt(m.secs) - blow : 0; if (s <= 0 || s >= blows + BREATH.DUST) return [];
    if (!h.blown || h.blown.secs !== m.secs) h.blown = { secs: m.secs, at: poseHand(h, handAt(h, landAt(m.secs) + blow + blows / 2, m.secs)).at };
    const to = h.blown.at, way = sub(to, mouth), l = len(way), d = unit(way), x = unit(cross(d, [0, 1, 0])), y = cross(d, x), out = [];
    for (let i = 0; i < BREATH.PUFFS; i++) {
      const dust = i >= BREATH.AIR, n = dust ? (i - BREATH.AIR) / (BREATH.PUFFS - BREATH.AIR) : i / BREATH.AIR, u = (s - (dust ? BREATH.LATE + (blows - BREATH.LATE) * n : blows * n)) / (dust ? BREATH.DUST : BREATH.LIFE); if (u <= 0 || u >= 1) continue;
      const a = TURN * rnd(i, 1), w = Math.sqrt(rnd(i, 2)), side = add(x.map((v) => v * Math.cos(a)), y, Math.sin(a)), gone = 1 - (1 - u) ** 1.8; let q, r;
      if (dust) { r = 0.045 + 0.09 * Math.sqrt(u); q = add(add(add(to, side, h.R * w + 0.4 * w * gone), d, h.R * (1 - w) + 1.5 * l * gone * (0.6 + 0.4 * rnd(i, 3))), [0, 0, 1], -0.25 * u * u); }
      else { r = 0.05 + 0.13 * Math.sqrt(u); const f = 2.3 * l * gone; q = add(add(mouth, d, f), side, w * (0.05 + 0.25 * f / l)); }
      if (pose.ball) { const v = sub(q, pose.at), e = len(v) || 1, o = h.R + 0.4 * r; if (e < o) q = add(pose.at, v, o / e); }
      out.push([...K.toCommon(h.course, fromHand(h, q)), (r * h.s) / 10, dust ? 0.8 * (1 - u) : 0.8 * Math.min(1, 0.7 + 8 * u) * (1 - u) ** 1.2, dust]);
    }
    return out;
  }

  const handMoves = (map) => { const name = `moves_${map}`; if (!node) return T[name] || null; const f = require('node:path').join(__dirname, `giant-hand-${map}.js`); return require('node:fs').existsSync(f) ? require(f)[name] : null; };
  Object.assign(T, { MAKING, landAt, smoothMade, makeArm, planHand, aimHand, handAt, poseHand, BREATH, breath, handMoves, mixHand: mixP, toHand, fromHand, handTurn, bendHand: bend, asleep, wholeGiant });
})(typeof module !== 'undefined' ? module.exports : (globalThis.TUMBLE = globalThis.TUMBLE || {}));
