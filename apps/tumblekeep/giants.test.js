// How alive the sleeping giants are (giants.js): their breath, their hearts and the eyes in the gates come from the shared state and the shared clock alone, and whatever breathes stays clear of the roads. No THREE, no DOM.
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const T = Object.assign({}, require('./course.js'), require('./land.js'), require('./giants.js'));
const { T: R } = require('./rules.js'), { GIANTS } = require('./models/giants.js'), glb = require('./models/glb.js');
const match = (o = {}) => Object.assign({ phase: 'match', map: 's', set: { features: true }, gates: [100, 100], winner: null, snore: null }, o), NOW = 1.7e12;
const over = (from, to, step, fn) => { for (let t = from; t < to; t += step) fn(t); };

test('a breath: one in 6 s, never out of 0 to 1, without a jump, the two giants in turn, and the same for whoever asks at the same moment', () => {
  const all = [[], []]; let was = null;
  over(NOW, NOW + 12000, 20, (t) => { const b = [0, 1].map((k) => T.breathAt(match(), k, t, 0)); assert.deepStrictEqual(b, [0, 1].map((k) => T.breathAt(match(), k, t, 99))); b.forEach((x, k) => { assert.ok(x >= 0 && x <= 1); all[k].push(x); if (was) assert.ok(Math.abs(x - was[k]) < 0.03, `${x - was[k]}`); }); was = b; });
  for (const k of [0, 1]) { assert.ok(Math.max(...all[k]) > 0.99 && Math.min(...all[k]) < 0.01); all[k].slice(0, 300).forEach((x, i) => assert.ok(Math.abs(x - all[k][i + 300]) < 1e-3)); }
  assert.ok(all[0].every((x, i) => Math.min(x, all[1][i]) < 0.6), 'never both full');
});
test('where a giant snores its chest goes up as it breathes in and down as it blows; the other one breathes shallowly; a dead one not at all', () => {
  const at = (what, age, k = 0) => T.breathAt(match({ map: 'crossing', snore: what && { side: 0, what, n: 4 } }), k, NOW, age), { IN, OUT } = R.SNORE;
  assert.deepStrictEqual([at('in', 0), at('in', IN), at('out', 0), at('out', OUT), at('out', 60), at(null, 1)], [0, 1, 1, 0, 0, 0]); assert.ok(at('in', IN / 2) > 0.4 && at('out', OUT / 2) < 0.6);
  assert.ok(at('in', IN, 1) > 0.2 && at('in', IN, 1) < 0.5);
  for (const s of [match({ map: 'crossing', set: { features: false } }), match({ map: 'crossing', phase: 'setup' }), null]) assert.ok([0, 1, 2, 3, 4, 5].some((x) => T.breathAt(s, 0, NOW + 1000 * x, 0) > 0.5), 'it breathes by the clock where nobody snores');
  over(NOW, NOW + 6000, 500, (t) => assert.strictEqual(T.breathAt(match({ phase: 'over', winner: 1 }), 0, t, 0), 0)); assert.ok([0, 1, 2, 3, 4, 5].some((x) => T.breathAt(match({ phase: 'over', winner: 1 }), 1, NOW + 1000 * x, 0) > 0.5));
});
test('the heart beats faster the less its gate has left, on the shared clock, and stops when its giant is dead', () => {
  const beats = (left) => { let n = 0, was = null; over(NOW, NOW + 60000, 10, (t) => { const b = T.heart(match({ gates: [left, 100] }), 0, t); assert.ok(b.light > 0.3 && b.light <= 1); if (was !== null && b.n !== was) n++; was = b.n; }); return n; };
  const n = [100, 70, 50, 30, 10, 0].map(beats); assert.ok(n[0] >= 25 && n[0] <= 31, `${n} in a minute`); for (let i = 1; i < n.length; i++) assert.ok(n[i] > n[i - 1], `${n}`); assert.ok(n[5] <= 110, `${n}`);
  for (const w of [0, 1]) { const s = match({ phase: 'over', winner: w, gates: [100, 100].map((x, k) => (k === w ? x : 0)) }); assert.strictEqual(T.heart(s, 1 - w, NOW).light, 0); assert.ok(T.heart(s, w, NOW).light > 0.3); }
  assert.strictEqual(T.heart(null, 0, NOW).n, T.heart(match({ phase: 'setup', gates: [3, 3] }), 0, NOW).n, 'before a match every heart is calm');
});
test('a heart is heard only when its gate is weak, one thump a beat, the weaker gate\'s', () => {
  const heard = (o) => { const s = new Set(); over(NOW, NOW + 6000, 10, (t) => s.add(T.thump(match(o), t))); return [...s]; };
  assert.deepStrictEqual(heard({}), [null]); assert.deepStrictEqual(heard({ gates: [60, 90] }), [null]); assert.deepStrictEqual(heard({ gates: [5, 5], phase: 'over', winner: 0 }), [null]); assert.deepStrictEqual(heard({ gates: [5, 5], phase: 'setup' }), [null]);
  const n = heard({ gates: [100, 30] }).length; assert.ok(n >= 5 && n <= 7, `${n}`); assert.ok(heard({ gates: [30, 5] }).length > n);
});
const TABLE = { cx: 1, cy: 2, ang: 0.4, z: 0.74, hx: 0.7, hy: 0.35 };
test('an eye goes 3.8 mm after the boulder it looks at, twice as far as at first (headset run 5): up, down and to both sides, also in a gate that is turned; with none it looks down the road', () => {
  for (const yaw of [0, 0.7, 3.1]) {
    const q = { x: 0.2, y: -0.1, z: 0.1, yaw }, at = (along, left, up) => [q.x + along * Math.cos(yaw) - left * Math.sin(yaw), q.y + along * Math.sin(yaw) + left * Math.cos(yaw), q.z + up], near = (a, b) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 1e-9, `${a}, ${b}`));
    near(T.eyeLook(q, at(0, 0, 0.3)), [0.0038, 0]); near(T.eyeLook(q, at(0, 0.2, 0)), [0, -0.0038]); near(T.eyeLook(q, at(0, -0.2, 0)), [0, 0.0038]); near(T.eyeLook(q, at(-0.5, 0, 0)), [0, 0]); near(T.eyeLook(q, null), [-0.4 * 0.0038, 0]);
  }
});
test('an eye: half shut while nothing comes, wide open for a boulder close to its gate, on every map; it looks at the boulder; squeezed shut by a hit', () => {
  const none = { boulders: [1, 1], items: [] }; assert.ok(T.eyeOpen(0, 99) > 0.3 && T.eyeOpen(0, 99) < 0.55); assert.ok(T.eyeOpen(1, 99) > 0.95); for (const d of [0, 1]) assert.ok(T.eyeOpen(d, 0.15) < 0.1); assert.ok(T.eyeOpen(0, 1) > 0.8, 'then it stares'); assert.strictEqual(T.eyeOpen(0, 9), T.eyeOpen(0, 1e9));
  for (const { id } of T.MAPS) {
    const c = T.fitCourse(id === 's' ? TABLE : Object.assign({}, TABLE, { hx: 0.8, hy: 0.45 }), id);
    for (const g of [0, 1]) {
      const l = c.lanes[1 - g], on = (left, side = 1 - g, kind = 0) => { const p = T.along(l.main, l.cumMain, l.length - left); return { boulders: [2, 2], items: [{ i: side, kind, side, val: 127, p: [p[0], p[1], p[2] + 0.015], q: [0, 0, 0, 1] }] }; };
      assert.strictEqual(T.danger(c, none, g), 0); assert.strictEqual(T.danger(c, null, g), 0); assert.ok(T.danger(c, on(0.06), g) > 0.95, `${id} ${g}: ${T.danger(c, on(0.06), g)}`); assert.ok(T.danger(c, on(0.06, 1 - g, 12), g) > 0.95, 'one of a split one'); assert.strictEqual(T.danger(c, on(l.length * 0.95), g), 0, `${id}: at its start`);
      const b = on(0.2), at = T.nearestBall(b, [0, 0, 0]); assert.strictEqual(at, b.items[0].p); assert.strictEqual(T.nearestBall(none, [0, 0, 0]), null);
      let was = 1; over(0.05, 0.7, 0.05, (x) => { const d = T.danger(c, on(x), g); assert.ok(d <= was + 1e-6, `${id} ${g} at ${x}`); was = d; });
      assert.strictEqual(T.danger(c, on(0.06), 1 - g), 0, `${id}: the other gate`);
    }
  }
});

const SIZES = [[1.2, 0.6], [1.4, 0.7], [2.4, 1.0], [1.5, 1.5]];
for (const id of Object.keys(GIANTS)) test(`${id}: what swells stays on the giant's chest and head, under 2 mm, outwards, and nothing within 4 mm of a road, a column or a carrying arm moves`, () => {
  const M = glb(path.join(__dirname, 'models', `${id}.glb`)), giant = M.part('giant'), lids = M.part('eyelids'); let fits = 0;
  for (const [l, w] of SIZES) for (const h of [1, 0.5]) {
    const L = T.landscape({ hx: l / 2, hy: w / 2 }, id, h); if (!L) continue; fits++;
    const set = T.limbs(L, M.part), S = T.swell(L, giant, lids, set.p), label = `${id}, ${l} x ${w}, height ${h}`; assert.strictEqual(S.length, giant.p.length + lids.p.length);
    const P = giant.p.concat(lids.p); let most = 0, moved = 0; const bad = (...why) => assert.fail(`${label}: ${why.join(' ')}`);
    // (what stands near, by the square centimetre)
    const by = new Map(), put = (x, y, e) => { for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const k = `${Math.round(x * 100) + a},${Math.round(y * 100) + b}`; by.has(k) ? by.get(k).push(e) : by.set(k, [e]); } };
    for (const c of L.columns) put(c.x, c.y, [c.x, c.y, (c.foot || 0) - 0.003, c.h + 0.003, 0.0155 + 0.003]); for (let j = 0; j < set.p.length; j += 3) put(set.p[j], set.p[j + 1], [set.p[j], set.p[j + 1], set.p[j + 2] - 0.002, set.p[j + 2] + 0.002, 0.002]);
    for (const q of L.giants) if (q.part === 'giant') {
      const co = Math.cos(q.yaw), si = Math.sin(q.yaw), f = q.flip ? -1 : 1;
      for (let j = 0; j < S.length; j += 3) {
        const far = Math.hypot(S[j], S[j + 1], S[j + 2]) * q.s; if (far < 2e-5) continue; most = Math.max(most, far); moved++;
        const x = q.x + q.s * (co * f * P[j] - si * P[j + 1]), y = q.y + q.s * (si * f * P[j] + co * P[j + 1]), z = P[j + 2] * q.s; if (S[j + 2] < 0 || z < 0.004) bad('down, or at the ground');
        for (const e of by.get(`${Math.round(x * 100)},${Math.round(y * 100)}`) || []) if (z > e[2] && z < e[3] && Math.hypot(e[0] - x, e[1] - y) < e[4]) bad('beside a column or an arm', x, y, z);
        for (const k of j % 4 ? [] : [0, 1]) { const n = T.locate(L.course, k, [x, y, z]); if (n.d < 0.053 && z < n.z + 0.028 && z > n.z - 0.013) bad((n.d * 1000).toFixed(1), "mm from a lane's middle, moved", (far * 1000).toFixed(2)); }
      }
    }
    // (the same place always moves the same way, so no seam of the picture opens)
    const seen = new Map(); for (let j = 0; j < S.length; j += 3) { const key = `${P[j]},${P[j + 1]},${P[j + 2]}`, o = seen.get(key); if (o === undefined) seen.set(key, j); else if (Math.hypot(S[j] - S[o], S[j + 1] - S[o + 1], S[j + 2] - S[o + 2]) > 2e-6) bad('a seam opens'); }
    assert.ok(most > 0.0008 && most < 0.002, `${label}: ${(most * 1000).toFixed(2)} mm`); assert.ok(moved > 0.05 * S.length / 3, `${label}: ${moved} points`);
  }
  assert.ok(fits >= 6, `${fits}`);
});
