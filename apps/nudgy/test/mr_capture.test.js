const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const N = require('../mr/index.js');
const C = N.mr.capture, W = N.mr.wire, AL = N.mr.align;

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} ${a} vs ${b}`);
const wire = (o) => JSON.parse(JSON.stringify(o));
const pusher = (T) => (T < 0.1 || T > 0.7 ? [] : [{ id: 'R', points: [{ name: 'index', x: -0.11 + 0.3 * (T - 0.1), y: 0, z: 0.04 }] }]);
const MARKS = [[{ cx: 1.6, cy: 0, hx: 0.05, hy: 1, ang: 0, hz: 1, k: 4000, c: 15, mu: 0.4, kind: 'mark' }], [{ cx: 0.6, cy: 0, hx: 0.2, hy: 0.4, ang: 0.3, mu: 0.9, crr: 0.05, type: 'rug' }]];
// a simulation that has done something: pushed off, over a rug, with a ball rolling
function busy(opts, secs = 3) {
  const sim = new N.mr.Sim(opts);
  sim.room.setMarks(...wire(MARKS));
  sim.things.add(0.4, 0.3, 0.3, [0.2, -0.1, 0]);
  for (let k = 0; k < Math.round(secs * 100); k++) sim.advance(0.01, pusher(k * 0.01));
  sim._acc = 0;
  return sim;
}
const fresh = (opts) => { const sim = new N.mr.Sim(opts); sim.room.setMarks(...wire(MARKS)); return sim; };
// both on from here with no hands; returns the largest difference seen and whether they decided the same
function together(a, b, secs) {
  let worst = 0, same = true;
  for (let k = 0; k < Math.round(secs * 100); k++) {
    a.advance(0.01, []); b.advance(0.01, []);
    worst = Math.max(worst, Math.hypot(a.plant.x - b.plant.x, a.plant.y - b.plant.y), Math.abs(a.plant.th - b.plant.th), Math.abs(a.plant.v - b.plant.v));
    if (a.last && b.last && a.last.uNext !== b.last.uNext) same = false;
    a.things.balls.forEach((q, i) => { worst = Math.max(worst, Math.hypot(q.x - b.things.balls[i].x, q.y - b.things.balls[i].y, q.z - b.things.balls[i].z)); });
  }
  return { worst, same };
}

test('nothing that changes in the core objects is forgotten', () => {
  const sim = busy({});
  // what is not state: set once, or worked out afresh in every step
  const NOT = { plant: ['_floorMu'], loop: ['dt', 'period', 'nSub', 'nCoast', 'nDrive'], teacher: [],
    sup: ['ticksPerS', 'onQ', 'offQ', 'cruiseQ', 'rampT', 'runTimeoutT', 'sleepAfterT', 'stallT', 'stallK', 'lowBattVrefCode', 'lowBattHoldT', 'releaseT', 'restartT', 'pollEvery', 'wakeQ', 'stillQ', 'ditherQ', 'ditherHalf', 'u0Q'] };
  for (const [name, obj] of [['plant', sim.plant], ['loop', sim.loop], ['sup', sim.sup], ['teacher', sim.teacher]]) {
    const scalars = Object.keys(obj).filter((k) => ['number', 'boolean', 'string'].includes(typeof obj[k]) || obj[k] === null);
    const missing = scalars.filter((k) => !C.FIELDS[name].includes(k) && !NOT[name].includes(k));
    assert.deepStrictEqual(missing, [], `${name}: fields that are neither captured nor known to be constant`);
    for (const k of C.FIELDS[name]) assert.ok(k in obj, `${name}.${k} is still there`);
  }
  // and our own generator gives the numbers the core's does
  const a = N.rng(7), b = N.mr.openRng(7);
  for (let k = 0; k < 50; k++) { assert.strictEqual(a.normal(0, 2), b.normal(0, 2)); assert.strictEqual(a.next(), b.next()); }
});

test('a full copy carries on exactly as the original, whatever drives it', () => {
  const nets = path.join(__dirname, '..', 'networks'), files = fs.existsSync(nets) ? fs.readdirSync(nets).filter((f) => f.endsWith('.json')) : [];
  const kinds = [{ ctrl: 'int8' }, { ctrl: 'float' }, { ctrl: 'teacher' }];
  if (files.length) kinds.push({ ctrl: 'loaded', net: JSON.parse(fs.readFileSync(path.join(nets, files[0]), 'utf8')) });
  for (const opts of kinds) {
    const a = busy(opts), b = fresh(opts);
    assert.ok(Math.abs(a.plant.v) > 0.02 || a.plant.x > 0.1, `${opts.ctrl}: it went somewhere (${a.plant.x} m)`);
    assert.ok(C.setFull(b, wire(C.full(a))));
    near(b.plant.x, a.plant.x, 0, 'at once'); assert.strictEqual(b.things.balls.length, 1); assert.strictEqual(b.hist.length, a.hist.length);
    const r = together(a, b, 2);
    assert.ok(r.worst < 1e-9, `${opts.ctrl}: they stay together (${r.worst})`);
    assert.ok(r.same, `${opts.ctrl}: and decide the same`);
  }
  assert.strictEqual(C.setFull(fresh({}), { v: 2 }), false);
  assert.strictEqual(C.setFull(fresh({}), null), false);
});

test('a state packet is close enough: through float32 and onto a simulation that had done something else', () => {
  for (const ctrl of ['int8', 'float', 'teacher']) {
    const a = busy({ ctrl }), b = fresh({ ctrl });
    for (let k = 0; k < 170; k++) b.advance(0.01, k > 20 && k < 60 ? [{ id: 'L', points: [{ name: 'index', x: 0.11 - 0.3 * (k - 20) * 0.01, y: 0, z: 0.04 }] }] : []);
    b._acc = 0;
    const f = C.fast(a, null);
    assert.strictEqual(f.nums.length, C.FAST.length + C.snapshot(a).h.length);
    const got = W.unpackState(W.packState({ clock: 1, count: 1, nums: f.nums, balls: f.balls }));
    assert.ok(C.setFast(b, got, null));
    near(b.plant.x, a.plant.x, 1e-6); near(b.plant.t, a.plant.t, 1e-4, 'the clock');
    assert.deepStrictEqual(C.snapshot(b).h.map((v) => Math.fround(v)), C.snapshot(a).h.map((v) => Math.fround(v)), 'the hidden state');
    assert.strictEqual(b.sup.dir, a.sup.dir); assert.strictEqual(b.sup.tick % b.sup.pollEvery, a.sup.tick % a.sup.pollEvery);
    assert.strictEqual(b.teacher.mode, a.teacher.mode); near(b.teacher.tStop, a.teacher.tStop, a.teacher.tStop < -1e8 ? 0 : 1e-3);
    const r = together(a, b, 0.5);
    assert.ok(r.worst < 0.005, `${ctrl}: within 5 mm after half a second (${(r.worst * 1000).toFixed(2)} mm)`);
  }
  // rubbish, and a packet from a controller with another layout, do no harm
  const sim = fresh({});
  assert.strictEqual(C.setFast(sim, { nums: [1, 2, 3], balls: [] }, null), false);
  const other = C.fast(busy({ ctrl: 'teacher' }), null), x = other.nums[C.FAST.indexOf('plant.x')];
  assert.ok(C.setFast(sim, other, null)); near(sim.plant.x, x, 1e-9, 'the motion is taken');
  assert.ok(sim.ctrl.net.h.every((v) => v === 0), 'the hidden state is left alone');
});

test('the balls: as many as there are, where they are, asleep or not', () => {
  const a = fresh({}), b = fresh({});
  a.things.add(0.5, 0.5); a.things.add(1, -0.5, 0.6, [0.3, 0, 0]);
  b.things.add(3, 3); b.things.add(3, 2); b.things.add(3, 1);
  for (let k = 0; k < 30; k++) a.advance(0.01, []);
  assert.ok(C.setFast(b, C.fast(a, null), null));
  assert.strictEqual(b.things.balls.length, 2);
  b.things.balls.forEach((q, i) => { const p = a.things.balls[i]; near(q.x, p.x, 1e-9); near(q.z, p.z, 1e-9); near(q.vx, p.vx, 1e-9); assert.strictEqual(q.asleep, p.asleep); assert.deepStrictEqual(q.q, p.q); });
  assert.ok(a.things.balls[0].asleep && !a.things.balls[1].asleep);
  a.things.clear();
  C.setFast(b, C.fast(a, null), null); assert.strictEqual(b.things.balls.length, 0);
});

test('between a headset\'s own frame and the common one, and back', () => {
  const sim = busy({}), f = { x: 0.7, y: -0.4, yaw: 40 * Math.PI / 180 };
  const s = C.snapshot(sim), back = C.move(f, C.move(f, s, true), false);
  for (const k of ['x', 'y', 'th', 'vx', 'vy']) near(back.plant[k], s.plant[k], 1e-9, k);
  back.balls[0].forEach((v, i) => near(v, s.balls[0][i], 1e-9, `ball ${i}`));
  assert.deepStrictEqual(C.move(null, s, true), s, 'no frame: as it is');
  // a quarter turn: a loco at (1, 0) heading along x, moving that way, with a ball rolling along x
  const q = { x: 0, y: 0, yaw: Math.PI / 2 };
  const one = C.move(q, Object.assign({}, s, { plant: Object.assign({}, s.plant, { x: 1, y: 0, th: 0, vx: 0.3, vy: 0 }), balls: [[1, 0, 0.12, 0.5, 0, 0, 0, 0, 0, 1, 0, 4, 2, 0]] }), true);
  near(one.plant.x, 0, 1e-12); near(one.plant.y, -1, 1e-12); near(one.plant.th, -Math.PI / 2, 1e-12); near(one.plant.vx, 0, 1e-12); near(one.plant.vy, -0.3, 1e-12);
  const b = one.balls[0];
  near(b[0], 0, 1e-12); near(b[1], -1, 1e-12); near(b[2], 0.12, 0, 'heights stay'); near(b[3], 0, 1e-12); near(b[4], -0.5, 1e-12);
  near(b[10], 4, 1e-12, 'its spin axis turned with it'); near(b[11], 0, 1e-12);
  near(b[8], -Math.SQRT1_2, 1e-12, 'and its own turn: a quarter about the vertical'); near(b[9], Math.SQRT1_2, 1e-12);
  // through the frames, two headsets agree: A's simulation put into B's is the same place in the room
  const fa = AL.fromPoints([0.2, 0.1], [1.7, 0.4]), fb = AL.fromPoints([-1, 2], [-1.3, 0.5]);
  const other = fresh({});
  assert.ok(C.setFast(other, wire(C.fast(sim, fa)), fb));
  const want = AL.fromCommon(fb, ...AL.toCommon(fa, sim.plant.x, sim.plant.y));
  near(other.plant.x, want[0], 1e-9); near(other.plant.y, want[1], 1e-9);
  near(AL.wrap(other.plant.th - (sim.plant.th - fa.yaw + fb.yaw)), 0, 1e-9);
  near(other.plant.v, sim.plant.v, 1e-9, 'its speed along itself is the same in any frame');
  // hands
  const src = [{ id: 'left', yaw: 0.2, plat: {}, points: [{ name: 'index', x: 1, y: 0, z: 0.5 }], joints: [[1, 0, 0.5]] }];
  const c = C.sourcesToCommon(q, src);
  near(c[0].points[0].x, 0, 1e-12); near(c[0].points[0].y, -1, 1e-12); near(c[0].points[0].z, 0.5, 0); near(c[0].joints[0][1], -1, 1e-12); near(c[0].yaw, 0.2 - Math.PI / 2, 1e-12);
  assert.ok(!('plat' in c[0])); assert.strictEqual(c[0].points[0].name, 'index');
  near(C.sourcesFromCommon(q, c)[0].points[0].x, 1, 1e-12);
  assert.strictEqual(C.sourcesToCommon(null, src), src);
});

test('the room of one headset in the other\'s simulation: the loco stops at the same wall', () => {
  const mat = (X, Y, Z, T) => [X[0], X[1], X[2], 0, Y[0], Y[1], Y[2], 0, Z[0], Z[1], Z[2], 0, T[0], T[1], T[2], 1];
  const rect = (x0, x1, z0, z1) => [{ x: x0, z: z0 }, { x: x1, z: z0 }, { x: x1, z: z1 }, { x: x0, z: z1 }];
  const wall = { matrix: mat([0, 0, 1], [-1, 0, 0], [0, -1, 0], [1.2, 0, 0]), polygon: rect(-1.5, 1.5, -2.5, 0), orientation: 'vertical', label: 'wall' };
  const floor = { matrix: mat([1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, 0]), polygon: rect(-2, 1.2, -1.5, 1.5), orientation: 'horizontal', label: 'floor' };
  const table = { matrix: mat([1, 0, 0], [0, 1, 0], [0, 0, 1], [-1, 0.4, 0]), polygon: rect(-0.3, 0.3, -0.3, 0.3), orientation: 'horizontal', label: 'table' };
  const a = new N.mr.Sim({ ctrl: 'teacher' });
  a.room.setPlanes([wall, floor, table], { inside: [0, 0], floorY: 0 });
  a.room.setMarks([], [{ cx: 0.5, cy: 0, hx: 0.2, hy: 0.3, ang: 0, mu: 0.9, crr: 0.05 }]);
  assert.ok(a.room.counts.walls >= 1 && a.room.floors.length === 1);
  // B has no room of its own and stands turned and shifted
  const fa = { x: 0, y: 0, yaw: 0 }, fb = { x: 0.5, y: -1, yaw: 0.6 };
  const b = new N.mr.Sim({ ctrl: 'teacher' });
  assert.ok(C.setRoom(b.room, wire(C.room(a.room, fa)), fb));
  b.room.setMarks([], [C.shapeFromCommon(fb, C.shapeToCommon(fa, { cx: 0.5, cy: 0, hx: 0.2, hy: 0.3, ang: 0, mu: 0.9, crr: 0.05 }))]);
  assert.ok(b.room.foreign);
  assert.deepStrictEqual(b.room.counts, a.room.counts);
  const inB = (x, y) => AL.fromCommon(fb, ...AL.toCommon(fa, x, y));
  for (const [x, y] of [[0.5, 0], [-1, 0], [1.19, 0.5], [0, 1.4]]) {
    const p = inB(x, y);
    assert.strictEqual(!!b.room.rugAt(...p), !!a.room.rugAt(x, y), `a rug at ${x}, ${y}`);
    near(b.room.supportAt(...p, 1), a.room.supportAt(x, y, 1), 1e-9, `what is under ${x}, ${y}`);
  }
  assert.strictEqual(b.room.floors.length, 1); near(b.room.floors[0][0][0], inB(...a.room.floors[0][0])[0], 1e-9);
  // the same push in both rooms: it stops at the wall, at the same place in the real room
  const drive = (sim, at) => {
    const s = at(0, 0), d = at(1, 0), th = Math.atan2(d[1] - s[1], d[0] - s[0]);
    sim.placeLoco(s[0], s[1], th);
    for (let k = 0; k < 900; k++) {
      const T = k * 0.01, p = at(-0.11 + 0.3 * (T - 0.1), 0);
      sim.advance(0.01, T < 0.1 || T > 0.7 ? [] : [{ id: 'R', points: [{ name: 'index', x: p[0], y: p[1], z: 0.04 }] }]);
    }
    return AL.toCommon(at === inB ? fb : fa, sim.plant.x, sim.plant.y);
  };
  const ea = drive(a, (x, y) => [x, y]), eb = drive(b, inB);
  assert.ok(ea[0] > 0.9 && ea[0] < 1.2, `it got to the wall: ${ea[0]}`);
  near(eb[0], ea[0], 0.001, 'the same x'); near(eb[1], ea[1], 0.001, 'the same y');
  // our own room again
  assert.ok(C.setRoom(b.room, null)); assert.ok(!b.room.foreign); assert.strictEqual(b.room.counts.walls, 0);
  assert.strictEqual(C.setRoom(b.room, { v: 3 }), false);
});
