// The ramp (ramp.js: a fist under a slab of the road) on Jolt: bought, set across the road, and what it does to a boulder: up, over the walls and whatever stands behind it, and down hard further along the same road.
const { test } = require('node:test'), assert = require('node:assert'), M = require('../../engine/client/index.js'), Q = M.physics.quat;
const { t, drop, run, until, hand, started, rollAt, whereOn } = require('./traps/testkit.js');
const K = require('./course.js'), Ru = require('./rules.js'), N = require('./net.js'), Ra = require('./ramp.js'), { TRAY } = require('./referee.js');
const { RAMP } = Ra, r = 0.015, add = (a, b) => a.map((v, i) => v + b[i]), of = (ref, kind) => ref.pack().items.filter((x) => x.kind === N.KIND[kind]), ramp = (ref) => ref.blocks.find((b) => b.kind === 'ramp'), speed = (b) => Math.hypot(b.v[0], b.v[1]);
const TABLE = { cx: 0, cy: 0, hx: 0.7, hy: 0.35, ang: 0, z: 0.74 };
// the places on lane j's road where a ramp may go, every `step` m (long: on the fork's long route) -> [{ p, at, before: the place 9 cm before it, or just behind a jump }]
const places = (ref, j = 0, step = 0.02, from = 0.12, long = false) => { const l = ref.course.lanes[j], P = long ? l.side : l.main, cum = long ? l.cumSide : l.cumMain, J = ref.course.jumps[j], out = []; for (let d = from * l.length; d < cum[cum.length - 1]; d += step) { const p = K.along(P, cum, d), x = Ru.placeBlock(ref.course, 1 - j, 'ramp', add(p, [0, 0, 0.02]), 0, null, [], [], [], ref.rules.s.traps, ref.scenery); if (x.ok && Math.hypot(x.p[0] - p[0], x.p[1] - p[1]) < 0.01) out.push({ p: x.p, at: K.locate(ref.course, j, x.p).at, before: K.locate(ref.course, j, K.along(P, cum, !long && J && d > J.lip ? Math.max(d - 0.09, J.land + 0.004) : d - 0.09)) }); } return out; };
const stand = (ref) => { ref.rules.choose(1, Ru.ROW.indexOf('ramp')); return add(ref.course.trays[1].trap, [0, 0, TRAY.H]); };
// slot 1 takes one off side 1's stand and sets it at x; lay: it lies there without hands
const buy = (ref, x) => { ref.rules.s.gold[1] = 100; const tray = stand(ref); run(ref, 1, (s) => [hand('p1-right', 1, s < 0.1 ? tray : s < 0.25 ? add(tray, [0, 0, 0.35]) : s < 0.5 ? add(x.p, [0, 0, 0.35]) : add(x.p, [0, 0, 0.05]), s < 0.9)]); };
const lay = (ref, x) => { const yaw = 0, b = { id: ref.newId(), kind: 'ramp', side: 1, hp: 100 }; ref.blocks.push(b); assert.ok(ref.plant(1, add(x.p, [0, 0, 0.01]), yaw, b), ref.rules.s.say); run(ref, 0.05); return b; };
const weigh = (ref, w) => { ref.rules.s.set.weight = w; ref.rules.s.boulders[0].weight = w; };
// it rolls at it from 9 cm before it at v; follows it until it is down again -> { up: how high over the road's start, on: how far on, hp, v: how fast it goes on, flew }
function thrown(ref, x, v, watch = () => {}) {
  const b = rollAt(ref, 0, 0, { at: 0.2 }, 0, 0), s = x.before, where = () => K.locate(ref.course, 0, b.p).at; b.p = [s.x, s.y, s.z + r + 0.0002]; b.v = [s.dir[0] * v, s.dir[1] * v, s.grade * v]; b.w = [-b.v[1] / r, b.v[0] / r, 0]; const hp = ref.rules.s.boulders[0].hp, z = b.p[2]; let up = 0, flew = false, came = 0;
  for (let i = 0; i < 60 * 8 && ref.boulders[0] === b; i++) { if (!b.air) came = speed(b); run(ref, 1 / 60); if (b.air) { flew = true; up = Math.max(up, b.p[2] - z); watch(b); } else if (flew) break; else if (where() > x.at + 0.12) break; }
  return { b, up, flew, came, on: where() - x.at, hp: hp - ref.rules.s.boulders[0].hp, v: speed(b) };
}
const inBox = (o, p, m) => { const l = Q.rotate(Q.conj(o.q), p.map((v, i) => v - o.p[i])); return Math.hypot(...l.map((v, i) => Math.max(0, Math.abs(v) - o.size[i] / 2))) < m; };

test('a ramp goes only across a straight piece of road, square to it and in its middle, and only where there is room to throw a boulder; each map has such places on both roads', () => {
  for (const m of K.MAPS) for (const j of [0, 1]) {
    const c = K.fitCourse(TABLE, m.id), l = c.lanes[j]; let n = 0;
    for (let d = 0.1; d < l.length - 0.1; d += 0.02) {
      const p = K.along(l.main, l.cumMain, d), x = Ru.placeBlock(c, 1 - j, 'ramp', [p[0] + 0.01, p[1], p[2] + 0.02], 0.4, null); if (!x.ok) { assert.ok(['stretch', 'throw', 'zone', 'dew', 'lane', 'trap', 'climb', 'belly'].includes(x.why), x.why); continue; }
      const at = [0, 1].map((i) => K.locate(c, i, x.p)).sort((a, b) => a.d - b.d)[0]; n++; assert.ok(at.d < 1e-3 && x.turn === 0); const f = Q.rotate(x.q, [1, 0, 0]); assert.ok(f[0] * at.dir[0] + f[1] * at.dir[1] > 0.95, `${m.id}: square to the road`);
    }
    assert.ok(n >= 3, `${m.id}, road ${j}: ${n}`);
  }
});
for (const j of [0, 1]) t(`a ramp costs 30 gold, is carried small, shows where it would go and lies across road ${j} for good; let go in the air it is back on its stand and paid back`, () => {
  const ref = started('s'), x = places(ref, j)[2], seen = new Set(); assert.strictEqual(Ru.T.COST.ramp, 30); buy(ref, x); const b = ramp(ref); assert.ok(b && !b.body, `not there: ${ref.rules.s.say}`); assert.ok(Math.hypot(b.p[0] - x.p[0], b.p[1] - x.p[1]) < 0.01);
  assert.ok(ref.rules.s.gold[1] < 71 && ref.rules.s.gold[1] >= 70); assert.strictEqual(of(ref, 'ramp').length, 1); assert.strictEqual(of(ref, 'punch')[0].i, N.swingOf(b.id));
  ref.drop(b); const tray = stand(ref); ref.rules.s.gold[1] = 100; run(ref, 0.8, (s) => { for (const it of ref.pack().items) if (it.kind === N.KIND.mark) seen.add(it.val); return [hand('p1-right', 1, s < 0.1 ? tray : s < 0.25 ? add(tray, [0, 0, 0.35]) : s < 0.5 ? add(x.p, [0, 0, 0.35]) : add(x.p, [0, 0, 0.05]), true)]; }); assert.ok(seen.has(10), 'an outline');
  const g = ref.rules.s.gold[1]; run(ref, 0.8, (s) => [hand('p1-right', 1, add(tray, [0, 0, 0.3]), s < 0.6)]); assert.ok(ref.rules.s.gold[1] >= g + 30, 'paid back'); assert.strictEqual(ref.blocks.length, 0);
});
for (const [name, w] of [['Light', 7], ['Heavy', 14], ['Colossal', 22]]) t(`the ${name} boulder, slow or at full speed, flies over the walls and comes down on the same road 20 to 32 cm on; it costs a fifth of its health and gives it no speed, and the ramp stays as it was`, () => {
  const ref = started('s'); weigh(ref, w); const x = places(ref)[2], b = lay(ref, x), u = ref.full(0);
  for (const v of [0.1, 0.3, 0.6, 1, 1.3]) {
    ref.rules.s.boulders[0].hp = 100; const f = thrown(ref, x, v * u); assert.ok(f.flew, `${v} u: not thrown`); assert.ok(f.up > 0.05, `${v} u: ${f.up} up`); assert.ok(f.on > 0.16 && f.on < 0.32, `${v} u: ${f.on} on`);
    const at = K.onRoad(ref.course, 0, f.b.p); assert.ok(at.d < K.C.LANE_W / 2 - r + 0.002 && Math.abs(f.b.p[2] - at.z - r) < 0.006, `${v} u: on the road, ${at.d} ${f.b.p[2] - at.z}`);
    assert.ok(Math.abs(f.hp - RAMP.HURT) < 0.5, `${v} u: ${f.hp} health`); assert.ok(f.v <= f.came * 1.05 + 0.02, `${v} u: came at ${f.came}, goes on at ${f.v}`);
    run(ref, 0.6); assert.ok(ref.rolling(0) || ref.breaks.at(-1).why === 'gate', `${v} u: rolls on`); assert.ok(ref.blocks.includes(b) && b.hp === 100);
  }
});
for (const m of K.MAPS) t(`${m.id}: from every place it may lie in, no boulder is thrown off the table, through a wall or off its road`, () => {
  const ref = started(m.id), all = places(ref, 0, 0.02).concat(ref.course.lanes[0].side ? places(ref, 0, 0.02, 0.12, true) : []), W = [7, 14, 22], V = [0.12, 1, 0.5]; let n = 0; const some = all.filter((_, i) => i % Math.max(1, Math.round(all.length / 14)) === 0);
  some.forEach((x, i) => {
    weigh(ref, W[i % 3]); ref.clearSide(0); ref.rules.s.boulders[0] = ref.rules._boulder(ref.t); ref.rules.s.gates = [100, 100]; const b = lay(ref, x), solid = ref.world.fixtures.filter((o) => Math.hypot(o.p[0] - x.p[0], o.p[1] - x.p[1]) < 0.5 && o.kind !== 'fist');
    const f = thrown(ref, x, V[i % 3] * ref.full(0), (o) => { assert.ok(Math.abs(o.p[0]) < TABLE.hx && Math.abs(o.p[1]) < TABLE.hy, `${x.at}: off the table ${o.p}`); const hit = solid.find((s) => inBox(s, o.p, r - 0.003)); assert.ok(!hit, `${x.at}: through a ${hit && hit.kind}`); });
    assert.ok(f.flew, `${x.at.toFixed(2)}: not thrown`); n++; run(ref, 1); if (!ref.rolling(0)) assert.ok(ref.breaks.at(-1).why === 'gate', `${x.at.toFixed(2)}: ${ref.breaks.at(-1).why}`); else { const at = ref.spot(0, ref.rolling(0).p); assert.ok(at.d < K.C.LANE_W / 2 && ref.rolling(0).p[2] - at.z < 0.05, `${x.at.toFixed(2)}: off the road`); }
    ref.drop(b); ref.refreshFixtures(); run(ref, 0.05);
  });
  assert.ok(n >= 3, `${n} places`);
});
t('it flies over the blocks that stand just behind the ramp, and they stand as before', () => {
  const ref = started('s'), x = places(ref)[2]; lay(ref, x); const s = K.spotOn(ref.course, 0, x.at + 0.09); assert.ok(ref.plant(1, s.p, Math.atan2(s.dir[1], s.dir[0]))); run(ref, 0.1); const wall = ref.blocks.find((b) => b.kind === 'fixed'); const f = thrown(ref, x, 0.5 * ref.full(0)); assert.ok(f.flew && f.on > 0.16); assert.strictEqual(wall.hp, 100);
});
t('it does not throw a boulder into what was built later where it would fly or land: it takes another way down, or lets it roll over', () => {
  const ref = started('s'), x = places(ref)[2]; lay(ref, x); const free = thrown(ref, x, 0.5 * ref.full(0)).on, to = K.spotOn(ref.course, 0, x.at + free); ref.clearSide(0); ref.rules.s.boulders[0] = ref.rules._boulder(ref.t);
  assert.ok(ref.plant(1, to.p, Math.atan2(to.dir[1], to.dir[0]))); run(ref, 0.1); const wall = ref.blocks.find((b) => b.kind === 'fixed'), f = thrown(ref, x, 0.5 * ref.full(0)); assert.strictEqual(wall.hp, 100); if (f.flew) assert.ok(Math.abs(f.on - free) > 0.02);
});
t('in the air no stick and no hand moves it', () => {
  const on = [0, 1].map((k) => { const ref = started('s'), x = places(ref)[2]; lay(ref, x); let last = null; thrown(ref, x, 0.5 * ref.full(0), (b) => { last = b.p.slice(); if (k) { ref.sticks[0].tilt = [0, 1]; ref.sticks[0].heldS = 1; ref.handPush(1 / 60, [hand('p1-left', 1, [b.p[0], b.p[1] + 0.02, b.p[2]], false)]); } }); drop(ref); return last; });
  assert.ok(Math.hypot(...on[0].map((v, i) => v - on[1][i])) < 0.004, `${on}`);
});
t('of a boulder split in three each one is thrown and loses a fifth of its own health; the other side\'s boulder is thrown as well', () => {
  const ref = started('s'), x = places(ref)[2], b0 = lay(ref, x); rollAt(ref, 0, 0, x, 0.12, 0.5 * ref.full(0)); assert.ok(ref.split(0, () => true)); const flew = new Set(); assert.ok(until(ref, 6, () => { for (const n of [0, 2, 4]) if (ref.boulders[n] && ref.boulders[n].air) flew.add(ref.boulders[n]); return flew.size === 3 && ![0, 2, 4].some((n) => ref.boulders[n] && ref.boulders[n].air); }), `${flew.size} flew`);
  for (const i of [0, 1, 2]) assert.ok(ref.rules.part(0, i).hp <= 100 / 3 - RAMP.HURT / 3 + 0.5, `${i}: ${ref.rules.part(0, i).hp}`); assert.strictEqual(ref.rollers().length, 3); assert.ok(ref.blocks.includes(b0)); ref.clearSide(0);
  const b = rollAt(ref, 1, 0, x, 0.09, 0.4 * ref.full(1)); assert.ok(until(ref, 3, () => b.air), 'the other side\'s');
});
t('a boulder with little health left breaks where it comes down', () => { const ref = started('s'), x = places(ref)[2]; lay(ref, x); const b = rollAt(ref, 0, 0, x, 0.09, 0.5 * ref.full(0)); ref.rules.s.boulders[0].hp = 10; assert.ok(until(ref, 3, () => b.air)); assert.ok(until(ref, 3, () => ref.boulders[0] !== b)); assert.strictEqual(ref.breaks.at(-1).why, 'worn'); });
t('the slab is shoved up when it throws and sinks back, everybody is sent how far; it is solid: a loose block lies on it and is tossed; nothing is left when a match starts anew', () => {
  const ref = started('s'), x = places(ref)[2], b = lay(ref, x), a = () => of(ref, 'punch')[0].p[0]; assert.ok(Math.abs(a() - RAMP.REST) < 1e-6); const up = Q.rotate(b.q, [0, 0, 1]), at = add(b.p, up.map((v) => v * 0.045));
  const src = { id: 'p1-right', at }; ref.take(src, [], 'loose', 1); ref.holds.clear(); const l = ref.blocks.find((o) => o.kind === 'loose'); run(ref, 0.3); assert.ok(l.body.p[2] > b.p[2] + 0.018, `it lies on the slab: ${l.body.p[2] - b.p[2]}`); const over = () => l.body.p[2] - K.onRoad(ref.course, 0, l.body.p).z, z = over();
  let most = 0, high = 0; const o = rollAt(ref, 0, 0, x, 0.09, 0.5 * ref.full(0)); until(ref, 3, () => { most = Math.max(most, a()); high = Math.max(high, over() - z); return most > RAMP.REST && !o.air && Math.abs(a() - RAMP.REST) < 1e-6; }); assert.ok(most > RAMP.UP - 0.05, `${most}`); assert.ok(high > 0.003, `tossed ${high}`); assert.ok(Math.abs(a() - RAMP.REST) < 1e-6, 'it sinks back');
  assert.ok(ref.rules.s.bursts.some((e) => e.kind === 'punch') && ref.rules.s.bursts.some((e) => e.kind === 'slam')); assert.ok(ref.command('again')); run(ref, 0.1); assert.strictEqual(ref.blocks.length, 0); assert.ok(!ref.world.bodies.some((q) => q.kinematic) && !ref.world.fixtures.some((f) => f.kind === 'fist'));
});
// a loose block comes at the ramp b from above and before it at v m/s; from: 1 as if side 1 threw it
const throwAt = (ref, b, v, side = 1) => { const to = add(b.p, Q.rotate(b.q, [0, 0, 0.022])), from = add(to, Q.rotate(b.q, [-0.07, 0, 0.05])), d = to.map((x, i) => x - from[i]), l = Math.hypot(...d); ref.take({ id: 'q', at: from, kind: 'pinch' }, [], 'loose', side); ref.holds.clear(); const o = ref.blocks.findLast((x) => x.kind === 'loose'); o.body.p = from.slice(); o.body.v = d.map((x) => (x / l) * v); ref.world.wake(o.body); run(ref, 0.5); if (ref.blocks.includes(o)) ref.drop(o); return o; };
t('five thrown loose blocks break it, whoever throws them: each one shows at once and more, a fifth of it a time; then it is gone, its fist too, and the place is free', () => {
  const ref = started('s'), x = places(ref)[2], b = lay(ref, x), sent = () => of(ref, 'ramp')[0].val, seen = [sent()]; ref.rules.s.gold = [500, 500];
  for (let i = 1; i < RAMP.HITS; i++) { throwAt(ref, b, 1.5, i % 2); assert.strictEqual(Math.round(b.hp), 100 - i * 20, `hit ${i}`); seen.push(sent()); } assert.strictEqual(RAMP.HITS, 5); assert.ok(seen.every((v, i) => !i || v < seen[i - 1] - 15), `${seen}`);
  const f = thrown(ref, x, 0.5 * ref.full(0)); assert.ok(f.flew, 'worn as it is it still throws'); ref.clearSide(0); assert.strictEqual(Math.round(b.hp), 20);
  throwAt(ref, b, 1.5); assert.ok(!ramp(ref)); run(ref, 0.05); assert.strictEqual(of(ref, 'ramp').length + of(ref, 'punch').length, 0); assert.ok(!ref.world.bodies.some((q) => q.kinematic) && !ref.world.fixtures.some((o) => o.kind === 'fist')); assert.ok(ref.rules.s.bursts.some((e) => e.kind === 'collapse')); assert.ok(lay(ref, x), 'another may lie there');
});
t('a block laid on it, one in a hand, and one that only lies there do nothing to it; one throw counts once', () => {
  const ref = started('s'), x = places(ref)[2], b = lay(ref, x); ref.rules.s.gold = [500, 500]; ref.take({ id: 'q', at: add(b.p, Q.rotate(b.q, [0, 0, 0.045])), kind: 'pinch' }, [], 'loose', 1); ref.holds.clear(); run(ref, 1); assert.strictEqual(b.hp, 100, 'laid');
  const at = add(b.p, [0, 0, 0.3]); ref.take({ id: 'p1-right', at, kind: 'pinch' }, [], 'loose', 1); run(ref, 1, (s) => [hand('p1-right', 1, add(b.p, [0, 0, 0.03 + 0.12 * Math.abs(Math.cos(9 * s))]), true)]); assert.strictEqual(b.hp, 100, 'in a hand');
});
test('it never comes down where it may not (the hole of a fallen bridge), nor through a wall: with no way left there is no throw', () => {
  const c = K.fitCourse(TABLE, 's'), l = c.lanes[0], h = K.locate(c, 0, K.along(l.main, l.cumMain, 0.22)), from = [h.x, h.y, h.z + 0.03], go = (bad, solids = c.fixtures) => Ra.flight(c, 0, false, h.at, from, r, 0, solids, bad), a = go(); assert.ok(a);
  const other = go((p) => Math.hypot(p[0] - a.to[0], p[1] - a.to[1]) < 0.02); assert.ok(other && Math.hypot(...other.to.map((v, i) => v - a.to[i])) > 0.02); assert.strictEqual(go(() => true), null);
  assert.strictEqual(go(undefined, c.fixtures.concat([{ size: [1, 1, 0.01], p: add(from, [0, 0, 0.05]), q: [0, 0, 0, 1] }])), null, 'a roof');
});
t('small as it is on the stand it passes through the tunnels\' arches', () => {
  const { CAROUSEL, carouselPose } = require('./carousel.js'), { WAY } = CAROUSEL, m = WAY.mouth, e = [WAY.bend[0] - m[0], WAY.bend[1] - m[1]], l = Math.hypot(...e), out = e.map((v) => v / l), h = Ru.HELD.ramp;
  for (let s = 0; s <= 1.5; s += 0.02) { const a = carouselPose(1, 1 - s, 5); for (const X of [-1, 1]) for (const Y of [-1, 1]) for (const Z of [0, 1]) { const w = Q.rotate(a.q, [(X * h[0]) / 2, (Y * h[1]) / 2, Z * h[2]].map((v) => v * a.size)).map((v, i) => v + a.p[i]), along = (w[0] - m[0]) * out[0] + (w[1] - m[1]) * out[1], side = (w[0] - m[0]) * -out[1] + (w[1] - m[1]) * out[0], up = w[2] - m[2];
    if (along < WAY.arch && along > -WAY.dark) assert.ok(up < WAY.high ? Math.abs(side) < WAY.open : Math.hypot(side, up - WAY.high) < WAY.open, `at ${s.toFixed(2)}: ${side} ${up}`); if (a.hidden) assert.ok(along < -WAY.dark + 0.004, `at ${s.toFixed(2)} hidden but in sight: ${along}`); } }
});
// the model (models/ramp.glb) against what the host moves and hits
const model = require('./models/glb.js')(require('node:path').join(__dirname, 'models', 'ramp.glb')), span = (n) => { const { p } = model.part(n); return [0, 1, 2].map((a) => { let lo = 9, hi = -9; for (let i = a; i < p.length; i += 3) { lo = Math.min(lo, p[i]); hi = Math.max(hi, p[i]); } return [lo, hi]; }); };
test('the model: the slab is as big as the host\'s and lies on the road from wall to wall, the knuckles stand under its edge; under 700 triangles in all', () => {
  const s = span('slab'), f = span('fist'), lip = RAMP.FOOT + RAMP.LEN * Math.cos(RAMP.REST); assert.ok(Math.abs(s[0][0]) < 0.003 && Math.abs(s[0][1] - RAMP.LEN) < 0.003 && Math.abs(s[1][1] - s[1][0] - RAMP.WIDE) < 0.004 && s[2][1] < 0.002 && s[2][0] > -RAMP.THICK - 0.002, `${s}`);
  assert.ok(f[0][1] < -RAMP.FOOT + 0.0005 && f[0][0] < lip && f[0][1] > lip && f[1][0] > -0.039 && f[1][1] < 0.039 && f[2][1] < RAMP.LEN * Math.sin(RAMP.REST), `${f}`); assert.ok(Math.abs(f[2][1] - RAMP.FIST[2]) < 0.003 && Math.abs(f[0][1] - RAMP.FIST[1]) < 0.004, `the still box fits them: ${f}`);
  assert.ok((model.part('slab').i.length + model.part('fist').i.length) / 3 < 700);
  for (const n of [1, 2, 3, 4]) { const w = span(`slab_${n}`); assert.ok([0, 1, 2].every((a) => w[a][0] > s[a][0] - 0.002 && w[a][1] < s[a][1] + 0.002), `slab_${n}: no bigger than whole, ${w}`); assert.ok((model.part(`slab_${n}`).i.length + model.part('fist').i.length) / 3 < 900); }
});
