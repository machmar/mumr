// The tower's physics world and what is read off it, with no THREE and no DOM (the PC host simulates it; the Node tests too).
//   54 blocks and a die, boxes on the engine's physics (Jolt on the host, engine/client/physics-jolt.js; the built-in World where Jolt is not
//   installed), in the COMMON frame, on a virtual plinth, with the console and the die's tray (spec.js furniture) added to the real room.
//   Hands: a pinch holds the block or die nearest to it (a grip with a limited force: a block that is stuck under the weight above it lags
//   behind the hand instead of tearing the tower out), the fingertips push, nothing else.
//   Reading it: which block has been pulled (`handled`), whether it has been put on top (`placed`), the first block that hit the ground
//   (`fell`), the die (`dieRead`), and the tower's rest poses, level counts and top (`captureRest`, `levels`).
(function (J) {
  const need = (n) => (typeof module !== 'undefined' ? require(`./${n}.js`) : J);
  const S = need('spec');
  const M = typeof module !== 'undefined' ? require('../../engine/client/index.js') : globalThis.MUMR;
  const Q = M.physics.quat;
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const len = (a) => Math.hypot(a[0], a[1], a[2]);
  const pt = (s, name) => (s.points || []).find((p) => p.name === name);
  // a hand's own speed (presence.js gives every hand one from its headset's clock): the mean of its thumb and index tips, or null
  const handSpeed = (s) => { const v = ((s && s.points) || []).filter((p) => (p.name === 'thumb' || p.name === 'index') && p.v).map((p) => p.v); return v.length ? [0, 1, 2].map((i) => v.reduce((a, q) => a + q[i], 0) / v.length) : null; };
  const SMOOTH = 0.03;                    // s: the grip's point is low-passed this much (a tracked hand shakes a few millimetres; a block must not)
  const SEEN = 0.06;                      // s of the hand's quiet after letting go (a hand that has just let go pushes nothing)
  const GRACE = 0.3, OPEN = 0.06;         // a pinch that drops for less than GRACE s keeps its hold (a hand reaching into the tower loses its tracking now
                                          // and then: Marek's run, 2026-10-28, blocks let go mid-pull), unless the thumb and index are OPEN m apart
  const owner = (id) => String(id).replace(/-?(left|right)$/, '');          // the player a hand belongs to ('p1-left' -> 'p1')
  const LOST = 3;                         // s a hold is kept, the body held still, while the hand's packets do not come (bad Wi-Fi: gaps of up to 7 s, 2026-10-29)
  const PLACED_STILL = 0.5;               // s a block put on top must lie still before it counts (one that is still sliding is not placed)
  // the turn of a hand from its joints (WebXR: 0 wrist, 6 index and 21 little finger knuckles, 11 the middle one), or a controller's own turn, or null (the desktop)
  const MUL = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
  function handQ(src) {
    const j = src && src.joints;
    if (!j && src && src.ctrl && Array.isArray(src.q) && src.q.length === 4 && src.q.every(Number.isFinite)) return src.q.slice();
    if (!j || j.length < 25 || ![0, 6, 11, 21].every((k) => j[k] && j[k].every(Number.isFinite))) return null;
    const f = sub(j[11], j[0]), fl = len(f); if (fl < 1e-4) return null;
    const x = f.map((v) => v / fl), a = sub(j[6], j[21]), d = a[0] * x[0] + a[1] * x[1] + a[2] * x[2], y0 = [a[0] - d * x[0], a[1] - d * x[1], a[2] - d * x[2]], yl = len(y0);
    if (yl < 1e-4) return null;
    const y = y0.map((v) => v / yl), z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
    return M.align.quatFromBasis(x, y, z);
  }
  const gap = (s) => { const a = pt(s, 'thumb'), b = pt(s, 'index'); return a && b ? Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) : 0; };

  class Tower {
    // opts: { Engine (a physics world class: M.physics.JoltWorld on the host), size, seed, place: { x, y, yaw } (common frame), room (real room, common frame), settle (bool, default true) }
    constructor(opts = {}) {
      this.size = S.SIZES[opts.size] ? opts.size : 'normal'; this.seed = (opts.seed === undefined ? 1 : opts.seed) >>> 0;
      this.place = Object.assign({ x: 0, y: 0, yaw: 0 }, opts.place || {});
      this.d = S.dims(this.size); this.tun = S.tuning(this.size); this.lay = S.layout(this.size, this.place);
      this.realRoom = opts.room || null;
      this.world = opts.Engine ? new opts.Engine(Object.assign({ softHands: this.tun.hand }, this.tun.world)) : new M.physics.World({ substep: this.tun.world.substep, maxMove: this.tun.world.maxMove, rounds: 24 });
      this.world.setRoom(S.withFurniture(this.realRoom, this.size, this.place));
      if (this.world.setFixtures) this.world.setFixtures(S.fixtures(this.size, this.place));          // (the dice tower: turned boxes)
      this.grips = new M.grab.Grips({ fist: true });
      this.holds = new Map();               // grip id -> { i, off, q, kind, f (filtered point), last }
      this.quiet = new Map();               // hand id -> time (s) until which its fingers push nothing
      this.prev = new Map(); this.t = 0;
      this.frozen = false; this.log = []; this.awake = false; this.stillFor = 0;
      this.handled = null; this.fellFirst = null; this.rest = null; this.counts = []; this.restLevel = []; this.out = new Set();
      this.build();
      if (opts.settle !== false) this.settle();
    }
    destroy() { if (this.world.destroy) this.world.destroy(); }
    top() { return this.lay.plinth.top; }
    // the 54 blocks in their places and the die on its tray
    build() {
      const W = S.WOOD;
      for (const b of this.blocks || []) this.world.remove(b.body);
      if (this.die) this.world.remove(this.die.body);
      this.blocks = Array.from({ length: S.BLOCKS }, (_, i) => {
        const spec = S.blockSpec(i, this.seed, this.size), home = S.blockHome(i, this.size, this.top());
        const body = M.physics.makeBox({ size: spec.size, density: W.density, restitution: W.restitution, friction: { s: W.friction, k: W.friction }, angularDamping: W.angularDamping,
          p: S.toCommon(this.place, home.p), q: S.qCommon(this.place, home.q), sleep: { v: 0.02, w: 0.2, after: 0.4 } });
        this.world.add(body);
        return { i, spec, body, home: { p: body.p.slice(), q: body.q.slice() } };
      });
      const ds = this.lay.die.size;
      const body = M.physics.makeBox({ size: [ds, ds, ds], density: 700, restitution: 0.3, friction: { s: 0.45, k: 0.45 }, angularDamping: 0.08, p: S.toCommon(this.place, this.lay.die.at), sleep: { v: 0.03, w: 0.3, after: 0.4 } });
      this.world.add(body);
      this.die = { i: S.DIE, body, size: ds, moved: false, still: 0, home: null, passed: false };
      this.holds.clear(); this.handled = null; this.fellFirst = null; this.out.clear();
    }
    body(i) { return i === S.DIE ? this.die.body : this.blocks[i].body; }
    all() { return this.blocks.map((b) => b.body).concat([this.die.body]); }
    local(p) { return S.fromCommon(this.place, p); }
    setRoom(room) { this.realRoom = room || null; this.world.setRoom(S.withFurniture(this.realRoom, this.size, this.place)); }

    // ---- standing
    // everything asleep (or as good as)?
    calm(without) { return this.blocks.every((b) => b.body.asleep || (len(b.body.v) < this.tun.still && len(b.body.w) < 0.3) || b.i === without); }
    // run the physics with no hands until the tower is still (the first second of a round), and take its rest poses
    settle(maxSecs = 4) {
      for (let t = 0; t < maxSecs * 60 && !(t > 30 && this.calm()); t++) this.world.step(1 / 60);
      this.captureRest();
    }
    // the rest poses, which level each block is on and how full each level is: the reference for "pulled out" and "put on top"
    captureRest() {
      const L = this.d.L, H = this.d.H, top = this.top();
      this.rest = this.blocks.map((b) => ({ p: b.body.p.slice(), q: b.body.q.slice() }));
      this.restLevel = this.blocks.map((b) => this.levelOf(b.body.p));
      this.counts = [];
      this.blocks.forEach((b, i) => { const l = this.restLevel[i]; if (l >= 0) this.counts[l] = (this.counts[l] || 0) + 1; });
      for (let l = 0; l < this.counts.length; l++) this.counts[l] = this.counts[l] || 0;
      this.handled = null; this.out.clear(); this.stillFor = 0;
      return this.levels();
    }
    // the level a point is on (0 is the bottom), or -1 if it is not in the tower's column
    levelOf(p) {
      const l = this.local(p), L = this.d.L, H = this.d.H;
      if (Math.abs(l[0]) > 0.62 * L || Math.abs(l[1]) > 0.62 * L) return -1;
      const lv = Math.round((l[2] - this.top() - H / 2) / H);
      return lv >= 0 && lv < 60 ? lv : -1;
    }
    // { counts, top (highest level with a block), full (highest level with all three), height (m above the plinth of the top face) }
    levels() {
      const c = this.counts; let top = -1, full = -1;
      c.forEach((n, l) => { if (n > 0) top = l; if (n >= S.PER) full = l; });
      return { counts: c.slice(), top, full, height: (top + 1) * this.d.H, topCount: top >= 0 ? c[top] : 0 };
    }
    // may a block of this rest level be pulled? (any level below the highest complete one)
    legalLevel(level) { return level >= 0 && level < this.levels().full; }
    // the lowest point of a body (m above the floor)
    low(b) {
      const q = b.q, h = [b.size[0] / 2, b.size[1] / 2, b.size[2] / 2];
      let e = 0; for (let j = 0; j < 3; j++) { const ax = [0, 0, 0]; ax[j] = 1; e += Math.abs(Q.rotate(q, ax)[2]) * h[j]; }
      return b.p[2] - e;
    }
    tilt(b) { return Math.acos(Math.max(-1, Math.min(1, Q.rotate(b.q, [0, 0, 1])[2]))) * 180 / Math.PI; }     // degrees between the body's own up and up
    // how far block i is from its rest pose: { dist (horizontal, m), dz, turn (degrees) }
    away(i) {
      const b = this.blocks[i].body, r = this.rest[i];
      let dq = Q.mul(b.q, Q.conj(r.q)); if (dq[3] < 0) dq = dq.map((c) => -c);
      return { dist: Math.hypot(b.p[0] - r.p[0], b.p[1] - r.p[1]), dz: b.p[2] - r.p[2], turn: 2 * Math.acos(Math.min(1, dq[3])) * 180 / Math.PI };
    }

    // ---- one frame: dt seconds at time t (s), sources: everybody's hands in the common frame
    step(dt, t, sources) {
      this.t = t;
      const grips = this.grips.update(sources || []), tun = this.tun, W = this.world;
      const noHold = new Set((sources || []).filter((s) => s.noHold).map((s) => s.id));
      // hands that let go (a pinch that drops for a moment keeps its hold, unless the fingers have opened; a trigger does not flicker: it lets go at once)
      for (const [id, h] of [...this.holds]) {
        const g = grips.find((q) => q.id === id), src = (sources || []).find((q) => q.id === id);
        if (g && g.kind === h.kind) { h.lapse = null; h.lost = null; continue; }
        if (!src) { if (h.lost === null || h.lost === undefined) h.lost = t; if (t - h.lost < LOST) continue; }
        else if (h.kind === 'pinch' && !src.ctrl && !(g && g.kind) && gap(src) < OPEN && (h.lapse === null || t - h.lapse < GRACE)) { h.lost = null; if (h.lapse === null) h.lapse = t; continue; }
        W.release(this.body(h.i)); this.holds.delete(id); this.quiet.set(id, t + SEEN); this.log.push(`${id} let go of ${this.name(h.i)}`);
      }
      // hands that take hold: a pinch takes the nearest block or the die within reach; a fist takes only the die
      for (const g of grips) {
        if (!g.start || !g.at || !g.kind || noHold.has(g.id) || this.holds.has(g.id)) continue;
        // (one hand at a time: a player whose other hand holds something takes nothing with this one. Marek, 2026-10-31: "remove two hand grab entirely")
        if ([...this.holds.keys()].some((id) => owner(id) === owner(g.id))) continue;
        const free = (i) => ![...this.holds.values()].some((h) => h.i === i);
        let best = -1, bd = Infinity;
        let rule = null;
        if (g.kind === 'pinch') { const a = this.aimAt(g.at, free); if (a && a.ok) { best = a.i; bd = a.d; rule = a.rule; } else if (a) this.log.push(`${g.id} cannot hold ${this.name(a.i)} by its ${a.rule.face}`); }
        else if (free(S.DIE) && this.dist(this.die.body, g.at) <= 0.08) { best = S.DIE; bd = this.dist(this.die.body, g.at); }
        if (best >= 0) {
          const b = this.body(best), src = (sources || []).find((q) => q.id === g.id), hq = handQ(src);
          // a block keeps its turn while it is pulled out (the hand's own turns would wrench it in the tower); once it is clear of the tower it
          // turns with the hand (free). The die always turns with the hand.
          const free0 = best === S.DIE && !!hq;
          this.holds.set(g.id, { i: best, off: sub(b.p, g.at), q: b.q.slice(), kind: g.kind, f: g.at.slice(), last: t, lapse: null, free: free0, hq0: free0 ? hq : null, bq0: free0 ? b.q.slice() : null, hoff: free0 ? sub(b.p, g.at) : null,
            side: rule && rule.face === 'side' ? { base: b.p.slice(), axis: Q.rotate(b.q, [1, 0, 0]) } : null });
          W.wake(b);
          this.log.push(`${g.id} took ${this.name(best)} (${g.kind}, ${(bd * 1000).toFixed(0)} mm away)`);
        }
      }
      // holding: the point the hand holds, steadied, plus where the body was from it; a block is carried by a grip of limited strength
      for (const [id, h] of [...this.holds]) {
        const g = grips.find((q) => q.id === id), src = (sources || []).find((s) => s.id === id), b = this.body(h.i);
        const at = (g && g.at) || (src && M.grab.pinchAt(src)) || h.f;
        const k = 1 - Math.exp(-Math.max(0, t - h.last) / SMOOTH); h.last = t;
        for (let j = 0; j < 3; j++) h.f[j] += (at[j] - h.f[j]) * (h.i === S.DIE ? 1 : k);
        const hq = handQ(src);
        if (!h.free && hq && this.clear(h.i)) { h.free = true; h.hq0 = hq; h.bq0 = b.q.slice(); h.hoff = h.off.slice(); this.log.push(`${id}: ${this.name(h.i)} is clear of the tower: it turns with the hand`); }
        let off = h.off, q = h.q;
        if (h.free && hq) { const turn = MUL(hq, Q.conj(h.hq0)); q = MUL(turn, h.bq0); off = Q.rotate(turn, h.hoff); }
        let v = src ? handSpeed(src) || this._vel(`${id}:hold`, at, t) : [0, 0, 0], tp = [h.f[0] + off[0], h.f[1] + off[1], h.f[2] + off[2]];
        // (held by its side, in the tower: it comes out sideways, never along its length, until it is clear)
        if (h.side && !h.free) { const ax = h.side.axis, dd = sub(tp, h.side.base), a = dd[0] * ax[0] + dd[1] * ax[1] + dd[2] * ax[2], av = v[0] * ax[0] + v[1] * ax[1] + v[2] * ax[2]; tp = [tp[0] - ax[0] * a, tp[1] - ax[1] * a, tp[2] - ax[2] * a]; v = [v[0] - ax[0] * av, v[1] - ax[1] * av, v[2] - ax[2] * av]; }
        const target = { p: tp, q, v };
        const opts = h.i === S.DIE ? { spring: 20, speed: 5, breakAway: 0.5 } : { spring: tun.hold.spring, speed: tun.hold.speed, breakAway: Math.max(tun.hold.breakAway, 0.25), force: tun.hold.force, omega: tun.hold.omega, maxErr: 0.03 * this.d.k };
        if (W.hold(b, target, opts) === 'released') { this.holds.delete(id); this.quiet.set(id, t + 0.3); this.log.push(`${id} lost ${this.name(h.i)} (it came too far from the hand)`); }
      }
      // the fingertips and the palm push; the hand that holds something, or has just let go, pushes nothing
      const hands = [];
      // (in play the tower never sleeps: a sleeping stack that is woken settles a little, and a hand near it wakes it a hundred times a round; it
      //  crept until it fell. Marek's run, 2026-10-28)
      if (this.awake !== this.keptAwake) { this.keptAwake = this.awake; for (const b of this.blocks) if (W.keepAwake) W.keepAwake(b.body, this.awake); else if (this.awake) W.wake(b.body); }
      for (const s of sources || []) {
        if (s.foot) continue;
        const quiet = this.holds.has(s.id) || (this.quiet.get(s.id) || 0) > t;
        hands.push({ id: s.id, spheres: quiet ? [] : M.physics.handLite(s, tun.tip, 0.02), plate: null });
      }
      W.setHands(hands, t);
      if (!this.frozen) W.step(dt);
      this._track(dt);
    }
    // the block a pinch here takes: the nearest within reach (or the die, nearer still), -1 for none; free(i) false for one another hand holds
    aim(at, free = () => true) { const a = this.aimAt(at, free); return a && a.ok ? a.i : -1; }
    aimAt(at, free = () => true) { return S.aim(at, this.all().map((b, i) => ({ i, p: b.p, q: b.q })), this.size, free, this.place); }        // (spec.js: the pages draw the same aim)
    // is body i clear of the tower (out of its column by more than its own length, or lifted above its top)? The die always is.
    clear(i) {
      if (i === S.DIE) return true;
      const l = this.local(this.blocks[i].body.p), L = this.d.L, lv = this.levels();
      return Math.hypot(l[0], l[1]) > 0.95 * L || l[2] > this.top() + (lv.top + 1) * this.d.H + 0.5 * this.d.H;
    }
    // how far a point is from a body's surface (0 inside)
    dist(b, p) {
      const l = Q.rotate(Q.conj(b.q), sub(p, b.p));
      return Math.hypot(Math.max(0, Math.abs(l[0]) - b.size[0] / 2), Math.max(0, Math.abs(l[1]) - b.size[1] / 2), Math.max(0, Math.abs(l[2]) - b.size[2] / 2));
    }
    _vel(key, p, t) {
      const q = this.prev.get(key), v = q && t > q[3] ? [(p[0] - q[0]) / (t - q[3]), (p[1] - q[1]) / (t - q[3]), (p[2] - q[2]) / (t - q[3])] : [0, 0, 0];
      this.prev.set(key, [p[0], p[1], p[2], t]);
      const s = len(v); return s > 4 ? v.map((c) => (c * 4) / s) : v;
    }
    name(i) { return i === S.DIE ? 'the die' : `block ${i} (level ${Math.floor(i / S.PER)}, ${S.COLOURS[this.blocks[i].spec.colour].label})`; }
    heldBy(i) { for (const [id, h] of this.holds) if (h.i === i) return id; return null; }

    // ---- reading it
    // After every step: the pulled block, the first block on the ground, the die. Nothing here changes the physics.
    _track(dt) {
      if (!this.rest) return;
      const L = this.d.L, H = this.d.H, still = this.tun.still;
      // blocks that are out of the tower: far from where they rested (half a block out, lifted, or turned over)
      const outNow = [];
      for (let i = 0; i < S.BLOCKS; i++) { const a = this.away(i); if (a.dist > 0.5 * L || Math.abs(a.dz) > 0.6 * H || a.turn > 50) outNow.push(i); }
      this.outNow = outNow;
      // the pulled block: the one a hand holds that has come out a little, or the only one that is out and not flying
      if (this.handled === null) {
        const held = outNow.find((i) => this.heldBy(i) !== null);
        const heldOut = this.blocks.findIndex((b, i) => this.heldBy(i) !== null && this.away(i).dist > 0.15 * L);
        if (heldOut >= 0) this.handled = heldOut;
        else if (held !== undefined) this.handled = held;
        else if (outNow.length === 1 && this.legalLevel(this.restLevel[outNow[0]]) && Math.abs(this.away(outNow[0]).dz) < 0.6 * H && this.away(outNow[0]).turn < 50 && len(this.blocks[outNow[0]].body.v) < 6 * still) this.handled = outNow[0];
        // (pushed out with a finger: only a block that may be taken, slid out on its own level. A block on top that settles, or one that starts to go
        //  with a falling tower, is not a move: Marek's run, 2026-10-28, a block on top was read as pulled and put on top at once)
      }
      // the pulled block lying still, not held: how long (placed() wants it still for a while)
      if (this.handled !== null && this.heldBy(this.handled) === null) { const b = this.blocks[this.handled].body; this.stillFor = len(b.v) < 0.5 * still && len(b.w) < 0.2 ? this.stillFor + dt : 0; } else this.stillFor = 0;
      if (this.fellFirst === null) {
        const top = this.top();
        for (let i = 0; i < S.BLOCKS; i++) {
          if (i === this.handled) continue;
          const b = this.blocks[i].body, lo = this.low(b);
          if (lo > top + 0.3 * H) continue;
          // (a block of level 0 on the plinth is where it belongs, and one that was already out of the tower when the move began cannot fall from it)
          if (this.restLevel[i] >= 1) { this.fellFirst = { i, t: this.t, at: b.p.slice() }; break; }
        }
      }
      // the die: it has "moved" once a hand has had it or it is no longer where it lay (3 cm, or turned over by more than 30 degrees)
      const d = this.die, db = d.body, moving = len(db.v) > 0.05 || len(db.w) > 0.5 || !db.asleep;
      d.still = moving && !(len(db.v) < 0.03 && len(db.w) < 0.3) ? 0 : d.still + dt;       // (seconds)
      if (!d.home && d.still > 0.3) d.home = { p: db.p.slice(), q: db.q.slice() };
      // it has come down the dice tower once it has been inside it, not held, below the mouth
      const dl = this.local(db.p);
      d.inTower = S.inDtower(this.lay, dl);
      if (d.inTower && this.heldBy(S.DIE) === null && dl[2] < this.lay.dtower.base + this.lay.dtower.H * 0.8) d.passed = true;
      if (d.home && !d.moved) {
        let dq = Q.mul(db.q, Q.conj(d.home.q)); if (dq[3] < 0) dq = dq.map((c) => -c);
        if (this.heldBy(S.DIE) !== null || Math.hypot(db.p[0] - d.home.p[0], db.p[1] - d.home.p[1]) > 0.03 || 2 * Math.acos(Math.min(1, dq[3])) > 0.52) d.moved = true;
      }
    }
    // the first block on the ground, or null
    fell() { return this.fellFirst; }
    // has the pulled block been put on top and left there? { ok, level } or null
    placed() { const c = this.placedCheck(); return c.ok ? { ok: true, level: c.level } : null; }
    // why the pulled block is or is not put on top: { ok, level } or { ok: false, why } (the host logs a block that lies still and is not counted)
    placedCheck() {
      if (this.handled === null) return { ok: false, why: 'no block is pulled' };
      if (this.heldBy(this.handled) !== null) return { ok: false, why: 'held' };
      const b = this.blocks[this.handled].body, H = this.d.H, L = this.d.L;
      if (this.stillFor < PLACED_STILL) return { ok: false, why: `not still (${(this.stillFor).toFixed(2)} s, ${(len(b.v) * 1000).toFixed(0)} mm/s)` };
      // the tower without it: its top level
      const c = []; this.blocks.forEach((o, i) => { if (i === this.handled) return; const l = this.levelOf(o.body.p); if (l >= 0 && this.restLevel[i] >= 0) c[l] = (c[l] || 0) + 1; });
      let top = -1; c.forEach((n, l) => { if (n > 0) top = l; });
      const l = this.local(b.p), z = (l[2] - this.top()) / H, tilt = this.tilt(b);
      // (anywhere on the top that it rests on: a little off the column still counts; tilted a little, on a block that is a hair higher than its neighbours)
      if (Math.abs(l[0]) > 0.75 * L || Math.abs(l[1]) > 0.75 * L) return { ok: false, why: `off the top (${(l[0] * 1000).toFixed(0)}, ${(l[1] * 1000).toFixed(0)} mm from the middle)` };
      if (z < top + 0.15 || z > top + 1.9) return { ok: false, why: `not on the top level (${(z - top).toFixed(2)} levels over level ${top})` };
      if (tilt > 20) return { ok: false, why: `tilted ${tilt.toFixed(0)} degrees` };
      return { ok: true, level: this.levelOf(b.p) };
    }
    // the colour block i is
    colourOf(i) { return this.blocks[i].spec.colour; }
    // the die as the rules read it: { moved (it has been thrown), rest (seconds it has been still), up: { colour, tilt }, onTray, held }
    dieRead() {
      const d = this.die, b = d.body, l = this.local(b.p), t = this.lay.tray;
      return { moved: d.moved, rest: d.still, up: S.dieUp(b.q), passed: !!d.passed, inTower: !!d.inTower, onTray: Math.abs(l[0] - t.c[0]) < t.half && Math.abs(l[1] - t.c[1]) < t.half && l[2] > this.lay.console.top - 0.01, held: this.heldBy(S.DIE) !== null };
    }
    // the die back on its tray, from a little above, flat, with no speed
    resetDie() {
      const d = this.die, b = d.body, a = this.lay.die.at;
      this.holds.forEach((h, id) => { if (h.i === S.DIE) { this.world.release(b); this.holds.delete(id); } });
      b.p = S.toCommon(this.place, [a[0], a[1], a[2] + 0.02]); b.q = S.qCommon(this.place, [0, 0, 0, 1]); b.v = [0, 0, 0]; b.w = [0, 0, 0];
      this.world.wake(b); d.moved = false; d.still = 0; d.home = null; d.passed = false;
    }
    // the pulled block back on the plinth beside the tower (it fell off, or was left on the floor)
    bringBack() {
      if (this.handled === null) return;
      const b = this.blocks[this.handled].body, along = this.restLevel[this.handled] % 2 === 0;
      this.holds.forEach((h, id) => { if (h.i === this.handled) { this.world.release(b); this.holds.delete(id); } });
      const at = this.top() + this.d.H;
      b.p = S.toCommon(this.place, [this.lay.plinth.half * 0.7, this.lay.plinth.half * 0.6, at]); b.q = S.qCommon(this.place, along ? [0, 0, 0, 1] : [0, 0, Math.SQRT1_2, Math.SQRT1_2]);
      b.v = [0, 0, 0]; b.w = [0, 0, 0]; this.world.wake(b);
    }
    // is block i lying below the plinth's top (on the floor, after falling off)?
    offPlinth(i) { return this.low(this.blocks[i].body) < this.top() - 0.5 * this.d.H; }
    // how many blocks are moving
    moving() { const st = 0.25 * this.tun.still; return this.all().filter((b) => !b.asleep && (len(b.v) > st || len(b.w) > 0.15)).length; }
  }

  Object.assign(J, { Tower, handSpeed, handQ });
})(typeof module !== 'undefined' ? module.exports : (globalThis.JENGA = globalThis.JENGA || {}));
