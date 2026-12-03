// Integer GRU, bit-exact with firmware nudgy_nn.c. Integer contract:
//  - inputs x, hidden h, gates, outputs: int16 in Q12 (4096 = 1.0)
//  - weights int8 with a power-of-two shift per output row: w = q * 2^-s  (s = 0..14)
//  - matrix-vector rows: acc = sum(q * v) in int32 (Q12+s), then rs(acc, s) = (acc + (1 << (s-1))) >> s  -> Q12
//  - biases int16 Q12
//  - sigmoid / tanh: 257-entry int16 Q12 tables over [-8, 8] (step 1/16), linear interpolation:
//      p = clamp(pre, -32768, 32767) + 32768;  i = p >> 8;  f = p & 255;  y = L[i] + (((L[i+1] - L[i]) * f) >> 8)
//  - z = sig(rs(Wz x) + rs(Uz h) + bz),  r = sig(rs(Wr x) + rs(Ur h) + br)
//    a = rs(Un h) + bnh,  n = tanh(rs(Wn x) + bnx + ((r * a) >> 12))
//    h' = ((4096 - z) * n + z * h + 2048) >> 12
//    y = tanh(rs(Wo h') + bo)
//  All intermediate values stay well inside int32 (checked by the tests). '>>' is arithmetic in both JS and C (gcc).
(function (N) {
  const Q = 4096;
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const rs = (a, s) => (s > 0 ? (a + (1 << (s - 1))) >> s : a);

  function makeLuts() {
    const sig = new Int16Array(257), th = new Int16Array(257);
    for (let i = 0; i <= 256; i++) {
      const x = -8 + i / 16;
      sig[i] = Math.round(Q / (1 + Math.exp(-x)));
      th[i] = Math.round(Q * Math.tanh(x));
    }
    return { sig, th };
  }
  function lut(L, pre) {
    const p = clamp(pre, -32768, 32767) + 32768;
    const i = p >> 8, f = p & 255;
    return L[i] + (((L[i + 1] - L[i]) * f) >> 8);
  }

  // quantise a float matrix [rows x cols] (row-major Float64Array view) with one shift per row
  function qmat(p, off, rows, cols) {
    const q = new Int8Array(rows * cols), s = new Int8Array(rows);
    for (let i = 0; i < rows; i++) {
      let mx = 0;
      for (let j = 0; j < cols; j++) mx = Math.max(mx, Math.abs(p[off + i * cols + j]));
      let sh = 14;
      while (sh > 0 && mx * (1 << sh) > 127) sh--;
      s[i] = sh;
      for (let j = 0; j < cols; j++) q[i * cols + j] = clamp(Math.round(p[off + i * cols + j] * (1 << sh)), -127, 127);
    }
    return { q, s, rows, cols };
  }
  function qvec(p, off, n) {
    const v = new Int16Array(n);
    for (let i = 0; i < n; i++) v[i] = clamp(Math.round(p[off + i] * Q), -32768, 32767);
    return v;
  }

  function quantize(g) {
    const { nIn: I, nH: H, params: p, off } = g;
    const L = makeLuts();
    return {
      nIn: I, nH: H,
      Wz: qmat(p, off.Wz, H, I), Wr: qmat(p, off.Wr, H, I), Wn: qmat(p, off.Wn, H, I),
      Uz: qmat(p, off.Uz, H, H), Ur: qmat(p, off.Ur, H, H), Un: qmat(p, off.Un, H, H),
      bz: qvec(p, off.bz, H), br: qvec(p, off.br, H), bnx: qvec(p, off.bnx, H), bnh: qvec(p, off.bnh, H),
      Wo: qmat(p, off.Wo, 1, H), bo: qvec(p, off.bo, 1),
      lutSig: L.sig, lutTanh: L.th,
    };
  }

  class GRUInt8 {
    constructor(m) {
      this.m = m;
      this.h = new Int16Array(m.nH);
      this.hn = new Int16Array(m.nH);
      this.maxAbsAcc = 0; // for the overflow check in tests
      // gates and previous state of the last step, Q12 (for the viewer's network diagram; not in the firmware)
      this.trace = { hp: new Int16Array(m.nH), z: new Int16Array(m.nH), r: new Int16Array(m.nH), n: new Int16Array(m.nH) };
    }
    reset() { this.h.fill(0); }
    _row(M, i, v) {
      let acc = 0;
      const o = i * M.cols;
      for (let j = 0; j < M.cols; j++) acc += M.q[o + j] * v[j];
      const a = Math.abs(acc); if (a > this.maxAbsAcc) this.maxAbsAcc = a;
      return rs(acc, M.s[i]);
    }
    // xq: Int16Array(3) Q12. Returns y in Q12 (int).
    step(xq) {
      const m = this.m, h = this.h, hn = this.hn, H = m.nH, tr = this.traceOn ? this.trace : null;
      if (tr) tr.hp.set(h);
      for (let i = 0; i < H; i++) {
        const z = lut(m.lutSig, this._row(m.Wz, i, xq) + this._row(m.Uz, i, h) + m.bz[i]);
        const r = lut(m.lutSig, this._row(m.Wr, i, xq) + this._row(m.Ur, i, h) + m.br[i]);
        const a = this._row(m.Un, i, h) + m.bnh[i];
        const n = lut(m.lutTanh, this._row(m.Wn, i, xq) + m.bnx[i] + ((r * a) >> 12));
        if (tr) { tr.z[i] = z; tr.r[i] = r; tr.n[i] = n; }
        hn[i] = clamp(((Q - z) * n + z * h[i] + 2048) >> 12, -32768, 32767);
      }
      h.set(hn);
      return lut(m.lutTanh, this._row(m.Wo, 0, h) + m.bo[0]);
    }
  }

  class NNControllerInt8 {
    constructor(m) { this.net = new GRUInt8(m); }
    reset() { this.net.reset(); }
    act(x, xq) { return this.net.step(xq) / Q; }
  }

  // JSON-friendly (de)serialisation (typed arrays -> arrays)
  function toJSON(m) {
    const out = {};
    for (const [k, v] of Object.entries(m)) {
      if (v && v.q) out[k] = { q: Array.from(v.q), s: Array.from(v.s), rows: v.rows, cols: v.cols };
      else if (ArrayBuffer.isView(v)) out[k] = Array.from(v);
      else out[k] = v;
    }
    return out;
  }
  function fromJSON(o) {
    const m = {};
    for (const [k, v] of Object.entries(o)) {
      if (v && v.q) m[k] = { q: Int8Array.from(v.q), s: Int8Array.from(v.s), rows: v.rows, cols: v.cols };
      else if (Array.isArray(v)) m[k] = Int16Array.from(v);
      else m[k] = v;
    }
    return m;
  }

  N.int8 = { quantize, GRUInt8, NNControllerInt8, toJSON, fromJSON, lut, rs, makeLuts };
})(typeof module !== 'undefined' ? (module.exports = require('./ns.js')) : (globalThis.NUDGY = globalThis.NUDGY || {}));
