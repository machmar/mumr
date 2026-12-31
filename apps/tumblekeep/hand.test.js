// The stone hands and their posts (post.js, models/hand.glb) on every map, table size and course height: no hand goes through anything at any moment of its swing, the fingertip meets the
// middle of the boulder, and every post stands on the table or hangs from its own road and leaves the roads free. No THREE, no DOM.
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const K = require('./course.js');
const P = require('./post.js');
const Ln = require('./land.js');
const Q = require('../../engine/client/index.js').physics.quat;
const M = require('./models/glb.js')(path.join(__dirname, 'models', 'hand.glb'));

const C = K.C, WALL = C.LANE_W / 2 + C.RAIL_T, { LEAST, MOST } = P.SWING, mm = (v) => (v * 1000).toFixed(1), BALL = 0.015;
const SIZES = [[1.4, 0.7], [1.8, 0.7], [1.4, 1.0], [2.0, 1.0], [2.4, 0.8], [2.4, 1.0], [1.5, 1.5]];
// every course: a map on each size it fits, from its smallest table up, high and low
const COURSES = K.MAPS.flatMap((m) => { const s = K.minTable(m.id); return [[s.l, s.w], ...SIZES].flatMap(([l, w]) => [1, 0.5, 1.5].map((h) => ({ map: m.id, label: `${m.id}, ${l} x ${w}, height ${h}`, c: K.fitCourse({ cx: 0, cy: 0, ang: 0, z: 0, hx: l / 2, hy: w / 2 }, m.id, h) })).filter((q) => q.c)); });
// each piece's points: its corners and the middles of its triangles and of their sides (they are 3 mm small)
const PIECES = [['hinge', 'hinge'], ['hand', 'hand'], ['index', 'index'], ['tip', 'index']].map(([name, on]) => {
  const { p, i } = M.part(name), at = (k) => p.slice(3 * k, 3 * k + 3), out = []; for (let k = 0; k < p.length; k += 3) out.push(p.slice(k, k + 3));
  for (let k = 0; k < i.length; k += 3) { const v = [at(i[k]), at(i[k + 1]), at(i[k + 2])]; out.push([0, 1, 2].map((a) => (v[0][a] + v[1][a] + v[2][a]) / 3)); for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) if (i[k + a] < i[k + b]) out.push(v[a].map((x, j) => (x + v[b][j]) / 2)); }
  const lo = [0, 1, 2].map((a) => Math.min(...out.map((v) => v[a]))), hi = [0, 1, 2].map((a) => Math.max(...out.map((v) => v[a]))), mid = lo.map((v, a) => (v + hi[a]) / 2);
  return { name, on, pts: out, tris: i.length / 3, mid, r: Math.max(...out.map((v) => Math.hypot(...v.map((x, a) => x - mid[a])))) };
});
const XS = []; for (let x = LEAST; x <= MOST + 1e-9; x += 0.09) XS.push(x);
const matrix = (q) => [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map((a) => Q.rotate(q, a));                          // (its columns)
const place = (s, { p, q }, pts) => { const [a, b, c] = matrix(q); return pts.map((v) => { const x = v[0] * s.size, y = v[1] * s.size * s.hand, z = v[2] * s.size; return [p[0] + a[0] * x + b[0] * y + c[0] * z, p[1] + a[1] * x + b[1] * y + c[1] * z, p[2] + a[2] * x + b[2] * y + c[2] * z]; }); };
// the boxes round a hand; `far`: how far a point is from one (less than 0: inside)
const boxes = (F, s, starts) => F.filter((f) => f.kind !== 'stop' && Math.hypot(f.p[0] - s.hinge[0], f.p[1] - s.hinge[1]) < Math.hypot(f.size[0], f.size[1]) / 2 + 0.13).map((f) => {
  const [a, b, c] = matrix(f.q), h = f.size.map((v) => v / 2), p = f.p.slice();
  for (const o of starts) if ((f.kind === 'rail' || f.kind === 'floor') && Math.hypot(p[0] - h[0] * a[0] - o[0], p[1] - h[0] * a[1] - o[1]) < WALL + 0.01) { h[0] += 0.0025; for (const j of [0, 1, 2]) p[j] -= a[j] * 0.0025; }      // (a lane is drawn 5 mm before its start)
  return { kind: f.kind, p, a, b, c, h };
});
const far = ({ p, a, b, c, h }, v) => { const x = v[0] - p[0], y = v[1] - p[1], z = v[2] - p[2], u = Math.abs(x * a[0] + y * a[1] + z * a[2]) - h[0], w = Math.abs(x * b[0] + y * b[1] + z * b[2]) - h[1], t = Math.abs(x * c[0] + y * c[1] + z * c[2]) - h[2], m = Math.max(u, w, t); return m < 0 ? m : Math.hypot(Math.max(u, 0), Math.max(w, 0), Math.max(t, 0)); };
// the least room between a hand and the boxes in its whole swing, if it is less than `worst` has
function swing(s, B, worst, label) {
  for (const [x, at] of XS.map((x) => [x, P.pose(s, x)])) { for (const q of PIECES) {
    const m = place(s, at[q.on], [q.mid])[0], close = B.filter((b) => !(q.on === 'hinge' && b.kind === 'post') && far(b, m) - q.r * s.size < worst.d); if (!close.length) continue;      // (it stands on its post)
    for (const v of place(s, at[q.on], q.pts)) for (const b of close) { const d = far(b, v); if (d < worst.d) { worst.d = d; worst.what = `${q.name} and ${b.kind} at x ${x.toFixed(2)}, ${label}, side ${s.side}`; } }
  } }
}

test('the hand is what post.js takes it for: the tip where it says, the knuckle and the hinge where they turn, light enough', () => {
  const s = P.spots(COURSES[0].c)[0], still = P.pose(s, 0), at = place(s, still.index, PIECES[3].pts), low = Math.min(...PIECES[0].pts.map((p) => p[2]));
  for (const p of at) assert.ok(Math.hypot(...p.map((v, i) => v - s.tip[i])) < 0.0085, 'the glowing end is round the tip');
  const end = Math.max(...at.map((p) => -(p[1] - s.tip[1]))); assert.ok(end > 0.002 && end < 0.006);
  assert.ok(Math.abs(low + P.HAND.NECK) < 0.0006, `the hinge's foot is ${mm(low)} mm from the wrist`);
  assert.ok(Math.min(...PIECES[2].pts.map((p) => Math.hypot(...p))) < 0.005, 'the index finger is round its knuckle');
  const tris = 4 * PIECES.reduce((a, p) => a + p.tris, 0); for (const { c, label } of COURSES) { const all = tris + Ln.postStone(c).i.length / 3 + 48; assert.ok(all <= 6000, `${label}: ${all} triangles`); }      // (with the posts and the bands)
  assert.strictEqual(P.HAND.H, require('./referee.js').FLICK.H, 'the small fingertip is where the referee looks for it');
});
for (const map of K.MAPS.map((m) => m.id)) test(`${map}: no hand goes through the track, its walls, the columns, the scenery or its post at any moment of its swing`, (t) => {
  const worst = { d: 9 };
  for (const { c, label } of COURSES.filter((q) => q.map === map)) {
    const land = Ln.landscape(c.table, map, c.height), F = c.fixtures.concat(land ? Ln.solids(land, c) : [], P.postSolids(c).map((b) => Object.assign(b, { kind: 'post' }))), starts = c.lanes.map((l) => l.main[0]);
    for (const s of P.spots(c).filter((q) => q.big)) swing(s, boxes(F, s, starts), worst, label);
  }
  t.diagnostic(`least room: ${mm(worst.d)} mm (${worst.what})`);
  assert.ok(worst.d > 0.0003, `${mm(worst.d)} mm: ${worst.what}`);
});
test('the small hand stays clear of the stand, the stick, the stones and the pillar it is on', () => {
  const { c } = COURSES[0], s = P.spots(c)[0], F = c.fixtures.concat([['stick', ...c.sticks[0].slice(0, 2), 0.03, 0.03, 0, 0.075], ['stone', ...c.trays[0].fixed.slice(0, 2), 0.02, 0.05, 0.01, 0.04]].map(([kind, x, y, l, w, a, b]) => ({ kind, size: [l, w, b - a], p: [x, y, (a + b) / 2], q: [0, 0, 0, 1] })));
  const worst = { d: 9 }; swing(s, boxes(F, s, []), worst, 'on the shelf'); assert.ok(worst.d > 0.0003, `${mm(worst.d)} mm: ${worst.what}`); assert.ok(!P.posts(c).some((p) => !p.big), 'its pillar is a part of the stand');
  // all of the stand that is under a point of the hand (from above) lies lower than it; the round stone of the hand stands on its pillar, no other piece touches that
  const g = require('./models/glb.js')(path.join(__dirname, 'models', 'tunnels.glb')).part('controls'), at = (k) => { const p = g.p.slice(3 * k, 3 * k + 3); return [c.shelves[0].p[0] + p[0], c.shelves[0].p[1] + p[1] - 0.26, c.shelves[0].p[2] + p[2]]; }, tri = []; for (let i = 0; i < g.i.length; i += 3) tri.push([0, 1, 2].map((j) => at(g.i[i + j])));
  let least = 9, foot = 9; for (let x = LEAST; x <= MOST + 1e-9; x += 0.05) { const pose = P.pose(s, x); PIECES.forEach((piece, n) => { for (const p of place(s, [pose.hinge, pose.hand, pose.index, pose.index][n], piece.pts)) for (const [A, B, C_] of tri) {
    const d = (B[1] - C_[1]) * (A[0] - C_[0]) + (C_[0] - B[0]) * (A[1] - C_[1]); if (Math.abs(d) < 1e-12) continue; const u = ((B[1] - C_[1]) * (p[0] - C_[0]) + (C_[0] - B[0]) * (p[1] - C_[1])) / d, v = ((C_[1] - A[1]) * (p[0] - C_[0]) + (A[0] - C_[0]) * (p[1] - C_[1])) / d; if (u < 0 || v < 0 || u + v > 1) continue;
    const room = p[2] - (u * A[2] + v * B[2] + (1 - u - v) * C_[2]); if (n) least = Math.min(least, room); else foot = Math.min(foot, room); } }); }
  assert.ok(least > 0.001, `${mm(least)} mm over the stand`); assert.ok(Math.abs(foot) < 0.0008, `it stands ${mm(foot)} mm over its pillar`);
});
test('sprung forward, the big fingertip meets the middle of the boulder', () => {
  for (const { c, label } of COURSES) for (const s of P.spots(c).filter((q) => q.big)) {
    const ball = K.padAt(c, s.side, BALL), tip = P.HAND.KNUCKLE.map((v) => -v), at = (x) => place(s, P.pose(s, x).index, [tip])[0]; let x = 0, p = at(0);
    assert.ok(Math.hypot(...p.map((v, i) => v - s.tip[i])) < 1e-9 && Math.hypot(...p.map((v, i) => v - ball[i])) > BALL + 0.0055, `${label}: at rest it leaves the boulder alone`);
    while (x > LEAST && Math.hypot(...p.map((v, i) => v - ball[i])) > BALL + 0.0052) p = at(x -= 0.005);
    const f = [Math.cos(s.yaw), Math.sin(s.yaw)], d = p.map((v, i) => v - ball[i]), side = -d[0] * f[1] + d[1] * f[0];
    assert.ok(x > LEAST * 0.6, `${label}: it does not reach it`); assert.ok(Math.abs(d[2]) < (c.height > 1 ? 0.0065 : 0.005) && Math.abs(side) < 0.005, `${label}: it meets it ${mm(d[2])} mm over and ${mm(side)} mm beside its middle`);
  }
});
test('every post stands on the table or hangs from its own road, is out of every lane, gate and track, and leaves room for a boulder on the road below', () => {
  let hang = 0, stand = 0;
  for (const { c, label } of COURSES) {
    const posts = P.posts(c);
    for (const k of [0, 1]) assert.ok(posts.some((p) => { const s = P.spots(c)[k + 2]; return p.big && p.side === k && Math.hypot(p.x - s.hinge[0], p.y - s.hinge[1]) < 1e-9 && Math.abs(p.top - s.top) < 1e-9; }), `${label}: a hand without a post`);
    for (const p of posts.filter((q) => q.big)) {
      const where = `${label}: side ${p.side}`, start = c.lanes[p.side].main[0][2];
      if (!p.broken) { stand++; assert.ok(p.foot <= c.table.z + 1e-9, `${where}: a post that ends in the air`); } else { hang++; assert.ok(p.top - p.foot > 0.007 && p.foot > c.table.z && p.top > start - 0.045, `${where}: a stump that hangs from nothing`); }
      const pts = [[0, 0]]; for (let n = 0; n < 12; n++) { const e = p.yaw + (n * Math.PI) / 6, q = p.r * (n % 2 ? Math.sqrt(3) / 2 : 1); pts.push([q * Math.cos(e), q * Math.sin(e)]); }      // (its corners, its sides' middles and its own)
      for (const l of c.lanes) for (const R of [l.main, l.side].filter(Boolean)) for (const v of pts) for (const under of [true, false]) {
        let d = 9, z;                                                                                  // (the nearest place of that road, of the part that is lower than this start and of the rest)
        for (let i = 1; i < R.length; i++) for (let j = 0, n = Math.ceil(Math.hypot(R[i][0] - R[i - 1][0], R[i][1] - R[i - 1][1]) / 0.004); j <= n; j++) { const q = R[i - 1].map((a, m) => a + ((R[i][m] - a) * j) / (n || 1)), e = Math.hypot(q[0] - p.x - v[0], q[1] - p.y - v[1]); if (q[2] < start - 0.03 === under && e < d) { d = e; z = q[2]; } }
        if (d >= WALL || p.top <= z - C.FLOOR_T + 0.0005) continue;                                    // (beside it, or under its floor)
        if (!under) assert.ok(d >= C.LANE_W / 2, `${where}: ${mm(C.LANE_W / 2 - d)} mm into its own lane`);      // (it may grow out of that wall, never through it)
        else assert.ok(p.foot >= z + 0.0449, `${where}: only ${mm(p.foot - z)} mm over the road below`);
      }
      for (const f of c.fixtures) if (['gate', 'trackfloor', 'kerb', 'plaza', 'shelf'].includes(f.kind)) { const l = Q.rotate(Q.conj(f.q), [p.x - f.p[0], p.y - f.p[1], 0]); assert.ok(Math.abs(l[0]) > f.size[0] / 2 + p.r || Math.abs(l[1]) > f.size[1] / 2 + p.r || p.foot > f.p[2] + f.size[2] / 2, `${where}: in a ${f.kind}`); }
    }
  }
  assert.ok(hang > 10 && stand > 60, `${hang} hanging, ${stand} standing`);
});
