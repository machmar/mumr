const test = require('node:test');
const assert = require('node:assert');
const N = require('../core/index.js');
require('../mr/room.js');
const R = N.mr.room;
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} ${a} vs ${b}`);

// column-major matrix from the plane's axes (X along the plane, Y = its normal, Z = X x Y) and its origin, all in XR
const mat = (X, Y, Z, T) => [X[0], X[1], X[2], 0, Y[0], Y[1], Y[2], 0, Z[0], Z[1], Z[2], 0, T[0], T[1], T[2], 1];
const rect = (x0, x1, z0, z1) => [{ x: x0, z: z0 }, { x: x1, z: z0 }, { x: x1, z: z1 }, { x: x0, z: z1 }];
// a wall 3 m wide and 2.5 m high at XR x = 2, facing the room (-x)
const wallIn = { matrix: mat([0, 0, 1], [-1, 0, 0], [0, -1, 0], [2, 0, 0]), polygon: rect(-1.5, 1.5, -2.5, 0), orientation: 'vertical', label: 'wall' };
// the same wall with its normal pointing out of the room
const wallOut = { matrix: mat([0, 0, 1], [1, 0, 0], [0, 1, 0], [2, 0, 0]), polygon: rect(-1.5, 1.5, 0, 2.5), orientation: 'vertical', label: 'wall' };

test('frame mapping round trip with the floor offset', () => {
  assert.deepStrictEqual(R.xrToSim([1, 2, 3], 0.5), [1, -3, 1.5]);
  assert.deepStrictEqual(R.simToXr(R.xrToSim([1, 2, 3], 0.5), 0.5), [1, 2, 3]);
});

test('a wall plane becomes a box behind the plane, whichever way its normal points', () => {
  for (const w of [wallIn, wallOut]) {
    const o = R.planeToObstacle(w, { inside: [0, 0] });
    near(Math.abs(o.ang), Math.PI / 2, 1e-9, 'angle');
    near(o.hx, 1.5, 1e-9); near(o.hy, R.WALL_T / 2, 1e-9); near(o.hz, 2.5, 1e-9);
    near(o.cx, 2 + R.WALL_T / 2, 1e-9, 'the face is at x = 2'); near(o.cy, 0, 1e-9);
    assert.strictEqual(o.kind, 'wall');
  }
  // seen from the other room, the box goes the other way
  near(R.planeToObstacle(wallIn, { inside: [4, 0] }).cx, 2 - R.WALL_T / 2, 1e-9);
});

test('a plane that starts above the loco is skipped (window, picture)', () => {
  const win = { matrix: mat([0, 0, 1], [-1, 0, 0], [0, -1, 0], [2, 1.9, 0]), polygon: rect(-0.5, 0.5, 0, 1.0), orientation: 'vertical', label: 'window' };
  assert.strictEqual(R.planeToObstacle(win, { inside: [0, 0] }), null);
  // with the floor 0.5 m lower in XR, a plane from Y = 0.55 up is still 5 cm above the floor: an obstacle
  const low = { matrix: mat([0, 0, 1], [-1, 0, 0], [0, -1, 0], [2, 1.0, 0]), polygon: rect(-0.5, 0.5, 0, 0.45), orientation: 'vertical', label: 'other' };
  assert.ok(R.planeToObstacle(low, { inside: [0, 0], floorY: 0.5 }));
});

test('furniture planes: a couch is solid to the floor, a table only on request, floor and ceiling never', () => {
  const a = Math.PI / 6;
  const top = (label, h = 0.45) => ({ matrix: mat([Math.cos(a), 0, -Math.sin(a)], [0, 1, 0], [Math.sin(a), 0, Math.cos(a)], [1, h, -2]), polygon: rect(-1, 1, -0.45, 0.45), orientation: 'horizontal', label });
  const o = R.planeToObstacle(top('couch'), {});
  near(o.cx, 1, 1e-9); near(o.cy, 2, 1e-9); near(o.hx, 1, 1e-9); near(o.hy, 0.45, 1e-9); near(o.ang, a, 1e-9); near(o.hz, 0.45, 1e-9);
  assert.strictEqual(R.planeToObstacle(top('table', 0.75), {}), null);
  assert.ok(R.planeToObstacle(top('table', 0.75), { tablesSolid: true }));
  assert.strictEqual(R.planeToObstacle(top('floor', 0), {}), null);
  assert.strictEqual(R.planeToObstacle(top('ceiling', 2.5), {}), null);
  near(R.floorHeight([top('couch'), top('floor', -0.02), top('floor', 0.01)]), -0.02, 1e-12);
  assert.strictEqual(R.floorHeight([top('couch')]), null);
});

test('room mesh: only what stands in the loco-height band becomes cells; a noisy floor does not', () => {
  const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const verts = [
    // a 0.5 m high panel along sim y = 1.01 (XR Z = -1.01), x from 0 to 0.2
    0, 0, -1.01, 0.2, 0, -1.01, 0.2, 0.5, -1.01, 0, 0.5, -1.01,
    // the floor, 3 m x 3 m, with +-1 cm of noise
    -1.5, 0.01, 1.5, 1.5, -0.01, 1.5, 1.5, 0.01, -1.5, -1.5, -0.01, -1.5,
  ];
  const idx = [0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7];
  const cells = R.meshToCells(new Float32Array(verts), new Uint32Array(idx), I, 0);
  assert.ok(cells.size >= 10 && cells.size <= 12, `cells ${cells.size}`);
  for (const k of cells) { const [i, j] = k.split(',').map(Number); assert.strictEqual(j, 50); assert.ok(i >= 0 && i <= 10); }
});

test('cells merge into boxes that cover exactly the occupied cells', () => {
  const rng = N.rng(3), cells = new Set();
  for (let i = 0; i < 30; i++) for (let j = 0; j < 4; j++) cells.add(`${i},${j}`);           // a bar
  for (let i = 0; i < 4; i++) for (let j = 4; j < 25; j++) cells.add(`${i},${j}`);            // makes an L
  for (let k = 0; k < 200; k++) cells.add(`${rng.int(-40, 40)},${rng.int(-40, 40)}`);         // and scatter
  const boxes = R.cellsToObstacles(cells);
  const back = new Set();
  let area = 0;
  for (const b of boxes) {
    const i0 = Math.round((b.cx - b.hx) / R.CELL), i1 = Math.round((b.cx + b.hx) / R.CELL), j0 = Math.round((b.cy - b.hy) / R.CELL), j1 = Math.round((b.cy + b.hy) / R.CELL);
    for (let i = i0; i < i1; i++) for (let j = j0; j < j1; j++) { back.add(`${i},${j}`); area++; }
  }
  assert.strictEqual(area, cells.size, 'no overlap');
  assert.deepStrictEqual([...back].sort(), [...cells].sort());
  assert.ok(boxes.length < cells.size / 2, `${boxes.length} boxes for ${cells.size} cells`);
});

test('broad phase returns everything near and nothing far', () => {
  const rng = N.rng(5), room = new R.Room(), boxes = [];
  for (let k = 0; k < 500; k++) boxes.push({ cx: rng.uniform(-5, 5), cy: rng.uniform(-5, 5), hx: 0.03, hy: 0.02, ang: rng.uniform(0, 3), hz: 0.1, kind: 'mark' });
  boxes.push({ cx: 0, cy: 2, hx: 6, hy: 0.05, ang: 0.2, hz: 2, kind: 'mark' });
  room.setMarks(boxes, []);
  const aabbDist = (o, x, y) => {
    const co = Math.abs(Math.cos(o.ang)), so = Math.abs(Math.sin(o.ang)), ex = co * o.hx + so * o.hy, ey = so * o.hx + co * o.hy;
    return Math.max(Math.abs(x - o.cx) - ex, Math.abs(y - o.cy) - ey, 0);
  };
  for (const [x, y] of [[0, 0], [3.3, -2.1], [-4.9, 4.9], [1, 2.2]]) {
    const got = new Set(room.near(x, y, 0.3));
    for (const o of boxes) {
      const d = aabbDist(o, x, y);
      if (d <= 0.3) assert.ok(got.has(o), `missing an obstacle ${d} m away`);
      if (d > 0.3 + R.HASH) assert.ok(!got.has(o), `returned an obstacle ${d} m away`);
    }
  }
  assert.strictEqual(room.counts.marks, 501);
});

test('with a mesh the furniture boxes are dropped and the walls stay', () => {
  const couch = { matrix: mat([1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0.45, -1]), polygon: rect(-1, 1, -0.45, 0.45), orientation: 'horizontal', label: 'couch' };
  const room = new R.Room();
  room.setPlanes([wallIn, couch], { inside: [0, 0] });
  assert.deepStrictEqual([room.counts.walls, room.counts.furniture, room.counts.mesh], [1, 1, 0]);
  room.setMesh(new Set(['0,0', '1,0']));
  assert.deepStrictEqual([room.counts.walls, room.counts.furniture, room.counts.mesh], [1, 0, 1]);
  room.setMesh(null);
  assert.strictEqual(room.counts.furniture, 1);
});

test('the plant stops with its nose at a wall made from a plane', () => {
  const P = N.params.nominal('wood');
  const room = new R.Room();
  room.setPlanes([wallIn], { inside: [0, 0] });
  const world = { obstacles: [], patches: [] };
  const pl = new N.Plant(P, world);
  pl.reset(1.5, 0.3, 0);
  const loop = new N.Loop(pl, new N.Sensors(P, null), new N.Supervisor({ ditherAmp: 0 }), { reset() {}, act() { return 1; } },
    { driver: (lp) => { world.obstacles = room.near(lp.plant.x, lp.plant.y, 0.3); } });
  for (let k = 0; k < 400; k++) loop.step();
  near(pl.x + P.L / 2, 2.0, 0.01, 'nose at the wall');
});

// a wall plane at sim x = X0 from y0 to y1, turned by `skew` rad about its middle, facing the room at -x
function wallAt(X0, y0, y1, skew = 0) {
  const c = Math.cos(skew), s = Math.sin(skew);
  // XR axes of the plane: along the wall (sim y is XR -z), and its normal into the room
  return { matrix: mat([s, 0, -c], [-c, 0, -s], [0, 1, 0], [X0, 0, -(y0 + y1) / 2]), polygon: rect(-(y1 - y0) / 2, (y1 - y0) / 2, 0, 2.5), orientation: 'vertical', label: 'wall' };
}
const faceX = (o, y) => { const fx = o.cx + o.nx * o.hy, fy = o.cy + o.ny * o.hy, tx = -o.ny, ty = o.nx; return fx + tx * (y - fy) / ty; };   // the face's x at height y

test('pieces of one wall are put exactly in one line, and overlap at their ends; a real step is left alone', () => {
  const room = new R.Room();
  // three pieces of the wall at x = 3: the second 4 mm proud and half a degree off, the third 6 mm back
  room.setPlanes([wallAt(3, -3, 0.3), wallAt(2.996, 0.3, 1.5, 0.009), wallAt(3.006, 1.5, 3)], { inside: [0, 0] });
  const w = room.obstacles.filter((o) => o.kind === 'wall');
  assert.strictEqual(w.length, 3); assert.strictEqual(room.aligned, 2);
  for (const y of [-2, 0.29, 0.31, 0.9, 1.49, 1.51, 2.5]) for (const o of w) near(faceX(o, y), 3, 1e-9, `one face line at y = ${y}`);
  for (const o of w) { near(o.nx, -1, 1e-9); near(Math.abs(o.ang), Math.PI / 2, 1e-9); }
  const byLen = w.slice().sort((a, b) => a.hx - b.hx);
  near(byLen[0].hx, 0.6 + R.ALIGN.over, 1e-6, 'lengthened, so its ends are behind its neighbours'); near(byLen[2].hx, 1.65 + R.ALIGN.over, 1e-6);
  // a pillar that stands 8 cm into the room is a real thing: it stays where it is
  room.setPlanes([wallAt(3, -3, 0.3), wallAt(2.92, 0.3, 1.5), wallAt(3, 1.5, 3)], { inside: [0, 0] });
  const p = room.obstacles.filter((o) => o.kind === 'wall').find((o) => Math.abs(o.cy - 0.9) < 0.01);
  near(faceX(p, 0.9), 2.92, 1e-9, 'the pillar');
  // walls at right angles, and a wall across the room, are not touched
  room.setPlanes([wallAt(3, -3, 3), wallAt(-3, -3, 3), wallIn], { inside: [0, 0] });
  assert.strictEqual(room.aligned, 0);
  // the edge of the floor (the fence) and the wall that stands on it become one line too
  room.setPlanes([{ matrix: mat([1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, 0]), polygon: rect(-3.01, 3.012, -3, 3), orientation: 'horizontal', label: 'floor' }, wallAt(3, -3, 3)], { inside: [0, 0] });
  const pair = room.obstacles.filter((o) => (o.kind === 'wall' || o.kind === 'fence') && o.nx < -0.99);
  assert.strictEqual(pair.length, 2); near(faceX(pair[0], 0), faceX(pair[1], 0), 1e-9, 'fence and wall');
});

test('everything in the room has the one friction, marked boxes included', () => {
  const room = new R.Room();
  room.setPlanes([{ matrix: mat([1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, 0]), polygon: rect(-2, 2, -2, 2), orientation: 'horizontal', label: 'floor' }, wallIn,
    { matrix: mat([1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0.4, 1]), polygon: rect(-0.5, 0.5, -0.3, 0.3), orientation: 'horizontal', label: 'couch' }], { inside: [0, 0] });
  room.setMarks([{ cx: 1, cy: 1, hx: 0.2, hy: 0.2, ang: 0, hz: 0.3, k: 3000, c: 12, mu: 0.4, kind: 'mark' }], []);
  assert.ok(room.obstacles.length >= 7);
  for (const o of room.obstacles) assert.strictEqual(o.mu, R.ROOM_MU, o.kind);
  assert.strictEqual(R.ROOM_MU, 0.25);
});

// Two rooms side by side, as the Quest 3 reports them: each has its own floor and its own face of the wall between
// them (20 cm thick, at x = 2.0 and x = 2.2), and each face has a doorway plane 0.9 m wide in its middle.
const twoRooms = (doors = true) => {
  const faceA = mat([0, 0, 1], [-1, 0, 0], [0, -1, 0], [2, 0, 0]), faceB = mat([0, 0, 1], [1, 0, 0], [0, 1, 0], [2.2, 0, 0]);
  const flat = (cx, hx) => ({ matrix: mat([1, 0, 0], [0, 1, 0], [0, 0, 1], [cx, 0, 0]), polygon: rect(-hx, hx, -1.5, 1.5), orientation: 'horizontal', label: 'floor' });
  const list = [flat(0, 2), flat(3.6, 1.4),
    { matrix: faceA, polygon: rect(-1.5, 1.5, -2.5, 0), orientation: 'vertical', label: 'wall' },
    { matrix: faceB, polygon: rect(-1.5, 1.5, 0, 2.5), orientation: 'vertical', label: 'wall' }];
  if (doors) list.push({ matrix: faceA, polygon: rect(-0.45, 0.45, -2.0, 0), orientation: 'vertical', label: 'door' }, { matrix: faceB, polygon: rect(-0.45, 0.45, 0, 2.0), orientation: 'vertical', label: 'door' });
  return list;
};

test('doorways: the plane is not a wall, the walls and fences are open there, and each wall stands on its own room\'s far side', () => {
  const room = new R.Room(); room.setPlanes(twoRooms(), { inside: [0, 0] });
  assert.strictEqual(room.counts.doors, 1, 'the two planes are the two sides of one doorway');
  near(room.doors[0].depth, 0.2, 1e-9, 'the wall is as thick as the planes are apart'); near(room.doors[0].dx, 1, 1e-9, 'and the way through leads from the first room to the second');
  assert.strictEqual(room.floors.length, 3, 'two floors and the strip through the doorway');
  const covers = (o, x, y) => { const c = Math.cos(o.ang), s = Math.sin(o.ang), dx = x - o.cx, dy = y - o.cy; return Math.abs(c * dx + s * dy) <= o.hx && Math.abs(-s * dx + c * dy) <= o.hy; };
  // nothing stands in the doorway, on the whole way through the wall
  for (const x of [1.9, 2.0, 2.05, 2.1, 2.15, 2.2, 2.3]) for (const y of [-0.38, 0, 0.38]) assert.ok(!room.obstacles.some((o) => covers(o, x, y)), `open at ${x}, ${y}`);
  // beside it the wall is still there, on both faces, and inside the wall, not in either room
  for (const y of [-1.2, -0.6, 0.6, 1.2]) { assert.ok(room.obstacles.some((o) => o.kind === 'wall' && covers(o, 2.05, y)), `first room's wall at y = ${y}`); assert.ok(room.obstacles.some((o) => o.kind === 'wall' && covers(o, 2.15, y)), `second room's wall at y = ${y}`); }
  for (const y of [-1.2, 1.2]) for (const x of [1.95, 2.25]) assert.ok(!room.obstacles.some((o) => o.kind === 'wall' && covers(o, x, y)), `no wall box in a room at ${x}`);
  // the posts close the hollow of the wall at both sides of the opening
  for (const sg of [-1, 1]) assert.ok(room.obstacles.some((o) => o.label === 'door post' && covers(o, 2.1, sg * 0.47)), 'a post');
  // without the doorway planes the same two rooms are closed off from each other
  const shut = new R.Room(); shut.setPlanes(twoRooms(false), { inside: [0, 0] });
  assert.ok(shut.obstacles.some((o) => covers(o, 2.05, 0)) && shut.counts.doors === 0);
  // a "door" that does not reach the floor (a hatch) is not a way through, and other labels are left as they were
  const hatch = { matrix: mat([0, 0, 1], [-1, 0, 0], [0, -1, 0], [2, 1.5, 0]), polygon: rect(-0.3, 0.3, -0.6, 0), orientation: 'vertical', label: 'door' };
  assert.strictEqual(R.planeToDoor(hatch, {}), null);
  assert.strictEqual(R.planeToDoor(wallIn, {}), null);
});

test('doorways: the loco drives from one room into the next, stops at the wall beside the doorway, and is not "outside the room" in it', () => {
  require('../mr/index.js');
  for (const ctrl of ['teacher', 'int8']) {
    const sim = new N.mr.Sim({ ctrl }); sim.room.setPlanes(twoRooms(), { inside: [0, 0] });
    sim.placeLoco(0.9, 0.05, 0); sim.act('pushF');
    let through = 0;
    for (let k = 0; k < 700; k++) { sim.advance(0.01, []); if (sim.plant.x > 2.0 && sim.plant.x < 2.2) through++; }
    assert.ok(sim.plant.x > 2.5, `${ctrl}: it is in the second room: x = ${sim.plant.x}`);
    assert.ok(through > 10 && sim.unstuck === 0, `${ctrl}: it drove through the wall's thickness (${through} periods) and was never moved (${sim.unstuck}, ${sim.lastUnstuck})`);
    // the same push 1 m to the side meets the wall
    const hit = new N.mr.Sim({ ctrl }); hit.room.setPlanes(twoRooms(), { inside: [0, 0] });
    hit.placeLoco(0.9, 1.0, 0); hit.act('pushF');
    for (let k = 0; k < 700; k++) hit.advance(0.01, []);
    near(hit.plant.x + hit.P.L / 2, 2.0, 0.01, `${ctrl}: its nose is at the wall`); assert.strictEqual(hit.last.uNext, 0);
  }
  // standing in the doorway, between the two floors, it is left where it is
  const sim = new N.mr.Sim(); sim.room.setPlanes(twoRooms(), { inside: [0, 0] });
  sim.placeLoco(2.1, 0, 0);
  for (let k = 0; k < 100; k++) sim.advance(0.01, []);
  near(sim.plant.x, 2.1, 0.005); assert.strictEqual(sim.unstuck, 0);
});
