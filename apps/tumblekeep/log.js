// The double spiral's hollow tree (STYLE.md; docs/superpowers/specs/2026-12-16-tumblekeep-design.md, map feature 14): a huge fallen tree lies over each side's second long road, between its first trap and its dew pool. Inside, the way parts, and nobody
// can build in there. The other side sees only the glow behind the knot holes of the trunk, never which of the two limbs the boulder takes. There are three such trees; whenever the map is picked the host draws one for each side (rules.js drawTrees, the
// shared state's `trees`), so everybody has the same two.
// Worked out from the table like the rest of the course (course.js calls growTrees last of all). No THREE, no DOM.
//   A tree's own frame (m): s along the road from where the trunk begins, d across it (left +: the mountain's side), h up from the road's surface; the road goes on through it, so everything in it lies in the road's one slope.
//   TREES: { [name]: { trunk (how long it is), limbs(pool, room, deep) -> [two ways, [[s, d], ...]] } }; pool: how far along the middle of the dew pool is, room: how far the tree may reach, deep: how far into the mountain (the other side's lies behind that)
//   growTrees(course, trees): puts trees[k] (a name, or null) on side k's lane: course.trees[k] = { name, at (m along the lane), end, o, dir, left, grade, long (the trunk), tip (where the ways have parted), limbs: [{ P, cum, long }], closed: [[from, to]] (m along the lane: nothing may be put there) }, its walls,
//     lid and floors among the fixtures (kind 'tree'), and the road's own walls opened where a limb goes through them (course.square[k].inner, outer: the pieces that are left)
//   treePoint(tree, s, d, h) -> that place in the common frame; treeSpot(tree, p) -> [s, d, h]
//   inTree(course, k, p) -> null, or where in the tree of lane k a boulder with its middle at p is: { s, d, h, limb (0: the outer way, 1: the way through the rock, null: in the trunk) }
//   treeWay(course, k, p) -> null, or what locate() says of a place in one of the limbs: { at, d, sd, z, dir, grade, x, y }
//   treeShut(course, k, at, e) -> does anything within e m of `at` (m along lane k) lie in the tree or right at one of its ends
//   treeBore(course, x, y, r) -> [[lowest, highest], ...]: how high over the table a limb goes through what stands within r m of x, y (the course's own frame), its wood included: the mountain's columns are hollow there (land.js)
//   treeParts(tree) -> [[part of models/log.glb, s, d of its origin]]: how it is drawn (model.js); the long one is two pieces, its middle is deep in the rock
//   treeMeets(course, k, p, yaw, size) -> does a block that stands at p, turned yaw, reach into the tree of lane k, seen from above, or nearer than NEAR to one of its ends
//   treeGlow(course, k, p) -> how much of the light of a boulder at p one sees through the knot holes: 1 in the trunk, 0 from where the ways part
(function (T) {
  const Q = (typeof module !== 'undefined' ? require('../../engine/client/index.js') : globalThis.MUMR).physics.quat;
  // ROAD: half the road's width, WALL: its walls' outside; TRUNK, LIMB: inside, half as wide and as high; SKIN: how thick the wood is; FROM: how far behind the trap it begins; CLEAR: free road between its end and the next trap; PAST: so far past its ends nothing may be put but a fixed block, and that no nearer than NEAR (the wood of the model reaches almost that far)
  const X = { ROAD: 0.04, WALL: 0.05, TRUNK: [0.0402, 0.049], LIMB: [0.0195, 0.037], SKIN: 0.008, FROM: 0.06, CLEAR: 0.045, PAST: 0.02, NEAR: 0.008 };
  const cm = (P) => P.map((p) => p.map((v) => v / 100));
  const TREES = {
    short: { trunk: 0.086, limbs: () => [cm([[5, -1.7], [8, -2.05], [13.5, -2.1]]), cm([[5, 1.5], [8, 2.2], [10.8, 5.4], [13.6, 7], [16.4, 6.2], [19.6, 3.4]])] },
    // (its far end comes out past the dew pool; the way there is as long as the table asks, deep in the rock)
    long: { trunk: 0.136, limbs: (pool, room, deep) => { const e = Math.min(pool * 100 + 7.8, room * 100), d = Math.min(11.3, deep * 100); return [cm([[7.5, -1.7], [11, -2.05], [19, -2.1]]), cm([[7.5, 1.5], [12, 1.7], [15.5, 4.8], [19.5, d], [Math.max(20.5, e - 10), d], [e - 4.8, 7.4], [e, 3.4]])]; } },
    sides: { trunk: 0.136, limbs: () => [cm([[7.5, -1.5], [11.5, -1.8], [14.6, -4.2], [17.4, -7.4], [20.4, -7.4], [22.8, -5.2], [24.6, -3.4]]), cm([[7.5, 1.5], [12, 1.7], [15.5, 4.6], [19, 8.6], [24.5, 8.6], [27.5, 5.6], [29.8, 3.4]])] },
  };
  const lerp = (a, b, f) => a + (b - a) * f;
  // its corners cut off twice, a quarter of the way to the next one, at most 2 cm
  function round(P) { for (let n = 0; n < 2; n++) P = [P[0], ...P.slice(1).flatMap((b, i) => { const a = P[i], f = Math.min(0.25, 0.02 / Math.hypot(b[0] - a[0], b[1] - a[1])); return [f, 1 - f].map((e) => [lerp(a[0], b[0], e), lerp(a[1], b[1], e)]); }), P[P.length - 1]]; return P; }
  // ... without those that lie on a straight line anyway: each piece is a box for the physics
  function spare(P) { const out = [P[0]]; let from = 0; for (let i = 2; i < P.length; i++) { const [a, b] = [P[from], P[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (P.slice(from + 1, i).some((p) => Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) / l > 0.0003)) { from = i - 1; out.push(P[from]); } } out.push(P[P.length - 1]); return out; }
  // a line beside a way, y to the left of it
  function beside(P, y) {
    const u = P.slice(1).map((b, i) => { const x = b[0] - P[i][0], z = b[1] - P[i][1], l = Math.hypot(x, z); return [x / l, z / l]; });
    return P.map((p, i) => { const a = u[Math.max(0, i - 1)], b = u[Math.min(u.length - 1, i)], x = a[0] + b[0], z = a[1] + b[1], l = (x * x + z * z) / 2; return [p[0] - (z / l) * y, p[1] + (x / l) * y]; });      // (as far from the pieces on both sides of a corner)
  }
  const treePoint = (t, s, d, h) => [t.o[0] + t.dir[0] * s + t.left[0] * d, t.o[1] + t.dir[1] * s + t.left[1] * d, t.o[2] + t.grade * s + h];
  const treeSpot = (t, p) => { const x = p[0] - t.o[0], y = p[1] - t.o[1], s = x * t.dir[0] + y * t.dir[1]; return [s, x * t.left[0] + y * t.left[1], p[2] - t.o[2] - t.grade * s]; };

  function growTrees(c, trees, { along, nearest }) {
    c.trees = [null, null]; c.drawn = trees; if (!trees || !c.square) return;
    c.lanes.forEach((l, k) => {
      const T_ = TREES[trees[k]], trap = c.traps[k] && c.traps[k][0], dew = c.dew[k]; if (!T_ || !trap || !dew) return;
      const at = trap.at + X.FROM, a = along(l.main, l.cumMain, at), b = along(l.main, l.cumMain, at + 0.01), L = Math.hypot(b[0] - a[0], b[1] - a[1]), dir = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], t = { name: trees[k], at, o: a, dir, left: [-dir[1], dir[0]], grade: (b[2] - a[2]) / L, long: T_.trunk }, slope = Math.hypot(1, t.grade), far = (m) => (m - at) / slope;
      const next = Math.min(...c.traps[k].slice(1).flatMap((x) => [x.at, x.out.at]));
      t.limbs = T_.limbs(far(nearest(l.main, l.cumMain, dew.p).at), far(next) - X.CLEAR, treeSpot(t, [c.table.cx, c.table.cy, 0])[1] - X.LIMB[0] - X.SKIN - 0.003).map((P) => { P = spare(round(P)); const cum = [0]; P.slice(1).forEach((p, i) => cum.push(cum[i] + Math.hypot(p[0] - P[i][0], p[1] - P[i][1]))); return { P, cum, long: cum[cum.length - 1] }; });
      const ends = t.limbs.map(({ P }) => P[P.length - 1][0]), on = (s) => at + s * slope, from = Math.min(...t.limbs[1].P.filter((p, i, P) => i > P.length / 2 && Math.abs(p[1]) < X.WALL + X.LIMB[0] + X.SKIN).map((p) => p[0]));
      t.end = on(Math.max(...ends)); t.closed = from - ends[0] > 0.1 ? [[on(-0.012), on(ends[0] + X.PAST)], [on(from - 0.012), on(ends[1] + X.PAST)]] : [[on(-0.012), on(Math.max(...ends) + X.PAST)]];
      c.trees[k] = t; openWalls(c, k, t); c.fixtures.push(...wood(t, k));
    });
  }
  // the lines of its walls, each with the side its wood is on (1: left): the trunk's two going over into the outsides of the two ways, and what stands between the ways, from where they part
  function lines(t) {
    const w = X.LIMB[0], [R, A] = t.limbs, out = [[A, 1], [R, -1]].map(([{ P }, s]) => { const Y = beside(P, s * w), i = Math.max(1, Y.findIndex((p) => p[0] > P[0][0] + 0.03)); return { side: s, P: [[-0.004, s * X.TRUNK[0]], [P[0][0], s * X.TRUNK[0]], ...Y.slice(i)] }; });
    const [r, a] = [beside(R.P, w), beside(A.P, -w)], thin = (P, Y) => P.slice(1).map((b, i) => Math.max(0.0008, Math.min(X.SKIN, 0.9 * onWay({ P: Y }, ...P[i])[0], 0.9 * onWay({ P: Y }, ...b)[0]))), high = (Y, s) => { const i = Math.max(1, Y.findIndex((p) => p[0] >= s)); return lerp(Y[i - 1][1], Y[i][1], (s - Y[i - 1][0]) / (Y[i][0] - Y[i - 1][0])); };
    let tip = R.P[0][0] + 0.01; while (high(a, tip) - high(r, tip) < 0.001 && tip < 0.2) tip += 0.001; t.tip = tip; const nose = [tip, (high(a, tip) + high(r, tip)) / 2];
    const r_ = [nose, ...r.filter((p) => p[0] > tip + 0.002)], a_ = [nose, ...a.filter((p) => p[0] > tip + 0.002)]; return out.concat({ side: 1, P: r_, skin: thin(r_, a_) }, { side: -1, P: a_, skin: thin(a_, r_) });      // (no thicker than the wedge is there)
  }
  // -> its walls, its lid and the floors beside the road, as boxes. All of them lie in the road's slope
  function wood(t, k) {
    const mul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]], slope = Math.hypot(1, t.grade);
    const lie = Q.normalize(mul(Q.fromAxisAngle([0, 0, 1], Math.atan2(t.dir[1], t.dir[0])), Q.fromAxisAngle([0, 1, 0], Math.atan2(-t.grade, 1)))), out = [];
    // (a box along a to b (s, d), from y0 to y1 beside it and from h0 to h1 over the road)
    const box = (a, b, y0, y1, h0, h1, more) => {
      const u = [(b[0] - a[0]) * slope, b[1] - a[1]], L = Math.hypot(...u); if (L < 1e-5) return; const q = Q.normalize(mul(lie, Q.fromAxisAngle([0, 0, 1], Math.atan2(u[1], u[0])))), m = treePoint(t, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0), v = Q.rotate(q, [0, (y0 + y1) / 2, (h0 + h1) / 2]);
      out.push({ kind: 'tree', side: k, friction: 0, size: [L + 0.002, y1 - y0, h1 - h0], p: m.map((x, i) => x + v[i]), q, ...more });
    };
    const top = X.LIMB[1], S = X.SKIN;
    for (const { side, P, skin } of lines(t)) P.slice(1).forEach((b, i) => { const w = skin ? skin[i] : S; box(P[i], b, side > 0 ? 0 : -w, side > 0 ? w : 0, -0.01, i || skin ? top + S : X.TRUNK[1] + S); });
    box([-0.004, 0], [t.long, 0], -X.WALL, X.WALL, X.TRUNK[1], X.TRUNK[1] + S);
    for (const { P } of t.limbs) P.slice(1).forEach((b, i) => { const a = P[i], w = X.LIMB[0] + S; if (b[0] > t.long - 0.02) box(a, b, -w, w, top, top + S); if (Math.max(Math.abs(a[1]), Math.abs(b[1])) + w > X.ROAD) box(a, b, -w, w, -0.01, 0, { friction: undefined, floor: true }); });
    return out;
  }
  // where a limb goes through a wall of the road that wall is left out: the pieces that remain take the place of the whole one, for the physics and for the look (land.js squareInside)
  function openWalls(c, k, t) {
    const sq = c.square[k], gaps = { 1: [], [-1]: [] };
    for (const { P } of t.limbs) {
      const s = Math.sign(P.reduce((v, p) => (Math.abs(p[1]) > Math.abs(v) ? p[1] : v), 0)), most = P.reduce((m, p, i) => (p[1] * s > P[m][1] * s ? i : m), 0); if (P[most][1] * s < X.WALL) continue;
      for (const half of [P.slice(0, most + 1), P.slice(most)]) {
        let a = 9, b = -9; for (let i = 1; i < half.length; i++) for (let f = 0; f < 1; f += 0.1) for (let y = -1; y <= 1; y += 0.1) { const [p, q] = [half[i - 1], half[i]], l = Math.hypot(q[0] - p[0], q[1] - p[1]), x = lerp(p[0], q[0], f) - ((q[1] - p[1]) / l) * y * X.LIMB[0], d = (lerp(p[1], q[1], f) + ((q[0] - p[0]) / l) * y * X.LIMB[0]) * s; if (d > X.ROAD && d < X.WALL) { a = Math.min(a, x); b = Math.max(b, x); } }
        if (b > a) gaps[s].push([a, b]);
      }
    }
    for (const s of [1, -1]) {
      if (!gaps[s].length) continue; const mid = (s * (X.ROAD + X.WALL)) / 2;
      const i = c.fixtures.findIndex((f) => { if (f.kind !== 'rail' || f.side !== k || f.corner) return false; const [x, d] = treeSpot(t, f.p), u = Q.rotate(f.q, [1, 0, 0]); return Math.abs(d - mid) < 0.002 && Math.abs(u[0] * t.dir[0] + u[1] * t.dir[1]) > 0.9 && Math.abs(x - gaps[s][0][0]) < f.size[0] / 2; });
      const f = c.fixtures[i], x = Q.rotate(f.q, [1, 0, 0]), way = Math.sign(x[0] * t.dir[0] + x[1] * t.dir[1]), slope = Math.hypot(1, t.grade), [m] = treeSpot(t, f.p), half = f.size[0] / slope / 2, cut = [m - half, ...gaps[s].flat(), m + half], left = [];
      for (let j = 0; j < cut.length; j += 2) if (cut[j + 1] - cut[j] > 0.001) left.push([cut[j], cut[j + 1]]);
      c.fixtures.splice(i, 1, ...left.map(([a, b]) => ({ kind: 'rail', side: k, cut: true, friction: 0, size: [(b - a) * slope, f.size[1], f.size[2]], p: f.p.map((v, j) => v + x[j] * way * ((a + b) / 2 - m) * slope), q: f.q })));
      const pieces = left.map(([a, b]) => ({ a: treePoint(t, a, mid, 0), b: treePoint(t, b, mid, 0), cut: true }));
      if (s === sq.s) { const n = sq.runs.findIndex((r) => { const [p, q] = [r.a, r.b].map((e) => treeSpot(t, e)); return Math.abs(p[1] - mid) < 0.002 && Math.abs(q[1] - mid) < 0.002 && p[0] < gaps[s][0][0] && q[0] > gaps[s][0][0]; }); sq.inner = sq.runs.flatMap((r, j) => (j === n ? pieces : [r])); } else sq.outer = pieces;
    }
  }

  // the nearest place of a way to s, d: [how far, i, f]
  function onWay({ P }, s, d) { let best = [9, 0, 0]; for (let i = 0; i < P.length - 1; i++) { const [a, b] = [P[i], P[i + 1]], x = b[0] - a[0], y = b[1] - a[1], f = Math.max(0, Math.min(1, ((s - a[0]) * x + (d - a[1]) * y) / (x * x + y * y || 1e-12))), e = Math.hypot(s - a[0] - x * f, d - a[1] - y * f); if (e < best[0]) best = [e, i, f]; } return best; }
  function limbAt(t, s, d, h) { if (h > X.LIMB[1] + 0.004 || h < -0.03 || s < t.limbs[0].P[0][0]) return null; const e = t.limbs.map((l) => onWay(l, s, d)), n = e[0][0] <= e[1][0] ? 0 : 1; return e[n][0] <= X.LIMB[0] + 0.001 ? [n, ...e[n]] : null; }
  function inTree(c, k, p) {
    const t = c.trees && c.trees[k]; if (!t) return null; const [s, d, h] = treeSpot(t, p), l = limbAt(t, s, d, h);
    if (l && s > t.tip) return { s, d, h, limb: l[0] };
    return s > 0 && s < t.long && Math.abs(d) < X.TRUNK[0] && h > -0.03 && h < X.TRUNK[1] ? { s, d, h, limb: null } : null;
  }
  function treeWay(c, k, p) {
    const t = c.trees && c.trees[k]; if (!t || p[2] === undefined) return null; const [s, d, h] = treeSpot(t, p), n = limbAt(t, s, d, h); if (!n) return null;
    const [limb, far, i, f] = n, { P } = t.limbs[limb], [a, b] = [P[i], P[i + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], q = [lerp(a[0], b[0], f), lerp(a[1], b[1], f)], o = treePoint(t, q[0], q[1], 0), sd = (d - q[1]) * u[0] - (s - q[0]) * u[1];
    return { at: t.at + q[0] * Math.hypot(1, t.grade), d: far, sd, x: o[0], y: o[1], z: o[2] + t.grade * (s - q[0]), dir: [t.dir[0] * u[0] + t.left[0] * u[1], t.dir[1] * u[0] + t.left[1] * u[1]], grade: t.grade * u[0], score: far, i: 0, t: 0 };
  }
  function treeBore(c, x, y, r) {
    const out = [], g = c.table, co = Math.cos(g.ang), si = Math.sin(g.ang), p = [g.cx + x * co - y * si, g.cy + x * si + y * co, g.z];
    for (const t of c.trees || []) { if (!t) continue; const [s, d] = treeSpot(t, p), z = t.o[2] - g.z + t.grade * s, more = Math.abs(t.grade) * r; for (const l of t.limbs) if (onWay(l, s, d)[0] < X.LIMB[0] + 0.0015 + r) { out.push([z - 0.0106 - more, z + X.LIMB[1] + X.SKIN + more]); break; } }
    return out;
  }
  function treeShut(c, k, at, e = 0) { const t = c.trees && c.trees[k]; return !!t && t.closed.some(([a, b]) => at + e > a && at - e < b); }
  function treeMeets(c, k, p, yaw, size) {
    const t = c.trees && c.trees[k]; if (!t) return false; const [near, far] = t.limbs, [r, end] = [near, far].map(({ P }) => P[P.length - 1]), b = far.P[far.P.length - 2], L = Math.hypot(end[0] - b[0], end[1] - b[1]), u = [(end[0] - b[0]) / L, (end[1] - b[1]) / L], co = Math.cos(yaw), si = Math.sin(yaw);
    for (let x = -0.5; x <= 0.5; x += 0.25) for (let y = -0.5; y <= 0.5; y += 0.1) {
      const e = [x * size[0], y * size[1]], [s, d] = treeSpot(t, [p[0] + e[0] * co - e[1] * si, p[1] + e[0] * si + e[1] * co, p[2]]), past = (s - end[0]) * u[0] + (d - end[1]) * u[1];
      if (s > -X.NEAR && s < r[0] + X.NEAR) return true;                                                // (up to the first way's end the whole road is the tree's)
      if (s > 0 && past < X.NEAR && (onWay(far, s, d)[0] < X.LIMB[0] + X.SKIN + 0.0015 || (past > 0 && Math.abs((d - end[1]) * u[0] - (s - end[0]) * u[1]) < X.LIMB[0] + X.SKIN + 0.0015))) return true;
    }
    return false;
  }
  function treeGlow(c, k, p) { const t = inTree(c, k, p); return t && t.limb === null ? Math.max(0, Math.min(1, (c.trees[k].tip - t.s) / 0.03)) : 0; }

  const treeParts = (t) => [[t.name, 0, 0], ...(t.name === 'long' ? [['end', t.limbs[1].P[t.limbs[1].P.length - 1][0], 0]] : [])];

  Object.assign(T, { TREE: X, TREES, treeParts, growTrees, treePoint, treeSpot, inTree, treeWay, treeBore, treeShut, treeMeets, treeGlow });
})(typeof module !== 'undefined' ? module.exports : (globalThis.TUMBLE = globalThis.TUMBLE || {}));
