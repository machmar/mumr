// The referee (referee.js) on Jolt with pretend hands and a pretend clock: maps, boulders, sticks, blocks, gold, numb hands, winning.
const { test, before } = require('node:test');
const assert = require('node:assert');
const M = require('../../engine/client/index.js');
const jolt = require('../../engine/client/physics-jolt.js');
const K = require('./course.js');
const Ru = require('./rules.js');
const { Referee, STICK, TRAY } = require('./referee.js');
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
function started(map = 's', roomData) {
  const ref = referee(roomData);
  run(ref, 0.1);
  assert.ok(ref.command('map', { id: map }));
  const tab = M.room.tables(ref.realRoom(), K.MIN_TABLE).find((x) => x.ok);
  assert.ok(ref.command('table', { id: tab.id }));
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
const launch = (ref, k) => { if (ref.rules.s.boulders[k].state !== 'ready') run(ref, 20.2); pushStick(ref, k, [0.05, 0], 0.3); assert.strictEqual(ref.rules.s.boulders[k].state, 'rolling'); };
const until = (ref, secs, cond, hands) => { for (let i = 0; i < secs * 10 && !cond(); i++) run(ref, 0.1, hands); return cond(); };
const onLane = (c, k, s, dz = 0.03) => { const l = c.lanes[k], p = K.along(l.main, l.cumMain, l.length * s); return [p[0], p[1], p[2] + dz]; };
const carry = (ref, slot, tray, to, secs = 0.5) => run(ref, secs, (s) => [hand(`p${slot}-right`, slot, s < 0.1 ? add(tray, [0, 0, TRAY.H]) : to, s < secs - 0.1)]);

for (const map of K.MAPS.map((m) => m.id)) {
  t(`${map}: a launched boulder rolls the whole lane, hits the gate and damages it`, () => {
    const ref = started(map);
    launch(ref, 0);
    assert.ok(until(ref, 40, () => ref.breaks.length > 0), `${map}: nothing happened`);
    assert.deepStrictEqual(ref.breaks.map((b) => b.why), ['gate'], `${map}: ${JSON.stringify(ref.breaks)}`);
    assert.ok(ref.rules.s.gates[1] <= Ru.T.GATE_HP - 5, `${map}: the gate took only ${Ru.T.GATE_HP - ref.rules.s.gates[1]}`);   // (not a boulder worn away by the gate it hits)
    assert.strictEqual(ref.rules.s.hits[0], 1);
  });
}
t('the stick steers: held to the right, the boulder moves across its lane', () => {
  const ref = started('s');
  launch(ref, 0);
  pushStick(ref, 0, [0, 0.05], 0.4);
  const b = ref.boulderBody(0), at = K.locate(ref.course, 0, b.p);
  assert.ok(at.sd < -0.01, `across: ${at.sd}`);
});
t('a fixed block costs gold, stands on the lane coming at you, and wears down under boulder hits', () => {
  const ref = started('s'), c = ref.course, g0 = ref.rules.s.gold[1];
  carry(ref, 1, c.trays[1].fixed, onLane(c, 0, 0.35));
  assert.strictEqual(ref.blocks.filter((b) => b.kind === 'fixed').length, 1, ref.rules.s.say);
  assert.ok(ref.rules.s.gold[1] < g0 - Ru.T.COST.fixed + 1);
  const blk = ref.blocks[0];
  for (let i = 0; i < 6 && ref.blocks.includes(blk); i++) { launch(ref, 0); until(ref, 15, () => ref.rules.s.boulders[0].state !== 'rolling'); }
  assert.ok(!ref.blocks.includes(blk) || blk.hp < Ru.T.BLOCK_HP, `hp ${blk.hp}`);
});
t('a block let go on your own lane, or without the gold, goes back to the tray', () => {
  const ref = started('s'), c = ref.course;
  carry(ref, 1, c.trays[1].fixed, [9, 9, 1]);
  assert.strictEqual(ref.blocks.length, 0); assert.match(ref.rules.s.say, /lane|course/);
  ref.rules.s.gold[1] = 3;
  carry(ref, 1, c.trays[1].loose, onLane(c, 0, 0.4));
  assert.strictEqual(ref.blocks.length, 0); assert.match(ref.rules.s.say, /gold/);
  assert.strictEqual(ref.pack().items.filter((x) => x.kind === 2 || x.kind === 3).length, 0, 'nothing left in the air');
});
t('a loose block that falls off the table is gone', () => {
  const ref = started('s'), c = ref.course, tray = add(c.trays[1].loose, [0, 0, TRAY.H]);
  run(ref, 0.2, () => [hand('p1-right', 1, tray, true)]);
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
  run(ref, 0.1, () => [hand('p1-right', 1, b.p.slice(), false)]);
  assert.ok(ref.rules.isNumb('p1-right', ref.t));
  carry(ref, 1, c.trays[1].fixed, onLane(c, 0, 0.4));
  assert.strictEqual(ref.blocks.length, 0);
});
t('breaking the gate wins the match', () => {
  const ref = started('s');
  ref.rules.s.gates[1] = 1;
  launch(ref, 0);
  until(ref, 30, () => ref.rules.s.phase === 'over');
  assert.strictEqual(ref.rules.s.phase, 'over'); assert.strictEqual(ref.rules.s.winner, 0);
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
  run(ref, 0.1);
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
    b.p = [p[0], p[1], p[2] + 0.016]; b.v = d.map((x) => (x / n) * 1.0); b.w = [0, 0, 0]; ref.world.wake(b);
    until(ref, 3, () => ref.breaks.length > 0);
    const dmg = Ru.T.GATE_HP - ref.rules.s.gates[1];
    assert.deepStrictEqual(ref.breaks.map((x) => x.why), ['gate'], map);
    assert.ok(dmg >= 22, `${map}: ${dmg.toFixed(1)} damage at about 1 m/s`);
  }
});

// ---- the review's findings (Milestone 2)
t('after a win, the other boulder still rolling does not come back again and again (review #1)', () => {
  const ref = started('s');
  run(ref, 20.2);
  launch(ref, 1);
  ref.rules.s.phase = 'over'; ref.rules.s.winner = 0; ref.rules._touch();
  run(ref, 12);
  assert.ok(ref.breaks.filter((b) => b.k === 1).length <= 1, JSON.stringify(ref.breaks));
  assert.strictEqual(ref.boulderBody(1), null);
});
t('two boulders meeting head-on on the fork\'s plaza: neither is called lost while it is still on the plaza (review #3)', () => {
  const ref = started('fork'), c = ref.course;
  run(ref, 20.2);
  launch(ref, 0); launch(ref, 1);
  for (const k of [0, 1]) {
    const l = c.lanes[k], pz = c.plazas[0], at = K.locate(c, k, pz.p).at - 0.12, p = K.along(l.main, l.cumMain, at), q = K.along(l.main, l.cumMain, at + 0.01), b = ref.boulderBody(k);
    const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], n = Math.hypot(...d);
    b.p = [p[0], p[1], p[2] + 0.016]; b.v = d.map((x) => (x / n) * 0.5); b.w = [0, 0, 0]; ref.world.wake(b);
  }
  until(ref, 15, () => ref.breaks.length >= 2);
  const pz = c.plazas[0];
  for (const b of ref.breaks) if (b.why === 'lost') assert.ok(Math.hypot(b.p[0] - pz.p[0], b.p[1] - pz.p[1]) > Math.min(...pz.size) / 2, `lost on the plaza: ${JSON.stringify(b)}`);
});
t('a hand that goes numb while carrying a block puts it back on the tray, unplaced and unpaid (review #4)', () => {
  const ref = started('s'), c = ref.course;
  launch(ref, 0);
  const tray = add(c.trays[1].fixed, [0, 0, TRAY.H]), gold = ref.rules.s.gold[1];
  run(ref, 0.3, (s) => [hand('p1-right', 1, s < 0.1 ? tray : onLane(c, 0, 0.5), true)]);
  const b = ref.boulderBody(0);
  run(ref, 0.2, () => [hand('p1-right', 1, b.p.slice(), true)]);
  run(ref, 0.2);
  assert.strictEqual(ref.blocks.length, 0);
  assert.ok(ref.rules.s.gold[1] >= gold - 0.5);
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
    run(ref, 20.2);
    for (let i = 0; i < 6; i++) {
      const s = 0.12 + rnd() * 0.75, p = K.along(l.main, l.cumMain, l.length * s), n = K.locate(c, 0, p).dir, off = (rnd() - 0.5) * 0.06;
      ref.ghosts[1] = { hand: 'x', kind: rnd() < 0.8 ? 'fixed' : 'loose', p: [p[0] - n[1] * off, p[1] + n[0] * off, p[2] + 0.03], yaw: rnd() * 6.28, free: true };
      ref.letGo(1); run(ref, 2 / 60);
    }
    launch(ref, 0);
    until(ref, 12, () => ref.breaks.length > 0);
    whys.push(ref.breaks.length ? ref.breaks[0].why : 'none');
    made.forEach((x) => x.destroy()); made = [];
  }
  assert.ok(whys.filter((w) => w === 'lost').length <= 1, whys.join(', '));
});
t('a fixed block takes a few good hits to wear away, not one', () => {
  const ref = started('s'), c = ref.course;
  carry(ref, 1, c.trays[1].fixed, onLane(c, 0, 0.5));
  const blk = ref.blocks[0], b = (launch(ref, 0), ref.boulderBody(0)), l = c.lanes[0];
  const at = K.locate(c, 0, blk.p).at - 0.06, p = K.along(l.main, l.cumMain, at), q = K.along(l.main, l.cumMain, at + 0.01), d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], n = Math.hypot(...d);
  b.p = [p[0], p[1], p[2] + 0.016]; b.v = d.map((x) => (x / n) * 1.0); ref.world.wake(b);
  run(ref, 0.5);
  assert.ok(ref.blocks.includes(blk) && blk.hp > 50, `after one hit at 1 m/s: ${ref.blocks.includes(blk) ? blk.hp.toFixed(0) : 'gone'}`);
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
  run(ref, 0.3, () => [hand('p1-right', 1, onLane(c, 0, 0.6, 0.02), true)]);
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
  carry(ref, 1, c.trays[1].fixed, onLane(c, 0, 0.5));
  const blk = ref.blocks.find((b) => b.kind === 'fixed'); blk.hp = 1;
  const b = (launch(ref, 0), ref.boulderBody(0)), l = c.lanes[0], at = K.locate(c, 0, blk.p).at - 0.05, p = K.along(l.main, l.cumMain, at);
  b.p = [p[0], p[1], p[2] + 0.016]; b.v = K.locate(c, 0, p).dir.concat([0]).map((x) => x * 0.6); ref.world.wake(b);
  until(ref, 3, () => !ref.blocks.includes(blk));
  assert.strictEqual(ref.ruins.length, 1);
  assert.ok(ref.pack().items.some((x) => x.kind === 5), 'the ruins are drawn for everybody');
  carry(ref, 1, c.trays[1].fixed, add(ref.ruins[0].p, [0, 0, 0.03]));
  assert.ok(!ref.blocks.some((x) => x.kind === 'fixed'), ref.rules.s.say);
  assert.match(ref.rules.s.say, /ruin/i);
});
t('the virtual table is raised, lowered and turned from the board; End goes back to the map choice', () => {
  const ref = referee({ planes: [] });
  run(ref, 0.1);
  ref.command('virtual', { cx: 0, cy: 0, ang: 0 });
  assert.ok(ref.command('raise', { dz: 0.05 })); assert.ok(Math.abs(ref.rules.s.table.z - 0.79) < 1e-9);
  assert.ok(ref.command('raise', { dz: -0.1 })); assert.ok(Math.abs(ref.rules.s.table.z - 0.69) < 1e-9);
  assert.ok(ref.command('turn', { da: Math.PI / 12 })); assert.ok(Math.abs(ref.rules.s.table.ang - Math.PI / 12) < 1e-9);
  run(ref, 0.1);
  assert.ok(ref.command('start'));
  assert.ok(ref.command('end'));
  assert.strictEqual(ref.rules.s.phase, 'setup'); assert.ok(ref.rules.s.table);
  assert.ok(ref.command('map', { id: 'fork' }));
});
t('a held loose block keeps its place in the hand and turns with it (it felt not really in the hand: second headset run)', () => {
  const ref = started('s'), c = ref.course, tray = add(c.trays[1].loose, [0, 0, TRAY.H]);
  run(ref, 0.2, () => [hand('p1-right', 1, tray, true)]);
  run(ref, 0.5);                                                          // (put down on the shelf)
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
  const ref = started('s'), c = ref.course, tray = add(c.trays[1].fixed, [0, 0, TRAY.H]), over = onLane(c, 0, 0.5, 0.1);
  const turned = (a, p) => Object.assign(hand('p1-right', 1, p, true), { q: [0, 0, Math.sin(a / 2), Math.cos(a / 2)] });
  run(ref, 0.1, () => [turned(0, tray)]);
  const g0 = ref.pack().items.find((x) => x.kind === 2 || x.kind === 3);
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
