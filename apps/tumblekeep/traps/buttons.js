// The button that sets a trap off: whoever lays it chooses the spot, along the road and across it (base.js buttonAt). One side of it is always free for a boulder that is steered well. What each function is: base.js.
(function (T) {
  const node = typeof module !== 'undefined', K = node ? require('../course.js') : T, B = node ? require('./base.js') : T, X = K.C.TRAP, SIDE = K.C.LANE_W / 2 - X.button - 0.001, PROUD = 0.0025;

  // a round flagstone, a little proud of the road, with a ring and a dot of light
  B.buttonKind({
    id: 'round', name: 'Round', half: X.button, across: (off) => Math.max(-SIDE, Math.min(SIDE, off)),
    spots: (c, k, x) => [{ p: K.spotOn(c, k, x.at, x.off).p, r: X.button }],
    over: (ref, side, before, x, n, k) => ref.over(side, before, K.spotOn(ref.course, k, x.at, x.off).p, X.button),
    want: (x) => ({ down: x.open !== null ? 1 : 0 }), glide: { down: 60 },
    pieces: (t, L, k, x) => { const on = x.at === null, { at, turn } = t.on(L.course, on ? L.course.traps[k][x.i] : K.spotOn(L.course, k, x.at, x.off)), up = on ? 0.008 : 0; return { parts: [round(t, { at: (a, b, h) => at(a, b, h + up), turn })] }; },
    pose: (v) => ({ p: [0, 0, -0.0018 * v.down] }),
    loose: (t) => round(t, t.flat),
  });
  function round(t, where) { const glow = t.list(), r = X.button; t.band(glow, where.at, r - 0.005, r - 0.003, PROUD + 0.0003); t.quad(glow, t.round(where.at, 0.004, PROUD + 0.0003, 6), [0, 0, 1], null, 1); return { stone: t.flagstone(where, r, -0.005, PROUD), glow }; }
})(typeof module !== 'undefined' ? module.exports : (globalThis.TUMBLE = globalThis.TUMBLE || {}));
