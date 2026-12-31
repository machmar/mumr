// The button that sets a trap off: a round stone. Whoever lays it slides it along the road before the trap, and across it (base.js slideTo, buttonAt). It is two thirds of the road wide (5.3 cm across).
// A boulder whose middle comes over it presses it, and so does any fingertip and any loose block, whoever's they are. What each function is: base.js.
(function (T) {
  const node = typeof module !== 'undefined', K = node ? require('../course.js') : T, B = node ? require('./base.js') : T, Q = (node ? require('../../../engine/client/index.js') : globalThis.MUMR).physics.quat, X = K.C.TRAP, SIDE = K.C.LANE_W / 2 - X.button, PROUD = 0.0025;
  // how high over the road a fingertip (its middle), and a loose block over some point of it (PARTS: its middle and round it), is when it touches the button, and how far below still
  const TIP = 0.01, EDGE = 0.006, UNDER = 0.012, PARTS = [[0, 0], ...[...Array(8).keys()].map((i) => [Math.cos, Math.sin].map((f) => 0.75 * X.button * f((i * Math.PI) / 4)))];

  const spot = (ref, k, x) => K.spotOn(ref.course, k, x.at, x.off);

  // a round flagstone, a little proud of the road, with a ring and a dot of light
  B.buttonKind({
    id: 'round', name: 'Round', half: X.button, across: (off) => Math.max(-SIDE, Math.min(SIDE, off)),
    spots: (c, k, x) => [{ p: K.spotOn(c, k, x.at, x.off).p, r: X.button }],
    over: (ref, side, before, x, n, k) => B.passes(ref, side, before, spot(ref, k, x), X.button, X.button),
    touched(ref, x, n, k, tips) {
      const s = spot(ref, k, x), on = (p, high) => { const [a, b, h] = B.onOval(s, p, X.button, X.button); return Math.hypot(a, b) < 1 && h > -UNDER && h < high; };
      const under = (b) => PARTS.some(([a, l]) => { const p = [s.p[0] + s.dir[0] * a - s.dir[1] * l, s.p[1] + s.dir[1] * a + s.dir[0] * l, s.p[2] + s.grade * a + (s.lean || 0) * l], o = Q.rotate(Q.conj(b.q), p.map((v, i) => v - b.p[i])); return Math.hypot(...o.map((v, i) => Math.max(0, Math.abs(v) - b.size[i] / 2))) < EDGE; });
      return tips.some((p) => on(p, TIP)) || ref.blocks.some((b) => b.kind === 'loose' && Math.hypot(...b.body.p.map((v, i) => v - s.p[i])) < 0.06 && under(b.body));
    },
    want: (x) => ({ down: x.open !== null ? 1 : 0 }), glide: { down: 60 },
    pieces: (t, L, k, x) => { const on = x.at === null, { at, turn } = t.on(L.course, on ? L.course.traps[k][x.i] : K.spotOn(L.course, k, x.at, x.off)), up = on ? 0.008 : 0; return { parts: [round(t, { at: (a, b, h) => at(a, b, h + up), turn })] }; },
    pose: (v) => ({ p: [0, 0, -0.0018 * v.down] }),
    loose: (t) => round(t, t.flat),
  });
  // its side, its rim, and its middle as a flat cone, so that it bends with the road; its light lies on just those faces, so nothing of the stone covers it (no underside: nobody sees it)
  function round(t, { at, turn }) {
    const stone = t.list(), glow = t.list(), n = 16, r = X.button, up = [0, 0, 1], ring = (q, h) => t.round(at, q, h, n), pics = (q) => t.round((a, b) => t.pic(0.5 * a, 3.2 * b), q, 0, n), over = (p) => [p[0], p[1], p[2] + 0.0003];
    const [foot, rim, inn, light, mid] = [ring(r, -0.005), ring(r - 0.0015, PROUD), ring(r - 0.005, PROUD), ring(r - 0.003, PROUD), at(0, 0, PROUD)], [pf, pr, pi, pm] = [pics(r), pics(r - 0.0015), pics(r - 0.005), t.pic(0, 0)];
    foot.forEach((p, i) => {
      const j = (i + 1) % n, a = (2 * Math.PI * (i + 0.5)) / n; t.quad(stone, [p, foot[j], rim[j], rim[i]], turn(Math.cos(a), Math.sin(a)), [pf[i], pf[j], pr[j], pr[i]], 0.75);
      t.quad(stone, [rim[i], rim[j], inn[j], inn[i]], up, [pr[i], pr[j], pi[j], pi[i]], 1.25); t.quad(stone, [inn[i], inn[j], mid], up, [pi[i], pi[j], pm], 1.25); t.quad(glow, [light[i], light[j], inn[j], inn[i]].map(over), up, null, 1);
    });
    t.quad(glow, inn.filter((_, i) => i % 2 === 0).map((p) => over(p.map((v, m) => mid[m] + 0.3 * (v - mid[m])))), up, null, 1); return { stone, glow };
  }
})(typeof module !== 'undefined' ? module.exports : (globalThis.TUMBLE = globalThis.TUMBLE || {}));
