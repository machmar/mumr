// The land built for a table (land.js): it lies on the physics' boxes of fitCourse(), with the same gaps in the rails; the giants stay clear of
// the lanes on every table; it is the same land every time; the whole map stays light. No THREE, no DOM.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const T = require('./land.js');
const K = require('./course.js');
const { KIT } = require('./models/kit.js');
const Q = require('../../engine/client/index.js').physics.quat;

const SIZES = [[1.4, 0.7], [1.5, 0.75], [1.6, 0.8], [1.8, 0.7], [1.4, 1.0], [2.0, 1.0], [2.4, 0.8], [2.4, 1.0], [1.5, 1.5]].map(([l, w]) => ({ hx: l / 2, hy: w / 2 }));
const name = (t) => `${(2 * t.hx).toFixed(1)} x ${(2 * t.hy).toFixed(1)}`;
const C = K.C;
// the triangles of the land, in 5 cm squares, and where a line from a to b first meets one (0..1 along it, or null)
function grid(L) {
  const tri = [], cell = new Map(), { p, i } = L.stone, at = (k) => [p[3 * k], p[3 * k + 1], p[3 * k + 2]], S = 0.05;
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
const list = () => ({ p: [], n: [], t: [], c: [], i: [] });
const lanesOf = (t, id) => { const L = { stone: list(), course: K.fitCourse(Object.assign({ cx: 0, cy: 0, ang: 0, z: 0 }, t), id) }; T.laneStrips(L.course, L.stone, [list(), list()]); return L; };
const move = (f, v) => Q.rotate(f.q, v).map((x, j) => x + f.p[j]);

function liesOnBoxes(L, label, off = 0.0015) {
  const hit = grid(L), F = L.course.fixtures;
  for (const f of F) {
    if (f.kind !== 'floor' && f.kind !== 'rail') continue;
    const x = f.size[0] / 2 - 0.007, z = f.size[2] / 2;                                           // (in a tight bend the rails' boxes run into each other at their ends, so only their middles are compared)
    for (const a of f.kind === 'floor' ? [-0.8, 0, 0.8] : [0]) for (const b of f.kind === 'floor' ? [-0.9, 0, 0.9] : [0]) {
      const t = hit(move(f, [x * a, (f.size[1] / 2) * b, z + 0.005]), move(f, [x * a, (f.size[1] / 2) * b, z - 0.005]));
      assert.ok(t !== null && Math.abs(t * 0.01 - 0.005) < off, `${label}: the top of a ${f.kind} at ${f.p.map((v) => v.toFixed(3))} is ${t === null ? 'not there' : `${((0.5 - t) * 10).toFixed(2)} mm off`}`);
    }
  }
  return hit;
}
test('the lanes and walls lie on the physics\' boxes, on every table size', () => {
  for (const t of SIZES) liesOnBoxes(T.landscape(t, 's'), name(t));
  for (const t of [SIZES[0], SIZES[7]]) liesOnBoxes(lanesOf(t, 'crossing'), `crossing ${name(t)}`);      // shortcut: not the maps with sharp corners, where the boxes run into each other; look at those when they get their giants
});
test('a wall\'s inner face is where the rail\'s is, and where the course leaves a rail out there is no wall (the fork)', () => {
  for (const id of ['s', 'fork']) {
    const L = lanesOf({ hx: 0.7, hy: 0.35 }, id), hit = grid(L), rails = L.course.fixtures.filter((f) => f.kind === 'rail');
    let walls = 0, gaps = 0;
    L.course.lanes.forEach((l, k) => {
      for (let i = 0; i < l.main.length - 1; i++) {
        const a = l.main[i], b = l.main[i + 1], m = a.map((v, j) => (v + b[j]) / 2), d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [-(b[1] - a[1]) / d, (b[0] - a[0]) / d], o = (C.LANE_W + C.RAIL_T) / 2;
        for (const s of [1, -1]) {
          const has = rails.some((f) => f.side === k && Math.hypot(f.p[0] - m[0] - n[0] * s * o, f.p[1] - m[1] - n[1] * s * o) < 0.004), up = m[2] + 0.012, from = [m[0] + n[0] * s * 0.03, m[1] + n[1] * s * 0.03, up], t = hit(from, [m[0] + n[0] * s * 0.048, m[1] + n[1] * s * 0.048, up]);
          if (has) { walls++; assert.ok(t !== null && Math.abs(0.03 + t * 0.018 - C.LANE_W / 2) < 0.0003, `${id}: lane ${k} piece ${i}: the wall's inner face`); } else { gaps++; assert.strictEqual(t, null, `${id}: lane ${k} piece ${i}: a wall where the course has no rail`); }
        }
      }
    });
    assert.ok(walls > 5 && (id === 's' ? gaps === 0 : gaps > 0), `${id}: ${walls} walls, ${gaps} gaps`);
  }
});
test('the giants stay clear of the lanes and on the table, on every table size', () => {
  const g = KIT.giant;
  for (const t of SIZES) {
    const L = T.landscape(t, 's'); let near = 9;
    for (const G of L.giants) g.rows.forEach((r, j) => [...r].forEach((c, i) => {
      if (c !== '#') return;
      const s = G.yaw ? -1 : 1, x = G.x + s * (g.at[0] + (i + 0.5) * g.cell), y = G.y + s * (g.at[1] + (j + 0.5) * g.cell);
      assert.ok(Math.abs(x) < t.hx + g.cell && Math.abs(y) < t.hy + g.cell, `${name(t)}: off the table`);
      for (const k of [0, 1]) near = Math.min(near, K.locate(L.course, k, [x, y, 0.05]).d);
    }));
    assert.ok(near - g.cell * 0.71 > C.LANE_W / 2 + C.RAIL_T, `${name(t)}: a giant is ${(near * 100).toFixed(1)} cm from the middle of a lane`);
  }
});
test('the track runs from behind the gate into the ear: on the table, clear of the lanes, no bend too tight for a boulder', () => {
  for (const t of SIZES) {
    const L = T.landscape(t, 's');
    L.tracks.forEach((W, k) => {
      assert.ok(W.r > 0.03, `${name(t)}: bend ${(W.r * 100).toFixed(1)} cm`);
      const gate = L.course.gates[k], G = L.giants[k], s = k ? -1 : 1, ear = [G.x + s * KIT.giant.ear[0], G.y + s * KIT.giant.ear[1]], e = W.P[W.P.length - 1];
      assert.ok(Math.hypot(W.P[0][0] - gate[0], W.P[0][1] - gate[1]) < 0.01 && Math.hypot(e[0] - ear[0], e[1] - ear[1]) < 0.02, name(t));
      for (const p of W.P.slice(1)) {
        assert.ok(Math.abs(p[0]) <= t.hx - 0.037 && Math.abs(p[1]) <= t.hy - 0.037, `${name(t)}: the track leaves the table`);
        assert.ok(K.locate(L.course, k, [...p.slice(0, 2), 0.05]).d > 0.088, `${name(t)}: the track runs into side ${k}'s lane`);
      }
    });
  }
});
test('no side of a column is taller than its picture: higher ones are stacked', () => {
  for (const m of [1, 2.5]) {
    const L = T.landscape(SIZES[0], 's', m), { p, n } = L.stone; let seen = 0;
    for (let k = 0; k + 11 < p.length; k += 3) {
      if (Math.abs(n[k + 2]) > 1e-6 || Math.abs(Math.hypot(p[k + 3] - p[k], p[k + 4] - p[k + 1]) - KIT.column.r) > 1e-4 || Math.abs(p[k + 2] - p[k + 5]) > 1e-9 || p[k + 6] !== p[k + 3] || p[k + 9] !== p[k]) continue;
      seen++; assert.ok(p[k + 8] - p[k + 2] <= KIT.column.tall + 1e-9, `${p[k + 8] - p[k + 2]} m`);
    }
    assert.ok(seen > 500, `${seen} sides`);
  }
});
test('nothing stands in a lane', () => {
  for (const t of SIZES) {
    const L = T.landscape(t, 's');
    for (const p of L.place) if (p.part === 'pine' || p.part === 'stone') for (const k of [0, 1]) assert.ok(K.locate(L.course, k, [p.x, p.y, 0.05]).d > C.LANE_W / 2 + C.RAIL_T, `${name(t)}: a ${p.part}`);
  }
});
test('every page builds the same land, also on a table that was moved or turned; a map without giants, or a table too small, has none', () => {
  const t = SIZES[0], a = T.landscape(t, 's'), b = T.landscape(Object.assign({ cx: 3, cy: -2, ang: 1.1, z: 0.8 }, t), 's');
  assert.deepStrictEqual([a.stone, a.glow, a.place, a.giants], [b.stone, b.glow, b.place, b.giants]);
  assert.ok(!/Math\.random/.test(fs.readFileSync(path.join(__dirname, 'land.js'), 'utf8').replace(/\/\/.*/g, '')));
  for (const l of [a.stone.p, a.stone.n, a.stone.t, a.stone.c, a.glow[0].p, a.glow[1].p]) assert.ok(l.length && l.every(Number.isFinite));
  assert.strictEqual(T.landscape(t, 'crossing'), null);
  assert.strictEqual(T.landscape({ hx: 0.5, hy: 0.25 }, 's'), null);
  assert.strictEqual(T.landscape(null, 's'), null);
});
test('a whole map stays within STYLE.md\'s limit of 50,000 triangles on tables up to 2.4 x 1.0 m, and the kit under 8 MB', () => {
  const file = path.join(__dirname, 'models', 'kit.glb'), b = fs.readFileSync(file), J = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()), n = {};
  for (const o of J.nodes) if (o.mesh !== undefined) n[o.name] = J.meshes[o.mesh].primitives.reduce((a, p) => a + J.accessors[p.indices].count / 3, 0);
  assert.ok(b.length < 8e6, `${b.length} bytes`);
  for (const t of SIZES) {
    const L = T.landscape(t, 's'), all = [L.stone, ...L.glow].reduce((a, x) => a + x.i.length / 3, 0) + L.place.reduce((a, p) => a + n[p.part], 0) + 2 * (n.giant + n.eyelids);
    assert.ok(all < 50000, `${name(t)}: ${all} triangles`);
  }
});
test('the scenery is solid where it is seen: boxes under the giants and the columns, none in a lane or on the way to the ear, not too many', () => {
  for (const t of SIZES) {
    const L = T.landscape(t, 's'), S = T.solids(L, L.course);
    assert.ok(S.length < 1200 && S.every((b) => b.size.concat(b.p, b.q).every(Number.isFinite)), `${name(t)}: ${S.length} boxes`);
    const top = (x, y) => Math.max(0, ...S.filter((b) => { const l = Q.rotate(Q.conj(b.q), [x - b.p[0], y - b.p[1], 0]); return Math.abs(l[0]) <= b.size[0] / 2 && Math.abs(l[1]) <= b.size[1] / 2; }).map((b) => b.p[2] + b.size[2] / 2));
    const G = L.giants[0]; let on = 0, all = 0;
    KIT.giant.rows.forEach((r, j) => { if (j % 4) return; [...r].forEach((c, i) => { if (i % 4 || c !== '#') return; all++; if (top(G.x + KIT.giant.at[0] + (i + 0.5) * KIT.giant.cell, G.y + KIT.giant.at[1] + (j + 0.5) * KIT.giant.cell) > 0.004) on++; }); });
    assert.ok(on / all > 0.8, `${name(t)}: ${on} of ${all} places of the giant are solid`);
    for (const c of L.columns) if (c.d > 0.022) assert.ok(Math.abs(top(c.x, c.y) - c.h) < 0.03, 'a column');
    L.ways.forEach((W) => { for (let d = 0; d < W.len; d += 0.03) for (const y of [-0.03, 0, 0.03]) { const p = W.at(d, y, 0); assert.ok(top(p[0], p[1]) <= p[2] + 1e-6, `${name(t)}: in a lane`); } });
    L.tracks.forEach((W) => { for (let d = 0; d < W.len; d += 0.01) { const p = W.at(d, 0, 0); assert.strictEqual(top(p[0], p[1]), 0, `${name(t)}: on the way to the ear`); } });
  }
});
test('no column just past a lane\'s open end is drawn without its top (it left a hole: headset run 2026-12-22)', () => {
  const L = T.landscape(SIZES[0], 's'), { p, n, i } = L.stone;
  for (const c of L.columns) {
    const start = L.course.lanes.some((l) => { const a = l.main[0], b = l.main[1], d = Math.hypot(b[0] - a[0], b[1] - a[1]), u = ((c.x - a[0]) * (b[0] - a[0]) + (c.y - a[1]) * (b[1] - a[1])) / d; return u < 0 && Math.hypot(c.x - a[0], c.y - a[1]) < 0.06; });
    if (!start) continue;
    let top = false; for (let k = 0; k < i.length && !top; k += 3) { const v = [i[k], i[k + 1], i[k + 2]]; top = v.every((q) => n[3 * q + 2] > 0.99 && Math.abs(p[3 * q + 2] - c.h) < 1e-6 && Math.hypot(p[3 * q] - c.x, p[3 * q + 1] - c.y) < KIT.column.r + 1e-6); }
    assert.ok(top, `the column at ${c.x.toFixed(3)}, ${c.y.toFixed(3)}`);
  }
});
