// The look of a map on the table in use (STYLE.md): its lanes, walls, columns and ground as plain lists of points, built along the paths of
// fitCourse() for exactly this table, and where each ready-made piece of the kit (models/kit.glb) stands. Nothing is ever stretched: a bigger
// table gets longer lanes, more columns and more ground. All of it is worked out from the table and the map alone, so every page builds the
// same land (Rule 1): no Math.random(), only `chance`, worked out from a place in a grid. It is only the look: the physics is course.js.
//   landscape(table, mapId, height, features, trees) -> null (this map has no giants yet: draw.js keeps its plain boxes) | { stone, bare, glow: [orange, blue], place, giants, course }
//     in metres, in the table's own frame (x along its long side, z up from its top), so it does not change when the table is moved or turned
//     stone: { p, n, t, c, i }: points, normals, places in the texture, shade, triangles. glow: { p, c, i }, a brightness a point
//     roads: every road as places along it [x, y, z], 6 mm apart: both lanes, then their side routes, then the plazas (a grid of places)
//     columns: the basalt columns [{ x, y, h, d, foot }]; foot: one that hangs from under a lane (`arches` in maps.js), how high its lower end is
//     bare: the ground under the giants, seen only when one has fallen (ending.js)
//     giants: [{ part, side, x, y, z, yaw, s, flip, turns }]: turns: the millstone, which is drawn on its own; flip: seen in a mirror (x -> -x), on a map whose halves are; the pieces of the map's own giants (models/<map>.glb): 'giant' lies on the table; the others (limbs()) are set into the land
//     place: [{ part, x, y, z, yaw, s, glow, gate }]: pieces of the kit; glow: the side (0, 1) a shining piece belongs to; gate: the side whose
//       gate's doors or eye it is (they move when the gate falls)
//     bridges: [side 0's, side 1's]: a crumbling bridge as its four stones, [{ stone, glow (lists as above), c (its middle) }], home: where they lie (course.js bridgeStone); they are not in `stone`
//     bellies: [side 0's giant's, side 1's]: { side, x, y, z, yaw, s, course: its course.js `bellies`, pines: [places like those of `place`] }: where the giant's belly lies under the road (belly.js; empty where the course has none)
//     rings: [{ lane, i (which of its places for a trap), side (whose trap may go there), glow }]
//   tools: what the shapes of the traps are made with (traps/): list(), quad(list, corners, normal, places in the picture or null, shade), join(list, list), round, band, flagstone, pic, on(course, spot) and flat -> { at(a, b, h), turn(a, b) }
//   bridgePose(bridge, j, n, lies) -> { p, q, s (its size: the cracks between them open) }: how stone j lies after n boulders (0 to 2), in the road or, lies: { p, q } where it is now; bridgePoint(piece, pose, point) -> where a point of it is then
//   bellies(landscape, part) -> { p, n, t, i, rise: [side, then how much each point goes up on a whole breath, and how its normal changes] x4 }: both bellies where they lie, asleep; part: one as it was made (metres, z up)
//   riseOf(landscape, points, normals) -> the same for the road's own points over the bellies, [m (less than 0: side 1's), x, y, z] each
//   limbs(landscape, part) -> { p, n, t, i }: every piece of the giants but 'giant' itself, joined and where it stands; part(name) -> the piece as it was made (metres, z up)
//   postStone(course) -> the posts of the four hands (post.js) as one more list of points like `stone`, where the course stands; landscape() has its map's in `stone` already
//   screwShape(screw) -> { stone, rim }: a stone screw (screw.js) in its own frame, its foot at the origin, as two lists like `stone` and `glow`; landscape() has where they stand in `screws`
//   solids(landscape, course) -> the scenery as plain boxes for the physics, { kind: 'scenery', size, p, q } in the common frame (the host only)
// No THREE, no DOM.
(function (T) {
  const node = typeof module !== 'undefined', K = node ? require('./course.js') : T, KIT = (node ? require('./models/kit.js') : T).KIT, GIANTS = (node ? require('./models/giants.js') : T).GIANTS, MP = node ? require('./maps.js') : T, Be = node ? require('./belly.js') : T, PO = node ? require('./post.js') : T, SC = node ? require('./screw.js') : T, Tw = node ? require('./log.js') : T;
  const Q = (node ? require('../../engine/client/index.js') : globalThis.MUMR).physics.quat;
  const C = K.C, HALF = C.LANE_W / 2, WALL = HALF + C.RAIL_T, TOP = C.RAIL_H;
  const LIFT = 0.0006, FLOOR = 0.0012, LAND = 0.0012;      // the lowest a lane is drawn, the track's floor, the ground: just off the table's top, so they never flicker against it
  const CELL = 0.05, TRACK = C.TRACK, way = K.way;
  const lerp = (a, b, f) => a + (b - a) * f, clamp = (v) => Math.max(0, Math.min(1, v));
  // a number from 0 to 1 that belongs to a place in a grid: the same on every page
  function chance(i, j, n) { let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(n, 1442695041); h = Math.imul(h ^ (h >>> 13), 1274126177); h = Math.imul(h ^ (h >>> 16), 1911520717); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; }

  // lists of points that grow
  const list = () => ({ p: [], n: [], t: [], c: [], i: [] });
  function quad(o, P, n, uv, shade) {
    const k = o.p.length / 3, u = P[1].map((v, j) => v - P[0][j]), w = P[2].map((v, j) => v - P[0][j]);
    const turn = (u[1] * w[2] - u[2] * w[1]) * n[0] + (u[2] * w[0] - u[0] * w[2]) * n[1] + (u[0] * w[1] - u[1] * w[0]) * n[2] < 0;
    P.forEach((p, j) => { o.p.push(...p); if (uv) { o.n.push(...n); o.t.push(...uv[j]); } const s = Array.isArray(shade) ? shade[j] : shade; o.c.push(s, s, s); });
    for (let j = 1; j < P.length - 1; j++) o.i.push(k, k + (turn ? j + 1 : j), k + (turn ? j : j + 1));
  }
  const on = (a, x, y) => [a[0] + a[2] * x + a[4] * y, a[1] + a[3] * x + a[5] * y];           // a place in one of the kit's flat pictures (kit.js)

  // ---- lanes and tracks: strips along a path. Each strip: from [across, height] to [across, height], its picture's rows, the way it looks
  const V = KIT.lane.v, row = (j, f) => lerp(V[j], V[j + 1], f), tall = TOP + C.FLOOR_T;
  const LANE = [
    { a: [WALL, -C.FLOOR_T], b: [WALL, TOP], v: [V[0], V[1]], out: 1, rail: 1 }, { a: [WALL, TOP], b: [HALF, TOP], v: [V[1], V[2]], out: 0, rail: 1 }, { a: [HALF, TOP], b: [HALF, 0], v: [V[2], V[3]], out: -1, rail: 1 },
    { a: [HALF, 0], b: [-HALF, 0], v: [V[3], V[4]], out: 0 },
    { a: [-HALF, 0], b: [-HALF, TOP], v: [V[4], V[5]], out: 1, rail: -1 }, { a: [-HALF, TOP], b: [-WALL, TOP], v: [V[5], V[6]], out: 0, rail: -1 }, { a: [-WALL, TOP], b: [-WALL, -C.FLOOR_T], v: [V[6], V[7]], out: -1, rail: -1 }];
  // the track is the lane's picture again, narrower and with the upper part of its walls only
  const q = TRACK, low = 1 - (q.top + 0.002) / tall, wall = [1, -1].flatMap((s) => {
    const j = s > 0 ? 0 : 6, f = (x) => (s > 0 ? x : 1 - x), k = s > 0 ? 2 : 4;
    return [{ a: [s * q.wall, -0.002], b: [s * q.wall, q.top], v: [row(j, f(low)), row(j, f(1))], out: s, rail: s }, { a: [s * q.wall, q.top], b: [s * q.half, q.top], v: s > 0 ? [V[1], V[2]] : [V[6], V[5]], out: 0, rail: s },
      { a: [s * q.half, q.top], b: [s * q.half, 0], v: [row(k, s > 0 ? 0 : 1), row(k, s > 0 ? q.top / TOP : 1 - q.top / TOP)], out: -s, rail: s }];
  });
  const NARROW = wall.concat({ a: [q.half, 0], b: [-q.half, 0], v: [row(3, 0.5 - q.half / C.LANE_W), row(3, 0.5 + q.half / C.LANE_W)], out: 0 });
  // W.line: which of a path's points can be left out, because it runs straight there (to 0.2 mm; inLine(); the fork only): pieces that meet there are drawn as one
  const inLine = (P) => { let from = 0; const line = P.map((p, i) => { if (!i || i === P.length - 1) return false; const a = P[from], d = P[i + 1].map((v, j) => v - a[j]), l = Math.hypot(...d), ok = P.slice(from + 1, i + 1).every((q) => { const u = q.map((v, j) => v - a[j]), t = (u[0] * d[0] + u[1] * d[1] + u[2] * d[2]) / l; return Math.hypot(...u) ** 2 - t * t < 4e-8; }); if (!ok) from = i; return ok; }); const off = P.map((p, i) => { if (!i || i === P.length - 1 || line[i]) return 0; const [a, b] = [P[i - 1], P[i + 1]], t = Math.atan2(b[1] - p[1], b[0] - p[0]) - Math.atan2(p[1] - a[1], p[0] - a[0]); return (Math.abs(Math.tan(Math.atan2(Math.sin(t), Math.cos(t)) / 2)) * WALL * Math.abs(b[2] - a[2])) / Math.hypot(b[0] - a[0], b[1] - a[1]); });
    return line.map((ok, i) => ok && off[i - 1] < 0.0012 && off[i + 1] < 0.0012); };      // (on a steep slope the pieces next to a sharp bend stay on their own: their corners are a little off, and one long piece would be off all along)
  const run = (W, i, has) => { if (!W.line) return i + 1; if (W.line[i] && has(i - 1)) return 0; let j = i + 1; while (W.line[j] && has(j)) j++; return j; };      // -> the point where the piece that starts at i ends (0: it is part of the one before)
  // (a leaning road's floor, cut lengthwise where the physics' one is)
  const cutUp = (W, i, s) => { if (s.rail || s.out !== 0) return [s]; const Y = K.stripsOf(W.P, W.m, W.lean, i), v = (y) => lerp(s.v[0], s.v[1], (s.a[0] - y) / (s.a[0] - s.b[0])); return Y.slice(1).map((y, j) => ({ ...s, a: [y, 0], b: [Y[j], 0], v: [v(y), v(Y[j])] })); };
  function strips(o, W, parts, has, lowest) {
    for (let i = 0; i < W.P.length - 1; i++) {
      const n = W.n[i];
      const w = W.lean ? (W.lean[i] + W.lean[i + 1]) / 2 : 0;
      for (const s of W.lean ? parts.flatMap((s) => cutUp(W, i, s)) : parts) {
        if (!has(i, s.rail || 0)) continue;
        const end = run(W, i, (j) => has(j, s.rail || 0)), d = [W.cum[i], W.cum[end]]; if (!end) continue;
        const floor = !s.rail && s.out === 0, z = floor ? lowest : 0, P = [W.at(d[0], s.a[0], s.a[1], z), W.at(d[0], s.b[0], s.b[1], z), W.at(d[1], s.b[0], s.b[1], z), W.at(d[1], s.a[0], s.a[1], z)];
        const u = d.map((x) => x / KIT.lane.len), g = (W.P[end][2] - W.P[i][2]) / (d[1] - d[0]);
        quad(o, P, s.out ? [n[0] * s.out, n[1] * s.out, 0] : [-g * n[1] - w * n[0], g * n[0] - w * n[1], 1], [[u[0], s.v[0]], [u[0], s.v[1]], [u[1], s.v[1]], [u[1], s.v[0]]], 1);
      }
    }
  }

  // ---- a piece's outline from above: how far a place is from it (metres, in the piece's own frame), or how deep under it (less than 0)
  const outlines = new Map(), outline = (g) => { if (!outlines.has(g)) outlines.set(g, outlineOf(g)); return outlines.get(g); };
  function outlineOf(g) {
    const edge = [], over = (i, j) => j >= 0 && j < g.rows.length && g.rows[j][i] === '#';
    g.rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (over(i, j) && !(over(i - 1, j) && over(i + 1, j) && over(i, j - 1) && over(i, j + 1))) edge.push([g.at[0] + (i + 0.5) * g.cell, g.at[1] + (j + 0.5) * g.cell]); });
    return (x, y) => { const i = Math.floor((x - g.at[0]) / g.cell), j = Math.floor((y - g.at[1]) / g.cell); let d = 81; for (const e of edge) d = Math.min(d, (x - e[0]) ** 2 + (y - e[1]) ** 2); d = Math.sqrt(d); return over(i, j) ? -d : Math.max(0, d - g.cell * 0.7); };
  }
  // the turn of a piece, exact for the two ways most of them lie; a place in its frame -> the table's, and back
  const pose = (q) => (q.yaw === 0 ? [1, 0] : q.yaw === Math.PI ? [-1, 0] : [Math.cos(q.yaw), Math.sin(q.yaw)]);
  const outOf = (q, x, y) => { const [c, s] = pose(q); if (q.flip) x = -x; return [q.x + q.s * (c * x - s * y), q.y + q.s * (s * x + c * y)]; }, into = (q, x, y) => { const [c, s] = pose(q), u = x - q.x, v = y - q.y; return [((c * u + s * v) / q.s) * (q.flip ? -1 : 1), (c * v - s * u) / q.s]; };

  // ---- floors that meet (the fork: roads, ramps and plazas on one level): each is a flat piece with straight edges, its corners [x, y, z, u, v] with their places in the picture.
  // Whoever comes first keeps its place, the others are cut off at its edge, so no two lie on top of each other
  const area = (P) => P.reduce((a, p, i) => { const q = P[(i + 1) % P.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
  const cut = (P, a, b) => part(P, (p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]));      // (what lies to the left of the line from a to b)
  function part(P, f) {                                                       // (where f, which changes evenly over it, is not less than 0)
    const s = P.map(f), out = [];
    P.forEach((p, i) => { const j = (i + 1) % P.length; if (s[i] >= 0) out.push(p); if (s[i] * s[j] < 0) out.push(p.map((v, m) => lerp(v, P[j][m], s[i] / (s[i] - s[j])))); });
    return out;
  }
  const inside = (P, B) => B.reduce((r, b, i) => (r.length ? cut(r, b, B[(i + 1) % B.length]) : r), P), big = (P) => P.length > 2 && area(P) > 1e-8;
  function without(P, B) { if (!big(inside(P, B))) return [P]; const out = []; let rest = P; B.forEach((b, i) => { if (rest.length < 3) return; const e = B[(i + 1) % B.length], o = cut(rest, e, b); if (big(o)) out.push(o); rest = cut(rest, b, e); }); return out; }
  const ROUND = { r: 0.075, n: 32, size: 0.157 };                             // the round of runes in a plaza's floor (models/build.py `round`): a flat piece with so many corners, for a plaza this wide
  const roundOf = (pz) => Math.min(pz.size[0], pz.size[1]) / ROUND.size;
  // every floor of a course with a start ramp: `roads`: [{ W, has(i): is there a floor }] -> drawn into o, with their edges where one sees them, and from below where they are high
  function pave(o, c, roads) {
    const open = (MP.mapById(c.map).arches || []).map((a) => a.map((v) => (v * (c.table.hx - C.MARGIN)) / 95)), seen = (P) => { const X = P.map((p) => Math.abs(p[0])), lo = Math.min(...X) - 0.03, hi = Math.max(...X) + 0.03; return open.some((a) => hi > a[0] && lo < a[1]); };      // (only under an arch does one see a floor from below)
    const all = [], add = (P, hole) => { if (area(P) < 0) P = P.slice().reverse(); const X = P.map((p) => p[0]), Y = P.map((p) => p[1]); all.push({ P, hole, z: P.reduce((a, p) => a + p[2], 0) / P.length, lo: [Math.min(...X), Math.min(...Y)], hi: [Math.max(...X), Math.max(...Y)] }); };
    const wide = C.LANE_W, len = KIT.lane.len, meet = (a, b, e = 0) => a !== b && Math.abs(a.z - b.z) < 0.02 && a.lo[0] < b.hi[0] + e && b.lo[0] < a.hi[0] + e && a.lo[1] < b.hi[1] + e && b.lo[1] < a.hi[1] + e;
    for (const pz of c.plazas) add([...Array(ROUND.n).keys()].map((i) => { const a = (2 * Math.PI * i) / ROUND.n, r = ROUND.r * roundOf(pz); return [pz.u + r * Math.cos(a), pz.v + r * Math.sin(a), pz.z, 0, 0]; }), true);
    // (the rising corners of the fork's plaza, course.js: their faces, and how high one is at a place)
    const banks = c.fixtures.filter((f) => f.bank).map(({ bank: B }) => { const [a, b, e] = [B[0], B[1], B.slice(2).reduce((x, y) => (Math.abs(area([B[0], B[1], y])) > Math.abs(area([B[0], B[1], x])) ? y : x))], u = b.map((v, i) => v - a[i]), w = e.map((v, i) => v - a[i]), d = u[0] * w[1] - u[1] * w[0], g = [(u[2] * w[1] - w[2] * u[1]) / d, (w[2] * u[0] - u[2] * w[0]) / d]; return { B, z: (p) => a[2] + g[0] * (p[0] - a[0]) + g[1] * (p[1] - a[1]) }; });
    const split = (P, keep) => banks.reduce((ps, k) => ps.flatMap((p) => { const q = inside(p, k.B); return big(q) ? without(p, k.B).concat(keep(q, k)) : [p]; }), [P]);
    // the ramps: slabs as wide as a lane, along the short road
    for (const f of c.fixtures) if (f.top) {
      const l = c.lanes[f.side].main, a = l[0], b = l[1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], n = [-d[1], d[0]], Y = f.top.map((p) => (p[0] - a[0]) * n[0] + (p[1] - a[1]) * n[1]);
      for (let m = Math.floor(Math.min(...Y) / wide + 0.5); m * wide - HALF < Math.max(...Y) - 1e-6; m++) {
        const at = (y, x) => [a[0] + n[0] * y + d[0] * x, a[1] + n[1] * y + d[1] * x], low = m * wide - HALF; let P = f.top.map((p) => p.concat(0, 0)); if (area(P) < 0) P.reverse();
        P = cut(P, at(low, 0), at(low, 1)); if (P.length > 2) P = cut(P, at(low + wide, 1), at(low + wide, 0)); if (!big(P)) continue;
        P = P.map((p) => { const x = p[0] - a[0], y = p[1] - a[1]; return [p[0], p[1], p[2], (x * d[0] + y * d[1]) / len + m * 0.37, lerp(V[3], V[4], (low + wide - x * n[0] - y * n[1]) / wide)]; });
        for (const p of split(P, (q, k) => [part(q, (p) => p[2] - k.z(p))])) if (big(p)) add(p);      // (where a corner beside it is higher, that is what one sees)
      }
    }
    const pieces = roads.flatMap(({ W, has }) => W.P.slice(1).flatMap((_, i) => { if (!has(i)) return []; const e = [W.cum[i], W.cum[i + 1]]; return [[[e[0], HALF], [e[0], -HALF], [e[1], -HALF], [e[1], HALF]].map(([s, y]) => { const p = W.at(s, y, 0); return [p[0], p[1], Math.max(p[2], LIFT), s / len, y > 0 ? V[3] : V[4]]; })]; }));
    if (c.ramp) c.lanes.forEach(({ main: [a, b] }, k) => {                   // (a start on a slant has a corner before the ramp's own edge)
      const f = k ? -1 : 1, W = way([a, b]), R = c.ramp, x = R.u0 * f, edge = [[x, -f], [x, f]], P = [[0, HALF], [0, -HALF], [Math.min(0.08, W.len), -HALF], [Math.min(0.08, W.len), HALF]].map(([d, y]) => { const p = W.at(d, y, 0); return [p[0], p[1], 0, d / len, y > 0 ? V[3] : V[4]]; }), Q = cut(area(P) < 0 ? P.reverse() : P, ...edge);
      if (big(Q)) add(Q.map((p) => [p[0], p[1], R.z0 + ((R.at(R.u0 + 0.02) - R.z0) * (p[0] - x) * f) / 0.02, p[3], p[4]]));
    });
    const flat = (P) => c.plazas.some((pz) => P.every((p) => Math.abs(p[2] - pz.z) < 1e-5));
    // (nothing goes on past a gate)
    const ends = c.lanes.map((l) => { const [b, e] = l.main.slice(-2), d = [e[0] - b[0], e[1] - b[1]]; return [e, [e[0] - d[1], e[1] + d[0]]]; }), upTo = (P) => ends.reduce((q, [a, b]) => (q.length > 2 && Math.hypot(q[0][0] - a[0], q[0][1] - a[1]) < 0.15 ? cut(q, a, b) : q), area(P) < 0 ? P.slice().reverse() : P);
    for (const p of pieces) { const P = upTo(p); if (!flat(p) && big(P)) add(P); }                             // (the roads that go down from a plaza take their place in it)
    // the plazas: rings of slabs round the round
    for (const pz of c.plazas) {
      const [hx, hy] = pz.size.map((v) => v / 2), rect = [[-hx, -hy], [hx, -hy], [hx, hy], [-hx, hy]].map(([x, y]) => [pz.u + x, pz.v + y]);
      for (let r = ROUND.r * roundOf(pz) * Math.cos(Math.PI / ROUND.n), j = 0, from = r; r < Math.hypot(hx, hy); r += wide, j++) {
        const n = Math.max(12, Math.round((2 * Math.PI * (r + wide)) / 0.08)), a = (i) => (2 * Math.PI * i) / n, at = (q, i) => [pz.u + q * Math.cos(a(i)), pz.v + q * Math.sin(a(i)), pz.z, (a(i) * (r + wide / 2)) / len + j * 0.41, q === from ? V[3] : V[4]];
        for (let i = 0; i < n; i++) { const P = inside([at(from, i), at(r + wide, i), at(r + wide, i + 1), at(from, i + 1)], rect); if (big(P)) for (const p of split(P, (q, k) => [q.map((v) => [v[0], v[1], k.z(v), v[3], v[4]])])) if (big(p)) add(p); }
        from = (r + wide) * Math.cos(Math.PI / n);                            // (the next ring begins under this one's straight edges: no slit between two rings)
      }
    }
    for (const P of pieces) if (flat(P)) add(P);
    const rails = c.fixtures.filter((f) => f.kind === 'rail' || f.kind === 'rim').map((f) => { const a = 2 * Math.atan2(f.q[2], f.q[3]); return { p: f.p, c: Math.cos(a), s: Math.sin(a), h: f.size }; });
    const holds = (b, x, y) => x >= b.lo[0] && x <= b.hi[0] && y >= b.lo[1] && y <= b.hi[1] && b.P.every((p, i) => { const e = b.P[(i + 1) % b.P.length]; return (e[0] - p[0]) * (y - p[1]) - (e[1] - p[1]) * (x - p[0]) >= 0; });
    all.forEach((a, m) => {
      const by = all.filter((b) => meet(a, b, 0.003)), first = all.slice(0, m).filter((b) => meet(a, b)); if (a.hole) return;
      const w = a.P, n3 = [0, 1, 2].map((m) => w.reduce((v, p, i) => { const e = w[(i + 1) % w.length], u = (m + 1) % 3, t = (m + 2) % 3; return v + (p[u] - e[u]) * (p[t] + e[t]); }, 0)), ln = Math.hypot(...n3); n3.forEach((v, m) => { n3[m] = v / ln; });      // (its first corners may lie in one line)
      for (const P of first.reduce((ps, b) => ps.flatMap((p) => without(p, b.P)), [w])) {
        const p3 = P.map((p) => p.slice(0, 3)), t = P.map((p) => p.slice(3)); quad(o, p3, n3, t, 1);
        if (a.z > 0.035 && seen(P)) quad(o, p3.map(([x, y, z]) => [x, y, z - C.FLOOR_T]), [0, 0, -1], t, 0.5);
      }
      w.forEach((p, i) => {                                                   // (an edge with nothing beside it and no wall on it)
        const e = w[(i + 1) % w.length], l = Math.hypot(e[0] - p[0], e[1] - p[1]); if (l < 0.002) return;
        const n = [(e[1] - p[1]) / l, (p[0] - e[0]) / l], x = (p[0] + e[0]) / 2 + n[0] * 0.002, y = (p[1] + e[1]) / 2 + n[1] * 0.002, z = (p[2] + e[2]) / 2; if (z < 0.003) return;
        if (by.some((b) => holds(b, x, y)) || rails.some((f) => { const u = x - f.p[0], v = y - f.p[1]; return Math.abs(u * f.c + v * f.s) < f.h[0] / 2 + 0.003 && Math.abs(v * f.c - u * f.s) < f.h[1] / 2 + 0.003 && Math.abs(f.p[2] - z) < 0.03; })) return;
        const low = (q) => [q[0], q[1], Math.max(0, q[2] - C.FLOOR_T)]; quad(o, [low(p), low(e), e.slice(0, 3), p.slice(0, 3)], [n[0], n[1], 0], [[0, V[0]], [l / len, V[0]], [l / len, row(0, 0.28)], [0, row(0, 0.28)]], 0.85);
      });
    });
  }
  // a plaza's rim: plain wall, no side's colour
  const RIM = LANE.slice(0, 3).map((q) => Object.assign({}, q, { a: [q.a[0] - HALF - C.RAIL_T / 2, q.a[1]], b: [q.b[0] - HALF - C.RAIL_T / 2, q.b[1] || (q.out < 0 ? -C.FLOOR_T : q.b[1])] })).map((q) => Object.assign(q, { v: q.out < 0 ? [q.v[0], row(2, 1)] : q.v }));
  // the end of a wall, d along its road, between two distances from the road's middle; s: which way it looks
  const wallEnd = (o, W, d, y0, y1, s) => { const [p, q] = [W.at(d, 0, 0), W.at(d + 0.001 * s, 0, 0)], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; let n = [(q[0] - p[0]) / l, (q[1] - p[1]) / l, 0]; if (!n[0] && !n[1]) { const r = W.at(d - 0.001 * s, 0, 0), m = Math.hypot(p[0] - r[0], p[1] - r[1]); n = [(p[0] - r[0]) / m, (p[1] - r[1]) / m, 0]; } quad(o, [W.at(d, y0, -C.FLOOR_T), W.at(d, y1, -C.FLOOR_T), W.at(d, y1, TOP), W.at(d, y0, TOP)], n, [[0, V[0]], [0.011, V[0]], [0.011, V[1]], [0, V[1]]], 0.85); };
  const under = (o, W, d0, d1, y0, y1) => quad(o, [W.at(d0, y0, -C.FLOOR_T), W.at(d1, y0, -C.FLOOR_T), W.at(d1, y1, -C.FLOOR_T), W.at(d0, y1, -C.FLOOR_T)], [0, 0, -1], [[d0 / KIT.lane.len, V[1]], [d1 / KIT.lane.len, V[1]], [d1 / KIT.lane.len, V[2]], [d0 / KIT.lane.len, V[2]]], 0.5);

  const RUNES = [[[[0, 3, 0, 19], [0, 19, 5, 13]], [[-3, 3, -3, 19], [-3, 11, 4, 19], [-3, 11, 4, 3]], [[0, 3, 0, 19], [-4.5, 14, 4.5, 8]], [[-4, 3, 0, 19], [0, 19, 4, 3]]],
    [[[-4, 3, -4, 19], [4, 3, 4, 19], [-4, 14, 4, 8]], [[0, 3, 0, 19], [-4.5, 19, 0, 12], [4.5, 19, 0, 12]], [[-3.5, 19, 3.5, 11], [3.5, 11, -3.5, 3]], [[-4, 3, 4, 19], [-4, 19, 4, 3]]]];      // (mm along the wall and up it; each side its own)

  // a line of light along a wall
  function edgeLine(glow, k, W, y, h, w, has = () => true) { for (let i = 0; i < W.P.length - 1; i++) { const end = has(i) && run(W, i, has); if (!end) continue; const a = W.cum[i], b = W.cum[end]; quad(glow[k], [W.at(a, y - w, h), W.at(b, y - w, h), W.at(b, y + w, h), W.at(a, y + w, h)], [0, 0, 1], null, 1); } }
  // a lane with square corners (the spiral): its floor, the outside of a corner as a fan from the corners' slanting stones, and its inner walls with those stones (course.js squareWalls)
  function squareInside(stone, glow, k, W, sq) {
    const s = sq.s, P = W.P, len = KIT.lane.len, v = s > 0 ? [V[3], V[4]] : [V[4], V[3]], far = (i, p) => (p[0] - P[i][0]) * W.n[i][1] - (p[1] - P[i][1]) * W.n[i][0];
    const face = (Q, t) => { const u = [0, 1, 2].map((j) => Q[1][j] - Q[0][j]), w = [0, 1, 2].map((j) => Q[2][j] - Q[0][j]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n) * Math.sign(n[2]); quad(stone, Q, n.map((x) => x / l), t, 1); };
    const ends = sq.posts.map((q) => q.foot), node = (m) => W.at(W.cum[m], -s * HALF, 0, LIFT), high = (i, t) => Math.max(LIFT, lerp(P[i][2], P[i + 1][2], t / far(i, P[i + 1])));
    sq.seg.forEach((i, j) => {
      const inner = (p, d) => { if (!p) return [W.at(d, s * HALF, 0, LIFT), d]; const t = far(i, p); return [[...p, high(i, t)], W.cum[i] + t]; }, [a, da] = inner(j && ends[j - 1][1], W.cum[i]), [b, db] = inner(ends[j] && ends[j][0], W.cum[i + 1]);
      face([a, node(i), node(i + 1), b], [[da / len, v[0]], [W.cum[i] / len, v[1]], [W.cum[i + 1] / len, v[1]], [db / len, v[0]]]);
      if (!ends[j]) return;                                                   // (the corner: from the slanting stone's foot to the outside)
      const e = sq.seg[j + 1], t = far(e, ends[j][1]), c = [...ends[j][1], high(e, t)], at = (m) => b.map((x, y) => lerp(x, c[y], (m - i - 1) / (e - i - 1))), u = (m) => [lerp(db, W.cum[e] + t, (m - i - 1) / (e - i - 1)) / len, v[0]];
      for (let m = i + 1; m < e; m++) face([node(m), node(m + 1), at(m + 1), at(m)], [[W.cum[m] / len, v[1]], [W.cum[m + 1] / len, v[1]], u(m + 1), u(m)]);
    });
    const mid = s * (HALF + C.RAIL_T / 2), parts = LANE.filter((q) => q.rail === s).map((q) => ({ ...q, a: [q.a[0] - mid, q.a[1]], b: [q.b[0] - mid, q.b[1]] }));
    const wall = (parts) => ({ a, b, cut }) => { const R = way([a, b]); strips(stone, R, parts, () => true, LIFT); edgeLine(glow, k, R, 0, TOP + 0.0003, 0.0018); if (cut) for (const [d, w] of [[0, -1], [R.len, 1]]) wallEnd(stone, R, d, -C.RAIL_T / 2, C.RAIL_T / 2, w); };
    (sq.inner || sq.runs).forEach(wall(parts)); if (sq.outer) sq.outer.forEach(wall(LANE.filter((q) => q.rail === -s).map((q) => ({ ...q, a: [q.a[0] + mid, q.a[1]], b: [q.b[0] + mid, q.b[1]] }))));      // (a hollow tree's limb goes through them: log.js)
    for (const { foot: F, z0, z1 } of sq.posts) {
      const at = (i, f) => [0, 1].map((x) => lerp(F[[0, 1][i]][x], F[[3, 2][i]][x], f)), l0 = at(0, 0.32), l1 = at(1, 0.32), r0 = at(0, 0.68), r1 = at(1, 0.68), wide = Math.hypot(F[0][0] - F[1][0], F[0][1] - F[1][1]);
      F.forEach((p, i) => { const e = F[(i + 1) % 4], l = Math.hypot(e[0] - p[0], e[1] - p[1]), m = [0, 1].map((x) => (p[x] + e[x]) / 2 - (F[0][x] + F[2][x]) / 2), n = [(e[1] - p[1]) / l, (p[0] - e[0]) / l], o = n[0] * m[0] + n[1] * m[1] < 0 ? -1 : 1; quad(stone, [[...p, z0], [...e, z0], [...e, z1], [...p, z1]], [n[0] * o, n[1] * o, 0], [[0, V[0]], [l * 1.1, V[0]], [l * 1.1, V[1]], [0, V[1]]], 0.95); });
      quad(stone, F.map((p) => [...p, z1]), [0, 0, 1], [[0, V[1]], [wide * 1.1, V[1]], [wide * 1.1, V[2]], [0, V[2]]], 1);
      quad(glow[k], [[...l0, z1 + 0.0003], [...l1, z1 + 0.0003], [...r1, z1 + 0.0003], [...r0, z1 + 0.0003]], [0, 0, 1], null, 1);
    }
  }
  // ---- a crumbling bridge, d0 to d1 along W: its four stones (course.js BREAK), each a loose piece that looks like the road as long as none has rolled over it; the keystone is lighter
  function bridgePieces(c, W, d0, d1, k) {
    const len = KIT.lane.len, a = W.at(d0, 0, 0), b = W.at(d1, 0, 0), l0 = Math.hypot(b[0] - a[0], b[1] - a[1]), slope = (b[2] - a[2]) / l0, mm = [(b[0] - a[0]) / l0, (b[1] - a[1]) / l0], up = [-slope * mm[0], -slope * mm[1], 1], D = (u) => lerp(d0, d1, u), low = -C.FLOOR_T;
    const out = K.BREAK.map((S, n) => {
      const o = list(), glow = list(), light = n === K.KEY ? 1.2 : 1, face = (P, nn, uv, shade) => quad(o, P.map(([u, y, h]) => W.at(D(u), y, h)), nn, uv, shade * light);
      const side = (P, y, l) => face(P, [mm[0] * y[0] - mm[1] * y[1], mm[1] * y[0] + mm[0] * y[1], 0], [[0, V[0]], [l / len, V[0]], [l / len, row(0, 0.28)], [0, row(0, 0.28)]], 0.7);      // (a broken face: y its way, along and to the left)
      for (const [[v0, a0, b0], [v1, a1, b1]] of K.breakBands(S)) {
        const P = [[a0, v0], [b0, v0], [b1, v1], [a1, v1]].map(([u, v]) => [u, v * HALF]), uv = P.map(([u, y]) => [D(u) / len, lerp(V[3], V[4], (HALF - y) / C.LANE_W)]);
        face(P.map((p) => [...p, 0]), up, uv, 1); face(P.map((p) => [...p, low]), [0, 0, -1], uv, 0.5);
      }
      const turn = Math.sign(S.reduce((v, p, i) => { const q = S[(i + 1) % S.length]; return v + p[0] * q[1] - q[0] * p[1]; }, 0));
      S.forEach((p, i) => {
        const q = S[(i + 1) % S.length]; if (Math.abs(p[1]) > 1 || Math.abs(q[1]) > 1) return;
        const [u0, y0, u1, y1] = [p[0], p[1] * HALF, q[0], q[1] * HALF], x = (u1 - u0) * (d1 - d0), l = Math.hypot(x, y1 - y0); side([[u0, y0, low], [u1, y1, low], [u1, y1, 0], [u0, y0, 0]], [(turn * (y1 - y0)) / l, (-turn * x) / l], l);
      });
      for (const { s, foot, top } of K.breakWalls(S)) {
        const at = (e, h) => lerp(foot[e], top[e], (h - low) / tall), y = [s * HALF, s * WALL], mid = (at(0, TOP / 2) + at(1, TOP / 2)) / 2, nn = W.n[W.cum.findIndex((x) => x > D(mid)) - 1];
        for (const f of LANE) if (f.rail === s) { const P = [[0, f.a], [0, f.b], [1, f.b], [1, f.a]].map(([e, [w, h]]) => [at(e, h), w, h]); face(P, f.out ? [nn[0] * f.out, nn[1] * f.out, 0] : up, P.map(([u], i) => [D(u) / len, f.v[i === 1 || i === 2 ? 1 : 0]]), 1); }
        for (const e of [0, 1]) face([[at(e, low), y[0], low], [at(e, low), y[1], low], [at(e, TOP), y[1], TOP], [at(e, TOP), y[0], TOP]], [mm[0] * (e ? 1 : -1), mm[1] * (e ? 1 : -1), 0], [[0, V[0]], [0.011, V[0]], [0.011, V[1]], [0, V[1]]], 0.85);
        face([[at(0, low), y[0], low], [at(1, low), y[0], low], [at(1, low), y[1], low], [at(0, low), y[1], low]], [0, 0, -1], [[0, V[1]], [0.1, V[1]], [0.1, V[2]], [0, V[2]]], 0.5);
        edgeStrip(glow, W, D(top[0]), D(top[1]), s * (HALF + C.RAIL_T / 2)); if (n === K.KEY) rune(glow, W, k, D(mid), s, nn, 1);
      }
      return { stone: o, glow, c: K.bridgeStone(c, k, n).p };
    });
    out.home = K.BREAK.map((_, n) => K.bridgeStone(c, k, n)); return out;
  }
  // ---- what the traps' shapes are made with (traps/): places in the road's own frame (a along it, b to the left, h up), rounds, and the bare stone of the lane's picture
  const TURN_ = 2 * Math.PI, UP = [0, 0, 1], round = (at, r, h, n = 12) => [...Array(n).keys()].map((i) => at(r * Math.cos((TURN_ * i) / n), r * Math.sin((TURN_ * i) / n), h));
  const pic = (x, y) => [0.0454 + x, lerp(V[3], V[4], 0.527 + y)];              // (a part of the picture with no joint in it: x within 0.014, y within 0.09)
  const band = (o, at, r0, r1, h, has = () => true) => { const a = round(at, r0, h), b = round(at, r1, h); a.forEach((p, i) => { const j = (i + 1) % a.length; if (has(i)) quad(o, [p, a[j], b[j], b[i]], UP, null, 1); }); };
  // a round stone, from `low` to `proud`
  function flagstone({ at, turn }, r, low, proud) {
    const stone = list(), out = round(at, r, low), rim = round(at, r - 0.0015, proud), pics = (r) => round((a, b) => pic(0.5 * a, 3.2 * b), r, 0), po = pics(r), pr = pics(r - 0.0015); quad(stone, rim, UP, pr, 1.25); quad(stone, out, [0, 0, -1], po, 0.6);
    out.forEach((p, i) => { const j = (i + 1) % out.length, a = (TURN_ * (i + 0.5)) / out.length; quad(stone, [p, out[j], rim[j], rim[i]], turn(Math.cos(a), Math.sin(a)), [po[i], po[j], pr[j], pr[i]], 0.75); });
    return stone;
  }
  // how far the road's floor is above p (common frame; below: negative), 0 where there is none within 1 cm
  function floorAt(c, p) {
    let up = null;
    for (const o of c.fixtures) {
      if (o.kind !== 'floor') continue; const n = Q.rotate(o.q, [0, 0, 1]), t = o.p.map((v, i) => v + (n[i] * o.size[2]) / 2), h = t[2] - ((p[0] - t[0]) * n[0] + (p[1] - t[1]) * n[1]) / n[2] - p[2]; if (Math.abs(h) > 0.01 || (up !== null && h <= up)) continue;
      const q = Q.rotate(Q.conj(o.q), [p[0] - o.p[0], p[1] - o.p[1], p[2] + h - o.p[2]]); if (Math.abs(q[0]) <= o.size[0] / 2 + 1e-4 && Math.abs(q[1]) <= o.size[1] / 2 + 1e-4) up = h;
    }
    return up || 0;
  }
  // the frame at a place on a road (course.js spotOn)
  // (where the road leans sideways, as on the fork's join, it leans with it: measured on the slabs the boulders roll on, 1.5 cm to both sides)
  function onSpot(c, s) {
    const [u, v, z0] = K.fromCommon(c, s.p), e = K.fromCommon(c, [s.p[0] + s.dir[0], s.p[1] + s.dir[1], s.p[2]]), d = [e[0] - u, e[1] - v];
    if (c.climb.length) {                                                       // (a road that leans or bends up and down: each point of it lies on the road itself)
      const k = K.locate(c, 0, s.p).d < K.locate(c, 1, s.p).d ? 0 : 1, high = (x, y) => K.locate(c, k, K.toCommon(c, [x, y, z0])).z - c.table.z;
      return { at: (a, b, h) => { const x = u + d[0] * a - d[1] * b, y = v + d[1] * a + d[0] * b; return [x, y, high(x, y) + h]; }, turn: (a, b) => [d[0] * a - d[1] * b, d[1] * a + d[0] * b, 0] };
    }
    const [l, r] = [0.015, -0.015].map((b) => floorAt(c, [s.p[0] - s.dir[1] * b, s.p[1] + s.dir[0] * b, s.p[2]])), lean = (l - r) / 0.03, z = z0 + (l + r) / 2;
    return { at: (a, b, h) => [u + d[0] * a - d[1] * b, v + d[1] * a + d[0] * b, z + s.grade * a + lean * b + h], turn: (a, b) => [d[0] * a - d[1] * b, d[1] * a + d[0] * b, 0] };
  }
  const join = (o, x) => { const n = o.p.length / 3; for (const k of ['p', 'n', 't', 'c']) for (const v of x[k]) o[k].push(v); for (const i of x.i) o.i.push(n + i); return o; };
  const tools = { list, quad, join, round, band, flagstone, pic, on: onSpot, flat: { at: (a, b, h) => [a, b, h], turn: (a, b) => [a, b, 0] }, lerp, clamp, KIT, WALL, HALF, TOP };
  // a broken ring of light where a trap may be set, for the side that may
  const rings = (c) => c.traps.flatMap((places, lane) => places.map((x, i) => { const glow = list(); band(glow, onSpot(c, x).at, C.TRAP.r - 0.0014, C.TRAP.r, 0.0008, (n) => n % 3 < 2); return { lane, i, side: 1 - lane, glow }; }));
  const edgeStrip = (g, W, a, b, y, h = TOP + 0.0003, w = 0.0018) => quad(g, [W.at(a, y - w, h), W.at(b, y - w, h), W.at(b, y + w, h), W.at(a, y + w, h)], [0, 0, 1], null, 1);
  const rune = (g, W, k, d, s, nn, which) => { for (const [x0, z0, x1, z1] of RUNES[k][which]) { const L = Math.hypot(x1 - x0, z1 - z0), a = -(z1 - z0) / L, b = (x1 - x0) / L; quad(g, [[x0 + a, z0 + b], [x1 + a, z1 + b], [x1 - a, z1 - b], [x0 - a, z0 - b]].map(([x, z]) => W.at(d + (x * s) / 1000, s * (WALL + 0.0003), z / 1000)), [nn[0] * s, nn[1] * s, 0], null, 0.9); } };
  function bridgePose(B, j, n, lies) {
    const s = B[j], r = (i) => chance(j, i, 90) - 0.5, f = { p: [s.c[0] + 0.0012 * n * r(1), s.c[1] + 0.0012 * n * r(2), s.c[2] - 0.0009 * n], q: Q.normalize(K.mul(Q.fromAxisAngle([1, 0, 0], 0.012 * n * r(3)), Q.fromAxisAngle([0, 1, 0], 0.012 * n * r(4)))), s: 1 - 0.014 * n };
    if (!lies) return f;
    const h = B.home[j], turn = Q.normalize(K.mul(lies.q, Q.conj(h.q)));
    return { p: Q.rotate(turn, f.p.map((v, i) => v - h.p[i])).map((v, i) => v + lies.p[i]), q: Q.normalize(K.mul(turn, f.q)), s: f.s };
  }
  const bridgePoint = (s, f, p) => Q.rotate(f.q, p.map((v, j) => (v - s.c[j]) * f.s)).map((v, j) => v + f.p[j]);
  // a course's lanes, with the rails fitCourse() gave them, and each side's line and runes -> the two paths (`sides`: where a lane has a side route, those two)
  function laneStrips(c, stone, glow) {
    const near = (kind, k, x, y) => c.fixtures.some((f) => f.kind === kind && f.side === k && Math.hypot(f.p[0] - x, f.p[1] - y) < 0.004);      // (a box on a steep ramp leans a little off its path)
    const floors = [], bridges = [], route = (P, k, main) => {
      const W = way(P, main ? 0.005 : 0, main && c.lanes[k].lean), o = HALF + C.RAIL_T / 2;
      if (!main) { const at = W.at; W.at = (d, y, h, low = -9) => { const q = at(d, y, h), i = Math.max(0, W.cum.findIndex((x, j) => j && x >= d) - 1), l = K.sideLean(c, k, d, W.n[i]); return [q[0], q[1], Math.max(low, q[2] + l * y)]; }; }      // (it leans over into the main route's slope before the gate: course.js joinGate)
      const sq = c.square && c.square[k], mine = (c.ramp || sq) && new Set(c.fixtures.filter((f) => f.side === k && f.way === (main ? 'main' : 'side')).map((f) => `${f.i},${f.at || 0}`));
      const D = main && c.drops[k], B = main && c.bellies[k], all = { 0: true, 1: true, [-1]: true }, none = { 0: false, 1: false, [-1]: false };
      const has = mine ? P.slice(1).map((_, i) => ({ 0: mine.has(`${i},0`), 1: mine.has(`${i},1`), [-1]: mine.has(`${i},-1`) })) : P.slice(1).map((b, i) => { const a = P[i], n = W.n[i], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; return { 0: near('floor', k, m[0], m[1]), 1: near('rail', k, m[0] + n[0] * o, m[1] + n[1] * o), [-1]: near('rail', k, m[0] - n[0] * o, m[1] - n[1] * o) }; });
      if (D) has.forEach((_, i) => { if (i === D.i) has[i] = none; if (i >= B.i0 && i < B.i0 + Be.BELLY.N) has[i] = all; });      // (the belly's road has its boxes with the host: they move)
      if (c.ramp) W.line = inLine(W.P);
      if (W.lean) for (let i = 0; i < W.P.length - 1; i++) if (Math.abs(W.lean[i] + W.lean[i + 1]) > 0.2) quad(stone, [[i, WALL], [i + 1, WALL], [i + 1, -WALL], [i, -WALL]].map(([j, y]) => W.at(W.cum[j], y, -C.FLOOR_T)), [0, 0, -1], [[i, 3], [i + 1, 3], [i + 1, 4], [i, 4]].map(([j, r]) => [W.cum[j] / KIT.lane.len, V[r]]), 0.5);      // (one sees under its high side)
      if (main && c.bridge.length) {                                            // (its pieces are drawn on their own)
        const on_ = [...new Set(c.fixtures.filter((f) => f.bridge && f.side === k).map((f) => f.i))]; for (const i of on_) has[i] = { 0: false, 1: false, [-1]: false }; bridges[k] = bridgePieces(c, W, W.cum[Math.min(...on_)], W.cum[Math.max(...on_) + 1], k);
      }
      strips(stone, W, LANE, (i, r) => has[i][r] && (r || !(c.ramp || sq)), LIFT); if (sq) squareInside(stone, glow, k, W, sq);
      if (c.ramp) {                                                           // (its floors are laid all at once, below; its walls begin and end where they meet)
        floors.push({ W, has: (i) => (has[i] || {})[0] });
        has.forEach((h, i) => { for (const s of [1, -1]) if (h[s]) {
          const y = s > 0 ? [HALF, WALL] : [-WALL, -HALF]; if (!(has[i - 1] || {})[s]) wallEnd(stone, W, W.cum[i], ...y, -1); if (!(has[i + 1] || {})[s]) wallEnd(stone, W, W.cum[i + 1], ...y, 1);
          if (W.P[i][2] > 0.035) under(stone, W, W.cum[i], W.cum[i + 1], ...y);
        } });
      }
      const back = [W.P[0][0] - W.P[1][0], W.P[0][1] - W.P[1][1], 0], bl = Math.hypot(...back);     // the open end, at the start
      if (!c.ramp) for (const [y0, y1, h] of [[-WALL, -HALF, TOP], [-HALF, HALF, 0], [HALF, WALL, TOP]]) quad(stone, [W.at(0, y0, -C.FLOOR_T), W.at(0, y1, -C.FLOOR_T), W.at(0, y1, h), W.at(0, y0, h)], back.map((v) => v / bl), [[y0 * 1.1, V[0]], [y1 * 1.1, V[0]], [y1 * 1.1, row(0, (h + C.FLOOR_T) / tall)], [y0 * 1.1, row(0, (h + C.FLOOR_T) / tall)]], 0.8);
      // at a gap the road ends, floor and walls, and under each end a wall goes down to the lane below (course.js addDrop)
      has.forEach((h, i) => {
        const X = c.cross[k], a = W.cum[i], b = W.cum[i + 1], gap = !!c.jumps[k] && !h[0]; if (!gap && (c.jumps[k] || !X || a > (X.lip + X.land) / 2 || b < (X.lip + X.land) / 2)) return;      // (no gap: under the bridge)
        const low = -C.FLOOR_T, [x, y] = [-W.n[i][1], W.n[i][0]].map((v) => -v);
        if (gap) for (const [y0, y1] of [[-WALL, -HALF], [HALF, WALL]]) { wallEnd(stone, W, a, y0, y1, 1); wallEnd(stone, W, b, y0, y1, -1); }
        for (const f of c.fixtures) if (f.kind === 'rail' && f.side === k && f.drop) {
          const [X, Y, Z] = f.size.map((v) => v / 2), g = 2 * Math.atan2(f.q[2], f.q[3]), turn = ([p, q, r]) => [p * Math.cos(g) - q * Math.sin(g), p * Math.sin(g) + q * Math.cos(g), r], far = (p) => turn(p).map((v, j) => v + f.p[j]), top = Math.min(V[1], V[0] + ((V[1] - V[0]) * 2 * Z) / tall);      // (0.4 mm behind the face of the giant's arm)
          const face = (p, q, n, w) => quad(stone, [far([...p, -Z]), far([...q, -Z]), far([...q, Z]), far([...p, Z])], turn(n), [[0, V[0]], [w / KIT.lane.len, V[0]], [w / KIT.lane.len, top], [0, top]], 0.8);
          face([0.0004 - X, -Y], [0.0004 - X, Y], [-1, 0, 0], 2 * Y); face([X, -Y], [X, Y], [1, 0, 0], 2 * Y); for (const q of [-1, 1]) face([-X, q * Y], [X, q * Y], [0, q, 0], 2 * X);
          quad(stone, [[-X, -Y], [X, -Y], [X, Y], [-X, Y]].map(([p, q]) => far([p, q, -Z])), [0, 0, -1], [[0, V[1]], [0.01, V[1]], [0.01, V[2]], [0, V[2]]], 0.6);
        }
        if (gap) for (const [d, s] of [[a, 1], [b, -1]]) quad(stone, [W.at(d, -HALF, low), W.at(d, HALF, low), W.at(d, HALF, 0), W.at(d, -HALF, 0)], [x * -s, y * -s, 0], [[0, V[0]], [0.09, V[0]], [0.09, row(0, 0.3)], [0, row(0, 0.3)]], 0.8);
      });
      if (D) cliff(stone, glow[k], W, D);
      const n = Math.round(W.len / (KIT.lane.len / 30));
      for (const s of [1, -1]) {
        edgeLine(glow, k, W, s * (HALF + C.RAIL_T / 2), TOP + 0.0003, 0.0018, (i) => has[i][s]);
        for (let i = 1; i < n; i += 3) {
          const d = (W.len * (i + 0.5)) / n, seg = W.cum.findIndex((x) => x > d) - 1, nn = W.n[seg], floor = W.at(d, 0, 0)[2];
          if (!has[seg][s] || floor < 0.001) continue;
          rune(glow[k], W, k, d, s, nn, Math.floor(i / 3) % 4);
        }
      }
      return W;
    };
    const ways = c.lanes.map((l, k) => route(l.main, k, true)); if (!c.ramp) return ways;
    ways.bridges = bridges; ways.sides = c.lanes.map((l, k) => route(l.side, k, false));
    pave(stone, c, floors);
    for (const f of c.fixtures) if (f.kind === 'rim') {
      const a = 2 * Math.atan2(f.q[2], f.q[3]), u = [(Math.cos(a) * f.size[0]) / 2, (Math.sin(a) * f.size[0]) / 2], z = f.p[2] - (TOP - C.FLOOR_T) / 2, W = way([[f.p[0] - u[0], f.p[1] - u[1], z], [f.p[0] + u[0], f.p[1] + u[1], z]]), T_ = C.RAIL_T / 2;
      strips(stone, W, RIM, () => true, LIFT); wallEnd(stone, W, 0, -T_, T_, -1); wallEnd(stone, W, W.len, -T_, T_, 1); under(stone, W, 0, W.len, -T_, T_);
    }
    return ways;
  }

  // the big drop: the road's broken end over a wall of basalt, the road going on at its foot, and the tall stones round the landing with the light on their tops (belly.js dropBoxes)
  function cliff(stone, glow, W, D) {
    const a = W.cum[D.i], b = W.cum[D.i + 1], [p, q] = [W.at(b, 0, 0), W.at(b + 0.01, 0, 0)], l = Math.hypot(q[0] - p[0], q[1] - p[1]), u = [(q[0] - p[0]) / l, (q[1] - p[1]) / l, 0], back = u.map((v) => -v), len = KIT.lane.len, low = -C.FLOOR_T;
    for (const [d, n] of [[a, u], [b, back]]) for (const [y0, y1, h] of [[-WALL, -HALF, TOP], [-HALF, HALF, 0], [HALF, WALL, TOP]]) quad(stone, [W.at(d, y0, low), W.at(d, y1, low), W.at(d, y1, h), W.at(d, y0, h)], n, [[y0 * 1.1, V[0]], [y1 * 1.1, V[0]], [y1 * 1.1, h ? V[1] : row(0, 0.3)], [y0 * 1.1, h ? V[1] : row(0, 0.3)]], 0.8);
    // (the wall: sides of columns next to each other, every other one a little further back)
    const N = 7, w = (2 * WALL) / N, top = W.at(a, 0, 0)[2] + low, foot = p[2] + low, at = (y, x, z) => { const e = W.at(a, y, 0); return [e[0] + u[0] * x, e[1] + u[1] * x, z]; };
    for (let i = 0; i < N; i++) { const y = -WALL + i * w, x = i % 2 ? -0.0022 : -0.0004, S = KIT.column.sides[i % 4][(3 * i) % 6]; for (let t = top; t > foot + 1e-6; t -= KIT.column.tall) { const z = Math.max(foot, t - KIT.column.tall), g = (v) => 0.5 + (0.4 * (v - foot)) / (top - foot); quad(stone, [at(y, x, z), at(y + w, x, z), at(y + w, x, t), at(y, x, t)], u, [on(S, 0, t - z), on(S, w, t - z), on(S, w, 0), on(S, 0, 0)], [g(z), g(z), g(t), g(t)]); } }
    const [f0, f1, f2, f3] = [[a, HALF], [a, -HALF], [b, -HALF], [b, HALF]].map(([d, y]) => { const e = W.at(d, y, 0); return [e[0], e[1], p[2] - 0.0004]; }); quad(stone, [f0, f1, f2, f3], [0, 0, 1], [[0, V[3]], [0, V[4]], [0.008 / len, V[4]], [0.008 / len, V[3]]], 0.7);
    for (let i = 0; i < Be.DROP.STONES; i++) for (const s of [1, -1]) {
      const d0 = b + i * Be.DROP.WIDE + 0.0004, d1 = d0 + Be.DROP.WIDE - 0.0012, h = Be.stoneTop(i), n = [-u[1] * s, u[0] * s, 0], x = [d0 / len, d1 / len], y0 = s * HALF, y1 = s * (WALL + 0.0008), lo = TOP - 0.001, t = (c0, c1) => [[x[0], c0], [x[1], c0], [x[1], c1], [x[0], c1]];
      quad(stone, [W.at(d0, y1, low), W.at(d1, y1, low), W.at(d1, y1, h), W.at(d0, y1, h)], n, t(V[0], V[1]), 0.95); quad(stone, [W.at(d0, y0, lo), W.at(d1, y0, lo), W.at(d1, y0, h), W.at(d0, y0, h)], n.map((v) => -v), t(V[3], V[2]), 0.95); quad(stone, [W.at(d0, y0, h), W.at(d1, y0, h), W.at(d1, y1, h), W.at(d0, y1, h)], [0, 0, 1], t(V[1], V[2]), 1);
      for (const [d, m] of [[d0, back], [d1, u]]) quad(stone, [W.at(d, y0, lo), W.at(d, y1, lo), W.at(d, y1, h), W.at(d, y0, h)], m, [[0, V[0]], [0.011, V[0]], [0.011, V[1]], [0, V[1]]], 0.8);
      quad(glow, [W.at(d0, s * 0.0468, h + 0.0004), W.at(d1, s * 0.0468, h + 0.0004), W.at(d1, s * 0.0432, h + 0.0004), W.at(d0, s * 0.0432, h + 0.0004)], [0, 0, 1], null, 1);
    }
  }

  // the posts of the hands: the map's own columns, whole ones on top of each other; one that hangs under a road is broken off below
  const postStone = (c, o = list()) => pillars(PO.posts(c), o);
  // columns: [{ x, y, r, yaw, top, foot, broken, v (which of the kit's) }]
  function pillars(posts, o = list()) {
    posts.forEach((p, m) => {
      const K6 = [0, 1, 2, 3, 4, 5], H = KIT.column, at = (k) => [p.x + p.r * Math.cos(p.yaw + (Math.PI / 3) * k), p.y + p.r * Math.sin(p.yaw + (Math.PI / 3) * k)], low = K6.map((k) => p.foot + (p.broken ? chance(k, m, 9) * Math.min(0.009, (p.top - p.foot) * 0.4) : 0));
      const flat = K6.map((k) => on(H.tops[p.v], p.r * Math.cos((Math.PI / 3) * k), p.r * Math.sin((Math.PI / 3) * k))), light = (z) => lerp(p.broken ? 0.6 : 0.5, 1, clamp((z - p.foot) / Math.min(0.06, p.top - p.foot)));
      quad(o, K6.map((k) => [...at(k), p.top]), [0, 0, 1], flat, 1);
      if (p.broken) for (const k of K6) quad(o, [[p.x, p.y, p.foot + 0.003], [...at(k), low[k]], [...at(k + 1), low[(k + 1) % 6]]], [0, 0, -1], [[p.r / 2, 0.05 + 0.866 * p.r], [0, 0.05], [p.r, 0.05]].map((q) => on(H.sides[p.v][k], ...q)), 0.55);      // (bare stone: no moss on its underside)
      for (const k of K6) {
        const a = at(k), b = at(k + 1), n = p.yaw + (Math.PI / 3) * (k + 0.5), S = H.sides[p.v][k], cuts = [p.top]; for (let z = p.top - H.tall; z > p.foot + 1e-6; z -= H.tall) cuts.push(z);
        cuts.forEach((t, i) => { const last = i === cuts.length - 1, l = last ? [low[k], low[(k + 1) % 6]] : [cuts[i + 1], cuts[i + 1]]; quad(o, [[...a, l[0]], [...b, l[1]], [...b, t], [...a, t]], [Math.cos(n), Math.sin(n), 0], [on(S, 0, t - l[0]), on(S, p.r, t - l[1]), on(S, p.r, 0), on(S, 0, 0)], [light(l[0]), light(l[1]), light(t), light(t)]); });
      }
    });
    return o;
  }

  // what stands still of a screw (screw.js): the drum it turns on, the two slender columns that hold its boulder, and a sill at the top
  const slab = (x, y) => [x / KIT.lane.len, lerp(V[3], V[4], clamp(0.5 - y / C.LANE_W))];
  function drum(o, x, y, r, z0, z1, n, yaw = 0, shade = 0.9) {
    const P = [...Array(n).keys()].map((i) => { const a = yaw + (2 * Math.PI * i) / n; return [r * Math.cos(a), r * Math.sin(a)]; }), side = 2 * r * Math.sin(Math.PI / n); quad(o, P.map(([a, b]) => [x + a, y + b, z1]), [0, 0, 1], P.map(([a, b]) => slab(a, b)), 1);
    P.forEach((p, i) => { const e = P[(i + 1) % n], a = yaw + (2 * Math.PI * (i + 0.5)) / n, h = V[0] + (V[1] - V[0]) * Math.min(1, (z1 - z0) / tall); quad(o, [[x + p[0], y + p[1], z0], [x + e[0], y + e[1], z0], [x + e[0], y + e[1], z1], [x + p[0], y + p[1], z1]], [Math.cos(a), Math.sin(a), 0], [[(i * side) / KIT.lane.len, V[0]], [((i + 1) * side) / KIT.lane.len, V[0]], [((i + 1) * side) / KIT.lane.len, h], [(i * side) / KIT.lane.len, h]], shade); });
  }
  function screwHouse(o, w) {
    drum(o, w.x, w.y, w.r + 0.005, 0, w.z0 - SCREW_T - 0.001, 10, w.yaw);
    for (const [x, y] of w.rods) { drum(o, x, y, w.rod * 2, 0, w.z0 + 0.006, 6); for (let z = w.z0 + 0.006; z < w.z1 - 0.0015; z += KIT.column.tall) { const t = Math.min(w.z1 - 0.001, z + KIT.column.tall); for (let k = 0; k < 6; k++) { const a = (Math.PI / 3) * k, b = a + Math.PI / 3, S = KIT.column.sides[1][k]; quad(o, [[x + w.rod * Math.cos(a), y + w.rod * Math.sin(a), z], [x + w.rod * Math.cos(b), y + w.rod * Math.sin(b), z], [x + w.rod * Math.cos(b), y + w.rod * Math.sin(b), t], [x + w.rod * Math.cos(a), y + w.rod * Math.sin(a), t]], [Math.cos(a + 0.5236), Math.sin(a + 0.5236), 0], [on(S, 0.006, t - z), on(S, 0.006 + w.rod, t - z), on(S, 0.006 + w.rod, 0), on(S, 0.006, 0)], 1); } } }
  }
  // the screw itself, in its own frame (z up from its foot, turned as it is when its boulder is at the foot; it stands as it does at the top): a flight of slabs round a thin core
  const SCREW_T = 0.006;
  function screwShape(w) {
    const o = list(), rim = list(), H = w.z1 - w.z0, N = Math.round(H / w.pitch), n = 16, m = N * n, at = (i, r, h) => { const a = w.at - w.yaw + (2 * Math.PI * i) / n; return [r * Math.cos(a), r * Math.sin(a), (H * i) / m + h]; }, g = w.pitch / (2 * Math.PI), len = (i, r) => (((2 * Math.PI * r) / n) * i) / KIT.lane.len;
    for (let i = 0; i < m; i++) {
      const a = w.at - w.yaw + (2 * Math.PI * (i + 0.5)) / n, up = [Math.sin(a) * (g / w.r), -Math.cos(a) * (g / w.r), 1], half = (V[4] - V[3]) * (w.r / C.LANE_W);
      quad(o, [at(i, w.core, 0), at(i, w.r, 0), at(i + 1, w.r, 0), at(i + 1, w.core, 0)], up, [[len(i, w.r), V[3] + half], [len(i, w.r), V[3]], [len(i + 1, w.r), V[3]], [len(i + 1, w.r), V[3] + half]], [0.75, 1, 1, 0.75]);
      quad(o, [at(i, w.core, -SCREW_T), at(i, w.r, -SCREW_T), at(i + 1, w.r, -SCREW_T), at(i + 1, w.core, -SCREW_T)], up.map((v) => -v), [[len(i, w.r), V[3] + half], [len(i, w.r), V[3]], [len(i + 1, w.r), V[3]], [len(i + 1, w.r), V[3] + half]], [0.45, 0.65, 0.65, 0.45]);
      quad(o, [at(i, w.r, -SCREW_T), at(i + 1, w.r, -SCREW_T), at(i + 1, w.r, 0), at(i, w.r, 0)], [Math.cos(a), Math.sin(a), 0], [[len(i, w.r), V[1]], [len(i + 1, w.r), V[1]], [len(i + 1, w.r), V[2]], [len(i, w.r), V[2]]], 1);
      quad(rim, [at(i, w.r + 0.0003, -0.0035), at(i + 1, w.r + 0.0003, -0.0035), at(i + 1, w.r + 0.0003, -0.0012), at(i, w.r + 0.0003, -0.0012)], [Math.cos(a), Math.sin(a), 0], null, 1);
    }
    for (const i of [0, m]) { const a = w.at - w.yaw + (2 * Math.PI * i) / n, s = i ? 1 : -1; quad(o, [at(i, w.core, -SCREW_T), at(i, w.r, -SCREW_T), at(i, w.r, 0), at(i, w.core, 0)], [-Math.sin(a) * s, Math.cos(a) * s, 0], [[0, V[1]], [0.05, V[1]], [0.05, V[2]], [0, V[2]]], 0.9); }
    drum(o, 0, 0, w.core, -SCREW_T, H, 8, 0, 0.7);
    return { stone: o, rim };
  }

  function landscape(table, mapId, height = 1, features = true, trees = null) {
    const G = MP.mapById(mapId).giant && GIANTS[MP.mapById(mapId).id];
    const c = G && K.fitCourse(table && { cx: 0, cy: 0, ang: 0, z: 0, hx: table.hx, hy: table.hy }, mapId, height, features, trees);
    if (!c) return null;
    const { hx, hy } = c.table, mirror = MP.mapById(mapId).sym === 'mirror', flip = mirror ? (p) => [-p[0], p[1]] : (p) => [-p[0], -p[1]];
    const stone = list(), glow = [list(), list()], place = [], giants = [], map_ = MP.mapById(mapId), map = c.drops.length ? { ...map_, arches: map_.dropArches } : map_;
    // how far along side k's lane the place nearest to a point of the maps picture is (maps.js)
    const onLane = (W, k, [px, py]) => {
      let p = [((px - 95) * (hx - C.MARGIN)) / 95, ((57.5 - py) * (hy - C.MARGIN)) / 57.5], best = 9, at = 0; if (k) p = flip(p);
      for (let d = 0; d <= W.len; d += 0.002) { const q = W.at(d, 0, 0), e = Math.hypot(q[0] - p[0], q[1] - p[1]); if (e < best) { best = e; at = d; } } return at;
    };
    const put = (part, x, y, z, yaw = 0, s = 1, side) => place.push({ part, x, y, z, yaw, s, glow: side }), fork = !!c.ramp;

    // the giants, each where it lies on the table, with its life and the pines that grow on it; where a lane jumps the other, its giant's arm is the arch
    // that carries it: its two halves end at the gap and are as high as the lane there, its shoulder and its hand lie on the ground at their feet
    for (const k of [0, 1]) {
      const h = K.giantHome(c, k), J = c.cross[k]; giants.push(Object.assign({ part: 'giant', side: k, x: h.x, y: h.y, z: 0, yaw: h.yaw, s: h.s }, h.flip && { flip: true })); put('life', h.x, h.y, 0, h.yaw, h.s, k); if (h.flip) place[place.length - 1].flip = true;
      if (J && G.parts.arm_up) {
        const l = c.lanes[k], a = K.along(l.main, l.cumMain, J.lip), b = K.along(l.main, l.cumMain, J.land), yaw = Math.atan2(b[1] - a[1], b[0] - a[0]), at = { side: k, x: J.p[0], y: J.p[1] };
        giants.push({ part: 'arm_up', ...at, z: a[2], yaw, s: 1 }, { part: 'arm_down', ...at, z: b[2], yaw, s: 1 }, { part: 'reach', ...at, z: 0, yaw: h.yaw, s: h.s });
      }
      if (map.hold && G.parts.arm) {                                                          // (a hand that holds the lane from below: x along the lane, z from its surface)
        const W = way(c.lanes[k].main), d = onLane(W, k, map.hold), p = W.at(d, 0, 0), u = W.at(d + 0.004, 0, 0), v = W.at(d - 0.004, 0, 0);
        giants.push({ part: 'arm', side: k, x: p[0], y: p[1], z: p[2], yaw: Math.atan2(u[1] - v[1], u[0] - v[0]), s: 1 });
      }
      if (G.parts.cradle) { const pz = c.plazas[0]; giants.push({ part: 'cradle', side: k, x: 0, y: pz.v - pz.size[1] / 2, z: pz.z, yaw: 0, s: h.s, flip: h.flip }); }      // (their joined hands carry the plaza: made for the middle of its long edge, z from its floor)
      for (const q of giants) if (q.side === k) for (const t of G.parts[q.part].pines) {
        const [x, y] = outOf(q, t[0], t[1]), z = q.z + t[2] * q.s;
        if (![0, 1].some((j) => { const n = K.locate(c, j, [x, y, z]); return n.d < WALL + 0.008 && n.z > z - 0.02; })) { put('pine', x, y, z, t[4] + q.yaw, t[3]); if (q.part === 'giant') place[place.length - 1].on = k; }      // (not up through a lane; on: the giant it falls with, ending.js)
      }
    }
    if (G.parts.round) c.plazas.forEach((pz, i) => giants.push({ part: 'round', side: i, x: pz.u, y: pz.v, z: pz.z, yaw: 0, s: roundOf(pz), turns: !i && !!c.mill }));
    const lying = giants.filter((q) => q.part !== 'round').map((q) => [q, outline(G.parts[q.part])]), giantFar = (x, y) => { let d = 9; for (const [q, far] of lying) d = Math.min(d, far(...into(q, x, y)) * q.s); return d; };

    // the giants' bellies under the roads, with their pines; no column stands in one, but those that hold the road where it leaves the belly
    const bellies = c.bellies.map((B, k) => { const h = K.giantHome(c, k), l = c.lanes[k], d = (B.from + B.to) / 2, [a, p, b] = [B.from, d, B.to].map((x) => K.fromCommon(c, K.along(l.main, l.cumMain, x))), q = { side: k, x: p[0], y: p[1], z: p[2], yaw: Math.atan2(b[1] - a[1], b[0] - a[0]), s: h.s, course: B, far: Be.bellyFar };
      q.slope = (b[2] - a[2]) / Math.hypot(b[0] - a[0], b[1] - a[1]); q.pines = Be.PINES.flatMap((t) => { const [x, y] = outOf(q, t[0], t[1]), z = p[2] + q.s * (t[2] + t[0] * q.slope), n = K.locate(c, k, K.toCommon(c, [x, y, z])); return z < 0.004 || n.d < WALL + 0.012 * q.s || Math.abs(y) > hy - 0.01 ? [] : [{ part: 'pine', x, y, z, yaw: t[4] + q.yaw, s: t[3] * q.s }]; }); return q; });
    const bellyFar = (x, y) => { let d = 9; for (const q of bellies) d = Math.min(d, q.far(...into(q, x, y)) * q.s); return d; }, onBelly = (x, y) => bellies.some((q) => { const [u, v] = into(q, x, y); return Math.hypot(u / 0.118, v / 0.082) < 1; });
    const armFar = (x, y) => { let d = 9; for (const [q, far] of lying) if (q.part === 'arm') d = Math.min(d, far(...into(q, x, y)) * q.s); return d; };      // (a mountain's columns stand on its giant's body too: it lies in the slope)
    const heads = giants.filter((q) => q.part === 'giant').map((q) => [...outOf(q, G.ear[0] - 0.05 * G.out[0] + 0.012, G.ear[1] - 0.05 * G.out[1]), q.s]);      // (over a face the rock ends like a brow: its columns hang there)
    postStone(c, stone); [0, 1].forEach((k) => { const w = SC.screwOf(c, k); if (w) screwHouse(stone, w); });
    const ways = laneStrips(c, stone, glow), line = (...a) => edgeLine(glow, ...a);

    // each side's gate, at the end of the lane that comes at it, and behind it the track into its giant's ear (the attacker's lane goes on)
    const tracks = [0, 1].map((k) => {
      const P = c.lanes[1 - k].main, e = P[P.length - 1], b = P[P.length - 2], l = Math.hypot(e[0] - b[0], e[1] - b[1]), u = [(e[0] - b[0]) / l, (e[1] - b[1]) / l], yaw = Math.atan2(u[1], u[0]), at = (v) => [e[0] + u[0] * v[0] - u[1] * v[1], e[1] + u[1] * v[0] + u[0] * v[1], v[2]];
      put('gate', e[0], e[1], 0, yaw); put('marks', e[0], e[1], 0, yaw, 1, k);
      put('door_left', ...at(KIT.gate.left), yaw); put('door_right', ...at(KIT.gate.right), yaw); put('eye', ...at(KIT.gate.eye), yaw, 1, k); for (const p of place.slice(-3)) p.gate = k;
      const t = c.tracks[k], W = K.trackWay(t.P.map((v) => [v[0], v[1], FLOOR])); W.r = t.r; strips(stone, W, NARROW, () => true, FLOOR);
      for (const r of [1, -1]) line(1 - k, W, r * (q.half + q.wall) / 2, q.top + 0.0003, 0.0014);
      // the ward's two standing stones, on the walls where it begins (draw.js draws the shimmer that hangs between them)
      const lane = K.way(P), d = lane.len - c.wards[k];
      for (const r of [1, -1]) { const v = r * (C.LANE_W + C.RAIL_T) / 2, p = lane.at(d, v, C.RAIL_H - 0.001), a = lane.at(d - 0.004, v, 0); put('stone', p[0], p[1], p[2], Math.atan2(p[1] - a[1], p[0] - a[0]), 0.3); place[place.length - 1].ward = k; }
      return W;
    });

    // places along the lanes and the tracks, to measure from
    const dots = (W, step) => { const out = []; for (let d = 0; d < W.len; d += step) out.push(W.at(d, 0, 0)); out.push(W.at(W.len, 0, 0)); return out; };
    const plain = ways.concat(ways.sides || []).map((W) => dots(W, 0.006)), lanes = plain.slice(0, 2), trackDots = tracks.flatMap((W) => dots(W, 0.006));
    const nearest = (D, x, y) => { let b = 1e9, z = 0; for (const p of D) { const d = (p[0] - x) ** 2 + (p[1] - y) ** 2; if (d < b) { b = d; z = p[2]; } } return [Math.sqrt(b), z]; };

    // (a plaza is a road as wide as itself: places all over it, as far from its edges as the middle of a lane is from its walls)
    const wideOf = (pz) => { const n = pz.size.slice(0, 2).map((v) => Math.max(0, v / 2 - 0.045)), at = (h) => { const m = Math.ceil(h / 0.0075); return m ? [...Array(m + 1).keys()].map((i) => -h + (2 * h * i) / m) : [0]; }; return at(n[0]).flatMap((x) => at(n[1]).map((y) => [pz.u + x, pz.v + y, pz.z])); };
    const roads = plain.concat(fork ? c.plazas.map(wideOf) : []), ends = (n) => roads.map((D, i) => (i < plain.length ? D.slice(n, -n) : D));

    // the shelves, each with its trays; the stick moves, so draw.js places that itself
    for (const k of [0, 1]) { const sh = c.shelves[k]; put('shelf', sh.p[0], sh.p[1], 0, sh.yaw); for (const t of [c.trays[k].fixed, c.trays[k].loose]) put('tray', t[0], t[1], 0, sh.yaw); }

    // basalt columns on a six-sided grid from the table's middle: up to the lanes they carry, and lower the further they stand from them
    // Where the map says so (`arches`) they are worn through under a lane: the ones there hang from it, shortest in the middle
    const r = KIT.column.r, up = Math.sqrt(3) * r, cols = new Map(), hung = new Map(), key = (i, j) => `${i},${j}`, odd = (i) => Math.abs(i % 2), middle = (i, j) => [i * 1.5 * r, (j + 0.5 * odd(i)) * up], other = mirror ? (i, j) => [-i, j] : (i, j) => [-i, -j - odd(i)];
    const steep = 1.9 * Math.max(1, c.rise / 0.15);                                          // (a higher course stands on steeper hills, not on wider ones)
    const spans = fork ? (map.arches || []).map((a) => a.map((v) => (v * (hx - C.MARGIN)) / 95)) : null;
    const arches = ways.map((W, k) => (fork ? [] : map.arches || []).map((a) => [onLane(W, k, a.slice(0, 2)), onLane(W, k, a.slice(2))]));
    // how high the lower end of a column under lane k is (0: it stands on the table; null: it is worn away altogether)
    const archAt = (k, x, y) => {                                                             // -> [the arch of lane k over or beside this place, the lane's nearest point, how far that is]
      if (spans) { const a = spans.find((q) => (q[0] < 0 ? x : Math.abs(x)) > q[0] && Math.abs(x) < q[1]); if (!a) return null; let b = 9, m = 0; roads[k].forEach((p, i) => { const d = Math.hypot(p[0] - x, p[1] - y); if (d < b) { b = d; m = i; } }); return [a, m, b, (2 * ((a[0] < 0 ? x : Math.abs(x)) - a[0])) / (a[1] - a[0]) - 1]; }
      if (!arches[k].length) return null;
      let b = 9, m = 0; lanes[k].forEach((p, i) => { const d = Math.hypot(p[0] - x, p[1] - y); if (d < b) { b = d; m = i; } });
      const a = arches[k].find((q) => m * 0.006 > q[0] && m * 0.006 < q[1]); return a ? [a, m, b] : null;
    };
    const footOf = (k, x, y, top, n) => {
      const at = archAt(k, x, y); if (!at) return 0; const [a, m] = at;
      const t = spans ? at[3] : (2 * (m * 0.006 - a[0])) / (a[1] - a[0]) - 1, z = roads[k][m][2] - C.FLOOR_T, thick = Math.max(0.011, Math.min(0.05, z * 0.13)), f = (z - thick * (0.75 + 0.7 * n)) * Math.pow(1 - t * t, 0.42) - thick * 0.5 * n;
      return f < 0.012 ? 0 : top - f > 0.005 ? f : null;
    };
    // round a screw the mountain is hollow: one looks in from its own end of the table and right through from side to side, under every road there. -> how far from the middle of such a hollow (-1 to 1), or null
    const screws = [0, 1].map((k) => SC.screwOf(c, k)).filter(Boolean), HANDS = screws.map((_, k) => SC.screwHand(c, k)), HOLLOW = 0.082, hollow = (x, y) => { let t = 1; for (const w of screws) { const a = Math.abs(x - w.x) / HOLLOW, b = Math.sign(w.x) * (x - w.x) > 0 ? Math.abs(y - w.y) / HOLLOW : 1; t = Math.min(t, a, b); } for (const [k, q] of HANDS.entries()) { const w = screws[k], long = Math.abs(q.y - w.y) > Math.abs(q.x - w.x), [out, side] = long ? [Math.sign(q.y) * (y - q.y), x - q.x] : [Math.sign(q.x) * (x - q.x), y - q.y]; if (out > 0) t = Math.min(t, Math.abs(side) / HOLLOW); } return t < 1 ? t : null; };
    const vault = (h, t, n) => { const thick = Math.max(0.012, Math.min(0.034, h * 0.1)), f = (h - thick * (0.7 + 0.9 * n)) * Math.pow(1 - t * t, 0.4); return f < 0.02 ? 0 : h - f > 0.005 ? f : null; };
    // beside a road that leans it counts how high its near edge is, under it its lowest place over the column
    const onSlope = (m, x, y, q) => { const z = (a, b) => { const e = K.locate(c, m, K.toCommon(c, [a, b, q[1]])); return e.d < WALL + 0.003 ? e.z - c.table.z : 9; }, e = K.locate(c, m, K.toCommon(c, [x, y, q[1]])); return [q[0], q[0] < WALL + r + 0.005 ? Math.min(e.z - c.table.z, ...[0, 1, 2, 3, 4, 5].map((j) => z(x + r * Math.cos((Math.PI / 3) * j), y + r * Math.sin((Math.PI / 3) * j)))) : e.z - c.table.z]; };
    const ni = Math.floor((hx - 0.02) / (1.5 * r)), nj = Math.floor(hy / up);
    const first = (i, j) => { const o = other(i, j); return i < o[0] || (i === o[0] && j <= o[1]) ? [i, j] : o; };      // (a place and its twin share their chances: both halves are alike)
    for (let i = -ni; i <= ni; i++) for (let j = -nj - 1; j <= nj; j++) {
      const [x, y] = middle(i, j);
      if (Math.abs(y) > hy - 0.02) continue;
      const L = roads.map((D, m) => { const q = nearest(D, x, y); if (c.climb.length) return onSlope(m, x, y, q); if (fork && q[0] < WALL + 0.02) for (const p of D) if (p[2] < q[1] && Math.hypot(p[0] - x, p[1] - y) < Math.max(WALL + 0.002, q[0])) q[1] = p[2]; if (fork && m < 4 && Math.abs(q[1] - c.rise / 2) < 0.52 * c.rise && (m % 2 ? -x : x) < c.ramp.end) q[1] = Math.min(q[1], c.ramp.at((m % 2 ? -x : x) + r)); if (screws.length && q[0] < WALL + 0.02) for (const p of D) if (p[2] + C.FLOOR_T < q[1] && Math.hypot(p[0] - x, p[1] - y) < WALL + 0.005) q[1] = p[2] + C.FLOOR_T; if (c.drops.length && q[0] < WALL + 0.02) for (const p of D) if (p[2] + 0.008 < q[1] && Math.hypot(p[0] - x, p[1] - y) < q[0] + 0.0145) q[1] = p[2]; return q; }), low = chance(...first(i, j), 1) * 0.028, under = L.filter(([d]) => d < WALL + r + 0.005).map(([, z]) => z - C.FLOOR_T - 0.0006);
      const H = L.map(([d, z]) => Math.min(d < 0.055 ? z - C.FLOOR_T - 0.0006 : z - 0.016 - (d - 0.055) * steep - low, ...under)), h = Math.max(...H);
      if (h < 0.005 || (giantFar(x, y) < r * 0.8 && !(screws.length && L.some(([d]) => d < WALL) && armFar(x, y) > r * 0.8)) || nearest(trackDots, x, y)[0] < 0.06) continue; if (bellies.length && (onBelly(x, y) || (bellyFar(x, y) < r * 0.8 && !L.some(([d]) => d < WALL)))) continue;
      const at = screws.length ? hollow(x, y) : null; if (screws.some((w) => Math.hypot(w.x - x, w.y - y) < w.r + 0.022)) continue;
      // (and where a giant's hidden hand comes up beside it nothing stands; what a road there needs hangs over it)
      if (screws.length && HANDS.some((q) => { const u = (x - q.x) * Math.cos(q.yaw) + (y - q.y) * Math.sin(q.yaw), v = (y - q.y) * Math.cos(q.yaw) - (x - q.x) * Math.sin(q.yaw); return Math.hypot(u - Math.max(0, Math.min(0.03, u)), v) < 0.094; })) { const foot = 0.185 + 0.03 * chance(...first(i, j), 10); if (h - foot > 0.02) hung.set(key(i, j), { i, j, x, y, h, d: Math.min(...L.map(([a]) => a)), foot }); continue; }
      const face = screws.length ? heads.find((q) => Math.hypot(q[0] - x, q[1] - y) < 0.1 * q[2]) : null;
      if (face) { const d = Math.min(...L.map(([a]) => a)), foot = (0.1 + 0.02 * chance(...first(i, j), 10)) * face[2]; if (d < WALL && h - foot > 0.006) hung.set(key(i, j), { i, j, x, y, h, d, foot }); else if (giantFar(x, y) > r * 0.8) cols.set(key(i, j), { i, j, x, y, h: Math.min(h, 0.05 * face[2]), d }); continue; }
      if (at !== null) { const n = Math.min(...L.map(([a]) => a)), foot = n < WALL + 0.012 ? vault(h, at, chance(...first(i, j), 10)) : 0.0; if (foot === 0 && (n < WALL + 0.012 || h < 0.03)) cols.set(key(i, j), { i, j, x, y, h, d: n }); else if (foot) hung.set(key(i, j), { i, j, x, y, h, d: n, foot }); continue; }
      const d = Math.min(...L.map(([a]) => a)), k = screws.length ? H.map((v, m) => m).filter((m) => H[m] === h).sort((a, b) => L[a][0] - L[b][0])[0] : H.indexOf(h), foot = footOf(k, x, y, h, chance(...first(i, j), 10));
      if (foot === 0) { cols.set(key(i, j), { i, j, x, y, h, d }); continue; }
      if (foot) hung.set(key(i, j), { i, j, x, y, h, d, foot });
      const step = Math.min(Math.max(-9, ...H.filter((_, m) => m !== k && (!fork || footOf(m, x, y, H[m], chance(...first(i, j), 10)) === 0))), (foot || h) - 0.03); if (step > 0.005 && !(screws.length && d < WALL)) cols.set(key(i, j), { i, j, x, y, h: step, d, step: true });      // (what the other lane's hill has there)
    }
    // (one that hangs beside the lane needs another one nearer to it to hang from)
    const round = (i, j) => { const o = odd(i); return [[i + 1, j + o], [i, j + 1], [i - 1, j + o], [i - 1, j + o - 1], [i, j - 1], [i + 1, j + o - 1]]; };
    // where a limb of a hollow tree goes through the mountain (log.js) the columns stand up to its foot, and go on over it where the rock beside it holds them (bored: no boxes of their own, the limb's are there)
    // ... one with rock higher than the limb all round it is drawn whole: nobody sees into it
    const bored = [], solid = new Map(cols); for (const id of new Set([...cols.keys(), ...hung.keys()])) {
      const e = cols.get(id) || hung.get(id), [B] = Tw.treeBore(c, e.x, e.y, r * 0.9); if (!B) continue; const [lo, hi] = B, over = hung.get(id), top = Math.max(e.h, over ? over.h : 0);
      if (cols.has(id) && e.h > hi + 0.004 && round(e.i, e.j).every((n) => { const q = solid.get(key(...n)); return q && q.h > hi + 0.004; })) { cols.set(id, { ...e, bored: true, whole: true }); continue; }
      if (cols.has(id) && e.h > lo) { if (lo < 0.005) cols.delete(id); else cols.set(id, { ...e, h: lo, step: true, bored: true }); }
      if (over && over.foot < hi) { if (over.foot < lo - 0.01 && !cols.has(id)) hung.set(id, { ...over, h: Math.min(over.h, lo), bored: true }); else hung.delete(id); } if (top > hi + 0.012 && !(over && over.foot >= hi)) bored.push([id, { ...e, h: top, foot: hi, bored: true }]);
    }
    for (const [id, e] of bored) if (round(e.i, e.j).filter((n) => [cols, hung].some((m) => { const q = m.get(key(...n)); return q && (!q.bored || q.whole) && q.h > e.foot + 0.008; })).length + bored.filter(([n]) => round(e.i, e.j).some((m) => key(...m) === n)).length > 1) hung.set(hung.has(id) ? `${id} up` : id, e);
    // under a crumbling bridge it is open down to the ground: nothing may be left hanging in the air, or stand where its slabs and a boulder come down
    const underBridge = (e) => c.bridge.some((B, k) => { const l = c.lanes[k], [a, b] = [B.from, B.to].map((d) => K.along(l.main, l.cumMain, d)), n = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / n, (b[1] - a[1]) / n], x = e.x - a[0], y = e.y - a[1], s = x * u[0] + y * u[1]; return s > -r * 0.4 && s < n + r * 0.4 && Math.abs(y * u[0] - x * u[1]) < WALL + r; });
    for (const m of [cols, hung]) for (const [id, e] of m) if (underBridge(e)) m.delete(id);
    for (const e of [...hung.values()].sort((a, b) => a.d - b.d)) if (e.d >= WALL && !round(e.i, e.j).some((n) => [cols, hung].some((m) => { const q = m.get(key(...n)); return q && (q.d < e.d || e.bored) && Math.min(q.h, e.h) - Math.max(q.foot || 0, e.foot) > 0.007; }))) hung.delete(key(e.i, e.j));
    const under = (x, y) => Math.min(...ends(6).map((D) => nearest(D, x, y)[0])) < 0.03;                     // (really under a lane, not just past its open end: that left a hole there)
    const hex = (x, y, k) => [x + r * Math.cos((Math.PI / 3) * k), y + r * Math.sin((Math.PI / 3) * k)];
    // (columns that a giant's hand moves as it comes out of the rock are drawn with it: giant-hand.js `takes`)
    const takes = ((node ? require('./giant-hand.js') : T).handMoves || (() => null))(c.map), taken = new Map(); if (takes && takes.takes) for (const m of [cols, hung]) for (const [id, e] of m) if (takes.takes(e, c)) { m.delete(id); taken.set(id, Object.assign(e, { taken: true, r, v: Math.floor(chance(...first(e.i, e.j), 2) * 4) % 4, yaw: -Math.floor(chance(...first(e.i, e.j), 3) * 6) * (Math.PI / 3) })); }
    const none = { h: 0, foot: 0 }, shutIn = new Set();
    for (const { i, j, x, y, h, d, foot = 0, step, bored, whole } of [...cols.values(), ...hung.values()]) {
      const wood = bored && !whole && round(i, j).every((n) => (cols.get(key(...n)) || none).bored);      // (nothing but the limb's wood on its cut)
      const by = round(i, j).map((n) => [(cols.get(key(...n)) || none).h, hung.get(key(...n)) || none]), f = first(i, j), v = Math.floor(chance(...f, 2) * 4) % 4, turn = Math.floor(chance(...f, 3) * 6);
      const shut = by.filter(([z, a]) => z > h + 0.004 || (a.h > h + 0.004 && a.foot < h + 0.02)).length;
      if (!(wood && !foot) && (step || d > (screws.length ? WALL - r : 0.03) || !under(x, y))) quad(stone, [0, 1, 2, 3, 4, 5].map((k) => [...hex(x, y, k), h]), [0, 0, 1], [0, 1, 2, 3, 4, 5].map((k) => on(KIT.column.tops[v], ...hex(0, 0, k + turn))), 1 - 0.09 * shut);
      if (foot && !wood) quad(stone, [0, 1, 2, 3, 4, 5].map((k) => [...hex(x, y, k), foot]), [0, 0, -1], [0, 1, 2, 3, 4, 5].map((k) => on(KIT.column.sides[v][0], r / 2 + (r / 2) * Math.cos((Math.PI / 3) * k), 0.05 + r * Math.sin((Math.PI / 3) * k))), 0.55);      // (bare stone: no moss on its underside)
      // (in a mountain most columns stand wholly under a road: the small steps right under its floor are left out, nobody sees them; and one shut in on all sides needs no box)
      const hid = screws.length && d < WALL - r; if (hid && !foot && by.every(([n]) => n > h - 0.02)) shutIn.add(key(i, j));
      by.forEach(([n, a], k) => { const z = Math.max(n, foot); if (hid && n > h - 0.007) return; side(k, z, Math.min(h, a.foot)); side(k, Math.max(z, a.h), h); });      // (only the parts of a side that its neighbours do not hide)
      function side(k, z, h) {
        if (h - z < 0.001) return;
        const a = hex(x, y, k), b = hex(x, y, k + 1), S = KIT.column.sides[v][(k + turn) % 6], m = (Math.PI / 3) * (k + 0.5), foot = lerp(0.42, 0.8, clamp(z === 0 ? 1 - h / 0.12 : 0.2));
        const light = (v) => lerp(foot, 1 - 0.07 * shut, (v - z) / (h - z));
        for (let t = h; t > z + 1e-6; t -= KIT.column.tall) {                                     // (a side taller than its picture is stacked out of several)
          const l = Math.max(z, t - KIT.column.tall);
          quad(stone, [[...a, l], [...b, l], [...b, t], [...a, t]], [Math.cos(m), Math.sin(m), 0], [on(S, 0, t - l), on(S, r, t - l), on(S, r, 0), on(S, 0, 0)], [light(l), light(l), light(t), light(t)]);
        }
      }
    }
    // under an arch the lane shows its underside
    const open = screws.length ? ways.map((W) => [[0, W.len]]) : arches;                       // (a mountain's roads are seen from below everywhere)
    ways.forEach((W, k) => { for (const [a, b] of open[k]) for (let i = 0; i < W.P.length - 1; i++) {
      const d = [Math.max(a, W.cum[i]), Math.min(b, W.cum[i + 1])], low = -C.FLOOR_T, u = d.map((x) => x / KIT.lane.len);
      if (d[1] > d[0] + 1e-6) quad(stone, [W.at(d[0], WALL, low), W.at(d[1], WALL, low), W.at(d[1], -WALL, low), W.at(d[0], -WALL, low)], [0, 0, -1], [[u[0], V[3]], [u[1], V[3]], [u[1], V[4]], [u[0], V[4]]], 0.5);
    } });
    const columnFar = (x, y) => { let b = 9; const i0 = Math.round(x / (1.5 * r)), j0 = Math.round(y / up); for (let i = i0 - 2; i <= i0 + 2; i++) for (let j = j0 - 2; j <= j0 + 2; j++) { const q_ = cols.get(key(i, j)) || taken.get(key(i, j)); if (q_) b = Math.min(b, Math.hypot(q_.x - x, q_.y - y) - r); } return b; };

    // the ground, cut to the table: the kit's square over and over, darker where something stands on it, left out where nobody can see it
    const bare = list(), cut = (h) => { const out = []; for (let v = 0; v < h - 1e-6; v += CELL) out.push(v); out.push(h); return out.slice(1).map((x) => -x).reverse().concat(out); };
    const hidden = ends(12);                                       // (under a lane, but not under its open end)
    const xs = cut(hx), ys = cut(hy), tile = KIT.ground.size, spots = xs.map((x) => ys.map((y) => {
      const d = Math.min(...roads.map((D) => nearest(D, x, y)[0])), t = nearest(trackDots, x, y)[0], giant = Math.min(giantFar(x, y), Math.max(-0.02, bellyFar(x, y))), col = columnFar(x, y);
      const dark = Math.min(lerp(0.5, 1, clamp(giant / 0.045)), lerp(0.5, 1, clamp(col / 0.04)), lerp(0.7, 1, clamp((t - q.wall) / 0.02)));
      return { p: [x, y, Math.min(d, t) < 0.09 ? 0.0003 : LAND], under: d < 0.042 && !(Math.max(...roads.map((D) => nearest(D, x, y)).filter(([a]) => a < 0.042).map(([, z]) => z)) > 0.02) && Math.min(...hidden.map((D) => nearest(D, x, y)[0])) < 0.042, giant, col, dark };
    }));
    const gap = (x0, y0, x1, y1) => { for (let i = Math.ceil((x0 - r) / (1.5 * r)); 1.5 * r * i < x1 + r; i++) for (let j = Math.ceil(y0 / up - 0.5 - 0.5 * odd(i)); (j + 0.5 * odd(i) - 0.5) * up < y1; j++) if (!cols.has(key(i, j))) return true; return false; };      // (the columns stand side by side without a slit: a place is covered when every one that reaches into it is there)
    for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < ys.length - 1; j++) {
      const S = [spots[i][j], spots[i + 1][j], spots[i + 1][j + 1], spots[i][j + 1]];
      const deep = S.every((s) => s.giant < -0.03); if (S.every((s) => s.under) || !gap(xs[i], ys[j], xs[i + 1], ys[j + 1])) continue;
      const at = (v) => Math.floor((v + 1e-9) / tile) * tile, ox = at(Math.min(S[0].p[0], S[1].p[0])), oy = at(Math.min(S[0].p[1], S[3].p[1]));
      quad(deep ? bare : stone, S.map((s) => s.p), [0, 0, 1], S.map((s) => on(KIT.ground.uv, s.p[0] - ox, s.p[1] - oy)), S.map((s) => s.dark));
    }

    const posts = PO.posts(c);
    // pines and a few standing stones where there is room: they say how big the giants are
    const grid = 0.065, wi = Math.floor(hx / grid), wj = Math.floor(hy / grid), often = 0.6 * Math.min(1, 0.245 / (hx * hy)) ** 1.2;      // (a bigger table has more of them, but thinner spread: the whole map stays light)
    for (let i = -wi; i <= wi; i++) for (let j = -wj; j <= wj; j++) {
      const t = mirror ? [-i, j] : [-i, -j];
      if (i > t[0] || (i === t[0] && j >= t[1])) continue;
      const a = chance(i, j, 4), x = (i + chance(i, j, 5) * 0.8 - 0.4) * grid, y = (j + chance(i, j, 6) * 0.8 - 0.4) * grid;
      if (a > often || Math.abs(x) > hx - 0.02 || Math.abs(y) > hy - 0.02 || Math.min(...roads.map((D) => nearest(D, x, y)[0])) < 0.072 || nearest(trackDots, x, y)[0] < 0.06 || giantFar(x, y) < 0.012 || bellyFar(x, y) < 0.012 || columnFar(x, y) < 0.012 || (fork && posts.some((p) => Math.hypot(p.x - x, p.y - y) < 0.055))) continue;
      const yaw = chance(i, j, 7) * 6.28, s = 0.3 + 0.32 * chance(i, j, 8), part = a < 0.05 ? 'stone' : 'pine';
      put(part, x, y, 0, yaw, s); put(part, ...flip([x, y]), 0, mirror ? Math.PI - yaw : yaw + Math.PI, s);
    }
    // and groves under the arches, each pine low enough for the stone over it
    if (map.arches) for (let i = -Math.floor(hx / 0.036); i <= hx / 0.036; i++) for (let j = -Math.floor(hy / 0.036); j <= hy / 0.036; j++) {
      const x = (i + chance(i, j, 11) * 0.8 - 0.4) * 0.036, y = (j + chance(i, j, 12) * 0.8 - 0.4) * 0.036, over = fork ? roads.map((D, k) => [...nearest(D, x, y), k]).filter(([d]) => d < 0.075).sort((a, b) => a[1] - b[1])[0] : null, at = fork ? over && x > 0.012 && archAt(over[2], x, y) : screws.length && hollow(x, y) !== null && y < 0 ? [0, 0, 0] : archAt(0, x, y);      // (over: the lowest road there)
      if (!at || at[2] > 0.075 || chance(i, j, 13) > map.groves * Math.min(1, 0.4 / (hx * hy)) ** 0.5 || Math.abs(x) > hx - 0.02 || Math.abs(y) > hy - 0.02 || (!fork && !screws.length && nearest(lanes[1], x, y)[0] < 0.075) || screws.some((w) => Math.hypot(w.x - x, w.y - y) < 0.055) || nearest(trackDots, x, y)[0] < 0.06 || giantFar(x, y) < 0.012 || bellyFar(x, y) < 0.012 || columnFar(x, y) < 0.01) continue;
      if (place.some((p) => p.part === 'pine' && Math.hypot(p.x - x, p.y - y) < 0.024) || posts.some((p) => Math.hypot(p.x - x, p.y - y) < 0.055)) continue;
      const roof = Math.min((fork ? over[1] : screws.length ? Math.min(0.3, ...roads.map((D) => nearest(D, x, y)).filter(([d]) => d < WALL + 0.02).map(([, z]) => z)) : lanes[0][at[1]][2]) - C.FLOOR_T, ...[...hung.values()].filter((e) => Math.hypot(e.x - x, e.y - y) < r + 0.016).map((e) => e.foot)), s = Math.min(0.32 + 0.4 * chance(i, j, 14), (roof - 0.008) * 10), yaw = chance(i, j, 15) * 6.28;
      if (s < 0.22) continue;
      put('pine', x, y, 0, yaw, s); put('pine', ...flip([x, y]), 0, mirror ? Math.PI - yaw : yaw + Math.PI, s);
    }
    if (screws.length) for (let i = place.length; i--;) { const p = place[i]; if (p.part === 'pine' && [...cols.values(), ...hung.values()].some((e) => Math.hypot(p.x - e.x, p.y - e.y) < r + 0.004 && p.z < e.h && p.z + 0.1 * p.s > (e.foot || 0))) place.splice(i, 1); }      // (a pine on the giant, where the mountain's rock stands on it)
    // (nothing grows where the giants' hidden hands come out of the ground beside the screws)
    if (screws.length) for (let i = place.length; i--;) { const p = place[i]; if (['pine', 'stone'].includes(p.part) && HANDS.some((q) => Math.hypot(p.x - q.x, p.y - q.y) < 0.105 + 0.032 * p.s)) place.splice(i, 1); }
    for (let i = place.length; i--;) if (place[i].part === 'pine' && underBridge(place[i])) place.splice(i, 1);      // (the slabs come down there)
    for (const t of c.trees || []) if (t) for (const [s, d, size] of [[0.052, 0.016, 0.26], [0.063, 0.003, 0.17]]) put('pine', ...Tw.treePoint(t, s, d, 0.058), 7 * s, size);      // (two small ones on each hollow tree)
    return { map: c.map, course: c, bridges: ways.bridges || [], rings: rings(c), bellies, stone, bare, glow, place, giants, tracks, ways, roads, giantFar, screws, columns: [...cols.values(), ...hung.values(), ...taken.values()].map((e) => (shutIn.has(key(e.i, e.j)) && !e.foot ? Object.assign(e, { shut: true }) : e)) };
  }

  // what a whole breath does to a point p of belly q's stretch with the normal n, h over the table: it goes up, and its normal leans back -> [m, x, y, z]
  function risen(q, p, n, h) {
    const [u] = into(q, p[0], p[1]), B = q.course, f = (u * q.s) / B.len + 0.5, [up, g] = Be.bellyRise(B, q.z + u * q.s * q.slope, f, h), [co, si] = pose(q), sc = q.side ? -1 : 1; if (!up) return [0, 0, 0, 0];
    const m = [n[0] - g * co * n[2], n[1] - g * si * n[2], n[2]], l = Math.hypot(...m) || 1; return [sc * up, ...m.map((v, j) => v / l - n[j])];
  }
  function bellies(L, part) {
    const o = { ...list(), rise: [] }, edge = L.course.table.hy - 0.003;
    for (const q of L.bellies) {
      const [co, si] = pose(q), at = [], P = []; for (let k = 0; k < part.p.length; k += 3) { const [x, y] = outOf(q, part.p[k], part.p[k + 1]); P.push([x, Math.max(-edge, Math.min(edge, y)), q.z + q.s * (part.p[k + 2] + part.p[k] * q.slope)]); }
      for (let k = 0; k < part.i.length; k += 3) {
        const f = [0, 1, 2].map((j) => part.i[k + j]); if (f.every((v) => P[v][2] <= 0)) continue;
        for (const v of f) o.i.push(at[v] ??= (() => { const p = P[v], a = part.n.slice(3 * v, 3 * v + 3), n = [co * a[0] - si * a[1], si * a[0] + co * a[1], a[2]]; o.p.push(p[0], p[1], Math.max(0, p[2])); o.n.push(...n); o.t.push(part.t[2 * v], part.t[2 * v + 1]); o.rise.push(...risen(q, p, n, p[2])); return o.p.length / 3 - 1; })());
      }
    }
    return o;
  }
  function riseOf(L, P, N) {
    const out = new Float32Array((P.length / 3) * 4); if (!L.bellies.length) return out;
    for (let k = 0; k < P.length; k += 3) for (const q of L.bellies) { const [u, v] = into(q, P[k], P[k + 1]), x = u * q.s; if (Math.abs(x) > q.course.len / 2 || Math.abs(v * q.s) > WALL + 0.002 || P[k + 2] < q.z + x * q.slope - C.FLOOR_T - 0.004) continue; out.set(risen(q, [P[k], P[k + 1]], N ? [N[k], N[k + 1], N[k + 2]] : [0, 0, 1], 9), (k / 3) * 4); }
    return out;
  }

  // The pieces of the giants that are set into the land. They are as deep as the highest lane asks, so what comes to lie under the table is left out; and where a lane runs
  // past an arm's foot, the foot stands just behind the outside of that lane's wall, however the two lanes cross on this table. An arm's top goes up and down with the road on it.
  // The arm that holds a lane from below ('arm'), the hands under a plaza ('cradle') and its round of runes have nothing to do with the other lane.
  const FREE = ['reach', 'giant', 'cradle', 'round'], lean = (L, q, x, y, z) => (FREE.includes(q.part) ? 0 : (K.locate(L.course, q.side, [x, y, q.z]).z - q.z) * clamp(1 + z / 0.12));
  function limbs(L, part) {
    const o = { p: [], n: [], t: [], i: [] }, KEEP = WALL + 0.0004;
    for (const q of L.giants) {
      if (q.part === 'giant') continue;
      const m = part(q.part), [co, si] = pose(q), at = [], V = [], f_ = q.flip ? -1 : 1;
      // a corner: how high it is over the top of the other lane's walls there, where it belongs when it is lower than that, and how high it must stay over the lane for a boulder
      const corner = (p, n, t, u) => { const k = ['arm', 'cradle', 'round'].includes(q.part) ? { d: 9, z: -9, sd: 0, dir: [0, 0] } : K.locate(L.course, 1 - q.side, p); return { p, n, t, u, up: p[2] - k.z - TOP, least: k.d < HALF - 0.001 ? k.z + 0.032 : -9, by: k.d < KEEP ? (q.part === 'arm_up' || (q.part === 'reach' && u < 0) ? -1 : 1) * KEEP - k.sd : 0, dir: k.dir, at: [] }; };
      const add = (v, low) => (v.at[low] ??= (o.p.push(v.p[0] - low * v.dir[1] * v.by, v.p[1] + low * v.dir[0] * v.by, low ? v.p[2] : Math.max(v.p[2], v.least)), o.n.push(...v.n), o.t.push(...v.t), o.p.length / 3 - 1));
      for (let k = 0; k < m.p.length; k += 3) {
        const [x, y] = outOf(q, m.p[k], m.p[k + 1]);
        V.push(corner([x, y, q.z + m.p[k + 2] * q.s + lean(L, q, x, y, m.p[k + 2])], [co * f_ * m.n[k] - si * m.n[k + 1], si * f_ * m.n[k] + co * m.n[k + 1], m.n[k + 2]], m.t.slice((k / 3) * 2, (k / 3) * 2 + 2), m.p[k]));
      }
      for (let k = 0; k < m.i.length; k += 3) {
        const f = [0, 1, 2].map((j) => V[m.i[k + j]]);
        if (f.every((v) => v.p[2] <= 0)) continue;
        for (const low of [0, 1]) {                                                             // (cut in two along the top of that wall: the upper piece rests on it, the lower one stands behind it)
          const side = (v) => (low ? v.up < 0 : v.up >= 0), P = [];
          f.forEach((v, j) => {
            const w = f[(j + 1) % 3]; if (side(v)) P.push(v);
            if (side(v) === side(w)) return;
            const [a, b] = m.i[k + j] < m.i[k + ((j + 1) % 3)] ? [v, w] : [w, v], e = `${Math.min(m.i[k + j], m.i[k + ((j + 1) % 3)])},${Math.max(m.i[k + j], m.i[k + ((j + 1) % 3)])}`, g = a.up / (a.up - b.up), mix = (x, y) => x.map((c, i) => lerp(c, y[i], g));
            P.push((at[e] ??= corner(mix(a.p, b.p), mix(a.n, b.n), mix(a.t, b.t), lerp(a.u, b.u, g))));
          });
          for (let j = 1; j < P.length - 1; j++) o.i.push(add(P[0], low), add(P[q.flip ? j + 1 : j], low), add(P[q.flip ? j : j + 1], low));
        }
      }
    }
    return o;
  }

  // Hands and blocks must not go through what they see: the giants (models/solid.js, made from the same model), the columns, the pines on the ground
  // and the standing stones, as boxes. A column is a box as wide as its place in the grid, so there are no gaps between them.
  function solids(L, course) {
    const S = require('./models/solid.js').SOLID, t = course.table, out = [], r = KIT.column.r;
    const box = (x, y, hx, hy, h, yaw, foot = 0) => out.push({ kind: 'scenery', size: [2 * hx, 2 * hy, h - foot], p: K.toCommon(course, [x, y, (h + foot) / 2]), q: Q.fromAxisAngle([0, 0, 1], t.ang + yaw) });
    const track = L.tracks.flatMap((W) => W.P);
    for (const g of L.giants) for (const [x, y, lx, ly, top] of g.part === 'round' ? [] : S[L.map][g.part]) {
      const [X, Y] = outOf(g, x, y), hx = lx * g.s, hy = ly * g.s; let h = g.z + top * g.s + lean(L, g, X, Y, top);
      if (g.part === 'giant') {
        if (track.some((p) => Math.abs(p[0] - X) < hx + TRACK.half && Math.abs(p[1] - Y) < hy + TRACK.half)) continue;      // (the way into the ear stays open)
        if (L.bellies.length) for (const W of L.ways) for (let d = 0; d < W.len; d += 0.01) { const p = W.at(d, 0, 0); if (p[2] > C.FLOOR_T + 0.004 && Math.hypot(Math.max(0, Math.abs(p[0] - X) - hx), Math.max(0, Math.abs(p[1] - Y) - hy)) < WALL) h = Math.min(h, p[2] - C.FLOOR_T - 0.0005); }      // (below the big drop the road runs low over a knee)
        if (h > 0.004) box(X, Y, hx, hy, h, 0); continue;
      }
      // (an arm ends under the lanes it reaches: the lane it carries, and the other one's walls beside its feet)
      for (const W of L.ways) for (let d = 0; d < W.len; d += 0.01) { const p = W.at(d, 0, 0), [u, v] = into(g, p[0], p[1]), a = Math.max(0, Math.abs(u - x) - lx) * g.s, b = Math.max(0, Math.abs(v - y) - ly) * g.s; if (Math.hypot(a, b) < WALL) h = Math.min(h, p[2] - C.FLOOR_T - 0.0005); }
      if (course.ramp) for (const D of L.roads) for (const p of D) if (Math.hypot(Math.max(0, Math.abs(p[0] - X) - hx), Math.max(0, Math.abs(p[1] - Y) - hy)) < 0.045) h = Math.min(h, p[2] - C.FLOOR_T - 0.0005);
      if (h > 0.004) box(X, Y, hx, hy, h, g.yaw);
    }
    // (columns in a row that are about as high make one box, on a high course less exactly; those deep under a lane nobody can reach, unless they hang: a hand comes from below)
    const high = Math.max(1, course.height), stacks = [], rows = new Map(); for (const c of L.columns) if (!c.shut && !c.bored && (c.d > 0.022 || c.foot)) { const i = `${c.i},${!!c.foot}`; rows.has(i) || rows.set(i, []); rows.get(i).push(c); }
    for (const row of rows.values()) for (let a = 0, b; a < row.length; a = b) {
      let lo = row[a].h, hi = lo, foot = row[a].foot || 0, most = foot;
      for (b = a + 1; b < row.length && row[b].j === row[b - 1].j + 1; b++) { const l = Math.min(lo, row[b].h), u = Math.max(hi, row[b].h); if (u - l > (foot ? 0.028 : 0.008) * high || Math.max(most, row[b].foot || 0) - Math.min(foot, row[b].foot || 0) > 0.04) break; lo = l; hi = u; foot = Math.min(foot, row[b].foot || 0); most = Math.max(most, row[b].foot || 0); }
      stacks.push([row[a].x, (row[a].y + row[b - 1].y) / 2, 0.75 * r, ((b - a) * Math.sqrt(3) * r) / 2, foot ? lo : (lo + hi) / 2, (foot + most) / 2, row.slice(a, b).some((e) => Tw.treeBore(course, e.x, e.y, 1.9 * r).length)]);
    }
    // (a mountain has many: rows side by side that are as long and about as high make one box too, as high as the lowest of them)
    for (const [i, s] of stacks.entries()) {
      if (!s) continue; let [x, y, X, Y, h, foot, near] = s, a = x - X, b = x + X, lo = y - Y, hi = y + Y, most = h;
      if (near || !(L.screws || []).length) { box(x, y, X, Y, h, 0, foot); continue; }
      for (let j = i + 1; j < stacks.length; j++) {
        const q = stacks[j]; if (!q || q[6] || Math.abs(q[0] - q[2] - b) > 1e-6 || Math.abs(q[1] - y) > r || Math.abs(q[3] - Y) > r || Math.max(most, q[4]) - Math.min(h, q[4]) > 0.012 * high || Math.abs(q[5] - foot) > 0.02) continue;
        b = q[0] + q[2]; lo = Math.min(lo, q[1] - q[3]); hi = Math.max(hi, q[1] + q[3]); most = Math.max(most, q[4]); h = Math.min(h, q[4]); stacks[j] = null;
      }
      box((a + b) / 2, (lo + hi) / 2, (b - a) / 2, (hi - lo) / 2, h, 0, foot);
    }
    for (const w of L.screws || []) box(w.x, w.y, w.r + 0.002, w.r + 0.002, w.z1 - 0.001, w.yaw);      // (the whole shaft: nothing gets into a screw)
    for (const p of L.place) if (S[p.part] && p.part !== 'giant' && (p.z === 0 || p.ward !== undefined)) box(p.x, p.y, S[p.part][0] * p.s, S[p.part][1] * p.s, p.z + S[p.part][2] * p.s, p.yaw, p.z);
    return out;
  }

  Object.assign(T, { landscape, postStone, pillars, laneStrips, bellies, riseOf, risen, limbs, solids, screwShape, bridgePose, bridgePoint, tools });
})(typeof module !== 'undefined' ? module.exports : (globalThis.TUMBLE = globalThis.TUMBLE || {}));
