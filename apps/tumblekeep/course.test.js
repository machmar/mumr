// The courses fitted to a table (course.js, maps.js): paths, both lanes equal, where a point is along a lane. No THREE, no DOM.
const test = require('node:test');
const assert = require('node:assert');
const T = require('./course.js'), C = T.C, Q = require('../../engine/client/index.js').physics.quat;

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
  assert.strictEqual(c.jumps.length, 2);
  for (const [J, low] of [[c.jumps[0], b], [c.jumps[1], a]]) {
    const n = Math.min(...low.main.slice(1).map((q, i) => { const p = low.main[i], d = [q[0] - p[0], q[1] - p[1]], t = Math.max(0, Math.min(1, ((J.p[0] - p[0]) * d[0] + (J.p[1] - p[1]) * d[1]) / (d[0] * d[0] + d[1] * d[1]))); return Math.hypot(p[0] + d[0] * t - J.p[0], p[1] + d[1] * t - J.p[1]) < 0.01 ? p[2] + (q[2] - p[2]) * t : Infinity; }));
    assert.ok(J.p[2] - n > 0.045 && J.p[2] - n < 0.2, `heights ${J.p[2]} ${n}`); assert.ok(J.land - J.lip > 0.07 && J.land - J.lip < 0.09);
  }
});
test('the crossing: open edges at the jump, and nothing gets in under the road beside it (headset run 4)', () => {
  const Q = require('../../engine/client/index.js').physics.quat;
  const inside = (F, p) => F.some((f) => Q.rotate([-f.q[0], -f.q[1], -f.q[2], f.q[3]], p.map((v, i) => v - f.p[i])).every((v, i) => Math.abs(v) <= f.size[i] / 2 + 0.0005));
  for (const [l, w] of [[1.1, 0.55], [1.4, 0.7], [1.4, 1.0], [2.4, 0.8], [2.4, 1.0], [1.5, 1.5]]) for (const h of [1, 0.5, 1.5]) {
    const c = T.fitCourse({ cx: 0.2, cy: 0.1, ang: 0.6, z: 0.74, hx: l / 2, hy: w / 2 }, 'crossing', h);
    c.jumps.forEach((J, k) => {
      const m = c.lanes[k], o = c.lanes[1 - k], label = `${l} x ${w}, height ${h}, side ${k}`;
      const at = (d, y, up) => { const p = T.along(m.main, m.cumMain, d), a = T.along(m.main, m.cumMain, d - 0.002), b = T.along(m.main, m.cumMain, d + 0.002), n = Math.hypot(b[0] - a[0], b[1] - a[1]); return [p[0] - ((b[1] - a[1]) / n) * y, p[1] + ((b[0] - a[0]) / n) * y, p[2] + up]; };
      for (const s of [-1, 1]) { const y = (s * (T.C.LANE_W + T.C.RAIL_T)) / 2; assert.ok(!inside(c.fixtures, at((J.lip + J.land) / 2, y, 0.012)), `${label}: a wall beside the gap`); for (const d of [J.lip - 0.01, J.land + 0.01]) assert.ok(inside(c.fixtures, at(d, y, 0.012)), `${label}: no wall beside the road`); }
      for (const [end, s] of [[J.lip, -1], [J.land, 1]]) for (const deep of [0.004, 0.02, 0.045]) for (const y of [-0.035, 0, 0.035]) for (let up = -0.012; ; up -= 0.01) {
        const p = at(end + s * deep, y, up), n = T.locate(c, 1 - k, p); if (p[2] < c.table.z + 0.005 || (n.d < T.C.LANE_W / 2 + T.C.RAIL_T + 0.013 && p[2] < n.z + 0.045)) break;      // (down to the table, or to the other side's lane and its walls, and the narrow strip behind those)
        assert.ok(inside(c.fixtures, p), `${label}: a hole ${(-up * 100).toFixed(0)} cm under the road, ${deep * 100} cm in, ${y * 100} cm to the side`);
      }
    });
  }
});
test('the double spiral: the barrier goes on round the last corner, so the other side sees where it ends (headset run 4)', () => {
  for (const [l, w] of [[1.2, 0.6], [1.4, 0.7], [2.4, 1.0]]) {
    const c = T.fitCourse({ cx: 0.1, cy: 0.2, ang: 0.4, z: 0.7, hx: l / 2, hy: w / 2 }, 'spiral'); assert.ok(Math.abs(c.wards[0] - c.wards[1]) < 1e-6);
    c.lanes.forEach((m, k) => {
      const at = (d) => T.along(m.main, m.cumMain, m.length - d), gate = T.fromCommon(c, at(0)), end = T.fromCommon(c, at(c.wards[1 - k])), corner = T.fromCommon(c, at(c.wards[1 - k] - 0.1));
      const past = Math.abs(gate[0] - end[0]); assert.ok(past > 0.1 * l && past < 0.2 * l, `${l} x ${w}: ${past} m past the corner`); assert.ok(Math.abs(corner[1] - end[1]) < 0.002, 'on the stretch along the table');
      const up = ([x, y, z]) => [x, y, z + 0.02]; assert.strictEqual(T.inWard(c, up(at(c.wards[1 - k] - 0.02))), 1 - k); assert.strictEqual(T.inWard(c, up(at(c.wards[1 - k] + 0.02))), null);
    });
  }
});
test('the barrier before a gate is only a little higher than the gate (headset run 4)', () => {
  for (const m of T.MAPS) { const c = T.fitCourse(TABLE, m.id), l = c.lanes[1], p = T.along(l.main, l.cumMain, l.length - 0.05), over = (h) => T.inWard(c, [p[0], p[1], p[2] + h]); assert.strictEqual(over(T.C.GATE_H + 0.002), 0, m.id); assert.strictEqual(over(T.C.GATE_H + 0.01), null, m.id); }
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
          if (P === l.main && c.drops[k] && (i === c.drops[k].i || (i >= c.bellies[k].i0 && i < c.bellies[k].i0 + 18))) continue;      // (the switchbacks' cliff, and the road on the belly, whose walls move with it: belly.test.js)
          if (c.jumps[k] && Math.abs(T.locate(c, k, mid).at - (c.jumps[k].lip + c.jumps[k].land) / 2) < 0.01) continue;      // (the crossing's jump has open edges)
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
  assert.ok(cm.s === 19 && cm.spiral === 60 && cm.switchbacks === 34 && cm.crossing >= 19 && cm.crossing <= 20 && cm.fork >= 14 && cm.fork <= 17, JSON.stringify(cm));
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
test('behind every gate a track leads to an ear: on the table, at least 4 cm long (on the fork 3), clear of every lane at its height, on every table size', () => {
  for (const m of T.MAPS) for (const k of [1, 1.15, 1.4]) {
    const min = T.minTable(m.id), c = T.fitCourse({ cx: 0, cy: 0, hx: (min.l / 2) * k, hy: (min.w / 2) * k, ang: 0, z: 0 }, m.id);
    c.tracks.forEach((t, side) => {
      const g = c.gates[side]; const least = m.giant === 'corner' ? 0.03 : 0.04; assert.ok(t.length >= least && Math.hypot(t.P[0][0] - g[0], t.P[0][1] - g[1]) < 0.02, `${m.id} x${k}: ${t.length}`);
      for (const p of t.P) {
        assert.ok(Math.abs(p[0]) <= c.table.hx && Math.abs(p[1]) <= c.table.hy, `${m.id} x${k}: off the table`);
        for (const l of c.lanes) for (const P of [l.main, l.side]) for (const q of P || []) if (l !== c.lanes[1 - side] && q[2] < 0.045) assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1]) > T.C.LANE_W / 2 + T.C.TRACK.half, `${m.id} x${k}: in a lane`);
      }
      const e = t.P[t.P.length - 1]; assert.ok(T.onTrack(c, side, e).left < 1e-9 && T.onTrack(c, side, t.P[0]).left > least - 0.001);
    });
  }
});
test('the stick, the small hand and the two trays on a shelf are far enough apart for a pinch to mean one of them', () => {
  const c = T.fitCourse(TABLE, 's'), d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  for (const k of [0, 1]) { const all = [c.flicks[k], c.sticks[k], c.trays[k].fixed, c.trays[k].loose]; for (let i = 0; i < 4; i++) for (let j = 0; j < i; j++) assert.ok(d(all[i], all[j]) > 0.0735); }
});
test('a big hand\'s post is called clear exactly where it can go down to the table past every lower road, also between a road\'s points, on every map and table size', () => {
  const need = T.C.LANE_W / 2 + T.C.RAIL_T + 0.0143, seen = {};
  for (const m of T.MAPS) for (const [l, w] of [[T.minTable(m.id).l, T.minTable(m.id).w], [1.4, 0.7], [1.6, 0.8], [1.8, 0.7], [1.4, 1.0], [2.0, 1.0], [2.4, 0.8], [2.4, 1.0], [1.5, 1.5]]) for (const height of [1, 0.5, 1.5]) {
    const c = T.fitCourse({ cx: 0, cy: 0, hx: l / 2, hy: w / 2, ang: 0, z: 0 }, m.id, height);
    if (!c) continue;
    c.hinges.forEach((h, k) => {
      const P = c.lanes[k].main, n = Math.hypot(P[1][0] - P[0][0], P[1][1] - P[0][1]), d = [(P[1][0] - P[0][0]) / n, (P[1][1] - P[0][1]) / n], at = T.padAt(c, k, 0.015), roads = c.lanes.flatMap((x) => [x.main, x.side].filter(Boolean));
      const room = (s) => { const x = at[0] - d[0] * 0.031 - d[1] * 0.066 * s, y = at[1] - d[1] * 0.031 + d[0] * 0.066 * s; let near = 9; for (const R of roads) for (let i = 1; i < R.length; i++) for (let j = 0; j <= 100; j++) { const q = R[i].map((v, a) => R[i - 1][a] + ((v - R[i - 1][a]) * j) / 100); if (q[2] < at[2] - 0.03) near = Math.min(near, Math.hypot(q[0] - x, q[1] - y)); } return near; };
      const here = room(h.side), other = room(-h.side), where = `${m.id} on ${l} x ${w}, height ${height}, side ${k}`;
      if (Math.abs(here - need) > 0.001) assert.strictEqual(h.clear, here > need, `${where}: ${((here - need) * 100).toFixed(1)} cm of room for the post`);
      assert.ok(h.clear || other < need + 0.001, `${where}: the other side has room`);
      (seen[m.id] = seen[m.id] || new Set()).add(h.clear);
    });
  }
  assert.ok(seen.spiral.has(false) && seen.spiral.has(true) && seen.fork.has(false) && ['s', 'crossing', 'switchbacks'].every((id) => !seen[id].has(false)));
});
test('the hands hinge on the left, on the fork blue\'s on the right', () => {
  assert.deepStrictEqual(T.fitCourse(TABLE, 'fork').hinges.map((h) => h.side), [1, -1]);
  assert.deepStrictEqual(T.fitCourse(TABLE, 's').hinges.map((h) => h.side), [1, 1]);
});
test('the fork\'s starts point straight at the gate', () => {
  for (const l of T.fitCourse(TABLE, 'fork').lanes) { const P = l.main, a = P[0], e = P[P.length - 1], n = Math.hypot(e[0] - a[0], e[1] - a[1]); for (const p of P) assert.ok(Math.abs((p[0] - a[0]) * (e[1] - a[1]) - (p[1] - a[1]) * (e[0] - a[0])) / n < 0.002); }
});

// ---- the fork's edges are round (2026-12-23): Marek's wish of 2026-12-22, from the start ramp to the plaza and the long road, and from the plaza to its ramps down
const FORKS = [[1.2, 0.6], [1.4, 0.7], [1.4, 1.0], [2.4, 0.8], [2.4, 1.0], [1.5, 1.5]].flatMap(([l, w]) => [1, 0.5, 1.5].map((h) => ({ label: `${l} x ${w}, height ${h}`, c: T.fitCourse({ cx: 0, cy: 0, ang: 0, z: 0, hx: l / 2, hy: w / 2 }, 'fork', h) })));
// the height of the floor a boulder rolls on at a place (the highest box there, not a road that passes over it), or null
const onBank = (P, x, y) => P.every((p, i) => { const e = P[(i + 1) % P.length]; return (e[0] - p[0]) * (y - p[1]) - (e[1] - p[1]) * (x - p[0]) > -1e-9; });      // (a piece of the plaza's corners has corners of its own, not a box's; this table's frame is the course's)
function floorAt(c, x, y, z) {
  const Q = require('../../engine/client/index.js').physics.quat; let best = null;
  for (const f of c.fixtures) {
    if ((f.kind !== 'floor' && f.kind !== 'plaza') || (f.bank && !onBank(f.bank, x, y)) || Math.hypot(f.p[0] - x, f.p[1] - y) > Math.hypot(f.size[0], f.size[1]) / 2 + 0.01) continue;
    const n = Q.rotate(f.q, [0, 0, 1]), o = f.p.map((v, j) => v + (n[j] * f.size[2]) / 2), h = o[2] - ((x - o[0]) * n[0] + (y - o[1]) * n[1]) / n[2], l = Q.rotate(Q.conj(f.q), [x - o[0], y - o[1], h - o[2]]);
    if (Math.abs(l[0]) <= f.size[0] / 2 + 1e-9 && Math.abs(l[1]) <= f.size[1] / 2 + 1e-9 && Math.abs(h - z) < 0.03 * Math.max(1, c.height) && (best === null || h > best)) best = h;
  }
  return best;
}
test('the fork: no step and no hard edge on the way from a start over the plaza and down either road', () => {
  let step = 0, edge = 0, where = '', at = '';
  for (const { c, label } of FORKS) c.lanes.forEach((l, k) => { for (const [name, P, cum] of [['short', l.main, l.cumMain], ['long', l.side, l.cumSide]]) for (const off of [-0.025, 0, 0.025]) {
    const Z = [], XY = [], D = 0.002; let end = cum.findIndex((d, i) => P[i][0] * (k ? -1 : 1) > -c.ramp.u1 + 0.25); if (end < 0) end = cum.length - 8;      // (to 25 cm behind the plaza, or to the bend before the gate)
    for (let d = 0.02; d < cum[end]; d += D) { const p = T.along(P, cum, d), q = T.along(P, cum, d + 0.001), u = [q[0] - p[0], q[1] - p[1]], n = Math.hypot(...u); const at_ = [p[0] - (u[1] / n) * off, p[1] + (u[0] / n) * off], z = floorAt(c, ...at_, p[2]); assert.ok(z !== null, `${label}, side ${k}, ${name}: no floor ${d.toFixed(3)} m along`); assert.ok(Math.abs(z - p[2]) < (off ? 0.006 : 0.001) * Math.max(1, c.height), `${label}, side ${k}, ${name}, ${off}: the floor is ${((z - p[2]) * 1000).toFixed(1)} mm from the road ${d.toFixed(3)} m along`); Z.push(z); XY.push(at_); }
    for (let i = 1; i < Z.length; i++) { const s = Math.abs(Z[i] - Z[i - 1]) - 0.35 * Math.max(1, c.height) * Math.hypot(XY[i][0] - XY[i - 1][0], XY[i][1] - XY[i - 1][1]);      // (beside a bend of the road the places jump)
      if (s > step) { step = s; at = `${label}, side ${k}, ${name}, ${off}, ${(0.02 + i * D).toFixed(3)} m along`; } }
    for (let i = 5; i < Z.length - 5; i++) { if (Math.hypot(XY[i + 5][0] - XY[i - 5][0], XY[i + 5][1] - XY[i - 5][1]) > 11 * D || Math.hypot(XY[i + 5][0] - XY[i - 5][0], XY[i + 5][1] - XY[i - 5][1]) < 9 * D) continue; const a = Math.atan((Z[i] - Z[i - 5]) / (5 * D)), b = Math.atan((Z[i + 5] - Z[i]) / (5 * D)), e = (Math.abs(a - b) * 180) / Math.PI; if (e > edge) { edge = e; where = `${label}, side ${k}, ${name}, ${off}, ${(0.02 + i * D).toFixed(3)} m along`; } }
  } });
  assert.ok(step < 0.0009, `a step of ${(step * 1000).toFixed(1)} mm: ${at}`); assert.ok(edge < 10, `an edge of ${edge.toFixed(1)} degrees: ${where}`);
});
test('the fork: round edges leave its roads where they were: the same paths, and the heights only change within reach of an edge', () => {
  for (const { c, label } of FORKS) c.lanes.forEach((l) => {
    const a = l.main[0], e = l.main[l.main.length - 1], half = c.rise / 2, u1 = -c.ramp.u1, sx = (v) => Math.abs(v[0]);
    assert.ok(Math.abs(a[2] - c.rise) < 1e-9 && Math.abs(e[2]) < 1e-9, label);
    for (const p of l.main) { const own = (p[0] - a[0]) * (e[0] - a[0]) > 0 && Math.sign(p[0]) === Math.sign(e[0]), x = sx(p), z = x <= u1 ? half : own ? half * (1 - (x - u1) / (sx(e) - u1)) : half + half * ((x - u1) / (sx(a) - u1)); assert.ok(Math.abs(p[2] - z) < (Math.abs(x - u1) < 0.045 ? 0.0032 * Math.max(1, c.height) : 1e-6), `${label}: ${((p[2] - z) * 1000).toFixed(2)} mm at ${p[0].toFixed(3)}`); }
  });
});
test('the fork: no hole in the walls round its plazas: from the middle of one nobody gets off the floor', () => {
  const S = 0.0025, Q = require('../../engine/client/index.js').physics.quat;
  for (const { c, label } of FORKS) for (const pz of c.plazas) {
    const plan = (f) => { const x = Q.rotate(f.q, [1, 0, 0]), y = Q.rotate(f.q, [0, 1, 0]); return { p: f.p, x, y, a: f.size[0] / 2, b: f.size[1] / 2 }; }, by = c.fixtures.filter((f) => ['floor', 'plaza', 'rail', 'rim'].includes(f.kind) && Math.abs(f.p[2] - pz.z) < 0.05 && Math.abs(f.p[0] - pz.u) < pz.size[0] / 2 + 0.3 && Math.abs(f.p[1] - pz.v) < pz.size[1] / 2 + 0.3), isWall = (f) => f.kind === 'rail' || f.kind === 'rim';
    const floors = by.filter((f) => !isWall(f)).map(plan), walls = by.filter(isWall).map(plan), on = (L, x, y, g) => L.some((f) => { const u = x - f.p[0], v = y - f.p[1]; return Math.abs(u * f.x[0] + v * f.x[1]) <= f.a + g && Math.abs(u * f.y[0] + v * f.y[1]) <= f.b + g; });
    const nx = Math.ceil((pz.size[0] / 2 + 0.05) / S), ny = Math.ceil((pz.size[1] / 2 + 0.05) / S), seen = new Set(['0,0']), next = [[0, 0]], out = [];
    while (next.length) { const [i, j] = next.pop(); for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) { const k = `${a},${b}`; if (seen.has(k) || Math.abs(a) > nx || Math.abs(b) > ny) continue; seen.add(k); const x = pz.u + a * S, y = pz.v + b * S; if (on(walls, x, y, 0.002)) continue; if (on(floors, x, y, 0)) next.push([a, b]); else out.push([x, y]); } }
    // (a gap of 4 mm between two walls that meet at an angle lets no boulder through)
    for (const p of out) assert.ok(out.every((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.0045 || Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.02), `${label}: a hole in the wall at ${p.map((v) => v.toFixed(3))}`);
  }
});
test('the fork: before the gate the long road runs into the short one in one slope: no hole in the floor and no step anywhere where they meet', () => {
  const S = 0.003;
  for (const { c, label } of FORKS) c.lanes.forEach((l, k) => {
    const [b, e] = l.main.slice(-2), n = Math.hypot(e[0] - b[0], e[1] - b[1]), u = [(e[0] - b[0]) / n, (e[1] - b[1]) / n], from = l.sideLength - 0.25, near = (P, x, y) => { let d = 9; for (let i = 1; i < P.length; i++) { const a = P[i - 1], q = P[i], v = [q[0] - a[0], q[1] - a[1]], t = Math.max(0, Math.min(1, ((x - a[0]) * v[0] + (y - a[1]) * v[1]) / (v[0] ** 2 + v[1] ** 2 || 1))); d = Math.min(d, Math.hypot(x - a[0] - v[0] * t, y - a[1] - v[1] * t)); } return d; };
    const Z = new Map(), side = l.side.filter((_, i) => l.cumSide[i] > from), half = T.C.LANE_W / 2 - 0.001; let both = 0;
    for (let i = 1; i < 80; i++) for (let j = -60; j <= 60; j++) {                          // (i: back from the gate, j: across)
      const x = e[0] - u[0] * i * S - u[1] * j * S, y = e[1] - u[1] * i * S + u[0] * j * S, s = near(side, x, y) < half, m = Math.abs(j * S) < half; if (!s && !m) continue; if (s && m) both++;
      const z = floorAt(c, x, y, (i * S * (b[2] - e[2])) / n + 0.005); assert.ok(z !== null, `${label}, side ${k}: no floor ${(i * S * 100).toFixed(1)} cm before the gate, ${(j * S * 100).toFixed(1)} cm aside`); Z.set(`${i},${j}`, z);
    }
    assert.ok(both > 100, label);
    for (const [q, z] of Z) { const [i, j] = q.split(',').map(Number); for (const o of [Z.get(`${i + 1},${j}`), Z.get(`${i},${j + 1}`)]) if (o !== undefined) assert.ok(Math.abs(o - z) < 0.25 * Math.max(1, c.height) * S + 0.0012 * Math.max(1, c.height), `${label}, side ${k}: a step of ${((o - z) * 1000).toFixed(1)} mm ${(i * S * 100).toFixed(1)} cm before the gate, ${(j * S * 100).toFixed(1)} cm aside`); }
  });
});
test('a point at the end of a lane is at its very end (past the gate is where the way into the ear begins)', () => {
  for (const m of T.MAPS) for (const [hx, hy] of [[0.6, 0.3], [0.7, 0.35], [1.2, 0.5], [0.75, 0.75]]) { const c = T.fitCourse({ cx: 0.3, cy: -0.2, ang: 0.7, z: 0.74, hx, hy }, m.id); if (c) c.lanes.forEach((l, k) => { const [b, e] = l.main.slice(-2); assert.strictEqual(l.length, l.cumMain[l.cumMain.length - 1]); assert.ok(T.locate(c, k, e.map((v, j) => v + (j < 2 ? (v - b[j]) * 0.1 : 0))).s > 1 - 1e-12, `${m.id}, side ${k}`); }); }
});
test('the spiral\'s square corners: the walls run round them without a slit, and nothing but the inner corner\'s slanting stone stands in the road, a boulder and 9 mm wide of it', () => {
  const Q = require('../../engine/client/index.js').physics.quat;
  for (const [hx, hy] of [[0.6, 0.3], [0.7, 0.35], [1, 0.5, 1.5], [1.2, 0.4], [1.2, 0.5], [0.75, 0.75]]) for (const height of [1, 0.5, 1.5]) {
    const c = T.fitCourse({ cx: 0.3, cy: -0.2, ang: 0.7, z: 0.74, hx, hy }, 'spiral', height), label = `${hx * 2} x ${hy * 2}, height ${height}`; assert.ok(c, label);
    c.lanes.forEach((l, k) => {
      const walls = c.fixtures.filter((f) => f.kind === 'rail' && f.side === k), P = l.main, W = T.C.LANE_W / 2, sq = c.square[k];
      const off = (f, p) => { const v = Q.rotate([-f.q[0], -f.q[1], -f.q[2], f.q[3]], p.map((x, j) => x - f.p[j])); return Math.hypot(...v.map((x, j) => Math.max(0, Math.abs(x) - f.size[j] / 2))); };
      const closed = (p, what) => assert.ok(walls.some((f) => Math.hypot(f.p[0] - p[0], f.p[1] - p[1]) < f.size[0] / 2 + 0.03 && off(f, p) < 3e-4), `${label}, side ${k}: a slit in the ${what} wall at ${p.map((x) => x.toFixed(3))}`);
      for (let i = 1; i < P.length; i++) {
        const [a, b] = [P[i - 1], P[i]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L];
        for (let d = 0.0005; d < L; d += 0.004) {
          const m = a.map((v, j) => v + ((b[j] - v) * d) / L), at = (o) => [m[0] + n[0] * o, m[1] + n[1] * o, m[2] + 0.015];
          closed(at(-sq.s * (W + 0.001)), 'outer');
          for (const f of walls) { if (Math.hypot(f.p[0] - m[0], f.p[1] - m[1]) > f.size[0] / 2 + 0.06) continue; assert.ok(off(f, m.map((v, j) => v + (j === 2 ? 0.015 : 0))) > 0.024, `${label}, side ${k}: a boulder has no room at ${m.map((x) => x.toFixed(3))}`); if (L > 0.05 && !f.corner) for (const o of [-W + 0.001, 0, W - 0.001]) assert.ok(off(f, at(o)) > 0, `${label}, side ${k}: a wall in the road at ${at(o).map((x) => x.toFixed(3))}`); }
        }
      }
      sq.runs.forEach((r, j) => {
        for (let t = j ? 0 : 0.02; t <= (j === sq.runs.length - 1 ? 0.95 : 1); t += 0.01) closed(r.a.map((v, x) => v + (r.b[x] - v) * t + (x === 2 ? 0.015 : 0)), 'inner');
        const s = sq.posts[j]; if (s) for (let t = 0; t <= 1; t += 0.05) closed([0, 1].map((x) => ((s.foot[0][x] + s.foot[3][x]) * (1 - t) + (s.foot[1][x] + s.foot[2][x]) * t) / 2).concat((s.z0 + s.z1) / 2), 'corner\'s');
      });
    });
  }
});
test('the crossing: the kicker is a bit higher on a low course than on a normal one, and a high one has none: its road just ends at the gap (headset run 4)', () => {
  const over = (h) => { const c = T.fitCourse({ cx: 0, cy: 0, ang: 0, z: 0, hx: 0.7, hy: 0.35 }, 'crossing', h), l = c.lanes[0], J = c.jumps[0], g = c.rise / l.length, z = (d) => T.along(l.main, l.cumMain, d)[2]; return z(J.lip) - z(J.land) - g * (J.land - J.lip); };
  const [low, normal, high] = [0.5, 1, 1.5].map(over), say = [low, normal, high].map((v) => (v * 1000).toFixed(1)).join(', ');
  assert.ok(normal > 0.01, say); assert.ok(Math.abs(high) < 0.0005 && Math.abs(low / normal - 1.2) < 0.06, say);
});
// ---- map features (step 3, 2026-12-23)
test('the double spiral has a dew pool on each lane, off its middle on the inner side, in the same place for both; no other map has one', () => {
  for (const [l, w] of [[1.2, 0.6], [1.4, 0.7], [2.4, 1.0], [1.5, 1.5]]) for (const h of [0.5, 1, 1.5]) {
    const c = T.fitCourse(Object.assign({}, TABLE, { hx: l / 2, hy: w / 2 }), 'spiral', h); assert.deepStrictEqual(c.dew.map((d) => d.lane), [0, 1]);
    for (const d of c.dew) { const at = T.locate(c, d.lane, d.p); assert.ok(at.sd > 0.024 && at.sd < 0.028 && Math.abs(at.z - d.p[2]) < 0.002 && !at.open, `${l} x ${w}: ${at.sd}`); assert.ok(at.s > T.C.BUILD && T.inWard(c, [d.p[0], d.p[1], d.p[2] + 0.01]) === null); }
    const [a, b] = c.dew.map((d) => T.fromCommon(c, d.p)); assert.ok(Math.hypot(a[0] + b[0], a[1] + b[1], a[2] - b[2]) < 1e-6);
  }
  for (const m of T.MAPS) if (m.id !== 'spiral') assert.deepStrictEqual(T.fitCourse(TABLE, m.id).dew, [], m.id);
});
test('the crossing: each giant breathes across the last open stretch of the lane that comes at its gate, mostly from the side', () => {
  for (const [l, w] of [[1.1, 0.55], [1.4, 0.7], [2.4, 1.0], [1.5, 1.5]]) for (const h of [0.5, 1, 1.5]) {
    const c = T.fitCourse(Object.assign({}, TABLE, { hx: l / 2, hy: w / 2 }), 'crossing', h); assert.strictEqual(c.snore.length, 2);
    c.snore.forEach((s, k) => {
      const L = c.lanes[1 - k], label = `${l} x ${w}, height ${h}`; assert.strictEqual(s.lane, 1 - k); assert.ok(s.to <= L.length - c.wards[k] + 1e-9 && s.to - s.from > 0.09, label);
      const p = T.along(L.main, L.cumMain, (s.from + s.to) / 2), at = T.locate(c, 1 - k, p), d = [p[0] - s.mouth[0], p[1] - s.mouth[1]], side = (d[0] * s.push[0] + d[1] * s.push[1]) / Math.hypot(...d);
      assert.ok(Math.abs(at.dir[0] * s.push[0] + at.dir[1] * s.push[1]) < 0.05, `${label}: across the lane`); assert.ok(side > 0.6, `${label}: away from the mouth, ${side}`);
    });
  }
  for (const m of T.MAPS) if (m.id !== 'crossing') assert.deepStrictEqual(T.fitCourse(TABLE, m.id).snore, [], m.id);
});
test('map features off: no pool, no breath, and the crossing\'s jumps are bridges, with room for a boulder below', () => {
  assert.deepStrictEqual(T.fitCourse(TABLE, 'spiral', 1, false).dew, []);
  for (const [l, w] of [[1.1, 0.55], [1.4, 0.7], [2.4, 1.0], [1.5, 1.5]]) for (const h of [0.5, 1, 1.5]) {
    const t = Object.assign({}, TABLE, { hx: l / 2, hy: w / 2 }), c = T.fitCourse(t, 'crossing', h, false), label = `${l} x ${w}, height ${h}`; assert.deepStrictEqual(c.snore, []); assert.ok(!c.jumps[0] && !c.jumps[1] && c.cross[0] && c.cross[1]);
    for (const k of [0, 1]) {
      const m = c.lanes[k], X = c.cross[k]; for (let i = 1; i < m.main.length; i++) assert.ok(m.main[i][2] <= m.main[i - 1][2] + 1e-9, `${label}: it only goes down`);
      const floor = (p) => c.fixtures.some((f) => f.kind === 'floor' && f.side === k && Math.hypot(f.p[0] - p[0], f.p[1] - p[1]) < f.size[0] / 2 + 0.002); for (let d = X.lip; d <= X.land; d += 0.01) assert.ok(floor(T.along(m.main, m.cumMain, d)), `${label}: a floor over the gap`);
      const low = T.locate(c, 1 - k, X.p); assert.ok(X.p[2] - T.C.FLOOR_T - low.z > 0.032, `${label}: ${X.p[2] - T.C.FLOOR_T - low.z} below the bridge`);
    }
  }
  const s = { table: TABLE, map: 'spiral', set: { height: 1, features: 0 } }; assert.deepStrictEqual(T.courseOf(s).dew, []); s.set.features = 1; assert.strictEqual(T.courseOf(s).dew.length, 2);
});
test('the fork: the round in the middle of the big plaza is a millstone: level, free of its walls, one turn in 8 to 25 s; it stands still with the features off', () => {
  for (const [l, w] of [[1.2, 0.6], [1.4, 0.7], [2.4, 1.0], [1.5, 1.5]]) for (const h of [0.5, 1, 1.5]) {
    const t = Object.assign({}, TABLE, { hx: l / 2, hy: w / 2 }), c = T.fitCourse(t, 'fork', h), m = c.mill, pz = c.plazas[0], label = `${l} x ${w}`; assert.ok(m, label); assert.ok(Math.hypot(...m.p.map((v, i) => v - pz.p[i])) < 1e-9);
    assert.ok(m.r > 0.07 && m.r < Math.min(pz.size[0], pz.size[1]) / 2 - 0.003, label); const turn = (2 * Math.PI) / m.spin; assert.ok(turn > 7.5 && turn < 25, `${label}: ${turn} s`); assert.strictEqual(T.fitCourse(t, 'fork', h, false).mill, null);
  }
  for (const m of T.MAPS) if (m.id !== 'fork') assert.strictEqual(T.fitCourse(TABLE, m.id).mill, null, m.id);
});
// ---- the crumbling bridge on the fork (2026-12-23)
test('the fork: a stretch of each short road, between the plaza and the barrier before the gate, is a bridge: straight, over open ground; none with the features off', () => {
  for (const [l, w] of [[1.2, 0.6], [1.4, 0.7], [2.4, 1.0], [1.5, 1.5]]) for (const h of [0.5, 1, 1.5]) {
    const t = Object.assign({}, TABLE, { hx: l / 2, hy: w / 2 }), c = T.fitCourse(t, 'fork', h), label = `${l} x ${w}, ${h}`; assert.strictEqual(c.bridge.length, 2, label);
    c.bridge.forEach((B, k) => {
      const m = c.lanes[k], len = B.to - B.from, at = (d) => T.along(m.main, m.cumMain, d); assert.ok(len > 0.1 && len < 0.151, `${label}: ${len} m long`); assert.ok(B.to < m.length - c.wards[1 - k], `${label}: before the barrier`);
      for (const d of [B.from, (B.from + B.to) / 2, B.to]) assert.strictEqual(T.plazaAt(c, at(d)), null, label);
      const a = at(B.from), b = at(B.to), q = at((B.from + B.to) / 2); assert.ok(Math.hypot(...q.map((v, i) => v - (a[i] + b[i]) / 2)) < 0.0005, `${label}: straight`);
      const mine = c.fixtures.filter((f) => f.bridge && f.side === k); assert.ok(mine.some((f) => f.kind === 'floor') && mine.filter((f) => f.kind === 'rail').length >= 2, label);
      for (const f of c.fixtures) if (['floor', 'rail'].includes(f.kind) && f.side === k && f.way === 'main') { const n = (m.cumMain[f.i] + m.cumMain[f.i + 1]) / 2; assert.strictEqual(!!f.bridge, n > B.from && n < B.to, `${label}: ${f.kind} at ${n}`); }
    });
    assert.strictEqual(T.fitCourse(t, 'fork', h, false).bridge.length, 0);
  }
  for (const m of T.MAPS) if (m.id !== 'fork') assert.strictEqual(T.fitCourse(TABLE, m.id).bridge.length, 0, m.id);
});
test('the fork\'s bridges are 15 cm long, on a straight piece of road before the barrier; on the smallest table as long as there is room', () => {
  for (const [l, w, least] of [[1.2, 0.6, 0.1], [1.4, 0.7, 0.145], [1.6, 0.8, 0.15], [2.4, 1, 0.15]]) for (const h of [0.5, 1, 1.5]) {
    const c = T.fitCourse(Object.assign({}, TABLE, { hx: l / 2, hy: w / 2 }), 'fork', h);
    c.bridge.forEach((B, k) => { const L = c.lanes[k], len = B.to - B.from; assert.ok(len > least - 1e-6 && len < 0.15 + 1e-6, `${l} at ${h}: ${len}`); assert.ok(B.to < L.length - c.wards[1 - k] - 0.009, 'free of the barrier');
      const [a, b] = [B.from, B.to].map((d) => T.along(L.main, L.cumMain, d)); for (let f = 0; f <= 1; f += 0.05) { const p = T.along(L.main, L.cumMain, B.from + f * len); assert.ok(Math.hypot(...p.map((v, i) => v - a[i] - f * (b[i] - a[i]))) < 0.0005, 'straight'); } });
  }
});
test('the fork\'s bridges break into four stones, no two alike: together they fill the gap, none reaches into another, and the keystone goes from wall to wall between the others', () => {
  for (const [l, w, h] of [[1.2, 0.6, 1], [1.4, 0.7, 0.5], [2.4, 1, 1.5]]) {
    const c = T.fitCourse(Object.assign({}, TABLE, { hx: l / 2, hy: w / 2 }), 'fork', h);
    c.bridge.forEach((B, k) => {
      const own = c.fixtures.filter((f) => f.side === k && f.bridge); assert.deepStrictEqual(own.map((f) => f.kind).sort(), ['floor', 'rail', 'rail']);
      const S = [0, 1, 2, 3].map((n) => T.bridgeStone(c, k, n)), all = own.reduce((v, f) => v + f.size[0] * f.size[1] * f.size[2], 0), sum = S.reduce((v, s) => v + s.volume, 0); assert.ok(sum > 0.85 * all && sum < 1.02 * all, `${sum / all}`);
      const flat = (s) => s.parts.map((x) => { const m = s.p.map((v, i) => v + Q.rotate(s.q, x.p)[i] - S[0].p[i]); return { m: Q.rotate(Q.conj(s.q), m), h: x.size.map((v) => v / 2) }; });
      S.forEach((s, n) => {
        const at = T.locate(c, k, s.p); assert.ok(at.at > B.from && at.at < B.to && at.d < C.LANE_W / 2); assert.ok(s.q.every((v, i) => Math.abs(v - own[0].q[i]) < 1e-6));
        const mid = [0, 1, 2].map((i) => s.parts.reduce((v, x) => v + x.p[i] * x.size[0] * x.size[1] * x.size[2], 0)); assert.ok(Math.hypot(...mid) < 1e-9, 'p is its centre of mass');
        for (let m = 0; m < n; m++) { assert.ok(Math.hypot(...s.size.map((v, i) => v - S[m].size[i])) > 0.004 || Math.abs(s.volume - S[m].volume) > 0.05 * s.volume, `${n} and ${m} alike`); for (const x of flat(s)) for (const y of flat(S[m])) assert.ok([0, 1, 2].some((i) => Math.abs(x.m[i] - y.m[i]) > x.h[i] + y.h[i] - 0.0005), `${n} in ${m}`); }
        assert.ok(s.edge.length === 2 && s.edge.every((e) => e.length > 6 && e.every((p) => p.every((v, i) => Math.abs(v) < s.size[i] + 0.01))));
      });
      for (const s of S) for (const e of s.edge.flat()) assert.ok(Math.min(...s.hulls.flat().map((p) => Math.hypot(...p.map((v, i) => v - e[i])))) < 1e-6, 'loose, it is as solid as it is drawn');
      const walls = (s) => new Set(s.parts.filter((x) => x.size[2] > 0.011).map((x) => Math.sign(x.p[1]))).size; assert.deepStrictEqual(S.map(walls), [2, 1, 1, 2]);
    });
  }
});
// ---- the traps (2026-12-23)
const B = require('./traps/base.js');
const SIZES = (id) => [[T.minTable(id).l, T.minTable(id).w], [1.4, 0.7], [1.8, 0.8], [2.4, 1.0], [1.5, 1.5]];
test('every map has three places for a trap on each road, two where the road has no more: a mouth fits there, and a way out of the rock further up; none with the features off', () => {      // (over the switchbacks' big drop, which has no room for it, a little further)
  const few = { crossing: 2, fork: 2 };
  for (const m of T.MAPS) for (const [l, w] of SIZES(m.id)) for (const h of [0.5, 1, 1.5]) {
    const c = T.fitCourse(Object.assign({}, TABLE, { hx: l / 2, hy: w / 2 }), m.id, h), label = `${m.id} ${l} x ${w}, ${h}`; assert.deepStrictEqual(c.traps.map((x) => x.length), [few[m.id] || 3, few[m.id] || 3], label);
    c.traps.forEach((places, k) => {
      for (const x of places) for (const y of [x, x.out]) for (const u of [-0.024, 0, 0.024]) {
        const at = T.locate(c, k, [y.p[0] + y.dir[0] * u, y.p[1] + y.dir[1] * u, y.p[2]]), J = c.cross[k]; assert.ok(!at.open && at.s > T.C.BUILD && at.d < 0.006, `${label}: at ${u} (${at.d})`);
        assert.strictEqual(T.inWard(c, [at.x, at.y, at.z + 0.01]), null, label); assert.ok(!J || at.at < J.from || at.at > J.land, `${label}: not at the jump`);
      }
      for (const x of places) assert.ok(x.at - x.out.at > 0.15 && x.at - x.out.at < (c.drops.length ? 0.62 : 0.401), `${label}: out ${x.at - x.out.at} further up`);
      const all = places.flatMap((x) => [x.at, x.out.at]).sort((a, b) => a - b); for (let i = 1; i < all.length; i++) assert.ok(all[i] - all[i - 1] > 0.05, `${label}: ${all}`);
    });
    c.traps[0].forEach((x, i) => { const [a, b] = [x, c.traps[1][i]].map((q) => T.fromCommon(c, q.p)); assert.ok(Math.hypot(a[0] + b[0], a[1] - (m.sym === 'mirror' ? 1 : -1) * b[1], a[2] - b[2]) < 1e-6, label); });
  }
  const off = T.fitCourse(TABLE, 'fork', 1, false); assert.deepStrictEqual(off.traps, []); assert.strictEqual(off.trays[0].trap, undefined);
});
test('a trap\'s button goes where a hand lets it go: up to 30 cm before the trap, along the road and across it; near a spot that is not free it goes to the nearest one that is', () => {
  const R = T.C.TRAP.button;
  for (const m of T.MAPS) for (const [l, w] of SIZES(m.id)) {
    const c = T.fitCourse(Object.assign({}, TABLE, { hx: l / 2, hy: w / 2 }), m.id, 1);
    for (const k of [0, 1]) c.traps[k].forEach((x, i) => {
      let n = 0; for (let d = 0.02; d < 0.33; d += 0.02) for (const off of [-0.03, 0, 0.012]) {
        const s = T.spotOn(c, k, x.at - d, off), b = B.buttonAt(c, k, { i }, [s.p[0], s.p[1], s.p[2] + 0.02]); if (!b) continue; n++; const e = x.at - b.at, label = `${m.id} ${l}, ${i}: ${d} ${off}`;
        assert.ok(e > 0.059 && e < 0.301, `${label}: ${e} before it`); assert.ok(Math.abs(b.off) <= T.C.LANE_W / 2 - R && Math.abs(b.off - Math.max(R - 0.04, Math.min(0.04 - R, off))) < 0.002, `${label}: ${b.off} across`); assert.ok(Math.abs(b.at - (x.at - d)) < 0.055, label);
        const q = T.spotOn(c, k, b.at, b.off), g = T.locate(c, k, q.p); assert.ok(!g.open && g.s > T.C.BUILD && T.inWard(c, q.p) === null, label);
      }
      assert.ok(n >= 12, `${m.id} ${l} x ${w}, place ${i}: only ${n} spots for its button`);
    });
  }
  const c = T.fitCourse(TABLE, 's'), x = c.traps[1][1], at = (d, off, up = 0.02) => { const s = T.spotOn(c, 1, x.at - d, off); return [s.p[0], s.p[1], s.p[2] + up]; };
  const b = B.buttonAt(c, 1, { i: 1 }, at(0.15, 0.01)); assert.ok(Math.abs(Math.abs(b.off) - 0.01) < 0.002 && Math.abs(x.at - b.at - 0.15) < 0.01); assert.strictEqual(B.buttonAt(c, 1, { i: 1 }, at(0.15, 0.09)), null, 'beside the road'); assert.strictEqual(B.buttonAt(c, 1, { i: 1 }, at(0.15, 0, 0.2)), null, 'high over it');
  const next = B.buttonAt(c, 1, { i: 1 }, at(0.15, 0.01), [{ i: 0, ...b }]); assert.ok(!next || Math.abs(next.at - b.at) >= 0.1, 'apart from the other buttons on that road');
});
test('each side has one surface: the tunnels and the controls are equally high, the solid ledge has no gap, the pedestals are solid, and nothing a player touches has moved', () => {
  const Q = require('../../engine/client/index.js').physics.quat, near = (a, b, what) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 1e-9, `${what}: ${a} is not ${b}`));
  for (const m of T.MAPS) for (const [l, w] of SIZES(m.id)) for (const off of [false, true]) {
    const c = T.fitCourse(Object.assign({}, TABLE, { hx: l / 2, hy: w / 2 }), m.id, 1, !off);
    for (const k of [0, 1]) {
      const s = c.shelves[k], own = (p) => Q.rotate(Q.fromAxisAngle([0, 0, 1], -s.yaw), p.map((v, i) => v - s.p[i])), solid = c.fixtures.filter((f) => f.kind === 'shelf' && Math.abs(own(f.p)[0]) < 0.1).map((f) => ({ p: own(f.p), s: f.size }));
      near(own(c.flicks[k]), [0, 0.109, 0], 'the hand'); near(own(c.sticks[k]), [0, 0.031, 0], 'the stick'); near(own(c.trays[k].fixed), [0, -0.046, 0], 'the fixed stone'); near(own(c.trays[k].loose), [0, -0.12, 0], 'the loose stone');
      if (c.tunnels[k]) { near(own(c.tunnels[k].p), [0, -0.26, 0], 'the tunnels'); near(own(c.trays[k].trap), [T.C.TUNNELS.stand, -0.26, 0], 'the trap'); }
      const top = (x, y) => Math.max(...solid.filter((b) => Math.abs(b.p[0] - x) <= b.s[0] / 2 + 1e-9 && Math.abs(b.p[1] - y) <= b.s[1] / 2 + 1e-9).map((b) => b.p[2] + b.s[2] / 2));
      for (let y = c.tunnels[k] ? -0.36 : -0.16; y < 0.1851; y += 0.005) assert.ok(Math.abs(top(-0.065, y)) < 1e-9, `${m.id}: ${y.toFixed(3)}`);
      for (const y of [-0.046, -0.12]) assert.ok(Math.abs(top(0, y) - T.C.STEP) < 1e-9, 'a stone put down lies on its pedestal');
    }
  }
});
test('the traps have their own stand between two tunnels, on a ledge beside the shelf, far enough from the trays; the displays stand clear of it', () => {
  const A = require('./logic.js'); for (const m of T.MAPS) for (const [l, w] of SIZES(m.id)) {
    const c = T.fitCourse(Object.assign({}, TABLE, { hx: l / 2, hy: w / 2 }), m.id); assert.strictEqual(c.fixtures.filter((f) => f.kind === 'shelf').length, 12);
    for (const k of [0, 1]) {
      const p = c.trays[k].trap, L = c.tunnels[k], far = (q) => { const d = [q[0] - L.p[0], q[1] - L.p[1]], a = L.yaw; return Math.hypot(Math.max(0, Math.abs(d[0] * Math.cos(a) + d[1] * Math.sin(a)) - 0.07), Math.max(0, Math.abs(d[1] * Math.cos(a) - d[0] * Math.sin(a)) - 0.1)); };
      for (const q of [c.trays[k].fixed, c.trays[k].loose, c.sticks[k]]) { assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.0735); assert.ok(far(q) > 0.03); } assert.ok(far(p) === 0 && Math.abs(p[2] - c.table.z) < 1e-9);
      for (const q of [A.sidePose(c, 0), A.sidePose(c, 1), A.mainPose(c)]) assert.ok(far([q.x, q.y]) > 0.1, `${m.id} ${l} x ${w}: ${far([q.x, q.y])}`);
    }
  }
});
