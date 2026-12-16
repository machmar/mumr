// The referee: the PC host's game. It runs one Jolt world (the table, the course's fixtures, both boulders, the wall bricks, everybody's
// hands), reads the sticks and the trays off the hands' pinches, applies the rules (rules.js), and keeps the shared state in the Document.
// Nobody else simulates anything: the pages draw what the host sends (net.js). No THREE and no DOM; the Node tests drive it with pretend
// hands and a pretend clock.
(function (T) {
  const need = (n) => (typeof module !== 'undefined' ? require(`./${n}.js`) : T);
  const K = need('course'), Ru = need('rules'), N = need('net');
  const M = typeof module !== 'undefined' ? require('../../engine/client/index.js') : globalThis.MUMR;
  const Q = M.physics.quat;
  const STICK = { H: 0.06, REACH: 0.04, SPAN: 0.06, LAUNCH: 0.6 };       // knob height above the table, pinch reach, hand offset for full tilt
  const TRAY = { H: 0.03, REACH: 0.05 };
  const BALL = { r: 0.0225, density: 2500, push: 0.2 };                   // push: m/s it leaves the pad with
  const BRICK = { size: [0.06, 0.03, 0.03], density: 700 };
  const HAND_ACC = 1;                                                     // m/s^2: how hard a hand pushes a rolling boulder (it is heavy: about the slope's own pull)
  const VIRTUAL = { hx: 0.7, hy: 0.35, z: 0.74 };
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const len = (a) => Math.hypot(a[0], a[1], a[2]);
  const slotOf = (s) => (Number.isInteger(s.slot) ? s.slot : (/^p(\d+)-/.exec(s.id) || [])[1] !== undefined ? +/^p(\d+)-/.exec(s.id)[1] : null);
  const clamp1 = (v) => Math.max(-1, Math.min(1, v));

  class Referee {
    // opts: { Engine (M.physics.JoltWorld), session ({ peers: Map, emit(e), doc }), room ({ local() } the real room, common frame), life }
    constructor(opts = {}) {
      if (!opts.Engine) throw new Error('Tumblekeep needs Jolt (npm install)');
      this.session = opts.session; this.room = opts.room || null; this.life = opts.life || (() => {});
      this.rules = new Ru.Rules(); this.world = new opts.Engine({ floor: true });
      this.grips = new M.grab.Grips(); this.t = 0; this.lastRev = -1;
      this.course = null; this.tableKey = null; this.realAt = undefined; this.roomKey = null;
      this.boulders = [null, null]; this.still = [0, 0]; this.walls = [[], []]; this.ghosts = [null, null]; this.breaks = [];
      this.sticks = [0, 1].map(() => ({ hand: null, tilt: [0, 0], dir: null, heldS: 0 }));
      this.seen = new Map();                                              // slot -> [x, y] where its hands were last
      this.nextId = 2;                                                    // each brick's id in the packet, kept for its life (0 and 1 are the boulders)
      this.publish();
    }
    destroy() { if (this.world.destroy) this.world.destroy(); }
    realRoom() { return this.room && this.room.local ? this.room.local() : null; }
    // the room the physics stands in: the real one, plus the virtual table's top when the table is virtual
    roomFor() {
      const real = this.realRoom(), tb = this.rules.s.table;
      if (!tb || !tb.virtual) return real;
      return { planes: ((real && real.planes) || []).concat([M.room.tablePlane(tb)]) };
    }
    here() { const s = this.session; return s && s.peers ? [...s.peers].filter(([, p]) => !p.host).map(([k]) => k).sort((a, b) => a - b) : []; }
    publish() {
      if (this.rules.s.rev === this.lastRev) return false;
      this.lastRev = this.rules.s.rev;
      if (this.session && this.session.emit) this.session.emit({ k: 'tkstate', s: this.rules.view() });
      return true;
    }
    // the host came back and the Document has a state: keep its table, back to Setup
    adopt(doc) { if (doc && doc.table) { this.rules.s.table = doc.table; this.rules.s.rev = (doc.rev || 0) + 1; this.rules.toSetup('The host came back: press Start'); this.rules.s.table = doc.table; } this.publish(); }
    joined(first) { const d = this.session && this.session.doc && this.session.doc.tumble; if (!first && d) this.adopt(d); else { this.lastRev = -1; this.publish(); } }
    moving() { return this.boulders.some(Boolean) || this.ghosts.some(Boolean); }
    boulderBody(k) { return this.boulders[k]; }

    // ---- the board's and the pages' requests (anybody may ask anything): -> true if it did something
    command(what, a = {}) {
      const r = this.rules, s = r.s, ph = s.phase, fin = (...v) => v.every(Number.isFinite);
      const ok = {
        table: () => {
          if (ph !== 'setup') return false;
          const t = M.room.tables(this.realRoom(), K.MIN_TABLE).find((x) => x.id === a.id && x.ok);
          return !!t && r.setTable(Object.assign({}, t, { virtual: false }));
        },
        virtual: () => ph === 'setup' && fin(a.cx, a.cy, a.ang) && r.setTable(Object.assign({ id: 'virtual', cx: a.cx, cy: a.cy, ang: a.ang, virtual: true }, VIRTUAL)),
        move: () => ph === 'setup' && !!s.table && s.table.virtual && fin(a.cx, a.cy, a.ang) && r.setTable(Object.assign({}, s.table, { cx: a.cx, cy: a.cy, ang: a.ang })),
        start: () => {
          if (ph !== 'setup' || !this.course) return false;
          const slots = this.here(), count = [0, 0], sides = {};
          for (const k of slots) if (this.seen.has(k)) { sides[k] = Ru.sideOf(this.course, this.seen.get(k)); count[sides[k]]++; }
          for (const k of slots) if (sides[k] === undefined) { sides[k] = count[0] <= count[1] ? 0 : 1; count[sides[k]]++; }
          return r.start(slots, (k) => sides[k], this.t);
        },
        again: () => { if (ph === 'setup') return false; this.clearPlay(); return r.again(this.t); },
      }[what];
      const did = ok ? !!ok() : false;
      if (did) { this.life(`tumblekeep: ${what}`); this.followTable(); }
      this.publish();
      return did;
    }
    clearPlay() {
      for (const k of [0, 1]) { if (this.boulders[k]) this.world.remove(this.boulders[k]); this.boulders[k] = null; for (const w of this.walls[k]) for (const b of w) this.world.remove(b); this.walls[k] = []; this.ghosts[k] = null; }
    }

    // ---- one host tick: dt seconds, nowMs, everybody's hands (common frame)
    step(dt, nowMs, hands) {
      dt = Math.min(dt, 0.025); this.t += dt; hands = hands || [];
      this.followRoom();
      this.followTable();
      for (const s of hands) { const k = slotOf(s), p = s.points && s.points[0]; if (k !== null && p) this.seen.set(k, [p.x, p.y]); }
      if (this.course) this.useHands(dt, hands);
      this.rules.tick(this.t);
      if (this.course) { this.boulderSteps(dt); this.handPush(dt, hands); }
      this.world.setHands(hands.filter((s) => !s.foot).map((s) => ({ id: s.id, spheres: this.ghostOf(s.id) !== null || this.stickOf(s.id) !== null || this.nearBoulder(s, 0.06) ? [] : M.physics.handLite(s, 0.012, 0.02), plate: null })), this.t);
      this.world.step(dt);
      if (this.course) this.checkBoulders(dt);
      this.publish();
    }
    // a new room (a headset uploaded one): a real table is found again as the top nearest the old one; none: back to Setup
    followRoom() {
      const real = this.realRoom();
      if (real === this.realAt) return;
      this.realAt = real;
      const tb = this.rules.s.table;
      if (tb && !tb.virtual) {
        const near = M.room.tables(real, K.MIN_TABLE).filter((x) => x.ok).map((x) => ({ x, d: Math.hypot(x.cx - tb.cx, x.cy - tb.cy) })).sort((a, b) => a.d - b.d)[0];
        const same = near && near.d <= 0.05 && Math.abs(near.x.hx - tb.hx) <= 0.05 && Math.abs(near.x.hy - tb.hy) <= 0.05 && Math.abs(Math.sin(near.x.ang - tb.ang)) <= 0.05;
        if (same) { /* a rescan of the same table: the course stays, and so does the game on it */ }
        else if (near && near.d <= 0.3) {
          this.rules.s.table = Object.assign({}, near.x, { virtual: false });
          if (this.rules.s.phase === 'match') { this.rules.resetBoulders(this.t); this.rules.say('The table moved: the course is built again'); } else this.rules._touch();
        }
        else { this.clearPlay(); this.rules.toSetup('The table is gone: pick one again'); this.life('tumblekeep: the table is gone'); }
      }
      this.roomKey = null;
    }
    // the course follows the table; the physics room follows the room and the virtual table
    followTable() {
      const tb = this.rules.s.table, key = JSON.stringify(tb);
      if (key !== this.tableKey) {
        this.tableKey = key;
        const was = this.course && JSON.stringify(this.course.table);
        this.course = tb ? K.fitCourse(tb) : null;
        if (!this.course || JSON.stringify(this.course.table) !== was) { this.clearPlay(); this.world.setFixtures(this.course ? this.course.fixtures : []); }
        this.roomKey = null;
      }
      const rk = `${tb && tb.virtual ? key : ''}|${this.realAt ? 'r' : '-'}`;
      if (this.roomKey !== rk || this.roomObj !== this.realAt) { this.roomKey = rk; this.roomObj = this.realAt; this.world.setRoom(this.roomFor()); }
    }
    ghostOf(id) { const k = this.ghosts.findIndex((g) => g && g.hand === id); return k < 0 ? null : k; }
    stickOf(id) { const k = this.sticks.findIndex((st) => st.hand === id); return k < 0 ? null : k; }
    knob(k) { const p = this.course.sticks[k]; return [p[0], p[1], p[2] + STICK.H]; }
    // the lane's forward and right (common frame, level) for lane k
    axes(k) { const a = this.course.table.ang + (k ? Math.PI : 0); return { f: [Math.cos(a), Math.sin(a), 0], r: [Math.sin(a), -Math.cos(a), 0] }; }

    // ---- the hands: sticks, trays, carried walls, a controller's thumbstick
    useHands(dt, hands) {
      const grips = this.grips.update(hands), c = this.course, s = this.rules.s;
      const gripOf = (id) => grips.find((g) => g.id === id);
      // let go
      for (const st of this.sticks) if (st.hand !== null) { const g = gripOf(st.hand); if (!g || g.kind !== 'pinch') { st.hand = null; st.tilt = [0, 0]; } }
      for (let k = 0; k < 2; k++) { const gh = this.ghosts[k]; if (gh) { const g = gripOf(gh.hand); if (!g || g.kind !== 'pinch') this.letGo(k); } }
      // take hold (the first pinch keeps what it took)
      for (const g of grips) {
        if (!g.start || g.kind !== 'pinch' || !g.at || this.stickOf(g.id) !== null || this.ghostOf(g.id) !== null) continue;
        const k = [0, 1].find((j) => this.sticks[j].hand === null && len(sub(g.at, this.knob(j))) <= STICK.REACH);
        if (k !== undefined) { const o = sub(g.at, this.knob(k)); this.sticks[k].hand = g.id; this.sticks[k].off = [o[0], o[1], 0]; continue; }
        const tk = [0, 1].find((j) => !this.ghosts[j] && len(sub(g.at, [c.trays[j][0], c.trays[j][1], c.trays[j][2] + TRAY.H])) <= TRAY.REACH);
        if (tk !== undefined && s.phase === 'match') {
          if (this.walls[tk].length >= Ru.T.WALLS_MAX) this.rules.say(`${['Orange', 'Blue'][tk]} has built all ${Ru.T.WALLS_MAX} walls`);
          else this.ghosts[tk] = { hand: g.id, p: g.at.slice(), yaw: 0 };
        }
      }
      // holding
      for (let k = 0; k < 2; k++) {
        const st = this.sticks[k];
        if (st.hand !== null) {
          const g = gripOf(st.hand), d = sub(sub(g.at, this.knob(k)), st.off || [0, 0, 0]), ax = this.axes(k);
          st.tilt = [clamp1((d[0] * ax.f[0] + d[1] * ax.f[1]) / STICK.SPAN), clamp1((d[0] * ax.r[0] + d[1] * ax.r[1]) / STICK.SPAN)];
        }
        const gh = this.ghosts[k];
        if (gh) {
          const g = gripOf(gh.hand), src = hands.find((h) => h.id === gh.hand), hq = src && M.physics.handQuat(src);
          gh.p = g.at.slice();
          if (hq) { const f = Q.rotate(hq, [1, 0, 0]); gh.yaw = Math.atan2(f[1], f[0]) - c.table.ang; }
        }
      }
      // a controller's thumbstick moves its side's stick while no hand holds it (WebXR: pushed forward is negative y)
      for (const h of hands) {
        const slot = slotOf(h), side = slot === null ? undefined : s.sides[slot];
        if (!h.ctrl || !h.pad || side === undefined || this.sticks[side].hand !== null) continue;
        const v = [clamp1(-(h.pad.y || 0)), clamp1(h.pad.x || 0)];
        if (Math.hypot(v[0], v[1]) > 0.15 || h.id === this.sticks[side].pad) { this.sticks[side].tilt = v; this.sticks[side].pad = Math.hypot(v[0], v[1]) > 0.15 ? h.id : null; }
      }
      // holding one direction builds the push up (stickForce's ramp)
      for (const st of this.sticks) {
        const m = Math.hypot(st.tilt[0], st.tilt[1]);
        if (m < 0.2) { st.dir = null; st.heldS = 0; continue; }
        const d = [st.tilt[0] / m, st.tilt[1] / m];
        if (st.dir && d[0] * st.dir[0] + d[1] * st.dir[1] > Math.cos(Math.PI / 6)) st.heldS += dt; else { st.dir = d; st.heldS = 0; }
      }
    }
    // a carried wall let go: built where it may go, else back to its tray
    placing(k) { const gh = this.ghosts[k], b = this.boulders[1 - k]; return Ru.placeWall(this.course, k, gh.p, gh.yaw, b && this.rules.s.boulders[1 - k].state === 'rolling' ? b.p : null); }
    letGo(k) {
      const c = this.course, r = this.placing(k);
      this.ghosts[k] = null;
      if (!r.ok) { this.rules.say({ lane: 'A wall goes on the lane coming at you', zone: 'Not on the start pad or in front of the gate', ahead: 'Not right in front of a rolling boulder' }[r.why] + ': back to the tray'); return false; }
      // the bricks lie on the lane's slope (lane 1 - k), each at the surface under its own middle
      const lk = 1 - k, slope = Math.atan2(K.C.RISE, c.len), local = K.mul(Q.fromAxisAngle([0, 1, 0], lk ? -slope : slope), Q.fromAxisAngle([0, 0, 1], r.yaw + Math.PI / 2));
      const q = Q.normalize(K.mul(Q.fromAxisAngle([0, 0, 1], c.table.ang), local)), mid = K.fromCommon(c, r.p), axis = [-Math.sin(r.yaw), Math.cos(r.yaw)], bricks = [];
      for (let row = 0; row < 2; row++) for (let i = -1; i <= 1; i++) {
        const u = mid[0] + axis[0] * i * BRICK.size[0], v = mid[1] + axis[1] * i * BRICK.size[0];
        const p = K.toCommon(c, [u, v, K.surface(c, lk, u) + (BRICK.size[2] * (row + 0.5)) / Math.cos(slope) + 0.001]);
        const b = this.world.add(M.physics.makeBox({ size: BRICK.size, density: BRICK.density, friction: { s: 0.6, k: 0.5 }, restitution: 0.1, p, q }));
        b.tkId = this.nextId; this.nextId = this.nextId >= 60000 ? 2 : this.nextId + 1; bricks.push(b);
      }
      this.walls[k].push(bricks);
      this.life(`tumblekeep: ${['orange', 'blue'][k]} built a wall (${this.walls[k].length})`);
      return true;
    }

    // ---- the boulders: made on the pad when ready, launched by the stick, pushed by it while they roll
    boulderSteps(dt) {
      const c = this.course, s = this.rules.s;
      for (let k = 0; k < 2; k++) {
        const st = s.boulders[k].state, ax = this.axes(k);
        if (st === 'building') { if (this.boulders[k]) { this.world.remove(this.boulders[k]); this.boulders[k] = null; } continue; }
        const pad = K.padAt(c, k, BALL.r);
        if (!this.boulders[k]) this.boulders[k] = this.world.add(M.physics.makeBall({ r: BALL.r, density: BALL.density, p: pad }));
        const b = this.boulders[k], stick = this.sticks[k];
        if (st === 'ready') {
          if (stick.tilt[0] > STICK.LAUNCH && this.rules.launch(k, this.t)) { b.v = ax.f.map((v) => v * BALL.push); this.still[k] = 0; this.life(`tumblekeep: ${['orange', 'blue'][k]} launched`); }
          else { b.p = pad.slice(); b.v = [0, 0, 0]; b.w = [0, 0, 0]; }
          this.world.wake(b);
        } else {
          const f = Ru.stickForce(stick.tilt, stick.heldS);
          if (f[0] || f[1]) { for (let j = 0; j < 3; j++) b.v[j] += (ax.f[j] * f[0] + ax.r[j] * f[1]) * dt; this.world.wake(b); }
        }
      }
    }
    // A boulder is heavy: a hand does not touch it through the physics (a hand's spheres would stop it dead), the referee pushes it away from
    // the hand by at most HAND_ACC m/s^2 instead. nearBoulder: a hand close enough to a rolling boulder to leave out of the physics.
    rolling(k) { return this.boulders[k] && this.rules.s.boulders[k].state === 'rolling' ? this.boulders[k] : null; }
    nearBoulder(s, reach) { return [0, 1].some((k) => { const b = this.rolling(k); return b && (s.points || []).some((p) => len(sub([p.x, p.y, p.z], b.p)) < BALL.r + reach); }); }
    handPush(dt, hands) {
      for (let k = 0; k < 2; k++) {
        const b = this.rolling(k);
        if (!b) continue;
        const d = [0, 0, 0];
        for (const h of hands) if (!h.foot) for (const p of h.points || []) { const e = sub(b.p, [p.x, p.y, p.z]), l = len(e); if (l < BALL.r + 0.015 && l > 1e-6) { d[0] += e[0] / l; d[1] += e[1] / l; } }
        const m = Math.hypot(d[0], d[1]);
        if (m > 1e-6) { b.v[0] += (d[0] / m) * HAND_ACC * dt; b.v[1] += (d[1] / m) * HAND_ACC * dt; this.world.wake(b); }
      }
    }
    checkBoulders(dt) {
      const c = this.course;
      for (let k = 0; k < 2; k++) {
        const b = this.boulders[k];
        if (!b || this.rules.s.boulders[k].state !== 'rolling') continue;
        const f = K.along(c, k, b.p), local = K.fromCommon(c, b.p);
        let why = null;
        if (f > 1 - (BALL.r + 0.012) / c.len) why = 'gate';
        else if (Math.abs(local[1] - c.lanes[k].v) > K.C.LANE_W / 2 + 0.03 || local[2] < -0.05 || f > 1.05 || f < -0.1) why = 'lost';
        else { this.still[k] = len(b.v) < Ru.T.STUCK_V ? this.still[k] + dt : 0; if (this.still[k] >= Ru.T.STUCK_S) why = 'stuck'; }
        if (why) {
          this.breaks.push({ k, why, t: this.t });
          this.world.remove(b); this.boulders[k] = null; this.still[k] = 0;
          this.rules.broke(k, why, this.t);
          this.life(`tumblekeep: ${['orange', 'blue'][k]} boulder broke: ${why}`);
        }
      }
    }

    // ---- what the pages draw (net.js)
    pack() {
      const s = this.rules.s, items = [];
      this.boulders.forEach((b, k) => { if (b) items.push({ i: k, kind: N.KIND.boulder, side: k, p: b.p, q: b.q }); });
      this.walls.forEach((ws, k) => ws.forEach((w) => w.forEach((b) => items.push({ i: b.tkId, kind: N.KIND.brick, side: k, p: b.p, q: b.q }))));
      // a carried wall is shown where it would land (snapped, on the lane) when it may go there, else at the hand and refused
      this.ghosts.forEach((g, k) => {
        if (!g || !this.course) return;
        const r = this.placing(k), yaw = this.course.table.ang + (r.ok ? r.yaw : g.yaw) + Math.PI / 2;
        items.push({ i: 60001 + k, kind: r.ok ? N.KIND.ghost : N.KIND.refused, side: k, p: r.ok ? r.p : g.p, q: Q.fromAxisAngle([0, 0, 1], yaw) });
      });
      return { sticks: this.sticks.map((st) => st.tilt.slice()), boulders: s.boulders.map((b) => N.STATE[b.state]), build: [0, 1].map((k) => this.rules.built(k, this.t)), items };
    }
  }

  Object.assign(T, { Referee, STICK, TRAY, BALL, BRICK });
})(typeof module !== 'undefined' ? module.exports : (globalThis.TUMBLE = globalThis.TUMBLE || {}));
