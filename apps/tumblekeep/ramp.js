// The ramp (STYLE.md): a slab of the road with a sleeping giant's fist under it: a kicker. A boulder that rolls up it gets a kick, ahead and up, on top of how it came; then only the physics moves it. One that came straight, in the middle and at a fair speed
// hops a little ahead and comes down hard on the same road; one that came crooked, near the edge or far too fast goes over the wall and falls wherever that is. A side buys it and sets it across a straight piece of either road (rules.js placeBlock), where it
// stays until five thrown loose blocks have broken it (each one shows: models/ramp.glb slab_1 to slab_4). The host does all of it; everybody sees the slab where the host has it (net.js KIND.punch: its angle in p[0]).
// Frame of all shapes here: the road's own at the ramp's place: x along it, y to the left, z up from the floor; metres. No THREE, no DOM.
//   slabAt(at, a) -> { p, q, size }: the slab at angle a, as a box;  fistAt(at): the knuckles before its edge, as a still box;  at: { p (on the road), q }
//   kicked([x, y, z], y) -> how a boulder that came with that speed, y m beside the middle, leaves the ramp (m/s)
//   throws(c, k, there, solids) -> does a straight hop from a ramp at `there` (K.locate) on lane k land on the road again, at every fair speed, and touch none of the boxes `solids`
//   new Ramps(referee): steps(dt): once a tick, before the physics; after(dt): right after it.  A kicked boulder has `air` until it touches something: nobody steers it and nothing else of the game moves it or minds it (referee.js rolling)
(function (T) {
  const node = typeof module !== 'undefined', K = node ? require('./course.js') : T, Q = (node ? require('../../engine/client/index.js') : globalThis.MUMR).physics.quat;
  // the slab: LEN long, hinged at FOOT, THICK; REST, UP: how steep it lies and how far it is shoved up (rad), at RISE rad/s, till HOLD s have gone, and sinks back at FALL rad/s; FROM: a boulder is kicked as soon as it is so far up the slab (share), a slower one where it stops.  FIST: the knuckles, from, to, how high
  // the kick: KEEP of the speed it came with along the road, AHEAD and KICK (up) m/s of the fist's own, and across the road all it had and up to TIP m/s more: the fist is under the middle, so beside it the slab tips.  SPIN: it flips the boulder backwards, so that it bites where it comes down and goes on no faster than it came (m/s at its skin).  AIR: how hard it is pulled down then (referee.js BLAST.AIR: as a hard-flicked one)
  // FREE: so long (s) the rising slab may still touch it.  FAIR: at these shares of a whole road's speed a straight one has to land on the road, or a ramp may not lie there.  HURT: what coming down costs a whole boulder
  // HITS: so many thrown loose blocks break it; one counts when it is faster than THROWN m/s, once in AGAIN s
  const RAMP = { LEN: 0.064, FOOT: -0.05, WIDE: 0.076, THICK: 0.005, REST: 0.335, UP: 0.6, FROM: 0.3, RISE: 4, HOLD: 0.1, FALL: 1.6, FIST: [0.016, 0.049, 0.0165], KEEP: 0.4, AHEAD: 0.23, KICK: 0.47, TIP: 0.2, SPIN: 0.65, AIR: 0.3, FREE: 0.1, FAIR: [0.3, 0.5, 0.7], HURT: 20, HITS: 5, THROWN: 0.8, AGAIN: 0.4 };
  const put = (at, l) => Q.rotate(at.q, l).map((v, i) => v + at.p[i]), REACH = 0.35;
  function slabAt(at, a) { const c = Math.cos(a), s = Math.sin(a), x = RAMP.LEN / 2, z = -RAMP.THICK / 2; return { p: put(at, [RAMP.FOOT + x * c - z * s, 0, x * s + z * c]), q: Q.normalize(K.mul(at.q, Q.fromAxisAngle([0, 1, 0], -a))), size: [RAMP.LEN, RAMP.WIDE, RAMP.THICK] }; }
  function fistAt(at) { const [a, b, h] = RAMP.FIST; return { kind: 'fist', size: [b - a, RAMP.WIDE - 0.004, h], p: put(at, [(a + b) / 2, 0, h / 2]), q: at.q }; }

  const kicked = ([x, y, z], off) => { const a = RAMP.KEEP * (x * Math.cos(RAMP.REST) + z * Math.sin(RAMP.REST)); return [a * Math.cos(RAMP.REST) + RAMP.AHEAD, y + (RAMP.TIP * off) / (K.C.LANE_W / 2 - 0.015), a * Math.sin(RAMP.REST) + RAMP.KICK]; };
  // (START: where a whole boulder leaves the ramp; a heavy one's fair speed, whatever the weight is now: a ramp that lies there stays)
  const START = [RAMP.FOOT + 0.4 * RAMP.LEN * Math.cos(RAMP.REST), 0, 0.4 * RAMP.LEN * Math.sin(RAMP.REST) + 0.0155], G = 9.81, r = 0.015;
  function throws(c, k, there, solids) {
    const at = { p: [there.x, there.y, there.z], q: K.lying(there.dir, there.grade, there.lean) }, from = put(at, START), J = !there.side && c.jumps[k], full = Math.sqrt(((10 / 7) * (G / 14) * c.rise) / c.height), near = solids.map((o) => ({ o, d: Math.hypot(...o.size) / 2 + r, c: Q.conj(o.q) })).filter(({ o, d }) => Math.hypot(o.p[0] - from[0], o.p[1] - from[1]) < REACH + d);
    return RAMP.FAIR.every((f) => {
      const v = Q.rotate(at.q, kicked([f * full, 0, 0], 0));
      for (let t = 0.06; t < 1; t += 0.01) {
        const p = [from[0] + v[0] * t, from[1] + v[1] * t, from[2] + v[2] * t - (RAMP.AIR * G * t * t) / 2], on = K.locate(c, k, p), high = p[2] - r - on.z;
        if (on.at > there.at + RAMP.FOOT + RAMP.LEN + r && high < 0.0005) return high > -0.02 && on.d < K.C.LANE_W / 2 - r && !on.side === !there.side && K.inWard(c, p) === null && !(J && on.at > J.from - 0.02 && on.at < J.land + 0.03);
        if (high > 0.004 && near.some(({ o, d, c: q }) => { const e = p.map((x, i) => x - o.p[i]); return Math.hypot(...e) < d && Math.hypot(...Q.rotate(q, e).map((x, i) => Math.max(0, Math.abs(x) - o.size[i] / 2))) < r; })) return false;
      }
      return false;
    });
  }

  const trunkRoom = (o) => ({ p: put(o, [0, 0, 0.031]), q: o.q, size: [0.07, 0.106, 0.0625] });      // (a trunk's frame, and the room it swings in)

  class Ramps {
    constructor(ref) { this.ref = ref; }
    // a ramp took root: b.fist = { a: its slab's angle, t: s since it was last shoved, k, side, at: where on the course }
    lay(b, M) {
      const [k, h] = [0, 1].map((j) => [j, K.locate(this.ref.course, j, b.p)]).sort((x, y) => x[1].d - y[1].d)[0]; b.fist = { a: RAMP.REST, t: 9, k, side: h.side, at: h.at };
      b.slab = M.physics.makeBox({ ...slabAt(b, RAMP.REST), friction: { s: 0.4, k: 0.35 } }); b.slab.kinematic = true; this.ref.world.add(b.slab);
    }
    steps(dt) {
      const { ref } = this, on = ref.rules.s.phase === 'match';
      for (const n of [0, 1, 2, 3, 4, 5]) { const b = ref.boulders[n]; if (b && b.air) { b.air.v = b.v.slice(); ref.world.wake(b); } }
      if (on) this.hits(dt);
      for (const m of ref.blocks) if (m.slab) {
        if (on) for (const n of [0, 1, 2, 3, 4, 5]) { const b = ref.rolling(n); if (b) this.shove(m, n, b); }
        const f = m.fist, a = f.a, from = slabAt(m, a); f.t += dt; f.a = f.t < RAMP.HOLD ? Math.min(RAMP.UP, a + RAMP.RISE * dt) : Math.max(RAMP.REST, a - RAMP.FALL * dt);
        const to = slabAt(m, f.a); Object.assign(m.slab, { p: from.p, q: from.q, v: to.p.map((v, i) => (v - from.p[i]) / dt), w: Q.rotate(m.q, [0, (a - f.a) / dt, 0]) }); if (f.a !== a || f.moved) ref.world.wake(m.slab); f.moved = f.a !== a;
      }
    }
    // loose blocks thrown at a ramp, by anybody: each breaks it a step more; the last one takes it away, and its place is free
    hits(dt) {
      const { ref } = this, held = new Set([...ref.holds.values()].map((h) => h.blk)), M = ref.blocks.filter((m) => m.slab);
      for (const o of M.length ? ref.blocks.slice() : []) {
        if (o.kind !== 'loose' || !o.body || held.has(o) || ref.t - (o.struck ?? -9) < RAMP.AGAIN || Math.hypot(...o.body.v) < RAMP.THROWN) continue;
        const m = M.find((x) => x.slab && [x.slab, fistAt(x)].some((s) => [0, 0.5, 1].some((f) => { const l = Q.rotate(Q.conj(s.q), o.body.p.map((v, i) => v + o.body.v[i] * dt * f - s.p[i])); return Math.hypot(...l.map((v, i) => Math.max(0, Math.abs(v) - s.size[i] / 2))) < 0.016; }))); if (!m) continue;
        o.struck = ref.t; m.hp -= 100 / RAMP.HITS; const gone = m.hp < 1; ref.rules.burst(m.p, gone ? 'collapse' : 'crack', m.side); ref.life(`tumblekeep: a thrown block ${gone ? 'broke' : 'cracked'} a ramp`); if (gone) { ref.drop(m); ref.refreshFixtures(); }
      }
    }
    // boulder n is on ramp m: far enough up the slab, or not getting any further up it, it is kicked; the same one not again while the slab still sinks (if it came down on it, it rolls on over its edge)
    shove(m, n, b) {
      const { ref } = this, f = m.fist, back = Q.conj(m.q), l = Q.rotate(back, b.p.map((v, i) => v - m.p[i])), x = l[0] - RAMP.FOOT, v = Q.rotate(back, b.v), k = n & 1;
      if (x < 0.004 || x > RAMP.LEN || Math.abs(l[1]) > K.C.LANE_W / 2 || l[2] < 0 || l[2] > b.ball + RAMP.LEN * Math.sin(f.a) + 0.008 || (f.a > RAMP.REST && m.no === b) || (x < RAMP.LEN * RAMP.FROM && v[0] > 0.08 * ref.full(k))) return;
      b.v = Q.rotate(m.q, kicked(v, l[1])); b.w = Q.rotate(m.q, [-v[1], v[0] - RAMP.SPIN, 0]).map((w) => w / b.ball); b.air = { t: 0, v: b.v.slice() }; b.gravity = RAMP.AIR; f.t = 0; m.no = b; ref.world.wake(b);
      ref.rules.burst([0, 1, 2].map((i) => m.p[i] + Q.rotate(m.q, [0.03, 0, 0.01])[i]), 'punch', m.side); ref.life(`tumblekeep: a ramp kicked ${['orange', 'blue'][k]}'s boulder`);
    }
    // a kicked boulder that touched something in this step is out of the air: that costs it health, and from now on it is one that was blasted away, until it is on a road again (referee.js roll)
    after(dt) {
      const { ref } = this;
      for (const n of [0, 1, 2, 3, 4, 5]) {
        const b = ref.boulders[n], x = b && b.air, k = n & 1; if (!x) continue;
        x.t += dt; if (x.t < RAMP.FREE || (Math.hypot(b.v[0] - x.v[0], b.v[1] - x.v[1], b.v[2] - x.v[2] + G * RAMP.AIR * dt) < 0.01 && x.t < 3)) continue;
        b.air = null; ref.still[n] = ref.off[n] = 0; ref.touch[n] = { blk: null, v: [0, 0], took: 0 }; ref.blast[n] = true; ref.onRoad[n] = false; ref.over_[n] = null;
        const at = ref.spot(k, b.p); if (at.d < K.C.LANE_W / 2 && b.p[2] - at.z < b.ball + 0.004) ref.before[n] = Object.assign(b.v.slice(), { at: ref.before[n].at });      // (what the road took of its speed as it came down is in HURT: no knock)
        ref.rules.burst([b.p[0], b.p[1], b.p[2] - b.ball], 'slam', k); if (ref.rules.hurt(k, RAMP.HURT, n >> 1)) ref.breakBoulder(n, 'worn');
      }
    }
  }
  Object.assign(T, { RAMP, slabAt, fistAt, kicked, throws, trunkRoom, Ramps });
})(typeof module !== 'undefined' ? module.exports : (globalThis.TUMBLE = globalThis.TUMBLE || {}));
