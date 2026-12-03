// Float GRU (1 layer) + dense tanh output, with backpropagation through time. Same equations as PyTorch's GRU:
//   z  = sigmoid(Wz x + Uz h + bz)
//   r  = sigmoid(Wr x + Ur h + br)
//   n  = tanh(Wn x + bnx + r * (Un h + bnh))
//   h' = (1 - z) * n + z * h
//   y  = tanh(Wo . h' + bo)                    (motor voltage command, 1.0 = V_NOM)
// Parameters live in one Float64Array; `off` gives each block's offset. Matrices are row-major [nH x nIn] / [nH x nH].
// Optional auxiliary heads (training only): a = tanh(Wa h' + ba), nAux outputs that are trained on extra ground-truth
// targets (e.g. "lifted") to shape the hidden state. step() and the int8 export ignore them.
(function (N) {
  const sig = (v) => 1 / (1 + Math.exp(-v));

  class GRU {
    constructor({ nIn = 3, nH = 12, seed = 1, nAux = 0 } = {}) {
      this.nIn = nIn; this.nH = nH; this.nAux = nAux;
      const H = nH, I = nIn;
      const sizes = [['Wz', H * I], ['Wr', H * I], ['Wn', H * I], ['Uz', H * H], ['Ur', H * H], ['Un', H * H],
        ['bz', H], ['br', H], ['bnx', H], ['bnh', H], ['Wo', H], ['bo', 1], ['Wa', nAux * H], ['ba', nAux]];
      this.off = {}; let o = 0;
      for (const [k, n] of sizes) { this.off[k] = o; o += n; }
      this.nParams = o;
      this.params = new Float64Array(o);
      const rng = N.rng(seed);
      const a = 1 / Math.sqrt(H);
      for (let i = 0; i < o; i++) this.params[i] = rng.uniform(-a, a);
      for (let i = 0; i < H; i++) this.params[this.off.bz + i] = 1.0; // start by remembering (z ~ 0.73)
      this.params[this.off.bo] = 0;
    }

    zeroState() { return new Float64Array(this.nH); }
    get spec() { return { type: 'gru', layers: [this.nH], nIn: this.nIn, window: 1, nAux: this.nAux }; }

    // One step: x (array nIn), h (Float64Array nH, updated in place). Returns y.
    // With traceOn, the gates and the previous state of the last step are kept in this.trace (viewer's network diagram).
    step(x, h) {
      const { nIn: I, nH: H, params: p, off } = this;
      const hn = this._tmp || (this._tmp = new Float64Array(H));
      const tr = this.traceOn ? this.trace || (this.trace = { hp: new Float64Array(H), z: new Float64Array(H), r: new Float64Array(H), n: new Float64Array(H) }) : null;
      if (tr) tr.hp.set(h);
      let yo = p[off.bo];
      for (let i = 0; i < H; i++) {
        let az = p[off.bz + i], ar = p[off.br + i], an = p[off.bnx + i], ah = p[off.bnh + i];
        for (let j = 0; j < I; j++) {
          az += p[off.Wz + i * I + j] * x[j]; ar += p[off.Wr + i * I + j] * x[j]; an += p[off.Wn + i * I + j] * x[j];
        }
        for (let j = 0; j < H; j++) {
          const hj = h[j];
          az += p[off.Uz + i * H + j] * hj; ar += p[off.Ur + i * H + j] * hj; ah += p[off.Un + i * H + j] * hj;
        }
        const z = sig(az), r = sig(ar), n = Math.tanh(an + r * ah);
        if (tr) { tr.z[i] = z; tr.r[i] = r; tr.n[i] = n; }
        hn[i] = (1 - z) * n + z * h[i];
      }
      for (let i = 0; i < H; i++) { h[i] = hn[i]; yo += p[off.Wo + i] * hn[i]; }
      return Math.tanh(yo);
    }

    // Sequence forward. X: Float64Array(T*nIn). h0: Float64Array(nH) (not modified). Returns a cache for backward.
    forwardSeq(X, h0, T) {
      const { nIn: I, nH: H, params: p, off } = this;
      T = T || X.length / I;
      const c = {
        T, X, h0: Float64Array.from(h0),
        hs: new Float64Array((T + 1) * H), zs: new Float64Array(T * H), rs: new Float64Array(T * H),
        ns: new Float64Array(T * H), hns: new Float64Array(T * H), ys: new Float64Array(T),
        as: new Float64Array(T * this.nAux),
      };
      c.hs.set(h0, 0);
      for (let t = 0; t < T; t++) {
        const hp = t * H, hc = (t + 1) * H, xo = t * I;
        let yo = p[off.bo];
        for (let i = 0; i < H; i++) {
          let az = p[off.bz + i], ar = p[off.br + i], an = p[off.bnx + i], ah = p[off.bnh + i];
          for (let j = 0; j < I; j++) {
            const xj = X[xo + j];
            az += p[off.Wz + i * I + j] * xj; ar += p[off.Wr + i * I + j] * xj; an += p[off.Wn + i * I + j] * xj;
          }
          for (let j = 0; j < H; j++) {
            const hj = c.hs[hp + j];
            az += p[off.Uz + i * H + j] * hj; ar += p[off.Ur + i * H + j] * hj; ah += p[off.Un + i * H + j] * hj;
          }
          const z = sig(az), r = sig(ar), n = Math.tanh(an + r * ah);
          const k = t * H + i;
          c.zs[k] = z; c.rs[k] = r; c.ns[k] = n; c.hns[k] = ah;
          const hv = (1 - z) * n + z * c.hs[hp + i];
          c.hs[hc + i] = hv;
          yo += p[off.Wo + i] * hv;
        }
        c.ys[t] = Math.tanh(yo);
        for (let k = 0; k < this.nAux; k++) {
          let a = p[off.ba + k];
          for (let i = 0; i < H; i++) a += p[off.Wa + k * H + i] * c.hs[hc + i];
          c.as[t * this.nAux + k] = Math.tanh(a);
        }
      }
      return c;
    }

    // Backward through the cached sequence. dY: Float64Array(T) = dLoss/dy; dA (optional): Float64Array(T * nAux) =
    // dLoss/da for the auxiliary heads. Accumulates into grad (Float64Array).
    backwardSeq(c, dY, grad, dA) {
      const { nIn: I, nH: H, params: p, off } = this;
      const T = c.T;
      const dh = new Float64Array(H), dhp = new Float64Array(H);
      const daz = new Float64Array(H), dar = new Float64Array(H), dan = new Float64Array(H), dhn = new Float64Array(H);
      for (let t = T - 1; t >= 0; t--) {
        const hp = t * H, hc = (t + 1) * H, xo = t * I;
        const y = c.ys[t];
        const dyp = dY[t] * (1 - y * y);
        grad[off.bo] += dyp;
        for (let i = 0; i < H; i++) { grad[off.Wo + i] += dyp * c.hs[hc + i]; dh[i] += dyp * p[off.Wo + i]; }
        if (dA) {
          for (let k = 0; k < this.nAux; k++) {
            const a = c.as[t * this.nAux + k], dap = dA[t * this.nAux + k] * (1 - a * a);
            if (!dap) continue;
            grad[off.ba + k] += dap;
            for (let i = 0; i < H; i++) { grad[off.Wa + k * H + i] += dap * c.hs[hc + i]; dh[i] += dap * p[off.Wa + k * H + i]; }
          }
        }
        for (let i = 0; i < H; i++) {
          const k = t * H + i;
          const z = c.zs[k], r = c.rs[k], n = c.ns[k], ah = c.hns[k], hpv = c.hs[hp + i];
          const dn = dh[i] * (1 - z);
          const dz = dh[i] * (hpv - n);
          dhp[i] = dh[i] * z;
          dan[i] = dn * (1 - n * n);
          const dr = dan[i] * ah;
          dhn[i] = dan[i] * r;
          daz[i] = dz * z * (1 - z);
          dar[i] = dr * r * (1 - r);
        }
        for (let i = 0; i < H; i++) {
          grad[off.bz + i] += daz[i]; grad[off.br + i] += dar[i]; grad[off.bnx + i] += dan[i]; grad[off.bnh + i] += dhn[i];
          for (let j = 0; j < I; j++) {
            const xj = c.X[xo + j];
            grad[off.Wz + i * I + j] += daz[i] * xj; grad[off.Wr + i * I + j] += dar[i] * xj; grad[off.Wn + i * I + j] += dan[i] * xj;
          }
          for (let j = 0; j < H; j++) {
            const hj = c.hs[hp + j];
            grad[off.Uz + i * H + j] += daz[i] * hj; grad[off.Ur + i * H + j] += dar[i] * hj; grad[off.Un + i * H + j] += dhn[i] * hj;
          }
        }
        // dh_prev += U^T * (daz, dar, dhn)
        for (let j = 0; j < H; j++) {
          let s = dhp[j];
          for (let i = 0; i < H; i++) {
            s += p[off.Uz + i * H + j] * daz[i] + p[off.Ur + i * H + j] * dar[i] + p[off.Un + i * H + j] * dhn[i];
          }
          dh[j] = s;
        }
      }
      return dh; // dLoss/dh0
    }

    toJSON() { return { nIn: this.nIn, nH: this.nH, nAux: this.nAux, params: Array.from(this.params) }; }
    static fromJSON(o) {
      const g = new GRU({ nIn: o.nIn, nH: o.nH, nAux: o.nAux || 0 });
      g.params.set(o.params);
      return g;
    }
    clone() { return GRU.fromJSON(this.toJSON()); }
  }

  // Controller wrapper (same interface as the teacher).
  class NNController {
    constructor(gru) { this.gru = gru; this.h = gru.zeroState(); }
    reset() { this.h = this.gru.zeroState(); }
    act(x) { return this.gru.step(x, this.h); }
  }

  N.GRU = GRU;
  N.NNController = NNController;
})(typeof module !== 'undefined' ? (module.exports = require('./ns.js')) : (globalThis.NUDGY = globalThis.NUDGY || {}));
