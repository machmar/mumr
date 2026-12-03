// Seeded PRNG (mulberry32). Every random process in the simulator takes one of these so runs are reproducible.
(function (N) {
  N.rng = function (seed) {
    let a = (seed >>> 0) || 0x9e3779b9;
    let spare = null;
    const r = {
      next() {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      },
      uniform(lo, hi) { return lo + (hi - lo) * r.next(); },
      int(lo, hi) { return lo + Math.floor((hi - lo + 1) * r.next()); }, // inclusive
      pick(arr) { return arr[Math.floor(arr.length * r.next())]; },
      chance(p) { return r.next() < p; },
      normal(mu = 0, sigma = 1) {
        if (spare !== null) { const s = spare; spare = null; return mu + sigma * s; }
        let u, v, s;
        do { u = 2 * r.next() - 1; v = 2 * r.next() - 1; s = u * u + v * v; } while (s >= 1 || s === 0);
        const f = Math.sqrt(-2 * Math.log(s) / s);
        spare = v * f;
        return mu + sigma * u * f;
      },
      fork() { return N.rng(Math.floor(r.next() * 4294967296)); },
    };
    return r;
  };
})(typeof module !== 'undefined' ? (module.exports = require('./ns.js')) : (globalThis.NUDGY = globalThis.NUDGY || {}));
