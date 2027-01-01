// The chisel: a stone frame over the road with a wide chisel hanging in it. Its button wakes it: it draws itself up and waits until a boulder comes, works out when that will be under it, falls so that they meet, and is pulled up again at once.
// Thrown blocks break it (HITS: the last one brings it down; referee.js thrownSteps); each one shows, and it works on until then.
// A whole boulder under it is split into three small ones (referee.js split), a loose block is broken. It hits about four in five; one gets past with a sudden change of speed as it falls, with luck, or by waiting before it until it sleeps again. What each function is: base.js.
(function (T) {
  const node = typeof module !== 'undefined', K = node ? require('../course.js') : T, B = node ? require('./base.js') : T, X = K.C.TRAP;
  const Q = (node ? require('../../../engine/client/index.js') : globalThis.MUMR).physics.quat;
  // It falls FALL s, or DASH s when the boulder is nearer than that as it wakes, or comes round a bend sharper than BEND (its cosine); awake it waits AWAKE s for one. LUCK: the share of its falls that come OFF s too early or too late; WALLS: how much a bend slows a boulder in that short time (measured)
  // UP: s until it hangs there again, ready; REACH: what has its middle this near the blade is hit (a boulder's radius: what the blade touches); HIGH: how high the frame stands over the road, WIDE: how far to each side
  const CHISEL = { FALL: 0.35, DASH: 0.12, AWAKE: 6, LUCK: 0.15, OFF: 0.12, WALLS: 0.1, BEND: 0.9, UP: 0.6, REACH: 0.015, HIGH: 0.05, WIDE: 0.053, HITS: 8 }, WAITS = 0.0335, LANDS = 0.0004;      // (WAITS: how high its edge hangs: a boulder is 3 cm)

  // is there room for the frame in place i of lane k: nothing of the course (another road, the pier beside it) where its beam and the tops of its posts go
  const known = new WeakMap();
  function chiselFits(c, k, i) {
    if (!known.has(c)) known.set(c, {}); const seen = known.get(c), id = `${k} ${i}`; if (id in seen) return seen[id];
    const s = c.traps[k][i], own = (o) => o.kind === 'rail' && o.side === k && !o.drop && o.p[2] - o.size[2] / 2 < s.p[2] + 0.01, near = c.fixtures.filter((o) => !own(o) && Math.hypot(o.p[0] - s.p[0], o.p[1] - s.p[1]) < 0.07 + Math.hypot(...o.size) / 2);      // (own: its own road's wall, on which it stands; a corner stone of the spiral's is higher, and a post grows out of it)
    const taken = (a, b, h) => { const p = [s.p[0] + s.dir[0] * a - s.dir[1] * b, s.p[1] + s.dir[1] * a + s.dir[0] * b, s.p[2] + s.grade * a + s.lean * b + h]; return near.some((o) => Q.rotate(Q.conj(o.q), p.map((v, j) => v - o.p[j])).every((v, j) => Math.abs(v) < o.size[j] / 2)); };
    let free = true; for (const a of [-0.006, 0, 0.006]) for (const h of [0.036, 0.043, CHISEL.HIGH]) for (let n = -13; n <= 13; n++) if (taken(a, (n / 13) * CHISEL.WIDE, h)) free = false;
    return (seen[id] = free);
  }

  // a stone with four sides, from [a0, a1, b0, b1, h] (along the road, across it, up) to the same at its top
  function hewn(t, o, at, low, top, shade = 1) {
    const ring = ([a0, a1, b0, b1, h]) => [[a0, b0, h], [a1, b0, h], [a1, b1, h], [a0, b1, h]], [L, H] = [ring(low), ring(top)], mid = at(...[0, 1, 2].map((j) => [...L, ...H].reduce((s, p) => s + p[j], 0) / 8));
    const face = (F, s) => {
      const P = F.map((p) => at(...p)), u = P[1].map((v, j) => v - P[0][j]), w = P[2].map((v, j) => v - P[0][j]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n) || 1, out = n.reduce((a, v, j) => a + v * (P[0][j] - mid[j]), 0) < 0 ? -1 : 1;
      t.quad(o, P, n.map((v) => (v / l) * out), F.map(([a, b, h]) => t.pic(0.45 * (a + h - 0.03), 1.6 * b)), s * shade);
    };
    face(H, 1.25); face(L, 0.6); for (let i = 0; i < 4; i++) face([L[i], L[(i + 1) % 4], H[(i + 1) % 4], H[i]], i % 2 ? 1 : 0.85);
  }
  const lineOf = (t, o, at, a, b, h, w = 0.0006) => t.quad(o, [at(a - w, -b, h), at(a + w, -b, h), at(a + w, b, h), at(a - w, b, h)], [0, 0, 1], null, 1);
  // a crack along the line P ([a, b, h]), w wide in its middle, cut into a face that looks along the road (or up: `flat`)
  function rift(t, o, at, P, w, flat = false) {
    const wide = P.map((_, i) => (i && i < P.length - 1 ? w / 2 : 0.0001)), side = P.map((_, i) => { const p = P[Math.max(0, i - 1)], q = P[Math.min(P.length - 1, i + 1)], d = flat ? [q[0] - p[0], q[1] - p[1]] : [q[1] - p[1], q[2] - p[2]], l = Math.hypot(...d); return [-d[1] / l, d[0] / l]; });
    const to = (i, s) => { const [x, y] = side[i].map((v) => v * s * wide[i]), [a, b, h] = P[i]; return flat ? at(a + x, b + y, h) : at(a, b + x, h + y); }, n = flat ? [0, 0, 1] : at(Math.sign(P[0][0]), 0, 0).map((v, j) => v - at(0, 0, 0)[j]);
    for (let i = 1; i < P.length; i++) t.quad(o, [to(i - 1, 1), to(i, 1), to(i, -1), to(i - 1, -1)], n, [0, 1, 2, 3].map(() => t.pic(0, 0)), 0.06);
  }
  // ---- what the thrown blocks have done to it, `worn` of them (0 to HITS - 1): each one shows. The beam's two halves (s: 1 and -1) as the pieces that are left of them, [from, to] across the road
  const wornOf = (x) => Math.round(((100 - x.hp) * CHISEL.HITS) / 100), E = 0.0405;
  const beamOf = (worn, s) => (s > 0 ? (worn < 2 ? [[-E, E]] : worn < 4 ? [[-E, 0.0105], [0.0132, E]] : [[-E, -0.002], [0.0205, E]]) : worn < 2 ? [[-E, E]] : worn < 6 ? [[-E, -0.0155], [-0.0128, E]] : [[-E, -0.0245], [-0.0045, E]]);
  // the cracks through its blade, as places across it at its edge, where it is thickest and at its top; and which of the pieces between them have lost their edge
  const CUTS = [[0.006, 0.0105, 0.004], [-0.0165, -0.0125, -0.0185], [0.0225, 0.0255, 0.0215], [-0.0275, -0.0255, -0.0255]];
  const bladeOf = (worn) => { const cut = [[-0.0372, -0.0366, -0.029], ...CUTS.slice(0, worn < 3 ? Math.min(1, worn) : worn < 5 ? 3 : 4).sort((a, b) => a[0] - b[0]), [0.0372, 0.0366, 0.029]], lost = [worn >= 3 && 0.0225, worn >= 5 && -0.0372, worn >= 7 && 0.006].filter((v) => v !== false); return cut.slice(1).map((to, i) => ({ from: cut[i], to, first: !i, last: i === cut.length - 2, lost: lost.includes(cut[i][0]) })); };
  const askew = (at, worn) => (worn < 6 ? at : (a, b, h) => { const [c, s] = [Math.cos(0.065), Math.sin(0.065)], y = b + 0.018, z = h - 0.048; return at(a, y * c + z * s - 0.018, 0.048 + z * c - y * s); });      // (one rope has torn)

  // the frame: a post on each wall of the road, and a beam of two halves with a slot between them. foot: how high the posts begin
  function frame(t, at, foot, worn = 0) {
    const stone = t.list(), glow = t.list();
    for (const s of [-1, 1]) {
      const y = (b0, b1) => (s > 0 ? [b0, b1] : [-b1, -b0]);
      hewn(t, stone, at, [-0.0085, 0.0085, ...y(0.0395, CHISEL.WIDE), foot], [-0.007, 0.007, ...y(0.0405, 0.0525), foot + 0.005]); hewn(t, stone, at, [-0.006, 0.006, ...y(0.041, 0.0515), foot + 0.005], [-0.005, 0.005, ...y(0.0418, 0.05), 0.0425], 0.9);
      hewn(t, stone, at, [-0.007, 0.007, ...y(0.0405, 0.0525), 0.0425], worn > 6 && s < 0 ? [-0.006, 0.001, ...y(0.0415, 0.0465), 0.0465] : [-0.006, 0.006, ...y(0.0415, 0.0515), 0.0495]);
      for (const [b0, b1] of beamOf(worn, s)) {
        const e = [b0 === -E ? -0.001 : 0.0022, b1 === E ? 0.001 : 0.0026], [m, n] = [b0, b1].map((b) => Math.max(-0.039, Math.min(0.039, b)));      // (whole ends lie on the posts, broken ones slant)
        hewn(t, stone, at, [Math.min(s * 0.0024, s * 0.0062), Math.max(s * 0.0024, s * 0.0062), b0, b1, 0.0428], [Math.min(s * 0.0024, s * 0.0056), Math.max(s * 0.0024, s * 0.0056), b0 + e[0], b1 + e[1], 0.0482]);
        t.quad(glow, [at(s * 0.004 - 0.0006, m, 0.0485), at(s * 0.004 + 0.0006, m, 0.0485), at(s * 0.004 + 0.0006, n, 0.0485), at(s * 0.004 - 0.0006, n, 0.0485)], [0, 0, 1], null, 1);
      }
      // (dark where it has only cracked: across its top and down its face; later a piece is gone there)
      const c = s > 0 && (worn === 2 || worn === 3) ? 0.0119 : s < 0 && worn > 1 && worn < 6 ? -0.0142 : null; if (c !== null) { rift(t, stone, at, [[0.0066, c - 0.001, 0.0422], [0.0064, c + 0.0016, 0.0442], [0.0062, c - 0.0008, 0.0462], [0.006, c + 0.001, 0.0486]].map(([e, b, h]) => [s * e, b, h]), 0.0026); rift(t, stone, at, [[0.0022, c - 0.001, 0.0486], [0.004, c + 0.0012, 0.0486], [0.0058, c, 0.0486]].map(([e, b, h]) => [s * e, b, h]), 0.0026, true); }
      if (worn >= (s > 0 ? 2 : 4)) for (const a of [-1, 1]) rift(t, stone, at, [[0.0044, 0.0415, 0.0418], [0.0052, 0.0458, 0.0385], [0.0054, 0.0442, 0.0352], [0.0058, 0.0487, 0.0318], [0.0061, 0.0478, 0.0295]].map(([e, b, h]) => [a * (e + 0.0009), s * b, h]), 0.0022);
    }
    return { stone, glow };
  }
  // the chisel on its two root ropes, its edge h over the road, with a line of light on both its sides
  function blade(t, at_, h, worn = 0) {
    const at = askew(at_, worn), stone = t.list(), glow = t.list(), thick = 0.0021;
    for (const { from: f, to: g, first, last, lost } of bladeOf(worn)) {
      const [b0, b1] = [f.map((v) => v + (first ? 0 : 0.0008)), g.map((v) => v - (last ? 0 : 0.0008))];
      if (!lost) hewn(t, stone, at, [-0.0002, 0.0002, b0[0], b1[0], h], [-thick, thick, b0[1], b1[1], h + 0.0065], 1.15);
      hewn(t, stone, at, [-thick, thick, b0[1], b1[1], h + 0.0065], [-0.0017, 0.0017, b0[2], b1[2], h + 0.0145]);
      if (!lost) for (const s of [-1, 1]) { const a = s * (thick + 0.0004), c0 = Math.max(-0.0345, b0[1]), c1 = Math.min(0.0345, b1[1]), P = [[a, c0, h + 0.0062], [a, c1, h + 0.0062], [a, c1, h + 0.0074], [a, c0, h + 0.0074]].map((p) => at(...p)), n = at(s, 0, 0).map((v, j) => v - at(0, 0, 0)[j]); t.quad(glow, P, n, null, 1); }
    }
    for (const { to: [e, m, u], last } of bladeOf(worn)) if (!last) for (const s of [-1, 1]) rift(t, stone, at, [[0.0005, e, 0, 0.0002], [0.0012, e, 2, 0.0024], [0.0019, m, -1.6, 0.0042], [0.0026, m, 0.8, 0.0068], [0.0024, m, -1.2, 0.0088], [0.0022, u, 1.4, 0.0118], [0.0021, u, 0, 0.0146]].map(([a, b, jag, z]) => [s * a, b + (e * 1e4 % 2 ? 0.001 : -0.001) * jag, h + z]), 0.0019);
    for (const b of worn < 6 ? [-0.018, 0.018] : [-0.018]) hewn(t, stone, at, [-0.0008, 0.0008, b - 0.0012, b + 0.0012, h + 0.014], [-0.0008, 0.0008, b - 0.0012, b + 0.0012, 0.0482], 0.55);
    return { stone, glow };
  }

  B.trapKind({
    id: 'chisel', name: 'The chisel', hits: CHISEL.HITS, state: { hp: 100, stage: 0, fell: null, fast: false, late: 0 },      // (stage: 0 it sleeps, 1 it is awake and waits, 2 it falls (since fell; fast: in DASH s), 3 it has landed and goes up; late: how wrong it is this time, s)
    fits: chiselFits,
    takes: (c, k, x) => { const { at } = c.traps[k][x.i]; return [[at - X.r, at + X.r]]; },
    spots: (c, k, x) => [{ p: c.traps[k][x.i].p, r: X.r }],
    // its two posts, its beam, and the blade as it hangs
    boxes: (c, k, x) => { const s = c.traps[k][x.i]; return [[[0, 0.0465, 0.0375], [0.013, 0.012, 0.024]], [[0, -0.0465, 0.0375], [0.013, 0.012, 0.024]], [[0, 0, 0.0455], [0.0124, 0.083, 0.006]], [[0, 0, 0.04], [0.0042, 0.0732, 0.013]]].map(([l, size]) => ({ p: Q.rotate(s.q, l).map((v, j) => v + s.p[j]), q: s.q, size })); },
    step(ref, x, n, k, { dt }) {
      if (x.open === null) return; const place = ref.course.traps[k][x.i], put = (...a) => ref.rules.put(n, ...a), up = (h) => [place.p[0], place.p[1], place.p[2] + h], lead = () => (x.fast ? CHISEL.DASH : CHISEL.FALL);
      // the way (dir) of a whole boulder that comes down this road and will be at the blade t s from now, if its stick stays as it is (owl.js foresee), or undefined
      const there = (t) => [0, 1].map((j) => {
        const b = ref.rolling(j); if (!b || ref.rules.s.boulders[j].more) return null; const on = K.onRoad(ref.course, k, b.p); if (on.at >= place.at || on.d > K.C.LANE_W / 2 || Math.abs(b.p[2] - on.z) > 0.04) return null;
        return K.onRoad(ref.course, k, ref.owls.foresee(j, b, 1, CHISEL.WALLS)(t)).at >= place.at ? on.dir : null;
      }).find(Boolean);
      if (!x.stage) { const r = ref.rules.random(), late = r < CHISEL.LUCK / 2 ? -CHISEL.OFF : r > 1 - CHISEL.LUCK / 2 ? CHISEL.OFF : 0; put({ stage: 1, late, fast: !!there(CHISEL.FALL + late) }, up(0.04), 'wake'); }
      if (x.stage === 1) {
        const dir = there(lead() + x.late), bends = dir && dir[0] * place.dir[0] + dir[1] * place.dir[1] < CHISEL.BEND; if (bends) { if (!x.fast) put({ fast: true }); }      // (not before it is round the corner: nobody can tell how that goes)
        else if (dir) put({ stage: 2, fell: ref.t }, up(0.04), 'rush'); else if (ref.t - x.open >= CHISEL.AWAKE) put({ open: null, stage: 0 }); return;
      }
      if (x.stage === 2 && ref.t - x.fell > lead() - dt / 2) {
        const under = (p) => { const at = K.onRoad(ref.course, k, p), h = p[2] - at.z; return Math.abs(at.at - place.at) < CHISEL.REACH && at.d < K.C.LANE_W / 2 && h > 0 && h < WAITS; }; put({ stage: 3 }, place.p, 'chisel');
        for (const b of ref.looseOn(under)) { ref.rules.burst(b.body.p, 'crumble', b.side); ref.drop(b); }
        for (const j of [0, 1]) { const p = ref.split(j, under); if (p) ref.rules.burst(p, 'split', j); }
      }
      if (x.stage === 3 && ref.t - x.fell >= lead() + CHISEL.UP) put({ open: null, stage: 0 });
    },
    want: (x) => ({ wake: x.stage === 1 ? 1 : 0, drop: x.stage === 2 && !x.fast ? 1 : 0, dash: x.stage === 2 && x.fast ? 1 : 0 }), glide: { wake: 120, drop: 1000 * CHISEL.FALL, dash: 1000 * CHISEL.DASH },
    pieces: (t, L, k, x) => {
      const { at } = t.on(L.course, L.course.traps[k][x.i]), worn = wornOf(x), stand = frame(t, at, t.TOP - 0.0005, worn); t.join(stand.stone, scar(t, at)); for (const a of [-0.0028, 0.0028]) lineOf(t, stand.glow, at, a, t.HALF - 0.003, 0.0008, 0.0005);
      return { parts: [stand, { ...blade(t, at, WAITS, worn), to: blade(t, at, LANDS, worn) }] };
    },
    pose: (v, j) => { const f = Math.max(v.drop, v.dash); return j ? { f: f * f, p: [0, 0, 0.003 * v.wake] } : {}; },      // (drawn up while it waits, faster and faster down, and up from the road at once)
    // (a smaller one on a piece of road, the chisel on its way down)
    loose(t) {
      const S = 0.8, at = (a, b, h) => [S * a, S * b, S * (h - 0.0275)], o = frame(t, at, 0.0055), b = blade(t, at, 0.016); hewn(t, o.stone, at, [-0.017, 0.017, -0.0545, 0.0545, 0], [-0.015, 0.015, -0.0535, 0.0535, 0.0055]); lineOf(t, o.glow, at, 0, 0.034, 0.006);
      t.join(o.stone, b.stone); t.join(o.glow, b.glow); return o;
    },
    fx: {
      wake: { grains: { count: 6, life: 700, v: 0.03, up: 0.02, s: 0.0025, from: 0xbcb5a6, to: 0x73736e, wide: 0.07 }, sound: ({ tone, hiss }) => { tone(70, 0.3, 0.4, 'triangle', 1.5); hiss(0.25, 0.25, 500, 1100); } },
      rush: { grains: { count: 8, life: 600, v: 0.04, up: 0.02, s: 0.0025, from: 0xbcb5a6, to: 0x73736e, wide: 0.07 }, sound: ({ tone, hiss }) => { tone(92, 0.1, 0.4, 'triangle', 0.6); hiss(0.35, 0.34, 260, 2600); } },
      chisel: { grains: { count: 26, life: 750, v: 0.16, up: 0.2, s: 0.0035, from: 0xbcb5a6, to: 0x73736e, wide: 0.05 }, sound: ({ tone, hiss }) => { tone(62, 0.5, 0.9, 'sine', 0.45); tone(230, 0.09, 0.5, 'triangle', 0.4); hiss(0.14, 0.5, 1900, 400, 'lowpass'); } },
      split: { grains: { count: 34, life: 900, v: 0.24, up: 0.45, s: 0.005, from: 0xa9a498, to: 0x73736e, wide: 0.015 }, sound: ({ tone, hiss }) => { hiss(0.13, 0.6, 4200, 900, 'highpass'); tone(165, 0.22, 0.5, 'triangle', 0.4); setTimeout(() => { hiss(0.22, 0.3, 2400, 500); tone(118, 0.18, 0.35, 'triangle', 0.6); }, 80); } },
    },
  });
  // the scar it has cut into the road where it lands
  function scar(t, at) { const o = t.list(), y = t.HALF - 0.003; t.quad(o, [at(-0.0012, -y, 0.0006), at(0.0012, -y, 0.0006), at(0.0012, y, 0.0006), at(-0.0012, y, 0.0006)], [0, 0, 1], [0, 1, 2, 3].map(() => t.pic(0, 0)), 0.12); return o; }
  Object.assign(T, { CHISEL, chiselFits });
})(typeof module !== 'undefined' ? module.exports : (globalThis.TUMBLE = globalThis.TUMBLE || {}));
