// The falling road: behind a boulder that rolled over its button the road drops away, step by step and ever faster, and the hole runs after it. Caught, it falls and is lost; what stands or lies there goes too. After a while the
// steps come up again, the first one first. What each function is: base.js.
(function (T) {
  const node = typeof module !== 'undefined', K = node ? require('../course.js') : T, B = node ? require('./base.js') : T, X = K.C.TRAP, R = 0.015, G = 9.81, SIDES = ['orange', 'blue'];
  // The hole is at the end of its road about when a boulder that nobody pushes is there: END of the time a clean run's speed u needs from the rim of the button on (there it presses it); a bend counts as BEND m more a radian (it hits the wall there). It begins WAIT of that time after
  // the button, but never under a boulder that has just come over that, and at FROM of its middle speed. Measured on Jolt at every place. (No timing parts all who push 0.4 s after the button from those who do not: on less than 0.65 s of road that gains them about 1 cm.)
  // STEP: m of road each. DOWN s after the last one they come up again, one every UP s.
  // PAST: how far past its place it reaches at most; DEEP: how far the steps sink; every trap keeps X.r round the places of the others
  const ROAD = { END: 0.95, BEND: 0.05, WAIT: 0.5, FROM: 0.6, STEP: 0.035, DOWN: 5, UP: 0.08, PAST: 0.15, DEEP: 0.05 };

  // the stretch of road it takes down: from just behind its button (or behind the last thing of another place that lies between: its ring, the hole its mouth spits out of; or behind the tall stones under a big drop) to a little past its place
  function fallOf(c, k, { i, at }) {
    const x = c.traps[k][i].at, others = c.traps[k].flatMap((y, j) => (j === i ? [] : [y.at, y.out.at])), ends = others.filter((y) => y > x).map((y) => y - X.r - 0.004); let to = x + X.r;
    while (to + 0.005 <= Math.min(x + ROAD.PAST, ...ends) && K.clearRoad(c, k, to + 0.005, 0.01)) to += 0.005;
    return [Math.max(at + X.button + 0.003, ...others.filter((y) => y > at && y < x).map((y) => y + X.r + 0.004), ...(c.drops.length && c.drops[k].land < x ? [c.drops[k].land + 0.004] : [])), to];
  }
  const fallSteps = ([a, b]) => Math.max(2, Math.round((b - a) / ROAD.STEP));
  // where its steps meet, along the road: every STEP or so, but where the road bends anyway if that is near (it is made of straight pieces: so the drawing cuts far fewer of them)
  function fallEnds(c, k, st) {
    const n = fallSteps(st), l = c.lanes[k], bends = l.side ? l.cumSide : l.cumMain, step = (st[1] - st[0]) / n;
    return [...Array(n + 1).keys()].map((i) => { const d = st[0] + step * i, b = bends.reduce((x, y) => (Math.abs(y - d) < Math.abs(x - d) ? y : x)); return i && i < n && Math.abs(b - d) < 0.32 * step ? b : i === n ? st[1] : d; });
  }
  // when the first of its steps goes and when the last one is gone, in s after its button. u: a clean run's speed on this map (m/s)
  function fallTime(c, k, x, u) {
    const st = fallOf(c, k, x), l = c.lanes[k], P = l.side || l.main, cum = l.side ? l.cumSide : l.cumMain, way = (i) => Math.atan2(P[i + 1][1] - P[i][1], P[i + 1][0] - P[i][0]); let bend = 0;
    for (let i = 1; i < P.length - 1; i++) if (cum[i] > x.at && cum[i] < st[1]) { const a = way(i) - way(i - 1); bend += Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); }
    const end = (ROAD.END * (st[1] - x.at + X.button + ROAD.BEND * bend)) / u; return [Math.min(0.75 * end, Math.max(ROAD.WAIT * end, (st[0] - x.at + (2 * (st[1] - st[0])) / fallSteps(st)) / u + 0.05)), end];
  }
  // s seconds after its button, with n steps: [how many are gone, how many of them are back]
  function fallAt(s, n, [begin, end]) {
    const t = (s - begin) / (end - begin); if (t < 0) return [0, 0];
    return [Math.min(n, 1 + Math.floor((ROAD.FROM + (1 - ROAD.FROM) * t) * t * n)), Math.max(0, Math.min(n, Math.ceil((s - end - ROAD.DOWN) / ROAD.UP)))];
  }

  // ---- how it is drawn: the road that lies there, cut into its steps by planes across it, each step a piece of its own with dark ends, and the walls of the hole they leave.
  // Its points are [x, y, z, u, v, shade] here. split(P, plane) -> [the part of P before the plane, the part behind it] (null: there is none)
  function split(P, { o, n }) {
    const s = P.map((p) => { const d = (p[0] - o[0]) * n[0] + (p[1] - o[1]) * n[1]; return Math.abs(d) < 1e-6 ? 0 : d; });
    return [-1, 1].map((e) => { const out = []; if (!s.some((d) => d * e > 0)) return null; P.forEach((p, i) => { const j = (i + 1) % P.length; if (s[i] * e >= 0) out.push(p); if (s[i] * s[j] < 0) out.push(p.map((v, m) => v + ((P[j][m] - v) * s[i]) / (s[i] - s[j]))); }); return out.length > 2 ? out : null; });
  }
  const bent = ([a, b, c, d]) => { if (!d) return false; const [u, v, w] = [b, c, d].map((p) => [0, 1, 2].map((m) => p[m] - a[m])), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; return Math.abs(n[0] * w[0] + n[1] * w[1] + n[2] * w[2]) > 0.0004 * Math.hypot(...n); };
  // every flat piece of a list (land.js `quad` puts its points one after another): f(where its triangles are in `i`, its points, the way it looks)
  function flats(o, { box, spine }, f) {
    for (let q = 0, e; q < o.i.length; q = e) {
      const r = o.i[q]; for (e = q + 3; o.i[e] === r; ) e += 3; const N = (e - q) / 3 + 2, lo = [9, 9, 9], hi = [-9, -9, -9]; for (let j = 3 * r; j < 3 * (r + N); j += 3) for (let m = 0; m < 3; m++) { const v = o.p[j + m]; if (v < lo[m]) lo[m] = v; if (v > hi[m]) hi[m] = v; }
      if (lo[0] > box[2] || hi[0] < box[0] || lo[1] > box[3] || hi[1] < box[1] || !spine.some((p) => lo[0] < p[0] + 0.075 && hi[0] > p[0] - 0.075 && lo[1] < p[1] + 0.075 && hi[1] > p[1] - 0.075 && lo[2] < p[2] + 0.06 && hi[2] > p[2] - ROAD.DEEP - 0.02)) continue;
      const P = [...Array(N).keys()].map((j) => { const m = r + j; return [...o.p.slice(3 * m, 3 * m + 3), ...(o.t.length ? o.t.slice(2 * m, 2 * m + 2) : [0, 0]), o.c[3 * m]]; }), way = o.t.length ? o.n.slice(3 * r, 3 * r + 3) : null, where = [...Array(N - 2).keys()].map((j) => q + 3 * j);
      if (bent(P)) where.forEach((w, j) => f([w], [P[0], P[j + 1], P[j + 2]], way)); else f(where, P, way);      // (a twisted one: each of its triangles by itself, or it would lie a little differently once it is cut)
    }
  }
  function cut(t, L, k, st) {
    const c = L.course, W = (L.ways.sides || L.ways)[k], own = c.lanes[k].side ? c.lanes[k].cumSide : c.lanes[k].cumMain, more = W.len - own[own.length - 1], V = t.KIT.lane.v, len = t.KIT.lane.len, low = -K.C.FLOOR_T, at = (d, y, h = 0) => W.at(d + more, y, h);
    const across = (d) => { const a = at(d, t.WALL), b = at(d, -t.WALL), l = Math.hypot(a[0] - b[0], a[1] - b[1]); return { o: at(d, 0), n: [(a[1] - b[1]) / l, (b[0] - a[0]) / l] }; }, ends = fallEnds(c, k, st), n = ends.length - 1, planes = ends.map(across);
    const steps = ends.slice(1).map(() => ({ stone: t.list(), edge: t.list(), pit: t.list(), hang: t.list(), sunk: t.list(), tops: [] })), rest = { stone: t.list(), edge: t.list() }, hide = { stone: [], glow: [[], []] };
    const spine = [...Array(Math.ceil((st[1] - st[0]) / 0.01) + 1).keys()].map((i) => at(Math.min(st[1], st[0] + 0.01 * i), 0)), box = [0, 1].map((m) => Math.min(...spine.map((p) => p[m])) - 0.075).concat([0, 1].map((m) => Math.max(...spine.map((p) => p[m])) + 0.075)), near = { box, spine };
    const put = (o, P, way) => t.quad(o, P.map((p) => p.slice(0, 3)), way || [0, 0, 1], way ? P.map((p) => [p[3], p[4]]) : null, P.map((p) => p[5])), pieces = (P, by, ds) => {                         // -> what of P lies before the first of these planes, before the next one, ... (only those near it: round a corner a plane goes on into another part of the road)
      const D = P.map((p) => K.onRoad(c, k, p).at), lo = Math.min(...D) - 0.02, hi = Math.max(...D) + 0.02, out = []; let left = P; for (const [i, q] of by.entries()) { const [a, b] = !left || ds[i] > hi ? [left, null] : ds[i] < lo ? [null, left] : split(left, q); out.push(a); left = b; } return out.concat([left]);
    };
    // what of a piece between two places on the road lies on it, up to y beside its middle, and what of it does not
    const beside = (P, q, d0, d1, y) => { const out = []; let inn = P; for (const s of [1, -1]) { const a = at(d0, s * y), b = at(d1, s * y), v = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...v); if (!inn || v[0] * q.n[0] + v[1] * q.n[1] < 1e-4) continue; const [i, o] = split(inn, { o: a, n: [(-s * v[1]) / l, (s * v[0]) / l] }); if (o) out.push(o); inn = i; } return [inn, out]; };      // (in the crook of a square corner the road has no such side)
    const middle = (P) => [0, 1, 2].map((m) => P.reduce((v, p) => v + p[m] / P.length, 0)), wide = c.square && c.square[k] ? 0.072 : t.WALL + 0.002, mine = (P) => { const m = middle(P), s = K.onRoad(c, k, m), h = m[2] - s.z; return s.d < wide && h > low - 0.003 && h < t.TOP + (c.square ? 0.025 : 0.012); };
    // (nobody sees a low road from below: its underside stays)
    const share = (list, name, hid, fits) => flats(list, near, (where, P, way) => {
      if (!fits(P) || (way && way[2] < -0.5 && P[0][2] < 0.1)) return; const stay = [], go = [];
      pieces(P, planes, ends).forEach((q, i) => {
        if (!q) return; if (i === 0 || i > n) { stay.push(q); return; }
        const [inn, out] = !c.square && q.some((p) => K.onRoad(c, k, p).d > wide + 0.003) ? beside(q, planes[i - 1], ends[i - 1], ends[i], t.WALL + 0.001) : [q, []]; stay.push(...out); if (inn && mine(inn)) go.push([inn, i - 1]); else if (inn) stay.push(inn);      // (another road's wall may run into this one's)
      });
      if (!go.length) return; hid.push(...where); for (const q of stay) put(rest[name], q, way); for (const [q, i] of go) { put(steps[i][name], q, way); if (way) shape(steps[i], q, way); }
    });
    // under a step's walls the hole's own go down; where its top ends at a plane, its end face and the hole's end begin
    const dark = (o, a, b, za, zb, way, shade) => { const l = Math.hypot(a[0] - b[0], a[1] - b[1]) / len; t.quad(o, [[a[0], a[1], zb[0]], [b[0], b[1], zb[1]], [b[0], b[1], za[1]], [a[0], a[1], za[0]]], way, [[0, V[0]], [l, V[0]], [l, V[1]], [0, V[1]]], [shade * 0.45, shade * 0.45, shade, shade]); };
    function shape(s, P, way) {
      if (way[2] > 0.5) { s.tops.push(P); return; } if (Math.abs(way[2]) > 0.5) return; const m = middle(P), d = K.onRoad(c, k, m).d; if (d < t.HALF + 0.004 || K.onRoad(c, k, m.map((v, i) => v + 0.003 * way[i])).d < d) return;
      const e = P.map((p, i) => [p, P[(i + 1) % P.length]]).sort((x, y) => x[0][2] + x[1][2] - y[0][2] - y[1][2]).find(([a, b]) => Math.hypot(a[0] - b[0], a[1] - b[1]) > 1e-5); if (e) dark(s.pit, ...e, e.map((p) => p[2]), e.map((p) => p[2] - ROAD.DEEP), way.map((v) => -v), 0.6);
    }
    share(L.stone, 'stone', hide.stone, (P) => P.every((p) => p[4] < V[0] + 1e-4 && p[4] > V[7] - 1e-4)); share(L.glow[k], 'edge', hide.glow[k], () => true);
    // what faces up right under it (the tops of columns) would fill the hole: cut away there. (Not the ground: no hole goes that deep)
    const nodes = [st[0]]; for (const d of [...W.cum.map((v) => v - more).filter((v) => v > st[0] + 1e-4 && v < st[1] - 1e-4), st[1]]) { const a = at(nodes[nodes.length - 1], 0), b = at(d, 0), l = Math.hypot(b[0] - a[0], b[1] - a[1]), bad = W.cum.map((v) => v - more).filter((v) => v > nodes[nodes.length - 1] && v < d).filter((v) => { const p = at(v, 0); return Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) / l > 0.0006; }); if (bad.length) nodes.push(bad[bad.length - 1]); } nodes.push(st[1]);      // (as few pieces as its bends allow)
    const fine = nodes.map(across);
    flats(L.stone, near, (where, P, way) => {
      if (P.every((p) => p[4] < V[0] + 1e-4 && p[4] > V[7] - 1e-4)) return;
      if (Math.abs(way[2]) < 0.5) {                                           // (sides of columns that would stand in the hole; those that look outwards are the rock's own face)
        const m = middle(P), s = K.onRoad(c, k, m), up = Math.max(...P.map((p) => p[2])) - s.z, out = (K.onRoad(c, k, [m[0] + 0.01 * way[0], m[1] + 0.01 * way[1], m[2]]).d - s.d) / 0.01; if (up < -ROAD.DEEP || up > 0.002 || s.d > t.WALL || s.at < st[0] || s.at > st[1] || (s.d > 0.036 && out > 0.7)) return;
        hide.stone.push(...where); if (out > 0.3 || L.columns.some((q) => q.foot && Math.hypot(q.x - m[0], q.y - m[1]) < 0.0165)) { const o = steps[ends.findIndex((e, i) => s.at >= e && s.at <= ends[i + 1])]; put(o.hang, P, way); put(o.sunk, P.map((p) => [p[0], p[1], Math.min(p[2], Math.max(s.z - ROAD.DEEP, Math.min(...P.map((q) => q[2])))), ...p.slice(3)]), way); } return;
      }
      if (way[2] < 0) return; const m = middle(P), h = m[2] - K.onRoad(c, k, m).z; if (h > low + 0.006 || h < -ROAD.DEEP - 0.012 || m[2] < 0.002) return;
      const keep = []; let hit = false; pieces(P, fine, nodes).forEach((q, i) => { if (!q) return; if (!i || i === fine.length) { keep.push(q); return; } const [inn, out] = beside(q, fine[i - 1], nodes[i - 1], nodes[i], t.WALL); keep.push(...out); if (inn) hit = true; });
      if (hit) { hide.stone.push(...where); keep.forEach((q) => put(rest.stone, q, way)); }
    });
    // a road lower than that sinks into the dark, or one would see the table in the hole
    steps.forEach((s, i) => { const [a, b] = [ends[i], ends[i + 1]]; if (Math.min(at(a, 0)[2], at(b, 0)[2]) - ROAD.DEEP < 0.0015) t.quad(s.pit, [at(a, t.WALL + 0.004), at(a, -t.WALL - 0.004), at(b, -t.WALL - 0.004), at(b, t.WALL + 0.004)].map((p) => [p[0], p[1], 0.0012]), [0, 0, 1], [0, 1, 2, 3].map(() => t.pic(0, 0)), 0.02); });
    // the two faces at each plane: [the end of the step behind it, looking back; the end of the one before it, looking on]
    const faces = planes.map((q, i) => {
      const tops = steps[Math.min(i, n - 1)].tops.flatMap((P) => P.map((p, j) => [p, P[(j + 1) % P.length]]).filter((e) => e.every((p) => Math.abs((p[0] - q.o[0]) * q.n[0] + (p[1] - q.o[1]) * q.n[1]) < 2e-6) && Math.hypot(e[0][0] - e[1][0], e[0][1] - e[1][1]) > 1e-4)), z = q.o[2] + low, y = (p) => (p[0] - q.o[0]) * -q.n[1] + (p[1] - q.o[1]) * q.n[0], Y = tops.flat().sort((a, b) => y(a) - y(b));
      return [-1, 1].map((s) => { const way = [q.n[0] * s, q.n[1] * s, 0], end = t.list(), wall = t.list(), sunk = t.list(); for (const [a, b] of tops) dark(end, a, b, [a[2], b[2]], [z, z], way, 0.8); for (const [o, top] of [[wall, z], [sunk, z - ROAD.DEEP]]) if (Y.length) dark(o, Y[0], Y[Y.length - 1], [top, top], [z - ROAD.DEEP, z - ROAD.DEEP], way, 0.55); return { end, wall, sunk }; });
    });
    return { n, ends, at, steps, rest, hide, faces };
  }
  // its lines of light: across the road where it begins and where it ends, and two short ones at the walls where one step meets the next. (Before its button lies, only from its place on)
  function lines(t, o, at, d, whole, fits = () => true) { const e = whole ? 0.0009 : 0.0006; for (const [a, b] of whole ? [[-t.HALF, t.HALF]] : [[-t.HALF, 0.014 - t.HALF], [t.HALF - 0.014, t.HALF]]) if (whole || fits(a + b > 0 ? b : a)) t.quad(o, [at(d - e, a, 0.0006), at(d + e, a, 0.0006), at(d + e, b, 0.0006), at(d - e, b, 0.0006)], [0, 0, 1], null, 1); }
  // its parts, five for every step, and as many for the still road before the first and behind the last: [the step (`edge`: the light on its walls, in the colour of the side whose road it is; before the first: `land`, what is left of the still pieces that were cut), the hole's walls beside it, the sides of columns that show under it: they shrink out of the hole with it, the hole's end under the step looking back, the same looking on]
  // (kept as long as it lies there: every page makes all traps anew whenever anybody sets one or lays a button)
  const made = new WeakMap(); function pieces(t, L, k, x) { const all = made.get(L) || {}, id = `${k} ${x.i} ${x.at}`; made.set(L, all); return (all[id] ||= shapeOf(t, L, k, x)); }
  function shapeOf(t, L, k, x) {
    if (x.at === null) { const st = [L.course.traps[k][x.i].at - X.r, fallOf(L.course, k, { i: x.i, at: L.course.traps[k][x.i].at - X.near })[1]], glow = t.list(); fallEnds(L.course, k, st).forEach((d, i, all) => lines(t, glow, t.on(L.course, K.spotOn(L.course, k, d)).at, 0, !i || i === all.length - 1)); return { parts: [{ stone: t.list(), glow }] }; }
    const { n, ends, at, steps, rest, hide, faces } = cut(t, L, k, fallOf(L.course, k, x)), none = () => ({ stone: t.list(), glow: t.list() }), parts = [];
    for (let i = -1; i <= n; i++) {
      const glow = t.list(), s = steps[i], [back, on] = [i >= 0 && faces[i][0], i < n && faces[i + 1][1]]; if (!s) lines(t, glow, at, i < 0 ? ends[0] - 0.0009 : ends[n] + 0.0009, true); else if (i) lines(t, glow, at, ends[i] + 0.0006, false, (y) => Math.abs(K.onRoad(L.course, k, at(ends[i], y)).d - Math.abs(y)) < 0.004);
      if (s) for (const f of [back, on]) t.join(s.stone, f.end);
      parts.push(s ? { stone: s.stone, glow, edge: s.edge } : { stone: t.list(), glow, ...(i < 0 ? { land: rest.stone, edge: rest.edge } : {}) }, { ...none(), stone: s ? s.pit : t.list() }, { ...none(), stone: s ? s.hang : t.list(), to: { ...none(), stone: s ? s.sunk : t.list() } });
      for (const f of [back, on]) { const o = none(), to = none(); if (f) { o.stone = f.wall; to.stone = f.sunk; if (!s) for (const w of [o, to]) t.join(w.stone, f.end); } parts.push({ ...o, to }); }
    }
    return { parts, hide };
  }
  // a step falls ever faster, and slows down as it comes up. v: how far each one is (s0, s1, ...)
  function pose(v, j) {
    const i = Math.floor(j / 5) - 1, what = j % 5, of = (m) => v[`s${m}`] || 0, f = of(i) ** 2;
    if (!what) return { p: [0, 0, -ROAD.DEEP * f] }; if (what === 1) return f > 0 ? {} : null; if (what === 2) return { f }; return f < 1 && of(what === 3 ? i - 1 : i + 1) > 0 ? { f } : null;
  }
  const STEPS = [...Array(24).keys()];                                       // (more than one ever has: 0.43 m of road at most)

  // a small piece of road for the hand: four steps, the third one sunk. One step from a to b, h high: its floor, its two walls, its four sides and its underside
  const LOOSE = [0, 0, -0.013, 0];
  function block(t, o, a, b, h) {
    const V = t.KIT.lane.v, len = t.KIT.lane.len, low = -0.012, face = (P, n, v0, v1, shade) => t.quad(o, P.map(([x, y, z]) => [x, y, z + h]), n, P.map(([x, y], i) => [(n[0] ? y : x) / len, i < 2 ? v0 : v1]), shade);
    face([[a, 0.023, 0], [b, 0.023, 0], [b, -0.023, 0], [a, -0.023, 0]], [0, 0, 1], V[3], t.lerp(V[3], V[4], 0.575), 1); face([[a, 0.029, low], [b, 0.029, low], [b, -0.029, low], [a, -0.029, low]], [0, 0, -1], V[3], V[4], 0.5);
    for (const s of [1, -1]) { face([[a, 0.023 * s, 0], [b, 0.023 * s, 0], [b, 0.023 * s, 0.009], [a, 0.023 * s, 0.009]], [0, -s, 0], V[3], V[2], 1); face([[a, 0.023 * s, 0.009], [b, 0.023 * s, 0.009], [b, 0.029 * s, 0.009], [a, 0.029 * s, 0.009]], [0, 0, 1], V[2], V[1], 1); face([[a, 0.029 * s, low], [b, 0.029 * s, low], [b, 0.029 * s, 0.009], [a, 0.029 * s, 0.009]], [0, s, 0], V[0], V[1], 0.9); }
    for (const [x, n] of [[a, -1], [b, 1]]) for (const [y0, y1, z] of [[-0.029, -0.023, 0.009], [-0.023, 0.023, 0], [0.023, 0.029, 0.009]]) face([[x, y0, low], [x, y1, low], [x, y1, z], [x, y0, z]], [n, 0, 0], V[0], V[1], 0.6);
  }

  B.trapKind({
    id: 'road', name: 'The falling road', state: { fell: 0, rose: 0 },
    takes: (c, k, x) => [fallOf(c, k, x)],
    // its floor stays for the physics: a boulder whose middle comes over a step that is gone is taken out of it and falls (holds)
    step(ref, x, n, k) {
      if (x.open === null) return;
      const ends = fallEnds(ref.course, k, fallOf(ref.course, k, x)), all = ends.length - 1, [fell, rose] = fallAt(ref.t - x.open, all, fallTime(ref.course, k, x, ref.full(k))), at = (i) => ends[i];
      const on = (p, from, to, more = 0) => { const s = K.onRoad(ref.course, k, p); return s.d < K.C.LANE_W / 2 + 0.01 && Math.abs(p[2] - s.z) < 0.05 && s.at >= at(from) - more && s.at < at(to) + more; };
      if (fell > x.fell) {
        for (const o of ref.blocks.filter((o) => !o.body && on(o.p, x.fell, fell, 0.004))) { ref.rules.burst(o.p, 'crumble', o.side); ref.drop(o); }
        ref.ruins = ref.ruins.filter((r) => !on(r.p, x.fell, fell, 0.004)); ref.rules.s.nuggets = ref.rules.s.nuggets.filter((g) => !on(g.p, x.fell, fell)); ref.refreshFixtures();
      }
      if (fell !== x.fell || rose !== x.rose) ref.rules.put(n, rose === all ? { fell: 0, rose: 0, open: null } : { fell, rose }, K.spotOn(ref.course, k, (at(Math.max(0, fell - 1)) + at(Math.max(1, fell))) / 2).p, fell > x.fell ? 'crumble' : rose && !x.rose ? 'grind' : null);
      if (x.open === null) return;
      for (const o of ref.looseOn((p) => on(p, rose, fell))) ref.drop(o);
      for (const j of [0, 1]) { const o = ref.rolling(j); if (o && on(o.p, rose, fell) && o.p[2] - K.onRoad(ref.course, k, o.p).z < R + 0.006) { ref.seize(j, n); ref.life(`tumblekeep: the road fell away under ${SIDES[j]}'s boulder`); } }
    },
    holds(ref, side, b, x, dt) { b.v[2] -= G * dt; for (let i = 0; i < 3; i++) b.p[i] += b.v[i] * dt * (i < 2 ? 0.5 : 1); if (K.onRoad(ref.course, 1 - x.side, b.p).z - b.p[2] > ROAD.DEEP - R) ref.breakBoulder(side, 'lost'); },
    want: (x) => Object.fromEntries(STEPS.map((i) => [`s${i}`, i < x.fell && i >= x.rose ? 1 : 0])), glide: Object.fromEntries(STEPS.map((i) => [`s${i}`, 150])),
    pieces, pose,
    loose: (t) => { const stone = t.list(), glow = t.list(); LOOSE.forEach((h, i) => { const [a, b] = [i - 2, i - 1].map((v) => v * 0.0195); block(t, stone, a, b, h); for (const s of [1, -1]) t.quad(glow, [[a, s * 0.026 - 0.001, h + 0.0091], [b, s * 0.026 - 0.001, h + 0.0091], [b, s * 0.026 + 0.001, h + 0.0091], [a, s * 0.026 + 0.001, h + 0.0091]], [0, 0, 1], null, 1); }); for (const d of [-0.0385, 0.0385]) t.quad(glow, [[d - 0.0005, -0.023, 0.0004], [d + 0.0005, -0.023, 0.0004], [d + 0.0005, 0.023, 0.0004], [d - 0.0005, 0.023, 0.0004]], [0, 0, 1], null, 1); return { stone, glow }; },
    fx: { grind: { grains: { count: 10, life: 900, v: 0.05, up: 0.1, s: 0.004, from: 0xbcb5a6, to: 0x6f6a62, wide: 0.05 }, sound: ({ tone, hiss }) => { hiss(0.9, 0.22, 260, 420); tone(62, 0.8, 0.3, 'triangle', 1.25); } } },
  });
  Object.assign(T, { ROAD, fallOf, fallSteps, fallEnds, fallTime, fallAt });
})(typeof module !== 'undefined' ? module.exports : (globalThis.TUMBLE = globalThis.TUMBLE || {}));
