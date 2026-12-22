// The courses fitted to a table (course.js, maps.js): paths, both lanes equal, where a point is along a lane. No THREE, no DOM.
const test = require('node:test');
const assert = require('node:assert');
const T = require('./course.js');

const TABLE = { cx: 2, cy: 1, hx: 0.7, hy: 0.35, ang: 0.5, z: 0.74 };
const len = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);

test('every map fits a 1.4 x 0.7 table; a 0.9 x 0.4 table is refused', () => {
  assert.ok(T.MAPS.length >= 5);
  for (const m of T.MAPS) {
    assert.strictEqual(T.fitCourse({ cx: 0, cy: 0, hx: 0.45, hy: 0.2, ang: 0, z: 0.74 }, m.id), null, m.id);
    const c = T.fitCourse(TABLE, m.id);
    assert.ok(c, m.id);
    assert.strictEqual(c.map, m.id);
    for (const f of c.fixtures) assert.ok(f.size.concat(f.p, f.q).every(Number.isFinite), `${m.id}: ${f.kind}`);
    for (const k of [0, 1]) for (const p of [c.gates[k], c.sticks[k], c.trays[k].fixed, c.trays[k].loose]) assert.ok(p.every(Number.isFinite), m.id);
  }
});
test('both lanes of every map are the same length, and start high and end at the table', () => {
  for (const m of T.MAPS) {
    const c = T.fitCourse(TABLE, m.id), [a, b] = c.lanes;
    assert.ok(Math.abs(a.length - b.length) / a.length < 0.01, `${m.id}: ${a.length} vs ${b.length}`);
    assert.ok(a.length > 0.9, `${m.id}: ${a.length} m`);
    const first = a.main[0], last = a.main[a.main.length - 1];
    assert.ok(Math.abs(first[2] - (TABLE.z + c.rise)) < 1e-6 && Math.abs(last[2] - TABLE.z) < 1e-6, m.id);
  }
});
test('locate: a point on the lane is found with s from 0 at its start to 1 at its gate', () => {
  for (const m of T.MAPS) {
    const c = T.fitCourse(TABLE, m.id);
    for (const k of [0, 1]) {
      const pts = c.lanes[k].main, mid = pts[Math.floor(pts.length / 2)];
      assert.ok(T.locate(c, k, pts[0]).s < 0.01, m.id);
      assert.ok(T.locate(c, k, pts[pts.length - 1]).s > 0.99, m.id);
      const at = T.locate(c, k, [mid[0], mid[1], mid[2] + 0.015]);
      assert.ok(at.s > 0.2 && at.s < 0.8 && at.d < 1e-6, `${m.id} lane ${k}: s ${at.s} d ${at.d}`);
      assert.ok(Math.abs(Math.hypot(at.dir[0], at.dir[1]) - 1) < 1e-9);
      const pad = T.padAt(c, k, 0.015), lp = T.locate(c, k, pad);
      assert.ok(lp.d < 0.002 && lp.s < 0.06 && Math.abs(pad[2] - lp.z - 0.015) < 0.004, `${m.id}: pad`);
    }
  }
});
test('the fork: each lane has a side route that leaves its main route and ends at the same gate, and a plaza in the middle', () => {
  const c = T.fitCourse(TABLE, 'fork');
  for (const k of [0, 1]) {
    const l = c.lanes[k], side = l.side;
    assert.ok(side && side.length > 10);
    const mainEnd = l.main[l.main.length - 1];
    assert.ok(len(side[side.length - 1], mainEnd) < 0.01, 'the side route ends at the gate');
    assert.ok(T.locate(c, k, side[0]).d < 0.005, 'it leaves from the main route');
    const onSide = side[Math.floor(side.length / 2)], at = T.locate(c, k, [onSide[0], onSide[1], onSide[2] + 0.015]);
    assert.ok(at.side && at.d < 1e-6 && at.s > 0.3 && at.s < 1, `side s ${at.s}`);
  }
  assert.ok(c.fixtures.some((f) => f.kind === 'plaza'));
  assert.ok(c.open.length >= 2);
});
test('the crossing: where the lanes cross, the high one passes over the low one with room for a boulder', () => {
  const c = T.fitCourse(TABLE, 'crossing'), [a, b] = c.lanes;
  let found = 0;
  for (let i = 0; i < a.main.length - 1; i++) for (let j = 0; j < b.main.length - 1; j++) {
    const p = a.main[i], q = b.main[j];
    if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.02) { found++; assert.ok(Math.abs(p[2] - q[2]) > 0.045, `heights ${p[2]} ${q[2]}`); }
  }
  assert.ok(found >= 2);
});
test('toCommon and fromCommon undo each other on a turned table', () => {
  const c = T.fitCourse(TABLE, 's');
  const back = T.fromCommon(c, T.toCommon(c, [0.3, -0.1, 0.05]));
  [0.3, -0.1, 0.05].forEach((v, i) => assert.ok(Math.abs(back[i] - v) < 1e-9));
});
test('the two lanes keep apart (lane plus both rails), except at open spots and where one passes over the other', () => {
  for (const m of T.MAPS) {
    const c = T.fitCourse(TABLE, m.id), need = T.C.LANE_W + 2 * T.C.RAIL_T - 0.004;
    const pts = (l) => (l.side ? l.main.concat(l.side) : l.main);
    const inOpen = (p) => c.open.some((o) => Math.hypot(p[0] - o.p[0], p[1] - o.p[1]) < o.r + 0.03);
    let worst = Infinity;
    for (const p of pts(c.lanes[0])) for (const q of pts(c.lanes[1])) {
      if (inOpen(p) || inOpen(q) || Math.abs(p[2] - q[2]) > 0.045) continue;
      worst = Math.min(worst, Math.hypot(p[0] - q[0], p[1] - q[1]));
    }
    assert.ok(worst >= need, `${m.id}: lanes ${worst.toFixed(3)} m apart, need ${need}`);
  }
});

test('each map has its own smallest table, and on every table from that up its lanes keep apart (review #2)', () => {
  for (const m of T.MAPS) {
    const min = T.minTable(m.id);
    assert.strictEqual(T.fitCourse({ cx: 0, cy: 0, hx: min.l / 2 - 0.01, hy: min.w / 2, ang: 0, z: 0.74 }, m.id), null, `${m.id}: under its minimum`);
    for (const k of [1, 1.15, 1.4]) {
      const t = { cx: 0, cy: 0, hx: (min.l / 2) * k, hy: (min.w / 2) * k, ang: 0, z: 0.74 }, c = T.fitCourse(t, m.id), need = T.C.LANE_W + 2 * T.C.RAIL_T - 0.004;
      const pts = (l) => (l.side ? l.main.concat(l.side) : l.main), inOpen = (p) => c.open.some((o) => Math.hypot(p[0] - o.p[0], p[1] - o.p[1]) < o.r + 0.03);
      let worst = Infinity;
      for (const p of pts(c.lanes[0])) for (const q of pts(c.lanes[1])) if (!inOpen(p) && !inOpen(q) && Math.abs(p[2] - q[2]) <= 0.045) worst = Math.min(worst, Math.hypot(p[0] - q[0], p[1] - q[1]));
      assert.ok(worst >= need, `${m.id} on ${(2 * t.hx).toFixed(2)} x ${(2 * t.hy).toFixed(2)}: ${worst.toFixed(3)} m`);
    }
  }
});
test('the fork\'s plazas have a rim, open where the lanes come in (review #3)', () => {
  const c = T.fitCourse(TABLE, 'fork');
  assert.ok(c.plazas.length >= 2, 'the middle plaza and the side routes\' crossing');
  assert.ok(c.fixtures.filter((f) => f.kind === 'rim' && f.size[0] > 0.1).length >= 2, 'a rim along both long edges of the middle plaza (the lanes come in at its ends)');
});

test('no lane loses a rail over thin air: a rail is left out only over a plaza or where the lane\'s other route runs (the fork\'s split)', () => {
  for (const m of T.MAPS) {
    const c = T.fitCourse(TABLE, m.id), rails = c.fixtures.filter((f) => f.kind === 'rail' || f.kind === 'rim');
    c.lanes.forEach((l, k) => {
      for (const [P, other] of [[l.main, l.side], [l.side, l.main]]) {
        if (!P) continue;
        for (let i = 0; i < P.length - 1; i++) {
          const a = P[i], b = P[i + 1], mid = a.map((v, j) => (v + b[j]) / 2), d = [b[0] - a[0], b[1] - a[1]], L = Math.hypot(...d);
          if (L < 0.005 || T.plazaAt(c, mid)) continue;
          for (const s of [-1, 1]) {
            const r = [mid[0] - (d[1] / L) * s * (T.C.LANE_W + T.C.RAIL_T) / 2, mid[1] + (d[0] / L) * s * (T.C.LANE_W + T.C.RAIL_T) / 2];
            if (T.plazaAt(c, [r[0], r[1], mid[2]])) continue;
            const inOther = other && other.some((q, j) => j < other.length - 1 && Math.hypot(q[0] - r[0], q[1] - r[1]) < T.C.LANE_W);
            if (inOther) continue;
            const has = rails.some((f) => Math.hypot(f.p[0] - r[0], f.p[1] - r[1]) < Math.max(f.size[0] / 2, 0.02) + 0.01);
            assert.ok(has, `${m.id} lane ${k}: no rail at segment ${i} side ${s}`);
          }
        }
      }
    });
  }
});

// ---- how a roll feels (2026-12-20)
test('a course rises by 15% of its lanes\' length, at most 50 cm, the spiral 60 cm; low: half of it', () => {
  const t = { cx: 0, cy: 0, hx: 0.7, hy: 0.35, ang: 0, z: 0.74 }, cm = Object.fromEntries(T.MAPS.map((m) => [m.id, Math.round(T.fitCourse(t, m.id).rise * 100)]));
  assert.ok(cm.s === 19 && cm.spiral === 60 && cm.switchbacks === 30 && cm.crossing >= 19 && cm.crossing <= 20 && cm.fork >= 14 && cm.fork <= 17, JSON.stringify(cm));
  for (const m of T.MAPS) {
    assert.ok(Math.abs(T.fitCourse(t, m.id, 0.5).rise - T.fitCourse(t, m.id).rise / 2) < 1e-9);
    const s = { table: t, map: m.id, set: { height: 0.5 } }; assert.strictEqual(T.courseOf(s).rise, T.fitCourse(t, m.id, 0.5).rise);
  }
  assert.strictEqual(T.courseOf(null), null); assert.strictEqual(T.courseOf({ table: null }), null);
});
test('the spiral is a mountain: both lanes start in the middle and end at the table\'s ends', () => {
  const c = T.fitCourse(TABLE, 'spiral');
  c.lanes.forEach((l, k) => { const a = T.fromCommon(c, l.main[0]), b = T.fromCommon(c, l.main[l.main.length - 1]); assert.ok(Math.abs(a[0]) < 0.3 && b[0] * (k ? -1 : 1) > 0.55, `${a} -> ${b}`); });
});
test('behind every gate a track leads to an ear: on the table, at least 4 cm long, clear of every lane at its height, on every table size', () => {
  for (const m of T.MAPS) for (const k of [1, 1.15, 1.4]) {
    const min = T.minTable(m.id), c = T.fitCourse({ cx: 0, cy: 0, hx: (min.l / 2) * k, hy: (min.w / 2) * k, ang: 0, z: 0 }, m.id);
    c.tracks.forEach((t, side) => {
      const g = c.gates[side]; assert.ok(t.length >= 0.04 && Math.hypot(t.P[0][0] - g[0], t.P[0][1] - g[1]) < 0.02, `${m.id} x${k}: ${t.length}`);
      for (const p of t.P) {
        assert.ok(Math.abs(p[0]) <= c.table.hx && Math.abs(p[1]) <= c.table.hy, `${m.id} x${k}: off the table`);
        for (const l of c.lanes) for (const P of [l.main, l.side]) for (const q of P || []) if (l !== c.lanes[1 - side] && q[2] < 0.045) assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1]) > T.C.LANE_W / 2 + T.C.TRACK.half, `${m.id} x${k}: in a lane`);
      }
      const e = t.P[t.P.length - 1]; assert.ok(T.onTrack(c, side, e).left < 1e-9 && T.onTrack(c, side, t.P[0]).left > 0.039);
    });
  }
});
test('the stick, the small hand and the two trays on a shelf are far enough apart for a pinch to mean one of them', () => {
  const c = T.fitCourse(TABLE, 's'), d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  for (const k of [0, 1]) { const all = [c.flicks[k], c.sticks[k], c.trays[k].fixed, c.trays[k].loose]; for (let i = 0; i < 4; i++) for (let j = 0; j < i; j++) assert.ok(d(all[i], all[j]) > 0.0735); }
});
test('the big hands\' posts stand on the table, clear of every road: on the fork blue\'s hand hinges on the right', () => {
  for (const m of T.MAPS) { const c = T.fitCourse(TABLE, m.id); if (c) assert.ok(c.hinges.every((h) => h.clear), m.id); }
  assert.deepStrictEqual(T.fitCourse(TABLE, 'fork').hinges.map((h) => h.side), [1, -1]);
  assert.deepStrictEqual(T.fitCourse(TABLE, 's').hinges.map((h) => h.side), [1, 1]);
});
test('the fork\'s starts point straight at the gate', () => {
  for (const l of T.fitCourse(TABLE, 'fork').lanes) { const P = l.main, a = P[0], e = P[P.length - 1], n = Math.hypot(e[0] - a[0], e[1] - a[1]); for (const p of P) assert.ok(Math.abs((p[0] - a[0]) * (e[1] - a[1]) - (p[1] - a[1]) * (e[0] - a[0])) / n < 0.002); }
});
