// The land built for a table (land.js), for every map that has its giants (models/giants.js), on every table that map fits: it lies on the physics' boxes of fitCourse(), with the same gaps in the rails; the giants stay clear of
// the lanes on every table; it is the same land every time; the whole map stays light. No THREE, no DOM.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const T = require('./land.js');
const K = require('./course.js');
const { KIT } = require('./models/kit.js');
const { GIANTS } = require('./models/giants.js');
const glb = require('./models/glb.js');
const Q = require('../../engine/client/index.js').physics.quat;

const SIZES = [[1.1, 0.55], [1.4, 0.7], [1.5, 0.75], [1.6, 0.8], [1.8, 0.7], [1.4, 1.0], [2.0, 1.0], [2.4, 0.8], [2.4, 1.0], [1.5, 1.5], [1.2, 0.6]].map(([l, w]) => ({ hx: l / 2, hy: w / 2 }));
const MAPS = Object.keys(GIANTS).filter((id) => !process.env.MAP || id === process.env.MAP), sizes = (id) => SIZES.filter((t) => K.fitCourse(Object.assign({ cx: 0, cy: 0, ang: 0, z: 0 }, t), id)), S14 = SIZES[1];
const lands = new Map(), landOf = (t, id, h) => { const k = [id, t.hx, t.hy, h].join(); lands.has(k) || lands.set(k, T.landscape(t, id, h)); return lands.get(k); };      // (each is built once for all the tests that only look at it)
const HIGH = new Set(['1.2 x 0.6', '1.4 x 0.7', '2.4 x 1.0', '1.5 x 1.5']);      // (a high course: on the smallest, the usual, the longest and the widest table)
const every = (fn, ids = MAPS) => { for (const id of ids) { const T_ = sizes(id); assert.ok(T_.length >= 9, `${id} fits only ${T_.length} of the tables`); for (const t of T_) for (const h of HIGH.has(name(t)) ? [1, 0.5, 1.5] : [1, 0.5]) fn(landOf(t, id, h), t, `${id}, ${name(t)}, height ${h}`); } };
const name = (t) => `${(2 * t.hx).toFixed(1)} x ${(2 * t.hy).toFixed(1)}`;
const C = K.C;
// the triangles of the land, in 5 cm squares, and where a line from a to b first meets one (0..1 along it, or null)
function grid(L) {
  const { p, i } = [L.stone, ...(L.bridges || []).flat().map((s) => s.stone)].reduce((o, x) => ({ p: o.p.concat(x.p), i: o.i.concat(x.i.map((v) => v + o.p.length / 3)) }), { p: [], i: [] });      // (the bridges are whole)
  const tri = [], cell = new Map(), at = (k) => [p[3 * k], p[3 * k + 1], p[3 * k + 2]], S = 0.05;
  for (let k = 0; k < i.length; k += 3) {
    const t = [at(i[k]), at(i[k + 1]), at(i[k + 2])], n = tri.push(t) - 1, lo = [0, 1].map((j) => Math.floor(Math.min(...t.map((v) => v[j])) / S)), hi = [0, 1].map((j) => Math.floor(Math.max(...t.map((v) => v[j])) / S));
    for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) { const q = `${x},${y}`; cell.has(q) || cell.set(q, []); cell.get(q).push(n); }
  }
  const sub = (a, b) => a.map((v, j) => v - b[j]), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  return (a, b) => {
    const d = sub(b, a), seen = new Set(); let best = null;
    for (const e of [a, b]) for (const n of cell.get(`${Math.floor(e[0] / S)},${Math.floor(e[1] / S)}`) || []) seen.add(n);
    for (const n of seen) {
      const [v0, v1, v2] = tri[n], e1 = sub(v1, v0), e2 = sub(v2, v0), h = cross(d, e2), det = dot(e1, h);
      if (Math.abs(det) < 1e-14) continue;
      const s = sub(a, v0), u = dot(s, h) / det, q = cross(s, e1), v = dot(d, q) / det, t = dot(e2, q) / det;
      if (u >= -1e-6 && v >= -1e-6 && u + v <= 1 + 1e-6 && t >= 0 && t <= 1 && (best === null || t < best)) best = t;
    }
    return best;
  };
}
const models = Object.fromEntries(['kit', ...new Set([...MAPS, 'fork'])].map((f) => { const m = glb(path.join(__dirname, 'models', `${f}.glb`)), had = {}, read = m.part; m.part = (n) => (had[n] ??= read(n)); return [f, m]; }));
const list = () => ({ p: [], n: [], t: [], c: [], i: [] });
const lanesOf = (t, id) => { const L = { stone: list(), course: K.fitCourse(Object.assign({ cx: 0, cy: 0, ang: 0, z: 0 }, t), id) }; L.bridges = T.laneStrips(L.course, L.stone, [list(), list()]).bridges; return L; };
const outOf = (G, x, y) => { x *= G.flip ? -G.s : G.s; y *= G.s; return [G.x + Math.cos(G.yaw) * x - Math.sin(G.yaw) * y, G.y + Math.sin(G.yaw) * x + Math.cos(G.yaw) * y]; };      // (a place in a giant's frame -> the table's; flip: seen in a mirror)
const move = (f, v) => Q.rotate(f.q, v).map((x, j) => x + f.p[j]);

function liesOnBoxes(L, label, off = L.course.height > 1 ? 0.0032 : 0.0015) {
  const high = L.course.height > 1, deep = high ? 0.009 : 0.005, hit = grid(L), F = L.course.fixtures, drops = F.filter((f) => f.drop);
  // (a wall under an end of the crossing's jump stands on the lower lane's walls, up to 3 mm over them: their tops are out of sight there)
  const under = (f) => { const p = move(f, [0, 0, f.size[2] / 2]); return drops.some((d) => { const l = Q.rotate(Q.conj(d.q), p.map((v, j) => v - d.p[j])); return Math.abs(l[0]) < d.size[0] / 2 + 0.001 && Math.abs(l[1]) < d.size[1] / 2 + 0.001 && l[2] < 0 && -l[2] - d.size[2] / 2 < 0.003; }); };
  for (const f of F) {
    if (f.kind !== 'rail' && (f.kind !== 'floor' || L.course.ramp)) continue;                      // (the fork's floors overlap: they have a test of their own)
    if (f.drop || under(f)) continue;                                                                           // (a wall under an end of the crossing's jump: the road lies on it)
    if (f.corner) continue;                                                                         // (the double spiral's slanting stones and the bit of floor at their feet: course.test.js)
    if (f.way && f.size[0] < (high ? 0.02 : 0.015)) continue;                                                       // (a stub up to where the fork's walls meet: no longer than its ends are cut slanting)
    const P = f.way && L.course.lanes[f.side][f.way], turn = (i) => { const [a, b, c] = [P[i - 1], P[i], P[i + 1]]; return a && c ? Math.abs(Math.sin(Math.atan2(c[1] - b[1], c[0] - b[0]) - Math.atan2(b[1] - a[1], b[0] - a[0]))) : 0; }, most = P && Math.max(turn(f.i), turn(f.i + 1)) > 0.2 ? (high ? 0.009 : 0.0045) : f.way === 'side' && L.course.lanes[f.side].cumSide[f.i] > L.course.join.from ? (high ? 0.005 : 0.0035) : P ? (high ? 0.0032 : 0.002) : off;      // (where the fork's long road bends sharply on the ramp, a wall's top is drawn in one slant to the corner; and before the gate that road leans over)
    if (f.hulls) {                                                                                  // (a road that leans: in the middle of each strip of its real shape)
      for (const h of f.hulls) { const [a, b, c, d] = [0, 2, 4, 6].map((i) => move(f, h[i])), m = a.map((v, j) => (v + b[j] + c[j] + d[j]) / 4), t = hit([m[0], m[1], m[2] + 0.0016], [m[0], m[1], m[2] - deep]); assert.ok(t !== null && Math.abs(t * (deep + 0.0016) - 0.0016) < (high ? 0.0016 : 0.001), `${label}: the top of a leaning ${f.kind} at ${m.map((v) => v.toFixed(3))} is ${t === null ? 'not there' : `${(1.6 - t * (deep + 0.0016) * 1000).toFixed(2)} mm off`}`); }
      continue;
    }
    const x = f.size[0] / 2 - 0.007, z = f.size[2] / 2;                                           // (in a tight bend the rails' boxes run into each other at their ends, so only their middles are compared)
    for (const a of f.kind === 'floor' ? [-0.8, 0, 0.8] : [0]) for (const b of f.kind === 'floor' ? [-0.9, 0, 0.9] : [0]) {
      // (round a square corner's inner tip the course's boxes run into each other in steps of up to 7 mm on the smallest tables; the drawn floor goes smoothly down between them: 0.7 mm off in the middle, never more than the steps)
      if (L.course.square) { const p = move(f, [x * a, (f.size[1] / 2) * b, z]); if (L.course.square[f.side].posts.some(({ tip }) => Math.hypot(p[0] - tip[0], p[1] - tip[1]) < 0.05)) continue; }
      const t = hit(move(f, [x * a, (f.size[1] / 2) * b, z + 0.0016]), move(f, [x * a, (f.size[1] / 2) * b, z - deep]));      // (from just above it: on the lowest crossing the other lane is 2 mm over its walls)
      assert.ok(t !== null && Math.abs(t * (deep + 0.0016) - 0.0016) < most, `${label}: the top of a ${f.kind} at ${f.p.map((v) => v.toFixed(3))} is ${t === null ? 'not there' : `${(1.6 - t * (deep + 0.0016) * 1000).toFixed(2)} mm off`}`);
    }
  }
  return hit;
}
test('the lanes and walls lie on the physics\' boxes, on every table size', () => {
  every((L, t, label) => liesOnBoxes(L, label));
});
test('the fork: what is drawn is the floor a boulder rolls on, all over its roads, ramps and plazas', () => {
  const roll = (F, x, y, z) => { let top = null; for (const f of F) { if (f.bank && !f.bank.every((p, i) => { const e = f.bank[(i + 1) % f.bank.length]; return (e[0] - p[0]) * (y - p[1]) - (e[1] - p[1]) * (x - p[0]) > -1e-9; })) continue; const n = Q.rotate(f.q, [0, 0, 1]), o = move(f, [0, 0, f.size[2] / 2]), h = o[2] - ((x - o[0]) * n[0] + (y - o[1]) * n[1]) / n[2], l = Q.rotate(Q.conj(f.q), [x - f.p[0], y - f.p[1], h - f.p[2]]); if (Math.abs(l[0]) <= f.size[0] / 2 && Math.abs(l[1]) <= f.size[1] / 2 && h < z + 0.012 && (top === null || h > top)) top = h; } return top; };
  for (const [l, w, h] of [[1.2, 0.6, 1], [2.4, 1, 1], [1.5, 1.5, 1], [1.4, 0.7, 0.5]]) {
    const L = landOf({ hx: l / 2, hy: w / 2 }, 'fork', h), hit = grid(L), F = L.course.fixtures.filter((f) => ['floor', 'plaza'].includes(f.kind)), rounds = L.course.plazas.map((p) => [p.u, p.v, Math.min(...p.size.slice(0, 2)) / 0.157 * 0.075]); let n = 0, open = 0;
    const look = (x, y, z) => {
      if (rounds.some(([u, v, r]) => Math.hypot(u - x, v - y) < r + 0.001)) return;                      // (the rounds of runes are pieces of the giants' file: the test of the plazas)
      const a = roll(F, x, y, z), t = hit([x, y, z + 0.012], [x, y, z - 0.012]); n++;
      if (a === null) { open++; return; }
      assert.ok(t !== null && Math.abs(z + 0.012 - t * 0.024 - a) < 0.0021, `${l} x ${w}, height ${h}, at ${x.toFixed(3)}, ${y.toFixed(3)}: ${t === null ? 'no floor drawn' : `drawn ${((z + 0.012 - t * 0.024 - a) * 1000).toFixed(1)} mm off`}`);
    };
    for (const W of L.ways.concat(L.ways.sides)) for (let d = 0.007; d < W.len - 0.004; d += 0.0047) for (const y of [-0.032, -0.016, 0, 0.016, 0.032]) { const p = W.at(d, y, 0); if (!L.course.lanes.some(({ main }) => { const [b, e] = main.slice(-2); return Math.hypot(p[0] - e[0], p[1] - e[1]) < 0.1 && (p[0] - e[0]) * (e[0] - b[0]) + (p[1] - e[1]) * (e[1] - b[1]) > 0; })) look(...p); }      // (past the gate there is no road; right at a wall no boulder can touch the floor)
    for (const p of L.course.plazas) for (let x = -0.48; x < 0.49; x += 0.04) for (let y = -0.48; y < 0.49; y += 0.04) look(p.u + x * p.size[0], p.v + y * p.size[1], p.z);
    assert.ok(n > 1500 && open < n * 0.01, `${l} x ${w}: ${open} of ${n} places have no floor`);
  }
});
test('the fork: each plaza has its round of runes in its floor, and the two giants\' hands meet under the big one', () => {
  for (const t of sizes('fork')) {
    const L = landOf(t, 'fork', 1), c = L.course, R = L.giants.filter((g) => g.part === 'round'), H = L.giants.filter((g) => g.part === 'cradle'), pz = c.plazas[0]; assert.deepStrictEqual([R.length, H.length], [2, 2]);
    R.forEach((g, i) => { const p = c.plazas[i]; assert.ok(Math.hypot(g.x - p.u, g.y - p.v) < 1e-9 && Math.abs(g.z - p.z) < 1e-9 && 0.075 * g.s < Math.min(...p.size.slice(0, 2)) / 2, name(t)); });
    const M = models.fork.part('cradle'), P = H.map((g) => { const o = []; for (let k = 0; k < M.p.length; k += 3) o.push([...outOf(g, M.p[k], M.p[k + 1]), g.z + M.p[k + 2] * g.s]); return o; }), tip = P.map((p, k) => Math.min(...p.map((v) => (k ? v[0] : -v[0]))));
    assert.ok(tip.every((d) => d > 0 && d < 0.006), `${name(t)}: the fingertips are ${tip.map((d) => (d * 1000).toFixed(1))} mm from the middle`);
    for (const p of P.flat()) if (Math.abs(p[0] - pz.u) < pz.size[0] / 2 && Math.abs(p[1] - pz.v) < pz.size[1] / 2 - 0.006) assert.ok(p[2] < pz.z - 0.0005, `${name(t)}: a hand through the plaza's floor`);
    assert.ok(P.every((p) => Math.min(...p.map((v) => v[2])) < 0), `${name(t)}: an arm that does not reach the ground`);
  }
});
test('a wall\'s inner face is where the rail\'s is, and where the course leaves a rail out there is no wall (the fork)', () => {
  for (const id of ['s', 'fork']) {
    const L = lanesOf({ hx: 0.7, hy: 0.35 }, id), hit = grid(L), rails = L.course.fixtures.filter((f) => f.kind === 'rail');
    let walls = 0, gaps = 0;
    L.course.lanes.forEach((l, k) => {
      for (let i = 0; i < l.main.length - 1; i++) {
        const a = l.main[i], b = l.main[i + 1], m = a.map((v, j) => (v + b[j]) / 2), d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [-(b[1] - a[1]) / d, (b[0] - a[0]) / d], o = (C.LANE_W + C.RAIL_T) / 2;
        for (const s of [1, -1]) {
          const has = rails.some((f) => f.side === k && Math.hypot(f.p[0] - m[0] - n[0] * s * o, f.p[1] - m[1] - n[1] * s * o) < 0.004), up = m[2] + 0.012 + (l.lean ? ((l.lean[i] + l.lean[i + 1]) / 2) * s * 0.04 : 0), from = [m[0] + n[0] * s * 0.03, m[1] + n[1] * s * 0.03, up], t = hit(from, [m[0] + n[0] * s * 0.048, m[1] + n[1] * s * 0.048, up]);
          const other = !has && id === 'fork' && L.course.fixtures.some((f) => { if (f.kind !== 'rail' && f.kind !== 'rim') return false; return [0.04, 0.045, 0.05].some((q) => { const v = Q.rotate(Q.conj(f.q), [m[0] + n[0] * s * q - f.p[0], m[1] + n[1] * s * q - f.p[1], up - f.p[2]]); return Math.abs(v[0]) < f.size[0] / 2 + 0.003 && Math.abs(v[1]) < f.size[1] / 2 + 0.003 && Math.abs(v[2]) < f.size[2] / 2; }); }); if (other) continue;      // (another road's wall, or the plaza's)
          if (has) { walls++; assert.ok(t !== null && Math.abs(0.03 + t * 0.018 - C.LANE_W / 2) < 0.0003, `${id}: lane ${k} piece ${i}: the wall's inner face`); } else { gaps++; assert.strictEqual(t, null, `${id}: lane ${k} piece ${i}: a wall where the course has no rail`); }
        }
      }
    });
    assert.ok(walls > 5 && (id === 's' ? gaps === 0 : gaps > 0), `${id}: ${walls} walls, ${gaps} gaps`);
  }
});
// where the squares of a giant's outline lie on the table
const squares = (G, g, fn) => g.rows.forEach((r, j) => [...r].forEach((c, i) => { if (c !== '#') return; fn(...outOf(G, g.at[0] + (i + 0.5) * g.cell, g.at[1] + (j + 0.5) * g.cell), i, j); }));
test('the giants stay clear of the lanes and on the table, on every table size', () => {
  every((L, t, label) => {
    const g = GIANTS[L.map].parts.giant; let near = 9;
    for (const G of L.giants) if (G.part === 'giant') squares(G, g, (x, y) => {
      assert.ok(Math.abs(x) < t.hx + g.cell && Math.abs(y) < t.hy + g.cell, `${label}: off the table`);
      if (['gate', 'corner'].includes(K.MAPS.find((m) => m.id === L.map).giant)) return;                               // (it lies right behind the gate, partly under a hook's road, which may be low: the next test measures that)
      for (const k of [0, 1]) { const n = K.locate(L.course, k, [x, y, 0.05]); if (n.z < 0.05) near = Math.min(near, n.d); }      // (a lane high over it, and to the millimetre: the next test)
    });
    assert.ok(near > C.LANE_W / 2 + C.RAIL_T, `${label}: a giant is ${(near * 100).toFixed(1)} cm from the middle of a lane`);
  });
});
for (const id of MAPS) test(`${id}: no part of a giant sticks out into a lane, over it lower than a boulder needs, or under the table`, () => {
  every((L, t, label) => {
    const M = models[L.map], parts = [T.limbs(L, M.part)], g = M.part('giant');
    for (const G of L.giants) if (G.part === 'giant') { const p = []; for (let k = 0; k < g.p.length; k += 3) p.push(...outOf(G, g.p[k], g.p[k + 1]), g.p[k + 2] * G.s); parts.push({ p, i: g.i, giant: true }); }
    assert.strictEqual(parts[0].i.length > 0, L.giants.length > 2);
    for (const { p, i, giant } of parts) {
      // (asked for each square centimetre first: most of a giant is nowhere near a lane)
      const cell = new Map(), FAR = { d: 9, z: 0 }, far = (side, q) => { const x = Math.round(q[0] * 100), y = Math.round(q[1] * 100), k = `${side},${x},${y}`; cell.has(k) || cell.set(k, [0, 0.05, 0.1, 0.2, 0.3].every((z) => K.locate(L.course, side, [x / 100, y / 100, z]).d > 0.075)); return cell.get(k); };
      const at = (q) => [0, 1].map((side) => (far(side, q) ? FAR : K.locate(L.course, side, q))), V = []; for (let k = 0; k < p.length; k += 3) V.push(at(p.slice(k, k + 3)));
      const R = 0.015, tall = (d) => { const out = Math.max(0, d - (C.LANE_W / 2 - R)); return R + Math.sqrt(Math.max(0, R * R - out * out)); };      // (how high a boulder against the wall reaches, d from the lane's middle)
      const clear = (q, N) => N.forEach((n, side) => assert.ok(n.d > C.LANE_W / 2 - 0.0015 || q[2] < n.z + 0.0005 || q[2] > n.z + tall(n.d), `${label}: ${((q[2] - n.z) * 100).toFixed(1)} cm over lane ${side}, ${(n.d * 100).toFixed(2)} cm from its middle, at ${q.map((a) => a.toFixed(3))}`));
      for (let k = 0; k < i.length; k += 3) {
        const t3 = [i[k], i[k + 1], i[k + 2]], v = t3.map((j) => p.slice(3 * j, 3 * j + 3));
        if (!giant) assert.ok(v.some((q) => q[2] > 0), `${label}: a triangle under the table`);
        v.forEach((q, j) => clear(q, V[t3[j]]));
        if (giant) v.forEach((q, j) => V[t3[j]].forEach((n) => assert.ok(n.d > C.LANE_W / 2 + C.RAIL_T - 0.0005 || q[2] < 0.0005 || q[2] > n.z + C.RAIL_H || q[2] < n.z - C.FLOOR_T, `${label}: in a wall, ${(n.d * 100).toFixed(2)} cm from the middle, at ${q.map((a) => a.toFixed(3))}`)));
        if (t3.some((j) => V[j].some((n) => n.d < 0.06))) { const m = [0, 1, 2].map((a) => (v[0][a] + v[1][a] + v[2][a]) / 3); clear(m, at(m)); }
      }
    }
  }, [id]);
});
test('there is room at each start for the big hand and its post: no giant, pine or stone near them, and every column lower than the road the hand swings over', () => {
  every((L, t, label) => {
    for (const k of [0, 1]) {
      const c = L.course, P = c.lanes[k].main, d = [P[1][0] - P[0][0], P[1][1] - P[0][1]], l = Math.hypot(...d), at = K.padAt(c, k, 0.015), s = c.hinges[k].side;
      const post = [at[0] - (d[0] * 0.031 + d[1] * 0.066 * s) / l, at[1] - (d[1] * 0.031 - d[0] * 0.066 * s) / l], from = (x, y) => Math.hypot(x - post[0], y - post[1]), where = `${label}: side ${k}`;      // (as in hingeOf)
      assert.ok(L.giantFar(...post) > 0.03, `${where}: a giant is ${(L.giantFar(...post) * 100).toFixed(1)} cm from the post`);
      for (const q of L.place) if (q.part === 'pine' || q.part === 'stone') assert.ok(from(q.x, q.y) > 0.05 && (from(q.x, q.y) > 0.11 || q.z + 0.1 * q.s < P[0][2] - 0.03), `${where}: a ${q.part} ${(from(q.x, q.y) * 100).toFixed(1)} cm from the post`);
      for (const e of L.columns) if (from(e.x, e.y) < 0.095) assert.ok(e.h <= P[0][2] - C.FLOOR_T + 0.0005, `${where}: a column in the hand's way`);
    }
  });
});
test('the track runs from behind the gate into the ear: on the table, clear of the lanes, no bend too tight for a boulder', () => {
  every((L, t, label) => {
    L.tracks.forEach((W, k) => {
      assert.ok(W.r > 0.03, `${label}: bend ${(W.r * 100).toFixed(1)} cm`);
      const gate = L.course.gates[k], G = L.giants.find((q) => q.part === 'giant' && q.side === k), ear = outOf(G, ...GIANTS[L.map].ear), e = W.P[W.P.length - 1];
      assert.ok(Math.hypot(W.P[0][0] - gate[0], W.P[0][1] - gate[1]) < 0.01 && Math.hypot(e[0] - ear[0], e[1] - ear[1]) < 0.02, label);
      for (const p of W.P.slice(1)) {
        assert.ok(Math.abs(p[0]) <= t.hx - 0.037 && Math.abs(p[1]) <= t.hy - 0.037, `${label}: the track leaves the table`);
        const at = K.locate(L.course, k, [...p.slice(0, 2), 0.05]); assert.ok(at.d > 0.088 || at.z > 0.1, `${label}: the track runs into side ${k}'s lane`);      // (or that road passes high over it: the double spiral)
      }
    });
  });
});
test('no side of a column is taller than its picture: higher ones are stacked', () => {
  for (const m of [1, 2.5]) {
    const L = T.landscape(S14, 's', m), { p, n } = L.stone; let seen = 0;
    for (let k = 0; k + 11 < p.length; k += 3) {
      if (Math.abs(n[k + 2]) > 1e-6 || Math.abs(Math.hypot(p[k + 3] - p[k], p[k + 4] - p[k + 1]) - KIT.column.r) > 1e-4 || Math.abs(p[k + 2] - p[k + 5]) > 1e-9 || p[k + 6] !== p[k + 3] || p[k + 9] !== p[k]) continue;
      seen++; assert.ok(p[k + 8] - p[k + 2] <= KIT.column.tall + 1e-9, `${p[k + 8] - p[k + 2]} m`);
    }
    assert.ok(seen > 500, `${seen} sides`);
  }
});
test('columns that hang under a lane leave an arch open: over the ground, over every other lane there, with nothing standing under the middle of it', () => {
  every((L, t, label) => {
    const hung = L.columns.filter((c) => c.foot), M_ = K.MAPS.find((m) => m.id === L.map), arches = (L.course.drops.length ? M_.dropArches : M_.arches) || [];
    assert.strictEqual(hung.length > 0, arches.length > 0, label);
    for (const e of hung) {
      assert.ok(e.foot > 0.01 && e.foot < e.h, `${label}: a column from ${e.foot} to ${e.h}`);
      assert.ok(e.d < C.LANE_W / 2 + C.RAIL_T || L.columns.some((q) => q !== e && q.d < e.d && Math.hypot(q.x - e.x, q.y - e.y) < KIT.column.r * 1.8 && Math.min(q.h, e.h) - Math.max(q.foot || 0, e.foot) > 0.005), `${label}: a column hangs from nothing`);
      for (const W of L.ways) for (let d = 0; d < W.len; d += 0.01) { const p = W.at(d, 0, 0); assert.ok(Math.hypot(p[0] - e.x, p[1] - e.y) > C.LANE_W / 2 + C.RAIL_T || p[2] > e.h - 0.004 || p[2] + 0.045 < e.foot, `${label}: a column hangs into a lane`); }
    }
    const [a] = arches; if (!a) return;
    if (a.length === 2) {                                                                               // (the fork's: under the middle of the start ramp, and of the plaza)
      const R = L.course.ramp, b = arches[1], x = ((b[0] + b[1]) / 2 / 95) * (t.hx - C.MARGIN), l = L.course.lanes[0], z = K.locate(L.course, 0, [-x, l.main[0][1], 1]).z; assert.ok(R && z > 0);
      for (const e of L.columns) if (Math.abs(Math.abs(e.x) - x) < 0.02 && e.h > z * 0.8 && K.locate(L.course, e.x < 0 ? 0 : 1, [e.x, e.y, z]).d < 0.03) assert.ok(e.foot > z / 2, `${label}: the arch under the ramp is shut`);
      const pz = L.course.plazas[0]; if (pz.z > 0.036) for (const e of L.columns) if (Math.abs(e.x) < 0.03 && Math.abs(e.y - pz.v) < 0.02) assert.ok(e.foot > Math.min(pz.z / 2, pz.z - 0.031), `${label}: the arch under the plaza is shut`);      // (under a low course's plaza, 4 cm up, a column's stump takes most of the height; lower than 3.6 cm there is no room for an arch)
      return;
    }                                                               // (the first one is under the start: its middle, from the ground to half the lane's height)
    const mid = [((a[0] + a[2]) / 2 - 95) / 95 * (t.hx - C.MARGIN), (57.5 - (a[1] + a[3]) / 2) / 57.5 * (t.hy - C.MARGIN)], z = K.locate(L.course, 0, [...mid, 0]).z;
    for (const e of L.columns) if (Math.hypot(e.x - mid[0], e.y - mid[1]) < 0.03) assert.ok(e.foot > z / 2, `${label}: the arch under the start is shut`);
  });
});
test('two small standing stones mark where every ward begins, each on the wall beside the road, solid, and no higher than the ward', () => {
  every((L, t, label) => {
    const c = L.course, S = T.solids(L, c), inside = (b, p) => Q.rotate(Q.conj(b.q), p.map((v, j) => v - b.p[j])).every((v, j) => Math.abs(v) <= b.size[j] / 2 + 1e-6), stones = L.place.filter((p) => p.ward !== undefined);
    assert.deepStrictEqual(stones.map((p) => p.ward), [0, 0, 1, 1], label);
    for (const p of stones) {
      const l = c.lanes[1 - p.ward], n = K.locate(c, 1 - p.ward, [p.x, p.y, p.z]); assert.ok(Math.abs(l.length - n.at - c.wards[p.ward]) < 0.02 && n.d > C.LANE_W / 2, `${label}: where the ward begins`);
      assert.ok(c.fixtures.some((f) => f.kind === 'rail' && inside(f, [p.x, p.y, p.z - 0.003])), `${label}: on a wall`); assert.ok(C.RAIL_H + 0.1 * p.s <= C.WARD.h + 1e-9, label);
      assert.ok(S.some((b) => inside(b, [p.x, p.y, p.z + 0.09 * p.s])), `${label}: solid`);
    }
  });
});
test('nothing stands in a lane or grows up through it', () => {
  every((L, t, label) => {
    for (const p of L.place) if (p.part === 'pine' || p.part === 'stone') for (const k of [0, 1]) { const n = K.locate(L.course, k, [p.x, p.y, p.z]); assert.ok(n.d > C.LANE_W / 2 + (p.ward === undefined ? C.RAIL_T : 0) || n.z < p.z - 0.02 || p.z + 0.1 * p.s < n.z - C.FLOOR_T, `${label}: a ${p.part}`); }      // (or it is lower than the lane over it)
    for (const p of L.place) if (p.part === 'pine') for (const e of L.columns) assert.ok(Math.hypot(p.x - e.x, p.y - e.y) > KIT.column.r || p.z > e.h - 0.001 || p.z + 0.1 * p.s < (e.foot || 0), `${label}: a pine in a column`);
  });
});
test('every page builds the same land, also on a table that was moved or turned; a map without giants, or a table too small, has none', () => {
  for (const id of MAPS) { const [a, b] = [{}, { cx: 3, cy: -2, ang: 1.1, z: 0.8 }].map((at) => T.landscape(Object.assign({}, at, S14), id)); assert.deepStrictEqual([a.stone, a.glow, a.place, a.giants], [b.stone, b.glow, b.place, b.giants], id); }
  const t = S14, a = T.landscape(t, 's'), b = T.landscape(Object.assign({ cx: 3, cy: -2, ang: 1.1, z: 0.8 }, t), 's');
  assert.deepStrictEqual([a.stone, a.glow, a.place, a.giants], [b.stone, b.glow, b.place, b.giants]);
  assert.ok(!/Math\.random/.test(fs.readFileSync(path.join(__dirname, 'land.js'), 'utf8').replace(/\/\/.*/g, '')));
  for (const l of [a.stone.p, a.stone.n, a.stone.t, a.stone.c, a.glow[0].p, a.glow[1].p]) assert.ok(l.length && l.every(Number.isFinite));
  const g = GIANTS.s; delete GIANTS.s; try { assert.strictEqual(T.landscape(t, 's'), null); } finally { GIANTS.s = g; }
  assert.strictEqual(T.landscape({ hx: 0.5, hy: 0.25 }, 's'), null);
  assert.strictEqual(T.landscape(null, 's'), null);
});
test('a whole map stays within STYLE.md\'s limit of 50,000 triangles on tables up to 2.4 x 1.0 m, and the files of any map under 8 MB', (t_) => {
  const belly = glb(path.join(__dirname, 'models', 'belly.glb')), most = {};
  for (const id of MAPS) assert.ok(models.kit.bytes + models[id].bytes + (id === 'switchbacks' ? belly.bytes : 0) < 8e6, `${id}: ${models.kit.bytes + models[id].bytes} bytes`);
  every((L, t, label) => {
    const M = models[L.map], tris = (n) => (M.names.includes(n) ? M : models.kit).part(n).i.length / 3;
    const still = [L.stone, ...L.glow, T.limbs(L, M.part)].reduce((a, x) => a + x.i.length / 3, 0) + L.place.reduce((a, p) => a + tris(p.part), 0) + 2 * (tris('giant') + tris('eyelids')) + (L.screws || []).reduce((a, w) => { const s = T.screwShape(w); return a + (s.stone.i.length + s.rim.i.length) / 3; }, 0)
      + (L.bellies.length ? T.bellies(L, belly.part('belly')).i.length / 3 + L.bellies.reduce((a, b) => a + b.pines.length, 0) * tris('pine') : 0); most[L.map] = Math.max(most[L.map] || 0, L.course.height > 1 ? 0 : still);
    assert.ok(still < (L.course.height > 1 ? 53000 : 50000), `${label}: ${still} triangles`);      // (the traps that players set come on top, each with a limit of its own: STYLE.md)
  });
  t_.diagnostic(JSON.stringify(most));
});
test('the scenery is solid where it is seen: boxes under the giants and the columns, none in a lane or on the way to the ear, not too many', () => {
  every((L, t, label) => {
    const S = T.solids(L, L.course);
    // (measured on Jolt, one rebuild a step as the referee does it: 1,730 still boxes with the course's take 10 ms to rebuild and cost a plain step nothing; 200 more still hold)
    assert.ok(S.length < (L.course.height > 1 ? 1400 : 1300) && S.every((b) => b.size.concat(b.p, b.q).every(Number.isFinite)), `${label}: ${S.length} boxes`);
    const top = (x, y) => Math.max(0, ...S.filter((b) => { const l = Q.rotate(Q.conj(b.q), [x - b.p[0], y - b.p[1], 0]); return Math.abs(l[0]) <= b.size[0] / 2 && Math.abs(l[1]) <= b.size[1] / 2; }).map((b) => b.p[2] + b.size[2] / 2));
    for (const part of ['giant', ...(L.giants.some((g) => g.part === 'reach') ? ['reach'] : [])]) {
      let on = 0, all = 0; squares(L.giants.find((g) => g.part === part), GIANTS[L.map].parts[part], (x, y, i, j) => { if (i % 4 || j % 4 || (part === 'reach' && [0, 1].some((k) => K.locate(L.course, k, [x, y, 0]).d < C.LANE_W / 2 + C.RAIL_T))) return; all++; if (top(x, y) > 0.004) on++; });
      assert.ok(on / all > 0.8, `${label}: ${on} of ${all} places of ${part} are solid`);
    }
    for (const c of L.columns) if (c.d > 0.022 && !c.shut) assert.ok(top(c.x, c.y) - c.h > -0.03 * Math.max(1, L.course.height), `${label}: a column`);
    L.ways.forEach((W) => { for (let d = 0; d < W.len; d += 0.03) for (const y of [-0.03, 0, 0.03]) { const p = W.at(d, y, 0); assert.ok(top(p[0], p[1]) <= p[2] + 1e-6, `${label}: in a lane`); } });
    L.tracks.forEach((W) => { for (let d = 0; d < W.len; d += 0.01) { const p = W.at(d, 0, 0); assert.strictEqual(top(p[0], p[1]), 0, `${label}: on the way to the ear`); } });
  });
});
test('no map asks the physics for more still boxes than it has room for: course, scenery and posts leave 200 of its 2,048 to the blocks, the hands and the room (a high one 130)', () => {
  const P = require('./post.js'); let most = 0, who = '';
  every((L, t, label) => { const n = L.course.fixtures.length + T.solids(L, L.course).length + P.postSolids(L.course).length - (L.course.height > 1 ? 70 : 0); if (n > most) { most = n; who = label; } });
  assert.ok(most <= 1840, `${who}: ${most} boxes`);
});
test('no column just past a lane\'s open end is drawn without its top (it left a hole: headset run 2026-12-22)', () => {
  for (const L of MAPS.map((id) => T.landscape(S14, id))) for (const c of L.columns) {
    const { p, n, i } = L.stone;
    const start = L.course.lanes.some((l) => { const a = l.main[0], b = l.main[1], d = Math.hypot(b[0] - a[0], b[1] - a[1]), u = ((c.x - a[0]) * (b[0] - a[0]) + (c.y - a[1]) * (b[1] - a[1])) / d; return u < 0 && Math.hypot(c.x - a[0], c.y - a[1]) < 0.06; });
    if (c.taken) continue;      // (a hand comes up there: it is drawn with the stones that move, and shut at rest: giant-hand-switchbacks.test.js)
    if (!start || (L.course.ramp && L.roads.slice(2).some((D) => D.some((q) => Math.hypot(q[0] - c.x, q[1] - c.y) < 0.03 && q[2] > c.h)))) continue;      // (the fork's long road passes there: it hides that top)
    let top = false; for (let k = 0; k < i.length && !top; k += 3) { const v = [i[k], i[k + 1], i[k + 2]]; top = v.every((q) => n[3 * q + 2] > 0.99 && Math.abs(p[3 * q + 2] - c.h) < 1e-6 && Math.hypot(p[3 * q] - c.x, p[3 * q + 1] - c.y) < KIT.column.r + 1e-6); }
    assert.ok(top, `the column at ${c.x.toFixed(3)}, ${c.y.toFixed(3)}`);
  }
});
test('there is ground wherever no column and no giant stands, also under a lane that is high enough to look under (the S had slits at the foot of its columns)', () => {
  const r = KIT.column.r, up = Math.sqrt(3) * r, E = 0.011;
  every((L, t, label) => {
    const nx = Math.floor((2 * t.hx) / E), ny = Math.floor((2 * t.hy) / E), X = (a) => (a + 0.6) * E - t.hx, Y = (b) => (b + 0.6) * E - t.hy, there = new Uint8Array(nx * ny), { p, i } = L.stone;
    const mark = (x0, y0, x1, y1, inside) => { for (let a = Math.max(0, Math.ceil((x0 + t.hx) / E - 0.6)); a < nx && X(a) <= x1; a++) for (let b = Math.max(0, Math.ceil((y0 + t.hy) / E - 0.6)); b < ny && Y(b) <= y1; b++) if (inside(X(a), Y(b))) there[a * ny + b] = 1; };
    for (let k = 0; k < i.length; k += 3) {
      const [A, B, D] = [i[k], i[k + 1], i[k + 2]].map((n) => [p[3 * n], p[3 * n + 1], p[3 * n + 2]]), side = (P, Q_, x, y) => (Q_[0] - P[0]) * (y - P[1]) - (Q_[1] - P[1]) * (x - P[0]);
      if (Math.max(A[2], B[2], D[2]) < 0.003) mark(Math.min(A[0], B[0], D[0]), Math.min(A[1], B[1], D[1]), Math.max(A[0], B[0], D[0]), Math.max(A[1], B[1], D[1]), (x, y) => { const q = [side(A, B, x, y), side(B, D, x, y), side(D, A, x, y)]; return q.every((v) => v > -1e-9) || q.every((v) => v < 1e-9); });
    }
    for (const e of L.columns) if (!e.foot) mark(e.x - r, e.y - up / 2, e.x + r, e.y + up / 2, (x, y) => Math.abs(e.x - x) * Math.sqrt(3) + Math.abs(e.y - y) <= up + 1e-5);
    const low = L.roads.flat().filter((q) => q[2] < 0.03), bare = [];
    there.forEach((v, n) => { const x = X(Math.floor(n / ny)), y = Y(n % ny); if (!v && L.giantFar(x, y) >= 0.005 && !low.some((q) => Math.hypot(q[0] - x, q[1] - y) < 0.06)) bare.push(`${x.toFixed(3)}, ${y.toFixed(3)}`); });
    assert.equal(bare.length, 0, `${label}: no ground at ${bare.slice(0, 3).join(' and ')}`);
  });
});
test('the fork\'s bridges: loose stones that fill the gap in the road; cracked they stay where they were to 4 mm, never higher; broken they go where their stones go', () => {
  for (const [l, w, h] of [[1.2, 0.6, 1], [1.4, 0.7, 0.5], [2.4, 1, 1.5]]) {
    const L = landOf({ hx: l / 2, hy: w / 2 }, 'fork', h); assert.strictEqual(L.bridges.length, 2); assert.strictEqual(landOf({ hx: 0.7, hy: 0.35 }, 's', 1).bridges.length, 0);
    for (const e of L.columns) L.course.bridge.forEach((B, k) => { const n = L.course.lanes[k], at = K.locate(L.course, k, [e.x, e.y, K.along(n.main, n.cumMain, (B.from + B.to) / 2)[2]]); assert.ok(at.side || at.d > C.LANE_W / 2 || at.at < B.from - 0.001 || at.at > B.to + 0.001, 'a column left where the bridge was'); });
    for (const B of L.bridges) { assert.strictEqual(B.length, 4); B.forEach((s, j) => {
      const all = (n, lies) => { const f = T.bridgePose(B, j, n, lies), P = []; for (let i = 0; i < s.stone.p.length; i += 3) P.push(T.bridgePoint(s, f, s.stone.p.slice(i, i + 3))); return P; }, was = all(0);
      was.forEach((p, i) => assert.ok(Math.hypot(...p.map((v, m) => v - s.stone.p[3 * i + m])) < 1e-9));
      for (const n of [1, 2]) all(n).forEach((p, i) => { { const g = Math.hypot(...p.map((v, m) => v - was[i][m])); assert.ok(g < 0.004, `stone ${j} after ${n}: ${(g * 1000).toFixed(1)} mm`); } assert.ok(p[2] < was[i][2] + 0.0012, `${(p[2] - was[i][2]) * 1000} mm up`); });
      const h = B.home[j], at = { p: [0.3, -0.2, 0.1], q: [0.5, -0.5, 0.5, 0.5] }; all(1, h).forEach((p, i) => assert.ok(Math.hypot(...p.map((v, m) => v - all(1)[i][m])) < 1e-9, 'at home'));
      const Q = require('../../engine/client/index.js').physics.quat; all(1, at).forEach((p, i) => { const l = Q.rotate(Q.conj(at.q), p.map((v, m) => v - at.p[m])), l0 = Q.rotate(Q.conj(h.q), all(1)[i].map((v, m) => v - h.p[m])); assert.ok(Math.hypot(...l.map((v, m) => v - l0[m])) < 1e-9, 'it goes with its stone'); const d = Math.min(...h.parts.map((x) => Math.hypot(...l.map((v, m) => Math.max(0, Math.abs(v - x.p[m]) - x.size[m] / 2))))); assert.ok(d < 0.006, `${j}: drawn ${(d * 1000).toFixed(1)} mm outside what is solid`); });
    }); }
  }
});
const Tr = require('./traps/base.js');
test('the traps: each free place on a road has a ring in the colour of the side that may use it; and every kind of trap, with every kind of button, has a shape that lies on its road, light enough, and one for the hand', () => {
  const tris = (x) => (x.stone.i.length + x.glow.i.length) / 3;
  for (const [id, h] of [['fork', 0.5], ['s', 1.5], ['spiral', 1]]) {
    const L = T.landscape(S14, id, h), c = L.course; assert.strictEqual(L.rings.length, 2 * c.traps[0].length); assert.ok(!L.place.some((p) => p.part === 'tray' || p.part === 'shelf'), 'each side\'s stand is a model of its own (models/tunnels.glb)');
    for (const r of L.rings) { const z0 = K.fromCommon(c, c.traps[r.lane][r.i].p); assert.strictEqual(r.side, 1 - r.lane); assert.ok(r.glow.i.length); for (let i = 0; i < r.glow.p.length; i += 3) assert.ok(Math.hypot(r.glow.p[i] - z0[0], r.glow.p[i + 1] - z0[1]) < 0.0275); }
    for (const kind of Tr.TRAPS) for (const button of Tr.BUTTONS) for (const [i, y] of c.traps[1].entries()) {
      const x = Tr.newTrap(0, i, kind, button), s = K.spotOn(c, 1, y.at - 0.12), b = Tr.buttonAt(c, 1, x, [s.p[0], s.p[1], s.p[2] + 0.02]), label = `${id} ${i} ${kind} ${button}`; if (!b) continue;
      const lies = Tr.trapShape(T.tools, L, x, false).parts, alone = Tr.trapShape(T.tools, L, x, true).parts; assert.ok(lies.some((p) => p.by.id === button) && !alone.some((p) => p.by.id === button), label);
      const parts = Tr.trapShape(T.tools, L, Object.assign(x, b), false).parts, sum = parts.reduce((a, p) => a + tris(p), 0); assert.ok(sum > 20 && sum < (kind === 'road' ? 1200 : 700), `${label}: ${sum} triangles`);
      const live = x.at !== null && (Tr.buttonOf(x).live !== null); assert.ok(live);
      for (const p of parts) { if (p.to) for (const w of ['stone', 'glow']) assert.strictEqual(p.to[w].p.length, p[w].p.length, label); for (const w of ['stone', 'glow']) { assert.ok(p[w].p.every(Number.isFinite) && p[w].i.every((q) => q < p[w].p.length / 3), label); for (let q = 0; q < p[w].p.length; q += 3) { const at = K.onRoad(c, 1, K.toCommon(c, p[w].p.slice(q, q + 3))); assert.ok(at.d < 0.062, `${label}: ${at.d} off its road`); } } }
    }
  }
  for (const [ids, of] of [[Tr.TRAPS, (id) => Tr.trapOf({ kind: id })], [Tr.BUTTONS, (id) => Tr.buttonOf({ button: id })]]) for (const id of ids) { const o = of(id).loose(T.tools); assert.ok(tris(o) > 20 && tris(o) < 400 && o.glow.i.length, id); assert.ok(o.stone.p.every((v, i) => Math.abs(v) < (i % 3 === 2 ? 0.03 : 0.045)), `${id}: it fits in a hand`); assert.ok(of(id).name); }
});
