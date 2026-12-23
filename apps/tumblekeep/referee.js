// The referee: the PC host's game. It runs one Jolt world (the table, the course's fixtures and the fixed blocks as statics, both boulders,
// the loose blocks, everybody's hands), reads the sticks, the trays and the blocks being carried off the hands' pinches, applies the rules
// (rules.js), and keeps the shared state in the Document. Nobody else simulates anything: the pages draw what the host sends (net.js).
// No THREE and no DOM; the Node tests drive it with pretend hands and a pretend clock.
(function (T) {
  const need = (n) => (typeof module !== 'undefined' ? require(`./${n}.js`) : T);
  const K = need('course'), Ln = need('land'), PO = need('post'), Ru = need('rules'), N = need('net'), SC = need('screw');
  const M = typeof module !== 'undefined' ? require('../../engine/client/index.js') : globalThis.MUMR;
  const Q = M.physics.quat;
  // knob height above the shelf, pinch reach, hand offset for full tilt; and how far it has to be pushed to let a ready boulder roll off without a flick
  // (from REST or less since the boulder got ready, so that a stick still held from the last roll does not; and not while somebody pulls the finger)
  const STICK = { H: 0.06, REACH: 0.04, SPAN: 0.06, LOOSE: 0.6, REST: 0.3 };
  const FLICK = { H: 0.045, REACH: 0.035, SPAN: 0.7, MIN: 0.02,        // the small hand's fingertip above the shelf, pinch reach, the furthest pull and the least that flicks (the pull is a share of SPAN)
    EASY: 0.12, SPEED: [0.1, 0.7, 7] };                                     // up to EASY m: from a nudge to a good start (SPEED, in u); on to SPAN it grows ten times as strong
  // It always starts down the lane. Faster than FAST u a wall it slams into may not hold it: it bounces up, by HOP of the speed it lost there, and can fly
  // off. One that was blasted away falls slowly (AIR of the usual pull), and may fly
  // for LOST s before it counts as lost, to be seen
  const BLAST = { FAST: 2.6, HOP: 0.9, AIR: 0.3, LOST: 3.5 };
  // how fast (u) a pull of d metres sends it off
  function flickOf(d) {
    const [a, b, c] = FLICK.SPEED, e = FLICK.EASY, least = FLICK.MIN * FLICK.SPAN;
    return d <= e ? a + (b - a) * Math.max(0, (d - least) / (e - least)) : b * Math.pow(c / b, (d - e) / (FLICK.SPAN - e));
  }
  const TRAY = { H: 0.03, REACH: 0.045 };
  const BALL = { r: 0.015, density: 120000, weight: 14, MASS: 2.2 };
  // The boulder's weight (a setting): it is pulled 7, 14 or 22 times more weakly than a normal ball, so the heavier it is, the slower it gets going and the
  // longer it goes on. Its mass grows faster than that (squared and a bit), so a colossal one ploughs through loose blocks, a heavy one shoves them and a
  // light one is slowed down by them. density is that of weight 14: a boulder is then about 28 times as heavy as a loose block.
  // All masses are ten times what such things would weigh, which changes nothing between them: a moment of inertia under 1e-6 counts as zero in Jolt, and it
  // then turns as heavily as a ball a metre across. So real-sized blocks (6 g) froze standing on an edge (headset run 2026-12-22)
  const G = 9.81, HAND = 0.15;                                               // HAND: how hard a hand pushes a rolling boulder, as a share of its pull
  // A block breaks from being hit, never from being leaned on: K health for every u of a knock (rules.js) above MIN. From BREAK on (the speed of rolling
  // all the way down) a whole one shatters at the first hit; slower, back up and ram it again. A boulder that breaks one ploughs on with KEEP of its speed.
  // TOUCH: contact distance
  const WEAR = { K: 75, MIN: 0.08, BREAK: 1, KEEP: 0.5, TOUCH: 0.004 };
  const PALM = { REACH: 0.02, HOLD: 0.2 };                                // m from the boulder's surface, s: a palm held on the other side's boulder that long goes numb
  // m: how near a pinch, or a fist, must be to a loose block to take it; for how long (s) after it closed; and how near an opening of thumb and index finger
  // makes a hand stop pushing, so that it does not shove away what it is about to take (they could hardly be picked up: headset run 2026-12-22)
  const PICK = { pinch: 0.045, fist: 0.07, LATE: 0.35, CLOSING: 0.075, GAP: 0.07 };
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
      this.boulders = [null, null]; this.still = [0, 0]; this.speed = [0, 0]; this.off = [0, 0]; this.touch = [0, 1].map(() => ({ blk: null, v: [0, 0], took: 0 })); this.blast = [false, false]; this.onRoad = [false, false]; this.armed = [false, false]; this.blocks = []; this.ghosts = [null, null]; this.breaks = [];
      this.sticks = [0, 1].map(() => ({ hand: null, off: [0, 0, 0], tilt: [0, 0], dir: null, heldS: 0, pad: null }));
      this.flicks = [0, 1].map(() => ({ hand: null, from: 0, pull: 0 }));
      this.seen = new Map(); this.nextId = 2; this.ruins = []; this.holds = new Map(); this.palms = new Map(); this.shut = new Map(); this.lastGrips = []; this.drag = null;      // drag: { slot, cx, cy, ang, at } the virtual table in somebody's fists; holds: hand id -> { blk, prev, v } a loose block in a hand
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
    adopt(doc) { if (doc && doc.table) { this.rules.s.rev = (doc.rev || 0) + 1; this.rules.toSetup('The host came back: press Start'); this.rules.s.table = doc.table; if (doc.map) this.rules.s.map = doc.map; } if (doc && doc.set) for (const [id, v] of Object.entries(doc.set)) this.rules.set(id, v); this.publish(); }
    joined(first) { const d = this.session && this.session.doc && this.session.doc.tumble; if (!first && d) this.adopt(d); else { this.lastRev = -1; this.publish(); } }
    moving() { return !!this.drag || this.boulders.some(Boolean) || [0, 1].some((k) => this.riding(k)) || this.flicks.some((f) => f.hand !== null) || this.sticks.some((s) => s.hand !== null) || this.ghosts.some(Boolean) || this.blocks.some((b) => b.body && !b.body.asleep); }
    boulderBody(k) { return this.boulders[k]; }
    // on a map with stone screws: side k's boulder on its way up to its start (screw.js), also the next one while the last still rolls; null: none
    riding(k) { const s = this.rules.s, st = s.boulders[k].state; if (s.phase !== 'match' || !SC.screwOf(this.course, k) || !(st === 'building' || (st === 'rolling' && s.next[k]))) return null; const r = SC.screwRide(this.course, k, this.rules.built(k, this.t), BALL.r); return r.up ? r : null; }
    rolling(k) { return this.boulders[k] && this.rules.s.boulders[k].state === 'rolling' ? this.boulders[k] : null; }

    // ---- the boards' and the pages' requests (anybody may ask anything): -> true if it did something
    command(what, a = {}, from = null) {
      const r = this.rules, s = r.s, ph = s.phase, fin = (...v) => v.every(Number.isFinite);
      const ok = {
        table: () => {
          if (ph !== 'setup') return false;
          const t = M.room.tables(this.realRoom(), K.minTable(s.map)).find((x) => x.id === a.id && x.ok);
          return !!t && r.setTable(Object.assign({}, t, { virtual: false }));
        },
        // a new virtual table, or the one there is moved to where it is asked for
        virtual: () => ph === 'setup' && fin(a.cx, a.cy, a.ang) && r.setTable(Object.assign({ id: 'virtual', virtual: true }, VIRTUAL, { cx: a.cx, cy: a.cy, ang: a.ang })),
        move: () => ph === 'setup' && !!s.table && s.table.virtual && fin(a.cx, a.cy, a.ang) && !(this.drag && this.drag.slot !== from) && r.setTable(Object.assign({}, s.table, { cx: a.cx, cy: a.cy, ang: a.ang })) && !(this.drag = null),
        // someone holds the virtual table in their fists (tabledrag.js): everybody sees it there, and the course is laid again where it is let go.
        // The first one who took it keeps it; `drag` without a place, or `move`, ends it
        drag: () => {
          if (this.drag && this.drag.slot !== from && this.t - this.drag.at < 1) return false;
          this.drag = ph === 'setup' && s.table && s.table.virtual && Number.isInteger(from) && fin(a.cx, a.cy, a.ang) ? { slot: from, cx: a.cx, cy: a.cy, ang: a.ang, at: this.t } : null;
          return false;                                                     // (nothing in the Document changed)
        },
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
        // the game settings: a page of the general board, one for everybody
        page: () => r.showPage(a.id), set: () => r.set(a.id, a.v), normal: () => r.setBack(),
        // End: back to Setup with the same table (to change the map or the table); the virtual table raised or lowered
        end: () => { if (ph === 'setup') return false; this.clearPlay(); return r.endMatch(); },
        raise: () => ph === 'setup' && !!s.table && s.table.virtual && fin(a.dz) && r.setTable(Object.assign({}, s.table, { z: Math.max(0.5, Math.min(1.2, +(s.table.z + a.dz).toFixed(4))) })),
      }[what];
      const did = ok ? !!ok() : false;
      if (did) { this.life(`tumblekeep: ${what}${a.id ? ` ${a.id}` : ''}`); this.followTable(); }
      this.publish();
      return did;
    }
    clearPlay() {
      for (const k of [0, 1]) { if (this.boulders[k]) this.world.remove(this.boulders[k]); this.boulders[k] = null; this.ghosts[k] = null; this.flicks[k].pull = 0; }
      for (const b of this.blocks) if (b.body) this.world.remove(b.body);
      this.blocks = []; this.ruins = []; this.holds.clear(); this.refreshFixtures();
    }
    // the static world (the course's fixtures, the fixed blocks, the room) is rebuilt at most once a tick, just before the step: a rebuild of a
    // few hundred statics costs milliseconds, and several in one tick without a step between ran Jolt out of tree nodes (the host died)
    refreshFixtures() { this.fixDirty = true; }
    applyWorld() {
      if (!this.fixDirty && !this.roomDirty) return;
      this.world.fixtures = this.course ? this.course.fixtures.filter((f) => f.kind !== 'gate' || !this.rules.fallen(f.side)).concat(this.scenery, this.blocks.filter((b) => b.kind === 'fixed')) : [];
      this.world.setRoom(this.roomFor());
      this.fixDirty = false; this.roomDirty = false;
    }

    // ---- one host tick: dt seconds, nowMs, everybody's hands (common frame)
    step(dt, nowMs, hands) {
      dt = Math.min(dt, 0.025); this.t += dt; hands = (hands || []).filter((h) => !h.foot);
      if (this.drag && this.t - this.drag.at > 1) this.drag = null;            // (whoever held it is gone)
      this.followRoom();
      this.followTable();
      for (const h of hands) { const k = slotOf(h), p = h.points && h.points[0]; if (k !== null && p) this.seen.set(k, [p.x, p.y]); }
      if (this.course) { this.numbCheck(hands, dt); this.useHands(dt, hands); }
      this.rules.tick(this.t, dt);
      if (this.course) { this.boulderSteps(dt); this.handPush(dt, hands); }
      const before = this.boulders.map((b) => (b ? Object.assign(b.v.slice(), { at: b.p.slice() }) : null));
      this.applyWorld();
      // a frozen hand moves nothing; a hand that holds something, or is about to take a loose block, pushes nothing; and none touches a boulder through
      // the physics. An open flat hand is a plate that loose blocks lie on: it lifts them, also from below through the course
      const plateOf = (h) => { const g = this.lastGrips.find((x) => x.id === h.id); return g && !g.kind && g.gesture === 'flat' && !this.rules.isNumb(h.id, this.t) && !this.nearBoulder(h, 0.03) ? M.physics.plate(g) : null; };
      this.world.setHands(hands.map((h) => { const plate = this.course ? plateOf(h) : null; return { id: h.id, spheres: plate || this.closing(h) || this.rules.isNumb(h.id, this.t) || this.holds.has(h.id) || this.ghostOf(h.id) !== null || this.stickOf(h.id) !== null || this.flickOf(h.id) !== null || this.nearBoulder(h, 0.03) ? [] : M.physics.handLite(h, 0.012, 0.02), plate }; }), this.t);
      this.world.step(dt);
      if (this.course) { this.wear(dt, before); this.wards(); this.dropLoose(); this.checkBoulders(dt); }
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
      const tb = this.rules.s.table, key = JSON.stringify([tb, this.rules.s.map, this.rules.s.set.height]);
      if (key !== this.tableKey) {
        this.tableKey = key;
        this.course = K.courseOf(this.rules.s);
        // the scenery is solid too, worked out from the table and the map like the course
        const land = this.course && Ln.landscape(this.course.table, this.course.map, this.course.height);
        this.scenery = (land ? Ln.solids(land, this.course) : []).concat(this.course ? PO.postSolids(this.course) : []);      // (the big hands' posts on every map)
        this.clearPlay();
        this.roomKey = null;
      }
      const rk = `${tb && tb.virtual ? JSON.stringify(tb) : ''}`;
      if (this.roomKey !== rk || this.roomObj !== this.realAt) { this.roomKey = rk; this.roomObj = this.realAt; this.roomDirty = true; }
    }
    ghostOf(id) { const k = this.ghosts.findIndex((g) => g && g.hand === id); return k < 0 ? null : k; }
    stickOf(id) { const k = this.sticks.findIndex((st) => st.hand === id); return k < 0 ? null : k; }
    flickOf(id) { const k = this.flicks.findIndex((f) => f.hand === id); return k < 0 ? null : k; }
    fingertip(k) { const p = this.course.flicks[k]; return [p[0], p[1], p[2] + FLICK.H]; }
    // the pull on side k's rolling boulder (m/s^2), and the speed it gets by rolling all the way down the course: 1 u (rules.js)
    pull(k) { return G / this.rules.s.boulders[k].weight; }
    full(k) { return Math.sqrt(((10 / 7) * this.pull(k) * this.course.rise) / this.course.height); }      // (a low course counts as a high one: the stick is as strong on it)
    knob(k) { const p = this.course.sticks[k]; return [p[0], p[1], p[2] + STICK.H]; }
    trayAt(k, kind) { const p = this.course.trays[k][kind]; return [p[0], p[1], p[2] + TRAY.H]; }
    // is this hand about to take a loose block: thumb and index finger not far apart, with one near them
    closing(h) {
      const a = (h.points || []).find((p) => p.name === 'thumb'), b = (h.points || []).find((p) => p.name === 'index');
      if (!a || !b || Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) > PICK.GAP) return false;
      const m = [(a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2];
      return this.blocks.some((x) => x.kind === 'loose' && len(sub(m, x.body.p)) < PICK.CLOSING);
    }
    // the stick's own forward and right: forward points from its shelf into the table
    stickAxes(k) { const a = this.course.table.ang + (k ? Math.PI : 0); return { f: [Math.cos(a), Math.sin(a), 0], r: [Math.sin(a), -Math.cos(a), 0] }; }
    // the lane's forward and right where a boulder is
    laneAxes(k, p) { const d = K.locate(this.course, k, p).dir; return { f: [d[0], d[1], 0], r: [d[1], -d[0], 0] }; }
    nearBoulder(h, reach) { return [0, 1].some((k) => { const b = this.boulders[k]; return b && (h.points || []).some((p) => len(sub([p.x, p.y, p.z], b.p)) < BALL.r + reach); }); }

    // ---- numb hands: a hand whose palm is held on the other side's rolling boulder for PALM.HOLD can take nothing for NUMB_S seconds (and lets go of what
    // it holds). Fingers brushing it, or a boulder rolling past, do nothing. A controller's front counts as its palm.
    numbCheck(hands, dt) {
      const s = this.rules.s;
      for (const h of hands) {
        const side = s.sides[slotOf(h)], pts = (h.points || []), palm = pts.find((p) => p.name === 'palm') || (h.ctrl ? pts[0] : null);
        const k = palm && side !== undefined ? [0, 1].find((j) => j !== side && this.boulders[j] && len(sub([palm.x, palm.y, palm.z], this.boulders[j].p)) < BALL.r + PALM.REACH + (h.ctrl ? 0 : 0.015)) : undefined;
        const t = k === undefined ? 0 : (this.palms.get(h.id) || 0) + dt;
        this.palms.set(h.id, t);
        if (t >= PALM.HOLD && !this.rules.isNumb(h.id, this.t)) { this.rules.numb(h.id, this.t); this.life(`tumblekeep: ${h.id} is numb (its palm on ${SIDE[k]}'s boulder)`); }
      }
    }

    // ---- the hands: sticks, trays, fixed blocks carried to their place, loose blocks held and thrown, a controller's thumbstick
    useHands(dt, hands) {
      const s = this.rules.s, numb = (id) => this.rules.isNumb(id, this.t);
      const grips = this.grips.update(hands), gripOf = (id) => grips.find((g) => g.id === id && g.kind === 'pinch' && !numb(id)), closed = (id) => grips.find((g) => g.id === id && g.kind && g.at && !numb(id));
      this.lastGrips = grips;
      const sideOf = (id) => { const h = hands.find((x) => x.id === id); return h ? s.sides[slotOf(h)] : undefined; };
      // a frozen hand drops everything: a fixed block back to its tray (refunded), a loose block where it is
      for (let k = 0; k < 2; k++) { const gh = this.ghosts[k]; if (gh && numb(gh.hand)) { this.ghosts[k] = null; this.rules.reward(k, Ru.T.COST.fixed, 'refund'); this.rules.say('A frozen hand drops its block: back to the tray'); } }
      // letting go
      for (const st of this.sticks) if (st.hand !== null && !gripOf(st.hand)) { st.hand = null; st.tilt = [0, 0]; }
      // (a finger let go while pulled back flicks the boulder; not one whose hand was lost from sight or went numb)
      for (let k = 0; k < 2; k++) { const f = this.flicks[k]; if (f.hand !== null && !gripOf(f.hand)) { if (f.pull >= FLICK.MIN && hands.some((h) => h.id === f.hand) && !numb(f.hand)) this.flick(k, f.pull); f.hand = null; f.pull = 0; } }
      for (let k = 0; k < 2; k++) { const gh = this.ghosts[k]; if (gh && !gripOf(gh.hand)) this.letGo(k); }
      for (const [id, h] of [...this.holds]) if (!closed(id) || !this.blocks.includes(h.blk)) {
        this.holds.delete(id);
        if (this.blocks.includes(h.blk)) { this.world.release(h.blk.body); h.blk.body.v = h.v.slice(); this.world.wake(h.blk.body); }        // (thrown with the hand's speed)
      }
      // taking hold (the first pinch keeps what it took)
      const free = (id) => !numb(id) && this.stickOf(id) === null && this.flickOf(id) === null && this.ghostOf(id) === null && !this.holds.has(id);
      // a loose block, anywhere (on the course, on the table, in flight) and in no other hand: with a pinch or with a fist round it, also a moment after closing
      for (const g of grips) {
        if (g.start) this.shut.set(g.id, this.t); else if (!g.kind) this.shut.delete(g.id);
        if (!g.kind || !g.at || !free(g.id) || this.t - (this.shut.has(g.id) ? this.shut.get(g.id) : -9) > PICK.LATE) continue;
        if ([0, 1].some((j) => (this.sticks[j].hand === null && len(sub(g.at, this.knob(j))) <= STICK.REACH) || (this.flicks[j].hand === null && len(sub(g.at, this.fingertip(j))) <= FLICK.REACH))) continue;
        const held = new Set([...this.holds.values()].map((h) => h.blk)), blk = this.blocks.filter((b) => b.kind === 'loose' && !held.has(b)).map((b) => ({ b, d: len(sub(g.at, b.body.p)) })).sort((x, y) => x.d - y.d)[0];
        if (blk && blk.d <= PICK[g.kind]) this.holds.set(g.id, this.grip(g, blk.b, hands));
      }
      for (const g of grips) {
        if (!g.start || g.kind !== 'pinch' || !g.at || numb(g.id) || this.stickOf(g.id) !== null || this.flickOf(g.id) !== null || this.ghostOf(g.id) !== null || this.holds.has(g.id)) continue;
        const k = [0, 1].find((j) => this.sticks[j].hand === null && len(sub(g.at, this.knob(j))) <= STICK.REACH);
        if (k !== undefined) { const o = sub(g.at, this.knob(k)); Object.assign(this.sticks[k], { hand: g.id, off: [o[0], o[1], 0] }); continue; }
        const fl = [0, 1].find((j) => this.flicks[j].hand === null && len(sub(g.at, this.fingertip(j))) <= FLICK.REACH);
        if (fl !== undefined) { Object.assign(this.flicks[fl], { hand: g.id, from: this.back(fl, g.at), pull: 0 }); continue; }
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
            const nb = { id: this.newId(), kind: 'loose', side: j, body: this.world.add(Object.assign(M.physics.makeBox({ size: Ru.BLOCK.loose.slice(), density: 4000, friction: { s: 0.35, k: 0.3 }, restitution: 0.1, p: g.at.slice() }), { round: 0.0015 })) };          // (round: its edges must not catch on the ridges between the course's floor pieces)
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
        // the small finger, pulled back towards its player; it does not move until there is a boulder to flick
        const fl = this.flicks[k];
        if (fl.hand !== null) fl.pull = s.phase === 'match' && s.boulders[k].state === 'ready' ? Math.max(0, Math.min(1, (this.back(k, gripOf(fl.hand).at) - fl.from) / FLICK.SPAN)) : 0;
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
        const g = closed(id);
        if (g.kind !== h.kind) Object.assign(h, this.grip(g, h.blk, hands), { v: h.v });        // (a pinch that became a fist, or back: the block stays where it is in the hand)
        const src = hands.find((x) => x.id === id), hq = src && M.physics.handQuat(src), v = sub(g.at, h.prev).map((x) => x / Math.max(dt, 1e-3));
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
    // how far back (towards side k's player) a point is
    back(k, p) { const f = this.stickAxes(k).f; return -(p[0] * f[0] + p[1] * f[1]); }
    // the giant's finger lets go: the boulder leaves its pad along the lane, the faster the further the finger was pulled
    flick(k, pull) {
      const b = this.boulders[k];
      if (!b || !this.rules.launch(k, this.t)) return false;
      const u = flickOf(pull * FLICK.SPAN), at = K.locate(this.course, k, b.p), v = u * this.full(k);
      b.v = [at.dir[0] * v, at.dir[1] * v, at.grade * v]; b.w = [-b.v[1] / BALL.r, b.v[0] / BALL.r, 0];               // (it rolls from the start: sliding first cost it a third of its speed)
      this.still[k] = 0; this.off[k] = 0; this.blast[k] = this.onRoad[k] = u > BLAST.FAST; this.world.keepAwake(b, true);      // (awake as long as it rolls: where one turns slowly on a slope it fell asleep and lay there)
      this.life(`tumblekeep: ${SIDE[k]} flicked, ${Math.round(pull * FLICK.SPAN * 100)} cm, ${u.toFixed(1)} u${this.blast[k] ? ': a blast' : ''}`);
      return true;
    }
    // what a hand remembers when it takes a block: where the block sits from the pinch, and the hand's and the block's turns then
    grip(g, blk, hands) {
      const src = hands.find((x) => x.id === g.id);
      return { blk, kind: g.kind, prev: g.at.slice(), v: [0, 0, 0], off: sub(blk.body.p, g.at), bq0: blk.body.q.slice(), hq0: (src && M.physics.handQuat(src)) || null };
    }
    newId() { const id = this.nextId; this.nextId = this.nextId >= 49000 ? 2 : this.nextId + 1; return id; }
    placing(k) {
      const gh = this.ghosts[k], rolls = [0, 1].map((j) => this.rolling(j)).filter(Boolean).map((b) => b.p);
      const blocks = this.blocks.map((b) => ({ p: b.body ? b.body.p : b.p, q: b.body ? b.body.q : b.q, kind: b.kind }));
      return Ru.placeBlock(this.course, k, gh.kind, gh.p, gh.yaw, rolls, blocks, this.ruins);
    }
    // a carried fixed block let go: placed where it may go (it was paid for when it was taken), else back to its tray with its price back
    letGo(k) {
      const gh = this.ghosts[k], r = this.placing(k);
      this.ghosts[k] = null;
      const why = { lane: 'A fixed block goes on the course', zone: 'Not on a start pad or inside the barrier before a gate', ahead: 'Not right in front of a rolling boulder', boulder: 'Not on top of a boulder', overlap: 'Not on another block', ruins: 'Not on the ruins of a fixed block' }[r.why];
      if (!r.ok) { this.rules.reward(k, Ru.T.COST.fixed, 'refund'); this.rules.say(`${why}: back to the tray`); return false; }
      const size = Ru.BLOCK.fixed, up = Q.rotate(r.q, [0, 0, 1]), p = r.p.map((v, i) => v + up[i] * (size[2] / 2 + 0.001));
      this.blocks.push({ id: this.newId(), kind: 'fixed', side: k, hp: Ru.T.BLOCK_HP, size: size.slice(), p, q: r.q }); this.refreshFixtures();
      this.rules.say('');
      this.life(`tumblekeep: ${SIDE[k]} placed a fixed block`);
      return true;
    }

    // ---- the boulders: made on the pad when ready, waiting there for the flick or a push of the stick, pushed by the stick while they roll
    boulderSteps(dt) {
      const s = this.rules.s;
      for (let k = 0; k < 2; k++) {
        if (s.phase !== 'match') { if (this.boulders[k]) { this.world.remove(this.boulders[k]); this.boulders[k] = null; } continue; }
        const st = s.boulders[k].state;
        if (st !== 'ready') this.armed[k] = false;
        if (st === 'building') { if (this.boulders[k]) { this.world.remove(this.boulders[k]); this.boulders[k] = null; } continue; }
        const pad = K.padAt(this.course, k, BALL.r);
        if (!this.boulders[k]) { const w = s.boulders[k].weight; this.boulders[k] = this.world.add(Object.assign(M.physics.makeBall({ r: BALL.r, density: BALL.density * Math.pow(w / BALL.weight, BALL.MASS), restitution: 0.05, p: pad }), { gravity: 1 / w })); }
        const b = this.boulders[k], stick = this.sticks[k];
        if (st === 'ready') {
          b.p = pad.slice(); b.v = [0, 0, 0]; b.w = [0, 0, 0]; this.world.wake(b);
          const push = Math.hypot(stick.tilt[0], stick.tilt[1]);
          if (push < STICK.REST) this.armed[k] = true;
          if (this.armed[k] && push > STICK.LOOSE && this.flicks[k].hand === null && this.rules.launch(k, this.t)) {
            const d = K.locate(this.course, k, pad), v = 0.05 * this.full(k); b.v = [d.dir[0] * v, d.dir[1] * v, d.grade * v]; this.still[k] = 0; this.off[k] = 0; this.blast[k] = false;
            this.life(`tumblekeep: ${SIDE[k]} let the boulder roll with the stick`);
          }
        } else {
          // Pulled this weakly, a boulder that hits a wall would climb over it: while it goes up off the surface it is pulled as hard as anything else
          const at = this.spot(k, b.p), up = b.v[2] - at.grade * (b.v[0] * at.dir[0] + b.v[1] * at.dir[1]);
          const fast = Math.hypot(b.v[0], b.v[1], b.v[2]) / this.full(k);
          if (this.blast[k] && fast < BLAST.FAST / 2 && b.p[2] - at.z < BALL.r + 0.01) this.blast[k] = false;
          // until its first hit a blasted boulder follows the road, also over an edge (on the fork's straight road it flew off the plaza and over the gate)
          if (this.blast[k] && this.onRoad[k]) { const to = this.spot(k, [b.p[0] + b.v[0] * dt, b.p[1] + b.v[1] * dt, b.p[2]]); if (to.d < K.C.LANE_W / 2) b.v[2] = Math.min(b.v[2], (to.z + BALL.r - b.p[2]) / dt); }
          // Over a jump one slower than C.JUMP.need (u; on a high course C.JUMP.high: its steep road made the jump too easy), or one that comes back uphill, falls through the gap (on its own light pull it floated over at almost
          // any speed: third headset run); a faster one is pulled down just so that it lands a little behind the gap whatever its speed
          const J = !at.side && this.course.jumps[at.own ? k : 1 - k], along = b.v[0] * at.dir[0] + b.v[1] * at.dir[1], light = 1 / s.boulders[k].weight;
          let pull = up > 0 && b.p[2] - at.z - BALL.r > 0.003 ? 1 : light;
          if (J && at.at > J.from && at.at < J.land + 0.03) {
            if (at.at < J.lip) pull = along > 0 ? light : pull;
            else if (along < K.C.JUMP[this.course.height > 1 ? 'high' : 'need'] * this.full(k)) { if (at.at < J.land) pull = 1; }
            else { const t = Math.max(0.02, (J.land + 0.03 - at.at) / along); pull = Math.max(light, Math.min(3, (2 * (b.v[2] * t + b.p[2] - BALL.r - J.z)) / (t * t * G))); }
          }
          b.gravity = this.blast[k] ? BLAST.AIR : pull;
          // the stick pushes in its own directions (away from its player, to their right), not the lane's: on a winding lane those turned (second headset run)
          const f = Ru.stickForce(stick.tilt, stick.heldS).map((v) => v * this.pull(k)), ax = this.stickAxes(k);
          if (f[0] || f[1]) { for (let j = 0; j < 3; j++) b.v[j] += (ax.f[j] * f[0] + ax.r[j] * f[1]) * dt; this.world.wake(b); }
        }
      }
    }
    // A boulder is heavy: a hand does not touch it through the physics (a hand's spheres would stop it dead); the referee pushes it away from
    // the hand by HAND of its pull instead
    handPush(dt, hands) {
      for (let k = 0; k < 2; k++) {
        const b = this.rolling(k);
        if (!b) continue;
        const d = [0, 0, 0];
        for (const h of hands) for (const p of h.points || []) { const e = sub(b.p, [p.x, p.y, p.z]), l = len(e); if (l < BALL.r + 0.015 && l > 1e-6) { d[0] += e[0] / l; d[1] += e[1] / l; } }
        const m = Math.hypot(d[0], d[1]);
        if (m > 1e-6) { const a = HAND * this.pull(k) * dt; b.v[0] += (d[0] / m) * a; b.v[1] += (d[1] / m) * a; this.world.wake(b); }
      }
    }
    // After the step: a boulder's knocks cost it health; the fixed blocks it hits wear by the knock
    wear(dt, before) {
      let gone = false;
      for (let k = 0; k < 2; k++) {
        const b = this.rolling(k), v0 = before[k];
        if (!b || !v0) continue;
        // a wall turns the boulder and does not stop it: what it lost against one, and against nothing else, it gets back in its new direction, rolling
        // (without this a clear track cost it half its speed in the bends: headset run 2026-12-22). Head-on it stops, as it should
        const s0 = Math.hypot(v0[0], v0[1]), s1 = Math.hypot(b.v[0], b.v[1]), at = this.spot(k, b.p);
        if (s1 < 0.95 * s0) this.onRoad[k] = false;
        // the fixed block it touches, or hit somewhere on its way through this step: a fast one has long bounced off again when the step is over (a full
        // flick did nothing to the block before it: headset run 2026-12-22)
        const way = Array.from({ length: 9 }, (_, i) => v0.at.map((p, j) => p + (v0[j] * dt * i) / 8)), met = this.blocks.find((x) => x.kind === 'fixed' && boxDist(b.p, x) <= BALL.r + WEAR.TOUCH)
          || (len(sub(b.v, v0)) > 0.3 * len(v0) ? this.blocks.find((x) => x.kind === 'fixed' && way.some((p) => boxDist(p, x) <= BALL.r + WEAR.TOUCH)) : undefined);
        // (what the slope took is not the wall's doing: without this a boulder climbed along a wall for nothing, headset run 2026-12-22)
        const climb = at.grade * ((b.v[0] * at.dir[0] + b.v[1] * at.dir[1]) / (s1 || 1)), due = s0 - Math.max(0, (5 / 7) * this.pull(k) * climb * dt);
        if (due - s1 > 1e-4 && s1 > 0.02 && b.v[0] * v0[0] + b.v[1] * v0[1] > 0.5 * s0 * s1 && (at.s > 1 - 1e-9 || at.d > K.C.LANE_W / 2 - BALL.r - 0.004)
          && !met && !this.blocks.some((x) => x.kind === 'loose' && len(sub(b.p, x.body.p)) - 0.018 < BALL.r + 0.004) && !(this.boulders[1 - k] && len(sub(b.p, this.boulders[1 - k].p)) < 2 * BALL.r + 0.004)) {
          // (far too fast for the course: a hard hit throws it up, and it keeps less)
          const wild = s0 / this.full(k) > BLAST.FAST && s0 - s1 > 0.05 * s0, f = (wild ? s0 - 0.5 * (s0 - s1) : due - 0.05 * (due - s1)) / s1; if (wild) b.v[2] += Math.min(0.5 * s0, BLAST.HOP * (s0 - s1));
          b.v[0] *= f; b.v[1] *= f; b.w = [-b.v[1] / BALL.r, b.v[0] / BALL.r, 0]; this.world.wake(b);
        }
        // a knock is the level speed lost in the step (a block, a rail head-on, the other boulder); a change of slope or a landing is not one
        const u = Math.max(0, Math.hypot(v0[0], v0[1]) - Math.hypot(b.v[0], b.v[1])) / this.full(k);
        // a hit is how much the speed it came with was changed (stopped, or thrown back), over the first tenth of a second they touch: the physics may take two or
        // three steps for it
        const T_ = this.touch[k], blk = met;
        if (!blk) { T_.blk = null; T_.v = b.v.slice(0, 2); } else {
          if (T_.blk !== blk) { T_.blk = blk; T_.took = 0; T_.since = this.t; if (Math.hypot(...T_.v) < Math.hypot(v0[0], v0[1])) T_.v = v0.slice(0, 2); }
          const h = Math.min(Math.hypot(...T_.v), Math.hypot(T_.v[0] - b.v[0], T_.v[1] - b.v[1])) / this.full(k), dmg = h >= WEAR.BREAK ? Infinity : Math.max(0, h - WEAR.MIN) * WEAR.K;
          if (dmg > T_.took) { blk.hp = Math.max(0, blk.hp - (dmg - T_.took)); T_.took = dmg; }
          if (blk.hp <= 0) { gone = true; for (const j of [0, 1]) b.v[j] = T_.v[j] * WEAR.KEEP; T_.blk = null; this.world.wake(b); this.ruins.push({ p: blk.p.slice(), q: blk.q.slice() }); this.rules.reward(k, Ru.T.REWARD_WEAR, 'wear'); this.life(`tumblekeep: ${SIDE[k]} broke a block${h >= WEAR.BREAK ? ' at the first hit' : ''}`); }
          else if (h < WEAR.MIN / 2 || this.t - T_.since > 0.1) { T_.v = b.v.slice(0, 2); T_.took = 0; }                 // (rolling free beside it, or resting against it: the next push starts anew)
        }
        if (this.rules.knock(k, Math.min(1, u))) this.breakBoulder(k, 'worn');
      }
      if (gone) { this.blocks = this.blocks.filter((x) => x.kind !== 'fixed' || x.hp > 0); this.refreshFixtures(); }
    }
    // a block that touches a barrier bursts there, in a hand or in flight, and its gold is gone
    wards() {
      const c = this.course, burst = (p, kind, side) => { this.rules.burst(p, kind, side); this.rules.say('A block burst on the barrier before a gate'); this.life(`tumblekeep: a ${kind} block burst on a barrier`); };
      for (const b of this.blocks.filter((x) => x.kind === 'loose' && K.inWard(c, x.body.p) !== null)) {
        for (const [id, h] of this.holds) if (h.blk === b) this.holds.delete(id);
        burst(b.body.p, 'loose', b.side); this.world.remove(b.body); this.blocks.splice(this.blocks.indexOf(b), 1);
      }
      this.ghosts.forEach((g, k) => { if (g && K.inWard(c, g.p) !== null) { this.ghosts[k] = null; burst(g.p, 'fixed', k); } });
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
      const at = b && this.course && K.locate(this.course, k, b.p), up = at ? Math.round((b.p[2] - at.z) * 100) : 0;
      this.life(`tumblekeep: ${SIDE[k]} boulder broke: ${why}${at ? ` (at ${Math.round(at.s * 100)}% of its ${at.side ? 'side route' : 'lane'}, ${Math.round(at.d * 100)} cm off it, ${up} cm up)` : ''}`);
    }
    // where side k's boulder is on the course: on its own lane, or on the other side's, where it may roll just as well (`own`: false); neither: off its own
    spot(k, p) {
      const near = (at) => at.d <= K.C.LANE_W / 2 + 0.03 && Math.abs(p[2] - BALL.r - at.z) < 0.06, own = K.locate(this.course, k, p);
      if (near(own)) return Object.assign(own, { own: true });
      const their = K.locate(this.course, 1 - k, p); return near(their) ? Object.assign(their, { own: false }) : Object.assign(own, { own: true });
    }
    // off the course: lost at once, but one that flies is seen flying, bouncing and rolling away first
    gone(k, dt, speed) { this.off[k] += dt; return this.off[k] > BLAST.LOST || (this.off[k] > (this.blast[k] ? 1 : 0) && speed < 0.8); }
    checkBoulders(dt) {
      const c = this.course;
      for (let k = 0; k < 2; k++) {
        const b = this.rolling(k);
        if (!b) continue;
        const at = this.spot(k, b.p), l = c.lanes[at.own ? k : 1 - k], L = at.side ? l.sideLength : l.length, speed = len(b.v), open = this.rules.fallen(1 - k);
        // what counts at the gate is the speed into it: a boulder that only skims along its front does little (the fork's long route comes down across it)
        const M_ = l.main, e = sub(M_[M_.length - 1], M_[M_.length - 2]), into = Math.max(0, b.v[0] * e[0] + b.v[1] * e[1]) / Math.hypot(e[0], e[1]);
        // past a fallen gate: on the way to the ear it may wait as long as it likes
        if (at.own && open && at.s > 1 - 1e-9) {
          const tr = K.onTrack(c, 1 - k, b.p);
          if (tr.left < BALL.r && tr.d < K.C.TRACK.wall) { this.rules.inEar(k); this.breaks.push({ k, why: 'ear', t: this.t, p: b.p.slice() }); this.life(`tumblekeep: ${SIDE[k]} rolled into the ear and wins`); continue; }
          if (tr.d > K.C.LANE_W / 2 + 0.03 || b.p[2] < c.table.z - 0.03) { if (this.gone(k, dt, speed)) this.breakBoulder(k, 'lost'); continue; }
          this.off[k] = 0;
          this.still[k] = 0; this.speed[k] = into; continue;
        }
        if (!at.own && !this.rules.fallen(k) && at.s > 1 - (BALL.r + 0.012) / L && at.d < K.C.LANE_W && b.p[2] - at.z < K.C.GATE_H + 0.02) {
          const dmg = this.rules.ownGate(k, Math.max(into, this.speed[k]) / this.full(k), this.t);
          this.breaks.push({ k, why: 'gate', t: this.t, p: b.p.slice() }); this.world.remove(b); this.boulders[k] = null; this.still[k] = 0;
          this.life(`tumblekeep: ${SIDE[k]} boulder broke: its own gate (${dmg.toFixed(0)} damage, gate at ${Math.round(this.rules.s.gates[k])})`);
          continue;
        }
        if (at.own && !open && at.s > 1 - (BALL.r + 0.012) / L && at.d < K.C.LANE_W && b.p[2] - at.z < K.C.GATE_H + 0.02) {
          const dmg = this.rules.gateHit(k, Math.max(into, this.speed[k]) / this.full(k), this.t);
          if (this.rules.fallen(1 - k)) { this.refreshFixtures(); this.life(`tumblekeep: ${SIDE[1 - k]}'s gate falls (${dmg.toFixed(0)} damage)`); continue; }
          this.breaks.push({ k, why: 'gate', t: this.t, p: b.p.slice() }); this.world.remove(b); this.boulders[k] = null; this.still[k] = 0;
          this.life(`tumblekeep: ${SIDE[k]} boulder broke: gate (${dmg.toFixed(0)} damage, gate at ${Math.round(this.rules.s.gates[1 - k])})`);
          continue;
        }
        const pz = K.plazaAt(c, b.p);                     // (on a plaza it may roll anywhere: lost only when it drops off the floor)
        if (pz ? b.p[2] < pz.p[2] - 0.03 : (!at.open && at.d > K.C.LANE_W / 2 + 0.03) || at.d > 0.15 || b.p[2] < c.table.z - 0.03) { if (this.gone(k, dt, speed)) this.breakBoulder(k, 'lost'); continue; }
        this.off[k] = 0;
        this.still[k] = speed < Ru.T.STUCK_V && Math.hypot(...this.sticks[k].tilt) < 0.3 ? this.still[k] + dt : 0;
        if (this.still[k] >= Ru.T.STUCK_S) { this.breakBoulder(k, 'stuck'); continue; }
        this.speed[k] = into;
      }
    }

    // ---- what the pages draw (net.js): val is a boulder's or a fixed block's health (0..127), or for a carried block 1 when it is a fixed one
    pack() {
      const s = this.rules.s, items = [], hp = (v, max) => Math.max(0, Math.min(127, Math.round((v / max) * 127)));
      this.boulders.forEach((b, k) => { if (b) items.push({ i: k, kind: N.KIND.boulder, side: k, val: hp(s.boulders[k].hp, Ru.T.BOULDER_HP), p: b.p, q: b.q }); });
      for (const k of [0, 1]) { const r = this.riding(k); if (r) items.push({ i: 60021 + k, kind: N.KIND.boulder, side: k, val: 127, p: r.p, q: r.q }); }
      this.ruins.forEach((r, i) => items.push({ i: 50000 + i, kind: N.KIND.ruin, side: 0, val: 0, p: r.p, q: r.q }));
      for (const b of this.blocks) items.push(b.kind === 'fixed' ? { i: b.id, kind: N.KIND.fixed, side: b.side, val: hp(b.hp, Ru.T.BLOCK_HP), p: b.p, q: b.q } : { i: b.id, kind: N.KIND.loose, side: b.side, val: 0, p: b.body.p, q: b.body.q });
      this.ghosts.forEach((g, k) => {
        if (!g || !this.course) return;
        // the block in the hand, as the hand holds it (red where it may not go), and an outline on the course where it will snap
        const r = this.placing(k), size = Ru.BLOCK[g.kind];
        items.push({ i: 60001 + k, kind: r.ok ? N.KIND.ghost : N.KIND.refused, side: k, val: g.kind === 'fixed' ? 1 : 0, p: g.p, q: g.q || Q.fromAxisAngle([0, 0, 1], g.yaw) });
        if (r.ok) { const up = Q.rotate(r.q, [0, 0, 1]); items.push({ i: 60011 + k, kind: N.KIND.mark, side: k, val: 1, p: r.p.map((v, i) => v + up[i] * size[2] / 2), q: r.q }); }
      });
      return { sticks: this.sticks.map((st) => st.tilt.slice()), pulls: this.flicks.map((f) => f.pull), drag: this.drag, boulders: s.boulders.map((b) => N.STATE[b.state]), build: [0, 1].map((k) => this.rules.built(k, this.t)), items };
    }
  }

  Object.assign(T, { Referee, STICK, FLICK, TRAY, BALL, flickOf });
})(typeof module !== 'undefined' ? module.exports : (globalThis.TUMBLE = globalThis.TUMBLE || {}));
