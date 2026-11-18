const test = require('node:test');
const assert = require('node:assert');
const M = require('../../engine/client/index.js');
const Y = require('./layout.js');

// a 3.6 x 3.2 m room with a sofa along one wall
const rect = (x0, y0, x1, y1, h) => [[x0, y0, h], [x1, y0, h], [x1, y1, h], [x0, y1, h]];
const room = { planes: [
  { l: 'floor', v: false, p: rect(-1, -1, 2.6, 2.2, 0) },
  { l: 'wall', v: true, p: [[-1, -1, 0], [2.6, -1, 0], [2.6, -1, 2.5], [-1, -1, 2.5]] },
  { l: 'wall', v: true, p: [[2.6, -1, 0], [2.6, 2.2, 0], [2.6, 2.2, 2.5], [2.6, -1, 2.5]] },
  { l: 'wall', v: true, p: [[2.6, 2.2, 0], [-1, 2.2, 0], [-1, 2.2, 2.5], [2.6, 2.2, 2.5]] },
  { l: 'wall', v: true, p: [[-1, 2.2, 0], [-1, -1, 0], [-1, -1, 2.5], [-1, 2.2, 2.5]] },
  { l: 'couch', v: false, p: rect(-1, 1.4, 1.2, 2.2, 0.45) },
] };

test('fit: everything stands inside the floor and off the sofa', () => {
  const r = Y.fit(room, M.room);
  assert.ok(r && r.clear > 0, `it fits (worst gap ${r && r.clear})`);
  const p = Y.poses(r.feeder, r.flip), floor = room.planes[0].p.map((q) => [q[0], q[1]]);
  for (const [id, q] of Object.entries(Object.assign({ feeder: r.feeder }, p))) {
    assert.ok(Y.edgeGap(floor, q.x, q.y) > 0.15, `${id} inside the walls`);
    assert.ok(!(q.x > -1 && q.x < 1.2 && q.y > 1.4), `${id} not on the sofa`);
  }
});

test('poses: the things face the people in front of the feeder, mirrored on flip', () => {
  const a = Y.poses({ x: 0, y: 0, yaw: 0 }), b = Y.poses({ x: 0, y: 0, yaw: 0 }, true);
  assert.ok(Math.abs(a.console.x - 0.8) < 1e-9 && Math.abs(a.console.y + 0.55) < 1e-9);    // (house Z forward = +x, house X = +y when yaw 0)
  assert.ok(Math.abs(b.console.y - 0.55) < 1e-9, 'mirrored');
  for (const id of ['console', 'bigphone', 'dock', 'table']) { const q = a[id], dx = 1.55 - q.x, dy = -0.2 - q.y; assert.ok(Math.abs(Math.atan2(dy, dx) - q.yaw) < 1e-9, `${id} faces the people`); }
  assert.strictEqual(Y.fit(null, M.room), null);
});

test('fit round a person: the set moves to them (its viewing spot nearer than without them) and the feeder is ahead of where they look', () => {
  const view = (r) => { const s = r.flip ? -1 : 1, c = Math.cos(r.feeder.yaw), n = Math.sin(r.feeder.yaw); return [r.feeder.x + Y.VIEW[1] * c - s * Y.VIEW[0] * n, r.feeder.y + Y.VIEW[1] * n + s * Y.VIEW[0] * c]; };
  const free = view(Y.fit(room, M.room));
  for (const at of [{ x: 0.2, y: 0.3, yaw: 0 }, { x: 1.9, y: 0.2, yaw: Math.PI / 2 }]) {
    const r = Y.fit(room, M.room, at), v = view(r), d = Math.hypot(v[0] - at.x, v[1] - at.y);
    assert.ok(r.clear > 0, `it fits (worst gap ${r.clear})`);
    assert.ok(d < Math.hypot(free[0] - at.x, free[1] - at.y) || d < 0.15, `the viewing spot ${v[0].toFixed(2)}, ${v[1].toFixed(2)} nearer the person at ${at.x}, ${at.y}`);
    assert.ok(Math.cos(Math.atan2(r.feeder.y - v[1], r.feeder.x - v[0]) - at.yaw) > 0, 'the feeder ahead of them');
  }
});
