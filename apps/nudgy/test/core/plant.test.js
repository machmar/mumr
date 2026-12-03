const test = require('node:test');
const assert = require('node:assert');
const N = require('../../core/index.js');

const DT = 0.2e-3;
function run(plant, seconds, cmd) {
  const n = Math.round(seconds / DT);
  for (let k = 0; k < n; k++) plant.step(DT, typeof cmd === 'function' ? cmd(plant.t) : cmd);
}
function lifted(P) {
  const pl = new N.Plant(P, { obstacles: [] });
  pl.hand = { mode: 'spring', tx: 0, ty: 0, tz: 0.15, k: 200, c: 10, fmax: 8 };
  return pl;
}
function loopR(P, duty) {
  const rB = P.cells * P.rIntCell + P.ronRev;
  return P.R + P.ronN + P.ronP + P.rShunt * duty + rB * duty * duty;
}

test('lifted, duty 1: motor reaches the no-load speed', () => {
  const P = N.params.nominal('wood');
  P.rippleFrac = 0;
  const pl = lifted(P);
  run(pl, 2.0, { coast: false, duty: 1 });
  const V = P.cells * P.vocCell, Rl = loopR(P, 1);
  // steady state: Kt i = Tc + b w,  w = (V - i Rl) / Ke
  const wExp = (V - (P.motFricC + P.gearFric) * Rl / P.Kt) / (P.Ke + P.motVisc * Rl / P.Kt);
  const inl = (P.motFricC + P.gearFric + P.motVisc * wExp) / P.Kt;
  assert.ok(pl.z > 0.05, 'loco is in the air');
  assert.ok(Math.abs(pl.wm - wExp) / wExp < 0.05, `wm ${pl.wm.toFixed(0)} vs ${wExp.toFixed(0)}`);
  assert.ok(Math.abs(pl.i - inl) / inl < 0.15, `i ${pl.i.toFixed(3)} vs ${inl.toFixed(3)}`);
});

test('rotor clamped: current = V / R_loop', () => {
  const P = N.params.nominal('wood');
  P.Jm = 1e3;
  const pl = lifted(P);
  run(pl, 0.05, { coast: false, duty: 1 });
  const iExp = P.cells * P.vocCell / loopR(P, 1);
  assert.ok(Math.abs(pl.i - iExp) / iExp < 0.02, `i ${pl.i} vs ${iExp}`);
});

test('coast: current decays to zero and the terminals show the back-EMF', () => {
  const P = N.params.nominal('wood');
  P.rippleFrac = 0;
  const pl = lifted(P);
  run(pl, 1.5, { coast: false, duty: 0.6 });
  run(pl, 1.0e-3, { coast: true, duty: 0 });
  assert.strictEqual(pl.i, 0);
  const E = P.Ke * pl.wm;
  assert.ok(Math.abs(pl.vAB - E) / E < 0.01, `vAB ${pl.vAB} vs E ${E}`);
});

test('driving into a wall: the body stops at the wall', () => {
  const P = N.params.nominal('wood');
  const wall = { cx: 0.40, cy: 0, hx: 0.05, hy: 1.0, ang: 0, hz: 1 };
  const pl = new N.Plant(P, { obstacles: [wall] });
  run(pl, 3.0, { coast: false, duty: 0.5 });
  const front = pl.x + P.L / 2;
  assert.ok(Math.abs(pl.v) < 0.01, `v ${pl.v}`);
  assert.ok(front > 0.34 && front < 0.36, `front at ${front}`);
  assert.ok(pl.truth().contactAlong < -0.1, 'wall pushes back');
});

test('hand push with the motor coasting back-drives the motor in the push direction', () => {
  for (const dir of [1, -1]) {
    const P = N.params.nominal('wood');
    const pl = new N.Plant(P, { obstacles: [] });
    const v0 = 0.3 * dir;
    pl.hand = { mode: 'spring', tx: 0, ty: 0, tvx: v0, tvy: 0, k: 300, c: 8, fmax: 6, fz: -1.5 };
    let maxW = 0;
    run(pl, 0.5, (t) => { pl.hand.tx = v0 * t; if (Math.abs(pl.wm) > Math.abs(maxW)) maxW = pl.wm; return { coast: true, duty: 0 }; });
    assert.ok(Math.sign(pl.x) === dir && Math.abs(pl.x) > 0.1, `x ${pl.x}`);
    assert.ok(Math.sign(maxW) === dir, `wm sign ${maxW}`);
    // pressed down while pushed, the wheel follows the body (little slip)
    assert.ok(Math.abs(pl.wheelSpeed - pl.v) < 0.05, `slip ${pl.wheelSpeed - pl.v}`);
  }
});

test('coasting on the floor: speed decays monotonically to rest', () => {
  const P = N.params.nominal('carpet');
  const pl = new N.Plant(P, { obstacles: [] });
  pl.vx = 0.4;
  run(pl, 0.01, { coast: true, duty: 0 });
  let last = pl.v, ok = true;
  for (let k = 0; k < 200; k++) { run(pl, 0.01, { coast: true, duty: 0 }); if (pl.v > last + 1e-6) ok = false; last = pl.v; }
  assert.ok(ok, 'monotonic');
  assert.ok(Math.abs(pl.v) < 0.005, `final v ${pl.v}`);
});

test('steady driving on the floor: wheel speed tracks body speed', () => {
  const P = N.params.nominal('tiles');
  const pl = new N.Plant(P, { obstacles: [] });
  run(pl, 2.0, { coast: false, duty: 0.3 });
  assert.ok(pl.v > 0.15, `v ${pl.v}`);
  assert.ok(Math.abs(pl.wheelSpeed - pl.v) < 0.01, `slip ${pl.wheelSpeed - pl.v}`);
});
