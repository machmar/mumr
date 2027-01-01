// The course fitted to a table: a map (maps.js) scaled to the table, orange's lane and blue's made from it by the map's symmetry, both as
// paths of points with heights; the fixtures the physics stands on (floors, rails, plazas, gates); where each side's stick and trays stand
// (on a shelf just beyond its end of the table). Worked out from the table (shared data, common frame), so the host's physics and every
// page get the same course (Rule 1). No THREE, no DOM.
//   The course frame: u along the table's long side (side 0's end at u < 0), v across, z up from the table top.
//   fitCourse(table, mapId, height = 1, features = true, trees = null) -> null (too small) | { table, map, height, rise, lanes: [{ main, side, sJoin, length }], fixtures, gates, sticks, flicks,
//     trays, tunnels (each side's ledge with the traps: the middle of its top, its yaw), shelves, open, plazas (size, u, v, z; floor: its boxes [from u, to u, from v, to v]), tracks, wards }: tracks[k]: from behind side k's gate to its giant's ear { P, cum, length, r (its tightest bend) }
//   Map features (features: false switches them off; then `jumps` is empty too, and a plain bridge goes over the gap: `cross` says where): dew: [{ lane, p, dir }] a pool on each lane, off its
//     middle on the inner side; snore: [side 0's giant, side 1's]: { lane, from, to (m along the lane that comes at its gate), p (the middle of that stretch), mouth, push (level, across the lane there) }; mill: null | { p (the middle of its top, level with the plaza), r, spin (rad/s) };
//     valley, banks (maps.js): the road itself is another one: lanes[k].lean: how steep it is across at each point of `main` (more than 0: the left side is higher; the points are the road's middle, it is turned about that); climb: [side 0's lane, side 1's]: { from, to (m along it) } the way up out of its valley, where nothing may be put
//     bridge: [side 0's lane, side 1's]: { from, to (m along its main road) } a stretch that breaks (rules.js `bridges`); its floors and rails among the fixtures have `bridge`
//     drops: [side 0's lane, side 1's]: { i (its point before the cliff), lip, foot, land (where the tall stones end; m along it), z (the road's height where a boulder comes down) }; bellies: the same: { i0, from, to, len, amp, z (its points' heights over a sleeping belly), up (0 to 1: how high it is now) } (belly.js; its floor and walls are no fixtures)
//     trees, drawn: the hollow trees that lie on the lanes (`trees`: the shared state's): log.js
//     traps: [side 0's lane, side 1's]: [{ p, at, off, dir, grade, q (spotOn), out: the same }] the two or three places where the other side may set a trap, and where a boulder that one swallowed comes out again, further up
//   spotOn(course, k, at, off) -> { p, at, off, dir, grade, lean, q (lying on the slope) }: what is `at` m along the road of lane k that carries the traps; onRoad(course, k, p) -> { at, d, z, sd }: the nearest place on it; clearRoad(course, k, at, e): is it free e m to both sides (the traps themselves: traps/)
//   bridgeStone(course, k, n) -> { p, q, size, volume, parts: [{ size, p }], hulls: [[corner, ...]], edge: [closed line, closed line] } where stone n (0 to 3, KEY: the keystone, which cannot go in first) of the bridge of side k's lane lies in the road: p its centre of mass; in its own
//     axes parts, the boxes it is made of as road, hulls, its solid pieces when it is loose, and edge, its outline on top and underneath. BREAK: their shapes, breakBands(shape, finest): a shape's floor cut across into four-sided pieces [[v0, from, to], [v1, from, to]]
//   courseOf(s): the course of the shared state (doc.tumble): its table, its map, and the course height and map features of its settings
//   inWard(course, p) -> the side whose gate's barrier the point is inside, or null: from wards[k] (m before the gate; the lane's last 20 cm, or a fifth of a
//     short lane; or from maps.js `ward`) to the ear, WARD.h high. No block may be there: one that touches it bursts
//   onTrack(course, k, p) -> { d (off the track's middle line), left (m from there to the ear) }
//   locate(course, k, p) -> { s (0..1 along lane k), d (off its centre line; sd signed, left +), dir (level, common), z (its surface), grade (rise per
//     metre), lean (the same to the left, on a banked bend), at (metres along its path), x, y (the centre line's point), side (on the side route), open (in an open spot or a plaza) }
//   giantHome(course, k) -> { x, y, yaw, s, flip }: where side k's giant lies (course frame) and how many times its own size it is (flip: seen in a mirror, x -> -x); null: this map has none yet
//   padAt(course, k, r), toCommon(course, [u, v, z]), fromCommon(course, [x, y, z])
(function (T) {
  const node = typeof module !== 'undefined';
  const M = node ? require('../../engine/client/index.js') : globalThis.MUMR;
  const MP = node ? require('./maps.js') : T, Be = node ? require('./belly.js') : T, Tw = node ? require('./log.js') : T;
  const Q = M.physics.quat, GIANTS = (node ? require('./models/giants.js') : T).GIANTS;
  const C = { RISE: [0.15, 0.5], LANE_W: 0.08, RAIL_T: 0.01, RAIL_H: 0.025, FLOOR_T: 0.01, GATE_T: 0.015, GATE_H: 0.05, MARGIN: 0.05, SHELF: 0.14, EXT: 0.012,
    BUILD: 0.12, WARD: { len: 0.2, h: 0.055 }, JUMP: { run: 0.04, kick: 0.03, up: 0.06, half: 0.04, need: 0.66, high: 1.15 }, TRACK: { half: 0.028, wall: 0.037, top: 0.016 },
    DEW: 0.026, SNORE: { len: 0.16, mouth: [0.121, 0, 0.096] }, MILL: { r: 0.075 / 0.157, rim: 0.06 }, BANK: 0.12, BRIDGE: { len: 0.15, free: 0.01 }, LEFT: 0.185, STEP: 0.01, TUNNELS: { wide: 0.2, stand: -0.0136, hill: [0.05, 0.05, 0.05], at: [0.044, 0.06] }, TRAP: { r: 0.024, over: 0.055, free: 0.07, back: 0.3, button: 0.0267, near: 0.06, far: 0.3, apart: 0.1 },
    JOIN: 0.2, ROUND: { ramp: 0.04, edge: 0.03, step: 0.012 } };      // LEFT: how far each side's stand goes to its player's left of the shelf's middle, for the small hand's foot. STEP: how high the tops of the stones' pedestals are. DEW: how far off a lane's middle its pool lies. SNORE: how long a stretch a giant breathes across, and where its mouth is (its own frame and size: models/crossing.glb). MILL: its radius, as a share of the plaza's short side (land.js ROUND), and how fast its rim goes (m/s). BANK: how steep the corners beside it are. BRIDGE: how long one is at most, and how far it stays from the barrier before the gate. ROUND: a map with a start ramp has round edges: so far to both sides of the ramp's foot and of a plaza's edge (m), in pieces this long. RISE: a course rises by 15% of its lanes' length, at most 50 cm (a map may have its own)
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
  // (lean: how steep it is across at each point, on a leaning road)
  function way(P, before = 0, lean = null) {
    P = P.map((p) => p.slice());
    if (before) { const d = P[0].map((v, j) => v - P[1][j]), l = Math.hypot(...d); P[0] = P[0].map((v, j) => v + (d[j] / l) * before); }
    const n = P.slice(1).map((b, i) => { const x = b[0] - P[i][0], y = b[1] - P[i][1], l = Math.hypot(x, y) || 1; return [-y / l, x / l]; });
    const m = P.map((_, i) => { const a = n[Math.max(0, i - 1)], b = n[Math.min(n.length - 1, i)], x = a[0] + b[0], y = a[1] + b[1], k = x * b[0] + y * b[1]; return [x / k, y / k]; });
    const cum = [0]; for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1], P[i][2] - P[i - 1][2]));
    const at = (d, y, h, low = -9) => { let i = 0; while (i < P.length - 2 && cum[i + 1] < d) i++; const f = (d - cum[i]) / (cum[i + 1] - cum[i]); return [0, 1].map((j) => lerp(P[i][j], P[i + 1][j], f) + lerp(m[i][j], m[i + 1][j], f) * y).concat(Math.max(low, lerp(P[i][2], P[i + 1][2], f) + (lean ? lerp(lean[i], lean[i + 1], f) * y : 0) + h)); };
    return { P, m, n, cum, lean, len: cum[cum.length - 1], at };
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

  function fitCourse(table, mapId, height = 1, features = true, trees = null) {
    if (!table || ![table.cx, table.cy, table.hx, table.hy, table.ang, table.z].every(Number.isFinite)) return null;
    const min = MP.minTable(mapId);
    if (2 * table.hx < min.l - 1e-9 || 2 * table.hy < min.w - 1e-9) return null;
    const map = MP.mapById(mapId), c = { table: Object.assign({}, table), map: map.id, height, features: !!features, len: 2 * table.hx };
    const sx = (table.hx - C.MARGIN) / 95, sy = (table.hy - C.MARGIN) / 57.5;
    const frame = (p) => [(p[0] - 95) * sx, (57.5 - p[1]) * sy, p[2]];                     // the picture's frame -> the course frame (h kept)
    const flip = map.sym === 'mirror' ? (p) => [-p[0], p[1], p[2]] : (p) => [-p[0], -p[1], p[2]];
    const flat = MP.samplePath(map.main, map.round).map(frame), [per, most] = map.rise || C.RISE, RISE = c.rise = height * Math.min(most, per * flat.slice(1).reduce((a, p, i) => a + Math.hypot(p[0] - flat[i][0], p[1] - flat[i][1]), 0));
    const path = (cmds) => fillHeights(MP.samplePath(cmds, map.round).map(frame)).map((p) => [p[0], p[1], p[2] * RISE]);
    // both routes of a lane with a side route are cut into pieces of at most 3 cm, so rails and floor can be left out piece by piece where they meet
    const fine = (P) => { const out = [P[0]]; for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.03); for (let j = 1; j <= n; j++) out.push(a.map((v, m) => v + ((b[m] - v) * j) / n)); } return out; };
    // a ramp both routes start on: [from x, to x, from height, to height] of the picture, level across the table; each route has a point where it ends
    const R = c.ramp = map.ramp ? { u0: (map.ramp[0] - 95) * sx, u1: (map.ramp[1] - 95) * sx, z0: map.ramp[2] * RISE, z1: map.ramp[3] * RISE } : null;
    if (R) { R.end = R.u1 + C.ROUND.ramp; R.at = (u) => rampZ(R, u); }                                                    // (its foot is round: it ends a little way onto the plazas)
    const onRamp = (P) => {
      const out = [P[0]], cuts = []; for (let u = R.end; u > R.u1 - C.ROUND.ramp - 1e-9; u -= 0.01) cuts.unshift(u);
      for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i]; if (a[0] < R.end) for (const u of cuts) { const f = (u - a[0]) / (b[0] - a[0]); if (f > 1e-6 && f < 1 - 1e-6) out.push(a.map((v, j) => lerp(v, b[j], f))); } out.push(b); }
      return out.map((p, j) => (j < P.length && p[0] <= R.end + 1e-9 && out.findIndex((q) => q[0] > R.end + 1e-9) > j ? [p[0], p[1], rampZ(R, p[0])] : p));
    };
    // where a route goes down from its plaza (the plaza's end that is away from its start) the edge is round too: level as far as the plaza goes, then over into the road's slope
    // -> the route, and where it begins to go down (at, dir: the plaza has no floor of its own beyond it, see plazaBoxes)
    const exits = [], offPlaza = (P, pz) => {
      const ue = (pz.x + pz.w / 2 - 95) * sx, top = pz.z * RISE, cum = [0]; for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
      const at = (d) => along(P, cum, d), i = P.findIndex((p) => p[0] >= ue - 1e-9), e = cum[i - 1] + ((ue - P[i - 1][0]) / (P[i][0] - P[i - 1][0])) * (cum[i] - cum[i - 1]), a = e - C.ROUND.edge;
      const b = e + C.ROUND.edge + 9 * Math.max(0, top - at(e)[2]), za = top, zb = at(b)[2], g = ((at(b + 0.005)[2] - at(b - 0.005)[2]) / 0.01) * (b - a), n = Math.ceil((b - a) / C.ROUND.step), D = [];      // (the long roads go down from the middle of theirs, where the plaza is still level: at its edge they are lower, and need longer)
      for (let j = 0; j <= n; j++) D.push(a + ((b - a) * j) / n);
      cum.forEach((d) => { if (d < a - 1e-6 || d > b + 1e-6 || !D.some((q) => Math.abs(q - d) < 0.002)) D.push(d); }); D.sort((x, y) => x - y);
      const q = at(a), w = at(a + 0.001), l = Math.hypot(w[0] - q[0], w[1] - q[1]); exits.push({ at: q, dir: [(w[0] - q[0]) / l, (w[1] - q[1]) / l], plaza: pz });
      return D.map((d) => { const p = at(d), t = (d - a) / (b - a); return p[0] < R.end || d >= b ? p : [p[0], p[1], t <= 0 ? za : za + (3 * t * t - 2 * t * t * t) * (zb - za) + (t * t * t - t * t) * g]; });
    };
    const forked = (cmds, i) => { const P = fine(path(cmds)); return R ? offPlaza(onRamp(P), map.plazas[i]) : P; };
    const shaped = features && map.drop ? Be.shapeRoad(path(map.main), map, RISE, height, Math.max(1, grown(map, table)), (x, y) => frame([x, y, 0])) : null;      // (the big drop, and the belly)
    const dips = features && map.valley ? valleyRoad(path(map.main), map, RISE) : null;      // (the valley and the banked bends)
    const jump = map.jumps ? kickOf(path(map.main), flip, height, !features) : null;
    // the crumbling bridge: the road gets a point at both its ends (course frame), so that its boxes are its own
    const ends_ = [], bridged = (P) => {
      if (!features || !map.bridge) return P;
      const cum = cumLen(P), L = cum[cum.length - 1], s = frame([...map.bridge, 0]); let from = 0, best = 9; for (let d = 0; d < L; d += 0.001) { const p = along(P, cum, d), e = Math.hypot(p[0] - s[0], p[1] - s[1]); if (e < best) { best = e; from = d; } }
      // (it ends before the barrier; where that leaves it too short it begins further back, but not on the bend of the road behind it)
      const end = Math.min(from + C.BRIDGE.len, L - Math.min(C.WARD.len, L / 5) - C.BRIDGE.free), dir = (i) => sub(P[i + 1], P[i]).map((v) => v / (cum[i + 1] - cum[i])), bend = cum.findLast((d, i) => i && d < from && Math.hypot(...sub(dir(i), dir(i - 1))) > 0.002) || 0;
      const D = [Math.min(from, Math.max(bend + 0.002, end - C.BRIDGE.len)), end]; ends_.push(...D.map((d) => along(P, cum, d)));
      return P.map((p, i) => [cum[i], p]).filter(([d]) => !D.some((e) => Math.abs(d - e) < 0.002)).concat(D.map((d, i) => [d, ends_[i]])).sort((a, b) => a[0] - b[0]).map(([, p]) => p);
    };
    const oMain = map.side ? bridged(forked(map.main, 0)) : jump ? jump.P : shaped ? shaped.P : dips ? dips.P : path(map.main), join = map.side && R ? joinGate(forked(map.side, 1), oMain) : null, oSide = join ? join.P : map.side ? forked(map.side, 1) : null; if (join) c.join = { from: join.from, to: join.to, g: join.g };
    const lanes = [[oMain, oSide], [oMain.map(flip), oSide ? oSide.map(flip) : null]];
    // open spots (no rails): the map's, both lanes', and where a side route leaves and joins its main route
    c.open = [];
    for (const o of map.open || []) { const p = frame([o.x, o.y, 0]); for (const q of map.sym === 'mirror' && Math.abs(p[0]) < 1e-6 ? [p] : [p, flip(p)]) c.open.push({ p: toCommon(c, q), r: o.r * (sx + sy) / 2 }); }
    c.lanes = lanes.map(([mn, sd], k) => {
      const main = mn.map((p) => toCommon(c, p)), side = sd ? sd.map((p) => toCommon(c, p)) : null;
      const cm = cumLen(main), cs = side ? cumLen(side) : null;
      return { side: k, main, cumMain: cm, length: cm[cm.length - 1], sidePath: side, cumSide: cs, sideLength: cs ? cs[cs.length - 1] : 0, sJoin: 0 };
    });
    for (const l of c.lanes) { l.side = l.sidePath; delete l.sidePath; if (dips) l.lean = dips.lean; }
    c.climb = dips ? c.lanes.map((l) => { const up = l.main.map((p, i) => i && p[2] > l.main[i - 1][2]), i = up.indexOf(true); return { from: l.cumMain[i - 1], to: l.cumMain[up.indexOf(false, i) - 1] }; }) : [];
    c.lanes.forEach((l, k) => { if (l.side) l.sJoin = locateMain(c, k, l.side[0]).s; });
    // where a boulder flies over the other lane or drops into it: along lane k from the start of its kick to a little after the landing
    c.ends = lanes.map(([mn]) => mn[mn.length - 1].slice(0, 2));                              // (where each lane ends, course frame: the other side's gate)
    c.cross = jump ? c.lanes.map((l, k) => { const at = (h) => nearest(l.main, l.cumMain, toCommon(c, (k ? flip : (x) => x)(h))).at; return { from: at(jump.from), lip: at(jump.lip), land: at(jump.land), z: along(l.main, l.cumMain, at(jump.land) + 0.03)[2], p: along(l.main, l.cumMain, (at(jump.lip) + at(jump.land)) / 2) }; }) : [];
    c.jumps = features ? c.cross : [null, null];
    c.drops = shaped ? c.lanes.map((l) => { const [lip, foot] = [0, 1].map((j) => l.cumMain[shaped.i + j]); return { i: shaped.i, lip, foot, land: foot + Be.dropLanding, z: along(l.main, l.cumMain, foot + Be.DROP.FAR)[2] }; }) : [];
    c.bellies = shaped ? c.lanes.map((l) => { const [a, b] = shaped.b; return { i0: a, from: l.cumMain[a], to: l.cumMain[b], len: shaped.len, amp: shaped.amp, z: l.main.slice(a, b + 1).map((p) => p[2]), up: 0 }; }) : [];
    c.fixtures = [];
    c.square = map.square ? [] : null;                                        // (its walls: squareWalls)
    c.plazas = [];
    for (const pz of map.plazas || []) {
      const p = frame([pz.x, pz.y, 0]);
      for (const q of map.sym === 'mirror' && Math.abs(p[0]) < 1e-6 ? [p] : [p, flip(p)]) {
        const size = [pz.w * sx, pz.h * sy, C.FLOOR_T];
        const floor = plazaBoxes(size, q, exits.filter((e) => e.plaza === pz)); c.plazas.push({ p: toCommon(c, [q[0], q[1], pz.z * RISE]), size, u: q[0], v: q[1], z: pz.z * RISE, floor });
        for (const [u0, u1, v0, v1] of floor) c.fixtures.push({ kind: 'plaza', size: [u1 - u0, v1 - v0, C.FLOOR_T], p: toCommon(c, [(u0 + u1) / 2, (v0 + v1) / 2, pz.z * RISE - C.FLOOR_T / 2]), q: Q.fromAxisAngle([0, 0, 1], table.ang) });
      }
    }
    // the tracks after the plazas: a rail is left out only over a plaza's floor, or inside the lane's other route (where the fork's side
    // route leaves and joins its main route); an open circle bigger than the floor under it left gaps boulders fell through (first headset run)
    c.lanes.forEach((l, k) => {
      for (const [n, m] of [['main', 'side'], ['side', 'main']]) {
        const other = l[m]; if (!l[n]) continue;
        const near = other ? closeTo(other, cumLen(other), 0.05) : null;
        const O = c.lanes[1 - k], theirs = [[O.main, O.cumMain], [O.side, O.cumSide]].filter(([P]) => P).map(([P, cum]) => closeTo(P, cum, 0.05)), inOther = (p) => theirs.some((f) => { const n = f(p); return !!n && n.d < C.LANE_W / 2 && Math.abs(n.z - p[2]) < 0.015; });      // (where the two sides' walls cross, each ends at the other)
        const [b, e] = l.main.slice(-2), behind = (p) => (p[0] - e[0]) * (e[0] - b[0]) + (p[1] - e[1]) * (e[1] - b[1]) > 0;      // (past the gate)
        const skip = (p) => !!plazaAt(c, p) || (!!other && (() => { const n = near(p); return !!n && n.d < C.LANE_W / 2 + C.RAIL_T * 0.4 && Math.abs(n.z - p[2]) < 0.04; })()) || (!!c.join && (behind(p) || inOther(p)));      // (where both run as one, both keep their rails)
        // (on the fork a road gets a point wherever one of its rails begins or ends, so that rail reaches right up to the plaza's: whole pieces left holes there)
        if (R) { l[n] = splitWhere(l[n], skip, (p, d) => (n === 'side' && !!c.join && d > c.join.from - 1e-6) || (n === 'main' && ends_.some((e) => { const q = toCommon(c, k ? flip(e) : e); return Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-6; })) || Math.abs(fromCommon(c, p)[0] * (k ? -1 : 1) - R.end) < 1e-6); const cum = cumLen(l[n]), all = cum[cum.length - 1]; Object.assign(l, n === 'main' ? { cumMain: cum, length: all } : { cumSide: cum, sideLength: all }); }      // (up to R.end the ramp has a floor of its own)
        const P = l[n];
        // the side route's floor is left out where it lies inside its main route's lane: flat over a main route that keeps sloping down, it
        // stood up as a ledge in the main lane and turned boulders onto the side route, where they stopped (first headset run's fix)
        const under = P === l.side ? (p) => { const n = nearest(l.main, l.cumMain, p); return n.d < C.LANE_W / 2; } : () => false;
        const ramp = (p) => !!R && fromCommon(c, p)[0] * (k ? -1 : 1) < R.end;
        const J = c.cross[k], gap = (p) => { if (!c.jumps[k]) return false; const n = nearest(l.main, l.cumMain, p).at; return n > J.lip && n < J.land; };
        addTrack(c, P, k, (p) => skip(p) || gap(p), (p) => ramp(p) || (under(p) && !c.join) || gap(p), n, shaped ? (i) => i === shaped.i || (i >= shaped.b[0] && i < shaped.b[1]) : undefined);
        if (shaped) c.fixtures.push(...Be.dropBoxes(c, k));
        if (c.square) c.square[k] = squareWalls(c, P, k);
        if (J) addDrop(c, k, J);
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
    c.wards = [0, 1].map((k) => { const l = c.lanes[1 - k], p = map.ward && frame([...map.ward, 0]); return p ? l.length - nearest(l.main, l.cumMain, toCommon(c, k ? p : flip(p))).at : Math.min(C.WARD.len, l.length / 5); });
    // the map features that lie on the lanes
    c.dew = features && map.dew ? c.lanes.map((l, k) => { const at = locateMain(c, k, along(l.main, l.cumMain, l.length * map.dew)); return { lane: k, dir: at.dir, p: [at.x - at.dir[1] * C.DEW, at.y + at.dir[0] * C.DEW, at.z] }; }) : [];
    c.snore = features && map.snore ? [0, 1].map((k) => {
      const l = c.lanes[1 - k], to = l.length - c.wards[k], from = to - C.SNORE.len, at = locateMain(c, 1 - k, along(l.main, l.cumMain, (from + to) / 2)), h = giantHome(c, k), [x, y, z] = C.SNORE.mouth.map((v) => v * h.s);
      const mouth = toCommon(c, [h.x + x * Math.cos(h.yaw) - y * Math.sin(h.yaw), h.y + x * Math.sin(h.yaw) + y * Math.cos(h.yaw), z]), s = (at.y - mouth[1]) * at.dir[0] - (at.x - mouth[0]) * at.dir[1] > 0 ? 1 : -1;
      return { lane: 1 - k, from, to, p: [at.x, at.y, at.z], mouth, left: s, push: [-at.dir[1] * s, at.dir[0] * s] };
    }) : [];
    c.bridge = ends_.length ? c.lanes.map((l, k) => { const D = ends_.map((e) => nearest(l.main, l.cumMain, toCommon(c, k ? flip(e) : e)).at); for (const f of c.fixtures) if (f.side === k && f.way === 'main' && l.cumMain[f.i] > D[0] - 1e-6 && l.cumMain[f.i + 1] < D[1] + 1e-6) f.bridge = true;
      // (ends: the boxes next to it as they are once it has fallen, a little short of it, not past it like all others, nor leaning into it: nobody saw the ledge on which its stones, or a boulder, would stay)
      for (const f of c.fixtures) if (f.side === k && f.way === 'main') for (const [e, s] of [[l.cumMain[f.i + 1] - D[0], -1], [l.cumMain[f.i] - D[1], 1]]) if (Math.abs(e) < 1e-6) { const cut = (f.size[0] - (l.cumMain[f.i + 1] - l.cumMain[f.i])) / 2 + 0.003 + (f.kind === 'rail' ? C.RAIL_H : C.FLOOR_T) * Math.abs(l.main[f.i + 1][2] - l.main[f.i][2]) / (l.cumMain[f.i + 1] - l.cumMain[f.i]), x = Q.rotate(f.q, [(s * cut) / 2, 0, 0]); f.ends = { size: [f.size[0] - cut, f.size[1], f.size[2]], p: f.p.map((v, i) => v + x[i]) }; }
      return { from: D[0], to: D[1] }; }) : [];
    c.traps = features && map.traps ? trapPlaces(c, map.traps) : []; Tw.growTrees(c, features && map.trees ? trees : null, { along, nearest });
    c.mill = features && map.mill ? { p: c.plazas[0].p.slice(), r: C.MILL.r * Math.min(c.plazas[0].size[0], c.plazas[0].size[1]) } : null; if (c.mill) c.mill.spin = C.MILL.rim / c.mill.r;
    if (map.mill) addBanks(c, c.plazas[0]);
    // the walls have no friction at all, so a boulder that rolls along one keeps its speed, and a clear track is a very fast one (they gripped like the floor: headset run 2026-12-22)
    for (const f of c.fixtures) if (f.kind === 'rail' || f.kind === 'rim' || f.kind === 'kerb') f.friction = 0;
    // each side's shelf just beyond its end of the table: the small hand that flicks, the stick, the trays
    const end = (k, v) => { const u = -(table.hx + C.SHELF / 2), q = k ? [-u, -v, 0] : [u, v, 0]; return toCommon(c, q); };
    c.shelves = [0, 1].map((k) => ({ p: end(k, 0), yaw: table.ang + (k ? Math.PI : 0), size: [C.SHELF, 0.32, 0.02] }));
    c.flicks = [0, 1].map((k) => end(k, 0.109));             // (its post stands 4.4 cm further out, just on the shelf)
    c.hinges = [0, 1].map((k) => hingeOf(c, k));
    c.sticks = [0, 1].map((k) => end(k, 0.031));
    c.tunnels = [];
    c.trays = [0, 1].map((k) => ({ fixed: end(k, -0.046), loose: end(k, -0.12) }));
    if (c.traps.length) for (const k of [0, 1]) {                          // (and beside it, on the same ledge, the tunnels the traps ride through (carousel.js: their own frame); a trap is taken off the stand in its middle)
      const p = end(k, -0.16 - C.TUNNELS.wide / 2), q = Q.fromAxisAngle([0, 0, 1], c.shelves[k].yaw), box = (size, at) => c.fixtures.push({ kind: 'shelf', size, p: p.map((v, i) => v + Q.rotate(q, at)[i]), q }); c.tunnels[k] = { p, yaw: c.shelves[k].yaw };
      c.trays[k].trap = p.map((v, i) => v + Q.rotate(q, [C.TUNNELS.stand, 0, 0])[i]); box([C.SHELF, C.TUNNELS.wide, 0.02], [0, 0, -0.01]); for (const s of [1, -1]) box(C.TUNNELS.hill, [C.TUNNELS.at[0], s * C.TUNNELS.at[1], C.TUNNELS.hill[2] / 2]);
    }
    // the shelves are solid, and so are the two pedestals on each: a loose block taken from there, or put down, rests on them
    for (const k of [0, 1]) {
      const yaw = c.shelves[k].yaw, wide = 0.16 + C.LEFT, box = (size, p) => c.fixtures.push({ kind: 'shelf', size, p, q: Q.fromAxisAngle([0, 0, 1], yaw) }), m = end(k, C.LEFT - wide / 2);
      box([C.SHELF, wide, 0.02], [m[0], m[1], m[2] - 0.01]); for (const t of [c.trays[k].fixed, c.trays[k].loose]) box([0.05, 0.05, C.STEP], [t[0], t[1], t[2] + C.STEP / 2]);
    }
    return c;
  }

  // a road with a valley and banked bends (maps.js) from the plain one P (course frame) -> { P, lean }: in pieces about as long as 1/63 of it, on every table as many (the physics has room for so many still boxes)
  function valleyRoad(P, map, rise) {
    const flat = (Q) => { const cum = [0]; for (let i = 1; i < Q.length; i++) cum.push(cum[i - 1] + Math.hypot(Q[i][0] - Q[i - 1][0], Q[i][1] - Q[i - 1][1])); return cum; };
    const all = flat(P).pop(), F = [P[0]]; for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], n = Math.ceil((Math.hypot(b[0] - a[0], b[1] - a[1]) / all) * 63); for (let j = 1; j <= n; j++) F.push(a.map((v, m) => lerp(v, b[m], j / n))); }
    const V = map.valley, g = V.slice(1).map((b, i) => (b[1] - V[i][1]) / (b[0] - V[i][0])), R = 0.055;      // (R: so far to both sides of each of its corners it is round)
    const high = (s) => { const i = V.findIndex((v, j) => j && j < V.length - 1 && Math.abs(s - v[0]) < R); if (i > 0) return V[i][1] + g[i - 1] * (s - V[i][0]) + ((g[i] - g[i - 1]) * (s - V[i][0] + R) ** 2) / (4 * R); const j = Math.max(1, V.findIndex((v) => v[0] >= s - 1e-9)); return V[j][1] + g[j - 1] * (s - V[j][0]); };
    const S = flat(F).map((d) => d / all), Z = F.map((p, i) => [p[0], p[1], high(S[i]) * rise]), W = S.map((s) => map.banks.reduce((w, [a, b, d, e, most]) => w + most * smooth((s - a) / (b - a)) * smooth((e - s) / (e - d)), 0));
    // (where it goes straight on and is level across it stays one piece: a blasted boulder catches on the seams between pieces and springs off the road)
    const keep = []; Z.forEach((p, i) => { const a = Z[keep[keep.length - 1]], b = Z[i + 1]; if (a && b && !W[i - 1] && !W[i] && !W[i + 1]) { const t = Math.hypot(p[0] - a[0], p[1] - a[1]) / Math.hypot(b[0] - a[0], b[1] - a[1]); if (Math.hypot(...p.map((v, j) => v - lerp(a[j], b[j], t))) < 1e-7) return; } keep.push(i); });
    return { P: keep.map((i) => Z[i]), lean: keep.map((i) => W[i]) };
  }
  // what lies on a slope: dir (level), grade (rise per metre that way), lean (the same to the left of it)
  const lying = (dir, grade, lean = 0) => Q.normalize(mul(mul(Q.fromAxisAngle([0, 0, 1], Math.atan2(dir[1], dir[0])), Q.fromAxisAngle([0, 1, 0], Math.atan2(-grade, 1))), Q.fromAxisAngle([1, 0, 0], Math.atan(lean / Math.hypot(1, grade)))));

  // the road of lane k that carries the traps (on the fork its long one: the short one has no room before the plaza), and what is `at` m along it, `off` m to the left of its middle
  const roadOf = (c, k) => { const l = c.lanes[k]; return l.side ? [l.side, l.cumSide] : [l.main, l.cumMain]; };
  function spotOn(c, k, at, off = 0) {
    const e = locate(c, k, along(...roadOf(c, k), at)), d = e.dir;
    return { p: [e.x - d[1] * off, e.y + d[0] * off, e.z + e.lean * off], at, off, dir: d.slice(0, 2), grade: e.grade, lean: e.lean, q: lying(d, e.grade, e.lean) };
  }
  // is that road free `e` m to both sides of `at`: walls on both sides, clear of the start, the barrier, a jump, the way up out of a valley and the dew, and bending no more than `bend` (the cosine)
  const onClimb = (c, k, at, e = 0) => !!c.climb[k] && at + e > c.climb[k].from && at - e < c.climb[k].to;      // (e: so long to both sides)
  function clearRoad(c, k, at, e, bend = -1) {
    const [P, cum] = roadOf(c, k), J = c.cross[k]; let dir = null;
    return at > e && at < cum[cum.length - 1] - e && [-e, 0, e].every((x) => {
      const p = along(P, cum, at + x), h = locate(c, k, p); dir = dir || h.dir;
      return !!h.side === !!c.lanes[k].side && !h.open && h.s > C.BUILD + 0.005 && h.dir[0] * dir[0] + h.dir[1] * dir[1] > bend && inWard(c, [p[0], p[1], p[2] + 0.01]) === null && !(J && at + x > J.from - 0.01 && at + x < J.land + 0.03) && !Be.shut(c, k, at + x) && !Tw.treeShut(c, k, at + x) && !onClimb(c, k, at + x)
        && !c.dew.some((w) => w.lane === k && Math.hypot(w.p[0] - p[0], w.p[1] - p[1]) < 0.05);
    });
  }
  // the places for the traps, on both lanes alike: near where the map wants them, where no other road is close beside or over them, and apart from each other; and for each the way out further up (below the big drop a little nearer if there is room, else above the cliff, so that the boulder falls once more). One with no room is left out
  function trapPlaces(c, want) {
    const [P, cum] = roadOf(c, 0), len = cum[cum.length - 1], taken = [], roads = [], X = C.TRAP;
    for (const n of c.lanes) for (const [R, q] of [[n.main, n.cumMain], [n.side, n.cumSide]]) if (R && R !== P) for (let d = 0; d < q[q.length - 1]; d += 0.01) roads.push(along(R, q, d));
    const alone = (d, bend) => taken.every((t) => Math.abs(t - d) > X.free) && clearRoad(c, 0, d, X.r, bend), free = (d, bend) => alone(d, bend) && [-X.r, 0, X.r].every((x) => { const p = along(P, cum, d + x); return !roads.some((q) => { const h = q[2] - p[2], r = Math.hypot(q[0] - p[0], q[1] - p[1]); return (r < 0.082 && Math.abs(h) < 0.03) || (r < 0.09 && h > 0 && h < X.over); }); });
    const seek = (from, most, bend) => { for (let i = 0; i * 0.004 < most; i++) for (const s of [1, -1]) if (free(from + s * i * 0.004, bend)) { taken.push(from + s * i * 0.004); return taken[taken.length - 1]; } return null; };
    const at_ = want.map((f) => seek(f * len, 0.15 * len, 0.93)).filter((x) => x !== null);
    // a way out also leaves every place ROOM spots for its button (base.js buttonAt), or as many as there can be: one of the S's lay just between a place and that one's way out, and the button (5.3 cm) fitted in neither gap
    const ROOM = 5, road = at_.map((at) => [...Array(Math.floor((X.far - X.near) / 0.004) + 1).keys()].map((i) => at - X.near - i * 0.004).filter((d) => clearRoad(c, 0, d, X.button))), room = (out) => Math.min(ROOM, ...road.map((R) => R.filter((d) => taken.concat(out).every((t) => Math.abs(t - d) >= X.r + X.button + 0.002)).length));
    const places = at_.map((at) => {
      const D = []; for (let i = 0, up = c.drops.length > 0; i < (up ? 100 : 38); i++) for (const s of i < (up ? 38 : 25) ? [1, -1] : [up ? 1 : -1]) D.push(at - X.back - s * i * 0.004);
      const best = D.filter((d) => alone(d, 0.93)).map((d) => [d, room(d)]).sort((a, b) => b[1] - a[1])[0]; if (!best) return null; taken.push(best[0]); return [at, best[0]];
    }).filter(Boolean);
    return [0, 1].map((k) => places.map(([at, out]) => ({ ...spotOn(c, k, at), out: spotOn(c, k, out) })));
  }
  const onRoad = (c, k, p) => leant(c.lanes[k], nearest(...roadOf(c, k), p));

  // a giant lies in its corner, or in the middle of its end, and never stretches; on a map with `grow` it is bigger on a table bigger than the map's smallest, up to that many times
  const grown = (map, t) => { const min = MP.minTable(map.id); return Math.min(map.grow || 1, (t.hx - C.MARGIN) / (min.l / 2 - C.MARGIN), (t.hy - C.MARGIN) / (min.w / 2 - C.MARGIN)); };
  function giantHome(c, k) {
    const map = MP.mapById(c.map), min = MP.minTable(c.map), t = c.table; if (!map.giant || !GIANTS[map.id]) return null;
    if (map.giant === 'corner') {                                                             // (behind its gate, as large as the room there lets it be, and pushed in from the table's long edge if it needs that)
      const [ex, ey] = c.ends[1], small = [0, 1].map((j) => { const h = (j ? min.w : min.l) / 2, H = j ? t.hy : t.hx; return h - Math.abs(c.ends[1][j]) * (h - C.MARGIN) / (H - C.MARGIN); });      // (that room on the map's smallest table)
      const s = Math.max(1, Math.min(map.grow || 1, (t.hx - Math.abs(ex)) / small[0], (t.hy - C.MARGIN) / (min.w / 2 - C.MARGIN)));
      return { x: k ? -ex : ex, y: Math.max(ey, s * small[1] - t.hy), yaw: 0, s, flip: !!k };
    }
    const s = Math.max(1, Math.min(grown(map, t), c.square ? (t.hx - Math.abs(c.ends[1][0])) / (min.l / 2 - Math.abs(c.ends[1][0]) * (min.l / 2 - C.MARGIN) / (t.hx - C.MARGIN)) : 9)), p = map.giant === 'gate' ? c.ends[1] : [map.giant[0] * t.hx, map.giant[1] * t.hy];
    return { x: k ? -p[0] : p[0], y: k && map.sym !== 'mirror' ? -p[1] : p[1], yaw: k ? Math.PI : 0, s };
  }
  // side k's track: on a map whose giants lie there, round into the ear (models/giants.js knows where it is); else straight on, as far as there is
  // room (shortcut: until that map gets its giants). P: the lane that comes at the gate, lanes: every route (course frame) -> { P, cum, length, r }
  function addEarTrack(c, map, k, P, lanes) {
    const { half, wall, top } = C.TRACK, hx = c.table.hx - wall - 0.002, hy = c.table.hy - wall - 0.002, s = k ? -1 : 1;
    const e = P[P.length - 1], b = P[P.length - 2], l = Math.hypot(e[0] - b[0], e[1] - b[1]), u = [(e[0] - b[0]) / l, (e[1] - b[1]) / l], a = [e[0] + u[0] * C.GATE_T, e[1] + u[1] * C.GATE_T];
    const onTable = (p) => Math.abs(p[0]) <= hx && Math.abs(p[1]) <= hy;
    let t;
    const home = giantHome(c, k);
    if (home) {
      const g = GIANTS[map.id], turned = map.sym === 'mirror' ? [s, 1] : [s, s], ear = map.giant === 'corner' ? [home.x, home.y].map((v, j) => v + turned[j] * (g.ear[j] * home.s + g.out[j] * 0.016)) : [0, 1].map((j) => s * ((map.giant === 'gate' ? c.ends[1][j] : map.giant[j] * (j ? c.table.hy : c.table.hx)) + g.ear[j] * home.s + g.out[j] * 0.016));
      t = bend(a, u, ear, [g.out[0] * turned[0], g.out[1] * turned[1]], onTable);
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
  const courseOf = (s) => (s && s.table ? fitCourse(s.table, s.map, s.set && s.set.height, !(s.set && s.set.features === 0), s.trees) : null);

  // where the fork's long road comes back to the short one, both lie in one slope, the short road's, from the first place where their floors touch to the gate; before that
  // the long road leans over into it bit by bit. P: the long road, M: the short one (course frame) -> { P, from, to, g }: from, to: how far along it that begins and is done; g: how steep the slope is
  function joinGate(P, M) {
    const e = M[M.length - 1], b = M[M.length - 2], l = Math.hypot(e[0] - b[0], e[1] - b[1]), u = [(e[0] - b[0]) / l, (e[1] - b[1]) / l], g = (b[2] - e[2]) / l, half = C.LANE_W / 2 + 0.004;
    const cum = [0]; for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
    const end = cum[cum.length - 1], at = (d) => along(P, cum, d), off = (p) => [(p[0] - e[0]) * u[0] + (p[1] - e[1]) * u[1], (p[1] - e[1]) * u[0] - (p[0] - e[0]) * u[1]];
    let to = end; for (let d = end; d > end / 2; d -= 0.002) { const p = at(d - 0.001), q = at(d), m = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, n = [(p[1] - q[1]) / m, (q[0] - p[0]) / m]; if (![-1, 0, 1].some((s) => Math.abs(off([q[0] + (n[0] * s * C.LANE_W) / 2, q[1] + (n[1] * s * C.LANE_W) / 2])[1]) < half)) break; to = d; }
    const from = to - C.JOIN, D = cum.filter((d) => d < from - 0.002); D.push(from); const first = D.length - 1, n = Math.ceil((end - from) / 0.016);
    const rest = cum.filter((d) => d > from + 0.002 && Math.abs(d - to) > 0.002); for (let j = 1; j < n; j++) { const d = from + ((end - from) * j) / n; if (Math.abs(d - to) > 0.003 && !rest.some((q) => Math.abs(q - d) < 0.006)) rest.push(d); } rest.push(to); D.push(...rest.sort((x, y) => x - y));
    const Z = D.map((d) => { const p = at(d), w = smooth((d - from) / (to - from)); return w ? [p[0], p[1], lerp(p[2], e[2] - g * off(p)[0], w)] : p; }), c3 = cumLen(Z);
    return { P: Z, from: c3[first], to: c3[D.indexOf(to)], g };
  }
  const smooth = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
  // how steep side k's long road is across, d along it, towards n (level but where it leans into the short road)
  function sideLean(c, k, d, n) {
    const J = c.join; if (!J || d <= J.from) return 0;
    const M = c.lanes[k].main, e = M[M.length - 1], b = M[M.length - 2], l = Math.hypot(e[0] - b[0], e[1] - b[1]); return (-smooth((d - J.from) / (J.to - J.from)) * J.g * ((e[0] - b[0]) * n[0] + (e[1] - b[1]) * n[1])) / l;
  }
  // a path with a point more wherever `out`, asked for the middle of a rail on either side, changes along a straight piece; and without the points in between, which cut a straight
  // stretch up for nothing (the physics has room for 2048 still boxes, STYLE.md for so many triangles), but for those to keep: needed(point, how far along)
  function splitWhere(P, out, needed) {
    const N = [P[0]], cum = cumLen(P), must = new Set([P[0], P[P.length - 1]]); P.forEach((p, i) => { if (needed(p, cum[i])) must.add(p); });
    for (let i = 1; i < P.length; i++) {
      const a = P[i - 1], b = P[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(L / 0.005), T_ = [];
      if (L > 1e-6) for (const s of [-1, 1]) {
        const o = (s * (C.LANE_W + C.RAIL_T)) / 2 / L, at = (t) => out([lerp(a[0], b[0], t) - (b[1] - a[1]) * o, lerp(a[1], b[1], t) + (b[0] - a[0]) * o, lerp(a[2], b[2], t)]);
        for (let j = 0, was = at(0); j < n; j++) { const is = at((j + 1) / n); if (is !== was) { let u = j / n, v = (j + 1) / n; for (let q = 0; q < 8; q++) { const m = (u + v) / 2; if (at(m) === was) u = m; else v = m; } T_.push((u + v) / 2); } was = is; }
      }
      let last = 0; for (const t of T_.sort((x, y) => x - y)) if ((t - last) * L > 0.0015 && (1 - t) * L > 0.0015) { N.push(a.map((v, j) => lerp(v, b[j], t))); must.add(N[N.length - 1]); last = t; }
      if (T_.some((t) => (1 - t) * L <= 0.0015)) must.add(b); if (T_.some((t) => t * L <= 0.0015)) must.add(a);
      N.push(b);
    }
    const S = [N[0]]; let from = 0;
    for (let i = 1; i < N.length; i++) {
      const a = N[from], b = N[i + 1], l = b && Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), straight = b && l < 0.15 && N.slice(from + 1, i + 1).every((q) => { const u = q.map((v, j) => v - a[j]), t = u.reduce((v, x, j) => v + x * (b[j] - a[j]), 0) / l; return Math.hypot(...u) ** 2 - t * t < 1e-9; });
      if (must.has(N[i]) || !straight) { S.push(N[i]); from = i; }
    }
    return S;
  }
  // where the floor between the points i and i + 1 of a leaning road is cut lengthwise (m to the left): one that is twisted, by its lean or by a bend, is so many strips that none stands more than 0.6 mm out of it (a single piece: up to 2 mm)
  function stripsOf(P, m, lean, i) {
    const [a, b, e, f] = [[i, -1], [i, 1], [i + 1, 1], [i + 1, -1]].map(([j, s]) => { const y = (s * C.LANE_W) / 2; return [P[j][0] + m[j][0] * y, P[j][1] + m[j][1] * y, P[j][2] + lean[j] * y]; }), [u, v, w] = [b, e, f].map((p) => sub(p, a)), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const N = Math.max(1, Math.ceil(Math.abs(n[0] * w[0] + n[1] * w[1] + n[2] * w[2]) / Math.hypot(...n) / 0.0024)); return [...Array(N + 1).keys()].map((j) => (j / N - 0.5) * C.LANE_W);
  }
  const edges = (P) => way(P).m;                                             // (how far beside each of its points 1 m beside the road is)
  // a path's floors and rails: one box a segment (curves are short segments), tilted to its slope; no rail inside an open spot
  function addTrack(c, P, k, inOpen, noFloor = () => false, way = 'main', without = () => false) {
    const cum = cumLen(P), B = way === 'main' && c.lanes[k].lean, X = B && edges(P);
    // (the short pieces of a round edge overlap only a little: over an edge the end of one would stand up out of the next)
    const short = P.map((b, i) => { const a = P[i - 1], e = P[i + 1]; return !!c.ramp && !!a && !!e && Math.abs((b[0] - a[0]) * (e[1] - b[1]) - (b[1] - a[1]) * (e[0] - b[0])) < 1e-7; });
    // (a leaning road has exact pieces that meet edge to edge: made of straight boxes it had steps wherever it turns over. So it has where it bends or dips. Where it goes straight on and is level across it has the boxes)
    const across = (i) => stripsOf(P, X, B, i), on = (i) => { const [a, b, e] = [P[i - 1], P[i], P[i + 1]]; if (!a || !e) return true; const u = sub(b, a), v = sub(e, b); return Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) < 1e-3 * Math.hypot(...u) * Math.hypot(...v); };
    const exact = (i, p, q, Y, h) => { if (!B[i] && !B[i + 1] && on(i) && on(i + 1)) return {}; const back = Q.conj(q); return { edge: 0.002, hulls: Y.slice(1).map((y1, j) => [i, i + 1].flatMap((n) => [Y[j], y1].flatMap((y) => [h, -C.FLOOR_T].map((z) => Q.rotate(back, sub([P[n][0] + X[n][0] * y, P[n][1] + X[n][1] * y, P[n][2] + B[n] * y + z], p)))))) }; };
    for (let i = 0; i < P.length - 1; i++) {
      const a = P[i], b = P[i + 1], d = sub(b, a), L = Math.hypot(d[0], d[1]);
      if (L < 1e-6 || without(i)) continue;
      const q = Q.normalize(mul(Q.fromAxisAngle([0, 0, 1], Math.atan2(d[1], d[0])), Q.fromAxisAngle([0, 1, 0], Math.atan2(-d[2], L))));
      const ext = short[i] && short[i + 1] ? 0.002 : C.EXT, n = Q.rotate(q, [0, 0, 1]), mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], len3 = Math.hypot(L, d[2]);
      // (where the fork's long road joins the short one it leans over into that one's slope: its floor does, its walls stand upright, each as high as the floor beside it)
      const lean = way === 'side' ? sideLean(c, k, (cum[i] + cum[i + 1]) / 2, [-d[1] / L, d[0] / L]) : B ? (B[i] + B[i + 1]) / 2 : 0, qf = lean ? Q.normalize(mul(q, Q.fromAxisAngle([1, 0, 0], Math.atan(lean * (L / len3))))) : q, nf = lean ? Q.rotate(qf, [0, 0, 1]) : n;
      if (!noFloor(mid)) c.fixtures.push({ kind: 'floor', side: k, ...(c.ramp || c.square ? { way, i } : {}), size: [len3 + ext, C.LANE_W, C.FLOOR_T], p: mid.map((v, j) => v - nf[j] * C.FLOOR_T / 2), q: qf, ...(B ? exact(i, mid.map((v, j) => v - nf[j] * C.FLOOR_T / 2), qf, across(i), 0) : {}) });
      for (const s of [-1, 1]) {
        const o = Q.rotate(q, [0, s * (C.LANE_W + C.RAIL_T) / 2, 0]), p = mid.map((v, j) => v + o[j] + n[j] * (C.RAIL_H - C.FLOOR_T) / 2); p[2] += (lean * s * (C.LANE_W + C.RAIL_T)) / 2;
        if (!c.square && !inOpen(p)) c.fixtures.push({ kind: 'rail', side: k, ...(c.ramp ? { way, i, at: s } : {}), size: [len3 + ext * 0.5, C.RAIL_T, C.RAIL_H + C.FLOOR_T], p, q, ...(B ? exact(i, p, q, [s * C.LANE_W / 2, s * (C.LANE_W / 2 + C.RAIL_T)], C.RAIL_H) : {}) });
      }
    }
  }

  // the four stones a crumbling bridge breaks into, as if its walls were folded down flat: [along it (0 to 1), across it (-1 to 1 the floor, on to -2 and 2 the walls, up to their tops)]
  const BREAK = [
    [[0, 2], [0.36, 2], [0.42, 1], [0.26, 0.2], [0.43, -1], [0.35, -2], [0, -2], [0, -1], [0, 1]],
    [[0.66, 2], [1, 2], [1, 1], [1, -0.12], [0.87, -0.42], [0.75, -0.25], [0.58, 1]],
    [[0.75, -0.25], [0.87, -0.42], [1, -0.12], [1, -1], [1, -2], [0.65, -2], [0.57, -1]],
    [[0.36, 2], [0.66, 2], [0.58, 1], [0.75, -0.25], [0.57, -1], [0.65, -2], [0.35, -2], [0.43, -1], [0.26, 0.2], [0.42, 1]]], KEY = 3;
  // (cut across at the same places for all four, so that none reaches into another)
  function breakBands(S, finest = 9) {
    const edges = (P) => P.map((p, i) => [p, P[(i + 1) % P.length]]), across = (E, v0, v1) => E.filter(([a, b]) => Math.min(a[1], b[1]) <= v0 && Math.max(a[1], b[1]) >= v1), on = ([a, b], v) => lerp(a[0], b[0], (v - a[1]) / (b[1] - a[1]));
    const all = BREAK.flatMap(edges), V = [...new Set(all.map(([p]) => p[1]))].filter((v) => v >= -1 && v <= 1).sort((a, b) => a - b), out = [];
    V.slice(1).forEach((v1, i) => {
      const v0 = V[i], X = across(edges(S), v0, v1).sort((e, f) => on(e, (v0 + v1) / 2) - on(f, (v0 + v1) / 2)), m = Math.ceil(Math.max(v1 - v0, ...across(all, v0, v1).map((e) => Math.abs(on(e, v0) - on(e, v1)) * 6)) / finest);      // (so finely that a straight box in the middle of one is right to a few mm)
      for (let n = 0; n < X.length; n += 2) for (let t = 0; t < m; t++) out.push([t, t + 1].map((f) => { const v = lerp(v0, v1, f / m); return [v, on(X[n], v), on(X[n + 1], v)]; }));
    });
    return out;
  }
  const breakWalls = (S) => [1, -1].map((s) => ({ s, foot: S.filter((p) => p[1] === s).map((p) => p[0]).sort((a, b) => a - b), top: S.filter((p) => p[1] === 2 * s).map((p) => p[0]).sort((a, b) => a - b) })).filter((w) => w.top.length);
  function bridgeStone(c, k, n) {
    const B = c.bridge[k], l = c.lanes[k], [a, b] = [B.from, B.to].map((d) => along(l.main, l.cumMain, d)), d = sub(b, a), q = Q.normalize(mul(Q.fromAxisAngle([0, 0, 1], Math.atan2(d[1], d[0])), Q.fromAxisAngle([0, 1, 0], Math.atan2(-d[2], Math.hypot(d[0], d[1])))));
    const L = Math.hypot(...d), half = C.LANE_W / 2, wall = C.RAIL_H + C.FLOOR_T, lift = Q.rotate(Q.conj(q), [0, 0, 1]), S = BREAK[n], at = (u, y, h) => [u * L + (lift[0] / lift[2]) * h, y, h];      // (its walls stand upright, as they are drawn)
    const boxes = breakBands(S, 0.25).map(([[v0, a0, b0], [v1, a1, b1]]) => ({ size: [((b0 + b1 - a0 - a1) / 2) * L, (v1 - v0) * half, C.FLOOR_T], p: at((a0 + a1 + b0 + b1) / 4, ((v0 + v1) / 2) * half, -C.FLOOR_T / 2) })).filter((x) => x.size[0] > 0.002)
      .concat(breakWalls(S).flatMap(({ s, foot, top }) => [1, 3, 5].map((m) => m / 6).map((f) => { const [a0, b0] = [0, 1].map((i) => lerp(foot[i], top[i], f)); return { size: [(b0 - a0) * L, C.RAIL_T, wall / 3], p: at((a0 + b0) / 2, s * (half + C.RAIL_T / 2), f * wall - C.FLOOR_T) }; })));
    const vol = (x) => x.size[0] * x.size[1] * x.size[2], volume = boxes.reduce((v, x) => v + vol(x), 0), g = [0, 1, 2].map((i) => boxes.reduce((v, x) => v + vol(x) * x.p[i], 0) / volume), F = [0.96, 0.96, 1], own = (p) => p.map((v, i) => (v - g[i]) * F[i]);      // (F: a little smaller than its place, so that it does not jam between the others)
    const parts = boxes.map((x) => ({ size: x.size.map((v, i) => v * F[i]), p: own(x.p) })), size = [0, 1, 2].map((i) => Math.max(...parts.map((x) => x.p[i] + x.size[i] / 2)) - Math.min(...parts.map((x) => x.p[i] - x.size[i] / 2)));
    // (loose, it is solid just as it is drawn, slanted sides and all: made of the steps above, the stones of a heap wound each other up until one shot away)
    const hulls = breakBands(S).filter(([[, a0, b0], [, a1, b1]]) => (b0 + b1 - a0 - a1) * L > 0.004).map(([[v0, a0, b0], [v1, a1, b1]]) => [[a0, v0], [b0, v0], [b1, v1], [a1, v1]].flatMap(([u, v]) => [0, -C.FLOOR_T].map((h) => own(at(u, v * half, h)))))
      .concat(breakWalls(S).map(({ s, foot, top }) => [[foot, -C.FLOOR_T], [top, C.RAIL_H]].flatMap(([e, h]) => e.flatMap((u) => [0, C.RAIL_T].map((y) => own(at(u, s * (half + y), h)))))));
    const line = (under) => S.map(([u, v]) => { const m = Math.abs(v), s = Math.sign(v); return own(m < 1 ? at(u, v * half, under ? -C.FLOOR_T : 0) : at(u, s * (half + (under ? C.RAIL_T : 0)), m > 1 ? C.RAIL_H : under ? -C.FLOOR_T : 0)); });
    return { p: Q.rotate(q, g).map((v, i) => v + a[i]), q, size, volume: volume * F[0] * F[1], parts, hulls, edge: [line(false), line(true)] };
  }

  // the walls of a lane with square corners (the spiral): one box a segment along the outside, each as long as its wall is there; inside, one box from corner to corner, and in the corner
  // itself a slanting stone as thick as the walls, up to the higher one's top (the road goes on down in the corner, so the two walls do not meet at one height): nothing sticks out into the road,
  // and there is no slit. -> { s (the inner side: 1 left, -1 right), seg: which segments run straight, runs: [{ a, b }] (inner walls: their middle lines, as high as the floor), posts: [{ tip, foot, z0, z1 }] }
  function squareWalls(c, P, k) {
    const W = way(P), n = W.n, dir = n.map(([x, y]) => [y, -x]), o = (C.LANE_W + C.RAIL_T) / 2, all = dir.length;
    const runs = dir.map((d, i) => i).filter((i) => Math.min(Math.abs(dir[i][0] * dir[0][0] + dir[i][1] * dir[0][1]), Math.abs(dir[i][0] * dir[0][1] - dir[i][1] * dir[0][0])) < 1e-6);
    const s = Math.sign(dir[runs[0]][0] * dir[runs[1]][1] - dir[runs[0]][1] * dir[runs[1]][0]);
    const rail = (a, b, tag) => { const d = sub(b, a), L = Math.hypot(d[0], d[1]), q = Q.normalize(mul(Q.fromAxisAngle([0, 0, 1], Math.atan2(d[1], d[0])), Q.fromAxisAngle([0, 1, 0], Math.atan2(-d[2], L)))), up = Q.rotate(q, [0, 0, 1]); c.fixtures.push({ kind: 'rail', side: k, ...tag, size: [Math.hypot(...d), C.RAIL_T, C.RAIL_H + C.FLOOR_T], p: a.map((v, j) => (v + b[j]) / 2 + (up[j] * (C.RAIL_H - C.FLOOR_T)) / 2), q }); };
    const past = (i) => (i === 0 || i === all ? 0.003 : C.RAIL_T * Math.abs(Math.tan(Math.asin(Math.max(-1, Math.min(1, dir[i - 1][0] * dir[i][1] - dir[i - 1][1] * dir[i][0]))) / 2)));      // (so far on behind the next one's inner face: no slit outside)
    for (let i = 0; i < all; i++) {
      const [a, b] = [i, i + 1].map((j) => [0, 1].map((m) => P[j][m] - (W.m[j][m] * s * C.LANE_W) / 2 - (n[i][m] * s * C.RAIL_T) / 2).concat(P[j][2])), L = Math.hypot(b[0] - a[0], b[1] - a[1]), at = (d) => a.map((v, j) => v + ((b[j] - v) * d) / L);
      rail(at(-past(i)), at(L + past(i + 1)), { way: 'main', i, at: -s });
    }
    const out = { s, seg: runs, runs: [], posts: [] }, corner = [], CUT = 0.02;                       // (corner: where the middle lines of two straight stretches would meet; CUT: so much of the inner corner's tip is taken off, by a slanting stone that turns a boulder instead of stopping it)
    for (let j = 0; j < runs.length - 1; j++) { const a = P[runs[j]], b = P[runs[j + 1]], d = dir[runs[j]], t = (b[0] - a[0]) * d[0] + (b[1] - a[1]) * d[1]; corner.push([a[0] + d[0] * t, a[1] + d[1] * t]); }
    runs.forEach((i, j) => {
      const a = P[i], b = P[i + 1], d = dir[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]), far = (v) => (v[0] - a[0]) * d[0] + (v[1] - a[1]) * d[1], at = (t) => [a[0] + d[0] * t + n[i][0] * s * o, a[1] + d[1] * t + n[i][1] * s * o, lerp(a[2], b[2], t / L)];
      const r = { a: at(j ? far(corner[j - 1]) + C.LANE_W / 2 + CUT : -0.003), b: at(j < corner.length ? far(corner[j]) - C.LANE_W / 2 - CUT : L + 0.003) }; out.runs.push(r); rail(r.a, r.b, { at: s });
    });
    corner.forEach((v, j) => {
      const d = dir[runs[j]], e = dir[runs[j + 1]], hi = out.runs[j].b[2], lo = out.runs[j + 1].a[2], z0 = Math.min(hi, lo) - C.FLOOR_T, z1 = Math.max(hi, lo) + C.RAIL_H + 0.002, tip = [0, 1].map((x) => v[x] + ((e[x] - d[x]) * C.LANE_W) / 2), T = C.RAIL_T;
      const at = (f, g) => [0, 1].map((x) => tip[x] - d[x] * f + e[x] * g), mid = at(CUT / 2 + T / 8 ** 0.5, CUT / 2 + T / 8 ** 0.5), yaw = Math.atan2(d[1] + e[1], d[0] + e[0]);
      out.posts.push({ tip, foot: [at(CUT, 0), at(0, CUT), at(T, CUT), at(CUT, T)], z0, z1 });    // (tip: where the road's two inner edges meet, foot: its ground plan, the road's side first)
      c.fixtures.push({ kind: 'floor', side: k, corner: true, size: [CUT * Math.SQRT2 + 0.008, 0.02, C.FLOOR_T], p: [...at(0.006, 0.006), Math.min(hi, lo) - 0.001 - C.FLOOR_T / 2], q: Q.fromAxisAngle([0, 0, 1], yaw) });      // (between the stone and the two floors)
      c.fixtures.push({ kind: 'rail', side: k, corner: true, size: [CUT * Math.SQRT2 + 0.008, T, z1 - z0], p: [...mid, (z0 + z1) / 2], q: Q.fromAxisAngle([0, 0, 1], yaw) });
    });
    return out;
  }

  // lane 0's path (course frame) with a kick and a gap where it passes over its twin: level, then a little up, then nothing over the lower lane; it lands on its old slope
  // how high it stands over the road does not grow with the course: a fifth more on a low one, and a high one has none, its road just ends (headset run 4)
  function kickOf(P, flip, height, plain) {
    const O = P.map(flip), { run, kick, up, half } = C.JUMP; let hit = null;
    for (let i = 0; i < P.length - 1; i++) for (let j = 0; j < O.length - 1; j++) {
      const a = P[i], b = sub(P[i + 1], a), r = O[j], s = sub(O[j + 1], r), d = b[0] * s[1] - b[1] * s[0]; if (!d) continue;
      const t = ((r[0] - a[0]) * s[1] - (r[1] - a[1]) * s[0]) / d, u = ((r[0] - a[0]) * b[1] - (r[1] - a[1]) * b[0]) / d;
      if (t >= 0 && t < 1 && u >= 0 && u < 1 && a[2] + b[2] * t > r[2] + s[2] * u) hit = { i, t, low: r[2] + s[2] * u };
    }
    const cum = cumLen(P), at = cum[hit.i] + hit.t * (cum[hit.i + 1] - cum[hit.i]), pt = (d) => along(P, cum, at + d);
    const from = pt(-half - kick - run), bend_ = pt(-half - kick), lip = pt(-half), land = pt(half); size = plain || height > 1 ? 0 : 1.4 - 0.4 * height; bend_[2] += ((from[2] - bend_[2]) / height) * size; lip[2] += ((from[2] - lip[2]) / height + up * kick) * size;
    if (plain) [bend_, lip, land].forEach((p, i) => { p[2] = Math.max(p[2], Math.min(from[2] - 0.0005 * (i + 1), hit.low + 0.047)); });      // (a bridge: high enough for a boulder below, also on a low course)
    return { P: P.filter((_, i) => cum[i] < at - half - kick - run - 1e-6).concat([from, bend_, lip, land], P.filter((_, i) => cum[i] > at + half + 1e-6)), from, lip, land };
  }
  // under both ends of a gap a wall goes down to the lower lane's rails, so a boulder that is too slow drops into that lane. Where the lanes cross at a slant
  // the wall reaches over the lower lane: there it ends higher, just clear of a boulder that rolls along it. Behind it the space under
  // the road is filled as far in as the giant's arm is hollow (`pier`): a block thrown in there was gone (headset run 4)
  function addDrop(c, k, J) {
    const l = c.lanes[k], o = c.lanes[1 - k], W = C.LANE_W / 2 + C.RAIL_T, N = 20, DEEP = 0.012, R = 0.015, room = (n) => n.z + R + Math.sqrt(R * R - Math.max(0, n.d - C.LANE_W / 2 + R) ** 2) + 0.002, road = (d) => along(l.main, l.cumMain, d);
    const rails = nearest(o.main, o.cumMain, [J.p[0], J.p[1], c.table.z]).z + C.RAIL_H;
    for (const [end, s] of [[J.lip, -1], [J.land, 1]]) for (let t0 = 0, t1 = C.RAIL_T; t0 < 0.07; t0 = t1, t1 += DEEP) {
      const wall = !t0, p = road(end + s * t0), e = road(end + s * t1), L = Math.hypot(e[0] - p[0], e[1] - p[1]), u = [(e[0] - p[0]) / L, (e[1] - p[1]) / L], q = Q.fromAxisAngle([0, 0, 1], Math.atan2(u[1], u[0]));
      const at = (t, y) => [p[0] + u[0] * t - u[1] * y, p[1] + u[1] * t + u[0] * y], top = wall ? p[2] - 0.001 : Math.min(p[2], e[2]) - C.FLOOR_T + 0.001, parts = [];
      for (let i = 0; i < N; i++) {
        const y = [-W + (2 * W * i) / N, -W + (2 * W * (i + 1)) / N], near = [0, t1 - t0].flatMap((t) => y.map((v) => nearest(o.main, o.cumMain, [...at(t, v), rails]))), over = near.filter((n) => n.d < C.LANE_W / 2 - 0.001);
        const kind = over.length ? 'over' : wall || near.some((n) => n.d < W + 0.001) ? 'rail' : 'free', low = over.length ? Math.max(rails, ...over.map(room)) : kind === 'rail' ? rails : c.table.z, last = parts[parts.length - 1];
        if (last && last.kind === kind && Math.abs(last.low - low) < 0.004) { last.y[1] = y[1]; last.low = Math.max(last.low, low); } else parts.push({ y, low, kind });
      }
      for (const { y, low } of parts) {
        const h = top - low; if (h < 0.002) continue;
        c.fixtures.push({ kind: wall ? 'rail' : 'pier', side: k, drop: true, size: [t1 - t0 + (wall ? 0 : 0.002), y[1] - y[0], h], p: [...at((t1 - t0) / 2, (y[0] + y[1]) / 2), low + h / 2], q });
      }
    }
  }

  // the ramp both routes start on (a mirrored map's): strips across the table, each as wide as the routes there and what lies between them, so no edge stands up. Its foot is round
  const rampZ = (R, u) => { const L = C.ROUND.ramp, g = (R.z0 - R.z1) / (R.u1 - R.u0); return u >= R.end ? R.z1 : u > R.u1 - L ? R.z1 + (g * (R.end - u) ** 2) / (4 * L) : R.z1 + g * (R.u1 - u); };
  // a plaza's floor: one box, but where a route goes down from it (exits) strips of 1 cm that leave that route's lane free -> [[from u, to u, from v, to v]] (course frame)
  function plazaBoxes(size, [u, v], exits) {
    const hx = size[0] / 2, hy = size[1] / 2; if (!exits.length) return [[u - hx, u + hx, v - hy, v + hy]];
    // (both sides' exits are the same seen in a mirror: only where u is positive is worked out)
    const h = C.LANE_W / 2, D = exits.map((e) => ({ x: e.at[0] - u + e.dir[0] * 0.004, y: e.at[1], t: e.dir })), start = Math.min(hx, ...D.map((e) => Math.min(e.x - e.t[1] * h, e.x + e.t[1] * h))), n = Math.ceil((hx - start) / 0.01), w = (hx - start) / n;
    const out = [[u - start, u + start, v - hy, v + hy]];
    for (let i = 0; i < n; i++) {
      const a = start + i * w, b = a + w; let free = [[v - hy, v + hy]];
      for (const e of D) {
        const mid = (x) => e.y + ((x - e.x) * e.t[1]) / e.t[0], o = h / e.t[0], far = e.y - ((b - e.x) * e.t[0]) / e.t[1];      // (the lane's middle there, half its width across the table, and where it begins to go down)
        let lo = Math.max(mid(a), mid(b)) - o, hi = Math.min(mid(a), mid(b)) + o; if (e.t[1] < 0) hi = Math.min(hi, far); else lo = Math.max(lo, far);
        if (hi > lo) free = free.flatMap(([p, q]) => [[p, Math.min(q, lo)], [Math.max(p, hi), q]].filter(([p, q]) => q - p > 1e-6));
      }
      for (const [p, q] of free) out.push([u + a, u + b, p, q], [u - b, u - a, p, q]);
    }
    return out;
  }
  function addRamp(c, k) {
    const R = c.ramp, s = k ? -1 : 1, l = c.lanes[k], from = R.u0 - 0.015, foot = R.u1 - C.ROUND.ramp, n = Math.ceil((foot - from) / 0.03), m = Math.round((R.end - foot) / 0.01), cuts = [...Array(n + 1).keys()].map((i) => from + ((foot - from) * i) / n).concat([...Array(m).keys()].map((i) => foot + ((R.end - foot) * (i + 1)) / m), R.end + 0.02);      // (and a level piece, where the roads leave at an angle)
    const routes = [l.main, l.side].map((P) => P.map((p) => fromCommon(c, p)).map((p) => [p[0] * s, p[1]]));
    const edges = (P, u) => { let i = 0; while (i < P.length - 2 && P[i + 1][0] < u) i++; const g = (P[i + 1][1] - P[i][1]) / (P[i + 1][0] - P[i][0]), v = P[i][1] + g * (u - P[i][0]), h = (C.LANE_W / 2) * Math.hypot(1, g); return [v - h, v + h]; };
    const tile = (a, b, v0, v1, z, roll = 0, seen = [[a, v0], [b, v0], [b, v1], [a, v1]]) => {                                               // (a piece of floor from a to b along the table and v0 to v1 across it: z, its height at a and at b; roll: how steep it is across; seen: its corners as land.js draws it: up to the roads' edges exactly)
      const t = Math.atan2(z[0] - z[1], b - a), y = Math.atan(roll), q = Q.normalize(mul(Q.fromAxisAngle([0, 0, 1], c.table.ang + (k ? Math.PI : 0)), mul(Q.fromAxisAngle([0, 1, 0], t), Q.fromAxisAngle([1, 0, 0], y * s)))), up = Q.rotate(q, [0, 0, 1]);
      c.fixtures.push({ kind: 'floor', side: k, top: seen.map(([u, v]) => [s * u, v, lerp(z[0], z[1], (u - a) / (b - a)) + (v - v0) * roll]), size: [(b - a) / Math.cos(t) + (b <= R.u1 - C.ROUND.ramp + 1e-9 ? C.EXT : 0.002), (v1 - v0) / Math.cos(y), C.FLOOR_T], p: toCommon(c, [(s * (a + b)) / 2, (v0 + v1) / 2, (z[0] + z[1]) / 2 + ((v1 - v0) * roll) / 2]).map((v, j) => v - (up[j] * C.FLOOR_T) / 2), q });
    };
    for (let i = 0; i < cuts.length - 1; i++) {
      const a = cuts[i], b = cuts[i + 1], z = [rampZ(R, a), rampZ(R, b)], both = routes.map((P) => { const A = edges(P, a), B = edges(P, b); return [Math.min(A[0], B[0]), Math.max(A[1], B[1]), A, B]; }).sort((x, y) => x[0] - y[0]);
      const [p, q] = both, spans = q[0] - p[1] < 2 * C.RAIL_T ? [[p[0], Math.max(p[1], q[1]), p[2], p[3], q[2], q[3]]] : both.map((m) => [...m, m[2], m[3]]);
      for (const [v0, v1, A, B, A1, B1] of spans) {
        tile(a, b, v0, v1, z, 0, [[a, A[0]], [b, B[0]], [b, Math.max(B[1], B1[1])], [a, Math.max(A[1], A1[1])]]);
        // (on a plaza it is a little higher than the floor beside it: down to that in 2 cm)
        const mid = (a + b) / 2, lift = (z[0] + z[1]) / 2 - R.z1; if (mid < R.u1 || lift < 1e-4) continue;
        for (const pz of c.plazas) for (const [p0, p1, lo, hi] of pz.floor) if (mid * s > p0 && mid * s <= p1) for (const [e, d] of [[v0, -1], [v1, 1]]) { const end = Math.max(lo, Math.min(hi, e + d * 0.02)); if (e > lo && e < hi && Math.abs(end - e) > 0.003) { const at = Math.min(e, end), g = (d * -lift) / 0.02; tile(a, b, at, at + Math.abs(end - e), d > 0 ? z : z.map((v) => v - g * Math.abs(end - e)), g); } }
      }
    }
  }

  // a plaza's rim: a low wall round its edge, open where a lane comes in or goes out (pieces of 2.5 mm, joined into runs)
  function addRim(c, pz) {
    const hx = pz.size[0] / 2, hy = pz.size[1] / 2, step = 0.0025, gap = C.LANE_W / 2 + 0.0045;      // (it runs on into the end of the lane's own rail)
    const paths = c.lanes.flatMap((l) => [[l.main, l.cumMain], [l.side, l.cumSide]].filter(([P]) => P)).map(([P, cum]) => closeTo(P, cum, gap));
    const blocked = (p) => paths.some((f) => { const n = f(p); return !!n && n.d < gap && Math.abs(n.z - pz.z - c.table.z) < 0.015; });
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
  // the corners of the plaza with the millstone, which no road crosses: stone that rises gently from the roads' edges and the millstone's to the wall, so that a boulder nobody steers rolls back (flat, they held it).
  // Its height is BANK times how far the nearest of the three is. Each face of that is a fixture of its own, a flat piece with as many corners as it has: `bank`: them, [u, v, z]; `hulls`: the same as a solid
  // (no box fits in such a corner without a step or a pit, and either holds a boulder; edge: a loose block carried onto them was thrown up to 4 cm by the corners between them); size, q: a box round it, as it lies
  function addBanks(c, pz) {
    const h = pz.size.map((v) => v / 2), r = C.MILL.r * 2 * Math.min(h[0], h[1]), N = 32, rect = [[-h[0], -h[1]], [h[0], -h[1]], [h[0], h[1]], [-h[0], h[1]]];
    // (a line as [a, b, c]: a u + b v + c is how far a place is beyond it; clip: what is left of a piece where that is not less than 0)
    const far = (l, p) => l[0] * p[0] + l[1] * p[1] + l[2], less = (l, m) => l.map((v, i) => v - m[i]);
    const clip = (P, l) => P.flatMap((p, i) => { const e = P[(i + 1) % P.length], a = far(l, p), b = far(l, e), on = a >= 0 ? [p] : []; if (a * b < 0) on.push([0, 1].map((j) => lerp(p[j], e[j], a / (a - b)))); return on; });
    const area = (P) => P.reduce((a, p, i) => { const e = P[(i + 1) % P.length]; return a + p[0] * e[1] - e[0] * p[1]; }, 0) / 2;
    const roads = c.lanes.map((l) => { const P = l.main.map((p) => fromCommon(c, p)).map((p) => [p[0] - pz.u, p[1] - pz.v]).filter((p) => Math.abs(p[0]) < h[0] && Math.abs(p[1]) < h[1]), a = P[0], b = P[P.length - 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [(a[1] - b[1]) / L, (b[0] - a[0]) / L]; return [n[0], n[1], -(n[0] * a[0] + n[1] * a[1])]; });      // (they run straight across it)
    const beside = (l, s) => [s * l[0], s * l[1], s * l[2] - C.LANE_W / 2], rim = (i) => { const a = (2 * Math.PI * i) / N; return [Math.cos(a), Math.sin(a), -r]; };
    for (const s of [1, -1]) for (const t of [1, -1]) for (let i = 0; i < N; i++) {
      const F = [beside(roads[0], s), beside(roads[1], t), rim(i)], part = F.concat([less(F[2], rim(i - 1)), less(F[2], rim(i + 1))]).reduce(clip, rect);
      F.forEach((f, j) => {
        const P = F.filter((_, m) => m !== j).reduce((q, g) => clip(q, less(g, f)), part).filter((p, m, q) => Math.hypot(...sub2(p, q[(m + 1) % q.length])) > 1e-5); if (P.length < 3 || area(P) < 1e-6) return;
        const x = Math.atan2(f[1], f[0]), q = Q.normalize(mul(Q.fromAxisAngle([0, 0, 1], c.table.ang + x), Q.fromAxisAngle([0, 1, 0], -Math.atan(C.BANK)))), back = Q.conj(q), top = P.map((p) => [pz.u + p[0], pz.v + p[1], pz.z + C.BANK * far(f, p)]);
        const down = Q.rotate(back, [0, 0, 1]), own = top.map((p) => Q.rotate(back, toCommon(c, p))), [lo, hi] = [Math.min, Math.max].map((m) => [0, 1].map((d) => m(...own.map((p) => p[d])))), T_ = C.FLOOR_T / 2, mid = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, own[0][2] - T_ / 2];
        c.fixtures.push({ kind: 'plaza', bank: top, size: [hi[0] - lo[0], hi[1] - lo[1], T_], p: Q.rotate(q, mid), q, edge: 0.002, hulls: [own.flatMap((p) => [p, p.map((v, d) => v - T_ * down[d])]).map((p) => p.map((v, d) => v - mid[d]))] });      // (its sides upright: square to its top they came out past the plaza's edge)
      });
    }
  }
  const sub2 = (a, b) => [a[0] - b[0], a[1] - b[1]];
  // is a point (common) over a plaza's floor? -> the plaza or null
  function plazaAt(c, p) {
    return c.plazas.find((pz) => { const l = fromCommon(c, p); return Math.abs(l[0] - pz.u) <= pz.size[0] / 2 && Math.abs(l[1] - pz.v) <= pz.size[1] / 2; }) || null;
  }
  // the nearest point of a path: { i, t, d, z, at (distance along) }; a point at another height (a bridge over) counts as further away (a p without a height: seen from above)
  function nearest(P, cum, p, from = 0, to = P.length - 1, best = null) {
    for (let i = from; i < to; i++) {
      const a = P[i], b = P[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1e-12;
      const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2));
      const x = a[0] + dx * t, y = a[1] + dy * t, z = a[2] + (b[2] - a[2]) * t, d = Math.hypot(p[0] - x, p[1] - y);
      const score = d + 0.5 * Math.max(0, Math.abs((p[2] ?? z) - z) - 0.05);
      if (!best || score < best.score) {
        const ux = dx / Math.sqrt(L2), uy = dy / Math.sqrt(L2);
        best = { i, t, d, z, score, at: cum[i] + (cum[i + 1] - cum[i]) * t, dir: [ux, uy], x, y, sd: (p[0] - x) * -uy + (p[1] - y) * ux, grade: (b[2] - a[2]) / Math.sqrt(L2), lean: 0 };
      }
    }
    return best;
  }
  // the same for many points: p -> nearest(), looked for only in the parts of the path that come within r of p (null: none does)
  function closeTo(P, cum, r) {
    const parts = []; for (let i = 0; i < P.length - 1; i += 8) { const to = Math.min(P.length - 1, i + 8), Q = P.slice(i, to + 1), X = Q.map((p) => p[0]), Y = Q.map((p) => p[1]); parts.push([i, to, Math.min(...X) - r, Math.max(...X) + r, Math.min(...Y) - r, Math.max(...Y) + r]); }
    return (p) => { let best = null; for (const [i, to, x0, x1, y0, y1] of parts) if (p[0] >= x0 && p[0] <= x1 && p[1] >= y0 && p[1] <= y1) best = nearest(P, cum, p, i, to, best); return best; };
  }
  // (on a leaning road the floor beside the middle is higher or lower than that)
  function leant(l, n) { if (l.lean) { n.lean = lerp(l.lean[n.i], l.lean[n.i + 1], n.t); n.z += n.lean * Math.max(-C.LANE_W / 2 - C.RAIL_T, Math.min(C.LANE_W / 2 + C.RAIL_T, n.sd)); } return n; }
  // (on the ramp the floor beside a route is not as high as the route's nearest point)
  function flush(c, k, n, p) { if (c.ramp) { const s = k ? -1 : 1, u = fromCommon(c, p)[0] * s; if (fromCommon(c, [n.x, n.y, 0])[0] * s < c.ramp.end) n.z = c.table.z + rampZ(c.ramp, u); } return n; }
  // (a boulder that falls over the big drop is over the landing, however high it still is; nothing crosses over on that map)
  function locateMain(c, k, p) { const l = c.lanes[k], n = flush(c, k, nearest(l.main, l.cumMain, c.drops && c.drops.length ? p.slice(0, 2) : p), p); return Object.assign(leant(l, n), { s: n.at / l.length, side: false }); }
  function locate(c, k, p) {
    const l = c.lanes[k];
    let r = locateMain(c, k, p); const w = Tw.treeWay(c, k, p); if (w) Object.assign(r, w, { s: w.at / l.length });
    if (l.side) {
      const n = flush(c, k, nearest(l.side, l.cumSide, p), p);
      // (where both have become one slope before the gate it is on the main route, which ends square at the gate: anywhere along the gate's front is the end)
      const one = c.join && n.at > c.join.to && r.d < C.LANE_W / 2 + 0.015;
      if (n.score < r.score && !one) r = Object.assign(n, { s: l.sJoin + (n.at / l.sideLength) * (1 - l.sJoin), side: true });
    }
    r.open = c.open.some((o) => Math.hypot(p[0] - o.p[0], p[1] - o.p[1]) < o.r) || c.plazas.some((pz) => Math.hypot(p[0] - pz.p[0], p[1] - pz.p[1]) < Math.max(...pz.size) / 2);
    return r;
  }
  // where side k's boulder (radius r) waits on its start pad
  // the big hand at lane k's start hinges on a post beside the track (6.6 cm to the side and 3.1 cm behind the boulder: hand.js): on the left, or on the
  // right where a road runs under the left one. side: 1 left, -1 right; clear: the post can go all the way down to the table
  function hingeOf(c, k) {
    const P = c.lanes[k].main, d = [P[1][0] - P[0][0], P[1][1] - P[0][1]], l = Math.hypot(...d), at = padAt(c, k, 0.015), need = C.LANE_W / 2 + C.RAIL_T + 0.0143;
    const low = at[2] - 0.03, room = (s) => {
      const q = [at[0] - (d[0] * 0.031 + d[1] * 0.066 * s) / l, at[1] - (d[1] * 0.031 - d[0] * 0.066 * s) / l]; let m = Infinity;
      for (const n of c.lanes) for (const R of [n.main, n.side || []]) for (let i = 1; i < R.length; i++) {      // (to the stretches between the points: on the spiral those are far apart)
        let a = R[i - 1], b = R[i]; if (a[2] < b[2]) [a, b] = [b, a]; if (b[2] >= low) continue;
        if (a[2] > low) a = a.map((v, j) => lerp(v, b[j], (a[2] - low) / (a[2] - b[2])));                        // (only the part of it that is low enough to be under the hand)
        const u = [b[0] - a[0], b[1] - a[1]], t = Math.max(0, Math.min(1, ((q[0] - a[0]) * u[0] + (q[1] - a[1]) * u[1]) / (u[0] * u[0] + u[1] * u[1] || 1)));
        m = Math.min(m, Math.hypot(a[0] + u[0] * t - q[0], a[1] + u[1] * t - q[1]));
      }
      return m;
    };
    const left = room(1), right = room(-1), side = left < need && right > left ? -1 : 1;
    return { side, clear: (side > 0 ? left : right) >= need };
  }
  function padAt(c, k, r) { const l = c.lanes[k], p = along(l.main, l.cumMain, 0.021); return [p[0], p[1], p[2] + r + 0.002]; }

  Object.assign(T, { C, MIN_TABLE, MAPS: MP.MAPS, minTable: MP.minTable, plazaAt, padAt, fitCourse, courseOf, giantHome, onTrack, inWard, sideLean, bridgeStone, BREAK, KEY, breakBands, breakWalls, way, trackWay, toCommon, fromCommon, locate, along, spotOn, onRoad, onClimb, lying, stripsOf, clearRoad, mul });
})(typeof module !== 'undefined' ? module.exports : (globalThis.TUMBLE = globalThis.TUMBLE || {}));
