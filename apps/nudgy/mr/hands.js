// Hand model for the mixed-reality page: tracked points (fingertips, a palm, a controller) -> the plant's `hand`.
// No THREE and no DOM here, so the Node tests can drive it through the real control loop.
//
// The loco is a box at the plant's pose: |bx| <= L/2, |by| <= W/2, 0 <= bz <= H in the body frame (x forward, y left,
// z up from the floor). All points are in the sim frame (x, y on the floor, z = height above the floor).
//
//  push : a point that crossed a side face pushes on that face (penalty spring, never pulls) and drags it sideways
//         by friction. A point that came in through the roof presses down and pushes by friction, as a toddler does.
//         All contributions are summed into one force (plant hand mode 'force').
//  hold : the thumb and another fingertip both touch the loco, on different faces (it is between them), or a
//         controller's grip button is pressed while it touches the loco. Nothing else takes hold: no pinch in the air,
//         no margin around the loco. The plant gets the same kind of spring the simulator's mouse grab uses; the
//         target follows the hand. Opening the fingers lets go.
//  lift : a hold whose hand rises. While the wheels are off the floor the heading follows the hand's rotation.
//  kick : a source marked `foot` (its points are the toe and the heel of a shoe) pushes like a fingertip does, with a
//         shoe's size and a leg's force. It never takes hold and never lifts.
(function (N) {
  const DEF = {
    rTip: 0.010,        // m, fingertip and palm contact radius
    rCtrl: 0.030,       // m, controller contact radius
    rFoot: 0.045,       // m, the toe and the heel of a shoe
    kFoot: 1500, cFoot: 20, fFootMax: 40,   // N/m, N s/m, N: a shoe is stiffer than a fingertip and a leg is stronger (EST)
    kPush: 300,         // N/m, side-face contact stiffness (the training pushes use 150-400)
    cPush: 8,           // N s/m
    fPushMax: 6,        // N
    muSide: 0.5,        // friction of a finger sliding along a side face
    kRoof: 300,         // N/m, how hard a hand resting on the roof presses per metre of penetration
    fRoofMax: 3,        // N (the training pushes press with 0-2.5 N)
    muRoof: 0.8,        // skin on ABS
    cFric: 20,          // N s/m, slope of the roof friction before it saturates
    releaseOpen: 0.020, // m, opening the fingers this much from the tightest they have been lets go...
    releaseTime: 0.04,  // s, ...once they have stayed open this long (tracking jitter must not drop the loco)
    lostTime: 0.25,     // s, a hand that tracking loses keeps its hold this long
    holdLost: 0.15,     // m, hand this far from the loco: the grasp is lost
    kHold: 450, cHold: 14, fHold: 6,   // the simulator's hold grab
    fCarry: 15,         // N, horizontal force limit while the loco is in the air
    kz: 250, cz: 12, fzMax: 8,
    liftDeadband: 0.008, // m, the hand must rise this much before the grasp lifts
  };
  const GRAB_FINGERS = ['index', 'middle', 'ring', 'pinky'];
  // A hand held out flat is something the loco can stand on (palm up or back of the hand up, it does not matter).
  const PLAT = {
    onTilt: 0.60,   // rad (34 deg): flatter than this, the loco can be put on it
    maxTilt: 0.80,  // rad (46 deg): steeper than this it is no longer a place to stand (the loco has slid off before)
    step: 0.03,     // m: the loco comes onto a hand that is at most this far above its underside
    clear: 0.04,    // m: and that is at least this far above what the loco stands on now (a hand lying on the floor is not a lift)
    inPlane: 0.03,  // m: fingertips this close to the palm's plane are part of the platform
  };
  // j: sim-frame points [x, y, z]: the wrist, the index, middle and little finger's knuckles, the middle fingertip.
  // r: half the hand's thickness (the joints are in its middle). Returns null when the hand is too steep, else the
  // platform: a rectangle { cx, cy, ang, hx, hy } from the wrist to the fingertips (to the knuckles when the fingers
  // are curled), its height z at the centre, its unit normal (nx, ny, nz; nz > 0) and its tilt in rad.
  function palmPlatform(j, r = 0.012) {
    const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    const u = sub(j.index, j.wrist), v = sub(j.pinky, j.wrist);
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const l = Math.hypot(n[0], n[1], n[2]);
    if (!(l > 1e-6)) return null;
    n = n.map((c) => (n[2] < 0 ? -c : c) / l);
    const tilt = Math.acos(Math.min(1, n[2]));
    if (!(tilt <= PLAT.maxTilt)) return null;
    const t = sub(j.tip, j.wrist), end = Math.abs(t[0] * n[0] + t[1] * n[1] + t[2] * n[2]) < PLAT.inPlane ? j.tip : j.middle;
    const dx = end[0] - j.wrist[0], dy = end[1] - j.wrist[1], len = Math.hypot(dx, dy);
    if (!(len > 0.03)) return null;
    const cx = (j.wrist[0] + end[0]) / 2, cy = (j.wrist[1] + end[1]) / 2;
    const z = j.wrist[2] - (n[0] * (cx - j.wrist[0]) + n[1] * (cy - j.wrist[1])) / n[2] + r;
    return { cx, cy, ang: Math.atan2(dy, dx), hx: len / 2 + 0.005, hy: Math.hypot(j.index[0] - j.pinky[0], j.index[1] - j.pinky[1]) / 2 + 0.012, z, nx: n[0], ny: n[1], nz: n[2], tilt };
  }
  // The platform's height under the floor point (x, y): it is a tilted plane.
  const platZ = (q, x, y) => q.z - (q.nx * (x - q.cx) + q.ny * (y - q.cy)) / q.nz;
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  class HandModel {
    constructor(P, cfg = {}) {
      this.P = P;
      this.cfg = Object.assign({}, DEF, cfg);
      this.reset();
    }
    reset() {
      this.pts = new Map();   // "source:point" -> { x, y, z, vx, vy, vz, t, face, out }
      this.grasp = null; this.dropped = null;    // dropped: why the last hold ended (for the log), { id, why, ... }
      this.info = { mode: 'none', fx: 0, fy: 0, fz: 0, contact: false, newContact: false };
    }

    // Body-frame coordinates of a sim-frame point.
    _body(pl, p) {
      const c = Math.cos(pl.th), s = Math.sin(pl.th);
      const rx = p.x - pl.x, ry = p.y - pl.y;
      const zVis = Math.max(0, pl.z + this.P.m * this.P.g / N.Plant.K_FLOOR);
      return { bx: c * rx + s * ry, by: -s * rx + c * ry, bz: p.z - zVis, rx, ry };
    }
    // Depth of a body-frame point behind each face of the box grown by r (positive = inside that face).
    _depths(b, r) {
      const P = this.P;
      return { xp: P.L / 2 + r - b.bx, xn: P.L / 2 + r + b.bx, yp: P.W / 2 + r - b.by, yn: P.W / 2 + r + b.by, top: P.H + r - b.bz, bot: b.bz + r };
    }

    // `sources`: [{ id, points: [{ name, x, y, z }], grip?, yaw?, noHold?, plat?, foot? }] sampled at time t (s). Call
    // once per control period. A source with noHold can push but not take hold (its pinch is doing something else);
    // a foot never takes hold.
    update(pl, sources, t) {
      const C = this.cfg, P = this.P;
      const lifted = pl._floorF < 0.3 * P.m * P.g;
      const seen = new Set();
      const live = [];
      for (const src of sources || []) {
        for (const p of src.points) {
          const key = src.id + ':' + p.name;
          seen.add(key);
          let st = this.pts.get(key);
          if (!st) { st = { x: p.x, y: p.y, z: p.z, vx: 0, vy: 0, vz: 0, t, face: null, fresh: true }; this.pts.set(key, st); }
          else if (t > st.t) {
            const dt = t - st.t;
            st.vx = 0.6 * st.vx + 0.4 * (p.x - st.x) / dt; st.vy = 0.6 * st.vy + 0.4 * (p.y - st.y) / dt; st.vz = 0.6 * st.vz + 0.4 * (p.z - st.z) / dt;
            st.x = p.x; st.y = p.y; st.z = p.z; st.t = t; st.fresh = false;
          }
          st.r = src.foot ? C.rFoot : p.name === 'ctrl' ? C.rCtrl : C.rTip; st.foot = !!src.foot;
          st.b = this._body(pl, st);
          st.d = this._depths(st.b, st.r);
          st.inside = st.d.xp > 0 && st.d.xn > 0 && st.d.yp > 0 && st.d.yn > 0 && st.d.top > 0 && st.d.bot > 0;
          // Touching = the point is inside the box grown by its radius. `face` is the face it came in through: the
          // one it was outside of a period ago. A point that appears inside (tracking came back, or a grasp just
          // ended) does not count as touching until it has left the box and come back.
          if (!st.inside) st.face = null;
          else if (!st.face) {
            st.face = 'ignore';
            if (!st.fresh && st.dPrev && !st.wasInside) {
              let worst = 0;
              for (const f of ['xp', 'xn', 'yp', 'yn', 'top']) if (st.dPrev[f] < worst) { worst = st.dPrev[f]; st.face = f; }
            }
          }
          live.push({ src, name: p.name, st });
        }
      }
      for (const key of [...this.pts.keys()]) if (!seen.has(key)) this.pts.delete(key);

      this._updateGrasp(pl, sources || [], t);
      let info;
      if (this.grasp) info = this._applyGrasp(pl, lifted, (sources || []).find((q) => q.id === this.grasp.id));
      else info = this._applyPush(pl, live);
      // remember which side of each face every point was on, for the next entry
      for (const { st } of live) { st.dPrev = st.d; st.wasInside = st.inside; }
      info.newContact = info.contact && !this.info.contact;
      this.info = info;
      return info;
    }

    _point(src, name) { return this.pts.get(src.id + ':' + name); }

    // The plant's height reference changed by dz (the loco moved onto or off a surface): shift what is remembered.
    rebase(dz) {
      for (const st of this.pts.values()) st.z -= dz;
      if (this.grasp) { this.grasp.zHand0 -= dz; this.grasp.z0 -= dz; if (this.grasp.last) this.grasp.last.z -= dz; }
    }

    _updateGrasp(pl, sources, t) {
      const C = this.cfg, P = this.P;
      if (this.grasp) {
        const g = this.grasp, src = sources.find((s) => s.id === g.id);
        const dt = Math.max(0, t - g.t); g.t = t;
        const a = src && this._point(src, g.ctrl ? 'ctrl' : 'thumb'), b = g.ctrl ? a : src && this._point(src, g.finger);
        let drop = false, why = null, ap = null, away = null;
        if (!a || !b) {
          // tracking dropped out: keep hold of it for a moment, where the hand last was
          g.lostT += dt; g.have = false;
          drop = g.lostT > C.lostTime; why = 'lost';
        } else {
          g.lostT = 0; g.have = true;
          if (g.ctrl) { drop = !src.grip; why = 'grip'; }
          else {
            ap = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
            // the tightest they have been, but never tighter than the loco is wide where they hold it: nothing real stops tracked fingers,
            // they close through it, and opening back to its width is still holding it (Marek's run, 2026-12-04: 7 mm, then 44 mm, and it fell)
            g.minAp = Math.max(Math.min(g.minAp, ap), (g.across || 0) - 0.01);
            // let go: the fingers opened from the tightest they have been, and stayed open for a moment
            if (ap > g.minAp + C.releaseOpen) { g.openT += dt; drop = g.openT >= C.releaseTime; why = 'opened'; } else g.openT = 0;
          }
          const m = this._mid(src, g);
          away = Math.hypot(m.x - pl.x, m.y - pl.y);
          if (away > C.holdLost + P.L / 2) { drop = true; why = 'far'; }
        }
        if (drop) {
          this.dropped = { id: g.id, finger: g.finger || 'grip', why, t, ap, minAp: g.minAp, away, lifting: !!g.lifting };
          // fingers that are still inside the box must not shove it away: they count again once they have left it
          if (src) for (const p of src.points) { const st = this._point(src, p.name); if (st) st.face = st.inside ? 'ignore' : null; }
          this.grasp = null;
        }
        return;
      }
      for (const src of sources) {
        if (src.noHold || src.foot) continue;
        const ctrl = this._point(src, 'ctrl');
        let g = null;
        const touches = (st) => !!st && st.inside && st.face !== null && st.face !== 'ignore';
        // how wide the loco is between the two faces held: across it (side to side, end to end, roof to floor), else the narrower way
        const across = (a, b) => { const k = [a, b].sort().join(); return k === 'yn,yp' ? P.W : k === 'xn,xp' ? P.L : k === 'bot,top' ? P.H : Math.min(P.L, P.W); };
        if (ctrl) {
          if (src.grip && ctrl.inside) g = { id: src.id, ctrl: true, minAp: 0 };
        } else {
          // the thumb touches one face and a finger touches another: the loco is between them
          const th = this._point(src, 'thumb');
          if (touches(th)) for (const fn of GRAB_FINGERS) {
            const f = this._point(src, fn);
            if (touches(f) && f.face !== th.face) { g = { id: src.id, finger: fn, minAp: Math.hypot(th.x - f.x, th.y - f.y, th.z - f.z), across: across(th.face, f.face) }; break; }
          }
        }
        if (!g) continue;
        const m = this._mid(src, g), b = this._body(pl, m);
        Object.assign(g, { t, openT: 0, lostT: 0, have: true, gx: clamp(b.bx, -P.L / 2, P.L / 2), gy: clamp(b.by, -P.W / 2, P.W / 2),
          zHand0: m.z, z0: pl.z, lifting: false, yaw: 0 });
        g.yaw = this._yaw(src, g);
        this.grasp = g;
        return;
      }
    }
    _mid(src, g) {
      if (g.ctrl) return this._point(src, 'ctrl');
      const a = this._point(src, 'thumb'), b = this._point(src, g.finger);
      return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2, vx: (a.vx + b.vx) / 2, vy: (a.vy + b.vy) / 2, vz: (a.vz + b.vz) / 2 };
    }
    // Which way the hand points, for turning the loco in the air. The palm -> fingertips direction is steady even
    // when thumb and finger touch; without a palm point, the thumb -> finger direction while they are apart.
    _yaw(src, g) {
      if (g.ctrl) return src.yaw || 0;
      const a = this._point(src, 'thumb'), b = this._point(src, g.finger), palm = this._point(src, 'palm');
      if (palm) return Math.atan2((a.y + b.y) / 2 - palm.y, (a.x + b.x) / 2 - palm.x);
      return Math.hypot(b.x - a.x, b.y - a.y) > 0.03 ? Math.atan2(b.y - a.y, b.x - a.x) : g.yaw;
    }

    _applyGrasp(pl, lifted, src) {
      const C = this.cfg, g = this.grasp;
      let m, yaw = g.yaw;
      if (g.have) { m = this._mid(src, g); yaw = this._yaw(src, g); g.last = { x: m.x, y: m.y, z: m.z }; }
      else m = Object.assign({ vx: 0, vy: 0, vz: 0 }, g.last);
      const rise = m.z - g.zHand0;
      if (rise > C.liftDeadband) g.lifting = true;
      const h = { mode: 'spring', gx: g.gx, gy: g.gy, tx: m.x, ty: m.y, tvx: m.vx, tvy: m.vy,
        k: C.kHold, c: C.cHold, fmax: lifted ? C.fCarry : C.fHold, fz: 0, tz: null, kz: C.kz, cz: C.cz, fmaxz: C.fzMax };
      if (g.lifting) { h.tz = Math.max(g.z0 - 0.002, g.z0 + rise); h.tvz = m.vz; }
      pl.hand = h;
      if (lifted) { pl.th += wrap(yaw - g.yaw); pl.wz = 0; }
      g.yaw = yaw;
      return { mode: lifted ? 'lift' : 'hold', fx: 0, fy: 0, fz: 0, contact: true, held: g.id };
    }

    _applyPush(pl, live) {
      const C = this.cfg, P = this.P;
      const c = Math.cos(pl.th), s = Math.sin(pl.th);
      let Fx = 0, Fy = 0, Fz = 0, Mz = 0, roof = false, any = false, foot = false;
      for (const { st } of live) {
        if (!st.inside || st.face === 'ignore') continue;
        const depth = st.d[st.face];
        // velocity of the point relative to the body surface under it (world frame)
        const sx = pl.vx - pl.wz * st.b.ry, sy = pl.vy + pl.wz * st.b.rx;
        const rvx = st.vx - sx, rvy = st.vy - sy;
        let fx = 0, fy = 0, fz = 0;
        if (st.face === 'top') {
          fz = -Math.min(C.fRoofMax, C.kRoof * depth);
          fx = C.cFric * rvx; fy = C.cFric * rvy;
          const mag = Math.hypot(fx, fy), lim = C.muRoof * -fz;
          if (mag > lim) { fx *= lim / mag; fy *= lim / mag; }
          roof = true;
        } else {
          // inward normal of the face, in the world frame
          const nb = st.face === 'xp' ? [-1, 0] : st.face === 'xn' ? [1, 0] : st.face === 'yp' ? [0, -1] : [0, 1];
          const nx = c * nb[0] - s * nb[1], ny = s * nb[0] + c * nb[1];
          const vn = rvx * nx + rvy * ny;
          const Fn = st.foot ? clamp(C.kFoot * depth + C.cFoot * vn, 0, C.fFootMax) : clamp(C.kPush * depth + C.cPush * vn, 0, C.fPushMax);
          if (Fn <= 0) continue;
          if (st.foot) foot = true;
          const tx = -ny, ty = nx;
          const Ft = C.muSide * Fn * Math.tanh((rvx * tx + rvy * ty) / 0.02);
          fx = Fn * nx + Ft * tx; fy = Fn * ny + Ft * ty;
        }
        Fx += fx; Fy += fy; Fz += fz; Mz += st.b.rx * fy - st.b.ry * fx; any = true;
      }
      if (!any) { pl.hand = { mode: 'none' }; return { mode: 'none', fx: 0, fy: 0, fz: 0, contact: false }; }
      // one force at the point that reproduces the net yaw moment
      let gx = 0, gy = 0;
      const F2 = Fx * Fx + Fy * Fy;
      if (F2 > 1e-4) {
        let wx = Mz * Fy / F2, wy = -Mz * Fx / F2;
        const arm = Math.hypot(wx, wy), lim = P.L / 2;
        if (arm > lim) { wx *= lim / arm; wy *= lim / arm; }
        gx = c * wx + s * wy; gy = -s * wx + c * wy;
      }
      pl.hand = { mode: 'force', gx, gy, fx: Fx, fy: Fy, fz: Fz };
      return { mode: roof ? 'roof' : 'push', fx: Fx, fy: Fy, fz: Fz, contact: true, foot };
    }
  }

  N.mr = N.mr || {};
  N.mr.hands = { DEF, HandModel, PLAT, palmPlatform, platZ };
})(typeof module !== 'undefined' ? (module.exports = require('../core/ns.js')) : (globalThis.NUDGY = globalThis.NUDGY || {}));
