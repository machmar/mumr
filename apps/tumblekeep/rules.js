// The rules, with no physics, no THREE and no DOM: the phases, the map, gold, each side's boulder (building up, ready, rolling; its health),
// the gates' health and winning, numb hands, which side a player is on, where a block may go, and how hard the stick pushes. The referee
// (referee.js) runs them on the host.
//   s = { phase: 'setup' | 'match' | 'over', map, table: null | { id, cx, cy, hx, hy, ang, z, virtual }, sides: { [slot]: 0 | 1 },
//         boulders: [{ state: 'building' | 'ready' | 'rolling', since, hp }, x2], gates: [side 0's gate health, side 1's], gold: [g0, g1],
//         hits: [side 0's gate hits, side 1's], winner: null | 0 | 1, numb: { [hand id]: until (s) }, say, rev,
//         next: [the boulder that builds up while side 0's last one still rolls, side 1's], set: { [setting]: its value }, page: 'main' | 'settings' }
//   How hard a crash is, is counted in `u`: 1 is the speed a boulder gets on this course by rolling all the way down it (referee.js full()). So the
//   numbers below hold for every map, table, course height and boulder weight.
(function (T) {
  const need = (n) => (typeof module !== 'undefined' ? require(`./${n}.js`) : T);
  const K = need('course');
  // STICK: the stick's full push, as a share of the boulder's own pull: more than the steepest climb (15%), reached after RAMP[1] seconds from RAMP[0] of it
  const R = { OWN_GATE: 0.3, STUCK_S: 15, STUCK_V: 0.02, STICK: 0.75, RAMP: [0.7, 0.4], // (it answers at once: 0.25 after 3 s felt dead, headset run 2026-12-22)
    GRID: 0.004, GAP: 0.008, TURN: Math.PI / 4, AHEAD: 0.12,
    GOLD_START: 60, GOLD_RATE: 0.4, COST: { fixed: 25, loose: 10 }, REWARD_HIT: 30, REWARD_WEAR: 12,      // (a slow trickle, bumps for what you do: second headset run)
    BOULDER_HP: 100, BOULDER_R: 0.015, IMPACT_MIN: 0.3, IMPACT_K: 20, GATE_HP: 100, GATE_K: 44, GATE_U: [0.3, 0.6, 0.9],     // a whole boulder takes GATE_K x (0.3 for its weight alone, and 0.6 more if it arrives as fast as a clean run on this map, at most 0.9) off a gate that stands three good hits
    NUMB_S: 3, BLOCK_HP: 100 };
  // the blocks' sizes (m): a fixed block lies across the lane at turn 0; a loose one is a cube
  const BLOCK = { fixed: [0.016, 0.05, 0.03], loose: [0.025, 0.025, 0.025] };
  // The game settings: one for the whole table, anyone changes them, they stay for the next match. choices: [value, what the button says], the
  // default first in `def`. setup: only before a match; the others also during one (next, build, weight: from each side's next boulder on)
  const SETTINGS = [
    { id: 'next', label: 'Next boulder', def: 'roll', choices: [['roll', 'after the roll'], ['flick', 'right after the flick']] },
    { id: 'build', label: 'Build-up time', def: 40, choices: [[20, '20 s'], [30, '30 s'], [40, '40 s'], [60, '60 s']] },
    { id: 'weight', label: 'Boulder weight', def: 14, choices: [[7, 'light'], [14, 'heavy'], [22, 'colossal']] },          // (pulled this many times more weakly)
    { id: 'gate', label: 'Gate strength', def: 3, choices: [[2, 'short match'], [3, 'normal'], [5, 'long match']] },       // (good hits it stands)
    { id: 'head', label: 'Head start', def: null, setup: true, choices: [[null, 'none'], [0, 'Orange'], [1, 'Blue']] },     // (that side's gate is half as strong again)
    { id: 'height', label: 'Course height', def: 1, setup: true, choices: [[1, 'normal'], [0.5, 'low'], [1.5, 'high']] },
    { id: 'sounds', label: 'Sounds', def: 1, choices: [[0.4, 'quiet'], [1, 'normal'], [1.8, 'loud']] },
  ];
  const normal = () => Object.fromEntries(SETTINGS.map((x) => [x.id, x.def]));
  const changed = (set) => SETTINGS.filter((x) => set && set[x.id] !== undefined && set[x.id] !== x.def).length;
  const SIDE = ['Orange', 'Blue'];
  // a block turned `turn` from the lane's direction: its half extents along the lane and across it
  function half(kind, turn) { const b = BLOCK[kind], s = Math.abs(Math.sin(turn)), c = Math.abs(Math.cos(turn)); return [(b[0] / 2) * c + (b[1] / 2) * s, (b[0] / 2) * s + (b[1] / 2) * c]; }

  class Rules {
    constructor() { this.s = { phase: 'setup', set: normal(), page: 'main', map: K.MAPS[0].id, table: null, sides: {}, boulders: [], next: [null, null], gates: [R.GATE_HP, R.GATE_HP], gold: [R.GOLD_START, R.GOLD_START], hits: [0, 0], winner: null, numb: {}, events: [], evn: 0, bursts: [], say: '', rev: 0 }; this._boulders(0); }
    _boulder(nowS) { return { state: 'building', since: nowS, hp: R.BOULDER_HP, build: this.s.set.build, weight: this.s.set.weight }; }
    _boulders(nowS) { this.s.boulders = [0, 1].map(() => this._boulder(nowS)); this.s.next = [null, null]; }
    // side k's boulder is used up: the next one, which may have been building already
    _spent(k, nowS) { this.s.boulders[k] = this.s.next[k] || this._boulder(nowS); this.s.next[k] = null; }
    // every payment and gain, numbered, the last few kept (the pages pop up '-25' or '+30' and play a coin sound for each new one)
    event(side, amount, what) { this.s.events.push({ n: ++this.s.evn, side, amount, what }); if (this.s.events.length > 8) this.s.events.shift(); }
    // a block burst on a barrier, at p: the last few, numbered by the same count (the pages show the pieces fly)
    burst(p, kind, side) { this.s.bursts.push({ n: ++this.s.evn, p: p.map((v) => +v.toFixed(3)), kind, side }); if (this.s.bursts.length > 6) this.s.bursts.shift(); return this._touch(); }
    // End: back to Setup with the same table, to change the map or the table
    endMatch() { if (this.s.phase === 'setup') return false; Object.assign(this.s, { phase: 'setup', winner: null, say: '' }); this._boulders(0); return this._touch(); }
    _touch() { this.s.rev++; return true; }
    say(text) { this.s.say = text; return this._touch(); }
    setTable(t) { if (this.s.phase !== 'setup') return false; this.s.table = t ? Object.assign({}, t) : null; return this._touch(); }
    setMap(id) { if (this.s.phase !== 'setup' || !K.MAPS.some((m) => m.id === id)) return false; this.s.map = id; return this._touch(); }
    // a setting on to its next choice, or to value v; all of them back to normal (during a match only those that may change then)
    set(id, v) {
      const x = SETTINGS.find((q) => q.id === id);
      if (!x || (x.setup && this.s.phase !== 'setup')) return false;
      const at = x.choices.findIndex((c) => c[0] === (v === undefined ? this.s.set[id] : v));
      if (v !== undefined && at < 0) return false;
      this.s.set[id] = x.choices[v === undefined ? (at + 1) % x.choices.length : at][0];
      return this._touch();
    }
    setBack() { for (const x of SETTINGS) this.set(x.id, x.def); return this._touch(); }
    showPage(p) { if (p !== 'main' && p !== 'settings') return false; this.s.page = p; return this._touch(); }
    resetBoulders(nowS) { this._boulders(nowS); return this._touch(); }
    toSetup(why) { Object.assign(this.s, { phase: 'setup', table: null, winner: null, say: why || '' }); this._boulders(0); return this._touch(); }
    // slots: the players here; sideOf(slot) -> 0 | 1
    start(slots, sideOf, nowS) {
      if (this.s.phase !== 'setup' || !this.s.table) return false;
      this.s.sides = {}; for (const k of slots) this.s.sides[k] = sideOf(k);
      return this.again(nowS, true);
    }
    again(nowS, force) {
      if (!force && this.s.phase === 'setup') return false;
      Object.assign(this.s, { phase: 'match', page: 'main', gates: [R.GATE_HP, R.GATE_HP], gold: [R.GOLD_START, R.GOLD_START], hits: [0, 0], winner: null, numb: {}, events: [], bursts: [], say: '' });
      this._boulders(nowS);
      return this._touch();
    }
    // the clock: gold comes in, boulders finish building, numb hands wake (the gold is not published on every tick: whole coins only)
    tick(nowS, dt) {
      if (this.s.phase !== 'match') return false;
      let did = false;
      for (const k of [0, 1]) { const before = Math.floor(this.s.gold[k]); this.s.gold[k] += R.GOLD_RATE * (dt || 0); if (Math.floor(this.s.gold[k]) !== before) did = true; }
      for (const b of this.s.boulders) if (b.state === 'building' && nowS - b.since >= b.build) { b.state = 'ready'; b.since = nowS; did = true; }
      for (const id of Object.keys(this.s.numb)) if (this.s.numb[id] <= nowS) { delete this.s.numb[id]; did = true; }
      return did && this._touch();
    }
    // how far side k's boulder has built up; while one rolls: how far the one after it has (0: not begun)
    built(k, nowS) { const r = this.s.boulders[k], b = r.state === 'rolling' ? this.s.next[k] : r; return !b ? 0 : b.state === 'building' ? Math.max(0, Math.min(1, (nowS - b.since) / b.build)) : 1; }
    launch(k, nowS) {
      const b = this.s.boulders[k];
      if (this.s.phase !== 'match' || b.state !== 'ready') return false;
      b.state = 'rolling'; b.since = nowS; if (this.s.set.next === 'flick') this.s.next[k] = this._boulder(nowS); return this._touch();
    }
    // the boulder of side k broke without reaching the gate: 'lost' (off the course), 'stuck', 'worn' (no health left)
    // (always back to building, also after the match: a boulder still rolling at the end must not roll again and again)
    broke(k, why, nowS) { this._spent(k, nowS); return this._touch(); }
    fallen(g) { return this.s.gates[g] <= 0; }
    // the boulder of side k reached the other side's standing gate at speed u: the damage, by its speed and its health; -> the damage. A boulder
    // that does not break the gate is used up; the one that does rolls on, and has won when it reaches the ear (inEar)
    // side k's boulder at u hits gate g
    _gateDamage(k, u, g) { const b = this.s.boulders[k]; return (R.GATE_U[0] + Math.min(R.GATE_U[2], (R.GATE_U[1] * Math.max(0, u)) / K.MAPS.find((m) => m.id === this.s.map).clean)) * (b.hp / R.BOULDER_HP) * R.GATE_K * (3 / this.s.set.gate) / (this.s.set.head === g ? 1.5 : 1); }
    gateHit(k, u, nowS) {
      if (this.s.phase !== 'match') { this._spent(k, nowS); this._touch(); return 0; }
      const g = 1 - k, dmg = this._gateDamage(k, u, g);
      this.s.gates[g] = Math.max(0, this.s.gates[g] - dmg);
      this.s.hits[k]++; this.s.gold[k] += R.REWARD_HIT; this.event(k, R.REWARD_HIT, 'gate');
      if (this.fallen(g)) this.s.say = `${SIDE[g]}'s gate is down: ${SIDE[k]}, roll into the ear!`; else this._spent(k, nowS);
      this._touch();
      return dmg;
    }
    // it rolled down the other side's lane into its own gate: a share of the damage, no gold, and it never takes the last of the gate
    ownGate(k, u, nowS) {
      const dmg = this.s.phase === 'match' ? Math.min(R.OWN_GATE * this._gateDamage(k, u, k), Math.max(0, this.s.gates[k] - 1)) : 0;
      this.s.gates[k] -= dmg; this._spent(k, nowS); this._touch(); return dmg;
    }
    inEar(k) { if (this.s.phase !== 'match') return false; Object.assign(this.s, { phase: 'over', winner: k, say: `${SIDE[k]} wins` }); return this._touch(); }
    // a knock of u to side k's boulder: health lost above IMPACT_MIN; -> true when it has none left
    knock(k, u) {
      const b = this.s.boulders[k];
      if (u <= R.IMPACT_MIN || b.state !== 'rolling') return false;
      b.hp = Math.max(0, b.hp - (u - R.IMPACT_MIN) * R.IMPACT_K); this._touch();
      return b.hp <= 0;
    }
    reward(k, amount, what = 'bonus') { this.s.gold[k] += amount; this.event(k, amount, what); return this._touch(); }
    pay(k, kind) { const c = R.COST[kind]; if (!(c >= 0) || this.s.gold[k] < c) return false; this.s.gold[k] -= c; this.event(k, -c, kind); return this._touch(); }
    numb(handId, nowS) { this.s.numb[handId] = nowS + R.NUMB_S; return this._touch(); }
    isNumb(handId, nowS) { return (this.s.numb[handId] || 0) > nowS; }
    view() { const v = JSON.parse(JSON.stringify(this.s)); v.gold = v.gold.map(Math.floor); v.gates = v.gates.map((g) => Math.round(g)); return v; }
  }

  // which end of the course a point (common frame) is nearer
  function sideOf(course, p) { return K.fromCommon(course, [p[0], p[1], 0])[0] < 0 ? 0 : 1; }

  // are two blocks { p, kind, yaw (or q) } closer than `gap`, seen from above and at about the same height? (their rectangles, on each other's axes)
  const yawOf = (b) => (b.yaw !== undefined ? b.yaw : b.q ? Math.atan2(2 * (b.q[3] * b.q[2] + b.q[0] * b.q[1]), 1 - 2 * (b.q[1] * b.q[1] + b.q[2] * b.q[2])) : 0);
  function near2(a, b, gap) {
    const d = [b.p[0] - a.p[0], b.p[1] - a.p[1]], A = BLOCK[a.kind || 'fixed'], B = BLOCK[b.kind || 'fixed'], ya = yawOf(a), yb = yawOf(b);
    if (Math.abs((b.p[2] || 0) - (a.p[2] || 0)) > 0.05) return false;
    for (const y of [ya, ya + Math.PI / 2, yb, yb + Math.PI / 2]) {
      const u = [Math.cos(y), Math.sin(y)], half1 = (S, w) => (S[0] / 2) * Math.abs(Math.cos(y - w)) + (S[1] / 2) * Math.abs(Math.sin(y - w));
      if (Math.abs(d[0] * u[0] + d[1] * u[1]) >= half1(A, ya) + half1(B, yb) + gap) return false;
    }
    return true;
  }

  // A block of `kind` that side `side` lets go at `at` (common frame), turned `yaw` (common): it goes on the lane coming at that side
  // (lane 1 - side), in its build zone, snapped along the path and across it to GRID and in turns of 45 degrees from the lane's direction,
  // wholly inside the rails, never within AHEAD ahead of that lane's rolling boulder (`rolling`: its position, or null).
  // -> { ok, p (on the surface), q (lying on the slope), turn, why }
  //   rolling: the rolling boulders' positions (or one, or null); blocks: [{ p, kind, q }] already placed; ruins: [{ p, q }] where fixed blocks broke
  function placeBlock(course, side, kind, at, yaw, rolling, blocks = [], ruins = []) {
    if (!BLOCK[kind]) return { ok: false, why: 'kind' };
    const rolls = !rolling ? [] : Array.isArray(rolling[0]) ? rolling : [rolling];
    // either lane (second headset run: a block may go anywhere on the course, not only on the lane coming at you): the nearer one
    // (where one passes over the other: the higher one the hand is not under; and over a gap there is only the lower one)
    const J = course.jumps, mid = K.C.LANE_W / 2, up = (c) => at[2] - c.at.z, beside = (a, b) => a.at.d < mid && b.at.d < mid && Math.abs(a.at.z - b.at.z) > 0.03;
    const cand = [0, 1].map((j) => ({ j, at: K.locate(course, j, at) })).filter(({ j, at: h }) => !J[j] || h.at <= J[j].lip || h.at >= J[j].land).sort((a, b) => (beside(a, b) ? (up(a) < -0.03) - (up(b) < -0.03) || up(a) - up(b) : a.at.d - b.at.d))[0], k = cand.j, here = cand.at;
    // generous: let go up to 40 cm above the course (it drops onto it), a little below it, or up to 4.5 cm beside the lane (it snaps
    // onto it). Second headset run: a block let go a bit too high or too low was simply not placed
    if (here.d > mid + 0.045 || up(cand) > 0.4 || up(cand) < -0.08) return { ok: false, why: 'lane' };
    if (here.s < K.C.BUILD) return { ok: false, why: 'zone' };
    // (on whichever lane it lies: where the two cross, on a plaza, it lies on both)
    for (const rp of rolls) for (const j of [0, 1]) { const h = j === k ? here : K.locate(course, j, at), b = K.locate(course, j, rp); if (h.d < K.C.LANE_W / 2 && b.d < K.C.LANE_W / 2 && b.side === h.side && b.at <= h.at && h.at - b.at <= R.AHEAD) return { ok: false, why: 'ahead' }; }
    const near = R.BOULDER_R + Math.max(...BLOCK[kind]) / 2 + 0.02;
    const laneYaw = Math.atan2(here.dir[1], here.dir[0]), turn = Math.round((yaw - laneYaw) / R.TURN) * R.TURN;
    const l = course.lanes[k], P = here.side ? l.side : l.main, cum = here.side ? l.cumSide : l.cumMain;
    const e = half(kind, turn)[0], j = J[k]; let d = Math.round(here.at / R.GRID) * R.GRID; if (j && d > j.lip - e && d < j.land + e) d = d < (j.lip + j.land) / 2 ? j.lip - e : j.land + e;      // (no part of it over a gap)
    const c = K.along(P, cum, d), there = K.locate(course, k, c);
    const room = here.open ? K.C.LANE_W / 2 : Math.max(0, K.C.LANE_W / 2 - half(kind, turn)[1] - 0.003);
    const off = Math.max(-room, Math.min(room, Math.round(here.sd / R.GRID) * R.GRID)), n = [-there.dir[1], there.dir[0]];
    const p = [there.x + n[0] * off, there.y + n[1] * off, there.z];
    // (no part of it inside the barrier before a gate)
    const u = there.dir; if ([-e, 0, e].some((x) => K.inWard(course, [p[0] + u[0] * x, p[1] + u[1] * x, p[2] + 0.01]) !== null)) return { ok: false, why: 'zone' };
    if (rolls.some((rp) => Math.hypot(p[0] - rp[0], p[1] - rp[1]) < near)) return { ok: false, why: 'boulder' };      // (never on or against a boulder, before or behind it)
    // by their real shapes, as they lie: fixed blocks keep GAP (half their thickness) between them, a loose one must only not be inside; never on ruins
    const here_ = { p, kind, yaw: Math.atan2(there.dir[1], there.dir[0]) + turn };
    if (blocks.some((b) => near2(here_, b, kind === 'fixed' && (b.kind || 'fixed') === 'fixed' ? R.GAP - 0.0005 : 0))) return { ok: false, why: 'overlap' };
    if (kind === 'fixed' && ruins.some((r) => near2(here_, { p: r.p, q: r.q, kind: 'fixed' }, 0))) return { ok: false, why: 'ruins' };
    const Q = (typeof module !== 'undefined' ? require('../../engine/client/index.js') : globalThis.MUMR).physics.quat;
    const q = Q.normalize(K.mul(K.mul(Q.fromAxisAngle([0, 0, 1], Math.atan2(there.dir[1], there.dir[0])), Q.fromAxisAngle([0, 1, 0], Math.atan2(-there.grade, 1))), Q.fromAxisAngle([0, 0, 1], turn)));
    return { ok: true, p, q, turn, s: there.s };
  }

  // The joystick's push: tilt [forward, sideways] in -1..1, held in the same direction for heldS -> [forward, sideways], as a share of the boulder's pull
  function stickForce(tilt, heldS) {
    const m = Math.min(1, Math.hypot(tilt[0], tilt[1]));
    if (m < 1e-6) return [0, 0];
    const ramp = R.RAMP[0] + (1 - R.RAMP[0]) * Math.min(1, Math.max(0, heldS) / R.RAMP[1]), n = Math.hypot(tilt[0], tilt[1]), k = (m * ramp * R.STICK) / n;
    return [tilt[0] * k, tilt[1] * k];
  }

  Object.assign(T, { T: R, SETTINGS, changed, BLOCK, Rules, sideOf, placeBlock, half, stickForce });
})(typeof module !== 'undefined' ? module.exports : (globalThis.TUMBLE = globalThis.TUMBLE || {}));
