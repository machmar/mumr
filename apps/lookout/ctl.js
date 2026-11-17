// The world console's logic, plain (no THREE, no DOM): the speed detents and the knob's snapping, the lever's notches, and the face's state worked out from the simulator's
// RemoteWorld (what the page mirrors of the simulator host's frames) and the Document (every page draws the same face from the same things). Tested in ctl.test.js.
// What a button does is the simulator's own op (host.js asks them: ops.js).
(function (K) {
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
  // doc: the Document (session.doc); S: sim.js's object ({ world, speed, ff, scenario (key), scenarioName, settings, sound, armed }) (the newest frame's `sim`); names: L.SPECIES_BY_ID; press: { id: depth }; held: id | null.
  // -> console-face.js st, or null before the simulator has spoken
  function faceState(doc, S, names, press = {}, held = null) {
    const world = S && S.world;
    if (!world || !world.cur) return null;
    const simT = world.t, game = doc.game || {}, lang = game.lang || 'en', w = world.weather(), nat = world.nature, ctl = doc.ctl || {}, snap = world.appSnapshot();
    const day = Math.floor(simT / 86400), date = world.wx.dateOf(simT), h = (simT % 86400) / 3600, bay = world.bay.status(), fl = world.flags || {};
    const counts = {};
    for (const b of world.cur.rs.birds) counts[b.sp] = (counts[b.sp] || 0) + 1;
    const hawks = nat.events.filter((e) => e.kind === 'hawk' && e.t >= day * 86400).length;
    const alarms = (world.app.notes || []).filter((n) => /alarm/i.test(String(n.title)) && n.t >= day * 86400).length;
    const m = world.metricSummary();
    return {
      clock: clockStr(simT), date: `Day ${day + 1} · ${DAYS[date.getUTCDay()]} ${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`, scenario: S.scenarioName,
      rise: fh(w.rise), set: fh(w.set), sunElev: w.sunElev, sunT: (h - w.rise) / (w.set - w.rise), speed: speedIndex(S.speed), ff: !!S.ff, jump: ctl.jump || (doc.console && doc.console.jump) || null,
      wx: { temp: w.temp, wind: w.wind, sky: SKY(w), low: w.tminNext }, seed: { truth: nat.seed, app: snap && snap.seed ? snap.seed.g : 0, cap: nat.capacity },
      garden: Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([id, n]) => { const sp = names[id] || {}, lk = sp.look || {}; return { name: lang === 'cz' ? sp.cz || sp.en || id : sp.en || id, n, c1: lk.head ?? 0x777777, c2: lk.belly ?? 0xaaaaaa }; }),
      log: nat.events.filter((e) => e.kind !== 'song' || e.first).slice(-5).reverse().map((e) => logLine(e, names, lang)),
      tiles: { found: pc(m.found), species: pc(m.species), weigh: m.massRms == null ? '±—' : `±${m.massRms.toFixed(1)} g`, hawk: `${hawks} · ${Math.max(0, alarms - hawks)}` },
      pop: game.pop || 'garden', lang, show: { truth: !!game.truth, xray: !!game.xray, cone: !!game.cone },
      more: !!(doc.console && doc.console.more), sound: !!S.sound, armed: !!S.armed, scn: S.scenario, nBirds: nat.popCount, rate: (S.settings || {}).rate ?? 1, events: (S.settings || {}).events ?? 1,
      faultsOpen: !!(doc.console && doc.console.open), faults: { v12: !fl.unplug, power: !fl.powercut, batt: bay.soc / 100, frost: false, heat: false }, press, held,
    };
  }
  // a stable text of what the face shows, so that a page redraws it when this changes (the clock's seconds change it at once: that is the 2 Hz)
  const faceKey = (st) => JSON.stringify([st, 0]);

  Object.assign(K, { SPEEDS, stopAngle, speedIndex, detentFor, JUMPS, faceState, faceKey, logLine, clockStr, notchFor, REST });
})(typeof module !== 'undefined' ? module.exports : (globalThis.LK = globalThis.LK || {}));
