// How alive the sleeping giants are (STYLE.md, "Movement" and "What the gates protect"): how far each one's breath is, how its heart beats, how open the eye in its gate is. Only numbers, worked out from the
// shared state and the shared clock (the server's, ms), so every page has the same at the same moment (Rule 1). No THREE, no DOM (giants-draw.js draws it, sound.js plays the thump).
//   breathAt(state, k, clock, age) -> 0 (breathed out) to 1: side k's giant. age: s since state.snore last changed (only used while the giants snore)
//   heart(state, k, clock) -> { n: which beat it is, light: how bright its life is, 0 (dead) to 1 }
//   thump(state, clock) -> null, or the number of the beat that is to be heard: only a weak gate's heart is
//   danger(course, snap, g) -> 0..1: how near a boulder has come to gate g;  eyeOpen(danger, hit) -> 0 (shut) to 1; hit: s since the gate was hit
//   nearestBall(snap, p) -> the boulder that rolls nearest to p (its place), or null
//   eyeLook(eye, p) -> [up, across]: how far (m, in the gate's own frame) the eye, { x, y, z, yaw } in the course frame, is moved to look at p (course frame); p null: down the road
//   swell(landscape, giant, eyelids, limbs) -> how far each point of the giant and then of its lids moves with a whole breath, in the model's own frame and size (metres, z up). giant, eyelids: { p }; limbs: the points of land.js limbs()
(function (T) {
  const node = typeof module !== 'undefined', K = node ? require('./course.js') : T, R = node ? require('./rules.js').T : T.T;
  const BREATH = 6, SWELL = 0.0018, FREE = 0.004, SOFT = 0.03;      // a breath (s); the most anything moves (m); what is so near to a road does not move at all, and moves freely that much further off
  // a heart's beats (s), whole to broken. Each goes into 6 s a whole number of times: so which beat it is follows from the clock alone, whenever it was that the pace changed
  const PACE = [[0.8, 2], [0.6, 1.5], [0.4, 1.2], [0.2, 1], [0, 0.75], [-1, 0.6]], WEAK = 0.4;
  const clamp = (x) => Math.max(0, Math.min(1, x)), smooth = (x) => { x = clamp(x); return x * x * (3 - 2 * x); }, dead = (s, k) => !!s && s.phase === 'over' && s.winner === 1 - k;
  const left = (s, k) => (s && s.phase !== 'setup' ? clamp(s.gates[k] / 100) : 1);

  function breathAt(s, k, clock, age) {
    if (dead(s, k)) return 0;
    const S = R.SNORE, n = s && s.snore;
    if (n) return (n.side === k ? 1 : 0.35) * (n.what === 'in' ? smooth(age / S.IN) : 1 - smooth(age / S.OUT));
    if (s && s.phase === 'match' && s.set.features && K.MAPS.find((m) => m.id === s.map).snore) return 0;      // (between two snores)
    const u = (clock / 1000 / BREATH + k / 2) % 1; return u < 0.4 ? smooth(u / 0.4) : 1 - smooth((u - 0.4) / 0.5);
  }

  function heart(s, k, clock) {
    const l = left(s, k), every = PACE.find(([over]) => l > over)[1], t = clock / 1000, n = Math.floor(t / every), u = t - n * every, thud = (x) => (x < 0 ? 0 : smooth(x / 0.07) * Math.exp(-Math.max(0, x - 0.07) / 0.16));
    return { n, light: dead(s, k) ? 0 : 0.42 + 0.58 * Math.max(thud(u), 0.65 * thud(u - Math.min(0.3, every * 0.3))) };      // (lub-dub)
  }
  function thump(s, clock) {
    if (!s || s.phase !== 'match') return null;
    const k = s.gates[0] <= s.gates[1] ? 0 : 1; return left(s, k) > WEAK ? null : heart(s, k, clock).n;
  }

  const balls = (snap, side) => ((snap && snap.items) || []).filter((x) => ((x.kind === 0 && x.i < 2) || x.kind === 12) && (side === undefined || x.side === side) && snap.boulders[x.side] === 2);
  function danger(c, snap, g) {
    let d = 0; for (const b of balls(snap, 1 - g)) d = Math.max(d, smooth((0.6 - (1 - K.locate(c, 1 - g, b.p).s) * c.lanes[1 - g].length) / 0.45)); return d;
  }
  // a hit squeezes it shut; then it stares for a moment, and calms down
  function eyeOpen(near, hit) { return hit < 0.4 ? 0.04 : 0.42 + 0.58 * Math.max(near, 1 - smooth((hit - 1.2) / 2)); }
  const away = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const nearestBall = (snap, p) => balls(snap).map((b) => b.p).sort((a, b) => away(a, p) - away(b, p))[0] || null;

  const LOOK = 0.0038;      // (so far its ring of light goes a millimetre over the rim of its window: Marek, headset run 5)
  function eyeLook(q, p) {
    if (!p) return [-0.4 * LOOK, 0];
    const d = [p[0] - q.x, p[1] - q.y, p[2] - q.z], l = Math.hypot(...d) || 1; return [(LOOK * d[2]) / l, (-LOOK * (d[1] * Math.cos(q.yaw) - d[0] * Math.sin(q.yaw))) / l];
  }

  function swell(L, giant, eyelids, limbs) {
    const P = [...giant.p, ...eyelids.p], out = new Float32Array(P.length), lying = L.giants.filter((q) => q.part === 'giant'), s = lying[0].s;
    // its head is where its eyes are, and as big as they are apart; its chest: what comes next to it over the ground
    const E = eyelids.p, H = [0, 1, 2].map((j) => { let a = 0; for (let i = j; i < E.length; i += 3) a += E[i]; return (3 * a) / E.length; }); let r = 0; for (let i = 0; i < E.length; i += 3) r = Math.max(r, away(E.slice(i, i + 3), H)); r *= 1.35;
    const B = [0, 0, 0]; let n = 0; for (let i = 0; i < giant.p.length; i += 3) { const d = Math.hypot(P[i] - H[0], P[i + 1] - H[1]); if (d < 1.9 * r || d > 4.2 * r || P[i + 2] < 0.02) continue; B[0] += P[i]; B[1] += P[i + 1]; n++; } B[0] /= n; B[1] /= n; B[2] = -0.5 * r;
    // what must lie still: the roads with their walls, the tracks, the columns, the arms: [x, y, from, to, how wide]
    const still = [], C = K.C, W = C.LANE_W / 2 + C.RAIL_T, wall = (p, w) => still.push([p[0], p[1], p[2] - C.FLOOR_T, p[2] + C.RAIL_H, w]);
    for (const D of L.roads) D.forEach((p, i) => { if (i % 2 === 0 || i === D.length - 1) wall(p, W); }); for (const t of L.tracks) for (let d = 0; d <= t.len; d += 0.01) wall(t.at(d, 0, 0), d < 0.03 ? W : C.TRACK.wall);
    for (const c of L.columns) still.push([c.x, c.y, c.foot || 0, c.h, 0.0165]);
    const lumps = new Set(); for (let i = 0; i < limbs.length; i += 3) { const p = [0, 1, 2].map((j) => Math.round(limbs[i + j] / 0.005)), key = p.join(); if (lumps.has(key)) continue; lumps.add(key); const [x, y, z] = p.map((v) => v * 0.005); still.push([x, y, z - 0.004, z + 0.004, 0.005]); }
    // (sorted into squares of the table, each with all that is near enough to matter)
    const CELL = 0.02, cells = new Map(), cell = (x, y) => Math.round(x / CELL) * 4096 + Math.round(y / CELL), top = 0.2 * s;
    for (const e of still) { const reach = e[4] + FREE + SOFT + CELL; if (e[2] > top + FREE + SOFT) continue; for (let x = e[0] - reach; x <= e[0] + reach; x += CELL) for (let y = e[1] - reach; y <= e[1] + reach; y += CELL) { const k = cell(x, y); cells.has(k) ? cells.get(k).push(e) : cells.set(k, [e]); } }
    const turns = lying.map((q) => { const co = q.s * Math.cos(q.yaw), si = q.s * Math.sin(q.yaw), f = q.flip ? -1 : 1; return (x, y) => [q.x + co * f * x - si * y, q.y + si * f * x + co * y]; });
    for (let i = 0; i < P.length; i += 3) {
      const z = P[i + 2] * s, chest = smooth(1.5 - away(P.slice(i, i + 3), B) / (2 * r)), head = 0.45 * smooth(1.8 - away(P.slice(i, i + 3), H) / r) * (1 - chest); if (z < 0.005 || chest + head < 0.01) continue;
      // (both giants lie the same way in their half of the map: what one of them must not move, the other does not either)
      let d = 9; for (const at of turns) { const [x, y] = at(P[i], P[i + 1]); for (const e of cells.get(cell(x, y)) || []) { const a = Math.max(0, Math.hypot(e[0] - x, e[1] - y) - e[4]); if (a < d) d = Math.min(d, Math.hypot(a, Math.max(0, e[2] - z, z - e[3]))); } }
      const w = (smooth((d - FREE) / SOFT) * smooth((z - 0.005) / 0.03) * SWELL) / s, u = away(P.slice(i, i + 3), B);
      for (const j of [0, 1, 2]) out[i + j] = w * ((chest * (P[i + j] - B[j])) / u + (j === 2 ? head : 0));
    }
    return out;
  }
  Object.assign(T, { breathAt, heart, thump, danger, eyeOpen, nearestBall, eyeLook, swell });
})(typeof module !== 'undefined' ? module.exports : (globalThis.TUMBLE = globalThis.TUMBLE || {}));
