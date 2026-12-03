const test = require('node:test');
const assert = require('node:assert');
const N = require('../../core/index.js');

// Central finite differences against backwardSeq, incl. the aux head, starting from a non-zero state.
function gradCheck(spec, seed) {
  const g = new N.Net(spec, seed);
  const rng = N.rng(seed + 100);
  const T = 12;
  const X = new Float64Array(T * 3).map(() => rng.uniform(-1, 1));
  const Y = new Float64Array(T).map(() => rng.uniform(-0.5, 0.5));
  const A = new Float64Array(T * g.nAux).map(() => rng.uniform(-0.5, 0.5));
  const s0 = g.zeroState();
  for (let k = 0; k < 4; k++) g.step([rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1)], s0);
  const loss = () => {
    const c = g.forwardSeq(X, s0, T);
    let L = 0;
    for (let t = 0; t < T; t++) L += 0.5 * (c.ys[t] - Y[t]) ** 2;
    for (let k = 0; k < A.length; k++) L += 0.5 * (c.as[k] - A[k]) ** 2;
    return { L, c };
  };
  const { c } = loss();
  const dY = new Float64Array(T).map((_, t) => c.ys[t] - Y[t]);
  const dA = new Float64Array(A.length).map((_, k) => c.as[k] - A[k]);
  const grad = new Float64Array(g.nParams);
  g.backwardSeq(c, dY, grad, g.nAux ? dA : undefined);
  let worst = 0;
  for (let i = 0; i < g.nParams; i++) {
    const p0 = g.params[i], e = 1e-6;
    g.params[i] = p0 + e; const Lp = loss().L;
    g.params[i] = p0 - e; const Lm = loss().L;
    g.params[i] = p0;
    const num = (Lp - Lm) / (2 * e);
    // relative error, floored at 1e-4 so gradients of ~1e-6 (agreeing to 4 digits) do not count as failures
    worst = Math.max(worst, Math.abs(num - grad[i]) / Math.max(1e-4, Math.abs(num) + Math.abs(grad[i])));
  }
  return worst;
}

for (const spec of [
  { type: 'gru', layers: [5, 4] }, { type: 'lstm', layers: [5] }, { type: 'lstm', layers: [4, 3] },
  { type: 'rnn', layers: [6] }, { type: 'rnn', layers: [4, 4, 3] }, { type: 'mlp', layers: [6], window: 3 },
  { type: 'mlp', layers: [5, 4], window: 2 }, { type: 'gru', layers: [4], nAux: 1 }, { type: 'lstm', layers: [3, 3], nAux: 1 },
]) {
  test(`BPTT gradient matches finite differences: ${N.nets.describe(spec)}${spec.nAux ? ' + aux' : ''}`, () => {
    const worst = gradCheck(spec, 5);
    assert.ok(worst < 1e-5, `worst relative error ${worst}`);
  });
}

test('step() and forwardSeq() agree for every type', () => {
  for (const spec of [{ type: 'gru', layers: [6, 5] }, { type: 'lstm', layers: [6, 4] }, { type: 'rnn', layers: [7] }, { type: 'mlp', layers: [8, 4], window: 5 }]) {
    const g = new N.Net(spec, 3);
    const rng = N.rng(8);
    const T = 25;
    const X = new Float64Array(T * 3).map(() => rng.uniform(-1, 1));
    const c = g.forwardSeq(X, g.zeroState(), T);
    const s = g.zeroState();
    for (let t = 0; t < T; t++) assert.ok(Math.abs(g.step([X[3 * t], X[3 * t + 1], X[3 * t + 2]], s) - c.ys[t]) < 1e-12, `${spec.type} t ${t}`);
  }
});

test('a 1-layer Net GRU is N.GRU: same parameter layout, same init, same outputs', () => {
  const a = new N.Net({ type: 'gru', layers: [9] }, 4), b = new N.GRU({ nIn: 3, nH: 9, seed: 4 });
  assert.strictEqual(a.nParams, b.nParams);
  for (let i = 0; i < a.nParams; i++) assert.strictEqual(a.params[i], b.params[i]);
  const rng = N.rng(1), sa = a.zeroState(), sb = b.zeroState();
  for (let t = 0; t < 40; t++) {
    const x = [rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1)];
    assert.ok(Math.abs(a.step(x, sa) - b.step(x, sb)) < 1e-14);
  }
  assert.ok(N.nets.create({ type: 'gru', layers: [9] }, 4) instanceof N.GRU);
  assert.ok(N.nets.create({ type: 'gru', layers: [9, 4] }, 4) instanceof N.Net);
});

test('workbench file round trip carries the layout; plain GRU JSON still loads', () => {
  const g = new N.Net({ type: 'lstm', layers: [7, 5] }, 2);
  const f = JSON.parse(JSON.stringify(N.nets.toFile(g, { name: 'test' })));
  const h = N.nets.fromJSON(f);
  assert.deepStrictEqual(h.spec, g.spec);
  assert.deepStrictEqual(Array.from(h.params), Array.from(g.params));
  const gru = new N.GRU({ nIn: 3, nH: 6, seed: 1 });
  const back = N.nets.fromJSON(JSON.parse(JSON.stringify(gru.toJSON())));
  assert.ok(back instanceof N.GRU);
  const viaFile = N.nets.fromJSON(JSON.parse(JSON.stringify(N.nets.toFile(gru))));
  assert.ok(viaFile instanceof N.GRU && viaFile.nH === 6);
});

test('cost estimate matches the shipped GRU-12 size test (723 B model, 4 556 B flash)', () => {
  const c = N.nets.cost({ type: 'gru', layers: [12] });
  assert.strictEqual(c.params, 601);
  assert.strictEqual(c.bytes, 723);
  assert.strictEqual(c.macs, 552);
  assert.strictEqual(c.flashTotal, 4556);
});

test('the trainer trains every type (one short iteration, loss falls)', () => {
  for (const spec of [{ type: 'lstm', layers: [6] }, { type: 'mlp', layers: [8], window: 4 }, { type: 'gru', layers: [5, 4] }]) {
    const tr = new N.trainer.Trainer({ spec, seed: 3, iters: 1, episodes: 3, forced: 2, updates: 50, evalRandom: 0, weight: 10 });
    const gen = tr.run();
    let r = gen.next();
    while (!r.done) r = gen.next();
    assert.ok(tr.lossCurve.length >= 2, 'loss recorded');
    assert.ok(tr.lossCurve[tr.lossCurve.length - 1] < tr.lossCurve[0], `${spec.type}: loss ${tr.lossCurve[0]} -> ${tr.lossCurve[tr.lossCurve.length - 1]}`);
    assert.deepStrictEqual(N.nets.specOf(r.value.gru).layers, spec.layers);
  }
});

test('runner: train, pause, snapshot mid-run, resume to the end, test the result', async () => {
  const msgs = [];
  const r = N.runner((m) => msgs.push(m), 20);
  const wait = async (pred, ms = 120000) => { const t0 = Date.now(); while (!msgs.some(pred)) { if (Date.now() - t0 > ms) throw new Error('timeout'); await new Promise((res) => setTimeout(res, 5)); } return msgs.find(pred); };
  const net = N.nets.toFile(N.nets.create({ type: 'rnn', layers: [6] }, 2));
  r.handle({ cmd: 'train', net, opts: { iters: 1, episodes: 2, forced: 1, updates: 30, evalRandom: 0, fresh: true, seed: 2 }, view: true });
  await wait((m) => m.type === 'progress');
  r.handle({ cmd: 'pause' });
  await wait((m) => m.type === 'paused');
  r.handle({ cmd: 'snapshot', which: 'latest' });
  const snap = await wait((m) => m.type === 'snapshot');
  assert.deepStrictEqual(snap.net.spec.layers, [6]);
  assert.strictEqual(snap.net.spec.type, 'rnn');
  r.handle({ cmd: 'resume' });
  const it = await wait((m) => m.type === 'iter');
  await wait((m) => m.type === 'done');
  assert.ok(it.latest && it.best && it.rec.suiteTotal === N.scenarios.suite().length);
  const views = msgs.filter((m) => m.type === 'view');
  assert.ok(views.length > 0 && views.some((m) => m.ep.kind && m.ep.obstacles), 'training view snapshots with the episode world');
  assert.ok(views.every((m) => typeof m.x === 'number' && typeof m.simSec === 'number' && [-1, 0, 1].includes(m.u)));
  r.handle({ cmd: 'eval', net: it.best, nRandom: 1, id: 7 });
  const ev = await wait((m) => m.type === 'evalDone');
  assert.strictEqual(ev.id, 7);
  assert.strictEqual(ev.res.suiteTotal, N.scenarios.suite().length);
  assert.ok(!msgs.some((m) => m.type === 'error'), JSON.stringify(msgs.find((m) => m.type === 'error')));
});
