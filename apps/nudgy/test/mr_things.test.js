const test = require('node:test');
const assert = require('node:assert');
const N = require('../mr/index.js');
const { BALL, Things } = N.mr.things;
const run = (sim, sec, each) => { for (let k = 0; k < Math.round(sec * 100); k++) { sim.advance(0.01, []); if (each) each(k / 100); } };
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''}: ${a} is not within ${tol} of ${b}`);

test('a ball on its own: it lies still, a rolling one comes to rest, a dropped one bounces to the right height', () => {
  const sim = new N.mr.Sim();
  const still = sim.things.add(1, 1), rolling = sim.things.add(0, 2, undefined, [1, 0, 0]), dropped = sim.things.add(-1, -1, 1 + BALL.r);
  assert.strictEqual(sim.things.add(3, 3), null, 'three is the most');
  let top = 0, bounced = false, was = 0;
  run(sim, 9, () => { if (was < 0 && dropped.vz > 0) bounced = true; was = dropped.vz; if (bounced) top = Math.max(top, dropped.z - BALL.r); });
  assert.deepStrictEqual([still.x, still.y, still.z, still.vx, still.vy], [1, 1, BALL.r, 0, 0]);
  near(rolling.x, 1 / (2 * BALL.crr * 9.81), 0.15, 'from 1 m/s it rolls v^2 / (2 crr g)');
  assert.strictEqual(Math.hypot(rolling.vx, rolling.vy), 0);
  assert.ok(Math.abs(rolling.q[3]) < 0.999, 'and it has turned while rolling');
  near(top, BALL.e * BALL.e * 1, 0.04, 'dropped from 1 m it comes back to e^2 of that');
  near(dropped.z, BALL.r, 1e-6, 'and ends lying on the floor'); assert.ok(dropped.ground);
});

test('the room: it bounces off a box, lies on top of a low one and rolls off its edge', () => {
  const sim = new N.mr.Sim();
  sim.room.setMarks([{ cx: 2, cy: 0, hx: 0.1, hy: 0.5, ang: 0, hz: 1 }, { cx: -2, cy: 0, hx: 0.3, hy: 0.3, ang: 0.4, hz: 0.2 }], []);
  const b = sim.things.add(1, 0, undefined, [1.5, 0, 0]);
  let back = 0;
  run(sim, 1.5, () => { back = Math.min(back, b.vx); assert.ok(b.x < 1.9 - BALL.r + 0.005, `it never goes into the box: ${b.x}`); });
  assert.ok(back < -0.7 && back > -1.2, `it came back off the box at ${back} m/s`);
  // dropped onto the low box it ends on top of it
  const c = sim.things.add(-2, 0, 0.8);
  run(sim, 4);
  near(c.z, 0.2 + BALL.r, 0.002, 'on the box'); assert.ok(Math.hypot(c.x + 2, c.y) < 0.3);
  // rolled off its edge it ends on the floor beside it
  c.vx = 0.8; run(sim, 5);
  near(c.z, BALL.r, 1e-6, 'on the floor'); assert.ok(Math.hypot(c.x + 2, c.y) > 0.3 + BALL.r - 0.01, 'beside the box, not in it');
});

test('what pushes the loco pushes the ball back just as hard, and a ball in the way of where the loco is put moves aside', () => {
  const T = new Things(new N.mr.room.Room());
  const b = T.add(0.2, 0.03);
  const at = { t: 0, v: 0.3, driving: true, x: 0, y: 0, sp: 0.3 };
  T.period(0.01, at);
  const L = { x: 0, y: 0, th: 0.2, vx: 0.3, vy: 0.05, wz: 0, z0: 0, hl: 0.07, hw: 0.035, H: 0.086 };
  let ix = 0, iy = 0, n = 0;
  for (let k = 0; k < 400; k++) { L.x += L.vx * 0.0002; L.y += L.vy * 0.0002; const f = T.sub(0.0002, L); ix += f.fx * 0.0002; iy += f.fy * 0.0002; if (f.fx) n++; }
  assert.ok(n > 20 && ix < -0.01, `they were in contact and the loco was pushed back: ${ix} N s over ${n} steps`);
  // the ball's momentum (it slid: the floor's grip gave it some spin, which is the rest) against the impulse on the loco
  const px = b.m * b.vx, py = b.m * b.vy, spin = BALL.roll * b.m * b.r * Math.hypot(b.wx, b.wy);
  near(Math.hypot(px, py) + spin, Math.hypot(ix, iy), 0.12 * Math.hypot(ix, iy), 'impulse on the loco = momentum and spin of the ball');
  assert.ok(px > 0, 'the ball went the way the loco came from');
  // a contact never pushes harder than fmax, and a ball deep in the loco is moved out of it instead
  const U = new Things(new N.mr.room.Room()); const d = U.add(0.1, 0);
  U.period(0.01, at);
  const f = U.sub(0.0002, Object.assign({}, L, { th: 0, vx: 0, vy: 0 }));
  assert.ok(Math.hypot(f.fx, f.fy) > 1 && Math.hypot(f.fx, f.fy) <= BALL.fmax + 1e-9);
  assert.ok(Math.hypot(d.x - 0.07, d.z - 0.086) >= BALL.r - BALL.deep - 1e-6, `moved out to ${BALL.deep} m deep: ${d.x}, ${d.z}`);
  // a ball dropped onto the loco's roof does not stay there
  const top = new N.mr.Sim(), r = top.things.add(0.01, 0.004, 0.4);
  run(top, 4);
  near(r.z, BALL.r, 1e-6, 'it ended on the floor'); assert.ok(Math.hypot(r.x - top.plant.x, r.y - top.plant.y) > BALL.r * 0.7, 'beside the loco');
  assert.ok(Math.hypot(top.plant.x, top.plant.y) < 0.6, `and the loco was not fired across the room: ${top.plant.x}, ${top.plant.y}`);
  const sim = new N.mr.Sim(); const e = sim.things.add(0.5, 0.5);
  sim.placeLoco(0.5, 0.5, 0);
  assert.ok(Math.hypot(e.x - 0.5, e.y - 0.5) >= Math.hypot(sim.P.L, sim.P.W) / 2 + BALL.r - 1e-9);
  assert.ok(sim.things.removeAt(e.x, e.y) && !sim.things.removeAt(e.x, e.y) && sim.things.balls.length === 0);
});

test('the loco and a ball through the real loop: it pushes a free ball along, stops at one that cannot move, and a rolling ball knocks it on', () => {
  for (const ctrl of ['int8', 'teacher']) {
    // a ball lying in its way: it is slowed, then pushes the ball ahead of itself
    let sim = new N.mr.Sim({ ctrl }), b = sim.things.add(0.75, 0), slowest = 9, met = false;
    sim.act('pushF');
    run(sim, 6, () => { if (b.vx > 0.01) met = true; if (met) slowest = Math.min(slowest, sim.plant.v); });
    assert.ok(slowest < 0.12, `${ctrl}: the ball slowed it to ${slowest} m/s`);
    assert.ok(sim.last.uNext > 0 && sim.plant.v > 0.15 && b.vx > 0.15 && b.x > 1.2, `${ctrl}: it drives on behind the ball (loco ${sim.plant.v}, ball ${b.vx} m/s at ${b.x})`);
    assert.ok(b.x - sim.plant.x < sim.P.L / 2 + BALL.r + 0.02, 'the ball is right in front of it');
    assert.ok(sim.things.hits.count >= 1 && /pushed it along/.test(sim.things.hits.log.join()), sim.things.hits.last);
    assert.strictEqual(sim.stats.counts.falseStops, 0);
    // a ball against a wall: that is a crash, and it stops
    sim = new N.mr.Sim({ ctrl });
    sim.room.setMarks([{ cx: 1.2, cy: 0, hx: 0.1, hy: 0.5, ang: 0, hz: 1 }], []);
    b = sim.things.add(1.1 - BALL.r - 0.001, 0);
    sim.act('pushF'); run(sim, 6);
    assert.ok(sim.last.uNext === 0 && Math.abs(sim.plant.v) < 0.01, `${ctrl}: stopped at the jammed ball`);
    assert.strictEqual(sim.stats.lastStop.cause, 'crash');
    near(sim.plant.x + sim.P.L / 2, b.x - BALL.r + 0.012, 0.02, 'its nose is at the ball (which touches it at its top edge)');
    assert.ok(/stopped at it/.test(sim.things.hits.last), sim.things.hits.last);
  }
  // a ball rolling into the standing loco from behind: the loco is knocked forward, faster for a faster ball
  const knocked = [0.5, 1.5].map((v) => {
    const sim = new N.mr.Sim({ ctrl: 'teacher' }); run(sim, 0.3);
    sim.things.add(-0.6, 0, undefined, [v, 0, 0]);
    let vmax = 0; run(sim, 3, () => { vmax = Math.max(vmax, sim.plant.v); });
    assert.strictEqual(sim.teacher.mode, 'IDLE', 'the teacher starts only for a hand');
    return vmax;
  });
  assert.ok(knocked[0] > 0.2 && knocked[1] > 2 * knocked[0], `knocked to ${knocked}`);
  // the network sees wheels that turn and cannot tell a ball from a hand: it sets off (the counters call that a false start)
  const sim = new N.mr.Sim({ ctrl: 'int8' }); run(sim, 0.3);
  sim.things.add(-0.6, 0, undefined, [0.5, 0, 0]); run(sim, 3);
  assert.ok(sim.last.uNext > 0 && sim.stats.counts.falseStarts === 1);
});

test('hands: a finger moving through the ball sends it off, an open hand under it holds it, the mouse pushes it at any height', () => {
  const sim = new N.mr.Sim(), b = sim.things.add(0, 2);
  // a fingertip at the ball's height comes from the left at 1 m/s
  for (let k = 0; k < 60; k++) sim.advance(0.01, [{ id: 'right', points: [{ name: 'index', x: -0.4 + k * 0.01, y: 2, z: 0.12 }] }]);
  assert.ok(b.vx > 0.9 && b.x > 0.2 + BALL.r, `sent off at ${b.vx} m/s`);
  assert.ok(Math.abs(b.vy) < 0.05 && b.z < BALL.r + 0.01);
  // a hand of joints held flat at 0.8 m, a ball dropped onto it from just above: it stays on the hand, then goes up with it
  const sim2 = new N.mr.Sim(), c = sim2.things.add(1, 1, 0.8 + BALL.r + 0.05);
  const palm = (z) => [{ id: 'left', points: [], joints: [-0.04, 0, 0.04].flatMap((dx) => [-0.04, 0, 0.04].map((dy) => [1 + dx, 1 + dy, z])) }];
  for (let k = 0; k < 150; k++) sim2.advance(0.01, palm(0.8));
  near(c.z, 0.8 + BALL.rHand + BALL.r, 0.01, 'resting on the hand'); assert.ok(c.hand);
  for (let k = 0; k < 50; k++) sim2.advance(0.01, palm(0.8 + 0.004 * (k + 1)));
  near(c.z, 1.0 + BALL.rHand + BALL.r, 0.02, 'lifted with it');
  // hand away: it falls
  run(sim2, 2); assert.ok(c.z < 0.5);
  // the mouse is a finger held upright: it pushes a ball that is higher than the pointer
  const sim3 = new N.mr.Sim(), d = sim3.things.add(0, 2);
  for (let k = 0; k < 40; k++) sim3.advance(0.01, [{ id: 'mouse', points: [{ name: 'index', x: -0.3 + k * 0.01, y: 2, z: 0.02 }] }]);
  assert.ok(d.vx > 0.5 && Math.abs(d.vz) < 1e-6, `pushed along the floor at ${d.vx} m/s`);
});

test('an open hand grips: the ball stays on a tilted palm, rides up with it without hopping, and leaves it when thrown', () => {
  // a palm of joints, 10 cm square, tilted by `tilt` about the y axis, its middle at (1, 1, z)
  const palm = (z, tilt = 0) => [{ id: 'left', points: [], joints: [-0.05, -0.025, 0, 0.025, 0.05].flatMap((dx) => [-0.05, -0.025, 0, 0.025, 0.05].map((dy) => [1 + dx * Math.cos(tilt), 1 + dy, z + dx * Math.sin(tilt)])) }];
  const sim = new N.mr.Sim(), b = sim.things.add(1, 1, 0.8 + BALL.rHand + BALL.r + 0.01);
  for (let k = 0; k < 100; k++) sim.advance(0.01, palm(0.8));
  // tilted 15 degrees for two seconds: without grip it would be gone in half a second
  for (let k = 0; k < 260; k++) sim.advance(0.01, palm(0.8, 0.26 * Math.min(1, k / 30, (260 - k) / 30)));      // (tilted and levelled again over 0.3 s each)
  assert.ok(Math.hypot(b.x - 1, b.y - 1) < 0.03 && b.z > 0.8 + BALL.r, `still on the palm after the tilt: ${b.x}, ${b.y}, ${b.z}`);
  // raised at 0.5 m/s: it rides up in touch with the hand, it does not hop on it
  let touching = 0, gap = 0;
  for (let k = 0; k < 100; k++) { const z = 0.8 + 0.005 * (k + 1); sim.advance(0.01, palm(z)); if (b.hand) touching++; gap = Math.max(gap, b.z - (z + BALL.rHand + BALL.r)); }
  assert.ok(touching >= 95 && gap < 0.012, `in touch for ${touching} of 100 periods, at most ${gap} m above the hand`);
  near(b.z, 1.3 + BALL.rHand + BALL.r, 0.012, 'carried up half a metre');
  // thrown: the hand goes up at 3 m/s for 0.1 s and stops; the ball goes on up by about v^2 / 2g
  let top = 0;
  for (let k = 0; k < 120; k++) { sim.advance(0.01, palm(1.3 + Math.min(0.3, 0.03 * (k + 1)))); top = Math.max(top, b.z); }
  assert.ok(top > 1.6 + BALL.r + 0.25 && top < 1.6 + BALL.r + 0.6, `thrown to ${top} m`);
});

test('without a ball nothing is different, and two balls that meet swap their speed', () => {
  const a = new N.mr.Sim(), b = new N.mr.Sim();
  const ball = b.things.add(5, 5); b.things.removeAt(5, 5); assert.ok(ball);
  a.act('pushF'); b.act('pushF'); run(a, 2); run(b, 2);
  assert.deepStrictEqual([a.plant.x, a.plant.v, a.last.uNext], [b.plant.x, b.plant.v, b.last.uNext]);
  const sim = new N.mr.Sim(), p = sim.things.add(0, 2, undefined, [1, 0, 0]), q = sim.things.add(0.6, 2);
  let after = null;
  run(sim, 1, () => { if (!after && q.vx > 0.05) after = [p.vx, q.vx]; });
  assert.ok(after && after[1] > 0.7 && after[0] < 0.3, `right after they met: first ${after}`);
  assert.ok(q.vx > p.vx && p.vx > 0 && q.x - p.x > 2 * BALL.r, 'the second one leads, the first rolls after it (it still had its spin)');
});

test('which ball is over a floor point, and taking it away', () => {
  const sim = new N.mr.Sim(); sim.placeLoco(0, 3, 0);
  const a = sim.things.add(1, 0), b = sim.things.add(2, 0);
  assert.strictEqual(sim.things.ballAt(1.02, 0.01), 0); assert.strictEqual(sim.things.ballAt(2, 0.02), 1);
  assert.strictEqual(sim.things.ballAt(1.5, 0), -1); assert.strictEqual(sim.things.balls.length, 2, 'looking takes nothing away');
  assert.strictEqual(sim.things.removeAt(1.5, 0), false); assert.strictEqual(sim.things.removeAt(1, 0), true);
  assert.deepStrictEqual(sim.things.balls.map((q) => q.id), [b.id]); assert.ok(a.id !== b.id);
});

test('bounces are reported with how hard they hit, for the sound; a ball at rest makes none', () => {
  const sim = new N.mr.Sim(), b = sim.things.add(-1, -1, 1 + BALL.r), got = [];
  run(sim, 6, () => { got.push(...sim.things.bumps.splice(0)); });
  const floor = got.filter((q) => q.kind === 'floor');
  assert.ok(floor.length >= 3, `bounced ${floor.length} times`);
  near(floor[0].v, Math.sqrt(2 * 9.81 * 1), 0.15, 'the first one at the speed of a 1 m drop');
  assert.ok(floor.every((q, i) => i === 0 || q.v < floor[i - 1].v), 'each softer than the one before');
  assert.ok(got.every((q) => q.v > BALL.rest && q.id === b.id && Number.isFinite(q.x + q.y + q.z)));
  run(sim, 2, () => { assert.strictEqual(sim.things.bumps.length, 0, 'lying still, it makes no sound'); });
});
