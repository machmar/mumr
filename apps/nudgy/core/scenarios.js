// Scenarios: what the world and the child do during an episode.
//   random(rng, P)  -> a randomised training episode {world, actions, duration}
//   suite()         -> fixed, seeded test scenarios with names and expectations (the numbers the docs quote)
//   driver(script)  -> function(loop, t) that plays the actions on the plant's hand, once per control period
// Actions run one after another, each starting at its own time t0:
//   push   {dir, speed, dur, press}       hand moves along the heading at `speed` for `dur`, then lets go
//   nudge  {dir, F, dur} | {dir, speed, dur, slow:true}   too short or too slow to count as a push
//   lift   {h, hold, along}               grab (stop it, or move along with it), lift by h, hold, set down
//   hold   {dur, press}                   grab and hold it in place on the floor
//   wait   {}                             nothing
(function (N) {
  const FLOORS = () => Object.keys(N.FLOORS);

  function randomWorld(rng, P) {
    const obstacles = [], patches = [];
    const front = rng.uniform(0.5, 3.0), back = rng.uniform(0.5, 3.0);
    for (const [x, sgn] of [[front, 1], [-back, -1]]) {
      const soft = rng.chance(0.25);
      obstacles.push({ cx: x + sgn * 0.05, cy: rng.uniform(-0.2, 0.2), hx: 0.05, hy: rng.uniform(0.3, 1.5),
        ang: rng.uniform(-0.35, 0.35), hz: soft ? 0.25 : 1, k: soft ? rng.uniform(250, 800) : rng.uniform(1500, 6000),
        c: soft ? 8 : 15, mu: rng.uniform(0.2, 0.6), kind: soft ? 'cushion' : 'wall' });
    }
    if (rng.chance(0.3)) { // a toy block somewhere on the path
      const x = rng.uniform(-back + 0.3, front - 0.3);
      if (Math.abs(x) > 0.2) obstacles.push({ cx: x, cy: rng.uniform(-0.05, 0.05), hx: 0.03, hy: 0.03, ang: rng.uniform(0, 1.5), hz: 0.06, k: rng.uniform(1500, 4000), c: 12, mu: 0.4, kind: 'block' });
    }
    if (rng.chance(0.4)) { // rug / carpet zone
      const f = N.FLOORS[rng.pick(['carpet', 'rug'])];
      const x0 = rng.uniform(-back, front), w = rng.uniform(0.3, 1.5);
      patches.push({ cx: x0 + w / 2, cy: 0, hx: w / 2, hy: 1, ang: 0, mu: f.mu * rng.uniform(0.8, 1.2), crr: f.crr * rng.uniform(0.7, 1.5), kind: 'rug' });
    }
    if (rng.chance(0.3)) { // door threshold / rug edge: a short strip of very high rolling resistance
      const x0 = rng.uniform(-back + 0.2, front - 0.2);
      patches.unshift({ cx: x0, cy: 0, hx: rng.uniform(0.005, 0.015), hy: 1, ang: 0, mu: P.mu, crr: rng.uniform(0.15, 0.4), kind: 'threshold' });
    }
    return { obstacles, patches };
  }

  function randomActions(rng, duration) {
    const acts = [];
    let t = rng.uniform(0.3, 1.5);
    const W = [['push', 0.36], ['nudge', 0.14], ['lift', 0.17], ['hold', 0.10], ['wait', 0.23]];
    const tot = W.reduce((a, w) => a + w[1], 0);
    while (t < duration - 1) {
      let u = rng.uniform(0, tot), type = 'wait';
      for (const [n, w] of W) { if (u < w) { type = n; break; } u -= w; }
      let a;
      const dir = rng.chance(0.65) ? 1 : -1;
      if (type === 'push') a = { type, dir, speed: rng.uniform(0.08, 0.5), dur: rng.uniform(0.2, 0.9), press: rng.uniform(0, 2.5), k: rng.uniform(150, 400) };
      else if (type === 'nudge') a = rng.chance(0.6)
        ? { type, dir, F: rng.uniform(0.4, 2.0), dur: rng.uniform(0.03, 0.07) }
        : { type, dir, speed: rng.uniform(0.01, 0.03), dur: rng.uniform(0.3, 1.0), slow: true, press: rng.uniform(0, 2) };
      else if (type === 'lift') a = { type, h: rng.uniform(0.05, 0.25), hold: rng.uniform(0.3, 2.5), along: rng.chance(0.35) };
      else if (type === 'hold') a = { type, dur: rng.uniform(0.3, 2.0), press: rng.uniform(0, 3) };
      else a = { type: 'wait', dur: rng.uniform(0.5, 3) };
      a.t0 = t;
      acts.push(a);
      const len = a.type === 'lift' ? 0.25 + a.hold + 0.5 : a.dur;
      t += len + rng.uniform(0.6, 4.5);
    }
    return acts;
  }

  function random(rng, P) {
    const duration = rng.uniform(20, 40);
    return { world: randomWorld(rng, P), actions: randomActions(rng, duration), duration };
  }

  // Forced-drive training episode (training data only, never scored). A firm push starts it, then the controller
  // keeps driving no matter what (forcedController) while the teacher labels every period as usual. At 2.3-3.5 s it is
  // lifted (stays lifted to the end), pushed along faster than it drives, or left alone. DAgger alone almost never
  // shows the student a lift while the motor still runs (the teacher stops within 30 ms) or a push-along while it
  // drives, yet these two look alike (faster, less current) and only the dither response tells them apart.
  function forced(rng, P) {
    const dir = rng.chance(0.65) ? 1 : -1, tE = rng.uniform(2.3, 3.5), u = rng.uniform(0, 1);
    const duration = tE + rng.uniform(1.5, 2.5);
    const actions = [{ type: 'push', dir, speed: rng.uniform(0.25, 0.4), dur: 0.5, press: rng.uniform(0.5, 1.5), t0: 0.4 }];
    if (u < 0.45) actions.push({ type: 'lift', h: rng.uniform(0.05, 0.25), hold: duration, along: rng.chance(0.35), t0: tE });
    else if (u < 0.75) actions.push({ type: 'push', dir, speed: rng.uniform(0.3, 0.55), dur: rng.uniform(0.6, 1.8), press: rng.uniform(0, 1.5), k: rng.uniform(150, 400), t0: tE });
    const world = { obstacles: [], patches: [] };
    if (rng.chance(0.4)) {
      const f = N.FLOORS[rng.pick(['carpet', 'rug'])], w = rng.uniform(0.3, 1.0), x0 = dir * rng.uniform(0.1, 0.8);
      world.patches.push({ cx: x0 + dir * w / 2, cy: 0, hx: w / 2, hy: 1, ang: 0, mu: f.mu * rng.uniform(0.8, 1.2), crr: f.crr * rng.uniform(0.7, 1.5), kind: 'rug' });
    }
    return { world, actions, duration, dir, tStart: 0.75 };
  }
  // The controller for forced(): stopped until the push has had time to register, then drives in `dir` regardless.
  const forcedController = (sc) => ({ reset() {}, act(x, xq, truth, t) { return t >= sc.tStart ? sc.dir : 0; } });

  // ---- action player ----
  function driver(script) {
    let idx = 0, cur = null, st = null;
    return function (loop, t) {
      const pl = loop.plant;
      const dt = loop.period;
      if (!cur && idx < script.actions.length && t >= script.actions[idx].t0) {
        cur = script.actions[idx++]; st = { t0: t, x0: pl.x, y0: pl.y, z0: pl.z, th: pl.th, vx: pl.vx, vy: pl.vy };
      }
      if (!cur) { loop.action = null; return; }
      const a = cur, e = t - st.t0;
      const hx = Math.cos(st.th), hy = Math.sin(st.th);
      let done = false;
      if (a.type === 'push' || (a.type === 'nudge' && a.slow)) {
        const ramp = Math.min(1, e / 0.1);
        const v = a.dir * a.speed;
        if (pl.hand.mode !== 'spring') pl.hand = { mode: 'spring', k: a.k || 300, c: 8, fmax: 6, fz: -(a.press || 0) };
        // the hand's travel: accelerate over 0.1 s, then constant speed
        const s = v * (e < 0.1 ? 0.5 * e * e / 0.1 : e - 0.05);
        pl.hand.tx = st.x0 + hx * s; pl.hand.ty = st.y0 + hy * s;
        pl.hand.tvx = hx * v * ramp; pl.hand.tvy = hy * v * ramp;
        done = e >= a.dur;
      } else if (a.type === 'nudge') {
        pl.hand = { mode: 'force', fx: hx * a.dir * a.F, fy: hy * a.dir * a.F, fz: 0 };
        done = e >= a.dur;
      } else if (a.type === 'hold') {
        if (pl.hand.mode !== 'spring') pl.hand = { mode: 'spring', tx: pl.x, ty: pl.y, k: 400, c: 12, fmax: 6, fz: -(a.press || 0) };
        done = e >= a.dur;
      } else if (a.type === 'lift') {
        const up = 0.25, down = 0.3;
        if (pl.hand.mode !== 'spring') pl.hand = { mode: 'spring', tx: pl.x, ty: pl.y, tz: pl.z, k: 200, c: 8, fmax: 6, kz: 250, cz: 12, fmaxz: 8 };
        if (a.along && e < 0.4) { pl.hand.tx = st.x0 + st.vx * e; pl.hand.ty = st.y0 + st.vy * e; pl.hand.tvx = st.vx; pl.hand.tvy = st.vy; }
        else { pl.hand.tvx = 0; pl.hand.tvy = 0; }
        const tHold = up + a.hold;
        let z = st.z0 + a.h, vz = 0;
        if (e < up) { z = st.z0 + a.h * e / up; vz = a.h / up; }
        else if (e > tHold) { const u = (e - tHold) / down; z = st.z0 + a.h * Math.max(0, 1 - u); vz = u < 1 ? -a.h / down : 0; }
        pl.hand.tz = z; pl.hand.tvz = vz;
        done = e >= tHold + down + 0.15;
      } else {
        done = e >= (a.dur || 0);
      }
      if (done) { pl.hand = { mode: 'none' }; cur = null; }
      loop.action = cur ? cur.type : null;          // what the child is doing now (for the training view)
      loop.actionDir = cur ? cur.dir || 0 : 0;
      void dt;
    };
  }

  // ---- fixed test suite ----
  // Each scenario: name, floor, seed (for parameters + noise), world, actions, duration, expect:
  //   expect.start: dir the toy must start in (after the first push) | 0 = must not start at all
  //   expect.stop: cause of the stop the teacher must see ('crash' | 'lift' | 'hold' | null)
  //   expect.noFalseStop: the scenario contains floor changes that must not stop the toy
  function suite() {
    const S = [];
    const wallAt = (x, k = 4000) => ({ cx: x + Math.sign(x) * 0.05, cy: 0, hx: 0.05, hy: 1, ang: 0, hz: 1, k, c: 15, mu: 0.4, kind: 'wall' });
    let seed = 500;
    for (const floor of ['tiles', 'wood', 'carpet']) {
      S.push({ name: `push forward, drive into a wall (${floor})`, floor, seed: seed++, duration: 9,
        world: { obstacles: [wallAt(0.9)], patches: [] },
        actions: [{ type: 'push', dir: 1, speed: 0.3, dur: 0.5, press: 1, t0: 1.0 }], expect: { start: 1, stop: 'crash' } });
      S.push({ name: `push backward, drive into a wall (${floor})`, floor, seed: seed++, duration: 9,
        world: { obstacles: [wallAt(-1.0)], patches: [] },
        actions: [{ type: 'push', dir: -1, speed: 0.25, dur: 0.5, press: 1, t0: 1.0 }], expect: { start: -1, stop: 'crash' } });
      S.push({ name: `lifted while driving (${floor})`, floor, seed: seed++, duration: 8,
        world: { obstacles: [], patches: [] },
        actions: [{ type: 'push', dir: 1, speed: 0.3, dur: 0.5, press: 1, t0: 1.0 }, { type: 'lift', h: 0.15, hold: 1.5, along: false, t0: 3.5 }],
        expect: { start: 1, stop: 'lift', stayStopped: true } });
      S.push({ name: `lifted while driving, hand moves along (${floor})`, floor, seed: seed++, duration: 8,
        world: { obstacles: [], patches: [] },
        actions: [{ type: 'push', dir: -1, speed: 0.3, dur: 0.5, press: 1, t0: 1.0 }, { type: 'lift', h: 0.12, hold: 1.5, along: true, t0: 3.5 }],
        expect: { start: -1, stop: 'lift', stayStopped: true } });
      S.push({ name: `held by a hand while driving (${floor})`, floor, seed: seed++, duration: 8,
        world: { obstacles: [], patches: [] },
        actions: [{ type: 'push', dir: 1, speed: 0.3, dur: 0.5, press: 1, t0: 1.0 }, { type: 'hold', dur: 1.5, press: 1, t0: 3.5 }],
        expect: { start: 1, stop: 'hold', stayStopped: true } });
    }
    S.push({ name: 'slow push (0.1 m/s) starts it', floor: 'wood', seed: seed++, duration: 5, world: { obstacles: [], patches: [] },
      actions: [{ type: 'push', dir: 1, speed: 0.1, dur: 0.8, press: 1, t0: 1.0 }], expect: { start: 1 } });
    S.push({ name: 'fast shove (0.5 m/s, 0.25 s) starts it', floor: 'tiles', seed: seed++, duration: 5, world: { obstacles: [], patches: [] },
      actions: [{ type: 'push', dir: -1, speed: 0.5, dur: 0.25, press: 0, t0: 1.0 }], expect: { start: -1 } });
    S.push({ name: 'short knock (1 N, 50 ms) does not start it', floor: 'wood', seed: seed++, duration: 4, world: { obstacles: [], patches: [] },
      actions: [{ type: 'nudge', dir: 1, F: 1, dur: 0.05, t0: 1.0 }], expect: { start: 0 } });
    S.push({ name: 'creeping push (2 cm/s) does not start it', floor: 'wood', seed: seed++, duration: 4, world: { obstacles: [], patches: [] },
      actions: [{ type: 'nudge', dir: -1, speed: 0.02, dur: 1.0, slow: true, press: 1, t0: 1.0 }], expect: { start: 0 } });
    S.push({ name: 'picked up and put down while stopped does not start it', floor: 'tiles', seed: seed++, duration: 6, world: { obstacles: [], patches: [] },
      actions: [{ type: 'lift', h: 0.2, hold: 1.0, along: false, t0: 1.0 }], expect: { start: 0 } });
    S.push({ name: 'drives across a rug and a threshold without stopping', floor: 'tiles', seed: seed++, duration: 8,
      world: { obstacles: [], patches: [{ cx: 0.5, cy: 0, hx: 0.01, hy: 1, ang: 0, mu: 0.45, crr: 0.3, kind: 'threshold' },
        { cx: 0.9, cy: 0, hx: 0.3, hy: 1, ang: 0, mu: 0.85, crr: 0.09, kind: 'rug' }] },
      actions: [{ type: 'push', dir: 1, speed: 0.3, dur: 0.5, press: 1, t0: 1.0 }], expect: { start: 1, stop: null, noFalseStop: true } });
    S.push({ name: 'soft cushion stops it', floor: 'wood', seed: seed++, duration: 8,
      world: { obstacles: [{ cx: 1.0, cy: 0, hx: 0.08, hy: 0.5, ang: 0.2, hz: 0.25, k: 300, c: 8, mu: 0.5, kind: 'cushion' }], patches: [] },
      actions: [{ type: 'push', dir: 1, speed: 0.3, dur: 0.5, press: 1, t0: 1.0 }], expect: { start: 1, stop: 'crash' } });
    S.push({ name: 'restarts after a crash when pushed again', floor: 'wood', seed: seed++, duration: 9,
      world: { obstacles: [wallAt(0.8)], patches: [] },
      actions: [{ type: 'push', dir: 1, speed: 0.3, dur: 0.5, press: 1, t0: 1.0 }, { type: 'push', dir: -1, speed: 0.3, dur: 0.5, press: 1, t0: 5.0 }],
      expect: { start: 1, stop: 'crash', restart: -1 } });
    S.push({ name: 'half-empty batteries (2.2 V): push, drive, wall', floor: 'wood', seed: seed++, duration: 10, vocCell: 1.12,
      world: { obstacles: [wallAt(0.6)], patches: [] },
      actions: [{ type: 'push', dir: 1, speed: 0.25, dur: 0.6, press: 1, t0: 1.0 }], expect: { start: 1, stop: 'crash' } });
    // Rug edges (added 2026-10-08, found in the viewer's demo room). Leaving a rug the load drops at once: the loco
    // speeds up and the current falls, which looks like a pick-up. Rug = N.FLOORS.rug, as in the demo room.
    const rug = (x0, x1, hy = 0.45) => ({ cx: (x0 + x1) / 2, cy: 0, hx: (x1 - x0) / 2, hy, ang: 0, mu: N.FLOORS.rug.mu, crr: N.FLOORS.rug.crr, kind: 'rug' });
    S.push({ name: 'demo room: drives over the rug onto the wood without stopping', floor: 'wood', seed: seed++, duration: 13,
      world: { obstacles: [], patches: [rug(0.3, 1.6)] },
      actions: [{ type: 'push', dir: 1, speed: 0.3, dur: 0.5, press: 1, t0: 1.0 }], expect: { start: 1, stop: null, noFalseStop: true } });
    S.push({ name: 'drives off a rug onto tiles without stopping', floor: 'tiles', seed: seed++, duration: 9,
      world: { obstacles: [], patches: [rug(-0.5, 0.4)] },
      actions: [{ type: 'push', dir: 1, speed: 0.3, dur: 0.5, press: 1, t0: 1.0 }], expect: { start: 1, stop: null, noFalseStop: true } });
    S.push({ name: 'backward over a rug onto the wood without stopping', floor: 'wood', seed: seed++, duration: 15,   // a weak unit: 6 cm/s on the rug
      world: { obstacles: [], patches: [rug(-0.9, -0.3)] },
      actions: [{ type: 'push', dir: -1, speed: 0.3, dur: 0.5, press: 1, t0: 1.0 }], expect: { start: -1, stop: null, noFalseStop: true } });
    return S;
  }

  // Build a ready-to-run Loop for a script (training or suite). `ctrl` is the controller to evaluate.
  function build(script, P, rng, ctrl, supCfg) {
    const plant = new N.Plant(P, script.world);
    const sensors = new N.Sensors(P, rng);
    const sup = new N.Supervisor(supCfg || {});
    return new N.Loop(plant, sensors, sup, ctrl, { driver: driver(script) });
  }
  function suiteParams(sc) {
    const rng = N.rng(sc.seed);
    const P = N.params.randomize(rng, { floor: sc.floor, soc: rng.uniform(0.5, 1) });
    if (sc.vocCell) P.vocCell = sc.vocCell;
    return { P, rng };
  }

  N.scenarios = { random, forced, forcedController, suite, driver, build, suiteParams, randomWorld, randomActions, FLOORS };
})(typeof module !== 'undefined' ? (module.exports = require('./ns.js')) : (globalThis.NUDGY = globalThis.NUDGY || {}));
