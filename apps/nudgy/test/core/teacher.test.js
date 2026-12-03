const test = require('node:test');
const assert = require('node:assert');
const N = require('../../core/index.js');

function runWith(sc, ctrl) {
  const { P, rng } = N.scenarios.suiteParams(sc);
  const L = N.scenarios.build(sc, P, rng, ctrl);
  const recs = [];
  const n = Math.round(sc.duration * 100);
  for (let k = 0; k < n; k++) recs.push(L.step());
  return { L, recs };
}

for (const sc of N.scenarios.suite()) {
  test(`teacher meets the suite expectation: ${sc.name}`, () => {
    const teacher = new N.Teacher();
    const { recs } = runWith(sc, teacher);
    const ev = teacher.events;
    const starts = ev.filter((e) => e.type === 'start');
    const stops = ev.filter((e) => e.type === 'stop');
    const desc = JSON.stringify(ev.map((e) => [e.t.toFixed(2), e.type, e.dir, e.cause]));
    if (sc.expect.start === 0) {
      assert.strictEqual(starts.length, 0, `unexpected start ${desc}`);
      assert.ok(recs.every((r) => r.dutyApplied === 0), 'motor stayed off');
      return;
    }
    assert.ok(starts.length >= 1, `no start ${desc}`);
    assert.strictEqual(starts[0].dir, sc.expect.start, desc);
    // the loco really moved in that direction
    const moved = recs.find((r) => r.t > starts[0].t + 1.2);
    assert.ok(moved && Math.sign(moved.truth.v) === sc.expect.start && Math.abs(moved.truth.v) > 0.04, `moving ${moved && moved.truth.v}`);
    if (sc.expect.stop) {
      assert.ok(stops.length >= 1 && stops[0].cause === sc.expect.stop, `stop ${desc}`);
    }
    if (sc.expect.noFalseStop) assert.ok(stops.every((e) => e.cause === 'timeout'), `false stop ${desc}`);
    if (sc.expect.stayStopped) assert.strictEqual(starts.length, 1, `restarted ${desc}`);
    if (sc.expect.restart) {
      assert.ok(starts.length >= 2 && starts[1].dir === sc.expect.restart, `restart ${desc}`);
    }
  });
}

test('random scenarios run and the teacher starts and stops in most of them', () => {
  let starts = 0, stops = 0;
  for (let s = 0; s < 12; s++) {
    const rng = N.rng(9000 + s);
    const P = N.params.randomize(rng);
    const sc = N.scenarios.random(rng, P);
    const teacher = new N.Teacher();
    const L = N.scenarios.build(sc, P, rng.fork(), teacher);
    for (let k = 0; k < sc.duration * 100; k++) L.step();
    starts += teacher.events.filter((e) => e.type === 'start').length;
    stops += teacher.events.filter((e) => e.type === 'stop').length;
    assert.ok(Number.isFinite(L.plant.x) && Number.isFinite(L.plant.wm), 'finite state');
  }
  assert.ok(starts >= 12 && stops >= 10, `starts ${starts} stops ${stops}`);
});

test('sync teacher (training only) gives up DRIVE when the toy is not actually driven', () => {
  const sc = N.scenarios.suite().find((s) => s.name.startsWith('slow push'));
  const lazy = { reset() {}, act() { return 0; } };            // a student that never drives
  const run = (sync) => {
    const { P, rng } = N.scenarios.suiteParams(sc);
    return N.metrics.runEpisode(sc, P, rng, lazy, { teacher: { sync } }).events;
  };
  const plain = run(false), synced = run(true);
  assert.ok(plain.length === 1 && plain[0].type === 'start', 'scoring teacher stays in DRIVE');
  const st = synced.find((e) => e.type === 'start'), sy = synced.find((e) => e.cause === 'sync');
  assert.ok(st && sy, JSON.stringify(synced));
  assert.ok(Math.abs(sy.t - st.t - 0.3) < 0.02, `sync after ${(sy.t - st.t).toFixed(2)} s`);
});
