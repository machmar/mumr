// Two players: being the one who does NOT simulate. Every headset runs the whole simulation all the time, with
// everybody's hands, so the loco answers a hand in the frame it touches. One headset's simulation is the game's
// (it holds the 'sim' token, see session.js) and sends its state 45 times a second; the others put that state
// into their own copy here. The step between "where my copy had it" and "where the packet puts it" is not drawn:
// it goes into an offset that fades away, so the picture glides instead of twitching. No THREE and no DOM.
//
// And the rule for who simulates: whoever's hand reaches for the loco or a ball asks for it (reaching), and keeps
// it while a hand is on it (busy).
(function (N) {
  const DEF = {
    reach: 0.06,       // m: a hand this near the loco or a ball asks for the simulation
    touch: 0.02,       // m: a hand this near is on it: nobody else gets the simulation meanwhile
    smooth: 12,        // 1/s: how fast a correction fades out of the picture
    snap: 0.25,        // m: a step this large is not a correction, the loco was put somewhere else: taken at once
  };
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

  class Replica {
    constructor(sim, cfg = {}) {
      this.sim = sim; this.cfg = Object.assign({}, DEF, cfg);
      this.reset();
    }
    reset() {
      this.off = { x: 0, y: 0, th: 0, h: 0 };      // drawn = simulated + this
      this.ballOff = [];
      this.at = -Infinity; this.clock = -Infinity; this.count = 0; this.dropped = 0;
      this.corr = 0;                              // m: the size of the last correction
      this.inStep = false;                        // this simulation has been the game's own: it is not far from the truth, whatever comes first
    }
    // This headset's simulation is the game's now (or was): when a state of another one comes, the difference is a
    // correction to fade, not a first sync to snap to.
    markInStep() { this.inStep = true; }
    // A different headset sends from now on (the simulation changed hands): its clock is not the old one's, so the order
    // of packets starts again. The picture is NOT reset: the corrections that are fading go on fading.
    newSender() { this.clock = -Infinity; }
    _balls() { return this.sim.things.balls.map((b, i) => { const o = this.ballOff[i] || [0, 0, 0]; return [b.x + o[0], b.y + o[1], b.z + o[2]]; }); }
    // A state packet from whoever simulates. f: { nums, balls } (wire.unpackState). senderClockS: when it was sent,
    // by the sender's clock. nowS: our clock. frame: our frame (align.js), or null. Says whether it was taken.
    apply(f, senderClockS, nowS, frame) {
      // an older one that arrives after a newer one is of no use (a sender that started again is taken)
      if (senderClockS <= this.clock && senderClockS > this.clock - 5) { this.dropped++; return false; }
      const sim = this.sim, pl = sim.plant, C = this.cfg;
      const was = { x: pl.x + this.off.x, y: pl.y + this.off.y, th: pl.th + this.off.th, h: sim.height + this.off.h }, balls = this._balls();
      if (!N.mr.capture.setFast(sim, f, frame)) { this.dropped++; return false; }
      const dx = was.x - pl.x, dy = was.y - pl.y, far = Math.hypot(dx, dy) > C.snap || (this.count === 0 && !this.inStep);
      this.off = far ? { x: 0, y: 0, th: 0, h: 0 } : { x: dx, y: dy, th: wrap(was.th - pl.th), h: was.h - sim.height };
      this.corr = far ? 0 : Math.hypot(dx, dy);
      const now = sim.things.balls;
      this.ballOff = now.map((b, i) => {
        const p = balls[i];
        if (!p || balls.length !== now.length) return [0, 0, 0];
        const o = [p[0] - b.x, p[1] - b.y, p[2] - b.z];
        return Math.hypot(o[0], o[1], o[2]) > C.snap ? [0, 0, 0] : o;
      });
      this.clock = senderClockS; this.at = nowS; this.count++;
      return true;
    }
    // Every frame, after sim.advance(): the corrections fade. Returns where to draw things:
    // { x, y, th, height, balls: [[x, y, z], ...] } (the balls in the simulation's order).
    drawn(dt) {
      const k = Math.exp(-this.cfg.smooth * Math.max(0, dt)), o = this.off, pl = this.sim.plant;
      o.x *= k; o.y *= k; o.th *= k; o.h *= k;
      for (const b of this.ballOff) { b[0] *= k; b[1] *= k; b[2] *= k; }
      return { x: pl.x + o.x, y: pl.y + o.y, th: pl.th + o.th, height: Math.max(0, this.sim.height + o.h), balls: this._balls() };
    }
    // This headset simulates now: what is drawn is what is simulated, from this frame on. (The offset is kept and
    // fades as always, so nothing steps at the change.)
    age(nowS) { return nowS - this.at; }

    // Is one of these hands within `reach` of the loco's box or of a ball? sources: as hands.js takes them, our own
    // hands only, in our own frame. Every point counts, and every joint of a whole hand.
    reaching(sources, reach) {
      const sim = this.sim, pl = sim.plant, P = sim.P, r = reach === undefined ? this.cfg.reach : reach;
      const c = Math.cos(pl.th), s = Math.sin(pl.th), z0 = sim.height, hl = P.L / 2, hw = P.W / 2;
      const balls = sim.things.balls;
      const hit = (x, y, z) => {
        if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return false;
        const rx = x - pl.x, ry = y - pl.y, lx = c * rx + s * ry, ly = -s * rx + c * ry;
        const ex = Math.max(0, Math.abs(lx) - hl), ey = Math.max(0, Math.abs(ly) - hw), ez = Math.max(0, z0 - z, z - (z0 + P.H));
        if (ex * ex + ey * ey + ez * ez <= r * r) return true;
        for (const b of balls) if (Math.hypot(x - b.x, y - b.y, z - b.z) <= b.r + r) return true;
        return false;
      };
      for (const src of sources || []) {
        for (const p of src.points || []) if (hit(p.x, p.y, p.z)) return true;
        for (const j of src.joints || []) if (hit(j[0], j[1], j[2])) return true;
      }
      return false;
    }
    // Is one of these hands on it (so that the simulation stays here while it is)?
    busy(sources) { return this.reaching(sources, this.cfg.touch) || (!!this.sim.onHand && (sources || []).some((q) => q.id === this.sim.onHand)); }
    // The same question for the network viewer: its nodes [[x, y, z], ...], the bar and the reset node, and hands
    // as [{ at: [x, y, z] }] or sources, all in one frame.
    reachingHolo(points, sources, reach) {
      const r = reach === undefined ? this.cfg.reach : reach;
      const near = (x, y, z) => (points || []).some((q) => q && Math.hypot(x - q[0], y - q[1], z - q[2]) <= r);
      for (const src of sources || []) {
        if (src.at && near(src.at[0], src.at[1], src.at[2])) return true;
        for (const p of src.points || []) if (near(p.x, p.y, p.z)) return true;
        for (const j of src.joints || src.pts || []) if (near(j[0], j[1], j[2])) return true;
      }
      return false;
    }
  }

  N.mr = N.mr || {};
  N.mr.replica = { Replica, DEF };
})(typeof module !== 'undefined' ? (module.exports = require('../core/ns.js')) : (globalThis.NUDGY = globalThis.NUDGY || {}));
