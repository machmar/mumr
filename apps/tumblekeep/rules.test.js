// The rules (rules.js): phases, gold, the boulders' cycle and health, gate damage and winning, numb hands, where a block may go, the stick.
const test = require('node:test');
const assert = require('node:assert');
const T = require('./course.js');
const R = require('./rules.js');
const TABLE = { id: 't', cx: 0, cy: 0, hx: 0.7, hy: 0.35, ang: 0, z: 0.74, virtual: false };
const started = () => { const r = new R.Rules(); r.setTable(TABLE); r.start([0, 1], (k) => k, 0); return r; };

test('a boulder builds for 20 s, launches once, and a gate hit damages the other side\'s gate and pays its side', () => {
  const r = started();
  assert.strictEqual(r.launch(0, 5), false);
  r.tick(20.1, 0.1); assert.strictEqual(r.s.boulders[0].state, 'ready');
  assert.strictEqual(r.launch(0, 21), true);
  const g0 = r.s.gold[0];
  const dmg = r.gateHit(0, 1.2, 23);
  assert.ok(dmg > 25 && dmg < 50, `damage ${dmg}`);
  assert.strictEqual(r.s.gates[1], R.T.GATE_HP - dmg);
  assert.strictEqual(r.s.hits[0], 1);
  assert.strictEqual(r.s.gold[0], g0 + R.T.REWARD_HIT);
  assert.strictEqual(r.s.boulders[0].state, 'building');
});
test('a worn boulder hits the gate softer; breaking the gate wins, and Again starts over', () => {
  const r = started();
  r.s.boulders[0] = { state: 'rolling', since: 0, hp: 50 };
  const soft = r.gateHit(0, 1.2, 1);
  r.s.boulders[0] = { state: 'rolling', since: 0, hp: 100 };
  const hard = r.gateHit(0, 1.2, 2);
  assert.ok(Math.abs(soft - hard / 2) < 1e-9);
  r.s.boulders[0] = { state: 'rolling', since: 0, hp: 100 }; r.s.gates[1] = 5;
  r.gateHit(0, 1.2, 3);
  assert.strictEqual(r.s.phase, 'over'); assert.strictEqual(r.s.winner, 0);
  r.again(10);
  assert.strictEqual(r.s.phase, 'match'); assert.deepStrictEqual(r.s.gates, [R.T.GATE_HP, R.T.GATE_HP]); assert.strictEqual(r.s.winner, null);
});
test('gold comes in every second; a block costs its price, and a side that cannot pay does not get it', () => {
  const r = started();
  const g = r.s.gold[1];
  r.tick(10, 10);
  assert.ok(Math.abs(r.s.gold[1] - (g + 10 * R.T.GOLD_RATE)) < 1e-9);
  r.s.gold[1] = R.T.COST.fixed;
  assert.strictEqual(r.pay(1, 'fixed'), true); assert.strictEqual(r.s.gold[1], 0);
  assert.strictEqual(r.pay(1, 'loose'), false); assert.strictEqual(r.s.gold[1], 0);
});
test('a boulder loses health from hard knocks only, and breaks when it has none', () => {
  const r = started();
  r.s.boulders[0] = { state: 'rolling', since: 0, hp: 100 };
  assert.strictEqual(r.knock(0, 0.1), false); assert.strictEqual(r.s.boulders[0].hp, 100);
  r.knock(0, 0.8); assert.ok(r.s.boulders[0].hp < 100);
  assert.strictEqual(r.knock(0, 10), true);
});
test('a numb hand is numb for 3 s', () => {
  const r = started();
  r.numb('p1-left', 5);
  assert.ok(r.isNumb('p1-left', 7)); assert.ok(!r.isNumb('p1-left', 8.1)); assert.ok(!r.isNumb('p0-left', 6));
});
test('the map is picked in Setup only', () => {
  const r = new R.Rules();
  assert.ok(r.setMap('spiral')); assert.strictEqual(r.s.map, 'spiral');
  assert.strictEqual(r.setMap('nowhere'), false);
  r.setTable(TABLE); r.start([0], () => 0, 0);
  assert.strictEqual(r.setMap('s'), false); assert.strictEqual(r.s.map, 'spiral');
});
test('placeBlock: on the lane coming at you, snapped, inside the rails; not on your own lane, the pad, the gate strip or right ahead of a boulder', () => {
  for (const m of T.MAPS) {
    const c = T.fitCourse(TABLE, m.id), l = c.lanes[1], i = Math.floor(l.main.length / 2), mid = l.main[i];
    for (const kind of ['fixed', 'loose']) {
      const off = [mid[0] + 0.03, mid[1] + 0.02, mid[2] + 0.04], r = R.placeBlock(c, 0, kind, off, 0.4, null);
      if (!r.ok) continue;                                                      // (an open spot: allowed or not, it must say why)
      const at = T.locate(c, 1, r.p);
      assert.ok(at.d + R.half(kind, r.turn)[1] <= T.C.LANE_W / 2 - 0.003 + 1e-9 || at.open, `${m.id} ${kind}: off ${at.d}`);
      assert.ok(Math.abs(r.p[2] - at.z) < 0.003, `${m.id}: on the surface`);
    }
    assert.strictEqual(R.placeBlock(c, 0, 'fixed', l.main[0], 0, null).why, 'zone', m.id);
    assert.strictEqual(R.placeBlock(c, 0, 'fixed', [9, 9, 1], 0, null).why, 'lane', m.id);
    const ahead = T.along(l.main, l.cumMain, T.locate(c, 1, mid).at - 0.06);
    assert.strictEqual(R.placeBlock(c, 0, 'fixed', mid, 0, ahead).why, 'ahead', m.id);
  }
});
test('stickForce: gentle at first, full after 1.5 s, never over the cap', () => {
  const f0 = R.stickForce([0, 1], 0), f1 = R.stickForce([0, 1], 1.5), f2 = R.stickForce([1, 1], 9);
  assert.ok(Math.abs(Math.hypot(...f0) - 0.3 * R.T.G_CAP) < 1e-9);
  assert.ok(Math.abs(Math.hypot(...f1) - R.T.G_CAP) < 1e-9);
  assert.ok(Math.hypot(...f2) <= R.T.G_CAP + 1e-9);
  assert.deepStrictEqual(R.stickForce([0, 0], 3), [0, 0]);
});
test('sideOf: the nearer end', () => {
  const c = T.fitCourse(TABLE, 's');
  assert.strictEqual(R.sideOf(c, [-1.2, 0]), 0); assert.strictEqual(R.sideOf(c, [1.2, 0.3]), 1);
});

// ---- the review's findings (Milestone 2)
test('after the match is over, a boulder that breaks or reaches a gate goes back to building; Setup resets the boulders (review #1)', () => {
  const r = started();
  r.s.boulders[1] = { state: 'rolling', since: 0, hp: 100 };
  r.s.phase = 'over'; r.s.winner = 0;
  r.gateHit(1, 1, 5);
  assert.strictEqual(r.s.boulders[1].state, 'building'); assert.strictEqual(r.s.hits[1], 0, 'no score after the end');
  r.s.boulders[1] = { state: 'rolling', since: 0, hp: 100 };
  r.broke(1, 'lost', 6); assert.strictEqual(r.s.boulders[1].state, 'building');
  r.s.boulders[0] = { state: 'rolling', since: 0, hp: 100 };
  r.toSetup('gone'); assert.ok(r.s.boulders.every((b) => b.state === 'building'));
});
test('placeBlock refuses a block right next to the other boulder, before or behind it, on either route (review #4)', () => {
  for (const m of ['s', 'fork']) {
    const c = T.fitCourse(TABLE, m), l = c.lanes[1], mid = T.along(l.main, l.cumMain, l.length * 0.5);
    const behind = T.along(l.main, l.cumMain, l.length * 0.5 + 0.03);
    assert.ok(!R.placeBlock(c, 0, 'fixed', mid, 0, behind).ok, `${m}: a boulder 3 cm past`);
    assert.ok(R.placeBlock(c, 0, 'fixed', mid, 0, T.along(l.main, l.cumMain, l.length * 0.5 + 0.2)).ok, `${m}: a boulder 20 cm past is fine`);
  }
});

// ---- the second headset run (2026-12-17)
test('money: a slow trickle on its own, bigger bumps for gate hits and blocks worn away, every payment and gain recorded for the pages', () => {
  const r = started(), g = r.s.gold[0];
  r.tick(10, 10);
  assert.ok(r.s.gold[0] - g <= 5, `10 s of trickle: ${r.s.gold[0] - g}`);
  const n0 = r.s.evn;
  assert.ok(r.pay(0, 'fixed'));
  r.reward(0, R.T.REWARD_WEAR, 'wear');
  assert.ok(R.T.REWARD_HIT >= 25 && R.T.REWARD_WEAR >= 10);
  const ev = r.s.events.filter((e) => e.n > n0);
  assert.deepStrictEqual(ev.map((e) => [e.side, e.amount, e.what]), [[0, -R.T.COST.fixed, 'fixed'], [0, R.T.REWARD_WEAR, 'wear']]);
});
test('End goes back to Setup keeping the table, so the map can be changed', () => {
  const r = started();
  assert.ok(r.endMatch());
  assert.strictEqual(r.s.phase, 'setup'); assert.strictEqual(r.s.table.id, 't');
  assert.ok(r.setMap('spiral'));
});
test('placeBlock: a block goes on either lane, never overlapping another block; a fixed one never on ruins', () => {
  const c = T.fitCourse(TABLE, 's');
  const own = T.along(c.lanes[0].main, c.lanes[0].cumMain, c.lanes[0].length * 0.5);
  const r1 = R.placeBlock(c, 0, 'fixed', [own[0], own[1], own[2] + 0.03], 0, []);
  assert.ok(r1.ok, `on its own lane: ${r1.why}`);
  assert.strictEqual(R.placeBlock(c, 0, 'fixed', [own[0], own[1], own[2] + 0.03], 0, [], [{ p: r1.p, kind: 'fixed' }]).why, 'overlap');
  assert.strictEqual(R.placeBlock(c, 0, 'fixed', [own[0], own[1], own[2] + 0.03], 0, [], [], [{ p: r1.p }]).why, 'ruins');
  assert.ok(R.placeBlock(c, 0, 'loose', [own[0], own[1], own[2] + 0.03], 0, [], [], [{ p: r1.p }]).ok, 'a loose block may lie on ruins');
  assert.strictEqual(R.placeBlock(c, 0, 'fixed', [9, 9, 1], 0, []).why, 'lane');
});
test('a fixed block snaps onto the course from well above it, or from beside the lane (easier to place: second headset run)', () => {
  const c = T.fitCourse(TABLE, 's'), l = c.lanes[1], p = T.along(l.main, l.cumMain, l.length * 0.5), d = T.locate(c, 1, p).dir, n = [-d[1], d[0]];
  for (const [dz, off] of [[0.25, 0], [0.33, 0], [0.005, 0], [0.04, T.C.LANE_W / 2 + 0.035], [0.15, -(T.C.LANE_W / 2 + 0.03)]]) {
    const r = R.placeBlock(c, 0, 'fixed', [p[0] + n[0] * off, p[1] + n[1] * off, p[2] + dz], 0, []);
    assert.ok(r.ok, `${dz} m above, ${off.toFixed(3)} m aside: ${r.why}`);
    assert.ok(T.locate(c, 1, r.p).d < T.C.LANE_W / 2, 'snapped onto the lane');
  }
  assert.strictEqual(R.placeBlock(c, 0, 'fixed', [p[0], p[1], p[2] + 0.6], 0, []).why, 'lane', 'not from 60 cm up');
  assert.strictEqual(R.placeBlock(c, 0, 'fixed', [p[0] + n[0] * 0.2, p[1] + n[1] * 0.2, p[2] + 0.05], 0, []).why, 'lane', 'not from 20 cm aside');
});
