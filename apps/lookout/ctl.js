// The world console's logic, plain (no THREE, no DOM): the speed detents, the knob's snapping, the jump targets and the fast-forward in chunks, the faults,
// and the face's state worked out from the Document (every page draws the same face from the same things). Tested in ctl.test.js.
(function (K) {
  const need = (n) => (typeof module !== 'undefined' ? require(`./${n}.js`) : K);
  const TWO = (n) => String(n).padStart(2, '0');

  // ---- speed: six detents of the knob, 54 degrees apart from -135 (console-face.js KNOB.stops: pause, 1x, 10x, 1 min/s, 10 min/s, 1 h/s)
  const SPEEDS = [0, 1, 10, 60, 600, 3600], FIRST = -135, STEP = 54, SPRING = 18;
  const stopAngle = (i) => FIRST + i * STEP;
  const speedIndex = (speed) => { let b = 1, d = Infinity; SPEEDS.forEach((s, i) => { const e = Math.abs(Math.log((s || 0.01) / (speed || 0.01))); if (e < d) { d = e; b = i; } }); return b; };
  // the detent a knob turned to `angle` (degrees) is in, with the one it was in before: between two detents it springs back to the last one while it is
  // within SPRING degrees of it, and goes to the nearest beyond that
  function detentFor(angle, last = null) {
    const a = Math.max(FIRST - 12, Math.min(FIRST + 5 * STEP + 12, angle));
    if (last !== null && Math.abs(a - stopAngle(last)) < SPRING) return last;
    return Math.max(0, Math.min(5, Math.round((a - FIRST) / STEP)));
  }
  // the lever: u along the slot (0..1; rest at -0.12); four notches (dawn, 09:00, noon, dusk) at 0, 1/3, 2/3, 1. The notch it is let go on, or null
  const JUMPS = ['dawn', '0900', 'noon', 'dusk'];
  const REST = -0.12;                                  // the lever's rest, a little left of the first notch (dawn): u < 0 is not a notch
  const notchFor = (u) => { const k = Math.round(u * 3); return k >= 0 && k <= 3 && Math.abs(u - k / 3) < 0.08 ? JUMPS[k] : null; };

  // ---- jumping: the sim time a jump goes to (the simulator host's jumpTarget). riseSet(dayIndex) -> { rise, set } in hours
  function jumpTarget(t, riseSet, v) {
    const di = Math.floor(t / 86400), h = (t % 86400) / 3600;
    const at = (hh) => { let d = di; if (hh <= h + 0.01) d++; return d * 86400 + hh * 3600; };
    if (v === 'dawn') { const r = riseSet(di).rise - 0.6; return r > h ? di * 86400 + r * 3600 : (di + 1) * 86400 + (riseSet(di + 1).rise - 0.6) * 3600; }
    if (v === '0900') return at(9);
    if (v === 'noon') return at(12);
    if (v === 'dusk') { const s = riseSet(di).set - 0.7; return s > h ? di * 86400 + s * 3600 : (di + 1) * 86400 + (riseSet(di + 1).set - 0.7) * 3600; }
    return t + 86400;
  }
  // The world run to a target in chunks, so that the host's loop is never held for long: each call advances for at most budgetMs.
  class FastForward {
    constructor(world, target) { this.world = world; this.target = target; this.done = false; this.start = world.t; }
    step(budgetMs = 8) {
      const w = this.world, left = this.target - w.t;
      if (left < w.dt / 2) { this.done = true; return 0; }
      return w.advance(Math.min(left, 36000), budgetMs);
    }
    get progress() { return Math.max(0, Math.min(1, (this.world.t - this.start) / Math.max(1, this.target - this.start))); }
  }

  // ---- faults (the simulator's: view/main.js unplug and powercut; the core has no frost or heat hook, the battery is the bay's charge)
  const BATT_STEPS = [100, 80, 50, 20, 5];
  function faults(world) { const b = world.bay; return { v12: !b.unplugged, power: !b.powerCut, batt: b.soc / 100, frost: false, heat: false }; }
  function toggleFault(world, id) {
    const b = world.bay;
    if (id === 'v12') world.act('unplug', !b.unplugged);
    else if (id === 'power') world.act('powercut', !b.powerCut);
    else if (id === 'batt') b.soc = BATT_STEPS.find((s) => s < b.soc - 0.5) ?? BATT_STEPS[0];        // a tap takes the charge to the next lower step, then back to full
    else return false;                                                                                   // frost and heat: nothing in the core to do it
    return true;
  }

  // ---- the face
  const SKY = (w) => (w.precip ? (w.precip === 'snow' || w.precip.kind === 'snow' ? 'snow' : 'rain') : w.cloud > 0.6 ? 'overcast' : w.cloud > 0.25 ? 'partly cloudy' : 'clear');
  const fh = (x) => `${TWO(Math.floor(x))}:${TWO(Math.round((x % 1) * 60) % 60)}`;
  const clockStr = (t) => { const s = Math.floor(((t % 86400) + 86400) % 86400); return `${TWO(Math.floor(s / 3600))}:${TWO(Math.floor(s / 60) % 60)}:${TWO(s % 60)}`; };
  const pc = (v) => (v == null ? '—' : `${Math.round(v * 100)} %`);
  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  // the last events as the face says them (names: sp id -> species)
  function logLine(e, names, lang) {
    const n = (sp) => { const s = names[sp]; return s ? (lang === 'cz' ? s.cz || s.en : s.en) : sp; };
    const T = `${TWO(Math.floor((e.t % 86400) / 3600))}:${TWO(Math.floor((e.t % 3600) / 60))}`;
    const m = { hawk: ['Sparrowhawk passed', 'event'], cat: ['A cat came', 'event'], 'cat-gone': ['The cat left', 'event'], squirrel: ['Squirrel on the pole', 'event'], 'squirrel-left': ['Squirrel left', 'event'],
      'squirrel-baffled': ['Squirrel stopped by the baffle', 'event'], 'squirrel-shooed': ['Squirrel shooed', 'event'], clean: ['The tray was cleaned', 'event'], wipe: ['The window was wiped', 'event'], refill: ['Feeder refilled', 'event'] }[e.kind];
    if (m) return { t: T, text: m[0], kind: m[1] };
    if (e.kind === 'flock') return { t: T, text: `${n(e.sp)} flock of ${e.n}`, kind: 'event' };
    if (e.kind === 'scout') return { t: T, text: `${n(e.sp)} chirruped ${e.chirrups}×`, kind: 'bird' };
    if (e.kind === 'song') return { t: T, text: `${n(e.sp)} sang${e.first ? ' (first today)' : ''}`, kind: 'bird' };
    return { t: T, text: e.kind, kind: 'event' };
  }
  // doc: the Document (session.doc), nowMs: the server's time, names: L.SPECIES_BY_ID, press: { id: depth }, held: id | null.  -> console-face.js st, or null before the host has spoken
  function faceState(doc, nowMs, names, press = {}, held = null) {
    const ws = doc.wstate, clock = doc.clock;
    if (!ws || !clock) return null;
    const need2 = need('doc'), simT = need2.simTime(clock, nowMs), game = doc.game || {}, lang = game.lang || 'en', w = ws.w, d0 = ws.date0 || [2027, 1, 11];
    const day = Math.floor(simT / 86400), date = new Date(Date.UTC(d0[0], d0[1] - 1, d0[2] + day)), h = (simT % 86400) / 3600;
    const asn = doc.asnap, ctl = doc.ctl || {};
    return {
      clock: clockStr(simT), date: `Day ${day + 1} · ${DAYS[date.getUTCDay()]} ${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`, scenario: ws.scenario,
      rise: fh(ws.rise), set: fh(ws.set), sunElev: w.sunElev, sunT: (h - ws.rise) / (ws.set - ws.rise), speed: speedIndex(clock.speed), ff: !!clock.ff, jump: ctl.jump || null,
      wx: { temp: w.temp, wind: w.wind, sky: SKY(w), low: w.tminNext }, seed: { truth: ws.seed, app: asn && asn.seed ? asn.seed.g : 0, cap: ws.capacity },
      garden: (ws.garden || []).map((g) => { const sp = names[g.sp] || {}, lk = sp.look || {}; return { name: lang === 'cz' ? sp.cz || sp.en || g.sp : sp.en || g.sp, n: g.n, c1: lk.head ?? 0x777777, c2: lk.belly ?? 0xaaaaaa }; }),
      log: (ws.log || []).map((e) => logLine(e, names, lang)),
      tiles: { found: pc(ws.metrics.found), species: pc(ws.metrics.species), weigh: ws.metrics.massRms == null ? '±—' : `±${ws.metrics.massRms.toFixed(1)} g`, hawk: ws.metrics.hawk },
      pop: game.pop || 'garden', lang, show: { truth: !!game.truth, xray: !!game.xray, cone: !!game.cone },
      faultsOpen: !!(doc.console && doc.console.open), faults: ws.faults, press, held,
    };
  }
  // a stable text of what the face shows, so that a page redraws it when this changes (the clock's seconds change it at once: that is the 2 Hz)
  const faceKey = (st) => JSON.stringify([st, 0]);

  Object.assign(K, { SPEEDS, stopAngle, speedIndex, detentFor, JUMPS, jumpTarget, FastForward, faults, toggleFault, BATT_STEPS, faceState, faceKey, logLine, clockStr, notchFor, REST });
})(typeof module !== 'undefined' ? module.exports : (globalThis.LK = globalThis.LK || {}));
