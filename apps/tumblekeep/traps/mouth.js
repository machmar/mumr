// The mouth: a stone mouth across nearly the whole road. What rolls slowly over it while it is open is swallowed, also along a wall (one gets past its button, over it fast, or waits until it shuts): a loose block is gone, a boulder goes up through the rock and is spat out further back, rolling and unhurt.
// The same boulder only once: it does not even press that button again. What each function is: base.js.
(function (T) {
  const node = typeof module !== 'undefined', K = node ? require('../course.js') : T, B = node ? require('./base.js') : T, X = K.C.TRAP, R = 0.015;      // (R: a boulder)
  // OPEN s from its button on, swallowing from GAPE s on what passes within R along the road and WIDE across it of its middle slower than SKIP (u); a boulder is DOWN s in the rock, and comes out with SPIT u; SHOWN: how long the hole it comes out of is seen
  const MOUTH = { OPEN: 3, GAPE: 0.25, R: 0.018, WIDE: 0.037, SKIP: 0.8, DOWN: 1.5, SPIT: 0.3, SHOWN: 0.7 };

  // its two lips lie flat while it is shut and rise round a black throat, with a line of light on them. f: how far it is open; s: its size; W: how far it reaches to each side
  function lips(t, stone, glow, { at, turn }, f, s = 1, W = MOUTH.WIDE * s) {
    const N = 10, gape = 0.016 * s * f, tall = 0.3 + 0.7 * f, th = (i) => (Math.PI * i) / N, thick = (i) => 0.0045 * s * (0.3 + 0.7 * Math.sin(th(i)));
    for (const e of [-1, 1]) for (let i = 0; i < N; i++) {
      const p = (n, g) => { const r = thick(n); return at(e * (gape * Math.sin(th(n)) + r - r * Math.cos(g)), W * Math.cos(th(n)), 0.0004 + 1.7 * r * tall * Math.sin(g)); };
      for (let j = 0; j < 2; j++) { const [g0, g1] = [j, j + 1].map((x) => (Math.PI * x) / 2), m = (g0 + g1) / 2, n = turn(-e * Math.cos(m), 0); t.quad(stone, [p(i, g0), p(i + 1, g0), p(i + 1, g1), p(i, g1)], [n[0], n[1], Math.sin(m)], [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([x, y]) => t.pic((x / N) * 0.0248 - 0.0124, 0.06 * (y - 1))), 1.25 - 0.1 * (j === 0)); }
      const c = (n, w) => { const r = thick(n); return at(e * (gape * Math.sin(th(n)) + r + w), W * Math.cos(th(n)), 0.0007 + 1.7 * r * tall); }; t.quad(glow, [c(i, -0.0006), c(i + 1, -0.0006), c(i + 1, 0.0006), c(i, 0.0006)], [0, 0, 1], null, 1);
    }
    for (let i = 0; i < N; i++) { const p = (n, e) => at(e * gape * Math.sin(th(n)), W * Math.cos(th(n)), 0.0006); t.quad(stone, [p(i, -1), p(i + 1, -1), p(i + 1, 1), p(i, 1)], [0, 0, 1], [0, 1, 2, 3].map(() => t.pic(0, 0)), 0.02); }
  }
  const made = (t, where, f, s, W) => { const stone = t.list(), glow = t.list(); lips(t, stone, glow, where, f, s, W); return { stone, glow }; };

  B.trapKind({
    id: 'mouth', name: 'The mouth', state: { spit: null },
    takes: (c, k, x) => { const y = c.traps[k][x.i]; return [y.at, y.out.at].map((at) => [at - X.r, at + X.r]); },
    spots: (c, k, x) => { const y = c.traps[k][x.i]; return [...B.rounds(c, k, y, X.r, MOUTH.WIDE), { p: y.out.p, r: X.r }]; },
    step(ref, x, n, k, { before }) {
      const place = ref.course.traps[k][x.i], put = (...a) => ref.rules.put(n, ...a);
      if (x.spit !== null && ref.t - x.spit >= MOUTH.SHOWN) put({ spit: null });
      if (x.open !== null && ref.t - x.open >= MOUTH.OPEN) put({ open: null });
      if (x.open === null || ref.t - x.open < MOUTH.GAPE) return;
      for (const b of ref.looseOn((p) => { const [a, b, h] = B.onOval(place, p, MOUTH.R, MOUTH.WIDE); return Math.hypot(a, b) < 1 && Math.abs(h) < 0.03; })) { ref.drop(b); ref.rules.burst(place.p, 'gulp', x.side); }
      for (const j of [0, 1]) if (x.open !== null && ref.fresh(j, n) && B.passes(ref, j, before, place, MOUTH.R, MOUTH.WIDE) && Math.hypot(...ref.boulders[j].v) < MOUTH.SKIP * ref.full(j)) { ref.seize(j, n); put({ open: null }, place.p, 'gulp'); ref.life(`tumblekeep: ${['orange', 'blue'][j]}'s boulder was swallowed`); }
    },
    // in the rock: down, back along the road just under its floor, and up. It waits there while the other boulder is over the way out
    holds(ref, side, b, x, dt) {
      const k = 1 - x.side, place = ref.course.traps[k][x.i], to = place.out, o = ref.rolling(1 - side); let f = (ref.t - b.belly.at) / MOUTH.DOWN;
      if (f > 0.85 && o && Math.hypot(...o.p.map((v, i) => v - to.p[i])) < 4 * R) { b.belly.at += dt; f = 0.85; }
      const go = Math.max(0, Math.min(1, (f - 0.12) / 0.73)), deep = f < 0.12 ? f / 0.12 : f > 0.85 ? Math.max(0, (1 - f) / 0.15) : 1, s = K.spotOn(ref.course, k, place.at + (to.at - place.at) * go * go * (3 - 2 * go));
      b.p = [s.p[0], s.p[1], s.p[2] + R + 0.001 - deep * (2 * R + 0.005)]; b.v = [0, 0, 0]; b.w = [0, 0, 0];
      if (f > 0.8 && x.spit === null) ref.rules.put(b.belly.n, { spit: ref.t }, to.p, 'spit');
      if (f >= 1) { const v = MOUTH.SPIT * ref.full(side); b.v = [to.dir[0] * v, to.dir[1] * v, to.grade * v]; ref.free(side, b); }
    },
    want: (x) => ({ mouth: x.open !== null ? 1 : 0, hole: x.spit !== null ? 1 : 0 }),
    pieces: (t, L, k, x) => { const y = L.course.traps[k][x.i]; return { parts: [[y, 1, MOUTH.WIDE], [y.out, 0.95, 0.021]].map(([s, size, W]) => { const where = t.on(L.course, s); return { ...made(t, where, 0, size, W), to: made(t, where, 1, size, W) }; }) }; },      // (the way out: as wide as a boulder)
    pose: (v, j) => (j ? (v.hole > 0 ? { f: v.hole } : null) : { f: v.mouth }),
    loose: (t) => { const o = made(t, t.flat, 0.3); t.join(o.stone, t.flagstone(t.flat, X.r, -0.007, 0)); return o; },
    fx: {
      gulp: { grains: { count: 14, life: 700, v: 0.06, up: 0.16, s: 0.003, from: 0xbcb5a6, to: 0x73736e, wide: 0.05 }, sound: ({ tone }) => { tone(190, 0.22, 0.6, 'sine', 0.35); setTimeout(() => tone(75, 0.35, 0.55, 'sine', 1.6), 170); } },
      spit: { grains: { count: 22, life: 900, v: 0.12, up: 0.24, s: 0.004, from: 0xbcb5a6, to: 0x73736e, wide: 0.05 }, sound: ({ tone, hiss }) => { tone(90, 0.12, 0.6, 'sine', 3); hiss(0.18, 0.35, 900, 2200); } },
    },
  });
  Object.assign(T, { MOUTH });
})(typeof module !== 'undefined' ? module.exports : (globalThis.TUMBLE = globalThis.TUMBLE || {}));
