// The referee (referee.js) on Jolt with pretend hands and a pretend clock: the table, the boulders, the sticks, the walls.
const { test, before } = require('node:test');
const assert = require('node:assert');
const M = require('../../engine/client/index.js');
const jolt = require('../../engine/client/physics-jolt.js');
const K = require('./course.js');
const { Referee, STICK, TRAY } = require('./referee.js');
let ok = true;
before(async () => { try { await jolt.load(); } catch (e) { ok = false; } });
let made = [];
const t = (name, fn) => test(name, (c) => { if (!ok) return c.skip('jolt-physics is not installed'); try { return fn(); } finally { made.forEach((x) => x.destroy()); made = []; } });

const TABLE = { cx: 0, cy: 0, hx: 0.8, hy: 0.4, ang: 0, z: 0.74 };
const tableRoom = (dx = 0) => ({ planes: [M.room.tablePlane(Object.assign({}, TABLE, { cx: dx }))] });
function referee(roomData = tableRoom()) {
  const box = { r: roomData };
  const session = { peers: new Map([[0, {}], [1, {}]]), doc: {}, emit(e) { if (e.k === 'tkstate') this.doc.tumble = e.s; } };
  const ref = new Referee({ Engine: M.physics.JoltWorld, session, room: { local: () => box.r }, life: () => {} });
  made.push(ref);
  ref.setRoom = (r) => { box.r = r; };
  return ref;
}
// a pretend hand of player `slot`: its pinch point (common frame), pinching or not
const hand = (id, slot, at, pinch) => ({ id, slot, pinch, points: [{ name: 'thumb', x: at[0] - 0.004, y: at[1], z: at[2] }, { name: 'index', x: at[0] + 0.004, y: at[1], z: at[2] }, { name: 'palm', x: at[0], y: at[1], z: at[2] + 0.05 }] });
const add = (a, b) => a.map((v, i) => v + b[i]);
function run(ref, secs, hands = () => []) { for (let i = 0; i < Math.round(secs * 60); i++) { ref.clock = (ref.clock || 0) + 1 / 60; ref.step(1 / 60, ref.clock * 1000, hands(i / 60)); } }
// both players stand at their ends, so Start puts slot 0 on side 0 and slot 1 on side 1
const standing = (c) => [hand('p0-left', 0, K.toCommon(c, [-c.len / 2 - 0.2, 0, 0.3]), false), hand('p1-left', 1, K.toCommon(c, [c.len / 2 + 0.2, 0, 0.3]), false)];
function started(roomData) {
  const ref = referee(roomData);
  run(ref, 0.1);
  const tab = M.room.tables(ref.realRoom(), K.MIN_TABLE).find((x) => x.ok);
  assert.ok(ref.command('table', { id: tab.id }));
  run(ref, 0.05);
  run(ref, 0.1, () => standing(ref.course));
  assert.ok(ref.command('start'));
  assert.deepStrictEqual(ref.rules.s.sides, { 0: 0, 1: 1 });
  return ref;
}
const knob = (ref, k) => add(ref.course.sticks[k], [0, 0, STICK.H]);
// slot 0 pinches side 0's stick and holds it pushed `dir` (course frame [du, dv]) for `secs`, then lets go
const pushStick = (ref, dir, secs) => run(ref, secs, (s) => [hand('p0-right', 0, s < 0.05 ? knob(ref, 0) : add(knob(ref, 0), [dir[0], dir[1], 0]), s < secs - 0.05)]);

t('pick a table, start, a launched boulder rolls down its lane and counts a gate hit', () => {
  const ref = started();
  run(ref, 20.2);
  assert.strictEqual(ref.rules.s.boulders[0].state, 'ready');
  pushStick(ref, [0.05, 0], 0.3);
  assert.strictEqual(ref.rules.s.boulders[0].state, 'rolling');
  for (let i = 0; i < 80 && ref.rules.s.hits[0] === 0; i++) run(ref, 0.1);
  assert.strictEqual(ref.rules.s.hits[0], 1, `breaks: ${JSON.stringify(ref.breaks)}`);
  assert.strictEqual(ref.rules.s.boulders[0].state, 'building');
});
t('the stick steers: holding it sideways moves the boulder across the lane', () => {
  const ref = started();
  run(ref, 20.2);
  pushStick(ref, [0.05, 0], 0.15);
  pushStick(ref, [0, -0.05], 0.8);                                      // (to the right of a player facing down lane 0, which runs along +x)
  const b = ref.boulderBody(0), lane = ref.course.lanes[0];
  assert.ok(b && K.fromCommon(ref.course, b.p)[1] < lane.v - 0.03, `across: ${b && K.fromCommon(ref.course, b.p)[1]} vs lane ${lane.v}`);
});
t('a stuck boulder breaks after 6 s', () => {
  const ref = started(), c = ref.course, l = c.lanes[0];
  ref.world.setFixtures(c.fixtures.concat([{ size: [0.02, K.C.LANE_W, 0.12], p: K.toCommon(c, [l.from[0] + 0.2, l.v, 0.15]), q: [0, 0, 0, 1] }]));
  run(ref, 20.2);
  pushStick(ref, [0.05, 0], 0.2);
  run(ref, 7);
  assert.deepStrictEqual(ref.breaks.map((x) => [x.k, x.why]), [[0, 'stuck']]);
  assert.strictEqual(ref.rules.s.boulders[0].state, 'building');
});
t('a wall let go on the lane coming at you is built; on the other lane it goes back to the tray', () => {
  const ref = started(), c = ref.course, tray = add(c.trays[0], [0, 0, TRAY.H]);
  const onLane = (k) => K.toCommon(c, [0, c.lanes[k].v, K.surface(c, k, 0) + 0.05]);
  const carry = (to) => run(ref, 0.5, (s) => [hand('p0-right', 0, s < 0.1 ? tray : to, s < 0.4)]);
  carry(onLane(1));
  assert.strictEqual(ref.walls[0].length, 1);
  assert.strictEqual(ref.pack().items.filter((x) => x.kind === 1).length, 6);
  carry(onLane(0));
  assert.strictEqual(ref.walls[0].length, 1);
  assert.match(ref.rules.s.say, /lane/);
  assert.strictEqual(ref.pack().items.filter((x) => x.kind === 2).length, 0, 'no wall left in the air');
});
t('two pinches on one stick: the first keeps it', () => {
  const ref = started(), k0 = knob(ref, 0);
  run(ref, 0.5, (s) => [hand('p0-right', 0, s < 0.1 ? k0 : add(k0, [0.05, 0, 0]), true), hand('p1-right', 1, s < 0.2 ? add(k0, [0.002, 0, 0]) : add(k0, [0, 0.05, 0]), s >= 0.1)]);
  assert.strictEqual(ref.sticks[0].hand, 'p0-right');
  assert.ok(ref.sticks[0].tilt[0] > 0.5 && Math.abs(ref.sticks[0].tilt[1]) < 0.2, `tilt ${ref.sticks[0].tilt}`);
});
t('the room changes under the picked table: the nearest is kept; gone: back to Setup', () => {
  const ref = started();
  ref.setRoom(tableRoom(0.1)); run(ref, 0.1);
  assert.strictEqual(ref.rules.s.phase, 'match');
  assert.ok(Math.abs(ref.rules.s.table.cx - 0.1) < 0.01);
  ref.setRoom({ planes: [] }); run(ref, 0.1);
  assert.strictEqual(ref.rules.s.phase, 'setup');
  assert.match(ref.rules.s.say, /gone/);
});
t('a virtual table: made where asked, moved in Setup, played on like a real one', () => {
  const ref = referee({ planes: [] });
  run(ref, 0.1);
  assert.ok(ref.command('virtual', { cx: 2, cy: 0, ang: 0 }));
  assert.ok(ref.course && ref.rules.s.table.virtual);
  assert.ok(ref.command('move', { cx: 2.2, cy: 0.1, ang: 0.3 }));
  run(ref, 0.1);
  assert.ok(Math.abs(ref.course.table.cx - 2.2) < 1e-9);
  assert.ok(Math.abs(M.room.support(ref.roomFor(), 2.2, 0.1, 2) - 0.74) < 1e-6, 'its top is in the physics room');
});

// ---- the review's findings (2026-12-16)
const onLaneAt = (c, k, dv = 0) => K.toCommon(c, [0, c.lanes[k].v + dv, K.surface(c, k, 0) + 0.05]);
const carryFor = (ref, slot, side, to, secs = 0.5, release = true) => { const tray = add(ref.course.trays[side], [0, 0, TRAY.H]); run(ref, secs, (s) => [hand(`p${slot}-right`, slot, s < 0.1 ? tray : to, !release || s < secs - 0.1)]); };
const bricksOf = (ref) => ref.pack().items.filter((x) => x.kind === 1);
t('a wall dropped off centre, or turned along the slope, stands still inside the rails (review #1)', () => {
  const ref = started(), c = ref.course;
  carryFor(ref, 0, 0, onLaneAt(c, 1, 0.07));
  ref.ghosts[0] = { hand: 'x', p: K.toCommon(c, [-0.2, c.lanes[1].v, 0.12]), yaw: Math.PI / 2 }; ref.letGo(0);
  const p0 = bricksOf(ref).map((b) => b.p.slice());
  assert.strictEqual(p0.length, 12);
  run(ref, 1);
  const moved = Math.max(...bricksOf(ref).map((b, i) => Math.hypot(b.p[0] - p0[i][0], b.p[1] - p0[i][1], b.p[2] - p0[i][2])));
  assert.ok(moved < 0.01, `a brick moved ${moved} m`);
});
t('a rescan that moves the table by a centimetre or two keeps the walls and the boulders (review #2)', () => {
  const ref = started();
  carryFor(ref, 0, 0, onLaneAt(ref.course, 1));
  run(ref, 20.2);
  ref.setRoom(tableRoom(0.02)); run(ref, 0.1);
  assert.strictEqual(ref.walls[0].length, 1);
  assert.strictEqual(ref.rules.s.boulders[0].state, 'ready');
  assert.strictEqual(bricksOf(ref).length, 6);
});
t('a brick keeps its id when the other side builds (review #3)', () => {
  const ref = started();
  carryFor(ref, 1, 1, onLaneAt(ref.course, 0));
  const ids = bricksOf(ref).filter((b) => b.side === 1).map((b) => b.i);
  assert.strictEqual(ids.length, 6);
  carryFor(ref, 0, 0, onLaneAt(ref.course, 1));
  assert.deepStrictEqual(bricksOf(ref).filter((b) => b.side === 1).map((b) => b.i), ids);
});
t('a carried wall shows where it would land: snapped and ok over its lane, refused over the other (review #4)', () => {
  const ref = started(), c = ref.course;
  carryFor(ref, 0, 0, onLaneAt(c, 1, 0.07), 0.4, false);
  let g = ref.pack().items.find((x) => x.kind === 2 || x.kind === 3);
  assert.strictEqual(g.kind, 2);
  assert.ok(Math.abs(K.fromCommon(c, g.p)[2] - K.surface(c, 1, K.fromCommon(c, g.p)[0])) < 0.03, 'on the lane, not at the hand');
  carryFor(ref, 0, 0, onLaneAt(c, 0), 0.4, false);
  g = ref.pack().items.find((x) => x.kind === 2 || x.kind === 3);
  assert.strictEqual(g.kind, 3);
});
t('a hand held still in the lane slows a boulder but does not stop it (review #5)', () => {
  const ref = started(), c = ref.course, l = c.lanes[0];
  const block = K.toCommon(c, [0.1, l.v, K.surface(c, 0, 0.1) + 0.02]);
  run(ref, 20.2);
  pushStick(ref, [0.05, 0], 0.15);
  for (let i = 0; i < 80 && ref.rules.s.hits[0] === 0; i++) run(ref, 0.1, () => [hand('p1-left', 1, block, false)]);
  assert.strictEqual(ref.rules.s.hits[0], 1, `breaks: ${JSON.stringify(ref.breaks)}`);
});
t('grabbing the knob off centre does not move the stick (review #6)', () => {
  const ref = started(), at = add(knob(ref, 0), [0.036, 0, 0]);
  run(ref, 20.2);
  run(ref, 0.3, () => [hand('p0-right', 0, at, true)]);
  assert.strictEqual(ref.sticks[0].hand, 'p0-right');
  assert.ok(Math.abs(ref.sticks[0].tilt[0]) < 0.05, `tilt ${ref.sticks[0].tilt}`);
  assert.strictEqual(ref.rules.s.boulders[0].state, 'ready');
});
