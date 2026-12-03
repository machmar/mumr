// Two players: everything that changes in a Sim while it runs, taken out as plain numbers and put back in, so that
// one headset's simulation can carry on from another's. The same for the room's scan. And the way between a
// headset's own floor frame and the common one (align.js), for all of it. No THREE and no DOM.
//
// The core objects (plant, loop, supervisor, teacher, the controllers) are read and written from outside: the files
// in ../core are not changed for this.
//
//   snapshot(sim) -> snap        what moves and what decides: plant, loop, supervisor, teacher, the network's
//                                hidden state, what the loco stands on, the balls. Exact, and safe as JSON.
//   restore(sim, snap)
//   move(frame, snap, toCommon)  the same snapshot in the other frame (frame null: as it is)
//   encode(snap) -> { nums, balls }      for a state packet (wire.js): float32 will do for all of it
//   decode({ nums, balls }) -> snap | null
//   fast(sim, frame) / setFast(sim, f, frame)        the three steps in one, 45 times a second
//   full(sim, frame) / setFull(sim, key, frame)      a snapshot plus what a joining player needs once
//
// Not taken: the hand model's hold (every headset runs it on the same hands and gets there itself; what it does to
// the plant is corrected by the next packet), and the session counters' records (an hour of them: the counters
// travel as their totals, see full()).
(function (N) {
  const AL = () => N.mr.align;
  const PLANT = ['x', 'y', 'th', 'vx', 'vy', 'wz', 'z', 'vz', 'wm', 'thm', 'i', 'F', 'vAB', 'vbus', 'duty', '_floorF', '_contactAlong', '_handAlong', '_handZ'];
  const LOOP = ['dutyQ', 'uQ', 'k'];
  const SUP = ['tick', 'dir', 'runT', 'stallCnt', 'stillT', 'releaseCnt', 'lowBattCnt', 'holdT'];
  const LATCH = ['none', 'timeout', 'stall', 'lowbatt'];
  const TEACH = ['dir', 'pushF', 'pushR', 'blockN', 'liftN', 'idleN', 'duty'];
  const TEACH_T = ['tStart', 'tStop', 'lastHand', 'blockOnset', 'liftOnset', 'pushOnset'];      // times on the plant's clock (or null)
  // every field of a core object that holds state, for the test that nothing was forgotten
  const FIELDS = { plant: PLANT.concat(['t', 'coast']), loop: LOOP, sup: SUP.concat(['asleep', 'latched']), teacher: TEACH.concat(TEACH_T, ['mode']) };
  // the numbers of a state packet, in order (after them: how many hidden values, then the hidden values)
  const FAST = ['tHi', 'tLo'].concat(PLANT.map((k) => 'plant.' + k), ['plant.coast'], LOOP.map((k) => 'loop.' + k), SUP.map((k) => 'sup.' + k), ['sup.asleep', 'sup.latched', 'baseZ', 'acc', 'teacher.mode'],
    TEACH.map((k) => 'teacher.' + k), TEACH_T.map((k) => 'teacher.' + k), ['nH']);
  const BALL = 14;         // x y z  vx vy vz  qx qy qz qw  wx wy  flags (1 asleep, 2 on the ground)  what it lies on
  const TAU = Math.PI * 2;

  // ---- the network's hidden state, whatever the controller is: the typed arrays that hold it, in a fixed order
  function hidden(ctrl) {
    if (!ctrl) return [];
    if (ctrl.net && ctrl.net.h) return [ctrl.net.h];                       // int8
    const s = ctrl.h;
    if (!s) return [];
    if (ArrayBuffer.isView(s)) return [s];                                  // the float GRU
    return [].concat(s.h || [], s.c || [], s.win ? [s.win] : []);           // a loaded network (nets.js)
  }

  function snapshot(sim) {
    const pl = sim.plant, lp = sim.loop, sp = sim.sup, te = sim.teacher;
    const s = { t: pl.t, plant: { coast: !!pl.coast }, loop: {}, sup: { asleep: !!sp.asleep, latched: sp.latched }, teacher: { mode: te.mode }, baseZ: sim.baseZ, acc: sim._acc, ctrl: sim.opts.ctrl, h: [], balls: [] };
    for (const k of PLANT) s.plant[k] = pl[k];
    for (const k of LOOP) s.loop[k] = lp[k];
    for (const k of SUP) s.sup[k] = sp[k];
    for (const k of TEACH) s.teacher[k] = te[k];
    for (const k of TEACH_T) s.teacher[k] = te[k];
    for (const a of hidden(sim.ctrl)) for (let i = 0; i < a.length; i++) s.h.push(a[i]);
    for (const b of sim.things.balls) s.balls.push([b.x, b.y, b.z, b.vx, b.vy, b.vz, b.q[0], b.q[1], b.q[2], b.q[3], b.wx, b.wy, (b.asleep ? 1 : 0) + (b.ground ? 2 : 0), b.sup || 0]);
    return s;
  }
  function restore(sim, s) {
    const pl = sim.plant, lp = sim.loop, sp = sim.sup, te = sim.teacher, T = sim.things;
    pl.t = s.t; pl.coast = !!s.plant.coast;
    for (const k of PLANT) pl[k] = s.plant[k];
    for (const k of LOOP) lp[k] = s.loop[k];
    for (const k of SUP) sp[k] = s.sup[k];
    sp.asleep = !!s.sup.asleep; sp.latched = LATCH.includes(s.sup.latched) ? s.sup.latched : 'none';
    te.mode = s.teacher.mode === 'DRIVE' ? 'DRIVE' : 'IDLE';
    for (const k of TEACH) te[k] = s.teacher[k];
    for (const k of TEACH_T) te[k] = s.teacher[k];
    // (how far it is into its control period: with it, a follower takes its steps in the frames the sender did)
    if (Number.isFinite(s.acc)) sim._acc = Math.max(0, Math.min(0.1, s.acc));
    if (s.baseZ !== sim.baseZ) { sim.hands.rebase(s.baseZ - sim.baseZ); sim.baseZ = s.baseZ; sim._rel = null; }
    // the hidden state only fits the same kind of controller with the same layout (a change of controller is an
    // event of its own: until it has arrived here, ours carries on as it is)
    const arrays = hidden(sim.ctrl), n = arrays.reduce((m, a) => m + a.length, 0);
    if (s.ctrl === sim.opts.ctrl && s.h && s.h.length === n) { let o = 0; for (const a of arrays) for (let i = 0; i < a.length; i++) a[i] = s.h[o++]; }
    // the balls: as many as there are, in the same order
    const want = s.balls || [];
    let changed = false;
    while (T.balls.length > want.length) { T.balls.pop(); changed = true; }
    while (T.balls.length < want.length) { if (!T.add(0, 0, 1)) break; changed = true; }
    if (changed) T._fine.length = 0;
    T.balls.forEach((b, i) => {
      const q = want[i], was = b.asleep;
      b.x = q[0]; b.y = q[1]; b.z = q[2]; b.vx = q[3]; b.vy = q[4]; b.vz = q[5]; b.q = [q[6], q[7], q[8], q[9]]; b.wx = q[10]; b.wy = q[11];
      b.asleep = !!(q[12] & 1); b.ground = !!(q[12] & 2); b.sup = q[13];
      if (changed || (b.asleep && !was)) T._place(b);      // (an awake ball is placed every period anyway)
    });
  }

  // ---- between a headset's own frame and the common one
  const rot = (x, y, a) => { const c = Math.cos(a), s = Math.sin(a); return [c * x - s * y, s * x + c * y]; };
  const point = (f, x, y, to) => (to ? AL().toCommon(f, x, y) : AL().fromCommon(f, x, y));
  const turn = (f, to) => (to ? -f.yaw : f.yaw);
  function move(frame, s, toCommon) {
    if (!frame || !s) return s;
    const a = turn(frame, toCommon), o = Object.assign({}, s, { plant: Object.assign({}, s.plant) });
    [o.plant.x, o.plant.y] = point(frame, s.plant.x, s.plant.y, toCommon);
    [o.plant.vx, o.plant.vy] = rot(s.plant.vx, s.plant.vy, a);
    o.plant.th = s.plant.th + a;
    const qz = Math.sin(a / 2), qw = Math.cos(a / 2);
    o.balls = (s.balls || []).map((b) => {
      const p = point(frame, b[0], b[1], toCommon), v = rot(b[3], b[4], a), w = rot(b[10], b[11], a), q = b.slice();
      q[0] = p[0]; q[1] = p[1]; q[3] = v[0]; q[4] = v[1]; q[10] = w[0]; q[11] = w[1];
      // its turn: the quarter turn of the frame about the vertical, before its own (qz * q)
      q[6] = qw * b[6] - qz * b[7]; q[7] = qw * b[7] + qz * b[6]; q[8] = qw * b[8] + qz * b[9]; q[9] = qw * b[9] - qz * b[8];
      return q;
    });
    return o;
  }

  // ---- as the numbers of a state packet. Float32 holds all of it once the clock is split in two, the motor's
  // angle is taken within one turn, counters that only matter by their remainder are cut down, and the teacher's
  // times are sent as "how long ago".
  const AGE_MAX = 1e6;
  function encode(s) {
    const n = [Math.floor(s.t), s.t - Math.floor(s.t)], p = s.plant;
    for (const k of PLANT) n.push(k === 'thm' ? p.thm % TAU : p[k]);
    n.push(p.coast ? 1 : 0);
    n.push(s.loop.dutyQ, s.loop.uQ, s.loop.k % 1048576);
    for (const k of SUP) n.push(k === 'tick' ? s.sup.tick % 1048576 : s.sup[k]);
    n.push(s.sup.asleep ? 1 : 0, Math.max(0, LATCH.indexOf(s.sup.latched)), s.baseZ, s.acc || 0, s.teacher.mode === 'DRIVE' ? 1 : 0);
    for (const k of TEACH) n.push(s.teacher[k]);
    for (const k of TEACH_T) { const v = s.teacher[k]; n.push(v === null || v === undefined ? -1 : Math.max(0, Math.min(AGE_MAX, s.t - v))); }
    n.push(s.h.length);
    for (const v of s.h) n.push(v);
    return { nums: n, balls: s.balls.map((b) => b.slice()), ctrl: s.ctrl };
  }
  function decode(f) {
    const n = f && f.nums;
    if (!n || n.length < FAST.length || n.length !== FAST.length + n[FAST.length - 1]) return null;
    let o = 0;
    const s = { t: n[o++] + n[o++], plant: {}, loop: {}, sup: {}, teacher: {}, h: [], balls: (f.balls || []).map((b) => Array.from(b)), ctrl: f.ctrl };
    for (const k of PLANT) s.plant[k] = n[o++];
    s.plant.coast = n[o++] > 0.5;
    for (const k of LOOP) s.loop[k] = Math.round(n[o++]);
    for (const k of SUP) s.sup[k] = Math.round(n[o++]);
    s.sup.asleep = n[o++] > 0.5; s.sup.latched = LATCH[Math.round(n[o++])] || 'none'; s.baseZ = n[o++]; s.acc = n[o++]; s.teacher.mode = n[o++] > 0.5 ? 'DRIVE' : 'IDLE';
    for (const k of TEACH) s.teacher[k] = n[o++];
    for (const k of TEACH_T) { const age = n[o++]; s.teacher[k] = age < 0 ? null : age >= AGE_MAX ? -1e9 : s.t - age; }
    for (const k of ['tStop', 'lastHand']) if (s.teacher[k] === null) s.teacher[k] = -1e9;      // (these two are never null in the teacher)
    if (s.teacher.tStart === null) s.teacher.tStart = 0;
    const nh = n[o++];
    for (let i = 0; i < nh; i++) s.h.push(n[o++]);
    return s;
  }
  // The controller is not among the numbers (a float32 cannot say 'loaded'): a packet's is taken to be ours,
  // and restore() then only checks that the hidden state has our layout.
  const fast = (sim, frame) => encode(move(frame, snapshot(sim), true));
  function setFast(sim, f, frame) {
    const s = decode(f);
    if (!s) return false;
    if (s.ctrl === undefined) s.ctrl = sim.opts.ctrl;
    restore(sim, move(frame, s, false));
    return true;
  }

  // ---- once, for a player who joins (and at any time: it is everything). JSON.
  function full(sim, frame) {
    const st = sim.stats, se = sim.loop.sensors, c = st.counts;
    return { v: 1, snap: move(frame, snapshot(sim), true),
      rng: se.rng && se.rng.state ? se.rng.state() : null, sens: [se.offA, se.offB, se.offI],
      hist: sim.hist.slice(-600), kicks: sim.kicks,
      // the session counters as their totals: the records behind them (an hour at 100 a second) stay where they are
      stats: { counts: c, lastStop: st.lastStop, log: st.log.slice(0, 8) },
      walls: { contacts: sim.walls.contacts, slid: sim.walls.slid, stopped: sim.walls.stopped, last: sim.walls.last } };
  }
  function setFull(sim, key, frame) {
    if (!key || key.v !== 1 || !key.snap) return false;
    restore(sim, move(frame, key.snap, false));
    const se = sim.loop.sensors;
    if (key.rng && se.rng && se.rng.setState) se.rng.setState(key.rng);
    if (Array.isArray(key.sens)) { se.offA = key.sens[0]; se.offB = key.sens[1]; se.offI = key.sens[2]; }
    if (Array.isArray(key.hist)) sim.hist = key.hist.slice(-600);
    if (Number.isFinite(key.kicks)) sim.kicks = key.kicks;
    if (key.walls) Object.assign(sim.walls, key.walls);
    sim.last = null; sim._hand = null; sim.onHand = null; sim._script = null; sim._rel = null;
    sim.plant.hand = { mode: 'none' }; sim.hands.reset();
    return true;
  }

  // ---- shapes on the floor: anything with a centre (cx, cy), an angle (ang), an outline (pts), or directions
  // (nx, ny: a wall's way into the room; tx, ty and dx, dy: a doorway's)
  function shape(frame, o, toCommon) {
    if (!frame || !o) return o;
    const a = turn(frame, toCommon), q = Object.assign({}, o);
    if (Number.isFinite(o.cx) && Number.isFinite(o.cy)) { [q.cx, q.cy] = point(frame, o.cx, o.cy, toCommon); q.ang = (o.ang || 0) + a; }
    for (const [kx, ky] of [['nx', 'ny'], ['tx', 'ty'], ['dx', 'dy']]) if (Number.isFinite(o[kx]) && Number.isFinite(o[ky])) [q[kx], q[ky]] = rot(o[kx], o[ky], a);
    if (Array.isArray(o.pts)) q.pts = o.pts.map((p) => point(frame, p[0], p[1], toCommon));
    for (const k of ['x0', 'x1', 'y0', 'y1', '_a', '_c', '_s']) delete q[k];        // (worked out again where it lands)
    return q;
  }
  // The room's scan (room.js: Room.scan / setScan): what the headset found, without the marks.
  function room(rm, frame) {
    const s = rm.scan();
    return { v: 1, fixed: s.fixed.map((o) => shape(frame, o, true)), surfaces: s.surfaces.map((o) => shape(frame, o, true)),
      floors: s.floors.map((f) => f.map((p) => (frame ? point(frame, p[0], p[1], true) : [p[0], p[1]]))), doors: s.doors.map((o) => shape(frame, o, true)), counts: Object.assign({}, s.counts) };
  }
  function setRoom(rm, data, frame) {
    if (!data) { rm.setScan(null); return true; }
    if (data.v !== 1 || !Array.isArray(data.fixed)) return false;
    rm.setScan({ fixed: data.fixed.map((o) => shape(frame, o, false)), surfaces: (data.surfaces || []).map((o) => shape(frame, o, false)),
      floors: (data.floors || []).map((f) => f.map((p) => (frame ? point(frame, p[0], p[1], false) : [p[0], p[1]]))), doors: (data.doors || []).map((o) => shape(frame, o, false)), counts: Object.assign({}, data.counts) });
    return true;
  }

  // ---- hands (sources as hands.js takes them)
  function sources(frame, list, toCommon) {
    if (!frame) return list || [];
    const a = turn(frame, toCommon);
    return (list || []).map((s) => {
      const q = Object.assign({}, s, { points: (s.points || []).map((p) => { const w = point(frame, p.x, p.y, toCommon); return Object.assign({}, p, { x: w[0], y: w[1] }); }) });
      if (Array.isArray(s.joints)) q.joints = s.joints.map((j) => { const w = point(frame, j[0], j[1], toCommon); return [w[0], w[1], j[2]]; });
      if (s.yaw !== undefined) q.yaw = s.yaw + a;
      delete q.plat;                                    // (a flat hand's platform is worked out again from the joints where it lands)
      return q;
    });
  }

  N.mr = N.mr || {};
  N.mr.capture = { FAST, FIELDS, BALL, LATCH, snapshot, restore, move, encode, decode, fast, setFast, full, setFull, shape, room, setRoom,
    sourcesToCommon: (f, l) => sources(f, l, true), sourcesFromCommon: (f, l) => sources(f, l, false),
    shapeToCommon: (f, o) => shape(f, o, true), shapeFromCommon: (f, o) => shape(f, o, false) };
})(typeof module !== 'undefined' ? (module.exports = require('../core/ns.js')) : (globalThis.NUDGY = globalThis.NUDGY || {}));
