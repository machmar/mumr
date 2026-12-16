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
    assert.ok(Math.abs(first[2] - (TABLE.z + T.C.RISE)) < 1e-6 && Math.abs(last[2] - TABLE.z) < 1e-6, m.id);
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
