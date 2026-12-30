// How gold comes down (state.nuggets, rules.js SKY) and the smoke it leaves: only numbers, from the nugget's own number, so every page has the same (Rule 1). No THREE, no DOM (nature.js draws it).
//   n: the nugget's number, p: where it lands, t: ms since it began to fall
//   goldAt(n, p, t) -> where it is: from high up and a little from the side
//   goldSmoke(n, p, r, t) -> [[x, y, z, radius, how thick (0 to 1)], ..]: the puffs that hang there then, the oldest first. r: the nugget's radius
(function (T) {
  const GOLD = { FALL: 900, LIFE: 1700, PUFFS: 150 };      // ms it falls; ms a puff hangs there
  const rnd = (n, i, j) => { const x = Math.sin(n * 12.9898 + i * 78.233 + j * 37.719) * 43758.5453; return x - Math.floor(x); };
  function goldAt(n, p, t) { const f = Math.max(0, 1 - t / GOLD.FALL), a = rnd(n, 1, 0) * 6.283; return [p[0] + 0.35 * Math.cos(a) * f, p[1] + 0.35 * Math.sin(a) * f, p[2] + 1.5 * f]; }
  function goldSmoke(n, p, r, t) {
    const out = [];
    for (let i = 0; i < GOLD.PUFFS; i++) {
      const born = (GOLD.FALL * i) / GOLD.PUFFS, u = (t - born) / GOLD.LIFE; if (u < 0 || u >= 1) continue;
      const q = goldAt(n, p, born), a = rnd(n, i, 2) * 6.283, off = r * (0.5 + 3 * u) * rnd(n, i, 3), curl = 0.028 * u, w = 11 * q[2] + n;      // (it curls apart and rises a little)
      out.push([q[0] + off * Math.cos(a) + curl * Math.sin(w), q[1] + off * Math.sin(a) + curl * Math.sin(1.4 * w + 2), q[2] + 0.04 * u, (0.010 + 0.7 * r) * (1 + 1.4 * Math.sqrt(u)) * (0.7 + 0.6 * rnd(n, i, 4)), 0.5 * (1 - u) ** 1.2]);
    }
    return out;
  }
  Object.assign(T, { GOLD, goldAt, goldSmoke });
})(typeof module !== 'undefined' ? module.exports : (globalThis.TUMBLE = globalThis.TUMBLE || {}));
