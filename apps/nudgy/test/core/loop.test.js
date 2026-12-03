const test = require('node:test');
const assert = require('node:assert');
const N = require('../../core/index.js');

function make(P, obstacles, ctrl, opts = {}) {
  const pl = new N.Plant(P, { obstacles: obstacles || [] });
  const sen = new N.Sensors(P, opts.noise ? N.rng(7) : null);
  const sup = new N.Supervisor(Object.assign({ ditherAmp: 0 }, opts.sup || {}));
  return new N.Loop(pl, sen, sup, ctrl, opts);
}
const constCtrl = (d) => ({ reset() {}, act() { return d; } });

test('pushed while stopped: speed input has the push sign and matches Ke*w/V_NOM', () => {
  for (const dir of [1, -1]) {
    const P = N.params.nominal('wood'); P.rippleFrac = 0;
    const L = make(P, [], constCtrl(0));
    L.plant.hand = { mode: 'spring', tx: 0, ty: 0, tvx: 0.25 * dir, k: 300, c: 8, fmax: 6, fz: -1.5 };
    let rec;
    for (let k = 0; k < 40; k++) { L.plant.hand.tx = 0.25 * dir * L.plant.t; rec = L.step(); }
    const expect = N.preproc.G * P.Ke * L.plant.wm / N.design.control.v_nom_V;
    assert.strictEqual(Math.sign(rec.x[0]), dir);
    assert.ok(Math.abs(rec.x[0] - expect) < 12 / 4096 + 0.01 * Math.abs(expect), `x0 ${rec.x[0]} vs ${expect}`);
    assert.strictEqual(rec.x[1], 0, 'no current while coasting');
  }
});

test('current input = I * R_nom / V_NOM, signed by the drive direction', () => {
  for (const d of [1, -1]) {
    const P = N.params.nominal('wood'); P.rippleFrac = 0;
    const L = make(P, [], constCtrl(d));
    let rec;
    for (let k = 0; k < 150; k++) rec = L.step();
    // the shunt was sampled near the end of the drive phase; compare with the plant current at that time (approx.)
    const expect = N.preproc.G * Math.abs(rec.iSample) * N.design.motor.R_ohm / N.design.control.v_nom_V;
    assert.strictEqual(Math.sign(rec.x[1]), Math.sign(d));
    assert.ok(Math.abs(Math.abs(rec.x[1]) - expect) < 0.03 * N.preproc.G, `x1 ${rec.x[1]} vs ${expect}`);
    assert.strictEqual(rec.xq[2], Math.round(rec.uApplied * 4096) * N.preproc.G);
  }
});

test('crash into a wall: speed input drops and current input rises', () => {
  const P = N.params.nominal('wood');
  const wall = { cx: 0.45, cy: 0, hx: 0.05, hy: 1, ang: 0, hz: 1 };
  const L = make(P, [wall], constCtrl(1));
  let free, crashed, hit = null;
  for (let k = 0; k < 400 && !crashed; k++) {
    const r = L.step();
    if (k === 60) free = r; // cruising, before the wall
    if (hit === null && r.truth.contactAlong < -0.1) hit = k;
    if (hit !== null && k === hit + 30) crashed = r; // 0.3 s after impact (the stall cut-off would act after 1 s)
  }
  assert.ok(free.truth.v > 0.15, `cruising ${free.truth.v}`);
  assert.ok(Math.abs(crashed.truth.v) < 0.02, 'stopped at the wall');
  assert.ok(crashed.x[1] > 1.5 * free.x[1], `current ${free.x[1]} -> ${crashed.x[1]}`);
  assert.ok(crashed.x[0] < 0.7 * free.x[0], `speed ${free.x[0]} -> ${crashed.x[0]}`);
});

test('supervisor: run timeout after 20 s of continuous driving', () => {
  const P = N.params.nominal('wood');
  const L = make(P, [], constCtrl(1));
  let first = null;
  for (let k = 0; k < 2100 && first === null; k++) { const r = L.step(); if (r.override === 'timeout') first = r.t; }
  assert.ok(first !== null && Math.abs(first - 20.0) < 0.05, `timeout at ${first}`);
});

test('supervisor: stall cut-off when held against a wall at high duty', () => {
  const P = N.params.nominal('carpet'); P.mu = 2.0; // grippy: the wheels cannot slip, so the motor stalls
  const wall = { cx: 0.3, cy: 0, hx: 0.05, hy: 1, ang: 0, hz: 1 };
  const L = make(P, [wall], constCtrl(1.0));
  let first = null;
  for (let k = 0; k < 400 && first === null; k++) { const r = L.step(); if (r.override === 'stall') first = r.t; }
  assert.ok(first !== null && first < 2.5, `stall cut-off at ${first}`);
});

test('supervisor: sleeps after 30 s still and wakes on a push within 100 ms', () => {
  const P = N.params.nominal('wood');
  const L = make(P, [], constCtrl(0), { noise: true });
  let asleepAt = null;
  for (let k = 0; k < 3200; k++) { L.step(); if (L.sup.asleep && asleepAt === null) asleepAt = L.plant.t; }
  assert.ok(asleepAt !== null && Math.abs(asleepAt - 30) < 0.1, `asleep at ${asleepAt}`);
  const t0 = L.plant.t;
  L.plant.hand = { mode: 'spring', tx: L.plant.x, ty: 0, tvx: 0.25, k: 300, c: 8, fmax: 6, fz: -1.5 };
  let wokeAt = null;
  for (let k = 0; k < 50 && wokeAt === null; k++) {
    L.plant.hand.tx = 0.25 * (L.plant.t - t0);
    L.step();
    if (!L.sup.asleep) wokeAt = L.plant.t - t0;
  }
  assert.ok(wokeAt !== null && wokeAt < 0.1, `woke after ${wokeAt}`);
});
