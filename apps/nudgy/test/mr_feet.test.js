const test = require('node:test');
const assert = require('node:assert');
const N = require('../mr/index.js');
const { BALL } = N.mr.things, F = N.mr.hands.DEF;
// a shoe on the floor: its toe at (x, y), its heel 16 cm behind along the heading `ang`
const shoe = (x, y = 0, ang = 0, id = 'right-foot') => [{ id, foot: true, points: [{ name: 'toe', x, y, z: F.rFoot }, { name: 'heel', x: x - 0.16 * Math.cos(ang), y: y - 0.16 * Math.sin(ang), z: F.rFoot }] }];

test('a kick: the loco leaves faster for a faster foot, is never held or lifted, and sets off like after a push', () => {
  const out = [];
  for (const ctrl of ['int8', 'teacher']) for (const speed of [0.5, 2]) {
    const sim = new N.mr.Sim({ ctrl });
    let vmax = 0, peak = 0, modes = new Set(), foot = false, zmax = 0;
    // the foot swings in from behind and stops where the loco stood
    for (let k = 0; k < 400; k++) {
      sim.advance(0.01, shoe(Math.min(0, -0.5 + speed * k * 0.01)));
      vmax = Math.max(vmax, sim.plant.v); peak = Math.max(peak, Math.hypot(sim.handInfo.fx, sim.handInfo.fy)); modes.add(sim.handInfo.mode); foot = foot || !!sim.handInfo.foot; zmax = Math.max(zmax, sim.height);
    }
    assert.ok(foot && sim.kicks === 1, `the hand model says it was a foot, and one kick was counted: ${sim.kicks}`);
    assert.ok(!modes.has('hold') && !modes.has('lift') && zmax < 0.005, `${ctrl} at ${speed}: never held, never off the floor (${[...modes]})`);
    assert.ok(peak <= F.fFootMax + 1e-9 && peak > F.fPushMax, `a leg pushes harder than a finger, up to its limit: ${peak} N`);
    assert.ok(vmax > speed && vmax < 2 * speed, `${ctrl}: kicked at ${speed} m/s it leaves at ${vmax} m/s (a light thing struck by a heavy one: between 1 and 2 times)`);
    // the kick turned the wheels with a "hand" on it: that is a push, for the teacher and for the network
    assert.ok(sim.last.uNext > 0 && sim.plant.v > 0.15, `${ctrl}: it drives on`);
    assert.deepStrictEqual([sim.stats.counts.starts, sim.stats.counts.falseStarts, sim.stats.counts.missedPushes], [1, 0, 0]);
    out.push(vmax);
  }
  assert.ok(out[1] > 2.5 * out[0], `four times the foot speed, much more speed: ${out}`);
});

test('a foot that stands beside the loco, or steps over it, does nothing to it', () => {
  const sim = new N.mr.Sim();
  for (let k = 0; k < 200; k++) sim.advance(0.01, shoe(0.05, 0.035 + F.rFoot + 0.02, 0));      // 2 cm clear of its side
  assert.ok(Math.hypot(sim.plant.x, sim.plant.y) < 1e-3 && sim.handInfo.mode === 'none' && sim.last.uNext === 0);
  // lifted well above it and carried across: no contact
  for (let k = 0; k < 100; k++) sim.advance(0.01, [{ id: 'left-foot', foot: true, points: [{ name: 'toe', x: -0.3 + k * 0.006, y: 0, z: 0.25 }, { name: 'heel', x: -0.46 + k * 0.006, y: 0, z: 0.25 }] }]);
  assert.ok(Math.hypot(sim.plant.x, sim.plant.y) < 1e-3 && sim.stats.counts.starts === 0);
  // from the side it is shoved sideways (the wheels do not roll that way): it moves a little and does not drive off
  const side = new N.mr.Sim();
  for (let k = 0; k < 200; k++) side.advance(0.01, shoe(0, Math.min(-0.035 - F.rFoot + 0.02, -0.4 + 0.8 * k * 0.01), Math.PI / 2));
  assert.ok(side.plant.y > 0.01, `shoved sideways: ${side.plant.y}`);
  assert.strictEqual(side.handInfo.mode === 'hold', false);
});

test('a ball is kicked: it leaves at about the foot\'s speed, a hard low kick lifts it, and the toe is as wide as a shoe', () => {
  const kick = (speed) => {
    const sim = new N.mr.Sim(); sim.placeLoco(0, 3, 0);
    const b = sim.things.add(0.3, 0);
    let vmax = 0, rose = 0;
    for (let k = 0; k < 150; k++) { sim.advance(0.01, shoe(Math.min(0.25, -0.5 + speed * k * 0.01))); vmax = Math.max(vmax, Math.hypot(b.vx, b.vy)); rose = Math.max(rose, b.z - BALL.r); }
    return { vmax, rose, b };
  };
  const slow = kick(1), hard = kick(6);
  assert.ok(slow.vmax > 0.9 && slow.vmax < 1.5 && slow.rose < 0.03, `at 1 m/s: ${slow.vmax} m/s, rose ${slow.rose} m`);
  assert.ok(hard.vmax > 5 && hard.vmax < 9 && hard.rose > 0.2, `at 6 m/s: ${hard.vmax} m/s, rose ${hard.rose} m (the shoe meets it below its middle)`);
  // the shoe's radius, not a fingertip's: the ball is touched when the toe's middle is still r + 4.5 cm away
  const sim = new N.mr.Sim(); sim.placeLoco(0, 3, 0);
  const b = sim.things.add(0, 0);
  for (let k = 0; k < 30; k++) sim.advance(0.01, [{ id: 'left-foot', foot: true, points: [{ name: 'toe', x: -(BALL.r + BALL.rFoot) + 0.004, y: 0, z: BALL.r }] }]);
  assert.ok(b.x > 0.0039 && b.x < 0.006, `moved out of the shoe by the 4 mm it was in it: ${b.x}`);
});
