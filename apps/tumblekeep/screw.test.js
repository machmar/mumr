// The stone screws of the double spiral (screw.js): free of every road and of the hands, and a boulder rides up in them for everybody alike, in exactly the time it takes to be made. No THREE, no DOM.
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const K = require('./course.js');
const S = require('./screw.js');
const P = require('./post.js');
const N = require('./net.js');
const Ln = require('./land.js');
const Q = require('../../engine/client/index.js').physics.quat;
const M = require('./models/glb.js')(path.join(__dirname, 'models', 'hand.glb'));

const C = K.C, WALL = C.LANE_W / 2 + C.RAIL_T, R = 0.015, at0 = { cx: 0.3, cy: -0.2, ang: 0.7, z: 0.74 };
const COURSES = [[1.2, 0.6], [1.4, 0.7], [1.8, 0.7], [2, 1], [2.4, 0.8], [2.4, 1], [1.5, 1.5]].flatMap(([l, w]) => [1, 0.5, 1.5].map((h) => ({ label: `${l} x ${w}, height ${h}`, c: K.fitCourse({ ...at0, hx: l / 2, hy: w / 2 }, 'spiral', h) })));
const HAND = ['hand', 'index', 'tip'].map((n) => { const { p } = M.part(n), out = []; for (let i = 0; i < p.length; i += 3) out.push(p.slice(i, i + 3)); return { on: n === 'hand' ? 'hand' : 'index', pts: out }; });
const handAt = (s, x) => { const at = P.pose(s, x); return HAND.flatMap(({ on, pts }) => pts.map((v) => { const r = Q.rotate(at[on].q, [v[0] * s.size, v[1] * s.size * s.hand, v[2] * s.size]); return r.map((q, i) => q + at[on].p[i]); })); };

test('only the double spiral has screws', () => { for (const m of K.MAPS) assert.strictEqual(!!S.screwOf(K.fitCourse({ ...at0, hx: 0.7, hy: 0.35 }, m.id), 0), m.id === 'spiral', m.id); });
test('a screw stands clear of every road and every other post, and its top is no higher than the start', () => {
  for (const { c, label } of COURSES) for (const k of [0, 1]) {
    const w = S.screwOf(c, k), round = w.r + 0.002; assert.ok(w.z1 <= c.lanes[k].main[0][2] + 1e-9 && w.z1 - w.z0 > 0.2, label);
    c.lanes.forEach((l, j) => l.main.forEach((b, i) => { if (!i) return; const a = l.main[i - 1], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.004); for (let t = 0; t <= n; t++) { const p = a.map((v, m) => v + ((b[m] - v) * t) / n), d = Math.hypot(p[0] - w.x, p[1] - w.y); if (j === k && i === 1) assert.ok(d > w.r + 0.004, `${label}: its own start`); else assert.ok(d > WALL + round, `${label}: lane ${j} is ${(1000 * (d - WALL - round)).toFixed(1)} mm from side ${k}'s screw`); } }));
    for (const p of P.posts(c)) assert.ok(Math.hypot(p.x - w.x, p.y - w.y) > round + p.r * 0.87 || p.foot > w.z1 - 0.005, `${label}: the post of a hand stands in side ${k}'s screw`);
  }
});
test('a boulder on its way up lies on the flight, held by the two slender columns, under the next flight and beside the core; all of it goes on without a jump', () => {
  for (const { c, label } of COURSES) for (const k of [0, 1]) {
    const w = S.screwOf(c, k), T_ = 0.006; let last = null; assert.ok(w.pitch - T_ > 2 * R + 0.004, `${label}: the next flight is too low`); assert.ok(Math.abs((w.z1 - w.z0) / w.pitch - Math.round((w.z1 - w.z0) / w.pitch)) < 1e-9);
    assert.ok(Math.abs(Math.hypot(w.ride[0] - w.x, w.ride[1] - w.y) - R - w.core) < 0.0005, `${label}: the core`); for (const q of w.rods) assert.ok(Math.abs(Math.hypot(q[0] - w.ride[0], q[1] - w.ride[1]) - R - w.rod) < 0.0002 && Math.hypot(q[0] - w.x, q[1] - w.y) > w.r + w.rod, `${label}: a slender column`);
    for (let f = 0; f <= 1; f += 0.001) {
      const r = S.screwRide(c, k, f, R); if (last) assert.ok(Math.hypot(...r.p.map((v, i) => v - last[i])) < 0.003, `${label}: a jump at ${f.toFixed(3)}`); last = r.p;
      if (f > S.SCREW.MADE && f < S.SCREW.TOP) { const a = S.screwTurn(w, r.p[2] - R), on = ((-a / (2 * Math.PI)) * w.pitch) % w.pitch, z = (r.p[2] - R - w.z0) % w.pitch; assert.ok(Math.abs(Math.sin(((on - z) / w.pitch) * Math.PI)) < 1e-6, `${label}: the flight is not under it at ${f.toFixed(3)}`); }
    }
    const pad = K.padAt(c, k, R), end = S.screwRide(c, k, 1, R).p; assert.ok(Math.hypot(...end.map((v, i) => v - pad[i])) < 1e-9, `${label}: it ends on its pad`);
  }
});
test('the big hand is out of the way of the boulder that comes from behind it', () => {
  for (const { c, label } of COURSES.filter((_, i) => i % 2 === 0)) for (const k of [0, 1]) {
    const s = P.spots(c)[2 + k], back = handAt(s, 1), near = (H, f) => { const { p } = S.screwRide(c, k, f, R); return Math.min(...H.map((v) => Math.hypot(v[0] - p[0], v[1] - p[1], v[2] - p[2]))) - R; };
    assert.strictEqual(S.handBack(0.915), 1); assert.strictEqual(S.handBack(1), 0);
    for (let f = 0.9; f <= 1; f += 0.01) assert.ok(near(back, f) > 0.004, `${label}: ${(1000 * near(back, f)).toFixed(1)} mm at ${f.toFixed(2)}`);
    for (const x of [-1, -0.5, 0, 0.5]) assert.ok(near(handAt(s, x), 0.86) > 0.004, `${label}: at rest, the boulder still below it`);
  }
});
test('the screw is one light mesh, and the same whichever page makes it', () => {
  for (const { c, label } of COURSES) { const a = Ln.screwShape(S.screwOf(c, 0)), b = Ln.screwShape(S.screwOf(c, 0)); assert.deepStrictEqual(a, b); assert.ok(a.stone.i.length / 3 + a.rim.i.length / 3 < 2300 * Math.max(1, c.height), `${label}: ${a.stone.i.length / 3 + a.rim.i.length / 3} triangles`); assert.ok(a.stone.p.every(Number.isFinite) && Math.max(...a.stone.p.filter((_, i) => i % 3 === 2)) < c.lanes[0].main[0][2] - at0.z - S.SCREW.FOOT + 1e-6, `${label}: over the start`); }
});
