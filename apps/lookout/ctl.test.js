const test = require('node:test');
const assert = require('node:assert');
const L = require('./core/index.js');
const C = require('./ctl.js');
const D = require('./doc.js');

test('the knob snaps to the nearest detent, springs back to the last one under 18 degrees, and stops at the ends', () => {
  assert.deepStrictEqual([0, 1, 2, 3, 4, 5].map((i) => C.stopAngle(i)), [-135, -81, -27, 27, 81, 135]);
  assert.strictEqual(C.detentFor(-135), 0); assert.strictEqual(C.detentFor(-28), 2); assert.strictEqual(C.detentFor(140), 5);
  assert.strictEqual(C.detentFor(-300), 0, 'turned past the end: the first'); assert.strictEqual(C.detentFor(300), 5);
  assert.strictEqual(C.detentFor(-81 + 17, 1), 1, 'within 18 degrees of where it was: it springs back');
  assert.strictEqual(C.detentFor(-81 + 29, 1), 2, 'beyond that it goes on (nearest of -27 and -81)');
  assert.strictEqual(C.detentFor(-81 + 30, null), 2);
  assert.deepStrictEqual(C.SPEEDS, [0, 1, 10, 60, 600, 3600]);
  assert.strictEqual(C.speedIndex(60), 3); assert.strictEqual(C.speedIndex(0), 0); assert.strictEqual(C.speedIndex(1), 1);
});

test('the lever: a notch only when let go on one; rest is not a notch', () => {
  assert.strictEqual(C.notchFor(C.REST), null); assert.strictEqual(C.notchFor(0.02), 'dawn'); assert.strictEqual(C.notchFor(0.34), '0900'); assert.strictEqual(C.notchFor(0.66), 'noon'); assert.strictEqual(C.notchFor(1), 'dusk');
  assert.strictEqual(C.notchFor(0.5), null, 'between two notches');
});

test('jump targets: the next dawn (36 min before sunrise), 09:00, noon, dusk (42 min before sunset), never in the past', () => {
  const rs = () => ({ rise: 8, set: 16 }), H = 3600;
  assert.strictEqual(C.jumpTarget(6 * H, rs, 'dawn'), 7.4 * H);            // before today's dawn: today
  assert.strictEqual(C.jumpTarget(10 * H, rs, 'dawn'), (24 + 7.4) * H);     // after: tomorrow's
  assert.strictEqual(C.jumpTarget(7 * H, rs, '0900'), 9 * H); assert.strictEqual(C.jumpTarget(9.5 * H, rs, '0900'), 33 * H);
  assert.strictEqual(C.jumpTarget(13 * H, rs, 'noon'), 36 * H);
  assert.ok(Math.abs(C.jumpTarget(10 * H, rs, 'dusk') - 15.3 * H) < 1e-6);
});

test('fast-forward runs the real world to the target in chunks that each stay within their budget', () => {
  const w = new L.World({ scenario: 'winter', seed: 3, startHour: 8 }), t0 = w.t, ff = new C.FastForward(w, t0 + 600);
  let calls = 0, worst = 0;
  while (!ff.done && calls < 1000) { const a = performance.now(); ff.step(3); worst = Math.max(worst, performance.now() - a); calls++; }
  assert.ok(ff.done); assert.ok(Math.abs(w.t - (t0 + 600)) < 0.2, `arrived (${w.t - t0})`); assert.ok(calls > 1, `in several chunks (${calls})`); assert.ok(worst < 150, `each chunk short (${worst.toFixed(1)} ms)`);
  assert.ok(ff.progress > 0.999);
});

test('faults: 12 V and mains are the core\'s unplug and powercut, the battery steps down, frost and heat have no hook', () => {
  const w = new L.World({ scenario: 'winter', seed: 3, startHour: 8 });
  assert.deepStrictEqual(Object.assign({}, C.faults(w), { batt: 0 }), { v12: true, power: true, batt: 0, frost: false, heat: false });
  assert.ok(C.toggleFault(w, 'v12')); assert.strictEqual(w.bay.unplugged, true); assert.strictEqual(C.faults(w).v12, false); C.toggleFault(w, 'v12'); assert.strictEqual(w.bay.unplugged, false);
  C.toggleFault(w, 'power'); assert.strictEqual(w.bay.powerCut, true);
  w.bay.soc = 64; C.toggleFault(w, 'batt'); assert.strictEqual(w.bay.soc, 50); C.toggleFault(w, 'batt'); assert.strictEqual(w.bay.soc, 20); C.toggleFault(w, 'batt'); C.toggleFault(w, 'batt'); assert.strictEqual(w.bay.soc, 100);
  assert.strictEqual(C.toggleFault(w, 'frost'), false); assert.strictEqual(C.toggleFault(w, 'heat'), false);
});

test('settings buttons: population, names and the Show toggles act on the shared settings', () => {
  const st = Object.assign({}, D.GAME);
  assert.strictEqual(D.press('pop:village', st).pop, 'village'); assert.strictEqual(D.press('lang:cz', st).lang, 'cz');
  assert.strictEqual(D.press('show:truth', st).truth, true); assert.strictEqual(D.press('show:truth', { truth: true }).truth, false);
  assert.strictEqual(D.press('speed:2', st), null); assert.strictEqual(D.press('pop:moon', st), null);
});

test('the face state is worked out from the Document: clock, speed, garden, log, tiles, faults, in the chosen language', () => {
  const names = L.SPECIES_BY_ID, doc = { game: Object.assign({}, D.GAME), clock: { t: 7.5 * 3600, at: 1000, speed: 60, ff: false }, console: { open: true },
    asnap: { seed: { g: 120 } }, ctl: { jump: 'noon' },
    wstate: { seed: 150, capacity: 300, w: { temp: -3.2, wind: 2.4, cloud: 0.8, precip: null, sunElev: 4, tminNext: -7 }, rise: 7.85, set: 16.35, date0: [2027, 1, 11], scenario: 'Winter',
      garden: [{ sp: 'greattit', n: 2 }, { sp: 'robin', n: 1 }], log: [{ t: 7.4 * 3600, kind: 'flock', sp: 'sparrow', n: 5 }, { t: 7.3 * 3600, kind: 'hawk' }],
      metrics: { found: 0.93, species: 0.88, massRms: 0.42, hawk: '2 · 0' }, faults: { v12: true, power: true, batt: 0.64, frost: false, heat: false } } };
  assert.strictEqual(C.faceState({ game: {}, clock: null }, 0, names), null, 'nothing before the host has spoken');
  const st = C.faceState(doc, 1000 + 60 * 1000, names, { 'show:xray': 0.5 }, null);       // a minute of server time at 60x = an hour of sim
  assert.strictEqual(st.clock, '08:30:00'); assert.strictEqual(st.speed, 3); assert.strictEqual(st.jump, 'noon'); assert.strictEqual(st.faultsOpen, true);
  assert.strictEqual(st.date, 'Day 1 · Mon 11 Jan 2027');
  assert.deepStrictEqual(st.garden.map((g) => [g.name, g.n]), [['Great tit', 2], ['Robin', 1]]);
  assert.deepStrictEqual(st.log.map((l) => l.text), ['House sparrow flock of 5', 'Sparrowhawk passed']);
  assert.strictEqual(st.tiles.found, '93 %'); assert.strictEqual(st.tiles.weigh, '±0.4 g'); assert.strictEqual(st.seed.app, 120); assert.strictEqual(st.wx.sky, 'overcast');
  assert.ok(st.sunT > 0.05 && st.sunT < 0.2, `the sun is early in its day (${st.sunT})`);
  doc.game.lang = 'cz';
  assert.strictEqual(C.faceState(doc, 1000, names).garden[0].name, names.greattit.cz);
  assert.ok(C.faceState(doc, 1000, names).log[0].text.startsWith(names.sparrow.cz));
});
