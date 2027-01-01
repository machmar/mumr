// The rules (rules.js): phases, gold, the boulders' cycle and health, gate damage and winning, numb hands, where a block may go, the stick.
const test = require('node:test');
const assert = require('node:assert');
const T = require('./course.js');
const R = require('./rules.js');
const TABLE = { id: 't', cx: 0, cy: 0, hx: 0.7, hy: 0.35, ang: 0, z: 0.74, virtual: false };
const started = () => { const r = new R.Rules(); r.setTable(TABLE); r.start([0, 1], (k) => k, 0); return r; };

test('a boulder builds for 40 s, launches once, and a gate hit damages the other side\'s gate, for no gold', () => {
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
  assert.strictEqual(r.s.gold[0], g0);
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
  assert.ok(Math.abs(r.s.gold[1] - (g + 10 * r.s.set.trickle)) < 1e-9);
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
test('a mossy hand is overgrown for 10 s, or as the setting says; with the setting off it never is', () => {
  const r = started();
  r.numb('p1-left', 5, 4000);
  assert.ok(r.isNumb('p1-left', 14)); assert.ok(!r.isNumb('p1-left', 15.1)); assert.ok(!r.isNumb('p0-left', 6)); assert.deepStrictEqual(r.view().numb['p1-left'], { until: 15, from: 4000, secs: 10 });
  r.tick(15.1, 0.1); assert.deepStrictEqual(r.s.numb, {});
  r.set('moss', 5); r.numb('p1-left', 20); assert.ok(r.isNumb('p1-left', 24)); assert.ok(!r.isNumb('p1-left', 25.1)); r.tick(26, 0.1);
  r.set('moss', 0); assert.ok(!r.numb('p1-left', 30)); assert.ok(!r.isNumb('p1-left', 30.1));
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
    const c = T.fitCourse(TABLE, m), l = c.lanes[1], mid = T.along(l.main, l.cumMain, l.length * 0.4);
    const behind = T.along(l.main, l.cumMain, l.length * 0.4 + 0.03);
    assert.ok(!R.placeBlock(c, 0, 'fixed', mid, 0, behind).ok, `${m}: a boulder 3 cm past`);
    assert.ok(R.placeBlock(c, 0, 'fixed', mid, 0, T.along(l.main, l.cumMain, l.length * 0.4 + 0.2)).ok, `${m}: a boulder 20 cm past is fine`);
  }
});

// ---- the second headset run (2026-12-17)
test('money: a slow trickle on its own, every payment and gain recorded for the pages', () => {
  const r = started(), g = r.s.gold[0];
  r.tick(10, 10);
  assert.ok(r.s.gold[0] - g <= 5, `10 s of trickle: ${r.s.gold[0] - g}`);
  const n0 = r.s.evn;
  assert.ok(r.pay(0, 'fixed'));
  r.reward(0, 20, 'gold');
  const ev = r.s.events.filter((e) => e.n > n0);
  assert.deepStrictEqual(ev.map((e) => [e.side, e.amount, e.what]), [[0, -R.T.COST.fixed, 'fixed'], [0, 20, 'gold']]);
});
test('End goes back to Setup keeping the table, so the map can be changed', () => {
  const r = started();
  assert.ok(r.endMatch());
  assert.strictEqual(r.s.phase, 'setup'); assert.strictEqual(r.s.table.id, 't');
  assert.ok(r.setMap('spiral'));
});
test('placeBlock: a block goes on either lane, never overlapping another block; a fixed one never on ruins', () => {
  const c = T.fitCourse(TABLE, 's');
  const own = T.along(c.lanes[0].main, c.lanes[0].cumMain, c.lanes[0].length * 0.4);
  const r1 = R.placeBlock(c, 0, 'fixed', [own[0], own[1], own[2] + 0.03], 0, []);
  assert.ok(r1.ok, `on its own lane: ${r1.why}`);
  assert.strictEqual(R.placeBlock(c, 0, 'fixed', [own[0], own[1], own[2] + 0.03], 0, [], [{ p: r1.p, kind: 'fixed' }]).why, 'overlap');
  assert.strictEqual(R.placeBlock(c, 0, 'fixed', [own[0], own[1], own[2] + 0.03], 0, [], [], [{ p: r1.p }]).why, 'ruins');
  assert.ok(R.placeBlock(c, 0, 'loose', [own[0], own[1], own[2] + 0.03], 0, [], [], [{ p: r1.p }]).ok, 'a loose block may lie on ruins');
  assert.strictEqual(R.placeBlock(c, 0, 'fixed', [9, 9, 1], 0, []).why, 'lane');
});
test('a fixed block snaps onto the course from well above it, or from beside the lane (easier to place: second headset run)', () => {
  const c = T.fitCourse(TABLE, 's'), l = c.lanes[1], p = T.along(l.main, l.cumMain, l.length * 0.2), d = T.locate(c, 1, p).dir, n = [-d[1], d[0]];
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
  const hits = (gate, head, u = 1.05) => { const r = started(); r.s.set.gate = gate; r.s.set.head = head; let n = 0; while (!r.fallen(1)) { r.s.boulders[0] = { state: 'rolling', since: 0, hp: 100 }; r.gateHit(0, u, n); n++; } return n; };
  assert.deepStrictEqual([hits(2, null), hits(3, null), hits(5, null)], [2, 3, 5]);
  assert.strictEqual(hits(3, 1), 4, '(three and a half again)'); assert.strictEqual(hits(3, 0), 3, 'not the other side\'s');
  assert.ok(hits(2, null, 9) >= 2, 'never one hit');
});
test('a boulder that comes in as fast as a hard flick sends it (50 to 60 cm) takes about 70 of a gate, on every map; a clean run still a good third, and what is in between less (headset run 5)', () => {
  for (const { id, clean } of T.MAPS) for (const features of [1, 0]) {
    const r = started(); r.s.map = id; r.set('features', features); r.s.set.features = features; const m = T.MAPS.find((x) => x.id === id), own = (!features && m.cleanOff) || clean, hit = (u) => r._gateDamage(0, u, 1);
    assert.ok(Math.abs(hit(3) - 70) < 1.5 && hit(3.5) >= hit(3) && hit(9) < 71.5, `${id}: ${hit(3)}, ${hit(9)}`); assert.ok(hit(own) > 100 / 3 + 3 && hit(own) < 45, `${id}, a clean run: ${hit(own)}`);
    for (let u = 0; u < 3; u += 0.05) assert.ok(hit(u + 0.05) > hit(u) && hit(u + 0.05) < hit(u) + 2.5, `${id} at ${u}`);
  }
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

// ---- step 2: gold from the sky (2026-12-23)
const seeded = (a) => () => { a = (a * 16807) % 2147483647; return a / 2147483647; };
const spot = () => [0, 0, 1];
test('the gold settings: starting gold only before a match, the trickle and the meteorites at once', () => {
  const r = new R.Rules(); r.setTable(TABLE);
  assert.ok(r.set('gold', 120)); r.start([0, 1], (k) => k, 0); assert.deepStrictEqual(r.s.gold, [120, 120]); assert.ok(!r.set('gold', 30));
  r.set('trickle', 0); r.tick(10, 10); assert.deepStrictEqual(r.s.gold, [120, 120]);
  r.set('trickle', 0.8); r.tick(20, 10); assert.deepStrictEqual(r.s.gold, [128, 128]);
});
test('meteorites: as many a minute as the setting says, at uneven moments, both lanes alike, and none on "off"', () => {
  for (const [rate, least, most] of [[0, 0, 0], [1, 8, 12], [2.5, 21, 29], [6, 52, 68]]) {
    const r = new R.Rules({ random: seeded(7) }); r.setTable(TABLE); r.set('meteor', rate); r.start([0, 1], (k) => k, 0);
    const lanes = [0, 0], at = [];
    for (let t = 0; t < 600; t += 0.1) { r.sky(t, 0.1, spot); for (const n of r.s.nuggets) { lanes[n.lane]++; at.push(t); } r.s.nuggets = []; }
    const n = lanes[0] + lanes[1]; assert.ok(n >= least && n <= most, `${rate} a minute: ${n} in ten minutes`); assert.ok(Math.abs(lanes[0] - lanes[1]) <= 1, lanes.join());
    if (n > 9) { const gaps = at.slice(1).map((x, i) => x - at[i]); assert.ok(Math.max(...gaps) > 1.5 * Math.min(...gaps), 'uneven'); }
  }
});
test('a nugget glints for 2 s before it lies there, only a lying one can be taken, once, and at most four lie on a lane', () => {
  const r = new R.Rules({ random: seeded(3) }); r.setTable(TABLE); r.set('meteor', 6); r.start([0, 1], (k) => k, 0);
  let t = 0; while (!r.s.nuggets.length) r.sky(t += 0.1, 0.1, spot);
  const n = r.s.nuggets[0], g = r.s.gold[1];
  assert.ok(!n.down); assert.ok(!r.take(1, n.n), 'still falling'); r.sky(t + 1.9, 0, spot); assert.ok(!n.down); r.sky(t + 2.01, 0, spot); assert.ok(n.down);
  assert.ok(r.take(1, n.n)); assert.strictEqual(r.s.gold[1], g + n.sum); assert.deepStrictEqual(r.s.events[r.s.events.length - 1], { n: r.s.evn, side: 1, amount: n.sum, what: 'gold', p: [0, 0, 1] }); assert.ok(!r.take(1, n.n), 'gone');
  for (let i = 0; i < 3000; i++) r.sky(t += 0.1, 0.1, spot);
  assert.deepStrictEqual([0, 1].map((k) => r.s.nuggets.filter((x) => x.lane === k).length), [4, 4]);
  r.again(t); assert.deepStrictEqual(r.s.nuggets, []);
});
test('no free spot: the gold waits until there is one, and looks for it once a second', () => {
  const r = new R.Rules({ random: seeded(3) }); r.setTable(TABLE); r.set('meteor', 6); r.start([0, 1], (k) => k, 0);
  let asked = 0; for (let t = 0; t < 30; t += 0.1) r.sky(t, 0.1, () => { asked++; return null; });
  assert.ok(asked > 10 && asked <= 26, `asked ${asked} times`); assert.strictEqual(r.s.nuggets.length, 0); for (let t = 30; t < 31.2; t += 0.1) r.sky(t, 0.1, spot); assert.strictEqual(r.s.nuggets.length, 1, 'and only one');
});
test('whoever is behind is luckier with the size of the gold; not with the help switched off', () => {
  const mean = (gates, help, lane) => { const r = new R.Rules({ random: seeded(11) }); r.setTable(TABLE); r.set('help', help); r.start([0, 1], (k) => k, 0); r.s.gates = gates; let sum = 0; for (let i = 0; i < 4000; i++) sum += r.sum(lane); return sum / 4000; };
  const near = (a, b) => assert.ok(Math.abs(a - b) < 0.8, `${a} for ${b}`);
  near(mean([100, 100], 1, 0), 18); near(mean([30, 100], 1, 0), 27); near(mean([30, 100], 1, 1), 14); near(mean([75, 100], 1, 0), 22.5); near(mean([30, 100], 0, 0), 18);
});
test('gold comes down beside the middle of a lane where a boulder can fetch it: in no start or red zone, over no gap, on no block, ruins or other gold, and not before a boulder', () => {
  for (const m of T.MAPS) for (const height of [0.5, 1, 1.5]) {
    const c = T.fitCourse(TABLE, m.id, height), random = seeded(5);
    for (const k of [0, 1]) for (let i = 0; i < 60; i++) {
      const p = R.goldSpot(c, k, random), at = T.locate(c, k, p), j = c.jumps[k]; assert.ok(p, m.id);
      assert.ok(at.d > 0.02 && at.d < 0.032, `${m.id}: ${at.d} off the middle`); assert.ok(at.s >= T.C.BUILD && T.inWard(c, [p[0], p[1], p[2] + 0.01]) === null && Math.abs(p[2] - at.z) < 0.003); assert.ok(!j || at.side || at.at < j.from || at.at > j.land);
    }
  }
  const c = T.fitCourse(TABLE, 's'), l = c.lanes[0], P = (s) => T.along(l.main, l.cumMain, l.length * s), all = (o) => Array.from({ length: 150 }, () => R.goldSpot(c, 0, Math.random, o)).filter(Boolean), away = (list, q, d) => assert.ok(list.length > 20 && list.every((p) => Math.hypot(p[0] - q[0], p[1] - q[1]) > d));
  const mid = P(0.5);
  away(all({ blocks: [{ p: mid, kind: 'loose' }] }), mid, 0.03); away(all({ ruins: [{ p: mid }] }), mid, 0.03); away(all({ nuggets: [{ p: mid }] }), mid, 0.1);
  const ahead = all({ rolls: [{ p: mid, v: [0.1, 0, 0] }] }); assert.ok(ahead.length > 20 && ahead.every((p) => { const d = (T.locate(c, 0, p).s - 0.5) * l.length; return d < 0.001 || d > 0.25; }), 'not where one is about to pass');
});
test('no fixed block goes on top of gold', () => {
  const c = T.fitCourse(TABLE, 's'), l = c.lanes[0], mid = T.along(l.main, l.cumMain, l.length * 0.4);
  assert.strictEqual(R.placeBlock(c, 1, 'fixed', mid, 0, null, [], [], [{ p: mid }]).why, 'gold'); assert.ok(R.placeBlock(c, 1, 'fixed', mid, 0, null, [], [], [{ p: T.along(l.main, l.cumMain, l.length * 0.4 + 0.06) }]).ok);
});
test('every boulder has its own number, for its pattern', () => {
  const r = started(), seen = new Set(r.s.boulders.map((b) => b.n)); r.broke(0, 'worn', 1); seen.add(r.s.boulders[0].n); assert.strictEqual(seen.size, 3);
});
// ---- map features (step 3, 2026-12-23)
test('the giants breathe in turn, in and then out, only on a map whose giants snore, in a match, and with the features on', () => {
  const run = (map, on) => { const r = new R.Rules(); r.setTable(TABLE); r.setMap(map); r.set('features', on); r.start([0, 1], (k) => k, 10); const seen = []; for (let t = 10; t < 31; t += 0.05) { r.tick(t, 0.05); const s = r.s.snore, k = s && `${s.side} ${s.what}`; if (k !== seen[seen.length - 1]) seen.push(k); } return [r, seen]; };
  const [r, seen] = run('crossing', 1); assert.deepStrictEqual(seen, [null, '0 in', '0 out', null, '1 in', '1 out', null, '0 in', '0 out', null, '1 in', '1 out', null]);
  assert.ok(r.set('features', 0) === false, 'not during a match'); r.endMatch(); assert.strictEqual(r.s.snore, null);
  for (const [map, on] of [['s', 1], ['crossing', 0]]) assert.deepStrictEqual(run(map, on)[1], [null], map);
});
test('dew gives a boulder some of its light back, once per boulder, and never more than it had', () => {
  const r = started(); r.s.boulders[0].state = 'rolling'; assert.ok(!r.drink(0, [0, 0, 0]), 'a whole one leaves it'); r.s.boulders[0].hp = 50; const n = r.s.bursts.length;
  assert.ok(r.drink(0, [0, 0, 0])); assert.strictEqual(r.s.boulders[0].hp, 50 + R.T.DEW.HEAL); assert.strictEqual(r.s.bursts[n].kind, 'dew'); assert.strictEqual(r.s.bursts[n].side, 0);
  assert.ok(!r.drink(0, [0, 0, 0]), 'once'); r.broke(0, 'worn', 1); r.s.boulders[0].state = 'rolling'; r.s.boulders[0].hp = 95; assert.ok(r.drink(0, [0, 0, 0])); assert.strictEqual(r.s.boulders[0].hp, 100);
});
test('no block and no gold on a dew pool, and a way past it stays free', () => {
  const c = T.fitCourse(TABLE, 'spiral'), d = c.dew[0], at = T.locate(c, 0, d.p), yaw = Math.atan2(at.dir[1], at.dir[0]);
  assert.strictEqual(R.placeBlock(c, 1, 'fixed', [d.p[0], d.p[1], d.p[2] + 0.02], yaw, null).why, 'dew');
  const p = T.along(c.lanes[0].main, c.lanes[0].cumMain, at.at + 0.07); assert.ok(R.placeBlock(c, 1, 'fixed', [p[0], p[1], p[2] + 0.02], yaw, null).ok, '7 cm on');
  const random = seeded(3); for (let i = 0; i < 300; i++) { const q = R.goldSpot(c, 0, random); assert.ok(!q || Math.hypot(q[0] - d.p[0], q[1] - d.p[1]) > 0.05); }
});
test('a block on the millstone stands wholly on it, or wholly beside it', () => {
  for (const [hx, hy] of [[0.6, 0.3], [0.7, 0.35], [1.2, 0.5]]) {
    const c = T.fitCourse(Object.assign({}, TABLE, { hx, hy }), 'fork'), m = c.mill; let on = 0;
    for (let a = 0; a < 6.28; a += 0.3) for (let r = 0; r < m.r + 0.06; r += 0.007) {
      const at = [m.p[0] + r * Math.cos(a), m.p[1] + r * Math.sin(a), m.p[2] + 0.02], q = R.placeBlock(c, 0, 'fixed', at, a * 1.7, null); if (!q.ok) continue;
      const far = Math.hypot(q.p[0] - m.p[0], q.p[1] - m.p[1]), e = Math.hypot(R.BLOCK.fixed[0], R.BLOCK.fixed[1]) / 2; assert.ok(far <= m.r - e + 1e-6 || far >= m.r + e - 1e-6, `${hx}: ${far} of ${m.r}`); if (far < m.r) { on++; assert.ok(Math.abs(q.p[2] - m.p[2]) < 0.002); }
    }
    assert.ok(on > 60, `${on} on it`);
  }
});
test('gold never comes down on the millstone', () => {
  const c = T.fitCourse(TABLE, 'fork'), random = seeded(4); let n = 0; for (let i = 0; i < 400; i++) { const q = R.goldSpot(c, i % 2, random); if (q) { n++; assert.ok(Math.hypot(q[0] - c.mill.p[0], q[1] - c.mill.p[1]) > c.mill.r + 0.02, `${q}`); } } assert.ok(n > 300);
});
test('the crumbling bridge: the third boulder over it is the last; a new match has a whole one; no gold comes down on it', () => {
  const r = started(); assert.deepStrictEqual(r.s.bridges, [0, 0]); const n = r.s.bursts.length;
  assert.ok(!r.gone(1)); assert.strictEqual(r.crack(1, [0, 0, 0]), 1); r.crack(1, [0, 0, 0]); assert.ok(!r.gone(1)); r.crack(1, [0, 0, 0]); assert.ok(r.gone(1) && !r.gone(0)); assert.deepStrictEqual(r.s.bursts.slice(n).map((b) => b.kind), ['crack', 'crack', 'collapse']);
  r.endMatch(); r.start([0, 1], (k) => k, 0); assert.ok(!r.gone(1));
  const c = T.fitCourse(TABLE, 'fork'), random = seeded(5); for (let i = 0; i < 400; i++) { const q = R.goldSpot(c, 0, random), at = q && T.locate(c, 0, q), B = c.bridge[0]; assert.ok(!q || at.side || at.at < B.from - 0.01 || at.at > B.to + 0.01); }
});
test('a fallen bridge is mended stone by stone; whole again it is cracked, and carries two more boulders', () => {
  const N = [0, 1, 2, 3], r = started(), p = [0, 0, 0]; for (let i = 0; i < 3; i++) r.crack(0, p); assert.ok(N.every((n) => r.gone(0, n))); assert.ok(!r.gone(1, 0));
  assert.ok(r.lay(0, 1, p)); assert.ok(!r.lay(0, 1, p), 'it lies there already'); assert.ok(!r.lay(1, 0, p), 'that bridge stands'); assert.ok(!r.gone(0, 1) && r.gone(0, 0) && r.gone(0)); assert.strictEqual(r.s.bursts[r.s.bursts.length - 1].kind, 'laid');
  r.lay(0, 0, p); r.lay(0, 2, p); assert.ok(r.gone(0) && r.fits(0, 3)); r.lay(0, 3, p); assert.ok(!r.gone(0) && !r.gone(0, 2)); assert.strictEqual(r.s.bridges[0], 1);
  r.crack(0, p); assert.ok(!r.gone(0)); r.crack(0, p); assert.ok(N.every((n) => r.gone(0, n)), 'all four stones fall again');
  r.lay(0, 1, p); r.endMatch(); r.start([0, 1], (k) => k, 0); assert.deepStrictEqual([r.s.bridges, r.s.laid], [[0, 0], [0, 0]]);
});
test('a fallen bridge\'s stones go back in any order, only not the keystone as the very first', () => {
  const p = [0, 0, 0], orders = (a) => (a.length < 2 ? [a] : a.flatMap((x) => orders(a.filter((y) => y !== x)).map((o) => [x, ...o])));
  for (const o of orders([0, 1, 2, 3])) {
    const r = started(); for (let i = 0; i < 3; i++) r.crack(0, p); if (o[0] === 3) { assert.ok(!r.fits(0, 3) && !r.lay(0, 3, p) && r.gone(0, 3)); continue; }
    o.forEach((n, i) => { assert.ok(r.gone(0), `${o}: whole after ${i}`); assert.ok(r.fits(0, n) && r.lay(0, n, p), `${o}: stone ${n}`); }); assert.ok(!r.gone(0)); assert.strictEqual(r.s.bridges[0], 1);
  }
});
test('a trap is bought for the whole match, one in each place, and does nothing until it has its button; a boulder on that sets it off', () => {
  const r = started(), P = [0, 0, 0]; assert.deepStrictEqual(r.s.traps, []); assert.deepStrictEqual(['mouth', 'road', 'chisel', 'trunk', 'trap'].map((x) => R.T.COST[x]), [75, 150, 150, 80, undefined], 'each at its own price'); assert.ok(!r.pay(0, 'mouth'), 'more than one starts with'); r.s.gold[0] = R.T.COST.mouth; assert.ok(!r.pay(0, 'road')); assert.ok(r.pay(0, 'mouth')); assert.strictEqual(r.s.gold[0], 0);
  assert.ok(r.trap(0, 1, P)); assert.ok(!r.trap(0, 1, P), 'there is one already'); assert.ok(r.trap(0, 2, P)); assert.ok(r.trap(1, 1, P), 'the other side has its own places'); assert.strictEqual(r.s.traps.length, 3);
  assert.ok(!r.press(0, P, 5), 'it has no button yet'); assert.ok(r.aim(0, 0.4, 0.01, P)); assert.ok(!r.aim(0, 0.5, 0, P), 'the button stays where it is'); assert.ok(!r.aim(7, 0.5, 0, P)); assert.deepStrictEqual([r.s.traps[0].at, r.s.traps[0].off], [0.4, 0.01]);
  assert.ok(r.press(0, P, 5)); assert.strictEqual(r.s.traps[0].open, 5); assert.strictEqual(r.s.bursts.at(-1).kind, 'press'); assert.ok(!r.press(0, P, 6), 'it is open already'); assert.ok(!r.press(1, P, 6));
  assert.ok(r.put(0, { open: null, spit: 7 }, P, 'spit'), 'its kind changes it'); assert.strictEqual(r.s.traps[0].spit, 7); assert.strictEqual(r.s.bursts.at(-1).kind, 'spit'); assert.ok(r.press(0, P, 20), 'and it works again');
  assert.deepStrictEqual(r.s.pick, [{ trap: 0, button: 0 }, { trap: 0, button: 0 }]); assert.ok(!r.choose(0, 0)); assert.ok(!r.choose(0, 99)); assert.ok(!r.choose(0, 0, 99)); assert.ok(r.trap(0, 0, P, 'mouth', 'round')); assert.deepStrictEqual([r.s.traps[3].kind, r.s.traps[3].button], ['mouth', 'round']);
  r.again(5); assert.deepStrictEqual(r.s.traps, []);
});
test('no block and no gold on a trap, on its button, nor where its boulder comes out; on the empty places they may stand', () => {
  const c = T.fitCourse(TABLE, 'fork'), yaw = (d) => Math.atan2(d[1], d[0]), x = c.traps[1][1], b = T.spotOn(c, 1, x.at - 0.15, 0.01), traps = [{ side: 0, i: 1, at: b.at, off: b.off, open: null, spit: null }], at = (y, turn, list) => R.placeBlock(c, 0, 'fixed', [y.p[0], y.p[1], y.p[2] + 0.02], yaw(y.dir) + turn, null, [], [], [], list);
  for (const y of [x, x.out, b]) for (const turn of [0, Math.PI / 2]) { assert.strictEqual(at(y, turn, traps).why, 'trap'); assert.ok(at(y, turn, []).ok); assert.ok(at(y, turn, [{ ...traps[0], i: 0, at: null }]).ok); }
  assert.ok(at(b, 0, [{ ...traps[0], at: null }]).ok, 'its button lies on it still');
  const random = seeded(4); let n = 0; for (let i = 0; i < 400; i++) { const q = R.goldSpot(c, 1, random, { traps }); if (q) { n++; for (const y of [x, x.out, b]) assert.ok(Math.hypot(q[0] - y.p[0], q[1] - y.p[1]) > (y === b ? T.C.TRAP.button + 0.0115 : 0.03), `${q}`); } } assert.ok(n > 300);
});
test('the chisel splits a rolling boulder into three small ones: a third of its health each, and a third of the damage at the gate; the next one is made when the last is gone', () => {
  const r = started(), P = [0, 0, 0]; assert.ok(!r.split(0), 'it does not roll yet'); r.tick(100, 0); r.launch(0, 100); const n = r.s.boulders[0].n; r.knock(0, 1.3); const hp = r.s.boulders[0].hp; assert.ok(Math.abs(hp - 40) < 1e-9);
  const whole = started(); whole.tick(100, 0); whole.launch(0, 100); whole.s.boulders[0].hp = hp; const dmg = whole.gateHit(0, 0.6, 101);
  assert.ok(r.split(0)); assert.ok(!r.split(0), 'a small one is not split again'); const b = r.s.boulders[0]; assert.deepStrictEqual([b, ...b.more].map((x) => +x.hp.toFixed(6)), [1, 1, 1].map(() => +(hp / 3).toFixed(6))); assert.ok(Math.abs(r.view().boulders[0].hp - hp) < 1e-9, 'the display shows what is left of all three');
  assert.ok(!r.knock(0, 0.8, 2)); assert.ok(Math.abs(b.more[1].hp - (hp / 3 - 10)) < 1e-9); assert.ok(Math.abs(b.hp - hp / 3) < 1e-9, 'only that one');
  assert.ok(Math.abs(r.gateHit(0, 0.6, 101, 1) - dmg / 3) < 1e-6); assert.strictEqual(r.s.boulders[0].n, n, 'two still roll'); assert.strictEqual(b.more.length, 1); assert.ok(Math.abs(b.more[0].hp - (hp / 3 - 10)) < 1e-9);
  r.broke(0, 'lost', 102); assert.ok(Math.abs(b.hp - (hp / 3 - 10)) < 1e-9, 'the next one takes the place of the first'); assert.deepStrictEqual(b.more, []); assert.ok(!r.split(0)); assert.strictEqual(r.s.boulders[0].state, 'rolling');
  r.ownGate(0, 0.6, 103); assert.notStrictEqual(r.s.boulders[0].n, n); assert.strictEqual(r.s.boulders[0].state, 'building'); assert.strictEqual(r.s.boulders[0].more, undefined);
});
test('each of the three shines again in the dew by its own third, and once', () => {
  const r = started(), P = [0, 0, 0]; r.tick(100, 0); r.launch(1, 100); r.s.boulders[1].hp = 60; r.split(1); const b = r.s.boulders[1]; assert.ok(r.drink(1, P, 2)); assert.ok(Math.abs(b.more[1].hp - (20 + R.T.DEW.HEAL / 3)) < 1e-9); assert.ok(!r.drink(1, P, 2)); assert.ok(r.drink(1, P)); b.more[0].hp = 100 / 3; assert.ok(!r.drink(1, P, 1), 'it is whole');
  const d = started(); d.tick(100, 0); d.launch(1, 100); d.s.boulders[1].hp = 60; d.drink(1, P); d.split(1); assert.ok(!d.drink(1, P, 1), 'that boulder has had it');
});
test('where a kind of trap may go: the free places of the other side\'s road where it has the room it needs', () => {
  const small = T.fitCourse({ ...TABLE, hx: 0.6, hy: 0.3 }, 'crossing'), all = R.freePlaces(small, 0, 'mouth', []); assert.deepStrictEqual(all.map((x) => x.i), [0, 1]); assert.deepStrictEqual(R.freePlaces(small, 0, 'mouth', [{ side: 0, i: 0 }, { side: 1, i: 1 }]).map((x) => x.i), [1]);
  assert.deepStrictEqual(R.freePlaces(small, 0, 'chisel', []).map((x) => x.i), [0], 'a pier stands beside the second one');
});
