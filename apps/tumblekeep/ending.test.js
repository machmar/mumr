// The giant's ending (ending.js): its moments in order, a giant in stones that fill it without a gap, and the hill they come to lie in: lower than the giant, within it, on the table, the same on every page.
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const T = Object.assign({}, require('./land.js'), require('./ending.js'));
const glb = require('./models/glb.js'), { wholeGiant } = require('./giant-hand.js'), file = (n) => glb(path.join(__dirname, 'models', `${n}.glb`));
const MAPS = ['s', 'crossing', 'switchbacks', 'fork', 'spiral'], TABLE = { hx: 0.7, hy: 0.35 };
// (the giants as model.js has them for the ending)
const parts = Object.fromEntries(MAPS.map((id) => { const f = file(id), h = file(`giant_hand_${id}`), d = h.extras('arm'), giant = f.part('giant'); return [id, { giant: d.part === 'giant' ? wholeGiant(giant, d, h.part('arm')) : giant, eyelids: f.part('eyelids') }]; })), lands = Object.fromEntries(MAPS.map((id) => [id, T.landscape(TABLE, id, 1)]));
const made = new Map(), of = (id, k) => { const n = `${id}${k}`; if (!made.has(n)) made.set(n, T.ending(lands[id], k, parts[id])); return made.get(n); };
const each = (fn) => { for (const id of MAPS) for (const k of [0, 1]) fn(of(id, k), `${id} ${k}`, id, k); };

test('its moments: the life breaks, the eyes open and burn, the light runs out along the lines, then the giant falls; it ends, and it is the same backwards', () => {
  const at = T.endAt, E = T.END; assert.deepStrictEqual([at(0).lids, at(0).beam, at(0).dark, at(0).crack, at(0).fall], [0, 0, 0, 0, 0]);
  assert.ok(at(1.3).lids === 1 && at(1.3).beam < 0.3 && at(1.8).beam > 0.9 && at(1.8).fall === 0); assert.ok(at(3.9).crack === 1 && at(3.9).fall === 0, 'it is cracked all over before it falls');
  const e = at(E.LAST); assert.ok(e.beam === 0 && e.eyes === 0 && e.dark === 1 && e.fall > 0); assert.ok(E.LAST > 5 && E.LAST < 9);
  for (const q of ['lids', 'dark', 'crack', 'fall']) for (let t = 0, was = 0; t <= E.LAST; t += 0.05) { const v = at(t)[q]; assert.ok(v >= was - 1e-9, q); was = v; }
});
test('a giant breaks into closed stones: every one of its triangles is in one of them, and no stone has a hole', () => {
  each((e, label, id) => {
    const n = e.stone.p.length / 9, tri = parts[id].giant.i.length / 3; assert.ok(n > tri && n < 2.8 * tri, `${label}: ${n} triangles of ${tri}`); assert.ok(e.bones.length >= 24 && e.bones.length <= 90, `${label}: ${e.bones.length} stones`);
    const key = (k) => [0, 1, 2].map((j) => Math.round(e.stone.r[3 * k + j] * 2e4)).join(), sides = new Map();
    for (let t = 0; t < n; t++) { const b = e.stone.b[3 * t]; assert.ok(b === e.stone.b[3 * t + 1] && b === e.stone.b[3 * t + 2]); if (b >= e.bones.length) continue; const K = [0, 1, 2].map((j) => key(3 * t + j)); if (new Set(K).size < 3) continue; K.forEach((a, j) => { const c = K[(j + 1) % 3], q = a < c ? `${b}:${a}|${c}` : `${b}:${c}|${a}`; sides.set(q, (sides.get(q) || 0) + 1); }); }
    const open = [...sides.values()].filter((v) => v % 2).length; assert.ok(open < 0.01 * sides.size, `${label}: ${open} open edges of ${sides.size}`);
  });
});
test('the S\'s giant falls with the arm it has now, as it lies asleep: the old one is gone, the pines on it are no stones, and it keeps its own picture and shade', () => {
  const f = file('s'), h = file('giant_hand_s'), d = h.extras('arm'), arm = h.part('arm'), old = f.part('giant'), g = parts.s.giant, n = old.p.length / 3, P = (k) => g.p.slice(3 * k, 3 * k + 3);
  assert.ok(d.cut.length > 100); assert.strictEqual(g.limb, old.i.length / 3 - d.cut.length);
  assert.ok(g.i.slice(0, 3 * g.limb).every((k) => k < n) && g.i.slice(3 * g.limb).every((k) => k >= n)); assert.strictEqual(g.i.length / 3 - g.limb, arm.i.length / 3 - 24 * d.pines.length, 'only the pines are left out');
  // its thumb and fingers lie where the arm's own rest has them: every bone's end is inside the giant's box there, near a point of its skin
  const at = (b) => b[3].map((v, j) => (v - d.origin[j]) / 10); for (const b of d.bones.filter((q) => d.fingers.flat().includes(q[0]))) { const p = at(b); let near = 9; for (let k = n; k < g.p.length / 3; k++) near = Math.min(near, Math.hypot(...P(k).map((v, j) => v - p[j]))); assert.ok(near < 0.02, `${b[0]}: ${near}`); }
  each((e, label, id) => { const L = e.stone.limb; assert.strictEqual(!!L, id === 's', label); assert.strictEqual(e.stone.s.length, e.stone.b.length); if (L) { assert.strictEqual((L[1] - L[0]) % 3, 0); assert.ok(L[1] - L[0] > 3000); } assert.strictEqual(e.stone.s.some((v) => v > 0.2), id === 's', label); assert.ok(e.stone.s.every((v) => v >= 0 && v <= 1)); });
});
test('before it falls every stone is where the giant had it; after, they lie on the table, lower than the giant was and within it', () => {
  each((e, label, id, k) => {
    const was = [], is = []; e.bones.forEach((b, j) => { const a = T.bonePose(b, 0), z = T.bonePose(b, 99); assert.deepStrictEqual(a.p, b.at, label); assert.ok(Math.abs(a.q[3]) === 1); is[j] = z; });
    const G = lands[id].giants.find((q) => q.part === 'giant' && q.side === k), far = new Map(), cell = (x, y) => `${Math.round(x / 0.02)},${Math.round(y / 0.02)}`; let low = 9, high = 0, tall = 0, sum = 0, sumWas = 0, out = 0, all = 0; const P = [];
    for (let i = 0; i < e.stone.p.length; i += 3) { const p = e.stone.p.slice(i, i + 3), c = cell(p[0], p[1]); far.set(c, Math.max(far.get(c) || 0, p[2])); }
    for (let i = 0; i < e.stone.p.length; i += 3) { const b = e.stone.b[i / 3]; if (b >= e.bones.length) continue; const p = e.stone.p.slice(i, i + 3), q = T.turn(is[b].q, e.stone.r.slice(i, i + 3).map((v, j) => v - e.bones[b].at[j])).map((v, j) => v + is[b].p[j]); P.push(q); low = Math.min(low, q[2]); high = Math.max(high, q[2]); tall = Math.max(tall, p[2]); sum += q[2]; sumWas += p[2]; all++; let near = false; for (let a = -1; a < 2; a++) for (let d = -1; d < 2; d++) near = near || far.has(cell(q[0] + a * 0.02, q[1] + d * 0.02)); if (!near) out++; }
    assert.ok(low > -0.012, `${label}: ${low}`); assert.ok(high < 0.85 * tall, `${label}: ${high} of ${tall}`); assert.ok(sum < 0.75 * sumWas, `${label}: a hill, not a giant: ${(sum / sumWas).toFixed(2)}`); assert.ok(out < 0.03 * all, `${label}: ${out} of ${all} points outside the giant`);
    assert.ok(e.bones.every((b) => b.from + b.takes <= T.END.LAST - T.END.FALL + 1e-9), `${label}: all lie still at the end`); assert.ok(G);
  });
});
test('no stone comes to lie in a lane: they stay under a road or beside it', () => {
  const K = require('./course.js');
  each((e, label, id) => { const c = lands[id].course; let worst = 0; for (let i = 0; i < e.stone.p.length; i += 9) { const b = e.stone.b[i / 3]; if (b >= e.bones.length) continue; const B = e.bones[b], z = T.bonePose(B, 99), q = T.turn(z.q, [0, 1, 2].map((j) => e.stone.r[i + j] - B.at[j])).map((v, j) => v + z.p[j]); for (const k of [0, 1]) { const n = K.locate(c, k, q); if (n.d < K.C.LANE_W / 2 - 0.003 && q[2] > n.z + 0.001 && q[2] < n.z + 0.03) worst++; } } assert.ok(worst <= 3, `${label}: ${worst} points in a lane`); });
});
test('the eyes: two, side by side on the face, each with an upper and a lower lid that turn apart; light comes out of the eyes, the mouth and the ear', () => {
  each((e, label, id) => {
    assert.strictEqual(e.lids.length, 4); assert.deepStrictEqual(e.lids.map((l) => l.turn > 0), [true, false, true, false]); assert.strictEqual(e.light.length, 4, label);
    const [a, b, mouth] = e.light, d = Math.hypot(...a.p.map((v, j) => v - b.p[j])); assert.ok(d > 0.02 && d < 0.09, `${label}: eyes ${d} apart`);
    let near = 9; for (let i = 0; i < e.stone.p.length; i += 3) near = Math.min(near, Math.hypot(...mouth.p.map((v, j) => v - e.stone.p[i + j]))); assert.ok(near < 0.02, `${label}: the mouth is ${near} from the giant`);
    for (const l of e.light) assert.ok(Math.abs(Math.hypot(...l.n) - 1) < 1e-6 && l.n[2] > -0.35, `${label}: up and out, not into the table`);
  });
});
test('every page breaks it the same way; the pines on it ride on the stone under them; there is ground under it', () => {
  const a = T.ending(lands.s, 0, parts.s), b = of('s', 0); assert.deepStrictEqual([a.bones, a.pines], [b.bones, b.pines]);
  each((e, label, id, k) => { const on = lands[id].place.filter((p) => p.part === 'pine' && p.on === k); assert.strictEqual(e.pines.length, on.length, label); assert.ok(e.pines.every((p) => p.bone >= 0 && p.bone < e.bones.length));
    const g = [lands[id].stone, lands[id].bare].flatMap(({ p, i }) => { const o = []; for (let q = 0; q < i.length; q += 3) { const t = [0, 1, 2].map((j) => p.slice(3 * i[q + j], 3 * i[q + j] + 3)); if (t.every((v) => v[2] < 0.003)) o.push(t); } return o; }), s = (a, b, x, y) => (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]);
    for (const { at: [x, y] } of e.bones) assert.ok(g.some(([a, b, c]) => { const q = [s(a, b, x, y), s(b, c, x, y), s(c, a, x, y)]; return q.every((v) => v > -1e-9) || q.every((v) => v < 1e-9); }) || lands[id].columns.some((c) => Math.hypot(c.x - x, c.y - y) < 0.0156) || Math.abs(x) > 0.69 || Math.abs(y) > 0.34, `${label}: no ground at ${x.toFixed(3)}, ${y.toFixed(3)}`); });
  assert.ok(of('s', 0).pines.length > 3);
});
test('the crossing\'s giants breathe out of their mouths: course.js knows where the model has them', () => {
  for (const k of [0, 1]) { const m = of('crossing', k).light[2].p, s = lands.crossing.course.snore[k].mouth; assert.ok(Math.hypot(...m.map((v, i) => v - s[i])) < 0.004, `${m} ${s}`); }
});
