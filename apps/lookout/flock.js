// The core's birds, hawk, squirrel and cat as the flock packet's birds (net.js), in the COMMON frame: the host's half of DESIGN.md 8.4. Plain JS:
// the host (host.js) calls `sample` after every step of the world and sends what `blend`s between the last two samples. No THREE, no DOM.
(function (K) {
  const need = (n) => (typeof module !== 'undefined' ? require(`./${n}.js`) : K);
  const N = need('net'), Fl = need('flight');
  const ST = N.STATE;
  const ID = { hawk: 65000, squirrel: 65001, cat: 65002 };
  const LAND_S = 0.3;            // the last part of a flight in to a perch: wings spread, body pitched back (the page draws it from state 'land')
  const SETTLE_S = 0.3;          // and the time the bird settles after it arrived

  // what a core bird is doing, in the packet's words
  function stateOf(b, t) {
    if (b.state === 'fly') {
      if (b.fleeing) return ST.flee;
      const p = b.path;
      return p && p.then === 'land' && p.T - p.t < LAND_S ? ST.land : ST.fly;
    }
    if (b.state === 'wait') return ST.wait;
    if (b.state === 'feed') return t - b.landT < SETTLE_S ? ST.land : b.activity === 'peck' ? ST.peck : ST.perch;
    return ST.away;
  }

  // F: flight.makeF; avoid: a flight.Avoider (or null); boxes, heads: what to keep birds out of (common frame). Fresh objects (the host's, not a draw loop's).
  function sample(L, nat, t, F, avoid, boxes, heads) {
    const spIndex = sample.spIndex || (sample.spIndex = new Map(L.SPECIES.map((s, i) => [s.id, i])));
    const out = [], p = [0, 0, 0];
    for (const b of nat.birds) {
      if (b.state === 'away') continue;
      F.toCommon(b.pos, p);
      const st = stateOf(b, t), flying = b.state === 'fly';
      if (flying && avoid) {
        const left = b.path ? b.path.T - b.path.t : 1;
        avoid.bend(b.id, p, boxes, heads, Math.max(0, Math.min(1, left / 0.5)));
      } else if (avoid) avoid.free(b.id);
      const seated = b.state === 'feed' || (flying && b.path && b.path.then === 'land');
      out.push({ id: b.id, sp: spIndex.get(b.sp.id), state: st, male: !!b.male, onHand: false, x: p[0], y: p[1], z: p[2], yaw: F.heading(b.yaw), pitch: b.pitch || 0,
        phase: flying && b.wing >= 0 ? b.wing : 0, perch: seated && Number.isInteger(b.slot) ? b.slot : -1, hand: -1 });
    }
    const animal = (a, id, sp, state) => { if (!a) return; F.toCommon(a.pos, p); out.push({ id, sp, state, male: false, onHand: false, x: p[0], y: p[1], z: p[2], yaw: F.heading(a.yaw || 0), pitch: 0, phase: 0, perch: -1, hand: -1 }); };
    animal(nat.hawk, ID.hawk, N.SP.hawk, ST.fly);
    animal(nat.squirrel, ID.squirrel, N.SP.squirrel, nat.squirrel && nat.squirrel.state === 'eating' ? ST.peck : ST.perch);
    animal(nat.cat, ID.cat, N.SP.cat, ST.perch);
    if (avoid) avoid.sweep();
    return out;
  }
  // whether anything in a sample is moving (so that the host sends 20 times a second) rather than sitting still (2 times)
  function moving(birds) { return birds.some((b) => b.state === ST.fly || b.state === ST.flee || b.state === ST.land || b.sp === N.SP.hawk || b.sp === N.SP.squirrel); }

  Object.assign(K, { sample, stateOf, moving, ID });
})(typeof module !== 'undefined' ? module.exports : (globalThis.LK = globalThis.LK || {}));
