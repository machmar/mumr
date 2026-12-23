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
  const SNORE = { BALL: 0.55, BLOCK: 6 };      // how hard a giant's breath pushes: a boulder, as a share of its own pull (the stick has more), a loose block, m/s^2
  const MILL = 0.35;                          // how hard the millstone drags a boulder along, as a share of its own pull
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
  // a fixed block let go slower than STILL (m/s) and less than NEAR (m) over the course is put down where its outline is; one in the air takes root when a corner of it is TOUCH from a lane
  const LAND = { STILL: 0.6, NEAR: 0.08, TOUCH: 0.006 };
  const SET = { NEAR: 0.05, UNDER: 0.012, CLICK: 0.015, SLOW: 0.15, FAR: 0.1, HOME: 0.06, GRAVITY: [0.2, 0.26, 0.33, 0.12], SPIN: [[0.5, -0.4, 0.3], [-0.7, 0.3, 0.4], [0.8, 0.2, -0.5], [0.2, 0.6, 0.2]] };     // a fallen bridge's stone let go this near its place, and no further under it, goes in, or brought within CLICK of it by a hand slower than SLOW (one that only passes, to take it away, keeps it); what counts is where the hand has it: lifted straight up, the stone itself (within FAR) catches under the road. HOME: a barrier leaves it alone so near over its place (the last one's is just before it). How heavily each falls (slow and heavy, one after another)
  const WHY = { lane: 'A fixed block goes on the course', zone: 'Not on a start pad or inside the barrier before a gate', ahead: 'Not right in front of a rolling boulder', boulder: 'Not on top of a boulder', overlap: 'Not on another block', ruins: 'Not on the ruins of a fixed block', gold: 'Not on top of gold', dew: 'Not on a dew pool', bridge: 'The bridge is gone' };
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

  // which way a block's long axis across it points, seen from above (its front, or worked out from its side when it stands on its front)
  function yawOf(q) { const f = Q.rotate(q, [1, 0, 0]), s = Q.rotate(q, [0, 1, 0]); return Math.abs(f[2]) < 0.9 ? Math.atan2(f[1], f[0]) : Math.atan2(-s[0], s[1]); }
  // a hand source's own frame: its wrist, turned with the hand (a controller: its palm). The shape of an overgrown hand is kept in it: its joints, in m
  function wristOf(h) {
    const pts = h.points || [], a = pts.find((p) => p.name === 'palm') || pts[0], j = h.joints && h.joints.length >= 25;
    return { p: j ? h.joints[0].slice(0, 3) : [a.x, a.y, a.z], q: M.physics.handQuat(h) || [0, 0, 0, 1] };
  }
  function handShape(h) { const w = wristOf(h), c = Q.conj(w.q); return (h.joints && h.joints.length >= 25 ? h.joints : [w.p]).map((p) => Q.rotate(c, sub(p, w.p)).map((v) => +v.toFixed(4))); }

  class Referee {
    // opts: { Engine (M.physics.JoltWorld), session ({ peers: Map, emit(e), doc }), room ({ local() } the real room, common frame), life }
    constructor(opts = {}) {
      if (!opts.Engine) throw new Error('Tumblekeep needs Jolt (npm install)');
      this.session = opts.session; this.room = opts.room || null; this.life = opts.life || (() => {});
      this.rules = new Ru.Rules(); this.world = new opts.Engine({ floor: true });
      this.grips = new M.grab.Grips(); this.t = 0; this.lastRev = -1;
      this.course = null; this.tableKey = null; this.realAt = undefined; this.roomKey = null; this.roomObj = undefined;
      this.boulders = [null, null]; this.still = [0, 0]; this.speed = [0, 0]; this.off = [0, 0]; this.touch = [0, 1].map(() => ({ blk: null, v: [0, 0], took: 0 })); this.blast = [false, false]; this.onRoad = [false, false]; this.armed = [false, false]; this.blocks = []; this.breaks = [];
      this.sticks = [0, 1].map(() => ({ hand: null, off: [0, 0, 0], tilt: [0, 0], dir: null, heldS: 0, pad: null }));
      this.flicks = [0, 1].map(() => ({ hand: null, from: 0, pull: 0 }));
      this.turned = 0; this.bridgeKey = ''; this.over_ = [null, null]; this.seen = new Map(); this.nextId = 2; this.ruins = []; this.holds = new Map(); this.palms = new Map(); this.shut = new Map(); this.lastGrips = []; this.drag = null;      // drag: { slot, cx, cy, ang, at } the virtual table in somebody's fists; holds: hand id -> { blk, prev, v } a block in a hand. A fixed block has a body too, until it takes root on a lane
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
    moving() { return !!this.drag || this.milling() || this.boulders.some(Boolean) || [0, 1].some((k) => this.riding(k)) || this.flicks.some((f) => f.hand !== null) || this.sticks.some((s) => s.hand !== null) || this.blocks.some((b) => b.body && !b.body.asleep); }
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
      for (const k of [0, 1]) { if (this.boulders[k]) this.world.remove(this.boulders[k]); this.boulders[k] = null; this.flicks[k].pull = 0; }
      for (const b of this.blocks) this.unroot(b);
      this.blocks = []; this.ruins = []; this.holds.clear(); this.refreshFixtures();
    }
    // the static world (the course's fixtures, the fixed blocks, the room) is rebuilt at most once a tick, just before the step: a rebuild of a
    // few hundred statics costs milliseconds, and several in one tick without a step between ran Jolt out of tree nodes (the host died)
    refreshFixtures() { this.fixDirty = true; }
    applyWorld() {
      if (!this.fixDirty && !this.roomDirty) return;
      this.world.fixtures = this.course ? this.course.fixtures.filter((f) => (f.kind !== 'gate' || !this.rules.fallen(f.side)) && !(f.bridge && this.rules.gone(f.side))).map((f) => (f.ends && this.rules.gone(f.side) ? Object.assign({}, f, f.ends) : f)).concat(this.laid(), this.scenery, this.blocks.filter((b) => !b.body && !b.rides)) : [];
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
      if (this.course) { this.boulderSteps(dt); this.snoreSteps(dt); this.millSteps(dt); this.handPush(dt, hands); }
      const key = `${this.rules.s.bridges} ${this.rules.s.laid}`; if (key !== this.bridgeKey) { this.bridgeKey = key; this.refreshFixtures(); }
      const before = this.boulders.map((b) => (b ? Object.assign(b.v.slice(), { at: b.p.slice() }) : null));
      this.applyWorld();
      // a frozen hand moves nothing; a hand that holds something, or is about to take a loose block, pushes nothing; and none touches a boulder through
      // the physics. An open flat hand is a plate that loose blocks lie on: it lifts them, also from below through the course
      const plateOf = (h) => { const g = this.lastGrips.find((x) => x.id === h.id); return g && !g.kind && g.gesture === 'flat' && !this.rules.isNumb(h.id, this.t) && !this.nearBoulder(h, 0.03) ? M.physics.plate(g) : null; };
      this.world.setHands(hands.map((h) => { const plate = this.course ? plateOf(h) : null; return { id: h.id, spheres: plate || this.closing(h) || this.rules.isNumb(h.id, this.t) || this.holds.has(h.id) || this.stickOf(h.id) !== null || this.flickOf(h.id) !== null || this.nearBoulder(h, 0.03) ? [] : M.physics.handLite(h, 0.012, 0.02), plate }; }), this.t);
      this.world.step(dt);
      if (this.course) { this.wear(dt, before); this.wards(); this.land(dt); this.dropLoose(); this.goldSteps(dt, before); this.dewSteps(before); this.bridgeSteps(); this.checkBoulders(dt); }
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
      const tb = this.rules.s.table, key = JSON.stringify([tb, this.rules.s.map, this.rules.s.set.height, this.rules.s.set.features]);
      if (key !== this.tableKey) {
        this.tableKey = key;
        this.course = K.courseOf(this.rules.s);
        // the scenery is solid too, worked out from the table and the map like the course
        const land = this.course && Ln.landscape(this.course.table, this.course.map, this.course.height, this.course.features);
        this.scenery = (land ? Ln.solids(land, this.course) : []).concat(this.course ? PO.postSolids(this.course) : []);      // (the big hands' posts on every map)
        this.clearPlay();
        this.roomKey = null;
      }
      const rk = `${tb && tb.virtual ? JSON.stringify(tb) : ''}`;
      if (this.roomKey !== rk || this.roomObj !== this.realAt) { this.roomKey = rk; this.roomObj = this.realAt; this.roomDirty = true; }
    }
    stickOf(id) { const k = this.sticks.findIndex((st) => st.hand === id); return k < 0 ? null : k; }
    flickOf(id) { const k = this.flicks.findIndex((f) => f.hand === id); return k < 0 ? null : k; }
    fingertip(k) { const p = this.course.flicks[k]; return [p[0], p[1], p[2] + FLICK.H]; }
    // the pull on side k's rolling boulder (m/s^2), and the speed it gets by rolling all the way down the course: 1 u (rules.js)
    pull(k) { return G / this.rules.s.boulders[k].weight; }
    full(k) { return Math.sqrt(((10 / 7) * this.pull(k) * this.course.rise) / this.course.height); }      // (a low course counts as a high one: the stick is as strong on it)
    knob(k) { const p = this.course.sticks[k]; return [p[0], p[1], p[2] + STICK.H]; }
    trayAt(k, kind) { const p = this.course.trays[k][kind]; return [p[0], p[1], p[2] + TRAY.H]; }
    // is this hand about to take a block that lies or flies free: thumb and index finger not far apart, with one near them
    closing(h) {
      const a = (h.points || []).find((p) => p.name === 'thumb'), b = (h.points || []).find((p) => p.name === 'index');
      if (!a || !b || Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) > PICK.GAP) return false;
      const m = [(a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2];
      return this.blocks.some((x) => x.body && this.farFrom(x, m) < PICK.CLOSING);
    }
    // how far a point is from a block's middle (a bridge's stone is large and hollow: from its nearest part, as if that were a small block)
    farFrom(b, at) { const { p, q, parts } = b.body; return parts ? 0.02 + Math.min(...parts.map((x) => boxDist(at, { size: x.size, q, p: p.map((v, i) => v + Q.rotate(q, x.p)[i]) }))) : len(sub(at, p)); }
    // the stick's own forward and right: forward points from its shelf into the table
    stickAxes(k) { const a = this.course.table.ang + (k ? Math.PI : 0); return { f: [Math.cos(a), Math.sin(a), 0], r: [Math.sin(a), -Math.cos(a), 0] }; }
    // the lane's forward and right where a boulder is
    laneAxes(k, p) { const d = K.locate(this.course, k, p).dir; return { f: [d[0], d[1], 0], r: [d[1], -d[0], 0] }; }
    nearBoulder(h, reach) { return [0, 1].some((k) => { const b = this.boulders[k]; return b && (h.points || []).some((p) => len(sub([p.x, p.y, p.z], b.p)) < BALL.r + reach); }); }

    // ---- mossy hands (`numb` in the code): moss grows over a hand whose palm is held on the other side's rolling boulder for PALM.HOLD. For as long as the setting says it
    // can take nothing, and it drops what it holds. Fingers brushing it, or a boulder rolling past, do nothing. A controller's front counts as its palm.
    numbCheck(hands, dt) {
      const s = this.rules.s;
      for (const h of hands) {
        const side = s.sides[slotOf(h)], pts = (h.points || []), palm = pts.find((p) => p.name === 'palm') || (h.ctrl ? pts[0] : null);
        const k = palm && side !== undefined ? [0, 1].find((j) => j !== side && this.boulders[j] && len(sub([palm.x, palm.y, palm.z], this.boulders[j].p)) < BALL.r + PALM.REACH + (h.ctrl ? 0 : 0.015)) : undefined;
        const t = k === undefined ? 0 : (this.palms.get(h.id) || 0) + dt;
        this.palms.set(h.id, t);
        if (t >= PALM.HOLD && !this.rules.isNumb(h.id, this.t) && this.rules.numb(h.id, this.t, handShape(h))) { this.life(`tumblekeep: ${h.id} is overgrown (its palm on ${SIDE[k]}'s boulder)`); }
      }
    }

    // ---- the hands: sticks, trays, blocks held and thrown, a controller's thumbstick
    useHands(dt, hands) {
      const s = this.rules.s, numb = (id) => this.rules.isNumb(id, this.t);
      const grips = this.grips.update(hands), gripOf = (id) => grips.find((g) => g.id === id && g.kind === 'pinch' && !numb(id)), closed = (id) => grips.find((g) => g.id === id && g.kind && g.at && !numb(id));
      this.lastGrips = grips;
      const sideOf = (id) => { const h = hands.find((x) => x.id === id); return h ? s.sides[slotOf(h)] : undefined; };
      // letting go
      for (const st of this.sticks) if (st.hand !== null && !gripOf(st.hand)) { st.hand = null; st.tilt = [0, 0]; }
      // (a finger let go while pulled back flicks the boulder; not one whose hand was lost from sight or went numb)
      for (let k = 0; k < 2; k++) { const f = this.flicks[k]; if (f.hand !== null && !gripOf(f.hand)) { if (f.pull >= FLICK.MIN && hands.some((h) => h.id === f.hand) && !numb(f.hand)) this.flick(k, f.pull); f.hand = null; f.pull = 0; } }
      for (const [id, h] of [...this.holds]) if (!closed(id) || !this.blocks.includes(h.blk)) { this.holds.delete(id); if (this.blocks.includes(h.blk)) this.letGo(h, hands.some((x) => x.id === id)); }
      // taking hold (the first pinch keeps what it took)
      const free = (id) => !numb(id) && this.stickOf(id) === null && this.flickOf(id) === null && !this.holds.has(id);
      // a block with a body, anywhere (on the course, on the table, in flight) and in no other hand: with a pinch or with a fist round it, also a moment after closing
      for (const g of grips) {
        if (g.start) this.shut.set(g.id, this.t); else if (!g.kind) this.shut.delete(g.id);
        if (!g.kind || !g.at || !free(g.id) || this.t - (this.shut.has(g.id) ? this.shut.get(g.id) : -9) > PICK.LATE) continue;
        if ([0, 1].some((j) => (this.sticks[j].hand === null && len(sub(g.at, this.knob(j))) <= STICK.REACH) || (this.flicks[j].hand === null && len(sub(g.at, this.fingertip(j))) <= FLICK.REACH))) continue;
        const held = new Set([...this.holds.values()].map((h) => h.blk)), blk = this.blocks.filter((b) => b.body && !held.has(b)).map((b) => ({ b, d: this.farFrom(b, g.at) })).sort((x, y) => x.d - y.d)[0];
        if (blk && blk.d <= PICK[g.kind]) this.holds.set(g.id, this.grip(g, blk.b, hands));
      }
      for (const g of grips) {
        if (!g.start || g.kind !== 'pinch' || !g.at || numb(g.id) || this.stickOf(g.id) !== null || this.flickOf(g.id) !== null || this.holds.has(g.id)) continue;
        const k = [0, 1].find((j) => this.sticks[j].hand === null && len(sub(g.at, this.knob(j))) <= STICK.REACH);
        if (k !== undefined) { const o = sub(g.at, this.knob(k)); Object.assign(this.sticks[k], { hand: g.id, off: [o[0], o[1], 0] }); continue; }
        const fl = [0, 1].find((j) => this.flicks[j].hand === null && len(sub(g.at, this.fingertip(j))) <= FLICK.REACH);
        if (fl !== undefined) { Object.assign(this.flicks[fl], { hand: g.id, from: this.back(fl, g.at), pull: 0 }); continue; }
        if (s.phase !== 'match') continue;
        // a tray: paid for at once (the pages pop up the price), and the block is in the hand
        for (const j of [0, 1]) for (const kind of ['fixed', 'loose']) {
          if (len(sub(g.at, this.trayAt(j, kind))) > TRAY.REACH || this.holds.has(g.id)) continue;
          if (!this.rules.pay(j, kind)) { this.rules.say(`${['Orange', 'Blue'][j]} has not got the gold for a ${kind} block (${Ru.T.COST[kind]})`); continue; }
          // (it starts turned the way the hand points. round: its edges must not catch on the ridges between the course's floor pieces)
          const src = hands.find((x) => x.id === g.id), hq = (src && M.physics.handQuat(src)) || null, f = hq ? Q.rotate(hq, [1, 0, 0]) : [1, 0, 0], q = kind === 'fixed' ? Q.fromAxisAngle([0, 0, 1], Math.atan2(f[1], f[0])) : [0, 0, 0, 1];
          const nb = { id: this.newId(), kind, side: j, hp: Ru.T.BLOCK_HP, size: Ru.BLOCK[kind].slice(), fresh: true, free: 0, body: this.world.add(Object.assign(M.physics.makeBox({ size: Ru.BLOCK[kind].slice(), density: 4000, friction: { s: 0.35, k: 0.3 }, restitution: 0.1, p: g.at.slice(), q }), { round: 0.0015 })) };
          this.blocks.push(nb); this.holds.set(g.id, this.grip(g, nb, hands));
          this.life(`tumblekeep: ${SIDE[j]} took a ${kind} block`);
        }
      }
      // holding: the stick follows the pinch, a block is held by a spring to the pinch
      for (let k = 0; k < 2; k++) {
        const st = this.sticks[k];
        if (st.hand !== null) {
          const g = gripOf(st.hand), d = sub(sub(g.at, this.knob(k)), st.off), ax = this.stickAxes(k);
          st.tilt = [clamp1((d[0] * ax.f[0] + d[1] * ax.f[1]) / STICK.SPAN), clamp1((d[0] * ax.r[0] + d[1] * ax.r[1]) / STICK.SPAN)];
        }
        // the small finger, pulled back towards its player; it does not move until there is a boulder to flick
        const fl = this.flicks[k];
        if (fl.hand !== null) fl.pull = s.phase === 'match' && s.boulders[k].state === 'ready' ? Math.max(0, Math.min(1, (this.back(k, gripOf(fl.hand).at) - fl.from) / FLICK.SPAN)) : 0;
      }
      // a held block stays where it was taken in the hand and turns with the hand (second headset run: it kept its own turn and
      // jumped onto the pinch point, so it did not feel held)
      for (const [id, h] of this.holds) {
        const g = closed(id);
        if (g.kind !== h.kind) Object.assign(h, this.grip(g, h.blk, hands), { v: h.v });        // (a pinch that became a fist, or back: the block stays where it is in the hand)
        const src = hands.find((x) => x.id === id), hq = src && M.physics.handQuat(src), v = sub(g.at, h.prev).map((x) => x / Math.max(dt, 1e-3));
        h.v = h.v.map((x, i) => x + (v[i] - x) * 0.5); h.prev = g.at.slice();
        let q = h.bq0, off = h.off;
        if (hq && h.hq0) { const turn = K.mul(hq, Q.conj(h.hq0)); q = Q.normalize(K.mul(turn, h.bq0)); off = Q.rotate(turn, h.off); }
        h.to = [g.at[0] + off[0], g.at[1] + off[1], g.at[2] + off[2]];
        if (h.blk.kind === 'stone' && len(h.v) < SET.SLOW && this.lay(h.blk, h.to, SET.CLICK)) { this.holds.delete(id); continue; }
        this.world.hold(h.blk.body, { p: h.to, q, v: h.v }, { spring: 30, speed: 8, breakAway: 2 });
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
      const src = hands.find((x) => x.id === g.id); if (blk.kind === 'stone') blk.body.gravity = 1;
      return { blk, kind: g.kind, prev: g.at.slice(), v: [0, 0, 0], off: sub(blk.body.p, g.at), bq0: blk.body.q.slice(), hq0: (src && M.physics.handQuat(src)) || null };
    }
    newId() { const id = this.nextId; this.nextId = this.nextId >= 49000 ? 2 : this.nextId + 1; return id; }
    // where a fixed block of side k at p, turned yaw, would take root (not on the others that stand or lie there; the ones in hands or in the air do not count)
    placing(k, p, yaw, self) {
      const rolls = [0, 1].map((j) => this.rolling(j)).filter(Boolean).map((b) => b.p), held = new Set([...this.holds.values()].map((h) => h.blk));
      const blocks = this.blocks.filter((b) => b !== self && !held.has(b) && !(b.kind === 'fixed' && b.body)).map((b) => ({ p: b.body ? b.body.p : b.p, q: b.body ? b.body.q : b.q, kind: b.kind }));
      const r = Ru.placeBlock(this.course, k, 'fixed', p, yaw, rolls, blocks, this.ruins, this.rules.s.nuggets);
      return r.ok && [0, 1].some((j) => this.rules.gone(j) && this.onBridge(j, r.p, Ru.BLOCK.fixed[0] / 2)) ? { ok: false, why: 'bridge' } : r;
    }
    placingOf(b) { return this.placing(b.side, b.body.p, yawOf(b.body.q), b); }
    // a fixed block takes root at p, turned yaw (blk: the one that came down there): it straightens up and stands. -> false where none may stand
    plant(k, p, yaw, blk) {
      const r = this.placing(k, p, yaw, blk);
      if (!r.ok) { this.rules.say(WHY[r.why] || ''); return false; }
      const size = Ru.BLOCK.fixed, up = Q.rotate(r.q, [0, 0, 1]);
      if (!blk) this.blocks.push(blk = { id: this.newId(), kind: 'fixed', side: k, hp: Ru.T.BLOCK_HP, size: size.slice() }); else if (blk.body) { this.world.remove(blk.body); blk.body = null; }
      blk.p = r.p.map((v, i) => v + up[i] * (size[2] / 2 + 0.001)); blk.q = r.q; this.refreshFixtures();
      if (this.onMill(blk.p)) { blk.rides = M.physics.makeBox({ size: size.slice(), p: blk.p.slice(), q: blk.q.slice() }); blk.rides.kinematic = true; this.world.add(blk.rides); }
      this.rules.say('');
      this.life(`tumblekeep: ${SIDE[k]} placed a fixed block`);
      return true;
    }
    unroot(b) { for (const n of ['body', 'rides']) if (b[n]) { this.world.remove(b[n]); b[n] = null; } }
    drop(b) { this.unroot(b); this.blocks.splice(this.blocks.indexOf(b), 1); }
    // a hand let go of its block (seen: its page still sees the hand). In its tray again it is paid back, if it has never been let go before; a fixed one held still just over
    // where it may stand is put down there; everything else falls, or flies with the hand's speed
    letGo(h, seen) {
      const b = h.blk, back = () => { this.drop(b); this.rules.reward(b.side, Ru.T.COST[b.kind], 'refund'); };
      this.world.release(b.body); if (b.kind === 'stone' && len(h.v) < LAND.STILL && this.lay(b, h.to)) return;
      if (b.fresh && len(sub(b.body.p, this.trayAt(b.side, b.kind))) <= TRAY.REACH) { back(); return; }
      if (b.kind === 'fixed') {
        const r = len(h.v) < LAND.STILL ? this.placingOf(b) : { ok: false };
        if (r.ok && (!seen || b.body.p[2] - r.p[2] < LAND.NEAR) && this.plant(b.side, b.body.p, yawOf(b.body.q), b)) return;
        if (b.fresh && !seen) { back(); return; }                                   // (its hand was only lost from sight)
      }
      b.fresh = false; b.free = 0; b.body.v = h.v.slice(); this.world.wake(b.body);
    }
    // a fixed block on its own: it takes root where it comes down on a lane, and crumbles where none may stand, or where it comes to rest off the course
    land(dt) {
      const held = new Set([...this.holds.values()].map((h) => h.blk));
      for (const b of this.blocks.filter((x) => x.kind === 'fixed' && x.body)) {
        if (held.has(b)) { b.free = b.slow = 0; continue; }
        b.free += dt; b.slow = len(b.body.v) < 0.05 ? (b.slow || 0) + dt : 0;
        const down = [0, 1].some((k) => K.locate(this.course, k, b.body.p).d < K.C.LANE_W / 2 + 0.01 && M.physics.corners(b.body).some((c) => { const at = K.locate(this.course, k, c); return at.d < K.C.LANE_W / 2 && Math.abs(c[2] - at.z) < LAND.TOUCH; }));
        if (down ? this.plant(b.side, b.body.p, yawOf(b.body.q), b) : b.slow < 0.25 && b.free < 5) continue;
        if (!down) this.rules.say('A fixed block that misses the course crumbles');
        this.rules.burst(b.body.p, 'crumble', b.side); this.drop(b); this.life('tumblekeep: a fixed block crumbled');
      }
    }
    // gold from the sky (rules.js sky): where it may come down; and a boulder of either side that rolls over a nugget has it
    goldSteps(dt, before) {
      const s = this.rules.s;
      this.rules.sky(this.t, dt, (k) => Ru.goldSpot(this.course, k, this.rules.random, { rolls: [0, 1].map((j) => this.rolling(j)).filter(Boolean), blocks: this.blocks.map((b) => (b.body ? { p: b.body.p, q: b.body.q, kind: b.kind } : b)), ruins: this.ruins, nuggets: s.nuggets }));
      for (let k = 0; k < 2; k++) {
        for (const n of s.nuggets.filter((x) => x.down)) if (this.over(k, before, n.p, 2 * Math.sqrt(BALL.r * Ru.T.SKY.R[n.sum])) && this.rules.take(k, n.n)) this.life(`tumblekeep: ${SIDE[k]} picked up ${n.sum} gold`);
      }
    }
    // did side k's rolling boulder pass within r of the point p on a lane in this step (a fast one is past it when the step is over)
    over(k, before, p, r) {
      const b = this.rolling(k), from = before[k] && before[k].at; if (!b || !from) return false;
      const e = sub(b.p, from), f = Math.max(0, Math.min(1, ((p[0] - from[0]) * e[0] + (p[1] - from[1]) * e[1]) / (e[0] * e[0] + e[1] * e[1] || 1))), at = from.map((v, i) => v + e[i] * f);
      return Math.hypot(at[0] - p[0], at[1] - p[1]) < r && Math.abs(at[2] - BALL.r - p[2]) < 0.02;
    }
    // ---- map features: the dew pools, and a giant's breath: on its stretch of the lane it pushes boulders and loose blocks across, away from its mouth
    dewSteps(before) { for (const d of this.course.dew) for (const k of [0, 1]) if (this.over(k, before, d.p, Ru.T.DEW.R) && this.rules.drink(k, d.p)) this.life(`tumblekeep: ${SIDE[k]} rolled through the dew`); }
    snoreSteps(dt) {
      const now = this.rules.s.snore, S = now && now.what === 'out' && this.course.snore[now.side]; if (!S) return;
      const held = new Set([...this.holds.values()].map((h) => h.blk)), blow = (b, r, a) => {
        const at = K.locate(this.course, S.lane, b.p), up = b.p[2] - at.z; if (at.at < S.from || at.at > S.to || at.d > K.C.LANE_W / 2 + 0.01 || up < 0 || up > r + 0.03) return;
        b.v[0] -= at.dir[1] * S.left * a * dt; b.v[1] += at.dir[0] * S.left * a * dt; this.world.wake(b);
      };
      for (const k of [0, 1]) { const b = this.rolling(k); if (b) blow(b, BALL.r, SNORE.BALL * this.pull(k)); }
      for (const b of this.blocks) if (b.body && b.kind === 'loose' && !held.has(b)) blow(b.body, 0.0125, SNORE.BLOCK);
    }

    // ---- the millstone: it turns while a match runs, and what is on it goes round with it. The floor under it stands still for the physics, so the blocks are moved: a standing one
    // is a body only this moves (nothing stops it), a loose one is carried on. A boulder rolls: the stone only drags along one that has almost stopped, and it drifts off (one that rolls it leaves alone: both roads cross on the same side of its middle, so it would brake one side's and not the other's)
    milling() { return !!this.course && !!this.course.mill && this.rules.s.phase === 'match'; }
    onMill(p, up = 0.06) { const m = this.course.mill, z = m ? p[2] - m.p[2] : 0; return !!m && Math.hypot(p[0] - m.p[0], p[1] - m.p[1]) < m.r && z > -0.005 && z < up; }
    millSteps(dt) {
      if (!this.milling()) return;
      const m = this.course.mill, a = m.spin * dt, turn = Q.fromAxisAngle([0, 0, 1], a), co = Math.cos(a), si = Math.sin(a), held = new Set([...this.holds.values()].map((h) => h.blk));
      const go = (o) => { const x = o.p[0] - m.p[0], y = o.p[1] - m.p[1]; o.p[0] = m.p[0] + x * co - y * si; o.p[1] = m.p[1] + x * si + y * co; o.q = Q.normalize(K.mul(turn, o.q)); };
      this.turned = (this.turned + a) % (2 * Math.PI);
      for (const r of this.ruins) if (this.onMill(r.p)) go(r);
      for (const b of this.blocks) {
        if (b.rides) { const o = b.rides; go(b); o.p = b.p.slice(); o.q = b.q.slice(); o.v = [-m.spin * (b.p[1] - m.p[1]), m.spin * (b.p[0] - m.p[0]), 0]; o.w = [0, 0, m.spin]; this.world.wake(o); }
        else if (b.body && b.kind !== 'fixed' && !held.has(b) && Math.abs(b.body.v[2]) < 0.1 && this.onMill(b.body.p, 0.1)) { go(b.body); this.world.wake(b.body); }
      }
      for (const k of [0, 1]) {
        const b = this.rolling(k); if (!b || !this.onMill(b.p, BALL.r + 0.01)) continue;
        const x = b.p[0] - m.p[0], y = b.p[1] - m.p[1], r = Math.hypot(x, y) || 1e-6, d = [-y / r, x / r], slow = m.spin * r - (b.v[0] * d[0] + b.v[1] * d[1]); if (slow <= 0) continue;
        const v = Math.min(slow, MILL * this.pull(k) * dt * Math.max(0, 1 - Math.hypot(b.v[0], b.v[1]) / (2 * m.spin * m.r))); b.v[0] += d[0] * v; b.v[1] += d[1] * v; this.world.wake(b);
      }
    }

    // ---- the crumbling bridges: a boulder that has rolled over one cracks it, whoever's it is; the last one takes it down, and what stands on it goes too
    onBridge(k, p, more = 0) { const B = this.course.bridge[k], at = B && K.locate(this.course, k, p); return !!at && !at.side && at.d < K.C.LANE_W / 2 + 0.02 && at.at > B.from - more && at.at < B.to + more; }
    // a fallen bridge's stones that lie in the road again, as still boxes. A boulder rolls on them like on the road, and one that is fast enough gets over a hole that is left
    laid() { const c = this.course; return c.bridge.flatMap((_, k) => (this.rules.gone(k) ? K.BREAK.flatMap((_s, n) => { if (this.rules.gone(k, n)) return []; const h = K.bridgeStone(c, k, n); return h.parts.map((x) => ({ kind: 'floor', side: k, stone: n, size: x.size, p: Q.rotate(h.q, x.p).map((v, i) => v + h.p[i]), q: h.q })); }) : [])); }
    // is p over a hole in it
    hole(k, p) { if (!this.rules.gone(k) || !this.onBridge(k, p)) return false; return !this.laid().some((x) => { if (x.side !== k) return false; const l = Q.rotate(Q.conj(x.q), sub(p, x.p)); return Math.abs(l[0]) < x.size[0] / 2 + 0.002 && Math.abs(l[1]) < x.size[1] / 2 + 0.002; }); }
    bridgeSteps() {
      // the stones of a fallen one: real things from the moment they fall. One that is nowhere (it has just fallen, or it burst on a barrier) falls from its place in the road
      if (this.rules.s.phase !== 'setup' && this.course.bridge.length) for (const k of [0, 1]) for (const n of K.BREAK.keys()) if (this.rules.gone(k, n) && !this.blocks.some((b) => b.kind === 'stone' && b.side === k && b.n === n)) {
        const h = K.bridgeStone(this.course, k, n), body = Object.assign(M.physics.makeBox({ size: h.size, friction: { s: 0.5, k: 0.45 }, restitution: 0.05, p: h.p, q: h.q }), { parts: h.parts, hulls: h.hulls, round: 0.001, mass: 4000 * h.volume, gravity: SET.GRAVITY[n], w: SET.SPIN[n].slice() });
        this.blocks.push({ id: this.newId(), kind: 'stone', side: k, n, size: h.size, body: this.world.add(body) });
      }
      for (const b of this.blocks) if (b.kind === 'stone' && b.body.asleep) b.body.gravity = 1;
      for (const k of [0, 1]) {
        const b = this.rolling(k); if (!b || !this.course.bridge.length) { this.over_[k] = null; continue; }
        const at = this.spot(k, b.p), j = at.own ? k : 1 - k, B = this.course.bridge[j]; if (at.side || at.d > K.C.LANE_W / 2) continue;
        if (at.at < B.from) this.over_[k] = j;
        else if (at.at > B.to + BALL.r && this.over_[k] === j) { this.over_[k] = null; if (!this.rules.gone(j)) this.crackBridge(j); }
      }
    }
    // a stone let go near its place goes into the road there, however it was turned; not onto a boulder
    lay(b, at = b.body.p, near = SET.NEAR) {
      const h = K.bridgeStone(this.course, b.side, b.n), over = (r) => h.parts.some((x) => boxDist(r.p, { size: x.size, q: h.q, p: Q.rotate(h.q, x.p).map((v, i) => v + h.p[i]) }) < BALL.r);
      if (len(sub(at, h.p)) > near || at[2] < h.p[2] - SET.UNDER || len(sub(b.body.p, h.p)) > SET.FAR || this.boulders.some((r) => r && over(r))) return false;
      if (!this.rules.fits(b.side, b.n)) { if (near === SET.NEAR) this.rules.say('The keystone goes in last'); return false; }
      this.drop(b); this.rules.lay(b.side, b.n, h.p); this.life(`tumblekeep: a stone is back in ${SIDE[b.side]}'s bridge${this.rules.gone(b.side) ? '' : ': it stands again'}`); return true;
    }
    crackBridge(k) {
      const l = this.course.lanes[k], B = this.course.bridge[k], n = this.rules.crack(k, K.along(l.main, l.cumMain, (B.from + B.to) / 2)); this.life(`tumblekeep: ${SIDE[k]}'s bridge ${this.rules.gone(k) ? 'falls' : `cracks (${n})`}`);
      if (!this.rules.gone(k)) return;
      for (const b of this.blocks.filter((x) => !x.body && this.onBridge(k, x.p, 0.01))) { this.rules.burst(b.p, 'crumble', b.side); this.drop(b); }
      this.ruins = this.ruins.filter((r) => !this.onBridge(k, r.p, 0.01)); this.refreshFixtures();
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
          if (this.course.bridge.length && [0, 1].some((j) => this.hole(j, b.p))) pull = 1;      // (where the bridge was it falls like anything else: on its own light pull a slow one floated over)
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
        const way = Array.from({ length: 9 }, (_, i) => v0.at.map((p, j) => p + (v0[j] * dt * i) / 8)), met = this.blocks.find((x) => !x.body && boxDist(b.p, x) <= BALL.r + WEAR.TOUCH)
          || (len(sub(b.v, v0)) > 0.3 * len(v0) ? this.blocks.find((x) => !x.body && way.some((p) => boxDist(p, x) <= BALL.r + WEAR.TOUCH)) : undefined);
        // (what the slope took is not the wall's doing: without this a boulder climbed along a wall for nothing, headset run 2026-12-22)
        const climb = at.grade * ((b.v[0] * at.dir[0] + b.v[1] * at.dir[1]) / (s1 || 1)), due = s0 - Math.max(0, (5 / 7) * this.pull(k) * climb * dt);
        if (due - s1 > 1e-4 && s1 > 0.02 && b.v[0] * v0[0] + b.v[1] * v0[1] > 0.5 * s0 * s1 && (at.s > 1 - 1e-9 || at.d > K.C.LANE_W / 2 - BALL.r - 0.004)
          && !met && !this.blocks.some((x) => x.body && len(sub(b.p, x.body.p)) - (x.kind === 'loose' ? 0.018 : x.kind === 'stone' ? 0.05 : 0.027) < BALL.r + 0.004) && !(this.boulders[1 - k] && len(sub(b.p, this.boulders[1 - k].p)) < 2 * BALL.r + 0.004)) {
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
          if (blk.hp <= 0) { gone = true; for (const j of [0, 1]) b.v[j] = T_.v[j] * WEAR.KEEP; T_.blk = null; this.world.wake(b); this.ruins.push({ p: blk.p.slice(), q: blk.q.slice() }); this.life(`tumblekeep: ${SIDE[k]} broke a block${h >= WEAR.BREAK ? ' at the first hit' : ''}`); }
          else if (h < WEAR.MIN / 2 || this.t - T_.since > 0.1) { T_.v = b.v.slice(0, 2); T_.took = 0; }                 // (rolling free beside it, or resting against it: the next push starts anew)
        }
        if (this.rules.knock(k, Math.min(1, u))) this.breakBoulder(k, 'worn');
      }
      if (gone) { this.blocks = this.blocks.filter((x) => { if (x.body || x.hp > 0) return true; this.unroot(x); return false; }); this.refreshFixtures(); }
    }
    // a block that touches a barrier bursts there, in a hand or in flight, and its gold is gone
    wards() {
      const c = this.course, burst = (p, kind, side) => { this.rules.burst(p, kind, side); this.rules.say(kind === 'stone' ? 'No stone passes the barrier: it is back under its bridge' : 'A block burst on the barrier before a gate'); this.life(`tumblekeep: a ${kind} block burst on a barrier`); };
      const home = (b) => { if (b.kind !== 'stone') return false; const h = K.bridgeStone(c, b.side, b.n).p; return Math.hypot(b.body.p[0] - h[0], b.body.p[1] - h[1]) < SET.HOME; };
      for (const b of this.blocks.filter((x) => x.body && K.inWard(c, x.body.p) !== null && !home(x))) {
        for (const [id, h] of this.holds) if (h.blk === b) this.holds.delete(id);
        burst(b.body.p, b.kind, b.side); this.drop(b);
      }
    }
    // loose blocks that fell off the table are gone
    dropLoose() {
      const z = this.course.table.z, out = this.blocks.filter((b) => b.kind === 'loose' && b.body.p[2] < z - 0.05);
      for (const b of out) { this.drop(b); this.life('tumblekeep: a loose block fell off the table'); }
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
        // fallen through where the bridge was: lost once it is down (through: also when it bounced off the stones and rolled on under the road)
        if (b.p[2] < at.z && [0, 1].some((j) => this.rules.gone(j) && this.onBridge(j, b.p, 0.01))) b.through = true;
        if (b.through) { this.off[k] += dt; if (b.p[2] < c.table.z + BALL.r + 0.006 || this.off[k] > 0.8) this.breakBoulder(k, 'lost'); continue; }
        const pz = K.plazaAt(c, b.p);                     // (on a plaza it may roll anywhere: lost only when it drops off the floor)
        if (pz ? b.p[2] < pz.p[2] - 0.03 : (!at.open && at.d > K.C.LANE_W / 2 + 0.03) || at.d > 0.15 || b.p[2] < c.table.z - 0.03) { if (this.gone(k, dt, speed)) this.breakBoulder(k, 'lost'); continue; }
        this.off[k] = 0;
        this.still[k] = speed < Ru.T.STUCK_V && Math.hypot(...this.sticks[k].tilt) < 0.3 ? this.still[k] + dt : 0;
        if (this.still[k] >= Ru.T.STUCK_S) { this.breakBoulder(k, 'stuck'); continue; }
        this.speed[k] = into;
      }
    }

    // ---- what the pages draw (net.js): val is a boulder's or a fixed block's health (0..127), or for a held or flying block 1 when it is a fixed one
    pack() {
      const s = this.rules.s, items = [], hp = (v, max) => Math.max(0, Math.min(127, Math.round((v / max) * 127)));
      this.boulders.forEach((b, k) => { if (b) items.push({ i: k, kind: N.KIND.boulder, side: k, val: hp(s.boulders[k].hp, Ru.T.BOULDER_HP), p: b.p, q: b.q }); });
      for (const k of [0, 1]) { const r = this.riding(k); if (r) items.push({ i: 60021 + k, kind: N.KIND.boulder, side: k, val: 127, p: r.p, q: r.q }); }
      if (this.course && this.course.mill) items.push({ i: 60200, kind: N.KIND.mill, side: 0, val: 0, p: this.course.mill.p, q: Q.fromAxisAngle([0, 0, 1], this.turned) });
      this.ruins.forEach((r, i) => items.push({ i: 50000 + i, kind: N.KIND.ruin, side: 0, val: 0, p: r.p, q: r.q }));
      // a block with a body: as it lies, flies or is held; a fixed one in a hand is red where it may not stand, and an outline on the course shows where it would
      const held = new Set([...this.holds.values()].map((h) => h.blk)); let marks = 0;
      for (const b of this.blocks) {
        if (!b.body) { items.push({ i: b.id, kind: N.KIND.fixed, side: b.side, val: hp(b.hp, Ru.T.BLOCK_HP), p: b.p, q: b.q }); continue; }
        if (b.kind === 'stone') {
          items.push({ i: b.id, kind: N.KIND.stone, side: b.side, val: b.n, p: b.body.p, q: b.body.q });
          if (held.has(b) && this.rules.fits(b.side, b.n)) { const h = K.bridgeStone(this.course, b.side, b.n); items.push({ i: 60100 + marks++, kind: N.KIND.mark, side: b.side, val: 2 + b.n, p: h.p, q: h.q }); }
          continue;
        }
        const r = b.kind === 'fixed' && held.has(b) && this.course ? this.placingOf(b) : null;
        items.push({ i: b.id, kind: b.kind === 'loose' ? N.KIND.loose : r && !r.ok && r.why !== 'lane' ? N.KIND.refused : N.KIND.ghost, side: b.side, val: b.kind === 'fixed' ? 1 : 0, p: b.body.p, q: b.body.q });
        if (r && r.ok) { const up = Q.rotate(r.q, [0, 0, 1]); items.push({ i: 60100 + marks++, kind: N.KIND.mark, side: b.side, val: 1, p: r.p.map((v, i) => v + up[i] * Ru.BLOCK.fixed[2] / 2), q: r.q }); }
      }
      return { sticks: this.sticks.map((st) => st.tilt.slice()), pulls: this.flicks.map((f) => f.pull), drag: this.drag, boulders: s.boulders.map((b) => N.STATE[b.state]), build: [0, 1].map((k) => this.rules.built(k, this.t)), items };
    }
  }

  Object.assign(T, { Referee, STICK, FLICK, TRAY, BALL, flickOf, wristOf });
})(typeof module !== 'undefined' ? module.exports : (globalThis.TUMBLE = globalThis.TUMBLE || {}));
