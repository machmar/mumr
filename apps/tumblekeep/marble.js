// A boulder's pattern, worked out from its number (rules.js `n`), so every page sees the same one: two glowing bands cut into ten uneven sections, each with the health at
// which it goes out, and the cracks. On a ball of radius 1, z through the poles. No THREE, no DOM (nature.js draws it).
//   marble(n) -> { sections: [{ band: 0 | 1, from, to (rad), dies (health) }], cracks: [level 1, 2, 3: { width, paths: [[points]] }] }      crackLevel(health) -> 0..3
(function (T) {
  const LAT = 0.42, GAP = 0.09, turn = 2 * Math.PI;                      // LAT: the bands' latitude, one on each half
  const crackLevel = (hp) => (hp <= 15 ? 3 : hp <= 40 ? 2 : hp <= 70 ? 1 : 0);
  function marble(n) {
    let a = (n * 7919 + 17) % 2147483647; const rnd = () => (a = (a * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 5; i++) rnd();
    const sections = [], dies = Array.from({ length: 10 }, (_, i) => 96 - i * 9.6 + (rnd() - 0.5) * 6);
    for (const band of [0, 1]) {
      const w = Array.from({ length: 5 }, () => 0.5 + 1.5 * rnd()); let at = rnd();
      w[0] += 0.4; w[1] = Math.min(w[1], 0.8); const all = w.reduce((x, y) => x + y, 0);      // (always a long one and a short one)
      for (const x of w) { const len = (x / all) * turn; sections.push({ band, from: at + GAP / 2, to: at + len - GAP / 2 }); at += len; }
    }
    for (let i = 9; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [dies[i], dies[j]] = [dies[j], dies[i]]; }
    sections.forEach((s, i) => { s.dies = dies[i]; });
    // the cracks begin all over the ball and wander from there
    const ways = Array.from({ length: 9 }, (_, i) => {
      const z = 1 - (2 * ((i * 4) % 9) + 1) / 9, u = (i * 0.618 + 0.2 * rnd()) * turn, r = Math.sqrt(1 - z * z), p = [r * Math.cos(u), r * Math.sin(u), z]; let h = rnd() * turn; const out = [p];
      for (let j = 0; j < 9; j++) {
        const q = out[j], e = Math.abs(q[2]) < 0.9 ? [-q[1], q[0], 0] : [0, -q[2], q[1]], l = Math.hypot(...e), x = e.map((v) => v / l), y = [q[1] * x[2] - q[2] * x[1], q[2] * x[0] - q[0] * x[2], q[0] * x[1] - q[1] * x[0]];
        h += (rnd() - 0.5) * 1.9; const s = q.map((v, k) => v + 0.15 * (x[k] * Math.cos(h) + y[k] * Math.sin(h))), m = Math.hypot(...s); out.push(s.map((v) => v / m));
      }
      return out;
    });
    const cracks = [[0.05, 3, 5], [0.08, 6, 7], [0.13, 9, 10]].map(([width, count, points]) => ({ width, paths: ways.slice(0, count).map((p) => p.slice(0, points)) }));
    return { sections, cracks };
  }
  Object.assign(T, { marble, crackLevel, BAND_LAT: LAT });
})(typeof module !== 'undefined' ? module.exports : (globalThis.TUMBLE = globalThis.TUMBLE || {}));
