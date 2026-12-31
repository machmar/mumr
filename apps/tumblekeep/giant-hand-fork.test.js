// What only the fork's giants do while they make their boulders (giant-hand-fork.js; the rest: giant-hand.test.js): a pillar holds the plaza as long as a hand is away, and the hand never touches an
// owl or its pedestal. No THREE, no DOM.
const test = require('node:test'), assert = require('node:assert'), path = require('node:path');
const K = require('./course.js'), P = require('./post.js'), Ln = require('./land.js'), Ow = require('./owl.js'), G = require('./giant-hand.js'), Q = require('../../engine/client/index.js').physics.quat;
const d = require('./models/glb.js')(path.join(__dirname, 'models', 'giant_hand_fork.glb')).extras('arm'), moves = G.handMoves('fork'), a = G.makeArm(d), mm = (v) => (v * 1000).toFixed(1), at = (M, p) => Q.rotate(M.q, p).map((v, i) => v + M.p[i]);
const m0 = K.minTable('fork'), SIZES = [[m0.l, m0.w], [1.4, 0.7], [1.8, 0.7], [1.4, 1], [2, 1], [2.4, 0.8], [2.4, 1], [1.5, 1.5]], TOP = [2.1, 3.8, 1.9], R = 0.17;      // (R: its corners; its flat sides are at 0.86 of that. TOP: the middle of the pillar's top in the model)
const LANDS = SIZES.flatMap(([l, w]) => [1, 0.5, 1.5].map((h) => ({ label: `${l} x ${w}, height ${h}`, L: Ln.landscape({ cx: 0, cy: 0, ang: 0, z: 0, hx: l / 2, hy: w / 2 }, 'fork', h) })).filter((q) => q.L)), all = (f) => { for (const { L, label } of LANDS) for (const k of [0, 1]) f(G.planHand(a, moves, L, L.course, k), `${label}, side ${k}`, L); };
const times = (secs) => { const out = []; for (let t = 0.05; t < secs + moves.back; t += t < 0.18 * secs || t > secs - 6 ? 0.1 : 1) out.push(t); return out; };
// the arm at a moment as balls [bone, place (course frame), radius], and the middle of the pillar's top
const balls = (h, o) => d.shapes.flatMap(([n, x, y, ra, rb], i) => { const A = at(o.bones[n], x), B = at(o.bones[n], y); return [0, 0.25, 0.5, 0.75, 1].map((f) => [n, G.fromHand(h, A.map((v, j) => v + (B[j] - v) * f)), ((ra + (rb - ra) * f) * h.s) / 10, i]); }), topOf = (h, o) => G.fromHand(h, at(o.bones.pillar, TOP));

const SIDES = process.env.LAND ? process.env.LAND.split('/').map(Number) : [0, 1]; LANDS.splice(0, LANDS.length, ...LANDS.filter((_, i) => i % SIDES[1] === SIDES[0]));      // (LAND=0/4: only every fourth course, to run it in parts)
test('the pillar is under the grass at rest, and all the way up as long as the hand is anywhere else', () => all((h, label) => {
  const rest = G.poseHand(h, G.handAt(h, null, 40)), was = balls(h, rest), full = G.fromHand(h, moves.pillar(h.x_).at.map((v, i) => v + d.origin[i]))[2]; assert.ok(topOf(h, rest)[2] < -0.001, `${label}: it stands at rest`);
  for (const secs of [20, 40, 60]) { let up = 0; for (const t of times(secs)) {
    const o = G.poseHand(h, G.handAt(h, t, secs)), off = Math.max(...balls(h, o).map((b, i) => Math.hypot(...b[1].map((v, j) => v - was[i][1][j])))), z = topOf(h, o)[2]; if (off > 0.005) { up++; assert.ok(z > full - 0.001, `${label}: ${mm(full - z)} mm too low at ${t.toFixed(2)} of ${secs} s, the hand is ${mm(off)} mm away`); }
  } assert.ok(up > 20); }
}));
// the pillars at the front, as the page draws them (giant-hand-draw.js `lifts`): how high the top of each is
const tops = (h, S, m) => { const up = moves.lifts(m, h.x_); return S.map((s) => s.top + up[s.set]); };
test('once the hand has let go, a few pillars rise at the plaza\'s front edge where its fingers held it, up to its stone, and stay until just before it comes back', (t) => {
  let least = 9; all((h, label, L) => {
    const S = moves.stones(h.x_), pz = L.course.plazas[0], under = pz.z - K.C.FLOOR_T, rest = G.poseHand(h, G.handAt(h, null, 40)), B = balls(h, rest); assert.ok(S.length >= 3 && S.length <= 5 && new Set(S.map((s) => s.set)).size === S.length, `${label}: ${S.length}`);
    for (const s of S) {
      assert.ok(B.some(([n, p, r]) => /hand|index|middle|thumb/.test(n) && Math.hypot(p[0] - s.x, p[1] - s.y) < r + s.r && p[2] - r < under), `${label}: no finger held it at ${s.x}, ${s.y}`);
      assert.ok(s.y - s.r > pz.v - pz.size[1] / 2 - 1e-6 && s.y < pz.v - pz.size[1] / 2 + 0.03, `${label}: not at the front edge`); assert.ok(s.top > under && s.top < pz.z - 0.003 && s.foot <= 0.001, `${label}: from ${s.foot} to ${s.top}`);
      for (const c of L.columns) if (!c.foot) least = Math.min(least, Math.hypot(c.x - s.x, c.y - s.y) - 0.0147 - s.r); for (const p of P.postSolids(L.course)) least = Math.min(least, Math.hypot(p.p[0] - s.x, p.p[1] - s.y) - Math.hypot(p.size[0], p.size[1]) / 2 - s.r);
      for (const p of L.place) if (p.part === 'pine') least = Math.min(least, Math.hypot(p.x - s.x, p.y - s.y) - 0.003 * p.s - s.r);
    }
    assert.ok(tops(h, S, G.handAt(h, null, 40)).every((z) => z < -0.002), `${label}: they show at rest`);
    for (const secs of [20, 40, 60]) { let was = null; for (const s of times(secs)) { const z = tops(h, S, G.handAt(h, s, secs)); if (s > 0.12 * (secs - 5.9) && s < secs + 0.9) z.forEach((v, i) => assert.ok(v === S[i].top, `${label}: pillar ${i} is not up at ${s} of ${secs} s`)); was = z; } assert.ok(was.every((v) => v < -0.002), `${label}: up at the end`); }
  }); t.diagnostic(`least room: ${mm(least)} mm`); assert.ok(least > 0.002, `${mm(least)} mm`);
});
test('they rise and sink without a jump', () => { const { L } = LANDS[0], h = G.planHand(a, moves, L, L.course, 0); for (const secs of [20, 40, 60]) { let was = moves.lifts(G.handAt(h, null, secs), h.x_); for (let t = 0.01; t < secs + moves.back + 0.1; t += 0.014) { const now = moves.lifts(G.handAt(h, t, secs), h.x_); now.forEach((v, i) => assert.ok(Math.abs(v - was[i]) < 0.008, `${mm(v - was[i])} mm at ${t.toFixed(2)} of ${secs} s`)); was = now; } } });
test('a making that is broken off: the pillar stays up until the hand is home', () => { const { L } = LANDS[0], h = G.planHand(a, moves, L, L.course, 0), from = G.handAt(h, 20, 40), m = G.handAt(h, null, 40); assert.ok(moves.risen({ ...m, P: G.mixHand(from.P, m.P, 0.9) }, h.x_) === 1 && moves.risen(m, h.x_) === 0); });
test('the pillars come up where there is room: under their own half of the plaza, clear of pines and columns, and up to its stone', (t) => {
  let least = 9; all((h, label, L) => {
    const p = moves.pillar(h.x_), pz = L.course.plazas[0], q = G.fromHand(h, p.at.map((v, i) => v + d.origin[i])), r = (R * h.s) / 10; least = Math.min(least, (p.room * h.s) / 10 - r); assert.ok(p.room >= 0.86 * R, `${label}: only ${p.room.toFixed(3)}`);
    assert.ok((h.k ? 1 : -1) * q[0] > r && Math.abs(q[0] - pz.u) < pz.size[0] / 2 - r && Math.abs(q[1] - pz.v) < pz.size[1] / 2 - r, `${label}: not under its half`);
    const hung = L.columns.filter((c) => c.foot && Math.hypot(c.x - q[0], c.y - q[1]) < r); assert.ok(q[2] > 0.01 && (hung.length ? Math.min(...hung.map((c) => c.foot)) < q[2] : q[2] > pz.z - K.C.FLOOR_T - 0.012), `${label}: it ends below the stone it should hold`);
  }); t.diagnostic(`least room: ${mm(least)} mm`);
});
test('the hand never touches a pillar, nor an owl or its pedestal, at rest or on its way', (t) => {
  const w = { pillar: [9], owl: [9] }; all((h, label, L) => {
    if (h.k) return; const c = L.course, pe = Ow.perches(c, Ln.solids(L, c).concat(P.postSolids(c))), B = [...Ow.perchSolids(c, pe), ...pe.flat().filter(Boolean).flatMap((p) => ['sleeper', 'screecher'].map((k) => Ow.owlBox(p, k)))].map((b) => ({ ...b, q: Q.conj(b.q) }));
    const far = (p) => Math.min(...B.map((b) => { const u = Q.rotate(b.q, p.map((v, i) => v - b.p[i])).map((v, i) => Math.abs(v) - b.size[i] / 2), m = Math.max(...u); return m < 0 ? m : Math.hypot(...u.map((v) => Math.max(v, 0))); }));
    const both = [0, 1].map((k) => { const x = moves.pillar(G.planHand(a, moves, L, c, k).x_).at; return G.fromHand({ ...h, flip: !!k }, x.map((v, i) => v + d.origin[i])); });
    const F = moves.stones(h.x_);
    for (const secs of [20, 60]) for (const s of times(secs)) { const m = G.handAt(h, s, secs), z = tops(h, F, m); if (z.some((v) => v > 0)) for (const [n, p, r] of balls(h, G.poseHand(h, m))) F.forEach((f, i) => { if (z[i] < 0 || p[2] - r > z[i]) return; const e = Math.hypot(p[0] - f.x, p[1] - f.y) - f.r - r; if (e < w.pillar[0]) w.pillar = [e, `${n} at ${s.toFixed(2)} of ${secs} s, front pillar ${i}, ${label}`]; }); }
    for (const s of [null, ...times(40)]) balls(h, G.poseHand(h, G.handAt(h, s, 40))).forEach(([n, p, r]) => {
      if (p[2] + r < 0) return; const say = `${n} at ${s === null ? 'rest' : `${s.toFixed(2)} s`}, ${label}`; for (const q of both) if (p[2] - r < q[2]) { const e = Math.hypot(p[0] - q[0], p[1] - q[1]) - (R * h.s) / 10 - r; if (e < w.pillar[0]) w.pillar = [e, say]; }
      const e = far(p) - r; if (e < w.owl[0]) w.owl = [e, say];
    });
  });
  t.diagnostic(`least room: ${mm(w.pillar[0])} mm to a pillar (${w.pillar[1]}), ${mm(w.owl[0])} mm to an owl (${w.owl[1]})`); assert.ok(w.pillar[0] > 0.001, `${mm(w.pillar[0])} mm: ${w.pillar[1]}`); assert.ok(w.owl[0] > 0, `${mm(w.owl[0])} mm: ${w.owl[1]}`);
});
