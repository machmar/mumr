// The double spiral's hollow trees (log.js): where they lie, that their ways are free and shut in, what may not stand there, and that the host draws one for each side. How boulders roll through them: log-roll.test.js.
const test = require('node:test');
const assert = require('node:assert');
const M = require('../../engine/client/index.js'), Q = M.physics.quat, K = require('./course.js'), W = require('./log.js'), Ln = require('./land.js'), R = require('./rules.js'), Ow = require('./owl.js');
const SIZES = [[1.2, 0.6], [1.4, 0.7], [1.5, 1.5], [1.6, 0.8], [1.8, 0.9], [2.0, 1.0], [2.4, 1.0], [2.4, 0.8]], NAMES = Object.keys(W.TREES), table = (l, w, at = { cx: 0.3, cy: -0.2, ang: 0.4, z: 0.74 }) => ({ hx: l / 2, hy: w / 2, ...at });
const each = (fn, heights = [0.5, 1, 1.5]) => { for (const [l, w] of SIZES) for (const h of heights) for (const n of NAMES) fn(K.fitCourse(table(l, w), 'spiral', h, true, [n, n]), `${n}, ${l} x ${w}, height ${h}`, n); };
const far = (p, b) => { const v = Q.rotate(Q.conj(b.q), p.map((x, i) => x - b.p[i])); return Math.hypot(...v.map((x, i) => Math.max(0, Math.abs(x) - b.size[i] / 2))); };
// places along the middle of a way, about 5 mm apart: [s, d, the way there]
const along = ({ P }) => P.slice(1).flatMap((b, i) => { const a = P[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(l / 0.005), u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; return [...Array(n).keys()].map((j) => [a[0] + (u[0] * l * j) / n, a[1] + (u[1] * l * j) / n, u]); });

test('a tree lies on each side\'s road of the double spiral where the state says one does; none on the other maps, none with the features off', () => {
  const plain = K.fitCourse(table(1.4, 0.7), 'spiral'); assert.deepStrictEqual(plain.trees, [null, null]);
  assert.deepStrictEqual(K.fitCourse(table(1.4, 0.7), 'spiral', 1, false, ['short', 'long']).fixtures, K.fitCourse(table(1.4, 0.7), 'spiral', 1, false).fixtures);
  for (const m of K.MAPS) if (m.id !== 'spiral') assert.deepStrictEqual(K.fitCourse(table(2, 1), m.id, 1, true, ['short', 'long']).trees, [null, null], m.id);
  const c = K.fitCourse(table(1.4, 0.7), 'spiral', 1, true, ['short', 'sides']); assert.deepStrictEqual(c.trees.map((t) => t.name), ['short', 'sides']); for (const k of [0, 1]) assert.ok(c.fixtures.some((f) => f.kind === 'tree' && f.side === k));
  assert.deepStrictEqual(K.courseOf({ table: table(1.4, 0.7), map: 'spiral', trees: ['long', 'short'], set: { height: 1 } }).trees.map((t) => t.name), ['long', 'short']);
});
test('on every table and course height each tree begins behind the first trap, on the straight, and both its ways come back onto the road before the next trap; the long one\'s far end beyond the dew pool', () => {
  each((c, label, name) => { for (const k of [0, 1]) {
    const t = c.trees[k], [a, b] = c.traps[k], l = c.lanes[k]; assert.ok(t, label); assert.ok(t.at > a.at + 0.05, label); assert.ok(t.end + 0.044 < Math.min(b.at, b.out.at), `${label}: ends at ${t.end}, next ${b.out.at}`);
    for (const { P } of t.limbs) for (const [s, d] of [P[0], P[P.length - 1]]) { const p = W.treePoint(t, s, d, 0), at = K.locate({ ...c, trees: null }, k, p); assert.ok(at.d < 0.0355, `${label}: ${at.d} off the road`); assert.ok(Math.abs(at.z - p[2]) < 0.001, `${label}: ${at.z - p[2]} over the road`); assert.ok(Math.abs(at.dir[0] * t.dir[0] + at.dir[1] * t.dir[1]) > 0.999, label); }
    const dew = K.locate(c, k, c.dew[k].p).at, ends = t.limbs.map(({ P }) => t.at + P[P.length - 1][0]); if (name === 'long') assert.ok(ends[0] < dew - 0.026 && ends[1] > dew + 0.03, `${label}: ${ends} pool ${dew}`);
    assert.ok(Math.abs(t.at - c.trees[1 - k].at) < 1e-6, `${label}: both sides alike`); void l;
  } });
});
test('nothing stands in either way of a tree, not even the mountain\'s rock: a boulder has room all along; and both are shut in by wood, at the sides and above', () => {
  for (const [i, [l, w]] of SIZES.entries()) for (const [j, n] of NAMES.entries()) {
    const h = [0.5, 1, 1.5][(i + j) % 3], label = `${n}, ${l} x ${w}, height ${h}`, L = Ln.landscape(table(l, w, { cx: 0, cy: 0, ang: 0, z: 0 }), 'spiral', h, true, [n, n]), c = L.course, all = c.fixtures.concat(Ln.solids(L, c));
    for (const k of [0, 1]) { const t = c.trees[k], mid = W.treePoint(t, 0.15, 0, 0), round = all.filter((b) => Math.hypot(b.p[0] - mid[0], b.p[1] - mid[1]) < 1 + Math.hypot(...b.size) / 2), hit = (list, p) => list.some((b) => far(p, b) < 1e-6);
      for (const [m, way] of t.limbs.entries()) for (const [s, d, u] of along(way)) {
        const at = (y, z) => W.treePoint(t, s - u[1] * y, d + u[0] * y, z), o = at(0, 0.02), near = round.filter((b) => Math.hypot(...b.p.map((v, i) => v - o[i])) < 0.06 + Math.hypot(...b.size) / 2), wood = near.filter((b) => b.kind === 'tree'); let free = 0; for (let y = -0.006; y <= 0.006; y += 0.002) { const p = at(y, 0.0165); if (!near.some((b) => far(p, b) < 0.0151)) free++; } assert.ok(free, `${label}: way ${m} is too narrow at ${s.toFixed(3)}, ${d.toFixed(3)}`);
        if (s < t.long + 0.004 || s > way.P[way.P.length - 1][0] - 0.03) continue; assert.ok(hit(wood, at(0, 0.041)), `${label}: way ${m} open above at ${s.toFixed(3)}`);
        for (const y of [1, -1]) { let shut = false; for (let e = 0.019; e < 0.032; e += 0.0005) shut = shut || hit(near, at(y * e, 0.015)); assert.ok(shut, `${label}: way ${m} open at its side at ${s.toFixed(3)}`); }
        assert.ok([0, 0.014, -0.014].every((y) => { for (let z = 0.0005; z > -0.006; z -= 0.0005) if (hit(near, at(y, z))) return true; return false; }), `${label}: way ${m} has no floor at ${s.toFixed(3)}, ${d.toFixed(3)}`);
      }
    }
    assert.ok(all.length < 1850, `${label}: ${all.length} still boxes`);      // (Jolt has room for 2048, and the players' blocks, traps and owls come on top)
  }
});
test('no trap, button, moss bed, trunk, ramp, gold or owl in a tree or at its ends, and no fixed block in one', () => {
  each((c, label) => { for (const k of [0, 1]) {
    const t = c.trees[k]; for (const x of c.traps[k]) for (const at of [x.at, x.out.at]) assert.ok(!W.treeShut(c, k, at, 0.02), label);
    assert.ok(t.closed.every(([a, b]) => !K.clearRoad(c, k, (a + b) / 2, 0.01)), label);
    const [a, b] = t.closed[0]; for (const kind of ['fixed', 'moss', 'trunk', 'ramp']) for (const f of kind === 'fixed' ? [0.5] : [0.02, 0.5, 0.98]) { const p = K.along(c.lanes[k].main, c.lanes[k].cumMain, a + (b - a) * f); assert.strictEqual(R.placeBlock(c, k, kind, [p[0], p[1], p[2] + 0.06], 0, null).why, 'tree', `${label}: ${kind}`); }
    let n = 0, i = 1; const random = () => { i = (i * 16807) % 2147483647; return i / 2147483647; }; for (let j = 0; j < 60; j++) { const g = R.goldSpot(c, k, random); if (g) { n++; assert.ok(!W.treeShut(c, k, K.locate(c, k, g).at, 0.005), `${label}: gold`); } } assert.ok(n > 30, label);
  } }, [1]);
  for (const [l, w] of [[1.2, 0.6], [1.4, 0.7], [2.4, 1]]) for (const n of NAMES) { const L = Ln.landscape(table(l, w, { cx: 0, cy: 0, ang: 0, z: 0 }), 'spiral', 1, true, [n, n]), c = L.course, pe = Ow.perches(c, Ln.solids(L, c)); assert.deepStrictEqual(pe.map((x) => x.length), [3, 3], `${n}, ${l} x ${w}`); for (const x of pe.flat()) for (const f of c.fixtures) if (f.kind === 'tree') assert.ok(Math.hypot(f.p[0] - x.p[0], f.p[1] - x.p[1]) > 0.03, `${n}, ${l} x ${w}: an owl in the tree`); }
});
test('a fixed block may stand right in front of a tree\'s ends, where a boulder comes out, but never in its wood; one let go a little too near is moved out of it (headset run 5)', () => {
  each((c, label) => { for (const k of [0, 1]) for (const [m, { P }] of c.trees[k].limbs.entries()) {
    const t = c.trees[k], l = c.lanes[k], [s, d] = P[P.length - 1], wood = c.fixtures.filter((f) => f.kind === 'tree' && f.side === k), yaw = Math.atan2(t.dir[1], t.dir[0]);
    for (const near of [0, 0.01, 0.02]) for (const up of [0.015, 0.05]) for (const turn of [0, 0.785]) {
      const at = W.treePoint(t, s + near, d, up), r = R.placeBlock(c, 1 - k, 'fixed', at, yaw + turn, null); if (r.why === 'dew' || r.why === 'trap' || (turn && r.why === 'tree')) continue;      // (turned, there is no room for it between the short tree's two ends)
      assert.ok(r.ok, `${label}, way ${m}, ${near}: ${r.why}`);
      const [s1, d1] = W.treeSpot(t, r.p), front = (R.BLOCK.fixed[0] * Math.abs(Math.cos(r.turn)) + R.BLOCK.fixed[1] * Math.abs(Math.sin(r.turn))) / 2; assert.ok(s1 - front > s + 0.003 && s1 - front < s + 0.032, `${label}, way ${m}: ${s1 - front - s} from its end`); assert.ok(Math.abs(d1 - d) < 0.03, 'in front of it');
      for (let x = -0.5; x <= 0.5; x += 0.25) for (let y = -0.5; y <= 0.5; y += 0.1) for (const z of [0.004, 0.028]) { const q = Q.rotate(r.q, [x * R.BLOCK.fixed[0], y * R.BLOCK.fixed[1], z]).map((v, i) => v + r.p[i]); assert.ok(wood.every((f) => far(q, f) > 0.0005), `${label}, way ${m}: in the wood`); }
    } void l;
  } }, [1]);
});
test('a boulder in a limb is still on its road: how far along, how high, and which way; outside the tree nothing changes', () => {
  each((c, label) => { const t = c.trees[0], plain = { ...c, trees: null };
    for (const way of t.limbs) { let last = 0; for (const [s, d, u] of along(way).slice(1)) { const p = W.treePoint(t, s, d, 0.015), h = K.locate(c, 0, p); assert.ok(h.d < 0.004, `${label}: ${h.d}`); assert.ok(Math.abs(h.z + 0.015 - p[2]) < 0.001, label); assert.ok(h.dir[0] * (t.dir[0] * u[0] + t.left[0] * u[1]) + h.dir[1] * (t.dir[1] * u[0] + t.left[1] * u[1]) > 0.8, label); assert.ok(h.at > last - 0.02, `${label}: back at ${h.at}`); last = h.at; assert.strictEqual(h.s, h.at / c.lanes[0].length); } }
    for (const f of [0.1, 0.5, 0.9]) { const p = K.along(c.lanes[0].main, c.lanes[0].cumMain, f * c.lanes[0].length); assert.deepStrictEqual(K.locate(c, 0, p), K.locate(plain, 0, p)); }
  }, [1]);
});
test('one sees the light of a boulder in the trunk, and none any more where the ways have parted: it is the same whichever it takes', () => {
  each((c, label) => { const t = c.trees[1], g = (s, d) => W.treeGlow(c, 1, W.treePoint(t, s, d, 0.016)); assert.strictEqual(g(0.02, 0.01), 1, label); assert.strictEqual(g(-0.02, 0), 0, label); assert.strictEqual(W.inTree(c, 1, W.treePoint(t, 0.02, 0, 0.016)).limb, null);
    for (let s = 0.002; s < 0.2; s += 0.005) { const at = t.limbs.map((l) => along(l).reduce((a, b) => (Math.abs(b[0] - s) < Math.abs(a[0] - s) ? b : a))); assert.ok(Math.abs(g(s, at[0][1]) - g(s, at[1][1])) < 1e-9, `${label}: ${s}`); }
    for (const [i, l] of t.limbs.entries()) { const [s, d] = along(l).at(-8); assert.strictEqual(g(s, d), 0, label); assert.strictEqual(W.inTree(c, 1, W.treePoint(t, s, d, 0.016)).limb, i, label); }
  }, [1]);
});
test('picking the map draws a tree for each side, each on its own; everybody has them, for they are in the shared state; another map has none', () => {
  let i = 0; const seq = [0, 0.99, 0.5, 0.5], r = new R.Rules({ random: () => seq[i++ % seq.length] }); assert.strictEqual(r.s.trees, null); i = 0;
  assert.ok(r.setMap('spiral')); assert.deepStrictEqual(r.view().trees, ['short', 'sides']); assert.ok(r.setMap('spiral')); assert.deepStrictEqual(r.s.trees, ['long', 'long']); assert.ok(r.setMap('s')); assert.strictEqual(r.s.trees, null);
  const seen = new Set(), q = new R.Rules(); for (let n = 0; n < 300; n++) { q.setMap('spiral'); seen.add(q.s.trees.join()); } assert.strictEqual(seen.size, 9);
  const before = q.s.trees; q.setTable({ id: 't', virtual: false, ...table(1.4, 0.7) }); q.start([0, 1], (k) => k, 0); assert.ok(!q.setMap('spiral')); q.endMatch(); assert.strictEqual(q.s.trees, before, 'the same two until the map is picked again');
});
test('an owl does not see a boulder in a tree', () => {
  const T_ = table(1.4, 0.7), c = K.fitCourse(T_, 'spiral', 1, true, ['long', 'long']), t = c.trees[0], b = { p: null }, P = { p: W.treePoint(t, 0.1, -0.1, 0.05), road: W.treePoint(t, 0.1, 0, 0) }, owls = new Ow.Owls({ course: c, rules: { s: { perches: [[], [P]] } }, rolling: (n) => (n === 0 ? b : null), boulders: [b] }); owls.perch = () => P;
  b.p = W.treePoint(t, -0.03, 0, 0.015); assert.strictEqual(owls.seen({ side: 1 }, 0.5), b); for (const [s, d] of [[0.05, 0], t.limbs[0].P[2], t.limbs[1].P[4]]) { b.p = W.treePoint(t, s, d, 0.015); assert.ok(!owls.seen({ side: 1 }, 0.5), `${s}`); }
});
test('the trees take no rock away but what their limbs go through, whatever hung there still hangs', () => {
  const r = require('./models/kit.js').KIT.column.r, at = (c) => `${c.x.toFixed(4)},${c.y.toFixed(4)}`;
  for (const [l, w, h] of [[1.2, 0.6, 1], [1.4, 0.7, 0.5], [1.4, 0.7, 1.5], [2.4, 1, 1]]) for (const n of NAMES) {
    const t = { hx: l / 2, hy: w / 2 }, b = Ln.landscape(t, 'spiral', h, true, [n, n]), now = new Map(); for (const c of b.columns) now.set(at(c), (now.get(at(c)) || []).concat(c));
    for (const c of Ln.landscape(t, 'spiral', h).columns) { if (c.shut) continue; const [B] = W.treeBore(b.course, c.x, c.y, r * 0.9); for (let z = c.foot || 0; z < c.h - 0.013; z += 0.004) if (!(B && z > B[0] - 0.012 && z < B[1] + 0.013)) assert.ok((now.get(at(c)) || []).some((q) => z >= (q.foot || 0) - 0.001 && z <= q.h + 0.001), `${n}, ${l} x ${w}, height ${h}: a column at ${at(c)} is open ${z.toFixed(3)} up`); }
  }
});
test('the models (models/log.glb) lie where the physics\' trees do: no wood in the way of a boulder, but for the dark behind the ends; and with the land inside STYLE.md\'s limits', () => {
  const G = require('./models/glb.js'), path = require('node:path'), f = (n) => G(path.join(__dirname, 'models', `${n}.glb`)), log = f('log'), kit = f('kit'), map = f('spiral'), tris = (g, n) => g.part(n).i.length / 3; let most = [0, 0];
  for (const n of NAMES) for (const [l, w] of [[1.4, 0.7], [2.4, 1]]) for (const h of [1, 1.5]) {
    const L = Ln.landscape({ hx: l / 2, hy: w / 2 }, 'spiral', h, true, [n, n]), t = L.course.trees[0];
    for (const [part, s0, d0] of W.treeParts(t)) { const { p } = log.part(part); for (let i = 0; i < p.length; i += 3) {
      const s = p[i] + s0, d = p[i + 1] + d0, up = p[i + 2]; if (up < 0.003 || up > 0.029) continue;
      if (s > 0 && s < t.limbs[0].P[0][0] - 0.005 && s < 0.04) assert.ok(Math.abs(d) > 0.034, `${n}: wood in the trunk, ${s} ${d} ${up}`);
      for (const q of t.limbs) { const e = q.P[q.P.length - 1], a = q.P[q.P.length - 2], m = Math.hypot(e[0] - a[0], e[1] - a[1]), u = [(e[0] - a[0]) / m, (e[1] - a[1]) / m], x = (s - e[0]) * u[0] + (d - e[1]) * u[1], y = Math.abs((d - e[1]) * u[0] - (s - e[0]) * u[1]); if (x > -0.03 && x < 0.02) assert.ok(y > 0.0145 + Math.max(0, up - 0.02) * -0.5, `${n}: wood in a limb's end, ${s} ${d} ${up}`); }
    } }
    const all = (g) => (map.names.includes(g) ? map : kit), land = [L.stone, ...L.glow, Ln.limbs(L, map.part)].reduce((a, x) => a + x.i.length / 3, 0) + L.place.reduce((a, q) => a + tris(all(q.part), q.part), 0) + 2 * (tris(map, 'giant') + tris(map, 'eyelids')) + L.screws.reduce((a, q) => { const s = Ln.screwShape(q); return a + (s.stone.i.length + s.rim.i.length) / 3; }, 0), wood = 2 * W.treeParts(t).reduce((a, [q]) => a + tris(log, q), 0);
    assert.ok(land < (h > 1 ? 54200 : 50000) && wood < 2200, `${n}, ${l} x ${w}, height ${h}: ${land} and ${wood} triangles`); most = [Math.max(most[0], land + wood), Math.max(most[1], wood)];
  }
  assert.ok(most[0] > 0);
});
test('the trees leave room for what else stands there: the owls on their pedestals and the hand out of the rock, at rest and while it makes a boulder', (tt) => {
  const G = require('./giant-hand.js'), PO = require('./post.js'), d = require('./models/glb.js')(require('node:path').join(__dirname, 'models', 'giant_hand_spiral.glb')).extras('arm'), arm = G.makeArm(d), moves = G.handMoves('spiral'), at = (b, p) => Q.rotate(b.q, p).map((v, i) => v + b.p[i]); let hand = [9], owl = [9];
  for (const [l, w, high] of [[1.2, 0.6, 1], [1.4, 0.7, 0.5], [1.4, 0.7, 1.5], [2.4, 1, 1]]) for (const n of NAMES) {
    const c = K.fitCourse(table(l, w), 'spiral', high, true, [n, n]), L = Ln.landscape(c.table, 'spiral', high, true, [n, n]), wood = c.fixtures.filter((f) => f.kind === 'tree'), pe = Ow.perches(c, Ln.solids(L, c).concat(PO.postSolids(c))), label = `${n}, ${l} x ${w}, height ${high}`; assert.deepStrictEqual(pe.map((x) => x.length), [3, 3], label);
    for (const P of pe.flat()) for (const b of [...Object.keys(Ow.OWLS).map((k) => Ow.owlBox(P, k)), ...Ow.perchSolids(c, [[P], []])]) for (const x of [-0.5, 0, 0.5]) for (const y of [-0.5, 0, 0.5]) for (const z of [-0.5, -0.25, 0, 0.25, 0.5]) { const p = at(b, [x * b.size[0], y * b.size[1], z * b.size[2]]), e = Math.min(...wood.map((f) => far(p, f))); if (e < owl[0]) owl = [e, label]; }
    for (const k of [0, 1]) { const h = G.planHand(arm, moves, L, c, k), near = wood.filter((f) => f.side !== undefined); for (let s = 0; s < 40 + moves.back; s += s < 8 || s > 33 ? 1 : 8) { const o = G.poseHand(h, G.handAt(h, s || null, 40)); for (const [b, x, y, ra, rb] of d.shapes) for (const f of [0, 0.5, 1]) { const p = G.fromHand(h, at(o.bones[b], x.map((v, j) => v + (y[j] - v) * f))), r = ((ra + (rb - ra) * f) * h.s) / 10, e = Math.min(...near.map((g) => far(K.toCommon(c, p), g))) - r; if (e < hand[0]) hand = [e, `${label}, ${b} at ${s} s`]; } } }
  }
  tt.diagnostic(`hand ${(hand[0] * 1000).toFixed(1)} mm (${hand[1]}), owls ${(owl[0] * 1000).toFixed(1)} mm (${owl[1]})`); assert.ok(hand[0] > 0.001, `hand: ${hand}`); assert.ok(owl[0] > 0.002, `owl: ${owl}`);
});
