// The props: the four things a hand does at a real feeder (look/props3d.js models): the seed bag (refill), the brush (clean the tray), the cloth (wipe the camera
// window) and the baffle (on the pole against squirrels). Everything else the world can do (a hawk, a cat, a squirrel, rain, snow, the 12 V lead) is a console button.
// Each prop has its place on the props table (the Document's `table`), with its name and how to use it under it. A pinch at its grip picks it up, the hand carries it,
// and letting go puts it back on the table, except the baffle let go at the pole, which stays on it (the simulator's own baffle is drawn there then).
// Plain (no THREE, no DOM), tested in props.test.js. Common frame, metres, z up.
//   Document: `prop` { id, x, y, z, yaw } (one thing per prop; a hand that holds it sends it 10 times a second).
//   rules: stepRules(st, ctx) -> [{ kind, arg }]: the acts the gestures of this frame make. Each page runs it for ITS OWN hands only, so an act is made once.
// shortcut: no physics (a prop is carried upright and is put back on its spot when let go), no pour, no seed stream, no dirt maps; when props must fall and tip, a host-held
// body per prop as apps/jenga has.
(function (K) {
  const F = typeof module !== 'undefined' ? require('./flight.js') : K;
  const IDS = ['seedbag', 'brush', 'cloth', 'baffle'];
  const MODEL = { seedbag: 'seedBag', brush: 'brush', cloth: 'cloth', baffle: 'baffle' };
  // in the model's own frame (x, y up, z): where a pinch takes it (the bag's rolled top, the brush's handle, the cloth's middle, the baffle's collar or its rim), and the part that does the work
  const GRIPS = { seedbag: [[0, 0.3, 0], [0, 0.2, 0]], brush: [[0, 0.05, 0]], cloth: [[0, 0.005, 0]], baffle: [[0, 0.18, 0], [0.21, 0.01, 0], [-0.21, 0.01, 0], [0, 0.01, 0.21], [0, 0.01, -0.21]] };
  const WORK = { seedbag: [0, 0.3, 0], brush: [0, 0, 0], cloth: [0, 0, 0], baffle: [0, 0.09, 0] };
  const REACH = 0.09;                                       // a pinch this close to a grip takes the prop
  // the props table: its top, and the spots on it (x along it, in its own frame); the labels hang on its front edge
  const TABLE = { h: 0.76, w: 0.92, d: 0.4, spots: { seedbag: -0.33, brush: -0.11, cloth: 0.11, baffle: 0.33 } };
  const LABEL = {
    seedbag: ['Seed bag', 'Refill the feeder: hold the bag\'s mouth over its roof for a second.'],
    brush: ['Brush', 'Clean the tray: scrub across it.'],
    cloth: ['Cloth', 'Wipe the camera window: rub over the glass.'],
    baffle: ['Baffle', 'Stops squirrels: put it on the pole. Take it off to let them up.'],
  };
  const d3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const d2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

  // a point of a prop (model frame) in the common frame, for the prop's pose { x, y, z, yaw } (a model is turned by yaw + pi/2 as a THREE group: makeF's frame)
  // a point of a prop (off: its own frame, X sideways, Y up, Z its front) in the common frame; held turned (p.q, THREE frame of the common group), the quaternion turns it
  function at(p, off, out = [0, 0, 0]) {
    if (!p.q) { F.makeF({ x: p.x, y: p.y, yaw: p.yaw }).toCommon(off, out); out[2] += p.z; return out; }
    const [qx, qy, qz, qw] = p.q, [vx, vy, vz] = off;                                       // v' = q v q*
    const tx = 2 * (qy * vz - qz * vy), ty = 2 * (qz * vx - qx * vz), tz = 2 * (qx * vy - qy * vx);
    const rx = vx + qw * tx + qy * tz - qz * ty, ry = vy + qw * ty + qz * tx - qx * tz, rz = vz + qw * tz + qx * ty - qy * tx;
    out[0] = p.x + rx; out[1] = p.y - rz; out[2] = p.z + ry; return out;                    // (THREE x, y up, z -> common x, -z, y)
  }
  // where each prop stands on the table
  function homes(table) {
    const out = {};
    if (!table) return out;
    const f = F.makeF(table);
    for (const id of IDS) { const p = f.toCommon([TABLE.spots[id], TABLE.h, 0]); out[id] = { x: p[0], y: p[1], z: p[2], yaw: table.yaw }; }
    return out;
  }
  // which prop a pinch at `mid` takes, or null; props: { id: pose }; taken: ids already in a hand
  function pick(mid, props, taken) {
    let best = null, bd = REACH;
    for (const id of IDS) {
      if (!props[id] || taken.has(id)) continue;
      for (const g of GRIPS[id]) { const d = d3(mid, at(props[id], g)); if (d < bd) { bd = d; best = id; } }
    }
    return best;
  }

  const makeState = () => ({ dwell: {}, path: {}, cool: {}, held: {} });
  // ctx: { now (s), dt, props: { id: pose }, held: { id: bool }, vel: { id: m/s }, land: { hopper, tray, lens, pole (its foot), feeder, branch: [x, y, z] } (common frame),
  //        flags: { baffle }, hands: [{ pos, speed }], head: [x, y, z] | null }
  function stepRules(st, c) {
    const acts = [], L = c.land;
    const fire = (id, kind, arg, cool) => { if ((st.cool[id] || 0) > c.now) return; st.cool[id] = c.now + cool; acts.push({ kind, arg }); };
    const dwell = (id, on, need) => { st.dwell[id] = on ? (st.dwell[id] || 0) + c.dt : 0; if (st.dwell[id] >= need) { st.dwell[id] = 0; return true; } return false; };
    for (const id of IDS) {
      const p = c.props[id]; if (!p) continue;
      const held = !!c.held[id], was = !!st.held[id], v = c.vel[id] || 0, w = at(p, WORK[id]);
      const released = was && !held, picked = held && !was;
      st.held[id] = held;
      st.path[id] = held ? (st.path[id] || 0) + v * c.dt : 0;
      switch (id) {
        case 'seedbag': if (dwell(id, held && d3(w, L.hopper) < 0.25, 1)) fire(id, 'refill', undefined, 5); break;
        case 'brush': if (held && d3(w, L.tray) < 0.15 && st.path[id] > 0.5) { st.path[id] = 0; fire(id, 'clean', undefined, 8); } break;
        case 'cloth': if (held && d3(w, L.lens) < 0.12 && st.path[id] > 0.3) { st.path[id] = 0; fire(id, 'wipe', undefined, 8); } break;
        case 'baffle':
          if (released && onPole(w, L) && !c.flags.baffle) acts.push({ kind: 'baffle', arg: true });
          if (picked && c.flags.baffle) acts.push({ kind: 'baffle', arg: false });
          break;
      }
    }
    // a hand near the feeder or the branch, or a head near the feeder, scares the birds off (the simulator's shoo), as a real hand does
    for (const h of c.hands) if (d3(h.pos, L.feeder) < 0.45 || (L.branch && d3(h.pos, L.branch) < 0.35)) { fire('shoo', 'shoo', undefined, 2); break; }
    if (c.head && d3(c.head, L.feeder) < 0.6) fire('shoo', 'shoo', undefined, 2);
    return acts;
  }
  // the baffle's middle let go round the pole, below the feeder
  const onPole = (w, L) => d2(w, L.pole) < 0.25 && w[2] > 0.3 && w[2] < L.feeder[2];
  // where a let-go prop goes: the baffle at the pole onto the simulator's baffle (bafflePose: its pose there), anything else back to its spot
  const restFor = (id, p, L, home, bafflePose) => (id === 'baffle' && onPole(at(p, WORK.baffle), L) ? bafflePose : home);

  Object.assign(K, { IDS, MODEL, GRIPS, WORK, REACH, TABLE, LABEL, homes, pick, at, makeState, stepRules, restFor, onPole });
})(typeof module !== 'undefined' ? module.exports : (globalThis.LK = globalThis.LK || {}));
