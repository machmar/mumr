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

test('F: a feeder turned and moved; toHouse is the inverse; headings follow', () => {
  const F = Fl.makeF({ x: 2, y: -1, yaw: Math.PI / 2 });          // faces +y
  nearV(F.toCommon([0, 0, 1]), [2, 0, 0], 1e-12, 'in front is +y');
  nearV(F.toCommon([1, 0, 0]), [1, -1, 0], 1e-12, 'left is -x');
  for (const p of [[0.3, 1.2, -0.7], [-2, 0.1, 3], [0, 0, 0]]) nearV(F.toHouse(F.toCommon(p)), p, 1e-12, 'round trip');
  near(F.heading(0), Math.PI / 2, 1e-12, 'a bird facing the front of the house faces the same way as the house');
  near(F.coreYaw(F.heading(1.3)), 1.3, 1e-12, 'heading round trip');
  near(F.heading(-0.5), Math.PI / 2 - 0.5, 1e-12, 'heading is wrapped into 0..2pi');
});

test('F: a core bird flying along the core\'s direction (sin yaw, cos yaw) moves along the common heading', () => {
  const F = Fl.makeF({ x: 1, y: 2, yaw: 0.7 });
  const y = 0.9, a = F.toCommon([0, 0, 0]), b = F.toCommon([Math.sin(y) * 0.1, 0, Math.cos(y) * 0.1]), h = F.heading(y);
  near(Math.atan2(b[1] - a[1], b[0] - a[0]), h > Math.PI ? h - 2 * Math.PI : h, 1e-9, 'direction of travel is the heading');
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

test('inject writes into the core\'s L.GARDEN in place, so that the core\'s own references see it', () => {
  const L = require('./core/index.js'), G = L.GARDEN, treeArr = G.TREE.branches, exitsArr = G.EXITS, bushArr = G.BUSH.branches, base = G.TREE.base;
  const g = Fl.garden({ feeder: { x: 0, y: 0, yaw: 0 }, branch: { x: 1, y: 1, yaw: 0 }, tips: BRANCH.tips, win: { x: 5, y: 5, nx: 0, ny: 1, h: 1.5 } });
  Fl.inject(L, g);
  assert.strictEqual(L.GARDEN.TREE.branches, treeArr); assert.strictEqual(L.GARDEN.EXITS, exitsArr); assert.strictEqual(L.GARDEN.BUSH.branches, bushArr); assert.strictEqual(L.GARDEN.TREE.base, base);
  assert.strictEqual(treeArr.length, 16); assert.strictEqual(exitsArr.length, 5);
  nearV(treeArr[0], g.tree.branches[0], 1e-12, 'first tip'); nearV(base, g.tree.base, 1e-12, 'base');
  // and a world made after that sends birds to the new tree: a bird that waits goes to one of the new tips
  const w = new L.World({ scenario: 'winter', seed: 7, startHour: 7.5 });
  const nb = w.nature; nb.spawnGroup(L.SPECIES[0], w.t, 1, true);
  const b = nb.birds.find((x) => x.state === 'fly');
  assert.ok(b, 'a bird is flying in');
  assert.ok(exitsArr.some((e) => Math.hypot(e[0] - b.path.from[0], e[2] - b.path.from[2]) < 3), 'starts within the spread of one of the new exits');
  assert.ok(exitsArr.some((e) => e[1] === b.path.from[1]), 'at the height of one of the new exits');
  assert.ok(treeArr.some((e) => e === b.waitAt) || bushArr.some((e) => e === b.waitAt), 'and waits at one of the new tips');
});

test('pushOut: a point inside a wall (grown by 25 cm) goes out the nearest way, one on the far side of a turned wall too', () => {
  const wall = { cx: 0, cy: 0, hx: 2, hy: 0.05, z0: 0, z1: 2.6, ang: 0, kind: 'wall' };
  const out = Fl.pushOut([0.5, 0.1, 1.5], [wall], []);
  nearV(out, [0.5, 0.3, 1.5], 1e-9, 'pushed to the +y face + margin');
  nearV(Fl.pushOut([0.5, -0.1, 1.5], [wall], []), [0.5, -0.3, 1.5], 1e-9, 'pushed to the -y face');
  nearV(Fl.pushOut([0.5, 1.0, 1.5], [wall], []), [0.5, 1.0, 1.5], 1e-12, 'a point far from it is left alone');
  const turned = { cx: 1, cy: 1, hx: 2, hy: 0.05, z0: 0, z1: 2.6, ang: Math.PI / 2, kind: 'wall' };       // the same wall along y
  const o2 = Fl.pushOut([1.1, 1.5, 1.5], [turned], []);
  nearV(o2, [1.3, 1.5, 1.5], 1e-9, 'turned wall: out along x');
  // a point above a table is pushed up, not sideways, when that is the shortest way (a flat top)
  const table = { cx: 0, cy: 0, hx: 0.5, hy: 0.5, z0: 0.68, z1: 0.72, ang: 0, kind: 'top' };
  nearV(Fl.pushOut([0, 0, 0.73], [table], []), [0, 0, 0.84], 1e-9, 'over a table top');
});

test('pushOut: a head keeps birds 60 cm away', () => {
  const head = [1, 1, 1.7];
  const o = Fl.pushOut([1.1, 1, 1.7], [], [head]);
  near(Math.hypot(o[0] - 1, o[1] - 1, o[2] - 1.7), 0.6, 1e-9, 'on the sphere');
  nearV(Fl.pushOut([3, 1, 1.7], [], [head]), [3, 1, 1.7], 1e-12, 'far away is left alone');
});

test('bendPath: a straight flight through a wall comes out clear of it, smooth, with its ends where they were', () => {
  const wall = { cx: 0, cy: 0, hx: 3, hy: 0.05, z0: 0, z1: 2.6, ang: 0, kind: 'wall' };
  const path = []; for (let i = 0; i <= 40; i++) path.push([0.2, -2 + i * 0.1, 1.5]);        // straight across the wall (along y)
  const bent = Fl.bendPath(path, [wall], [], { smooth: 3 });
  nearV(bent[0], path[0], 1e-12, 'start'); nearV(bent[40], path[40], 1e-12, 'end');
  for (let i = 1; i < bent.length; i++) assert.ok(Math.hypot(bent[i][0] - bent[i - 1][0], bent[i][1] - bent[i - 1][1], bent[i][2] - bent[i - 1][2]) < 0.2, `no jump at ${i}`);
  // the part of the path that went through the wall's grown box has moved out sideways (along y, to its faces)
  assert.ok(bent.some((p, i) => Math.abs(p[1] - path[i][1]) > 0.04), 'something moved');
});

test('Avoider: a bird heading into a wall is pushed out smoothly, and given its own path back when it lands', () => {
  const wall = { cx: 0, cy: 0, hx: 3, hy: 0.05, z0: 0, z1: 2.6, ang: 0, kind: 'wall' }, av = new Fl.Avoider({ rate: 0.5 });
  let last = null, worst = 0;
  for (let i = 0; i <= 40; i++) {
    const p = [0.2, -2 + i * 0.1, 1.5]; av.bend(1, p, [wall], [], 1); av.sweep();
    if (last) worst = Math.max(worst, Math.hypot(p[0] - last[0], p[1] - last[1], p[2] - last[2]));
    last = p;
  }
  assert.ok(worst < 0.45, `the steps stay small (${worst.toFixed(2)} m, the bird flies 0.1 m a step)`);
  const p = [0.2, 5, 1.5]; av.bend(1, p, [wall], [], 1); av.sweep();
  const q = [0.2, 5, 1.5]; for (let i = 0; i < 30; i++) { q[0] = 0.2; q[1] = 5; q[2] = 1.5; av.bend(1, q, [wall], [], 1); av.sweep(); }
  nearV(q, [0.2, 5, 1.5], 1e-3, 'far from the wall the offset has gone');
  av.bend(2, [0, 0, 1], [wall], [], 1); av.sweep(); av.sweep();
  assert.strictEqual(av.off.has(2), false, 'a bird that was not bent in a step is forgotten');
});
