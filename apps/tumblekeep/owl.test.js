// The two stone owls (owl.js, rules.js, referee.js) on Jolt: where their pedestals stand, buying one and setting it down, what their pebbles do to a boulder, how one gets past them, and that no pebble stays or leaves the table.
const { test } = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path'), M = require('../../engine/client/index.js'), Q = M.physics.quat;
const { t, drop, run, until, hand, started, rollAt, whereOn } = require('./traps/testkit.js');
const K = require('./course.js'), Ln = require('./land.js'), PO = require('./post.js'), Ru = require('./rules.js'), N = require('./net.js'), O = require('./owl.js'), { TRAY } = require('./referee.js');
const add = (a, b) => a.map((v, i) => v + b[i]), of = (ref, kind) => ref.pack().items.filter((x) => x.kind === N.KIND[kind]), KINDS = Object.keys(O.OWLS), owl = (ref, side = 1) => ref.rules.s.owls.find((o) => o.side === side), COST = Ru.T.COST;
const world = (l, w, map, height = 1) => { const c = K.fitCourse({ cx: 0.3, cy: -0.2, hx: l / 2, hy: w / 2, ang: 0.4, z: 0.74 }, map, height); return { c, scenery: Ln.solids(Ln.landscape(c.table, map, height), c).concat(PO.postSolids(c)) }; };
// side 1's owl stands in place i, beside side 0's road -> where on that road it looks
function perch(ref, kind, i = 0, side = 1) { assert.ok(ref.owls.stand(side, i, kind)); run(ref, 0.05); return { at: whereOn(ref, 1 - side, { p: ref.rules.s.perches[side][i].road }) }; }
// side 0's stick pushed `on` along its road (-1: back) and `left` across it
function push(ref, on, left = 0) { const b = ref.rolling(0), st = ref.sticks[0]; if (!b) return; const d = K.onRoad(ref.course, 0, b.p).dir, w = [d[0] * on - d[1] * left, d[1] * on + d[0] * left], a = ref.stickAxes(0); st.tilt = [w[0] * a.f[0] + w[1] * a.f[1], w[0] * a.r[0] + w[1] * a.r[1]]; }
// a boulder comes down to the owl from `back` m before it at v m/s; how(b, act) is asked every tick for the stick -> the health the pebbles took by the time it is past
function pass(ref, x, back, v, how = () => [0, 0]) {
  ref.sticks[0].tilt = [0, 0]; if (ref.rules.s.boulders[0].state === 'rolling') ref.rules.s.boulders[0].hp = 100; const b = rollAt(ref, 0, 0, x, back, v); ref.before[0] = null; const hp = ref.rules.s.boulders[0].hp; let act = null, hits = 0; ref.rules.s.gates.fill(100); const real = ref.owls.hits; ref.owls.hits = (...a) => { hits++; real.apply(ref.owls, a); };
  for (let i = 0; i < 60 * 8 && ref.rolling(0) === b; i++) { act = owl(ref).act; push(ref, ...how(b, act)); run(ref, 1 / 60); if (whereOn(ref, 0, b) > x.at + 0.2 && !ref.owls.pebbles.length) break; }
  ref.sticks[0].tilt = [0, 0]; ref.owls.hits = real; const took = hits * O.OWLS[owl(ref).kind].hurts; if (ref.rolling(0) === b) assert.ok(hp - ref.rules.s.boulders[0].hp >= took - 0.01, 'its health'); return took;
}

test('the pedestals: three for each side on every map, two on the crossing, whatever the table, beside the other side\'s road, clear of every road, of the land and of the traps, and apart', () => {
  for (const m of K.MAPS) for (const [l, w, h] of [[1.4, 0.7, 1], [1.4, 0.7, 0.5], [1.4, 0.7, 1.5], [2, 1, 1], [K.minTable(m.id).l, K.minTable(m.id).w, 1]]) {
    const { c, scenery } = world(l, w, m.id, h), all = O.perches(c, scenery), name = `${m.id} ${l} x ${w}, height ${h}`; const many = m.id === 'crossing' ? 2 : 3; assert.deepStrictEqual(all.map((a) => a.length), [many, many], name);
    all.forEach((list, side) => list.forEach((P) => {
      const [u, v] = K.fromCommon(c, P.p); assert.ok(Math.abs(u) < c.table.hx && Math.abs(v) < c.table.hy, `${name}: on the table`); assert.ok(P.p[2] > P.foot && P.foot >= c.table.z - 0.003, name);
      for (const j of [0, 1]) for (const P_ of [c.lanes[j].main, c.lanes[j].side].filter(Boolean)) for (let i = 1; i < P_.length; i++) for (const f of [0, 0.5]) { const q = P_[i - 1].map((a, n) => a + (P_[i][n] - a) * f); if (q[2] < P.p[2] + O.PERCH.UP && q[2] > P.foot - 0.033) assert.ok(Math.hypot(q[0] - P.p[0], q[1] - P.p[1]) > K.C.LANE_W / 2 + O.PERCH.R, `${name}: in a road`); }
      const at = K.locate(c, 1 - side, P.road); assert.ok(at.d < 0.002 || at.open, `${name}: looks at the other side's road`); assert.ok(Math.hypot(P.road[0] - P.p[0], P.road[1] - P.p[1]) < 0.5 * Math.max(...(c.plazas[0] || { size: [0.16] }).size) + 0.07, name);
      const d = [P.road[0] - P.p[0], P.road[1] - P.p[1]], n = Math.hypot(...d); assert.ok((Math.cos(P.yaw) * d[0] + Math.sin(P.yaw) * d[1]) / n > 0.99, `${name}: it looks there`);
      for (const T_ of c.traps.flat()) assert.ok(Math.hypot(T_.p[0] - P.p[0], T_.p[1] - P.p[1]) > 0.07 || Math.abs(T_.p[2] - P.road[2]) > 0.05, `${name}: beside a trap`);
      for (const o of all.flat()) if (o !== P) assert.ok(Math.hypot(o.p[0] - P.p[0], o.p[1] - P.p[1]) > 0.06 || Math.abs(o.p[2] - P.p[2]) > 0.1, `${name}: two together`);
    }));
  }
});
for (const m of K.MAPS) test(`${m.id}: no pedestal, and no owl on one, stands in a giant's hand, whether it sleeps or makes a boulder`, (tt) => {
  const G = require('./giant-hand.js'), at = (b, p) => add(Q.rotate(b.q, p), b.p), d = require('./models/glb.js')(path.join(__dirname, 'models', `giant_hand_${m.id}.glb`)).extras('arm'), arm = G.makeArm(d), moves = G.handMoves(m.id); let least = [9];
  for (const [l, w, high] of [[1.4, 0.7, 1], [1.4, 0.7, 0.5], [1.4, 0.7, 1.5], [2.4, 1, 1], [K.minTable(m.id).l, K.minTable(m.id).w, 1]]) {
    const { c, scenery } = world(l, w, m.id, high), L = Ln.landscape(c.table, m.id, high), pe = O.perches(c, scenery), boxes = O.perchSolids(c, pe).concat(pe.flat().flatMap((P) => KINDS.map((k) => O.owlBox(P, k)))).map((b) => ({ ...b, q: Q.conj(b.q) }));
    const far = (p) => Math.min(...boxes.map((b) => { const u = Q.rotate(b.q, p.map((v, i) => v - b.p[i])).map((v, i) => Math.abs(v) - b.size[i] / 2), n = Math.max(...u); return n < 0 ? n : Math.hypot(...u.map((v) => Math.max(v, 0))); }));
    for (const k of [0, 1]) { const h = G.planHand(arm, moves, L, c, k); for (let s = 0; s < 40 + moves.back; s += s < 8 || s > 33 ? 0.25 : 3) { const o = G.poseHand(h, G.handAt(h, s || null, 40)); for (const [n, x, y, ra, rb] of d.shapes) for (const f of [0, 0.25, 0.5, 0.75, 1]) {
      const p = G.fromHand(h, at(o.bones[n], x.map((v, j) => v + (y[j] - v) * f))), r = ((ra + (rb - ra) * f) * h.s) / 10; if (p[2] + r < 0) continue;      // (under the grass)
      const e = far(K.toCommon(c, p)) - r; if (e < least[0]) least = [e, `${n} at ${s ? `${s} s` : 'rest'}, side ${k}, ${l} x ${w}, height ${high}`]; } } }
  }
  tt.diagnostic(`${m.id}: ${(least[0] * 1000).toFixed(1)} mm, ${least[1]}`); assert.ok(least[0] > 0.001, `${m.id}: ${(least[0] * 1000).toFixed(1)} mm: ${least[1]}`);
});
test('there is still room for swinging trunks beside the pedestals', () => {
  for (const m of K.MAPS) { const { c, scenery } = world(1.4, 0.7, m.id), all = O.perches(c, scenery), more = scenery.concat(O.perchSolids(c, all), all.flat().map((P) => O.owlBox(P, 'screecher'))); let n = 0; const l = c.lanes[0];
    for (let d = 0.1; d < l.length - 0.1; d += 0.02) { const p = K.along(l.main, l.cumMain, d); if (Ru.placeBlock(c, 1, 'trunk', add(p, [0, 0, 0.02]), 0, null, [], [], [], undefined, more).ok) n++; } assert.ok(n >= 3, `${m.id}: ${n}`); }
});
test('without the map\'s features there are none', () => { const c = K.fitCourse({ cx: 0, cy: 0, hx: 0.7, hy: 0.35, ang: 0, z: 0.74 }, 's', 1, false); assert.deepStrictEqual(O.perches(c, []), [[], []]); });

for (const kind of KINDS) t(`a ${kind} costs 60, is carried small, shows where it would stand, stands on the pedestal it is let go at, for the whole match; anywhere else it is back on its stand and paid back`, () => {
  const ref = started('s'), tray = add(ref.course.trays[1].trap, [0, 0, TRAY.H]), g = ref.rules.s; ref.rules.set('trickle', 0); assert.strictEqual(COST[kind], 60);
  const carry = (to) => { ref.rules.choose(1, Ru.ROW.indexOf(kind)); const seen = new Set(); let small = 0; run(ref, 0.9, (s) => { for (const x of ref.pack().items) { if (x.kind === N.KIND.mark) seen.add(x.val); if (x.kind === N.KIND.ghost && N.FORMS[x.val] === kind) small++; } return [hand('p1-right', 1, s < 0.1 ? tray : s < 0.25 ? add(tray, [0, 0, 0.35]) : s < 0.5 ? add(to, [0, 0, 0.3]) : to, s < 0.8)]; }); return { seen, small }; };
  g.gold[1] = 59; carry(g.perches[1][0].p); assert.strictEqual(g.owls.length, 0); assert.strictEqual(g.gold[1], 59); assert.match(g.say, /owl/);
  g.gold[1] = 100; const { seen, small } = carry(add(g.perches[1][0].p, [0, 0, 0.03])); assert.ok(seen.has(12) && small > 5, 'seen on its way'); assert.deepStrictEqual(g.owls.map((o) => [o.side, o.i, o.kind]), [[1, 0, kind]]); assert.strictEqual(g.gold[1], 40); assert.strictEqual(ref.blocks.length, 0);
  const it = of(ref, 'owl'); assert.strictEqual(it.length, 1); assert.deepStrictEqual(it[0].p, g.perches[1][0].p); assert.ok(ref.world.fixtures.some((f) => f.kind === 'owl')); assert.strictEqual(N.unpack(new DataView(N.pack(ref.pack()).buffer)).items.find((x) => x.kind === N.KIND.owl).side, 1);
  g.gold[1] = 100; carry(add(g.perches[1][0].p, [0, 0, 0.03])); assert.strictEqual(g.owls.length, 1, 'taken'); assert.strictEqual(g.gold[1], 100); carry(add(g.perches[0][0].p, [0, 0, 0.03])); assert.strictEqual(g.owls.length, 1, 'the other side\'s'); assert.strictEqual(g.gold[1], 100);
  run(ref, 20); assert.strictEqual(g.owls.length, 1); [1, 2].forEach((i) => ref.owls.stand(1, i, kind)); carry(tray); assert.match(g.say, /pedestal/); assert.strictEqual(g.gold[1], 100); assert.ok(ref.command('again')); run(ref, 0.1); assert.strictEqual(g.owls.length, 0); assert.ok(!ref.world.fixtures.some((f) => f.kind === 'owl'));
});

t('with Shooters off no owl can be bought and the pedestals take none; one already standing stays, and the setting may change during a match', () => {
  const ref = started('s'), tray = add(ref.course.trays[1].trap, [0, 0, TRAY.H]), g = ref.rules.s; ref.rules.set('trickle', 0);
  assert.strictEqual(g.set.shooters, 1); assert.ok(ref.owls.stand(1, 0, 'sleeper')); assert.ok(ref.rules.set('shooters', 0)); g.gold[1] = 100;
  ref.rules.choose(1, Ru.ROW.indexOf('screecher')); run(ref, 0.9, (s) => [hand('p1-right', 1, s < 0.1 ? tray : s < 0.25 ? add(tray, [0, 0, 0.35]) : add(g.perches[1][1].p, [0, 0, 0.03]), s < 0.8)]);
  assert.strictEqual(g.gold[1], 100); assert.match(g.say, /Shooters/); assert.strictEqual(ref.blocks.length, 0);
  assert.ok(!ref.owls.stand(1, 1, 'sleeper'), 'the pedestals are closed'); assert.deepStrictEqual(g.owls.map((o) => o.i), [0]); assert.strictEqual(of(ref, 'owl').length, 1);
  assert.ok(ref.rules.set('shooters', 1)); assert.ok(ref.owls.stand(1, 1, 'sleeper'), 'open again');
});

// (beside the fork's last pedestal the road is plain and level across; on the S they stand by a valley and banked bends: valley-roll.test.js)
for (const [name, weight] of [['light', 7], ['heavy', 14], ['colossal', 22]]) {
  t(`the sleeper, a ${name} boulder: rolling on as it was it is hit by two to five of the five, 6 health each; one that brakes or races on while the owl breathes in, by one at most`, () => {
    const ref = started('fork'); ref.rules.set('weight', weight); const v = { 7: 0.35, 14: 0.25, 22: 0.2 }[weight], lost = {};
    ref.rules.s.boulders[0].weight = weight; const x = perch(ref, 'sleeper', 2);
    for (const [how, f] of [['on', () => [0, 0]], ['brake', (b, act) => [act === 'in' || act === 'out' ? -1 : 0, 0]], ['race', (b, act) => [act === 'in' || act === 'out' ? 1 : 0, 0]]]) { ref.owls.rest(1, 2); lost[how] = pass(ref, x, 0.45, v, f); if (!ref.rolling(0)) ref.rules.s.boulders[0].weight = weight; }
    const hits = (d) => d / O.OWLS.sleeper.hurts; assert.ok(hits(lost.on) >= 2 && hits(lost.on) <= 5.01, `rolling on: ${JSON.stringify(lost)}`); assert.ok(hits(lost.brake) <= 1, `brake: ${JSON.stringify(lost)}`); assert.ok(hits(lost.race) <= 1, `race: ${JSON.stringify(lost)}`);
  });
  t(`the screecher, a ${name} boulder: one that rolls on is hit once or twice, 15 health and a shove towards the far wall; one that brakes in time is missed`, () => {
    const ref = started('fork'); ref.rules.set('weight', weight); ref.rules.s.boulders[0].weight = weight; const v = { 7: 0.35, 14: 0.25, 22: 0.2 }[weight], x = perch(ref, 'screecher', 2); let was = null, hit = 1e9, far = -1;
    const on = pass(ref, x, 0.45, v, (b) => { const hp = ref.rules.s.boulders[0].hp; if (was !== null && hp < was) hit = ref.t; was = hp; if (ref.t >= hit && ref.t - hit < 0.4) { const P = ref.rules.s.perches[1][2], r = K.onRoad(ref.course, 0, b.p); far = Math.max(far, Math.sign((P.p[0] - b.p[0]) * r.dir[1] - (P.p[1] - b.p[1]) * r.dir[0]) * r.sd); } return [0, 0]; });
    assert.ok(on >= 15 && on < 40, `rolling on: ${on}`); assert.ok(far > 0.7 * (K.C.LANE_W / 2 - 0.0155), `it is at the far wall: ${far}`); assert.ok(ref.rolling(0), 'it stays on the course');
    ref.owls.rest(1, 2); const dodge = pass(ref, x, 0.45, v, (b, act) => [act === 'in' || ref.owls.pebbles.length ? -1 : 0, 0]); assert.ok(dodge < on, `dodging: ${dodge}, else ${on}`);
  });
}
t('an owl has its pause: the sleeper 4 s after it blew, the screecher a stone every 3 s; with nobody there both are quiet, and they leave their own side\'s boulder alone', () => {
  for (const kind of KINDS) {
    const ref = started('s'), x = perch(ref, kind, 1), X = O.OWLS[kind], times = []; run(ref, 6); assert.strictEqual(ref.owls.pebbles.length, 0); assert.strictEqual(owl(ref).act, 'sleep');
    let n = 0; for (let i = 0; i < 60 * 14; i++) { if (i % 3 === 0) { rollAt(ref, 0, 0, x, 0.03, 0.02); ref.before[0] = null; ref.rules.s.boulders[0].hp = 100; } const a = owl(ref).act; run(ref, 1 / 60); if (owl(ref).act === 'out' && a !== 'out') times.push(ref.t); n = Math.max(n, ref.owls.pebbles.length); }
    assert.ok(times.length >= 2, `${kind}: ${times}`); for (let i = 1; i < times.length; i++) assert.ok(Math.abs(times[i] - times[i - 1] - (X.in + X.shots * X.gap + X.rest)) < 0.35, `${kind}: ${times}`); assert.ok(n <= X.shots * 2, `${n} at once`); drop(ref);
    const own = started('s'); perch(own, kind, 1); own.rules.s.boulders[1].since = -1e3; run(own, 0.05); own.flick(1, 0.05); const b = own.boulderBody(1); for (let i = 0; i < 120; i++) { b.p = add(own.rules.s.perches[1][1].road, [0, 0, 0.0155]); b.v = [0, 0, 0]; run(own, 1 / 60); } assert.strictEqual(own.owls.pebbles.length, 0); drop(own);
  }
});
t('no pebble leaves the table or stays: six owls and boulders for a minute, on every map', () => {
  for (const m of K.MAPS) {
    const ref = started(m.id), g = ref.rules.s, c = ref.course; let most = 0, seen = 0, slow = 0; for (const side of [0, 1]) g.perches[side].forEach((_, i) => ref.owls.stand(side, i, KINDS[i % 2]));
    for (let i = 0; i < 60 * 20; i++) {
      if (i % 90 === 0) for (const k of [0, 1]) { const P = g.perches[1 - k][(i / 90) % g.perches[1 - k].length]; if (g.boulders[k].state !== 'rolling') { g.boulders[k].since = -1e3; run(ref, 0.05); ref.flick(k, 0.05); } const b = ref.rolling(k); if (b) { g.boulders[k].hp = 100; b.p = add(P.road, [0, 0, 0.0155]); b.v = [0, 0, 0]; ref.world.wake(b); } }
      const t0 = performance.now(); run(ref, 1 / 60); slow = Math.max(slow, i > 60 ? performance.now() - t0 : 0); most = Math.max(most, ref.owls.pebbles.length); seen += ref.owls.pebbles.length > 0;
      for (const p of ref.owls.pebbles) { const [u, v, z] = K.fromCommon(c, p.b.p); assert.ok(Math.abs(u) <= c.table.hx && Math.abs(v) <= c.table.hy && z > -0.002, `${m.id}: a pebble off the table: ${[u, v, z]}`); }
    }
    assert.ok(seen > 60, `${m.id}: they shoot (${seen})`); assert.ok(most <= O.PEBBLE.MOST, `${m.id}: ${most} pebbles at once`); for (const k of [0, 1]) ref.clearSide(k); g.owls.splice(0); run(ref, O.PEBBLE.LIFE + 0.2); assert.strictEqual(ref.owls.pebbles.length, 0); assert.strictEqual(of(ref, 'pebble').length, 0); drop(ref);
  }
});
// a loose block thrown by hand at side 1's owl in place 1
function throwAt(ref, v = 1.2) {
  const P = ref.rules.s.perches[1][1], to = add(P.p, [0, 0, 0.025]), d = [Math.cos(P.yaw), Math.sin(P.yaw)], from = [to[0] + d[0] * 0.16, to[1] + d[1] * 0.16, to[2] + 0.03], b = { id: ref.newId(), kind: 'loose', side: 0, hp: 100, size: Ru.BLOCK.loose.slice(), free: 0, body: ref.world.add(M.physics.makeBox({ size: Ru.BLOCK.loose.slice(), density: 4000, p: from })) };
  b.body.v = [-d[0] * v, -d[1] * v, 0.3 * (v > 1)]; ref.blocks.push(b); run(ref, 0.6); ref.drop(b); run(ref, 0.3);
}
t('three thrown blocks break the sleeper, and its pedestal is free again; one laid against it does nothing', () => {
  const ref = started('s'); perch(ref, 'sleeper', 1); throwAt(ref, 0.1); assert.strictEqual(owl(ref).hp, 3); throwAt(ref); assert.strictEqual(owl(ref).hp, 2); throwAt(ref); assert.strictEqual(owl(ref).hp, 1); throwAt(ref); assert.strictEqual(ref.rules.s.owls.length, 0); assert.ok(ref.rules.s.bursts.some((b) => b.kind === 'crumble'));
  assert.ok(!ref.world.fixtures.some((f) => f.kind === 'owl')); assert.deepStrictEqual(ref.owls.free(1).sort(), [0, 1, 2]);
});
t('a thrown block silences the screecher for 5 s, and never breaks it', () => {
  const ref = started('s'), x = perch(ref, 'screecher', 1); for (let i = 0; i < 4; i++) throwAt(ref); assert.strictEqual(owl(ref).act, 'quiet'); let quiet = 0;
  for (let i = 0; i < 60 * 9 && !ref.owls.pebbles.length; i++) { if (i % 3 === 0) { rollAt(ref, 0, 0, x, 0.03, 0.02); ref.before[0] = null; ref.rules.s.boulders[0].hp = 100; } run(ref, 1 / 60); quiet += 1 / 60; } assert.ok(quiet > 3.5 && quiet < 7, `${quiet} s`);
});
t('a small one of a split boulder loses its third; the health goes, and the boulder breaks when none is left', () => {
  const ref = started('fork'), x = perch(ref, 'screecher', 2); rollAt(ref, 0, 0, x, 0.1, 0.05); assert.ok(ref.split(0, () => true)); const all = () => ref.rules.view().boulders[0].hp, a = all(); assert.ok(until(ref, 6, () => all() < a - 1)); assert.ok(Math.abs(a - all() - 5) < 1.5, `${a - all()}`);
  drop(ref); const one = started('fork'), y = perch(one, 'screecher', 2), b = rollAt(one, 0, 0, y, 0.1, 0.05); one.rules.s.boulders[0].hp = 4; assert.ok(until(one, 6, () => one.rolling(0) !== b)); assert.strictEqual(one.breaks[one.breaks.length - 1].why, 'worn');
});

// ---- the model (models/owl.glb) against what the host moves and hits
const FILE = path.join(__dirname, 'models', 'owl.glb'), skip = !fs.existsSync(FILE) && 'the model is not made yet', G = skip ? null : require('./models/glb.js')(FILE);
const span = (n) => { const { p } = G.part(n); return [0, 1, 2].map((a) => { let lo = 9, hi = -9; for (let i = a; i < p.length; i += 3) { lo = Math.min(lo, p[i]); hi = Math.max(hi, p[i]); } return [lo, hi]; }); };
test('the model: each owl stands on its pedestal, as big as its box, looks along x, and is light enough for a headset', { skip }, () => {
  for (const n of ['sleeper', 'sleeper_2', 'sleeper_1', 'screecher']) { const s = span(n), X = O.OWLS[n.split('_')[0]]; assert.ok(G.part(n).i.length / 3 <= 700, `${n}: ${G.part(n).i.length / 3} triangles`); assert.ok(Math.abs(s[2][0]) < 0.002 && Math.abs(s[2][1] - X.high) < 0.006, `${n}: ${s[2]}`); assert.ok(s[0][0] > -0.024 && s[0][1] < 0.032 && s[1][1] < 0.0305 && s[1][0] > -0.0305, `${n}: ${s}`); }
  const c = span('cap'); assert.ok(Math.abs(c[2][1]) < 0.002 && c[2][0] > -O.PERCH.CAP - 0.002 && c[0][1] < 0.0225, `${c}`); assert.ok(G.part('cap').i.length / 3 <= 260); assert.ok(G.bytes < 1.6e6, `${G.bytes}`);
});
const C = require('./carousel.js');
test('small, as it stands between the tunnels, each owl rides through the arch', { skip }, () => {
  const { WAY } = C.CAROUSEL, m = WAY.mouth, d = [WAY.bend[0] - m[0], WAY.bend[1] - m[1]], l = Math.hypot(...d), out = d.map((v) => v / l);
  for (const kind of KINDS) { const { p } = G.part(kind), f = O.owlSmall(kind); for (let s = 0; s <= 1.5; s += 0.02) { const a = C.carouselPose(1, 1 - s, 7); for (let i = 0; i < p.length; i += 3) { const w = Q.rotate(a.q, [p[i], p[i + 1], p[i + 2]].map((v) => v * f * a.size)).map((v, j) => v + a.p[j]), along = (w[0] - m[0]) * out[0] + (w[1] - m[1]) * out[1], side = (w[0] - m[0]) * -out[1] + (w[1] - m[1]) * out[0], up = w[2] - m[2];
    if (along < WAY.arch && along > -WAY.dark) assert.ok(up < WAY.high ? Math.abs(side) < WAY.open : Math.hypot(side, up - WAY.high) < WAY.open, `${kind} at ${s.toFixed(2)} touches the arch: ${[side, up]}`); if (a.hidden) assert.ok(along < -WAY.dark, `${kind} at ${s.toFixed(2)} is hidden but still in sight`); } } }
});
