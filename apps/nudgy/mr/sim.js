// The simulation behind the mixed-reality page: the unchanged core (plant, sensors, pre-processing, controller,
// supervisor) stepped in real time, with the room and the tracked hands plugged into the plant. No THREE, no DOM.
(function (N) {
  const PERIOD = 0.01, MAX_STEPS = 5, NEAR = 0.3, NONE = [];
  const UNSTICK = 0.02;    // m: the loco this deep in something is not a contact any more, it is inside it
  const REST = 0.006;      // m: the plant this close to its floor is standing on it
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

  // The sensors' noise. The same generator as N.rng (core/rng.js: mulberry32, the same numbers for the same seed),
  // but one whose place in its sequence can be read and set: with two players a simulation carries on from
  // another headset's (capture.js), and the core's generator keeps that to itself.
  function openRng(seed) {
    let a = (seed >>> 0) || 0x9e3779b9, spare = null;
    const r = {
      next() {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      },
      normal(mu = 0, sigma = 1) {
        if (spare !== null) { const s = spare; spare = null; return mu + sigma * s; }
        let u, v, s;
        do { u = 2 * r.next() - 1; v = 2 * r.next() - 1; s = u * u + v * v; } while (s >= 1 || s === 0);
        const f = Math.sqrt(-2 * Math.log(s) / s);
        spare = v * f;
        return mu + sigma * u * f;
      },
      state() { return [a, spare]; },
      setState(st) { if (Array.isArray(st) && Number.isFinite(st[0])) { a = st[0] >>> 0; spare = Number.isFinite(st[1]) ? st[1] : null; } },
    };
    return r;
  }

  // How the loco's box overlaps an obstacle's, or null: { dx, dy } the way out and `depth` how far. For a box that is a
  // wall (it has nx, ny: the way into the room) the way out is always into the room, however deep the loco is in it.
  function overlap(x, y, th, hl, hw, o) {
    const ca = Math.cos(th), sa = Math.sin(th), cb = Math.cos(o.ang || 0), sb = Math.sin(o.ang || 0);
    const dx = x - o.cx, dy = y - o.cy;
    let best = Infinity, bx = 0, by = 0;
    for (const [ax, ay] of [[ca, sa], [-sa, ca], [cb, sb], [-sb, cb]]) {
      const ra = hl * Math.abs(ca * ax + sa * ay) + hw * Math.abs(-sa * ax + ca * ay);
      const rb = o.hx * Math.abs(cb * ax + sb * ay) + o.hy * Math.abs(-sb * ax + cb * ay);
      const d = dx * ax + dy * ay, ov = ra + rb - Math.abs(d);
      if (ov <= 0) return null;
      if (ov < best) { best = ov; const sg = d < 0 ? -1 : 1; bx = ax * sg; by = ay * sg; }
    }
    if (o.nx === undefined) return { dx: bx, dy: by, depth: best };
    // a wall: how far the loco's deepest corner is behind the wall's face
    const fx = o.cx + o.nx * o.hy, fy = o.cy + o.ny * o.hy;
    let pen = 0;
    for (const [lx, ly] of [[hl, hw], [hl, -hw], [-hl, -hw], [-hl, hw]]) pen = Math.max(pen, -((x + ca * lx - sa * ly - fx) * o.nx + (y + sa * lx + ca * ly - fy) * o.ny));
    return { dx: o.nx, dy: o.ny, depth: best < UNSTICK ? best : pen };       // a graze at the wall's end is still just a contact
  }
  function inPolygon(poly, x, y) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i], b = poly[j];
      if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
    }
    return inside;
  }
  // open-circuit volts per cell; "fresh" is the design value
  const BATTERIES = { fresh: N.design.battery.voc_fresh_V, mid: 1.3, low: 1.1 };

  class Sim {
    constructor(opts = {}) {
      this.opts = Object.assign({ floor: 'wood', battery: 'fresh', ctrl: 'int8', net: null, seed: 1 }, opts);
      this.room = new N.mr.room.Room();
      this.stats = new N.mr.Stats();
      this.P = N.params.nominal(this.opts.floor);       // the datasheet unit, no randomisation
      this.world = { obstacles: [], patches: [] };
      this.plant = new N.Plant(this.P, this.world);
      this.hands = new N.mr.hands.HandModel(this.P);
      // Balls (things.js). The plant only knows boxes that stand still, so the balls come in beside them: each of the
      // plant's own steps asks the balls for their force on the loco and adds it to the plant's contact forces. The
      // plant file is not changed; this object's contact function is wrapped. No ball: nothing is different.
      this.things = new N.mr.things.Things(this.room);
      {
        const pl = this.plant, contacts = pl._contacts, L = { x: 0, y: 0, th: 0, vx: 0, vy: 0, wz: 0, z0: 0, hl: this.P.L / 2, hw: this.P.W / 2, H: this.P.H };
        pl._contacts = (c, s) => {
          const r = contacts.call(pl, c, s);
          if (!this.things.balls.length) return r;
          L.x = pl.x; L.y = pl.y; L.th = pl.th; L.vx = pl.vx; L.vy = pl.vy; L.wz = pl.wz; L.z0 = this.baseZ + pl.z;
          const f = this.things.sub(this.loop.dt, L);
          r.fx += f.fx; r.fy += f.fy; r.mz += f.mz;
          return r;
        };
      }
      this.teacher = new N.Teacher();
      this.sup = new N.Supervisor();
      this._sources = []; this._srcT = 0; this._acc = 0;
      this.baseZ = 0;          // height of what the loco stands on (0 = the floor); the plant's own z is relative to it
      this.unstuck = 0; this.lastUnstuck = '';   // how often the loco was taken out of something, and out of what
      this._rug = [{ cx: 0, cy: 0, hx: 1, hy: 1, ang: 0, mu: 0, crr: 0, kind: 'rug' }];
      this._rel = null; this._script = null; this._scriptEnd = 0;
      this._hand = null; this.onHand = null;     // the hand the loco stands on (its source id), if any
      this.kicks = 0; this._kickT = -1e9;        // kicks: a foot touched the loco (touches within 0.3 s are one kick)
      // every meeting with a wall or an object: the angle it came in at, and whether it slid along or stopped
      this.walls = { contacts: 0, slid: 0, stopped: 0, last: '', log: [] }; this._meet = null;
      this.hist = []; this.last = null; this.handInfo = this.hands.info;
      this.setBattery(this.opts.battery);
      this.setController(this.opts.ctrl, this.opts.net);
      const self = this;
      const wrap = {
        reset() { if (self.ctrl && self.ctrl.reset) self.ctrl.reset(); self.teacher.reset(); },
        act(x, xq, truth, t) {
          const ut = self.teacher.act(x, xq, truth, t);
          return self.ctrl ? self.ctrl.act(x, xq, truth, t) : ut;
        },
      };
      this.loop = new N.Loop(this.plant, new N.Sensors(this.P, openRng(this.opts.seed)), this.sup, wrap, {
        driver: (lp) => {
          const pl = lp.plant;
          if (this.things.balls.length) this.things.period(PERIOD, { t: pl.t, v: pl.v, driving: !!(this.last && this.last.uNext !== 0), x: pl.x, y: pl.y, sp: Math.hypot(pl.vx, pl.vy) + Math.abs(pl.wz) * 0.1 });
          // What it stands on. The plant only knows a floor at z = 0, so a table top becomes its floor: when the
          // support under the loco changes, the plant's height is re-expressed and it falls or lands by itself.
          // A hand held flat under it is a top as well, one that moves: there the loco is carried (see _handUnder).
          const hand = this._handUnder(pl);
          const sup = hand ? hand.z : this.room.supportAt(pl.x, pl.y, this.baseZ + pl.z);
          if (sup !== this.baseZ) {
            const d = sup - this.baseZ;
            if (!(hand && hand.carried)) pl.z -= d;      // carried on a hand it goes up and down with the hand
            this.baseZ = sup; this.hands.rebase(d); this._rel = null;
            if (pl.hand && pl.hand.tz !== undefined && pl.hand.tz !== null) pl.hand.tz -= d;
          }
          const b = this.baseZ, near = this.room.near(pl.x, pl.y, NEAR);
          // obstacles as seen from that height: what ends below the wheels (the table it stands on) is not in the way
          // (and what starts above the roof (a box marked on a table, seen from under the table) is not in the way either)
          const top = b + this.P.H + 0.02, under = (o) => !(o.z0 > top);
          this.world.obstacles = b === 0 ? near.filter(under) : near.filter((o) => o.hz - b > 0.01 && under(o)).map((o) => Object.assign({}, o, { hz: o.hz - b }));
          // Rugs can be any outline, and the plant only knows rectangular patches: so when the driven axle (the only
          // point the plant asks about) stands on a rug, the plant gets one patch around it with that rug's grip.
          const ax = pl.x + Math.cos(pl.th) * this.P.xDriven, ay = pl.y + Math.sin(pl.th) * this.P.xDriven;
          const rug = b > 0.005 ? null : this.room.rugAt(ax, ay);
          if (rug) { const q = this._rug[0]; q.cx = ax; q.cy = ay; q.mu = rug.mu; q.crr = rug.crr; this.world.patches = this._rug; } else this.world.patches = NONE;
          this._unstick();
          this._meeting(pl);
          if (this._script && pl.t < this._scriptEnd) {
            this._script(lp, pl.t);                       // a scripted push / hold / lift (the remote's quick actions)
            this.handInfo = { mode: 'script', fx: 0, fy: 0, fz: 0, contact: pl.hand.mode !== 'none', newContact: false };
            return;
          }
          if (this._script) { this._script = null; pl.hand = { mode: 'none' }; this.hands.reset(); }
          if (b !== 0 && !this._rel) this._rel = this._sources.map((q) => Object.assign({}, q, { points: q.points.map((p) => ({ name: p.name, x: p.x, y: p.y, z: p.z - b })) }));
          this.handInfo = this.hands.update(pl, b === 0 ? this._sources : this._rel, this._srcT);
          if (this.handInfo.foot) { if (pl.t - this._kickT > 0.3) this.kicks++; this._kickT = pl.t; }
          // On a hand that is not level, gravity pulls it downhill: it rolls, or slides off sideways when that is
          // more than the tyres hold. (The plant's floor is always level, so this comes in as a force.)
          if (hand && pl.z < REST) {
            const F = this.P.m * this.P.g, fx = F * hand.q.nx, fy = F * hand.q.ny;
            if (pl.hand.mode === 'none') pl.hand = { mode: 'force', gx: 0, gy: 0, fx, fy, fz: 0 };
            else if (pl.hand.mode === 'force') { pl.hand.fx += fx; pl.hand.fy += fy; }
          }
        },
      });
    }

    // kind: 'int8' | 'float' (the shipped network), 'teacher' (ground truth drives), 'loaded' (net = a saved network file)
    setController(kind, net) {
      if (kind === 'loaded' && !net) net = this.opts.net;
      if (kind === 'loaded' && !net) kind = 'int8';
      this.opts.ctrl = kind; if (net) this.opts.net = net;
      if (kind === 'teacher') this.ctrl = null;
      else if (kind === 'float') this.ctrl = new N.NNController(N.GRU.fromJSON(N.weights.float));
      else if (kind === 'loaded') this.ctrl = new N.NNController(N.nets.fromJSON(net));
      else this.ctrl = new N.int8.NNControllerInt8(N.int8.fromJSON(N.weights.int8));
      this.stats.reset();      // a fair count for the new controller
    }
    setBattery(key) {
      const voc = BATTERIES[key] !== undefined ? BATTERIES[key] : BATTERIES.fresh, b = N.design.battery;
      const soc = Math.max(0, Math.min(1, (voc - 1.05) / 0.55));   // as params.randomize: the cells' resistance rises as they empty
      this.opts.battery = key;
      this.P.vocCell = voc;
      this.P.rIntCell = b.r_int_end_ohm + (b.r_int_fresh_ohm - b.r_int_end_ohm) * soc;
    }
    setFloor(name) {
      const f = N.FLOORS[name] || N.FLOORS.wood;
      this.opts.floor = name; this.P.floorName = name; this.P.mu = f.mu; this.P.crr = f.crr;
    }
    // The plant's contacts are springs at the corners: fine for a bump, but a loco that is put, turned or carried
    // well into a wall or a box is pushed the wrong way by them and stays there. So: when it is more than UNSTICK deep
    // in something, it is moved straight out of it (out of a wall: into the room), and it keeps no speed into it.
    // And a loco that stands outside the room's floor is brought back to its edge.
    _unstick() {
      const pl = this.plant, P = this.P, zBottom = pl.z + 0.004;
      for (let pass = 0; pass < 4; pass++) {
        let moved = false;
        for (const o of this.world.obstacles) {
          if (zBottom > (o.hz !== undefined ? o.hz : 1)) continue;          // above it, as the plant sees it
          const m = overlap(pl.x, pl.y, pl.th, P.L / 2, P.W / 2, o);
          if (!m || m.depth < UNSTICK) continue;
          pl.x += m.dx * (m.depth + 0.001); pl.y += m.dy * (m.depth + 0.001);
          const vn = pl.vx * m.dx + pl.vy * m.dy;
          if (vn < 0) { pl.vx -= vn * m.dx; pl.vy -= vn * m.dy; }
          moved = true; this.unstuck++; this.lastUnstuck = o.kind || 'box';
        }
        if (!moved) break;
      }
      const floors = this.room.floors || [];
      if (floors.length && this.baseZ === 0 && pl._floorF > 0.3 * P.m * P.g && !floors.some((f) => inPolygon(f, pl.x, pl.y))) {
        // the nearest point of the edge of any room's floor, then a little way into that room from it
        let bd = Infinity, qx = pl.x, qy = pl.y, cx = 0, cy = 0, nx = 0, ny = 0;
        for (const floor of floors) {
          let mx = 0, my = 0;
          for (const a of floor) { mx += a[0] / floor.length; my += a[1] / floor.length; }
          for (let i = 0; i < floor.length; i++) {
            const a = floor[i], b = floor[(i + 1) % floor.length], ex = b[0] - a[0], ey = b[1] - a[1], l2 = ex * ex + ey * ey;
            const t = l2 > 0 ? Math.max(0, Math.min(1, ((pl.x - a[0]) * ex + (pl.y - a[1]) * ey) / l2)) : 0;
            const px = a[0] + ex * t, py = a[1] + ey * t, d = Math.hypot(pl.x - px, pl.y - py);
            if (d < bd) { bd = d; qx = px; qy = py; const l = Math.sqrt(l2) || 1; nx = -ey / l; ny = ex / l; cx = mx; cy = my; }
          }
        }
        if (bd > 0.05) {
          // square to that edge, on the side the middle of the floor is on
          const sg = (cx - qx) * nx + (cy - qy) * ny < 0 ? -1 : 1, inset = P.L / 2 + 0.03;
          pl.x = qx + nx * sg * inset; pl.y = qy + ny * sg * inset; pl.vx = 0; pl.vy = 0; pl.wz = 0;
          this.unstuck++; this.lastUnstuck = 'outside the room';
        }
      }
    }
    // Keep track of a meeting with an obstacle from the first touch until it is over: the angle between the loco's
    // heading and the face it met (0 = along it, 90 = square on), how far it went while touching, how it ended.
    _meeting(pl) {
      const touching = Math.abs(pl._contactAlong) > 0.02, m = this._meet, W = this.walls;
      if (!m) {
        if (!touching || Math.abs(pl.v) < 0.05) return;
        let best = null;
        for (const o of this.world.obstacles) { const q = overlap(pl.x, pl.y, pl.th, this.P.L / 2 + 0.004, this.P.W / 2 + 0.004, o); if (q && (!best || q.depth > best.q.depth)) best = { q, o }; }
        if (!best) return;
        const dir = pl.v >= 0 ? 1 : -1, into = -(Math.cos(pl.th) * best.q.dx + Math.sin(pl.th) * best.q.dy) * dir;
        this._meet = { t0: pl.t, x: pl.x, y: pl.y, kind: best.o.kind || 'box', angle: Math.round(Math.asin(Math.max(0, Math.min(1, into))) * 57.3), far: 0, quiet: 0 };
        return;
      }
      m.far = Math.max(m.far, Math.hypot(pl.x - m.x, pl.y - m.y));
      m.quiet = touching ? 0 : m.quiet + PERIOD;
      const still = Math.abs(pl.v) < 0.02 && pl.t - m.t0 > 0.3;
      if (!(still || m.quiet > 0.3 || pl.t - m.t0 > 4)) return;      // 4 s of touching and still moving: it is sliding
      const slid = m.far > 0.25 && !still;
      W.contacts++; if (slid) W.slid++; else W.stopped++;
      W.last = `${m.kind} at ${m.angle} deg: ${slid ? 'slid along' : 'stopped'} (${m.far.toFixed(2)} m)`;
      W.log.unshift(W.last); if (W.log.length > 12) W.log.pop();
      this._meet = null;
    }

    // The flat hand the loco stands on, or is coming down onto: { id, q (its platform), z (the hand's height under
    // the loco), carried }. A loco that already rests on a hand is carried: it goes where the hand goes and turns
    // with it (the plant's own motion is then motion over the hand: it can drive along it and off its edge).
    _handUnder(pl) {
      const H = N.mr.hands, wz = this.baseZ + pl.z, prev = this._hand;
      let best = null;
      for (const s of this._sources) {
        const q = s.plat;
        if (!q || (this.hands.grasp && this.hands.grasp.id === s.id)) continue;      // a hand that grips it is not under it
        const was = !!prev && prev.id === s.id, carried = was && pl.z < REST;
        let x = pl.x, y = pl.y, th = pl.th;
        if (carried) {
          const p = prev.q, da = wrap(q.ang - p.ang), c = Math.cos(da), sn = Math.sin(da), rx = pl.x - p.cx, ry = pl.y - p.cy;
          x = q.cx + c * rx - sn * ry; y = q.cy + sn * rx + c * ry; th += da;
        }
        const m = was ? 0.015 : 0, co = Math.cos(q.ang), so = Math.sin(q.ang);
        if (Math.abs(co * (x - q.cx) + so * (y - q.cy)) > q.hx + m || Math.abs(-so * (x - q.cx) + co * (y - q.cy)) > q.hy + m) continue;
        if (!was && q.tilt > H.PLAT.onTilt) continue;
        const z = H.platZ(q, x, y), under = this.room.supportAt(x, y, wz);
        if (z < under) continue;                                   // the hand went below the table: the table has it
        if (!carried && (z > wz + H.PLAT.step || z < under + H.PLAT.clear)) continue;
        if (!best || z > best.z) best = { id: s.id, q, z, x, y, th, carried };
      }
      if (best && best.carried) { pl.x = best.x; pl.y = best.y; pl.th = best.th; }
      this._hand = best ? { id: best.id, q: best.q } : null;
      this.onHand = best ? best.id : null;
      return best;
    }

    // Put the loco down at rest: on the floor, or with `onTop` on whatever is at that spot (a table, a marked box).
    // The clock, the controller and the counters carry on.
    placeLoco(x, y, th, onTop) {
      const pl = this.plant;
      this.baseZ = onTop ? this.room.supportAt(x, y, 1.5) : 0;
      this._script = null; this._rel = null; this._hand = null; this.onHand = null;
      pl.x = x; pl.y = y; pl.th = th; pl.vx = 0; pl.vy = 0; pl.wz = 0; pl.vz = 0; pl.wm = 0; pl.i = 0; pl.F = 0;
      pl.z = -this.P.m * this.P.g / N.Plant.K_FLOOR;
      pl.hand = { mode: 'none' };
      this.hands.reset();
      this.things.makeRoom(x, y, Math.hypot(this.P.L, this.P.W) / 2);
    }

    // Height of the wheels above the real floor.
    get height() { return this.baseZ + Math.max(0, this.plant.z + this.P.m * this.P.g / N.Plant.K_FLOOR); }
    // Run one of Sim.ACTIONS on the loco where it is.
    act(name) {
      const a = Sim.ACTIONS[name];
      if (!a) return false;
      const t0 = this.plant.t;
      this._script = N.scenarios.driver({ actions: a[0].map((q) => Object.assign({}, q, { t0 })) });
      this._scriptEnd = t0 + a[1];
      return true;
    }

    // dtReal: seconds since the last call; sources: the tracked hands and controllers now (see hands.js).
    advance(dtReal, sources) {
      this._srcT += dtReal;
      this._sources = sources || []; this._rel = null;
      if (this.things.balls.length) this.things.hands(this._sources, dtReal);
      this._acc += Math.min(0.1, dtReal);
      let n = 0;
      while (this._acc >= PERIOD && n < MAX_STEPS) {
        const r = this.loop.step();
        this.stats.step(r, this.teacher);
        this.last = r;
        this.hist.push({ t: r.t, x0: r.x[0], x1: r.x[1], x2: r.x[2], y: r.dutyNN, u: r.uNext, ut: this.teacher.duty, override: r.override, asleep: r.asleep, lifted: r.truth.lifted });
        if (this.hist.length > 600) this.hist.shift();
        this._acc -= PERIOD; n++;
      }
      if (n === MAX_STEPS && this._acc >= PERIOD) this._acc = 0;   // too slow to keep up: drop the backlog
      return n;
    }
  }
  Sim.BATTERIES = BATTERIES;
  // Scripted hands, the simulator's quick actions: [actions for scenarios.driver, seconds]
  Sim.ACTIONS = {
    pushF: [[{ type: 'push', dir: 1, speed: 0.3, dur: 0.5, press: 1 }], 0.7],
    pushB: [[{ type: 'push', dir: -1, speed: 0.3, dur: 0.5, press: 1 }], 0.7],
    knock: [[{ type: 'nudge', dir: 1, F: 1, dur: 0.05 }], 0.2],
    hold: [[{ type: 'hold', dur: 1.5, press: 1 }], 1.6],
    lift: [[{ type: 'lift', h: 0.15, hold: 2.0, along: false }], 3.0],
  };

  N.mr = N.mr || {};
  N.mr.Sim = Sim;
  N.mr.openRng = openRng;
})(typeof module !== 'undefined' ? (module.exports = require('../core/ns.js')) : (globalThis.NUDGY = globalThis.NUDGY || {}));
