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
  const floor = room.planes[0].p.map((q) => [q[0], q[1]]);
  for (const [id, q] of Object.entries(r.poses)) {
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

test('fit round a person: everything near them, inside their room, off the sofa, facing them, and nothing behind a wall', () => {
  const floor = room.planes[0].p.map((q) => [q[0], q[1]]);
  for (const at of [{ x: 0.2, y: 0.3, yaw: 0 }, { x: 1.9, y: 0.2, yaw: Math.PI / 2 }, { x: 2.2, y: -0.6, yaw: Math.PI }]) {
    const r = Y.fit(room, M.room, at);
    for (const [id, q] of Object.entries(r.poses)) {
      assert.ok(Y.edgeGap(floor, q.x, q.y) > 0.1, `${id} inside the walls (person at ${at.x}, ${at.y})`);
      assert.ok(!(q.x > -1 && q.x < 1.2 && q.y > 1.4), `${id} not on the sofa`);
      assert.ok(Math.hypot(q.x - at.x, q.y - at.y) < 2.6, `${id} near the person: ${q.x.toFixed(2)}, ${q.y.toFixed(2)}`);
      if (id !== 'branch') assert.ok(Math.abs(Math.atan2(Math.sin(Math.atan2(at.y - q.y, at.x - q.x) - q.yaw), Math.cos(Math.atan2(at.y - q.y, at.x - q.x) - q.yaw))) < 1e-9, `${id} faces them`);
    }
    const f = r.poses.feeder;
    assert.ok(Math.cos(Math.atan2(f.y - at.y, f.x - at.x) - at.yaw) > 0.3, 'the feeder ahead of where they look');
  }
  // two rooms: the person stands in the small one, the other is bigger and 5 m away behind a wall: nothing goes there
  const two = { planes: room.planes.concat([{ l: 'floor', v: false, p: rect(5, -2, 10, 4, 0) }, { l: 'wall', v: true, p: [[4, -2, 0], [4, 4, 0], [4, 4, 2.5], [4, -2, 2.5]] }]) };
  const r = Y.fit(two, M.room, { x: 0.5, y: 0.3, yaw: 0 });
  for (const [id, q] of Object.entries(r.poses)) assert.ok(q.x < 2.6, `${id} in the person's room, not the big one (${q.x.toFixed(2)})`);
});
