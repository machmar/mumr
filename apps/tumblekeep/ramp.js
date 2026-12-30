// The ramp (STYLE.md): a slab of the road with a sleeping giant's fist under it. A boulder that rolls up it is shoved off: up over the walls and over what stands behind it, and it comes down hard further along the same road, whatever its weight
// and its speed. A side buys it and sets it across a straight piece of either road (rules.js placeBlock), where it stays until five thrown loose blocks have broken it (each one shows: models/ramp.glb slab_1 to slab_4). The host does all of it; everybody sees the slab where the host has it (net.js KIND.punch: its angle in p[0]).
// Frame of all shapes here: the road's own at the ramp's place: x along it, y to the left, z up from the floor; metres. No THREE, no DOM.
//   slabAt(at, a) -> { p, q, size }: the slab at angle a, as a box;  fistAt(at): the knuckles before its edge, as a still box;  at: { p (on the road), q }
//   flight(c, k, side, at, from, r, off, solids, bad(p)) -> { v (at the start), to, T (s), dir } | null: a way through the air for a ball of radius r from the point `from` (at: how far along lane k's main or side route that is) to a spot further along
//     it, `off` beside its middle, that touches none of the boxes `solids`; bad(p): may it not come down there
//   new Ramps(referee): steps(dt): once a tick, before the physics.  A boulder in the air has `air`: nothing else of the game moves it or minds it until it is down (referee.js rolling)
(function (T) {
  const node = typeof module !== 'undefined', K = node ? require('./course.js') : T, Q = (node ? require('../../engine/client/index.js') : globalThis.MUMR).physics.quat;
  // the slab: LEN long, hinged at FOOT, THICK; REST, UP: how steep it lies and how far it is shoved up (rad), at RISE rad/s, it stays there HOLD s and sinks back at FALL rad/s.  FIST: the knuckles, from, to, how high
  // a flight: pulled down with G m/s^2 (slow, it is a giant's throw), OVER m over the higher end, coming down one of FAR m further on (the first that is free).  HURT: what coming down costs a whole boulder
  // HITS: so many thrown loose blocks break it; one counts when it is faster than THROWN m/s, once in AGAIN s
  const RAMP = { LEN: 0.064, FOOT: -0.05, WIDE: 0.076, THICK: 0.005, REST: 0.335, UP: 0.68, RISE: 4, HOLD: 0.2, FALL: 0.9, FIST: [0.016, 0.049, 0.0165], G: 1.2, OVER: 0.06, FAR: [0.3, 0.27, 0.24, 0.21], HURT: 20, HITS: 5, THROWN: 0.8, AGAIN: 0.4 };
  const put = (at, l) => Q.rotate(at.q, l).map((v, i) => v + at.p[i]), WALLS = 0.35;
  function slabAt(at, a) { const c = Math.cos(a), s = Math.sin(a), x = RAMP.LEN / 2, z = -RAMP.THICK / 2; return { p: put(at, [RAMP.FOOT + x * c - z * s, 0, x * s + z * c]), q: Q.normalize(K.mul(at.q, Q.fromAxisAngle([0, 1, 0], -a))), size: [RAMP.LEN, RAMP.WIDE, RAMP.THICK] }; }
  function fistAt(at) { const [a, b, h] = RAMP.FIST; return { kind: 'fist', size: [b - a, RAMP.WIDE - 0.004, h], p: put(at, [(a + b) / 2, 0, h / 2]), q: at.q }; }

  function flight(c, k, side, at, from, r, off, solids, bad = () => false) {
    const l = c.lanes[k], P = side ? l.side : l.main, cum = side ? l.cumSide : l.cumMain, J = !side && c.jumps[k], g = RAMP.G, near = solids.map((o) => ({ o, d: Math.hypot(...o.size) / 2 + r + 0.003 })).filter(({ o, d }) => Math.hypot(o.p[0] - from[0], o.p[1] - from[1]) < WALLS + d).map((x) => ({ ...x, c: Q.conj(x.o.q) }));
    for (const far of RAMP.FAR) {
      const e = at + far; if (e > cum[cum.length - 1] - 0.03 || (J && e > J.from - 0.02 && e < J.land + 0.03)) continue;
      const mid = K.locate(c, k, K.along(P, cum, e)); if (!!mid.side !== !!side) continue;
      for (const y of off ? [off, 0] : [0]) {
        const to = [mid.x - mid.dir[1] * y, mid.y + mid.dir[0] * y, mid.z + mid.lean * y + r + 0.0005], D = Math.hypot(to[0] - from[0], to[1] - from[1]); if (D < 0.09 || to[2] > from[2] + 0.02 || K.inWard(c, to) !== null || bad(to)) continue;
        const top = Math.max(from[2], to[2]) + RAMP.OVER, up = Math.sqrt(2 * g * (top - from[2])), T_ = up / g + Math.sqrt((2 * (top - to[2])) / g), v = [(to[0] - from[0]) / T_, (to[1] - from[1]) / T_, up];
        let free = true; for (let s = 0.05; free && s < T_ - 0.02; s += 0.012) { const p = [from[0] + v[0] * s, from[1] + v[1] * s, from[2] + up * s - (g * s * s) / 2]; free = !near.some(({ o, d, c: q }) => { const e = [p[0] - o.p[0], p[1] - o.p[1], p[2] - o.p[2]]; return e[0] * e[0] + e[1] * e[1] + e[2] * e[2] < d * d && Math.hypot(...Q.rotate(q, e).map((x, j) => Math.max(0, Math.abs(x) - o.size[j] / 2))) < r + 0.003; }); }
        if (free) return { v, to, T: T_, dir: [mid.dir[0], mid.dir[1], mid.grade] };
      }
    }
    return null;
  }
  // where a whole boulder leaves a ramp that lies at p (common frame)
  const START = [RAMP.FOOT + 0.7 * RAMP.LEN * Math.cos(RAMP.REST), 0.7 * RAMP.LEN * Math.sin(RAMP.REST) + 0.0155];
  const throws = (c, k, there, solids) => !!flight(c, k, there.side, there.at + START[0], [there.x + there.dir[0] * START[0], there.y + there.dir[1] * START[0], there.z + there.grade * START[0] + START[1]], 0.015, 0, solids);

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
      for (const n of [0, 1, 2, 3, 4, 5]) { const b = ref.boulders[n]; if (b && b.air) this.fly(n, b, dt); }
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
    // boulder n is on ramp m: past the middle of the slab, or not getting any further up it, it is thrown (once a pass, if there is a way for it: something may have been built there since)
    shove(m, n, b) {
      const { ref } = this, f = m.fist, l = Q.rotate(Q.conj(m.q), b.p.map((v, i) => v - m.p[i])), x = l[0] - RAMP.FOOT, along = Q.rotate(Q.conj(m.q), b.v)[0], k = n & 1;
      if (x < 0.004 || x > RAMP.LEN || Math.abs(l[1]) > K.C.LANE_W / 2 || l[2] < 0 || l[2] > b.ball + RAMP.LEN * Math.sin(f.a) + 0.008) { if (m.no === b) m.no = null; return; }
      if (m.no === b || (x < RAMP.LEN * 0.55 && along > 0.08 * ref.full(k) && f.a < RAMP.REST + 0.05)) return;
      const room = K.C.LANE_W / 2 - b.ball - 0.004, off = Math.max(-room, Math.min(room, l[1])), c = ref.course, way = flight(c, f.k, f.side, f.at + l[0], b.p, b.ball, Math.abs(off) < 0.003 ? 0 : off, this.solids(m), (p) => [0, 1].some((j) => ref.hole(j, p)));
      if (!way) { m.no = b; return; }
      b.air = Object.assign(way, { t: 0, from: b.p.slice(), came: Math.hypot(b.v[0], b.v[1]) }); b.gravity = 0; b.v = way.v.slice(); f.t = 0; ref.world.wake(b);
      ref.rules.burst([0, 1, 2].map((i) => m.p[i] + Q.rotate(m.q, [0.03, 0, 0.01])[i]), 'punch', m.side); ref.life(`tumblekeep: a ramp threw ${['orange', 'blue'][k]}'s boulder`);
    }
    // what stands in the way now: all still things, and the trunks with the room they swing in
    solids(m) { return this.ref.world.fixtures.filter((o) => o.kind !== 'fist').concat(this.ref.blocks.filter((o) => o.log).map(trunkRoom)); }
    // in the air it is led along its way exactly (as over the jump), a little harder when something pushed it off it; then it comes down
    fly(n, b, dt) {
      const x = b.air, { ref } = this; x.t += dt; if (x.t > x.T && (x.t > x.T + 0.4 || Math.hypot(...b.p.map((v, i) => v - x.to[i])) < 0.006)) { this.down(n, b); return; }
      const s = Math.min(x.t, x.T), v = [x.v[0], x.v[1], x.v[2] - RAMP.G * s], p = [x.from[0] + x.v[0] * s, x.from[1] + x.v[1] * s, x.from[2] + x.v[2] * s - (RAMP.G * s * s) / 2], go = p.map((q, i) => (q - b.p[i]) / dt), most = Math.hypot(...v) + 0.3, l = Math.hypot(...go) || 1;
      b.v = go.map((q) => q * Math.min(1, most / l)); ref.world.wake(b);
    }
    down(n, b) {
      const { ref } = this, k = n & 1, x = b.air, v = Math.min(x.came, Math.hypot(x.v[0], x.v[1])); b.air = null; b.v = x.dir.map((d) => d * v); b.w = [-b.v[1] / b.ball, b.v[0] / b.ball, 0];
      ref.still[n] = ref.off[n] = 0; ref.touch[n] = { blk: null, v: [0, 0], took: 0 }; ref.blast[n] = ref.onRoad[n] = false; ref.over_[n] = null; ref.world.wake(b);
      ref.rules.burst([b.p[0], b.p[1], b.p[2] - b.ball], 'slam', k); if (ref.rules.hurt(k, RAMP.HURT, n >> 1)) ref.breakBoulder(n, 'worn');
    }
  }
  Object.assign(T, { RAMP, slabAt, fistAt, flight, throws, trunkRoom, Ramps });
})(typeof module !== 'undefined' ? module.exports : (globalThis.TUMBLE = globalThis.TUMBLE || {}));
