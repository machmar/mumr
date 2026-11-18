const test = require('node:test');
const assert = require('node:assert');
const L = require('./core/index.js');
const C = require('./ctl.js');
const D = require('./doc.js');
const O = require('./ops.js');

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

test('settings buttons: population, names and the Show toggles act on the shared settings', () => {
  const st = Object.assign({}, D.GAME);
  assert.strictEqual(D.press('pop:village', st).pop, 'village'); assert.strictEqual(D.press('lang:cz', st).lang, 'cz');
  assert.strictEqual(D.press('show:truth', st).truth, true); assert.strictEqual(D.press('show:truth', { truth: true }).truth, false);
  assert.strictEqual(D.press('speed:2', st), null); assert.strictEqual(D.press('pop:moon', st), null);
});

test('the face state is worked out from the page RemoteWorld and the Document: clock, speed, garden, log, tiles, faults, in the chosen language', () => {
  const names = L.SPECIES_BY_ID, w = new L.World({ scenario: 'winter', seed: 3, startHour: 7.5 }), fr = new L.Frames();
  w.advance(1800, 1e9); w.act('unplug', true);
  const rw = new L.RemoteWorld(fr.full(w), 'winter'), S = { world: rw, speed: 60, ff: false, scenarioName: 'Winter', scenario: 'winter', settings: { pop: 1, rate: 1, events: 1 } };
  const doc = { game: Object.assign({}, D.GAME), console: { open: true }, ctl: { jump: 'noon' } };
  assert.strictEqual(C.faceState(doc, { world: null }, names), null, 'nothing before the simulator has spoken');
  const st = C.faceState(doc, S, names, { 'show:xray': 0.5 }, null);
  assert.strictEqual(st.clock, C.clockStr(w.t)); assert.strictEqual(st.speed, 3); assert.strictEqual(st.jump, 'noon'); assert.strictEqual(st.faultsOpen, true);
  assert.ok(/^Day 1 · \w{3} \d+ Jan 2027$/.test(st.date), st.date); assert.strictEqual(st.scenario, 'Winter');
  assert.strictEqual(st.faults.v12, false, 'unplugged shows in the faults'); assert.strictEqual(st.faults.power, true);
  assert.strictEqual(st.seed.truth, w.nature.seed); assert.ok(st.garden.length > 0 && st.garden.every((g) => g.n > 0), 'birds live round the garden');
  assert.ok(typeof st.tiles.found === 'string' && st.tiles.hawk.includes('·'));
  doc.game.lang = 'cz';
  assert.strictEqual(C.faceState(doc, S, names).garden[0].name, names[rw.cur.rs.birds.map((b) => b.sp).sort((a, b) => rw.cur.rs.birds.filter((x) => x.sp === b).length - rw.cur.rs.birds.filter((x) => x.sp === a).length)[0]].cz);
});

test('console buttons are the simulator own ops: the World panel speed, jump, act, preset and set', () => {
  assert.deepStrictEqual(O.opFor('speed:3'), { op: 'speed', s: 60 }); assert.deepStrictEqual(O.opFor('speed:0'), { op: 'speed', s: 0 });
  assert.deepStrictEqual(O.opFor('jump:0900'), { op: 'jump', v: 'morning' }); assert.deepStrictEqual(O.opFor('jump:dusk'), { op: 'jump', v: 'dusk' });
  assert.deepStrictEqual(O.opFor('f:v12', { unplug: false }), { op: 'act', kind: 'unplug', arg: true }); assert.deepStrictEqual(O.opFor('f:power', { powercut: true }), { op: 'act', kind: 'powercut', arg: false });
  assert.deepStrictEqual(O.opFor('scn:autumn'), { op: 'scenario', key: 'autumn' }); assert.deepStrictEqual(O.opFor('reset'), { op: 'reset' }); assert.deepStrictEqual(O.opFor('n:+', {}, { pop: 1 }), { op: 'act', kind: 'population', arg: 1.25 }); assert.deepStrictEqual(O.opFor('r:-', {}, { rate: 0.3 }), { op: 'act', kind: 'rate', arg: 0.2 }); assert.deepStrictEqual(O.opFor('ev:2.5'), { op: 'act', kind: 'events', arg: 2.5 });
  assert.deepStrictEqual(O.opFor('pop:village'), { op: 'preset', id: 'village' }); assert.deepStrictEqual(O.opFor('lang:cz'), { op: 'set', lang: 'cz' });
  for (const id of ['faults', 'show:truth', 'f:batt', 'speed:9', 'jump:never', 'lang:de']) assert.strictEqual(O.opFor(id), null, id);
});

test('camimg: the picture that came in last is shown, so a page whose clock stamped a picture far in the future cannot hold the screen', () => {
  const S = { doc: {}, notify() {} }, img = (t) => ({ url: 'data:image/jpeg;base64,AA', boxes: [], t, q: 1 });
  D.KINDS.camimg.apply(S, { k: 'camimg', src: 'r0', img: img(1), at: 1.79e12 });     // (a page's own Date.now(), before it knew the server's clock)
  D.KINDS.camimg.apply(S, { k: 'camimg', src: 'r3', img: img(2), at: 87000e3 });
  assert.strictEqual(S.doc.camimg.img.t, 2);
  D.KINDS.camimg.apply(S, { k: 'camimg', src: 'r3', img: null, at: 0 });             // (r3 left: its gone event)
  assert.strictEqual(S.doc.camimg.img.t, 1, 'the one that is left');
});
