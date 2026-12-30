// A boulder's pattern, worked out from its number (rules.js `n`), so every page sees the same one: two solid glowing lines that crack apart and go dark as it wears, each place with the health at
// which it goes out, and the cracks in the stone. On a ball of radius 1, z through the poles. No THREE, no DOM (nature.js draws it).
//   marble(n) -> { lines: [2 x [STEPS x { u (rad), dies: [ROWS x health, from its lower edge to its upper] }]], cracks: [level 1, 2, 3: { width, paths: [[points]] }] }      crackLevel(health) -> 0..3
(function (T) {
  const LAT = 0.42, STEPS = 48, ROWS = 4, ZIG = 0.12, turn = 2 * Math.PI;                      // LAT: the lines' latitude, one on each half; ROWS: places across one, from its lower edge to its upper; ZIG: how jagged a crack through it is (rad)
  const crackLevel = (hp) => (hp <= 15 ? 3 : hp <= 40 ? 2 : hp <= 70 ? 1 : 0);
  const known = new Map();                                                  // (the displays ask for it in every picture)
  function marble(n) { if (!known.has(n)) { if (known.size > 9) known.clear(); known.set(n, pattern(n)); } return known.get(n); }
  function pattern(n) {
    let a = (n * 7919 + 17) % 2147483647; const rnd = () => (a = (a * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 5; i++) rnd();
    // a line cracks at a few uneven places, one after another; from each the dark runs both ways, so the pieces between them shrink and go out. Every place's turn is its rank, so what shines is what is left of the health
    const lines = [0, 1].map(() => {
      const w = Array.from({ length: 5 }, () => 0.5 + 1.5 * rnd()), all = w.reduce((x, y) => x + y, 0); let at = rnd() * turn; const first = Math.floor(rnd() * 5);
      const breaks = w.map((x, i) => { at += (x / all) * turn; return { at, from: 1 - 0.08 * (((i + first) * 2) % 5) - 0.04 * rnd(), zig: Array.from({ length: ROWS }, (_, j) => (j % 2 ? 1 : -1) * ZIG * rnd()) }; });
      const raw = Array.from({ length: ROWS * STEPS }, (_, i) => { const u = (Math.floor(i / ROWS) / STEPS) * turn; return Math.max(...breaks.map((b) => { const d = u + b.zig[i % ROWS] - b.at; return b.from - Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) / 0.9; })); });
      const dies = []; raw.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).forEach(([, i], r) => { dies[i] = +(98 - (95 * r) / (raw.length - 1)).toFixed(2); });
      return Array.from({ length: STEPS }, (_, i) => ({ u: (i / STEPS) * turn, dies: dies.slice(ROWS * i, ROWS * i + ROWS) }));
    });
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
    return { lines, cracks };
  }
  Object.assign(T, { marble, crackLevel, BAND_LAT: LAT });
})(typeof module !== 'undefined' ? module.exports : (globalThis.TUMBLE = globalThis.TUMBLE || {}));
