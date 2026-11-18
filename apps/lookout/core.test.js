// node --test simulator/test/
const test = require('node:test');
const assert = require('node:assert');
const L = require('./core/index.js');
const D = L.DATA;

const W0 = { temp: -10, wind: 0, precip: null, intensity: 0, lux: 5000, irradiance: 0 };

test('bay: no phone 5 V below +5 °C; the heater warms the bay first, then charging starts', () => {
  const bay = new L.Bay(D, L.rng(1), -15);
  bay.T = -15; bay.battT = -15; bay.soc = 50;
  let firstOn = null;
  for (let s = 0; s < 4 * 3600; s += 0.1) {
    bay.step(0.1, { ...W0, temp: -15 }, { cameraDuty: 1, inference: 0.2, audio: 1 });
    if (bay.T < D.climate.charge_min_c) assert.strictEqual(bay.phone5v, 0, `5 V on at ${bay.T.toFixed(2)} °C`);
    if (bay.phone5v && firstOn === null) firstOn = bay.T;
  }
  assert.ok(firstOn !== null, 'never started charging');
  assert.ok(firstOn >= D.climate.charge_min_c, 'started below the limit');
  assert.ok(bay.T > 5 && bay.T < 12, `bay settles near the set point, got ${bay.T.toFixed(1)}`);
});

test('bay: the fan runs in summer and the hot lock cuts the 5 V above +45 °C', () => {
  const bay = new L.Bay(D, L.rng(2), 38);
  bay.T = 46;
  bay.step(1.01, { ...W0, temp: 38, irradiance: 900 }, { cameraDuty: 1, inference: 0.3, audio: 1 });
  assert.strictEqual(bay.fan, 1);
  assert.strictEqual(bay.phone5v, 0);
});

function perchSignal(fn, seconds) {
  const p = new L.PerchDetector(0), out = [], r = L.rng(7);
  for (let k = 0; k < seconds * 10; k++) { const t = k / 10; const v = p.push(t, fn(t, r)); if (v) out.push(v); }
  return out;
}

test('perch: a still bird is weighed within 0.3 g', () => {
  const v = perchSignal((t, r) => (t > 5 && t < 15 ? 18.2 * (1 + 0.01 * Math.sin(t * 5)) : 0) + 0.01 * r.gauss(), 25);
  assert.strictEqual(v.length, 1);
  assert.ok(Math.abs(v[0].mass - 18.2) < 0.3, `mass ${v[0].mass}`);
});

test('perch: wind gusts are not visits (nothing held still for 1 s)', () => {
  const v = perchSignal((t, r) => { const gust = Math.sin(t * 1.3) > 0.97 ? 5 * r() : 0; return gust + 0.8 * r.gauss(); }, 600);
  assert.strictEqual(v.length, 0, `got ${v.length} false visits`);
});

test('perches: two birds landing at once on neighbouring segments give two independent visits', () => {
  const a = new L.PerchDetector(0), b = new L.PerchDetector(1), out = [];
  for (let k = 0; k < 300; k++) {
    const t = k / 10, on = t > 5 && t < 20;
    const va = a.push(t, on ? 11.1 : 0), vb = b.push(t, on ? 18.3 : 0);
    if (va) out.push(va); if (vb) out.push(vb);
  }
  assert.strictEqual(out.length, 2);
  const m = out.map((v) => v.mass).sort((x, y) => x - y);
  assert.ok(Math.abs(m[0] - 11.1) < 0.2 && Math.abs(m[1] - 18.3) < 0.2, m.join(','));
});

test('tray: a refill is learnt only when the camera sees nothing; a squirrel sitting still is not a refill', () => {
  const tare = 310;
  const tr = new L.TrayDetector(tare);
  let ev = [];
  const run = (secs, lvl, quiet) => { for (let k = 0; k < secs * 10; k++) ev.push(...tr.push(tr._t = (tr._t || 0) + 0.1, lvl, quiet)); };
  run(5, tare + 100, true);
  run(120, tare + 100 + 340, false);          // squirrel: camera busy
  assert.ok(!ev.some((e) => e.type === 'refill'), 'squirrel taken for a refill');
  run(20, tare + 95, true);                    // it left, 5 g eaten
  run(60, tare + 95 + 400, true);             // seed poured in, nothing on camera
  const r = ev.find((e) => e.type === 'refill');
  assert.ok(r, 'refill not found');
  assert.ok(Math.abs(r.g - 400) < 5, `refill ${r.g}`);
  assert.ok(Math.abs(tr.seed() - 495) < 3, `seed ${tr.seed()}`);
});

test('seed forecast: a squirrel raid does not make the forecast jump or go negative', () => {
  const wx = new L.Weather(L.SCENARIOS.winter, D.site, L.rng(3));
  const app = new L.App(D, wx);
  let t = 8 * 3600, seed = 500;
  for (let h = 0; h < 8; h++) {
    const heavy = h === 4;
    seed -= heavy ? 60 : 15;
    app.seedHourly.push({ t: t + h * 3600, seed, heavy, day: true });
    app.updateRate();
  }
  assert.ok(app.rateEwma > 10 && app.rateEwma < 20, `rate ${app.rateEwma}`);
  const fc = app.forecast(t + 8 * 3600, seed);
  assert.ok(fc.hours > 0 && fc.hours < 40, `hours ${fc.hours}`);
  assert.ok(app.forecast(t, -5).hours === 0);
});

test('phone unplugged: the battery runs down, the app goes offline, and comes back when power returns', () => {
  const w = new L.World({ scenario: 'winter', seed: 5, startHour: 10 });
  w.bay.soc = 3; w.act('unplug', true);
  w.advance(3 * 3600, 1e9);
  assert.strictEqual(w.app.online, false);
  w.act('unplug', false);
  w.advance(1800, 1e9);
  assert.strictEqual(w.app.online, true);
  assert.ok(w.app.notes.some((n) => n.title === 'Back online'));
});

test('a sparrowhawk with birds at the feeder raises one confirmed alarm', () => {
  const w = new L.World({ scenario: 'winter', seed: 11, startHour: 9 });
  w.nature.sched = []; w.nature.schedDay = 0;           // no random events today
  w.advance(1200, 1e9);
  let tries = 0;
  while (w.nature.slots.filter(Boolean).length < 3 && tries++ < 200) w.advance(10, 1e9);
  w.act('hawk');
  w.advance(240, 1e9);
  const alarms = w.app.notes.filter((n) => n.title === 'Alarm');
  assert.ok(alarms.length >= 1, 'no alarm');
});

test('a whole winter day runs and the app finds most perch visits with the right species', () => {
  const w = new L.World({ scenario: 'winter', seed: 21 });
  w.advance(86400, 1e9);
  const m = w.metricSummary();
  assert.ok(m.truth > 100, `truth visits ${m.truth}`);
  assert.ok(m.found > 0.6, `found ${m.found}`);
  assert.ok(m.species > 0.85, `species ${m.species}`);
  assert.ok(m.massRms < 0.5, `mass rms ${m.massRms}`);
});

test('an empty feeder: a note when it runs out, then a reminder twice a day, none at night, quiet after a refill', () => {
  const w = new L.World({ scenario: 'winter', seed: 4, startHour: 9 });
  w.advance(600, 1e9);
  w.nature.seed = 0;
  w.advance(2 * 86400, 1e9);
  const empty = w.app.notes.filter((n) => n.title.startsWith('Feeder') && n.title.includes('empty')).reverse();
  assert.strictEqual(empty[0].title, 'Feeder empty');
  assert.ok(empty.slice(1).every((n) => n.title === 'Feeder still empty'), 'later ones are reminders');
  const perDay = {};
  for (const n of empty) perDay[Math.floor(n.t / 86400)] = (perDay[Math.floor(n.t / 86400)] || 0) + 1;
  assert.ok(Object.values(perDay).every((c) => c <= 2) && Object.values(perDay).filter((c) => c === 2).length >= 2, JSON.stringify(perDay));
  for (let i = 1; i < empty.length; i++) assert.ok(empty[i].t - empty[i - 1].t >= 4 * 3600, 'at least 4 h apart');
  for (const n of empty) { const h = (n.t % 86400) / 3600; assert.ok(h > 6 && h < 18, `note at ${h.toFixed(1)} h`); }
  w.act('refill');
  const n0 = w.app.notes.length;
  w.advance(86400, 1e9);
  assert.ok(!w.app.notes.slice(0, w.app.notes.length - n0).some((n) => n.title.includes('empty')), 'no empty note after a refill');
});

test('a saved and reloaded world goes on exactly like the original', () => {
  const a = new L.World({ scenario: 'spring', seed: 7, startHour: 6 });
  a.advance(2 * 3600, 1e9);
  const b = L.persist.load(L.persist.save(a)).root;
  assert.ok(b instanceof L.World && b.nature.birds[0] instanceof L.Bird);
  assert.strictEqual(b.nature.birds[0].sp, L.SPECIES_BY_ID[b.nature.birds[0].sp.id], 'species must be the shared constant objects');
  a.advance(3600, 1e9); b.advance(3600, 1e9);
  const sig = (w) => JSON.stringify([w.t.toFixed(3), w.nature.seed, w.app.visits.length, w.app.notes.length, w.metricSummary(), w.nature.birds.map((x) => x.state)]);
  assert.strictEqual(sig(b), sig(a));
});

test('a page mirror (RemoteWorld) shows the host world without repeats', () => {
  const w = new L.World({ scenario: 'winter', seed: 5, startHour: 9 });
  w.advance(600, 1e9);
  const F = new L.Frames();
  F.frame(w); F.dock(w);                      // the stream already runs for other pages
  const r = new L.RemoteWorld(F.full(w), 'winter');
  for (let i = 0; i < 20; i++) { w.advance(0.5, 1e9); r.onFrame(F.frame(w)); r.onDock(F.dock(w)); }
  const ts = r.hist.scales.map((x) => x[0]);
  assert.ok(ts.every((t, i) => i === 0 || t > ts[i - 1]), 'scales rows must not repeat');
  assert.strictEqual(Math.round(r.t * 10), Math.round(w.t * 10));
  assert.strictEqual(r.nature.birds.length, w.nature.birds.length);
  assert.ok(r.renderState().birds.length >= 0 && typeof r.app.forecast().text === 'string');
});

test('gallery photos: the phone asks for a few, and nearly all are filed under the right bird', () => {
  const w = new L.World({ scenario: 'winter', seed: 3, startHour: 9 });
  const seen = [];
  const orig = w.app.onCamera.bind(w.app);
  w.app.onCamera = (t, f) => { const before = w.app.photoReq[0]; orig(t, f); const r = w.app.photoReq[0]; if (r && r !== before) seen.push({ sp: r.sp, truth: w.nature.birds.find((b) => b.id === r.bid).sp.id }); };
  w.advance(6 * 3600, 1e9);
  const wrong = seen.filter((p) => p.sp !== p.truth).length;
  assert.ok(seen.length >= 20 && seen.length <= 6 * 30 * 11, `photos ${seen.length}`);
  assert.ok(wrong / seen.length < 0.04, `${wrong} of ${seen.length} filed under the wrong bird`);
});

test('a save from older code is upgraded: missing fields come from a fresh world, old bird talk is dropped', () => {
  const w = new L.World({ scenario: 'winter', seed: 9, startHour: 9 });
  w.advance(1800, 1e9);
  const old = L.persist.load(L.persist.save(w)).root;
  delete old.app.foodBursts; delete old.nature.nextHeard;                       // fields an older version did not have
  old.app.convo = [{ t: 1, kind: 'food', text: 'an old sentence' }]; old.app.mobbing = [123];
  L.persist.upgrade(old, new L.World({ scenario: 'winter', seed: 9, startHour: 9 }));
  assert.ok(Array.isArray(old.app.foodBursts) && old.nature.nextHeard && typeof old.nature.nextHeard === 'object');
  assert.strictEqual(old.app.convo.length, 0); assert.strictEqual(old.app.mobbing.length, 0);
  const visits = old.app.visits.length;
  old.advance(3600, 1e9);
  assert.ok(old.app.visits.length > visits, 'the upgraded world keeps running and recording');
});

test('setGarden moves the tree, the exits and the bush in place', () => {
  const G = L.GARDEN, tree0 = G.TREE.branches, old = JSON.stringify(G);
  try {
    const tips = tree0.map((p, i) => [5 + i * 0.01, 2, 5]), exits = G.EXITS.map(() => [20, 3, 20]);
    L.setGarden({ tree: { base: [5, 0, 5], branches: tips }, exits, bush: { base: [6, 0, 6], branches: G.BUSH.branches.map(() => [6, 1, 6]) } });
    assert.strictEqual(L.GARDEN.TREE.branches, tree0, 'the same array');
    assert.deepStrictEqual(G.TREE.branches[3], [5.03, 2, 5]); assert.deepStrictEqual(G.EXITS[0], [20, 3, 20]); assert.deepStrictEqual(G.TREE.base, [5, 0, 5]);
    tips[3][0] = 99; assert.strictEqual(G.TREE.branches[3][0], 5.03, 'copied, not shared');
    new L.World({ scenario: 'winter', seed: 5, startHour: 7.4 }).advance(600, 1e9);   // and a world still runs on it
  } finally { L.setGarden(JSON.parse(old)); }
});

test('spook: a hand near a bird on the feeder or the tree sends it off; one far from it does not', () => {
  const w = new L.World({ scenario: 'winter', seed: 3, startHour: 10 });
  let b = null;
  for (let i = 0; i < 4000 && !b; i++) { w.advance(5, 1e9); b = w.nature.birds.find((q) => q.state === 'feed' || q.state === 'wait'); }
  assert.ok(b, 'a bird sits somewhere');
  assert.strictEqual(w.nature.spook(w.t, [b.pos[0] + 2, b.pos[1], b.pos[2]], 0.3), 0, 'a hand 2 m away');
  assert.strictEqual(w.nature.spook(w.t, b.pos.slice(), 0.3) >= 1, true, 'a hand at it');
  assert.strictEqual(b.state, 'fly');
});
