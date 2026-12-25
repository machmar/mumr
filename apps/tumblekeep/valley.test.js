// The S's valley and its two banked bends: the road's shape (course.js valleyRoad), what may be put there (rules.js) and how it is drawn (land.js). How boulders roll on it: valley-roll.test.js.
const { test } = require('node:test');
const assert = require('node:assert');
const M = require('../../engine/client/index.js'), Q = M.physics.quat;
const K = require('./course.js'), L = require('./land.js'), R = require('./rules.js'), { KIT } = require('./models/kit.js');
const B = require('./traps/base.js');

const table = (l, w, more) => Object.assign({ cx: 0.3, cy: -0.2, hx: l / 2, hy: w / 2, ang: 0.4, z: 0.74 }, more), S14 = table(1.4, 0.7);
const SIZES = [[1.4, 0.7], [1.5, 1.5], [1.8, 0.8], [2.4, 1.0], [3.0, 1.5]], every = (fn) => { for (const [l, w] of SIZES) for (const h of [0.5, 1, 1.5]) fn(K.fitCourse(table(l, w), 's', h), `${l} x ${w}, height ${h}`); };
const mid = (c, k, s) => { const l = c.lanes[k]; return K.along(l.main, l.cumMain, s * l.length); };
// the place y m to the left of the middle, s of the way along lane k
const beside = (c, k, s, y) => { const p = mid(c, k, s), at = K.locate(c, k, p); return [p[0] - at.dir[1] * y, p[1] + at.dir[0] * y, p[2]]; };
const lean = (c, k, s) => (K.locate(c, k, beside(c, k, s, 0.03)).z - K.locate(c, k, beside(c, k, s, -0.03)).z) / 0.06;

test('the S has a valley: down, up again by a fifth of the course\'s height, and down to the gate; both lanes alike; `climb` is its way up', () => {
  every((c, label) => {
    assert.strictEqual(c.climb.length, 2, label);
    c.lanes.forEach((l, k) => {
      const z = l.main.map((p) => p[2]), turns = z.slice(1, -1).map((_, i) => i + 1).filter((i) => (z[i] - z[i - 1]) * (z[i + 1] - z[i]) < 0), { from, to } = c.climb[k];
      assert.strictEqual(turns.length, 2, `${label}: ${turns}`); const [low, top] = turns, up = z[top] - z[low];
      assert.ok(up > 0.18 * c.rise && up < 0.3 * c.rise, `${label}: up again by ${up}`); assert.ok(z[low] > c.table.z + 0.1 * c.rise, `${label}: its bottom is over the table`);
      assert.ok(Math.abs(l.cumMain[low] - from) < 1e-9 && Math.abs(l.cumMain[top] - to) < 1e-9, label);
    });
    assert.ok(Math.abs(c.climb[0].from - c.climb[1].from) < 1e-6 && Math.abs(c.climb[0].to - c.climb[1].to) < 1e-6);
  });
});
test('its first and its last bend lean: the outside is higher; the rest of the road, both its ends and the barrier before the gate are level across', () => {
  every((c, label) => { for (const k of [0, 1]) {
    assert.ok(lean(c, k, 0.28) > 0.35 && lean(c, k, 0.28) < 0.5, `${label}: the first bend (a right one) leans ${lean(c, k, 0.28)}`); assert.ok(lean(c, k, 0.72) < -0.35 && lean(c, k, 0.72) > -0.5, `${label}: the last (a left one) ${lean(c, k, 0.72)}`);
    for (const s of [0.02, 0.1, 0.46, 0.5, 0.55, 1 - c.wards[1 - k] / c.lanes[k].length, 0.95]) assert.ok(Math.abs(lean(c, k, s)) < 0.04, `${label}: ${lean(c, k, s)} at ${s}`);
  } });
});
test('map features off: the S is the plain road it was: an even slope, level across, of plain boxes', () => {
  const c = K.fitCourse(S14, 's', 1, false), l = c.lanes[0], g = l.main.slice(1).map((p, i) => (p[2] - l.main[i][2]) / Math.hypot(p[0] - l.main[i][0], p[1] - l.main[i][1]));
  assert.ok(Math.max(...g) - Math.min(...g) < 1e-9); assert.deepStrictEqual(c.climb, []); assert.strictEqual(l.lean, undefined); assert.ok(!c.fixtures.some((f) => f.hulls)); assert.strictEqual(l.main.length, 50);
});
test('no other map has one', () => { for (const m of K.MAPS) if (m.id !== 's') { const c = K.fitCourse(S14, m.id); assert.deepStrictEqual(c.climb, [], m.id); assert.ok(!c.lanes[0].lean, m.id); } });

// the highest solid thing under a place, from the pieces' own corners: how high the top of a floor's hull is over (x, y)
const world = (f) => (f.hulls || [[-1, 1].flatMap((a) => [-1, 1].flatMap((b) => [1, -1].map((h) => [a * f.size[0], b * f.size[1], h * f.size[2]].map((v) => v / 2))))]).map((H) => H.map((p) => Q.rotate(f.q, p).map((v, j) => v + f.p[j])));
function topAt(hulls, x, y) {                                                  // (over all triangles of corners: the highest one is the hull's top)
  let best = null; for (const H of hulls) for (let a = 0; a < H.length; a++) for (let b = a + 1; b < H.length; b++) for (let d = b + 1; d < H.length; d++) {
    const [A, B_, D] = [H[a], H[b], H[d]], e = (B_[0] - A[0]) * (D[1] - A[1]) - (B_[1] - A[1]) * (D[0] - A[0]); if (Math.abs(e) < 1e-10) continue;
    const u = ((x - A[0]) * (D[1] - A[1]) - (y - A[1]) * (D[0] - A[0])) / e, v = ((B_[0] - A[0]) * (y - A[1]) - (B_[1] - A[1]) * (x - A[0])) / e; if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
    const z = A[2] + u * (B_[2] - A[2]) + v * (D[2] - A[2]); if (best === null || z > best) best = z;
  }
  return best;
}
test('the floor under a boulder is where locate() says, to 1 mm (2.5 beside a sharp corner), without a hole or a step from one piece to the next; and as many pieces on a big table as on a small one', () => {
  every((c, label) => {
    const F = c.fixtures.filter((f) => f.kind === 'floor' && f.side === 0).map((f) => ({ f, H: world(f) })), ends = F.map(({ H }) => { const n = H.length, near = [], far = []; for (const h of H) { near.push(h[0], h[2]); far.push(h[4], h[6]); } return { near: [near[0], near[2 * n - 1]], far: [far[0], far[2 * n - 1]] }; });
    for (let i = 1; i < ends.length; i++) if (F[i].f.hulls && F[i - 1].f.hulls) for (const j of [0, 1]) assert.ok(Math.hypot(...ends[i].near[j].map((v, m) => v - ends[i - 1].far[j][m])) < 1e-9, `${label}: a step before piece ${i}`);
    assert.ok(F.length > 50, label);
    for (let s = 0.02; s < 0.99; s += 0.0031) for (const y of [-0.037, -0.02, 0, 0.013, 0.037]) {
      const p = beside(c, 0, s, y), at = K.locate(c, 0, p), Z = F.filter(({ f }) => Math.hypot(f.p[0] - p[0], f.p[1] - p[1]) < 0.06 + f.size[0] / 2).map(({ H }) => topAt(H, p[0], p[1])).filter((z) => z !== null);
      assert.ok(Z.length, `${label}: a hole at ${s.toFixed(3)}, ${y}`); const z = Math.max(...Z); assert.ok(Math.abs(z - at.z) < (Math.abs(y) > 0.03 || c.height > 1 ? 0.0025 : 0.001), `${label}: ${((z - at.z) * 1000).toFixed(2)} mm off at ${s.toFixed(3)}, ${y}`);
    }
    assert.ok(c.fixtures.length < 640, `${label}: ${c.fixtures.length} pieces`);
  });
});
test('what lies on the leaning road lies in its slope: spotOn, onRoad and a fixed block', () => {
  const c = K.fitCourse(S14, 's'), l = c.lanes[1], close = (a, b, e, what) => assert.ok(Math.abs(a - b) < e, `${what}: ${a}, ${b}`);
  for (const s of [0.28, 0.46, 0.72]) for (const off of [-0.02, 0, 0.02]) {
    const x = K.spotOn(c, 1, s * l.length, off), z = K.locate(c, 1, x.p).z; close(x.p[2], z, 0.0005, 'on the surface'); close(K.onRoad(c, 1, x.p).z, z, 0.0005, 'onRoad');
    for (const [a, b] of [[0.01, 0], [0, 0.01], [0, -0.01]]) { const p = Q.rotate(x.q, [a, b, 0]).map((v, j) => v + x.p[j]); close(p[2], K.locate(c, 1, p).z, 0.0015, `spotOn ${s} ${off}: ${a} ${b}`); }
  }
  for (const s of [0.26, 0.29, 0.42, 0.46, 0.72]) for (const y of [-0.02, 0.02]) {
    const at = beside(c, 1, s, y), r = R.placeBlock(c, 0, 'fixed', [at[0], at[1], at[2] + 0.02], 0, null); assert.ok(r.ok, `${s} ${y}: ${r.why}`);
    for (const a of [-1, 1]) for (const b of [-1, 1]) { const p = Q.rotate(r.q, [(a * R.BLOCK.fixed[0]) / 2, (b * R.BLOCK.fixed[1]) / 2, 0]).map((v, j) => v + r.p[j]); close(p[2], K.locate(c, 1, p).z, 0.003, `a block's corner at ${s} ${y}`); }
  }
});
test('nothing that takes root goes on the way up out of the valley, on either lane, whoever puts it: no block, no trap and no button; its bottom, the way down and past its top are free; with the features off all of it is', () => {
  every((c, label) => { for (const k of [0, 1]) {
    const l = c.lanes[k], { from, to } = c.climb[k], put = (d, kind, side) => { const p = K.along(l.main, l.cumMain, d); return R.placeBlock(c, side, kind, [p[0], p[1], p[2] + 0.02], 0, null); };
    for (const side of [0, 1]) { for (const f of [0.2, 0.5, 0.8]) { assert.strictEqual(put(from + f * (to - from), 'fixed', side).why, 'climb', `${label}: at ${f}`); for (const kind of ['moss', 'trunk', 'ramp']) assert.ok(!put(from + f * (to - from), kind, side).ok, `${label}: ${kind} at ${f}`); } for (const d of [from - 0.1, from - 0.03, to + 0.03]) assert.ok(put(d, 'fixed', side).ok, `${label}: at ${d}, ${put(d, 'fixed', side).why}`); }
    assert.strictEqual(c.traps[k].length, 3, label); assert.ok(!put(from - 0.03, 'moss', 0).ok, `${label}: no moss that reaches onto it`);
    c.traps[k].forEach((x, i) => {
      for (const y of [x, x.out]) assert.ok(y.at + K.C.TRAP.r <= from + 0.001 || y.at - K.C.TRAP.r >= to - 0.001, `${label}: trap ${i} at ${y.at}, the climb ${from} to ${to}`);
      for (let d = 0.06; d < 0.3; d += 0.03) { const p = K.along(l.main, l.cumMain, x.at - d), b = B.buttonAt(c, k, { i }, p); assert.ok(!b || b.at <= from || b.at >= to, `${label}: a button on the climb`); }
    });
  } });
  const c = K.fitCourse(S14, 's'), off = K.fitCourse(S14, 's', 1, false), l = off.lanes[0], p = K.along(l.main, l.cumMain, (c.climb[0].from + c.climb[0].to) / 2); assert.ok(R.placeBlock(off, 1, 'fixed', p, 0, null).ok);
});
test('a clean run counts the same at the S\'s gate with the map features on and off, though one arrives a fifth slower over the valley (measured, 2026-12-25)', () => {
  const hit = (features, u) => { const r = new R.Rules(); r.setTable(S14); r.setMap('s'); r.set('features', features); return r._gateDamage(0, u, 1); };
  assert.ok(Math.abs(hit(1, 1) - hit(0, 1.2)) < 1e-9, `${hit(1, 1)}, ${hit(0, 1.2)}`); assert.ok(hit(1, 1) > hit(0, 1));
});
test('no owl looks at the way up out of the valley: a slow boulder there would be hit over and over', () => {
  const O = require('./owl.js'), P = require('./post.js');
  for (const [l, w] of [[1.4, 0.7], [2.4, 1.0]]) for (const h of [0.5, 1, 1.5]) { const c = K.fitCourse(table(l, w), 's', h), all = O.perches(c, L.solids(L.landscape(c.table, 's', h), c).concat(P.postSolids(c))); all.forEach((list, side) => { assert.strictEqual(list.length, 3); for (const p of list) { const at = K.locate(c, 1 - side, p.road).at, { from, to } = c.climb[1 - side]; assert.ok(at < from || at > to, `${l} x ${w}, ${h}: at ${at}, the climb ${from} to ${to}`); } }); }
});
test('what lies right across the road, moss, a trunk or a ramp, goes on no banked bend', () => {
  every((c, label) => { const l = c.lanes[0]; let n = 0; for (let d = 0.1; d < l.length; d += 0.01) { const p = K.along(l.main, l.cumMain, d); for (const kind of ['moss', 'trunk', 'ramp']) { const r = R.placeBlock(c, 1, kind, [p[0], p[1], p[2] + 0.02], 0, null); if (r.ok) { n++; assert.ok(Math.abs(K.locate(c, 0, r.p).lean) < 0.15, `${label}: a ${kind} at ${d}`); } } } assert.ok(n > 15, `${label}: only ${n} places`); });
});
test('gold comes down on the banks too, and lies on them', () => {
  const c = K.fitCourse(S14, 's'); let n = 0; for (let i = 0; i < 400; i++) { const p = R.goldSpot(c, 0, Math.random), at = p && K.locate(c, 0, p); if (!p) continue; assert.ok(Math.abs(p[2] - at.z) < 0.003, `${p[2] - at.z}`); if (Math.abs(at.lean) > 0.3) n++; } assert.ok(n > 20, `${n} of 400 on a bank`);
});
test('drawn, the leaning road is the one a boulder rolls on, and no column of the rock comes up through it', () => {
  for (const [l, w] of [[1.4, 0.7], [1.5, 1.5], [2.4, 1.0]]) for (const h of [0.5, 1, 1.5]) {
    const t = table(l, w, { cx: 0, cy: 0, ang: 0, z: 0 }), land = L.landscape(t, 's', h), c = land.course, label = `${l} x ${w}, height ${h}`;
    for (const k of [0, 1]) for (let s = 0.02; s < 0.98; s += 0.011) for (const y of [-0.047, -0.036, 0, 0.036, 0.047]) { const e = beside(c, k, s, y), at = K.locate(c, k, e), W = land.ways[k], p = W.at(at.at + W.len - c.lanes[k].length, at.sd, 0); assert.ok(Math.abs(p[2] - at.z) < 0.001, `${label}: drawn ${((p[2] - at.z) * 1000).toFixed(2)} mm off at ${s}, ${y}`); }
    for (const o of land.columns) if (!o.foot) for (let a = 0; a < 6; a++) for (const f of [0, 0.95]) { const x = o.x + f * KIT.column.r * Math.cos((a * Math.PI) / 3), y = o.y + f * KIT.column.r * Math.sin((a * Math.PI) / 3); for (const k of [0, 1]) { const at = K.locate(c, k, [x, y, o.h]); if (at.d < 0.05 && at.at > 0.001 && at.at < c.lanes[k].length - 0.001) assert.ok(o.h < at.z - 0.0075 || at.z < 0.012, `${label}: a column ${((o.h - at.z) * 1000).toFixed(1)} mm over the road at ${at.s.toFixed(2)}`); } }
  }
});
