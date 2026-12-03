const test = require('node:test');
const assert = require('node:assert');
const N = require('../../core/index.js');
require('../../view/loco_model.js');

// A stand-in for THREE that builds nothing but remembers where things are put.
function fakeThree() {
  const thing = () => new Proxy({ position: { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } }, rotation: { x: 0, y: 0, z: 0, set() {} }, scale: { set() {} }, children: [], add(...c) { this.children.push(...c); } },
    { get: (t, k) => (k in t ? t[k] : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
  return new Proxy({}, { get: (t, k) => (typeof k === 'string' && /^[A-Z]/.test(k) ? function () { return thing(); } : undefined) });
}

test('the drawing drives the rear axle, as the design and the plant do', () => {
  const { wheels, R } = N.buildLoco(fakeThree(), N.design, { shadows: false });
  assert.strictEqual(wheels.length, 4);
  const driven = wheels.filter((w) => w.driven), free = wheels.filter((w) => !w.driven);
  assert.strictEqual(driven.length, 2); assert.strictEqual(free.length, 2);
  assert.ok(N.design.layout.axle_driven_x < 0, 'the design: the driven axle is behind the middle');
  for (const w of driven) assert.ok(w.g.position.x < 0, 'driven wheels at the rear');
  for (const w of free) assert.ok(w.g.position.x > 0, 'free wheels at the front');
  assert.ok(Math.abs(R - N.design.wheel.radius_mm / 1000) < 1e-12);
});

test('free wheels roll with the ground, and in the air they run down instead of rolling with the hand that carries the loco', () => {
  const R = 0.02, dt = 0.01;
  const free = { driven: false, angle: 0 }, driven = { driven: true, angle: 0 };
  // on the floor at 0.25 m/s: both turn with the ground
  for (let k = 0; k < 100; k++) { N.wheelSpin(free, { wheelSpeed: 0.25, v: 0.25 }, true, dt, R); N.wheelSpin(driven, { wheelSpeed: 0.25, v: 0.25 }, true, dt, R); }
  assert.ok(Math.abs(free.angle + 0.25 / R) < 1e-9 && Math.abs(driven.angle - free.angle) < 1e-9, 'one second of rolling');
  // picked up and carried at 1 m/s with the motor stopped: the free wheels come to rest, they do not roll at 1 m/s
  const a0 = free.angle, d0 = driven.angle;
  for (let k = 0; k < 200; k++) { N.wheelSpin(free, { wheelSpeed: 0, v: 1.0 }, false, dt, R); N.wheelSpin(driven, { wheelSpeed: 0, v: 1.0 }, false, dt, R); }
  assert.ok(Math.abs(free.speed) < 1e-4, `at rest after two seconds in the air: ${free.speed}`);
  const coast = Math.abs(free.angle - a0) * R;
  assert.ok(coast > 0.01 && coast < 0.08, `it ran down over a few centimetres of rim, not the 2 m it was carried: ${coast.toFixed(3)} m`);
  assert.strictEqual(driven.angle, d0, 'the driven wheels follow the motor, which stands still');
  // lifted with the motor still running: the driven wheels spin, the free ones do not pick that up
  N.wheelSpin(driven, { wheelSpeed: 0.4, v: 0 }, false, dt, R);
  assert.strictEqual(driven.speed, 0.4);
  // set down again while rolling: the free wheels are with the ground at once
  N.wheelSpin(free, { wheelSpeed: 0.2, v: 0.2 }, true, dt, R);
  assert.strictEqual(free.speed, 0.2);
});
