// What only the double spiral's hidden hands do while they make their boulders (giant-hand-spiral.js; the rest: giant-hand.test.js): the rock over them is shut while they sleep and out of their way while
// they are up, and the boulder rolls down the screw's lowest step to the very place where the screw then lifts it. No THREE, no DOM.
const test = require('node:test'), assert = require('node:assert'), path = require('node:path');
const K = require('./course.js'), Ln = require('./land.js'), S = require('./screw.js'), G = require('./giant-hand.js'), Q = require('../../engine/client/index.js').physics.quat;
const M = require('./models/glb.js')(path.join(__dirname, 'models', 'giant_hand_spiral.glb')), d = M.extras('arm'), moves = G.handMoves('spiral'), a = G.makeArm(d), R = 0.015, mm = (v) => (v * 1000).toFixed(1), at = (B, p) => Q.rotate(B.q, p).map((v, i) => v + B.p[i]);
const m0 = K.minTable('spiral'), SIZES = [[m0.l, m0.w], [1.4, 0.7], [1.8, 0.7], [1.4, 1], [2, 1], [2.4, 0.8], [2.4, 1], [1.5, 1.5], [1.3, 0.65], [1.6, 0.9], [2.2, 0.9], [1.8, 1.2]];
const COURSES = SIZES.flatMap(([l, w]) => [1, 0.5, 1.5].map((h) => ({ label: `${l} x ${w}, height ${h}`, L: Ln.landscape({ cx: 0, cy: 0, ang: 0, z: 0, hx: l / 2, hy: w / 2 }, 'spiral', h) }))), all = (f) => { for (const { L, label } of COURSES) for (const k of [0, 1]) f(G.planHand(a, moves, L, L.course, k), `${label}, side ${k}`, L); };
const times = (secs) => { const out = []; for (let t = 0.05; t < secs + moves.back; t += t < 0.25 * secs || t > secs - 6 ? 0.07 : 0.7) out.push(t); return out; };
const { STONES } = moves;
// the balls along the arm at a moment: [bone, place (from the screw's foot, 1 = 10 cm), radius]
const balls = (h, o) => d.shapes.flatMap(([n, x, y, ra, rb]) => { const A = at(o.bones[n], x), B = at(o.bones[n], y); return [0, 0.25, 0.5, 0.75, 1].map((f) => [n, A.map((v, j) => v + (B[j] - v) * f - h.o[j]), ra + (rb - ra) * f]); });

test('the boulder starts its ride exactly where the hand let it roll to, and the ride takes over without a jump', () => all((h, label) => { for (const secs of [10, 20, 30]) {
  const c = h.course, on = S.screwRide(c, h.k, S.SCREW.MADE, R), b = G.poseHand(h, G.handAt(h, secs - 0.05, secs)).ball, next = S.screwRide(c, h.k, S.SCREW.MADE + 0.0002, R);
  assert.ok(Math.hypot(...b.p.map((v, i) => v - on.p[i])) < 1e-9 && Math.abs(b.q[3]) > 1 - 1e-9, `${label}: ${mm(Math.hypot(...b.p.map((v, i) => v - on.p[i])))} mm off`); assert.ok(next.up && next.size === 1 && Math.hypot(...b.p.map((v, i) => v - next.p[i])) < 0.001, `${label}: a jump`);
} }));
test('out of the hand it hops onto the lowest step and rolls down it: never through the step, the core, the flight above or the slender column', (t) => {
  const w = { low: 9, core: 9, top: 9, rod: 9 }; all((h, label) => {
    const c = h.course, s = S.screwOf(c, h.k), secs = 20; let was = null;
    for (let f = 0; f <= 1.0001; f += 0.01) {
      const m = G.handAt(h, G.landAt(secs) - h.flight * (1 - Math.min(1, f)) + 1e-6, secs), { p } = G.poseHand(h, m).ball; if (was) assert.ok(Math.hypot(...p.map((v, i) => v - was[i])) < 0.004, `${label}: it jumps`); was = p;
      const x = p[0] - s.x, y = p[1] - s.y, far = Math.hypot(x, y); w.core = Math.min(w.core, far - R - s.core); for (const q of s.rods) w.rod = Math.min(w.rod, Math.hypot(p[0] - q[0], p[1] - q[1]) - R - s.rod);
      if (far > s.r + 0.002) continue; const turn = (((Math.atan2(y, x) - s.at) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI), step = s.z0 + (s.pitch * (turn > 6.2 ? 0 : turn)) / (2 * Math.PI); w.low = Math.min(w.low, p[2] - R - step); w.top = Math.min(w.top, step + s.pitch - 0.006 - p[2] - R);
    }
  }); t.diagnostic(Object.entries(w).map(([n, v]) => `${n} ${mm(v)} mm`).join(', ')); for (const [n, v] of Object.entries(w)) assert.ok(v > -0.0004, `${n}: ${mm(v)} mm`);
});
test('the rock is shut while the hand sleeps, and only one rune shows, its own side\'s', () => all((h, label) => {
  for (const t of [null, 20 + moves.back]) { const o = G.poseHand(h, G.handAt(h, t, 20)); for (let i = 0; i < STONES; i++) { const b = o.bones[`stone${i}`]; assert.ok(Math.hypot(...b.p) < 1e-6 && Math.abs(b.q[3]) > 1 - 1e-9, `${label}: stone ${i} is not shut`); } assert.ok(Math.hypot(...o.bones[`rune${h.k}`].p) < 1e-6 && o.bones[`rune${1 - h.k}`].p[2] < -1); for (const [n, p, r] of balls(h, o)) assert.ok(p[2] + r < -0.3, `${label}: ${n} shows at rest`); }
}));
// the points of every stone, from the glb: the name of the bone each point goes with
function joints(file) { const b = require('node:fs').readFileSync(file), n = b.readUInt32LE(12), g = JSON.parse(b.subarray(20, 20 + n)), a = g.accessors[g.meshes[0].primitives[0].attributes.JOINTS_0], w = g.accessors[g.meshes[0].primitives[0].attributes.WEIGHTS_0], from = (q) => 28 + n + (g.bufferViews[q.bufferView].byteOffset || 0), names = g.skins[0].joints.map((i) => g.nodes[i].name);
  return [...Array(a.count).keys()].map((i) => { const W = [0, 1, 2, 3].map((j) => b.readFloatLE(from(w) + 16 * i + 4 * j)), j = W.indexOf(Math.max(...W)); return names[a.componentType === 5121 ? b[from(a) + 4 * i + j] : b.readUInt16LE(from(a) + 8 * i + 2 * j)]; }); }
const P = M.part('arm'), J = joints(path.join(__dirname, 'models', 'giant_hand_spiral.glb')), stones = [...Array(STONES).keys()].map((i) => J.flatMap((n, k) => (n === `stone${i}` ? [[0, 1, 2].map((j) => P.p[3 * k + j] * 10 + d.origin[j])] : [])));
test('the stones of the rock are out of the hand\'s way, whatever it does', (t) => {
  let worst = [9]; all((h, label) => { if (h.k) return; for (const secs of [10, 20]) for (const s of times(secs)) { const o = G.poseHand(h, G.handAt(h, s, secs)), B = balls(h, o).filter(([, p, r]) => p[2] + r > 0); if (!B.length) continue; stones.forEach((V, i) => { for (const v of V) { const p = at(o.bones[`stone${i}`], v).map((x, j) => x - h.o[j]); if (p[2] < 0) continue; for (const [n, q, r] of B) { const e = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) - r; if (e < worst[0]) worst = [e, `${n} and stone ${i} at ${s.toFixed(2)} of ${secs} s, ${label}`]; } } }); } });
  t.diagnostic(`least room: ${(worst[0] * 100).toFixed(1)} mm (${worst[1]})`); assert.ok(worst[0] > -0.03, `${(worst[0] * 100).toFixed(1)} mm: ${worst[1]}`);
});
test('it works close beside the screw and touches neither the turning steps nor the slender column', (t) => {
  let worst = [9]; all((h, label) => { if (h.k) return; const s = S.screwOf(h.course, 0); for (const secs of [10, 20]) for (const u of times(secs)) for (const [n, p, r] of balls(h, G.poseHand(h, G.handAt(h, u, secs)))) { if (p[2] + r < 0) continue; const [x, y] = G.fromHand(h, p.map((v, i) => v + h.o[i])); for (const [e, what] of [[Math.hypot(x - s.x, y - s.y) - s.r - r / 10, 'the steps'], ...s.rods.map((q) => [Math.hypot(x - q[0], y - q[1]) - s.rod - r / 10, 'the slender column'])]) if (e < worst[0]) worst = [e, `${n} and ${what} at ${u.toFixed(2)} of ${secs} s, ${label}`]; } });
  t.diagnostic(`least room: ${mm(worst[0])} mm (${worst[1]})`); assert.ok(worst[0] > 0.0005, `${mm(worst[0])} mm: ${worst[1]}`);
});
test('while the hand kneads and draws, the broken rim stands up round its wrist', () => all((h, label) => {
  for (const s of [5, 12]) { const o = G.poseHand(h, G.handAt(h, s, 20)), up = stones.filter((V, i) => Math.max(...V.map((v) => at(o.bones[`stone${i}`], v)[2] - h.o[2])) > 0.1).length; assert.ok(up >= 5, `${label}: ${up} stones show at ${s} s`); }
}));
test('no pine, column or arm stands where the rock is or where its stones come to lie', (t) => {
  let worst = [9]; all((h, label, L) => {
    const open = [1.6, 5].map((s) => G.poseHand(h, G.handAt(h, s, 20))), w = S.screwOf(h.course, h.k), near = L.columns.filter((q) => !(q.foot > 0.03)).map((q) => [q.x, q.y, 0.0155, 'a column']).concat(L.place.filter((q) => q.part === 'pine' || q.part === 'stone').map((q) => [q.x, q.y, 0.032 * q.s, `a ${q.part}`]), [[w.x, w.y, w.r, 'the screw']], w.rods.map((q) => [q[0], q[1], w.rod, 'the slender column']));
    stones.forEach((V, i) => { for (const b of [{ q: [0, 0, 0, 1], p: [0, 0, 0] }, ...open.map((o) => o.bones[`stone${i}`])]) for (const v of V) { const p = G.fromHand(h, at(b, v)); if (p[2] < 0) continue; for (const [x, y, r, what] of near) { const e = Math.hypot(p[0] - x, p[1] - y) - r; if (e < worst[0]) worst = [e, `stone ${i} and ${what}, ${label}`]; } } });
  }); t.diagnostic(`least room: ${mm(worst[0])} mm (${worst[1]})`); assert.ok(worst[0] > -0.001, `${mm(worst[0])} mm: ${worst[1]}`);
});
