// Nudgy plant model: battery + H-bridge + DC motor + spur gearbox + driven axle with tyre slip + planar rigid body
// with lift height + spring-damper contacts with obstacles + a "hand" that can push, hold and lift.
//
// Frames: world x/y on the floor, z up. Body frame: x forward (chimney end), y left. Origin = body centre.
// The driven axle sits at body x = P.xDriven (the rear axle, under the cab).
// Signs: duty > 0 drives forward; motor speed wm > 0 means the wheels turn so the loco moves forward.
//
// Integration (dt ~ 0.2 ms):
//  * motor current: exact exponential step of L di/dt = v - R i - E (stable for any dt)
//  * tyre longitudinal force: linearly implicit in the slip velocity (the tanh slip curve is stiff)
//  * everything else: semi-implicit Euler
(function (N) {
  const sgnS = (v, eps) => Math.tanh(v / eps);

  class Plant {
    constructor(P, world) {
      this.P = P;
      this.world = world || { obstacles: [] };
      this.hand = { mode: 'none' };
      this.reset();
    }

    reset(x = 0, y = 0, th = 0) {
      this.t = 0;
      this.x = x; this.y = y; this.th = th;
      this.vx = 0; this.vy = 0; this.wz = 0;
      this.z = -this.P.m * this.P.g / Plant.K_FLOOR; this.vz = 0; // resting on the floor
      this.wm = 0; this.thm = 0; this.i = 0;
      this.F = 0;            // driven-axle tyre force on the body (body x)
      this.vAB = 0;          // motor terminal voltage A-B
      this.vbus = this.P.cells * this.P.vocCell;
      this.coast = true;
      this.duty = 0;
      this._contactAlong = 0; this._handAlong = 0; this._handZ = 0; this._floorF = this.P.m * this.P.g;
    }

    get heading() { return [Math.cos(this.th), Math.sin(this.th)]; }
    // body-frame velocities
    get v() { return this.vx * Math.cos(this.th) + this.vy * Math.sin(this.th); }
    get vl() { return -this.vx * Math.sin(this.th) + this.vy * Math.cos(this.th); }
    get wheelSpeed() { return this.wm * this.P.r / this.P.Ng; }

    step(dt, cmd) {
      const P = this.P;
      this.coast = !!cmd.coast;
      this.duty = Math.max(-1, Math.min(1, cmd.duty || 0));
      const c = Math.cos(this.th), s = Math.sin(this.th);

      // ---------- vertical: floor reaction ----------
      const zc = this.z;
      let Ff = 0;
      if (zc < 0) Ff = Math.max(0, -Plant.K_FLOOR * zc - Plant.C_FLOOR * this.vz);
      this._floorF = Ff;
      const Nd = P.fracDriven * Ff, Nr = (1 - P.fracDriven) * Ff;
      // floor under the driven axle: a patch (carpet zone, door threshold) or the base floor
      const fl = this._floorAt(this.x + c * P.xDriven, this.y + s * P.xDriven);
      const mu = fl.mu, crr = fl.crr;
      this._floorMu = mu;

      // ---------- external forces (world frame) ----------
      let Fx = 0, Fy = 0, Mz = 0, Fz = 0;
      // hand
      const h = this.hand;
      this._handAlong = 0; this._handZ = 0;
      if (h.mode === 'spring' || h.mode === 'force') {
        const gx = h.gx || 0, gy = h.gy || 0;
        const rx = c * gx - s * gy, ry = s * gx + c * gy;
        let hx = 0, hy = 0, hz = 0;
        if (h.mode === 'spring') {
          // the hand target moves continuously at the hand's velocity between driver updates
          if (h.tvx) h.tx += h.tvx * dt;
          if (h.tvy) h.ty += h.tvy * dt;
          if (h.tvz && h.tz !== undefined && h.tz !== null) h.tz += h.tvz * dt;
          const px = this.x + rx, py = this.y + ry;
          const pvx = this.vx - this.wz * ry, pvy = this.vy + this.wz * rx;
          hx = h.k * (h.tx - px) + h.c * ((h.tvx || 0) - pvx);
          hy = h.k * (h.ty - py) + h.c * ((h.tvy || 0) - pvy);
          const mag = Math.hypot(hx, hy);
          if (mag > h.fmax) { hx *= h.fmax / mag; hy *= h.fmax / mag; }
          if (h.tz !== undefined && h.tz !== null) {
            hz = (h.kz || 200) * (h.tz - this.z) + (h.cz || 10) * ((h.tvz || 0) - this.vz);
            hz = Math.max(-(h.fmaxz || 8), Math.min(h.fmaxz || 8, hz));
          }
          hz += h.fz || 0; // e.g. a toddler pressing down on the roof while pushing (negative = down)
          Mz += -(h.crot || 0.004) * this.wz; // a gripping hand resists twisting
        } else {
          hx = h.fx || 0; hy = h.fy || 0; hz = h.fz || 0;
        }
        Fx += hx; Fy += hy; Fz += hz; Mz += rx * hy - ry * hx;
        this._handAlong = hx * c + hy * s;
        this._handZ = hz;
      }
      // contacts
      const ca = this._contacts(c, s);
      Fx += ca.fx; Fy += ca.fy; Mz += ca.mz;
      this._contactAlong = ca.fx * c + ca.fy * s;

      // body-frame components of external forces
      const v = this.vx * c + this.vy * s, vl = -this.vx * s + this.vy * c;
      let Fox = Fx * c + Fy * s;
      let Foy = -Fx * s + Fy * c;
      // rolling resistance (both axles)
      Fox += -crr * Ff * sgnS(v, 0.01);
      // lateral tyre forces at each axle (non-holonomic wheels, sliding when overcome)
      const xd = P.xDriven, xo = -P.xDriven;        // driven and free axle positions (body x)
      const Fld = -mu * Nd * sgnS(vl + this.wz * xd, 0.01);
      const Flo = -mu * Nr * sgnS(vl + this.wz * xo, 0.01);
      Foy += Fld + Flo;
      Mz += xd * Fld + xo * Flo;

      // ---------- electrical ----------
      const vocB = P.cells * P.vocCell;
      const rB = P.cells * P.rIntCell + P.ronRev;
      this.thm += this.wm * dt;
      const E = P.Ke * this.wm * (1 + P.rippleFrac * Math.sin(P.ripplePerRev * this.thm));
      if (!this.coast) {
        const d = this.duty, ad = Math.abs(d);
        // averaged synchronous bridge: the motor sees d*Vbus; the loop resistance includes the FETs and the shunt,
        // the battery resistance is reflected through the duty cycle (I_batt = |d| * I_motor).
        const Rl = P.R + P.ronN + P.ronP + P.rShunt * ad + rB * ad * ad;
        const iss = (d * vocB - E) / Rl;
        this.i = iss + (this.i - iss) * Math.exp(-dt * Rl / P.Lm);
        this.vbus = vocB - rB * d * this.i;
        this.vAB = d * this.vbus;
      } else {
        // all FETs off. Inductive current freewheels into the supply through the body diodes until it reaches 0.
        // With i = 0 the terminals just show the back-EMF (unless it exceeds the supply + 2 diodes).
        const vcl = this.vbus + 2 * P.diodeV;
        if (this.i !== 0) {
          const vab = -Math.sign(this.i) * vcl;
          const iss = (vab - E) / P.R;
          const inew = iss + (this.i - iss) * Math.exp(-dt * P.R / P.Lm);
          this.i = (Math.sign(inew) !== Math.sign(this.i)) ? 0 : inew;
          this.vAB = this.i === 0 ? E : vab;
        } else if (Math.abs(E) > vcl) {
          const vab = Math.sign(E) * vcl;
          const iss = (vab - E) / P.R;
          this.i = iss + (0 - iss) * Math.exp(-dt * P.R / P.Lm);
          this.vAB = vab;
        } else {
          this.vAB = E;
        }
        this.vbus = vocB; // no battery current while coasting (the bulk capacitor absorbs the freewheel pulse)
      }

      // ---------- drivetrain + body longitudinal (implicit in tyre slip) ----------
      const Jtot = P.Jm + P.Jg + P.Jw / (P.Ng * P.Ng);
      const kq = P.Ng / P.r;                 // motor rad per metre of wheel travel
      const Mw = Jtot * kq * kq;             // drivetrain inertia seen at the tyre surface (kg)
      const tm = P.Kt * this.i;
      const tf = (P.motFricC + P.gearFric) * sgnS(this.wm, 3.0) + P.motVisc * this.wm;
      const tLoss = (1 - P.eta) * Math.abs(this.F / kq) * sgnS(this.wm, 3.0);
      const vw = this.wm / kq;
      const slip = vw - v;
      const m = P.m;
      let Fnew = 0;
      if (Nd > 1e-6) {
        const vs = 0.02;
        const Fmax = mu * Nd;
        const th = Math.tanh(slip / vs);
        const F0 = Fmax * th;
        const k = Fmax / vs * (1 - th * th) + 1e-9;
        const A = kq * (tm - tf - tLoss) / Mw - Fox / m;
        const B = 1 / Mw + 1 / m;
        const ds = dt * (A - B * F0) / (1 + dt * B * k);
        Fnew = Math.max(-Fmax, Math.min(Fmax, F0 + k * ds));
      }
      this.F = Fnew;
      this.wm += dt * kq * (kq * (tm - tf - tLoss) - Fnew) / Mw;

      // ---------- body planar + vertical ----------
      const ax_b = (Fnew + Fox) / m, ay_b = Foy / m;
      this.vx += dt * (c * ax_b - s * ay_b);
      this.vy += dt * (s * ax_b + c * ay_b);
      const Iz = m * (P.L * P.L + P.W * P.W) / 12;
      this.wz += dt * Mz / Iz;
      this.vz += dt * ((Fz + Ff) / m - P.g);
      this.x += dt * this.vx;
      this.y += dt * this.vy;
      this.th += dt * this.wz;
      this.z += dt * this.vz;
      this.t += dt;
    }

    _floorAt(px, py) {
      const pa = this.world.patches;
      if (pa) {
        for (const q of pa) {
          const co = Math.cos(q.ang || 0), so = Math.sin(q.ang || 0);
          const qx = co * (px - q.cx) + so * (py - q.cy), qy = -so * (px - q.cx) + co * (py - q.cy);
          if (Math.abs(qx) < q.hx && Math.abs(qy) < q.hy) return q;
        }
      }
      return this.P;
    }

    _contacts(c, s) {
      const P = this.P;
      let fx = 0, fy = 0, mz = 0;
      const obs = this.world.obstacles;
      if (!obs || !obs.length) return { fx, fy, mz };
      const Lh = P.L / 2, Wh = P.W / 2;
      const zBottom = this.z + 0.004; // body underside clearance
      const corners = [[Lh, Wh], [Lh, -Wh], [-Lh, -Wh], [-Lh, Wh]];
      for (const o of obs) {
        if (zBottom > (o.hz !== undefined ? o.hz : 1)) continue; // lifted above it
        const co = Math.cos(o.ang || 0), so = Math.sin(o.ang || 0);
        const k = o.k || 3000, cd = o.c || 15, mu = o.mu !== undefined ? o.mu : 0.3;
        const apply = (px, py, nx, ny, depth) => {
          // px,py: contact point (world); n: direction of force on the body
          const rx = px - this.x, ry = py - this.y;
          const pvx = this.vx - this.wz * ry, pvy = this.vy + this.wz * rx;
          const vn = pvx * nx + pvy * ny;
          const Fn = Math.max(0, k * depth - cd * vn);
          if (Fn <= 0) return;
          let tvx = pvx - vn * nx, tvy = pvy - vn * ny;
          const tv = Math.hypot(tvx, tvy);
          let ftx = 0, fty = 0;
          if (tv > 1e-9) { const f = -mu * Fn * Math.tanh(tv / 0.01) / tv; ftx = f * tvx; fty = f * tvy; }
          const cx = Fn * nx + ftx, cy = Fn * ny + fty;
          fx += cx; fy += cy; mz += rx * cy - ry * cx;
        };
        // body corners inside the obstacle
        for (const [bx, by] of corners) {
          const px = this.x + c * bx - s * by, py = this.y + s * bx + c * by;
          const qx = co * (px - o.cx) + so * (py - o.cy), qy = -so * (px - o.cx) + co * (py - o.cy);
          const dx = o.hx - Math.abs(qx), dy = o.hy - Math.abs(qy);
          if (dx > 0 && dy > 0) {
            let nlx, nly, depth;
            if (dx < dy) { nlx = Math.sign(qx) || 1; nly = 0; depth = dx; } else { nlx = 0; nly = Math.sign(qy) || 1; depth = dy; }
            apply(px, py, co * nlx - so * nly, so * nlx + co * nly, depth);
          }
        }
        // obstacle corners inside the body
        for (const [ox, oy] of [[o.hx, o.hy], [o.hx, -o.hy], [-o.hx, -o.hy], [-o.hx, o.hy]]) {
          const px = o.cx + co * ox - so * oy, py = o.cy + so * ox + co * oy;
          const qx = c * (px - this.x) + s * (py - this.y), qy = -s * (px - this.x) + c * (py - this.y);
          const dx = Lh - Math.abs(qx), dy = Wh - Math.abs(qy);
          if (dx > 0 && dy > 0) {
            // push the body away from the corner: along -outward normal of the body face nearest the corner
            let nbx, nby, depth;
            if (dx < dy) { nbx = -(Math.sign(qx) || 1); nby = 0; depth = dx; } else { nbx = 0; nby = -(Math.sign(qy) || 1); depth = dy; }
            apply(px, py, c * nbx - s * nby, s * nbx + c * nby, depth);
          }
        }
      }
      return { fx, fy, mz };
    }

    // Ground truth for the teacher, the metrics and the viewer (the NN never sees this).
    truth() {
      const P = this.P;
      return {
        t: this.t,
        v: this.v,
        wheelSpeed: this.wheelSpeed,
        slip: this.wheelSpeed - this.v,
        floorForce: this._floorF,
        lifted: this._floorF < 0.3 * P.m * P.g,
        contactAlong: this._contactAlong,
        handAlong: this._handAlong,
        handActive: this.hand.mode !== 'none',
        handZ: this._handZ,
        i: this.i,
        wm: this.wm,
        vbus: this.vbus,
        z: this.z,
      };
    }
  }
  Plant.K_FLOOR = 4000;  // N/m (whole body on the floor)
  Plant.C_FLOOR = 40;    // N s/m

  N.Plant = Plant;
})(typeof module !== 'undefined' ? (module.exports = require('./ns.js')) : (globalThis.NUDGY = globalThis.NUDGY || {}));
