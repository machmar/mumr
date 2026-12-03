const test = require('node:test');
const assert = require('node:assert');
const N = require('../mr/index.js');

const wall = (x) => ({ cx: x + 0.05, cy: 0, hx: 0.05, hy: 1, ang: 0, hz: 1, k: 4000, c: 15, mu: 0.4, kind: 'mark' });
// a fingertip that pushes from behind between 0.1 s and 0.7 s of real time
const pusher = (T) => (T < 0.1 || T > 0.7 ? [] : [{ id: 'R', points: [{ name: 'index', x: -0.11 + 0.3 * (T - 0.1), y: 0, z: 0.04 }] }]);
function play(sim, seconds, sources, dt = 0.01) { let T = sim._srcT; for (let k = 0; k < Math.round(seconds / dt); k++) { T += dt; sim.advance(dt, sources ? sources(T) : []); } }

test('real time in, control periods out: 10 ms each, at most 5 per frame', () => {
  const sim = new N.mr.Sim();
  let n = 0;
  for (let k = 0; k < 100; k++) n += sim.advance(0.016, []);
  assert.ok(Math.abs(n - 160) <= 1, `${n} periods for 1.6 s`);
  assert.strictEqual(sim.advance(1.0, []), 5);
  assert.strictEqual(sim.advance(0.0, []), 0, 'the backlog was dropped');
  assert.ok(sim.hist.length > 0 && sim.last);
});

test('a push drives the loco into a wall; the counters say one start, one stop, nothing false', () => {
  const sim = new N.mr.Sim();
  sim.room.setMarks([wall(0.8)], []);
  play(sim, 8, pusher);
  const c = sim.stats.counts;
  assert.ok(Math.abs(sim.plant.x + sim.P.L / 2 - 0.8) < 0.02, `nose at the wall (${sim.plant.x})`);
  assert.deepStrictEqual([c.starts, c.pushes, c.missedPushes, c.stops, c.stopMissed, c.falseStops, c.falseStarts], [1, 1, 0, 1, 0, 0, 0]);
  assert.strictEqual(sim.stats.lastStop.cause, 'crash');
  assert.ok(sim.stats.lastStop.latency > 0 && sim.stats.lastStop.latency < 0.6, `latency ${sim.stats.lastStop.latency}`);
  assert.ok(sim.stats.log.some((l) => /hit something/.test(l)));
});

test('a marked rug under the wheels changes the grip the plant sees', () => {
  const sim = new N.mr.Sim();
  sim.room.setMarks([], [{ cx: 0, cy: 0, hx: 0.5, hy: 0.5, ang: 0, mu: N.FLOORS.rug.mu, crr: N.FLOORS.rug.crr, kind: 'rug' }]);
  play(sim, 0.1);
  assert.strictEqual(sim.plant._floorMu, N.FLOORS.rug.mu);
  sim.placeLoco(2, 0, 0);
  play(sim, 0.1);
  assert.strictEqual(sim.plant._floorMu, N.FLOORS.wood.mu);
});

test('controller, battery and floor can change in place', () => {
  const sim = new N.mr.Sim();
  sim.placeLoco(1.2, -0.4, 0.7);
  play(sim, 0.5);
  for (const kind of ['teacher', 'float', 'int8', 'loaded']) {
    sim.setController(kind, kind === 'loaded' ? N.weights.float : null);
    assert.strictEqual(sim.opts.ctrl, kind);
    play(sim, 0.2);
    assert.ok(Math.abs(sim.plant.x - 1.2) < 1e-3 && Math.abs(sim.plant.th - 0.7) < 1e-3, 'pose kept');
  }
  sim.setController('loaded', null); assert.strictEqual(sim.opts.ctrl, 'loaded', 'keeps the network it was given');
  sim.setBattery('low');
  assert.strictEqual(sim.P.vocCell, 1.1);
  assert.ok(sim.P.rIntCell > N.design.battery.r_int_fresh_ohm);
  sim.setFloor('carpet');
  assert.strictEqual(sim.P.mu, N.FLOORS.carpet.mu);
  // every controller drives off after the same push
  for (const kind of ['teacher', 'float', 'int8']) {
    const s = new N.mr.Sim({ ctrl: kind });
    play(s, 2.0, pusher);
    assert.ok(s.plant.x > 0.15, `${kind} drove (${s.plant.x})`);
  }
});

// ---- the counters on made-up streams: teacher {mode, events, duty} and records {t, uNext, override, asleep}
function feed(stats, seconds, drive, teacherAt) {
  const teacher = { mode: 'IDLE', events: [], duty: 0 };
  for (let k = 1; k <= Math.round(seconds * 100); k++) {
    const t = k / 100;
    teacherAt(teacher, t);
    stats.step({ t, uNext: drive(t), override: 'none', asleep: false }, teacher);
  }
  return stats.counts;
}
const at = (t, t0) => Math.abs(t - t0) < 1e-9;

test('counters: a stop while the teacher still drives is a false stop', () => {
  const c = feed(new N.mr.Stats(), 8, (t) => (t >= 1.05 && t < 2.5 ? 0.6 : 0), (T, t) => {
    if (at(t, 1.0)) { T.mode = 'DRIVE'; T.events.push({ t, type: 'start', dir: 1, cause: 'push', onset: 0.85 }); }
  });
  assert.deepStrictEqual([c.starts, c.pushes, c.missedPushes, c.falseStops, c.falseStarts], [1, 1, 0, 1, 0]);
});

test('counters: a push the controller ignores is a missed push', () => {
  const c = feed(new N.mr.Stats(), 6, () => 0, (T, t) => {
    if (at(t, 1.0)) { T.mode = 'DRIVE'; T.events.push({ t, type: 'start', dir: 1, cause: 'push', onset: 0.85 }); }
    if (at(t, 1.3)) { T.mode = 'IDLE'; T.events.push({ t, type: 'stop', dir: 1, cause: 'sync', onset: t }); }
  });
  assert.deepStrictEqual([c.starts, c.pushes, c.missedPushes], [0, 1, 1]);
});

test('counters: driving with no push is a false start', () => {
  const c = feed(new N.mr.Stats(), 6, (t) => (t >= 2.0 && t < 2.5 ? 0.6 : 0), () => {});
  assert.deepStrictEqual([c.starts, c.falseStarts, c.pushes], [1, 1, 0]);
});

test('counters restart with the controller and ignore what happened before', () => {
  const sim = new N.mr.Sim();
  sim.room.setMarks([wall(0.8)], []);
  play(sim, 8, pusher);
  assert.strictEqual(sim.stats.counts.stops, 1);
  sim.setController('float');
  play(sim, 3);
  const c = sim.stats.counts;
  assert.deepStrictEqual([c.starts, c.pushes, c.stops, c.falseStops], [0, 0, 0, 0]);
});

// ---- things to stand on, and the edge of the room
const pmat = (X, Y, Z, T) => [X[0], X[1], X[2], 0, Y[0], Y[1], Y[2], 0, Z[0], Z[1], Z[2], 0, T[0], T[1], T[2], 1];
const prect = (x0, x1, z0, z1) => [{ x: x0, z: z0 }, { x: x1, z: z0 }, { x: x1, z: z1 }, { x: x0, z: z1 }];
// a horizontal plane `h` above the floor, centred at sim (cx, cy), half sizes hx (along x) and hy
const top = (label, cx, cy, hx, hy, h) => ({ matrix: pmat([1, 0, 0], [0, 1, 0], [0, 0, 1], [cx, h, -cy]), polygon: prect(-hx, hx, -hy, hy), orientation: 'horizontal', label });
const fingerAt = (x, z) => [{ id: 'R', points: [{ name: 'index', x, y: 0, z }] }];

test('on the floor the loco drives under a table; put on the table it drives on it and falls off the edge', () => {
  const sim = new N.mr.Sim({ ctrl: 'teacher' });
  sim.room.setPlanes([top('table', 0.6, 0, 0.5, 0.4, 0.74)], {});
  assert.strictEqual(sim.room.counts.furniture, 0, 'a table is not an obstacle');
  assert.strictEqual(sim.room.counts.surfaces, 1, 'but it is a surface');
  // floor: pushed under the table, it keeps going
  let T = 0;
  for (let k = 0; k < 400; k++) { T += 0.01; sim.advance(0.01, pusher(T)); }
  assert.ok(sim.plant.x > 0.6 && sim.baseZ === 0, `drove under it (${sim.plant.x})`);
  // on the table: a fingertip at table height pushes it; past the edge (x = 1.1) it is on the floor again
  sim.placeLoco(0.4, 0, 0, true);
  assert.strictEqual(sim.baseZ, 0.74);
  const T0 = sim._srcT; let onTable = 0, fell = false, maxH = 0;
  for (let k = 0; k < 600; k++) {
    const t = sim._srcT + 0.01 - T0;
    sim.advance(0.01, t > 0.1 && t < 0.7 ? fingerAt(0.4 - 0.11 + 0.3 * (t - 0.1), 0.74 + 0.04) : []);
    if (sim.baseZ === 0.74 && sim.plant.x > 0.6) onTable++;
    if (sim.baseZ === 0) fell = true;
    maxH = Math.max(maxH, sim.height);
  }
  assert.ok(onTable > 50, 'it drove along the table top');
  assert.ok(fell && sim.plant.x > 1.1, `it went over the edge (${sim.plant.x})`);
  assert.ok(sim.height < 0.005 && maxH < 0.76, `and landed on the floor (${sim.height})`);
  assert.ok(sim.stats.log.some((l) => /picked up/.test(l)), 'the teacher saw the wheels leave the ground');
});

test('on a table, things that end below it are not in the way; walls still are', () => {
  const sim = new N.mr.Sim({ ctrl: 'teacher' });
  sim.room.setPlanes([top('table', 0.6, 0, 0.6, 0.4, 0.74)], {});
  // a low box on the floor under the table, and a tall one standing through it
  sim.room.setMarks([{ cx: 0.5, cy: 0, hx: 0.05, hy: 0.3, ang: 0, hz: 0.3, k: 3000, c: 12, mu: 0.4, kind: 'mark' },
    { cx: 0.95, cy: 0, hx: 0.05, hy: 0.3, ang: 0, hz: 1.2, k: 3000, c: 12, mu: 0.4, kind: 'mark' }], []);
  sim.placeLoco(0.15, 0, 0, true);
  assert.strictEqual(sim.baseZ, 0.74);
  const T0 = sim._srcT;
  for (let k = 0; k < 500; k++) { const t = sim._srcT + 0.01 - T0; sim.advance(0.01, t > 0.1 && t < 0.7 ? fingerAt(0.15 - 0.11 + 0.3 * (t - 0.1), 0.78) : []); }
  assert.ok(Math.abs(sim.plant.x + sim.P.L / 2 - 0.90) < 0.02, `passed over the low box and stopped at the tall one (${sim.plant.x})`);
  assert.strictEqual(sim.baseZ, 0.74);
});

test('let go above a couch, the loco lands on the couch', () => {
  const sim = new N.mr.Sim();
  sim.room.setPlanes([top('couch', 1.0, 0, 0.5, 0.4, 0.42)], {});
  assert.strictEqual(sim.room.counts.furniture, 1);
  // pick it up at the origin, carry it over the couch at 0.6 m, open the fingers
  const hold = (x, z, open) => [{ id: 'R', points: [{ name: 'thumb', x, y: 0.04 + open, z }, { name: 'index', x, y: -0.04 - open, z }] }];
  const T0 = sim._srcT;
  for (let k = 0; k < 400; k++) {
    const t = sim._srcT + 0.01 - T0, u = Math.max(0, Math.min(1, (t - 0.3) / 1.2));
    // the fingers close onto its sides (a hold needs touch), carry it, and open again at 2.2 s
    sim.advance(0.01, t < 0.1 ? [] : hold(1.0 * u, 0.04 + 0.6 * Math.min(1, u * 3), t > 2.2 ? 0.05 : 0.03 * Math.max(0, 1 - (t - 0.1) / 0.15)));
  }
  assert.strictEqual(sim.baseZ, 0.42);
  assert.ok(Math.abs(sim.height - 0.42) < 0.005 && Math.abs(sim.plant.x - 1.0) < 0.05, `on the couch (${sim.height} at ${sim.plant.x})`);
});

test('quick actions push the loco like the simulator does', () => {
  const sim = new N.mr.Sim();
  assert.ok(sim.act('pushF'));
  play(sim, 2.0);
  assert.ok(sim.plant.x > 0.2, `drove forward (${sim.plant.x})`);
  assert.strictEqual(sim.handInfo.mode, 'none');
  assert.strictEqual(sim.act('nope'), false);
});

test('the floor polygon fences the room in when there are no walls', () => {
  const floor = { matrix: pmat([1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, 0]), polygon: prect(-1, 1, -1, 1).concat([{ x: -1, z: -1 }]), orientation: 'horizontal', label: 'floor' };
  const sim = new N.mr.Sim({ ctrl: 'teacher' });
  sim.room.setPlanes([floor], {});
  assert.strictEqual(sim.room.counts.fence, 4, 'one per edge; the repeated closing point adds none');
  play(sim, 8, pusher);
  assert.ok(Math.abs(sim.plant.x + sim.P.L / 2 - 1.0) < 0.02, `stopped at the edge of the floor (${sim.plant.x})`);
  sim.room.setPlanes([floor], { fence: false });
  assert.strictEqual(sim.room.counts.fence, 0);
});

// ---- a loco that is inside something is taken out of it
// a wall 3 m wide at x = 2, the room on the -x side (the same plane the room tests use)
const wallPlane = { matrix: pmat([0, 0, 1], [-1, 0, 0], [0, -1, 0], [2, 0, 0]), polygon: prect(-1.5, 1.5, -2.5, 0), orientation: 'vertical', label: 'wall' };

test('put inside a wall, the loco comes out on the room side, however deep it was', () => {
  for (const x of [1.99, 2.03, 2.08, 2.2]) {                 // nose in it, centre in it, past its middle, behind it
    const sim = new N.mr.Sim();
    sim.room.setPlanes([wallPlane], { inside: [0, 0] });
    sim.placeLoco(x, 0.2, 0);
    play(sim, 0.2);
    if (x === 2.2) continue;                                 // fully behind the wall is the floor outline's job (below)
    assert.ok(sim.plant.x + sim.P.L / 2 <= 2.003, `from x = ${x}: nose at ${sim.plant.x + sim.P.L / 2}`);
    assert.ok(sim.plant.x + sim.P.L / 2 > 1.97, 'and it was not thrown across the room');
    assert.strictEqual(sim.lastUnstuck, 'wall');
  }
});

test('turned into a wall while it stands beside it, it is moved clear', () => {
  const sim = new N.mr.Sim();
  sim.room.setPlanes([wallPlane], { inside: [0, 0] });
  sim.placeLoco(1.96, 0, Math.PI / 2);                       // sideways, its side 5 mm from the wall
  play(sim, 0.1);
  assert.strictEqual(sim.unstuck, 0);
  sim.plant.th = 0;                                          // a hand turns it: the nose is now 2 cm inside
  play(sim, 0.1);
  assert.ok(sim.unstuck >= 1 && sim.plant.x + sim.P.L / 2 <= 2.003, `nose at ${sim.plant.x + sim.P.L / 2}`);
});

test('put inside a box, it leaves by the nearest side', () => {
  const sim = new N.mr.Sim();
  sim.room.setMarks([{ cx: 1, cy: 0, hx: 0.3, hy: 0.3, ang: 0, hz: 0.4, k: 3000, c: 12, mu: 0.4, kind: 'mark' }], []);
  sim.placeLoco(0.72, 0.1, 0);                               // centre 2 cm inside the box's near face (x = 0.7)
  play(sim, 0.2);
  assert.ok(sim.plant.x + sim.P.L / 2 <= 0.703 && sim.plant.x > 0.6, `out by the near face (${sim.plant.x})`);
  assert.ok(Math.abs(sim.plant.y - 0.1) < 0.01, 'straight out, not sideways');
  assert.strictEqual(sim.lastUnstuck, 'mark');
});

test('an ordinary crash is still only a contact: nothing is moved', () => {
  const sim = new N.mr.Sim();
  sim.room.setPlanes([Object.assign({}, wallPlane, { matrix: pmat([0, 0, 1], [-1, 0, 0], [0, -1, 0], [0.8, 0, 0]) })], { inside: [0, 0] });
  play(sim, 8, pusher);
  assert.ok(Math.abs(sim.plant.x + sim.P.L / 2 - 0.8) < 0.01, `stopped at the wall (${sim.plant.x})`);
  assert.strictEqual(sim.unstuck, 0);
  assert.strictEqual(sim.stats.lastStop.cause, 'crash');
});

test('standing outside the room, it is brought back inside its floor; carried there in the air, it is left alone', () => {
  const floor = { matrix: pmat([1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, 0]), polygon: prect(-1, 1, -1, 1), orientation: 'horizontal', label: 'floor' };
  const sim = new N.mr.Sim();
  sim.room.setPlanes([floor], {});
  sim.placeLoco(1.6, 0.3, 0);
  play(sim, 0.2);
  assert.ok(sim.plant.x < 1.0 - sim.P.L / 2 && sim.plant.x > 0.8 && Math.abs(sim.plant.y - 0.3) < 0.02, `back inside (${sim.plant.x}, ${sim.plant.y})`);
  assert.strictEqual(sim.lastUnstuck, 'outside the room');
  // held up outside the room by a hand: no pulling it out of the hand
  const b = new N.mr.Sim();
  b.room.setPlanes([floor], {});
  b.placeLoco(0.5, 0, 0);
  const hold = (x, z, open) => [{ id: 'R', points: [{ name: 'thumb', x, y: 0.04 + open, z }, { name: 'index', x, y: -0.04 - open, z }] }];
  const T0 = b._srcT;
  for (let k = 0; k < 300; k++) { const t = b._srcT + 0.01 - T0, u = Math.max(0, Math.min(1, (t - 0.4) / 1.5)); b.advance(0.01, hold(0.5 + 1.2 * u, 0.04 + 1.2 * Math.min(1, u * 4), 0.03 * Math.max(0, 1 - (t - 0.1) / 0.15))); }
  // (over the fence, which is 1 m high: lower than that, the edge of the room stops a carried loco like a wall does)
  assert.ok(b.plant.x > 1.5 && b.height > 1.0, `carried out over the edge at ${b.plant.x}, ${b.height} m up`);
  assert.notStrictEqual(b.lastUnstuck, 'outside the room');
});

test('a hand that is told not to take hold (its pinch is marking) still pushes, and holds again when it may', () => {
  const sim = new N.mr.Sim({ ctrl: 'teacher' }), W = sim.P.W / 2;
  // thumb and finger close onto the two sides of the standing loco
  const grip = (T, noHold) => { const g = W + 0.004 + 0.03 * Math.max(0, 1 - (T - 0.2) / 0.15); return T < 0.2 ? [] : [{ id: 'R', noHold, points: [{ name: 'thumb', x: 0, y: g, z: 0.04 }, { name: 'index', x: 0, y: -g, z: 0.04 }] }]; };
  let T = 0; const seen = new Set();
  for (let k = 0; k < 120; k++) { T += 0.01; sim.advance(0.01, grip(T, true)); seen.add(sim.handInfo.mode); }
  assert.ok(!seen.has('hold') && !seen.has('lift'), `no hold while it may not: ${[...seen]}`);
  assert.ok(seen.has('push'), 'but the fingers still touch it');
  // the same fingers, allowed again, after coming off and touching once more
  for (let k = 0; k < 30; k++) { T += 0.01; sim.advance(0.01, []); }
  const t1 = T; seen.clear();
  for (let k = 0; k < 120; k++) { T += 0.01; sim.advance(0.01, grip(T - t1, false)); seen.add(sim.handInfo.mode); }
  assert.ok(seen.has('hold'), `holds when it may: ${[...seen]}`);
});

test('each rug type reaches the plant with its own grip and rolling resistance', () => {
  const M = N.mr.marks, ring = (r) => Array.from({ length: 40 }, (_, i) => [r * Math.cos(i / 40 * 2 * Math.PI), r * Math.sin(i / 40 * 2 * Math.PI)]);
  for (const type of Object.keys(M.RUG_TYPES)) {
    const sim = new N.mr.Sim({ ctrl: 'teacher' }), ph = M.rugPhys(type);
    sim.room.setMarks([], [Object.assign({ pts: ring(0.6), type, kind: 'rug' }, ph)]);
    for (let k = 0; k < 20; k++) sim.advance(0.01, []);
    assert.strictEqual(sim.plant._floorMu, ph.mu, type);
    assert.strictEqual(sim.world.patches[0].crr, ph.crr, type);
    assert.strictEqual(sim.room.rugAt(0, 0).type, type);
  }
});

// A made-up flat hand: wrist at (x, y, z), pointing along `yaw`, tilted by `tilt` rad about its own long axis.
function flatHand(x, y, z, yaw = 0, tilt = 0, curled = false) {
  const c = Math.cos(yaw), s = Math.sin(yaw), at = (f, l, up = 0) => { const lz = l * Math.sin(tilt) + up, ll = l * Math.cos(tilt); return [x + c * f - s * ll, y + s * f + c * ll, z + lz]; };
  const j = { wrist: at(0, 0), index: at(0.095, 0.03), middle: at(0.10, 0.005), pinky: at(0.085, -0.04), tip: curled ? at(0.10, 0.005, -0.07) : at(0.19, 0.005) };
  return { id: 'L', points: [], plat: N.mr.hands.palmPlatform(j, 0.012) };
}

test('a hand held out flat is a platform from the wrist to the fingertips; curled, to the knuckles; too steep, none', () => {
  const q = flatHand(0, 0, 0.9).plat;
  assert.ok(Math.abs(q.z - 0.912) < 1e-9 && q.tilt < 1e-6, 'level, half a hand\'s thickness above the joints');
  assert.ok(Math.abs(q.hx * 2 - 0.20) < 0.005 && Math.abs(q.hy * 2 - 0.094) < 0.005, `19 cm long, 7 cm between the knuckles plus the edges: ${q.hx * 2} x ${q.hy * 2}`);
  assert.ok(Math.abs(q.ang) < 0.03 && Math.abs(q.cx - 0.095) < 1e-9);
  assert.ok(flatHand(0, 0, 0.9, 0, 0, true).plat.hx * 2 < 0.12, 'fingers curled away: only the palm');
  const t = flatHand(0, 0, 0.9, 0, 0.35).plat;
  assert.ok(Math.abs(t.tilt - 0.35) < 1e-6 && t.ny < 0 && Math.abs(t.nx) < 1e-9, 'tilted up on the +y side: downhill is -y');
  assert.ok(N.mr.hands.platZ(t, t.cx, t.cy + 0.03) > t.z && N.mr.hands.platZ(t, t.cx, t.cy - 0.03) < t.z);
  assert.strictEqual(flatHand(0, 0, 0.9, 0, 1.0).plat, null, '57 degrees: nothing stands on that');
  assert.ok(flatHand(0, 0, 0.9, 0, Math.PI).plat.nz > 0.99, 'the back of the hand up is a platform too');
});

test('the loco stays on a flat hand: it lands on it, goes where the hand goes, turns with it, and falls when the hand is taken away', () => {
  const sim = new N.mr.Sim({ ctrl: 'teacher' }), pl = sim.plant;
  let hand = (T) => flatHand(-0.095, 0, 0.9);                     // palm centre under the loco at (0, 0)
  const run = (sec) => { for (let k = 0; k < Math.round(sec * 100); k++) { T += 0.01; sim.advance(0.01, hand(T) ? [hand(T)] : []); } };
  let T = 0;
  pl.z = 0.93;                                                       // let go of 2 cm above the palm
  run(1);
  assert.strictEqual(sim.onHand, 'L');
  assert.ok(Math.abs(sim.height - 0.912) < 0.003, `it stands on the hand, not on the floor: ${sim.height}`);
  assert.ok(!sim.last.truth.lifted, 'and its wheels carry it');
  // the hand moves 30 cm sideways and 20 cm up in a second: the loco comes along
  const t0 = T; hand = (t) => { const k = Math.min(1, t - t0); return flatHand(-0.095, 0.3 * k, 0.9 + 0.2 * k); };
  run(1.5);
  assert.ok(Math.abs(pl.y - 0.3) < 0.01 && Math.abs(pl.x) < 0.01, `carried: ${pl.x.toFixed(3)}, ${pl.y.toFixed(3)}`);
  assert.ok(Math.abs(sim.height - 1.112) < 0.003, `and up with it: ${sim.height}`);
  // the hand turns a quarter about the loco's place: the loco turns with it and stays on the palm
  const t1 = T; hand = (t) => { const a = Math.PI / 2 * Math.min(1, t - t1); return flatHand(-0.095 * Math.cos(a), 0.3 - 0.095 * Math.sin(a), 1.1, a); };
  run(1.5);
  assert.ok(Math.abs(pl.th - Math.PI / 2) < 0.05, `turned with the hand: ${pl.th}`);
  assert.ok(Math.hypot(pl.x, pl.y - 0.3) < 0.015 && sim.onHand === 'L');
  // the hand is gone: it falls to the floor
  hand = () => null; run(1.5);
  assert.strictEqual(sim.onHand, null);
  assert.ok(sim.height < 0.005, `on the floor: ${sim.height}`);
});

test('on a hand: tilted too far it slides off; it can drive off the edge; a hand lying on the floor or above it does not pick it up', () => {
  // tilting the hand sideways, a little more every second
  let sim = new N.mr.Sim({ ctrl: 'teacher' }), T = 0, off = null;
  sim.plant.z = 0.93;
  for (let k = 0; k < 1200 && off === null; k++) {
    T += 0.01; const tilt = Math.min(0.95, Math.max(0, T - 1) * 0.1);
    sim.advance(0.01, [flatHand(-0.095, 0, 0.9, 0, tilt)]);
    if (T > 1 && sim.onHand === null) off = tilt;
  }
  assert.ok(off !== null && off > 0.4 && off <= 0.82, `it left the hand at a tilt of ${off === null ? 'never' : (off * 57.3).toFixed(0) + ' degrees'}`);
  for (let k = 0; k < 100; k++) sim.advance(0.01, []);
  assert.ok(sim.height < 0.01, `and fell to the floor: ${sim.height}`);
  // a push along a level hand: it drives to the fingertips and over them
  sim = new N.mr.Sim({ ctrl: 'teacher' }); T = 0; sim.plant.z = 0.93;
  for (let k = 0; k < 100; k++) sim.advance(0.01, [flatHand(-0.095, 0, 0.9)]);
  sim.act('pushF');
  for (let k = 0; k < 300; k++) sim.advance(0.01, [flatHand(-0.095, 0, 0.9)]);
  assert.ok(sim.onHand === null && sim.height < 0.01 && sim.plant.x > 0.09, `off the fingertips and down: x ${sim.plant.x.toFixed(2)}, height ${sim.height.toFixed(3)}`);
  // a hand lying on the floor beside it, slid under its place: no lift
  sim = new N.mr.Sim({ ctrl: 'teacher' });
  for (let k = 0; k < 100; k++) sim.advance(0.01, [flatHand(-0.095, 0, 0.012)]);
  assert.strictEqual(sim.onHand, null); assert.ok(sim.height < 0.002);
  // a flat hand 10 cm above the standing loco (about to pat its roof): no lift either
  for (let k = 0; k < 100; k++) sim.advance(0.01, [flatHand(-0.095, 0, 0.19)]);
  assert.strictEqual(sim.onHand, null); assert.ok(sim.height < 0.002);
});

// Driving at the wall at x = 3: heading +y turned `a` degrees towards it, from 0.6 m away along its path.
function atWall(planes, a, ctrl = 'teacher', seconds = 10, y0 = -1.8) {
  const sim = new N.mr.Sim({ ctrl }), r = a * Math.PI / 180;
  sim.room.setPlanes(planes, { floorY: 0, inside: [0, 0] });
  sim.placeLoco(3 - (0.66 * Math.sin(r) + 0.035 * Math.cos(r)), y0, Math.PI / 2 - r);
  sim.act('pushF');
  let yMax = -9;
  for (let k = 0; k < seconds * 100; k++) { sim.advance(0.01, []); yMax = Math.max(yMax, sim.plant.y); }
  return { sim, yMax, stop: sim.stats.lastStop };
}
const m4 = (X, Y, Z, T) => [X[0], X[1], X[2], 0, Y[0], Y[1], Y[2], 0, Z[0], Z[1], Z[2], 0, T[0], T[1], T[2], 1];
const wallPiece = (X0, y0, y1) => ({ matrix: m4([0, 0, -1], [-1, 0, 0], [0, 1, 0], [X0, 0, -(y0 + y1) / 2]), polygon: [{ x: -(y1 - y0) / 2, z: 0 }, { x: (y1 - y0) / 2, z: 0 }, { x: (y1 - y0) / 2, z: 2.5 }, { x: -(y1 - y0) / 2, z: 2.5 }], orientation: 'vertical', label: 'wall' });

test('the loco slides along a wall it meets at a shallow angle and stops at a steep one; each meeting is logged', () => {
  const wall = [wallPiece(3, -4, 4)];
  for (const a of [10, 20, 30]) {
    const r = atWall(wall, a);
    assert.ok(r.yMax > 0, `${a} degrees: it runs on along the wall (got to y = ${r.yMax.toFixed(2)})`);
    assert.ok(Math.abs(Math.cos(r.sim.plant.th)) < 0.05, `${a} degrees: it ends up parallel to the wall`);
    assert.ok(!r.stop || r.stop.cause !== 'crash', `${a} degrees: no crash stop`);
    assert.strictEqual(r.sim.walls.slid, 1); assert.strictEqual(r.sim.walls.stopped, 0);
    assert.ok(/^wall at \d+ deg: slid along/.test(r.sim.walls.last), r.sim.walls.last);
    assert.ok(Math.abs(parseInt(r.sim.walls.last.match(/at (\d+) deg/)[1], 10) - a) <= 4, `the logged angle is about ${a}: ${r.sim.walls.last}`);
  }
  for (const a of [45, 60, 90]) {
    const r = atWall(wall, a, 'teacher', 7);
    assert.ok(r.stop && r.stop.cause === 'crash', `${a} degrees: a crash, and it stops`);
    assert.strictEqual(r.sim.walls.stopped, 1); assert.strictEqual(r.sim.walls.slid, 0);
    assert.ok(/stopped/.test(r.sim.walls.last), r.sim.walls.last);
  }
});

test('sliding along a wall, the loco is not caught by the next piece of the same wall, whether it is proud, back or askew', () => {
  for (const step of [0, 0.002, 0.005, 0.01, 0.02, -0.005, -0.02]) {
    const r = atWall([wallPiece(3, -4, 0.3), wallPiece(3 - step, 0.3, 4)], 15, 'teacher', 10, -1.0);
    assert.ok(r.yMax > 0.8, `next piece ${(step * 1000).toFixed(0)} mm proud: it passes the seam at y = 0.3 (got to ${r.yMax.toFixed(2)})`);
    assert.ok(!r.stop || r.stop.cause !== 'crash', `${(step * 1000).toFixed(0)} mm: no crash`);
  }
  // a real corner sticking 8 cm into the room does stop it
  const r = atWall([wallPiece(3, -4, 0.3), wallPiece(2.92, 0.3, 4)], 15, 'teacher', 10, -1.0);
  assert.ok(r.yMax < 0.35 && r.stop && r.stop.cause === 'crash', `a real step stops it at the seam: y = ${r.yMax.toFixed(2)}`);
});

test('a marked box on a table is not in the loco\'s way under the table, and is on the table', () => {
  const sim = new N.mr.Sim();
  sim.room.setMarks([{ cx: 0.3, cy: 0, hx: 0.1, hy: 0.1, ang: 0, z0: 0.74, hz: 0.94, kind: 'mark' }], []);
  sim.placeLoco(0.3, 0, 0);
  for (let i = 0; i < 20; i++) sim.advance(0.01, []);
  assert.ok(!sim.world.obstacles.some((o) => o.kind === 'mark'), 'under it on the floor: nothing in the way');
  assert.ok(sim.plant.x > 0.25 && sim.plant.x < 0.35, `and nothing pushed it out: ${sim.plant.x}`);
});
