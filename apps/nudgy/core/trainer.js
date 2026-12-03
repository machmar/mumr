// DAgger trainer, shared by the Node script (simulator/train/train.js) and the viewer's "Train live" button.
// It is a generator, so the browser can run it in small time slices without freezing the page.
//
// Iteration 0 rolls out the teacher. Iteration k rolls out the student in a fraction 1 - 0.5^k of the episodes and
// the teacher in the rest. Every visited state is labelled with the teacher's command (the teacher reads the ground
// truth; the student only sees speed / current / previous command). All data is aggregated and the GRU is trained
// with truncated BPTT (burn-in 100 steps without gradient, 100 with), Adam, gradient-norm clipping at 1, and a loss
// weight `weight` within 0.3 s of a teacher transition. After each iteration the student is scored on the fixed
// suite and `evalRandom` held-out random episodes; the best student is kept.
(function (N) {
  // One training episode -> sequences of (x, teacher label, weight), split where the MCU slept.
  // opts.forced: a forced-drive episode (scenarios.forced) instead of a DAgger rollout; opts.sync: the teacher's
  // training-only sync mode.
  function episodeData(student, useTeacher, seed, weight, opts = {}) {
    const rng = N.rng(seed);
    const P = N.params.randomize(rng, { soc: rng.uniform(0.15, 1) });
    const sc = opts.forced ? N.scenarios.forced(rng, P) : N.scenarios.random(rng, P);
    const ctrl = opts.forced ? N.scenarios.forcedController(sc) : useTeacher ? null : new N.NNController(student);
    const ep = N.metrics.runEpisode(sc, P, rng.fork(), ctrl, { teacher: { sync: opts.sync !== false },
      watch: opts.watch, kind: opts.forced ? 'forced' : useTeacher ? 'teacher' : 'network' });
    // Loss weights around every teacher transition. The teacher decides 20-150 ms after the physical event, often
    // before the motor signals show anything, so the exact switching instant is not learnable from the student's
    // inputs. "Don't care" window (weight 0) around the teacher's decision, then `weight` for 0.5 s after it:
    // the student is trained to make the right decision, not to guess the teacher's timing (latency is measured
    // separately by the metrics).
    const w = new Float64Array(ep.recs.length).fill(1);
    const idx = (t) => Math.max(0, Math.min(w.length - 1, Math.round(t * 100) - 1));
    const masks = [];
    for (const ev of ep.events) {
      if (ev.type === 'stop' && (ev.cause === 'timeout' || ev.cause === 'sync')) continue;
      const m0 = ev.type === 'stop' ? Math.min(ev.onset ?? ev.t, ev.t) - 0.02 : ev.t - 0.10;
      masks.push([idx(m0), idx(ev.t + 0.10)]);
      for (let i = idx(ev.t + 0.10); i <= idx(ev.t + 0.6); i++) w[i] = weight;
    }
    for (const [a, b] of masks) for (let i = a; i <= b; i++) w[i] = 0;
    // Auxiliary target (training only, see GRU nAux): "lifted for >= 150 ms" while the motor is driven. It is masked
    // (NaN) when the motor is off (a lift cannot be felt then) and during the first 150 ms of a lift.
    const segs = [];
    let cur = null, liftN = 0;
    const flush = () => { if (cur && cur.Y.length >= 60) segs.push({ X: Float64Array.from(cur.X), Y: Float64Array.from(cur.Y), W: Float64Array.from(cur.W), A: Float64Array.from(cur.A), teacher: useTeacher }); cur = null; };
    ep.recs.forEach((r, i) => {
      liftN = r.truth.lifted ? liftN + 1 : 0;
      if (r.asleep) { flush(); return; }
      if (!cur) cur = { X: [], Y: [], W: [], A: [] };
      cur.X.push(r.x[0], r.x[1], r.x[2]); cur.Y.push(r.ut); cur.W.push(w[i]);
      cur.A.push(r.uApplied === 0 ? NaN : liftN >= 15 ? 1 : liftN > 0 ? NaN : 0);
    });
    flush();
    return { segs, steps: ep.recs.length };
  }

  // One Adam update on a minibatch of BATCH windows drawn from `data`. Returns the weighted MSE.
  function update(g, data, cum, tot, lr, rng, st) {
    const P = g.nParams, BURN = 100, WIN = 100, BATCH = 16;
    const grad = st.grad || (st.grad = new Float64Array(P));
    const m = st.m || (st.m = new Float64Array(P)), v = st.v || (st.v = new Float64Array(P));
    grad.fill(0);
    let L = 0, Wsum = 0;
    for (let b = 0; b < BATCH; b++) {
      const u = rng.uniform(0, tot);
      let lo = 0, hi = cum.length - 1;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (cum[mid] < u) lo = mid + 1; else hi = mid; }
      const s = data[lo], T = s.Y.length;
      const start = rng.int(0, Math.max(0, T - WIN));
      const h = g.zeroState();
      for (let t = Math.max(0, start - BURN); t < start; t++) g.step([s.X[3 * t], s.X[3 * t + 1], s.X[3 * t + 2]], h);
      const len = Math.min(WIN, T - start);
      const c = g.forwardSeq(s.X.subarray(3 * start, 3 * (start + len)), h, len);
      const dY = new Float64Array(len);
      for (let t = 0; t < len; t++) {
        const e = c.ys[t] - s.Y[start + t], w = s.W[start + t];
        dY[t] = w * e; L += w * e * e; Wsum += w;
      }
      let dA = null;
      if (g.nAux && s.A) {
        dA = new Float64Array(len);
        for (let t = 0; t < len; t++) {
          const a = s.A[start + t];
          if (a === a) { dA[t] = st.auxWeight * (c.as[t] - 0.8 * a); Wsum += st.auxWeight; }   // a === a: not NaN
        }
      }
      g.backwardSeq(c, dY, grad, dA);
    }
    Wsum = Math.max(Wsum, 1);
    let gn = 0;
    for (let i = 0; i < P; i++) { grad[i] /= Wsum; gn += grad[i] * grad[i]; }
    const clip = Math.sqrt(gn) > 1 ? 1 / Math.sqrt(gn) : 1;
    st.t = (st.t || 0) + 1;
    const b1 = 0.9, b2 = 0.999, c1 = 1 - b1 ** st.t, c2 = 1 - b2 ** st.t;
    for (let i = 0; i < P; i++) {
      const gi = grad[i] * clip;
      m[i] = b1 * m[i] + (1 - b1) * gi; v[i] = b2 * v[i] + (1 - b2) * gi * gi;
      g.params[i] -= lr * (m[i] / c1) / (Math.sqrt(v[i] / c2) + 1e-8);
    }
    return L / Wsum;
  }

  function score(r) {
    const x = r.random;
    return r.suitePassed + (x.pass ? 5 : 0) - 20 * x.missedPushRate - x.falseStartsPerMin - 2 * x.falseStopsPerMin
      - 10 * Math.max(0, (x.stopP95 ?? 0) - N.metrics.THRESHOLDS.stopP95);
  }

  // Suite + random evaluation as a generator (one episode per yield).
  function* evaluate(makeCtrl, nRandom, watch) {
    const results = [], evs = [], evR = [];
    for (const sc of N.scenarios.suite()) {
      const { P, rng } = N.scenarios.suiteParams(sc);
      const ep = N.metrics.runEpisode(sc, P, rng, makeCtrl(), { watch, kind: 'test' });
      results.push(N.metrics.checkSuite(sc, ep));
      evs.push(N.metrics.evaluate(ep));
      yield { phase: 'eval', done: results.length };
    }
    for (let i = 0; i < nRandom; i++) {
      const rng = N.rng(777000 + i);
      const P = N.params.randomize(rng);
      const sc = N.scenarios.random(rng, P);
      evR.push(N.metrics.evaluate(N.metrics.runEpisode(sc, P, rng.fork(), makeCtrl(), { watch, kind: 'test' })));
      yield { phase: 'eval', done: results.length + i + 1 };
    }
    return { suite: results, suitePassed: results.filter((r) => r.pass).length, suiteTotal: results.length,
      suiteMetrics: N.metrics.summarize(N.metrics.merge(evs)), random: N.metrics.summarize(N.metrics.merge(evR)), randomEpisodes: nRandom };
  }

  class Trainer {
    constructor(o = {}) {
      this.o = Object.assign({ H: 12, seed: 1, iters: 10, episodes: 200, updates: 3000, weight: 5, evalRandom: 30, lr: 3e-3,
        teacherWeight: 0.25, aux: false, auxWeight: 2, sync: true, forced: 0, fresh: false, maxSteps: Infinity }, o);
      // o.spec: any workbench network (simulator/core/nets.js); without it, a 1-layer GRU of o.H units
      const spec = Object.assign({ type: 'gru', layers: [this.o.H] }, o.spec || {}, { nAux: this.o.aux ? 1 : 0 });
      this.student = o.gru ? o.gru.clone() : N.nets.create(spec, this.o.seed);
      this.data = []; this.steps = 0; this.keptSteps = 0;
      this.history = []; this.best = null; this.lossCurve = [];
      this.rng = N.rng(this.o.seed * 7919);
      this.adam = { auxWeight: this.o.auxWeight };
    }
    // o.gru: start from these weights (DAgger with the student from iteration 0); with o.fresh they are treated as
    // untrained (iteration 0 = teacher rollouts and twice the updates). o.maxSteps caps the aggregated data (oldest
    // segments are dropped first), so long runs in the browser don't grow without bound.
    *run(onIter) {
      const o = this.o, fresh = !o.gru || o.fresh;
      const keep = (segs) => {
        for (const sg of segs) { this.data.push(sg); this.keptSteps += sg.Y.length; }
        while (this.keptSteps > o.maxSteps && this.data.length > 1) this.keptSteps -= this.data.shift().Y.length;
      };
      for (let it = 0; it < o.iters; it++) {
        this.iter = it;
        const beta = it === 0 && fresh ? 1 : 0.5 ** (fresh ? it : it + 1);
        let teacherEps = 0;
        for (let e = 0; e < o.episodes; e++) {
          const seed = o.seed * 1000003 + it * 10007 + e;
          const useTeacher = N.rng(seed ^ 0x5bd1e995).next() < beta;
          if (useTeacher) teacherEps++;
          const d = episodeData(this.student, useTeacher, seed, o.weight, { sync: o.sync, watch: o.watch });
          keep(d.segs); this.steps += d.steps;
          yield { phase: 'collect', iter: it, done: e + 1, of: o.episodes + o.forced };
        }
        for (let e = 0; e < o.forced; e++) {
          const d = episodeData(null, false, o.seed * 1000003 + it * 10007 + 5000 + e, o.weight, { forced: true, sync: o.sync, watch: o.watch });
          keep(d.segs); this.steps += d.steps;
          yield { phase: 'collect', iter: it, done: o.episodes + e + 1, of: o.episodes + o.forced };
        }
        // Teacher-driven segments are sampled less: in them the previous command x2 equals the previous label, so
        // "copy x2" fits them almost perfectly and they teach nothing about when to stop (teacherWeight 1 = old way).
        const cum = []; let tot = 0;
        for (const s of this.data) { tot += s.Y.length * (s.teacher ? o.teacherWeight : 1); cum.push(tot); }
        const nUpd = it === 0 && fresh ? o.updates * 2 : o.updates;
        const lr0 = Math.max(o.lr / 10, o.lr * 0.7 ** it);
        let lossSum = 0, lossN = 0;
        for (let u = 0; u < nUpd; u++) {
          const lr = lr0 * (0.3 + 0.7 * (1 - u / nUpd));
          const L = update(this.student, this.data, cum, tot, lr, this.rng, this.adam);
          lossSum += L; lossN++;
          if (u % 25 === 24) { this.lossCurve.push(lossSum / lossN); yield { phase: 'train', iter: it, done: u + 1, of: nUpd, loss: lossSum / lossN }; }
        }
        const snap = this.student.clone();
        const res = yield* evaluate(() => new N.NNController(snap.clone()), o.evalRandom, o.watch);
        const sc = score(res);
        const rec = { iter: it, beta, teacherEps, dataMin: this.steps / 6000, loss: lossSum / lossN, lr: lr0, score: sc,
          suitePassed: res.suitePassed, suiteTotal: res.suiteTotal, random: res.random, failed: res.suite.filter((s) => !s.pass).map((s) => `${s.name}: ${s.why.join(', ')}`) };
        this.history.push(rec);
        if (!this.best || sc > this.best.score) this.best = { score: sc, iter: it, gru: snap, res };
        if (onIter) onIter(rec, this.best);
        yield { phase: 'iter', iter: it, rec };
      }
      return this.best;
    }
  }

  N.trainer = { episodeData, update, evaluate, score, Trainer };
})(typeof module !== 'undefined' ? (module.exports = require('./ns.js')) : (globalThis.NUDGY = globalThis.NUDGY || {}));
