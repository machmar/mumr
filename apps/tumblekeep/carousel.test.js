// The trap tunnels (carousel.js, models/tunnels.glb): a flick spins on and comes to rest exactly on a trap, and every trap rides from tunnel to stand to tunnel without a jump, on the rail and clear of the stone. No THREE, no DOM.
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const fs = require('node:fs');
const T = require('./carousel.js');
const Q = require('../../engine/client/index.js').physics.quat;

const COUNTS = Array.from({ length: 20 }, (_, i) => i + 1), ring = (a, b, n) => { const d = (((a - b) % n) + n) % n; return Math.min(d, n - d); };
const run = (p, v, n, dt = 1 / 72, most = 10) => { let t = 0, far = 0; while (v !== 0 || p !== Math.round(p)) { const s = T.carouselStep(p, v, dt, n); let d = s.p - p; d -= n * Math.round(d / n); far += d; p = s.p; v = s.v; t += dt; assert.ok(t < most, 'it never rests'); } return { p, t, far }; };

test('it always comes to rest exactly on a trap, for 1 to 20 traps, any flick either way', () => {
  for (const n of COUNTS) for (let v = -60; v <= 60; v += 3.7) for (const p of [0, 0.31, 0.5, n - 0.01]) { const r = run(p, v, n); assert.ok(Number.isInteger(r.p) && r.p >= 0 && r.p < n, `${n} traps, ${v}: rests at ${r.p}`); }
});
test('an ordinary flick rests within 1.5 s, a hard one soon after', () => {
  for (const n of [1, 3, 8, 20]) { for (const v of [4, 8, 12, 16]) assert.ok(run(0, v, n).t <= 1.5, `${v}: ${run(0, v, n).t.toFixed(2)} s`); assert.ok(run(0, 60, n).t < 2); }
});
test('a harder flick goes further, a touch goes back to where it was', () => {
  let last = -1; for (let v = 0; v <= 60; v += 1) { const { far } = run(0, v, 20); assert.ok(far >= last - 1e-6, `${v}`); last = far; } assert.ok(last >= 9);
  assert.strictEqual(run(0, 1, 5).p, 0); assert.strictEqual(run(0.3, 0, 5).p, 0); assert.strictEqual(run(0.7, 0, 5).p, 1); assert.strictEqual(run(4.7, 0, 5).p, 0);
  assert.strictEqual(run(0, 10, 5).far, -run(0, -10, 5).far);
});
test('it does not matter how long a step is', () => { for (const v of [5, 17, -40]) for (const dt of [0.001, 0.011, 0.05, 0.3]) assert.strictEqual(run(0.2, v, 7, dt).p, run(0.2, v, 7).p, `${v} ${dt}`); });
test('at rest it stays, and nobody needs to know its history: step from any moment ends on the same trap', () => {
  assert.deepStrictEqual(T.carouselStep(3, 0, 0.01, 7), { p: 3, v: 0 }); let p = 0, v = 23; const end = run(p, v, 9).p; for (let i = 0; i < 40; i++) { ({ p, v } = T.carouselStep(p, v, 0.013, 9)); assert.strictEqual(run(p, v, 9).p, end); }
});

test('at rest one trap stands on the stand, level, its face to the player, and the next ones wait in the tunnels', () => {
  const { WAY } = T.CAROUSEL;
  for (const n of COUNTS) for (let at = 0; at < n; at++) {
    const P = Array.from({ length: n }, (_, i) => T.carouselPose(i, at, n)); assert.deepStrictEqual(P[at], { p: WAY.stand, q: [0, 0, 0, 1], size: 1, hidden: false }); assert.strictEqual(P.filter((x) => !x.hidden).length, n < 3 ? 1 : 3, `${n} traps`);
    if (n > 2) { const l = P[(at + 1) % n], r = P[(at + n - 1) % n]; assert.ok(l.p[1] > 0.03, 'the next one waits on the left'); assert.deepStrictEqual([l.p[0], -l.p[1], l.p[2]], r.p); }
  }
});
test('a trap moves without a jump, and where it goes round from one end to the other it is hidden', () => {
  for (const n of COUNTS) for (let i = 0; i < n; i++) {
    let last = null; const d = 0.002; for (let p = 0; p <= n + d; p += d) { const a = T.carouselPose(i, p % n, n); if (last) { const go = Math.hypot(...a.p.map((v, j) => v - last.p[j])), turn = 2 * Math.acos(Math.min(1, Math.abs(a.q.reduce((s, v, j) => s + v * last.q[j], 0)))); if (a.hidden && last.hidden) { last = a; continue; } assert.ok(go < 3 * T.CAROUSEL.SLOT * d * 1.25, `${n} traps, ${i} at ${p.toFixed(3)}: ${go}`); assert.ok(turn < 0.03 && Math.abs(a.size - last.size) < 0.006); } last = a; }
  }
});
test('a drag of one slot moves the trap on the stand as far as the hand', () => { for (const x of [0.05, 0.1, 0.15]) { const a = T.carouselPose(0, x, 5).p; assert.ok(Math.abs(Math.hypot(a[0] - T.CAROUSEL.WAY.stand[0], a[1]) - x * T.CAROUSEL.SLOT) < 1e-5); assert.ok(a[1] < 0, 'forward is to the right'); } });

// ---- the model: what rides fits it
const FILE = path.join(__dirname, 'models', 'tunnels.glb'), skip = !fs.existsSync(FILE) && 'the model is not made yet', G = skip ? null : require('./models/glb.js')(FILE);
const points = (name) => { const { p } = G.part(name), o = []; for (let i = 0; i < p.length; i += 3) o.push(p.slice(i, i + 3)); return o; }, tris = (name) => G.part(name).i.length / 3, MINI = ['mini_mouth', 'mini_chisel', 'mini_road'], glow = (n) => [n, ...(G.names.includes(n + '_glow') ? [n + '_glow'] : [])];
const mm = (v) => (v * 1000).toFixed(2);
const box = (names) => { const P = names.flatMap(points); return [0, 1, 2].map((j) => [Math.min(...P.map((q) => q[j])), Math.max(...P.map((q) => q[j]))]); };
test('the model keeps to its limits', { skip }, () => {
  const sum = (a) => a.reduce((s, n) => s + tris(n), 0); assert.ok(sum(['tunnels', 'glow']) <= 1850, `still: ${sum(['tunnels', 'glow'])}`); assert.ok(sum(['controls', 'controls_glow', 'stick', 'stick_glow', 'end']) <= 1250, `controls: ${sum(['controls', 'controls_glow', 'stick', 'stick_glow', 'end'])}`); for (const n of MINI) assert.ok(sum(glow(n)) <= 400, `${n}: ${sum(glow(n))}`);
  assert.ok(G.bytes < 1.7e6); const far = box(['controls', 'controls_glow']); assert.ok(far[0][0] >= -0.0701 && far[0][1] <= 0.0701 && far[1][0] >= 0.0999 && Math.abs(far[1][1] - 0.26 - require('./course.js').C.LEFT) < 1e-5 && far[2][0] >= -0.0201 && far[2][1] < 0.0502, JSON.stringify(far));
  const [x, y, z] = box(['tunnels', 'glow']); assert.ok(x[0] >= -0.07 && x[1] <= 0.07 && y[0] >= -0.1 && y[1] <= 0.1 && z[0] >= -0.0201 && z[1] <= 0.12, JSON.stringify([x, y, z]));
  for (const n of MINI) { const b = box(glow(n)); assert.ok(b[2][0] > -0.0003 && b[2][0] < 0.001 && b.slice(0, 2).every(([a, e]) => e - a < 0.0325 && e - a > 0.015), `${n} ${JSON.stringify(b)}`); }
});
test('the controls stand on the same ledge as the tunnels: one height, one edge, no gap', { skip }, () => {
  const seam = (n) => new Set(points(n).filter((p) => Math.abs(p[1] - 0.1) < 6e-5).map((p) => `${mm(p[0])} ${mm(p[2])}`)), a = seam('tunnels'), b = seam('controls'), edge = [['front', -1], ['back', 1]];
  for (const [what, s] of edge) for (const x of [0.07, 0.07 - 0.31 * 0.022]) for (const S of [a, b]) assert.ok([...S].some((q) => { const [u, z] = q.split(' ').map(Number); return Math.abs(u - s * x * 1000) < 0.1 && z > 0.5; }), `${what}: the edge goes through`);
  const ground = (S) => [...S].map((q) => +q.split(' ')[1]).filter((z) => z < 0 && z > -0.6); for (const S of [a, b]) assert.ok(ground(S).length >= 2 && ground(S).every((z) => z === -0.44), `the ground is level across the seam: ${ground(S)}`);
  const end = box(['end']); assert.ok(end[1][0] >= 0.1 - 6e-5 && end[1][1] < 0.108 && end[0][0] < -0.0699 && end[0][1] > 0.0699, 'without a carousel a row of stones closes the ledge, on the controls\' side of the seam');
});
test('the stones round a cave mouth are one single body: from one foot over the top to the other', { skip }, () => {
  const { p, i } = G.part('tunnels'), key = (k) => [0, 1, 2].map((j) => Math.round(p[3 * k + j] * 1e6)).join(), up = new Map(), root = (k) => { while (up.has(k) && up.get(k) !== k) k = up.get(k); return k; };
  for (let t = 0; t < i.length; t += 3) for (const [a, b] of [[0, 1], [1, 2]]) { const x = root(key(i[t + a])), y = root(key(i[t + b])); if (x !== y) up.set(x, y); }
  const { WAY } = T.CAROUSEL, m = WAY.mouth, d = [WAY.bend[0] - m[0], WAY.bend[1] - m[1]], l = Math.hypot(...d);
  for (const s of [1, -1]) {
    const o = [d[0] / l, (d[1] / l) * s], bodies = new Map(); for (let k = 0; k < p.length / 3; k++) { const w = [p[3 * k] - m[0], p[3 * k + 1] - m[1] * s], a = w[0] * o[0] + w[1] * o[1], side = w[1] * o[0] - w[0] * o[1]; if (Math.abs(a - WAY.arch) > 0.0002 || Math.hypot(side, Math.max(0, p[3 * k + 2] - m[2] - WAY.high)) > WAY.open + 0.009) continue; const r = root(key(k)); bodies.set(r, (bodies.get(r) || []).concat([[side, p[3 * k + 2]]])); }
    const front = [...bodies.values()].filter((b) => b.some((q) => q[1] < 0) && Math.max(...b.map((q) => q[1])) > 0.03); assert.strictEqual(front.length, 1); assert.ok(Math.min(...front[0].map((q) => q[0])) < -WAY.open + 0.001 && Math.max(...front[0].map((q) => q[0])) > WAY.open - 0.001, 'both feet');
  }
});
test('the stones fit on their pedestals, and the stick leans every way without touching its socket', { skip }, () => {
  const C = require('./course.js').C, B = require('./rules.js').BLOCK, { STICK } = require('./referee.js'), P = points('controls');
  for (const [y, b] of [[0.26 - 0.046, B.fixed], [0.26 - 0.12, B.loose]]) { const top = P.filter((p) => Math.abs(p[2] - C.STEP) < 0.0002 && Math.hypot(p[0], p[1] - y) < 0.032); assert.ok(top.length >= 12 && Math.min(...top.map((p) => Math.hypot(p[0], p[1] - y))) > Math.hypot(b[0], b[1]) / 2, 'the whole stone lies on it'); assert.ok(!P.some((p) => p[2] > C.STEP + 0.0001 && Math.hypot(p[0], p[1] - y) < 0.034), 'nothing sticks out of it'); }
  const S = points('stick'), ring = 0.61 * 0.022, high = 0.0076; assert.ok(Math.abs(Math.max(...points('stick_glow').map((p) => p[2])) - STICK.H) < 0.009, 'its light is where the referee looks for the hand');
  for (let a = 0; a < 6.28; a += 0.2) { const q = [-Math.sin(a), Math.cos(a), 0], t = Math.atan2(STICK.LEAN, STICK.H), Q_ = Q.fromAxisAngle(q, t); for (const p of S) { const w = Q.rotate(Q_, p); if (w[2] < high) continue; assert.ok(w[2] > high + 0.0002 || Math.hypot(w[0], w[1]) < ring, `${a.toFixed(1)}: ${w}`); } for (const p of S) if (p[2] > 0.0135) { const w = Q.rotate(Q_, p); assert.ok(w[2] > high || Math.hypot(w[0], w[1]) < ring, `the shaft at ${a.toFixed(1)}`); } }
});
test('every trap rides through the arch and is behind the dark when it is hidden', { skip }, () => {
  const { WAY } = T.CAROUSEL, m = WAY.mouth, d = [WAY.bend[0] - m[0], WAY.bend[1] - m[1]], l = Math.hypot(...d), out = d.map((v) => v / l);
  for (const n of MINI) { const P = glow(n).flatMap(points); for (let s = 0; s <= 1.5; s += 0.02) { const a = T.carouselPose(1, 1 - s, 5); for (const q of P) { const w = Q.rotate(a.q, q.map((v) => v * a.size)).map((v, j) => v + a.p[j]), along = (w[0] - m[0]) * out[0] + (w[1] - m[1]) * out[1], side = (w[0] - m[0]) * -out[1] + (w[1] - m[1]) * out[0], up = w[2] - m[2];
    if (along < WAY.arch && along > -WAY.dark) assert.ok(up < WAY.high ? Math.abs(side) < WAY.open : Math.hypot(side, up - WAY.high) < WAY.open, `${n} at ${s.toFixed(2)} touches the arch: ${[side, up]}`); if (a.hidden) assert.ok(along < -WAY.dark, `${n} at ${s.toFixed(2)} is hidden but still in sight`); } } }
});
