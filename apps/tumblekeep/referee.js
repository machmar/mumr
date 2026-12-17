// The referee: the PC host's game. It runs one Jolt world (the table, the course's fixtures and the fixed blocks as statics, both boulders,
// the loose blocks, everybody's hands), reads the sticks, the trays and the blocks being carried off the hands' pinches, applies the rules
// (rules.js), and keeps the shared state in the Document. Nobody else simulates anything: the pages draw what the host sends (net.js).
// No THREE and no DOM; the Node tests drive it with pretend hands and a pretend clock.
(function (T) {
  const need = (n) => (typeof module !== 'undefined' ? require(`./${n}.js`) : T);
  const K = need('course'), Ru = need('rules'), N = need('net');
  const M = typeof module !== 'undefined' ? require('../../engine/client/index.js') : globalThis.MUMR;
  const Q = M.physics.quat;
  const STICK = { H: 0.06, REACH: 0.04, SPAN: 0.06, LAUNCH: 0.6 };       // knob height above the shelf, pinch reach, hand offset for full tilt
  const TRAY = { H: 0.03, REACH: 0.045 };
  const BALL = { r: 0.015, density: 9000, push: 0.15 };                   // (heavy: it is meant to feel like a god's rock, not a marble)                   // push: m/s it leaves the pad with
  const HAND_ACC = 0.35;                                                     // m/s^2: how hard a hand pushes a rolling boulder (it is heavy)
  const WEAR = { IMPACT_K: 35, GRIND: 10, TOUCH: 0.004 };                 // (120 wore a block away in one hit: the first headset run)                // block health lost per m/s of knock, per second of grinding; contact distance
  const PICK = 0.03;                                                      // m: how near a pinch must be to a loose block lying off the lanes
  const VIRTUAL = { hx: 0.7, hy: 0.35, z: 0.74 };
  const SIDE = ['orange', 'blue'];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const len = (a) => Math.hypot(a[0], a[1], a[2]);
  const slotOf = (s) => { if (Number.isInteger(s.slot)) return s.slot; const m = /^p(\d+)-/.exec(s.id || ''); return m ? +m[1] : null; };
  const clamp1 = (v) => Math.max(-1, Math.min(1, v));
  // the distance from a point to a turned box { size, p, q }
  function boxDist(p, b) { const l = Q.rotate(Q.conj(b.q), sub(p, b.p)); return len(l.map((v, i) => Math.max(0, Math.abs(v) - b.size[i] / 2))); }

  class Referee {
    // opts: { Engine (M.physics.JoltWorld), session ({ peers: Map, emit(e), doc }), room ({ local() } the real room, common frame), life }
    constructor(opts = {}) {
      if (!opts.Engine) throw new Error('Tumblekeep needs Jolt (npm install)');
      this.session = opts.session; this.room = opts.room || null; this.life = opts.life || (() => {});
      this.rules = new Ru.Rules(); this.world = new opts.Engine({ floor: true });
      this.grips = new M.grab.Grips(); this.t = 0; this.lastRev = -1;
      this.course = null; this.tableKey = null; this.realAt = undefined; this.roomKey = null; this.roomObj = undefined;
      this.boulders = [null, null]; this.still = [0, 0]; this.speed = [0, 0]; this.grinding = [false, false]; this.blocks = []; this.ghosts = [null, null]; this.breaks = [];
      this.sticks = [0, 1].map(() => ({ hand: null, off: [0, 0, 0], tilt: [0, 0], dir: null, heldS: 0, pad: null }));
      this.seen = new Map(); this.nextId = 2; this.ruins = []; this.holds = new Map();      // holds: hand id -> { blk, prev, v } a loose block in a hand
      this.publish();
    }
    destroy() { if (this.world.destroy) this.world.destroy(); }
    realRoom() { return this.room && this.room.local ? this.room.local() : null; }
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
    adopt(doc) { if (doc && doc.table) { this.rules.s.rev = (doc.rev || 0) + 1; this.rules.toSetup('The host came back: press Start'); this.rules.s.table = doc.table; if (doc.map) this.rules.s.map = doc.map; } this.publish(); }
    joined(first) { const d = this.session && this.session.doc && this.session.doc.tumble; if (!first && d) this.adopt(d); else { this.lastRev = -1; this.publish(); } }
    moving() { return this.boulders.some(Boolean) || this.ghosts.some(Boolean) || this.blocks.some((b) => b.body && !b.body.asleep); }
    boulderBody(k) { return this.boulders[k]; }
    rolling(k) { return this.boulders[k] && this.rules.s.boulders[k].state === 'rolling' ? this.boulders[k] : null; }

    // ---- the boards' and the pages' requests (anybody may ask anything): -> true if it did something
    command(what, a = {}) {
      const r = this.rules, s = r.s, ph = s.phase, fin = (...v) => v.every(Number.isFinite);
      const ok = {
        table: () => {
          if (ph !== 'setup') return false;
          const t = M.room.tables(this.realRoom(), K.minTable(s.map)).find((x) => x.id === a.id && x.ok);
          return !!t && r.setTable(Object.assign({}, t, { virtual: false }));
        },
        // a new virtual table, or the one there is moved to where it is asked for
        virtual: () => ph === 'setup' && fin(a.cx, a.cy, a.ang) && r.setTable(Object.assign({ id: 'virtual', virtual: true }, VIRTUAL, { cx: a.cx, cy: a.cy, ang: a.ang })),
        move: () => ph === 'setup' && !!s.table && s.table.virtual && fin(a.cx, a.cy, a.ang) && r.setTable(Object.assign({}, s.table, { cx: a.cx, cy: a.cy, ang: a.ang })),
        map: () => { const ids = K.MAPS.map((m) => m.id); return r.setMap(a.id && ids.includes(a.id) ? a.id : ids[(ids.indexOf(s.map) + 1) % ids.length]); },
        start: () => {
          if (ph !== 'setup' || !this.course) return false;
          const slots = this.here(), count = [0, 0], sides = {};
          for (const k of slots) if (this.seen.has(k)) { sides[k] = Ru.sideOf(this.course, this.seen.get(k)); count[sides[k]]++; }
          for (const k of slots) if (sides[k] === undefined) { sides[k] = count[0] <= count[1] ? 0 : 1; count[sides[k]]++; }
          this.clearPlay();
          return r.start(slots, (k) => sides[k], this.t);
        },
        again: () => { if (ph === 'setup') return false; this.clearPlay(); return r.again(this.t); },
        // End: back to Setup with the same table (to change the map or the table); the virtual table raised or lowered, and turned
        end: () => { if (ph === 'setup') return false; this.clearPlay(); return r.endMatch(); },
        raise: () => ph === 'setup' && !!s.table && s.table.virtual && fin(a.dz) && r.setTable(Object.assign({}, s.table, { z: Math.max(0.5, Math.min(1.2, +(s.table.z + a.dz).toFixed(4))) })),
        turn: () => ph === 'setup' && !!s.table && s.table.virtual && fin(a.da) && r.setTable(Object.assign({}, s.table, { ang: s.table.ang + a.da })),
      }[what];
      const did = ok ? !!ok() : false;
      if (did) { this.life(`tumblekeep: ${what}${a.id ? ` ${a.id}` : ''}`); this.followTable(); }
      this.publish();
      return did;
    }
    clearPlay() {
      for (const k of [0, 1]) { if (this.boulders[k]) this.world.remove(this.boulders[k]); this.boulders[k] = null; this.ghosts[k] = null; }
      for (const b of this.blocks) if (b.body) this.world.remove(b.body);
      this.blocks = []; this.ruins = []; this.holds.clear(); this.refreshFixtures();
    }
    // the static world (the course's fixtures, the fixed blocks, the room) is rebuilt at most once a tick, just before the step: a rebuild of a
    // few hundred statics costs milliseconds, and several in one tick without a step between ran Jolt out of tree nodes (the host died)
    refreshFixtures() { this.fixDirty = true; }
    applyWorld() {
      if (!this.fixDirty && !this.roomDirty) return;
      this.world.fixtures = this.course ? this.course.fixtures.concat(this.blocks.filter((b) => b.kind === 'fixed')) : [];
      this.world.setRoom(this.roomFor());
      this.fixDirty = false; this.roomDirty = false;
    }

    // ---- one host tick: dt seconds, nowMs, everybody's hands (common frame)
    step(dt, nowMs, hands) {
      dt = Math.min(dt, 0.025); this.t += dt; hands = (hands || []).filter((h) => !h.foot);
      this.followRoom();
      this.followTable();
      for (const h of hands) { const k = slotOf(h), p = h.points && h.points[0]; if (k !== null && p) this.seen.set(k, [p.x, p.y]); }
      if (this.course) { this.numbCheck(hands); this.useHands(dt, hands); }
      this.rules.tick(this.t, dt);
      if (this.course) { this.boulderSteps(dt); this.handPush(dt, hands); }
      const before = this.boulders.map((b) => (b ? b.v.slice() : null));
      this.applyWorld();
      // a frozen hand moves nothing; a hand that holds something pushes nothing; and none touches a boulder through the physics
      this.world.setHands(hands.map((h) => ({ id: h.id, spheres: this.rules.isNumb(h.id, this.t) || this.holds.has(h.id) || this.ghostOf(h.id) !== null || this.stickOf(h.id) !== null || this.nearBoulder(h, 0.03) ? [] : M.physics.handLite(h, 0.012, 0.02), plate: null })), this.t);
      this.world.step(dt);
      if (this.course) { this.wear(dt, before); this.dropLoose(); this.checkBoulders(dt); }
      this.publish();
    }
    // a new room (a headset uploaded one): a real table that moved a centimetre or two is the same table; one that moved more is found again
    // as the top nearest the old one (the course is laid again); none: back to Setup
    followRoom() {
      const real = this.realRoom();
      if (real === this.realAt) return;
      this.realAt = real;
      const tb = this.rules.s.table;
      if (tb && !tb.virtual) {
        const near = M.room.tables(real, K.minTable(this.rules.s.map)).filter((x) => x.ok).map((x) => ({ x, d: Math.hypot(x.cx - tb.cx, x.cy - tb.cy) })).sort((a, b) => a.d - b.d)[0];
        const same = near && near.d <= 0.05 && Math.abs(near.x.hx - tb.hx) <= 0.05 && Math.abs(near.x.hy - tb.hy) <= 0.05 && Math.abs(Math.sin(near.x.ang - tb.ang)) <= 0.05;
        if (same) { /* the same table: the course and the game on it stay */ }
        else if (near && near.d <= 0.3) {
          this.rules.s.table = Object.assign({}, near.x, { virtual: false });
          if (this.rules.s.phase === 'match') { this.rules.resetBoulders(this.t); this.rules.say('The table moved: the course is built again'); } else this.rules._touch();
        } else { this.clearPlay(); this.rules.toSetup('The table is gone: pick one again'); this.life('tumblekeep: the table is gone'); }
      }
      this.roomKey = null;
    }
    followTable() {
      const tb = this.rules.s.table, key = JSON.stringify([tb, this.rules.s.map]);
      if (key !== this.tableKey) {
        this.tableKey = key;
        this.course = tb ? K.fitCourse(tb, this.rules.s.map) : null;
        this.clearPlay();
        this.roomKey = null;
      }
      const rk = `${tb && tb.virtual ? JSON.stringify(tb) : ''}`;
      if (this.roomKey !== rk || this.roomObj !== this.realAt) { this.roomKey = rk; this.roomObj = this.realAt; this.roomDirty = true; }
    }
    ghostOf(id) { const k = this.ghosts.findIndex((g) => g && g.hand === id); return k < 0 ? null : k; }
    stickOf(id) { const k = this.sticks.findIndex((st) => st.hand === id); return k < 0 ? null : k; }
    knob(k) { const p = this.course.sticks[k]; return [p[0], p[1], p[2] + STICK.H]; }
    trayAt(k, kind) { const p = this.course.trays[k][kind]; return [p[0], p[1], p[2] + TRAY.H]; }
    // the stick's own forward and right: forward points from its shelf into the table
    stickAxes(k) { const a = this.course.table.ang + (k ? Math.PI : 0); return { f: [Math.cos(a), Math.sin(a), 0], r: [Math.sin(a), -Math.cos(a), 0] }; }
    // the lane's forward and right where a boulder is
    laneAxes(k, p) { const d = K.locate(this.course, k, p).dir; return { f: [d[0], d[1], 0], r: [d[1], -d[0], 0] }; }
    nearBoulder(h, reach) { return [0, 1].some((k) => { const b = this.boulders[k]; return b && (h.points || []).some((p) => len(sub([p.x, p.y, p.z], b.p)) < BALL.r + reach); }); }

    // ---- numb hands: a hand that touches the other side's boulder can take nothing for NUMB_S seconds (and lets go of what it holds)
    numbCheck(hands) {
      const s = this.rules.s;
      for (const h of hands) {
        const side = s.sides[slotOf(h)];
        for (let k = 0; k < 2; k++) {
          const b = this.boulders[k];
          if (!b || k === side || this.rules.isNumb(h.id, this.t)) continue;
          if ((h.points || []).some((p) => len(sub([p.x, p.y, p.z], b.p)) < BALL.r + 0.015)) { this.rules.numb(h.id, this.t); this.life(`tumblekeep: ${h.id} is numb (touched ${SIDE[k]}'s boulder)`); }
        }
      }
    }

    // ---- the hands: sticks, trays, fixed blocks carried to their place, loose blocks held and thrown, a controller's thumbstick
    useHands(dt, hands) {
      const s = this.rules.s, numb = (id) => this.rules.isNumb(id, this.t);
      const grips = this.grips.update(hands), gripOf = (id) => grips.find((g) => g.id === id && g.kind === 'pinch' && !numb(id));
      const sideOf = (id) => { const h = hands.find((x) => x.id === id); return h ? s.sides[slotOf(h)] : undefined; };
      // a frozen hand drops everything: a fixed block back to its tray (refunded), a loose block where it is
      for (let k = 0; k < 2; k++) { const gh = this.ghosts[k]; if (gh && numb(gh.hand)) { this.ghosts[k] = null; this.rules.reward(k, Ru.T.COST.fixed, 'refund'); this.rules.say('A frozen hand drops its block: back to the tray'); } }
      // letting go
      for (const st of this.sticks) if (st.hand !== null && !gripOf(st.hand)) { st.hand = null; st.tilt = [0, 0]; }
      for (let k = 0; k < 2; k++) { const gh = this.ghosts[k]; if (gh && !gripOf(gh.hand)) this.letGo(k); }
      for (const [id, h] of [...this.holds]) if (!gripOf(id) || !this.blocks.includes(h.blk)) {
        this.holds.delete(id);
        if (this.blocks.includes(h.blk)) { this.world.release(h.blk.body); h.blk.body.v = h.v.slice(); this.world.wake(h.blk.body); }        // (thrown with the hand's speed)
      }
      // taking hold (the first pinch keeps what it took)
      for (const g of grips) {
        if (!g.start || g.kind !== 'pinch' || !g.at || numb(g.id) || this.stickOf(g.id) !== null || this.ghostOf(g.id) !== null || this.holds.has(g.id)) continue;
        const k = [0, 1].find((j) => this.sticks[j].hand === null && len(sub(g.at, this.knob(j))) <= STICK.REACH);
        if (k !== undefined) { const o = sub(g.at, this.knob(k)); Object.assign(this.sticks[k], { hand: g.id, off: [o[0], o[1], 0] }); continue; }
        // a loose block anywhere (on the course, on the table, in flight) that no other hand holds
        const held = new Set([...this.holds.values()].map((h) => h.blk));
        const blk = this.blocks.find((b) => b.kind === 'loose' && !held.has(b) && len(sub(g.at, b.body.p)) <= PICK);
        if (blk) { this.holds.set(g.id, this.grip(g, blk, hands)); continue; }
        if (s.phase !== 'match') continue;
        // a tray: paid for at once (the pages pop up the price); a fixed block is carried to its place, a loose one is in the hand
        for (const j of [0, 1]) for (const kind of ['fixed', 'loose']) {
          if (len(sub(g.at, this.trayAt(j, kind))) > TRAY.REACH || (kind === 'fixed' && this.ghosts[j]) || this.holds.has(g.id)) continue;
          if (!this.rules.pay(j, kind)) { this.rules.say(`${['Orange', 'Blue'][j]} has not got the gold for a ${kind} block (${Ru.T.COST[kind]})`); continue; }
          if (kind === 'fixed') {
            // a fixed block is carried in the hand, turning with it (it starts turned the way the hand points); an outline shows where it will snap
            const src = hands.find((x) => x.id === g.id), hq = (src && M.physics.handQuat(src)) || null, f = hq ? Q.rotate(hq, [1, 0, 0]) : [1, 0, 0];
            const q0 = Q.fromAxisAngle([0, 0, 1], Math.atan2(f[1], f[0]));
            this.ghosts[j] = { hand: g.id, kind, p: g.at.slice(), q: q0, gq0: q0, hq0: hq, yaw: Math.atan2(f[1], f[0]) };
          }
          else {
            const nb = { id: this.newId(), kind: 'loose', side: j, body: this.world.add(M.physics.makeBox({ size: Ru.BLOCK.loose.slice(), density: 400, friction: { s: 0.5, k: 0.4 }, restitution: 0.1, p: g.at.slice() })) };
            this.blocks.push(nb); this.holds.set(g.id, this.grip(g, nb, hands));
            this.life(`tumblekeep: ${SIDE[j]} took a loose block`);
          }
        }
      }
      // holding: the stick follows the pinch, a carried fixed block shows where it would go, a loose block is held by a spring to the pinch
      for (let k = 0; k < 2; k++) {
        const st = this.sticks[k];
        if (st.hand !== null) {
          const g = gripOf(st.hand), d = sub(sub(g.at, this.knob(k)), st.off), ax = this.stickAxes(k);
          st.tilt = [clamp1((d[0] * ax.f[0] + d[1] * ax.f[1]) / STICK.SPAN), clamp1((d[0] * ax.r[0] + d[1] * ax.r[1]) / STICK.SPAN)];
        }
        const gh = this.ghosts[k];
        if (gh) {
          const g = gripOf(gh.hand), src = hands.find((h) => h.id === gh.hand), hq = src && M.physics.handQuat(src);
          gh.p = g.at.slice();
          if (hq && gh.hq0) gh.q = Q.normalize(K.mul(K.mul(hq, Q.conj(gh.hq0)), gh.gq0));
          const f = Q.rotate(gh.q, [1, 0, 0]); gh.yaw = Math.atan2(f[1], f[0]);
        }
      }
      // a held loose block stays where it was taken in the hand and turns with the hand (second headset run: it kept its own turn and
      // jumped onto the pinch point, so it did not feel held)
      for (const [id, h] of this.holds) {
        const g = gripOf(id), src = hands.find((x) => x.id === id), hq = src && M.physics.handQuat(src), v = sub(g.at, h.prev).map((x) => x / Math.max(dt, 1e-3));
        h.v = h.v.map((x, i) => x + (v[i] - x) * 0.5); h.prev = g.at.slice();
        let q = h.bq0, off = h.off;
        if (hq && h.hq0) { const turn = K.mul(hq, Q.conj(h.hq0)); q = Q.normalize(K.mul(turn, h.bq0)); off = Q.rotate(turn, h.off); }
        this.world.hold(h.blk.body, { p: [g.at[0] + off[0], g.at[1] + off[1], g.at[2] + off[2]], q, v: h.v }, { spring: 30, speed: 8, breakAway: 2 });
      }
      // a controller's thumbstick moves its side's stick while no hand holds it (WebXR: pushed forward is negative y)
      for (const h of hands) {
        const side = s.sides[slotOf(h)];
        if (!h.ctrl || !h.pad || side === undefined || this.sticks[side].hand !== null) continue;
        const v = [clamp1(-(h.pad.y || 0)), clamp1(h.pad.x || 0)], st = this.sticks[side];
        if (Math.hypot(v[0], v[1]) > 0.15 || h.id === st.pad) { st.tilt = v; st.pad = Math.hypot(v[0], v[1]) > 0.15 ? h.id : null; }
      }
      for (const st of this.sticks) {
        const m = Math.hypot(st.tilt[0], st.tilt[1]);
        if (m < 0.2) { st.dir = null; st.heldS = 0; continue; }
        const d = [st.tilt[0] / m, st.tilt[1] / m];
        if (st.dir && d[0] * st.dir[0] + d[1] * st.dir[1] > Math.cos(Math.PI / 6)) st.heldS += dt; else { st.dir = d; st.heldS = 0; }
      }
      void sideOf;
    }
    // what a hand remembers when it takes a block: where the block sits from the pinch, and the hand's and the block's turns then
    grip(g, blk, hands) {
      const src = hands.find((x) => x.id === g.id);
      return { blk, prev: g.at.slice(), v: [0, 0, 0], off: sub(blk.body.p, g.at), bq0: blk.body.q.slice(), hq0: (src && M.physics.handQuat(src)) || null };
    }
    newId() { const id = this.nextId; this.nextId = this.nextId >= 49000 ? 2 : this.nextId + 1; return id; }
    placing(k) {
      const gh = this.ghosts[k], rolls = [0, 1].map((j) => this.rolling(j)).filter(Boolean).map((b) => b.p);
      const blocks = this.blocks.map((b) => ({ p: b.body ? b.body.p : b.p, kind: b.kind }));
      return Ru.placeBlock(this.course, k, gh.kind, gh.p, gh.yaw, rolls, blocks, this.ruins);
    }
    // a carried fixed block let go: placed where it may go (it was paid for when it was taken), else back to its tray with its price back
    letGo(k) {
      const gh = this.ghosts[k], r = this.placing(k);
      this.ghosts[k] = null;
      const why = { lane: 'A fixed block goes on the course', zone: 'Not on a start pad or the strip before a gate', ahead: 'Not right in front of a rolling boulder', boulder: 'Not on top of a boulder', overlap: 'Not on another block', ruins: 'Not on the ruins of a fixed block' }[r.why];
      if (!r.ok) { this.rules.reward(k, Ru.T.COST.fixed, 'refund'); this.rules.say(`${why}: back to the tray`); return false; }
      const size = Ru.BLOCK.fixed, up = Q.rotate(r.q, [0, 0, 1]), p = r.p.map((v, i) => v + up[i] * (size[2] / 2 + 0.001));
      this.blocks.push({ id: this.newId(), kind: 'fixed', side: k, hp: Ru.T.BLOCK_HP, size: size.slice(), p, q: r.q }); this.refreshFixtures();
      this.rules.say('');
      this.life(`tumblekeep: ${SIDE[k]} placed a fixed block`);
      return true;
    }

    // ---- the boulders: made on the pad when ready, launched by the stick, pushed by it while they roll
    boulderSteps(dt) {
      const s = this.rules.s;
      for (let k = 0; k < 2; k++) {
        if (s.phase !== 'match') { if (this.boulders[k]) { this.world.remove(this.boulders[k]); this.boulders[k] = null; } continue; }
        const st = s.boulders[k].state;
        if (st === 'building') { if (this.boulders[k]) { this.world.remove(this.boulders[k]); this.boulders[k] = null; } continue; }
        const pad = K.padAt(this.course, k, BALL.r);
        if (!this.boulders[k]) this.boulders[k] = this.world.add(M.physics.makeBall({ r: BALL.r, density: BALL.density, p: pad }));
        const b = this.boulders[k], stick = this.sticks[k];
        if (st === 'ready') {
          if (stick.tilt[0] > STICK.LAUNCH && this.rules.launch(k, this.t)) { const f = this.laneAxes(k, pad).f; b.v = f.map((v) => v * BALL.push); this.still[k] = 0; this.life(`tumblekeep: ${SIDE[k]} launched`); }
          else { b.p = pad.slice(); b.v = [0, 0, 0]; b.w = [0, 0, 0]; }
          this.world.wake(b);
        } else {
          // the stick pushes in its own directions (away from its player, to their right), not the lane's: on a winding lane those turned (second headset run)
          const f = Ru.stickForce(stick.tilt, stick.heldS), ax = this.stickAxes(k);
          if (f[0] || f[1]) { for (let j = 0; j < 3; j++) b.v[j] += (ax.f[j] * f[0] + ax.r[j] * f[1]) * dt; this.world.wake(b); }
        }
      }
    }
    // A boulder is heavy: a hand does not touch it through the physics (a hand's spheres would stop it dead); the referee pushes it away from
    // the hand by at most HAND_ACC instead
    handPush(dt, hands) {
      for (let k = 0; k < 2; k++) {
        const b = this.rolling(k);
        if (!b) continue;
        const d = [0, 0, 0];
        for (const h of hands) for (const p of h.points || []) { const e = sub(b.p, [p.x, p.y, p.z]), l = len(e); if (l < BALL.r + 0.015 && l > 1e-6) { d[0] += e[0] / l; d[1] += e[1] / l; } }
        const m = Math.hypot(d[0], d[1]);
        if (m > 1e-6) { b.v[0] += (d[0] / m) * HAND_ACC * dt; b.v[1] += (d[1] / m) * HAND_ACC * dt; this.world.wake(b); }
      }
    }
    // After the step: a boulder's knocks cost it health; the fixed blocks it touches wear (by the knock, and while it grinds against them)
    wear(dt, before) {
      let gone = false;
      for (let k = 0; k < 2; k++) {
        const b = this.rolling(k), v0 = before[k];
        this.grinding[k] = false;
        if (!b || !v0) continue;
        // a knock is the level speed lost in the step (a block, a rail head-on, the other boulder); a change of slope or a landing is not one
        const dv = Math.max(0, Math.hypot(v0[0], v0[1]) - Math.hypot(b.v[0], b.v[1])), push = this.sticks[k].tilt[0] > 0.3 ? 2 : 1;
        for (const blk of this.blocks) {
          if (blk.kind !== 'fixed' || boxDist(b.p, blk) > BALL.r + WEAR.TOUCH) continue;
          this.grinding[k] = true;
          blk.hp -= dv * WEAR.IMPACT_K + WEAR.GRIND * push * dt;
          if (blk.hp <= 0) { gone = true; this.ruins.push({ p: blk.p.slice(), q: blk.q.slice() }); this.rules.reward(k, Ru.T.REWARD_WEAR, 'wear'); this.life(`tumblekeep: ${SIDE[k]} wore away a block`); }
        }
        if (this.rules.knock(k, dv)) this.breakBoulder(k, 'worn');
      }
      if (gone) { this.blocks = this.blocks.filter((x) => x.kind !== 'fixed' || x.hp > 0); this.refreshFixtures(); }
    }
    // loose blocks that fell off the table are gone
    dropLoose() {
      const z = this.course.table.z, out = this.blocks.filter((b) => b.kind === 'loose' && b.body.p[2] < z - 0.05);
      for (const b of out) { this.world.remove(b.body); this.blocks.splice(this.blocks.indexOf(b), 1); this.life('tumblekeep: a loose block fell off the table'); }
    }
    breakBoulder(k, why) {
      const b = this.boulders[k];
      this.breaks.push({ k, why, t: this.t, p: b ? b.p.slice() : null });
      if (b) this.world.remove(b);
      this.boulders[k] = null; this.still[k] = 0;
      this.rules.broke(k, why, this.t);
      this.life(`tumblekeep: ${SIDE[k]} boulder broke: ${why}`);
    }
    checkBoulders(dt) {
      const c = this.course;
      for (let k = 0; k < 2; k++) {
        const b = this.rolling(k);
        if (!b) continue;
        const at = K.locate(c, k, b.p), l = c.lanes[k], L = at.side ? l.sideLength : l.length, speed = len(b.v);
        if (at.s > 1 - (BALL.r + 0.012) / L && at.d < K.C.LANE_W) {
          const dmg = this.rules.gateHit(k, Math.max(speed, this.speed[k]), this.t);
          this.breaks.push({ k, why: 'gate', t: this.t, p: b.p.slice() }); this.world.remove(b); this.boulders[k] = null; this.still[k] = 0;
          this.life(`tumblekeep: ${SIDE[k]} boulder broke: gate (${dmg.toFixed(0)} damage, gate at ${Math.round(this.rules.s.gates[1 - k])})`);
          continue;
        }
        const pz = K.plazaAt(c, b.p);                     // (on a plaza it may roll anywhere: lost only when it drops off the floor)
        if (pz ? b.p[2] < pz.p[2] - 0.03 : (!at.open && at.d > K.C.LANE_W / 2 + 0.03) || at.d > 0.15 || b.p[2] < c.table.z - 0.03) { this.breakBoulder(k, 'lost'); continue; }
        this.still[k] = speed < Ru.T.STUCK_V && !this.grinding[k] ? this.still[k] + dt : 0;
        if (this.still[k] >= Ru.T.STUCK_S) { this.breakBoulder(k, 'stuck'); continue; }
        this.speed[k] = speed;
      }
    }

    // ---- what the pages draw (net.js): val is a boulder's or a fixed block's health (0..127), or for a carried block 1 when it is a fixed one
    pack() {
      const s = this.rules.s, items = [], hp = (v, max) => Math.max(0, Math.min(127, Math.round((v / max) * 127)));
      this.boulders.forEach((b, k) => { if (b) items.push({ i: k, kind: N.KIND.boulder, side: k, val: hp(s.boulders[k].hp, Ru.T.BOULDER_HP), p: b.p, q: b.q }); });
      this.ruins.forEach((r, i) => items.push({ i: 50000 + i, kind: N.KIND.ruin, side: 0, val: 0, p: r.p, q: r.q }));
      for (const b of this.blocks) items.push(b.kind === 'fixed' ? { i: b.id, kind: N.KIND.fixed, side: b.side, val: hp(b.hp, Ru.T.BLOCK_HP), p: b.p, q: b.q } : { i: b.id, kind: N.KIND.loose, side: b.side, val: 0, p: b.body.p, q: b.body.q });
      this.ghosts.forEach((g, k) => {
        if (!g || !this.course) return;
        // the block in the hand, as the hand holds it (red where it may not go), and an outline on the course where it will snap
        const r = this.placing(k), size = Ru.BLOCK[g.kind];
        items.push({ i: 60001 + k, kind: r.ok ? N.KIND.ghost : N.KIND.refused, side: k, val: g.kind === 'fixed' ? 1 : 0, p: g.p, q: g.q || Q.fromAxisAngle([0, 0, 1], g.yaw) });
        if (r.ok) { const up = Q.rotate(r.q, [0, 0, 1]); items.push({ i: 60011 + k, kind: N.KIND.mark, side: k, val: 1, p: r.p.map((v, i) => v + up[i] * size[2] / 2), q: r.q }); }
      });
      return { sticks: this.sticks.map((st) => st.tilt.slice()), boulders: s.boulders.map((b) => N.STATE[b.state]), build: [0, 1].map((k) => this.rules.built(k, this.t)), items };
    }
  }

  Object.assign(T, { Referee, STICK, TRAY, BALL, HAND_ACC });
})(typeof module !== 'undefined' ? module.exports : (globalThis.TUMBLE = globalThis.TUMBLE || {}));
