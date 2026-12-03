const test = require('node:test');
const assert = require('node:assert');
const N = require('../core/index.js');
require('../mr/hands.js');

// The real control loop with the shipped int8 network; `script(t)` returns the tracked sources at time t.
function make(script, opts = {}) {
  const P = N.params.nominal('wood');
  const pl = new N.Plant(P, { obstacles: opts.obstacles || [] });
  const sen = new N.Sensors(P, N.rng(7));
  const sup = new N.Supervisor();
  const ctrl = new N.int8.NNControllerInt8(N.int8.fromJSON(N.weights.int8));
  const hands = new N.mr.hands.HandModel(P);
  const infos = [];
  const loop = new N.Loop(pl, sen, sup, ctrl, { driver: (lp, t) => { infos.push(hands.update(lp.plant, script(t, lp.plant), t)); } });
  return { P, pl, loop, hands, infos };
}
const tip = (x, y, z, name = 'index') => ({ id: 'R', points: [{ name, x, y, z }] });
const run = (S, seconds, each) => { let r; for (let k = 0; k < Math.round(seconds * 100); k++) { r = S.loop.step(); if (each) each(r); } return r; };
// a fingertip that travels along x at `v` from `x0` between t0 and t1, then is taken away
const sweep = (x0, v, t0, t1, z = 0.04, name = 'index') => (t) => (t < t0 || t > t1 ? [] : [tip(x0 + v * (t - t0), 0, z, name)]);

test('a fingertip pushing from behind makes the loco drive off forward, from the front backward', () => {
  for (const dir of [1, -1]) {
    const S = make(sweep(-dir * 0.11, dir * 0.3, 0.1, 0.7));
    let drove = false;
    run(S, 1.6, (r) => { if (Math.sign(r.uNext) === dir) drove = true; });
    assert.ok(drove, `controller drives ${dir}`);
    assert.ok(S.pl.x * dir > 0.10, `moved ${S.pl.x}`);
    assert.ok(S.infos.some((i) => i.mode === 'push'));
  }
});

test('a push never pulls: the force along the push direction is never negative', () => {
  // the finger pushes, stops dead while the loco drives away from it, then leaves
  const S = make((t) => (t < 0.1 || t > 1.2 ? [] : [tip(-0.11 + 0.3 * Math.min(t - 0.1, 0.5), 0, 0.04)]));
  run(S, 1.6);
  assert.ok(S.infos.every((i) => i.fx >= -1e-9), 'no backward force');
  assert.ok(S.infos.some((i) => i.fx > 0.5), 'it did push');
  assert.strictEqual(S.pl.hand.mode, 'none');
});

test('a hand held in front of a driving loco stops it', () => {
  // push it off, then put a fingertip 30 cm ahead of the start and keep it there
  const S = make((t) => {
    if (t >= 0.1 && t <= 0.7) return [tip(-0.11 + 0.3 * (t - 0.1), 0, 0.04)];
    if (t > 0.9) return [{ id: 'L', points: [{ name: 'index', x: 0.45, y: 0, z: 0.04 }] }];
    return [];
  });
  let touched = null, stopped = null, drove = false;
  run(S, 4.0, (r) => {
    if (r.uNext > 0) drove = true;
    const info = S.infos[S.infos.length - 1];
    if (drove && touched === null && info.contact && r.t > 0.9) touched = r.t;
    if (touched !== null && stopped === null && r.uNext === 0) stopped = r.t;
  });
  assert.ok(drove, 'it drove off');
  assert.ok(touched !== null, 'it reached the hand');
  assert.ok(stopped !== null && stopped - touched < 1.0, `stopped ${stopped - touched} s after the touch`);
  assert.ok(S.pl.x < 0.45, `it did not drive through the hand (${S.pl.x})`);
  assert.strictEqual(S.loop.uQ, 0, 'and stays stopped');
});

test('a palm on the roof moving forward pushes by friction', () => {
  const S = make((t) => {
    if (t < 0.1 || t > 0.8) return [];
    const lower = Math.min(1, (t - 0.1) / 0.1);            // comes down onto the roof, then moves forward
    return [tip(0.3 * Math.max(0, t - 0.2), 0, S.P.H + 0.03 - 0.045 * lower, 'palm')];
  });
  let drove = false;
  run(S, 1.8, (r) => { if (r.uNext > 0) drove = true; });
  assert.ok(S.infos.some((i) => i.mode === 'roof' && i.fz < 0), 'presses down');
  assert.ok(drove, 'controller drives forward');
  assert.ok(S.pl.x > 0.10, `moved ${S.pl.x}`);
});

// ---- holding. A hold starts only when the thumb and another fingertip come to touch the loco on different faces.
// thumb on the left side, index on the right, around the pose `at`; `gap` = how far each tip's centre is outside its
// side face (a tip has a 1 cm radius, so it touches below 1 cm; negative = pressed in)
const pinch = (at, P, z, gap = 0.003, yaw = 0) => {
  const half = P.W / 2 + gap, c = Math.cos(at.th + yaw), s = Math.sin(at.th + yaw);
  return { id: 'R', points: [{ name: 'thumb', x: at.x - s * half, y: at.y + c * half, z }, { name: 'index', x: at.x + s * half, y: at.y - c * half, z }] };
};
// the fingers close onto the loco from 3 cm out, starting at t0, in 0.15 s
const closing = (t, t0, to = 0.003) => 0.03 + (to - 0.03) * Math.max(0, Math.min(1, (t - t0) / 0.15));
const HERE = { x: 0, y: 0, th: 0 };
const modes = (S, n) => S.infos.slice(-n).map((i) => i.mode);

test('thumb and finger coming to touch its two sides hold a driving loco and it stops', () => {
  let grabAt = null;
  const S = make((t, pl) => {
    if (t >= 0.1 && t <= 0.7) return [tip(-0.11 + 0.3 * (t - 0.1), 0, 0.04)];
    if (t > 1.2) { if (!grabAt) grabAt = { x: pl.x + 0.03, y: pl.y, th: pl.th }; return [pinch(grabAt, S.P, 0.04, closing(t, 1.2))]; }
    return [];
  });
  let drove = false, stopped = null, held = null;
  run(S, 3.0, (r) => {
    if (r.uNext > 0) drove = true;
    if (held === null && S.infos[S.infos.length - 1].mode === 'hold') held = r.t;
    if (r.t > 1.2 && stopped === null && r.uNext === 0) stopped = r.t;
  });
  assert.ok(drove);
  assert.ok(held !== null && held > 1.28, `held only once the tips touched (${held})`);
  assert.ok(stopped !== null && stopped - held < 1.0, `stopped ${stopped - held} s after the grasp`);
  assert.ok(Math.abs(S.pl.x - grabAt.x) < 0.08, 'held in place');
});

test('hold and raise lifts it; it turns with the hand in the air; opening the fingers drops it', () => {
  const S = make((t) => {
    if (t < 0.2) return [];
    const rise = 0.15 * Math.max(0, Math.min(1, (t - 0.5) / 0.3));
    const yaw = 0.5 * Math.max(0, Math.min(1, (t - 1.0) / 0.5));
    return [pinch(HERE, S.P, 0.04 + rise, t > 2.0 ? 0.05 : closing(t, 0.2), yaw)];     // at 2 s the fingers open by 10 cm in total
  });
  run(S, 0.9);
  assert.ok(S.pl.truth().lifted, 'lifted');
  assert.strictEqual(S.hands.info.mode, 'lift');
  run(S, 1.0);
  assert.ok(Math.abs(S.pl.z - 0.15) < 0.02, `carried at ${S.pl.z}`);
  assert.ok(Math.abs(S.pl.th - 0.5) < 0.02, `turned to ${S.pl.th}`);
  assert.strictEqual(S.loop.uQ, 0, 'motor off in the air');
  run(S, 1.0);
  assert.strictEqual(S.hands.info.mode, 'none');
  assert.ok(S.pl.z < 0.002, `back on the floor (${S.pl.z})`);
});

test('a controller holds with its grip button while it touches, and lets go without it', () => {
  const S = make((t) => [{ id: 'C', grip: t > 0.2 && t < 1.0, yaw: 0, points: [{ name: 'ctrl', x: 0, y: 0, z: 0.05 + (t > 0.4 ? Math.min(0.1, (t - 0.4) * 0.5) : 0) }] }]);
  run(S, 0.9);
  assert.strictEqual(S.hands.info.mode, 'lift');
  run(S, 0.6);
  assert.strictEqual(S.hands.info.mode, 'none', 'released; the controller is still inside the box but does not shove');
  assert.ok(S.infos.every((i) => i.mode !== 'push'));
  // squeezing the grip next to the loco, not touching it, does nothing
  const T = make(() => [{ id: 'C', grip: true, yaw: 0, points: [{ name: 'ctrl', x: 0, y: 0.035 + 0.03 + 0.01, z: 0.05 }] }]);
  run(T, 0.5);
  assert.ok(T.infos.every((i) => i.mode === 'none'));
});

test('no tracked sources: no hand on the plant', () => {
  const S = make(() => []);
  run(S, 0.2);
  assert.strictEqual(S.pl.hand.mode, 'none');
  assert.strictEqual(S.hands.info.contact, false);
});

const two = (ax, ay, az, bx, by, bz, extra) => ({ id: 'R', points: [{ name: 'thumb', x: ax, y: ay, z: az }, { name: 'index', x: bx, y: by, z: bz }].concat(extra || []) });

test('nothing but touch takes hold: not a pinch in the air at the loco, not fingers that stop short of it', () => {
  const H = N.params.nominal('wood').H;
  // thumb and finger pinch together 4 cm above the roof, then 1.5 cm beside it
  const A = make((t) => (t < 0.1 ? [] : [two(0.03, 0.03 * Math.max(0, 1 - (t - 0.1) / 0.2) + 0.004, H + 0.04, 0.03, -0.03 * Math.max(0, 1 - (t - 0.1) / 0.2) - 0.004, H + 0.04)]));
  run(A, 0.8);
  assert.ok(A.infos.every((i) => i.mode === 'none'), 'a pinch above it');
  // fingers close around it and stop 1.5 cm from each side (5 mm of air between skin and loco)
  const B = make((t) => (t < 0.1 ? [] : [pinch(HERE, B.P, 0.04, closing(t, 0.1, 0.015))]));
  run(B, 0.8);
  assert.ok(B.infos.every((i) => i.mode === 'none'), 'fingers around it, not touching');
  // 2 mm closer than touching distance and it is a hold
  const C = make((t) => (t < 0.1 ? [] : [pinch(HERE, C.P, 0.04, closing(t, 0.1, 0.008))]));
  run(C, 0.8);
  assert.strictEqual(C.hands.info.mode, 'hold');
});

test('thumb and finger touching the same face push it, they do not hold it', () => {
  const S = make((t) => (t < 0.1 || t > 0.7 ? [] : [two(-0.11 + 0.3 * (t - 0.1), 0.02, 0.04, -0.11 + 0.3 * (t - 0.1), -0.02, 0.04)]));
  let drove = false;
  run(S, 1.6, (r) => { if (r.uNext > 0) drove = true; });
  assert.ok(S.infos.some((i) => i.mode === 'push'));
  assert.ok(S.infos.every((i) => i.mode !== 'hold' && i.mode !== 'lift'));
  assert.ok(drove && S.pl.x > 0.10, `pushed off (${S.pl.x})`);
});

test('a hold that was tightened lets go when the fingers open again; fingers left in place do not grab again', () => {
  const P0 = N.params.nominal('wood');
  const S = make((t) => {
    if (t < 0.2) return [];
    // touch the sides, squeeze to 30 mm between the tips, open to 90 mm: wider than the loco (70 mm), as a hand opens to let go of it
    const half = t < 0.5 ? P0.W / 2 + closing(t, 0.2) : t < 1.0 ? 0.015 : 0.045;
    return [two(0, half, 0.04, 0, -half, 0.04)];
  });
  run(S, 0.9);
  assert.strictEqual(S.hands.info.mode, 'hold');
  run(S, 0.4);
  assert.strictEqual(S.hands.info.mode, 'none');
  assert.strictEqual(S.hands.dropped && S.hands.dropped.why, 'opened', 'the let-go says why (for the log)');
  run(S, 0.5);
  assert.ok(modes(S, 50).every((m) => m === 'none'), 'no re-grab, and no shove, while the hand stays there');
});

test('after letting go, the fingers must come off and touch again to hold again', () => {
  const S = make((t) => {
    if (t < 0.2) return [];
    const gap = t < 0.6 ? closing(t, 0.2) : t < 1.0 ? 0.03 : closing(t, 1.0);      // touch, off, touch
    return [pinch(HERE, S.P, 0.04, gap)];
  });
  run(S, 0.5); assert.strictEqual(S.hands.info.mode, 'hold');
  run(S, 0.4); assert.strictEqual(S.hands.info.mode, 'none');
  run(S, 0.4); assert.strictEqual(S.hands.info.mode, 'hold');
});

test('tracking drop-outs: a short one keeps the hold, a long one lets go', () => {
  const S = make((t) => {
    const gone = (t > 0.5 && t < 0.6) || t > 1.0;
    return t < 0.2 || gone ? [] : [pinch(HERE, S.P, 0.04, closing(t, 0.2))];
  });
  run(S, 0.45); assert.strictEqual(S.hands.info.mode, 'hold');
  run(S, 0.10); assert.strictEqual(S.hands.info.mode, 'hold', 'still held 50 ms into the drop-out');
  run(S, 0.30); assert.strictEqual(S.hands.info.mode, 'hold', 'and when the hand is back');
  run(S, 0.60); assert.strictEqual(S.hands.info.mode, 'none', 'gone for good after 0.25 s without the hand');
  assert.strictEqual(S.hands.dropped.why, 'lost');
});

test('a hand lying on the roof is a push, never a hold, even when its fingers hang over both sides', () => {
  const P0 = N.params.nominal('wood');
  const S = make((t) => (t < 0.1 ? [] : [{ id: 'R', points: [
    { name: 'thumb', x: 0, y: P0.W / 2 + 0.01, z: P0.H + 0.004 }, { name: 'ring', x: 0.02, y: -P0.W / 2 - 0.01, z: P0.H + 0.004 },
    { name: 'palm', x: 0, y: 0, z: P0.H + 0.03 - Math.min(0.04, (t - 0.1) * 0.4) }] }]));
  run(S, 0.6);
  assert.ok(S.infos.every((i) => i.mode !== 'hold' && i.mode !== 'lift'));
  assert.ok(S.infos.some((i) => i.mode === 'roof'));
});

test('moving the height reference (the loco is over a table now) does not jerk a carried loco', () => {
  let shift = 0;
  const S = make((t) => {
    if (t < 0.2) return [];
    const rise = 0.9 * Math.max(0, Math.min(1, (t - 0.4) / 0.6));
    return [pinch(HERE, S.P, 0.04 + rise - shift, closing(t, 0.2))];
  });
  run(S, 1.3);
  assert.ok(Math.abs(S.pl.z - 0.9) < 0.02, `carried at ${S.pl.z}`);
  // the table top 0.74 m up becomes the new zero
  shift = 0.74; S.pl.z -= 0.74; S.hands.rebase(0.74);
  let worst = 0;
  run(S, 0.5, () => { worst = Math.max(worst, Math.abs(S.pl.z - 0.16), Math.abs(S.pl.vz)); });
  assert.strictEqual(S.hands.info.mode, 'lift');
  assert.ok(worst < 0.05, `height or speed jumped by ${worst}`);
});

test('fingers that close through it and open back to its width keep holding it (nothing real stops them: Marek, 2026-12-04)', () => {
  const P0 = N.params.nominal('wood');
  // his log: tightest 7 mm, then 44 mm, and it fell. Touch the sides, close through to 7 mm, open to 44 mm and on to the loco's 70 mm
  const S = make((t) => {
    if (t < 0.2) return [];
    const half = t < 0.5 ? P0.W / 2 + closing(t, 0.2) : t < 0.8 ? 0.0035 : t < 1.1 ? 0.022 : P0.W / 2;
    return [two(0, half, 0.04, 0, -half, 0.04)];
  });
  run(S, 0.7); assert.strictEqual(S.hands.info.mode, 'hold');
  run(S, 0.6); assert.strictEqual(S.hands.info.mode, 'hold', 'open to 44 mm: still held');
  run(S, 0.4); assert.strictEqual(S.hands.info.mode, 'hold', 'open to its width: still held');
});
