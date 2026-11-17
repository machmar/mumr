const test = require('node:test');
const assert = require('node:assert');
const L = require('./core/index.js');
const N = require('./net.js');
const Fl = require('./flight.js');
const Fk = require('./flock.js');
const { BRANCH } = require('./branch.js');

const FEEDER = { x: 1.5, y: -0.5, yaw: 0.8 };

function run(seed, hours, feeder = FEEDER) {
  const branch = Fl.defaultBranch(feeder);
  Fl.inject(L, Fl.garden({ feeder, branch, tips: BRANCH.tips }));
  const w = new L.World({ scenario: 'winter', seed, startHour: 7.4 });
  const F = Fl.makeF(feeder), av = new Fl.Avoider(), frames = [];
  for (let i = 0; i < hours * 36000; i++) { w.stepOnce(); if (i % 10 === 0) frames.push({ t: w.t, birds: Fk.sample(L, w.nature, w.t, F, av, [], []), slots: w.nature.slotPos }); }
  return { w, F, frames };
}

test('the flock: a morning of birds through F: perched birds sit on the perches where the feeder is, packets round-trip, nothing is lost or wild', () => {
  const { F, frames } = run(20270113, 2);
  const seen = new Set(); let perched = 0, flying = 0, waiting = 0, packed = 0;
  for (const fr of frames) {
    const bytes = N.pack({ seq: packed++, birds: fr.birds }), u = N.unpack(new DataView(bytes.buffer));
    assert.ok(u, 'a packet that unpacks'); assert.strictEqual(u.birds.length, fr.birds.length);
    for (const [k, b] of fr.birds.entries()) {
      assert.ok([b.x, b.y, b.z].every((v) => Math.abs(v) < 40), `inside the packet's range (${b.x}, ${b.y}, ${b.z})`);
      assert.ok(b.z >= -0.01 && b.z < 12, `above the floor and not in orbit (${b.z})`);
      near(u.birds[k].x, b.x, 0.0006); near(u.birds[k].z, b.z, 0.0006);
      seen.add(b.sp);
      if (b.state === N.STATE.perch || b.state === N.STATE.peck) {
        perched++;
        const at = F.toCommon(fr.slots[b.perch].at);
        assert.ok(Math.hypot(b.x - at[0], b.y - at[1], b.z - at[2]) < 0.03, `a perched bird is on its slot (${b.perch})`);
      } else if (b.state === N.STATE.fly || b.state === N.STATE.land) flying++; else if (b.state === N.STATE.wait) waiting++;
    }
  }
  assert.ok(perched > 20 && flying > 20 && waiting > 20, `birds arrive, wait, land and perch in two hours (${perched} perched, ${flying} flying, ${waiting} waiting samples)`);
  assert.ok(seen.size >= 3, `several species (${seen.size})`);
});

test('the flock: the same morning with the feeder somewhere else is the same morning, moved (Rule: the core never sees the room)', () => {
  const a = run(5, 1, { x: 0, y: 0, yaw: 0 }), b = run(5, 1, { x: 3, y: 2, yaw: Math.PI / 2 });
  assert.strictEqual(a.frames.length, b.frames.length);
  // distances between a perched bird and the feeder are the same (the garden moved with the feeder, so the whole run is the same run)
  let compared = 0;
  a.frames.forEach((fa, i) => {
    const fb = b.frames[i];
    assert.strictEqual(fa.birds.length, fb.birds.length);
    fa.birds.forEach((x, k) => {
      const y = fb.birds[k];
      assert.strictEqual(x.id, y.id); assert.strictEqual(x.state, y.state);
      near(Math.hypot(x.x, x.y), Math.hypot(y.x - 3, y.y - 2), 1e-6); near(x.z, y.z, 1e-9);
      compared++;
    });
  });
  assert.ok(compared > 0, 'something was compared');
});

test('the flock: a bird crossing a wall is kept out of it, the others are not touched', () => {
  const feeder = { x: 0, y: 0, yaw: 0 };
  Fl.inject(L, Fl.garden({ feeder, branch: Fl.defaultBranch(feeder), tips: BRANCH.tips }));
  const w = new L.World({ scenario: 'winter', seed: 11, startHour: 7.4 }), F = Fl.makeF(feeder), av = new Fl.Avoider();
  const wall = { cx: -1, cy: 0, hx: 0.05, hy: 3, z0: 0, z1: 3, ang: 0, kind: 'wall' };       // a wall across x = -1, between the gate (x = -3) and the feeder
  let inside = 0, flights = 0, free = 0;
  for (let i = 0; i < 30000; i++) {
    w.stepOnce();
    if (i % 2) continue;
    for (const b of Fk.sample(L, w.nature, w.t, F, av, [wall], [])) if (b.state === N.STATE.fly || b.state === N.STATE.flee) { flights++; if (Math.abs(b.x + 1) < 0.2) inside++; }
    for (const b of Fk.sample(L, w.nature, w.t, F, null, [], [])) if (b.state === N.STATE.fly && Math.abs(b.x + 1) < 0.2) free++;
  }
  assert.ok(flights > 10, 'birds flew');
  assert.ok(free > 0, 'without the wall some birds cross it');
  assert.strictEqual(inside, 0, 'with the wall none are inside its grown box (20 cm of it)');
});

test('moving(): flying counts, sitting still does not', () => {
  assert.strictEqual(Fk.moving([{ state: N.STATE.perch, sp: 1 }, { state: N.STATE.wait, sp: 2 }]), false);
  assert.strictEqual(Fk.moving([{ state: N.STATE.perch, sp: 1 }, { state: N.STATE.fly, sp: 2 }]), true);
  assert.strictEqual(Fk.moving([{ state: N.STATE.perch, sp: N.SP.squirrel }]), true);
});

function near(a, b, eps) { assert.ok(Math.abs(a - b) <= eps, `${a} vs ${b}`); }
