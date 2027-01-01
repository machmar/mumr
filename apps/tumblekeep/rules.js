// The rules, with no physics, no THREE and no DOM: the phases, the map, gold, each side's boulder (building up, ready, rolling; its health),
// the gates' health and winning, numb hands, which side a player is on, where a block may go, and how hard the stick pushes. The referee
// (referee.js) runs them on the host.
//   s = { phase: 'setup' | 'match' | 'over', map, table: null | { id, cx, cy, hx, hy, ang, z, virtual }, sides: { [slot]: 0 | 1 },
//         boulders: [{ state: 'building' | 'ready' | 'rolling', since, hp }, x2] (one the chisel has split: `more`: [{ hp }] the others of its three, while they roll; it is the first), gates: [side 0's gate health, side 1's], gold: [g0, g1],
//         hits: [side 0's gate hits, side 1's], winner: null | 0 | 1, numb: { [hand id]: { until (s, the host's clock), from (ms, the shared clock), secs } }, say, rev,
//         bridges: [so many boulders have rolled over the crumbling bridge of side 0's short road, side 1's], laid: [which stones of side 0's fallen one lie in the road again (bits), side 1's],
//         traps: [{ side, i, kind, button, at, off, open, ... }] the traps that are set (traps/base.js), pick: [{ trap, button }] which of the TRAPS and BUTTONS each side has chosen,
//         trees: null | [the hollow tree on side 0's lane, side 1's]: a name of log.js TREES each (the double spiral: drawn when the map is picked),
//         perches, owls: the pedestals beside the roads, and the owls that stand on them (owl.js),
//         nuggets: [{ n (its number), lane, p (on the lane, common), sum, at (s: when its glint began), down (it lies there) }],
//         snore: null | { side (whose giant), what: 'in' | 'out' (it breathes), n (which breath) },
//         next: [the boulder that builds up while side 0's last one still rolls, side 1's], set: { [setting]: its value }, page: 'main' | 'settings' }
//   How hard a crash is, is counted in `u`: 1 is the speed a boulder gets on this course by rolling all the way down it (referee.js full()). So the
//   numbers below hold for every map, table, course height and boulder weight.
(function (T) {
  const need = (n) => (typeof module !== 'undefined' ? require(`./${n}.js`) : T);
  const K = need('course'), Be = need('belly'), Tw = need('log'), B = need('traps/base'), Tr = need('trunk'), Ra = need('ramp');
  // STICK: the stick's full push, as a share of the boulder's own pull: more than the steepest climb (15%), reached after RAMP[1] seconds from RAMP[0] of it
  const R = { OWN_GATE: 0.3, STUCK_S: 180, STUCK_V: 0.02, STICK: 0.75, RAMP: [0.7, 0.4], // (it answers at once: 0.25 after 3 s felt dead, headset run 2026-12-22)
    GRID: 0.004, GAP: 0.008, OUT: 0.036, TURN: Math.PI / 4, AHEAD: 0.12,
    COST: { fixed: 25, loose: 10, moss: 15, trunk: 80, mouth: 75, road: 150, chisel: 150, sleeper: 60, screecher: 60, ramp: 30 },
    // MOSS: a bed with nothing torn off takes that share of a boulder's speed; so many passes tear it away, and what is left brakes that much less. BEND: how straight the road has to be for it, and for the trunk (cosine)
    MOSS: { TAKES: 0.55, PASSES: 3 }, BEND: 0.95,
    // gold from the sky: FALL s of glinting before it lies there, at most MOST on a lane, OFF m beside the lane's middle (a boulder in the middle just misses it); its sums, and
    // their chances for a lane whose side is level, far behind and far ahead: a gate with FAR less left than the other's, in between they slide
    SKY: { FALL: 2, MOST: 4, OFF: 0.026, R: { 10: 0.0045, 20: 0.006, 40: 0.0078 }, SUMS: [10, 20, 40], LEVEL: [0.5, 0.35, 0.15], BEHIND: [0.2, 0.35, 0.45], AHEAD: [0.7, 0.25, 0.05], FAR: 50 },
    BOULDER_HP: 100, BOULDER_R: 0.015, IMPACT_MIN: 0.3, IMPACT_K: 60, GATE_HP: 100, GATE_D: [13.2, 39.6, 70], GATE_FAST: 3,     // what a whole boulder takes off a gate that stands three good hits: for its weight alone; arriving as fast as a clean run on this map; and GATE_FAST u or faster, as a flick of 50 to 60 cm that meets nothing. In between by its speed
    // DEW: the health a pool gives back, how near its middle a boulder's must pass, and how far from it a fixed block stays. SNORE: the giants breathe in turn: EVERY s one of them, IN s in, then OUT s out. BRIDGE: so many boulders roll over a crumbling bridge
    DEW: { HEAL: 20, R: 0.018, FREE: 0.02 }, SNORE: { EVERY: 5, IN: 1.6, OUT: 1.8 }, BRIDGE: 3, MENDED: 1,
    BLOCK_HP: 100 };
  // the blocks' sizes (m): a fixed block lies across the lane at turn 0; a loose one is a cube
  const BLOCK = { fixed: [0.016, 0.05, 0.03], loose: [0.025, 0.025, 0.025], stone: [0.06, 0.09, 0.035], trap: [0.04, 0.04, 0.01], button: [0.048, 0.048, 0.008], moss: [0.08, K.C.LANE_W, 0.006], trunk: [Tr.TRUNK.LEN + 0.01, 2 * Tr.TRUNK.WIDE, Tr.TRUNK.HIGH], sleeper: [0.041, 0.043, 0.049], screecher: [0.045, 0.058, 0.067], ramp: [2 * Math.abs(Ra.RAMP.FOOT), Ra.RAMP.WIDE, 0.024] };      // (stone: about one of a fallen bridge's)
  // what a side sets on the road for good: each takes root where it is let go. In a hand the moss bed is rolled up and the trunk small: HELD; those three (wide) lie across the whole road
  const ROOTS = ['fixed', 'moss', 'trunk', 'ramp'], HELD = { moss: [0.0144, 0.033, 0.0144], trunk: [0.021, 0.033, 0.021], sleeper: [0.021, 0.022, 0.025], screecher: [0.018, 0.023, 0.027], ramp: [0.031, 0.0236, 0.0075] }, roots = (kind) => ROOTS.includes(kind), wide = (kind) => kind === 'moss' || kind === 'trunk' || kind === 'ramp';
  // The game settings: one for the whole table, anyone changes them, they stay for the next match. choices: [value, what the button says], the
  // default first in `def`. setup: only before a match; the others also during one (next, build, weight: from each side's next boulder on)
  const SETTINGS = [
    { id: 'next', label: 'Next boulder', def: 'roll', choices: [['roll', 'after the roll'], ['flick', 'right after the flick']] },
    { id: 'build', label: 'Build-up time', def: 40, choices: [[20, '20 s'], [30, '30 s'], [40, '40 s'], [60, '60 s']] },
    { id: 'weight', label: 'Boulder weight', def: 14, choices: [[7, 'light'], [14, 'heavy'], [22, 'colossal']] },          // (pulled this many times more weakly)
    { id: 'gate', label: 'Gate strength', def: 3, choices: [[2, 'short match'], [3, 'normal'], [5, 'long match']] },       // (good hits it stands)
    { id: 'head', label: 'Head start', def: null, setup: true, choices: [[null, 'none'], [0, 'Orange'], [1, 'Blue']] },     // (that side's gate is half as strong again)
    { id: 'height', label: 'Course height', def: 1, setup: true, choices: [[1, 'normal'], [0.5, 'low'], [1.5, 'high']] },
    { id: 'gold', label: 'Starting gold', def: 60, setup: true, choices: [[30, '30'], [60, '60'], [120, '120']] },
    { id: 'trickle', label: 'Slow trickle', def: 0.4, choices: [[0, 'off'], [0.4, 'normal'], [0.8, 'double']] },          // (gold a second)
    { id: 'meteor', label: 'Meteorites', def: 2.5, choices: [[0, 'off'], [1, 'few'], [2.5, 'normal'], [6, 'gold rain']] },  // (a minute, for the whole table)
    { id: 'help', label: 'Help if behind', def: 1, choices: [[0, 'off'], [1, 'on']] },
    { id: 'moss', label: 'Mossy hand', def: 10, choices: [[0, 'off'], [5, '5 s'], [10, '10 s']] },
    { id: 'shooters', label: 'Shooters', def: 1, choices: [[1, 'on'], [0, 'off']] },      // (off: no owl to buy, no pedestal takes one; those standing stay)
    { id: 'belly', label: 'Belly stays up', def: 15, choices: [[15, '15 s'], [20, '20 s'], [30, '30 s'], [5, '5 s'], [10, '10 s']] },      // (the switchbacks: after a crooked landing)
    { id: 'features', label: 'Map features', def: 1, setup: true, choices: [[1, 'on'], [0, 'off']] },
    { id: 'sounds', label: 'Sounds', def: 1, choices: [[0.4, 'quiet'], [1, 'normal'], [1.8, 'loud']] },
  ];
  const normal = () => Object.fromEntries(SETTINGS.map((x) => [x.id, x.def]));
  const changed = (set) => SETTINGS.filter((x) => set && set[x.id] !== undefined && set[x.id] !== x.def).length;
  const SIDE = ['Orange', 'Blue'];
  // a block turned `turn` from the lane's direction: its half extents along the lane and across it
  function half(kind, turn) { const b = BLOCK[kind], s = Math.abs(Math.sin(turn)), c = Math.abs(Math.cos(turn)); return [(b[0] / 2) * c + (b[1] / 2) * s, (b[0] / 2) * s + (b[1] / 2) * c]; }

  class Rules {
    // opts: { random (() -> 0..1, for the gold; only the host runs the rules, everybody sees what came of it) }
    constructor(opts = {}) { this.random = opts.random || Math.random; this.made = 0; this.s = { phase: 'setup', perches: [[], []], owls: [], set: normal(), page: 'main', map: K.MAPS[0].id, trees: null, table: null, seat: null, sides: {}, boulders: [], next: [null, null], gates: [R.GATE_HP, R.GATE_HP], gold: [0, 0], hits: [0, 0], winner: null, numb: {}, nuggets: [], bridges: [0, 0], laid: [0, 0], traps: [], pick: [{ trap: 0, button: 0 }, { trap: 0, button: 0 }], snore: null, events: [], evn: 0, bursts: [], say: '', rev: 0 }; this.s.gold = [this.s.set.gold, this.s.set.gold]; this._sky(); this._boulders(0); }
    // the gold's clock: how far it is from the last fall to the next (`need`, 1 on average), and whose lane is next: both once, in either order
    _sky() { this.fall = { far: 0, need: 0.5 + this.random(), turns: [] }; }
    _boulder(nowS) { return { n: ++this.made, state: 'building', since: nowS, hp: R.BOULDER_HP, build: this.s.set.build, weight: this.s.set.weight }; }
    _boulders(nowS) { this.s.boulders = [0, 1].map(() => this._boulder(nowS)); this.s.next = [null, null]; }
    // side k's boulder is used up: the next one, which may have been building already
    // (of one that is split only its part i: 0 the first, 1 and 2 the others; the next of them takes its place)
    _spent(k, nowS, i = 0) { const b = this.s.boulders[k]; if (b.more && b.more.length) { const [x] = b.more.splice(Math.max(0, i - 1), 1); if (!i) { b.hp = x.hp; b.dew = x.dew; } return; } this.s.boulders[k] = this.s.next[k] || this._boulder(nowS); this.s.next[k] = null; }
    // the chisel: side k's rolling boulder is three small ones from now on, each with a third of its health
    split(k) { const b = this.s.boulders[k]; if (this.s.phase !== 'match' || b.state !== 'rolling' || b.more) return false; b.hp /= 3; b.more = [1, 2].map(() => ({ hp: b.hp, dew: b.dew })); return this._touch(); }
    part(k, i) { const b = this.s.boulders[k]; return i ? b.more[i - 1] : b; }
    most(k) { return R.BOULDER_HP / (this.s.boulders[k].more ? 3 : 1); }
    // every payment and gain, numbered, the last few kept (the pages pop up '-25' or '+30' and play a coin sound for each new one)
    // (p: where, for gold a boulder picked up)
    event(side, amount, what, p) { this.s.events.push(Object.assign({ n: ++this.s.evn, side, amount, what }, p ? { p } : {})); if (this.s.events.length > 8) this.s.events.shift(); }
    // a block burst on a barrier, at p: the last few, numbered by the same count (the pages show the pieces fly)
    burst(p, kind, side) { this.s.bursts.push({ n: ++this.s.evn, p: p.map((v) => +v.toFixed(3)), kind, side }); if (this.s.bursts.length > 6) this.s.bursts.shift(); return this._touch(); }
    // End: back to Setup with the same table, to change the map or the table
    endMatch() { if (this.s.phase === 'setup') return false; Object.assign(this.s, { phase: 'setup', winner: null, nuggets: [], snore: null, numb: {}, say: '' }); this._boulders(0); return this._touch(); }
    _touch() { this.s.rev++; return true; }
    say(text) { this.s.say = text; return this._touch(); }
    // seat: the table the general board stands beside while the Tables page is open (logic.js mainPose). `still`: it stays where it is, so that its stones do not move away from under a finger
    setTable(t, still = false) { if (this.s.phase !== 'setup') return false; this.s.table = t ? Object.assign({}, t) : null; if (!still) this.s.seat = this.s.table; this.s.say = ''; return this._touch(); }
    // (the double spiral's hollow trees, log.js: each side gets one of the three, drawn anew every time the map is picked)
    setMap(id) { const map = K.MAPS.find((m) => m.id === id), all = Object.keys(Tw.TREES); if (this.s.phase !== 'setup' || !map) return false; this.s.map = id; this.s.trees = map.trees ? [0, 1].map(() => all[Math.floor(this.random() * all.length)]) : null; return this._touch(); }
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
    // the general board's page, one for everybody: 'main', 'settings', or 'tables' (only in Setup, and the only one on which tables can be changed: referee.js)
    showPage(p) { if (p !== 'main' && p !== 'settings' && !(p === 'tables' && this.s.phase === 'setup')) return false; if (p === 'tables') Object.assign(this.s, { seat: this.s.table, say: '' }); this.s.page = p; return this._touch(); }
    resetBoulders(nowS) { this._boulders(nowS); return this._touch(); }
    toSetup(why) { Object.assign(this.s, { phase: 'setup', table: null, winner: null, nuggets: [], snore: null, numb: {}, say: why || '' }); this._boulders(0); return this._touch(); }
    // slots: the players here; sideOf(slot) -> 0 | 1
    start(slots, sideOf, nowS) {
      if (this.s.phase !== 'setup' || !this.s.table) return false;
      this.s.sides = {}; for (const k of slots) this.s.sides[k] = sideOf(k);
      return this.again(nowS, true);
    }
    again(nowS, force) {
      if (!force && this.s.phase === 'setup') return false;
      Object.assign(this.s, { phase: 'match', page: 'main', gates: [R.GATE_HP, R.GATE_HP], gold: [this.s.set.gold, this.s.set.gold], hits: [0, 0], winner: null, numb: {}, nuggets: [], bridges: [0, 0], laid: [0, 0], traps: [], owls: [], pick: [{ trap: 0, button: 0 }, { trap: 0, button: 0 }], events: [], bursts: [], say: '' });
      this.began = nowS; this._sky(); this._boulders(nowS);
      return this._touch();
    }
    // the clock: gold comes in, boulders finish building, numb hands wake (the gold is not published on every tick: whole coins only)
    tick(nowS, dt) {
      let did = this.breathe(nowS);
      if (this.s.phase !== 'match') return did;
      for (const k of [0, 1]) { const before = Math.floor(this.s.gold[k]); this.s.gold[k] += this.s.set.trickle * (dt || 0); if (Math.floor(this.s.gold[k]) !== before) did = true; }
      for (const b of this.s.boulders) if (b.state === 'building' && nowS - b.since >= b.build) { b.state = 'ready'; b.since = nowS; did = true; }
      for (const id of Object.keys(this.s.numb)) if (this.s.numb[id].until <= nowS) { delete this.s.numb[id]; did = true; }
      return did && this._touch();
    }
    // on a map whose giants snore: which one breathes now
    breathe(nowS) {
      const S = R.SNORE, s = this.s, on = s.phase === 'match' && s.set.features && K.MAPS.find((m) => m.id === s.map).snore, t = nowS - this.began, n = Math.floor(t / S.EVERY), u = t - n * S.EVERY - (S.EVERY - S.IN - S.OUT);
      const x = !on || u < 0 ? null : { side: n % 2, what: u < S.IN ? 'in' : 'out', n }, was = s.snore;
      if (x ? was && was.n === x.n && was.what === x.what : !was) return false;
      s.snore = x; return this._touch();
    }
    // side k's boulder rolls through a dew pool at p: once per boulder, and one that is whole leaves it
    // a boulder has rolled over the crumbling bridge of side k's short road (p: its middle) -> how many have; gone: it has fallen down (stone n of it, or any)
    // lay: a stone is back in the road. With all of them the bridge stands again, as if MENDED boulders had rolled over it
    crack(k, p) { const n = ++this.s.bridges[k]; this.s.laid[k] = 0; this.burst(p, n < R.BRIDGE ? 'crack' : 'collapse', k); return n; }
    gone(k, n) { return this.s.bridges[k] >= R.BRIDGE && !(n !== undefined && (this.s.laid[k] >> n) & 1); }
    fits(k, n) { return this.gone(k, n) && (n !== K.KEY || this.s.laid[k] > 0); }      // (the keystone cannot be the first)
    lay(k, n, p) { if (!this.fits(k, n)) return false; this.s.laid[k] |= 1 << n; if (this.s.laid[k] === (1 << K.BREAK.length) - 1) { this.s.bridges[k] = R.MENDED; this.s.laid[k] = 0; } return this.burst(p, 'laid', k); }
    // side k sets a trap in place i of the other side's road, for the rest of the match (p: where); trap n gets its button; a boulder sets it off. put: its kind changes it (fields; p, burst: what is seen and heard of that)
    trap(k, i, p, kind, button) { if (this.s.phase !== 'match' || this.s.traps.some((x) => x.side === k && x.i === i)) return false; this.s.traps.push(B.newTrap(k, i, kind, button)); return this.burst(p, 'laid', k); }
    aim(n, at, off, p) { const x = this.s.traps[n]; if (!x || x.at !== null) return false; Object.assign(x, { at, off }); return this.burst(p, 'laid', x.side); }
    press(n, p, nowS) { const x = this.s.traps[n]; return this.s.phase === 'match' && !!x && x.at !== null && x.open === null && this.put(n, { open: nowS }, p, 'press'); }
    untrap(n) { this.s.traps.splice(n, 1); return this._touch(); }
    put(n, fields, p, burst) { const x = this.s.traps[n]; Object.assign(x, fields); return burst ? this.burst(p, burst, x.side) : this._touch(); }
    // side k chooses what lies ready for it: the number of a trap, of a button
    choose(k, trap, button = this.s.pick[k].button) { const x = this.s.pick[k]; if (!ROW[trap] || !B.BUTTONS[button] || (x.trap === trap && x.button === button)) return false; this.s.pick[k] = { trap, button }; return this._touch(); }
    drink(k, p, i = 0) { const b = this.part(k, i), most = this.most(k); if (b.dew || this.s.boulders[k].state !== 'rolling' || b.hp >= most) return false; b.dew = true; b.hp = Math.min(most, b.hp + (R.DEW.HEAL * most) / R.BOULDER_HP); return this.burst(p, 'dew', k); }
    // gold from the sky: the next one glints on a lane when its time has come and spotFor(lane) finds a place there (or waits for one), and lies there FALL s later
    sky(nowS, dt, spotFor) {
      const s = this.s, f = this.fall; let did = false;
      if (s.phase !== 'match') return false;
      for (const n of s.nuggets) if (!n.down && nowS - n.at >= R.SKY.FALL) did = n.down = true;
      f.far += (dt * s.set.meteor) / 60;
      if (s.set.meteor && f.far >= f.need) {
        if (!f.turns.length) f.turns = this.random() < 0.5 ? [0, 1] : [1, 0];
        const lane = f.turns[0], full = s.nuggets.filter((n) => n.lane === lane).length >= R.SKY.MOST, p = full ? null : spotFor(lane);      // (a full lane's turn is lost: its gold was not fetched)
        if (p) { s.nuggets.push({ n: ++s.evn, lane, p, sum: this.sum(lane), at: nowS, down: false }); did = true; }
        if (p || full) { f.turns.shift(); f.far = 0; f.need = 0.5 + this.random(); } else f.far = f.need - s.set.meteor / 60;      // (no spot free: it looks again in a second)
      }
      return did && this._touch();
    }
    // how much gold falls on the lane side k rolls on: whoever is behind is luckier
    sum(k) {
      const S = R.SKY, b = this.s.set.help ? Math.max(-1, Math.min(1, (this.s.gates[1 - k] - this.s.gates[k]) / S.FAR)) : 0, to = b < 0 ? S.AHEAD : S.BEHIND;
      let r = this.random(); for (let i = 0; i < 3; i++) { r -= S.LEVEL[i] + (to[i] - S.LEVEL[i]) * Math.abs(b); if (r < 0) return S.SUMS[i]; }
      return S.SUMS[0];
    }
    // side k's boulder rolled over nugget n
    take(k, n) { const i = this.s.nuggets.findIndex((x) => x.n === n && x.down); if (i < 0) return false; const [g] = this.s.nuggets.splice(i, 1); return this.reward(k, g.sum, 'gold', g.p); }
    // how far side k's boulder has built up; while one rolls: how far the one after it has (0: not begun)
    built(k, nowS) { const r = this.s.boulders[k], b = r.state === 'rolling' ? this.s.next[k] : r; return !b ? 0 : b.state === 'building' ? Math.max(0, Math.min(1, (nowS - b.since) / b.build)) : 1; }
    launch(k, nowS) {
      const b = this.s.boulders[k];
      if (this.s.phase !== 'match' || b.state !== 'ready') return false;
      b.state = 'rolling'; b.since = nowS; if (this.s.set.next === 'flick') this.s.next[k] = this._boulder(nowS); return this._touch();
    }
    // the boulder of side k broke without reaching the gate: 'lost' (off the course), 'stuck', 'worn' (no health left)
    // (always back to building, also after the match: a boulder still rolling at the end must not roll again and again)
    broke(k, why, nowS, i) { this._spent(k, nowS, i); return this._touch(); }
    fallen(g) { return this.s.gates[g] <= 0; }
    // the boulder of side k reached the other side's standing gate at speed u: the damage, by its speed and its health; -> the damage. A boulder
    // that does not break the gate is used up; the one that does rolls on, and has won when it reaches the ear (inEar)
    // side k's boulder at u hits gate g
    _gateDamage(k, u, g, i) {
      const b = this.part(k, i), m = K.MAPS.find((x) => x.id === this.s.map), clean = (!this.s.set.features && m.cleanOff) || m.clean, [least, run, most] = R.GATE_D;
      const d = u < clean ? least + ((run - least) * Math.max(0, u)) / clean : run + (most - run) * Math.min(1, (u - clean) / (R.GATE_FAST - clean));
      return Math.min(0.99 * R.GATE_HP, (d * (b.hp / R.BOULDER_HP) * (3 / this.s.set.gate)) / (this.s.set.head === g ? 1.5 : 1));      // (never a whole gate at one hit, also in a short match)
    }
    gateHit(k, u, nowS, i = 0) {
      if (this.s.phase !== 'match') { this._spent(k, nowS, i); this._touch(); return 0; }
      const g = 1 - k, dmg = this._gateDamage(k, u, g, i);
      this.s.gates[g] = Math.max(0, this.s.gates[g] - dmg);
      this.s.hits[k]++;
      if (this.fallen(g)) this.s.say = `${SIDE[g]}'s gate is down: ${SIDE[k]}, roll into the ear!`; else this._spent(k, nowS, i);
      this._touch();
      return dmg;
    }
    // it rolled down the other side's lane into its own gate: a share of the damage, and it never takes the last of the gate
    ownGate(k, u, nowS, i = 0) {
      const dmg = this.s.phase === 'match' ? Math.min(R.OWN_GATE * this._gateDamage(k, u, k, i), Math.max(0, this.s.gates[k] - 1)) : 0;
      this.s.gates[k] -= dmg; this._spent(k, nowS, i); this._touch(); return dmg;
    }
    inEar(k) { if (this.s.phase !== 'match') return false; Object.assign(this.s, { phase: 'over', winner: k, say: `${SIDE[k]} wins` }); return this._touch(); }
    // a knock of u to side k's boulder: health lost above IMPACT_MIN (a small one: a third); -> true when it has none left
    knock(k, u, i = 0) {
      const b = this.part(k, i);
      if (u <= R.IMPACT_MIN || this.s.boulders[k].state !== 'rolling') return false;
      b.hp = Math.max(0, b.hp - ((u - R.IMPACT_MIN) * R.IMPACT_K * this.most(k)) / R.BOULDER_HP); this._touch();
      return b.hp <= 0;
    }
    // so much of a whole boulder's health is gone (a pebble: owl.js), of a small one's a third -> true when it has none left
    hurt(k, amount, i = 0) { const b = this.part(k, i); if (this.s.boulders[k].state !== 'rolling') return false; b.hp = Math.max(0, b.hp - (amount * this.most(k)) / R.BOULDER_HP); this._touch(); return b.hp <= 0; }
    reward(k, amount, what = 'bonus', p) { this.s.gold[k] += amount; this.event(k, amount, what, p); return this._touch(); }
    pay(k, kind) { const c = R.COST[kind]; if (!(c >= 0) || this.s.gold[k] < c) return false; this.s.gold[k] -= c; this.event(k, -c, kind); return this._touch(); }
    // moss grows over a hand (moss.js). until: by the host's own clock (s); from (ms) and secs: by the clock all pages share, so all see it spread and wear off at once
    numb(handId, nowS, from = nowS * 1000) { if (!this.s.set.moss) return false; this.s.numb[handId] = { until: nowS + this.s.set.moss, from, secs: this.s.set.moss }; return this._touch(); }
    isNumb(handId, nowS) { const n = this.s.numb[handId]; return !!n && n.until > nowS; }
    view() { const v = JSON.parse(JSON.stringify(this.s)); v.gold = v.gold.map(Math.floor); v.gates = v.gates.map((g) => Math.round(g)); for (const b of v.boulders) for (const x of b.more || []) b.hp += x.hp; return v; }      // (a split one's health there: what is left of all three)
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

  // how far point p is from block b's rectangle, seen from above (0: over it); far away if it is at another height
  function rectDist(b, p) {
    if (Math.abs((b.p[2] || 0) - (p[2] || 0)) > 0.05) return Infinity;
    const y = yawOf(b), d = [p[0] - b.p[0], p[1] - b.p[1]], S = BLOCK[b.kind || 'fixed'];
    return Math.hypot(Math.max(0, Math.abs(d[0] * Math.cos(y) + d[1] * Math.sin(y)) - S[0] / 2), Math.max(0, Math.abs(d[1] * Math.cos(y) - d[0] * Math.sin(y)) - S[1] / 2));
  }
  // the rounds where the traps want no block and no gold: B.trapSpots (traps/base.js); is block b ({ p, kind, yaw or q }) on one of them
  const trapSpots = B.trapSpots;
  // the places on the other side's road where side k may set a trap of that kind: not taken yet (traps: the state's), and with the room it needs (its `fits`) -> [{ i, p, q }]
  const freePlaces = (course, k, kind, traps) => course.traps[1 - k].map((x, i) => ({ i, p: x.p, q: x.q })).filter(({ i }) => !traps.some((x) => x.side === k && x.i === i) && (!B.trapOf({ kind }).fits || B.trapOf({ kind }).fits(course, 1 - k, i)));
  const onTrap = (b, spots) => spots.some((x) => rectDist(b, x.p) < x.r + 0.002);
  // where gold may come down on lane k: left or right of its middle, in no start or red zone, over no gap, in no open spot, clear of blocks, ruins and other gold,
  // and not where a rolling boulder ({ p, v }) is about to pass. -> the point on the lane, or null when it found none
  function goldSpot(course, k, random, { rolls = [], blocks = [], ruins = [], nuggets = [], traps } = {}) {
    const set = trapSpots(course, traps);
    const l = course.lanes[k], j = course.jumps[k], S = R.SKY, B = course.bridge[k];
    for (let i = 0; i < 25; i++) {
      const side = !!l.side && random() < l.sideLength / (l.length + l.sideLength), P = side ? l.side : l.main, cum = side ? l.cumSide : l.cumMain, L = cum[cum.length - 1];
      const at = K.locate(course, k, K.along(P, cum, L * (K.C.BUILD + 0.02 + random() * (0.98 - K.C.BUILD)))), off = random() < 0.5 ? S.OFF : -S.OFF, p = [at.x - at.dir[1] * off, at.y + at.dir[0] * off, at.z + at.lean * off], there = K.locate(course, k, p);
      if (there.s < K.C.BUILD || there.open || Math.abs(there.d - S.OFF) > 0.004 || Math.abs(there.z - p[2]) > 0.003) continue;              // (on the inside of a sharp corner it would lie on two pieces of the road)
      if (j && !there.side && there.at > j.from - 0.01 && there.at < j.land + 0.02) continue;
      if (B && !there.side && there.at > B.from - 0.02 && there.at < B.to + 0.02) continue;
      if (Be.shut(course, k, there.at, 0.01) || Tw.treeShut(course, k, there.at, 0.01)) continue;
      if (set.some((x) => Math.hypot(x.p[0] - p[0], x.p[1] - p[1]) < x.r + 0.012)) continue;
      if ([-0.02, 0, 0.02].some((d) => K.inWard(course, [p[0] + there.dir[0] * d, p[1] + there.dir[1] * d, p[2] + 0.01]) !== null)) continue;
      if (blocks.concat(ruins).some((b) => rectDist(b, p) < 0.02) || nuggets.some((n) => Math.hypot(n.p[0] - p[0], n.p[1] - p[1]) < 0.15) || course.dew.some((d) => Math.hypot(d.p[0] - p[0], d.p[1] - p[1]) < 0.06)) continue;
      if (rolls.some((b) => { const h = K.locate(course, k, b.p), gap = there.at - h.at; return h.d < K.C.LANE_W && h.side === there.side && gap > -0.03 && gap < 0.1 + (S.FALL + 0.5) * Math.hypot(...b.v); })) continue;
      return p.map((v) => +v.toFixed(4));
    }
    return null;
  }

  // A block of `kind` that side `side` lets go at `at` (common frame), turned `yaw` (common): it goes on the lane coming at that side
  // (lane 1 - side), in its build zone, snapped along the path and across it to GRID and in turns of 45 degrees from the lane's direction,
  // wholly inside the rails, never within AHEAD ahead of that lane's rolling boulder (`rolling`: its position, or null).
  // -> { ok, p (on the surface), q (lying on the slope), turn, why }
  //   rolling: the rolling boulders' positions (or one, or null); blocks: [{ p, kind, q }] already placed; ruins: [{ p, q }] where fixed blocks broke; gold: [{ p }] the nuggets; traps: the state's
  //   scenery: solid boxes beside the road, for a trunk's posts
  function placeBlock(course, side, kind, at, yaw, rolling, blocks = [], ruins = [], gold = [], traps, scenery) {
    if (!BLOCK[kind]) return { ok: false, why: 'kind' };
    const rolls = !rolling ? [] : Array.isArray(rolling[0]) ? rolling : [rolling];
    // either lane (second headset run: a block may go anywhere on the course, not only on the lane coming at you): the nearer one
    // (where one passes over the other: the higher one the hand is not under; and over a gap there is only the lower one)
    const J = course.jumps, mid = K.C.LANE_W / 2, up = (c) => at[2] - c.at.z, beside = (a, b) => a.at.d < mid && b.at.d < mid && Math.abs(a.at.z - b.at.z) > 0.03;
    const road = { ...course, trees: null };      // (a block stands on the road, also where a limb of a hollow tree comes out onto it)
    const cand = [0, 1].map((j) => ({ j, at: K.locate(road, j, at) })).filter(({ j, at: h }) => !J[j] || h.at <= J[j].lip || h.at >= J[j].land).sort((a, b) => (beside(a, b) ? (up(a) < -0.03) - (up(b) < -0.03) || up(a) - up(b) : a.at.d - b.at.d))[0], k = cand.j, here = cand.at;
    // generous: let go up to 40 cm above the course (it drops onto it), a little below it, or up to 4.5 cm beside the lane (it snaps
    // onto it). Second headset run: a block let go a bit too high or too low was simply not placed
    if (here.d > mid + 0.045 || up(cand) > 0.4 || up(cand) < -0.08) return { ok: false, why: 'lane' };
    if (here.s < K.C.BUILD) return { ok: false, why: 'zone' };
    // (on whichever lane it lies: where the two cross, on a plaza, it lies on both)
    for (const rp of rolls) for (const j of [0, 1]) { const h = j === k ? here : K.locate(course, j, at), b = K.locate(course, j, rp); if (h.d < K.C.LANE_W / 2 && b.d < K.C.LANE_W / 2 && b.side === h.side && b.at <= h.at && h.at - b.at <= R.AHEAD) return { ok: false, why: 'ahead' }; }
    const near = R.BOULDER_R + Math.max(...BLOCK[kind]) / 2 + 0.02;
    const laneYaw = Math.atan2(here.dir[1], here.dir[0]), turn = wide(kind) ? 0 : Math.round((yaw - laneYaw) / R.TURN) * R.TURN;
    const l = course.lanes[k], P = here.side ? l.side : l.main, cum = here.side ? l.cumSide : l.cumMain;
    const e = half(kind, turn)[0], j = J[k]; let d = Math.round(here.at / R.GRID) * R.GRID; if (j && d > j.lip - e && d < j.land + e) d = d < (j.lip + j.land) / 2 ? j.lip - e : j.land + e;      // (no part of it over a gap)
    const room = here.open ? K.C.LANE_W / 2 : Math.max(0, K.C.LANE_W / 2 - half(kind, turn)[1] - 0.003);
    const off = wide(kind) ? 0 : Math.max(-room, Math.min(room, Math.round(here.sd / R.GRID) * R.GRID));
    const lay = (d) => { const there = K.locate(road, k, K.along(P, cum, d)), n = [-there.dir[1], there.dir[0]]; return { d, there, p: [there.x + n[0] * off, there.y + n[1] * off, there.z + there.lean * off] }; };
    // a fixed block may stand right in front of a hollow tree's ends: one let go a little too near, at most OUT, is moved out of the wood
    const wood = (o) => (kind === 'fixed' ? Tw.treeMeets(course, k, o.p, Math.atan2(o.there.dir[1], o.there.dir[0]) + turn, BLOCK.fixed) : Tw.treeShut(course, k, o.d, e));
    let o = lay(d); if (kind === 'fixed') for (let x = R.GRID; wood(o) && x <= R.OUT; x += R.GRID) o = [d + x, d - x].map(lay).find((q) => !wood(q)) || o;
    const { there, p } = o; d = o.d;
    // on the millstone it stands wholly on it, so that it never sweeps over the still floor: one over its edge is drawn in
    const m = course.mill, far = m ? Math.hypot(p[0] - m.p[0], p[1] - m.p[1]) : 9, in_ = m ? m.r - Math.hypot(BLOCK[kind][0], BLOCK[kind][1]) / 2 : 0;
    if (m && far > in_ && far < 2 * m.r - in_ && Math.abs(p[2] - m.p[2]) < 0.01) for (const j of [0, 1]) p[j] = m.p[j] + ((p[j] - m.p[j]) * in_) / far;
    // (no part of it inside the barrier before a gate)
    const u = there.dir; if ([-e, 0, e].some((x) => K.inWard(course, [p[0] + u[0] * x, p[1] + u[1] * x, p[2] + 0.01]) !== null)) return { ok: false, why: 'zone' };
    if (wide(kind) && [-e, -e / 2, 0, e / 2, e].some((x) => { const h = K.locate(course, k, K.along(P, cum, Math.max(0, Math.min(cum[cum.length - 1], d + x)))); return h.open || !!h.side !== !!there.side || h.dir[0] * u[0] + h.dir[1] * u[1] < R.BEND || Math.abs(h.lean) > 0.15; })) return { ok: false, why: 'stretch' };
    if (rolls.some((rp) => Math.hypot(p[0] - rp[0], p[1] - rp[1]) < near)) return { ok: false, why: 'boulder' };      // (never on or against a boulder, before or behind it)
    // by their real shapes, as they lie: fixed blocks keep GAP (half their thickness) between them, a loose one must only not be inside; never on ruins
    const here_ = { p, kind, yaw: Math.atan2(there.dir[1], there.dir[0]) + turn };
    if (blocks.some((b) => near2(here_, b, kind === 'fixed' && (b.kind || 'fixed') === 'fixed' ? R.GAP - 0.0005 : 0))) return { ok: false, why: 'overlap' };
    if (roots(kind) && ruins.some((r) => near2(here_, { p: r.p, q: r.q, kind: r.kind || 'fixed' }, 0))) return { ok: false, why: 'ruins' };
    if (roots(kind) && gold.some((g) => rectDist(here_, g.p) < 0.007)) return { ok: false, why: 'gold' };
    if (wood(o)) return { ok: false, why: 'tree' };
    if (roots(kind) && course.dew.some((d) => rectDist(here_, d.p) < R.DEW.FREE)) return { ok: false, why: 'dew' };
    if (roots(kind) && onTrap(here_, trapSpots(course, traps))) return { ok: false, why: 'trap' };
    if (roots(kind) && K.onClimb(course, k, d, e)) return { ok: false, why: 'climb' };      // (whoever climbs out of a valley has only the stick)
    if (roots(kind) && Be.shut(course, k, d, e)) return { ok: false, why: 'belly' };
    if (kind === 'trunk' && !Tr.spaceFor(course, k, { p, dir: u, grade: there.grade, lean: there.lean }, scenery)) return { ok: false, why: 'space' };
    if (kind === 'ramp' && !Ra.throws(course, k, there, course.fixtures.concat(scenery || []))) return { ok: false, why: 'throw' };
    const Q = (typeof module !== 'undefined' ? require('../../engine/client/index.js') : globalThis.MUMR).physics.quat;
    const q = Q.normalize(K.mul(K.lying(there.dir, there.grade, there.lean), Q.fromAxisAngle([0, 0, 1], turn)));
    return { ok: true, p, q, turn, s: there.s };
  }

  // The joystick's push: tilt [forward, sideways] in -1..1, held in the same direction for heldS -> [forward, sideways], as a share of the boulder's pull
  function stickForce(tilt, heldS) {
    const m = Math.min(1, Math.hypot(tilt[0], tilt[1]));
    if (m < 1e-6) return [0, 0];
    const ramp = R.RAMP[0] + (1 - R.RAMP[0]) * Math.min(1, Math.max(0, heldS) / R.RAMP[1]), n = Math.hypot(tilt[0], tilt[1]), k = (m * ramp * R.STICK) / n;
    return [tilt[0] * k, tilt[1] * k];
  }

  // what comes round on the stand between the tunnels (selector.js; rules.s.pick[k].trap: the number of one): the traps, then what goes across the road, then the owls. goods(i): what kind of block number i is in the hand (each trap has its own price and name: COST, NAMES). rowOf(settings): the numbers that come round now: with Shooters off there are no owls in it
  const ROW = [...B.TRAPS, 'trunk', 'moss', 'sleeper', 'screecher', 'ramp'], goods = (i) => (B.TRAPS[i] ? 'trap' : ROW[i]), rowOf = (set) => ROW.map((_, i) => i).filter((i) => !(set && set.shooters === 0 && ['sleeper', 'screecher'].includes(ROW[i]))), NAMES = { fixed: 'fixed block', loose: 'loose block', moss: 'moss bed', trunk: 'swinging trunk', trap: 'trap', mouth: 'mouth', road: 'falling road', chisel: 'chisel', sleeper: 'sleeping owl', screecher: 'screeching owl', ramp: 'ramp' };
  Object.assign(T, { T: R, SETTINGS, changed, BLOCK, ROW, rowOf, goods, NAMES, HELD, ROOTS, roots, Rules, sideOf, goldSpot, placeBlock, trapSpots, freePlaces, onTrap, half, stickForce });
})(typeof module !== 'undefined' ? module.exports : (globalThis.TUMBLE = globalThis.TUMBLE || {}));
