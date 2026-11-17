// The props (DESIGN.md 4.1-4.2), smallest version: ten models from look/props3d.js that a hand can pick up (a pinch) and put down; what is done with one fires the simulator's own act
// (refill, hawk, clean, wipe, baffle, cat, squirrel, rain, snow, unplug, shoo). Plain (no THREE, no DOM), tested in props.test.js. Common frame, metres, z up.
//   Document: `prop` { id, x, y, z, yaw } (one thing per prop; a hand that holds it sends it 10 times a second).
//   rules: stepRules(st, ctx) -> [{ kind, arg }]: the acts the gestures of this frame make. Each page runs it for ITS OWN hands only, so an act is made once.
// shortcut: no Jolt body on the host, no gravity (a prop stays where it is put, at hand height), no tilt or pour (a bag HELD over the hopper for 1 s is a refill, a can held over the feeder
// is rain), no seed stream, no pendulum, no dirt maps; when props must fall, rest on a table and be tipped: a host-held body per prop as apps/jenga has.
(function (K) {
  const IDS = ['seedbag', 'hawkrod', 'brush', 'cloth', 'baffle', 'catbowl', 'jar', 'can', 'globe', 'strip'];
  const MODEL = { seedbag: 'seedBag', hawkrod: 'hawkRod', brush: 'brush', cloth: 'cloth', baffle: 'baffle', catbowl: 'catBowl', jar: 'peanutJar', can: 'wateringCan', globe: 'snowGlobe', strip: 'powerStrip' };
  const REACH = 0.12;                                       // a pinch within this of a prop's origin picks it up
  const d3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const d2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

  // where each prop starts: on an arc in front of the feeder, house frame -> common through F (flight.js makeF)
  function homes(F) {
    const out = {};
    IDS.forEach((id, i) => { const a = (-80 + i * 17.8) * Math.PI / 180, p = F.toCommon([1.9 * Math.sin(a), 0.9, 1.9 * Math.cos(a)]); out[id] = { x: p[0], y: p[1], z: p[2], yaw: F.pose.yaw }; });
    return out;
  }

  const makeState = () => ({ p: {}, dwell: {}, path: {}, cool: {}, held: {}, last: {} });
  // ctx: { now (s), dt, props: { id: [x, y, z] }, held: { id: bool }, vel: { id: m/s }, land: { hopper, tray, lens, pole (base), feeder: [x, y, z] } (common frame), flags: { baffle, unplug },
  //        hands: [{ pos, speed }], head: [x, y, z] | null }
  function stepRules(st, c) {
    const acts = [], L = c.land;
    const fire = (id, kind, arg, cool) => { if ((st.cool[id] || 0) > c.now) return; st.cool[id] = c.now + cool; acts.push({ kind, arg }); };
    const dwell = (id, on, need) => { st.dwell[id] = on ? (st.dwell[id] || 0) + c.dt : 0; if (st.dwell[id] >= need) { st.dwell[id] = 0; return true; } return false; };
    for (const id of IDS) {
      const p = c.props[id], held = !!c.held[id], was = !!st.held[id], v = c.vel[id] || 0;
      if (!p) continue;
      const released = was && !held, picked = held && !was;
      st.held[id] = held;
      st.path[id] = held ? (st.path[id] || 0) + v * c.dt : 0;
      switch (id) {
        case 'seedbag': if (dwell(id, held && d3(p, L.hopper) < 0.3, 1)) fire(id, 'refill', undefined, 5); break;
        case 'hawkrod': if (held && v > 1.5 && d2(p, L.feeder) < 1.5) fire(id, 'hawk', undefined, 8); break;
        case 'brush': if (held && d3(p, L.tray) < 0.2 && st.path[id] > 0.6) { st.path[id] = 0; fire(id, 'clean', undefined, 8); } break;
        case 'cloth': if (held && d3(p, L.lens) < 0.15 && st.path[id] > 0.3) { st.path[id] = 0; fire(id, 'wipe', undefined, 8); } break;
        case 'baffle':
          if (released && d2(p, L.pole) < 0.25 && !c.flags.baffle) acts.push({ kind: 'baffle', arg: true });
          if (picked && c.flags.baffle) acts.push({ kind: 'baffle', arg: false });
          break;
        case 'catbowl': if (released && d2(p, L.feeder) < 2.5) fire(id, 'cat', undefined, 20); break;
        case 'jar': if (released && d2(p, L.pole) < 0.6 && p[2] > 0.8) fire(id, 'squirrel', undefined, 20); break;
        case 'can': if (dwell(id, held && d2(p, L.feeder) < 0.5 && p[2] > L.hopper[2] - 0.1, 1.5)) fire(id, 'rain', undefined, 30); break;
        case 'globe': if (dwell(id, held && v > 1.5, 1)) fire(id, 'snow', undefined, 30); break;
        case 'strip':
          if (held && d3(p, st.home && st.home.strip ? st.home.strip : p) > 0.35 && !c.flags.unplug) acts.push({ kind: 'unplug', arg: true });
          if (released && d3(p, st.home && st.home.strip ? st.home.strip : p) < 0.12 && c.flags.unplug) acts.push({ kind: 'unplug', arg: false });
          break;
      }
    }
    // a fast hand within 1 m of the feeder, or a head within 0.6 m of it, scares the birds (the simulator's shoo)
    for (const h of c.hands) if (h.speed > 2 && d3(h.pos, L.feeder) < 1) { fire('shoo', 'shoo', undefined, 3); break; }
    if (c.head && d3(c.head, L.feeder) < 0.6) fire('shoo', 'shoo', undefined, 3);
    return acts;
  }
  Object.assign(K, { IDS, MODEL, REACH, homes, makeState, stepRules });
})(typeof module !== 'undefined' ? module.exports : (globalThis.LK = globalThis.LK || {}));
