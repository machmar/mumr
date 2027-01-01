// The chisel (chisel.js) on Jolt, and the three small boulders it makes of one (../referee.js split): node --test traps/chisel.test.js
const { test } = require('node:test'), assert = require('node:assert'), K = require('../course.js'), B = require('./base.js'), H = require('./chisel.js'), Ru = require('../rules.js'), N = require('../net.js'), { SPLIT } = require('../referee.js'), { throwAt, t, drop, run, until, hand, started, rollAt, whereOn, setTrap, buttonOf, TABLE } = require('./testkit.js');
const F = H.CHISEL, ALL = [0, 1, 2, 3, 4, 5], small = (ref, k) => [k, k + 2, k + 4].map((n) => ref.boulders[n]).filter(Boolean), dist = (a, b) => Math.hypot(...a.p.map((v, i) => v - b.p[i]));
// side k's boulder on lane j, `back` m before the place, split at once as the chisel does it
function splitAt(ref, k, j, x, back, v, off = 0) { const b = rollAt(ref, k, j, x, back, v, off); assert.ok(ref.split(k, () => true)); assert.strictEqual(small(ref, k).length, 3); return b; }
// the chisel of trap n falls now, whatever is there; it stops `s` seconds later
const fall = (ref, n, s = 0) => { Object.assign(ref.rules.s.traps[n], { open: ref.t, stage: 2, fell: ref.t, fast: false }); run(ref, s); };
// side 1's stick along its road (on: 1 forward, -1 back) and to its left
function push(ref, on, left = 0) { const b = ref.rolling(1); if (!b) return; const d = K.onRoad(ref.course, 1, b.p).dir, w = [d[0] * on - d[1] * left, d[1] * on + d[0] * left], a = ref.stickAxes(1); ref.sticks[1].tilt = [a.f, a.r].map((e) => w[0] * e[0] + w[1] * e[1]); }
// a boulder comes over the button of trap n at v (1: a clean run's speed) with its stick held so: how(state, seconds since the chisel fell) -> [on, left]; -> 'hit', 'past' it, or 'waits' before it, awake or not, after `secs`
function meet(ref, n, v, how, secs = 8) {
  const x = ref.rules.s.traps[n], place = ref.course.traps[1][x.i]; Object.assign(x, { open: null, stage: 0 }); rollAt(ref, 1, 1, buttonOf(ref, n), 0.03, v * ref.full(1)); let end = null;
  until(ref, secs, () => { if (small(ref, 1).length > 1) end = 'hit'; else if (!ref.rolling(1)) end = 'gone'; else if (whereOn(ref, 1, ref.rolling(1)) > place.at + 0.04 && (x.stage !== 2)) end = 'past'; return end; }, () => { push(ref, ...how(x, x.stage === 2 ? ref.t - x.fell : null)); return []; });
  ref.sticks[1].tilt = [0, 0]; const stage = x.stage; ref.clearSide(1); ref.rules.resetBoulders(ref.t); Object.assign(x, { open: null, stage: 0 }); return end || `waits ${stage}`;
}

test('where the frame has room: at every place of every map, but for the crossing\'s second one on some tables, where a pier stands beside the road; every road keeps one', () => {
  for (const m of K.MAPS) for (const h of [0.5, 1, 1.5]) for (const [l, w] of [[1.1, 0.55], [1.2, 0.6], [1.4, 0.7], [1.6, 0.8], [1.4, 1], [2.4, 1], [1.5, 1.5]]) {
    const c = K.fitCourse({ ...TABLE, hx: l / 2, hy: w / 2 }, m.id, h); if (!c) continue;
    for (const k of [0, 1]) { const no = c.traps[k].map((_, i) => i).filter((i) => !H.chiselFits(c, k, i)); assert.ok(no.length < c.traps[k].length && (!no.length || (m.id === 'crossing' && no.join() === '1')), `${m.id} ${h} ${l}: ${no}`); }
  }
});
t('where it has no room there is no outline while it is in the hand, and let go there its gold comes back; a mouth goes there', () => {
  const ref = started('crossing'), c = ref.course, { fits } = B.trapOf({ kind: 'chisel' }), n = B.TRAPS.indexOf('chisel'); assert.ok(n > 0); const place = c.traps[1][1], tray = c.trays[0].trap, over = (p, h) => [p[0], p[1], p[2] + h];
  B.trapOf({ kind: 'chisel' }).fits = (_, k, i) => i !== 1;
  try {
    const go = (to) => { let mark = null; run(ref, 1, (s) => { for (const it of ref.pack().items) if (it.kind === N.KIND.mark) mark = it; return [hand('p0-right', 0, s < 0.1 ? over(tray, 0.03) : s < 0.3 ? over(tray, 0.3) : over(to, 0.02), s < 0.8)]; }); run(ref, 0.1); return mark; };
    ref.rules.choose(0, n); ref.rules.s.gold[0] = Ru.T.COST.chisel + 5; assert.strictEqual(go(place.p), null, 'no outline'); assert.deepStrictEqual([ref.rules.s.traps.length, ref.blocks.length], [0, 0]); assert.ok(ref.rules.s.gold[0] >= Ru.T.COST.chisel); assert.match(ref.rules.s.say, /room/);
    assert.ok(go(c.traps[1][0].p)); assert.deepStrictEqual(ref.rules.s.traps.map((x) => [x.kind, x.i]), [['chisel', 0]]); ref.rules.s.gold[0] = Ru.T.COST.chisel + 5; go(c.traps[1][0].p); assert.ok(ref.rules.s.gold[0] >= Ru.T.COST.chisel); assert.strictEqual(ref.rules.s.events.filter((e) => e.amount < 0).length, 2, 'with no place left for it, it is not even sold');
    ref.rules.choose(0, 0); assert.ok(go(place.p)); assert.deepStrictEqual(ref.rules.s.traps.map((x) => x.kind), ['chisel', 'mouth']);
  } finally { B.trapOf({ kind: 'chisel' }).fits = fits; }
});
t('its button only wakes it: it draws itself up and waits; nobody comes, and it falls asleep again', () => {
  const ref = started('s'), n = setTrap(ref, 0, 1, 'chisel'), x = ref.rules.s.traps[n], want = () => B.trapOf(x).want(x); assert.deepStrictEqual([want().wake, want().drop, want().dash], [0, 0, 0]);
  assert.ok(ref.rules.press(n, [0, 0, 0], ref.t)); run(ref, 1 / 30); assert.strictEqual(x.stage, 1); assert.strictEqual(want().wake, 1); run(ref, F.AWAKE - 0.2); assert.strictEqual(x.stage, 1, 'it still waits'); assert.ok(!ref.rules.s.bursts.some((b) => b.kind === 'chisel')); run(ref, 0.3); assert.deepStrictEqual([x.stage, x.open], [0, null]); assert.ok(ref.rules.press(n, [0, 0, 0], ref.t), 'ready again');
});
t('it falls when the boulder is about to be under it, not before, lands as long after as it takes to fall, and goes up again at once', () => {
  const ref = started('s'), n = setTrap(ref, 0, 1, 'chisel', 'round', 0.3), x = ref.rules.s.traps[n], place = ref.course.traps[1][1]; ref.rules.random = () => 0.5; const b = rollAt(ref, 1, 1, buttonOf(ref, n), 0.05, 0.6 * ref.full(1));
  assert.ok(until(ref, 1, () => x.stage === 1)); assert.ok(until(ref, 3, () => x.stage === 2)); const left = place.at - whereOn(ref, 1, b), v = Math.hypot(...b.v), t0 = ref.t, lead = x.fast ? F.DASH : F.FALL; assert.ok(left > 0.6 * v * lead && left < 1.4 * v * lead, `${left} m before it, at ${v}`);
  assert.ok(until(ref, 1, () => x.stage === 3)); assert.ok(Math.abs(ref.t - t0 - lead) < 0.03); assert.strictEqual(small(ref, 1).length, 3, 'and hits it'); run(ref, F.UP + 0.05); assert.deepStrictEqual([x.stage, x.open], [0, null]);
});
t('it hits what is under the blade when it lands, and only that: a little before it or behind it nothing happens', () => {
  const ref = started('s'), n = setTrap(ref, 0, 1, 'chisel'), x = ref.course.traps[1][1];
  for (const [back, hit] of [[0.022, false], [-0.022, false], [0.017, false], [0.012, true], [-0.012, true]]) for (const off of [0, 0.024, -0.024]) {
    fall(ref, n); const b = rollAt(ref, 1, 1, x, back, 0, off); Object.assign(ref.rules.s.traps[n], { open: ref.t, stage: 2, fell: ref.t }); until(ref, F.FALL + 0.1, () => { b.v = [0, 0, 0]; const s = K.spotOn(ref.course, 1, x.at - back, off); b.p = [s.p[0], s.p[1], s.p[2] + 0.0152]; return ref.rules.s.traps[n].stage === 3; }); assert.strictEqual(small(ref, 1).length, hit ? 3 : 1, `${back} ${off}`); run(ref, F.UP + 0.1); ref.clearSide(1); ref.rules.resetBoulders(ref.t);
  }
});
// ---- how often it hits, on every map, at every place, with its button near and far
const seeded = (a) => () => { a = (a + 0x6d2b79f5) | 0; let q = Math.imul(a ^ (a >>> 15), 1 | a); q = (q + Math.imul(q ^ (q >>> 7), 61 | q)) ^ q; return ((q ^ (q >>> 14)) >>> 0) / 4294967296; };
for (const { id } of K.MAPS) t(`${id}: it hits about four in five of the boulders that just roll on, steered as they are, whether its button lies near or far; and all three small ones come to an end`, () => {
  const random = seeded(7), count = { hit: 0, past: 0, gone: 0 }, by = []; let ref = started(id); ref.rules.random = random; const holds = { coasts: () => [0, 0], pushes: () => [0.8, 0], brakes: () => [-0.35, 0], left: () => [0.2, 0.7], right: () => [0.2, -0.7] };
  ref.course.traps[1].forEach((_, i) => { if (!H.chiselFits(ref.course, 1, i)) return; for (const back of [0.12, 0.25]) { const n = setTrap(ref, 0, i, 'chisel', 'round', back), own = { hit: 0, past: 0 }; for (const v of [0.7, 1, 1.4]) for (const [name, how] of Object.entries(holds)) { const r = meet(ref, n, v, how); if (r in count) count[r]++; if (r in own) own[r]++; else by.push(`${i} ${back} ${v} ${name}: ${r}`); } by.push(`${i} ${back}: ${own.hit} of ${own.hit + own.past}`); ref.rules.s.traps.splice(n, 1); } });
  const share = count.hit / (count.hit + count.past); assert.ok(share > 0.65 && share < 0.9, `${id}: ${count.hit} hit, ${count.past} past; ${by.join('; ')}`); drop(ref);
  for (let i = 0; i < 3; i++) { ref = started(id); const y = ref.course.traps[1][i]; if (y && H.chiselFits(ref.course, 1, i)) {
    const label = `${id} ${i}`, n0 = ref.rules.s.boulders[1].n; splitAt(ref, 1, 1, y, 0, 0.5 * ref.full(1)); const first = ref.rules.s.boulders[1].n; assert.notStrictEqual(first, undefined); assert.ok(first >= n0);
    assert.ok(until(ref, 100, () => { for (const m of ALL) { const b = ref.boulders[m]; if (b) assert.ok(b.p.every(Number.isFinite)); } assert.ok(ref.rules.s.boulders[1].n !== first || ref.rules.s.boulders[1].state === 'rolling'); return ref.rules.s.boulders[1].n !== first; }), `${label}: ${small(ref, 1).length} still roll`); assert.strictEqual(ref.breaks.length, 3, label); assert.strictEqual(ref.rules.s.boulders[1].state, 'building'); assert.strictEqual(small(ref, 1).length, 0);
  } drop(ref); }
});
t('a sudden change of speed as it falls gets past: whoever pushed and now brakes, or braked and now pushes; so does whoever waits before it until it sleeps again', () => {
  const ref = started('fork'), n = setTrap(ref, 0, 0, 'chisel', 'round', 0.25); ref.rules.random = () => 0.5; const flip = (a, b) => meet(ref, n, 0.8, (x, s) => [s === null ? a : b, 0]);
  assert.strictEqual(flip(0.8, 0.8), 'hit'); assert.strictEqual(flip(-0.35, -0.35), 'hit'); assert.strictEqual(flip(1, -1), 'past', 'brakes'); assert.strictEqual(flip(-0.4, 1), 'past', 'pushes');
});
t('a hit makes three small ones, 2 cm across, that roll on where it was and fan out a little; the packet has all three, each with its own number', () => {
  const ref = started('s'), x = ref.course.traps[1][1], u = ref.full(1);
  for (const [v, off] of [[0.6 * u, 0], [0.6 * u, 0.0245], [0, -0.0245], [-0.3 * u, 0]]) {
    const p = splitAt(ref, 1, 1, x, 0, v, off).p, three = small(ref, 1); for (const a of three) { assert.strictEqual(a.ball, 0.01); assert.ok(Math.hypot(a.p[0] - p[0], a.p[1] - p[1]) < 0.02); assert.ok(K.onRoad(ref.course, 1, a.p).d < K.C.LANE_W / 2 - 0.0099); for (const b of three) assert.ok(a === b || dist(a, b) > 0.0199); assert.ok(Math.hypot(...a.v) > 0.03 * u, 'nobody is held still'); }
    const items = ref.pack().items.filter((y) => y.kind === N.KIND.small && y.side === 1); assert.strictEqual(items.length, 3); assert.strictEqual(new Set(items.map((y) => y.i)).size, 3); assert.ok(!ref.pack().items.some((y) => y.kind === N.KIND.boulder && y.side === 1)); assert.ok(items.every((y) => y.val === 127), 'whole for their size');
    run(ref, 0.25); const now = small(ref, 1); assert.strictEqual(now.length, 3); assert.ok(Math.max(...now.map((a) => Math.max(...now.map((b) => dist(a, b))))) > 0.025, 'apart'); for (const a of now) assert.ok(K.onRoad(ref.course, 1, a.p).d < 0.031);
    assert.strictEqual(ref.split(1, () => true), null, 'a small one is not split again'); ref.clearSide(1); ref.rules.resetBoulders(ref.t);
  }
});
t('one stick steers all three; when the first is lost the next takes its place, with the same number in the packet, and the next boulder is made when the last is gone', () => {
  const ref = started('s'), x = ref.course.traps[1][1]; splitAt(ref, 1, 1, x, 0, 0); const n = ref.rules.s.boulders[1].n, ax = ref.stickAxes(1).r, v0 = small(ref, 1).map((b) => b.v[0] * ax[0] + b.v[1] * ax[1]); ref.sticks[1].tilt = [0, 1]; run(ref, 0.05); small(ref, 1).forEach((b, i) => assert.ok(b.v[0] * ax[0] + b.v[1] * ax[1] > v0[i] + 0.003, `${i}`)); ref.sticks[1].tilt = [0, 0];
  const ids = small(ref, 1).map((b) => b.i), second = ref.boulders[3]; ref.breakBoulder(1, 'worn'); assert.strictEqual(ref.boulders[1], second); assert.deepStrictEqual(small(ref, 1).map((b) => b.i), ids.slice(1)); assert.strictEqual(ref.rules.s.boulders[1].n, n); run(ref, 0.05);
  ref.breakBoulder(3, 'worn'); assert.deepStrictEqual(small(ref, 1).map((b) => b.i), [ids[1]]); run(ref, 0.05); assert.strictEqual(ref.rules.s.boulders[1].state, 'rolling'); ref.breakBoulder(1, 'worn'); assert.strictEqual(ref.rules.s.boulders[1].state, 'building'); assert.ok(ref.rules.s.boulders[1].n !== n); run(ref, 0.05); assert.strictEqual(small(ref, 1).length, 0);
});
t('at the gate each does a third of the damage; the one that breaks it goes on, and any of the three wins in the ear; then all are gone, and a new match begins with whole ones', () => {
  const ref = started('s'), l = ref.course.lanes[1], x = { at: l.length - 0.1 }, hit = (go) => { ref.rules.s.gates[0] = 100; go(); const n = ref.breaks.length; until(ref, 6, () => ref.rules.s.boulders[1].state !== 'rolling'); assert.ok(ref.breaks.slice(n).every((b) => b.why === 'gate')); return [100 - ref.rules.s.gates[0], ref.breaks.length - n]; }, v = 0.8 * ref.full(1);
  const whole = hit(() => rollAt(ref, 1, 1, x, 0, v)), three = hit(() => splitAt(ref, 1, 1, x, 0, v)); assert.deepStrictEqual([whole[1], three[1]], [1, 3]); assert.ok(three[0] > 0.7 * whole[0] && three[0] < 1.2 * whole[0], `${three[0]} ${whole[0]}`);
  ref.rules.s.gates[0] = 3; splitAt(ref, 1, 1, x, 0, v); assert.ok(until(ref, 6, () => ref.rules.fallen(0))); assert.ok(small(ref, 1).length >= 1); assert.ok(until(ref, 40, () => ref.rules.s.phase === 'over', () => { for (const n of [1, 3, 5]) { const b = ref.rolling(n); if (b && K.locate(ref.course, 1, b.p).s > 1 - 1e-9) { const T = ref.course.tracks[0], to = K.along(T.P, T.cum, T.length - K.onTrack(ref.course, 0, b.p).left + 0.03), d = [to[0] - b.p[0], to[1] - b.p[1]], m = Math.hypot(...d) || 1; b.v[0] = (0.2 * d[0]) / m; b.v[1] = (0.2 * d[1]) / m; } } return []; })); assert.strictEqual(ref.rules.s.winner, 1);
  run(ref, 0.05); assert.ok(ref.boulders.every((b) => !b)); assert.ok(ref.command('again')); run(ref, 0.1); assert.ok(ref.rules.s.boulders.every((b) => !b.more));
  splitAt(ref, 0, 0, ref.course.traps[0][1], 0, 0.2); assert.ok(ref.command('again')); run(ref, 0.05); assert.ok(ref.boulders.every((b) => !b)); splitAt(ref, 0, 0, ref.course.traps[0][1], 0, 0.2); assert.ok(ref.command('end')); assert.ok(ref.boulders.every((b) => !b)); assert.ok(!ref.world.bodies.some((b) => b.ball));
});
t('hits wear each on its own; a small one wears a fixed block a third as much and does not shatter it; what falls off the road is lost alone', () => {
  const ref = started('s'), c = ref.course, x = c.traps[1][0], u = ref.full(1), s = K.spotOn(c, 1, x.at + 0.08), go = (split) => { ref.blocks = []; ref.ruins = []; ref.refreshFixtures(); ref.world.fixtures = []; assert.ok(ref.plant(1, [s.p[0], s.p[1], s.p[2] + 0.02], Math.atan2(s.dir[1], s.dir[0]))); (split ? splitAt : rollAt)(ref, 1, 1, x, -0.02, 2.6 * u); run(ref, 0.25); const hp = ref.blocks.length ? ref.blocks[0].hp : 0; return hp; };
  assert.strictEqual(go(false), 0); ref.clearSide(1); ref.rules.resetBoulders(ref.t); const hp = go(true); assert.ok(hp > 20 && hp < 90, `${hp}`); const parts = [0, 1, 2].map((i) => ref.rules.part(1, i).hp); assert.ok(Math.min(...parts) < 33, `${parts}`);
  ref.clearSide(1); ref.rules.resetBoulders(ref.t); ref.drop(ref.blocks[0]); splitAt(ref, 1, 1, x, 0, 0.1); const n = ref.breaks.length, b = ref.boulders[3]; b.p = [b.p[0], b.p[1], c.table.z - 0.2]; b.v = [0, 0, 0]; run(ref, 0.1); assert.strictEqual(ref.breaks.length, n + 1); assert.strictEqual(ref.breaks.at(-1).why, 'lost'); assert.strictEqual(small(ref, 1).length, 2); assert.ok(!small(ref, 1).includes(b));
});
t('gold, a palm, and a loose block: any of the three picks gold up, freezes a hand that holds it, and knocks a block', () => {
  const ref = started('s'), c = ref.course, x = c.traps[1][1]; splitAt(ref, 1, 1, x, 0, 0.3); const b = ref.boulders[5], d = b.v.map((v) => v / Math.hypot(...b.v)), p = [0, 1, 2].map((i) => b.p[i] + d[i] * 0.03); const at = K.onRoad(c, 1, p); ref.rules.s.nuggets = [{ n: 900, lane: 1, p: [p[0], p[1], at.z], sum: 20, at: 0, down: true }]; const g = ref.rules.s.gold[1]; run(ref, 0.4); assert.ok(ref.rules.s.gold[1] > g + 19);
  run(ref, 0.5, () => { const o = small(ref, 1).at(-1), h = hand('p0-right', 0, [o.p[0], o.p[1], o.p[2] + 0.3], false); h.points[2] = { name: 'palm', x: o.p[0], y: o.p[1], z: o.p[2] + 0.02 }; return [h]; }); assert.ok(ref.rules.isNumb('p0-right', ref.t));
  ref.clearSide(1); ref.rules.resetBoulders(ref.t); const s = K.spotOn(c, 1, x.at + 0.05); ref.rules.s.gold[1] = 100; const g0 = { id: 'q', at: [s.p[0], s.p[1], s.p[2] + 0.014], kind: 'pinch' }; ref.take(g0, [], 'loose', 1); ref.holds.clear(); const blk = ref.blocks[0], p0 = blk.body.p.slice(); run(ref, 0.2); splitAt(ref, 1, 1, x, 0, 0.8 * ref.full(1)); run(ref, 0.5); assert.ok(Math.hypot(blk.body.p[0] - p0[0], blk.body.p[1] - p0[1]) > 0.02);
});
t('a loose block under the blade is broken, one beside it is not', () => {
  const ref = started('s'), n = setTrap(ref, 0, 1, 'chisel'), x = ref.course.traps[1][1]; for (const d of [0, 0.06]) { const s = K.spotOn(ref.course, 1, x.at + d); ref.take({ id: `q${d}`, at: [s.p[0], s.p[1], s.p[2] + 0.014], kind: 'pinch' }, [], 'loose', 0); } ref.holds.clear(); run(ref, 0.3); assert.strictEqual(ref.blocks.length, 2); fall(ref, n, F.FALL + 0.05); assert.strictEqual(ref.blocks.length, 1); assert.ok(ref.rules.s.bursts.some((b) => b.kind === 'crumble'));
});
t('the other traps take the small ones one by one, and a small one sets a button off', () => {
  const ref = started('s'), n = setTrap(ref, 0, 1, 'mouth'), x = ref.course.traps[1][1], state = ref.rules.s.traps[n], q = buttonOf(ref, n); splitAt(ref, 1, 1, q, 0.05, 0.3); const last = ref.boulders[5]; for (const m of [1, 3]) { const b = ref.boulders[m]; const s = K.spotOn(ref.course, 1, x.at + 0.1 + 0.03 * m); b.p = [s.p[0], s.p[1], s.p[2] + 0.0102]; b.v = s.dir.map((v) => 0.3 * v).concat(0); ref.world.wake(b); }
  const go = () => { const s = K.spotOn(ref.course, 1, whereOn(ref, 1, last) + 0.05), d = [s.p[0] - last.p[0], s.p[1] - last.p[1]], m = Math.hypot(...d); if (!last.belly) { last.v[0] = (0.3 * d[0]) / m; last.v[1] = (0.3 * d[1]) / m; } return []; }; assert.ok(until(ref, 2, () => state.open !== null, go), 'the last one pressed it'); assert.ok(until(ref, 2, () => !!last.belly, go), 'swallowed'); assert.ok(small(ref, 1).filter((b) => b.belly).length === 1); assert.strictEqual(ref.rules.s.boulders[1].more.length, small(ref, 1).length - 1);
  if (ref.boulders[1] !== last) ref.breakBoulder(1, 'worn'); assert.ok(until(ref, 3, () => !last.belly)); assert.ok(small(ref, 1).includes(last)); assert.ok(Math.abs(whereOn(ref, 1, last) - x.out.at) < 0.04); assert.ok(Math.hypot(...last.v) > 0.05);
});
t('the falling road takes them one by one too', () => {
  const ref = started('s'), n = setTrap(ref, 0, 1, 'road'), q = buttonOf(ref, n), n0 = ref.breaks.length; splitAt(ref, 1, 1, q, 0.05, 0.25 * ref.full(1)); assert.ok(until(ref, 12, () => ref.rules.s.boulders[1].state !== 'rolling', () => { for (const m of [1, 3, 5]) { const b = ref.rolling(m); if (!b) continue; const s = K.spotOn(ref.course, 1, whereOn(ref, 1, b) + 0.05), d = [s.p[0] - b.p[0], s.p[1] - b.p[1]], l = Math.hypot(...d); b.v[0] = (0.12 * d[0]) / l; b.v[1] = (0.12 * d[1]) / l; } return []; })); assert.deepStrictEqual(ref.breaks.slice(n0).map((b) => b.why), ['lost', 'lost', 'lost']);
});
t('map features: each drinks from the dew its own third, the three crack a bridge once, and one falls through a fallen one alone; the millstone and the breath move them all', () => {
  let ref = started('spiral'); const c = ref.course, w = c.dew.find((d) => d.lane === 1); const at = K.onRoad(c, 1, w.p); splitAt(ref, 1, 1, { at: at.at }, 0.06, 0.2); for (const i of [0, 1, 2]) ref.rules.part(1, i).hp = 10; let drank = 0; for (const m of [1, 3, 5]) { const b = ref.boulders[m]; b.p = [w.p[0] - w.dir[0] * (0.02 + 0.022 * (m >> 1)), w.p[1] - w.dir[1] * (0.02 + 0.022 * (m >> 1)), 0]; b.p[2] = K.locate(c, 1, b.p).z + 0.0102; b.v = [w.dir[0] * 0.2, w.dir[1] * 0.2, 0]; ref.world.wake(b); } run(ref, 0.5); drank = [0, 1, 2].filter((i) => ref.rules.part(1, i).hp > 16).length; assert.strictEqual(drank, 3); drop(ref);
  ref = started('fork'); const B0 = ref.course.bridge[0], l = ref.course.lanes[0]; const line = (d) => { const p = K.along(l.main, l.cumMain, d), e = K.locate(ref.course, 0, p); return { p, dir: e.dir }; };
  const cross = (hurt) => { rollAt(ref, 0, 0, ref.course.traps[0][0], 0, 0); const b = ref.boulders[0], s = line(B0.from - 0.05); b.p = [s.p[0], s.p[1], s.p[2] + 0.0152]; b.v = s.dir.map((v) => 0.7 * v).concat(0); assert.ok(ref.split(0, () => true)); const n = ref.breaks.length; until(ref, 6, () => ref.rules.s.boulders[0].state !== 'rolling'); return ref.breaks.slice(n).map((x) => x.why); };
  cross(); assert.strictEqual(ref.rules.s.bridges[0], 1, 'once, not three times'); cross(); assert.strictEqual(ref.rules.s.bridges[0], 2); cross(); assert.ok(ref.rules.gone(0)); run(ref, 2); const whys = cross(); assert.ok(whys.includes('lost'), `through the hole: ${whys}`);
  const m = ref.course.mill; rollAt(ref, 0, 0, ref.course.traps[0][0], 0, 0); const b = ref.boulders[0]; b.p = [m.p[0] + 0.03, m.p[1], m.p[2] + 0.0152]; b.v = [0, 0, 0]; ref.split(0, () => true); for (const o of small(ref, 0)) o.v = [0, 0, 0]; run(ref, 0.5); assert.ok(small(ref, 0).every((o) => Math.hypot(...o.v) > 0.005)); drop(ref);
  ref = started('crossing'); const S = ref.course.snore[0], lane = ref.course.lanes[S.lane], mid = K.along(lane.main, lane.cumMain, (S.from + S.to) / 2), k = S.lane; rollAt(ref, k, k, ref.course.traps[k][0], 0, 0); const o = ref.boulders[k]; o.p = [mid[0], mid[1], mid[2] + 0.0152]; o.v = [0, 0, 0]; ref.split(k, () => true); const e = K.locate(ref.course, k, mid).dir, side = (x) => -x.v[0] * e[1] + x.v[1] * e[0], v0 = small(ref, k).map(side); ref.rules.s.snore = { side: 0, what: 'out', n: 0 }; for (let i = 0; i < 6; i++) ref.snoreSteps(1 / 60); small(ref, k).forEach((x, i) => assert.ok((side(x) - v0[i]) * S.left > 0.005, `${i}`));
});
t('eight thrown loose blocks bring it down, whoever throws them: each one counts at once, in the shared state; worn it still works; then its place is free, and the traps after it keep their boulders and buttons', () => {
  const ref = started('s'), n = setTrap(ref, 0, 0, 'chisel'), at = ref.course.traps[1][0], x = ref.rules.s.traps[n]; ref.rules.s.gold = [900, 900]; assert.strictEqual(F.HITS, 8);
  const after = setTrap(ref, 0, 1, 'mouth'); assert.ok(ref.rules.trap(1, 0, ref.course.traps[0][0].p, 'mouth', 'round')); const held = { id: ref.newId(), kind: 'button', side: 1, n: 2, at: 0, body: { p: [0, 0, 2], q: [0, 0, 0, 1], v: [0, 0, 0] } }; ref.blocks.push(held); ref.holds.set('p1-left', { blk: held });
  throwAt(ref, at, 0.5, 1, 0.045); assert.strictEqual(x.hp, 100, 'a slow one does nothing');
  for (let i = 1; i < 8; i++) { const o = throwAt(ref, at, 1.5, i % 2, 0.045); assert.strictEqual(x.hp, 100 - i * 12.5, `hit ${i}`); assert.ok(o.struck); ref.holds.set('p1-left', { blk: held }); }
  ref.boulders[3] = { eaten: [0, 1], belly: null, v: [0, 0, 0], p: [0, 0, 0] }; const later = ref.rules.s.traps[after]; ref.untrap(n); assert.deepStrictEqual(ref.boulders[3].eaten, [0]); ref.boulders[3] = null;
  assert.strictEqual(ref.rules.s.traps.length, 2); assert.strictEqual(ref.rules.s.traps[0], later); assert.strictEqual(held.n, 1); assert.ok(ref.holds.has('p1-left')); ref.holds.clear(); ref.drop(held);
  const m = setTrap(ref, 0, 0, 'chisel'); ref.rules.s.traps[m].hp = 12.5; assert.strictEqual(meet(ref, m, 0.6, () => [0, 0]) === 'gone', false); throwAt(ref, at, 1.5, 0, 0.045); assert.ok(!ref.rules.s.traps.some((y) => y.kind === 'chisel')); assert.ok(ref.rules.s.bursts.some((e) => e.kind === 'collapse')); assert.ok(ref.freePlaces(0, 'chisel').some((f) => f.i === 0));
});
t('a chisel whose button is in a hand still goes with that button; the mouth and the falling road cannot be broken', () => {
  const ref = started('s'), at = ref.course.traps[1][0]; ref.rules.s.gold = [900, 900]; assert.ok(ref.rules.trap(0, 0, at.p, 'chisel', 'round')); const b = { id: ref.newId(), kind: 'button', side: 0, n: 0, at: 0, body: { p: [0, 0, 2], q: [0, 0, 0, 1], v: [0, 0, 0] } }; ref.blocks.push(b); ref.rules.s.traps[0].hp = 12.5; ref.holds.set('p0-left', { blk: b });
  ref.untrap(0); assert.ok(!ref.blocks.includes(b) && !ref.holds.size && !ref.rules.s.traps.length); for (const kind of ['mouth', 'road']) assert.ok(!B.trapOf({ kind }).hits);
});
test('each thrown block changes how the chisel looks: pieces gone and cracks, never more than the headset can take', () => {
  const L = require('../land.js'), c = K.fitCourse(TABLE, 's'), x = B.newTrap(0, 0, 'chisel'), seen = []; for (let i = 0; i < 8; i++) { const parts = B.trapOf(x).pieces(L.tools, { course: c }, 1, { ...x, hp: 100 - 12.5 * i }).parts; for (const q of parts) if (q.to) assert.strictEqual(q.to.stone.p.length, q.stone.p.length); seen.push(JSON.stringify(parts.map((q) => q.stone.p.map((v) => +v.toFixed(5))))); assert.ok(parts.reduce((n, q) => n + q.stone.i.length / 3, 0) < 420, `${i}`); } assert.strictEqual(new Set(seen).size, 8);
});
