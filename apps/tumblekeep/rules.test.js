// The rules (rules.js): phases, gold, the boulders' cycle and health, gate damage and winning, numb hands, where a block may go, the stick.
const test = require('node:test');
const assert = require('node:assert');
const T = require('./course.js');
const R = require('./rules.js');
const TABLE = { id: 't', cx: 0, cy: 0, hx: 0.7, hy: 0.35, ang: 0, z: 0.74, virtual: false };
const started = () => { const r = new R.Rules(); r.setTable(TABLE); r.start([0, 1], (k) => k, 0); return r; };

test('a boulder builds for 40 s, launches once, and a gate hit damages the other side\'s gate and pays its side', () => {
  const r = started();
  assert.strictEqual(r.launch(0, 5), false);
  r.tick(39.9, 0.1); assert.strictEqual(r.s.boulders[0].state, 'building');
  r.tick(40.1, 0.1); assert.strictEqual(r.s.boulders[0].state, 'ready');
  assert.strictEqual(r.launch(0, 41), true);
  const g0 = r.s.gold[0];
  const dmg = r.gateHit(0, 1.25, 50);
  assert.ok(dmg > 100 / 3 + 3 && dmg < 50, `a good hit: ${dmg}`);
  assert.strictEqual(r.s.gates[1], R.T.GATE_HP - dmg);
  assert.strictEqual(r.s.hits[0], 1);
  assert.strictEqual(r.s.gold[0], g0 + R.T.REWARD_HIT);
  assert.strictEqual(r.s.boulders[0].state, 'building');
});
test('a worn boulder hits the gate softer; the one that breaks it rolls on whole, and wins in the ear; Again starts over', () => {
  const r = started();
  r.s.boulders[0] = { state: 'rolling', since: 0, hp: 50 };
  const soft = r.gateHit(0, 1.2, 1);
  r.s.boulders[0] = { state: 'rolling', since: 0, hp: 100 };
  const hard = r.gateHit(0, 1.2, 2);
  assert.ok(Math.abs(soft - hard / 2) < 1e-9);
  r.s.boulders[0] = { state: 'rolling', since: 0, hp: 100 }; r.s.gates[1] = 5;
  r.gateHit(0, 1.2, 3);
  assert.strictEqual(r.s.gates[1], 0); assert.strictEqual(r.s.phase, 'match', 'not won yet'); assert.strictEqual(r.s.boulders[0].state, 'rolling'); assert.strictEqual(r.s.boulders[0].hp, 100);
  assert.ok(r.inEar(0)); assert.ok(!r.inEar(1), 'only one wins');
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
test('stickForce: gentle at first, full after 0.4 s, never over the cap, and far more than the steepest climb', () => {
  assert.ok(R.T.STICK > 0.15 * 3);
  const f0 = R.stickForce([0, 1], 0), f1 = R.stickForce([0, 1], 0.4), f2 = R.stickForce([1, 1], 9);
  assert.ok(Math.abs(Math.hypot(...f0) - 0.7 * R.T.STICK) < 1e-9);
  assert.ok(Math.abs(Math.hypot(...f1) - R.T.STICK) < 1e-9);
  assert.ok(Math.hypot(...f2) <= R.T.STICK + 1e-9);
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

// ---- how a roll feels (2026-12-20)
test('game settings: one step at a time, back to normal, counted; course height and head start only before a match', () => {
  const r = new R.Rules();
  assert.strictEqual(R.changed(r.s.set), 0);
  assert.ok(r.set('build')); assert.strictEqual(r.s.set.build, 60);
  assert.ok(r.set('build')); assert.strictEqual(r.s.set.build, 20, 'round again');
  assert.ok(r.set('height', 0.5)); assert.ok(r.set('head', 1)); assert.strictEqual(R.changed(r.s.set), 3);
  assert.ok(!r.set('build', 7) && !r.set('nothing')); assert.strictEqual(r.s.set.build, 20);
  r.setTable(TABLE); r.start([0, 1], (k) => k, 0);
  assert.ok(!r.set('height') && !r.set('head')); assert.ok(r.set('weight', 22));
  r.setBack(); assert.deepStrictEqual([r.s.set.weight, r.s.set.build, r.s.set.height, r.s.set.head], [14, 40, 0.5, 1], 'in a match only what may change then');
  r.endMatch(); assert.strictEqual(r.s.set.height, 0.5, 'they stay for the next match');
  r.setBack(); assert.strictEqual(R.changed(r.s.set), 0);
});
test('build-up time and weight count from the next boulder on', () => {
  const r = started();
  r.set('build', 20); r.set('weight', 7);
  r.tick(21, 1); assert.strictEqual(r.s.boulders[0].state, 'building', 'this one was begun with 40 s');
  r.tick(41, 1); r.launch(0, 42); assert.strictEqual(r.s.boulders[0].weight, 14);
  r.broke(0, 'lost', 50); assert.strictEqual(r.s.boulders[0].weight, 7);
  r.tick(70.5, 1); assert.strictEqual(r.s.boulders[0].state, 'ready');
});
test('next boulder right after the flick: it builds while the last one rolls, and waits for it to be gone', () => {
  const r = started();
  r.set('next', 'flick'); r.tick(41, 1);
  r.launch(0, 41); assert.strictEqual(r.built(0, 41), 0); assert.ok(Math.abs(r.built(0, 61) - 0.5) < 1e-9);
  r.tick(90, 1); assert.strictEqual(r.s.boulders[0].state, 'rolling'); assert.strictEqual(r.built(0, 90), 1);
  r.broke(0, 'worn', 90); r.tick(90.1, 0.1); assert.strictEqual(r.s.boulders[0].state, 'ready');
  r.launch(0, 91); r.broke(0, 'worn', 101); assert.ok(Math.abs(r.built(0, 101) - 0.25) < 1e-9, 'the rest of its 40 s');
  r.set('next', 'roll'); r.tick(140, 1); r.launch(0, 141); assert.strictEqual(r.built(0, 170), 0); r.broke(0, 'worn', 170); assert.strictEqual(r.built(0, 170), 0);
});
test('gate strength: 2, 3 or 5 good hits, and a head start makes one gate half as strong again', () => {
  const hits = (gate, head, u = 1.25) => { const r = started(); r.s.set.gate = gate; r.s.set.head = head; let n = 0; while (!r.fallen(1)) { r.s.boulders[0] = { state: 'rolling', since: 0, hp: 100 }; r.gateHit(0, u, n); n++; } return n; };
  assert.deepStrictEqual([hits(2, null), hits(3, null), hits(5, null)], [2, 3, 5]);
  assert.strictEqual(hits(3, 1), 4, '(three and a half again)'); assert.strictEqual(hits(3, 0), 3, 'not the other side\'s');
  assert.ok(hits(2, null, 9) >= 2, 'never one hit');
});
test('fixed blocks may stand as close as half their thickness, one behind the other or side by side; not closer (headset run 2026-12-22)', () => {
  const c = T.fitCourse(TABLE, 's'), l = c.lanes[0], at = l.length * 0.1 + 0.06, put = (d, blocks) => { const p = T.along(l.main, l.cumMain, d); return R.placeBlock(c, 0, 'fixed', [p[0], p[1], p[2] + 0.03], Math.atan2(T.locate(c, 0, p).dir[1], T.locate(c, 0, p).dir[0]), [], blocks); };
  const a = put(at, []); assert.ok(a.ok, a.why);
  const gap = (r) => Math.hypot(r.p[0] - a.p[0], r.p[1] - a.p[1]) - R.BLOCK.fixed[0];
  let closest = null; for (let d = 0; d < 0.06; d += 0.001) { const r = put(at + d, [{ p: a.p, q: a.q, kind: 'fixed' }]); if (r.ok) { closest = gap(r); break; } }
  assert.ok(closest !== null && closest > 0.007 && closest < 0.0125, `the closest: ${closest} m apart`);
  assert.strictEqual(put(at + 0.012, [{ p: a.p, q: a.q, kind: 'fixed' }]).why, 'overlap');
  assert.ok(put(at + 0.03, [], []).ok);
});
test('the fork: a block may stand on the long route right up to where it joins, and only inside the drawn barrier it may not', () => {
  const c = T.fitCourse(TABLE, 'fork'), l = c.lanes[0], ok = [];
  for (let d = 0.05; d < 0.4; d += 0.01) {
    const p = T.along(l.side, l.cumSide, l.sideLength - d), n = T.along(l.main, l.cumMain, l.length - 0.1), r = R.placeBlock(c, 1, 'fixed', [p[0], p[1], p[2] + 0.02], 0, []);
    const main = Math.min(...Array.from({ length: 41 }, (_, i) => { const q = T.along(l.main, l.cumMain, l.length - (c.wards[1] * i) / 40); return Math.hypot(q[0] - p[0], q[1] - p[1]); })); void n;
    if (main > 0.08) assert.ok(r.ok, `${d.toFixed(2)} m before the end, ${main.toFixed(3)} m from the barrier: ${r.why}`); if (r.ok) ok.push(d);
  }
  assert.ok(ok.length > 5 && ok[0] < 0.25, `from ${ok[0]} m`);
});
test('the crossing: a block may stand anywhere but in the barriers and on the start pads: on the kick, at the gap\'s edges and in the lane under it (headset run 4)', () => {
  for (const [l, w] of [[1.1, 0.55], [1.4, 0.7], [2.4, 1.0]]) {
    const c = T.fitCourse({ cx: 0, cy: 0, ang: 0.3, z: 0.7, hx: l / 2, hy: w / 2 }, 'crossing');
    for (const j of [0, 1]) for (const kind of ['fixed', 'loose']) for (const turn of [0, Math.PI / 2]) for (let d = T.C.BUILD * c.lanes[j].length + 0.01; d < c.lanes[j].length - c.wards[1 - j] - 0.05; d += 0.01) {
      const m = c.lanes[j], J = c.jumps[j], p = T.along(m.main, m.cumMain, d), dir = T.locate(c, j, p).dir, r = R.placeBlock(c, 0, kind, [p[0], p[1], p[2] + 0.02], Math.atan2(dir[1], dir[0]) + turn, []), label = `${l} x ${w}, lane ${j}, ${d.toFixed(2)} m, ${kind}`;
      assert.ok(r.ok, `${label}: ${r.why}`);
      const gap = d > J.lip && d < J.land, on = T.locate(c, gap ? 1 - j : j, r.p), e = R.half(kind, r.turn)[0];
      assert.ok(Math.abs(r.p[2] - on.z) < 0.004 && on.d < T.C.LANE_W / 2, `${label}: it lies on ${gap ? 'the lane under the gap' : 'its own lane'}`);
      if (!gap) assert.ok(on.at + e <= J.lip + 1e-6 || on.at - e >= J.land - 1e-6, `${label}: part of it over the gap`);
    }
  }
});
