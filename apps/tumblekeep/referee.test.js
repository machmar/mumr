// The referee (referee.js) on Jolt with pretend hands and a pretend clock: maps, boulders, sticks, blocks, gold, numb hands, winning.
const { test, before } = require('node:test');
const assert = require('node:assert');
const M = require('../../engine/client/index.js');
const jolt = require('../../engine/client/physics-jolt.js');
const K = require('./course.js');
const Ru = require('./rules.js');
const N = require('./net.js'), Q = M.physics.quat;
const { Referee, STICK, FLICK, TRAY, flickOf } = require('./referee.js');
let ok = true;
before(async () => { try { await jolt.load(); } catch (e) { ok = false; } });
let made = [];
const t = (name, fn) => test(name, (c) => { if (!ok) return c.skip('jolt-physics is not installed'); try { return fn(); } finally { made.forEach((x) => x.destroy()); made = []; } });

const TABLE = { cx: 0, cy: 0, hx: 0.7, hy: 0.35, ang: 0, z: 0.74 };
const tableRoom = (dx = 0) => ({ planes: [M.room.tablePlane(Object.assign({}, TABLE, { cx: dx }))] });
function referee(roomData = tableRoom()) {
  const box = { r: roomData };
  const session = { peers: new Map([[0, {}], [1, {}]]), doc: {}, emit(e) { if (e.k === 'tkstate') this.doc.tumble = e.s; } };
  const ref = new Referee({ Engine: M.physics.JoltWorld, session, room: { local: () => box.r }, life: () => {} });
  made.push(ref);
  ref.setRoom = (r) => { box.r = r; };
  return ref;
}
const hand = (id, slot, at, pinch) => ({ id, slot, pinch, points: [{ name: 'thumb', x: at[0] - 0.004, y: at[1], z: at[2] }, { name: 'index', x: at[0] + 0.004, y: at[1], z: at[2] }, { name: 'palm', x: at[0], y: at[1], z: at[2] + 0.05 }] });
const add = (a, b) => a.map((v, i) => v + b[i]);
function run(ref, secs, hands = () => []) { for (let i = 0; i < Math.round(secs * 60); i++) { ref.clock = (ref.clock || 0) + 1 / 60; ref.step(1 / 60, ref.clock * 1000, hands(i / 60)); } }
const standing = (c) => [hand('p0-left', 0, K.toCommon(c, [-c.table.hx - 0.3, 0, 0.3]), false), hand('p1-left', 1, K.toCommon(c, [c.table.hx + 0.3, 0, 0.3]), false)];
function started(map = 's', roomData, height = 1) {
  const ref = referee(roomData);
  run(ref, 0.1);
  assert.ok(ref.command('map', { id: map })); while (ref.rules.s.set.height !== height) assert.ok(ref.command('set', { id: 'height' }));
  const tab = M.room.tables(ref.realRoom(), K.MIN_TABLE).find((x) => x.ok);
  ref.command('page', { id: 'tables' }); assert.ok(ref.command('table', { id: tab.id }));
  run(ref, 0.1, () => standing(ref.course));
  assert.ok(ref.command('start'));
  assert.deepStrictEqual(ref.rules.s.sides, { 0: 0, 1: 1 });
  return ref;
}
const knob = (ref, k) => add(ref.course.sticks[k], [0, 0, STICK.H]);
const fwd = (ref, k) => { const a = ref.course.table.ang + (k ? Math.PI : 0); return [Math.cos(a), Math.sin(a)]; };
// slot k pinches side k's stick and holds it pushed `dir` ([forward, right] in m) for `secs`, then lets go
const pushStick = (ref, k, dir, secs) => { const f = fwd(ref, k), r = [f[1], -f[0]], off = [f[0] * dir[0] + r[0] * dir[1], f[1] * dir[0] + r[1] * dir[1], 0];
  run(ref, secs, (s) => [hand(`p${k}-right`, k, s < 0.05 ? knob(ref, k) : add(knob(ref, k), off), s < secs - 0.05)]); };
const build = (ref, ...ks) => { for (const k of ks) ref.rules.s.boulders[k].since = -1e3; run(ref, 0.05); };       // (its 40 s are over)
// slot k pinches the small finger on side j's shelf, pulls it back by `pull` (1: 12 cm, a strong ordinary flick) and lets go there, or first puts it back
const pullFinger = (ref, k, pull = 0.5, j = k, back = false) => { const f = fwd(ref, j), tip = ref.fingertip(j), d = pull * FLICK.EASY, at = (u) => add(tip, [-f[0] * u, -f[1] * u, 0]);
  run(ref, 0.4, (s) => [hand(`p${k}-left`, k, s < 0.05 ? tip : s < 0.2 || !back ? at(d) : tip, s < 0.35)]); };
const launch = (ref, k, pull = 0.5) => { if (ref.rules.s.boulders[k].state !== 'ready') build(ref, k); pullFinger(ref, k, pull); assert.strictEqual(ref.rules.s.boulders[k].state, 'rolling'); };
// a player who steers: pushes side k's stick towards the lane a little ahead of the boulder, and on into the ear
function steer(ref, k, secs, done) {
  for (let i = 0; i < secs * 60 && !done(); i++) {
    const b = ref.boulderBody(k), c = ref.course;
    if (b) {
      const at = K.locate(c, k, b.p), l = c.lanes[k], tr = c.tracks[1 - k];
      const q = ref.rules.fallen(1 - k) && at.s > 0.97 ? K.along(tr.P, tr.cum, tr.length - K.onTrack(c, 1 - k, b.p).left + 0.04) : K.along(at.side ? l.side : l.main, at.side ? l.cumSide : l.cumMain, at.at + 0.08);
      const d = [q[0] - b.p[0], q[1] - b.p[1]], n = Math.hypot(...d) || 1, ax = ref.stickAxes(k);
      ref.sticks[k].tilt = [(d[0] * ax.f[0] + d[1] * ax.f[1]) / n, (d[0] * ax.r[0] + d[1] * ax.r[1]) / n];
    }
    run(ref, 1 / 60);
  }
  return done();
}
const until = (ref, secs, cond, hands) => { for (let i = 0; i < secs * 10 && !cond(); i++) run(ref, 0.1, hands); return cond(); };
const onLane = (c, k, s, dz = 0.03) => { const l = c.lanes[k], p = K.along(l.main, l.cumMain, l.length * s); return [p[0], p[1], p[2] + dz]; };
// from a tray through the air (over the barrier by the side's own gate) to where it is let go
const carry = (ref, slot, tray, to, secs = 0.9) => run(ref, secs, (s) => [hand(`p${slot}-right`, slot, s < 0.1 ? add(tray, [0, 0, TRAY.H]) : s < 0.25 ? add(tray, [0, 0, 0.35]) : s < 0.45 ? [to[0], to[1], Math.max(to[2], ref.course.table.z + 0.35)] : to, s < secs - 0.1)]);

for (const map of K.MAPS.map((m) => m.id)) {
  t(`${map}: a launched boulder rolls the whole lane, hits the gate and damages it`, () => {
    const ref = started(map);
    launch(ref, 0);
    assert.ok(steer(ref, 0, 60, () => ref.breaks.length > 0), `${map}: nothing happened`);
    assert.deepStrictEqual(ref.breaks.map((b) => b.why), ['gate'], `${map}: ${JSON.stringify(ref.breaks)}`);
    assert.ok(ref.rules.s.gates[1] <= Ru.T.GATE_HP - 5, `${map}: the gate took only ${Ru.T.GATE_HP - ref.rules.s.gates[1]}`);   // (not a boulder worn away by the gate it hits)
    assert.strictEqual(ref.rules.s.hits[0], 1);
  });
}
t('the stick steers: held to the right, the boulder moves across its lane', () => {
  const ref = started('s');
  launch(ref, 0);
  pushStick(ref, 0, [0, 0.05], 1.2);
  const b = ref.boulderBody(0), at = K.locate(ref.course, 0, b.p);
  assert.ok(at.sd < -0.005, `across: ${at.sd}`);
});
t('a fixed block costs gold, stands on the lane coming at you, and wears down under boulder hits', () => {
  const ref = started('s'), c = ref.course, g0 = ref.rules.s.gold[1];
  carry(ref, 1, c.trays[1].fixed, onLane(c, 0, 0.35));
  assert.strictEqual(ref.blocks.filter((b) => b.kind === 'fixed').length, 1, ref.rules.s.say);
  assert.ok(ref.rules.s.gold[1] < g0 - Ru.T.COST.fixed + 1);
  const blk = ref.blocks[0];
  for (let i = 0; i < 6 && ref.blocks.includes(blk); i++) { launch(ref, 0); until(ref, 40, () => ref.rules.s.boulders[0].state !== 'rolling'); }
  assert.ok(!ref.blocks.includes(blk) || blk.hp < Ru.T.BLOCK_HP, `hp ${blk.hp}`);
});
t('without the gold there is no block', () => {
  const ref = started('s'), c = ref.course;
  ref.rules.s.gold[1] = 3;
  carry(ref, 1, c.trays[1].loose, onLane(c, 0, 0.4));
  assert.strictEqual(ref.blocks.length, 0); assert.match(ref.rules.s.say, /gold/);
  assert.strictEqual(ref.pack().items.filter((x) => x.kind === 2 || x.kind === 3).length, 0, 'nothing left in the air');
});
t('a loose block that falls off the table is gone', () => {
  const ref = started('s'), c = ref.course, tray = add(c.trays[1].loose, [0, 0, TRAY.H]);
  run(ref, 0.3, (s) => [hand('p1-right', 1, s < 0.1 ? tray : add(tray, [0, 0, 0.06]), true)]);
  run(ref, 0.1);
  const blk = ref.blocks.find((b) => b.kind === 'loose');
  assert.ok(blk && blk.body, 'it rests on the shelf');
  blk.body.p = K.toCommon(c, [0, -c.table.hy + 0.02, 0.02]); blk.body.v = [0, -1, 0]; ref.world.wake(blk.body);
  run(ref, 1.5);
  assert.ok(!ref.blocks.includes(blk), 'off the table: gone');
});
t('a hand on the other side\'s boulder goes numb and cannot take from a tray', () => {
  const ref = started('s'), c = ref.course;
  launch(ref, 0);
  const b = ref.boulderBody(0);
  run(ref, 0.3, () => [hand('p1-right', 1, add(b.p, [0, 0, -0.03]), false)]);                   // (its palm is 5 cm over its fingertips)
  assert.ok(ref.rules.isNumb('p1-right', ref.t));
  carry(ref, 1, c.trays[1].fixed, onLane(c, 0, 0.4));
  assert.strictEqual(ref.blocks.length, 0);
});
t('the gate falls, the boulder that broke it waits behind it as long as it likes, and the match is won in the ear', () => {
  const ref = started('s');
  ref.rules.s.gates[1] = 1;
  launch(ref, 0);
  assert.ok(steer(ref, 0, 60, () => ref.rules.fallen(1)));
  assert.strictEqual(ref.rules.s.phase, 'match'); assert.strictEqual(ref.rules.s.boulders[0].state, 'rolling', 'it rolls on');
  run(ref, 1 / 60); assert.ok(!ref.world.fixtures.some((f) => f.kind === 'gate' && f.side === 1) && ref.world.fixtures.some((f) => f.kind === 'gate' && f.side === 0), 'only that gate is gone');
  const tr = ref.course.tracks[1], b = ref.boulderBody(0), p = K.along(tr.P, tr.cum, 0.05);
  for (let i = 0; i < 20 * 60; i++) { b.p = [p[0], p[1], p[2] + 0.016]; b.v = [0, 0, 0]; run(ref, 1 / 60); }
  assert.strictEqual(ref.rules.s.boulders[0].state, 'rolling', 'it waited 20 s');
  assert.ok(steer(ref, 0, 30, () => ref.rules.s.phase === 'over')); assert.strictEqual(ref.rules.s.winner, 0); assert.deepStrictEqual(ref.breaks.map((x) => x.why), ['ear']);
});
t('two pinches on one stick: the first keeps it; a grab off centre does not move it', () => {
  const ref = started('s'), k0 = knob(ref, 0), f = fwd(ref, 0), at = add(k0, [f[0] * 0.03, f[1] * 0.03, 0]);
  run(ref, 0.5, (s) => [hand('p0-right', 0, at, true), hand('p1-right', 1, add(k0, [0.002, 0, 0]), s >= 0.1)]);
  assert.strictEqual(ref.sticks[0].hand, 'p0-right');
  assert.ok(Math.abs(ref.sticks[0].tilt[0]) < 0.05, `tilt ${ref.sticks[0].tilt}`);
});
t('the room changes under the picked table: the nearest is kept; gone: back to Setup', () => {
  const ref = started('s');
  ref.setRoom(tableRoom(0.02)); run(ref, 0.1);
  assert.strictEqual(ref.rules.s.phase, 'match');
  ref.setRoom(tableRoom(0.15)); run(ref, 0.1);
  assert.ok(Math.abs(ref.rules.s.table.cx - 0.15) < 0.01);
  ref.setRoom({ planes: [] }); run(ref, 0.1);
  assert.strictEqual(ref.rules.s.phase, 'setup'); assert.match(ref.rules.s.say, /gone/);
});
t('a virtual table: made where asked, moved by a drag, and Virtual table again moves it there', () => {
  const ref = referee({ planes: [] });
  run(ref, 0.1); ref.command('page', { id: 'tables' });
  assert.ok(ref.command('virtual', { cx: 2, cy: 0, ang: 0 }));
  assert.ok(ref.course && ref.rules.s.table.virtual);
  assert.ok(ref.command('move', { cx: 2.2, cy: 0.1, ang: 0.3 }));
  assert.ok(Math.abs(ref.course.table.cx - 2.2) < 1e-9);
  assert.ok(ref.command('virtual', { cx: -1, cy: 0, ang: 0 }));
  assert.ok(Math.abs(ref.course.table.cx + 1) < 1e-9);
  run(ref, 0.1);
  assert.ok(Math.abs(M.room.support(ref.roomFor(), -1, 0, 2) - 0.74) < 1e-6);
});
t('a fast boulder that hits the gate does the damage its speed says, however it bounces off the gate', () => {
  for (const map of ['fork', 's']) {
    const ref = started(map), c = ref.course, l = c.lanes[0];
    launch(ref, 0);
    const b = ref.boulderBody(0), at = l.length - 0.06, p = K.along(l.main, l.cumMain, at), q = K.along(l.main, l.cumMain, at + 0.01);
    const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], n = Math.hypot(...d);
    b.p = [p[0], p[1], p[2] + 0.016]; b.v = d.map((x) => (x / n) * 1.2 * ref.full(0)); b.w = [0, 0, 0]; ref.world.wake(b);
    until(ref, 3, () => ref.breaks.length > 0);
    const dmg = Ru.T.GATE_HP - ref.rules.s.gates[1];
    assert.deepStrictEqual(ref.breaks.map((x) => x.why), ['gate'], map);
    assert.ok(dmg >= 22, `${map}: ${dmg.toFixed(1)} damage at full speed`);
  }
});

// ---- the review's findings (Milestone 2)
t('after a win, the other boulder still rolling does not come back again and again (review #1)', () => {
  const ref = started('s');
  launch(ref, 1);
  ref.rules.s.phase = 'over'; ref.rules.s.winner = 0; ref.rules._touch();
  run(ref, 12);
  assert.ok(ref.breaks.filter((b) => b.k === 1).length <= 1, JSON.stringify(ref.breaks));
  assert.strictEqual(ref.boulderBody(1), null);
});
t('two boulders meeting head-on on the fork\'s plaza: neither is called lost while it is still on the plaza (review #3)', () => {
  const ref = started('fork'), c = ref.course;
  build(ref, 0, 1);
  launch(ref, 0); launch(ref, 1);
  for (const k of [0, 1]) {
    const l = c.lanes[k], pz = c.plazas[0], at = K.locate(c, k, pz.p).at - 0.12, p = K.along(l.main, l.cumMain, at), q = K.along(l.main, l.cumMain, at + 0.01), b = ref.boulderBody(k);
    const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], n = Math.hypot(...d);
    b.p = [p[0], p[1], p[2] + 0.016]; b.v = d.map((x) => (x / n) * 0.5 * ref.full(k)); b.w = [0, 0, 0]; ref.world.wake(b);
  }
  until(ref, 40, () => ref.breaks.length >= 2);
  const pz = c.plazas[0];
  for (const b of ref.breaks) if (b.why === 'lost') assert.ok(Math.hypot(b.p[0] - pz.p[0], b.p[1] - pz.p[1]) > Math.min(...pz.size) / 2, `lost on the plaza: ${JSON.stringify(b)}`);
});
t('a hand that is overgrown while it carries a block drops it; a fixed one that then comes down badly gives its gold back, as any other', () => {
  const ref = started('s'), c = ref.course;
  launch(ref, 0);
  const tray = add(c.trays[1].fixed, [0, 0, TRAY.H]), gold = ref.rules.s.gold[1];
  run(ref, 0.3, (s) => [hand('p1-right', 1, s < 0.1 ? tray : onLane(c, 0, 0.5), true)]);
  const b = ref.boulderBody(0);
  assert.strictEqual(ref.holds.size, 1); ref.rules.numb('p1-right', ref.t); void b;
  run(ref, 0.5, () => [hand('p1-right', 1, onLane(c, 0, 0.5), true)]);
  assert.strictEqual(ref.holds.size, 0); assert.strictEqual(ref.blocks.length, 0); assert.ok(ref.rules.s.gold[1] >= gold && ref.rules.s.gold[1] < gold + 2, `${ref.rules.s.gold[1]} of ${gold}`);
});
t('many changes to the blocks in one tick rebuild the static world once (review #5)', () => {
  const ref = started('crossing');
  run(ref, 0.1);
  let builds = 0; const orig = ref.world._buildRoom.bind(ref.world);
  ref.world._buildRoom = (...a) => { const r = orig(...a); if (r) builds++; return r; };
  const at = ref.course.fixtures.find((f) => f.kind === 'floor');
  for (let i = 0; i < 10; i++) { ref.blocks.push({ id: 900 + i, kind: 'fixed', side: 1, hp: 100, size: [0.016, 0.05, 0.03], p: at.p.map((v, j) => v + (j === 2 ? 0.03 + i * 0.001 : 0)), q: at.q }); ref.refreshFixtures(); }
  run(ref, 1 / 60);
  assert.strictEqual(builds, 1);
});

// ---- the first Milestone 2 headset run (2026-12-17): boulders lost at the fork's split and before its plaza, blocks worn in one hit
t('the fork with blocks on it: a knocked boulder stays on the course (no gap without rails at the split or before the plaza)', () => {
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const whys = [];
  for (let n = 0; n < 6; n++) {
    const ref = started('fork'), c = ref.course, l = c.lanes[0];
    build(ref, 0);
    for (let i = 0; i < 6; i++) {
      const s = 0.12 + rnd() * 0.75, p = K.along(l.main, l.cumMain, l.length * s), n = K.locate(c, 0, p).dir, off = (rnd() - 0.5) * 0.06;
      ref.plant(1, [p[0] - n[1] * off, p[1] + n[0] * off, p[2] + 0.03], rnd() * 6.28); run(ref, 2 / 60);
    }
    launch(ref, 0);
    steer(ref, 0, 60, () => ref.breaks.length > 0);
    whys.push(ref.breaks.length ? ref.breaks[0].why : 'none');
    made.forEach((x) => x.destroy()); made = [];
  }
  assert.ok(whys.filter((w) => w === 'lost').length <= 1, whys.join(', '));
});
t('a fixed block takes a few good hits to wear away, not one', () => {
  const ref = started('s'), c = ref.course;
  carry(ref, 1, c.trays[1].fixed, onLane(c, 0, 0.4));
  const blk = ref.blocks[0], b = (launch(ref, 0), ref.boulderBody(0)), l = c.lanes[0];
  const at = K.locate(c, 0, blk.p).at - 0.06, p = K.along(l.main, l.cumMain, at), q = K.along(l.main, l.cumMain, at + 0.01), d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], n = Math.hypot(...d);
  b.p = [p[0], p[1], p[2] + 0.016]; b.v = d.map((x) => (x / n) * 0.6 * ref.full(0)); ref.world.wake(b);
  run(ref, 0.5);
  assert.ok(ref.blocks.includes(blk) && blk.hp > 50, `after one hit at 0.6 of full speed: ${ref.blocks.includes(blk) ? blk.hp.toFixed(0) : 'gone'}`);
});

// ---- the second headset run (2026-12-17)
const pinchPath = (ref, slot, pts, secs) => run(ref, secs, (s) => { const i = Math.min(pts.length - 1, Math.floor((s / secs) * pts.length)); return [hand(`p${slot}-right`, slot, pts[i], s < secs - 0.05)]; });
t('a loose block from the tray is in the hand at once, paid for, and flies when thrown', () => {
  const ref = started('s'), c = ref.course, tray = add(c.trays[1].loose, [0, 0, TRAY.H]), g = ref.rules.s.gold[1];
  run(ref, 0.2, () => [hand('p1-right', 1, tray, true)]);
  const blk = ref.blocks.find((b) => b.kind === 'loose');
  assert.ok(blk && blk.body, 'a real block in the hand');
  assert.ok(ref.rules.s.gold[1] <= g - Ru.T.COST.loose + 0.5, 'paid at pick-up');
  assert.ok(ref.rules.s.events.some((e) => e.side === 1 && e.amount === -Ru.T.COST.loose));
  run(ref, 0.2, (s) => [hand('p1-right', 1, add(tray, [0, 0, 1.5 * s]), s < 0.17)]);          // (thrown upwards, let go while still moving)
  assert.ok(blk.body.v[2] > 0.3 || blk.body.p[2] > tray[2] + 0.08, `thrown up: v ${blk.body.v.map((v) => v.toFixed(2))}`);
});
t('a loose block on the course can be pinched and carried off, even while a boulder rolls; a frozen hand pushes nothing', () => {
  const ref = started('s'), c = ref.course, tray = add(c.trays[1].loose, [0, 0, TRAY.H]);
  run(ref, 0.2, () => [hand('p1-right', 1, tray, true)]);
  run(ref, 0.3, () => [hand('p1-right', 1, add(tray, [0, 0, 0.25]), true)]);                 // (over its own gate's barrier)
  run(ref, 0.5, () => [hand('p1-right', 1, onLane(c, 0, 0.6, 0.2), true)]);
  run(ref, 0.4, () => [hand('p1-right', 1, onLane(c, 0, 0.6, 0.02), true)]);
  run(ref, 0.5);
  const blk = ref.blocks.find((b) => b.kind === 'loose'), at = blk.body.p.slice();
  launch(ref, 0);
  run(ref, 0.3, (s) => [hand('p0-left', 0, s < 0.1 ? at : add(at, [0.05, 0.05, 0.1]), true)]);
  assert.ok(Math.hypot(blk.body.p[0] - at[0], blk.body.p[1] - at[1]) > 0.03 || blk.body.p[2] > at[2] + 0.05, 'moved by the pinch');
  run(ref, 0.6);                                                          // (put down: let go and settle)
  ref.rules.numb('p0-left', ref.t);
  const before = blk.body.p.slice();
  run(ref, 0.3, () => [hand('p0-left', 0, before, false)]);
  assert.ok(Math.hypot(blk.body.p[0] - before[0], blk.body.p[1] - before[1], blk.body.p[2] - before[2]) < 0.02, 'a frozen hand moves nothing');
});
t('the stick steers in its own fixed directions (away from its player, and to their right), whichever way the track runs', () => {
  const ref = started('spiral');
  launch(ref, 0);
  const b = ref.boulderBody(0), ax = ref.stickAxes(0), v0 = b.v.slice();
  ref.sticks[0].tilt = [0, 1]; ref.sticks[0].heldS = 2;
  ref.boulderSteps(0.1);
  const dv = [b.v[0] - v0[0], b.v[1] - v0[1]];
  assert.ok((dv[0] * ax.r[0] + dv[1] * ax.r[1]) / Math.hypot(...dv) > 0.99, `pushed to the player's right: ${dv}`);
});
t('a fixed block worn away leaves ruins: no fixed block can be placed there again', () => {
  const ref = started('s'), c = ref.course;
  carry(ref, 1, c.trays[1].fixed, onLane(c, 0, 0.4));
  const blk = ref.blocks.find((b) => b.kind === 'fixed'); blk.hp = 1;
  const b = (launch(ref, 0), ref.boulderBody(0)), l = c.lanes[0], at = K.locate(c, 0, blk.p).at - 0.05, p = K.along(l.main, l.cumMain, at);
  b.p = [p[0], p[1], p[2] + 0.016]; b.v = K.locate(c, 0, p).dir.concat([0]).map((x) => x * 0.3); ref.world.wake(b);
  until(ref, 3, () => !ref.blocks.includes(blk));
  assert.strictEqual(ref.ruins.length, 1);
  assert.ok(ref.pack().items.some((x) => x.kind === 5), 'the ruins are drawn for everybody');
  ref.breakBoulder(0, 'worn');
  carry(ref, 1, c.trays[1].fixed, add(ref.ruins[0].p, [0, 0, 0.03]));
  assert.ok(!ref.blocks.some((x) => x.kind === 'fixed'), ref.rules.s.say);
  assert.match(ref.rules.s.say, /ruin/i);
});
t('the virtual table is raised and lowered from the board; End goes back to the map choice', () => {
  const ref = referee({ planes: [] });
  run(ref, 0.1); ref.command('page', { id: 'tables' });
  ref.command('virtual', { cx: 0, cy: 0, ang: 0 });
  assert.ok(ref.command('raise', { dz: 0.05 })); run(ref, 1); assert.ok(Math.abs(ref.rules.s.table.z - 0.79) < 1e-9);
  assert.ok(ref.command('raise', { dz: -0.1 })); run(ref, 1); assert.ok(Math.abs(ref.rules.s.table.z - 0.69) < 1e-9);
  assert.ok(ref.command('start'));
  assert.ok(ref.command('end'));
  assert.strictEqual(ref.rules.s.phase, 'setup'); assert.ok(ref.rules.s.table);
  assert.ok(ref.command('map', { id: 'fork' }));
});
t('a held loose block keeps its place in the hand and turns with it (it felt not really in the hand: second headset run)', () => {
  const ref = started('s'), c = ref.course, tray = add(c.trays[1].loose, [0, 0, TRAY.H]);
  run(ref, 0.3, (s) => [hand('p1-right', 1, s < 0.1 ? tray : add(tray, [0, 0, 0.06]), true)]);
  run(ref, 0.6);                                                          // (let go over the shelf)
  const blk = ref.blocks.find((b) => b.kind === 'loose'), at = blk.body.p.slice(), grab = add(at, [0.008, 0, 0.004]);
  // a hand with its own turn (a controller-like source: q), turning a quarter turn about the vertical while lifting
  const turned = (a, p, pinch) => Object.assign(hand('p1-right', 1, p, pinch), { q: [0, 0, Math.sin(a / 2), Math.cos(a / 2)] });
  run(ref, 0.1, () => [turned(0, grab, true)]);
  const q0 = blk.body.q.slice();
  run(ref, 0.6, (s) => [turned((Math.PI / 2) * Math.min(1, s / 0.4), add(grab, [0, 0, 0.1 * Math.min(1, s / 0.4)]), true)]);
  const yaw = (q) => Math.atan2(2 * (q[3] * q[2] + q[0] * q[1]), 1 - 2 * (q[1] * q[1] + q[2] * q[2]));
  let dy = yaw(blk.body.q) - yaw(q0); while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI;
  assert.ok(Math.abs(dy - Math.PI / 2) < 0.15, `turned with the hand: ${dy.toFixed(2)} rad`);
  const hand1 = add(grab, [0, 0, 0.1]), off = [blk.body.p[0] - hand1[0], blk.body.p[1] - hand1[1], blk.body.p[2] - hand1[2]];
  assert.ok(Math.abs(Math.hypot(off[0], off[1]) - 0.008) < 0.006 && Math.abs(off[2] + 0.004) < 0.008, `kept its place in the hand: ${off.map((v) => v.toFixed(3))}`);
});
t('a carried fixed block is in the hand and turns with it; an outline on the course shows where it will snap', () => {
  const ref = started('s'), c = ref.course, tray = add(c.trays[1].fixed, [0, 0, TRAY.H]), over = onLane(c, 0, 0.4, 0.1);
  const turned = (a, p) => Object.assign(hand('p1-right', 1, p, true), { q: [0, 0, Math.sin(a / 2), Math.cos(a / 2)] });
  run(ref, 0.1, () => [turned(0, tray)]);
  const g0 = { q: ref.pack().items.find((x) => x.kind === 2 || x.kind === 3).q.slice() };
  run(ref, 0.5, (s) => [turned((Math.PI / 2) * Math.min(1, s / 0.3), s < 0.2 ? tray : over)]);
  const items = ref.pack().items, inHand = items.find((x) => x.kind === 2 || x.kind === 3), mark = items.find((x) => x.kind === 6);
  const yaw = (q) => Math.atan2(2 * (q[3] * q[2] + q[0] * q[1]), 1 - 2 * (q[1] * q[1] + q[2] * q[2]));
  let dy = yaw(inHand.q) - yaw(g0.q); while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI;
  assert.ok(Math.abs(dy - Math.PI / 2) < 0.1, `the block in the hand turned with it: ${dy.toFixed(2)}`);
  assert.ok(Math.hypot(inHand.p[0] - over[0], inHand.p[1] - over[1], inHand.p[2] - over[2]) < 0.01, 'and is where the hand is');
  assert.ok(mark && K.locate(c, 0, mark.p).d < K.C.LANE_W / 2 && Math.abs(mark.p[2] - K.locate(c, 0, mark.p).z) < 0.03, 'the outline lies on the course');
  run(ref, 0.2);
  assert.strictEqual(ref.blocks.filter((b) => b.kind === 'fixed').length, 1, 'placed where the outline was');
});

// ---- how a roll feels (2026-12-20)
t('the flick: a finger pulled back and let go starts the boulder, harder the further; put back gently, or lost from sight, nothing happens', () => {
  const ref = started('s'), state = () => ref.rules.s.boulders[0].state;
  pullFinger(ref, 0, 1); assert.strictEqual(state(), 'building', 'nothing to flick yet');
  build(ref, 0); assert.strictEqual(state(), 'ready');
  pullFinger(ref, 0, 1, 0, true); assert.strictEqual(state(), 'ready', 'put back');
  const f = fwd(ref, 0), tip = ref.fingertip(0), far = add(tip, [-f[0] * FLICK.SPAN, -f[1] * FLICK.SPAN, 0]);
  run(ref, 0.2, (s) => [hand('p0-left', 0, s < 0.05 ? tip : far, true)]);
  assert.ok(ref.pack().pulls[0] > 0.9 && ref.pack().pulls[0] <= 1, 'the big finger follows live');
  run(ref, 0.2); assert.strictEqual(state(), 'ready', 'a hand lost from sight does not flick'); assert.strictEqual(ref.pack().pulls[0], 0);
  const speed = (pull, who) => { const r = started('s'); build(r, 0); pullFinger(r, who, pull, 0); assert.strictEqual(r.rules.s.boulders[0].state, 'rolling'); return Math.hypot(...r.boulderBody(0).v); };
  const soft = speed(0.2, 0), hard = speed(1, 0), other = speed(1, 1);
  assert.ok(hard > 2.5 * soft, `${soft} and ${hard}`); assert.ok(Math.abs(other - hard) < 0.01, 'anyone can pull it');
});
t('the boulder\'s weight: the heavier, the slower it gets going, and the further it knocks a loose block', () => {
  const of = (w) => {
    const ref = started('s'); ref.rules.set('weight', w); ref.rules.resetBoulders(0); const c = ref.course; carry(ref, 1, c.trays[1].loose, onLane(c, 0, 0.14, 0.03)); run(ref, 1); ref.rules.s.boulders[0].since = -1e3;
    const b0 = ref.blocks[0].body, at0 = K.locate(c, 0, b0.p).at; launch(ref, 0, 1); const b = ref.boulderBody(0), full = ref.full(0); run(ref, 0.05); const v0 = Math.hypot(...b.v) / full;
    until(ref, 3, () => K.locate(c, 0, b.p).at > at0 - 0.02); run(ref, 0.25); return { mass: b.mass, full, kept: Math.hypot(...b.v) / full / v0 };
  };
  const a = of(7), b = of(14), c = of(22);
  assert.ok(a.full > b.full && b.full > c.full && b.full > 0.38 && b.full < 0.5, `${b.full} m/s`);
  assert.ok(c.kept > b.kept && b.kept > a.kept, `after a loose block it keeps ${[a, b, c].map((x) => x.kept.toFixed(2)).join(', ')} of its speed`);
});
t('a fixed block breaks from being hit, not from being leaned on: a hard hit takes more than a soft one', () => {
  const hit = (u) => {
    const ref = started('s'), c = ref.course, l = c.lanes[0], p = onLane(c, 0, 0.4), d = K.locate(c, 0, p).dir;
    assert.ok(ref.plant(1, p, Math.atan2(d[1], d[0])));
    launch(ref, 0); const blk = ref.blocks[0], b = ref.boulderBody(0), at = K.locate(c, 0, blk.p).at - 0.05, q = K.along(l.main, l.cumMain, at);
    b.p = [q[0], q[1], q[2] + 0.016]; b.v = d.concat([0]).map((x) => x * u * ref.full(0)); b.w = [0, 0, 0]; ref.world.wake(b);
    run(ref, 0.4); const after = blk.hp, on = b.v[0] * d[0] + b.v[1] * d[1];
    if (after <= 0) { assert.ok(!ref.blocks.includes(blk) && on > 0.2 * ref.full(0), `it ploughs on: ${on}`); return 100; }
    ref.sticks[0].tilt = [1, 0]; run(ref, 5);
    assert.ok(blk.hp > after - 12, `leaned on for 5 s: ${after} to ${blk.hp}`);
    return 100 - after;
  };
  const soft = hit(0.35), hard = hit(0.85); assert.ok(hard > 40 && hard < 80 && hard > 1.8 * soft, `${soft} and ${hard}`);
});
t('three speeds against a fixed block: a really fast boulder breaks it and ploughs on, a little slower it breaks it and bounces back, anything slower takes several hits (headset run 5)', () => {
  const hit = (u, hp = 100) => {
    const ref = started('fork'), c = ref.course, l = c.lanes[0], p = onLane(c, 0, 0.2), d = K.locate(c, 0, p).dir; assert.ok(ref.plant(1, p, Math.atan2(d[1], d[0])));
    launch(ref, 0); const blk = ref.blocks[0], b = ref.boulderBody(0), q = K.along(l.main, l.cumMain, K.locate(c, 0, blk.p).at - 0.05), v = u * ref.full(0); blk.hp = hp; b.p = [q[0], q[1], q[2] + 0.016]; b.v = d.concat([0]).map((x) => x * v); b.w = [-b.v[1] / 0.015, b.v[0] / 0.015, 0]; ref.world.wake(b);
    for (let i = 0; i < 30 && blk.hp === hp; i++) run(ref, 1 / 60); run(ref, 1 / 60); return { left: blk.hp, on: (b.v[0] * d[0] + b.v[1] * d[1]) / ref.full(0) };
  };
  for (const u of [1, 1.4, 1.9]) { const x = hit(u); assert.ok(x.left > 50 && x.left < 80, `${u} u, a flick of up to 38 cm: ${x.left} left`); }
  for (const u of [2.4, 2.8]) { const x = hit(u); assert.strictEqual(x.left, 0, `${u} u`); assert.ok(x.on < -0.2, `${u} u: it bounces back, ${x.on}`); }
  for (const u of [3.5, 5]) { const x = hit(u); assert.strictEqual(x.left, 0, `${u} u`); assert.ok(x.on > 0.3 * u && x.on < 0.7 * u, `${u} u: it ploughs on, slowed down, ${x.on}`); }
  const worn = hit(2.4, 20); assert.ok(worn.left === 0 && worn.on > 0.5, `one that would have given way to a slow boulder does not throw a fast one back: ${worn.on}`);
});
t('hard knocks wear a boulder down: three full ones finish it; one that lies still is left alone for three minutes', () => {
  const r = new Ru.Rules(); Object.assign(r.s.boulders[0], { state: 'rolling' }); assert.ok(!r.knock(0, 1) && !r.knock(0, 1)); assert.ok(r.s.boulders[0].hp < 30); assert.ok(r.knock(0, 1));
  const ref = started('s'), c = ref.course; ref.rules.set('meteor', 0); launch(ref, 0); const b = ref.boulderBody(0), v = c.climb[0], p = K.along(c.lanes[0].main, c.lanes[0].cumMain, v.from - 0.02); b.p = [p[0], p[1], p[2] + 0.016]; b.v = [0, 0, 0]; b.w = [0, 0, 0];
  run(ref, 170); assert.strictEqual(ref.breaks.length, 0, JSON.stringify(ref.breaks)); assert.ok(until(ref, 40, () => ref.breaks.length)); assert.strictEqual(ref.breaks[0].why, 'stuck');
});
t('the stick answers at once and is stronger than the slope: a boulder at rest is pushed uphill within half a second', () => {
  const ref = started('s'), c = ref.course, p = onLane(c, 0, 0.5, 0.016), dir = K.locate(c, 0, p).dir;
  launch(ref, 0); const b = ref.boulderBody(0); b.p = p; b.v = [0, 0, 0]; b.w = [0, 0, 0]; ref.world.wake(b);
  const ax = ref.stickAxes(0); ref.sticks[0].tilt = [-(dir[0] * ax.f[0] + dir[1] * ax.f[1]), -(dir[0] * ax.r[0] + dir[1] * ax.r[1])];
  run(ref, 0.5); assert.ok(b.v[0] * dir[0] + b.v[1] * dir[1] < -0.1, `${b.v}`);
});
t('a boulder that rolls back to its start is stopped there', () => {
  for (const m of ['s', 'spiral']) { const ref = started(m), c = ref.course, dir = K.locate(c, 0, onLane(c, 0, 0.1)).dir; launch(ref, 0); const b = ref.boulderBody(0); b.p = onLane(c, 0, 0.1, 0.016); b.v = [-dir[0] * 0.6, -dir[1] * 0.6, 0]; ref.world.wake(b); run(ref, 1.5); assert.strictEqual(ref.breaks.length, 0, `${m}: ${JSON.stringify(ref.breaks)}`); }
});
// slot `slot` holds a block of `kind` still on side j's lane where its boulder is about to come, its palm far from it, for `secs` from the first touch on -> that hand's id, and how it holds it (take: how a hand or a controller closes)
const blockWith = (ref, slot, j, kind, take, secs) => {
  const id = `p${slot}-right`, tray = add(ref.course.trays[slot][kind], [0, 0, TRAY.H]), to = onLane(ref.course, j, 0.3, 0.014), b = ref.boulderBody(j); ref.rules.s.gold = [100, 100]; b.p = onLane(ref.course, j, 0.25, 0.0155); b.v = [0, 0, 0]; const way = ref.laneAxes(j, b.p).f.map((v) => v * 0.3 * ref.full(j));
  run(ref, 0.9, (s) => { b.p = onLane(ref.course, j, 0.25, 0.0155); b.v = way.slice(); return [take(id, slot, s < 0.1 ? tray : s < 0.25 ? add(tray, [0, 0, 0.35]) : s < 0.5 ? add(to, [0, 0, 0.3]) : to, s > 0.05)]; }); assert.ok(ref.holds.has(id), `${kind} ${slot}: nothing in the hand`); const blk = ref.holds.get(id).blk; let first = null;
  run(ref, 2.5, () => { if (first === null && blk.body && Math.hypot(...b.p.map((v, i) => v - blk.body.p[i])) < 0.033) first = ref.t; return [take(id, slot, first !== null && ref.t - first > secs ? add(to, [0, 0, 0.3]) : to, true)]; }); assert.ok(first !== null, `${kind} ${slot}: they never met`); return { id, blk };
};
t('a hand that stops the other side\'s rolling boulder with the block it holds is overgrown like one whose palm does, and drops the block; not at a short touch, not at its own boulder, and not with the moss off', () => {
  const up = (at) => ({ name: 'palm', x: at[0], y: at[1], z: at[2] + 0.12 }), far = (id, slot, at, pinch) => { const h = hand(id, slot, at, pinch); h.points[2] = up(at); return h; }, pad = (id, slot, at, shut) => ({ id, slot, ctrl: true, pinch: shut, grip: false, q: [0, 0, 0, 1], pad: { x: 0, y: 0, b: 0 }, points: [{ name: 'index', x: at[0], y: at[1], z: at[2] }, up(at), { name: 'ctrl', x: at[0], y: at[1], z: at[2] }] });
  for (const [how, take] of [['hand', far], ['controller', pad]]) for (const kind of ['loose', 'fixed']) for (const [what, slot, secs, moss, numb] of [['held', 1, 9, 10, true], ['a tap', 1, 0.1, 10, false], ['its own', 0, 9, 10, false], ['off', 1, 9, 0, false]]) {
    const ref = started('s'), l = `${how}, ${kind}, ${what}`; ref.rules.set('moss', moss); launch(ref, 0); const { id, blk } = blockWith(ref, slot, 0, kind, take, secs);
    assert.strictEqual(ref.rules.isNumb(id, ref.t), numb, l); assert.strictEqual(ref.holds.has(id), !numb, `${l}: still in the hand`); if (numb) assert.ok(!ref.blocks.includes(blk) || blk.body.p[2] < ref.course.table.z + ref.course.rise + 0.05, l); ref.destroy(); made = made.filter((x) => x !== ref);
  }
});
t('only a boulder that rolls overgrows a hand: one that still waits on its pad does nothing to a palm or a held block on it', () => {
  const ref = started('s'); build(ref, 0); const b = ref.boulderBody(0); assert.ok(b && ref.rules.s.boulders[0].state === 'ready'); ref.rules.s.gold = [100, 100];
  run(ref, 3, () => [hand('p1-right', 1, add(b.p, [0, 0, -0.03]), false)]); assert.ok(!ref.rules.isNumb('p1-right', ref.t), 'a palm');
  const tray = add(ref.course.trays[1].loose, [0, 0, TRAY.H]), up = { name: 'palm' }; let met = 0;
  run(ref, 4, (s) => { const at = s < 0.1 ? tray : s < 0.25 ? add(tray, [0, 0, 0.35]) : s < 0.6 ? add(b.p, [0, 0, 0.3]) : add(b.p, [0, 0, 0.03]), h = hand('p1-left', 1, at, s > 0.05); h.points[2] = Object.assign({}, up, { x: at[0], y: at[1], z: at[2] + 0.12 }); const o = ref.holds.get('p1-left'); if (o && ref.gapTo(o.blk, b.p) < b.ball + 0.004) met++; return [h]; });
  assert.ok(met > 60, `the block lay on it for ${met} steps`); assert.ok(!ref.rules.isNumb('p1-left', ref.t), 'a held block'); assert.ok(ref.holds.has('p1-left'));
  launch(ref, 0); const r = ref.boulderBody(0); run(ref, 0.4, () => [hand('p1-right', 1, add(r.p, [0, 0, -0.03]), false)]); assert.ok(ref.rules.isNumb('p1-right', ref.t), 'once it rolls');
});
t('only a palm held on the other side\'s boulder freezes a hand, not fingers brushing it, nor a boulder rolling past', () => {
  const ref = started('s'); launch(ref, 0); const b = ref.boulderBody(0), h = (dz) => ({ id: 'p1-right', slot: 1, pinch: false, points: [{ name: 'index', x: b.p[0], y: b.p[1], z: b.p[2] + 0.015 }, { name: 'palm', x: b.p[0], y: b.p[1], z: b.p[2] + dz }] });
  run(ref, 0.6, () => [h(0.09)]); assert.ok(!ref.rules.isNumb('p1-right', ref.t), 'fingers');
  run(ref, 0.1, () => [h(0.03)]); run(ref, 0.1, () => [h(0.09)]); assert.ok(!ref.rules.isNumb('p1-right', ref.t), 'a moment');
  run(ref, 0.3, () => [h(0.03)]); assert.ok(ref.rules.isNumb('p1-right', ref.t), 'held');
});
t('a low course is half as high, for everybody; the settings survive a new match, and a host that comes back', () => {
  const ref = referee({ planes: [] });
  run(ref, 0.1); ref.command('page', { id: 'tables' }); ref.command('virtual', { cx: 0, cy: 0, ang: 0 });
  const h = ref.course.rise;
  assert.ok(ref.command('set', { id: 'height' })); assert.ok(Math.abs(ref.course.rise - h / 2) < 1e-9);
  assert.strictEqual(K.courseOf(ref.session.doc.tumble).rise, ref.course.rise, 'the pages build the same one');
  assert.ok(ref.command('page', { id: 'settings' })); assert.strictEqual(ref.session.doc.tumble.page, 'settings');
  ref.command('start'); assert.strictEqual(ref.rules.s.page, 'main'); assert.ok(!ref.command('set', { id: 'height' }));
  const back = referee({ planes: [] }); back.adopt(ref.session.doc.tumble);
  assert.strictEqual(back.rules.s.set.height, 0.5); assert.ok(back.command('normal')); assert.strictEqual(back.rules.s.set.height, 1);
});
t('a block bursts on the barrier before a gate, carried or let go: its gold is gone, and everybody sees where', () => {
  const ref = started('s'), c = ref.course, l = c.lanes[0], at = (m, dz) => { const p = K.along(l.main, l.cumMain, l.length - m); return [p[0], p[1], p[2] + dz]; };
  const tr = c.tracks[0], ear = K.along(tr.P, tr.cum, tr.length / 2);
  for (const [kind, to] of [['loose', at(0.1, 0.03)], ['loose', [ear[0], ear[1], ear[2] + 0.03]], ['fixed', at(0.1, 0.03)]]) {
    ref.rules.s.gold[1] = 60; const n = ref.rules.s.bursts.length;
    carry(ref, 1, c.trays[1][kind], to); run(ref, 0.2);
    assert.strictEqual(ref.blocks.length, 0, kind); assert.strictEqual(ref.rules.s.bursts.length, n + 1); assert.ok(ref.rules.s.gold[1] < 60 - Ru.T.COST[kind] + 2, 'not paid back');
    const p = ref.rules.s.bursts[n].p; assert.ok(K.inWard(c, [p[0], p[1], p[2] - 0.001]) !== null);      // (it is sent to the nearest mm)
  }
  ref.rules.s.gold[1] = 60; carry(ref, 1, c.trays[1].fixed, at(0.25, 0.03)); assert.strictEqual(ref.blocks.length, 1, 'just before it a block may stand');
  ref.blocks = []; ref.refreshFixtures();
  launch(ref, 0); assert.ok(steer(ref, 0, 60, () => ref.breaks.length > 0)); assert.strictEqual(ref.breaks[0].why, 'gate', 'a boulder goes through');
});
t('the virtual table in somebody\'s fists: everybody sees where it is, the course is laid again when it is let go, and only the first one holds it', () => {
  const ref = referee({ planes: [] });
  run(ref, 0.1); ref.command('page', { id: 'tables' }); ref.command('virtual', { cx: 2, cy: 0, ang: 0 });
  const c = ref.course;
  ref.command('drag', { cx: 2.5, cy: 0.1, ang: 0.3 }, 0); run(ref, 0.1);
  assert.strictEqual(ref.course, c, 'not laid again while it moves'); assert.ok(ref.moving()); assert.strictEqual(ref.pack().drag.cx, 2.5);
  ref.command('drag', { cx: 9, cy: 9, ang: 0 }, 1); assert.strictEqual(ref.pack().drag.cx, 2.5, 'the first one holds it');
  assert.ok(ref.command('move', { cx: 2.6, cy: 0.1, ang: 0.3 }, 0)); assert.strictEqual(ref.pack().drag, null); assert.ok(Math.abs(ref.course.table.cx - 2.6) < 1e-9);
  ref.command('drag', { cx: 3, cy: 0, ang: 0 }, 0); run(ref, 1.2); assert.strictEqual(ref.pack().drag, null, 'their page went silent'); assert.ok(Math.abs(ref.course.table.cx - 3) < 1e-9, 'it stays where everybody saw it last');
});
const A_ = require('./logic.js');
// ---- the Tables page: the only place where a table can be changed (Marek, 2027-01-01: real tables kept being picked by accident)
const ASKS = (ref) => [['table', { id: M.room.tables(ref.realRoom())[0].id }], ['virtual', { cx: 1, cy: 1, ang: 1 }], ['move', { cx: 1, cy: 1, ang: 1, hx: 1, hy: 0.5 }], ['drag', { cx: 1, cy: 1, ang: 1, hx: 1, hy: 0.5 }], ['raise', { dz: 0.05 }], ['nudge', { l: 0.1, x: 0.1, turn: 0.2 }]];
t('the host refuses every request that changes a table unless the Tables page is open in Setup', () => {
  const ref = referee(), tables = () => assert.ok(ref.command('page', { id: 'tables' })), refused = (when) => {
    const was = JSON.stringify(ref.rules.s.table); for (const [what, a] of ASKS(ref)) { assert.strictEqual(ref.command(what, a, 0), false, `${what} ${when}`); assert.strictEqual(ref.drag, null, `${what} ${when}`); } run(ref, 0.05); assert.strictEqual(JSON.stringify(ref.rules.s.table), was, when);
  };
  run(ref, 0.1); refused('with no table, on the main page');
  tables(); assert.ok(ref.command('virtual', { cx: 0, cy: 0, ang: 0 })); ref.command('page', { id: 'main' }); refused('on the main page'); ref.command('page', { id: 'settings' }); refused('in Game settings');
  tables(); assert.ok(ref.command('start')); assert.strictEqual(ref.session.doc.tumble.page, 'main', 'closed by the match'); refused('in a match');
  assert.ok(!ref.command('page', { id: 'tables' }), 'not to be opened in a match'); refused('in a match, after asking for the page');
  ref.rules.s.phase = 'over'; refused('after a match'); ref.command('end'); assert.strictEqual(ref.rules.s.phase, 'setup'); refused('back in Setup');
  tables(); for (const [what, a] of ASKS(ref).slice(1)) { ref.command(what, a, 0); run(ref, 1.1); } assert.ok(Math.abs(ref.rules.s.table.ang - 1.2) < 1e-9 && ref.rules.s.table.z > 0.78, 'and on the page each of them works');
});
t('the host never lays a virtual table smaller than the map needs or bigger than 3 x 1.5 m, by fists or by stones, and steps go along the table', () => {
  const ref = referee({ planes: [] }), size = () => [2 * ref.rules.s.table.hx, 2 * ref.rules.s.table.hy].map((v) => +v.toFixed(4)), at = { cx: 0, cy: 0, ang: Math.PI / 2 };
  run(ref, 0.1); ref.command('page', { id: 'tables' }); ref.command('virtual', at); assert.deepStrictEqual(size(), [1.4, 0.7]);
  ref.command('move', { ...at, hx: 0.1, hy: 0.1 }, 0); assert.deepStrictEqual(size(), [1.4, 0.7]); ref.command('move', { ...at, hx: 9, hy: 9 }, 0); assert.deepStrictEqual(size(), [3, 1.5]); assert.ok(ref.course);
  ref.command('drag', { ...at, hx: 9, hy: 0.1 }, 0); assert.deepStrictEqual([ref.pack().drag.hx, ref.pack().drag.hy], [1.5, 0.35]); ref.command('move', { ...at, hx: 0.8, hy: 0.4 }, 0); assert.deepStrictEqual(size(), [1.6, 0.8]);
  const stone = (a) => { assert.ok(ref.command('nudge', a)); run(ref, 1); };
  assert.ok(ref.command('nudge', { l: 0.1 })); stone({ w: -0.1 }); assert.deepStrictEqual(size(), [1.7, 0.7]); stone({ w: -0.1 }); assert.deepStrictEqual(size(), [1.7, 0.7]);
  stone({ x: 0.05 }); assert.ok(Math.abs(ref.rules.s.table.cy - 0.05) < 1e-9 && Math.abs(ref.rules.s.table.cx) < 1e-9, 'along a table that stands across'); stone({ turn: 0.5 }); assert.ok(Math.abs(ref.rules.s.table.ang - Math.PI / 2 - 0.5) < 1e-9);
  const was = JSON.stringify(ref.rules.s.table); assert.ok(!ref.command('nudge', { x: 'a' })); assert.ok(!ref.command('nudge', {})); assert.ok(!ref.command('move', { cx: NaN, cy: 0, ang: 0 }, 0)); run(ref, 1); assert.strictEqual(JSON.stringify(ref.rules.s.table), was);
});
t('whatever a page asks for, the virtual table stays within 20 m, at a height there is, with a turn that can be sent, and the host goes on', () => {
  const BAD = [1e300, -1e300, 1.7e308, 25, -25], ODD = ['a', null, NaN, Infinity, {}, undefined];
  const fine = (ref, what) => { const sent = N.pack(ref.pack()), d = N.unpack(new DataView(sent.buffer, sent.byteOffset, sent.byteLength)).drag; for (const x of [ref.rules.s.table, d].filter(Boolean)) { assert.ok(N.PLACE.every((k) => Number.isFinite(x[k])), `${what}: ${JSON.stringify(x)}`); assert.ok(Math.abs(x.cx) <= 20 && Math.abs(x.cy) <= 20 && x.z > 0.4999 && x.z < 1.2001 && x.hx <= 1.5 && x.hy <= 0.75, `${what}: ${JSON.stringify(x)}`); } };
  const open = (real) => { const ref = real ? referee() : referee({ planes: [] }); run(ref, 0.05); ref.command('page', { id: 'tables' }); if (real) assert.ok(ref.command('table', { id: M.room.tables(ref.realRoom(), K.MIN_TABLE).find((x) => x.ok).id })); else ref.command('virtual', { cx: 0, cy: 0, ang: 0 }); return ref; };
  const ask = (ref, what, a, secs = 0) => { const l = `${what} ${Object.entries(a)}`; ref.command(what, a, 0); fine(ref, l); run(ref, secs); fine(ref, l); assert.ok(ref.course, l); };
  for (const [what, bad, odd] of [['virtual', [1e300], ['a']], ['move', [-25], [null]], ['drag', BAD, ODD]]) { const ref = open(false); for (const k of N.PLACE) for (const v of ['hx', 'hy', 'z'].includes(k) ? bad.concat(odd) : bad) ask(ref, what, { cx: 0, cy: 0, ang: 0, [k]: v }); ask(ref, what, { cx: 1e300, cy: -25, ang: 1e300, z: 1e300 }, 1.2); }
  for (const k of ['hx', 'hy', 'z']) { const ref = open(true); ask(ref, 'virtual', { cx: 0, cy: 0, ang: 0, [k]: 'a' }); ref.destroy(); made = made.filter((x) => x !== ref); }
  const ref = open(false); for (const k of ['l', 'w', 'turn', 'x', 'y', 'z']) for (const v of BAD.slice(0, 3)) ask(ref, 'nudge', { [k]: v }); run(ref, 1); fine(ref, 'laid after the stones');
});
t('a drag ends where everybody saw the table last when the page closes or a match starts; while it is held the stones do nothing', () => {
  const ref = referee(), hold = (cx) => { ref.command('page', { id: 'tables' }); ref.command('drag', { cx, cy: 0, ang: 0, hx: 0.9, hy: 0.45 }, 0); assert.strictEqual(ref.pack().drag.cx, cx); };
  run(ref, 0.1); ref.command('page', { id: 'tables' }); ref.command('virtual', { cx: 2, cy: 0, ang: 0 });
  hold(2.5); assert.deepStrictEqual(A_.mainPose(ref.course, ref.rules.s), A_.mainPose({ table: { ...ref.rules.s.table, cx: 2 } }), 'the board waits'); for (const [what, a] of ASKS(ref)) assert.strictEqual(ref.command(what, a, 1), false, what); assert.strictEqual(ref.pack().drag.cx, 2.5);
  for (const [i, id] of ['main', 'settings'].entries()) { hold(2.5 + i); ref.command('page', { id }); assert.strictEqual(ref.drag, null); assert.deepStrictEqual([ref.course.table.cx, ref.course.table.hx], [2.5 + i, 0.9]); assert.ok(Math.abs(A_.mainPose(ref.course, ref.rules.s).x - 2.5 - i) < 1e-9); }
  hold(4); assert.ok(ref.command('start')); assert.strictEqual(ref.drag, null); assert.strictEqual(ref.course.table.cx, 4); assert.strictEqual(ref.rules.s.phase, 'match');
});
t('a stone\'s step is seen by everybody at once, and the course is laid once, when the stones are left alone; whatever else is asked for counts from there', () => {
  const ref = referee({ planes: [] }); run(ref, 0.1); ref.command('page', { id: 'tables' }); ref.command('virtual', { cx: 0, cy: 0, ang: 0 }); const c = ref.course, seen = () => ref.pack().drag;
  for (let i = 1; i <= 3; i++) { ref.command('nudge', { l: 0.1 }, i % 2); ref.command('raise', { dz: 0.05 }, 0); run(ref, 0.3); assert.strictEqual(+(2 * seen().hx).toFixed(4), +(1.4 + 0.1 * i).toFixed(4)); assert.strictEqual(+seen().z.toFixed(4), +(0.74 + 0.05 * i).toFixed(4)); assert.strictEqual(ref.course, c, 'not laid yet'); }
  ref.command('drag', { cx: 5, cy: 0, ang: 0 }, 0); assert.ok(seen().cx === 0 && !ref.command('move', { cx: 5, cy: 0, ang: 0 }, 0), 'fists wait for it');
  run(ref, 1); assert.strictEqual(seen(), null); assert.deepStrictEqual([ref.course.table.hx, ref.course.table.z], [0.85, 0.89]);
  ref.command('nudge', { l: 0.1 }); ref.command('virtual', { cx: 3, cy: 0, ang: 0 }); assert.strictEqual(seen(), null); assert.deepStrictEqual([ref.course.table.cx, ref.course.table.hx], [3, 0.9], 'put somewhere else before it was laid');
  ref.command('nudge', { x: 0.1 }); ref.command('page', { id: 'main' }); assert.strictEqual(seen(), null); assert.ok(Math.abs(ref.course.table.cx - 3.1) < 1e-9, 'the page closed');
});
t('a table that was only moved, turned or raised has the same scenery as one that was put there', () => {
  const at = { cx: 1, cy: -2, ang: 0.7 }, lay = (...asks) => { const ref = referee({ planes: [] }); run(ref, 0.1); ref.command('map', { id: 'spiral' }); ref.rules.s.trees = ['a', 'b'].map((_, i) => Object.keys(require('./log.js').TREES)[i]); ref.command('page', { id: 'tables' }); for (const a of asks) assert.ok(ref.command('virtual', a)); return JSON.stringify([ref.scenery, ref.rules.s.perches, ref.course.fixtures], (k, v) => (typeof v === 'number' ? +v.toFixed(5) + 0 : v)); };
  assert.strictEqual(lay({ cx: 0, cy: 0, ang: 0 }, at), lay(at));
});
t('a real table that is too small is not picked, and the board says so to everybody; the next table that is picked takes the words away', () => {
  const ref = referee({ planes: [M.room.tablePlane({ cx: 3, cy: 0, hx: 0.4, hy: 0.3, ang: 0, z: 0.7 }), M.room.tablePlane(TABLE)] }), id = (ok) => M.room.tables(ref.realRoom(), K.minTable('s')).find((x) => x.ok === ok).id;
  run(ref, 0.1); ref.command('page', { id: 'tables' }); assert.ok(!ref.command('table', { id: id(false) })); assert.match(ref.session.doc.tumble.say, /too small.*1\.4 x 0\.7 m/); assert.strictEqual(ref.rules.s.table, null);
  assert.ok(ref.command('table', { id: id(true) })); assert.strictEqual(ref.session.doc.tumble.say, '');
});
t('the general board stands still while stones change the table, and moves out of its way before it stands in it', () => {
  const A = require('./logic.js'), ref = referee({ planes: [] }), board = () => A.mainPose(ref.course, ref.rules.s); run(ref, 0.1); ref.command('page', { id: 'tables' }); ref.command('virtual', { cx: 0, cy: 0, ang: 0 });
  const was = board(); ref.command('nudge', { turn: Math.PI / 12 }); ref.command('nudge', { l: 0.1 }); ref.command('raise', { dz: 0.05 }); assert.deepStrictEqual(board(), was); run(ref, 1); assert.deepStrictEqual(board(), was, 'also when it is laid');
  for (let i = 0; i < 8; i++) { ref.command('nudge', { w: 0.1 }); const t = ref.drag || ref.rules.s.table, p = board(); assert.ok(require('./tabledrag.js').tableGap(t, [p.x, p.y]) >= 0.1 - 1e-9, `${i}`); } assert.notDeepStrictEqual(board(), was);
  ref.command('page', { id: 'main' }); assert.deepStrictEqual(board(), A.mainPose(ref.course), 'beside the table again when the page closes');
});
t('a loose block dropped on a giant or on the columns lies there, and does not fall through', () => {
  const ref = started('s'), c = ref.course;
  const spots = [ref.scenery.filter((b) => b.size[0] > 0.03).sort((a, b) => b.size[2] - a.size[2])[0], ref.scenery.filter((b) => b.size[0] < 0.03).sort((a, b) => b.size[2] - a.size[2])[0]];
  for (const b of spots) {
    ref.rules.s.gold[1] = 60; const top = b.p[2] + b.size[2] / 2;
    carry(ref, 1, c.trays[1].loose, [b.p[0], b.p[1], top + 0.04]); run(ref, 0.4);
    const blk = ref.blocks[ref.blocks.length - 1]; assert.ok(blk && blk.body.p[2] > c.table.z + 0.03, `it is ${((blk ? blk.body.p[2] : 0) - c.table.z).toFixed(3)} m over the table, the top there ${(top - c.table.z).toFixed(3)}`);
  }
});
t('a loose block lying on a lane is picked up by a hand that comes from above and pinches 4 cm beside its middle, or by a fist round it', () => {
  for (const fist of [false, true]) {
    const ref = started('s'), c = ref.course; carry(ref, 1, c.trays[1].loose, onLane(c, 0, 0.5, 0.03)); run(ref, 1);
    const blk = ref.blocks[0], at = blk.body.p.slice(), aim = add(at, fist ? [0.03, 0, -0.03] : [0.02, 0, 0.035]);
    // the fingers come down open (5 cm apart), close, and lift
    const h = (p, gap, shut) => ({ id: 'p0-right', slot: 0, pinch: !fist && shut, fist: fist && shut, points: [{ name: 'thumb', x: p[0] - gap / 2, y: p[1], z: p[2] }, { name: 'index', x: p[0] + gap / 2, y: p[1], z: p[2] }, { name: 'palm', x: p[0], y: p[1], z: p[2] + 0.06 }] });
    run(ref, 0.5, (s) => [h(add(aim, [0, 0, 0.2 * (1 - s / 0.5)]), 0.05, false)]);
    run(ref, 0.1, () => [h(aim, 0.008, true)]); run(ref, 0.4, (s) => [h(add(aim, [0, 0, 0.3 * s]), 0.008, true)]);
    assert.ok(blk.body.p[2] > at[2] + 0.06, `${fist ? 'fist' : 'pinch'}: lifted ${(blk.body.p[2] - at[2]).toFixed(3)} m`);
  }
});
t('a boulder that rolls along a wall keeps its speed: on a clear S it arrives by itself at more than 0.6 of the course\'s full speed', () => {
  const ref = started('s'); launch(ref, 0, 0.2); let u = 0;
  assert.ok(until(ref, 20, () => { const b = ref.boulderBody(0); if (b && K.locate(ref.course, 0, b.p).s > 0.9) u = Math.max(u, Math.hypot(...b.v) / ref.full(0)); return ref.breaks.length > 0; }));
  assert.ok(u > 0.6, `u ${u.toFixed(2)}`);
});
t('the flick grows ten times as strong when the finger is pulled 70 cm back; the boulder starts down the lane, not into the air, and may bounce off later', () => {
  assert.ok(Math.abs(flickOf(0.12) - 0.7) < 1e-9 && Math.abs(flickOf(0.7) - 7) < 1e-9);
  for (let d = 0.02; d < 0.69; d += 0.01) assert.ok(flickOf(d + 0.01) > flickOf(d));
  const ends = {};
  for (const cm of [40, 50, 60, 70]) {
    const ref = started('s'); build(ref, 0); const l = ref.course.lanes[0]; ref.flick(0, cm / 70); let straight = true;
    for (let i = 0; i < 60 * 10 && !ref.breaks.length; i++) { run(ref, 1 / 60); const b = ref.boulderBody(0); if (!b) continue; assert.ok(b.p.every(Number.isFinite)); const at = K.locate(ref.course, 0, b.p); if (at.at < l.length * 0.12 && b.p[2] - at.z > 0.03) straight = false; }
    assert.ok(straight, `${cm} cm: it stays on the ramp until it hits something`);
    // (after a wild bounce it may come to rest against a wall: then a push of the stick down the lane gets it rolling again)
    if (!ref.breaks.length) {
      const p0 = ref.boulderBody(0).p.slice(), d = K.locate(ref.course, 0, p0).dir, ax = ref.stickAxes(0); let far = 0;
      for (let i = 0; i < 120 && ref.boulderBody(0); i++) { ref.sticks[0].tilt = [d[0] * ax.f[0] + d[1] * ax.f[1], d[0] * ax.r[0] + d[1] * ax.r[1]]; run(ref, 1 / 60); const b = ref.boulderBody(0); if (b) far = Math.max(far, Math.hypot(b.p[0] - p0[0], b.p[1] - p0[1])); }
      assert.ok(far > 0.1, `${cm} cm: it rests, and the stick moves it only ${(far * 100).toFixed(1)} cm`);
    }
    ends[ref.breaks[0] ? ref.breaks[0].why : 'rest'] = 1;
  }
  console.log('      hard flicks on the S end:', Object.keys(ends).join(', '));
});
t('a hard flick down the fork\'s straight road crosses the plaza and hits the gate: it does not take off at the plaza\'s edge and fly over (one hit too hard may bounce off the floor)', () => {
  for (const cm of [30, 35, 40, 45]) {
    const ref = started('fork'); build(ref, 0); ref.flick(0, cm / 70); let up = 0;
    for (let i = 0; i < 60 * 5 && !ref.breaks.length; i++) { run(ref, 1 / 60); const b = ref.boulderBody(0); if (b) up = Math.max(up, b.p[2] - K.locate(ref.course, 0, b.p).z - 0.015); }
    assert.strictEqual(ref.breaks[0] && ref.breaks[0].why, 'gate', `${cm} cm, ${(up * 100).toFixed(1)} cm up`);
    made.forEach((x) => x.destroy()); made = [];
  }
});
t('an unsteered boulder rolls down the fork to the gate on a small table too: the roads meet on the plaza without a wall in the way', () => {
  for (const [hx, hy] of [[0.6, 0.3]]) for (const cm of [4, 14]) {
    const ref = started('fork', { planes: [M.room.tablePlane(Object.assign({}, TABLE, { hx, hy }))] }); build(ref, 0); ref.flick(0, cm / 70); until(ref, 8, () => ref.breaks.length > 0);
    assert.strictEqual(ref.breaks[0] && ref.breaks[0].why, 'gate', `${2 * hx} m, ${cm} cm`); made.forEach((x) => x.destroy()); made = [];
  }
});
for (const [l, w] of [[1.2, 0.6], [1.4, 0.7], [2.4, 1.0], [1.5, 1.5]]) t(`the fork, ${l} x ${w} m: pushed that way, a gentle roll gets into the long road, a pull of 30 cm or more does not; the long road leads to the gate too`, () => {
  const fork = (cm, tilt, done) => {                                         // (tilt(ref, b): the stick; done(ref, b): seen enough) -> the referee, and where the boulder was then
    const ref = started('fork', { planes: [M.room.tablePlane(Object.assign({}, TABLE, { hx: l / 2, hy: w / 2 }))] }); build(ref, 0); ref.flick(0, cm / 70); let at = null;
    for (let i = 0; i < 60 * 14 && !ref.breaks.length; i++) { const b = ref.boulderBody(0); at = b.p.slice(); if (done(ref, b)) break; ref.sticks[0].tilt = tilt(ref, b); run(ref, 1 / 60); } return { ref, at };
  };
  const end = (made_) => { made_.forEach((x) => x.destroy()); made = []; };
  for (const [cm, long] of [[3, true], [6, true], [30, false], [36, false], [45, false]]) {
    const { ref, at } = fork(cm, () => [0, -1], (r, b) => b.p[0] > r.course.ramp.u1), y = (P) => P.find((p) => p[0] >= ref.course.ramp.u1 - 1e-6)[1], L = ref.course.lanes[0];
    assert.strictEqual(Math.abs(at[1] - y(L.side)) < Math.abs(at[1] - y(L.main)), long, `${cm} cm`); end(made);
  }
  let on = 0; const { ref } = fork(4, (r, b) => {                             // (steered along the long road, a little ahead of itself)
    const L = r.course.lanes[0]; let best = 9; for (let u = Math.max(0, on - 0.03), from = on; u < from + 0.12; u += 0.005) { const p = K.along(L.side, L.cumSide, u), e = Math.hypot(p[0] - b.p[0], p[1] - b.p[1]); if (e < best) { best = e; on = u; } }
    const g = K.along(L.side, L.cumSide, on + 0.07), d = [g[0] - b.p[0], g[1] - b.p[1]], n = Math.hypot(...d) || 1, ax = r.stickAxes(0); return [(d[0] * ax.f[0] + d[1] * ax.f[1]) / n, (d[0] * ax.r[0] + d[1] * ax.r[1]) / n];
  }, () => false);
  assert.deepStrictEqual(ref.breaks.map((b) => b.why), ['gate']); assert.ok(on > ref.course.lanes[0].sideLength * 0.9, 'it took the long road all the way');
});
t('a flick of 52 cm down the fork\'s straight road that meets nothing takes about 70 of the gate at once, a light one, steered as well, much less (headset run 5)', () => {
  const [hard, light] = [52, 6].map((cm) => { const ref = started('fork'); build(ref, 0); ref.flick(0, cm / 70); steer(ref, 0, 30, () => ref.breaks.length > 0); assert.strictEqual(ref.breaks[0].why, 'gate'); return Ru.T.GATE_HP - ref.rules.s.gates[1]; });
  assert.ok(hard > 65 && hard < 72, `${hard}`); assert.ok(light < 55, `${light}`);
});
t('a hard flick (30 cm) on every map: nothing breaks, whatever the boulder does', () => {
  for (const m of K.MAPS.map((x) => x.id)) { const ref = started(m); launch(ref, 0, 0.3 / FLICK.EASY); until(ref, 30, () => ref.breaks.length > 0); for (const b of ref.boulders) if (b) assert.ok(b.p.every(Number.isFinite), m); }
});
t('a loose block let go turned over a lane comes to rest flat on it, not on an edge; and a rolling boulder knocks it on', () => {
  const Q = M.physics.quat;
  for (const s of [0.15, 0.45, 0.7]) {
    const ref = started('s'), c = ref.course; carry(ref, 1, c.trays[1].loose, onLane(c, 0, s, 0.05)); const b = ref.blocks[0].body;
    b.p = onLane(c, 0, s, 0.05); b.q = Q.normalize([0.3, 0.2, 0.4, 1]); b.v = [0, 0, 0]; b.w = [1, 2, 0]; ref.world.wake(b); run(ref, 2);
    const n = Q.rotate(K.spotOn(c, 0, K.locate(c, 0, b.p).at).q, [0, 0, 1]), up = Math.max(...[[1, 0, 0], [0, 1, 0], [0, 0, 1]].map((x) => Math.abs(Q.rotate(b.q, x).reduce((s, v, j) => s + v * n[j], 0))));      // (flat on the road, which leans in a banked bend)
    assert.ok(up > 0.96, `at ${s}: ${up.toFixed(3)}`); assert.ok(Math.hypot(...b.v) < 0.01);
    const at0 = K.locate(c, 0, b.p).at; launch(ref, 0, 1); assert.ok(until(ref, 20, () => K.locate(c, 0, b.p).at > at0 + 0.02 || !ref.blocks.length), `at ${s}: it stays where it is`);
  }
});
t('however hard a very long flick, the block it hits shatters at the first hit, and the boulder ploughs on', () => {
  for (const cm of [52, 56, 70]) for (const s of [0.125, 0.15, 0.3]) {
    const ref = started('s'), c = ref.course, p = onLane(c, 0, s), d = K.locate(c, 0, p).dir; build(ref, 0);
    assert.ok(ref.plant(1, p, Math.atan2(d[1], d[0])), ref.rules.s.say); run(ref, 2 / 60);
    const blk = ref.blocks[0]; ref.flick(0, cm / 70); let secs = 0, over = null; while (ref.blocks.includes(blk) && secs < 0.8) { run(ref, 1 / 60); secs += 1 / 60; const b = ref.boulderBody(0), at = b && K.locate(c, 0, b.p); if (at && over === null && at.at > K.locate(c, 0, blk.p).at) over = b.p[2] - at.z; }
    // (past the first bend a full blast may have bounced up and flown over it)
    if (ref.blocks.includes(blk) && s === 0.3 && over > 0.04) { made.forEach((x) => x.destroy()); made = []; continue; }
    assert.ok(!ref.blocks.includes(blk), `${cm} cm, a block at ${s}: it stands, health ${blk.hp.toFixed(0)}, the boulder passed it ${over === null ? 'never' : `${(over * 100).toFixed(1)} cm up`}`);
    const b = ref.boulderBody(0); assert.ok(b && Math.hypot(...b.v) > 0.3 * ref.full(0), `${cm} cm, ${s}: it goes on`);
    made.forEach((x) => x.destroy()); made = [];                             // (each world takes a few MB)
  }
});
t('a ready boulder also rolls off when the stick is pushed past 60%: not by a small push, a stick still held from before, or while the finger is pulled', () => {
  const ref = started('s'), state = () => ref.rules.s.boulders[0].state;
  ref.sticks[0].tilt = [1, 0]; build(ref, 0); run(ref, 0.5); assert.strictEqual(state(), 'ready', 'pushed already when it got ready');
  ref.sticks[0].tilt = [0, 0]; run(ref, 0.1); ref.sticks[0].tilt = [0.5, 0]; run(ref, 0.3); assert.strictEqual(state(), 'ready', 'a small push');
  const tip = ref.fingertip(0); ref.sticks[0].tilt = [0.9, 0]; ref.flicks[0].hand = 'p0-left'; run(ref, 0.2, () => [hand('p0-left', 0, tip, true)]); assert.strictEqual(state(), 'ready', 'somebody has the finger');
  run(ref, 0.1); assert.strictEqual(state(), 'rolling'); const at0 = K.locate(ref.course, 0, ref.boulderBody(0).p).at; run(ref, 1); assert.ok(K.locate(ref.course, 0, ref.boulderBody(0).p).at > at0 + 0.05, 'it rolls down its lane');
});
t('a boulder sent back up along a wall climbs no further than its speed is worth', () => {
  const ref = started('s'), c = ref.course, l = c.lanes[0]; launch(ref, 0);
  for (const s of [0.85, 0.6]) {
    const p = K.along(l.main, l.cumMain, l.length * s), d = K.locate(c, 0, p).dir, b = ref.boulderBody(0), v = 0.6 * ref.full(0), off = K.C.LANE_W / 2 - 0.0152;
    b.p = [p[0] - d[1] * off, p[1] + d[0] * off, p[2] + 0.0155]; b.v = [-d[0] * v - d[1] * 0.02, -d[1] * v + d[0] * 0.02, 0]; b.w = [-b.v[1] / 0.015, b.v[0] / 0.015, 0]; ref.world.wake(b);
    let top = b.p[2]; for (let i = 0; i < 60 * 6; i++) { run(ref, 1 / 60); const q = ref.boulderBody(0); if (!q) break; top = Math.max(top, q.p[2]); }
    const most = (0.7 * v * v) / ref.pull(0), rose = top - p[2] - 0.0155; assert.ok(rose < most * 1.15 + 0.004, `from ${s}: it rose ${(rose * 100).toFixed(1)} cm, its speed is worth ${(most * 100).toFixed(1)}`);
    if (!ref.boulderBody(0)) { build(ref, 0); launch(ref, 0); }
  }
});
t('a boulder may roll on the other side\'s lane too, and back up it: it is not lost there; at its own gate it breaks', () => {
  const ref = started('fork'), c = ref.course, l = c.lanes[1]; launch(ref, 0);
  for (const s of [0.15, 0.7]) {
    const p = K.along(l.main, l.cumMain, l.length * s), d = K.locate(c, 1, p).dir, b = ref.boulderBody(0);
    b.p = [p[0], p[1], p[2] + 0.0155]; b.v = [d[0] * 0.1, d[1] * 0.1, 0]; b.w = [0, 0, 0]; ref.world.wake(b); run(ref, 1.5);
    assert.strictEqual(ref.breaks.length, 0, `at ${s} of the other lane: ${JSON.stringify(ref.breaks)}`);
  }
  const b = ref.boulderBody(0), at = K.locate(c, 1, b.p); b.v = [0, 0, 0]; b.w = [0, 0, 0];
  const p0 = b.p.slice(), ax = ref.stickAxes(0), d = at.dir; for (let i = 0; i < 60; i++) { ref.sticks[0].tilt = [-(d[0] * ax.f[0] + d[1] * ax.f[1]), -(d[0] * ax.r[0] + d[1] * ax.r[1])]; run(ref, 1 / 60); }
  const back = (p0[0] - b.p[0]) * d[0] + (p0[1] - b.p[1]) * d[1]; assert.ok(back > 0.03, `and can be pushed back up: ${(back * 100).toFixed(1)} cm`);
  ref.sticks[0].tilt = [0, 0]; b.p = p0.slice(); b.v = [d[0] * 0.1, d[1] * 0.1, 0]; ref.world.wake(b); until(ref, 12, () => ref.breaks.length > 0); assert.strictEqual(ref.breaks[0].why, 'gate'); assert.ok(ref.rules.s.gates[0] < 100 && ref.rules.s.gates[1] === 100, `${ref.rules.s.gates}`);
});
// a boulder on the crossing: how far the finger is pulled (cm), and what it does; it steers back out of the other side's lane when `back`
function crossing(cm, back, roomData, height) {
  const ref = started('crossing', roomData, height); build(ref, 0); ref.flick(0, cm / 70); const J = ref.course.jumps, seen = { over: false, dropped: false, home: false };
  for (let i = 0; i < 60 * 40 && !ref.breaks.length; i++) {
    const b = ref.boulderBody(0), at = ref.spot(0, b.p), on = b.p[2] - at.z < 0.02;
    if (at.own && on && at.at > J[0].land + 0.02) { if (seen.dropped) seen.home = true; else seen.over = true; }
    if (!at.own && on) seen.dropped = true;
    const up = back && !at.own, ax = ref.stickAxes(0), d = at.dir.map((v) => -v - 0); ref.sticks[0].tilt = up ? [d[0] * ax.f[0] + d[1] * ax.f[1], d[0] * ax.r[0] + d[1] * ax.r[1]] : [0, 0];
    run(ref, 1 / 60);
  }
  made.pop().destroy();                                                     // (Jolt has memory for about five of these worlds at once, and a test rolls seven)
  return Object.assign(seen, { why: ref.breaks[0] && ref.breaks[0].why });
}
t('the crossing: fast enough a boulder flies over the gap and goes on to the gate', () => {
  for (const cm of [12, 16, 20, 25, 30, 35, 40]) { const r = crossing(cm); assert.ok(r.over && !r.dropped && r.why === 'gate', `${cm} cm: ${JSON.stringify(r)}`); }
  for (const [height, cms] of [[0.5, [14, 25, 40]], [1.5, [28, 34, 40]]]) for (const cm of cms) { const r = crossing(cm, false, undefined, height); assert.ok(r.over && !r.dropped && r.why === 'gate', `height ${height}, ${cm} cm: ${JSON.stringify(r)}`); }
});
t('the crossing on tables that are not twice as long as wide: under the other lane\'s gap there is room for a boulder', () => {
  for (const [hx, hy] of [[0.7, 0.5], [0.75, 0.75], [0.55, 0.55]]) for (const cm of [14, 28]) {
    const r = crossing(cm, false, { planes: [M.room.tablePlane(Object.assign({}, TABLE, { hx, hy }))] }); assert.strictEqual(r.why, 'gate', `${2 * hx} x ${2 * hy} m, ${cm} cm: ${JSON.stringify(r)}`);
  }
});
t('a slow boulder that drops, rolls a little uphill and turns does not fall asleep there: it goes on down to the gate', () => {
  for (const [hx, hy, cm] of [[0.7, 0.35, 6], [0.7, 0.35, 10], [0.55, 0.275, 6], [1.2, 0.4, 6]]) { const r = crossing(cm, false, { planes: [M.room.tablePlane(Object.assign({}, TABLE, { hx, hy }))] }); assert.strictEqual(r.why, 'gate', `${2 * hx} x ${2 * hy} m, ${cm} cm: ${JSON.stringify(r)}`); }
});
t('the crossing: too slow it drops into the other side\'s lane; uphill along it and through its gap it comes back into its own', () => {
  const s = crossing(8); assert.ok(s.dropped && !s.over, `8 cm: ${JSON.stringify(s)}`);
  const h = crossing(20, false, undefined, 1.5); assert.ok(h.dropped && !h.over && h.why === 'gate', `a high course asks for more, 20 cm: ${JSON.stringify(h)}`);
  for (const height of [1, 1.5]) { const r = crossing(2, true, undefined, height); assert.ok(r.dropped && !r.over && r.home && r.why === 'gate', `height ${height}: ${JSON.stringify(r)}`); }
});
t('a boulder that rolls down to its own gate breaks there: 0.3 of the damage, no gold, and never the last of the gate', () => {
  const roll = (gate) => {
    const ref = started('crossing'); ref.rules.set('meteor', 0); build(ref, 0); ref.rules.s.gates[0] = gate; ref.flick(0, 4 / 70); const gold = ref.rules.s.gold[0];
    let i = 0; for (; i < 60 * 12 && !ref.breaks.length; i++) run(ref, 1 / 60);
    assert.strictEqual(ref.breaks.length, 1, 'it does not lie there'); assert.strictEqual(ref.breaks[0].why, 'gate'); assert.strictEqual(ref.rules.s.gates[1], 100); assert.strictEqual(ref.rules.s.hits[0], 0);
    assert.ok(ref.rules.s.gold[0] - gold < 30, 'no gold for it'); return ref.rules.s.gates[0];
  };
  const left = roll(100); assert.ok(left < 98 && left > 80, `${left}`); assert.strictEqual(roll(3), 1); assert.strictEqual(roll(1), 1);
  const ref = started('crossing'); assert.ok(Math.abs(ref.rules._gateDamage(0, 1, 1) * 0.3 - ref.rules.ownGate(0, 1, 0)) < 1e-9);
});
for (const map of ['switchbacks', 'fork', 'spiral']) for (const [l, w] of [[1.2, 0.6], [2.4, 1.0]]) t(`${map}, ${l} x ${w} m: with the giants and columns solid, a boulder rolls the whole lane, through the broken gate and into the ear`, () => {
  const ref = started(map, { planes: [M.room.tablePlane(Object.assign({}, TABLE, { hx: l / 2, hy: w / 2 }))] });
  ref.rules.s.gates[1] = 0; run(ref, 0.1); launch(ref, 0);
  assert.ok(steer(ref, 0, 60, () => { ref.bellies.left = [0, 0]; return ref.breaks.length > 0; })); assert.deepStrictEqual(ref.breaks.map((b) => b.why), ['ear']);      // (over a sleeping belly: off a risen one it jumps)
});
t('the big hands\' posts are solid on the host, on every map', () => {
  for (const { id } of K.MAPS) { const ref = started(id), want = require('./post.js').postSolids(ref.course); assert.ok(want.length >= 2); for (const w of want) assert.ok(ref.world.fixtures.some((f) => f.p.every((v, i) => Math.abs(v - w.p[i]) < 1e-9) && f.size[2] === w.size[2]), id); }
});
t('the double spiral: the stone screw carries a boulder up to its start, for everybody alike, in the time it takes to be made; the next one too, while the last still rolls', () => {
  const N = require('./net.js'), S = require('./screw.js'), R = 0.015, ref = started('spiral'), c = ref.course, r = ref.rules, w = S.screwOf(c, 0), pad = K.padAt(c, 0, R); r.set('build', 20); ref.command('again'); let seen = 0, last = null;
  const pages = () => { const u = N.pack(ref.pack()), buf = new DataView(u.buffer, u.byteOffset, u.byteLength), [a, b] = [0, 1].map(() => N.unpack(buf)); assert.deepStrictEqual(a, b); return a; }, rides = (s) => s.items.filter((x) => x.i === 60021);
  for (let i = 0; r.s.boulders[0].state === 'building'; i++) {
    assert.ok(i < 60 * 20.2, 'not longer than it takes to be made'); const s = pages(), [it] = rides(s), f = r.built(0, ref.t); assert.strictEqual(!!it, f > S.SCREW.MADE); assert.strictEqual(ref.boulderBody(0), null); assert.ok(ref.moving() || !it);
    if (it) { seen++; assert.ok(it.kind === N.KIND.boulder && it.p[2] > w.z0 && it.p[2] < w.z1 + R + 1e-4); if (last) assert.ok((it.p[2] >= last[2] - 1e-6 || f > S.SCREW.TOP) && Math.hypot(...it.p.map((v, j) => v - last[j])) < 0.004, 'no jump'); last = it.p; }
    run(ref, 1 / 60);
  }
  assert.ok(seen > 60 * 9 && Math.hypot(...last.map((v, j) => v - pad[j])) < 0.002, 'it ends on its pad'); assert.ok(ref.t - r.s.boulders[0].since < 0.1);
  run(ref, 0.1); assert.ok(ref.boulderBody(0) && !rides(pages()).length, 'there the flick finds it');
  r.set('next', 'flick'); launch(ref, 0, 0.2); r.s.next[0].since = ref.t - 0.6 * r.s.next[0].build; const it = pages().items.filter((x) => x.kind === N.KIND.boulder && x.side === 0); assert.deepStrictEqual(it.map((x) => x.i), [0, 60021], 'the rolling one first');
  const shaft = ref.world.fixtures.some((f) => f.kind === 'scenery' && Math.hypot(f.p[0] - w.x, f.p[1] - w.y) < 1e-6); assert.strictEqual(shaft, !!require('./land.js').landscape(c.table, 'spiral', c.height), 'the shaft is solid');
  const s = started('s'); s.rules.s.boulders[0].since = s.t - 0.6 * s.rules.s.boulders[0].build; assert.ok(!rides(s.pack()).length, 'no other map has one');
});
t('on a high course a boulder that is steered well comes down every map to the gate (headset run 4)', () => {
  for (const m of K.MAPS) {
    const ref = referee(); run(ref, 0.1); ref.command('map', { id: m.id }); ref.command('set', { id: 'height' }); while (ref.rules.s.set.height !== 1.5) assert.ok(ref.command('set', { id: 'height' }));
    const tab = M.room.tables(ref.realRoom(), K.MIN_TABLE).find((x) => x.ok); ref.command('page', { id: 'tables' }); assert.ok(ref.command('table', { id: tab.id })); ref.command('start'); launch(ref, 0, m.id === 'crossing' ? 3 : 0.5);      // (its jump asks for a strong pull)
    assert.ok(steer(ref, 0, 90, () => ref.breaks.length > 0), `${m.id}: it never arrived`); assert.strictEqual(ref.breaks[0].why, 'gate', m.id); made.pop().destroy();
  }
});

// (the pages glide a thing from where the last packet had its number to where this one has it: one number for two things makes them jump)
t('everything the host sends has a number of its own, whatever else is there, and no two kinds ever share one', () => {
  const whose = new Map(), q = [0, 0, 0, 1];
  for (const map of K.MAPS.map((m) => m.id)) {
    const ref = started(map), c = ref.course, p = c.lanes[0].main[5], body = { p, q }, id = () => ref.newId(); launch(ref, 0); launch(ref, 1); const split = ref.split(1, () => true); assert.ok(split);
    for (const k of [0, 1]) { c.traps[1 - k].forEach((x, i) => { ref.rules.trap(k, i, x.p); ref.rules.aim(ref.rules.s.traps.length - 1, x.at - 0.2, 0, x.p); }); ref.rules.s.owls = ref.rules.s.owls.concat(ref.rules.s.perches[k].map((_, i) => ({ side: k, i, kind: 'sleeper' }))); }
    if (c.bellies.some(Boolean)) ref.bellies.up = [0.5, 0.5]; for (let i = 0; i < 64; i++) ref.owls.pebbles.push({ b: { p, q }, kind: 'sleeper', side: 0, t: 0, time: 1, was: p, v: [0, 0, 0], i: 60420 + i }); for (let i = 0; i < 40; i++) ref.ruins.push({ kind: 'fixed', p, q });
    for (const k of [0, 1]) { const x = c.traps[1 - k]; ref.rules.s.traps = ref.rules.s.traps.filter((y) => y.side !== k || y.i); ref.blocks.push({ id: id(), kind: 'trap', side: k, n: 0, body: { p: x[0].p.slice(), q } }, { id: id(), kind: 'trunk', side: k, hp: 100, p, q, log: {}, at: { a: 0 } }, { id: id(), kind: 'ramp', side: k, hp: 100, p, q, slab: {}, fist: { a: 0 } }, { id: id(), kind: 'stone', side: k, n: 0, body }, { id: id(), kind: 'loose', side: k, hp: 100, body }); }
    const items = ref.pack().items; assert.strictEqual(new Set(items.map((x) => x.i)).size, items.length, `${map}: ${items.filter((x, n) => items.findIndex((y) => y.i === x.i) !== n).map((x) => x.i)} twice`);
    for (const x of items.filter((x) => x.i >= 50000)) { if (!whose.has(x.i)) whose.set(x.i, x.kind); assert.strictEqual(whose.get(x.i), x.kind, `${map}: ${x.i} is a ${Object.keys(N.KIND)[x.kind]} and a ${Object.keys(N.KIND)[whose.get(x.i)]}`); }
    ref.destroy(); made = made.filter((x) => x !== ref);
  }
  const seen = new Set(whose.values()); for (const kind of ['ruin', 'mark', 'mill', 'small', 'spin', 'swing', 'punch', 'owl', 'pebble', 'belly']) assert.ok(seen.has(N.KIND[kind]), `no ${kind} was sent`);
});
// ---- step 2 (2026-12-23): blocks real from the grab, gold from the sky, mossy hands
const N2 = require('./net.js'), Q2 = M.physics.quat;
const grab = (ref, kind, to, secs = 0.8) => { const tray = add(ref.course.trays[1][kind], [0, 0, TRAY.H]); run(ref, secs, (s) => [hand('p1-right', 1, s < 0.1 ? tray : s < 0.25 ? add(tray, [0, 0, 0.32]) : s < 0.45 ? [to[0], to[1], Math.max(to[2], ref.course.table.z + 0.35)] : to, true)]); return ref.blocks[ref.blocks.length - 1]; };
t('a fixed block is a real thing in the hand: it has a body, everybody sees where it would stand, and red where it may not', () => {
  const ref = started('s'), c = ref.course, blk = grab(ref, 'fixed', onLane(c, 0, 0.35)), of = (...k) => ref.pack().items.filter((x) => k.includes(x.kind));
  assert.ok(blk.body && blk.kind === 'fixed'); assert.ok(Math.hypot(...onLane(c, 0, 0.35).map((v, i) => v - blk.body.p[i])) < 0.02, 'it follows the hand');
  assert.strictEqual(of(N2.KIND.ghost).length, 1); assert.strictEqual(of(N2.KIND.mark).length, 1); assert.ok(!ref.world.fixtures.includes(blk));
  run(ref, 0.3, () => [hand('p1-right', 1, onLane(c, 0, 0.05), true)]); assert.strictEqual(of(N2.KIND.refused).length, 1, 'over a start pad'); assert.strictEqual(of(N2.KIND.mark).length, 0);
  run(ref, 0.3, () => [hand('p1-right', 1, onLane(c, 0, 0.35), true)]); const m = of(N2.KIND.mark)[0]; run(ref, 0.1);
  assert.ok(!blk.body && ref.world.fixtures.includes(blk), 'let go it stands'); assert.ok(Math.hypot(...m.p.map((v, i) => v - blk.p[i])) < 0.003, 'where the outline was'); assert.strictEqual(of(N2.KIND.fixed)[0].i, blk.id);
});
t('a fixed block thrown onto a lane takes root where it lands, upright; one dropped from above does too', () => {
  for (const v of [[0, 0, 0], [0.5, 0.1, -0.4], [-0.6, 0, 0.3]]) {
    const ref = started('s'), c = ref.course, to = onLane(c, 0, 0.45, 0.25), blk = grab(ref, 'fixed', to);
    ref.holds.get('p1-right').v = v; const g = ref.holds.get('p1-right').blk; run(ref, 1 / 60, () => [hand('p1-right', 1, to, false)]); g.body.v = v.slice(); g.body.w = [3, 1, 2]; ref.world.wake(g.body);
    assert.ok(ref.blocks[0].body, 'in the air'); run(ref, 1.5);
    const at = blk.p && [0, 1].map((k) => K.locate(c, k, blk.p)).sort((a, b) => a.d - b.d)[0], end = ref.blocks.includes(blk) ? 'stands' : ref.rules.s.bursts.map((b) => b.kind).join();
    if (v[0] === 0) assert.strictEqual(end, 'stands', ref.rules.s.say);
    if (end === 'stands') { assert.ok(!blk.body && at.d < 0.04); assert.ok(Q2.rotate(blk.q, [0, 0, 1])[2] > 0.9, 'upright'); } else assert.match(end, /crumble/);
  }
});
t('a fixed block that misses the track crumbles where it comes to rest, on the table or the floor, and so does one that lands where none may stand: its gold comes back', () => {
  const ref = started('s'), c = ref.course; ref.scenery = []; ref.refreshFixtures();
  for (const to of [K.toCommon(c, [0, -c.table.hy + 0.02, 0.25]), K.toCommon(c, [0, -c.table.hy - 0.3, 0.05])]) {
    ref.rules.s.gold[1] = 60; const n = ref.rules.s.bursts.length; grab(ref, 'fixed', to); run(ref, 2.5, () => [hand('p1-right', 1, to, false)]);
    assert.strictEqual(ref.blocks.length, 0); assert.strictEqual(ref.rules.s.bursts.length, n + 1); assert.strictEqual(ref.rules.s.bursts[n].kind, 'crumble'); assert.ok(ref.rules.s.gold[1] >= 60 && ref.rules.s.gold[1] < 63, `${ref.rules.s.gold[1]}`); assert.strictEqual(ref.rules.s.events.at(-1).what, 'refund');
  }
  const said = []; ref.life = (x) => said.push(x); ref.rules.s.gold[1] = 60; const pad = onLane(c, 0, 0.05, 0.12), blk = grab(ref, 'fixed', pad); run(ref, 1 / 60, () => [hand('p1-right', 1, pad, false)]); if (ref.blocks.length) run(ref, 1.5);
  assert.ok(!ref.blocks.includes(blk)); assert.ok(ref.rules.s.gold[1] >= 60 && ref.rules.s.gold[1] < 63); assert.ok(said.some((x) => /may not stand/.test(x)) && !said.some((x) => /missed/.test(x)), said.join());
});
t('a fixed block that comes to rest leaning on the road\'s wall has landed on the road: it takes root there', () => {
  const ref = started('fork'), c = ref.course, l = c.lanes[0], h = K.locate(c, 0, K.along(l.main, l.cumMain, 0.2 * l.length)), blk = grab(ref, 'fixed', onLane(c, 0, 0.2, 0.2)); ref.holds.clear(); blk.fresh = false;
  const p = [h.x - h.dir[1] * 0.046, h.y + h.dir[0] * 0.046, h.z + 0.035]; blk.body.p = p; blk.body.v = [0, 0, 0]; ref.land(0.1); assert.ok(blk.body, 'not in passing'); ref.land(0.1); ref.land(0.1);
  assert.ok(ref.blocks.includes(blk) && !blk.body, ref.rules.s.say); assert.ok(K.locate(c, 0, blk.p).d < 0.02);
});
t('a block put back into its tray is paid back, once it has been let go it is not; one whose hand is lost from sight is not lost', () => {
  for (const kind of ['fixed', 'loose']) {
    const ref = started('s'), c = ref.course, tray = add(c.trays[1][kind], [0, 0, TRAY.H]); ref.rules.set('trickle', 0);
    run(ref, 0.8, (s) => [hand('p1-right', 1, s < 0.1 || s > 0.5 ? tray : add(tray, [0, 0, 0.2]), s < 0.7)]); assert.strictEqual(ref.rules.s.gold[1], 60, kind); assert.strictEqual(ref.blocks.length, 0);
  }
  const ref = started('s'), c = ref.course; ref.rules.set('trickle', 0); grab(ref, 'fixed', K.toCommon(c, [0.2, 0, 0.5])); run(ref, 0.1, () => []); assert.strictEqual(ref.rules.s.gold[1], 60, 'the hand was lost'); assert.strictEqual(ref.blocks.length, 0);
  grab(ref, 'loose', K.toCommon(c, [0, -0.33, 0.06])); run(ref, 0.8); const blk = ref.blocks[0], tray = add(c.trays[1].loose, [0, 0, TRAY.H]), at = blk.body.p.slice();
  run(ref, 1.2, (s) => [hand('p1-right', 1, s < 0.2 ? at : s < 0.5 ? add(at, [0, 0, 0.4]) : s < 0.8 ? add(tray, [0, 0, 0.3]) : tray, s < 1.1)]); assert.strictEqual(ref.rules.s.gold[1], 50, 'a used one is not paid back');
});
t('another hand can catch a fixed block in the air', () => {
  const ref = started('s'), c = ref.course, up = K.toCommon(c, [0.1, 0, 0.6]), blk = grab(ref, 'fixed', up); run(ref, 0.05, () => [hand('p1-right', 1, up, false)]);
  run(ref, 0.3, (s) => [hand('p0-left', 0, blk.body.p.slice(), s > 0.02)]); assert.ok([...ref.holds.keys()].includes('p0-left') && ref.blocks.includes(blk));
});
t('either side\'s boulder picks gold up by rolling over it, one that passes in the middle does not', () => {
  const ref = started('s'), c = ref.course, l = c.lanes[0]; ref.rules.set('meteor', 0); ref.rules.set('trickle', 0);
  const put = (sum) => { const at = K.locate(c, 0, onLane(c, 0, 0.5, 0)); ref.rules.s.nuggets = [{ n: 900, lane: 0, p: [at.x - at.dir[1] * 0.026, at.y + at.dir[0] * 0.026, at.z], sum, at: -9, down: true }]; };
  const roll = (k, off, u) => { build(ref, k); ref.flick(k, 0.05); const b = ref.boulderBody(k), at = K.locate(c, 0, K.along(l.main, l.cumMain, l.length * 0.5 - 0.05)); b.p = [at.x - at.dir[1] * off, at.y + at.dir[0] * off, at.z + 0.016]; b.v = [at.dir[0] * u, at.dir[1] * u, at.grade * u]; run(ref, 0.1 / u); ref.breakBoulder(k, 'worn'); };
  for (const [k, sum, u] of [[0, 20, 0.4], [1, 40, 0.4], [0, 10, 1.2]]) { put(sum); const g = ref.rules.s.gold[k]; roll(k, 0.024, u); assert.strictEqual(ref.rules.s.gold[k], g + sum, `side ${k} at ${u} m/s`); assert.strictEqual(ref.rules.s.nuggets.length, 0); }
  put(40); roll(0, 0, 0.4); assert.strictEqual(ref.rules.s.nuggets.length, 1, 'passed by in the middle');
});
t('gold comes down during a match, on both lanes, and everybody hears of it', () => {
  const ref = started('fork'); ref.rules.set('meteor', 6); run(ref, 45); const N_ = ref.session.doc.tumble.nuggets;
  assert.ok(N_.length >= 2 && [0, 1].every((k) => N_.filter((n) => n.lane === k).length <= Ru.T.SKY.MOST), `${N_.length}`); assert.ok(new Set(N_.map((n) => n.lane)).size === 2); for (const n of N_) assert.ok(K.locate(ref.course, n.lane, n.p).d < 0.035);
});
t('moss grows over a hand held on their boulder, says when by the clock everybody shares, and keeps no shape: the pages lay it on the hand as it is now (moss.js), so it bends with the fingers; switched off, nothing happens', () => {
  const Mo = require('./moss.js'), joints = Array.from({ length: 25 }, (_, i) => [0.02 * (i % 5), 0.01 * Math.floor(i / 5), 0.003 * i]);
  const ref = started('s'); launch(ref, 0); const b = ref.boulderBody(0), h = () => { const p = b.p; return Object.assign(hand('p1-right', 1, add(p, [0, 0, -0.03]), false), { joints: joints.map((j) => add(j, p)) }); };
  ref.session.serverNow = () => 7e6;
  ref.rules.set('moss', 0); run(ref, 0.4, () => [h()]); assert.ok(!ref.rules.isNumb('p1-right', ref.t)); ref.rules.set('moss', 10);
  run(ref, 0.4, () => [h()]); const n = ref.session.doc.tumble.numb['p1-right']; assert.ok(n); assert.deepStrictEqual([n.from, n.secs], [7e6, 10]); assert.ok(!('shape' in n), 'the fingers are not kept');
  assert.ok(Mo.mossCover(n, 7e6 + 5000).every((v) => v === 1)); assert.ok(Mo.mossCover(n, 7e6 + 10000).every((v) => v === 0), 'off when the hand is free again');
});
// ---- map features (step 3, 2026-12-23)
t('a worn boulder that rolls through the dew pool shines again, once; one that passes in the middle of the lane does not', () => {
  const ref = started('spiral'), c = ref.course, l = c.lanes[0], d = c.dew[0], at0 = K.locate(c, 0, d.p).at; build(ref, 0); ref.flick(0, 0.05);
  const roll = (off, u) => { const b = ref.boulderBody(0), at = K.locate(c, 0, K.along(l.main, l.cumMain, at0 - 0.05)); b.p = [at.x - at.dir[1] * off, at.y + at.dir[0] * off, at.z + 0.016]; b.v = [at.dir[0] * u, at.dir[1] * u, at.grade * u]; ref.rules.s.boulders[0].hp = 50; run(ref, 0.1 / u); return ref.rules.s.boulders[0].hp; };
  assert.strictEqual(roll(0, 0.4), 50, 'in the middle'); const fast = roll(0.02, 1.2); assert.ok(fast > 60 && fast <= 50 + Ru.T.DEW.HEAL, `a fast one too, also if it grazes the wall there: ${fast}`); assert.strictEqual(roll(0.02, 0.4), 50, 'once');
});
t('the giant\'s breath pushes a boulder and a loose block on the lane before its gate to the far wall, the stick can hold against it, and between two breaths nothing pushes', () => {
  const ref = started('crossing'), c = ref.course, S = c.snore[0], l = c.lanes[1], mid = K.locate(c, 1, K.along(l.main, l.cumMain, (S.from + S.to) / 2)), far = (p) => (p[0] - mid.x) * S.push[0] + (p[1] - mid.y) * S.push[1]; build(ref, 1); ref.flick(1, 0.05);
  const blow = (what, tilt) => {
    const b = ref.boulderBody(1); b.p = [mid.x, mid.y, mid.z + 0.016]; b.v = [0, 0, 0]; b.w = [0, 0, 0]; let most = 0;
    for (let i = 0; i < 40; i++) { ref.rules.breathe = () => false; ref.rules.s.snore = what && { side: 0, what, n: 1 }; const ax = ref.stickAxes(1); ref.sticks[1].tilt = tilt ? [ax.f, ax.r].map((a) => -tilt * (a[0] * S.push[0] + a[1] * S.push[1])) : [0, 0]; run(ref, 1 / 60); most = Math.max(most, far(b.p)); } return most;
  };
  assert.ok(blow('out') > 0.02, 'to the wall'); assert.ok(blow('in') < 0.008); assert.ok(blow(null) < 0.008); assert.ok(blow('out', 1) < 0.012, 'held with the stick');
  ref.rules.s.snore = null; ref.breakBoulder(1, 'worn'); const put = add([mid.x, mid.y, mid.z], [-0.025 * S.push[0], -0.025 * S.push[1], 0.02]); carry(ref, 1, c.trays[1].loose, put); run(ref, 0.5); const blk = ref.blocks[0]; assert.ok(blk, 'a loose block'); assert.ok(far(blk.body.p) < -0.01, `it lies ${far(blk.body.p)}, let go at ${put}, now ${blk.body.p}`);
  ref.rules.s.snore = { side: 1, what: 'out', n: 2 }; run(ref, 1); assert.ok(far(blk.body.p) < -0.01, 'the other giant'); ref.rules.s.snore = { side: 0, what: 'out', n: 3 }; run(ref, 1); assert.ok(far(blk.body.p) > 0.02, `${far(blk.body.p)}`); assert.ok(K.locate(c, 1, blk.body.p).d < 0.04, 'and it stays on the lane');
});
t('map features off: even the slowest boulder rolls over the crossing\'s bridge to the gate, and the other side\'s goes through below, also on the smallest table and a low course', () => {
  for (const [cm, size, height] of [[2, [0.7, 0.35], 1], [12, [0.7, 0.35], 1], [40, [0.7, 0.35], 1], [2, [0.55, 0.275], 0.5], [14, [0.55, 0.275], 0.5], [14, [1.2, 0.5], 1.5]]) {
    const ref = started('crossing', { planes: [M.room.tablePlane(Object.assign({}, TABLE, { hx: size[0], hy: size[1] }))] }, height), label = `${cm} cm, ${size}, height ${height}`; ref.command('end'); ref.command('set', { id: 'features' }); assert.ok(!ref.course.jumps[0]); assert.ok(ref.command('start')); build(ref, 0); ref.flick(0, cm / 70); let dropped = false;
    for (let i = 0; i < 60 * 40 && !ref.breaks.length; i++) { const b = ref.boulderBody(0); if (!ref.spot(0, b.p).own) dropped = true; run(ref, 1 / 60); }
    assert.ok(!dropped && ref.breaks[0] && ref.breaks[0].why === 'gate', `${label}: ${dropped} ${ref.breaks[0] && ref.breaks[0].why}`); made.pop().destroy();
  }
});
// ---- the millstone on the fork (2026-12-23)
const around = (c, p) => { const m = c.mill.p; return { r: Math.hypot(p[0] - m[0], p[1] - m[1]), a: Math.atan2(p[1] - m[1], p[0] - m[0]) }; }, apart = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
t('the millstone turns during a match, for everybody the same, and stands still before it', () => {
  const ref = started('fork'), mill = () => ref.pack().items.find((x) => x.kind === N2.KIND.mill), turn = () => { const q = mill().q; return 2 * Math.atan2(q[2], q[3]); };
  const a = turn(); run(ref, 1); assert.ok(Math.abs(apart(turn(), a) - ref.course.mill.spin) < 0.03, `${apart(turn(), a)}`); assert.ok(ref.moving(), 'so it is sent'); ref.command('end'); const b = turn(); run(ref, 0.5); assert.strictEqual(turn(), b);
});
t('a fixed block on the millstone rides round with it, turned with it, and stands fast there: a boulder that rolls into it is stopped, and can break it', () => {
  const ref = started('fork'), c = ref.course, m = c.mill, n = ref.world.fixtures.length, at = [m.p[0] + 0.03, m.p[1], m.p[2] + 0.02]; assert.ok(ref.plant(0, at, 0.3)); run(ref, 0.05);
  const b = ref.blocks[0], yaw = () => 2 * Math.atan2(b.q[2], b.q[3]), p0 = around(c, b.p), y0 = yaw(), z0 = b.p[2]; run(ref, 3); const p1 = around(c, b.p), by = m.spin * 3;
  assert.ok(Math.abs(p1.r - p0.r) < 0.001 && Math.abs(apart(p1.a, p0.a + by)) < 0.03, `round: ${apart(p1.a, p0.a)} of ${by}`); assert.ok(Math.abs(apart(yaw(), y0 + by)) < 0.03); assert.ok(Math.abs(b.p[2] - z0) < 1e-6); assert.ok(ref.pack().items.some((x) => x.i === b.id && x.p[0] === b.p[0]));
  assert.ok(!ref.world.fixtures.some((f) => f === b), 'the still world is not built again for it');
  build(ref, 0); ref.flick(0, 0.05); const B = ref.boulderBody(0), x = Q2.rotate(b.q, [1, 0, 0]), hit = (u) => { B.p = [b.p[0] - x[0] * 0.045, b.p[1] - x[1] * 0.045, m.p[2] + 0.0155]; B.v = [x[0] * u, x[1] * u, 0]; B.w = [-B.v[1] / 0.015, B.v[0] / 0.015, 0]; ref.rules.s.boulders[0].hp = 100; run(ref, 0.3); const d = [B.p[0] - b.p[0], B.p[1] - b.p[1]]; return d[0] * x[0] + d[1] * x[1]; };
  assert.ok(hit(0.3) < 0, 'stopped'); assert.strictEqual(ref.blocks.length, 1); hit(2.5 * ref.full(0)); assert.strictEqual(ref.blocks.length, 0, 'broken'); assert.strictEqual(ref.world.bodies.filter((y) => y.kinematic).length, 0); const r0 = around(c, ref.ruins[0].p).a; run(ref, 1); assert.ok(Math.abs(apart(around(c, ref.ruins[0].p).a, r0 + m.spin)) < 0.03, 'its ruins ride on');
});
// the plaza's corners beside it, which no road crosses, rise to the wall (2026-12-25): flat, they held a boulder nobody steers
for (const [l, w, h] of [[1.2, 0.6, 1], [1.4, 0.7, 0.5], [1.4, 0.7, 1.5], [2.4, 0.8, 1], [1.5, 1.5, 1]]) t(`the fork, ${l} x ${w} m, height ${h}: a boulder left in a corner of the plaza rolls out of it, a loose block stays`, () => {
  const ref = started('fork', { planes: [M.room.tablePlane(Object.assign({}, TABLE, { hx: l / 2, hy: w / 2 }))] }, h), c = ref.course, pz = c.plazas[0], r = 0.0155, banks = c.fixtures.filter((f) => f.bank); assert.ok(banks.length > 20); ref.rules.s.set.meteor = 0; ref.rules.s.nuggets = [];
  const over = (p) => { const [x, y] = K.fromCommon(c, p); return banks.find(({ bank: P }) => P.every((a, i) => { const e = P[(i + 1) % P.length]; return (e[0] - a[0]) * (y - a[1]) - (e[1] - a[1]) * (x - a[0]) >= 0; })); };
  const all = []; for (let u = 0.006 + r; u < pz.size[0] - 0.006 - r; u += 0.003) for (let v = 0.006 + r; v < pz.size[1] - 0.006 - r; v += 0.003) { const p = K.toCommon(c, [pz.u - pz.size[0] / 2 + u, pz.v - pz.size[1] / 2 + v, pz.z]), f = over(p); if (f) all.push([p[0], p[1], c.table.z + Math.max(...f.bank.map((q) => q[2])) + r]); }
  assert.ok(all.length, 'a corner a boulder fits in'); build(ref, 0);
  for (let i = 0; i < all.length; i += Math.max(1, all.length / 16)) {
    const p = all[Math.floor(i)]; if (!ref.rolling(0)) { ref.rules.s.boulders[0].since = -1e3; run(ref, 0.05); ref.flick(0, 0.05); }
    const B = ref.boulderBody(0); B.p = p.slice(); B.v = [0, 0, 0]; B.w = [0, 0, 0]; ref.world.wake(B);
    assert.ok(until(ref, 4, () => ref.rolling(0) !== B || !over(B.p)), `it stays at ${K.fromCommon(c, B.p).map((v) => v.toFixed(3))}`);
  }
  if (all.length < 40) return;                                                // (on the smallest tables a block is wider than the corner)
  const high = all.reduce((a, b) => (b[2] > a[2] ? b : a)); carry(ref, 1, c.trays[1].loose, [high[0], high[1], high[2] + 0.005]); run(ref, 1); const L = ref.blocks.find((b) => b.body && !b.log); assert.ok(L, 'it lies there'); const a = L.body.p.slice(); run(ref, 3); assert.ok(Math.hypot(L.body.p[0] - a[0], L.body.p[1] - a[1]) < 0.002 && over(L.body.p), `it slid ${(Math.hypot(L.body.p[0] - a[0], L.body.p[1] - a[1]) * 1000).toFixed(1)} mm`);
});
t('a loose block rides on the millstone and a boulder left on it does not stay there', () => {
  const ref = started('fork'), c = ref.course, m = c.mill; carry(ref, 1, c.trays[1].loose, [m.p[0] + 0.03, m.p[1], m.p[2] + 0.02]); run(ref, 0.6); const L = ref.blocks[0]; assert.ok(L); const a = around(c, L.body.p); run(ref, 2); const b = around(c, L.body.p);
  assert.ok(Math.abs(apart(b.a, a.a + 2 * m.spin)) < 0.15 && Math.abs(b.r - a.r) < 0.006, `${apart(b.a, a.a)} of ${2 * m.spin}`); ref.drop(L);
  build(ref, 0); for (const r of [0.004, 0.04]) { ref.flick(0, 0.05); const B = ref.boulderBody(0); B.p = [m.p[0] + r, m.p[1], m.p[2] + 0.0155]; B.v = [0, 0, 0]; B.w = [0, 0, 0]; let far = 0; run(ref, 14, () => { const b = ref.boulderBody(0); if (b) far = Math.max(far, around(c, b.p).r); return []; }); assert.ok(far > m.r, `from ${r} it never left it`);      // (nobody steers it: later it may well roll over it again)
    assert.ok(!ref.breaks.some((x) => x.why === 'stuck')); if (ref.boulders[0]) ref.breakBoulder(0, 'worn'); build(ref, 0); }
});
t('loose blocks ride round on the millstone smoothly, also a stack, a pair and one that comes to the wall', () => {
  const ref = started('fork'), m = ref.course.mill;
  const smooth = (label, spots, rides) => {
    const B = spots.map(([x, y, z]) => { const body = Object.assign(M.physics.makeBox({ size: Ru.BLOCK.loose.slice(), density: 4000, friction: { s: 0.35, k: 0.3 }, restitution: 0.1, p: [m.p[0] + x, m.p[1] + y, m.p[2] + z], q: [0, 0, 0, 1] }), { round: 0.0015 }), b = { id: ref.newId(), kind: 'loose', side: 0, hp: 100, size: Ru.BLOCK.loose.slice(), free: 0, body: ref.world.add(body) }; ref.blocks.push(b); return b; });
    run(ref, 1); const from = B.map((b) => around(ref.course, b.body.p)), last = B.map(() => []); let most = 0;
    run(ref, 5, () => { B.forEach((b, i) => { const q = last[i]; q.push(b.body.p.slice()); if (q.length > 3) q.shift(); if (q.length === 3) most = Math.max(most, Math.hypot(...[0, 1, 2].map((j) => q[2][j] - 2 * q[1][j] + q[0][j]))); }); return []; });
    assert.ok(most < 0.001, `${label}: a jump of ${(most * 1000).toFixed(2)} mm from one picture to the next`);
    B.forEach((b, i) => { const at = around(ref.course, b.body.p); assert.ok(at.r < m.r && (!rides || (Math.abs(at.r - from[i].r) < 0.002 && Math.abs(apart(at.a, from[i].a + 5 * m.spin)) < 0.03)), `${label}, ${i}: from ${JSON.stringify(from[i])} to ${JSON.stringify(at)}`); });
    for (const b of B) ref.drop(b);
  };
  for (const r of [0.01, 0.03, 0.06, 0.074]) smooth(`${r}`, [[r, 0, 0.0135]], true); smooth('a stack', [0, 1, 2].map((i) => [0.03, 0, 0.0135 + 0.026 * i]), true); smooth('a pair', [[0.03, 0, 0.0135], [0.03, 0.0252, 0.0135]], true);
  for (const a of [0, 1.2, 2.4, 3.6, 4.8]) for (const r of [0.08, 0.086]) smooth(`to the wall, ${r} at ${a}`, [[r * Math.cos(a), r * Math.sin(a), 0.0135]], false);
});
t('the millstone is fair: unsteered, both sides\' boulders come through the fork to the gate, in about the same time', () => {
  const time = [0, 1].map((k) => { let sum = 0; for (const cm of [10, 16, 24]) { const ref = started('fork'); build(ref, k); ref.flick(k, cm / 70); const t0 = ref.t; until(ref, 25, () => ref.breaks.length > 0); assert.strictEqual(ref.breaks[0] && ref.breaks[0].why, 'gate', `side ${k}, ${cm} cm`); sum += ref.breaks[0].t - t0; made.pop().destroy(); } return sum / 3; });
  assert.ok(Math.abs(time[0] - time[1]) < 0.25 * Math.max(...time), `${time}`);
});
// ---- the crumbling bridge on the fork (2026-12-23)
const cross3 = (ref, k = 0) => { for (let i = 0; i < 3; i++) { build(ref, k); ref.flick(k, 16 / 70); const n = ref.breaks.length; until(ref, 12, () => ref.breaks.length > n); assert.strictEqual(ref.breaks[n].why, 'gate'); ref.rules.s.gates = [100, 100]; assert.strictEqual(ref.rules.s.bridges[k], i + 1); } };
t('three boulders over the fork\'s bridge break it: the next one falls through and is lost, the long road still leads to the gate, and the other side\'s bridge stands', () => {
  const ref = started('fork'), c = ref.course, n = c.fixtures.length; cross3(ref); run(ref, 0.05); assert.strictEqual(ref.rules.s.bridges[1], 0); const has = (k) => ref.world.fixtures.some((f) => f.bridge && f.side === k); assert.ok(!has(0) && has(1)); assert.strictEqual(c.fixtures.length, n);
  build(ref, 0); ref.flick(0, 16 / 70); const m = ref.breaks.length; until(ref, 12, () => ref.breaks.length > m); const b = ref.breaks[m], at = K.locate(c, 0, b.p); assert.strictEqual(b.why, 'lost'); assert.ok(at.at > c.bridge[0].from - 0.02 && at.at < c.bridge[0].to + 0.02, `lost at ${at.at}`); assert.ok(b.p[2] < at.z, 'under the road');
  build(ref, 0); ref.flick(0, 0.05); const l = c.lanes[0], B = ref.boulderBody(0), p = K.along(l.side, l.cumSide, l.sideLength * 0.6); B.p = [p[0], p[1], p[2] + 0.017]; B.v = [0, 0, 0]; B.w = [0, 0, 0]; until(ref, 15, () => ref.breaks.length > m + 1); assert.strictEqual(ref.breaks[m + 1].why, 'gate');
  ref.command('end'); ref.command('start'); run(ref, 0.1); assert.ok(has(0), 'whole again in the next match');
});
t('a block on the bridge goes down with it, and none can be placed where it was', () => {
  const ref = started('fork'), c = ref.course, l = c.lanes[0], B = c.bridge[0], p = K.along(l.main, l.cumMain, (B.from + B.to) / 2); assert.ok(ref.plant(1, [p[0], p[1], p[2] + 0.02], 0)); run(ref, 0.05); assert.strictEqual(ref.blocks.length, 1);
  for (let i = 0; i < 3; i++) ref.crackBridge(0); run(ref, 0.05); assert.strictEqual(ref.blocks.filter((b) => b.kind !== 'stone').length, 0); assert.ok(!ref.plant(1, [p[0], p[1], p[2] + 0.02], 0)); assert.strictEqual(ref.blocks.filter((b) => b.kind !== 'stone').length, 0); const q = K.along(l.main, l.cumMain, B.from - 0.04); assert.ok(ref.placing(1, [q[0], q[1], q[2] + 0.02], 0).why !== 'bridge');
});
t('a boulder that rocks to and fro on the bridge cracks it once, and one that breaks on it not at all', () => {
  const ref = started('fork'), c = ref.course, l = c.lanes[0], B = c.bridge[0], put = (d) => { const p = K.along(l.main, l.cumMain, d), b = ref.boulderBody(0); b.p = [p[0], p[1], p[2] + 0.0155]; b.v = [0, 0, 0]; b.w = [0, 0, 0]; ref.world.wake(b); run(ref, 1 / 60); };
  build(ref, 0); ref.flick(0, 0.05); run(ref, 1 / 60); put(B.from - 0.02); put((B.from + B.to) / 2); assert.strictEqual(ref.rules.s.bridges[0], 0); for (let i = 0; i < 3; i++) { put(B.to + 0.02); put((B.from + B.to) / 2); } assert.strictEqual(ref.rules.s.bridges[0], 1);
});
t('a boulder that takes the long road leaves the bridge whole; one that rolls over it cracks it', () => {
  for (const height of [1, 0.5]) for (const k of [0, 1]) {
    const ref = started('fork', undefined, height), c = ref.course, l = c.lanes[k], B = c.bridge[k]; build(ref, k); ref.flick(k, 0.05); run(ref, 1 / 60);
    // (from its pad down the main road, over the plaza and along the long road, to where that has joined the short one again)
    const b = ref.boulderBody(k), put = (p) => { b.p = [p[0], p[1], p[2] + 0.0155]; b.v = [0, 0, 0]; b.w = [0, 0, 0]; ref.world.wake(b); run(ref, 1 / 60); }; let side = 0;
    for (let d = 0.1; d < l.sideLength - 0.05; d += 0.03) { put(K.along(l.side, l.cumSide, d)); side += K.locate(c, k, b.p).side ? 1 : 0; } assert.ok(side > 5, 'it was on the long road');
    for (let d = B.to + 0.02; d < l.length - 0.05; d += 0.01) put(K.along(l.main, l.cumMain, d)); assert.strictEqual(ref.rules.s.bridges[k], 0, `side ${k}, height ${height}`);
    for (let d = B.from - 0.05; d < B.to + 0.05; d += 0.03) put(K.along(l.main, l.cumMain, d)); assert.strictEqual(ref.rules.s.bridges[k], 1); made.pop().destroy();
  }
});
// ---- a fallen bridge's stones: picked up and set back by hand (2026-12-23)
const fallen = (height, k = 0) => { const ref = started('fork', undefined, height); for (let i = 0; i < 3; i++) ref.crackBridge(k); run(ref, 2.5); return ref; };
const stonesOf = (ref, k = 0) => ref.blocks.filter((b) => b.kind === 'stone' && b.side === k).sort((a, b) => a.n - b.n);
const wallOf = (b) => add(b.body.p, Q.rotate(b.body.q, b.body.parts[b.body.parts.length - 1].p));      // (where a hand takes one)
// (taken from over the heap: one may have slid under the road, where a straight pull up jams it)
const carryStone = (ref, b, to, slot = 0) => { b.body.p = add(K.bridgeStone(ref.course, b.side, b.n).p, [0, 0, 0.15]); b.body.v = [0, 0, 0]; ref.world.wake(b.body); const w = wallOf(b), off = w.map((v, i) => v - b.body.p[i]), end = add(to, off), up = [w[0], w[1], Math.max(w[2], end[2]) + 0.12], over = [end[0], end[1], up[2]];
  const P = [w, w, up, over, end, end], secs = 3; run(ref, secs, (s) => { const f = Math.min(P.length - 1.001, (s / (secs - 0.3)) * (P.length - 1)), i = Math.floor(f); return [hand(`p${slot}-right`, slot, P[i].map((v, j) => v + (P[i + 1][j] - v) * (f - i)), s < secs - 0.05)]; }); };
for (const height of [1, 0.5, 1.5]) t(`a fallen bridge is four stones on the ground under it (height ${height})`, () => {
  const ref = fallen(height), S = stonesOf(ref), c = ref.course; assert.deepStrictEqual(S.map((b) => b.n), [0, 1, 2, 3]); assert.strictEqual(stonesOf(ref, 1).length, 0);
  for (const b of S) { const home = K.bridgeStone(c, 0, b.n); assert.ok(b.body.p[2] < c.table.z + 0.06 * Math.max(1, height) && b.body.p[2] > c.table.z, `${b.n}: ${b.body.p[2] - c.table.z} up`); assert.ok(Math.hypot(b.body.p[0] - home.p[0], b.body.p[1] - home.p[1]) < 0.06); assert.ok(b.body.p[2] < home.p[2] - 0.002, `${b.n} lies under the road`); }
  for (const b of S) for (const p of b.body.hulls.flat()) { const z = add(b.body.p, Q.rotate(b.body.q, p))[2] - c.table.z; assert.ok(z > -0.006, `${b.n} is ${(-z * 1000).toFixed(1)} mm in the table`); }
  assert.strictEqual(ref.pack().items.filter((it) => it.kind === N.KIND.stone).length, 4);
  build(ref, 0); ref.flick(0, 16 / 70); until(ref, 12, () => ref.breaks.length > 0); assert.strictEqual(ref.breaks[0].why, 'lost');
});
t('the stones set back by hand carry boulders again, two of them; one missing stone is still a hole; either player may do it', () => {
  const ref = fallen(1), c = ref.course, has = (n) => !ref.rules.gone(0, n) && (!ref.rules.gone(0) || ref.world.fixtures.some((f) => f.stone === n));
  for (const n of [1, 0, 2, 3]) {
    const b = stonesOf(ref).find((x) => x.n === n), home = K.bridgeStone(c, 0, n); carryStone(ref, b, add(home.p, [0.01, 0, 0.015]), n % 2); assert.ok(!stonesOf(ref).includes(b) && has(n), `stone ${n} lies in the road`);
    if (n === 2) { assert.ok(ref.rules.gone(0)); build(ref, 0); ref.flick(0, 16 / 70); until(ref, 12, () => ref.breaks.length > 0); assert.strictEqual(ref.breaks[0].why, 'lost', 'through the last hole'); assert.deepStrictEqual(stonesOf(ref).map((x) => x.n), [3]); run(ref, 1); }
  }
  assert.strictEqual(ref.rules.s.bridges[0], 1); assert.strictEqual(stonesOf(ref).length, 0);
  for (let i = 0; i < 2; i++) { build(ref, 0); ref.flick(0, 16 / 70); const n = ref.breaks.length; until(ref, 12, () => ref.breaks.length > n); assert.strictEqual(ref.breaks[n].why, 'gate'); ref.rules.s.gates = [100, 100]; }
  run(ref, 0.1); assert.ok(ref.rules.gone(0)); assert.strictEqual(stonesOf(ref).length, 4);
});
t('a stone put down elsewhere stays there; one that touches the barrier before a gate is back under its bridge', () => {
  const ref = fallen(1), c = ref.course, [a, b] = stonesOf(ref), away = K.toCommon(c, [0, -c.table.hy - 0.25, 0.1]); carryStone(ref, a, away); run(ref, 2); assert.ok(ref.blocks.includes(a) && Math.hypot(a.body.p[0] - away[0], a.body.p[1] - away[1]) < 0.3 && ref.rules.gone(0, 0)); assert.strictEqual(stonesOf(ref).length, 4);
  const l = c.lanes[0]; b.body.p = add(K.along(l.main, l.cumMain, l.length - 0.05), [0, 0, 0.02]); ref.world.wake(b.body); run(ref, 2); const S = stonesOf(ref); assert.strictEqual(S.length, 4); assert.ok(!S.includes(b)); assert.ok(Math.hypot(S[1].body.p[0] - K.bridgeStone(c, 0, 1).p[0], S[1].body.p[1] - K.bridgeStone(c, 0, 1).p[1]) < 0.06);
});
t('a stone lifted straight up from under its hole clicks in, also the keystone between the three that lie there already, on a low course too', () => {
  for (const height of [0.5, 1]) { const ref = fallen(height), home = (n) => K.bridgeStone(ref.course, 0, n); for (const n of [0, 1, 2]) { const b = stonesOf(ref).find((x) => x.n === n); b.body.p = home(n).p.slice(); assert.ok(ref.lay(b)); } run(ref, 0.5);
    const b = stonesOf(ref)[0], w = wallOf(b), d = home(3).p.map((v, i) => v - b.body.p[i]); run(ref, 1.5, (s) => [hand('p0-right', 0, w.map((v, i) => v + d[i] * Math.min(1, s)), true)]); assert.ok(!ref.rules.gone(0), `height ${height}`); assert.strictEqual(ref.holds.size, 0); }
});
t('a held stone shows its place in the road, and does not go in on top of a boulder', () => {
  const ref = fallen(1), c = ref.course, b = stonesOf(ref)[1], home = K.bridgeStone(c, 0, 1), w = wallOf(b); run(ref, 0.3, () => [hand('p0-right', 0, w, true)]);
  const mark = ref.pack().items.find((it) => it.kind === N.KIND.mark); assert.ok(mark && mark.val === 3 && Math.hypot(...mark.p.map((v, i) => v - home.p[i])) < 1e-6);
  build(ref, 1); ref.flick(1, 0.05); const B = ref.boulderBody(1); b.body.p = home.p.slice(); B.p = add(home.p, [0, 0, 0.012]); assert.ok(!ref.lay(b)); B.p = K.along(c.lanes[1].main, c.lanes[1].cumMain, 0.1); assert.ok(ref.lay(b));
});
t('an unfinished bridge can be rolled over by a boulder that is fast enough to jump what is missing; a slow one falls through; neither cracks it', () => {
  const over = (speed) => { const ref = fallen(1), c = ref.course, l = c.lanes[0], B = c.bridge[0]; for (const n of [0, 1, 2]) { const b = stonesOf(ref).find((x) => x.n === n); b.body.p = K.bridgeStone(c, 0, n).p.slice(); assert.ok(ref.lay(b)); }
    build(ref, 0); ref.flick(0, 0.05); run(ref, 0.05); const b = ref.boulderBody(0), p = K.along(l.main, l.cumMain, B.from - 0.03), q = K.along(l.main, l.cumMain, B.to), d = q.map((v, i) => v - p[i]), L = Math.hypot(...d); b.p = add(p, [0, 0, 0.0155]); b.v = d.map((v) => (v / L) * speed); b.w = [-b.v[1] / 0.015, b.v[0] / 0.015, 0]; ref.world.wake(b);
    let far = -9; until(ref, 3, () => { const x = ref.boulderBody(0); if (x) { const at = K.locate(c, 0, x.p); if (x.p[2] > at.z) far = Math.max(far, at.at - B.to); } return ref.breaks.length > 0; }); return { far, why: (ref.breaks[0] || {}).why, bridges: ref.rules.s.bridges[0], laid: ref.rules.s.laid[0] }; };
  const fast = over(1.6), slow = over(0.15); assert.ok(fast.far > 0.02 && fast.why !== 'lost', JSON.stringify(fast)); assert.strictEqual(slow.why, 'lost', JSON.stringify(slow)); for (const r of [fast, slow]) assert.deepStrictEqual([r.bridges, r.laid], [3, 7]);
});
t('the barrier leaves a stone alone that is held over its own place, also the one next to it', () => {
  for (const height of [0.5, 1, 1.5]) { const ref = fallen(height), c = ref.course; for (const b of stonesOf(ref)) { const h = K.bridgeStone(c, 0, b.n); for (const up of [0.03, 0.09, 0.15]) { b.body.p = add(h.p, [0.01, 0, up]); ref.wards(); assert.ok(ref.blocks.includes(b), `height ${height}, stone ${b.n}, ${up}`); } } }
});
t('the keystone cannot be the first stone: before another lies there it shows no place and does not stay in the road; as the second one it does, and the others go in after it', () => {
  const ref = fallen(1), c = ref.course, b = stonesOf(ref)[3], w = wallOf(b); run(ref, 0.3, () => [hand('p0-right', 0, w, true)]); assert.strictEqual(ref.holds.size, 1); assert.ok(!ref.pack().items.some((it) => it.kind === N.KIND.mark));
  b.body.p = K.bridgeStone(c, 0, 3).p.slice(); assert.ok(!ref.lay(b)); assert.ok(/keystone/.test(ref.rules.s.say)); assert.ok(ref.blocks.includes(b));
  run(ref, 0.3); const put = (n) => { const x = stonesOf(ref).find((q) => q.n === n); x.body.p = K.bridgeStone(c, 0, n).p.slice(); return ref.lay(x); }; assert.ok(put(1)); run(ref, 0.3);
  const s = stonesOf(ref).find((x) => x.n === 3); run(ref, 0.3, () => [hand('p0-right', 0, wallOf(s), true)]); assert.ok(ref.pack().items.some((it) => it.kind === N.KIND.mark && it.val === 5), 'its place shows'); run(ref, 0.1);
  assert.ok(put(3)); run(ref, 0.3); assert.ok(put(0)); assert.ok(ref.rules.gone(0)); const last = stonesOf(ref)[0]; carryStone(ref, last, add(K.bridgeStone(c, 0, 2).p, [0.01, 0, 0.015])); assert.ok(!ref.rules.gone(0), 'whole again, stone 2 last');
});
t('the match starts anew with whole bridges and no stones lying about', () => { const ref = fallen(1); ref.command('end'); run(ref, 0.1); assert.strictEqual(ref.blocks.length, 0); ref.command('start'); run(ref, 0.1); assert.strictEqual(ref.blocks.length, 0); assert.ok(!ref.rules.gone(0)); });
// ---- the traps (2026-12-23): the mouth with its round button (traps/mouth.js), and all that every kind shares
const Tr = require('./traps/base.js');
// side k's boulder on lane j's road, `back` m before `x` (spotOn) and `off` m beside the middle, rolling at v m/s
const rollAt = (ref, k, j, x, back, v, off = 0) => {
  if (ref.rules.s.boulders[k].state !== 'rolling') { build(ref, k); ref.flick(k, 0.05); }
  const s = K.spotOn(ref.course, j, x.at - back, off), b = ref.boulderBody(k); b.p = [s.p[0], s.p[1], s.p[2] + 0.0152]; b.v = [s.dir[0] * v, s.dir[1] * v, s.grade * v]; b.w = [-b.v[1] / 0.015, b.v[0] / 0.015, 0]; ref.world.wake(b); return b;
};
const rich = (ref, k) => { ref.rules.s.gold[k] = Ru.T.COST[Ru.ROW[ref.rules.s.pick[k].trap]] + 5; }, upTo = (x, h = 0.02) => [x.p[0], x.p[1], x.p[2] + h];
const buy = (ref, k, to, slot = k) => carry(ref, slot, ref.course.trays[k].trap, to);
// side k's trap in place i with its button `before` m before it and `off` m beside the middle -> its button
const setTrap = (ref, k, i, before = 0.12, off = 0) => { const x = ref.course.traps[1 - k][i], n = ref.rules.s.traps.length, b = Tr.buttonAt(ref.course, 1 - k, { i }, upTo(K.spotOn(ref.course, 1 - k, x.at - before, off)), []); assert.ok(b); ref.rules.trap(k, i, x.p); ref.rules.aim(n, b.at, b.off, x.p); return K.spotOn(ref.course, 1 - k, b.at, b.off); };
const whereOn = (ref, j, b) => K.locate(ref.course, j, b.p).at;
t('a trap costs a lot, is taken from its own tray and set in a marked place on the other side\'s road, for good; there is one for each place', () => {
  const ref = started('s'), c = ref.course, x = c.traps[1]; buy(ref, 0, upTo(x[2])); assert.strictEqual(ref.rules.s.traps.length, 0); assert.match(ref.rules.s.say, /gold/);
  rich(ref, 0); const g0 = ref.rules.s.gold[0]; buy(ref, 0, upTo(x[2])); assert.deepStrictEqual(ref.rules.s.traps.map((q) => [q.side, q.i, q.at]), [[0, 2, null]]); assert.ok(ref.rules.s.gold[0] < g0 - Ru.T.COST.mouth + 2); assert.strictEqual(ref.blocks.length, 0);
  rich(ref, 0); buy(ref, 0, upTo(x[2])); assert.strictEqual(ref.rules.s.traps.length, 1, 'that place is taken'); assert.ok(ref.rules.s.gold[0] >= Ru.T.COST.mouth, 'and it is paid back');
  for (const i of [0, 1]) { rich(ref, 0); buy(ref, 0, upTo(x[i])); } assert.strictEqual(ref.rules.s.traps.length, 3); rich(ref, 0); buy(ref, 0, upTo(x[0])); assert.strictEqual(ref.rules.s.traps.length, 3); assert.ok(ref.rules.s.gold[0] > Ru.T.COST.mouth, 'the tray is empty: nothing is paid');
});
t('while it is carried everybody sees it, and an outline where it would go; let go anywhere else it is back in its tray and paid back', () => {
  const ref = started('s'), c = ref.course, x = c.traps[0][0]; rich(ref, 1); const seen = new Set(); let mark = null;
  run(ref, 0.8, (s) => { for (const it of ref.pack().items) { seen.add(it.kind); if (it.kind === N.KIND.mark) mark = it; } const tray = add(c.trays[1].trap, [0, 0, TRAY.H]); return [hand('p1-right', 1, s < 0.1 ? tray : s < 0.3 ? add(tray, [0, 0, 0.3]) : upTo(x), true)]; });
  assert.ok(seen.has(N.KIND.trap)); assert.ok(mark && mark.val === 6 && Math.hypot(...mark.p.map((v, i) => v - x.p[i])) < 0.004); assert.ok(ref.rules.s.gold[1] < 20);
  run(ref, 0.6, (s) => [hand('p1-right', 1, [c.trays[1].trap[0], c.trays[1].trap[1], 1.2], s < 0.4)]); assert.strictEqual(ref.rules.s.traps.length, 0); assert.strictEqual(ref.blocks.length, 0); assert.ok(ref.rules.s.gold[1] >= Ru.T.COST.mouth);
  buy(ref, 1, upTo(c.traps[1][0])); assert.strictEqual(ref.rules.s.traps.length, 0, 'not on its own road');
});
t('its button lies on it until a hand slides it along the road before it: it never leaves the road, whatever the hand does, and is nothing the physics knows. Let go there it stays; let go on its trap it is back on it', () => {
  const ref = started('s'), c = ref.course, x = c.traps[1][1], to = K.spotOn(c, 1, x.at - 0.14, 0.012); rich(ref, 0); buy(ref, 0, upTo(x));
  const move = (from, at) => { let mark = null, held = false; const n = ref.world.bodies.length; run(ref, 0.8, (s) => { for (const it of ref.pack().items) { if (it.kind === N.KIND.mark) mark = it; if (it.kind === N.KIND.button) { held = true; const r = K.onRoad(c, 1, it.p); assert.ok(r.d < 0.0138 && it.p[2] - r.z > -0.001 && it.p[2] - r.z < 0.012 && r.at > x.at - 0.301 && r.at < x.at + 0.001, `off its road: ${r.d} ${it.p[2] - r.z} ${x.at - r.at}`); assert.strictEqual(ref.world.bodies.length, n); } } return [hand('p0-right', 0, s < 0.1 ? from : s < 0.3 ? add(from, [0, 0, 0.1]) : at, s < 0.7)]; }); return { mark, held }; };
  const off = move(upTo(x, 0.01), upTo(x, 0.3)); assert.ok(off.held); assert.strictEqual(ref.rules.s.traps[0].at, null, 'let go over its trap'); assert.strictEqual(ref.blocks.length, 0);
  const { mark } = move(upTo(x, 0.01), upTo(to, 0.25)); assert.strictEqual(mark.val, 7); const q = ref.rules.s.traps[0]; assert.ok(Math.abs(q.at - to.at) < 0.012 && Math.abs(q.off - to.off) < 0.001, `${q.at} ${q.off}`); assert.ok(Math.hypot(...mark.p.map((v, i) => v - K.spotOn(c, 1, q.at, q.off).p[i])) < 0.004);
  assert.ok(!move(upTo(to, 0.01), upTo(x)).held, 'set is set'); assert.strictEqual(ref.rules.s.traps[0].at, q.at);
});
t('a trap does not go where a fixed block stands on its place or on its way out, nor its button onto one', () => {
  const ref = started('fork'), c = ref.course, [x, y] = c.traps[1], s = x.out; assert.ok(ref.plant(1, upTo(s), Math.atan2(s.dir[1], s.dir[0]))); rich(ref, 0); buy(ref, 0, upTo(x)); assert.strictEqual(ref.rules.s.traps.length, 0); assert.match(ref.rules.s.say, /block/); assert.ok(ref.rules.s.gold[0] >= Ru.T.COST.mouth);
  buy(ref, 0, upTo(y)); assert.strictEqual(ref.rules.s.traps.length, 1); const b = K.spotOn(c, 1, y.at - 0.15); assert.ok(ref.plant(1, upTo(b), Math.atan2(b.dir[1], b.dir[0]))); assert.strictEqual(ref.aimAt(0, upTo(b)), null);
});
t('on every map, at every place: over the button the mouth opens, swallows the boulder, and spits it out further up the road, rolling and whole; it takes the same one only once', () => {
  for (const { id } of K.MAPS) for (let i = 0; i < 3; i++) {
    const ref = started(id), c = ref.course, x = c.traps[1][i]; if (x) {
      const label = `${id} ${i}`, q = setTrap(ref, 0, i); ref.rules.s.nuggets = []; ref.rules.s.set.meteor = 0; const b = rollAt(ref, 1, 1, q, 0.04, 0.3); let ate = null, out = null;
      const go = (s) => { const l = c.lanes[1], [P, cum] = l.side ? [l.side, l.cumSide] : [l.main, l.cumMain]; if (b.belly) return; const p = K.along(P, cum, whereOn(ref, 1, b) + 0.05), d = [p[0] - b.p[0], p[1] - b.p[1]], n = Math.hypot(...d) || 1; b.v[0] = (d[0] / n) * s; b.v[1] = (d[1] / n) * s; };
      until(ref, 4, () => out && ref.t - out.t > 0.3, () => { if (!ate) go(0.3); if (b.belly && !ate) ate = ref.t; if (ate && !b.belly && !out) out = { t: ref.t, at: whereOn(ref, 1, b), v: Math.hypot(...b.v) }; return []; });
      assert.ok(ate, `${label}: it was not swallowed`); assert.ok(out, `${label}: it did not come out`); assert.ok(Math.abs(out.t - ate - require('./traps/mouth.js').MOUTH.DOWN) < 0.1, `${label}: ${out.t - ate} s`); assert.ok(Math.abs(out.at - x.out.at) < 0.03, `${label}: ${out.at} ${x.out.at}`); assert.ok(out.v > 0.05);
      assert.strictEqual(ref.boulderBody(1), b, 'the same boulder'); assert.strictEqual(ref.rules.s.boulders[1].hp, Ru.T.BOULDER_HP, label);
      rollAt(ref, 1, 1, q, 0.04, 0.3); let far = 0; run(ref, 2.5, () => { go(0.3); far = Math.max(far, whereOn(ref, 1, b)); assert.ok(!b.belly, `${label}: twice`); return []; }); assert.ok(far > x.at + 0.03, `${label}: ${far}`); assert.strictEqual(ref.rules.s.traps[0].open, null, 'it does not even open for that one');
    }
    ref.destroy(); made = made.filter((r) => r !== ref);
  }
});
t('past the button nothing happens; the open mouth is nearly as wide as the road: slowly nobody gets past it, also along a wall, but fast one gets over it', () => {
  const ref = started('fork'), x = ref.course.traps[1][1], q = setTrap(ref, 0, 1, 0.12, -0.019), roll = (from, back, v, off) => { const b = rollAt(ref, 1, 1, from, back, v, off); let ate = false; run(ref, 0.7, () => { ate = ate || !!b.belly; return []; }); if (ate) ref.breakBoulder(1, 'worn'); return ate; }, open = () => { ref.rules.s.traps[0].open = ref.t - 0.5; };
  assert.ok(!roll(q, 0.05, 0.4, 0.024)); assert.strictEqual(ref.rules.s.traps[0].open, null, 'on the free side');
  for (const off of [0.0245, -0.0245, 0]) { open(); assert.ok(roll(x, 0.03, 0.3, off), `slowly, ${off} beside its middle`); open(); assert.ok(!roll(x, 0.06, 1.1 * ref.full(1), off), `fast, ${off} beside it`); }
});
test('the mouth: open it leaves only a thin strip along each wall, on every map; the hole a boulder comes out of is as big as a boulder', () => {
  const Ln = require('./land.js'); for (const m of K.MAPS) { const L = Ln.landscape({ hx: 0.7, hy: 0.35 }, m.id, 1), c = L.course; c.traps[1].forEach((y, i) => {
    const wide = Tr.trapShape(Ln.tools, L, Tr.newTrap(0, i, 'mouth'), true).parts.map((p, j) => { const s = j ? y.out : y, o = p.to.stone.p; let w = [0, 0]; for (let q = 0; q < o.length; q += 3) { const d = K.toCommon(c, o.slice(q, q + 3)), b = (d[1] - s.p[1]) * s.dir[0] - (d[0] - s.p[0]) * s.dir[1]; w = [Math.min(w[0], b), Math.max(w[1], b)]; } return w; });
    for (const b of wide[0]) assert.ok(Math.abs(b) > 0.036 && Math.abs(b) < K.C.LANE_W / 2 - 0.002, `${m.id} ${i}: ${wide[0]}`); for (const b of wide[1]) assert.ok(Math.abs(b) > 0.015 && Math.abs(b) < 0.024, `${m.id} ${i}: ${wide[1]}`);
  }); }
});
t('any boulder sets it off, also its owner\'s; a loose block over an open mouth is eaten', () => {
  const ref = started('s'), x = ref.course.traps[1][1], q = setTrap(ref, 0, 1); rollAt(ref, 0, 1, q, 0.04, 0.3); run(ref, 0.3); assert.ok(ref.rules.s.traps[0].open !== null);
  run(ref, 3.5); carry(ref, 1, ref.course.trays[1].loose, upTo(x, 0.03)); assert.strictEqual(ref.blocks.length, 1); run(ref, 0.5); ref.rules.s.traps[0].open = ref.t - 0.5; run(ref, 0.1); assert.strictEqual(ref.blocks.length, 0);
});
t('a boulder in the belly is in no danger and no danger; a match that ends then leaves nothing behind', () => {
  const ref = started('fork'), x = ref.course.traps[1][1]; setTrap(ref, 0, 1); ref.rules.s.traps[0].open = ref.t - 0.5; const b = rollAt(ref, 1, 1, x, 0.03, 0.3); assert.ok(until(ref, 1, () => !!b.belly)); run(ref, 0.5);
  assert.strictEqual(ref.rolling(1), null); assert.strictEqual(ref.world.bodies.length, 0); const it = ref.pack().items.find((y) => y.kind === N.KIND.boulder && y.side === 1), s = K.locate(ref.course, 1, it.p); assert.ok(it.p[2] < s.z - 0.01, 'its pages see it inside the road'); assert.ok(s.at < x.at - 0.02 && s.at > x.out.at);
  run(ref, 0.5, () => [{ id: 'p0-right', slot: 0, points: [{ name: 'palm', x: it.p[0], y: it.p[1], z: it.p[2] + 0.03 }] }]); assert.deepStrictEqual(ref.rules.s.numb, {}, 'no moss through the road');
  ref.command('end'); run(ref, 0.1); assert.strictEqual(ref.world.bodies.length, 0); assert.strictEqual(ref.boulderBody(1), null);
});

// ---- controllers: a source with pad and no thumb (hands.js controller)
const stickPad = (x, y, b = M.hands.PAD.trigTouch) => ({ t: 0, s: 0, x, y, b });
const ctrl = (id, slot, at, pad, more) => ({ id, slot, ctrl: true, pinch: false, grip: false, q: [0, 0, 0, 1], pad, points: [{ name: 'index', x: at[0], y: at[1], z: at[2] }, { name: 'palm', x: at[0], y: at[1] - 0.06, z: at[2] }, { name: 'ctrl', x: at[0], y: at[1], z: at[2] }], ...more });
const AWAY = [0, -2, 1];
t('a controller\'s thumbstick: pushed forward it tilts its own side\'s stick forward, to the right right; let go or lost from sight, the stick is upright', () => {
  const ref = started(), tilt = (k) => ref.sticks[k].tilt;
  run(ref, 0.1, () => [ctrl('p1-right', 1, AWAY, stickPad(0, -1))]); assert.deepStrictEqual(tilt(1), [1, 0]); assert.deepStrictEqual(tilt(0), [0, 0]);
  run(ref, 0.1, () => [ctrl('p1-right', 1, AWAY, stickPad(1, 0))]); assert.ok(tilt(1)[0] === 0 && tilt(1)[1] === 1);
  run(ref, 0.1, () => [ctrl('p1-right', 1, AWAY, stickPad(0.05, 0.05))]); assert.deepStrictEqual(tilt(1), [0, 0]);
  run(ref, 0.1, () => [ctrl('p1-right', 1, AWAY, stickPad(0, -1))]); run(ref, 0.1); assert.deepStrictEqual(tilt(1), [0, 0], 'its controller is gone');
});
t('of two controllers the thumbstick pushed furthest steers, in any order; an overgrown one does not steer', () => {
  const ref = started(), a = ctrl('p0-left', 0, AWAY, stickPad(0, -1)), b = ctrl('p0-right', 0, AWAY, stickPad(0, 0.4));
  for (const two of [[a, b], [b, a]]) { run(ref, 0.1, () => two); assert.strictEqual(ref.sticks[0].tilt[0], 1); }
  ref.rules.numb('p0-left', ref.t); run(ref, 0.1, () => [a]); assert.deepStrictEqual(ref.sticks[0].tilt, [0, 0]);
});
t('a controller reaches for a loose block without pushing it away, takes it with the trigger or the squeeze, and with the finger off the trigger it pushes', () => {
  for (const [how, off] of [[{ pinch: true }, 0], [{ grip: true }, 0.06]]) for (const b of [M.hands.PAD.trigTouch, 0]) {
    const ref = started(), k = add(ref.course.trays[1].loose, [0, 0, TRAY.H]), put = add(k, [0, 0, 0.3]);
    run(ref, 0.3, (s) => [hand('p1-left', 1, s < 0.1 ? k : put, true)]);
    const blk = ref.blocks[0]; ref.holds.clear(); ref.world.release(blk.body); blk.fresh = false; blk.body.gravity = 0; blk.body.p = put.slice(); blk.body.v = [0, 0, 0]; run(ref, 1 / 60); const from = blk.body.p.slice(), moved = () => Math.hypot(...blk.body.p.map((v, i) => v - from[i]));
    run(ref, 0.5, (s) => [ctrl('p1-right', 1, add(from, [0, off - 0.2 * (1 - s / 0.5), 0]), stickPad(0, 0, b))]);
    if (!b) { if (!off) assert.ok(moved() > 0.005, `it pushes: ${moved()}`); continue; }
    assert.ok(moved() < 0.003, `it was pushed ${moved()} m`);
    run(ref, 0.1, () => [ctrl('p1-right', 1, add(from, [0, off, 0]), stickPad(0, 0, b), how)]); assert.strictEqual(ref.holds.get('p1-right')?.blk, blk);
  }
});
