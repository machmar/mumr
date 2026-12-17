// The rules, with no physics, no THREE and no DOM: the phases, the map, gold, each side's boulder (building up, ready, rolling; its health),
// the gates' health and winning, numb hands, which side a player is on, where a block may go, and how hard the stick pushes. The referee
// (referee.js) runs them on the host.
//   s = { phase: 'setup' | 'match' | 'over', map, table: null | { id, cx, cy, hx, hy, ang, z, virtual }, sides: { [slot]: 0 | 1 },
//         boulders: [{ state: 'building' | 'ready' | 'rolling', since, hp }, x2], gates: [side 0's gate health, side 1's], gold: [g0, g1],
//         hits: [side 0's gate hits, side 1's], winner: null | 0 | 1, numb: { [hand id]: until (s) }, say, rev }
(function (T) {
  const need = (n) => (typeof module !== 'undefined' ? require(`./${n}.js`) : T);
  const K = need('course');
  const R = { BUILD_S: 20, STUCK_S: 6, STUCK_V: 0.02, G_CAP: 0.18 * 9.81,           // (a heavy boulder: the stick only nudges it)
    RAMP: [0.3, 1.5], GRID: 0.01, TURN: Math.PI / 4, AHEAD: 0.12,
    GOLD_START: 60, GOLD_RATE: 0.4, COST: { fixed: 25, loose: 10 }, REWARD_HIT: 30, REWARD_WEAR: 12,      // (a slow trickle, bumps for what you do: second headset run)
    BOULDER_HP: 100, BOULDER_R: 0.015, IMPACT_MIN: 0.25, IMPACT_K: 50, GATE_HP: 100, GATE_K: 30, NUMB_S: 3, BLOCK_HP: 100 };
  // the blocks' sizes (m): a fixed block lies across the lane at turn 0; a loose one is a cube
  const BLOCK = { fixed: [0.016, 0.05, 0.03], loose: [0.025, 0.025, 0.025] };
  const boulder = (nowS) => ({ state: 'building', since: nowS, hp: R.BOULDER_HP });
  // a block turned `turn` from the lane's direction: its half extents along the lane and across it
  function half(kind, turn) { const b = BLOCK[kind], s = Math.abs(Math.sin(turn)), c = Math.abs(Math.cos(turn)); return [(b[0] / 2) * c + (b[1] / 2) * s, (b[0] / 2) * s + (b[1] / 2) * c]; }

  class Rules {
    constructor() { this.s = { phase: 'setup', map: K.MAPS[0].id, table: null, sides: {}, boulders: [boulder(0), boulder(0)], gates: [R.GATE_HP, R.GATE_HP], gold: [R.GOLD_START, R.GOLD_START], hits: [0, 0], winner: null, numb: {}, events: [], evn: 0, say: '', rev: 0 }; }
    // every payment and gain, numbered, the last few kept (the pages pop up '-25' or '+30' and play a coin sound for each new one)
    event(side, amount, what) { this.s.events.push({ n: ++this.s.evn, side, amount, what }); if (this.s.events.length > 8) this.s.events.shift(); }
    // End: back to Setup with the same table, to change the map or the table
    endMatch() { if (this.s.phase === 'setup') return false; Object.assign(this.s, { phase: 'setup', winner: null, say: '', boulders: [boulder(0), boulder(0)] }); return this._touch(); }
    _touch() { this.s.rev++; return true; }
    say(text) { this.s.say = text; return this._touch(); }
    setTable(t) { if (this.s.phase !== 'setup') return false; this.s.table = t ? Object.assign({}, t) : null; return this._touch(); }
    setMap(id) { if (this.s.phase !== 'setup' || !K.MAPS.some((m) => m.id === id)) return false; this.s.map = id; return this._touch(); }
    resetBoulders(nowS) { this.s.boulders = [boulder(nowS), boulder(nowS)]; return this._touch(); }
    toSetup(why) { Object.assign(this.s, { phase: 'setup', table: null, winner: null, say: why || '', boulders: [boulder(0), boulder(0)] }); return this._touch(); }
    // slots: the players here; sideOf(slot) -> 0 | 1
    start(slots, sideOf, nowS) {
      if (this.s.phase !== 'setup' || !this.s.table) return false;
      this.s.sides = {}; for (const k of slots) this.s.sides[k] = sideOf(k);
      return this.again(nowS, true);
    }
    again(nowS, force) {
      if (!force && this.s.phase === 'setup') return false;
      Object.assign(this.s, { phase: 'match', boulders: [boulder(nowS), boulder(nowS)], gates: [R.GATE_HP, R.GATE_HP], gold: [R.GOLD_START, R.GOLD_START], hits: [0, 0], winner: null, numb: {}, events: [], say: '' });
      return this._touch();
    }
    // the clock: gold comes in, boulders finish building, numb hands wake (the gold is not published on every tick: whole coins only)
    tick(nowS, dt) {
      if (this.s.phase !== 'match') return false;
      let did = false;
      for (const k of [0, 1]) { const before = Math.floor(this.s.gold[k]); this.s.gold[k] += R.GOLD_RATE * (dt || 0); if (Math.floor(this.s.gold[k]) !== before) did = true; }
      for (const b of this.s.boulders) if (b.state === 'building' && nowS - b.since >= R.BUILD_S) { b.state = 'ready'; b.since = nowS; did = true; }
      for (const id of Object.keys(this.s.numb)) if (this.s.numb[id] <= nowS) { delete this.s.numb[id]; did = true; }
      return did && this._touch();
    }
    built(k, nowS) { const b = this.s.boulders[k]; return b.state === 'building' ? Math.max(0, Math.min(1, (nowS - b.since) / R.BUILD_S)) : 1; }
    launch(k, nowS) {
      const b = this.s.boulders[k];
      if (this.s.phase !== 'match' || b.state !== 'ready') return false;
      b.state = 'rolling'; b.since = nowS; return this._touch();
    }
    // the boulder of side k broke without reaching the gate: 'lost' (off the course), 'stuck', 'worn' (no health left)
    // (always back to building, also after the match: a boulder still rolling at the end must not roll again and again)
    broke(k, why, nowS) { this.s.boulders[k] = boulder(nowS); return this._touch(); }
    // the boulder of side k reached the other side's gate at `speed` (m/s): the damage, by its speed and its health; -> the damage
    gateHit(k, speed, nowS) {
      if (this.s.phase !== 'match') { this.s.boulders[k] = boulder(nowS); this._touch(); return 0; }
      const b = this.s.boulders[k], dmg = Math.max(0, speed) * (b.hp / R.BOULDER_HP) * R.GATE_K, g = 1 - k;
      this.s.gates[g] = Math.max(0, this.s.gates[g] - dmg);
      this.s.hits[k]++; this.s.gold[k] += R.REWARD_HIT; this.event(k, R.REWARD_HIT, 'gate');
      this.s.boulders[k] = boulder(nowS);
      if (this.s.gates[g] <= 0) { this.s.phase = 'over'; this.s.winner = k; this.s.say = `${['Orange', 'Blue'][k]} wins`; }
      this._touch();
      return dmg;
    }
    // a knock of dv (m/s) to side k's boulder: health lost above IMPACT_MIN; -> true when it has none left
    knock(k, dv) {
      const b = this.s.boulders[k];
      if (dv <= R.IMPACT_MIN || b.state !== 'rolling') return false;
      b.hp = Math.max(0, b.hp - (dv - R.IMPACT_MIN) * R.IMPACT_K); this._touch();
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

  // A block of `kind` that side `side` lets go at `at` (common frame), turned `yaw` (common): it goes on the lane coming at that side
  // (lane 1 - side), in its build zone, snapped along the path and across it to GRID and in turns of 45 degrees from the lane's direction,
  // wholly inside the rails, never within AHEAD ahead of that lane's rolling boulder (`rolling`: its position, or null).
  // -> { ok, p (on the surface), q (lying on the slope), turn, why }
  //   rolling: the rolling boulders' positions (or one, or null); blocks: [{ p, kind }] already placed; ruins: [{ p }] where fixed blocks broke
  function placeBlock(course, side, kind, at, yaw, rolling, blocks = [], ruins = []) {
    if (!BLOCK[kind]) return { ok: false, why: 'kind' };
    const rolls = !rolling ? [] : Array.isArray(rolling[0]) ? rolling : [rolling];
    // either lane (second headset run: a block may go anywhere on the course, not only on the lane coming at you): the nearer one
    const cand = [0, 1].map((j) => ({ j, at: K.locate(course, j, at) })).sort((a, b) => a.at.d - b.at.d)[0], k = cand.j, here = cand.at;
    // generous: let go up to 40 cm above the course (it drops onto it), a little below it, or up to 4.5 cm beside the lane (it snaps
    // onto it). Second headset run: a block let go a bit too high or too low was simply not placed
    const up = at[2] - here.z;
    if (here.d > K.C.LANE_W / 2 + 0.045 || up > 0.4 || up < -0.08) return { ok: false, why: 'lane' };
    if (here.s < K.C.BUILD[0] || here.s > K.C.BUILD[1]) return { ok: false, why: 'zone' };
    for (const rp of rolls) { const b = K.locate(course, k, rp); if (b.side === here.side && b.at <= here.at && here.at - b.at <= R.AHEAD) return { ok: false, why: 'ahead' }; }
    const near = R.BOULDER_R + Math.max(...BLOCK[kind]) / 2 + 0.02;
    const laneYaw = Math.atan2(here.dir[1], here.dir[0]), turn = Math.round((yaw - laneYaw) / R.TURN) * R.TURN;
    const l = course.lanes[k], P = here.side ? l.side : l.main, cum = here.side ? l.cumSide : l.cumMain;
    const c = K.along(P, cum, Math.round(here.at / R.GRID) * R.GRID), there = K.locate(course, k, c);
    const room = here.open ? K.C.LANE_W / 2 : Math.max(0, K.C.LANE_W / 2 - half(kind, turn)[1] - 0.003);
    const off = Math.max(-room, Math.min(room, Math.round(here.sd / R.GRID) * R.GRID)), n = [-there.dir[1], there.dir[0]];
    const p = [there.x + n[0] * off, there.y + n[1] * off, there.z];
    if (rolls.some((rp) => Math.hypot(p[0] - rp[0], p[1] - rp[1]) < near)) return { ok: false, why: 'boulder' };      // (never on or against a boulder, before or behind it)
    const reach = (kd) => Math.max(...BLOCK[kd]) / 2;
    if (blocks.some((b) => Math.hypot(p[0] - b.p[0], p[1] - b.p[1]) < (reach(kind) + reach(b.kind || 'fixed')) * 0.85)) return { ok: false, why: 'overlap' };
    if (kind === 'fixed' && ruins.some((r) => Math.hypot(p[0] - r.p[0], p[1] - r.p[1]) < reach('fixed') + 0.01)) return { ok: false, why: 'ruins' };
    const Q = (typeof module !== 'undefined' ? require('../../engine/client/index.js') : globalThis.MUMR).physics.quat;
    const q = Q.normalize(K.mul(K.mul(Q.fromAxisAngle([0, 0, 1], Math.atan2(there.dir[1], there.dir[0])), Q.fromAxisAngle([0, 1, 0], Math.atan2(-there.grade, 1))), Q.fromAxisAngle([0, 0, 1], turn)));
    return { ok: true, p, q, turn, s: there.s };
  }

  // The joystick's push: tilt [forward, sideways] in -1..1, held in the same direction for heldS -> [forward, sideways] in m/s^2
  function stickForce(tilt, heldS) {
    const m = Math.min(1, Math.hypot(tilt[0], tilt[1]));
    if (m < 1e-6) return [0, 0];
    const ramp = R.RAMP[0] + (1 - R.RAMP[0]) * Math.min(1, Math.max(0, heldS) / R.RAMP[1]), n = Math.hypot(tilt[0], tilt[1]), k = (m * ramp * R.G_CAP) / n;
    return [tilt[0] * k, tilt[1] * k];
  }

  Object.assign(T, { T: R, BLOCK, Rules, sideOf, placeBlock, half, stickForce });
})(typeof module !== 'undefined' ? module.exports : (globalThis.TUMBLE = globalThis.TUMBLE || {}));
