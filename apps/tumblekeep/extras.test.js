// The moss bed and the swinging trunk (trunk.js, rules.js, referee.js) on Jolt: bought, set across the road, what they do to a boulder and how they wear out.
const { test } = require('node:test'), assert = require('node:assert'), M = require('../../engine/client/index.js'), Q = M.physics.quat;
const { t, drop, run, until, hand, started, rollAt, whereOn, steer, throwAt } = require('./traps/testkit.js');
const K = require('./course.js'), Ru = require('./rules.js'), N = require('./net.js'), Tr = require('./trunk.js'), { TRAY } = require('./referee.js');
const add = (a, b) => a.map((v, i) => v + b[i]), of = (ref, kind) => ref.pack().items.filter((x) => x.kind === N.KIND[kind]), blockOf = (ref, kind) => ref.blocks.find((b) => b.kind === kind);
const TABLE = { cx: 0, cy: 0, hx: 0.7, hy: 0.35, ang: 0, z: 0.74 };
// a straight place on lane j's road where `kind` may go -> { p, at }
function place(ref, kind, j = 0, from = 0.13) { const l = ref.course.lanes[j]; for (let d = from * l.length; d < l.length; d += 0.004) { const p = K.along(l.main, l.cumMain, d), r = Ru.placeBlock(ref.course, 1 - j, kind, add(p, [0, 0, 0.02]), 0, null, [], [], [], ref.rules.s.traps, ref.scenery); if (r.ok) return { p: r.p, at: whereOn(ref, j, { p: r.p }) }; } throw new Error(`no place for a ${kind}`); }
// brings `kind` round to side 1's stand -> where a hand takes it
const stand = (ref, kind) => { ref.rules.choose(1, Ru.ROW.indexOf(kind)); return add(ref.course.trays[1].trap, [0, 0, TRAY.H]); };
// slot 1 takes one off side 1's stand and sets it on lane 0
const set = (ref, kind, x) => { ref.rules.s.gold[1] = 100; const tray = stand(ref, kind); run(ref, 1, (s) => [hand('p1-right', 1, s < 0.1 ? tray : s < 0.25 ? add(tray, [0, 0, 0.35]) : s < 0.5 ? add(x.p, [0, 0, 0.35]) : add(x.p, [0, 0, 0.05]), s < 0.9)]); };
const speed = (b) => Math.hypot(b.v[0], b.v[1]);

test('a moss bed and a trunk go only across a straight piece of road, square to it and in its middle, on every map; there is room for them on each', () => {
  for (const m of K.MAPS) {
    const c = K.fitCourse(TABLE, m.id), l = c.lanes[0]; const n = { moss: 0, trunk: 0 };
    for (let d = 0.1; d < l.length - 0.1; d += 0.02) for (const kind of ['moss', 'trunk']) {
      const p = K.along(l.main, l.cumMain, d), r = Ru.placeBlock(c, 1, kind, [p[0] + 0.01, p[1], p[2] + 0.02], 0.4, null); if (!r.ok) { assert.ok(['stretch', 'space', 'zone', 'dew', 'lane', 'climb', 'belly'].includes(r.why), r.why); continue; }
      const at = [0, 1].map((j) => K.locate(c, j, r.p)).sort((a, b) => a.d - b.d)[0]; n[kind]++;      // (where the roads cross it may lie on the other one)
      assert.ok(at.d < 1e-3 && r.turn === 0, `${m.id}: in the middle`); const x = Q.rotate(r.q, [1, 0, 0]); assert.ok(x[0] * at.dir[0] + x[1] * at.dir[1] > 0.95, `${m.id} ${kind}: square to the road, ${x[0] * at.dir[0] + x[1] * at.dir[1]} at ${d.toFixed(2)}, slope ${at.grade.toFixed(2)}`);
    }
    assert.ok(n.moss >= 3 && n.trunk >= 3, `${m.id}: ${JSON.stringify(n)}`);
  }
});
test('the trunk swings from wall to wall by itself, slowly, and comes back to its full swing after it was stopped', () => {
  const s = { a: 0, w: 0 }; let most = 0, turns = 0, was = 1; for (let i = 0; i < 60 * 20; i++) { Tr.swing(s, 1 / 60); if (i > 600) { most = Math.max(most, Math.abs(s.a)); if (Math.sign(s.w) !== was) { turns++; was = Math.sign(s.w); } } }
  assert.ok(Math.abs(most - Tr.TRUNK.SWING) < 0.04, `swings ${most}`); assert.ok(Math.abs(turns - (2 * 10) / Tr.TRUNK.TURN) <= 2, `${turns} turns`);
  const edge = Tr.TRUNK.ROPE * Math.sin(most) + Tr.TRUNK.R; assert.ok(edge < K.C.LANE_W / 2 && K.C.LANE_W / 2 - edge < 0.005, `it comes ${edge} from the middle`);
  s.w = 0; s.a = 0; let hits = 0; for (let i = 0; i < 300; i++) Tr.swing(s, 1 / 60, (a) => { if (a > 0.2) { hits++; return false; } return true; }); assert.ok(hits && s.a <= 0.2);
});
for (const kind of ['moss', 'trunk']) t(`a ${kind} costs its gold, is carried small, shows where it would go, and lies across the road when it is let go; let go in the air it is back on its stand and paid back`, () => {
  const ref = started('s'), x = place(ref, kind), seen = new Set(); set(ref, kind, x); const b = blockOf(ref, kind); assert.ok(b && !b.body, `not there: ${ref.rules.s.say}`); assert.ok(Math.hypot(b.p[0] - x.p[0], b.p[1] - x.p[1]) < 0.01);
  assert.ok(ref.rules.s.gold[1] < 100 - Ru.T.COST[kind] + 1 && ref.rules.s.gold[1] >= 100 - Ru.T.COST[kind]); assert.strictEqual(of(ref, kind).length, 1); assert.strictEqual(of(ref, 'swing').length, kind === 'trunk' ? 1 : 0);
  if (kind === 'trunk') { assert.strictEqual(of(ref, 'swing')[0].i, N.swingOf(b.id)); const a = of(ref, 'swing')[0].p[0]; run(ref, 0.4); assert.ok(Math.abs(of(ref, 'swing')[0].p[0] - a) > 0.05, 'it swings'); }
  const y = place(ref, kind, 1), tray = stand(ref, kind); ref.rules.s.gold[1] = 100; run(ref, 0.8, (s) => { for (const it of ref.pack().items) if (it.kind === N.KIND.mark) seen.add(it.val); return [hand('p1-right', 1, s < 0.1 ? tray : s < 0.25 ? add(tray, [0, 0, 0.35]) : s < 0.5 ? add(y.p, [0, 0, 0.35]) : add(y.p, [0, 0, 0.05]), true)]; }); assert.ok(seen.has(kind === 'moss' ? 8 : 9), 'an outline');
  const g = ref.rules.s.gold[1]; run(ref, 0.8, (s) => [hand('p1-right', 1, add(tray, [0, 0, 0.3]), s < 0.6)]); assert.ok(ref.rules.s.gold[1] >= g + Ru.T.COST[kind], 'paid back'); assert.strictEqual(ref.blocks.length, 1);
});
t('a moss bed brakes a boulder, less each time, and is gone after three; it does it no harm and stops none', () => {
  const ref = started('s'), x = place(ref, 'moss'); set(ref, 'moss', x); const left = [];
  for (let i = 0; i < 3; i++) {
    const b = rollAt(ref, 0, 0, x, 0.055, 0.35); ref.before[0] = null; const hp = ref.rules.s.boulders[0].hp; assert.ok(until(ref, 3, () => whereOn(ref, 0, b) > x.at + 0.044), `pass ${i}: it stopped`); left.push(speed(b) / 0.35);
    assert.strictEqual(ref.rules.s.boulders[0].hp, hp); run(ref, 0.05); assert.strictEqual(of(ref, 'moss').length, i < 2 ? 1 : 0, `after pass ${i + 1}`);
  }
  assert.ok(left[0] < 0.7 && left[0] > 0.35, `kept ${left[0]}`); assert.ok(left[1] > left[0] && left[2] > left[1], left.join(' '));
  assert.ok(ref.rules.s.bursts.some((e) => e.kind === 'moss'));
});
t('the trunk throws a boulder that runs into it at the wall: speed and health lost; one that comes while it is at the other wall gets past; the boulder stays on the course', () => {
  let hit = 0, past = 0; const ref = started('s'), x = place(ref, 'trunk'); set(ref, 'trunk', x); const b0 = blockOf(ref, 'trunk');
  for (let i = 0; i < 12; i++) {
    b0.hp = 100; ref.rules.s.boulders[0].hp = 100; run(ref, 0.16 * i); const off = i % 2 ? 0.02 : 0, b = rollAt(ref, 0, 0, x, 0.09, 0.4, off); assert.ok(until(ref, 6, () => !ref.rolling(0) || whereOn(ref, 0, b) > x.at + 0.06), `run ${i}: stuck at the trunk`); assert.ok(ref.rolling(0), `run ${i}: lost`);
    const at = K.onRoad(ref.course, 0, b.p); assert.ok(at.d < K.C.LANE_W / 2 && Math.abs(b.p[2] - at.z - 0.015) < 0.02, `run ${i}: on the road`);
    if (b0.hp < 100) { hit++; assert.ok(ref.rules.s.boulders[0].hp < 100, `run ${i}: a crash hurts`); } else past++;
  }
  assert.ok(hit >= 3 && past >= 2, `${hit} crashes, ${past} got past`);
});
t('a trunk stands some crashes and leaves ruins on which nothing is set again; its posts are solid', () => {
  const ref = started('s'), x = place(ref, 'trunk'); set(ref, 'trunk', x); let n = 0; assert.strictEqual(ref.world.fixtures.filter((f) => f.kind === 'post' && Math.hypot(f.p[0] - x.p[0], f.p[1] - x.p[1]) < 0.06).length, 3);
  while (blockOf(ref, 'trunk') && n < 30) { n++; ref.rules.s.boulders[0].hp = 100; const b = rollAt(ref, 0, 0, x, 0.06, 0.6); until(ref, 5, () => !ref.rolling(0) || whereOn(ref, 0, b) > x.at + 0.06 || !blockOf(ref, 'trunk')); }
  assert.ok(n >= 2 && n < 20, `${n} boulders`); assert.strictEqual(ref.ruins.length, 1); assert.strictEqual(of(ref, 'ruin')[0].val, 3); assert.strictEqual(of(ref, 'swing').length, 0); run(ref, 0.1); assert.ok(!ref.world.bodies.some((b) => b.kinematic));
  assert.strictEqual(Ru.placeBlock(ref.course, 1, 'moss', add(x.p, [0, 0, 0.02]), 0, null, [], ref.ruins).why, 'ruins');
});
t('five thrown loose blocks bring a trunk down, whoever throws them: each one shows at once; worn it hangs crooked, off the floor and the walls; then it is gone, without ruins, and its place is free', () => {
  const ref = started('s'), x = place(ref, 'trunk'); set(ref, 'trunk', x); const b = blockOf(ref, 'trunk'), sent = () => of(ref, 'trunk')[0].val, seen = [sent()]; ref.rules.s.gold = [500, 500]; assert.strictEqual(Tr.TRUNK.HITS, 5);
  ref.take({ id: 'q', at: add(b.p, [0, 0, 0.082]), kind: 'pinch' }, [], 'loose', 1); ref.holds.clear(); run(ref, 1); assert.strictEqual(b.hp, 100, 'one laid on its beam does nothing'); ref.drop(blockOf(ref, 'loose'));
  for (let i = 1; i < 5; i++) { throwAt(ref, b, 1.5, i % 2, 0.05); assert.strictEqual(Math.round(b.hp), 100 - i * 20, `hit ${i}`); seen.push(sent()); } assert.ok(seen.every((v, i) => !i || v < seen[i - 1] - 15), `${seen}`);
  for (let a = -Tr.TRUNK.SWING; a <= Tr.TRUNK.SWING; a += 0.05) { const l = Tr.logAt({ p: [0, 0, 0], q: [0, 0, 0, 1], hp: 20 }, a); for (const e of [-1, 1]) { const q = Q.rotate(l.q, [e * l.size[0] / 2, 0, 0]).map((v, i) => v + l.p[i]); assert.ok(q[2] > Tr.TRUNK.R && Math.abs(q[1]) < K.C.LANE_W / 2 - Tr.TRUNK.R + 0.0005, `${a}: ${q}`); } }
  throwAt(ref, b, 1.5, 0, 0.05); assert.ok(!blockOf(ref, 'trunk') && !ref.ruins.length); assert.strictEqual(of(ref, 'trunk').length + of(ref, 'swing').length + ref.world.bodies.filter((q) => q.kinematic).length, 0); assert.ok(ref.rules.s.bursts.some((e) => e.kind === 'collapse')); set(ref, 'trunk', x); assert.ok(blockOf(ref, 'trunk'), 'another may stand there');
});
t('a boulder that lies at the wall is not crushed by the trunk, nor thrown off the road, however long', () => {
  const ref = started('s'), x = place(ref, 'trunk'); set(ref, 'trunk', x); rollAt(ref, 0, 0, x, 0, 0, 0.024);
  for (let i = 0; i < 60 * 8 && ref.rolling(0); i++) { run(ref, 1 / 60); const b = ref.rolling(0); if (!b || whereOn(ref, 0, b) > x.at + 0.08) break; const at = K.onRoad(ref.course, 0, b.p); assert.ok(at.d < K.C.LANE_W / 2 - 0.005 && b.p[2] - at.z < 0.03 && speed(b) < 1, `${i}: ${at.d} ${b.p[2] - at.z} ${speed(b)}`); }
  assert.ok(ref.rolling(0));
});
t('a boulder split in three tears a moss bed once; a match that starts anew has neither left', () => {
  const ref = started('s'), x = place(ref, 'moss'); set(ref, 'moss', x); rollAt(ref, 0, 0, x, 0.09, 0.3); assert.ok(ref.split(0, () => true)); assert.ok(until(ref, 4, () => ref.rollers().every((b) => whereOn(ref, 0, b) > x.at + 0.05)));
  assert.ok(Math.abs(blockOf(ref, 'moss').hp - 200 / 3) < 1, `${blockOf(ref, 'moss').hp}`); set(ref, 'trunk', place(ref, 'trunk', 0, 0.35)); assert.ok(ref.command('again')); run(ref, 0.1); assert.strictEqual(ref.blocks.length, 0); assert.ok(!ref.world.bodies.some((b) => b.kinematic));
});
// the model (models/extras.glb) against what the host moves and hits
const model = require('./models/glb.js')(require('node:path').join(__dirname, 'models', 'extras.glb')), { TRUNK } = Tr;
const span = (n) => { const { p } = model.part(n); return [0, 1, 2].map((a) => { let lo = 9, hi = -9; for (let i = a; i < p.length; i += 3) { lo = Math.min(lo, p[i]); hi = Math.max(hi, p[i]); } return [lo, hi]; }); };
t('the model: the bed is as wide as the road and lies on it, the stones stand clear of the road, the trunk hangs just over it', () => {
  for (const n of ['moss', 'moss_2', 'moss_1']) { const s = span(n); [0, 1].forEach((a) => assert.ok(Math.abs(s[a][1] - s[a][0] - Ru.BLOCK.moss[a]) < 0.007, `${n}, axis ${a}: ${s[a]}`)); assert.ok(s[2][0] > -0.002 && s[2][1] < 0.011, `${n}: ${s[2]}`); }
  const f = span('frame'), g = span('trunk'), r = span('ruin'); assert.ok(f[1][1] <= TRUNK.WIDE + 0.003 && f[2][1] <= TRUNK.HIGH + 0.003, `${f}`);
  assert.ok(Math.abs(g[0][1] - g[0][0] - TRUNK.LEN) < 0.005, `its length ${g[0]}`); assert.ok(TRUNK.TOP + g[2][0] > 0.001 && TRUNK.TOP + g[2][0] < 0.006, `its bottom ${TRUNK.TOP + g[2][0]}`); assert.ok(r[2][1] < TRUNK.HIGH);
});
t('the model: light enough for a headset', () => { for (const [n, most] of [['moss', 900], ['moss_2', 800], ['moss_1', 640], ['moss_roll', 320], ['frame', 440], ['trunk', 520], ['trunk_worn', 560], ['base', 150], ['ruin', 380]]) assert.ok(model.part(n).i.length / 3 <= most, `${n}: ${model.part(n).i.length / 3}`); });
