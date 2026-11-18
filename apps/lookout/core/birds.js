/* The real world around the feeder (ground truth): individual birds, their visits, calls, fat reserves; the seed;
   hawk, cat, squirrel. Nothing here is seen by the app directly: the app only gets the sensors' output (sensors.js).
   World frame (m): X right, Y up, Z towards the viewer (the feeder's open front faces +Z). The house's base underside
   centre is at (0, POLE_H, 0); house mm (x, y, z) -> world (x/1000, POLE_H + z/1000, -y/1000). */
(function (g) {
  const L = (g.Lookout = g.Lookout || {});
  const POLE_H = 1.45;
  L.POLE_H = POLE_H;
  const toW = (x, y, z) => [x / 1000, POLE_H + z / 1000, -y / 1000];
  L.houseToWorld = toW;

  const bump = (x, w) => Math.exp(-0.5 * (x / w) * (x / w));

  // places in the garden (world m): the waiting tree, a bush, exits beyond the view
  const TREE = { base: [-2.6, 0, -1.4], branches: [] };
  for (let i = 0; i < 16; i++) {
    const a = i * 2.39996, r = 0.55 + 0.45 * ((i * 7) % 5) / 4, h = 1.9 + 1.4 * ((i * 3) % 8) / 7;
    TREE.branches.push([TREE.base[0] + r * Math.cos(a), h, TREE.base[2] + r * Math.sin(a)]);
  }
  const BUSH = { base: [2.3, 0, 0.9], branches: [[2.1, 0.9, 0.8], [2.4, 1.05, 1.0], [2.6, 0.85, 0.7], [2.2, 1.1, 1.15], [2.5, 0.7, 1.2], [2.0, 0.75, 1.0]] };
  const EXITS = [[-9, 4, -6], [8, 5, -7], [-7, 3.5, 6], [9, 4, 4], [0, 6, -10]];
  L.GARDEN = { TREE, BUSH, EXITS };
  // Put the garden somewhere else (an installation with the feeder in a room): { tree: { base, branches }, exits, bush: { base, branches } }, house frame.
  // Written into the same arrays in place: birds and saved worlds point at them. A bird already flying keeps the copy of its target it was given.
  L.setGarden = (g) => {
    const put = (dst, src) => dst.splice(0, dst.length, ...src.map((v) => v.slice()));
    if (g.tree) { put(TREE.branches, g.tree.branches); TREE.base.splice(0, 3, ...g.tree.base); }
    if (g.exits) put(EXITS, g.exits);
    if (g.bush) { put(BUSH.branches, g.bush.branches); BUSH.base.splice(0, 3, ...g.bush.base); }
    return L.GARDEN;
  };

  class Bird {
    constructor(id, sp, rnd) {
      this.id = id; this.sp = sp;
      this.base = sp.mass * (1 + (sp.sd / sp.mass) * rnd.gauss() * 0.8);
      this.fat = 0.0;                 // fraction of base mass carried as the day's fat and gut content
      this.wet = 0; this.state = 'away'; this.slot = null; this.pos = [0, 0, 0]; this.yaw = 0; this.pitch = 0; this.wing = 0;
      this.timer = 0; this.path = null; this.lastVisit = -1e9; this.activity = 'still'; this.actT = 0; this.landT = 0;
      this.male = rnd() < 0.5;
    }
    mass() { return this.base * (1 + this.fat) + this.wet; }
  }

  L.Bird = Bird;   // named on the namespace so a saved world can rebuild its birds (persist.js)

  L.Nature = class {
    constructor(G, weather, rnd, opts = {}) {
      this.G = G; this.wx = weather; this.rnd = rnd;
      // settings (the desktop's World panel): how many birds live round the garden, how often they come, how often predators do
      this.popScale = opts.popScale ?? 1; this.rateScale = opts.rateScale ?? 1; this.eventScale = opts.eventScale ?? 1;
      this.birds = []; this.nextId = 0;
      this.setPopulation(this.popScale);
      // seed and the floating unit
      this.capacity = G.seed_capacity_g;
      this.seed = opts.seed0 ?? Math.round(this.capacity * 0.6);
      this.spilled = 0; this.eaten = 0; this.dirt = 0.2; this.window = 0.05; // tray dirt and camera-window dirt 0..1
      this.snowTray = 0; this.snowPerch = [0, 0, 0, 0]; this.waterTray = 0; this.seedWater = 0;
      this.fear = 0; this.events = []; this.calls = []; this.truthVisits = []; this.activeVisits = new Map();
      this.hawk = null; this.cat = null; this.squirrel = null; this.baffle = false; this.human = 0;
      this.pendingFlocks = []; this.schedDay = -1; this.sched = [];
      this.slotPos = this.makeSlots();
      this.slots = new Array(this.slotPos.length).fill(null);
      this.nextHeard = {};
    }

    /* individuals per species for a typical central-European garden in this season (EST), times the setting */
    targetCounts(scale) {
      const season = this.wx.scn.season, out = {};
      for (const sp of L.SPECIES) {
        const base = L.POPULATION[sp.id] || 1;
        const loner = sp.territorial || sp.id === 'nuthatch';
        out[sp.id] = Math.max(loner && scale >= 0.5 ? 1 : 0, Math.round(base * (sp.seasons[season] ?? 1) * (loner ? Math.min(scale, 1.5) : scale)));
      }
      return out;
    }
    setPopulation(scale) {
      this.popScale = scale;
      const want = this.targetCounts(scale);
      for (const sp of L.SPECIES) {
        const have = this.birds.filter((b) => b.sp === sp);
        for (let k = have.length; k < want[sp.id]; k++) this.birds.push(new Bird(this.nextId++, sp, this.rnd));
        // remove extra birds that are away (the others leave when they next fly off)
        let extra = have.length - want[sp.id];
        for (const b of have) { if (extra <= 0) break; if (b.state === 'away') { this.birds.splice(this.birds.indexOf(b), 1); extra--; } else { b.retire = true; extra--; } }
      }
    }

    makeSlots() {
      const G = this.G, P = G.PERCH, T = G.TRAY;
      const s = [];
      G.perch_x.forEach((x, i) => s.push({ kind: 'perch', i, at: toW(x, P.y, P.z + P.d / 2 + 1) }));
      for (const y of [-72, -28]) for (const x of [-70, 0, 70]) s.push({ kind: 'tray', i: s.length - 4, at: toW(x, y, T.z_floor + 4) });
      return s;
    }

    /* random daily events: hawk passes, a cat visit, a squirrel raid (more likely with seed in the tray) */
    scheduleDay(di) {
      const w = this.wx.at(di * 86400 + 12 * 3600), r = this.rnd, out = [];
      const dayLen = w.set - w.rise;
      const k = this.eventScale;                      // 0 = never, 1 = normal, 2 = often (the setting)
      const times = (p) => { let n = Math.floor(p * k); if (r() < p * k - n) n++; return n; };
      for (let i = times(0.75); i > 0; i--) out.push({ t: di * 86400 + (w.rise + 1 + r() * (dayLen - 2)) * 3600, kind: 'hawk' });
      for (let i = times(0.45); i > 0; i--) out.push({ t: di * 86400 + (w.rise + 0.5 + r() * (dayLen - 1)) * 3600, kind: 'cat' });
      for (let i = times(0.55); i > 0; i--) out.push({ t: di * 86400 + (w.rise + 1 + r() * (dayLen - 3)) * 3600, kind: 'squirrel' });
      return out.sort((a, b) => a.t - b.t);
    }

    log(t, kind, info) { this.events.push({ t, kind, ...info }); if (this.events.length > 400) this.events.shift(); }

    emitCall(t, spId, type, pos, level = 1) {
      const sp = L.SPECIES_BY_ID[spId];
      const strokes = type === 'heard' ? sp.call : sp.calls[type];
      if (!strokes) return;
      const d = Math.hypot(pos[0], pos[1] - POLE_H - 0.25, pos[2]);
      this.calls.push({ t, sp: spId, type, strokes, dist: Math.max(0.3, d), level, pos: pos.slice() });
    }

    /* ---------- activity model ---------- */
    rateFactor(sp, w, t) {
      const h = w.hour;
      const light = w.sunElev > -3 ? 1 : 0;
      if (!light) return 0;
      const dayAct = 0.12 + 1.3 * bump(h - (w.rise + 0.8), 0.9) + 0.35 * bump(h - 12.5, 2.2) + 1.0 * bump(h - (w.set - 1.3), 0.9);
      const cold = 1 + 0.05 * Math.max(0, 6 - w.temp);
      const precip = w.precip ? (w.precip === 'snow' ? 1.15 : 0.45 + 0.4 * (1 - w.intensity)) : 1;
      const ground = w.ground === 'snow' ? 1.25 : 1;
      const windF = 1 / (1 + 0.02 * w.wind * w.wind);
      const foodF = this.seed > 15 ? 1 : this.seed > 3 ? 0.5 : 0.15;
      const fearF = Math.max(0, 1 - this.fear) * (this.cat ? 0.25 : 1) * (this.squirrel && this.squirrel.state === 'eating' ? 0.15 : 1) * (this.human > 0 ? 0 : 1);
      return 0.55 * this.rateScale * sp.rate * dayAct * cold * precip * ground * windF * foodF * fearF;
    }

    freeSlots(kind, heavy) {
      const out = [];
      this.slots.forEach((b, i) => {
        const k = this.slotPos[i].kind;
        if (b) return;
        if (kind === 'perch' && k !== 'perch') return;
        if (kind === 'tray' && k !== 'tray') return;
        if (heavy && k === 'tray' && this.slots.slice(4).some((x) => x && x.sp.heavy)) return;
        out.push(i);
      });
      if (this.squirrel && this.squirrel.state === 'eating') return out.filter((i) => this.slotPos[i].kind === 'perch' && this.rnd() < 0.3);
      if (this.slots.slice(4).some((x) => x && x.sp.heavy)) return out.filter((i) => this.slotPos[i].kind === 'perch');
      return out;
    }

    pickSlot(b) {
      const use = b.sp.use;
      let cands = use === 'perch' ? this.freeSlots('perch') : use === 'tray' ? this.freeSlots('tray', b.sp.heavy) : this.freeSlots('any', b.sp.heavy);
      if (b.sp.heavy) cands = cands.filter((i) => this.slotPos[i].kind === 'tray');
      return cands.length ? this.rnd.pick(cands) : null;
    }

    fly(b, from, to, speed, arc, then) {
      const d = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
      b.path = { from: from.slice(), to: to.slice(), t: 0, T: Math.max(0.4, d / speed), arc: arc * Math.min(1, d / 3), then };
      b.state = 'fly';
    }

    spawnGroup(sp, t, n, viaTree = true, scout = false) {
      const free = this.birds.filter((b) => b.sp === sp && b.state === 'away' && t - b.lastVisit > 120);
      for (let k = 0; k < Math.min(n, free.length); k++) {
        const b = free[k];
        const exit = this.rnd.pick(EXITS), waitAt = this.rnd.pick(sp.use === 'tray' && this.rnd() < 0.5 ? BUSH.branches : TREE.branches);
        b.pos = [exit[0] + this.rnd.gauss() * 0.5, exit[1], exit[2] + this.rnd.gauss() * 0.5];
        b.scout = scout; b.waitAt = waitAt;
        this.fly(b, b.pos, waitAt, 6 + this.rnd() * 2, 1.0, 'wait');
        b.timer = (1 - sp.shy) * 2 + sp.shy * (4 + this.rnd() * 18) + k * (0.6 + this.rnd() * 2);
        if (!viaTree) b.timer = 0.5;
      }
    }

    /* ---------- step ---------- */
    step(t, dt) {
      const w = this.wx.at(t), r = this.rnd;
      const di = Math.floor(t / 86400);
      if (this.schedDay !== di) { this.schedDay = di; this.sched = this.scheduleDay(di); }
      while (this.sched.length && this.sched[0].t <= t) {
        const e = this.sched.shift();
        // a sparrowhawk hunts the feeder when it is busy: wait (up to 30 min) for two birds on it
        if (e.kind === 'hawk' && this.slots.filter(Boolean).length < 2 && (e.waited || 0) < 1800) { e.waited = (e.waited || 0) + 20; e.t = t + 20; this.sched.push(e); this.sched.sort((a, b) => a.t - b.t); break; }
        this.trigger(e.kind, t);
      }

      this.fear = Math.max(0, this.fear - dt / 480 * (1 + this.fear));
      if (this.human > 0) this.human -= dt;

      // fat: daytime gain towards the evening target, overnight loss with the cold (EST model)
      const day = w.sunElev > -1;
      const dayLen = (w.set - w.rise) * 3600;
      for (const b of this.birds) {
        const coldK = 1 + 0.025 * Math.max(0, 5 - w.tminNext);
        const target = b.sp.fattening * coldK * (this.seed > 10 ? 1 : 0.55);
        if (day) b.fat += (target - b.fat) * dt / (dayLen * 0.45);
        else b.fat -= (b.sp.fattening * coldK) * dt / (86400 - dayLen) * 1.05;
        b.fat = L.clamp(b.fat, -0.05, 0.2);
        b.wet = w.precip === 'rain' && b.state !== 'away' ? Math.min(b.base * 0.03, b.wet + dt * 0.01) : Math.max(0, b.wet - dt * 0.002);
      }

      // arrivals
      if (day) for (const sp of L.SPECIES) {
        const lam = this.rateFactor(sp, w, t) * dt / 3600;
        if (lam > 0 && r() < lam) {
          if (sp.recruits && this.seed > 15) this.spawnGroup(sp, t, 1, true, true);
          else this.spawnGroup(sp, t, sp.flock[0] + Math.floor(r() * (sp.flock[1] - sp.flock[0] + 1)));
        }
      }
      // sparrow flocks recruited by a scout's chirrups (Elgar 1986: more chirrups, sooner joined)
      for (let i = this.pendingFlocks.length - 1; i >= 0; i--) {
        const f = this.pendingFlocks[i];
        if (t >= f.t) { this.spawnGroup(L.SPECIES_BY_ID[f.sp], t, f.n, false); this.pendingFlocks.splice(i, 1); this.log(t, 'flock', { sp: f.sp, n: f.n }); }
      }

      // songs (dawn chorus and through the morning) and heard-only birds
      if (w.sunElev > -9) this.songs(t, w, dt);
      for (const ho of L.HEARD_ONLY) {
        if (ho.seasons && !ho.seasons.includes(w.season)) continue;
        const hh = w.hour < 6 && ho.hours[1] > 24 ? w.hour + 24 : w.hour;
        if (hh < ho.hours[0] || hh > ho.hours[1]) continue;
        if (r() < ho.perHour * dt / 3600) {
          const a = r() * Math.PI * 2, d = 12 + r() * 40;
          this.emitCall(t, ho.id, 'heard', [Math.cos(a) * d, 4 + r() * 6, Math.sin(a) * d], 0.9);
        }
      }

      this.stepHawk(t, dt, w); this.stepCat(t, dt, w); this.stepSquirrel(t, dt, w);
      for (const b of this.birds) if (b.state !== 'away') this.stepBird(b, t, dt, w);

      // weather on the feeder: snow builds up in the open tray and on the perches, rain wets the seed
      if (w.precip === 'snow') { const k = w.intensity * (1 + w.wind / 4) / 3600; this.snowTray += dt * 3 * k; for (let i = 0; i < 4; i++) this.snowPerch[i] += dt * 0.3 * k; }   // under the roof: only blown-in snow (EST)
      const melt = w.temp > 0.5 ? dt * 0.0006 * w.temp : dt * 0.00002;
      this.snowTray = Math.max(0, this.snowTray - melt * 3 - (this.slots.slice(4).some(Boolean) ? dt * 0.002 : 0));
      for (let i = 0; i < 4; i++) this.snowPerch[i] = Math.max(0, this.snowPerch[i] - melt * 0.2 - (this.slots[i] ? dt * 0.01 : 0));
      if (w.precip === 'rain') { this.waterTray = Math.min(25, this.waterTray + dt * 0.004 * w.intensity); this.seedWater = Math.min(this.seed * 0.08, this.seedWater + dt * 0.0003 * w.intensity); this.window = Math.min(1, this.window + dt * 0.000002); }
      else { this.waterTray = Math.max(0, this.waterTray - dt * 0.002 * (1 + Math.max(0, w.temp) / 10)); this.seedWater = Math.max(0, this.seedWater - dt * 0.00003); }
      if (w.precip === 'snow') this.window = Math.min(1, this.window + dt * 0.0000015);
      this.window = Math.min(1, this.window + dt * 0.00000004);
    }

    songs(t, w, dt) {
      const r = this.rnd, h = w.hour;
      const sing = { robin: [-0.9, 2.2, 1.0], blackbird: [-0.8, 1.2, 0.7], greattit: [-0.35, 2.5, 0.9], bluetit: [-0.2, 2, 0.5], chaffinch: [0, 3, 0.6], sparrow: [-0.2, 3, 0.4], coaltit: [-0.2, 2, 0.4], nuthatch: [0, 2.5, 0.4], dove: [-0.3, 3, 0.4] };
      const seasonK = { winter: 0.35, spring: 1, summer: 0.4, autumn: 0.3 }[w.season];
      const warmK = w.temp > -3 ? 1 : 0.3;
      for (const id in sing) {
        const [a, b, k] = sing[id];
        const rel = h - w.rise;
        let p = 0;
        if (rel > a && rel < a + b) p = k * 45 * seasonK * warmK * (rel < a + 0.6 ? 1.6 : 1);
        else if (rel > 0 && h < w.set - 0.5) p = k * 3 * seasonK * warmK;
        if (id === 'robin' && w.season === 'winter') p *= 2.5;   // robins hold winter territories and sing
        if (p > 0 && r() < p * dt / 3600) {
          const a2 = r() * Math.PI * 2, d = 6 + r() * 25;
          this.emitCall(t, id, 'song', [Math.cos(a2) * d, 3 + r() * 5, Math.sin(a2) * d], 1);
          if (!this.firstSong) this.firstSong = {};
          const key = Math.floor(t / 86400) + id;
          if (!this.firstSong[key]) { this.firstSong[key] = t; this.log(t, 'song', { sp: id, first: true }); }
        }
      }
    }

    stepBird(b, t, dt, w) {
      const r = this.rnd, sp = b.sp;
      if (b.state === 'fly') {
        const p = b.path; p.t += dt;
        const u = Math.min(1, p.t / p.T), e = u * u * (3 - 2 * u);
        const x = L.lerp(p.from[0], p.to[0], e), z = L.lerp(p.from[2], p.to[2], e);
        const y = L.lerp(p.from[1], p.to[1], e) + p.arc * Math.sin(Math.PI * u) * (b.fleeing ? 0.2 : 1) - (b.bounding ? 0.06 * Math.sin(u * 40) : 0);
        const dx = x - b.pos[0], dz = z - b.pos[2];
        if (dx * dx + dz * dz > 1e-8) b.yaw = Math.atan2(dx, dz);
        b.pos = [x, y, z]; b.wing = (t * 14 + b.id) % 1;
        if (u >= 1) {
          b.fleeing = false;
          if (p.then === 'wait') { b.state = 'wait'; b.wing = -1; }
          else if (p.then === 'land') this.land(b, t);
          else if (p.then === 'gone') { b.state = 'away'; b.lastVisit = t; if (b.retire) this.birds.splice(this.birds.indexOf(b), 1); }
        }
        return;
      }
      if (b.state === 'wait') {
        b.timer -= dt; b.wing = -1; b.waitT = (b.waitT || 0) + dt;
        if (b.waitT > 900 || w.sunElev < -2) { b.waitT = 0; this.fly(b, b.pos, this.rnd.pick(EXITS), 6, 0.6, 'gone'); return; }   // gives up, or goes to roost
        b.yaw += Math.sin(t * 0.7 + b.id) * dt * 0.5;
        if (r() < dt * 0.03) this.emitCall(t, sp.id, 'contact', b.pos, 0.7);
        if (this.fear > 0.35 || this.cat || this.human > 0) { if (b.timer < 5) b.timer = 5 + r() * 10; }
        if (b.timer <= 0) {
          const s = this.seed > 3 ? this.pickSlot(b) : null;
          if (s === null) { b.timer = 3 + r() * 8; if (r() < 0.12) this.leave(b, t); return; }
          this.slots[s] = b; b.slot = s; b.waitT = 0;
          this.fly(b, b.pos, this.slotPos[s].at, 4.5, 0.25, 'land');
          b.bounding = sp.id === 'greattit' || sp.id === 'bluetit';
        }
        return;
      }
      if (b.state === 'feed') {
        b.timer -= dt; b.actT -= dt;
        if (b.actT <= 0) {
          const k = r();
          b.activity = k < 0.42 ? 'peck' : k < 0.82 ? 'still' : k < 0.92 ? 'look' : 'shuffle';
          b.actT = b.activity === 'still' ? 0.8 + r() * 2.5 : 0.3 + r() * 1.2;
        }
        // eating: tits take a seed or two and leave to eat it elsewhere; finches and sparrows eat on the spot
        if (b.activity === 'peck' && this.seed > 0.5) {
          const rate = sp.seedPerVisit / Math.max(4, (sp.stay[0] + sp.stay[1]) / 2);
          const take = rate * dt;
          const spill = take * (sp.id === 'sparrow' || sp.id === 'greenfinch' || sp.id === 'goldfinch' ? 0.35 : 0.15);
          this.seed = Math.max(0, this.seed - take - spill); this.eaten += take; this.spilled += spill;
          this.dirt = Math.min(1, this.dirt + take * 0.0004);
        }
        b.pitch = b.activity === 'peck' ? 0.6 + 0.4 * Math.sin(t * 22 + b.id) : 0;
        if (b.activity === 'look') b.yaw = b.baseYaw + 0.6 * Math.sin(t * 3 + b.id);
        if (b.activity === 'shuffle' && this.slotPos[b.slot].kind === 'tray') b.pos[0] += Math.sin(t * 5 + b.id) * 0.002;
        if (r() < dt * 0.04) this.emitCall(t, sp.id, 'contact', b.pos, 0.6);
        if (this.seed < 1) b.timer = Math.min(b.timer, 2);
        if (b.timer <= 0) this.leave(b, t);
      }
    }

    land(b, t) {
      const sp = b.sp, r = this.rnd;
      b.state = 'feed'; b.landT = t; b.wing = -1; b.bounding = false;
      b.timer = sp.stay[0] + r() * (sp.stay[1] - sp.stay[0]);
      b.activity = 'still'; b.actT = 0.6 + r();
      b.baseYaw = Math.PI + (this.slotPos[b.slot].kind === 'tray' ? r.gauss() * 0.8 : r.gauss() * 0.15);   // face the hopper (and the camera)
      b.yaw = b.baseYaw;
      b.pos = this.slotPos[b.slot].at.slice();
      this.activeVisits.set(b.id, { t0: t, sp: sp.id, bird: b.id, slot: b.slot, kind: this.slotPos[b.slot].kind, mass: b.mass() });
      if (b.scout && this.seed > 15) {
        // the scout announces the food
        const n = 6 + Math.floor(r() * 10);
        for (let k = 0; k < n; k++) this.emitCall(t + k * (0.6 + r() * 1.2), sp.id, 'food', b.pos, 0.9);
        const flock = Math.min(10, 2 + Math.round(n * 0.45 + r() * 2));
        this.pendingFlocks.push({ t: t + 40 + 2400 / n + r() * 30, sp: sp.id, n: flock });
        this.log(t, 'scout', { sp: sp.id, chirrups: n });
        b.scout = false;
      }
      if (r() < 0.4) this.emitCall(t + 0.3, sp.id, 'contact', b.pos, 0.6);
    }

    leave(b, t, flee = false) {
      if (b.slot !== null) {
        const v = this.activeVisits.get(b.id);
        if (v) { v.t1 = t; this.truthVisits.push(v); if (this.truthVisits.length > 3000) this.truthVisits.shift(); this.activeVisits.delete(b.id); }
        this.slots[b.slot] = null; b.slot = null;
      }
      b.lastVisit = t; b.fleeing = flee;
      const to = flee ? this.rnd.pick(TREE.branches) : this.rnd() < 0.55 ? this.rnd.pick(EXITS) : this.rnd.pick(TREE.branches);
      const toTree = TREE.branches.includes(to);
      this.fly(b, b.pos, to, flee ? 10 : 6, flee ? 0.3 : 0.6, toTree ? 'wait' : 'gone');
      if (toTree) b.timer = flee ? 60 + this.rnd() * 240 : 30 + this.rnd() * 120;
    }

    /* ---------- predators and pests ---------- */
    trigger(kind, t) {
      const w = this.wx.at(t);
      if (w.sunElev < -1 && kind !== 'squirrel') return;
      if (kind === 'hawk' && !this.hawk) {
        const side = this.rnd() < 0.5 ? -1 : 1;
        this.hawk = { t0: t, T: 2.2, from: [-9 * side, 4.5, -3], to: [9 * side, 3.2, 5], pos: [-9 * side, 4.5, -3], yaw: 0 };
        this.log(t, 'hawk', {});
        // the first bird to see it gives the thin aerial alarm; everyone on the feeder flees
        const witnesses = this.birds.filter((b) => b.state !== 'away');
        const callers = witnesses.filter((b) => b.sp.calls.alarm).slice(0, 3);
        const nCalls = 4 + Math.floor(this.rnd() * 6);   // several birds, several calls each
        for (let k = 0; k < nCalls && callers.length; k++) { const b = callers[k % callers.length]; this.emitCall(t + 0.3 + k * 0.22, b.sp.id, 'alarm', b.pos, 0.85); }
        if (!callers.length) this.emitCall(t + 0.4, 'greattit', 'alarm', TREE.branches[3], 0.7);
        for (const b of this.birds) if (b.state === 'feed' || b.state === 'fly') { b.timer = 0; this.leave(b, t + 0.6 + this.rnd() * 0.6, true); }
        this.fear = 1;
      }
      if (kind === 'cat' && !this.cat) {
        this.cat = { t0: t, until: t + (10 + this.rnd() * 18) * 60, pos: [0.9, 0, 1.6], state: 'sit', yaw: Math.PI };
        this.log(t, 'cat', {});
      }
      if (kind === 'squirrel' && !this.squirrel) {
        this.squirrel = { t0: t, state: 'approach', pos: [3.5, 0, 2.5], until: 0, yaw: 0, eaten: 0 };
        this.log(t, 'squirrel', {});
      }
    }

    stepHawk(t, dt) {
      const h = this.hawk; if (!h) return;
      const u = (t - h.t0) / h.T;
      if (u >= 1) { this.hawk = null; return; }
      h.pos = [L.lerp(h.from[0], h.to[0], u), L.lerp(h.from[1], h.to[1], u) - 1.2 * Math.sin(Math.PI * u), L.lerp(h.from[2], h.to[2], u)];
      h.yaw = Math.atan2(h.to[0] - h.from[0], h.to[2] - h.from[2]);
    }

    stepCat(t, dt) {
      const c = this.cat; if (!c) return;
      if (this.rnd() < dt * 0.05) {
        // mobbing from the tree: the birds that are around scold the cat
        const near = this.birds.filter((b) => b.state === 'wait');
        const b = near.length ? this.rnd.pick(near) : null;
        if (b && b.sp.calls.mobbing) this.emitCall(t, b.sp.id, 'mobbing', b.pos, 0.9);
        else this.emitCall(t, this.rnd() < 0.5 ? 'blackbird' : 'robin', 'mobbing', TREE.branches[(t | 0) % 16], 0.9);
      }
      c.yaw = Math.PI + 0.4 * Math.sin(t * 0.2);
      if (t > c.until) { this.cat = null; this.log(t, 'cat-gone', {}); }
    }

    stepSquirrel(t, dt) {
      const s = this.squirrel; if (!s) return;
      const pole = [0, 0, 0.0], tray = L.houseToWorld(0, -60, this.G.TRAY.z_floor + 8);
      if (s.state === 'approach') {
        const d = [pole[0] - s.pos[0], pole[2] - s.pos[2]], n = Math.hypot(d[0], d[1]);
        if (n < 0.05) s.state = this.baffle ? 'baffled' : 'climb';
        else { const k = Math.min(n, 1.8 * dt) / n; s.pos[0] += d[0] * k; s.pos[2] += d[1] * k; s.yaw = Math.atan2(d[0], d[1]); }
      } else if (s.state === 'baffled') {
        s.pos[1] = Math.min(0.75, s.pos[1] + dt * 0.4);
        if (s.pos[1] >= 0.75) { s.until = s.until || t + 20; if (t > s.until) { s.state = 'leave'; this.log(t, 'squirrel-baffled', {}); } }
      } else if (s.state === 'climb') {
        s.pos[1] += dt * 0.6;
        if (s.pos[1] >= POLE_H - 0.1) { s.state = 'onto'; }
      } else if (s.state === 'onto') {
        s.pos = [tray[0], tray[1], tray[2]]; s.state = 'eating'; s.until = t + (3 + this.rnd() * 6) * 60; s.yaw = Math.PI;
        for (const b of this.birds) if (b.state === 'feed') this.leave(b, t + this.rnd(), true);
        this.emitCall(t + 1, 'blackbird', 'mobbing', TREE.branches[5], 0.8);
      } else if (s.state === 'eating') {
        const take = Math.min(this.seed, dt * 4.5 / 60);
        this.seed -= take; s.eaten += take; this.spilled += take * 0.3; this.seed = Math.max(0, this.seed - take * 0.3);
        if (t > s.until || this.seed < 1) { s.state = 'down'; s.pos = [0.12, POLE_H - 0.05, 0.02]; this.log(t, 'squirrel-left', { eaten: Math.round(s.eaten) }); }
      } else if (s.state === 'down') {
        s.pos[1] -= dt * 1.2;
        if (s.pos[1] <= 0) { s.pos[1] = 0; s.state = 'leave'; }
      } else if (s.state === 'leave') {
        s.pos[1] = Math.max(0, s.pos[1] - dt); s.pos[0] += dt * 2; s.pos[2] += dt * 1.5; s.yaw = Math.atan2(2, 1.5);
        if (s.pos[0] > 6) this.squirrel = null;
      }
    }

    shoo(t) {
      if (this.squirrel && (this.squirrel.state === 'eating' || this.squirrel.state === 'climb')) { this.squirrel.state = 'down'; this.squirrel.pos = [0.12, Math.min(this.squirrel.pos[1], POLE_H - 0.05), 0.02]; this.log(t, 'squirrel-shooed', {}); }
      if (this.cat) { this.cat.until = t; }
    }

    /* a hand that reaches near a bird (the MR app): every bird within r m of p (house frame) flies off, from the feeder to the tree, from the tree out of the garden */
    spook(t, p, r = 0.3) {
      if (!Array.isArray(p) || p.length !== 3 || !p.every(Number.isFinite)) return 0;
      let n = 0;
      for (const b of this.birds) {
        if ((b.state !== 'feed' && b.state !== 'wait') || Math.hypot(b.pos[0] - p[0], b.pos[1] - p[1], b.pos[2] - p[2]) > r) continue;
        if (b.state === 'feed') this.leave(b, t, true);
        else { b.fleeing = true; this.fly(b, b.pos, this.rnd.pick(EXITS), 10, 0.3, 'gone'); }
        n++;
      }
      return n;
    }

    refill(t, grams) {
      const add = Math.min(grams ?? this.capacity, this.capacity - this.seed);
      this.seed += add; this.human = 45; this.fear = Math.max(this.fear, 0.5);
      for (const b of this.birds) if (b.state === 'feed') this.leave(b, t, true);
      this.log(t, 'refill', { g: Math.round(add) });
      return add;
    }
    clean(t) { this.dirt = 0; this.human = 60; this.fear = Math.max(this.fear, 0.5); for (const b of this.birds) if (b.state === 'feed') this.leave(b, t, true); this.log(t, 'clean', {}); }
    wipeWindow(t) { this.window = 0; this.human = 20; this.log(t, 'wipe', {}); }

    /* true loads on the five cells, grams (before any sensor effects) */
    loads(t) {
      const perch = [0, 0, 0, 0];
      let tray = this.G.feeder_tare_g + this.seed + this.seedWater + this.snowTray + this.waterTray;
      this.slots.forEach((b, i) => {
        if (!b || b.state !== 'feed') return;
        let m = b.mass();
        const since = t - b.landT;
        if (since < 0.25) m *= 1 + 0.9 * Math.exp(-since / 0.06) * Math.cos(since * 40);   // landing impulse
        if (b.activity === 'peck') m *= 1 + 0.18 * Math.sin(t * 2 * Math.PI * 4.2 + b.id);
        if (b.activity === 'shuffle') m *= 1 + 0.25 * Math.sin(t * 2 * Math.PI * 2.3 + b.id);
        if (b.activity === 'still' || b.activity === 'look') m *= 1 + 0.011 * Math.sin(t * 2 * Math.PI * 0.9 + b.id) + 0.007 * Math.sin(t * 2 * Math.PI * 2.7 + 2 * b.id);   // balancing, breathing
        if (i < 4) perch[i] += m; else tray += m;
      });
      for (let i = 0; i < 4; i++) perch[i] += this.snowPerch[i];
      if (this.squirrel && this.squirrel.state === 'eating') tray += 340 * (1 + 0.04 * Math.sin(t * 3));
      return { tray, perch };
    }

    renderState() {
      return {
        birds: this.birds.filter((b) => b.state !== 'away').map((b) => ({ id: b.id, sp: b.sp.id, male: b.male, pos: b.pos, yaw: b.yaw, pitch: b.pitch, wing: b.wing, state: b.state, mass: b.mass() })),
        hawk: this.hawk && { pos: this.hawk.pos, yaw: this.hawk.yaw }, cat: this.cat && { pos: this.cat.pos, yaw: this.cat.yaw },
        squirrel: this.squirrel && { pos: this.squirrel.pos, yaw: this.squirrel.yaw, state: this.squirrel.state },
        seed: this.seed, capacity: this.capacity, dirt: this.dirt, window: this.window, snowTray: this.snowTray, baffle: this.baffle, human: this.human > 0,
      };
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
