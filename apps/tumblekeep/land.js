// The look of a map on the table in use (STYLE.md): its lanes, walls, columns and ground as plain lists of points, built along the paths of
// fitCourse() for exactly this table, and where each ready-made piece of the kit (models/kit.glb) stands. Nothing is ever stretched: a bigger
// table gets longer lanes, more columns and more ground. All of it is worked out from the table and the map alone, so every page builds the
// same land (Rule 1): no Math.random(), only `chance`, worked out from a place in a grid. It is only the look: the physics is course.js.
//   landscape(table, mapId, height) -> null (this map has no giants yet: draw.js keeps its plain boxes) | { stone, glow: [orange, blue], place, giants, course }
//     in metres, in the table's own frame (x along its long side, z up from its top), so it does not change when the table is moved or turned
//     stone: { p, n, t, c, i }: points, normals, places in the texture, shade, triangles. glow: { p, c, i }, a brightness a point
//     shortcut: no plazas and no side routes yet, which only the fork has; add them when the fork gets its giants
//     place: [{ part, x, y, z, yaw, s, glow, gate }]: pieces of the kit; glow: the side (0, 1) a shining piece belongs to; gate: the side whose
//       gate's doors or eye it is (they move when the gate falls)
//   solids(landscape, course) -> the scenery as plain boxes for the physics, { kind: 'scenery', size, p, q } in the common frame (the host only)
// No THREE, no DOM.
(function (T) {
  const node = typeof module !== 'undefined', K = node ? require('./course.js') : T, KIT = (node ? require('./models/kit.js') : T).KIT, MP = node ? require('./maps.js') : T;
  // shortcut: both giants are the same one turned, so the fork (its halves are mirrored) needs a mirrored giant in model.js first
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
  function strips(o, W, parts, has, lowest) {
    for (let i = 0; i < W.P.length - 1; i++) {
      const d = [W.cum[i], W.cum[i + 1]], n = W.n[i];
      for (const s of parts) {
        if (!has(i, s.rail || 0)) continue;
        const floor = !s.rail && s.out === 0, z = floor ? lowest : 0, P = [W.at(d[0], s.a[0], s.a[1], z), W.at(d[0], s.b[0], s.b[1], z), W.at(d[1], s.b[0], s.b[1], z), W.at(d[1], s.a[0], s.a[1], z)];
        const u = d.map((x) => x / KIT.lane.len), g = (W.P[i + 1][2] - W.P[i][2]) / (d[1] - d[0]);
        quad(o, P, s.out ? [n[0] * s.out, n[1] * s.out, 0] : [-g * n[1], g * n[0], 1], [[u[0], s.v[0]], [u[0], s.v[1]], [u[1], s.v[1]], [u[1], s.v[0]]], 1);
      }
    }
  }

  // ---- the giant's outline from above: how far a place is from it (metres, in the giant's own frame), or how deep under it (less than 0)
  const g = KIT.giant, edge = [];
  const over = (i, j) => j >= 0 && j < g.rows.length && g.rows[j][i] === '#';
  g.rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (over(i, j) && !(over(i - 1, j) && over(i + 1, j) && over(i, j - 1) && over(i, j + 1))) edge.push([g.at[0] + (i + 0.5) * g.cell, g.at[1] + (j + 0.5) * g.cell]); });
  const giantAt = (x, y) => { const i = Math.floor((x - g.at[0]) / g.cell), j = Math.floor((y - g.at[1]) / g.cell); let d = 81; for (const e of edge) d = Math.min(d, (x - e[0]) ** 2 + (y - e[1]) ** 2); d = Math.sqrt(d); return over(i, j) ? -d : Math.max(0, d - g.cell * 0.7); };

  const RUNES = [[[[0, 3, 0, 19], [0, 19, 5, 13]], [[-3, 3, -3, 19], [-3, 11, 4, 19], [-3, 11, 4, 3]], [[0, 3, 0, 19], [-4.5, 14, 4.5, 8]], [[-4, 3, 0, 19], [0, 19, 4, 3]]],
    [[[-4, 3, -4, 19], [4, 3, 4, 19], [-4, 14, 4, 8]], [[0, 3, 0, 19], [-4.5, 19, 0, 12], [4.5, 19, 0, 12]], [[-3.5, 19, 3.5, 11], [3.5, 11, -3.5, 3]], [[-4, 3, 4, 19], [-4, 19, 4, 3]]]];      // (mm along the wall and up it; each side its own)

  // a line of light along a wall
  function edgeLine(glow, k, W, y, h, w, has = () => true) { for (let i = 0; i < W.P.length - 1; i++) if (has(i)) { const a = W.cum[i], b = W.cum[i + 1]; quad(glow[k], [W.at(a, y - w, h), W.at(b, y - w, h), W.at(b, y + w, h), W.at(a, y + w, h)], [0, 0, 1], null, 1); } }
  // a course's lanes, with the rails fitCourse() gave them, and each side's line and runes -> the two paths
  function laneStrips(c, stone, glow) {
    const near = (kind, k, x, y) => c.fixtures.some((f) => f.kind === kind && f.side === k && Math.hypot(f.p[0] - x, f.p[1] - y) < 0.004);      // (a box on a steep ramp leans a little off its path)
    return c.lanes.map((l, k) => {
      const W = way(l.main, 0.005), o = HALF + C.RAIL_T / 2;
      const has = l.main.slice(1).map((b, i) => { const a = l.main[i], n = W.n[i], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; return { 0: near('floor', k, m[0], m[1]), 1: near('rail', k, m[0] + n[0] * o, m[1] + n[1] * o), [-1]: near('rail', k, m[0] - n[0] * o, m[1] - n[1] * o) }; });
      strips(stone, W, LANE, (i, r) => has[i][r], LIFT);
      const back = [W.P[0][0] - W.P[1][0], W.P[0][1] - W.P[1][1], 0], bl = Math.hypot(...back);     // the open end, at the start
      for (const [y0, y1, h] of [[-WALL, -HALF, TOP], [-HALF, HALF, 0], [HALF, WALL, TOP]]) quad(stone, [W.at(0, y0, -C.FLOOR_T), W.at(0, y1, -C.FLOOR_T), W.at(0, y1, h), W.at(0, y0, h)], back.map((v) => v / bl), [[y0 * 1.1, V[0]], [y1 * 1.1, V[0]], [y1 * 1.1, row(0, (h + C.FLOOR_T) / tall)], [y0 * 1.1, row(0, (h + C.FLOOR_T) / tall)]], 0.8);
      const n = Math.round(W.len / (KIT.lane.len / 30));
      for (const s of [1, -1]) {
        edgeLine(glow, k, W, s * (HALF + C.RAIL_T / 2), TOP + 0.0003, 0.0018, (i) => has[i][s]);
        for (let i = 1; i < n; i += 3) {
          const d = (W.len * (i + 0.5)) / n, seg = W.cum.findIndex((x) => x > d) - 1, nn = W.n[seg], floor = W.at(d, 0, 0)[2];
          if (!has[seg][s] || floor < 0.001) continue;
          for (const [x0, z0, x1, z1] of RUNES[k][Math.floor(i / 3) % 4]) { const L = Math.hypot(x1 - x0, z1 - z0), a = -(z1 - z0) / L, b = (x1 - x0) / L; quad(glow[k], [[x0 + a, z0 + b], [x1 + a, z1 + b], [x1 - a, z1 - b], [x0 - a, z0 - b]].map(([x, z]) => W.at(d + (x * s) / 1000, s * (WALL + 0.0003), z / 1000)), [nn[0] * s, nn[1] * s, 0], null, 0.9); }
        }
      }
      return W;
    });
  }

  function landscape(table, mapId, height = 1) {
    const corner = MP.mapById(mapId).giant;
    const c = corner && K.fitCourse(table && { cx: 0, cy: 0, ang: 0, z: 0, hx: table.hx, hy: table.hy }, mapId, height);
    if (!c) return null;
    const { hx, hy } = c.table, mirror = MP.mapById(mapId).sym === 'mirror', flip = mirror ? (p) => [-p[0], p[1]] : (p) => [-p[0], -p[1]];
    const stone = list(), glow = [list(), list()], place = [], giants = [];
    const put = (part, x, y, z, yaw = 0, s = 1, side) => place.push({ part, x, y, z, yaw, s, glow: side });

    // the giants, each in its corner of the table, with its life and the pines that grow on it
    const home = [[corner[0] * hx, corner[1] * hy]]; home.push(flip(home[0]));
    const toGiant = (k, x, y) => [(x - home[k][0]) * (k ? -1 : 1), (y - home[k][1]) * (k ? -1 : 1)], fromGiant = (k, x, y) => [home[k][0] + (k ? -x : x), home[k][1] + (k ? -y : y)];
    const giantFar = (x, y) => Math.min(giantAt(...toGiant(0, x, y)), giantAt(...toGiant(1, x, y)));
    for (const k of [0, 1]) {
      giants.push({ x: home[k][0], y: home[k][1], yaw: k ? Math.PI : 0 }); put('life', ...home[k], 0, k ? Math.PI : 0, 1, k);
      for (const t of g.pines) put('pine', ...fromGiant(k, t[0], t[1]), t[2], t[4] + (k ? Math.PI : 0), t[3]);
    }

    const ways = laneStrips(c, stone, glow), line = (...a) => edgeLine(glow, ...a);

    // each side's gate, at the end of the lane that comes at it, and behind it the track into its giant's ear (the attacker's lane goes on)
    const tracks = [0, 1].map((k) => {
      const P = c.lanes[1 - k].main, e = P[P.length - 1], b = P[P.length - 2], l = Math.hypot(e[0] - b[0], e[1] - b[1]), u = [(e[0] - b[0]) / l, (e[1] - b[1]) / l], yaw = Math.atan2(u[1], u[0]), at = (v) => [e[0] + u[0] * v[0] - u[1] * v[1], e[1] + u[1] * v[0] + u[0] * v[1], v[2]];
      put('gate', e[0], e[1], 0, yaw); put('marks', e[0], e[1], 0, yaw, 1, k);
      put('door_left', ...at(KIT.gate.left), yaw); put('door_right', ...at(KIT.gate.right), yaw); put('eye', ...at(KIT.gate.eye), yaw, 1, k); for (const p of place.slice(-3)) p.gate = k;
      const t = c.tracks[k], W = K.trackWay(t.P.map((v) => [v[0], v[1], FLOOR])); W.r = t.r; strips(stone, W, NARROW, () => true, FLOOR);
      for (const r of [1, -1]) line(1 - k, W, r * (q.half + q.wall) / 2, q.top + 0.0003, 0.0014);
      return W;
    });

    // places along the lanes and the tracks, to measure from
    const dots = (W, step) => { const out = []; for (let d = 0; d < W.len; d += step) out.push(W.at(d, 0, 0)); out.push(W.at(W.len, 0, 0)); return out; };
    const lanes = ways.map((W) => dots(W, 0.006)), trackDots = tracks.flatMap((W) => dots(W, 0.006));
    const nearest = (D, x, y) => { let b = 1e9, z = 0; for (const p of D) { const d = (p[0] - x) ** 2 + (p[1] - y) ** 2; if (d < b) { b = d; z = p[2]; } } return [Math.sqrt(b), z]; };

    // the shelves, each with its trays; the stick moves, so draw.js places that itself
    for (const k of [0, 1]) { const sh = c.shelves[k]; put('shelf', sh.p[0], sh.p[1], 0, sh.yaw); for (const t of [c.trays[k].fixed, c.trays[k].loose]) put('tray', t[0], t[1], 0, sh.yaw); }

    // basalt columns on a six-sided grid from the table's middle: up to the lanes they carry, and lower the further they stand from them
    const r = KIT.column.r, up = Math.sqrt(3) * r, cols = new Map(), key = (i, j) => `${i},${j}`, odd = (i) => Math.abs(i % 2), middle = (i, j) => [i * 1.5 * r, (j + 0.5 * odd(i)) * up], other = mirror ? (i, j) => [-i, j] : (i, j) => [-i, -j - odd(i)];
    const steep = 1.9 * Math.max(1, c.rise / 0.15);                                          // (a higher course stands on steeper hills, not on wider ones)
    const ni = Math.floor((hx - 0.02) / (1.5 * r)), nj = Math.floor(hy / up);
    const first = (i, j) => { const o = other(i, j); return i < o[0] || (i === o[0] && j <= o[1]) ? [i, j] : o; };      // (a place and its twin share their chances: both halves are alike)
    for (let i = -ni; i <= ni; i++) for (let j = -nj - 1; j <= nj; j++) {
      const [x, y] = middle(i, j);
      if (Math.abs(y) > hy - 0.02) continue;
      const L = lanes.map((D) => nearest(D, x, y)), low = chance(...first(i, j), 1) * 0.028, under = L.filter(([d]) => d < WALL + r + 0.005).map(([, z]) => z - C.FLOOR_T - 0.0006);
      const h = Math.min(Math.max(...L.map(([d, z]) => (d < 0.055 ? z - C.FLOOR_T - 0.0006 : z - 0.016 - (d - 0.055) * steep - low))), ...under);
      if (h < 0.005 || giantFar(x, y) < r * 0.8 || nearest(trackDots, x, y)[0] < 0.06) continue;
      cols.set(key(i, j), { i, j, x, y, h, d: Math.min(L[0][0], L[1][0]) });
    }
    const under = (x, y) => Math.min(...lanes.map((D) => nearest(D.slice(6, -6), x, y)[0])) < 0.03;                     // (really under a lane, not just past its open end: that left a hole there)
    const hex = (x, y, k) => [x + r * Math.cos((Math.PI / 3) * k), y + r * Math.sin((Math.PI / 3) * k)];
    for (const { i, j, x, y, h, d } of cols.values()) {
      const o = odd(i), by = [[i + 1, j + o], [i, j + 1], [i - 1, j + o], [i - 1, j + o - 1], [i, j - 1], [i + 1, j + o - 1]].map((n) => (cols.get(key(...n)) || { h: 0 }).h), f = first(i, j), v = Math.floor(chance(...f, 2) * 4) % 4, turn = Math.floor(chance(...f, 3) * 6);
      const shut = by.filter((z) => z > h + 0.004).length;
      if (d > 0.03 || !under(x, y)) quad(stone, [0, 1, 2, 3, 4, 5].map((k) => [...hex(x, y, k), h]), [0, 0, 1], [0, 1, 2, 3, 4, 5].map((k) => on(KIT.column.tops[v], ...hex(0, 0, k + turn))), 1 - 0.09 * shut);
      by.forEach((z, k) => {                                                                  // (only the part of a side that stands above its neighbour)
        if (h - z < 0.001) return;
        const a = hex(x, y, k), b = hex(x, y, k + 1), S = KIT.column.sides[v][(k + turn) % 6], m = (Math.PI / 3) * (k + 0.5), foot = lerp(0.42, 0.8, clamp(z === 0 ? 1 - h / 0.12 : 0.2));
        const light = (v) => lerp(foot, 1 - 0.07 * shut, (v - z) / (h - z));
        for (let t = h; t > z + 1e-6; t -= KIT.column.tall) {                                     // (a side taller than its picture is stacked out of several)
          const l = Math.max(z, t - KIT.column.tall);
          quad(stone, [[...a, l], [...b, l], [...b, t], [...a, t]], [Math.cos(m), Math.sin(m), 0], [on(S, 0, t - l), on(S, r, t - l), on(S, r, 0), on(S, 0, 0)], [light(l), light(l), light(t), light(t)]);
        }
      });
    }
    const columnFar = (x, y) => { let b = 9; const i0 = Math.round(x / (1.5 * r)), j0 = Math.round(y / up); for (let i = i0 - 2; i <= i0 + 2; i++) for (let j = j0 - 2; j <= j0 + 2; j++) { const q_ = cols.get(key(i, j)); if (q_) b = Math.min(b, Math.hypot(q_.x - x, q_.y - y) - r); } return b; };

    // the ground, cut to the table: the kit's square over and over, darker where something stands on it, left out where nobody can see it
    const cut = (h) => { const out = []; for (let v = 0; v < h - 1e-6; v += CELL) out.push(v); out.push(h); return out.slice(1).map((x) => -x).reverse().concat(out); };
    const hidden = lanes.map((D) => D.slice(12, -12));                                       // (under a lane, but not under its open end)
    const xs = cut(hx), ys = cut(hy), tile = KIT.ground.size, spots = xs.map((x) => ys.map((y) => {
      const d = Math.min(...lanes.map((D) => nearest(D, x, y)[0])), t = nearest(trackDots, x, y)[0], giant = giantFar(x, y), col = columnFar(x, y);
      const dark = Math.min(lerp(0.5, 1, clamp(giant / 0.045)), lerp(0.5, 1, clamp(col / 0.04)), lerp(0.7, 1, clamp((t - q.wall) / 0.02)));
      return { p: [x, y, Math.min(d, t) < 0.09 ? 0.0003 : LAND], under: d < 0.042 && Math.min(...hidden.map((D) => nearest(D, x, y)[0])) < 0.042, giant, col, dark };
    }));
    for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < ys.length - 1; j++) {
      const S = [spots[i][j], spots[i + 1][j], spots[i + 1][j + 1], spots[i][j + 1]];
      if (S.every((s) => s.under) || S.every((s) => s.giant < -0.03) || S.every((s) => s.col < 0)) continue;
      const at = (v) => Math.floor((v + 1e-9) / tile) * tile, ox = at(Math.min(S[0].p[0], S[1].p[0])), oy = at(Math.min(S[0].p[1], S[3].p[1]));
      quad(stone, S.map((s) => s.p), [0, 0, 1], S.map((s) => on(KIT.ground.uv, s.p[0] - ox, s.p[1] - oy)), S.map((s) => s.dark));
    }

    // pines and a few standing stones where there is room: they say how big the giants are
    const G = 0.065, wi = Math.floor(hx / G), wj = Math.floor(hy / G), often = 0.6 * Math.sqrt(Math.min(1, 0.245 / (hx * hy)));      // (a bigger table has more of them, but thinner spread: the whole map stays light)
    for (let i = -wi; i <= wi; i++) for (let j = -wj; j <= wj; j++) {
      const t = mirror ? [-i, j] : [-i, -j];
      if (i > t[0] || (i === t[0] && j >= t[1])) continue;
      const a = chance(i, j, 4), x = (i + chance(i, j, 5) * 0.8 - 0.4) * G, y = (j + chance(i, j, 6) * 0.8 - 0.4) * G;
      if (a > often || Math.abs(x) > hx - 0.02 || Math.abs(y) > hy - 0.02 || Math.min(...lanes.map((D) => nearest(D, x, y)[0])) < 0.072 || nearest(trackDots, x, y)[0] < 0.06 || giantFar(x, y) < 0.012 || columnFar(x, y) < 0.012) continue;
      const yaw = chance(i, j, 7) * 6.28, s = 0.3 + 0.32 * chance(i, j, 8), part = a < 0.05 ? 'stone' : 'pine';
      put(part, x, y, 0, yaw, s); put(part, ...flip([x, y]), 0, mirror ? Math.PI - yaw : yaw + Math.PI, s);
    }
    return { course: c, stone, glow, place, giants, tracks, ways, giantFar, columns: [...cols.values()] };
  }

  // Hands and blocks must not go through what they see: the giants (models/solid.js, made from the same model), the columns, the pines on the ground
  // and the standing stones, as boxes. A column is a box as wide as its place in the grid, so there are no gaps between them.
  function solids(L, course) {
    const S = require('./models/solid.js').SOLID, t = course.table, Q = require('../../engine/client/index.js').physics.quat, out = [], r = KIT.column.r;
    const box = (x, y, hx, hy, h, yaw) => out.push({ kind: 'scenery', size: [2 * hx, 2 * hy, h], p: K.toCommon(course, [x, y, h / 2]), q: Q.fromAxisAngle([0, 0, 1], t.ang + yaw) });
    const track = L.tracks.flatMap((W) => W.P);
    for (const g of L.giants) for (const [x, y, hx, hy, h] of S.giant) {
      const s = g.yaw ? -1 : 1, X = g.x + s * x, Y = g.y + s * y;
      if (track.some((p) => Math.abs(p[0] - X) < hx + TRACK.half && Math.abs(p[1] - Y) < hy + TRACK.half)) continue;      // (the way into the ear stays open)
      box(X, Y, hx, hy, h, 0);
    }
    // (columns in a row that are about as high make one box; those deep under a lane nobody can reach)
    const rows = new Map(); for (const c of L.columns) if (c.d > 0.022) { rows.has(c.i) || rows.set(c.i, []); rows.get(c.i).push(c); }
    for (const row of rows.values()) for (let a = 0, b; a < row.length; a = b) {
      let lo = row[a].h, hi = lo;
      for (b = a + 1; b < row.length && row[b].j === row[b - 1].j + 1; b++) { const l = Math.min(lo, row[b].h), u = Math.max(hi, row[b].h); if (u - l > 0.008) break; lo = l; hi = u; }
      box(row[a].x, (row[a].y + row[b - 1].y) / 2, 0.75 * r, ((b - a) * Math.sqrt(3) * r) / 2, (lo + hi) / 2, 0);
    }
    for (const p of L.place) if (S[p.part] && p.part !== 'giant' && p.z === 0) box(p.x, p.y, S[p.part][0] * p.s, S[p.part][1] * p.s, S[p.part][2] * p.s, p.yaw);
    return out;
  }

  Object.assign(T, { landscape, laneStrips, solids });
})(typeof module !== 'undefined' ? module.exports : (globalThis.TUMBLE = globalThis.TUMBLE || {}));
