// The crossing's giants' hands (giant-hand-crossing.js), measured with the stone itself, every point of it as it is bent at that moment. The round pieces of giant-hand.test.js are too coarse here: the
// room between the roads is only a few millimetres wider than the forearm. No THREE, no DOM.
const MOVES = require('./giant-hand-crossing.js').moves_crossing, test = require('node:test'), assert = require('node:assert'), path = require('node:path'), fs = require('node:fs');
const K = require('./course.js'), P = require('./post.js'), Ln = require('./land.js'), G = require('./giant-hand.js'), glb = require('./models/glb.js'), rot = require('../../engine/client/index.js').physics.quat.rotate;
const FILE = path.join(__dirname, 'models', 'giant_hand_crossing.glb'), C = K.C, BALL = 0.015, mm = (v) => (v * 1000).toFixed(1), add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], far = (a, b) => Math.hypot(...add(a, b, -1));
const M = glb(FILE), d = M.extras('arm'), arm = G.makeArm(d), moves = G.handMoves('crossing'), SECS = 40;

// the stone: each point with the bones that carry it
const POINTS = (() => {
  const b = fs.readFileSync(FILE), n = b.readUInt32LE(12), J = JSON.parse(b.subarray(20, 20 + n)), a = J.meshes[0].primitives[0].attributes, at0 = 28 + n, seen = new Map(), out = [], of = [], names = J.skins[0].joints.map((j) => J.nodes[j].name);
  const read = (i, A, w) => { const q = J.accessors[i], v = J.bufferViews[q.bufferView], o = b.byteOffset + at0 + (v.byteOffset || 0) + (q.byteOffset || 0); return new A(b.buffer.slice(o, o + q.count * w * A.BYTES_PER_ELEMENT)); }, W = read(a.WEIGHTS_0, Float32Array, 4), B = read(a.JOINTS_0, J.accessors[a.JOINTS_0].componentType === 5121 ? Uint8Array : Uint16Array, 4), p = M.part('arm').p;
  for (let i = 0; i < p.length / 3; i++) {
    const v = [0, 1, 2].map((j) => p[3 * i + j] * 10 + d.origin[j]), key = v.map((x) => x.toFixed(4)).join(); of[i] = seen.has(key) ? seen.get(key) : out.length; if (seen.has(key)) continue; seen.set(key, out.length);
    out.push([0, 1, 2, 3].filter((j) => W[4 * i + j] > 1e-3).map((j) => { const bone = names[B[4 * i + j]], [x, y, z, w, ...t] = d.bind[bone]; return [bone, W[4 * i + j], rot([-x, -y, -z, w], add(v, t, -1))]; }));      // (it is shaped with the fingers spread: `bind`)
  }
  return Object.assign(out, { of });      // (of: which of them each point of the drawn mesh is)
})();
const bent = (h, m) => {
  const B = G.poseHand(h, m).bones, o = new Float64Array(3 * POINTS.length), T = Object.fromEntries(Object.entries(B).map(([n, b]) => [n, [rot(b.q, [1, 0, 0]), rot(b.q, [0, 1, 0]), rot(b.q, [0, 0, 1]), b.p]]));
  POINTS.forEach((w, i) => { const v = [0, 0, 0]; for (const [n, k, q] of w) { const [x, y, z, p] = T[n]; for (let j = 0; j < 3; j++) v[j] += k * (x[j] * q[0] + y[j] * q[1] + z[j] * q[2] + p[j]); } o.set(K.toCommon(h.course, G.fromHand(h, v)), 3 * i); }); return o;
};
// what is drawn, as triangles: depth(x, y, z) -> how deep in the stone that point is, 0 if it is outside. (Roads and columns have no undersides, so one look upwards is not enough: a point is inside
// when most of the faces that it sees along the six ways show it their backs; how deep: to the nearest face)
function solid(parts, near) {
  const CELL = 0.008, grid = new Map(), T = [];
  for (const { p, i } of parts) for (let k = 0; k < i.length; k += 3) {
    const v = [0, 1, 2].map((j) => [p[3 * i[k + j]], p[3 * i[k + j] + 1], p[3 * i[k + j] + 2]]), lo = [0, 1].map((j) => Math.min(v[0][j], v[1][j], v[2][j])), hi = [0, 1].map((j) => Math.max(v[0][j], v[1][j], v[2][j])); if (!near(lo, hi)) continue;
    T.push(v); for (let x = Math.floor(lo[0] / CELL); x <= Math.floor(hi[0] / CELL); x++) for (let y = Math.floor(lo[1] / CELL); y <= Math.floor(hi[1] / CELL); y++) { const key = x * 65536 + y; if (!grid.has(key)) grid.set(key, []); grid.get(key).push(v); }
  }
  const dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2], away = (v, [a, b, c]) => {      // from a point to a triangle
    const ab = add(b, a, -1), ac = add(c, a, -1), ap = add(v, a, -1), d1 = dot(ab, ap), d2 = dot(ac, ap), A = dot(ab, ab), B = dot(ab, ac), D = dot(ac, ac), e = A * D - B * B, s = (D * d1 - B * d2) / e, u = (A * d2 - B * d1) / e; if (e > 1e-18 && s >= 0 && u >= 0 && s + u <= 1) return far(v, add(add(a, ab, s), ac, u));
    let m = 9; for (const [p, q] of [[a, b], [b, c], [c, a]]) { const w = add(q, p, -1); m = Math.min(m, far(v, add(p, w, Math.max(0, Math.min(1, dot(add(v, p, -1), w) / (dot(w, w) || 1)))))); } return m;
  };
  // the first face along one way: how far, and minus if it shows its front
  const look = (L, v, ax, s) => { const u = (ax + 1) % 3, w = (ax + 2) % 3; let best = 9, back = 0; for (const [a, b, c] of L) { const e = (b[u] - a[u]) * (c[w] - a[w]) - (c[u] - a[u]) * (b[w] - a[w]); if (Math.abs(e) < 1e-14) continue; const f = ((v[u] - a[u]) * (c[w] - a[w]) - (c[u] - a[u]) * (v[w] - a[w])) / e, g = ((b[u] - a[u]) * (v[w] - a[w]) - (v[u] - a[u]) * (b[w] - a[w])) / e; if (f < 0 || g < 0 || f + g > 1) continue; const d = (a[ax] + f * (b[ax] - a[ax]) + g * (c[ax] - a[ax]) - v[ax]) * s; if (d >= 0 && d < best) { best = d; back = e * s; } } return best > 8 ? 0 : back > 0 ? best || 1e-9 : -best || -1e-9; };
  return (x, y, z, more = 0) => {      // (0 also when it is no deeper than `more`)
    const v = [x, y, z], up = look(grid.get(Math.floor(x / CELL) * 65536 + Math.floor(y / CELL)) || [], v, 2, 1); if (up <= more) return 0;
    let least = up, all = 1; for (const [ax, s] of [[0, 1], [0, -1], [1, 1], [1, -1]]) { const d = look(T, v, ax, s); all += Math.sign(d); if (d > 0 && d < least) least = d; } if (all < 3 || least <= more) return 0;
    for (const q of T) least = Math.min(least, away(v, q)); return least;
  };
}
const beside = (v, [a, b]) => { const x = b[0] - a[0], y = b[1] - a[1], f = Math.max(0, Math.min(1, ((v[0] - a[0]) * x + (v[1] - a[1]) * y) / (x * x + y * y || 1))); return v[2] > a[2] + (b[2] - a[2]) * f ? Math.hypot(v[0] - a[0] - x * f, v[1] - a[1] - y * f) - C.LANE_W / 2 : 9; };
const SIZES = [Object.values(K.minTable('crossing')).slice(0, 2), [1.4, 0.7], [1.8, 0.7], [1.4, 1.0], [2.0, 1.0], [2.4, 0.8], [2.4, 1.0], [1.5, 1.5]], LINKS = M.part('arm').i, BALL_ = [-1, 0, 1].flatMap((x) => [-1, 0, 1].flatMap((y) => [-1, 0, 1].map((z) => [x, y, z]))).filter((v) => v.some(Boolean)).map((v) => v.map((x) => x / Math.hypot(...v))), NAMES = POINTS.map((w) => w.reduce((a, b) => (b[1] > a[1] ? b : a))[0]), SAME = POINTS.of, MAP = glb(path.join(__dirname, 'models', 'crossing.glb'));
const MOMENTS = (() => { const out = []; for (let t = 0.1; t < 11; t += 0.2) out.push(t); for (let t = 12; t < 34; t += 2) out.push(t); for (let t = 34.4; t < SECS + moves.back; t += 0.2) out.push(t); return out; })();

for (const [l, w] of SIZES) test(`crossing, ${l} x ${w}: the stone hands go through nothing that is drawn, hang over no road and never meet`, (t) => {
  const worst = { d: 0 }, home = { d: 0 }, roof = { d: 0 }, road = { d: 9 }, two = { d: 0 }, ball = { d: 0 }, deeper = (o, v, what) => { if (v > o.d) { o.d = v; o.what = what; } };
  for (const height of [1, 0.5, 1.5]) {
    const c = K.fitCourse({ cx: 0, cy: 0, ang: 0, z: 0, hx: l / 2, hy: w / 2 }, 'crossing', height), L = Ln.landscape(c.table, 'crossing', height), h = G.planHand(arm, moves, L, c, 0), s = h.s;
    const x0 = Math.min(h.x, h.x + 0.36 * s * Math.cos(h.yaw)) - 0.04, box = [[x0, h.y - 0.2 * s], [x0 + 0.44 * s, h.y + 0.2 * s]], near = (lo, hi) => hi[0] > box[0][0] && lo[0] < box[1][0] && hi[1] > box[0][1] && lo[1] < box[1][1];
    const arches = Ln.limbs({ ...L, giants: L.giants.filter((g) => g.side === 0 && ['arm_up', 'arm_down'].includes(g.part)) }, MAP.part), others = Ln.limbs({ ...L, giants: L.giants.filter((g) => g.side === 1 && ['arm_up', 'arm_down'].includes(g.part)) }, MAP.part);
    const lumps = Ln.limbs({ ...L, giants: L.giants.filter((g) => g.part === 'reach') }, () => MOVES.left(MAP.part('reach'))); assert.ok(lumps.i.length > 600, 'the lump at each arch\'s other foot is still there');
    const inOwn = solid([arches], near), inRest = solid([L.stone, others, lumps, Ln.postStone(c)], near), lanes = c.lanes.flatMap((q) => [q.main, q.side].filter(Boolean)).flatMap((R) => R.slice(1).map((b, i) => [R[i], b])).filter(([a]) => near(a, a));
    // it sleeps partly under its own low road and in its own broken arm, and may go through those two (Marek, 2026-12-25), only not much deeper than asleep; into all the rest it may not go
    const foot = c.lanes[0].main.slice(1).map((b, i) => [c.lanes[0].main[i], b]), ownRoad = (v) => foot.some(([a, b]) => { const x = b[0] - a[0], y = b[1] - a[1], f = Math.max(0, Math.min(1, ((v[0] - a[0]) * x + (v[1] - a[1]) * y) / (x * x + y * y || 1))); return Math.hypot(v[0] - a[0] - x * f, v[1] - a[1] - y * f) < C.LANE_W / 2 + C.RAIL_T + 0.0005 && v[2] < a[2] + (b[2] - a[2]) * f + C.RAIL_H; });
    const asleep = bent(h, G.handAt(h, null, SECS)), each = (V, f) => { for (let i = 0; i < V.length; i += 3) if (V[i + 2] > 0.001) f(V[i], V[i + 1], V[i + 2], i); }; let own = 0, low = 0; let under = 0;
    each(asleep, (x, y, z) => { own = Math.max(own, inOwn(x, y, z, own)); if (ownRoad([x, y, z])) low = Math.max(low, inRest(x, y, z, low)); for (const q of lanes) under = Math.min(under, beside([x, y, z], q)); });
    const Vs = MOMENTS.map((at) => bent(h, G.handAt(h, at, SECS))), over = Vs.map((V) => { let m = -9; each(V, (x) => { m = Math.max(m, x); }); return m; });
    Vs.forEach((V, k) => {
      const say = (q) => `${q} at ${MOMENTS[k].toFixed(1)} of ${SECS} s, height ${height}`;
      each(V, (x, y, z, i) => {
        if (Math.hypot(x - asleep[i], y - asleep[i + 1], z - asleep[i + 2]) < 0.004) return;
        const where = (q) => say(`${NAMES[i / 3]}, ${z.toFixed(3)} m up, asleep ${mm(q)}`), mine = ownRoad([x, y, z]); deeper(home, inOwn(x, y, z, own + home.d) - own, where(own));
        if (mine) deeper(roof, inRest(x, y, z, low + roof.d) - low, where(low)); else { const e = inRest(x, y, z, worst.d); if (e > worst.d && !inOwn(x, y, z)) deeper(worst, e, where(0)); }
        for (const q of lanes) { const e = beside([x, y, z], q); if (e < 0 ? e - under < road.d : e < road.d) { road.d = e < 0 ? Math.min(e - under, 0) : e; road.what = say(`asleep ${mm(-under)}`); } }
      });
    });
    // the boulder, in the hand and in the air, until it is over the pad
    for (const at of MOMENTS.concat(Array.from({ length: 30 }, (_, i) => G.landAt(SECS) - 0.02 * i))) { const m = G.handAt(h, at, SECS), b = m.size > 0 && !m.land && G.poseHand(h, m).ball; if (!b || far(b.p, h.padAt) < 0.05) continue; for (const q of BALL_) { const v = add(b.p, q, BALL * m.size), say = `at ${at.toFixed(2)} of ${SECS} s, height ${height}`; if (v[2] > 0.001 && at > 0.16 * SECS) { deeper(ball, inOwn(...v, ball.d), say); deeper(ball, inRest(...v, ball.d), say); if (!m.free) for (const e of lanes) deeper(ball, -beside(v, e), `${say} (a road)`); } } }
    // the other giant's hand is the same, turned half round: at the same moment, and when one is somewhere else in its making (a boulder that was lost early)
    const pairs = Vs.flatMap((_, k) => [k, 4, 26, 40, 60, 80].map((j) => [k, j])).filter(([k, j]) => over[k] + over[j] > 0), turned = new Map();
    for (const [k, j] of pairs) { if (!turned.has(j)) turned.set(j, solid([{ p: Array.from(Vs[j], (v, i) => (i % 3 === 2 ? v : -v)), i: LINKS.map((q) => SAME[q]) }], (lo) => lo[0] < 0.03)); each(Vs[k], (x, y, z) => { if (x > -0.03) deeper(two, turned.get(j)(x, y, z, two.d), `at ${MOMENTS[k].toFixed(1)} and ${MOMENTS[j].toFixed(1)} of ${SECS} s, height ${height}`); }); }
  }
  t.diagnostic(`into the map ${mm(worst.d)} mm (${worst.what}); deeper into its own arm than asleep ${mm(home.d)} mm (${home.what}), into its own road ${mm(roof.d)} mm (${roof.what}); beside a road ${mm(road.d)} mm (${road.what}); into the other hand ${mm(two.d)} mm (${two.what}); the boulder into anything ${mm(ball.d)} mm (${ball.what})`);
  // (the forearm is as thick as the room between the roads on the smallest table: it brushes the feet of the columns there)
  assert.ok(worst.d < (l < 1.4 ? 0.005 : 0.002), `${mm(worst.d)} mm into the map: ${worst.what}`); assert.ok(home.d < 0.035, `${mm(home.d)} mm deeper into its own arm: ${home.what}`); assert.ok(roof.d < 0.01, `${mm(roof.d)} mm deeper into its own road: ${roof.what}`); assert.ok(road.d > 0, `${mm(-road.d)} mm over a road: ${road.what}`);
  assert.ok(two.d < (l < 1.4 ? 0.003 : 0.0005), `the hands meet, ${mm(two.d)} mm: ${two.what}`); assert.ok(ball.d < 0.002, `the boulder ${mm(ball.d)} mm in: ${ball.what}`);
});
