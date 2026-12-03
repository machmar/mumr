// roomplanes.js: the server's room (engine room.js, corners on the floor plan) back into XR planes for Nudgy's Room.
const test = require('node:test');
const assert = require('node:assert');
const M = require('../../engine/client/index.js');
const N = require('./mr/index.js');
const { roomPlanes } = require('./roomplanes.js');

// Project2 mr/app.js fixturePlanes(): the desktop's made-up room, in the plane format a headset reports
function fixturePlanes() {
  const mat = (X, Y, Z, T) => [X[0], X[1], X[2], 0, Y[0], Y[1], Y[2], 0, Z[0], Z[1], Z[2], 0, T[0], T[1], T[2], 1];
  const rect = (x0, x1, z0, z1) => [{ x: x0, z: z0 }, { x: x1, z: z0 }, { x: x1, z: z1 }, { x: x0, z: z1 }];
  const wall = (X, Y, T, half, h) => ({ matrix: mat(X, Y, [X[1] * Y[2] - X[2] * Y[1], X[2] * Y[0] - X[0] * Y[2], X[0] * Y[1] - X[1] * Y[0]], T), polygon: rect(-half, half, -h, 0), orientation: 'vertical', label: 'wall' });
  const top = (label, cx, cz, hx, hz, h) => ({ matrix: mat([1, 0, 0], [0, 1, 0], [0, 0, 1], [cx, h, cz]), polygon: rect(-hx, hx, -hz, hz), orientation: 'horizontal', label });
  return [
    { matrix: mat([1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, 0]), polygon: rect(-2.2, 2.2, -1.7, 1.7), orientation: 'horizontal', label: 'floor' },
    wall([0, 0, 1], [-1, 0, 0], [2.2, 0, 0], 1.7, 2.5), wall([0, 0, -1], [1, 0, 0], [-2.2, 0, 0], 1.7, 2.5),
    wall([-1, 0, 0], [0, 0, -1], [0, 0, 1.7], 2.2, 2.5), wall([1, 0, 0], [0, 0, 1], [0, 0, -1.7], 2.2, 2.5),
    top('couch', -1.2, -1.25, 0.8, 0.4, 0.42), top('table', 1.3, 0.9, 0.6, 0.4, 0.74), top('storage', 1.9, -1.2, 0.25, 0.45, 0.9),
  ];
}
const rooms = (planes) => { const r = new N.mr.room.Room(); r.setPlanes(planes, { floorY: 0 }); return r; };
const key = (o) => `${o.kind}:${o.cx.toFixed(1)}:${o.cy.toFixed(1)}`;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

test('Nudgy\'s fixture room survives the round trip', () => {
  const a = rooms(fixturePlanes()), b = rooms(roomPlanes(M.room.fromXR(fixturePlanes(), 0)));
  assert.ok(a.obstacles.length >= 7 && a.surfaces.length >= 3, `the fixture has ${a.obstacles.length} obstacles, ${a.surfaces.length} surfaces`);
  assert.strictEqual(b.obstacles.length, a.obstacles.length);
  assert.strictEqual(b.surfaces.length, a.surfaces.length);
  const bs = new Map(b.obstacles.map((o) => [key(o), o]));
  for (const o of a.obstacles) {
    const q = bs.get(key(o));
    assert.ok(q, `no ${key(o)} after the round trip`);
    // (a box with its sides swapped and turned a quarter turn, or turned half a turn, is the same box)
    const norm = (b) => (b.hx >= b.hy ? { hx: b.hx, hy: b.hy, ang: b.ang || 0 } : { hx: b.hy, hy: b.hx, ang: (b.ang || 0) + Math.PI / 2 });
    const no = Object.assign({}, o, norm(o)), nq = Object.assign({}, q, norm(q));
    for (const f of ['cx', 'cy', 'hx', 'hy', 'hz']) if (Number.isFinite(no[f])) assert.ok(Math.abs(no[f] - nq[f]) < 0.011, `${key(o)} ${f}: ${no[f]} vs ${nq[f]}`);
    const da = Math.abs(wrap(no.ang - nq.ang)), d = Math.min(da, Math.abs(Math.PI - da));
    assert.ok(d < 0.03, `${key(o)} ang: ${o.ang} vs ${q.ang}`);
  }
  for (const s of a.surfaces) assert.ok(b.surfaces.some((q) => Math.abs(q.cx - s.cx) < 0.011 && Math.abs(q.cy - s.cy) < 0.011 && Math.abs(q.z - s.z) < 0.011), `surface at ${s.cx}, ${s.cy}`);
});

test('no room gives no planes', () => {
  assert.deepStrictEqual(roomPlanes(null), []);
  assert.deepStrictEqual(roomPlanes({ planes: [] }), []);
  const sim = new N.mr.Sim();
  sim.room.setPlanes(roomPlanes(null), { floorY: 0 });
  for (let i = 0; i < 100; i++) sim.advance(0.016, []);
  assert.ok(Number.isFinite(sim.plant.x));
});

test('a table turned to the room keeps its own size and angle', () => {
  // a 1.2 x 0.6 m table at 0.74 m, turned 30 degrees on the floor plan, its middle at (1, 0.5)
  const a = Math.PI / 6, c = Math.cos(a), s = Math.sin(a), cx = 1, cy = 0.5, hx = 0.6, hy = 0.3;
  const corner = (u, v) => [+(cx + u * c - v * s).toFixed(2), +(cy + u * s + v * c).toFixed(2), 0.74];
  const room = { planes: [{ l: 'table', v: false, p: [corner(-hx, -hy), corner(hx, -hy), corner(hx, hy), corner(-hx, hy)] }] };
  const r = new N.mr.room.Room(); r.setPlanes(roomPlanes(room), { floorY: 0, tablesSolid: true });
  const t = r.surfaces.find((q) => q.label === 'table');
  assert.ok(t, 'the table is a surface');
  const long = Math.max(t.hx, t.hy), short = Math.min(t.hx, t.hy);
  assert.ok(Math.abs(long - hx) < 0.012 && Math.abs(short - hy) < 0.012, `half sizes ${t.hx.toFixed(3)} x ${t.hy.toFixed(3)}, want ${hx} x ${hy}`);
  const along = t.hx >= t.hy ? t.ang : t.ang + Math.PI / 2, d = Math.abs(wrap(along - a)), turn = Math.min(d, Math.abs(Math.PI - d));
  assert.ok(turn < 0.03, `turned ${along.toFixed(3)}, want ${a.toFixed(3)}`);
  assert.ok(Math.abs(t.cx - cx) < 0.012 && Math.abs(t.cy - cy) < 0.012, `middle ${t.cx}, ${t.cy}`);
});
