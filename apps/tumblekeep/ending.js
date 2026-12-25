// The giant's ending (STYLE.md, "What the gates protect"): its moments, and how a giant breaks into stones and settles into a hill of rocks. Worked out from the map and its model alone, so every page
// sees the same (Rule 1). No THREE, no DOM (wake.js draws it, sound.js plays it). Points are the land's own (metres, z up).
//   END: { FALL, LAST } (s after a boulder is in the ear);  endAt(t) -> { lids, beam, eyes, crack, dark (all 0..1), fall (s since the first stone fell) }
//   ending(landscape, side, { giant, eyelids }) -> {      (giant: as it is seen asleep: model.js `asleep`)
//     bones: [{ at, to, axis, angle, from, takes }]: the stones: where one was (its middle), where it comes to lie, how it turns, and when;  bonePose(bone, fall) -> { p, q }
//     lids: [{ bone (the stone it sits in), at, axis, turn }] x 4: bones too, after the stones: an eye's upper lid, its lower one, the other eye's
//     stone: { p, n, t, s, b, r, m, w, limb }: three points a triangle; s: the shade it lay in (giant-hand.js asleep); limb: [from, to], the points that have the arm's own picture; b: the bone it moves with; r, m: the point and its normal once the stone lies there as a round rock; w: [from, takes] of its bone
//     cracks: { p, b, d, eye }: what glows: strips along the stones' edges, d: how far that is from the ear (0..1); eye: 1 for the eyeballs
//     light: [{ p, n, r }] x 4: both eyes, the mouth, the ear: where light bursts out;  pines: [{ ...place, bone }];  heart: where its life is }
//   turn(q, v): v turned by the quaternion q
(function (T) {
  const node = typeof module !== 'undefined', L_ = node ? require('./land.js') : T, K = node ? require('./course.js') : T, GIANTS = (node ? require('./models/giants.js') : T).GIANTS;
  const END = { EYES: 0.45, BEAM: 1.15, DIM: 3.5, CRACK: 1.3, DARK: 1.6, FALL: 4.0, LAST: 7.0 }, MIRROR = ['crossing', 'fork'];      // (MIRROR: the giants whose open ear is on the other side: models/build.py, Head)
  const EYE = { x: 0.275, y: 0.09, z: 0.535 }, MOUTH = { y: -0.465, z: 0.76 };                                                      // (build.py: the face, in heads)
  const clamp = (x) => Math.min(1, Math.max(0, x)), smooth = (x) => { x = clamp(x); return x * x * (3 - 2 * x); }, chance = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7 + 74.7) * 43758.5453; return s - Math.floor(s); };
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], plus = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = (a) => Math.hypot(...a), unit = (a) => { const l = len(a) || 1; return a.map((v) => v / l); };
  const mixed_ = (a, b) => a.map((x, j) => (x + b[j]) / 2), about = (axis, a) => { const s = Math.sin(a / 2); return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(a / 2)]; };
  function turn(q, v) { const u = [q[0], q[1], q[2]], c = cross(u, v), d = cross(u, c); return [0, 1, 2].map((j) => v[j] + 2 * (q[3] * c[j] + d[j])); }

  const endAt = (t) => ({ lids: smooth((t - END.EYES) / 0.8), beam: smooth((t - END.BEAM) / 0.6) * (1 - smooth((t - END.DIM) / 0.7)), eyes: 1 - smooth((t - END.DIM) / 0.7), crack: clamp((t - END.CRACK) / 2.4), dark: smooth((t - END.DARK) / 2.6), fall: Math.max(0, t - END.FALL) });
  function bonePose(b, fall) {
    const f = clamp((fall - b.from) / b.takes); if (!f) return { p: b.at.slice(), q: [0, 0, 0, 1] };
    const e = f * f, side = f * (2 - f) * 0.5 + e * 0.5; return { p: [b.at[0] + (b.to[0] - b.at[0]) * side, b.at[1] + (b.to[1] - b.at[1]) * side, b.at[2] + (b.to[2] - b.at[2]) * e], q: about(b.axis, b.angle * e) };
  }

  function ending(land, side, parts) {
    const G = GIANTS[land.map], q = land.giants.find((g) => g.part === 'giant' && g.side === side), flip = !!q.flip, spin = [Math.cos(q.yaw), Math.sin(q.yaw)];
    const dir = (v) => { const x = flip ? -v[0] : v[0]; return [spin[0] * x - spin[1] * v[1], spin[1] * x + spin[0] * v[1], v[2]]; }, at = (v) => plus([q.x, q.y, 0], dir(v), q.s);
    const lay = (m) => { const P = [], N = []; for (let k = 0; k < m.p.length; k += 3) { P.push(at([m.p[k], m.p[k + 1], m.p[k + 2]])); N.push(dir([m.n[k], m.n[k + 1], m.n[k + 2]])); } const tri = []; for (let k = 0; k < m.i.length; k += 3) tri.push(flip ? [m.i[k], m.i[k + 2], m.i[k + 1]] : [m.i[k], m.i[k + 1], m.i[k + 2]]); return { P, N, t: m.t, dark: m.dark, tri }; };
    const M = lay(parts.giant), ear = at([G.ear[0], G.ear[1], 0.03]);

    // ---- the face: from the two lids, each the front half of an ellipsoid (build.py, lids): z out of the face, x to the ear the boulder came in by, y up to the forehead
    const E = lay(parts.eyelids), all = E.P.reduce((a, p) => plus(a, p, 1 / E.P.length), [0, 0, 0]), end = E.P.reduce((a, p) => (len(sub(p, all)) > len(sub(a, all)) ? p : a), all), u = sub(end, all), eyeOf = (p) => (dot(sub(p, all), u) > 0 ? 0 : 1);
    let Z = [0, 0, 0]; for (const t of E.tri) Z = plus(Z, cross(sub(E.P[t[1]], E.P[t[0]]), sub(E.P[t[2]], E.P[t[0]]))); Z = unit(Z);
    const half = [0, 1].map((k) => E.P.filter((p) => eyeOf(p) === k)), rough = half.map((P) => P.reduce((a, p) => plus(a, p, 1 / P.length), [0, 0, 0])), toEar = len(sub(rough[0], ear)) < len(sub(rough[1], ear)) ? 1 : -1; let X = sub(rough[0], rough[1]).map((a) => a * toEar); X = unit(plus(X, Z, -dot(X, Z)));
    const Y = cross(Z, X).map((a) => a * (MIRROR.includes(land.map) ? -1 : 1) * (flip ? -1 : 1)), mean = (P, d) => { let a = 9, b = -9; for (const p of P) { const e = dot(p, d); a = Math.min(a, e); b = Math.max(b, e); } return [a, b]; };
    const eye = half.map((P) => { const [x0, x1] = mean(P, X), [y0, y1] = mean(P, Y), [z0] = mean(P, Z); return [0, 1, 2].map((j) => (X[j] * (x0 + x1)) / 2 + (Y[j] * (y0 + y1)) / 2 + Z[j] * z0); }), S = len(sub(eye[0], eye[1])) / (2 * EYE.x), between = mixed_(eye[0], eye[1]);

    // ---- the stones: seeds as far from each other as they can be; a stone is all that is nearest to its seed (measured a little crooked, so the cracks are too), and triangles are cut where two meet
    let area = 0; for (const t of M.tri) area += len(cross(sub(M.P[t[1]], M.P[t[0]]), sub(M.P[t[2]], M.P[t[0]]))) / 2;
    const count = Math.round(Math.min(84, Math.max(30, area / 0.0021))), bend = (p) => [p[0] + 0.006 * Math.sin(p[1] * 95 + p[2] * 60), p[1] + 0.006 * Math.sin(p[0] * 88 + p[2] * 75 + 1), p[2] + 0.005 * Math.sin(p[0] * 71 + p[1] * 83 + 2)], W_ = M.P.map(bend), away = new Float64Array(M.P.length).fill(9), uneven = W_.map((_, i) => 0.6 + 0.8 * chance(i, 5)), nearest = new Int32Array(M.P.length), seeds = []; let next = 0;
    for (let c = 0; c < count; c++) { const s = W_[next]; seeds.push(s); let most = -1; for (let i = 0; i < W_.length; i++) { const p = W_[i], x = p[0] - s[0], y = p[1] - s[1], z = p[2] - s[2], d = x * x + y * y + z * z; if (d < away[i]) { away[i] = d; nearest[i] = c; } const w = away[i] * uneven[i]; if (w > most) { most = w; next = i; } } }
    const from2 = (i, c) => { const p = W_[i], s = seeds[c]; return (p[0] - s[0]) ** 2 + (p[1] - s[1]) ** 2 + (p[2] - s[2]) ** 2; }, uv = (a) => [M.t[2 * a], M.t[2 * a + 1], M.dark ? M.dark[a] : 0], mixed = (a, b, f) => a.map((x, j) => x + (b[j] - x) * f);
    const faces = [], face_ = (own, V) => { for (let j = 1; j < V.length - 1; j++) faces.push({ own, V: [V[0], V[j], V[j + 1]] }); };      // V: { p, n, t }
    let limb = 0; for (const [m, t] of M.tri.entries()) {
      if (m === parts.giant.limb) limb = 3 * faces.length;
      const near = [...new Set(t.map((a) => nearest[a]))], V = t.map((a) => ({ p: M.P[a], n: M.N[a], t: uv(a), d: near.map((c) => from2(a, c)) })); if (near.length === 1) { face_(near[0], V); continue; }
      near.forEach((c, i) => {
        let P = V; near.forEach((_, o) => { if (o === i || !P.length) return; const Q = []; P.forEach((a, j) => { const b = P[(j + 1) % P.length], x = a.d[i] - a.d[o], y = b.d[i] - b.d[o]; if (x <= 0) Q.push(a); if ((x < 0 && y > 0) || (x > 0 && y < 0)) { const f = x / (x - y); Q.push({ p: mixed(a.p, b.p, f), n: mixed(a.n, b.n, f), t: mixed(a.t, b.t, f), d: mixed(a.d, b.d, f), split: true }); } }); P = Q; });
        if (P.length > 2) face_(c, P);
      });
    }
    const sum = seeds.map(() => ({ p: [0, 0, 0], n: [0, 0, 0], a: 0 })); for (const f of faces) { const [a, b, c] = f.V, s = sum[f.own], n = cross(sub(b.p, a.p), sub(c.p, a.p)), w = len(n) / 2; f.mid = [0, 1, 2].map((j) => (a.p[j] + b.p[j] + c.p[j]) / 3); s.p = plus(s.p, f.mid, w); s.n = plus(s.n, n, 0.5); s.a += w; }
    const stone = { p: [], n: [], t: [], s: [], b: [], r: [], m: [], w: [], limb: limb ? [limb, 3 * faces.length] : null }, cracks = { p: [], b: [], d: [], eye: [] }, heart = sum.map((s) => { const c = s.p.map((x) => x / (s.a || 1)), r = Math.sqrt(s.a / Math.PI), out = unit(s.n), h = plus(c, out, -0.6 * r), e = unit(cross(out, Math.abs(out[2]) < 0.8 ? [0, 0, 1] : [1, 0, 0])); h[2] = Math.max(h[2], Math.min(0.004, c[2])); return { c, h, r, out, e, mid: mixed_(c, h) }; });
    // (a piece of the giant is a crooked shell; while it falls it turns into a lump: every point goes out from its middle about as far as a rock of that size reaches)
    const lump = (p, o) => { const h = heart[o], q = sub(p, h.mid), d = unit(q), R = 0.78 * h.r; return plus(h.mid, d, Math.max(0.8 * R, Math.min(1.08 * R, len(q))) * (1 + 0.09 * Math.sin(7 * d[0] + o) * Math.sin(6 * d[1] + 2 * o) + 0.07 * Math.sin(9 * d[2] + 3 * o))); };
    const push = (p, n, t, b, o = b, at_ = p) => { const r = lump(p, o); stone.p.push(...at_); stone.n.push(...n); stone.t.push(t[0], t[1]); stone.s.push(t[2] || 0); stone.b.push(b); stone.r.push(...r); stone.m.push(...unit(plus(unit(sub(r, heart[o].mid)), n, 0.35))); };
    for (const f of faces) for (const a of f.V) push(a.p, a.n, a.t, f.own);
    // each is closed with sides that run from its edge to one point inside the giant: bare stone, painted like the forehead
    const brow = plus(plus(between, Y, 0.42 * S), Z, 0.05 * S); let spot = null, best_ = 9; for (const t of M.tri) { const m = [0, 1, 2].map((j) => (M.P[t[0]][j] + M.P[t[1]][j] + M.P[t[2]][j]) / 3), d = len(sub(m, brow)); if (d < best_) { best_ = d; spot = t; } }
    const [f0, f1, f2] = spot.map((a) => M.P[a]), g1 = unit(sub(f1, f0)), g2 = unit(cross(cross(sub(f1, f0), sub(f2, f0)), g1)), t0 = uv(spot[0]), x1 = len(sub(f1, f0)), d1 = uv(spot[1]).map((v, j) => (v - t0[j]) / x1), x2 = dot(sub(f2, f0), g1), y2 = dot(sub(f2, f0), g2), d2 = uv(spot[2]).map((v, j) => (v - t0[j] - d1[j] * x2) / y2);
    const bare = (h, p) => { const o = sub(p, h.c), k = 0.3 * S, u = Math.max(-k, Math.min(k, dot(o, h.e))), w = Math.max(-k, Math.min(k, dot(o, h.out))); return [0, 1].map((j) => t0[j] + d1[j] * u + d2[j] * w); };
    const key = (p) => `${Math.round(p[0] * 2e4)},${Math.round(p[1] * 2e4)},${Math.round(p[2] * 2e4)}`, id = new Map(), num = (p) => { const k = key(p); if (!id.has(k)) id.set(k, id.size); return id.get(k); }, edges = new Map(); let far = 0; for (const p of M.P) far = Math.max(far, len(sub(p, ear)));
    for (const f of faces) { const N = f.V.map((a) => num(a.p)); f.V.forEach((a, j) => { const b = f.V[(j + 1) % 3], x = N[j], y = N[(j + 1) % 3]; if (x === y) return; const k = `${f.own}:${Math.min(x, y)}:${Math.max(x, y)}`; edges.set(k, edges.has(k) ? null : [a, b, f.own, x, y]); }); }
    for (const e of edges.values()) if (e) {
      const [a, b, o, x, y] = e, h = heart[o], A = a.p, B = b.p, n = unit(cross(sub(A, B), sub(h.h, B))), low = Math.max(A[2], B[2]) < 0.003, skin = !low && !(a.split && b.split), at_ = skin ? A : undefined;
      push(B, n, bare(h, B), o, o, at_); push(A, n, bare(h, A), o); push(h.h, n, bare(h, h.h), o, o, at_);      // (where the giant's skin ends, as under its arm, no side shows until the stone rounds off)
      if (low || skin) continue;                       // (nor is that a crack, nor is the table's edge of it)
      const m = unit(plus(a.n, b.n)), w = unit(cross(m, sub(B, A))), wide = (k) => 0.0007 + 0.0009 * chance(k, 9), P = [[A, x], [B, y]].flatMap(([p, k]) => [plus(plus(p, m, 0.0006), w, wide(k)), plus(plus(p, m, 0.0006), w, -0.0002)]), d = len(sub(A, ear)) / far; for (const j of [0, 1, 2, 2, 1, 3]) { cracks.p.push(...P[j]); cracks.b.push(o); cracks.d.push(d); cracks.eye.push(0); }
    }

    // ---- the hill: the low ones first, each turned as it lies best and let down on what lies there already; a grid says how high that is, and how high the giant was
    const C = 0.01, cell = (x, y) => Math.round(x / C) * 4096 + Math.round(y / C), was = new Map(), top = new Map(); for (const p of M.P.concat(faces.map((f) => f.mid))) { const k = cell(p[0], p[1]); was.set(k, Math.max(was.get(k) || 0, p[2])); }
    const points = Array.from({ length: count }, () => []); for (const f of faces) for (const a of f.V) points[f.own].push(lump(a.p, f.own)); heart.forEach((h, c) => points[c].push(lump(h.h, c)));
    const lane = (x, y) => [0, 1].some((k) => { const n = K.locate(land.course, k, [x, y, 0.02]); return n.d < K.C.LANE_W / 2 + 0.012 && n.z < 0.09; });
    const bones = heart.map(({ c }) => ({ at: c })), blocked = new Map();
    heart.map((h, i) => i).filter((i) => points[i].length > 1).sort((a, b) => heart[a].c[2] - heart[b].c[2]).forEach((i) => {
      const { c, h: deep, r } = heart[i], way = unit([deep[0] - c[0], deep[1] - c[1], 0]); let best = null;                 // (it slides inwards: a giant is hollow there, and a steep side must not pile up)
      for (let g = 0; g < 15; g++) {
        const w = g === 14 ? 0 : 1, axis = unit([chance(i, 10 + g) - 0.5, chance(i, 20 + g) - 0.5, 0.5 * (chance(i, 30 + g) - 0.5)]), angle = w * (0.2 + 0.75 * chance(i, 40 + g)), Q = about(axis, angle), pull = 3.2 * r * chance(i, 50 + g), sx = c[0] + way[0] * pull * w + w * (chance(i, 60 + g) - 0.5) * r, sy = c[1] + way[1] * pull * w + w * (chance(i, 70 + g) - 0.5) * r;
        const low = new Map(), high = new Map(); let least = 9, peak = -9; for (const p of points[i]) { const t = turn(Q, sub(p, c)), k = cell(sx + t[0], sy + t[1]); least = Math.min(least, t[2]); peak = Math.max(peak, t[2]); if (!(low.get(k) <= t[2])) low.set(k, t[2]); if (!(high.get(k) >= t[2])) high.set(k, t[2]); }
        let z = -0.004 - least; for (const [k, l] of low) z = Math.max(z, (top.get(k) || 0) - l - 0.62 * (peak - least));      // (it sinks in between those under it: rocks in a heap, not a tower)
        let bad = 0, most = 0; for (const [k, h] of high) { most = Math.max(most, z + h); const x = Math.round(k / 4096), y = k - x * 4096; if (!was.has(k)) { bad += 0.03; if (!blocked.has(k)) blocked.set(k, lane(x * C, y * C)); if (blocked.get(k)) bad += 1; } else bad += Math.max(0, z + h - was.get(k)) * 3; }
        const score = bad + 10 * most; if (!best || score < best.score) best = { score, axis, angle, to: [sx, sy, z], high };
      }
      for (const [k, h] of best.high) top.set(k, Math.max(top.get(k) || 0, best.to[2] + h));
      const from = 0.9 * clamp(len(sub(c, ear)) / far) + 0.3 * chance(i, 80); Object.assign(bones[i], { to: best.to, axis: best.axis, angle: best.angle, from, takes: Math.min(END.LAST - END.FALL - from, 0.35 + Math.sqrt(Math.max(0, c[2] - best.to[2]) * 2.2)) });
    });
    for (const b of bones) if (!b.to) Object.assign(b, { to: b.at, axis: [0, 0, 1], angle: 0, from: 0, takes: 1 });
    const under = (p) => { let c = 0, d = 9; for (const { mid: m, own } of faces) { const e = (m[0] - p[0]) ** 2 + (m[1] - p[1]) ** 2 + (m[2] - p[2]) ** 2; if (e < d) { d = e; c = own; } } return c; };

    // ---- the eyes and the light
    const face = eye.map((p) => under(plus(p, Z, 0.13 * S))), lids = [0, 1].flatMap((k) => [1, -1].map((s) => ({ bone: face[k], at: eye[k], axis: X, turn: s * 1.15 * (dot(cross(X, Z), Y) > 0 ? 1 : -1) })));
    if (lids[0].turn < 0) for (const l of lids) { l.axis = l.axis.map((a) => -a); l.turn = -l.turn; }
    for (const t of E.tri) {
      const m = [0, 1, 2].map((j) => (E.P[t[0]][j] + E.P[t[1]][j] + E.P[t[2]][j]) / 3), k = eyeOf(m), o = sub(m, eye[k]), x = dot(o, X) / S, up = dot(o, Y) / S > -0.055 + 1.6 * x * x ? 0 : 1; for (const a of t) push(E.P[a], E.N[a], [E.t[2 * a], E.t[2 * a + 1]], count + 2 * k + up, face[k]);
      for (const a of t) { cracks.p.push(...plus(eye[k], sub(E.P[a], eye[k]), 0.95)); cracks.b.push(face[k]); cracks.d.push(clamp(1 - dot(sub(E.P[a], eye[k]), Z) / (0.15 * S))); cracks.eye.push(1); }
    }
    const light = eye.map((p) => ({ p: plus(p, Z, 0.13 * S), n: Z, r: 0.06 * S }));
    light.push({ p: plus(plus(between, Y, (MOUTH.y - EYE.y) * S), Z, (MOUTH.z - EYE.z) * S), n: unit(plus(Z, Y, -0.35)), r: 0.09 * S }); const out = dir([G.out[0], G.out[1], 0]); light.push({ p: ear, n: unit([out[0], out[1], 0.35]), r: 0.013 });
    for (const b of stone.b) { const o = bones[b < count ? b : lids[b - count].bone]; stone.w.push(o.from, o.takes); }
    const pines = land.place.filter((p) => p.part === 'pine' && p.on === side).map((p) => Object.assign({}, p, { bone: under([p.x, p.y, p.z]) }));
    return { bones, lids, stone, cracks, light, pines, heart: plus(ear, out, -0.05), ear, far };
  }
  Object.assign(T, { END, endAt, ending, bonePose, turn });
})(typeof module !== 'undefined' ? module.exports : (globalThis.TUMBLE = globalThis.TUMBLE || {}));
