// The button that sets a trap off: whoever lays it chooses how far before the trap and which side of the road (base.js buttonAt). It covers three quarters of the road's width, from one wall on: along the other a boulder that is steered well
// gets past. In a bend, and just behind one, that is always the outer wall (measured on Jolt at every place: nobody can hold a boulder at the inner one there). A boulder that rolls over it presses it, and so does any fingertip and any loose block, whoever's they are. What each function is: base.js.
(function (T) {
  const node = typeof module !== 'undefined', K = node ? require('../course.js') : T, B = node ? require('./base.js') : T, corners = (b) => (node ? require('../../../engine/client/index.js') : globalThis.MUMR).physics.corners(b), X = K.C.TRAP, SIDE = K.C.LANE_W / 2 - X.wide, PROUD = 0.0025;
  // BEND: how much (rad) the road has to turn for that, from BEFORE m before the button to AFTER m behind it
  const BEND = 0.14, BEFORE = 0.1, AFTER = 0.03;
  const turn = (c, k, at) => { const [a, b] = [at - BEFORE, at + AFTER].map((x) => K.spotOn(c, k, x).dir); return Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]); };
  // how high over the road a fingertip (its middle), and a loose block's corner, is when it touches the button, and how far below still
  const TIP = 0.01, EDGE = 0.006, UNDER = 0.012;

  const spot = (ref, k, x) => K.spotOn(ref.course, k, x.at, x.off);

  // an oval flagstone, a little proud of the road, with a ring and a dot of light
  B.buttonKind({
    id: 'round', name: 'Round', half: X.button, across(off, c, k, at) { const t = turn(c, k, at); return (Math.abs(t) > BEND ? t : off) < 0 ? -SIDE : SIDE; },
    spots: (c, k, x) => B.rounds(c, k, x, X.button, X.wide),
    over: (ref, side, before, x, n, k) => B.passes(ref, side, before, spot(ref, k, x), X.button, X.wide),
    touched(ref, x, n, k, tips) {
      const s = spot(ref, k, x), on = (p, high) => { const [a, b, h] = B.onOval(s, p, X.button, X.wide); return Math.hypot(a, b) < 1 && h > -UNDER && h < high; };
      return tips.some((p) => on(p, TIP)) || ref.blocks.some((b) => b.kind === 'loose' && Math.hypot(...b.body.p.map((v, i) => v - s.p[i])) < 0.06 && corners(b.body).some((p) => on(p, EDGE)));
    },
    want: (x) => ({ down: x.open !== null ? 1 : 0 }), glide: { down: 60 },
    pieces: (t, L, k, x) => { const on = x.at === null, { at, turn } = t.on(L.course, on ? L.course.traps[k][x.i] : K.spotOn(L.course, k, x.at, x.off)), up = on ? 0.008 : 0; return { parts: [oval(t, { at: (a, b, h) => at(a, b, h + up), turn })] }; },
    pose: (v) => ({ p: [0, 0, -0.0018 * v.down] }),
    loose: (t) => oval(t, t.flat),
  });
  const oval = (t, { at, turn }) => round(t, { at: (a, b, h) => at(a, (b * X.wide) / X.button, h), turn });
  function round(t, where) { const glow = t.list(), r = X.button; t.band(glow, where.at, r - 0.005, r - 0.003, PROUD + 0.0003); t.quad(glow, t.round(where.at, 0.004, PROUD + 0.0003, 6), [0, 0, 1], null, 1); return { stone: t.flagstone(where, r, -0.005, PROUD), glow }; }
})(typeof module !== 'undefined' ? module.exports : (globalThis.TUMBLE = globalThis.TUMBLE || {}));
