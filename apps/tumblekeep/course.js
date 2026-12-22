// The course fitted to a table: a map (maps.js) scaled to the table, orange's lane and blue's made from it by the map's symmetry, both as
// paths of points with heights; the fixtures the physics stands on (floors, rails, plazas, gates); where each side's stick and trays stand
// (on a shelf just beyond its end of the table). Worked out from the table (shared data, common frame), so the host's physics and every
// page get the same course (Rule 1). No THREE, no DOM.
//   The course frame: u along the table's long side (side 0's end at u < 0), v across, z up from the table top.
//   fitCourse(table, mapId, height = 1) -> null (too small) | { table, map, height, rise, lanes: [{ main, side, sJoin, length }], fixtures, gates, sticks, flicks,
//     trays, shelves, open, plazas, tracks, wards }: tracks[k]: from behind side k's gate to its giant's ear { P, cum, length, r (its tightest bend) }
//   courseOf(s): the course of the shared state (doc.tumble): its table, its map and the course height of its settings
//   inWard(course, p) -> the side whose gate's barrier the point is inside, or null: from wards[k] (m before the gate; the lane's last 20 cm, or a fifth of a
//     short lane) to the ear, WARD.h high. No block may be there: one that touches it bursts
//   onTrack(course, k, p) -> { d (off the track's middle line), left (m from there to the ear) }
//   locate(course, k, p) -> { s (0..1 along lane k), d (off its centre line; sd signed, left +), dir (level, common), z (its surface), grade (rise per
//     metre), at (metres along its path), x, y (the centre line's point), side (on the side route), open (in an open spot or a plaza) }
//   padAt(course, k, r), toCommon(course, [u, v, z]), fromCommon(course, [x, y, z])
(function (T) {
  const node = typeof module !== 'undefined';
  const M = node ? require('../../engine/client/index.js') : globalThis.MUMR;
  const MP = node ? require('./maps.js') : T;
  const Q = M.physics.quat;
  const C = { RISE: [0.15, 0.5], LANE_W: 0.08, RAIL_T: 0.01, RAIL_H: 0.025, FLOOR_T: 0.01, GATE_T: 0.015, GATE_H: 0.05, MARGIN: 0.05, SHELF: 0.14, EXT: 0.012,
    BUILD: 0.12, WARD: { len: 0.2, h: 0.09 }, TRACK: { half: 0.028, wall: 0.037, top: 0.016 } };      // RISE: a course rises by 15% of its lanes' length, at most 50 cm (a map may have its own)
  const MIN_TABLE = { l: 1.0, w: 0.5 };
  const mul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
  const lerp = (a, b, f) => a + (b - a) * f;
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

  function toCommon(c, p) { const t = c.table, co = Math.cos(t.ang), s = Math.sin(t.ang); return [t.cx + p[0] * co - p[1] * s, t.cy + p[0] * s + p[1] * co, t.z + p[2]]; }
  function fromCommon(c, p) { const t = c.table, co = Math.cos(t.ang), s = Math.sin(t.ang), dx = p[0] - t.cx, dy = p[1] - t.cy; return [dx * co + dy * s, -dx * s + dy * co, p[2] - t.z]; }

  // heights: points that carry one keep it, the rest are interpolated by length between them (the first defaults to 1, the last to 0)
  function fillHeights(pts) {
    if (pts[0][2] === undefined) pts[0][2] = 1;
    if (pts[pts.length - 1][2] === undefined) pts[pts.length - 1][2] = 0;
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    let a = 0;
    for (let i = 1; i < pts.length; i++) if (pts[i][2] !== undefined) {
      for (let j = a + 1; j < i; j++) pts[j][2] = pts[a][2] + ((pts[i][2] - pts[a][2]) * (cum[j] - cum[a])) / ((cum[i] - cum[a]) || 1);
      a = i;
    }
    return pts;
  }
  const cumLen = (P) => { const cum = [0]; for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(...sub(P[i], P[i - 1]))); return cum; };

  // the point a distance `at` (m) along a path
  function along(P, cum, at) {
    for (let i = 1; i < P.length; i++) if (cum[i] >= at) { const f = (at - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1); return P[i - 1].map((v, j) => v + (P[i][j] - v) * f); }
    return P[P.length - 1].slice();
  }

  // a path with exact sides: points beside it lie on the lines the rails' boxes stand on (mitred corners)
  function way(P, before = 0) {
    P = P.map((p) => p.slice());
    if (before) { const d = P[0].map((v, j) => v - P[1][j]), l = Math.hypot(...d); P[0] = P[0].map((v, j) => v + (d[j] / l) * before); }
    const n = P.slice(1).map((b, i) => { const x = b[0] - P[i][0], y = b[1] - P[i][1], l = Math.hypot(x, y) || 1; return [-y / l, x / l]; });
    const m = P.map((_, i) => { const a = n[Math.max(0, i - 1)], b = n[Math.min(n.length - 1, i)], x = a[0] + b[0], y = a[1] + b[1], k = x * b[0] + y * b[1]; return [x / k, y / k]; });
    const cum = [0]; for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1], P[i][2] - P[i - 1][2]));
    const at = (d, y, h, low = -9) => { let i = 0; while (i < P.length - 2 && cum[i + 1] < d) i++; const f = (d - cum[i]) / (cum[i + 1] - cum[i]); return [0, 1].map((j) => lerp(P[i][j], P[i + 1][j], f) + lerp(m[i][j], m[i + 1][j], f) * y).concat(Math.max(low, lerp(P[i][2], P[i + 1][2], f) + h)); };
    return { P, m, n, cum, len: cum[cum.length - 1], at };
  }
  // ---- the track behind a gate, to the ear of the giant it protects: level, narrower than a lane, with low kerbs; at its start as wide as the lane
  function trackWay(P) { const W = way(P), at = W.at, w = C.LANE_W / 2 / C.TRACK.half - 1; W.at = (d, y, ...a) => at(d, y * (1 + w * Math.max(0, 1 - d / 0.04)), ...a); return W; }
  // from a the way da, round to b arriving against db: of all its curves the one with the widest bend
  function bend(a, da, b, db, room) {
    let best = null;
    const L = Math.hypot(a[0] - b[0], a[1] - b[1]), N = 20;
    for (let i = 1; i <= 14; i++) for (let j = 1; j <= 14; j++) {
      const h = (i / 14) * (0.06 + L), k = (j / 14) * L * 0.9, Q = [a, [a[0] + da[0] * h, a[1] + da[1] * h], [b[0] + db[0] * k, b[1] + db[1] * k], b], P = [];
      for (let s = 0; s <= N; s++) { const t = s / N, u = 1 - t, w = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t]; P.push([0, 1].map((x) => w[0] * Q[0][x] + w[1] * Q[1][x] + w[2] * Q[2][x] + w[3] * Q[3][x]).concat(0)); }
      if (!P.every((p) => room(p))) continue;
      let r = 9;
      for (let s = 1; s < N; s++) { const v = [P[s][0] - P[s - 1][0], P[s][1] - P[s - 1][1]], w = [P[s + 1][0] - P[s][0], P[s + 1][1] - P[s][1]], lv = Math.hypot(...v), lw = Math.hypot(...w), t = Math.abs(Math.atan2(v[0] * w[1] - v[1] * w[0], v[0] * w[0] + v[1] * w[1])); r = Math.min(r, (lv + lw) / 2 / Math.max(t, 1e-6)); }
      if (!best || r > best.r) best = { r, P };
    }
    return best;
  }

  function fitCourse(table, mapId, height = 1) {
    if (!table || ![table.cx, table.cy, table.hx, table.hy, table.ang, table.z].every(Number.isFinite)) return null;
    const min = MP.minTable(mapId);
    if (2 * table.hx < min.l - 1e-9 || 2 * table.hy < min.w - 1e-9) return null;
    const map = MP.mapById(mapId), c = { table: Object.assign({}, table), map: map.id, height, len: 2 * table.hx };
    const sx = (table.hx - C.MARGIN) / 95, sy = (table.hy - C.MARGIN) / 57.5;
    const frame = (p) => [(p[0] - 95) * sx, (57.5 - p[1]) * sy, p[2]];                     // the picture's frame -> the course frame (h kept)
    const flip = map.sym === 'mirror' ? (p) => [-p[0], p[1], p[2]] : (p) => [-p[0], -p[1], p[2]];
    const flat = MP.samplePath(map.main, map.round).map(frame), [per, most] = map.rise || C.RISE, RISE = c.rise = height * Math.min(most, per * flat.slice(1).reduce((a, p, i) => a + Math.hypot(p[0] - flat[i][0], p[1] - flat[i][1]), 0));
    const path = (cmds) => fillHeights(MP.samplePath(cmds, map.round).map(frame)).map((p) => [p[0], p[1], p[2] * RISE]);
    // both routes of a lane with a side route are cut into pieces of at most 3 cm, so rails and floor can be left out piece by piece where they meet
    const fine = (P) => { const out = [P[0]]; for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.03); for (let j = 1; j <= n; j++) out.push(a.map((v, m) => v + ((b[m] - v) * j) / n)); } return out; };
    // a ramp both routes start on: [from x, to x, from height, to height] of the picture, level across the table; each route has a point where it ends
    const R = c.ramp = map.ramp ? { u0: (map.ramp[0] - 95) * sx, u1: (map.ramp[1] - 95) * sx, z0: map.ramp[2] * RISE, z1: map.ramp[3] * RISE } : null;
    const onRamp = (P) => { if (!R) return P; const i = P.findIndex((p) => p[0] >= R.u1 - 1e-9), a = P[i - 1], b = P[i], f = (R.u1 - a[0]) / (b[0] - a[0]); return P.slice(0, i).concat(f < 1 - 1e-6 ? [a.map((v, j) => lerp(v, b[j], f))] : [], P.slice(i)).map((p, j) => (j <= i ? [p[0], p[1], rampZ(R, p[0])] : p)); };
    const oMain = map.side ? onRamp(fine(path(map.main))) : path(map.main), oSide = map.side ? onRamp(fine(path(map.side))) : null;
    const lanes = [[oMain, oSide], [oMain.map(flip), oSide ? oSide.map(flip) : null]];
    // open spots (no rails): the map's, both lanes', and where a side route leaves and joins its main route
    c.open = [];
    for (const o of map.open || []) { const p = frame([o.x, o.y, 0]); for (const q of map.sym === 'mirror' && Math.abs(p[0]) < 1e-6 ? [p] : [p, flip(p)]) c.open.push({ p: toCommon(c, q), r: o.r * (sx + sy) / 2 }); }
    c.lanes = lanes.map(([mn, sd], k) => {
      const main = mn.map((p) => toCommon(c, p)), side = sd ? sd.map((p) => toCommon(c, p)) : null;
      const cm = cumLen(main), cs = side ? cumLen(side) : null;
      return { side: k, main, cumMain: cm, length: cm[cm.length - 1], sidePath: side, cumSide: cs, sideLength: cs ? cs[cs.length - 1] : 0, sJoin: 0 };
    });
    for (const l of c.lanes) { l.side = l.sidePath; delete l.sidePath; }
    c.lanes.forEach((l, k) => { if (l.side) l.sJoin = locateMain(c, k, l.side[0]).s; });
    c.fixtures = [];
    c.plazas = [];
    for (const pz of map.plazas || []) {
      const p = frame([pz.x, pz.y, 0]);
      for (const q of map.sym === 'mirror' && Math.abs(p[0]) < 1e-6 ? [p] : [p, flip(p)]) {
        const at = toCommon(c, [q[0], q[1], pz.z * RISE - C.FLOOR_T / 2]), size = [pz.w * sx, pz.h * sy, C.FLOOR_T];
        c.plazas.push({ p: toCommon(c, [q[0], q[1], pz.z * RISE]), size, u: q[0], v: q[1], z: pz.z * RISE });
        c.fixtures.push({ kind: 'plaza', size, p: at, q: Q.fromAxisAngle([0, 0, 1], table.ang) });
      }
    }
    // the tracks after the plazas: a rail is left out only over a plaza's floor, or inside the lane's other route (where the fork's side
    // route leaves and joins its main route); an open circle bigger than the floor under it left gaps boulders fell through (first headset run)
    c.lanes.forEach((l, k) => {
      for (const [P, other] of [[l.main, l.side], [l.side, l.main]]) {
        if (!P) continue;
        const cum = other ? cumLen(other) : null;
        const skip = (p) => !!plazaAt(c, p) || (!!other && (() => { const n = nearest(other, cum, p); return n.d < C.LANE_W / 2 + C.RAIL_T * 0.4 && Math.abs(n.z - p[2]) < 0.04; })());      // (where both run as one, both keep their rails)
        // the side route's floor is left out where it lies inside its main route's lane: flat over a main route that keeps sloping down, it
        // stood up as a ledge in the main lane and turned boulders onto the side route, where they stopped (first headset run's fix)
        const under = P === l.side ? (p) => { const n = nearest(l.main, l.cumMain, p); return n.d < C.LANE_W / 2; } : () => false;
        const ramp = (p) => !!R && fromCommon(c, p)[0] * (k ? -1 : 1) < R.u1;
        addTrack(c, P, k, skip, (p) => ramp(p) || under(p));
      }
    });
    for (const pz of c.plazas) addRim(c, pz);
    if (R) for (const k of [0, 1]) addRamp(c, k);
    // a stop at each lane's start, where the giant's hand stands: a boulder that backs up to ram a block must not roll out there
    c.lanes.forEach((l, k) => { const a = l.main[0], b = l.main[1], d = Math.atan2(b[1] - a[1], b[0] - a[0]); c.fixtures.push({ kind: 'stop', side: k, size: [0.008, C.LANE_W + 2 * C.RAIL_T, 0.045], p: [a[0] - Math.cos(d) * 0.004, a[1] - Math.sin(d) * 0.004, a[2] + 0.0125], q: Q.fromAxisAngle([0, 0, 1], d) }); });
    // the gates: side k's gate at the end of the lane coming at it (lane 1 - k)
    c.gates = [null, null];
    c.lanes.forEach((l, j) => {
      const P = l.main, e = P[P.length - 1], b = P[P.length - 2], d = sub(e, b), dl = Math.hypot(d[0], d[1]) || 1, u = [d[0] / dl, d[1] / dl];
      const g = [e[0] + u[0] * C.GATE_T / 2, e[1] + u[1] * C.GATE_T / 2, e[2] + C.GATE_H / 2];
      c.gates[1 - j] = g;
      c.fixtures.push({ kind: 'gate', side: 1 - j, size: [C.GATE_T, C.LANE_W + 2 * C.RAIL_T, C.GATE_H], p: g, q: Q.fromAxisAngle([0, 0, 1], Math.atan2(u[1], u[0])) });
    });
    c.tracks = [0, 1].map((k) => addEarTrack(c, map, k, lanes[1 - k][0], lanes.flat().filter(Boolean)));
    c.wards = [0, 1].map((k) => Math.min(C.WARD.len, c.lanes[1 - k].length / 5));
    // the walls have no friction at all, so a boulder that rolls along one keeps its speed, and a clear track is a very fast one (they gripped like the floor: headset run 2026-12-22)
    for (const f of c.fixtures) if (f.kind === 'rail' || f.kind === 'rim' || f.kind === 'kerb') f.friction = 0;
    // each side's shelf just beyond its end of the table: the small hand that flicks, the stick, the tray of fixed blocks and the tray of loose ones
    const end = (k, v) => { const u = -(table.hx + C.SHELF / 2), q = k ? [-u, -v, 0] : [u, v, 0]; return toCommon(c, q); };
    c.shelves = [0, 1].map((k) => ({ p: end(k, 0), yaw: table.ang + (k ? Math.PI : 0), size: [C.SHELF, 0.32, 0.02] }));
    c.flicks = [0, 1].map((k) => end(k, 0.109));             // (its post stands 4.4 cm further out, just on the shelf)
    c.hinges = [0, 1].map((k) => hingeOf(c, k));
    c.sticks = [0, 1].map((k) => end(k, 0.031));
    c.trays = [0, 1].map((k) => ({ fixed: end(k, -0.046), loose: end(k, -0.12) }));
    // the shelves are solid: a loose block taken from a tray, or put down, rests on them
    for (const sh of c.shelves) c.fixtures.push({ kind: 'shelf', size: sh.size, p: [sh.p[0], sh.p[1], sh.p[2] - sh.size[2] / 2], q: Q.fromAxisAngle([0, 0, 1], sh.yaw) });
    return c;
  }

  // side k's track: on a map whose giants lie there, round into the ear (models/kit.js knows where it is); else straight on, as far as there is
  // room (shortcut: until that map gets its giants). P: the lane that comes at the gate, lanes: every route (course frame) -> { P, cum, length, r }
  function addEarTrack(c, map, k, P, lanes) {
    const { half, wall, top } = C.TRACK, hx = c.table.hx - wall - 0.002, hy = c.table.hy - wall - 0.002, s = k ? -1 : 1;
    const e = P[P.length - 1], b = P[P.length - 2], l = Math.hypot(e[0] - b[0], e[1] - b[1]), u = [(e[0] - b[0]) / l, (e[1] - b[1]) / l], a = [e[0] + u[0] * C.GATE_T, e[1] + u[1] * C.GATE_T];
    const onTable = (p) => Math.abs(p[0]) <= hx && Math.abs(p[1]) <= hy;
    let t;
    if (map.giant) {
      const g = (node ? require('./models/kit.js') : T).KIT.giant, ear = [0, 1].map((j) => s * (map.giant[j] * (j ? c.table.hy : c.table.hx) + g.ear[j] + g.out[j] * 0.016));
      t = bend(a, u, ear, [g.out[0] * s, g.out[1] * s], onTable);
    } else {
      const line = (L) => [0, 1, 2, 3, 4, 5, 6].map((i) => [a[0] + (u[0] * L * i) / 6, a[1] + (u[1] * L * i) / 6, 0]);
      const free = (p) => onTable(p) && lanes.every((Q) => Q === P || Q.every((q) => q[2] > 0.07 || (q[0] - a[0]) * u[0] + (q[1] - a[1]) * u[1] <= 0 ||          // (what lies before the gate is not in the way)
        Math.hypot(q[0] - p[0], q[1] - p[1]) > C.LANE_W / 2 + C.RAIL_T + wall));
      let L = 0.14; while (L > 0.05 && !line(L).slice(1).every(free)) L -= 0.01;
      t = { P: line(L), r: 9 };
    }
    const W = trackWay(t.P);
    const box = (kind, A, B, w, z0, z1) => { const d = [B[0] - A[0], B[1] - A[1]]; c.fixtures.push({ kind, side: k, size: [Math.hypot(...d) + 0.002, w, z1 - z0], p: toCommon(c, [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (z0 + z1) / 2]), q: Q.fromAxisAngle([0, 0, 1], c.table.ang + Math.atan2(d[1], d[0])) }); };
    box('trackfloor', e, a, C.LANE_W, -C.FLOOR_T, 0);                                       // (under the gate, between its posts)
    for (const r of [1, -1]) { const o = [-u[1] * r * (C.LANE_W + C.RAIL_T) / 2, u[0] * r * (C.LANE_W + C.RAIL_T) / 2]; box('kerb', [e[0] + o[0], e[1] + o[1]], [a[0] + o[0], a[1] + o[1]], C.RAIL_T, -C.FLOOR_T, C.RAIL_H); }
    for (let i = 0; i < W.P.length - 1; i++) {
      const d = [W.cum[i], W.cum[i + 1]];
      box('trackfloor', W.at(d[0], 0, 0), W.at(d[1], 0, 0), 2 * C.TRACK.half, -C.FLOOR_T, 0);
      for (const r of [1, -1]) box('kerb', W.at(d[0], (r * (half + wall)) / 2, 0), W.at(d[1], (r * (half + wall)) / 2, 0), wall - half, -C.FLOOR_T, top);
    }
    const Pc = t.P.map((p) => toCommon(c, p)), cum = cumLen(Pc);
    return { P: Pc, cum, length: cum[cum.length - 1], r: t.r };
  }
  function onTrack(c, k, p) { const t = c.tracks[k], n = nearest(t.P, t.cum, p); return { d: n.d, left: t.length - n.at }; }
  function inWard(c, p) {
    for (const k of [0, 1]) {
      const l = c.lanes[1 - k], t = onTrack(c, k, p), h = p[2] - c.table.z;
      if (t.d < C.TRACK.wall && h > -0.02 && h < C.WARD.h) return k;
      const n = locateMain(c, 1 - k, p), left = l.length - n.at;                             // (the main route's end only, as it is drawn: a side route may be built on until it joins)
      if (left < c.wards[k] && n.d < C.LANE_W / 2 + C.RAIL_T && p[2] - n.z > -0.02 && p[2] - n.z < C.WARD.h) return k;
    }
    return null;
  }
  const courseOf = (s) => (s && s.table ? fitCourse(s.table, s.map, s.set && s.set.height) : null);

  // a path's floors and rails: one box a segment (curves are short segments), tilted to its slope; no rail inside an open spot
  function addTrack(c, P, k, inOpen, noFloor = () => false) {
    for (let i = 0; i < P.length - 1; i++) {
      const a = P[i], b = P[i + 1], d = sub(b, a), L = Math.hypot(d[0], d[1]);
      if (L < 1e-6) continue;
      const q = Q.normalize(mul(Q.fromAxisAngle([0, 0, 1], Math.atan2(d[1], d[0])), Q.fromAxisAngle([0, 1, 0], Math.atan2(-d[2], L))));
      const n = Q.rotate(q, [0, 0, 1]), mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], len3 = Math.hypot(L, d[2]);
      if (!noFloor(mid)) c.fixtures.push({ kind: 'floor', side: k, size: [len3 + C.EXT, C.LANE_W, C.FLOOR_T], p: mid.map((v, j) => v - n[j] * C.FLOOR_T / 2), q });
      for (const s of [-1, 1]) {
        const o = Q.rotate(q, [0, s * (C.LANE_W + C.RAIL_T) / 2, 0]), p = mid.map((v, j) => v + o[j] + n[j] * (C.RAIL_H - C.FLOOR_T) / 2);
        if (!inOpen(p)) c.fixtures.push({ kind: 'rail', side: k, size: [len3 + C.EXT * 0.5, C.RAIL_T, C.RAIL_H + C.FLOOR_T], p, q });
      }
    }
  }

  // the ramp both routes start on (a mirrored map's): strips across the table, each as wide as the routes there and what lies between them, so no edge stands up
  const rampZ = (R, u) => R.z0 + (R.z1 - R.z0) * Math.min(1, (u - R.u0) / (R.u1 - R.u0));
  function addRamp(c, k) {
    const R = c.ramp, s = k ? -1 : 1, l = c.lanes[k], from = R.u0 - 0.015, n = Math.ceil((R.u1 - from) / 0.03), w = (R.u1 - from) / n, tilt = Math.atan2(R.z0 - R.z1, R.u1 - R.u0);
    const routes = [l.main, l.side].map((P) => P.map((p) => fromCommon(c, p)).map((p) => [p[0] * s, p[1]]));
    const edges = (P, u) => { let i = 0; while (i < P.length - 2 && P[i + 1][0] < u) i++; const g = (P[i + 1][1] - P[i][1]) / (P[i + 1][0] - P[i][0]), v = P[i][1] + g * (u - P[i][0]), h = (C.LANE_W / 2) * Math.hypot(1, g); return [v - h, v + h]; };
    const q = Q.normalize(mul(Q.fromAxisAngle([0, 0, 1], c.table.ang + (k ? Math.PI : 0)), Q.fromAxisAngle([0, 1, 0], tilt))), up = Q.rotate(q, [0, 0, 1]);
    for (let i = 0; i < n; i++) {
      const a = from + i * w, b = a + w, both = routes.map((P) => { const A = edges(P, a), B = edges(P, b); return [Math.min(A[0], B[0]), Math.max(A[1], B[1])]; }).sort((x, y) => x[0] - y[0]);
      const spans = both[1][0] - both[0][1] < 2 * C.RAIL_T ? [[both[0][0], Math.max(both[0][1], both[1][1])]] : both;
      for (const [v0, v1] of spans) c.fixtures.push({ kind: 'floor', side: k, size: [w / Math.cos(tilt) + (i < n - 1 ? C.EXT : 0), v1 - v0, C.FLOOR_T], p: toCommon(c, [s * (a + b) / 2, (v0 + v1) / 2, rampZ(R, (a + b) / 2)]).map((v, j) => v - up[j] * C.FLOOR_T / 2), q });
    }
  }

  // a plaza's rim: a low wall round its edge, open where a lane comes in or goes out (rim pieces of 1 cm, joined into runs)
  function addRim(c, pz) {
    const hx = pz.size[0] / 2, hy = pz.size[1] / 2, step = 0.01, gap = C.LANE_W / 2 + C.RAIL_T + 0.005;
    const paths = c.lanes.flatMap((l) => [l.main, l.side].filter(Boolean));
    const blocked = (p) => paths.some((P) => { const n = nearest(P, cumLen(P), p); return n.d < gap && Math.abs(n.z - pz.z - c.table.z) < 0.015; });
    const edges = [[[-hx, -hy], [hx, -hy]], [[hx, -hy], [hx, hy]], [[hx, hy], [-hx, hy]], [[-hx, hy], [-hx, -hy]]];
    for (const [a, b] of edges) {
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / step)), runs = [];
      let run = null;
      for (let i = 0; i < n; i++) {
        const f = (i + 0.5) / n, lu = a[0] + (b[0] - a[0]) * f, lv = a[1] + (b[1] - a[1]) * f, p = toCommon(c, [pz.u + lu, pz.v + lv, pz.z]);
        if (blocked(p)) { run = null; continue; }
        if (!run) runs.push(run = { from: i, to: i }); else run.to = i;
      }
      const ang = c.table.ang + Math.atan2(b[1] - a[1], b[0] - a[0]);
      for (const r of runs) {
        const f = ((r.from + r.to + 1) / 2) / n, lu = a[0] + (b[0] - a[0]) * f, lv = a[1] + (b[1] - a[1]) * f;
        c.fixtures.push({ kind: 'rim', size: [((r.to - r.from + 1) * L) / n, C.RAIL_T, C.RAIL_H + C.FLOOR_T], p: toCommon(c, [pz.u + lu, pz.v + lv, pz.z + (C.RAIL_H - C.FLOOR_T) / 2]), q: Q.fromAxisAngle([0, 0, 1], ang) });
      }
    }
  }
  // is a point (common) over a plaza's floor? -> the plaza or null
  function plazaAt(c, p) {
    return c.plazas.find((pz) => { const l = fromCommon(c, p); return Math.abs(l[0] - pz.u) <= pz.size[0] / 2 && Math.abs(l[1] - pz.v) <= pz.size[1] / 2; }) || null;
  }
  // the nearest point of a path: { i, t, d, z, at (distance along) }; a point at another height (a bridge over) counts as further away
  function nearest(P, cum, p) {
    let best = null;
    for (let i = 0; i < P.length - 1; i++) {
      const a = P[i], b = P[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1e-12;
      const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2));
      const x = a[0] + dx * t, y = a[1] + dy * t, z = a[2] + (b[2] - a[2]) * t, d = Math.hypot(p[0] - x, p[1] - y);
      const score = d + 0.5 * Math.max(0, Math.abs(p[2] - z) - 0.05);
      if (!best || score < best.score) {
        const ux = dx / Math.sqrt(L2), uy = dy / Math.sqrt(L2);
        best = { i, t, d, z, score, at: cum[i] + (cum[i + 1] - cum[i]) * t, dir: [ux, uy], x, y, sd: (p[0] - x) * -uy + (p[1] - y) * ux, grade: (b[2] - a[2]) / Math.sqrt(L2) };
      }
    }
    return best;
  }
  // (on the ramp the floor beside a route is not as high as the route's nearest point)
  function flush(c, k, n, p) { if (c.ramp) { const s = k ? -1 : 1, u = fromCommon(c, p)[0] * s; if (fromCommon(c, [n.x, n.y, 0])[0] * s < c.ramp.u1) n.z = c.table.z + rampZ(c.ramp, u); } return n; }
  function locateMain(c, k, p) { const l = c.lanes[k], n = flush(c, k, nearest(l.main, l.cumMain, p), p); return Object.assign(n, { s: n.at / l.length, side: false }); }
  function locate(c, k, p) {
    const l = c.lanes[k];
    let r = locateMain(c, k, p);
    if (l.side) {
      const n = flush(c, k, nearest(l.side, l.cumSide, p), p);
      if (n.score < r.score) r = Object.assign(n, { s: l.sJoin + (n.at / l.sideLength) * (1 - l.sJoin), side: true });
    }
    r.open = c.open.some((o) => Math.hypot(p[0] - o.p[0], p[1] - o.p[1]) < o.r) || c.plazas.some((pz) => Math.hypot(p[0] - pz.p[0], p[1] - pz.p[1]) < Math.max(...pz.size) / 2);
    return r;
  }
  // where side k's boulder (radius r) waits on its start pad
  // the big hand at lane k's start hinges on a post beside the track (6.6 cm to the side and 3.1 cm behind the boulder: hand.js): on the left, or on the
  // right where a road runs under the left one. side: 1 left, -1 right; clear: the post can go all the way down to the table
  function hingeOf(c, k) {
    const P = c.lanes[k].main, d = [P[1][0] - P[0][0], P[1][1] - P[0][1]], l = Math.hypot(...d), at = padAt(c, k, 0.015), need = C.LANE_W / 2 + C.RAIL_T + 0.0143;
    const room = (s) => { const q = [at[0] - (d[0] * 0.031 + d[1] * 0.066 * s) / l, at[1] - (d[1] * 0.031 - d[0] * 0.066 * s) / l]; let m = Infinity; for (const n of c.lanes) for (const R of [n.main, n.side || []]) for (const p of R) if (p[2] < at[2] - 0.03) m = Math.min(m, Math.hypot(p[0] - q[0], p[1] - q[1])); return m; };
    const left = room(1), right = room(-1), side = left < need && right > left ? -1 : 1;
    return { side, clear: (side > 0 ? left : right) >= need };
  }
  function padAt(c, k, r) { const l = c.lanes[k], p = along(l.main, l.cumMain, 0.021); return [p[0], p[1], p[2] + r + 0.002]; }

  Object.assign(T, { C, MIN_TABLE, MAPS: MP.MAPS, minTable: MP.minTable, plazaAt, padAt, fitCourse, courseOf, onTrack, inWard, way, trackWay, toCommon, fromCommon, locate, along, mul });
})(typeof module !== 'undefined' ? module.exports : (globalThis.TUMBLE = globalThis.TUMBLE || {}));
