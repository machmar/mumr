const test = require('node:test');
const assert = require('node:assert');
const N = require('../../core/index.js');

function lossOf(g, X, Y, h0) {
  const c = g.forwardSeq(X, h0);
  let L = 0;
  for (let t = 0; t < c.T; t++) L += 0.5 * (c.ys[t] - Y[t]) ** 2;
  return { L, c };
}

test('BPTT gradient matches central finite differences', () => {
  const g = new N.GRU({ nIn: 3, nH: 6, seed: 3 });
  const rng = N.rng(11);
  const T = 20;
  const X = new Float64Array(T * 3).map(() => rng.uniform(-1, 1));
  const Y = new Float64Array(T).map(() => rng.uniform(-0.5, 0.5));
  const h0 = new Float64Array(6).map(() => rng.uniform(-0.3, 0.3));
  const { c } = lossOf(g, X, Y, h0);
  const dY = new Float64Array(T);
  for (let t = 0; t < T; t++) dY[t] = c.ys[t] - Y[t];
  const grad = new Float64Array(g.nParams);
  g.backwardSeq(c, dY, grad);
  let worst = 0;
  for (let i = 0; i < g.nParams; i++) {
    const p0 = g.params[i], e = 1e-6;
    g.params[i] = p0 + e; const Lp = lossOf(g, X, Y, h0).L;
    g.params[i] = p0 - e; const Lm = lossOf(g, X, Y, h0).L;
    g.params[i] = p0;
    const num = (Lp - Lm) / (2 * e);
    const rel = Math.abs(num - grad[i]) / Math.max(1e-6, Math.abs(num) + Math.abs(grad[i]));
    worst = Math.max(worst, rel);
  }
  assert.ok(worst < 1e-5, `worst relative error ${worst}`);
});

test('BPTT gradient with an auxiliary head matches finite differences', () => {
  const g = new N.GRU({ nIn: 3, nH: 5, seed: 9, nAux: 1 });
  const rng = N.rng(12);
  const T = 15;
  const X = new Float64Array(T * 3).map(() => rng.uniform(-1, 1));
  const Y = new Float64Array(T).map(() => rng.uniform(-0.5, 0.5));
  const A = new Float64Array(T).map(() => rng.uniform(-0.5, 0.5));
  const loss = () => { const c = g.forwardSeq(X, g.zeroState()); let L = 0; for (let t = 0; t < T; t++) L += 0.5 * (c.ys[t] - Y[t]) ** 2 + 0.5 * (c.as[t] - A[t]) ** 2; return { L, c }; };
  const { c } = loss();
  const dY = new Float64Array(T), dA = new Float64Array(T);
  for (let t = 0; t < T; t++) { dY[t] = c.ys[t] - Y[t]; dA[t] = c.as[t] - A[t]; }
  const grad = new Float64Array(g.nParams);
  g.backwardSeq(c, dY, grad, dA);
  let worst = 0;
  for (let i = 0; i < g.nParams; i++) {
    const p0 = g.params[i], e = 1e-6;
    g.params[i] = p0 + e; const Lp = loss().L; g.params[i] = p0 - e; const Lm = loss().L; g.params[i] = p0;
    const num = (Lp - Lm) / (2 * e);
    worst = Math.max(worst, Math.abs(num - grad[i]) / Math.max(1e-6, Math.abs(num) + Math.abs(grad[i])));
  }
  assert.ok(worst < 1e-5, `worst ${worst}`);
  // the aux head does not change the main output
  const g0 = N.GRU.fromJSON({ nIn: 3, nH: 5, params: Array.from(g.params.subarray(0, g.off.Wa)) });
  const h0 = g0.zeroState(), h1 = g.zeroState();
  for (let t = 0; t < T; t++) assert.strictEqual(g0.step([X[3 * t], X[3 * t + 1], X[3 * t + 2]], h0), g.step([X[3 * t], X[3 * t + 1], X[3 * t + 2]], h1));
});

test('step() and forwardSeq() agree', () => {
  const g = new N.GRU({ nIn: 3, nH: 8, seed: 5 });
  const rng = N.rng(2);
  const T = 30;
  const X = new Float64Array(T * 3).map(() => rng.uniform(-1, 1));
  const c = g.forwardSeq(X, g.zeroState());
  const h = g.zeroState();
  for (let t = 0; t < T; t++) {
    const y = g.step([X[3 * t], X[3 * t + 1], X[3 * t + 2]], h);
    assert.ok(Math.abs(y - c.ys[t]) < 1e-12);
  }
});

test('learns a latch (on after an "on" pulse, off after an "off" pulse)', () => {
  const g = new N.GRU({ nIn: 3, nH: 8, seed: 7 });
  const rng = N.rng(4);
  const mk = () => {
    const T = 60, X = new Float64Array(T * 3), Y = new Float64Array(T);
    let s = 0;
    for (let t = 0; t < T; t++) {
      const u = rng.next();
      if (u < 0.06) { X[3 * t] = 1; s = 0.5; } else if (u < 0.12) { X[3 * t + 1] = 1; s = 0; }
      X[3 * t + 2] = rng.uniform(-0.1, 0.1);
      Y[t] = s;
    }
    return { X, Y };
  };
  const data = Array.from({ length: 40 }, mk);
  const m = new Float64Array(g.nParams), v = new Float64Array(g.nParams);
  let lr = 0.02, final = 1;
  for (let ep = 0; ep < 300; ep++) {
    const grad = new Float64Array(g.nParams);
    let L = 0, n = 0;
    for (const { X, Y } of data) {
      const c = g.forwardSeq(X, g.zeroState());
      const dY = new Float64Array(c.T);
      for (let t = 0; t < c.T; t++) { dY[t] = c.ys[t] - Y[t]; L += dY[t] ** 2; n++; }
      g.backwardSeq(c, dY, grad);
    }
    for (let i = 0; i < g.nParams; i++) {
      const gi = grad[i] / n;
      m[i] = 0.9 * m[i] + 0.1 * gi; v[i] = 0.999 * v[i] + 0.001 * gi * gi;
      g.params[i] -= lr * (m[i] / (1 - 0.9 ** (ep + 1))) / (Math.sqrt(v[i] / (1 - 0.999 ** (ep + 1))) + 1e-8);
    }
    final = L / n;
  }
  assert.ok(final < 2e-3, `final MSE ${final}`);
});
