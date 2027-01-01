// The referee: the PC host's game. It runs one Jolt world (the table, the course's fixtures and the fixed blocks as statics, both boulders,
// the loose blocks, everybody's hands), reads the sticks, the trays and the blocks being carried off the hands' pinches, applies the rules
// (rules.js), and keeps the shared state in the Document. Nobody else simulates anything: the pages draw what the host sends (net.js).
// No THREE and no DOM; the Node tests drive it with pretend hands and a pretend clock.
(function (T) {
  const need = (n) => (typeof module !== 'undefined' ? require(`./${n}.js`) : T);
  const K = need('course'), MP = need('maps'), TD = need('tabledrag'), Ln = need('land'), PO = need('post'), Ru = need('rules'), N = need('net'), SC = need('screw'), B = need('traps/base'), Se = need('selector'), Tr = need('trunk'), Ow = need('owl'), Ra = need('ramp'), Be = need('belly');
  const M = typeof module !== 'undefined' ? require('../../engine/client/index.js') : globalThis.MUMR;
  const Q = M.physics.quat;
  // knob height above the shelf, pinch reach, hand offset for full tilt; and how far it has to be pushed to let a ready boulder roll off without a flick
  // (from REST or less since the boulder got ready, so that a stick still held from the last roll does not; and not while somebody pulls the finger)
  const STICK = { H: 0.06, LEAN: 0.03, REACH: 0.04, SPAN: 0.06, LOOSE: 0.6, REST: 0.3 };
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
  // The chisel makes three small boulders of one (traps/chisel.js): SPLIT.r is their radius; they go apart at FAN u, and none slower than LEAST u.
  // A boulder's number here, in every list of them: 0 and 1 the two sides' (of one that is split: the first of its three), 2 and 3 the sides' second ones, 4 and 5 the third ones; so n & 1 is its side and n >> 1 its part (rules.js).
  // ALL: the order they are gone through: when one is lost those behind it move up, and they have had their turn then
  const SPLIT = { r: 0.01, FAN: 0.12, LEAST: 0.15 }, ALL = [4, 5, 2, 3, 0, 1], six = (f) => Array.from({ length: 6 }, f);
  const G = 9.81, HAND = 0.15;                                               // HAND: how hard a hand pushes a rolling boulder, as a share of its pull
  // A block breaks from being hit, never from being leaned on: K health for every u of a knock (rules.js) above MIN, at most MOST, so a whole one stands at least
  // two hits. Only a really fast boulder shatters it at the first: from BREAK u on (a flick of about 42 cm that got there without a stop) it bounces back off it with BACK of its speed, from PLOUGH on (about 52 cm)
  // it goes on with KEEP of it, as does one whose hit wore the block out. TOUCH: contact distance
  const WEAR = { K: 75, MIN: 0.08, MOST: 45, BREAK: 2.2, PLOUGH: 3, BACK: 0.35, KEEP: 0.5, TOUCH: 0.004 };
  // a fixed block let go slower than STILL (m/s) and less than NEAR (m) over the course is put down where its outline is; one in the air takes root when a corner of it is TOUCH from a lane
  // (or when it has come to rest on the road's wall or against it: no more than WALL beside the lane and UP over it)
  const LAND = { STILL: 0.6, NEAR: 0.08, TOUCH: 0.006, WALL: 0.017, UP: 0.06 };
  const SET = { NEAR: 0.05, UNDER: 0.012, CLICK: 0.015, SLOW: 0.15, FAR: 0.1, HOME: 0.06, GRAVITY: [0.2, 0.26, 0.33, 0.12], SPIN: [[0.5, -0.4, 0.3], [-0.7, 0.3, 0.4], [0.8, 0.2, -0.5], [0.2, 0.6, 0.2]] };     // a fallen bridge's stone let go this near its place, and no further under it, goes in, or brought within CLICK of it by a hand slower than SLOW (one that only passes, to take it away, keeps it); what counts is where the hand has it: lifted straight up, the stone itself (within FAR) catches under the road. HOME: a barrier leaves it alone so near over its place (the last one's is just before it). How heavily each falls (slow and heavy, one after another)
  const WHY = { lane: 'A fixed block goes on the course', zone: 'Not on a start pad or inside the barrier before a gate', ahead: 'Not right in front of a rolling boulder', boulder: 'Not on top of a boulder', overlap: 'Not on another block', ruins: 'Not on the ruins of a fixed block', gold: 'Not on top of gold', dew: 'Not on a dew pool', trap: 'Not on a trap, its button or its way out', climb: 'Not on the way up out of a valley', tree: 'Not in the hollow tree; right at its ends only a fixed block', belly: 'Not under the drop, and not on the giant\'s belly', bridge: 'The bridge is gone', stretch: 'It goes across a straight piece of road with a wall on both sides', space: 'There is no room for its posts here', throw: 'There is no room to throw a boulder from here' };
  const NAME = Ru.NAMES;
  // a boulder that runs into the swinging trunk is thrown at the wall with SHOVE u, KEEP of its speed is left, and each crash takes K health for every u off the trunk, at most MOST (WEAR is the fixed blocks')
  const CRASH = { SHOVE: 0.45, KEEP: 0.5, K: 60, MOST: 40 };
  // a loose block that comes at FAST m/s or more at a ramp, a trunk or a chisel breaks it a step more; the same block not again for AGAIN s; NEAR: how near its middle must come (m)
  const THROWN = { FAST: 0.8, AGAIN: 0.4, NEAR: 0.016 };
  const PALM = { REACH: 0.02, HOLD: 0.2 };                                // m from the boulder's surface, s: a palm held on the other side's boulder that long goes numb
  // m: how near a pinch, or a fist, must be to a loose block to take it; for how long (s) after it closed; and how near an opening of thumb and index finger
  // makes a hand stop pushing, so that it does not shove away what it is about to take (they could hardly be picked up: headset run 2026-12-22)
  const PICK = { pinch: 0.045, fist: 0.07, LATE: 0.35, CLOSING: 0.075, GAP: 0.07 };
  const VIRTUAL = { hx: 0.7, hy: 0.35, z: 0.74 }, FAR = { at: 20, ang: 100 };      // (FAR: a virtual table's middle is never further from the common frame's, in m, nor turned further, in rad, whatever a page asks)
  const SIDE = ['orange', 'blue'];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const len = (a) => Math.hypot(a[0], a[1], a[2]);
  const slotOf = (s) => { if (Number.isInteger(s.slot)) return s.slot; const m = /^p(\d+)-/.exec(s.id || ''); return m ? +m[1] : null; };
  const clamp1 = (v) => Math.max(-1, Math.min(1, v));
  // the distance from a point to a turned box { size, p, q }
  function boxDist(p, b) { const l = Q.rotate(Q.conj(b.q), sub(p, b.p)); return len(l.map((v, i) => Math.max(0, Math.abs(v) - b.size[i] / 2))); }

  // which way a block's long axis across it points, seen from above (its front, or worked out from its side when it stands on its front)
  function yawOf(q) { const f = Q.rotate(q, [1, 0, 0]), s = Q.rotate(q, [0, 1, 0]); return Math.abs(f[2]) < 0.9 ? Math.atan2(f[1], f[0]) : Math.atan2(-s[0], s[1]); }
  class Referee {
    // opts: { Engine (M.physics.JoltWorld), session ({ peers: Map, emit(e), doc }), room ({ local() } the real room, common frame), life }
    constructor(opts = {}) {
      if (!opts.Engine) throw new Error('Tumblekeep needs Jolt (npm install)');
      this.session = opts.session; this.room = opts.room || null; this.life = opts.life || (() => {});
      this.rules = new Ru.Rules(); this.world = new opts.Engine({ floor: true }); this.selector = new Se.Selector(this); this.owls = new Ow.Owls(this); this.ramps = new Ra.Ramps(this); this.bellies = new Be.Bellies(this);
      this.grips = new M.grab.Grips(); this.t = 0; this.lastRev = -1;
      this.course = null; this.tableKey = null; this.realAt = undefined; this.roomKey = null; this.roomObj = undefined;
      this.boulders = six(() => null); this.before = six(() => null); this.still = six(() => 0); this.speed = six(() => 0); this.off = six(() => 0); this.touch = six(() => ({ blk: null, v: [0, 0], took: 0 })); this.blast = six(() => false); this.onRoad = six(() => false); this.over_ = six(() => null); this.cracked = [null, null]; this.armed = [false, false]; this.blocks = []; this.breaks = [];
      this.sticks = [0, 1].map(() => ({ hand: null, off: [0, 0, 0], tilt: [0, 0], dir: null, heldS: 0, pad: false }));
      this.flicks = [0, 1].map(() => ({ hand: null, from: 0, pull: 0 }));
      this.turned = 0; this.bridgeKey = ''; this.seen = new Map(); this.nextId = 2; this.ruins = []; this.holds = new Map(); this.palms = new Map(); this.shut = new Map(); this.lastGrips = []; this.down = []; this.drag = null;      // drag: { slot, cx, cy, ang, hx, hy, z, at } the virtual table in somebody's fists, or moved by the Tables page's stones (slot N.STONES): shown there at once, the course is laid when it is let go, or the stones have been left alone; holds: hand id -> { blk, prev, v } a block in a hand. A fixed block has a body too, until it takes root on a lane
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
    adopt(doc) { if (doc && doc.table) { this.rules.s.rev = (doc.rev || 0) + 1; this.rules.toSetup('The host came back: press Start'); this.rules.s.table = doc.table; if (doc.map) { this.rules.s.map = doc.map; this.rules.s.trees = doc.trees || null; } } if (doc && doc.set) for (const [id, v] of Object.entries(doc.set)) this.rules.set(id, v); this.publish(); }
    joined(first) { const d = this.session && this.session.doc && this.session.doc.tumble; if (!first && d) this.adopt(d); else { this.lastRev = -1; this.publish(); } }
    moving() { return !!this.drag || this.milling() || this.bellies.moving() || this.boulders.some(Boolean) || [0, 1].some((k) => this.riding(k)) || this.flicks.some((f) => f.hand !== null) || this.sticks.some((s) => s.hand !== null) || this.owls.busy() || this.blocks.some((b) => b.log || (b.fist && b.fist.moved) || (b.body && !b.body.asleep)); }
    boulderBody(k) { return this.boulders[k]; }
    // on a map with stone screws: side k's boulder on its way up to its start (screw.js), also the next one while the last still rolls; null: none
    riding(k) { const s = this.rules.s, st = s.boulders[k].state; if (s.phase !== 'match' || !SC.screwOf(this.course, k) || !(st === 'building' || (st === 'rolling' && s.next[k]))) return null; const r = SC.screwRide(this.course, k, this.rules.built(k, this.t), BALL.r); return r.up ? r : null; }
    // (one that a trap swallowed is out of the physics and in nobody's way: `belly`; one that a ramp kicked is in the air until it touches something: `air`, ramp.js)
    rolling(n) { return this.boulders[n] && !this.boulders[n].belly && !this.boulders[n].air && this.rules.s.boulders[n & 1].state === 'rolling' ? this.boulders[n] : null; }
    rollers() { return ALL.map((n) => this.rolling(n)).filter(Boolean); }
    make(k, r, p) { const w = this.rules.s.boulders[k].weight; return this.world.add(Object.assign(M.physics.makeBall({ r, density: BALL.density * Math.pow(w / BALL.weight, BALL.MASS), restitution: 0.05, p }), { gravity: 1 / w })); }
    // boulder n is gone: out of the physics, and those behind it move up
    lose(n) {
      if (this.boulders[n]) this.world.remove(this.boulders[n]);
      for (const x of [this.boulders, this.before, this.still, this.speed, this.off, this.touch, this.blast, this.onRoad, this.over_]) for (let j = n; j < 4; j += 2) x[j] = x[j + 2];
      this.boulders[4 + (n & 1)] = null;
    }
    clearSide(k) { for (const n of [k + 4, k + 2, k]) if (this.boulders[n]) this.lose(n); }
    // the chisel comes down where test(p) says: if side k's boulder is there and is whole, three small ones roll on, one before the others, as fast as it was and a little apart -> where it was, or null
    split(k, test) {
      const b = this.rolling(k); if (!b || !test(b.p) || !this.rules.split(k)) return null;
      const u = this.full(k), r = SPLIT.r, at = this.spot(k, b.p), [x, y] = at.dir, s = b.v[0] * x + b.v[1] * y < -0.02 * u ? -1 : 1, fast = Math.hypot(b.v[0], b.v[1]), v = fast < SPLIT.LEAST * u ? [s * x * SPLIT.LEAST * u, s * y * SPLIT.LEAST * u] : b.v;
      const wide = K.C.LANE_W / 2 - r - 0.0115, off = Math.max(-wide, Math.min(wide, at.sd || 0)) - (at.sd || 0); this.world.remove(b);
      [[1.18, 0], [-0.62, 1.04], [-0.62, -1.04]].forEach(([a, c], i) => {
        const e = [s * x * a - y * c, s * y * a + x * c], p = [b.p[0] + e[0] * r - y * off, b.p[1] + e[1] * r + x * off, b.p[2]], n = k + 2 * i, on = this.spot(k, p); p[2] = on.z + r + 0.0005;
        const o = this.make(k, r, p), w = [0, 1].map((j) => v[j] + (e[j] / Math.hypot(a, c)) * SPLIT.FAN * u); o.v = [w[0], w[1], on.grade * (w[0] * on.dir[0] + w[1] * on.dir[1])]; o.w = [-w[1] / r, w[0] / r, 0];
        Object.assign(o, { i: 60030 + n, eaten: (b.eaten || []).slice() }); this.world.keepAwake(o, true);
        this.boulders[n] = o; this.before[n] = null; this.still[n] = this.off[n] = 0; this.speed[n] = this.speed[k]; this.touch[n] = { blk: null, v: [0, 0], took: 0 }; this.blast[n] = this.onRoad[n] = false; this.over_[n] = null;
      });
      this.life(`tumblekeep: ${SIDE[k]}'s boulder is split into three`); return b.p;
    }

    // the virtual table is let go, whoever held it: it stays where everybody saw it last. After the stones the general board stays where it is, too
    endDrag() { const d = this.drag, t = this.rules.s.table; this.drag = null; if (d && t && t.virtual) this.rules.setTable(Object.assign({}, t, this.shape(d)), d.slot === N.STONES && !this.boardClose(d)); }
    // the general board, where it stands on the Tables page (`seat`), would be less than 10 cm from the table there
    boardClose(t) { const at = this.rules.s.seat; return !at || TD.tableGap(t, TD.boardAt(at)) < 0.1; }
    // where a virtual table is asked to be and how big (left out, or no number: as the virtual one there is, or a new one), within what the map needs and the biggest there is
    shape(a) {
      const s = this.rules.s, t = s.table && s.table.virtual ? s.table : VIRTUAL, num = (k) => (Number.isFinite(a[k]) ? a[k] : t[k]), within = (v, lo, hi) => Math.max(lo, Math.min(hi, v)), q = MP.tableSize(s.map, 2 * num('hx'), 2 * num('hy'));
      return { cx: within(a.cx, -FAR.at, FAR.at), cy: within(a.cy, -FAR.at, FAR.at), ang: within(a.ang, -FAR.ang, FAR.ang), hx: q.l / 2, hy: q.w / 2, z: +within(num('z'), ...MP.HEIGHTS).toFixed(4) };
    }

    // ---- the boards' and the pages' requests (anybody may ask anything): -> true if it did something
    command(what, a = {}, from = null) {
      const r = this.rules, s = r.s, ph = s.phase, fin = (...v) => v.every(Number.isFinite);
      // tables change only on the Tables page (Marek, 2027-01-01: real ones kept being picked by accident); while somebody's fists hold the virtual one, only they change it
      if (this.drag && this.drag.slot === N.STONES && !['nudge', 'raise', 'drag', 'move'].includes(what)) this.endDrag();
      const open = ph === 'setup' && s.page === 'tables', free = open && !(this.drag && this.drag.slot !== N.STONES), virtual = !!s.table && s.table.virtual;
      const ok = {
        table: () => {
          const min = K.minTable(s.map), t = free && M.room.tables(this.realRoom(), min).find((x) => x.id === a.id);
          if (t && !t.ok) r.say(`That table is too small: this map needs ${min.l} x ${min.w} m`);
          return !!t && t.ok && r.setTable(Object.assign({}, t, { virtual: false }));
        },
        // a new virtual table, or the one there is, as big and as high as it is, moved to where it is asked for
        virtual: () => free && fin(a.cx, a.cy, a.ang) && r.setTable(Object.assign({ id: 'virtual', virtual: true }, this.shape(a))),
        move: () => open && virtual && fin(a.cx, a.cy, a.ang) && !(this.drag && this.drag.slot !== from) && r.setTable(Object.assign({}, s.table, this.shape(a))) && !(this.drag = null),
        // someone holds the virtual table in their fists (tabledrag.js): everybody sees it there, and the course is laid again where it is let go.
        // The first one who took it keeps it; `drag` without a place, or `move`, ends it
        drag: () => {
          if (this.drag && this.drag.slot !== from && this.t - this.drag.at < 1) return false;
          this.drag = open && virtual && Number.isInteger(from) && fin(a.cx, a.cy, a.ang) ? Object.assign({ slot: from, at: this.t }, this.shape(a)) : null;
          return false;                                                     // (nothing in the Document changed)
        },
        map: () => { const ids = K.MAPS.map((m) => m.id); return r.setMap(a.id && ids.includes(a.id) ? a.id : ids[(ids.indexOf(s.map) + 1) % ids.length]); },
        start: () => {
          this.endDrag(); this.followTable();
          if (ph !== 'setup' || !this.course) return false;
          const slots = this.here(), count = [0, 0], sides = {};
          for (const k of slots) if (this.seen.has(k)) { sides[k] = Ru.sideOf(this.course, this.seen.get(k)); count[sides[k]]++; }
          for (const k of slots) if (sides[k] === undefined) { sides[k] = count[0] <= count[1] ? 0 : 1; count[sides[k]]++; }
          this.clearPlay();
          return r.start(slots, (k) => sides[k], this.t);
        },
        again: () => { if (ph === 'setup') return false; this.clearPlay(); return r.again(this.t); },
        // the general board's page, one for everybody: the game settings, the tables
        page: () => { if (!r.showPage(a.id)) return false; if (s.page !== 'tables') this.endDrag(); return true; }, set: () => r.set(a.id, a.v), normal: () => r.setBack(),
        // End: back to Setup with the same table (to change the map or the table)
        end: () => { if (ph === 'setup') return false; this.clearPlay(); return r.endMatch(); },
        // the stones of the Tables page, a step each: the virtual table higher (m); longer, wider (m), turned (rad), along itself and across (m)
        raise: () => fin(a.dz) && ok.nudge({ z: a.dz }),
        nudge: (by = a) => {
          const keys = ['l', 'w', 'turn', 'x', 'y', 'z'].filter((k) => by[k] !== undefined), t = this.drag || s.table; if (!free || !virtual || !keys.length || !fin(...keys.map((k) => by[k]))) return false;
          const { l = 0, w = 0, turn = 0, x = 0, y = 0, z = 0 } = by, c = Math.cos(t.ang), q = Math.sin(t.ang);
          this.drag = Object.assign({ slot: N.STONES, at: this.t }, this.shape({ cx: t.cx + x * c - y * q, cy: t.cy + x * q + y * c, ang: t.ang + turn, hx: t.hx + l / 2, hy: t.hy + w / 2, z: t.z + z }));
          if (this.boardClose(this.drag)) this.endDrag();
          return true;
        },
      };
      const did = Object.hasOwn(ok, what) ? !!ok[what]() : false;
      if (did) { this.life(`tumblekeep: ${what}${a.id ? ` ${a.id}` : ''}`); this.followTable(); }
      this.publish();
      return did;
    }
    clearPlay() {
      for (const k of [0, 1]) { this.clearSide(k); this.flicks[k].pull = 0; }
      for (const b of this.blocks) this.unroot(b);
      this.blocks = []; this.ruins = []; this.holds.clear(); this.owls.clear(); this.bellies.reset(); this.refreshFixtures();
    }
    // the static world (the course's fixtures, the fixed blocks, the room) is rebuilt at most once a tick, just before the step: a rebuild of a
    // few hundred statics costs milliseconds, and several in one tick without a step between ran Jolt out of tree nodes (the host died)
    refreshFixtures() { this.fixDirty = true; }
    applyWorld() {
      if (!this.fixDirty && !this.roomDirty) return;
      this.world.fixtures = this.course ? this.course.fixtures.filter((f) => (f.kind !== 'gate' || !this.rules.fallen(f.side)) && !(f.bridge && this.rules.gone(f.side))).map((f) => (f.ends && this.rules.gone(f.side) ? Object.assign({}, f, f.ends) : f)).concat(this.laid(), this.scenery.filter((x) => !x.rides), this.blocks.filter((b) => b.kind === 'fixed' && !b.body && !b.rides), this.blocks.filter((b) => b.log).flatMap((b) => Tr.trunkFrame(b)), this.blocks.filter((b) => b.slab).map((b) => Ra.fistAt(b)), this.owls.solids()) : [];
      this.world.setRoom(this.roomFor());
      this.fixDirty = false; this.roomDirty = false;
    }

    // ---- one host tick: dt seconds, nowMs, everybody's hands (common frame)
    step(dt, nowMs, hands) {
      dt = Math.min(dt, 0.025); this.t += dt; this.nowMs = nowMs; hands = (hands || []).filter((h) => !h.foot);
      if (this.drag && this.t - this.drag.at > (this.drag.slot === N.STONES ? 0.7 : 1)) this.endDrag();            // (whoever held it is gone, or the stones have been left alone)
      this.followRoom();
      this.followTable();
      for (const h of hands) { const k = slotOf(h), p = h.points && h.points[0]; if (k !== null && p) this.seen.set(k, [p.x, p.y]); }
      if (this.course) { this.numbCheck(hands, dt); this.useHands(dt, hands); }
      this.rules.tick(this.t, dt);
      if (this.course) { this.boulderSteps(dt); this.snoreSteps(dt); this.millSteps(dt); this.bellies.steps(dt, M); this.mossSteps(); this.trunkSteps(dt); this.thrownSteps(dt); this.ramps.steps(dt); this.owls.steps(dt); this.bellySteps(dt); this.handPush(dt, hands); }
      const key = `${this.rules.s.bridges} ${this.rules.s.laid}`; if (key !== this.bridgeKey) { this.bridgeKey = key; this.refreshFixtures(); }
      this.before = this.boulders.map((b) => (b ? Object.assign(b.v.slice(), { at: b.p.slice() }) : null));
      this.applyWorld();
      // a frozen hand moves nothing; a hand that holds something, or is about to take a loose block, pushes nothing; and none touches a boulder through
      // the physics. An open flat hand is a plate that loose blocks lie on: it lifts them, also from below through the course
      const plateOf = (h) => { const g = this.lastGrips.find((x) => x.id === h.id); return g && !g.kind && g.gesture === 'flat' && !this.rules.isNumb(h.id, this.t) && !this.nearBoulder(h, 0.03) ? M.physics.plate(g) : null; };
      this.world.setHands(hands.map((h) => { const plate = this.course ? plateOf(h) : null; return { id: h.id, spheres: plate || this.closing(h) || this.rules.isNumb(h.id, this.t) || this.holds.has(h.id) || this.stickOf(h.id) !== null || this.flickOf(h.id) !== null || this.nearBoulder(h, 0.03) ? [] : M.physics.handLite(h, 0.012, 0.02), plate }; }), this.t);
      this.world.step(dt);
      if (this.course) { this.ramps.after(dt); this.wear(dt); this.owls.after(dt); this.wards(); this.land(dt); this.dropLoose(); this.goldSteps(dt); this.dewSteps(); this.bridgeSteps(); this.trapSteps(dt, hands); this.checkBoulders(dt); }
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
        } else { this.clearPlay(); this.rules.toSetup('The table is gone: press Tables and pick one'); this.life('tumblekeep: the table is gone'); }
      }
      this.roomKey = null;
    }
    followTable() {
      const tb = this.rules.s.table, key = JSON.stringify([tb, this.rules.s.map, this.rules.s.set.height, this.rules.s.set.features, this.rules.s.trees]);
      if (key !== this.tableKey) {
        this.tableKey = key;
        this.course = K.courseOf(this.rules.s);
        // the scenery is solid too, worked out from the table and the map like the course
        // (its land is worked out in the table's own directions, and takes most of the time: a table that is only moved, turned or raised keeps it, as on the pages: draw.js drawLand)
        const c = this.course, lk = c && JSON.stringify([c.table.hx, c.table.hy, c.map, c.height, c.features, c.drawn]); if (lk !== this.landKey) { this.landKey = lk; this.landOf = c && Ln.landscape(c.table, c.map, c.height, c.features, c.drawn); }
        const land = this.landOf;
        this.scenery = (land ? Ln.solids(land, this.course) : []).concat(this.course ? PO.postSolids(this.course) : []);      // (the big hands' posts on every map)
        this.rules.s.perches = this.course ? Ow.perches(this.course, this.scenery) : [[], []]; this.scenery = this.scenery.concat(this.course ? Ow.perchSolids(this.course, this.rules.s.perches) : []); this.rules._touch();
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
    trayAt(k, kind) { const c = this.course.trays[k], p = c[kind] || c.trap; return [p[0], p[1], p[2] + TRAY.H]; }
    // is this hand about to take a block that lies or flies free: thumb and index finger not far apart, with one near them (a controller: the index finger on the trigger)
    closing(h) {
      const a = (h.points || []).find((p) => p.name === 'thumb'), b = (h.points || []).find((p) => p.name === 'index');
      if (h.ctrl ? !h.pad || !(h.pad.b & M.hands.PAD.trigTouch) : !a || !b || Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) > PICK.GAP) return false;
      const m = M.grab.pinchAt(h);
      return !!m && this.blocks.some((x) => x.body && this.farFrom(x, m) < PICK.CLOSING);
    }
    // how far a point is from a block that has a body (a bridge's stone is hollow: from its nearest part)
    gapTo({ body: { p, q, size, parts } }, at) { return Math.min(...(parts || [{ size, p: [0, 0, 0] }]).map((x) => boxDist(at, { size: x.size, q, p: p.map((v, i) => v + Q.rotate(q, x.p)[i]) }))); }
    // the same from its middle (a bridge's stone is large: from its nearest part, as if that were a small block)
    farFrom(b, at) { return b.body.parts ? 0.02 + this.gapTo(b, at) : len(sub(at, b.body.p)); }
    // the stick's own forward and right: forward points from its shelf into the table
    stickAxes(k) { const a = this.course.table.ang + (k ? Math.PI : 0); return { f: [Math.cos(a), Math.sin(a), 0], r: [Math.sin(a), -Math.cos(a), 0] }; }
    // the lane's forward and right where a boulder is
    laneAxes(k, p) { const d = K.locate(this.course, k, p).dir; return { f: [d[0], d[1], 0], r: [d[1], -d[0], 0] }; }
    nearBoulder(h, reach) { return this.boulders.some((b) => b && !b.belly && (h.points || []).some((p) => len(sub([p.x, p.y, p.z], b.p)) < b.ball + reach)); }

    // ---- mossy hands (`numb` in the code): moss grows over a hand whose palm is held on the other side's rolling boulder for PALM.HOLD. For as long as the setting says it
    // can take nothing, and it drops what it holds. So does it over one that holds a block against that boulder for as long (Marek, 2027-01-01). Fingers brushing it, or a boulder rolling past, do nothing. A controller's front counts as its palm.
    numbCheck(hands, dt) {
      const s = this.rules.s;
      for (const h of hands) {
        const side = s.sides[slotOf(h)], pts = (h.points || []), palm = pts.find((p) => p.name === 'palm') || (h.ctrl ? pts[0] : null), blk = (this.holds.get(h.id) || {}).blk;
        const on = (b) => !!palm && len(sub([palm.x, palm.y, palm.z], b.p)) < b.ball + PALM.REACH + (h.ctrl ? 0 : 0.015), by = (b) => !!blk && blk.kind !== 'button' && this.gapTo(blk, b.p) < b.ball + WEAR.TOUCH;
        const k = side !== undefined ? ALL.find((n) => (n & 1) !== side && this.rolling(n) && (on(this.boulders[n]) || by(this.boulders[n]))) : undefined;
        const t = k === undefined ? 0 : (this.palms.get(h.id) || 0) + dt;
        this.palms.set(h.id, t);
        if (t >= PALM.HOLD && !this.rules.isNumb(h.id, this.t) && this.rules.numb(h.id, this.t, this.session.serverNow ? this.session.serverNow() : this.nowMs)) { this.life(`tumblekeep: ${h.id} is overgrown (its ${on(this.boulders[k]) ? 'palm' : NAME[blk.kind] || blk.kind} on ${SIDE[k & 1]}'s boulder)`); }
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
      this.selector.hands(dt, gripOf, hands);
      // taking hold (the first pinch keeps what it took)
      const free = (id) => !numb(id) && this.stickOf(id) === null && this.flickOf(id) === null && !this.holds.has(id) && !this.selector.has(id);
      // a block with a body, anywhere (on the course, on the table, in flight) and in no other hand: with a pinch or with a fist round it, also a moment after closing
      for (const g of grips) {
        if (g.start) this.shut.set(g.id, this.t); else if (!g.kind) this.shut.delete(g.id);
        if (!g.kind || !g.at || !free(g.id) || this.t - (this.shut.has(g.id) ? this.shut.get(g.id) : -9) > PICK.LATE) continue;
        if ([0, 1].some((j) => (this.sticks[j].hand === null && len(sub(g.at, this.knob(j))) <= STICK.REACH) || (this.flicks[j].hand === null && len(sub(g.at, this.fingertip(j))) <= FLICK.REACH))) continue;
        const held = new Set([...this.holds.values()].map((h) => h.blk)), blk = this.blocks.filter((b) => b.body && !held.has(b)).map((b) => ({ b, d: this.farFrom(b, g.at) })).sort((x, y) => x.d - y.d)[0];
        if (blk && blk.d <= PICK[g.kind]) this.holds.set(g.id, this.grip(g, blk.b, hands));
      }
      for (const g of grips) {
        if (!g.start || g.kind !== 'pinch' || !g.at || numb(g.id) || this.stickOf(g.id) !== null || this.flickOf(g.id) !== null || this.holds.has(g.id) || this.selector.has(g.id)) continue;
        const k = [0, 1].find((j) => this.sticks[j].hand === null && len(sub(g.at, this.knob(j))) <= STICK.REACH);
        if (k !== undefined) { const o = sub(g.at, this.knob(k)); Object.assign(this.sticks[k], { hand: g.id, off: [o[0], o[1], 0] }); continue; }
        const fl = [0, 1].find((j) => this.flicks[j].hand === null && len(sub(g.at, this.fingertip(j))) <= FLICK.REACH);
        if (fl !== undefined) { Object.assign(this.flicks[fl], { hand: g.id, from: this.back(fl, g.at), pull: 0 }); continue; }
        if (s.phase !== 'match') continue;
        if (this.selector.grab(g)) continue;                                       // (the stand with the traps: one is lifted off it there)
        // a tray: paid for at once (the pages pop up the price), and the block is in the hand
        for (const j of [0, 1]) for (const kind of ['fixed', 'loose']) {
          if (len(sub(g.at, this.trayAt(j, kind))) > TRAY.REACH || this.holds.has(g.id)) continue;
          if (!this.rules.pay(j, kind)) { this.rules.say(`${['Orange', 'Blue'][j]} has not got the gold for a ${NAME[kind]} (${Ru.T.COST[kind]})`); continue; }
          this.take(g, hands, kind, j);
        }
        // the button that still lies on its trap
        s.traps.forEach((x, n) => { if (x.at === null && !this.holds.has(g.id) && !this.blocks.some((b) => b.kind === 'button' && b.n === n) && len(sub(g.at, this.course.traps[1 - x.side][x.i].p)) <= TRAY.REACH) this.slide(g, hands, x, n); });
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
        if (h.blk.kind === 'button') { this.slideOn(h, g.at); continue; }
        if (g.kind !== h.kind) Object.assign(h, this.grip(g, h.blk, hands), { v: h.v });        // (a pinch that became a fist, or back: the block stays where it is in the hand)
        const src = hands.find((x) => x.id === id), hq = src && M.physics.handQuat(src), v = sub(g.at, h.prev).map((x) => x / Math.max(dt, 1e-3));
        h.v = h.v.map((x, i) => x + (v[i] - x) * 0.5); h.prev = g.at.slice();
        let q = h.bq0, off = h.off;
        if (hq && h.hq0) { const turn = K.mul(hq, Q.conj(h.hq0)); q = Q.normalize(K.mul(turn, h.bq0)); off = Q.rotate(turn, h.off); }
        h.to = [g.at[0] + off[0], g.at[1] + off[1], g.at[2] + off[2]];
        if (h.blk.kind === 'stone' && len(h.v) < SET.SLOW && this.lay(h.blk, h.to, SET.CLICK)) { this.holds.delete(id); continue; }
        this.world.hold(h.blk.body, { p: h.to, q, v: h.v }, { spring: 30, speed: 8, breakAway: 2 });
      }
      // a controller's thumbstick moves its side's stick while no hand holds it (WebXR: pushed forward is negative y). Of several, the one pushed furthest; let go or gone, the stick is upright
      this.sticks.forEach((st, k) => {
        if (st.hand !== null) return;
        const v = hands.filter((h) => h.ctrl && h.pad && s.sides[slotOf(h)] === k && !numb(h.id)).map((h) => [clamp1(-(h.pad.y || 0)), clamp1(h.pad.x || 0)]).sort((x, y) => Math.hypot(...y) - Math.hypot(...x))[0];
        const on = !!v && Math.hypot(...v) > 0.15; if (on || st.pad) st.tilt = on ? v : [0, 0]; st.pad = on;
      });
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
    // a new thing in hand g. It starts turned the way the hand points. round: its edges must not catch on the ridges between the course's floor pieces
    take(g, hands, kind, side, more) {
      const src = hands.find((x) => x.id === g.id), hq = (src && M.physics.handQuat(src)) || null, f = hq ? Q.rotate(hq, [1, 0, 0]) : [1, 0, 0], q = Ru.roots(kind) ? Q.fromAxisAngle([0, 0, 1], Math.atan2(f[1], f[0])) : [0, 0, 0, 1], size = (Ru.HELD[kind] || Ru.BLOCK[kind]).slice();
      const nb = Object.assign({ id: this.newId(), kind, side, hp: Ru.T.BLOCK_HP, size, fresh: true, free: 0, body: this.world.add(Object.assign(M.physics.makeBox({ size: size.slice(), density: 4000, friction: { s: 0.35, k: 0.3 }, restitution: 0.1, p: g.at.slice(), q }), { round: 0.0015 })) }, more);
      this.blocks.push(nb); this.holds.set(g.id, this.grip(g, nb, hands)); this.life(`tumblekeep: ${SIDE[side]} took a ${kind}`);
    }
    // the button of trap n (x) in hand g: it is never in the hand and nothing the physics knows, it only slides along its road under the hand (traps/base.js slideTo) until it is let go
    slide(g, hands, x, n) {
      const b = { id: this.newId(), kind: 'button', side: x.side, n, at: this.course.traps[1 - x.side][x.i].at, body: { p: this.course.traps[1 - x.side][x.i].p.slice(), q: [0, 0, 0, 1] } }, h = this.grip(g, b, hands);
      this.blocks.push(b); this.holds.set(g.id, h); this.slideOn(h, g.at); this.life(`tumblekeep: ${SIDE[x.side]}'s button is being moved`);
    }
    slideOn({ blk: b, off }, at) {
      const x = this.rules.s.traps[b.n]; if (!x) return; const j = 1 - x.side, X = K.C.TRAP, to = B.slideTo(this.course, j, x, at.map((v, i) => v + off[i]), b.at), s = K.spotOn(this.course, j, to.at, to.off), on = 1 - (this.course.traps[j][x.i].at - to.at) / X.near;
      // (a flat stone on a bent road: it lies on what is highest under its rim)
      const bump = Math.max(0, ...[...Array(8).keys()].map((n) => { const [a, l] = [Math.cos, Math.sin].map((f) => X.button * f((n * Math.PI) / 4)), z = K.locate(this.course, j, [s.p[0] + s.dir[0] * a - s.dir[1] * l, s.p[1] + s.dir[1] * a + s.dir[0] * l, s.p[2]]).z; return z - s.p[2] - s.grade * a - s.lean * l; }));
      b.at = to.at; b.body.p = [s.p[0], s.p[1], s.p[2] + Math.max(bump, 0.008 * Math.min(1, 3 * on))]; b.body.q = s.q;      // (it comes down off its trap)
    }
    // what a hand remembers when it takes a block: where the block sits from the pinch, and the hand's and the block's turns then
    grip(g, blk, hands) {
      const src = hands.find((x) => x.id === g.id); if (blk.kind === 'stone') blk.body.gravity = 1;
      return { blk, kind: g.kind, prev: g.at.slice(), v: [0, 0, 0], off: sub(blk.body.p, g.at), bq0: blk.body.q.slice(), hq0: (src && M.physics.handQuat(src)) || null };
    }
    newId() { const id = this.nextId; this.nextId = this.nextId >= 49000 ? 2 : this.nextId + 1; return id; }
    // where a fixed block of side k at p, turned yaw, would take root (not on the others that stand or lie there; the ones in hands or in the air do not count)
    placing(k, p, yaw, self, kind = 'fixed') {
      const rolls = this.rollers().map((b) => b.p), held = new Set([...this.holds.values()].map((h) => h.blk));
      const blocks = this.blocks.filter((b) => b !== self && !held.has(b) && !(Ru.roots(b.kind) && b.body)).map((b) => ({ p: b.body ? b.body.p : b.p, q: b.body ? b.body.q : b.q, kind: b.kind }));
      const r = Ru.placeBlock(this.course, k, kind, p, yaw, rolls, blocks, this.ruins, this.rules.s.nuggets, this.rules.s.traps, kind === 'trunk' || kind === 'ramp' ? this.scenery.concat(this.rules.s.perches.flat().map((P) => Ow.owlBox(P, 'screecher')), kind === 'ramp' ? this.blocks.filter((b) => b.log).map(Ra.trunkRoom) : []) : this.scenery);
      return r.ok && [0, 1].some((j) => this.rules.gone(j) && this.onBridge(j, r.p, Ru.BLOCK[kind][0] / 2)) ? { ok: false, why: 'bridge' } : r;
    }
    placingOf(b) { return this.placing(b.side, b.body.p, yawOf(b.body.q), b, b.kind); }
    // a fixed block takes root at p, turned yaw (blk: the one that came down there): it straightens up and stands. -> false where none may stand
    plant(k, p, yaw, blk) {
      const kind = blk ? blk.kind : 'fixed', r = this.placing(k, p, yaw, blk, kind);
      if (!r.ok) { this.rules.say(WHY[r.why] || ''); return false; }
      const size = Ru.BLOCK.fixed, up = Q.rotate(r.q, [0, 0, 1]);
      if (!blk) this.blocks.push(blk = { id: this.newId(), kind: 'fixed', side: k, hp: Ru.T.BLOCK_HP, size: size.slice() }); else if (blk.body) { this.world.remove(blk.body); blk.body = null; }
      blk.p = kind === 'fixed' ? r.p.map((v, i) => v + up[i] * (size[2] / 2 + 0.001)) : r.p; blk.q = r.q; blk.size = Ru.BLOCK[kind].slice(); this.refreshFixtures();      // (a moss bed and a trunk: at the road under their middle)
      if (kind === 'trunk') { blk.at = { a: 0, w: 0 }; const l = Tr.logAt(blk, 0); blk.log = M.physics.makeBox({ ...l, friction: { s: 0.35, k: 0.3 } }); blk.log.kinematic = true; this.world.add(blk.log); }
      if (kind === 'ramp') this.ramps.lay(blk, M);
      if (kind === 'fixed' && this.onMill(blk.p)) { blk.rides = M.physics.makeBox({ size: size.slice(), p: blk.p.slice(), q: blk.q.slice() }); blk.rides.kinematic = true; this.world.add(blk.rides); }
      this.rules.say('');
      this.life(`tumblekeep: ${SIDE[k]} placed a ${NAME[kind]}`);
      return true;
    }
    unroot(b) { for (const n of ['body', 'rides', 'log', 'slab']) if (b[n]) { this.world.remove(b[n]); b[n] = null; } }
    drop(b) { this.unroot(b); this.blocks.splice(this.blocks.indexOf(b), 1); }
    // a hand let go of its block (seen: its page still sees the hand). In its tray again it is paid back, if it has never been let go before; a fixed one held still just over
    // where it may stand is put down there; everything else falls, or flies with the hand's speed
    letGo(h, seen) {
      const b = h.blk, back = () => { this.drop(b); this.rules.reward(b.side, Ru.T.COST[b.kind === 'trap' ? B.TRAPS[b.n] : b.kind], 'refund'); };
      this.world.release(b.body); if (b.kind === 'stone' && len(h.v) < LAND.STILL && this.lay(b, h.to)) return;
      if (Ow.OWLS[b.kind]) { if (!this.owls.seat(b)) back(); return; }
      if (b.kind === 'trap') { if (!this.seat(b)) back(); return; }                    // (these never lie about, but go home: a trap to its tray; a button slides, and is back on its trap where it may not lie)
      if (b.kind === 'button') { const to = this.aimAt(b.n, b.body.p); this.drop(b); if (to) this.aim(b.n, to); else this.rules.say('A button goes on the road, up to 30 cm before its trap'); return; }
      if (b.fresh && len(sub(b.body.p, this.trayAt(b.side, b.kind))) <= TRAY.REACH) { back(); return; }
      if (Ru.roots(b.kind)) {
        const r = len(h.v) < LAND.STILL ? this.placingOf(b) : { ok: false };
        if (r.ok && (!seen || b.body.p[2] - r.p[2] < LAND.NEAR) && this.plant(b.side, b.body.p, yawOf(b.body.q), b)) return;
        if (b.kind !== 'fixed' || (b.fresh && !seen)) { back(); return; }                                   // (its hand was only lost from sight; what comes off the stand goes back there, as a trap does)
      }
      b.fresh = false; b.free = 0; b.body.v = h.v.slice(); this.world.wake(b.body);
    }
    // side k's trap is let go: near one of the places that are free on the other side's road it lies there for good, unless a fixed block or its ruins are in the way there or where its boulder comes out
    freePlaces(k, kind) { return Ru.freePlaces(this.course, k, kind, this.rules.s.traps); }
    placeNear(b, kind = B.TRAPS[b.n]) { const all = this.freePlaces(b.side, kind).map((x) => ({ ...x, d: len(sub(b.body.p, x.p)) })).sort((x, y) => x.d - y.d); return all.length && all[0].d < SET.NEAR ? all[0] : null; }
    blocked(spots) { return this.blocks.some((o) => Ru.roots(o.kind) && !o.body && Ru.onTrap(o, spots)) || this.ruins.some((r) => Ru.onTrap({ p: r.p, q: r.q, kind: r.kind || 'fixed' }, spots)); }
    seat(b) {
      const at = this.placeNear(b), k = b.side, what = { kind: B.TRAPS[b.n], button: B.BUTTONS[b.knob] }; if (!at) { this.rules.say(this.placeNear(b, null) ? 'There is no room for that trap here' : 'A trap goes in one of the marked places on the other side\'s road'); return false; }
      if (this.blocked(Ru.trapSpots(this.course, [{ ...what, side: k, i: at.i, at: null }]))) { this.rules.say('A block stands in the way, there or where its boulder comes out'); return false; }
      if (!this.rules.trap(k, at.i, at.p, what.kind, what.button)) return false;
      this.drop(b); this.rules.say('Now take its button off it and set it before the trap'); this.life(`tumblekeep: ${SIDE[k]} set a trap in place ${at.i + 1}`); return true;
    }
    // where the button of trap n goes when it is let go at p: { at, off }, or null
    aimAt(n, p) {
      const x = this.rules.s.traps[n]; if (!x || x.at !== null) return null; const j = 1 - x.side, to = B.buttonAt(this.course, j, x, p, this.rules.s.traps.filter((y) => y.side === x.side && y.at !== null));
      return to && !this.blocked(B.buttonOf(x).spots(this.course, j, { ...x, ...to })) ? to : null;
    }
    aim(n, { at, off }) { const x = this.rules.s.traps[n]; if (this.rules.aim(n, at, off, K.spotOn(this.course, 1 - x.side, at, off).p)) { this.rules.say(''); this.life(`tumblekeep: its button lies ${Math.round((this.course.traps[1 - x.side][x.i].at - at) * 100)} cm before it, ${Math.round(off * 100)} cm off the middle`); } }
    // a fixed block on its own: it takes root where it comes down on a lane, and crumbles where none may stand, or where it comes to rest off the course; then its side has its gold back
    land(dt) {
      const held = new Set([...this.holds.values()].map((h) => h.blk));
      for (const b of this.blocks.filter((x) => Ru.roots(x.kind) && x.body)) {
        if (held.has(b)) { b.free = b.slow = 0; continue; }
        b.free += dt; b.slow = len(b.body.v) < 0.05 ? (b.slow || 0) + dt : 0;
        const down = [0, 1].some((k) => K.locate(this.course, k, b.body.p).d < K.C.LANE_W / 2 + 0.01 && M.physics.corners(b.body).some((c) => { const at = K.locate(this.course, k, c); return at.d < K.C.LANE_W / 2 && Math.abs(c[2] - at.z) < LAND.TOUCH; }))
          || (b.slow >= 0.25 && [0, 1].some((k) => { const at = K.locate(this.course, k, b.body.p), up = b.body.p[2] - at.z; return at.d < K.C.LANE_W / 2 + LAND.WALL && up > 0 && up < LAND.UP; }));
        if (down ? this.plant(b.side, b.body.p, yawOf(b.body.q), b) : b.slow < 0.25 && b.free < 5) continue;
        const why = down ? this.rules.s.say : ''; this.rules.say(`${why || `The ${NAME[b.kind]} missed the course`}: its gold is back`);
        this.rules.burst(b.body.p, b.kind === 'moss' ? 'moss' : 'crumble', b.side); this.drop(b); this.rules.reward(b.side, Ru.T.COST[b.kind], 'refund'); this.life(`tumblekeep: a ${NAME[b.kind]} ${down ? `may not stand where it landed (${why})` : 'missed the course'}`);
      }
    }
    // gold from the sky (rules.js sky): where it may come down; and a boulder of either side that rolls over a nugget has it
    goldSteps(dt) {
      const s = this.rules.s;
      this.rules.sky(this.t, dt, (k) => Ru.goldSpot(this.course, k, this.rules.random, { rolls: this.rollers(), blocks: this.blocks.map((b) => (b.body ? { p: b.body.p, q: b.body.q, kind: b.kind } : b)), ruins: this.ruins, nuggets: s.nuggets, traps: s.traps }));
      for (const m of ALL) if (this.rolling(m)) {
        const k = m & 1; for (const n of s.nuggets.filter((x) => x.down)) if (this.over(m, this.before, n.p, 2 * Math.sqrt(this.boulders[m].ball * Ru.T.SKY.R[n.sum])) && this.rules.take(k, n.n)) this.life(`tumblekeep: ${SIDE[k]} picked up ${n.sum} gold`);
      }
    }
    // did boulder k (a rolling one) pass within r of the point p on a lane in this step (a fast one is past it when the step is over)
    over(k, before, p, r) {
      const b = this.rolling(k), from = before[k] && before[k].at; if (!b || !from) return false;
      const e = sub(b.p, from), f = Math.max(0, Math.min(1, ((p[0] - from[0]) * e[0] + (p[1] - from[1]) * e[1]) / (e[0] * e[0] + e[1] * e[1] || 1))), at = from.map((v, i) => v + e[i] * f);
      return Math.hypot(at[0] - p[0], at[1] - p[1]) < r && Math.abs(at[2] - b.ball - p[2]) < 0.02;
    }
    // ---- map features: the dew pools, and a giant's breath: on its stretch of the lane it pushes boulders and loose blocks across, away from its mouth
    dewSteps() { for (const d of this.course.dew) for (const n of ALL) if (this.over(n, this.before, d.p, Ru.T.DEW.R) && this.rules.drink(n & 1, d.p, n >> 1)) this.life(`tumblekeep: ${SIDE[n & 1]} rolled through the dew`); }
    snoreSteps(dt) {
      const now = this.rules.s.snore, S = now && now.what === 'out' && this.course.snore[now.side]; if (!S) return;
      const held = new Set([...this.holds.values()].map((h) => h.blk)), blow = (b, r, a) => {
        const at = K.locate(this.course, S.lane, b.p), up = b.p[2] - at.z; if (at.at < S.from || at.at > S.to || at.d > K.C.LANE_W / 2 + 0.01 || up < 0 || up > r + 0.03) return;
        b.v[0] -= at.dir[1] * S.left * a * dt; b.v[1] += at.dir[0] * S.left * a * dt; this.world.wake(b);
      };
      for (const n of ALL) { const b = this.rolling(n); if (b) blow(b, b.ball, SNORE.BALL * this.pull(n & 1)); }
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
      // (the wall beside it does not turn: a block that comes to it slides along it, or it would be pushed into it and thrown out again)
      const pz = this.course.plazas[0], n = Q.rotate(Q.fromAxisAngle([0, 0, 1], this.course.table.ang), [0, 1, 0]);
      const off = (o) => { const y = K.fromCommon(this.course, o.p)[1] - pz.v, past = Math.abs(y) + Q.rotate(Q.conj(o.q), n).reduce((s, v, i) => s + (Math.abs(v) * o.size[i]) / 2, 0) - (pz.size[1] - K.C.RAIL_T) / 2; if (past > 0) n.forEach((v, i) => { o.p[i] -= v * Math.sign(y) * past; }); };
      this.turned = (this.turned + a) % (2 * Math.PI);
      for (const r of this.ruins) if (this.onMill(r.p)) go(r);
      for (const b of this.blocks) {
        if (b.rides) { const o = b.rides; go(b); o.p = b.p.slice(); o.q = b.q.slice(); o.v = [-m.spin * (b.p[1] - m.p[1]), m.spin * (b.p[0] - m.p[0]), 0]; o.w = [0, 0, m.spin]; this.world.wake(o); }
        else if (b.body && b.kind !== 'fixed' && !held.has(b) && Math.abs(b.body.v[2]) < 0.1 && this.onMill(b.body.p, 0.1)) { go(b.body); off(b.body); this.world.wake(b.body); }
      }
      for (const n of ALL) {
        const k = n & 1, b = this.rolling(n); if (!b || !this.onMill(b.p, b.ball + 0.01)) continue;
        const x = b.p[0] - m.p[0], y = b.p[1] - m.p[1], r = Math.hypot(x, y) || 1e-6, d = [-y / r, x / r], slow = m.spin * r - (b.v[0] * d[0] + b.v[1] * d[1]); if (slow <= 0) continue;
        const v = Math.min(slow, MILL * this.pull(k) * dt * Math.max(0, 1 - Math.hypot(b.v[0], b.v[1]) / (2 * m.spin * m.r))); b.v[0] += d[0] * v; b.v[1] += d[1] * v; this.world.wake(b);
      }
    }

    // ---- a moss bed takes speed off a boulder for every bit of its way over it, and each pass tears a third of it off (the three of a split one count as one)
    mossSteps() {
      const h = Ru.BLOCK.moss.map((v) => v / 2), W = Ru.T.MOSS;
      for (const m of this.blocks.filter((x) => x.kind === 'moss' && !x.body)) {
        const on = m.on = m.on || new Map(), left = m.hp / Ru.T.BLOCK_HP, local = (p) => Q.rotate(Q.conj(m.q), sub(p, m.p));
        for (const n of ALL) {
          const b = this.boulders[n], from = b && this.rolling(n) && this.before[n]; if (!from) continue;
          const a = local(from.at)[0], c = local(b.p), x = c[0], way = Math.abs(x - a), over = way < 0.15 && Math.abs(c[1]) < h[1] && c[2] > 0 && c[2] < b.ball + 0.012 ? (way < 1e-6 ? +(Math.abs(x) < h[0]) * 1e-6 : Math.max(0, Math.min(h[0], Math.max(a, x)) - Math.max(-h[0], Math.min(a, x)))) : 0;
          if (over > 0) { const f = Math.pow(1 - W.TAKES * left, over / (2 * h[0])); for (let j = 0; j < 3; j++) { b.v[j] *= f; b.w[j] *= f; } this.world.wake(b); on.set(b, this.rules.s.boulders[n & 1].more ? this.rules.s.boulders[n & 1].n : 0); }
        }
        for (const [b, one] of [...on]) {
          if (!this.boulders.includes(b)) { on.delete(b); continue; } if (Math.abs(local(b.p)[0]) < h[0] + 0.002) continue;      // (it broke on the bed; or it is still on it)
          on.delete(b); if (one && m.last === one) continue; m.last = one; m.hp -= Ru.T.BLOCK_HP / W.PASSES; this.rules.burst(m.p, 'moss', m.side); this.life('tumblekeep: a boulder tore a moss bed');
          if (m.hp < 1) { this.drop(m); break; }
        }
      }
    }
    // ---- the swinging trunks (trunk.js): moved by the host only, so nothing holds one up; where it would press a boulder or a loose block against the wall it bounces back
    trunkSteps(dt) {
      const held = new Set([...this.holds.values()].map((h) => h.blk));
      for (const b of this.blocks) {
        if (!b.log) continue;
        const near = ALL.map((n) => this.rolling(n)).filter(Boolean).map((o) => ({ p: o.p, r: o.ball })).concat(this.blocks.filter((o) => o.kind === 'loose' && !held.has(o)).map((o) => ({ p: o.body.p, r: 0.0145 }))).filter((o) => len(sub(o.p, b.p)) < 0.1);
        const a = b.at.a, from = Tr.logAt(b, a); if (this.rules.s.phase === 'match') Tr.swing(b.at, dt, (to) => !near.some((o) => Tr.reaches(b, a, to, o)));
        const to = Tr.logAt(b, b.at.a); Object.assign(b.log, { p: from.p, q: from.q, v: sub(to.p, from.p).map((v) => v / dt), w: Q.rotate(b.q, [(b.at.a - a) / dt, 0, 0]) }); this.world.wake(b.log);
      }
    }

    // ---- loose blocks thrown at what stands on a road, by anybody: each breaks it a step more; the last one takes it away, and its place is free
    thrownSteps(dt) {
      if (this.rules.s.phase !== 'match') return; const held = new Set([...this.holds.values()].map((h) => h.blk)), fast = this.blocks.filter((o) => o.kind === 'loose' && o.body && !held.has(o) && this.t - (o.struck ?? -9) >= THROWN.AGAIN && len(o.body.v) >= THROWN.FAST); if (!fast.length) return;
      const marks = this.blocks.flatMap((b) => (b.slab ? [{ b, hits: Ra.RAMP.HITS, boxes: [b.slab, Ra.fistAt(b)] }] : b.log ? [{ b, hits: Tr.TRUNK.HITS, boxes: [b.log, ...Tr.trunkFrame(b)] }] : []))
        .concat(this.rules.s.traps.flatMap((x) => { const T_ = B.trapOf(x); return T_.hits ? [{ x, hits: T_.hits, boxes: T_.boxes(this.course, 1 - x.side, x) }] : []; }));
      for (const o of fast) {
        const m = marks.find((m) => m.boxes.some((s) => [0, 0.5, 1].some((f) => len(Q.rotate(Q.conj(s.q), o.body.p.map((v, i) => v + o.body.v[i] * dt * f - s.p[i])).map((v, i) => Math.max(0, Math.abs(v) - s.size[i] / 2))) < THROWN.NEAR))); if (!m) continue;
        const on = m.b || m.x, n = this.rules.s.traps.indexOf(m.x), p = m.b ? on.p : this.course.traps[1 - on.side][on.i].p, hp = on.hp - 100 / m.hits, gone = hp < 1; o.struck = this.t; if (m.b) on.hp = hp; else { this.rules.put(n, { hp }); o.body.v = o.body.v.map((v) => -0.3 * v); }      // (shortcut: a trap's frame is no body, so the block is thrown back here; make it one if slow blocks must lie on it too)
        this.rules.burst(p, gone ? 'collapse' : 'crack', on.side); this.life(`tumblekeep: a thrown block ${gone ? 'broke' : 'cracked'} a ${NAME[on.kind]}`); if (!gone) continue;
        marks.splice(marks.indexOf(m), 1); if (m.b) { this.drop(on); this.refreshFixtures(); } else this.untrap(n);
      }
    }
    // trap n is gone, with its button if that is in a hand still; the ones after it move up, wherever their numbers are kept
    untrap(n) {
      const less = (m) => (m > n ? m - 1 : m);
      for (const b of this.blocks.filter((x) => x.kind === 'button')) { if (b.n === n) { for (const [id, h] of this.holds) if (h.blk === b) this.holds.delete(id); this.drop(b); } else b.n = less(b.n); }
      for (const b of this.boulders) if (b) { if (b.eaten) b.eaten = b.eaten.filter((m) => m !== n).map(less); if (b.belly) b.belly.n = less(b.belly.n); }
      this.down.splice(n, 1); this.rules.untrap(n);
    }

    // ---- the traps (traps/): a boulder that sets off a button, whoever's it is, sets off its trap, and so does any fingertip or loose block that comes down on it; what happens then is that kind's own
    // (a trap knows of one boulder a side: while one is split, it and its button are asked again for the second ones and the third ones: `seen`)
    trapSteps(dt, hands) {
      const tips = hands.filter((h) => !this.rules.isNumb(h.id, this.t) && !this.holds.has(h.id)).map((h) => (h.points || []).find((p) => p.name === 'index')).filter(Boolean).map((p) => [p.x, p.y, p.z]);
      const asked = [2, 1, 0].filter((i) => !i || this.boulders[2 * i] || this.boulders[2 * i + 1]).map((i) => [this.seenAs(i), this.before.slice(2 * i, 2 * i + 2)]);
      this.rules.s.traps.forEach((x, n) => {
        if (x.at === null) { this.down[n] = true; return; } const k = 1 - x.side, knob = B.buttonOf(x), was = this.down[n];      // (down: something lies on it; the hand that has just laid it has to go first)
        this.down[n] = knob.touched(this, x, n, k, tips); if (this.down[n] && !was && this.rules.press(n, K.spotOn(this.course, k, x.at, x.off).p, this.t)) this.life(`tumblekeep: a finger or a loose block pressed a button of ${SIDE[x.side]}'s`);
        for (const [ref, before] of asked) for (const j of [0, 1]) if (x.open === null && ref.fresh(j, n) && knob.over(ref, j, before, x, n, k) && this.rules.press(n, K.spotOn(this.course, k, x.at, x.off).p, this.t)) this.life(`tumblekeep: ${SIDE[j]} rolled over a button of ${SIDE[x.side]}'s`);
        for (const [ref, before] of asked) B.trapOf(x).step(ref, x, n, k, { before, dt });
      });
    }
    // this referee, as if the i-th small ones (0: the first) were the two sides' boulders
    seenAs(i) {
      if (!i) return this; const own = { boulders: this.boulders.slice(2 * i, 2 * i + 2), over: (j, _, p, r) => this.over(j + 2 * i, this.before, p, r) };
      for (const f of ['rolling', 'fresh', 'seize', 'free', 'breakBoulder']) own[f] = (j, ...a) => this[f](j + 2 * i, ...a);
      return new Proxy(this, { get: (o, f) => (f in own ? own[f] : typeof o[f] === 'function' ? o[f].bind(o) : o[f]) });
    }
    // for them: does side j's boulder roll, and has trap n not had it yet; the loose blocks that lie or fly where test(p) says
    fresh(j, n) { return !!this.rolling(j) && !(this.boulders[j].eaten || []).includes(n); }
    looseOn(test) { const held = new Set([...this.holds.values()].map((h) => h.blk)); return this.blocks.filter((o) => o.kind === 'loose' && !held.has(o) && test(o.body.p)); }
    // trap n takes side j's boulder out of the physics; from then on its kind moves it (`holds`), until it gives it back
    seize(j, n, more) { const b = this.boulders[j]; this.world.remove(b); b.belly = { n, at: this.t, ...more }; (b.eaten = b.eaten || []).push(n); }
    free(j, b) {
      b.w = [-b.v[1] / b.ball, b.v[0] / b.ball, 0]; b.belly = null; this.still[j] = this.off[j] = 0; this.blast[j] = this.onRoad[j] = false; this.over_[j] = null;
      this.world.add(b); this.world.keepAwake(b, true); this.life(`tumblekeep: ${SIDE[j & 1]}'s boulder is out again`);
    }
    bellySteps(dt) { for (const n of ALL) { const b = this.boulders[n], x = b && b.belly && this.rules.s.traps[b.belly.n]; if (x) B.trapOf(x).holds(this.seenAs(n >> 1), n & 1, b, x, dt); } }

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
      // (the three of a split one crack a bridge once, like the one they were)
      for (const m of ALL) {
        const k = m & 1, b = this.rolling(m); if (!b || !this.course.bridge.length) { this.over_[m] = null; continue; }
        // (over_: the bridge it is coming to, and has it been on it: the long road joins the short one again behind the bridge)
        const at = this.spot(k, b.p), j = at.own ? k : 1 - k, B = this.course.bridge[j], to = this.over_[m]; if (at.side || at.d > K.C.LANE_W / 2) continue;
        if (at.at < B.from) this.over_[m] = { j, on: false }; else if (!to || to.j !== j) continue; else if (at.at < B.to) to.on = true;
        else if (at.at > B.to + b.ball && to.on) { this.over_[m] = null; const one = this.rules.s.boulders[k], id = one.more && `${one.n} ${j}`; if (!this.rules.gone(j) && !(id && this.cracked[k] === id)) { this.cracked[k] = id; this.crackBridge(j); } }
      }
    }
    // a stone let go near its place goes into the road there, however it was turned; not onto a boulder
    lay(b, at = b.body.p, near = SET.NEAR) {
      const h = K.bridgeStone(this.course, b.side, b.n), over = (r) => h.parts.some((x) => boxDist(r.p, { size: x.size, q: h.q, p: Q.rotate(h.q, x.p).map((v, i) => v + h.p[i]) }) < r.ball);
      if (len(sub(at, h.p)) > near || at[2] < h.p[2] - SET.UNDER || len(sub(b.body.p, h.p)) > SET.FAR || this.boulders.some((r) => r && over(r))) return false;
      if (!this.rules.fits(b.side, b.n)) { if (near === SET.NEAR) this.rules.say('The keystone cannot be the first stone'); return false; }
      this.drop(b); this.rules.lay(b.side, b.n, h.p); this.life(`tumblekeep: a stone is back in ${SIDE[b.side]}'s bridge${this.rules.gone(b.side) ? '' : ': it stands again'}`); return true;
    }
    crackBridge(k) {
      const l = this.course.lanes[k], B = this.course.bridge[k], n = this.rules.crack(k, K.along(l.main, l.cumMain, (B.from + B.to) / 2)); this.life(`tumblekeep: ${SIDE[k]}'s bridge ${this.rules.gone(k) ? 'falls' : `cracks (${n})`}`);
      if (!this.rules.gone(k)) return;
      for (const b of this.blocks.filter((x) => !x.body && this.onBridge(k, x.p, 0.01))) { this.rules.burst(b.p, b.kind === 'moss' ? 'moss' : 'crumble', b.side); this.drop(b); }
      this.ruins = this.ruins.filter((r) => !this.onBridge(k, r.p, 0.01)); this.refreshFixtures();
    }

    // ---- the boulders: made on the pad when ready, waiting there for the flick or a push of the stick, pushed by the stick while they roll
    boulderSteps(dt) {
      const s = this.rules.s;
      for (let k = 0; k < 2; k++) {
        if (s.phase !== 'match') { this.clearSide(k); continue; }
        const st = s.boulders[k].state;
        if (st !== 'ready') this.armed[k] = false;
        if (st === 'building') { this.clearSide(k); continue; }
        const pad = K.padAt(this.course, k, BALL.r);
        if (!this.boulders[k]) this.boulders[k] = this.make(k, BALL.r, pad);
        const b = this.boulders[k], stick = this.sticks[k];
        if (st === 'ready') {
          b.p = pad.slice(); b.v = [0, 0, 0]; b.w = [0, 0, 0]; this.world.wake(b);
          const push = Math.hypot(stick.tilt[0], stick.tilt[1]);
          if (push < STICK.REST) this.armed[k] = true;
          if (this.armed[k] && push > STICK.LOOSE && this.flicks[k].hand === null && this.rules.launch(k, this.t)) {
            const d = K.locate(this.course, k, pad), v = 0.05 * this.full(k); b.v = [d.dir[0] * v, d.dir[1] * v, d.grade * v]; this.still[k] = 0; this.off[k] = 0; this.blast[k] = false; this.world.keepAwake(b, true);
            this.life(`tumblekeep: ${SIDE[k]} let the boulder roll with the stick`);
          }
        } else for (const n of [k, k + 2, k + 4]) if (this.rolling(n)) this.roll(n, dt);
      }
    }
    // boulder n rolls: how strongly it is pulled down now, and the stick's push (one stick for all three of a split one)
    roll(n, dt) {
      const k = n & 1, b = this.boulders[n], r = b.ball, stick = this.sticks[k], s = this.rules.s;
      // Pulled this weakly, a boulder that hits a wall would climb over it: while it goes up off the surface it is pulled as hard as anything else
      const at = this.spot(k, b.p), slant = (o) => (this.course.climb.length ? Math.hypot(1, o.grade, o.lean) : 1), up = b.v[2] - at.grade * (b.v[0] * at.dir[0] + b.v[1] * at.dir[1]) - at.lean * (b.v[1] * at.dir[0] - b.v[0] * at.dir[1]);      // (slant: on a slope its middle is so many radii over the road: a blasted one was pressed into the valley's and sprang off it)
      const fast = Math.hypot(b.v[0], b.v[1], b.v[2]) / this.full(k);
      if (this.blast[n] && fast < BLAST.FAST / 2 && b.p[2] - at.z < r + 0.01 && !this.outside(b, at)) this.blast[n] = false;      // (beside the road too it was let go, and floated down on its light pull)
      // until its first hit a blasted boulder follows the road, also over an edge (on the fork's straight road it flew off the plaza and over the gate)
      if (this.bellies.leaps(b, at, at.own ? k : 1 - k, this.full(k))) { this.blast[n] = b.leapt = true; this.onRoad[n] = false; } else if (!this.blast[n]) b.leapt = false;
      const hill = this.bellies.free(b, at, at.own ? k : 1 - k), drop = hill || b.leapt ? null : this.bellies.pull(b, at, at.own ? k : 1 - k, 1 / s.boulders[k].weight);
      if (this.blast[n] && this.onRoad[n] && drop === null && !hill) { const to = this.spot(k, [b.p[0] + b.v[0] * dt, b.p[1] + b.v[1] * dt, b.p[2]]); if (to.d < K.C.LANE_W / 2) b.v[2] = Math.min(b.v[2], (to.z + r * slant(to) - b.p[2]) / dt); }
      // Over a jump one slower than C.JUMP.need (u; on a high course C.JUMP.high: its steep road made the jump too easy), or one that comes back uphill, falls through the gap (on its own light pull it floated over at almost
      // any speed: third headset run); a faster one is pulled down just so that it lands a little behind the gap whatever its speed
      const J = !at.side && this.course.jumps[at.own ? k : 1 - k], along = b.v[0] * at.dir[0] + b.v[1] * at.dir[1], light = 1 / s.boulders[k].weight;
      let pull = up > (at.lean ? 0.02 : 0) && (b.p[2] - at.z) / slant(at) - r > 0.003 ? 1 : light;
      if (J && at.at > J.from && at.at < J.land + 0.03) {
        if (at.at < J.lip) pull = along > 0 ? light : pull;
        else if (along < K.C.JUMP[this.course.height > 1 ? 'high' : 'need'] * this.full(k)) { if (at.at < J.land) pull = 1; }
        else { const t = Math.max(0.02, (J.land + 0.03 - at.at) / along); pull = Math.max(light, Math.min(3, (2 * (b.v[2] * t + b.p[2] - r - J.z)) / (t * t * G))); }
      }
      if (this.course.bridge.length && [0, 1].some((j) => this.hole(j, b.p))) pull = 1;      // (where the bridge was it falls like anything else: on its own light pull a slow one floated over)
      // (off the risen belly it falls like a blasted one: on its own light pull it floated far off the table, headset run 8)
      b.gravity = hill ? (b.untouched ? BLAST.AIR : light) : drop !== null ? drop : this.blast[n] ? BLAST.AIR : pull;
      // the stick pushes in its own directions (away from its player, to their right), not the lane's: on a winding lane those turned (second headset run)
      const f = Ru.stickForce(stick.tilt, stick.heldS).map((v) => v * this.pull(k)), ax = this.stickAxes(k);
      if (f[0] || f[1]) { for (let j = 0; j < 3; j++) b.v[j] += (ax.f[j] * f[0] + ax.r[j] * f[1]) * dt; this.world.wake(b); }
    }
    // A boulder is heavy: a hand does not touch it through the physics (a hand's spheres would stop it dead); the referee pushes it away from
    // the hand by HAND of its pull instead
    handPush(dt, hands) {
      for (const n of ALL) {
        const k = n & 1, b = this.rolling(n);
        if (!b) continue;
        const d = [0, 0, 0];
        for (const h of hands) for (const p of h.points || []) { const e = sub(b.p, [p.x, p.y, p.z]), l = len(e); if (l < b.ball + 0.015 && l > 1e-6) { d[0] += e[0] / l; d[1] += e[1] / l; } }
        const m = Math.hypot(d[0], d[1]);
        if (m > 1e-6) { const a = HAND * this.pull(k) * dt; b.v[0] += (d[0] / m) * a; b.v[1] += (d[1] / m) * a; this.world.wake(b); }
      }
    }
    // a block that stands in a boulder's way, as a box: the trunk where it hangs now; a moss bed and a ramp are none
    solid(x) { return x.body || x.kind === 'moss' || x.slab ? null : x.log ? Tr.logAt(x, x.at.a) : x; }
    // After the step: a boulder's knocks cost it health; the fixed blocks it hits wear by the knock
    wear(dt) {
      let gone = false;
      for (const n of ALL) {
        const k = n & 1, b = this.rolling(n), v0 = this.before[n];
        if (!b || !v0) continue;
        // a wall turns the boulder and does not stop it: what it lost against one, and against nothing else, it gets back in its new direction, rolling
        // (without this a clear track cost it half its speed in the bends: headset run 2026-12-22). Head-on it stops, as it should
        const s0 = Math.hypot(v0[0], v0[1]), s1 = Math.hypot(b.v[0], b.v[1]), at = this.spot(k, b.p), felt = Math.hypot(b.v[0] - v0[0], b.v[1] - v0[1], b.v[2] - v0[2] + G * b.gravity * dt) > 0.002, hill = this.bellies.free(b, at, at.own ? k : 1 - k, felt); b.untouched = !felt;
        if (s1 < 0.95 * s0) this.onRoad[n] = false;
        // the fixed block it touches, or hit somewhere on its way through this step: a fast one has long bounced off again when the step is over (a full
        // flick did nothing to the block before it: headset run 2026-12-22)
        const way = Array.from({ length: 9 }, (_, i) => v0.at.map((p, j) => p + (v0[j] * dt * i) / 8)), touches = (p) => (x) => { const o = this.solid(x); return !!o && boxDist(p, o) <= b.ball + WEAR.TOUCH; }, met = this.blocks.find(touches(b.p))
          || (len(sub(b.v, v0)) > 0.3 * len(v0) ? this.blocks.find((x) => way.some((p) => touches(p)(x))) : undefined);
        // (what the slope took is not the wall's doing: without this a boulder climbed along a wall for nothing, headset run 2026-12-22)
        const climb = (at.grade * (b.v[0] * at.dir[0] + b.v[1] * at.dir[1]) + at.lean * (b.v[1] * at.dir[0] - b.v[0] * at.dir[1])) / (s1 || 1), due = s0 - Math.max(0, (5 / 7) * this.pull(k) * climb * dt);
        if (due - s1 > 1e-4 && s1 > 0.02 && !hill && b.v[0] * v0[0] + b.v[1] * v0[1] > 0.5 * s0 * s1 && (at.s > 1 - 1e-9 || at.d > K.C.LANE_W / 2 - b.ball - 0.004)
          && !met && !this.blocks.some((x) => x.body && len(sub(b.p, x.body.p)) - (x.kind === 'loose' ? 0.018 : x.kind === 'stone' ? 0.05 : 0.027) < b.ball + 0.004) && !this.boulders.some((o) => o && o !== b && len(sub(b.p, o.p)) < b.ball + o.ball + 0.004)) {
          // (far too fast for the course: a hard hit throws it up, and it keeps less)
          const wild = s0 / this.full(k) > BLAST.FAST && s0 - s1 > 0.05 * s0, f = (wild ? s0 - 0.5 * (s0 - s1) : due - 0.05 * (due - s1)) / s1; if (wild) b.v[2] += Math.min(0.5 * s0, BLAST.HOP * (s0 - s1));
          b.v[0] *= f; b.v[1] *= f; b.w = [-b.v[1] / b.ball, b.v[0] / b.ball, 0]; this.world.wake(b);
        }
        // a knock is the level speed lost in the step (a block, a rail head-on, the other boulder); a change of slope or a landing is not one (on the risen belly, so steep, only what it lost of its whole speed too)
        const lost = (all) => Math.hypot(...v0.slice(0, all)) - Math.hypot(...b.v.slice(0, all)), u = this.bellies.soft(at, at.own ? k : 1 - k) ? 0 : Math.max(0, hill ? Math.min(lost(2), lost(3)) : lost(2)) / this.full(k);
        // a hit is how much the speed it came with was changed (stopped, or thrown back), over the first tenth of a second they touch: the physics may take two or
        // three steps for it
        const T_ = this.touch[n], blk = met; let crash = 0;
        if (!blk) { T_.blk = null; T_.v = b.v.slice(0, 2); } else {
          if (T_.blk !== blk) { T_.blk = blk; T_.took = 0; T_.since = this.t; if (Math.hypot(...T_.v) < Math.hypot(v0[0], v0[1])) T_.v = v0.slice(0, 2); if (blk.log) this.shove(b, blk, k, T_.v); }
          const turn = [T_.v[0] - b.v[0], T_.v[1] - b.v[1]], by = Math.hypot(...turn), h = Math.min(Math.hypot(...T_.v), by) / this.full(k), small = this.rules.s.boulders[k].more, [most, K_] = blk.log ? [CRASH.MOST, CRASH.K] : [WEAR.MOST, WEAR.K];
          const wears = Math.min(most, Math.max(0, h - WEAR.MIN) * K_) / (small ? 3 : 1), first = !blk.log && !small && h >= WEAR.BREAK && blk.hp > wears - T_.took, dmg = first ? Infinity : wears;      // (a small one a third, and none at the first hit)
          if (dmg > T_.took) { blk.hp = Math.max(0, blk.hp - (dmg - T_.took)); T_.took = dmg; if (blk.log) crash = h; }
          if (blk.hp <= 0) { gone = true;
            // (how fast it came at the block itself, not along it: the push it got says which way that is)
            const n_ = turn.map((v) => v / (by || 1)), into = T_.v[0] * n_[0] + T_.v[1] * n_[1], back = first && into < WEAR.PLOUGH * this.full(k);
            for (const j of [0, 1]) b.v[j] = back ? T_.v[j] - (1 + WEAR.BACK) * into * n_[j] : T_.v[j] * WEAR.KEEP; if (back) b.w = [-b.v[1] / b.ball, b.v[0] / b.ball, 0]; T_.blk = null; this.world.wake(b); this.ruins.push({ p: blk.p.slice(), q: blk.q.slice(), kind: blk.kind }); this.life(`tumblekeep: ${SIDE[k]} broke a ${NAME[blk.kind]}${first ? ` at the first hit${back ? ' and bounced off' : ''}` : ''}`); }
          else if (h < WEAR.MIN / 2 || this.t - T_.since > 0.1) { T_.v = b.v.slice(0, 2); T_.took = 0; }                 // (rolling free beside it, or resting against it: the next push starts anew)
        }
        if (this.rules.knock(k, Math.min(1, Math.max(u, crash)), n >> 1)) this.breakBoulder(n, 'worn');
      }
      if (gone) { this.blocks = this.blocks.filter((x) => { if (x.body || x.hp > 0) return true; this.unroot(x); return false; }); this.refreshFixtures(); }
    }
    // the trunk throws boulder b, that came at it with v, away from itself across the road, against the wall
    shove(b, blk, k, v) {
      const at = Q.rotate(blk.q, [0, 1, 0]), o = Tr.logAt(blk, blk.at.a), e = sub(b.p, o.p), s = at[0] * e[0] + at[1] * e[1] < 0 ? -1 : 1, across = b.v[0] * at[0] + b.v[1] * at[1], more = s * Math.max(CRASH.SHOVE * this.full(k), s * across) - across;
      const slow = Math.min(1, (CRASH.KEEP * Math.hypot(...v)) / (Math.hypot(b.v[0] - at[0] * across, b.v[1] - at[1] * across) || 1)); for (const j of [0, 1]) b.v[j] = (b.v[j] - at[j] * across) * slow + at[j] * (across + more);
      b.w = [-b.v[1] / b.ball, b.v[0] / b.ball, 0]; if (s * blk.at.w > 0) blk.at.w *= -Tr.TRUNK.BACK; this.world.wake(b);
    }
    // a block that touches a barrier bursts there, in a hand or in flight, and its gold is gone
    wards() {
      const c = this.course, burst = (p, kind, side) => { this.rules.burst(p, kind, side); this.rules.say(kind === 'stone' ? 'No stone passes the barrier: it is back under its bridge' : `A ${NAME[kind]} burst on the barrier before a gate`); this.life(`tumblekeep: a ${NAME[kind] || kind} burst on a barrier`); };
      const home = (b) => { if (b.kind !== 'stone') return false; const h = K.bridgeStone(c, b.side, b.n).p; return Math.hypot(b.body.p[0] - h[0], b.body.p[1] - h[1]) < SET.HOME; };
      for (const b of this.blocks.filter((x) => x.body && x.kind !== 'trap' && x.kind !== 'button' && !Ow.OWLS[x.kind] && K.inWard(c, x.body.p) !== null && !home(x))) {
        for (const [id, h] of this.holds) if (h.blk === b) this.holds.delete(id);
        burst(b.body.p, b.kind, b.side); this.drop(b);
      }
    }
    // loose blocks that fell off the table are gone
    dropLoose() {
      const z = this.course.table.z, out = this.blocks.filter((b) => b.kind === 'loose' && b.body.p[2] < z - 0.05);
      for (const b of out) { this.drop(b); this.life('tumblekeep: a loose block fell off the table'); }
    }
    breakBoulder(n, why) {
      const k = n & 1, b = this.boulders[n];
      this.breaks.push({ k, why, t: this.t, p: b ? b.p.slice() : null });
      this.still[n] = 0; this.lose(n);
      this.rules.broke(k, why, this.t, n >> 1);
      const at = b && this.course && K.locate(this.course, k, b.p), up = at ? Math.round((b.p[2] - at.z) * 100) : 0;
      this.life(`tumblekeep: ${SIDE[k]} boulder broke: ${why}${at ? ` (at ${Math.round(at.s * 100)}% of its ${at.side ? 'side route' : 'lane'}, ${Math.round(at.d * 100)} cm off it, ${up} cm up)` : ''}`);
    }
    // where side k's boulder is on the course: on its own lane, or on the other side's, where it may roll just as well (`own`: false); neither: off its own
    spot(k, p) {
      const near = (at) => at.d <= K.C.LANE_W / 2 + 0.03 && Math.abs(p[2] - BALL.r - at.z) < 0.06, own = K.locate(this.course, k, p);
      if (near(own)) return Object.assign(own, { own: true });
      const their = K.locate(this.course, 1 - k, p); return near(their) ? Object.assign(their, { own: false }) : Object.assign(own, { own: true });
    }
    outside(b, at) { return b.p[2] < at.z || (at.d > K.C.LANE_W / 2 && !K.plazaAt(this.course, b.p)); }
    // off the course: lost at once, but one that flies is seen flying, bouncing and rolling away first (one that jumped off the risen belly until it comes down: it may land on the road again)
    gone(n, dt, speed) { this.off[n] += dt; return this.off[n] > BLAST.LOST || (!this.boulders[n].hill && this.off[n] > (this.blast[n] ? 1 : 0) && speed < 0.8); }
    checkBoulders(dt) {
      const c = this.course;
      for (const n of ALL) {
        const k = n & 1, b = this.rolling(n);
        if (!b) continue;
        const at = this.spot(k, b.p), l = c.lanes[at.own ? k : 1 - k], L = at.side ? l.sideLength : l.length, speed = len(b.v), open = this.rules.fallen(1 - k);
        // what counts at the gate is the speed into it: a boulder that only skims along its front does little (the fork's long route comes down across it)
        const M_ = l.main, e = sub(M_[M_.length - 1], M_[M_.length - 2]), into = Math.max(0, b.v[0] * e[0] + b.v[1] * e[1]) / Math.hypot(e[0], e[1]);
        // past a fallen gate: on the way to the ear it may wait as long as it likes
        if (at.own && open && at.s > 1 - 1e-9) {
          const tr = K.onTrack(c, 1 - k, b.p);
          if (tr.left < b.ball && tr.d < K.C.TRACK.wall) { this.rules.inEar(k); this.breaks.push({ k, why: 'ear', t: this.t, p: b.p.slice() }); this.life(`tumblekeep: ${SIDE[k]} rolled into the ear and wins`); continue; }
          if (tr.d > K.C.LANE_W / 2 + 0.03 || b.p[2] < c.table.z - 0.03) { if (this.gone(n, dt, speed)) this.breakBoulder(n, 'lost'); continue; }
          this.off[n] = 0;
          this.still[n] = 0; this.speed[n] = into; continue;
        }
        if (!at.own && !this.rules.fallen(k) && at.s > 1 - (b.ball + 0.012) / L && at.d < K.C.LANE_W && b.p[2] - at.z < K.C.GATE_H + 0.02) {
          const dmg = this.rules.ownGate(k, Math.max(into, this.speed[n]) / this.full(k), this.t, n >> 1);
          this.breaks.push({ k, why: 'gate', t: this.t, p: b.p.slice() }); this.still[n] = 0; this.lose(n);
          this.life(`tumblekeep: ${SIDE[k]} boulder broke: its own gate (${dmg.toFixed(0)} damage, gate at ${Math.round(this.rules.s.gates[k])})`);
          continue;
        }
        if (at.own && !open && at.s > 1 - (b.ball + 0.012) / L && at.d < K.C.LANE_W && b.p[2] - at.z < K.C.GATE_H + 0.02) {
          const dmg = this.rules.gateHit(k, Math.max(into, this.speed[n]) / this.full(k), this.t, n >> 1);
          if (this.rules.fallen(1 - k)) { this.refreshFixtures(); this.life(`tumblekeep: ${SIDE[1 - k]}'s gate falls (${dmg.toFixed(0)} damage)`); continue; }
          this.breaks.push({ k, why: 'gate', t: this.t, p: b.p.slice() }); this.still[n] = 0; this.lose(n);
          this.life(`tumblekeep: ${SIDE[k]} boulder broke: gate (${dmg.toFixed(0)} damage, gate at ${Math.round(this.rules.s.gates[1 - k])})`);
          continue;
        }
        // fallen through where the bridge was: lost once it is down (through: also when it bounced off the stones and rolled on under the road)
        if (b.p[2] < at.z && [0, 1].some((j) => this.rules.gone(j) && this.onBridge(j, b.p, 0.01))) b.through = true;
        if (b.through) { this.off[n] += dt; if (b.p[2] < c.table.z + b.ball + 0.006 || this.off[n] > 0.8) this.breakBoulder(n, 'lost'); continue; }
        const pz = K.plazaAt(c, b.p);                     // (on a plaza it may roll anywhere: lost only when it drops off the floor)
        // (one that flew off and lies against a wall from outside never gets back, nor does any that lies on the table under a road)
        const out = (this.blast[n] && this.outside(b, at)) || (b.p[2] < c.table.z + b.ball + 0.006 && at.z > c.table.z + 0.03);
        if (pz ? b.p[2] < pz.p[2] - 0.03 : out || (!at.open && at.d > K.C.LANE_W / 2 + 0.03) || at.d > 0.15 || b.p[2] < c.table.z - 0.03) { if (this.gone(n, dt, speed)) this.breakBoulder(n, 'lost'); continue; }
        this.off[n] = 0;
        this.still[n] = speed < Ru.T.STUCK_V && Math.hypot(...this.sticks[k].tilt) < 0.3 ? this.still[n] + dt : 0;
        if (this.still[n] >= Ru.T.STUCK_S) { this.breakBoulder(n, 'stuck'); continue; }
        this.speed[n] = into;
      }
    }

    // ---- what the pages draw (net.js): val is a boulder's or a fixed block's health (0..127), or for a held or flying block 1 when it is a fixed one
    pack() {
      const s = this.rules.s, items = [], hp = (v, max) => Math.max(0, Math.min(127, Math.round((v / max) * 127)));
      this.boulders.forEach((b, n) => { const k = n & 1; if (b) items.push({ i: b.i || k, kind: b.i ? N.KIND.small : N.KIND.boulder, side: k, val: hp(this.rules.part(k, n >> 1).hp, this.rules.most(k)), p: b.p, q: b.q }); });      // (a small one keeps its number `i` when it moves up)
      for (const k of [0, 1]) { const r = this.riding(k); if (r) items.push({ i: 60021 + k, kind: N.KIND.boulder, side: k, val: 127, p: r.p, q: r.q }); }
      if (this.course && this.course.mill) items.push({ i: 60200, kind: N.KIND.mill, side: 0, val: 0, p: this.course.mill.p, q: Q.fromAxisAngle([0, 0, 1], this.turned) });
      items.push(...this.selector.items(), ...this.owls.items(), ...this.bellies.items());
      this.ruins.forEach((r, i) => items.push({ i: 50000 + i, kind: N.KIND.ruin, side: 0, val: r.kind === 'trunk' ? 3 : 1, p: r.p, q: r.q }));
      // a block with a body: as it lies, flies or is held; a fixed one in a hand is red where it may not stand, and an outline on the course shows where it would
      const held = new Set([...this.holds.values()].map((h) => h.blk)); let marks = 0;
      for (const b of this.blocks) {
        if (!b.body) { items.push({ i: b.id, kind: N.KIND[b.kind], side: b.side, val: hp(b.hp, Ru.T.BLOCK_HP), p: b.p, q: b.q }); if (b.log) items.push({ i: N.swingOf(b.id), kind: N.KIND.swing, side: b.side, val: 0, p: [b.at.a, 0, 0], q: [0, 0, 0, 1] }); if (b.slab) items.push({ i: N.swingOf(b.id), kind: N.KIND.punch, side: b.side, val: 0, p: [b.fist.a, 0, 0], q: [0, 0, 0, 1] }); continue; }
        if (b.kind === 'stone') {
          items.push({ i: b.id, kind: N.KIND.stone, side: b.side, val: b.n, p: b.body.p, q: b.body.q });
          if (held.has(b) && this.rules.fits(b.side, b.n)) { const h = K.bridgeStone(this.course, b.side, b.n); items.push({ i: 60100 + marks++, kind: N.KIND.mark, side: b.side, val: 2 + b.n, p: h.p, q: h.q }); }
          continue;
        }
        if (b.kind === 'trap' || b.kind === 'button') {                              // (and where it would go)
          const j = 1 - b.side, to = b.kind === 'button' && this.aimAt(b.n, b.body.p), at = b.kind === 'trap' ? this.placeNear(b) : to && K.spotOn(this.course, j, to.at, to.off);
          items.push({ i: b.id, kind: N.KIND[b.kind], side: b.side, val: (b.n || 0) + 16 * (b.knob || 0), p: b.body.p, q: b.body.q }); if (at) items.push({ i: 60100 + marks++, kind: N.KIND.mark, side: b.side, val: b.kind === 'trap' ? 6 : 7, p: at.p, q: at.q }); continue;
        }
        const j = Ow.OWLS[b.kind] ? this.owls.near(b) : null; if (j !== null) items.push({ i: 60100 + marks++, kind: N.KIND.mark, side: b.side, val: 12, p: this.owls.perch({ side: b.side, i: j }).p, q: [0, 0, 0, 1] });      // (the pedestal an owl would go on)
        const r = Ru.roots(b.kind) && held.has(b) && this.course ? this.placingOf(b) : null;
        items.push({ i: b.id, kind: b.kind === 'loose' ? N.KIND.loose : r && !r.ok && r.why !== 'lane' ? N.KIND.refused : N.KIND.ghost, side: b.side, val: N.FORMS.indexOf(b.kind), p: b.body.p, q: b.body.q });
        if (r && r.ok) { const up = Q.rotate(r.q, [0, 0, 1]); items.push({ i: 60100 + marks++, kind: N.KIND.mark, side: b.side, val: { fixed: 1, moss: 8, trunk: 9, ramp: 10 }[b.kind], p: r.p.map((v, i) => v + up[i] * Ru.BLOCK[b.kind][2] / 2), q: r.q }); }
      }
      s.traps.forEach((x, n) => { for (const by of x.at === null ? [] : [B.trapOf(x), B.buttonOf(x)]) { const o = by.live(this, x, n, 1 - x.side); if (o) items.push({ i: 60210 + n, kind: N.KIND.live, side: x.side, val: n, p: o.p, q: o.q }); } });
      return { sticks: this.sticks.map((st) => st.tilt.slice()), pulls: this.flicks.map((f) => f.pull), drag: this.drag, boulders: s.boulders.map((b) => N.STATE[b.state]), build: [0, 1].map((k) => this.rules.built(k, this.t)), items };
    }
  }

  Object.assign(T, { Referee, STICK, FLICK, TRAY, BALL, SPLIT, flickOf });
})(typeof module !== 'undefined' ? module.exports : (globalThis.TUMBLE = globalThis.TUMBLE || {}));
