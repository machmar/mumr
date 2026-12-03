// Workbench networks: GRU, LSTM, simple RNN (Elman) or an MLP over a window of past inputs, 1-3 stacked layers of
// 2-64 units, a dense tanh output (the drive command) and optional auxiliary heads (training only). Same interface as
// N.GRU (zeroState, step, forwardSeq, backwardSeq, toJSON, clone, nParams, params), so the trainer, the metrics and
// the viewer take either. A 1-layer GRU is always created as N.GRU: that is the int8 / C firmware path, and its
// parameter layout is the same as a Net GRU layer's (W = [Wz; Wr; Wn], U = [Uz; Ur; Un], b = [bz, br, bnx], bh = bnh).
//
// Layer equations (u = the layer's input, h = its previous state):
//   gru : z = σ(Wz u + Uz h + bz), r = σ(Wr u + Ur h + br), n = tanh(Wn u + bnx + r ⊙ (Un h + bnh)), h' = (1-z) n + z h
//   lstm: i, f, o = σ(W· u + U· h + b·), g = tanh(Wg u + Ug h + bg), c' = f c + i g, h' = o tanh(c')
//   rnn : h' = tanh(W u + U h + b)
//   mlp : h' = tanh(W u + b); the first layer's u is the last `window` input vectors, newest first (no memory else)
// Output: y = tanh(Wo · h_top + bo).
(function (N) {
  const sig = (v) => 1 / (1 + Math.exp(-v));
  const TYPES = {
    gru: { label: 'GRU', gates: ['z', 'r', 'n'], names: ['update', 'reset', 'candidate'], rec: true },
    lstm: { label: 'LSTM', gates: ['i', 'f', 'g', 'o'], names: ['input', 'forget', 'candidate', 'output'], rec: true },
    rnn: { label: 'RNN (Elman)', gates: ['h'], names: ['state'], rec: true },
    mlp: { label: 'MLP over a window', gates: ['h'], names: ['unit'], rec: false },
  };
  const LIMITS = { layers: 3, unitsMin: 2, unitsMax: 64, windowMax: 25 };
  const clampI = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(+v || lo)));

  function normSpec(s = {}) {
    const type = TYPES[s.type] ? s.type : 'gru';
    const layers = (s.layers && s.layers.length ? s.layers : [12]).slice(0, LIMITS.layers)
      .map((h) => clampI(h, LIMITS.unitsMin, LIMITS.unitsMax));
    return { type, layers, nIn: s.nIn || 3, window: type === 'mlp' ? clampI(s.window || 8, 1, LIMITS.windowMax) : 1, nAux: s.nAux || 0 };
  }

  class Net {
    constructor(spec, seed = 1) {
      this.spec = normSpec(spec);
      const { type, layers, nIn, window, nAux } = this.spec;
      const T = TYPES[type], G = T.gates.length;
      this.type = type; this.nIn = nIn; this.nAux = nAux;
      this.L = [];
      let o = 0, I = nIn * window;
      for (const H of layers) {
        const l = { I, H, G, W: o };
        o += G * H * I;
        if (T.rec) { l.U = o; o += G * H * H; }
        l.b = o; o += G * H;
        if (type === 'gru') { l.bh = o; o += H; }
        l.end = o;
        this.L.push(l);
        I = H;
      }
      this.Htop = I;
      this.off = { Wo: o, bo: o + I, Wa: o + I + 1, ba: o + I + 1 + nAux * I };
      o += I + 1 + nAux * I + nAux;
      this.nParams = o;
      this.params = new Float64Array(o);
      // init: uniform +-1/sqrt(H) per layer (the same draw order as N.GRU for a 1-layer GRU)
      const rng = N.rng(seed);
      let k = 0;
      for (const l of this.L) { const a = 1 / Math.sqrt(l.H); for (; k < l.end; k++) this.params[k] = rng.uniform(-a, a); }
      const a = 1 / Math.sqrt(this.Htop);
      for (; k < o; k++) this.params[k] = rng.uniform(-a, a);
      for (const l of this.L) {
        if (type === 'gru') for (let i = 0; i < l.H; i++) this.params[l.b + i] = 1.0;          // z: start by remembering
        if (type === 'lstm') for (let i = 0; i < l.H; i++) this.params[l.b + l.H + i] = 1.0;   // f: start by remembering
      }
      this.params[this.off.bo] = 0;
      this.traceOn = false;
    }

    zeroState() {
      return { h: this.L.map((l) => new Float64Array(l.H)), c: this.type === 'lstm' ? this.L.map((l) => new Float64Array(l.H)) : null,
        win: this.type === 'mlp' ? new Float64Array(this.nIn * this.spec.window) : null };
    }
    cloneState(s) {
      return { h: s.h.map((v) => Float64Array.from(v)), c: s.c ? s.c.map((v) => Float64Array.from(v)) : null, win: s.win ? Float64Array.from(s.win) : null };
    }

    // One layer, one step. u: input (I), hp/cp: previous state, out: {h, c, g (G*H gate values), ah (gru: Un h + bnh)}.
    _cell(l, u, hp, cp, out) {
      const p = this.params, { I, H } = l, ty = this.type;
      const { h, c, g, ah } = out;
      for (let i = 0; i < H; i++) {
        if (ty === 'gru') {
          let az = p[l.b + i], ar = p[l.b + H + i], an = p[l.b + 2 * H + i], aH = p[l.bh + i];
          const w0 = l.W + i * I, w1 = l.W + (H + i) * I, w2 = l.W + (2 * H + i) * I;
          for (let j = 0; j < I; j++) { const uj = u[j]; az += p[w0 + j] * uj; ar += p[w1 + j] * uj; an += p[w2 + j] * uj; }
          const u0 = l.U + i * H, u1 = l.U + (H + i) * H, u2 = l.U + (2 * H + i) * H;
          for (let j = 0; j < H; j++) { const hj = hp[j]; az += p[u0 + j] * hj; ar += p[u1 + j] * hj; aH += p[u2 + j] * hj; }
          const z = sig(az), r = sig(ar), n = Math.tanh(an + r * aH);
          g[i] = z; g[H + i] = r; g[2 * H + i] = n; ah[i] = aH;
          h[i] = (1 - z) * n + z * hp[i];
        } else if (ty === 'lstm') {
          let a0 = p[l.b + i], a1 = p[l.b + H + i], a2 = p[l.b + 2 * H + i], a3 = p[l.b + 3 * H + i];
          const w0 = l.W + i * I, w1 = l.W + (H + i) * I, w2 = l.W + (2 * H + i) * I, w3 = l.W + (3 * H + i) * I;
          for (let j = 0; j < I; j++) { const uj = u[j]; a0 += p[w0 + j] * uj; a1 += p[w1 + j] * uj; a2 += p[w2 + j] * uj; a3 += p[w3 + j] * uj; }
          const u0 = l.U + i * H, u1 = l.U + (H + i) * H, u2 = l.U + (2 * H + i) * H, u3 = l.U + (3 * H + i) * H;
          for (let j = 0; j < H; j++) { const hj = hp[j]; a0 += p[u0 + j] * hj; a1 += p[u1 + j] * hj; a2 += p[u2 + j] * hj; a3 += p[u3 + j] * hj; }
          const ig = sig(a0), fg = sig(a1), gg = Math.tanh(a2), og = sig(a3);
          g[i] = ig; g[H + i] = fg; g[2 * H + i] = gg; g[3 * H + i] = og;
          c[i] = fg * cp[i] + ig * gg;
          h[i] = og * Math.tanh(c[i]);
        } else {
          let s = p[l.b + i];
          const w = l.W + i * I;
          for (let j = 0; j < I; j++) s += p[w + j] * u[j];
          if (ty === 'rnn') { const uo = l.U + i * H; for (let j = 0; j < H; j++) s += p[uo + j] * hp[j]; }
          h[i] = Math.tanh(s); g[i] = h[i];
        }
      }
    }

    _pushWindow(win, x) {
      const nI = this.nIn;
      win.copyWithin(nI, 0, win.length - nI);
      for (let j = 0; j < nI; j++) win[j] = x[j];
    }

    // One step: x (array nIn), s (state from zeroState(), updated in place). Returns y.
    // With traceOn, this.trace[l] = {u, hp, g, h, c} of the last step (for the viewer's network diagram).
    step(x, s) {
      const p = this.params;
      if (!this._scr) this._scr = this.L.map((l) => ({ h: new Float64Array(l.H), c: new Float64Array(l.H), g: new Float64Array(l.G * l.H), ah: new Float64Array(l.H) }));
      let u = x;
      if (this.type === 'mlp') { this._pushWindow(s.win, x); u = s.win; }
      if (this.traceOn && !this.trace) this.trace = this.L.map((l) => ({ u: new Float64Array(l.I), hp: new Float64Array(l.H), g: null, h: null, c: null }));
      for (let li = 0; li < this.L.length; li++) {
        const l = this.L[li], o = this._scr[li];
        if (this.traceOn) { this.trace[li].u.set(u); this.trace[li].hp.set(s.h[li]); }
        this._cell(l, u, s.h[li], s.c ? s.c[li] : null, o);
        s.h[li].set(o.h);
        if (s.c) s.c[li].set(o.c);
        if (this.traceOn) { const t = this.trace[li]; t.g = o.g; t.h = s.h[li]; t.c = s.c ? s.c[li] : null; }
        u = s.h[li];
      }
      let yo = p[this.off.bo];
      const hT = s.h[this.L.length - 1];
      for (let i = 0; i < this.Htop; i++) yo += p[this.off.Wo + i] * hT[i];
      return Math.tanh(yo);
    }

    // Sequence forward from state s0 (not modified). Returns a cache for backwardSeq.
    forwardSeq(X, s0, T) {
      const nI = this.nIn;
      T = T || X.length / nI;
      const s = this.cloneState(s0 && s0.h ? s0 : this.zeroState());
      const c = { T, ys: new Float64Array(T), as: new Float64Array(T * this.nAux), lay: [] };
      for (const l of this.L) {
        c.lay.push({ u: new Float64Array(T * l.I), hp: new Float64Array(T * l.H), cp: this.type === 'lstm' ? new Float64Array(T * l.H) : null,
          g: new Float64Array(T * l.G * l.H), ah: this.type === 'gru' ? new Float64Array(T * l.H) : null,
          h: new Float64Array(T * l.H), cc: this.type === 'lstm' ? new Float64Array(T * l.H) : null });
      }
      const scr = this.L.map((l) => ({ h: new Float64Array(l.H), c: new Float64Array(l.H), g: new Float64Array(l.G * l.H), ah: new Float64Array(l.H) }));
      const p = this.params, Lt = this.L.length;
      for (let t = 0; t < T; t++) {
        const x = X.subarray(nI * t, nI * t + nI);
        let u = x;
        if (this.type === 'mlp') { this._pushWindow(s.win, x); u = s.win; }
        for (let li = 0; li < Lt; li++) {
          const l = this.L[li], cl = c.lay[li], o = scr[li];
          cl.u.set(u, t * l.I); cl.hp.set(s.h[li], t * l.H);
          if (cl.cp) cl.cp.set(s.c[li], t * l.H);
          this._cell(l, u, s.h[li], s.c ? s.c[li] : null, o);
          s.h[li].set(o.h); if (s.c) s.c[li].set(o.c);
          cl.g.set(o.g, t * l.G * l.H); cl.h.set(o.h, t * l.H);
          if (cl.ah) cl.ah.set(o.ah, t * l.H);
          if (cl.cc) cl.cc.set(o.c, t * l.H);
          u = s.h[li];
        }
        const hT = s.h[Lt - 1];
        let yo = p[this.off.bo];
        for (let i = 0; i < this.Htop; i++) yo += p[this.off.Wo + i] * hT[i];
        c.ys[t] = Math.tanh(yo);
        for (let k = 0; k < this.nAux; k++) {
          let a = p[this.off.ba + k];
          for (let i = 0; i < this.Htop; i++) a += p[this.off.Wa + k * this.Htop + i] * hT[i];
          c.as[t * this.nAux + k] = Math.tanh(a);
        }
      }
      return c;
    }

    // Backward through time. dY: dLoss/dy per step; dA (optional): dLoss/da for the aux heads. Accumulates into grad.
    backwardSeq(c, dY, grad, dA) {
      const p = this.params, Lt = this.L.length, T = c.T, ty = this.type, Ht = this.Htop;
      const dhNext = this.L.map((l) => new Float64Array(l.H));
      const dcNext = ty === 'lstm' ? this.L.map((l) => new Float64Array(l.H)) : null;
      const da = this.L.map((l) => new Float64Array(l.G * l.H));
      const dah = this.L.map((l) => new Float64Array(l.H));
      const du = this.L.map((l) => new Float64Array(l.I));
      const dh = this.L.map((l) => new Float64Array(l.H));
      for (let t = T - 1; t >= 0; t--) {
        // head
        const top = c.lay[Lt - 1], hT = top.h.subarray(t * Ht, t * Ht + Ht);
        const dT = dh[Lt - 1];
        dT.set(dhNext[Lt - 1]);
        const y = c.ys[t], dyp = dY[t] * (1 - y * y);
        grad[this.off.bo] += dyp;
        for (let i = 0; i < Ht; i++) { grad[this.off.Wo + i] += dyp * hT[i]; dT[i] += dyp * p[this.off.Wo + i]; }
        if (dA) {
          for (let k = 0; k < this.nAux; k++) {
            const a = c.as[t * this.nAux + k], dap = dA[t * this.nAux + k] * (1 - a * a);
            if (!dap) continue;
            grad[this.off.ba + k] += dap;
            for (let i = 0; i < Ht; i++) { grad[this.off.Wa + k * Ht + i] += dap * hT[i]; dT[i] += dap * p[this.off.Wa + k * Ht + i]; }
          }
        }
        for (let li = Lt - 1; li >= 0; li--) {
          const l = this.L[li], cl = c.lay[li], { I, H, G } = l;
          const u = cl.u.subarray(t * I, t * I + I), hp = cl.hp.subarray(t * H, t * H + H);
          const gv = cl.g.subarray(t * G * H, (t + 1) * G * H), hn = cl.h.subarray(t * H, t * H + H);
          const D = dh[li], A = da[li], dhp = dhNext[li];
          dhp.fill(0);
          if (ty === 'gru') {
            const aH = cl.ah.subarray(t * H, t * H + H), dAH = dah[li];
            for (let i = 0; i < H; i++) {
              const z = gv[i], r = gv[H + i], n = gv[2 * H + i];
              const dn = D[i] * (1 - z), dz = D[i] * (hp[i] - n);
              dhp[i] = D[i] * z;
              const dan = dn * (1 - n * n);
              dAH[i] = dan * r;
              A[i] = dz * z * (1 - z); A[H + i] = dan * aH[i] * r * (1 - r); A[2 * H + i] = dan;
            }
            for (let i = 0; i < H; i++) grad[l.bh + i] += dAH[i];
          } else if (ty === 'lstm') {
            const cp = cl.cp.subarray(t * H, t * H + H), cn = cl.cc.subarray(t * H, t * H + H), dcN = dcNext[li];
            for (let i = 0; i < H; i++) {
              const ig = gv[i], fg = gv[H + i], gg = gv[2 * H + i], og = gv[3 * H + i], tc = Math.tanh(cn[i]);
              const dO = D[i] * tc, dC = dcN[i] + D[i] * og * (1 - tc * tc);
              A[i] = dC * gg * ig * (1 - ig); A[H + i] = dC * cp[i] * fg * (1 - fg); A[2 * H + i] = dC * ig * (1 - gg * gg); A[3 * H + i] = dO * og * (1 - og);
              dcN[i] = dC * fg;
            }
          } else {
            for (let i = 0; i < H; i++) A[i] = D[i] * (1 - hn[i] * hn[i]);
          }
          // parameter gradients and the gradients to the layer input and the previous state
          const dU = du[li];
          dU.fill(0);
          for (let r = 0; r < G * H; r++) {
            const a = A[r];
            grad[l.b + r] += a;
            if (!a) continue;
            const w = l.W + r * I;
            for (let j = 0; j < I; j++) { grad[w + j] += a * u[j]; dU[j] += a * p[w + j]; }
          }
          if (l.U !== undefined) {
            for (let k = 0; k < G; k++) {
              for (let i = 0; i < H; i++) {
                const r = k * H + i, a = ty === 'gru' && k === 2 ? dah[li][i] : A[r];
                if (!a) continue;
                const uo = l.U + r * H;
                for (let j = 0; j < H; j++) { grad[uo + j] += a * hp[j]; dhp[j] += a * p[uo + j]; }
              }
            }
          }
          if (li > 0) { dh[li - 1].set(dhNext[li - 1]); for (let j = 0; j < l.I; j++) dh[li - 1][j] += dU[j]; }
        }
      }
      return dhNext;
    }

    toJSON() { return { format: 'nudgy-net', spec: this.spec, params: Array.from(this.params) }; }
    static fromJSON(o) { const n = new Net(o.spec); n.params.set(o.params); return n; }
    clone() { return Net.fromJSON(this.toJSON()); }
  }

  // ---- helpers shared by the trainer, the scripts and the viewer ----
  const isGru1 = (s) => s.type === 'gru' && s.layers.length === 1 && s.window === 1;
  function create(spec, seed = 1) {
    const s = normSpec(spec);
    return isGru1(s) ? new N.GRU({ nIn: s.nIn, nH: s.layers[0], seed, nAux: s.nAux }) : new Net(s, seed);
  }
  function specOf(net) {
    return net.spec ? net.spec : { type: 'gru', layers: [net.nH], nIn: net.nIn, window: 1, nAux: net.nAux || 0 };
  }
  // Accepts a workbench file ({format: 'nudgy-net', spec, params, meta}) or a plain N.GRU JSON ({nIn, nH, params}).
  function fromJSON(o) {
    if (o && o.spec) {
      const s = normSpec(o.spec);
      if (isGru1(s)) return N.GRU.fromJSON({ nIn: s.nIn, nH: s.layers[0], nAux: s.nAux, params: o.params });
      return Net.fromJSON({ spec: s, params: o.params });
    }
    if (o && o.nH && o.params) return N.GRU.fromJSON(o);
    throw new Error('not a Nudgy network file');
  }
  function toFile(net, meta) { return { format: 'nudgy-net', version: 1, spec: specOf(net), params: Array.from(net.params), meta: meta || {} }; }
  function describe(spec) {
    const s = normSpec(spec);
    return `${TYPES[s.type].label.split(' ')[0]} ${s.layers.join('-')}${s.type === 'mlp' ? ` (window ${s.window})` : ''}`;
  }
  // MCU cost estimate of the int8 version: int8 weights, one shift byte per matrix row, int16 biases and states;
  // CPU at ~10 cycles per MAC and ~20 per table look-up at 24 MHz (EST). The rest of the firmware is 3 833 B
  // (size test: 4 556 B total minus the 723 B GRU-12 model).
  function cost(spec) {
    const s = normSpec(spec), T = TYPES[s.type];
    let weights = 0, biases = 0, rows = 0, luts = 0, state = 0, I = s.nIn * s.window;
    for (const H of s.layers) {
      const G = T.gates.length;
      weights += G * H * I + (T.rec ? G * H * H : 0);
      biases += G * H + (s.type === 'gru' ? H : 0);
      rows += G * H + (T.rec ? G * H : 0);
      luts += G * H + (s.type === 'lstm' ? H : 0);
      state += H * (s.type === 'lstm' ? 2 : 1);
      I = H;
    }
    weights += I; biases += 1; rows += 1; luts += 1;
    if (s.type === 'mlp') state += s.nIn * s.window;
    const params = weights + biases;
    const bytes = weights + rows + 2 * biases;
    const cpuMs = (weights * 10 + luts * 20) / 24e6 * 1000;
    return { params, weights, macs: weights, luts, bytes, stateBytes: 2 * state, cpuMs, flashTotal: 3833 + bytes,
      int8Path: isGru1(s) };
  }

  N.Net = Net;
  N.nets = { TYPES, LIMITS, normSpec, create, fromJSON, toFile, specOf, describe, cost, isGru1 };
})(typeof module !== 'undefined' ? (module.exports = require('./ns.js')) : (globalThis.NUDGY = globalThis.NUDGY || {}));
