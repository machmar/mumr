// Loose things in the room that the loco can run into and push: balls. No THREE and no DOM.
// Frame: the simulation's (x, y on the floor, z up, metres above the real floor).
//
// A ball is a sphere with a position and a speed. It falls, bounces on the floor and on table tops, rolls and comes
// to rest, bounces off the room's boxes (walls, furniture, marks, the fence), is pushed by the tracked hand joints,
// and meets the loco. The loco is the unchanged plant: sim.js asks sub() for the force of the balls on the loco in
// every one of the plant's own steps (0.2 ms) and adds it to the plant's contact forces, so the motor current rises
// and the ground truth says "contact", as for a wall. The ball gets the same force the other way, so what one loses
// the other gains, and a ball that rolls into the loco hits as hard as their speed towards each other says.
(function (N) {
  const G = 9.81;
  const BALL = {
    r: 0.12, m: 0.62,   // a size 7 basketball: 24 cm across, 620 g
    e: 0.80,            // speed kept in a bounce off the floor (it is dropped from 1.8 m and comes back to about 1.2 m)
    eWall: 0.70,        // EST: off a wall or furniture
    eHand: 0.25,        // EST: off a hand (soft), when it meets the hand faster than restHand
    restHand: 1.0,      // m/s: slower than this onto a hand it does not bounce (or a ball lifted on a palm would hop on it)
    muHand: 0.9,        // A help, not physics: a ball that comes to rest on a hand (slower than restHand) sticks to the
                        // skin up to this friction, without rolling. A real ball on a real palm rolls and is balanced
                        // by feel, which a tracked hand without touch cannot do. A hit or a kick has no such grip.
    roll: 2 / 3,        // its moment of inertia is 2/3 m r^2 (a hollow sphere): pushed gently along the floor it has to be
                        // spun up as well and feels like 1.03 kg; hit hard it slides first and feels like its 0.62 kg
    mu: 0.6,            // EST: rubber on a floor, the grip that turns sliding into rolling
    crr: 0.015,         // EST: rolling resistance on a hard floor; from 1 m/s it rolls about 3.4 m
    crrRug: 0.06,       // EST: on a rug
    k: 4000, c: 14,     // N/m, N s/m: the contact with the loco (as stiff as the plant's walls)
    fmax: 40,           // N: the most that contact may push (a ball dropped into the loco must not fire it across the room)
    deep: 0.02,         // m: a ball deeper than this in the loco is moved out of it
    rest: 0.25,         // m/s: slower than this into something, it does not bounce
    rHand: 0.012,       // m: how thick a tracked joint counts
    rFoot: 0.045,       // m: the toe and the heel of a shoe (a source marked `foot`)
    max: 3,             // balls at a time
    coarse: 4,          // steps per control period for a ball that is not at the loco (one at the loco gets the plant's 50)
    nearLoco: 0.30,     // m beyond its own radius: a ball this near the loco's middle is stepped with the plant
    reach: 0.12,        // m beyond the radii: a hand joint this near can touch it within one period
  };
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

  class Things {
    constructor(room) {
      this.room = room; this.balls = [];
      this._hands = []; this._prev = new Map(); this._id = 0; this._out = { fx: 0, fy: 0, mz: 0 };
      this._fine = []; this._coarse = [];      // this period: the balls stepped with the plant, and the ones stepped here
      // every meeting of the loco with a ball: how fast each was, and how it ended
      this.hits = { count: 0, last: '', log: [] }; this._meet = null;
      this.bumps = [];                         // bounces since the page last took them, for the sound: { id, kind, v (m/s into it), x, y, z }
    }
    _bump(b, v, kind) { if (v > BALL.rest && this.bumps.length < 32) this.bumps.push({ id: b.id, kind, v, x: b.x, y: b.y, z: b.z }); }
    // Put a ball at (x, y), its centre at height z (at least on the floor), with a speed [vx, vy, vz]. Null: there are BALL.max.
    add(x, y, z, v) {
      if (this.balls.length >= BALL.max) return null;
      const b = { id: ++this._id, x, y, z: Math.max(BALL.r, z === undefined ? BALL.r : z), vx: v ? v[0] : 0, vy: v ? v[1] : 0, vz: v ? v[2] : 0, r: BALL.r, m: BALL.m,
        q: [0, 0, 0, 1], wx: 0, wy: 0, ground: false, sup: 0, crr: BALL.crr, near: [], hands: [], onLoco: 0, hand: false, asleep: false };
      if (b.z <= BALL.r + 1e-6) { b.wx = -b.vy / b.r; b.wy = b.vx / b.r; b.ground = true; }      // on the floor with a speed: it is rolling
      this.balls.push(b);
      this._place(b);
      return b;
    }
    // The index of the ball that is over the floor point (x, y), or -1.
    ballAt(x, y) {
      let best = -1, bd = BALL.r * 1.4;
      this.balls.forEach((b, i) => { const d = Math.hypot(b.x - x, b.y - y); if (d < bd) { bd = d; best = i; } });
      return best;
    }
    // Take away the ball that is over the floor point (x, y). Says whether there was one.
    removeAt(x, y) {
      const best = this.ballAt(x, y);
      if (best < 0) return false;
      this.balls.splice(best, 1); this._fine.length = 0;
      return true;
    }
    clear() { this.balls.length = 0; this._fine.length = 0; this._meet = null; }
    // The loco was put down at (x, y): a ball that is there moves aside.
    makeRoom(x, y, reach) {
      for (const b of this.balls) {
        const dx = b.x - x, dy = b.y - y, d = Math.hypot(dx, dy), R = reach + b.r;
        if (d >= R || b.z - b.r > 0.2) continue;
        const ux = d > 1e-6 ? dx / d : 1, uy = d > 1e-6 ? dy / d : 0;
        b.x = x + ux * R; b.y = y + uy * R;
      }
    }

    // The hands of this frame. sources: as for the loco (hands.js): [{ id, points: [{ x, y, z }], joints?: [[x, y, z], ...] }].
    // Every joint is a small ball that moves at the speed it had since the last frame. The mouse (id 'mouse', or
    // 'remote' for the mouse of a PC that watches) is a finger held upright: it pushes a ball at whatever height the ball is.
    // A source with `time` (s, the sender's clock) is another player's hand: it arrives in packets, a few a frame
    // or none for several frames. Its speed is then taken between two packets by the sender's clock (taken per frame
    // it came out as nothing, nothing, three times too fast), and until the next packet the hand is carried on from
    // where it was at that speed, for at most 80 ms.
    hands(sources, dtReal) {
      const out = [], seen = new Set();
      this._clock = (this._clock || 0) + Math.max(0, Math.min(0.2, dtReal));
      for (const s of sources || []) {
        const pts = s.joints || (s.points || []).map((p) => [p.x, p.y, p.z]);
        pts.forEach((p, i) => {
          if (!Number.isFinite(p[0])) return;
          const key = s.id + ':' + i, was = this._prev.get(key);
          let vx = 0, vy = 0, vz = 0;
          if (s.time !== undefined) {
            let st = was && was.remote ? was : null;
            if (!st) st = { remote: true, p: [p[0], p[1], p[2]], v: [0, 0, 0], ts: s.time, tl: this._clock };
            else if (s.time !== st.ts) {
              const d = s.time - st.ts;
              st.v = d > 1e-3 && d < 0.3 ? [(p[0] - st.p[0]) / d, (p[1] - st.p[1]) / d, (p[2] - st.p[2]) / d] : [0, 0, 0];
              if (Math.hypot(st.v[0], st.v[1], st.v[2]) > (s.foot ? 20 : 8)) st.v = [0, 0, 0];
              st.p = [p[0], p[1], p[2]]; st.ts = s.time; st.tl = this._clock;
            }
            this._prev.set(key, st); seen.add(key);
            const age = Math.min(0.08, this._clock - st.tl);
            out.push({ x: st.p[0] + st.v[0] * age, y: st.p[1] + st.v[1] * age, z: st.p[2] + st.v[2] * age, vx: st.v[0], vy: st.v[1], vz: st.v[2], r: s.foot ? BALL.rFoot : BALL.rHand, pole: false, t: 1 });
            return;
          }
          if (was && !was.remote && dtReal > 1e-4 && dtReal < 0.2) {
            vx = (p[0] - was[0]) / dtReal; vy = (p[1] - was[1]) / dtReal; vz = (p[2] - was[2]) / dtReal;
            const sp = Math.hypot(vx, vy, vz);
            if (sp > (s.foot ? 20 : 8)) { vx = vy = vz = 0; }      // tracking jumped: that was not a movement
          }
          this._prev.set(key, [p[0], p[1], p[2]]); seen.add(key);
          out.push({ x: p[0], y: p[1], z: p[2], vx, vy, vz, r: s.foot ? BALL.rFoot : BALL.rHand, pole: !s.foot && (s.id === 'mouse' || s.id === 'remote'), t: 0 });
        });
      }
      for (const k of [...this._prev.keys()]) if (!seen.has(k)) this._prev.delete(k);
      this._hands = out;
    }

    // what is under a ball and near it (it changes slowly: once per control period is enough)
    _place(b) {
      b.sup = this.room.supportAt(b.x, b.y, b.z - b.r, 0.03);
      b.near = this.room.near(b.x, b.y, b.r + 0.25);
      for (const o of b.near) if (o._a !== (o.ang || 0)) { o._a = o.ang || 0; o._c = Math.cos(o._a); o._s = Math.sin(o._a); }      // (kept on the box: not worked out in every step)
      b.crr = b.sup < 0.005 && this.room.rugAt(b.x, b.y) ? BALL.crrRug : BALL.crr;
    }
    // Once per control period (dt = 10 ms), before the plant's steps of that period.
    // loco: { t, v (along its heading), driving, x, y, sp (its speed) }, or null for no loco.
    //
    // What a ball costs is decided here (three balls stepped 50 times a period took the headset from 90 to 60
    // frames a second). A ball that lies still with nothing near it is not stepped at all. A ball at the loco is
    // stepped with the plant (sub, 0.2 ms), because that contact is a stiff spring. Every other ball is stepped
    // here, BALL.coarse times a period: its bounces are impulses and its grip on the floor is exact, so they do
    // not depend on the length of the step.
    period(dt, loco) {
      const K = BALL, balls = this.balls, fine = this._fine, coarse = this._coarse;
      if (loco) this._record(dt, loco);
      fine.length = 0; coarse.length = 0;
      const moved = this._roomV !== this.room.version; this._roomV = this.room.version;      // the room changed: what a ball lies on may be gone
      for (const b of balls) {
        b.hands.length = 0;
        for (const h of this._hands) if (Math.hypot(b.x - h.x, b.y - h.y, h.pole ? 0 : b.z - h.z) < b.r + h.r + K.reach) b.hands.push(h);
        b.atLoco = !!loco && Math.hypot(b.x - loco.x, b.y - loco.y) < b.r + K.nearLoco;
        b.still = !moved && b.ground && b.vx === 0 && b.vy === 0 && Math.abs(b.vz) < 1e-9;
      }
      for (const b of balls) {
        // asleep: at rest, no hand near, the loco not at it or itself at rest and not touching, no moving ball near
        b.asleep = b.still && !b.hands.length && (!b.atLoco || (loco.sp < 0.005 && b.onLoco === 0))
          && !balls.some((o) => o !== b && !o.still && Math.hypot(o.x - b.x, o.y - b.y, o.z - b.z) < b.r + o.r + K.reach);
        b.onLoco = 0; b.hand = false;                              // (hand: a hand touched it during this period)
        if (b.asleep) continue;
        this._place(b);
        (b.atLoco ? fine : coarse).push(b);
        // how it has turned since the last period (its spin is part of its motion, see _step)
        const w = Math.hypot(b.wx, b.wy);
        if (w > 1e-4) {
          const a = w * dt / 2, sn = Math.sin(a) / w, dx = b.wx * sn, dy = b.wy * sn, dw = Math.cos(a), q = b.q;
          // q <- dq * q, dq = (dx, dy, 0, dw)
          const x = dw * q[0] + dx * q[3] + dy * q[2], y = dw * q[1] + dy * q[3] - dx * q[2], z = dw * q[2] + dx * q[1] - dy * q[0], ww = dw * q[3] - dx * q[0] - dy * q[1];
          const l = Math.hypot(x, y, z, ww) || 1;
          b.q = [x / l, y / l, z / l, ww / l];
        }
      }
      if (coarse.length) {
        const h = dt / K.coarse;
        for (let k = 0; k < K.coarse; k++) {
          for (const b of coarse) this._step(b, h, null, 1, 0, null);
          // every pair that has a ball stepped here in it, once
          for (let i = 0; i < balls.length; i++) for (let j = i + 1; j < balls.length; j++) if ((!balls[i].asleep && !balls[i].atLoco) || (!balls[j].asleep && !balls[j].atLoco)) this._pair(balls[i], balls[j]);
        }
      }
      for (const h of this._hands) if (h.t < 0.03) { h.x += h.vx * dt; h.y += h.vy * dt; h.z += h.vz * dt; h.t += dt; }   // a hand keeps moving between frames
    }
    _record(dt, loco) {
      const H = this.hits, m = this._meet;
      const b = m ? this.balls.find((q) => q.id === m.id) : this.balls.find((q) => q.onLoco > 0.02);
      if (!m) {
        if (!b) return;
        this._meet = { id: b.id, t0: loco.t, ball0: b.v0 !== undefined ? b.v0 : Math.hypot(b.vx, b.vy), loco0: loco.v, driving0: loco.driving, x: b.x, y: b.y, quiet: 0, peak: b.onLoco };
        return;
      }
      if (!b) { this._meet = null; return; }                       // the ball was taken away
      m.peak = Math.max(m.peak, b.onLoco); m.quiet = b.onLoco > 0.02 ? 0 : m.quiet + dt;
      if (m.quiet < 0.3 && loco.t - m.t0 < 3) return;
      const far = Math.hypot(b.x - m.x, b.y - m.y), sp = Math.hypot(b.vx, b.vy);
      const how = m.driving0 && loco.driving ? (far > 0.15 ? 'pushed it along' : 'kept pushing at it') : m.driving0 ? 'stopped at it' : loco.driving ? 'was set off by it' : 'was bumped by it';
      H.count++;
      H.last = `ball at ${m.ball0.toFixed(2)} m/s, loco at ${Math.abs(m.loco0).toFixed(2)} m/s: the loco ${how} (peak ${m.peak.toFixed(1)} N, the ball went ${far.toFixed(2)} m and has ${sp.toFixed(2)} m/s)`;
      H.log.unshift(H.last); if (H.log.length > 12) H.log.pop();
      this._meet = null;
    }

    // One step of the plant (dt, 0.2 ms). L: the loco now { x, y, th, vx, vy, wz, z0 (its underside above the real
    // floor), hl, hw (half its length and width), H (its height) }.
    // Returns the force of the balls on the loco, world frame: { fx, fy, mz } (the same object every time).
    sub(dt, L) {
      const out = this._out, fine = this._fine; out.fx = 0; out.fy = 0; out.mz = 0;
      if (!fine.length) return out;
      const c = Math.cos(L.th), s = Math.sin(L.th);
      for (let i = 0; i < fine.length; i++) { this._step(fine[i], dt, L, c, s, out); for (let k = i + 1; k < fine.length; k++) this._pair(fine[i], fine[k]); }
      return out;
    }

    // One ball, one step. L (with c, s = cos and sin of its heading): the loco, for a ball that is at it; out: where
    // its force on the loco is added.
    _step(b, dt, L, c, s, out) {
      const K = BALL;
      let Fx = 0, Fy = 0, Fz = -b.m * G;
      // ---- the loco: the nearest point of its box to the ball's centre, a spring and a damper along that line
      if (L) {
        const dx = b.x - L.x, dy = b.y - L.y, lx = c * dx + s * dy, ly = -s * dx + c * dy, lz = b.z - L.z0;
        const px = clamp(lx, -L.hl, L.hl), py = clamp(ly, -L.hw, L.hw), pz = clamp(lz, 0, L.H);
        let nx = lx - px, ny = ly - py, nz = lz - pz;
        const d = Math.hypot(nx, ny, nz);
        if (d < b.r && d > 1e-6) {
          nx /= d; ny /= d; nz /= d;
          const wx = c * nx - s * ny, wy = s * nx + c * ny, rx = c * px - s * py, ry = s * px + c * py;
          const vn = (b.vx - (L.vx - L.wz * ry)) * wx + (b.vy - (L.vy + L.wz * rx)) * wy + b.vz * nz;
          let pen = b.r - d;
          if (b.onLoco === 0 && b.v0 === undefined) { b.v0 = Math.hypot(b.vx, b.vy); this._bump(b, -vn, 'loco'); }      // its speed as they met
          if (pen > K.deep) { const o = pen - K.deep; b.x += wx * o; b.y += wy * o; b.z += nz * o; pen = K.deep; }
          const Fn = Math.min(K.fmax, Math.max(0, K.k * pen - K.c * vn));
          Fx += Fn * wx; Fy += Fn * wy; Fz += Fn * nz;
          out.fx -= Fn * wx; out.fy -= Fn * wy; out.mz += ry * Fn * wx - rx * Fn * wy;
          // on the roof (the line to it points up): a ball three times as wide as the loco does not stay there, it slips off
          // to the side it is on
          if (nz > 0.9) { const l = Math.hypot(lx, ly), ux = l > 1e-4 ? lx / l : 0, uy = l > 1e-4 ? ly / l : 1; Fx += 0.4 * Fn * (c * ux - s * uy); Fy += 0.4 * Fn * (s * ux + c * uy); }
          if (Fn > b.onLoco) b.onLoco = Fn;
        } else if (b.onLoco === 0) b.v0 = undefined;
      }
      // ---- its own motion. In the air it flies and keeps its spin. On the ground the floor grips it: friction at
      // the point it stands on (which moves at v - r * spin) turns sliding into rolling, and rolling slows down.
      b.vx += Fx / b.m * dt; b.vy += Fy / b.m * dt; b.vz += Fz / b.m * dt;
      if (b.ground) {
        const ux = b.vx - b.r * b.wy, uy = b.vy + b.r * b.wx, u = Math.hypot(ux, uy);
        if (u > 1e-9) {
          // the friction of this step as one push: at most mu m g for dt, and never more than what ends the sliding
          // (that much is u times the mass the sliding point feels, m / (1 + 1 / roll)), so any step length is stable
          const J = Math.min(K.mu * b.m * G * dt, u * b.m / (1 + 1 / K.roll)), jx = -J * ux / u, jy = -J * uy / u, I = K.roll * b.m * b.r * b.r;
          b.vx += jx / b.m; b.vy += jy / b.m;
          b.wx += b.r * jy / I; b.wy -= b.r * jx / I;
        }
        const v = Math.hypot(b.vx, b.vy), dv = b.crr * G * dt;
        if (v <= dv) { b.vx = 0; b.vy = 0; b.wx = 0; b.wy = 0; } else { const f = 1 - dv / v; b.vx *= f; b.vy *= f; b.wx *= f; b.wy *= f; }
      }
      b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      // ---- the floor, or the top it is over
      if (b.z - b.r <= b.sup) {
        b.z = b.sup + b.r;
        if (b.vz < -K.rest) { this._bump(b, -b.vz, 'floor'); b.vz = -K.e * b.vz; } else if (b.vz < 0) b.vz = 0;
        b.ground = true;
      } else b.ground = b.z - b.r < b.sup + 0.003;
      // ---- the room's boxes
      for (const o of b.near) {
        const top = o.kind === 'mesh' ? 1 : (o.hz !== undefined ? o.hz : 1);      // the mesh slice is only the foot of something taller
        const co = o._c, so = o._s, dx = b.x - o.cx, dy = b.y - o.cy, lx = co * dx + so * dy, ly = -so * dx + co * dy;
        const px = clamp(lx, -o.hx, o.hx), py = clamp(ly, -o.hy, o.hy), pz = clamp(b.z, 0, top);
        let nx = lx - px, ny = ly - py, nz = b.z - pz, pen;
        const d2 = nx * nx + ny * ny + nz * nz;
        if (d2 >= b.r * b.r) continue;
        const d = Math.sqrt(d2);
        if (d > 1e-6) { nx /= d; ny /= d; nz /= d; pen = b.r - d; }
        else {
          // its centre is inside the box: out through the nearest face (a wall: into the room)
          const ex = o.hx - Math.abs(lx), ey = o.hy - Math.abs(ly), ez = top - b.z;
          if (o.nx !== undefined) { nx = co * o.nx + so * o.ny; ny = -so * o.nx + co * o.ny; nz = 0; pen = o.hy * 2 + b.r; }
          else if (ez < ex && ez < ey) { nx = 0; ny = 0; nz = 1; pen = ez + b.r; }
          else if (ex < ey) { nx = lx < 0 ? -1 : 1; ny = 0; nz = 0; pen = ex + b.r; }
          else { nx = 0; ny = ly < 0 ? -1 : 1; nz = 0; pen = ey + b.r; }
        }
        const wx = co * nx - so * ny, wy = so * nx + co * ny;
        b.x += wx * pen; b.y += wy * pen; b.z += nz * pen;
        const vn = b.vx * wx + b.vy * wy + b.vz * nz;
        if (vn < 0) { const f = (1 + (vn < -K.rest ? K.eWall : 0)) * vn; b.vx -= f * wx; b.vy -= f * wy; b.vz -= f * nz; this._bump(b, -vn, o.kind === 'wall' || o.kind === 'fence' ? 'wall' : 'box'); }
        if (nz > 0.7) b.ground = true;                           // it lies on top of that box
      }
      // ---- the hands: each joint that is near is a small ball that will not give way, and that grips
      for (const h of b.hands) {
        let nx = b.x - h.x, ny = b.y - h.y, nz = h.pole ? 0 : b.z - h.z;
        const d = Math.hypot(nx, ny, nz), R = b.r + h.r;
        if (d >= R + 0.002 || d < 1e-6) continue;
        b.hand = true;                                             // (within 2 mm counts as touching: a ball that rests on a hand)
        if (d >= R) continue;
        nx /= d; ny /= d; nz /= d;
        const pen = R - d, hz = h.pole ? 0 : h.vz;
        b.x += nx * pen; b.y += ny * pen; b.z += nz * pen;
        const vn = (b.vx - h.vx) * nx + (b.vy - h.vy) * ny + (b.vz - hz) * nz;
        if (vn >= 0) continue;
        const jn = -(1 + (vn < -K.restHand ? K.eHand : 0)) * vn;   // the push along the line between them, per unit of mass
        if (vn < -K.restHand) this._bump(b, -vn, 'hand');
        b.vx += jn * nx; b.vy += jn * ny; b.vz += jn * nz;
        if (h.pole || vn < -K.restHand) continue;
        // grip (see muHand): what is left of their speed against each other is along the skin; it is taken away, up
        // to muHand times the push. So a ball stays on an open hand that is not too steep, and goes with it.
        const rx = b.vx - h.vx, ry = b.vy - h.vy, rz = b.vz - hz, rn = rx * nx + ry * ny + rz * nz;
        const tx = rx - rn * nx, ty = ry - rn * ny, tz = rz - rn * nz, vt = Math.hypot(tx, ty, tz);
        if (vt > 1e-9) { const g = Math.min(1, K.muHand * jn / vt); b.vx -= g * tx; b.vy -= g * ty; b.vz -= g * tz; b.wx *= 1 - g; b.wy *= 1 - g; }
      }
    }
    // Two balls (equal masses): they are moved apart and swap their speed along the line between them.
    _pair(b, o) {
      let nx = o.x - b.x, ny = o.y - b.y, nz = o.z - b.z;
      const d = Math.hypot(nx, ny, nz), R = b.r + o.r;
      if (d >= R || d < 1e-6) return;
      nx /= d; ny /= d; nz /= d;
      const pen = (R - d) / 2;
      b.x -= nx * pen; b.y -= ny * pen; b.z -= nz * pen; o.x += nx * pen; o.y += ny * pen; o.z += nz * pen;
      const vn = (o.vx - b.vx) * nx + (o.vy - b.vy) * ny + (o.vz - b.vz) * nz;
      if (vn < -BALL.rest) this._bump(b, -vn, 'ball');
      if (vn < 0) { const f = (1 + BALL.e) * vn / 2; b.vx += f * nx; b.vy += f * ny; b.vz += f * nz; o.vx -= f * nx; o.vy -= f * ny; o.vz -= f * nz; }
    }
  }

  N.mr = N.mr || {};
  N.mr.things = { BALL, Things };
})(typeof module !== 'undefined' ? (module.exports = require('../core/ns.js')) : (globalThis.NUDGY = globalThis.NUDGY || {}));
