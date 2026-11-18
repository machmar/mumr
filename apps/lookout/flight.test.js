const test = require('node:test');
const assert = require('node:assert');
const Fl = require('./flight.js');
const { BRANCH } = require('./branch.js');

const near = (a, b, eps, what) => assert.ok(Math.abs(a - b) <= eps, `${what}: ${a} vs ${b}`);
const nearV = (a, b, eps, what) => a.forEach((v, i) => near(v, b[i], eps, `${what}[${i}]`));

test('F: the feeder at the origin facing +x: forward (+Z of the core) is +x, left (+X) is +y, up stays up', () => {
  const F = Fl.makeF({ x: 0, y: 0, yaw: 0 });
  nearV(F.toCommon([0, 1.45, 0]), [0, 0, 1.45], 1e-12, 'the house centre');
  nearV(F.toCommon([0, 0, 1]), [1, 0, 0], 1e-12, 'one metre in front');
  nearV(F.toCommon([1, 0, 0]), [0, 1, 0], 1e-12, 'one metre to the left');
});

test('F: a feeder turned and moved; toHouse is the inverse', () => {
  const F = Fl.makeF({ x: 2, y: -1, yaw: Math.PI / 2 });          // faces +y
  nearV(F.toCommon([0, 0, 1]), [2, 0, 0], 1e-12, 'in front is +y');
  nearV(F.toCommon([1, 0, 0]), [1, -1, 0], 1e-12, 'left is -x');
  for (const p of [[0.3, 1.2, -0.7], [-2, 0.1, 3], [0, 0, 0]]) nearV(F.toHouse(F.toCommon(p)), p, 1e-12, 'round trip');
});

test('the waiting branch: tips follow the pose (position and turn) and keep their height', () => {
  const tips = BRANCH.tips;
  assert.strictEqual(tips.length, 16);
  const a = Fl.branchTips({ x: 0, y: 0, yaw: 0 }, tips), b = Fl.branchTips({ x: 2, y: 3, yaw: Math.PI }, tips);
  a.forEach((p, i) => { near(p[2], tips[i][1], 1e-12, 'height'); near(p[0], tips[i][0], 1e-12, 'x at yaw 0'); near(p[1], -tips[i][2], 1e-12, 'y = -z at yaw 0'); });
  b.forEach((p, i) => { near(p[0], 2 - tips[i][0], 1e-9, 'turned half way round'); near(p[1], 3 + tips[i][2], 1e-9, 'turned half way round'); });
  // a turn by a quarter: the group's local +x goes to THREE -z, which is common +y
  const q = Fl.branchTips({ x: 0, y: 0, yaw: Math.PI / 2 }, [[1, 0.5, 0]]);
  nearV(q[0], [0, 1, 0.5], 1e-12, 'quarter turn');
});

test('the garden: exits are 3 m outside the window, spread +-40 degrees; the tree is the branch; all in house coordinates', () => {
  const feeder = { x: 1, y: 1, yaw: 0.4 }, branch = Fl.defaultBranch(feeder), win = { x: 4, y: 0, nx: 1, ny: 0, h: 1.5 };
  const g = Fl.garden({ feeder, branch, tips: BRANCH.tips, win });
  assert.strictEqual(g.tree.branches.length, 16); assert.strictEqual(g.exits.length, 5); assert.strictEqual(g.bush.branches.length, 6);
  const F = Fl.makeF(feeder);
  g.exits.forEach((e, i) => { const c = F.toCommon(e); near(Math.hypot(c[0] - win.x, c[1] - win.y), 3, 1e-9, 'distance outside'); assert.ok(c[0] > win.x - 1e-9, 'outside = +x'); assert.ok(c[2] >= 0.8, 'height'); });
  const mid = F.toCommon(g.exits[2]); near(mid[1], 0, 1e-9, 'the middle exit is straight out');
  const base = F.toCommon(g.tree.base); nearV([base[0], base[1]], [branch.x, branch.y], 1e-9, 'tree base');
  // the default branch: 1.8 m behind-left, i.e. house (-1.75, -1.75): behind the front (-Z) and to the viewer's left (-X)
  nearV(g.tree.base, [-1.75, 0, -1.75], 1e-9, 'behind-left in the house frame');
});

test('with no window the gate is behind the feeder', () => {
  const w = Fl.defaultWindow({ x: 0, y: 0, yaw: 0 });
  nearV([w.x, w.y, w.nx, w.ny], [-3, 0, -1, 0], 1e-12, 'gate');
});

test('the garden goes into the core by L.setGarden (the simulator host does it): birds fly to the new tips', () => {
  const L = require('./core/index.js'), G = L.GARDEN, old = JSON.stringify(G), treeArr = G.TREE.branches;
  try {
    const g = Fl.garden({ feeder: { x: 0, y: 0, yaw: 0 }, branch: { x: 1, y: 1, yaw: 0 }, tips: BRANCH.tips, win: { x: 5, y: 5, nx: 0, ny: 1, h: 1.5 } });
    L.setGarden(g);
    assert.strictEqual(L.GARDEN.TREE.branches, treeArr); assert.strictEqual(treeArr.length, 16);
    nearV(treeArr[0], g.tree.branches[0], 1e-12, 'first tip');
    const w = new L.World({ scenario: 'winter', seed: 7, startHour: 7.5 });
    w.nature.spawnGroup(L.SPECIES[0], w.t, 1, true);
    const b = w.nature.birds.find((x) => x.state === 'fly');
    assert.ok(b && G.EXITS.some((e) => e[1] === b.path.from[1]), 'a bird flies in at the height of one of the new exits');
  } finally { L.setGarden(JSON.parse(old)); }
});

test('F and the branch lifted off the floor: heights go up by z, toHouse takes it off again', () => {
  const F = Fl.makeF({ x: 1, y: 2, yaw: 0.7, z: 0.4 });
  nearV(F.toCommon([0, 1.45, 0]), [1, 2, 1.85], 1e-12, 'the house centre, 40 cm higher');
  for (const p of [[0.3, 1.2, -0.7], [0, 0, 0]]) nearV(F.toHouse(F.toCommon(p)), p, 1e-12, 'round trip');
  const a = Fl.branchTips({ x: 0, y: 0, yaw: 0 }, [[1, 0.5, 0]]), b = Fl.branchTips({ x: 0, y: 0, yaw: 0, z: 0.3 }, [[1, 0.5, 0]]);
  near(b[0][2] - a[0][2], 0.3, 1e-12, 'a tip 30 cm higher');
});
