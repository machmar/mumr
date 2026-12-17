// The course fitted to a table: a map (maps.js) scaled to the table, orange's lane and blue's made from it by the map's symmetry, both as
// paths of points with heights; the fixtures the physics stands on (floors, rails, plazas, gates); where each side's stick and trays stand
// (on a shelf just beyond its end of the table). Worked out from the table (shared data, common frame), so the host's physics and every
// page get the same course (Rule 1). No THREE, no DOM.
//   The course frame: u along the table's long side (side 0's end at u < 0), v across, z up from the table top.
//   fitCourse(table, mapId) -> null (too small) | { table, map, lanes: [{ main, side, sJoin, length }], fixtures, gates, sticks, trays, shelves, open, plazas }
//   locate(course, k, p) -> { s (0..1 along lane k), d (off its centre line; sd signed, left +), dir (level, common), z (its surface), grade (rise per
//     metre), at (metres along its path), x, y (the centre line's point), side (on the side route), open (in an open spot or a plaza) }
//   padAt(course, k, r), toCommon(course, [u, v, z]), fromCommon(course, [x, y, z])
(function (T) {
  const node = typeof module !== 'undefined';
  const M = node ? require('../../engine/client/index.js') : globalThis.MUMR;
  const MP = node ? require('./maps.js') : T;
  const Q = M.physics.quat;
  const C = { RISE: 0.15, LANE_W: 0.08, RAIL_T: 0.01, RAIL_H: 0.025, FLOOR_T: 0.01, GATE_T: 0.015, GATE_H: 0.05, MARGIN: 0.05, SHELF: 0.14, EXT: 0.012,
    BUILD: [0.12, 0.9] };
  const MIN_TABLE = { l: 1.0, w: 0.5 };
  const mul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

  function toCommon(c, p) { const t = c.table, co = Math.cos(t.ang), s = Math.sin(t.ang); return [t.cx + p[0] * co - p[1] * s, t.cy + p[0] * s + p[1] * co, t.z + p[2]]; }
  function fromCommon(c, p) { const t = c.table, co = Math.cos(t.ang), s = Math.sin(t.ang), dx = p[0] - t.cx, dy = p[1] - t.cy; return [dx * co + dy * s, -dx * s + dy * co, p[2] - t.z]; }

  // heights: points that carry one keep it, the rest are interpolated by length between them (the first defaults to 1, the last to 0)
  function fillHeights(pts) {
    if (pts[0][2] === undefined) pts[0][2] = 1;
    if (pts[pts.length - 1][2] === undefined) pts[pts.length - 1][2] = 0;
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    let a = 0;
    for (let i = 1; i < pts.length; i++) if (pts[i][2] !== undefined) {
      for (let j = a + 1; j < i; j++) pts[j][2] = pts[a][2] + ((pts[i][2] - pts[a][2]) * (cum[j] - cum[a])) / ((cum[i] - cum[a]) || 1);
      a = i;
    }
    return pts;
  }
  const cumLen = (P) => { const cum = [0]; for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(...sub(P[i], P[i - 1]))); return cum; };

  // the point a distance `at` (m) along a path
  function along(P, cum, at) {
    for (let i = 1; i < P.length; i++) if (cum[i] >= at) { const f = (at - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1); return P[i - 1].map((v, j) => v + (P[i][j] - v) * f); }
    return P[P.length - 1].slice();
  }

  function fitCourse(table, mapId) {
    if (!table || ![table.cx, table.cy, table.hx, table.hy, table.ang, table.z].every(Number.isFinite)) return null;
    const min = MP.minTable(mapId);
    if (2 * table.hx < min.l - 1e-9 || 2 * table.hy < min.w - 1e-9) return null;
    const map = MP.mapById(mapId), c = { table: Object.assign({}, table), map: map.id, len: 2 * table.hx };
    const sx = (table.hx - C.MARGIN) / 95, sy = (table.hy - C.MARGIN) / 57.5;
    const frame = (p) => [(p[0] - 95) * sx, (57.5 - p[1]) * sy, p[2]];                     // the picture's frame -> the course frame (h kept)
    const flip = map.sym === 'mirror' ? (p) => [-p[0], p[1], p[2]] : (p) => [-p[0], -p[1], p[2]];
    const path = (cmds) => fillHeights(MP.samplePath(cmds, map.round).map(frame)).map((p) => [p[0], p[1], p[2] * C.RISE]);
    // a side route is cut into pieces of at most 3 cm, so the floor inside its main route's lane can be left out piece by piece
    const fine = (P) => { const out = [P[0]]; for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.03); for (let j = 1; j <= n; j++) out.push(a.map((v, m) => v + ((b[m] - v) * j) / n)); } return out; };
    const oMain = path(map.main), oSide = map.side ? fine(path(map.side)) : null;
    const lanes = [[oMain, oSide], [oMain.map(flip), oSide ? oSide.map(flip) : null]];
    // open spots (no rails): the map's, both lanes', and where a side route leaves and joins its main route
    c.open = [];
    for (const o of map.open || []) { const p = frame([o.x, o.y, 0]); for (const q of map.sym === 'mirror' && Math.abs(p[0]) < 1e-6 ? [p] : [p, flip(p)]) c.open.push({ p: toCommon(c, q), r: o.r * (sx + sy) / 2 }); }
    c.lanes = lanes.map(([mn, sd], k) => {
      const main = mn.map((p) => toCommon(c, p)), side = sd ? sd.map((p) => toCommon(c, p)) : null;
      const cm = cumLen(main), cs = side ? cumLen(side) : null;
      return { side: k, main, cumMain: cm, length: cm[cm.length - 1], sidePath: side, cumSide: cs, sideLength: cs ? cs[cs.length - 1] : 0, sJoin: 0 };
    });
    for (const l of c.lanes) { l.side = l.sidePath; delete l.sidePath; }
    c.lanes.forEach((l, k) => { if (l.side) l.sJoin = locateMain(c, k, l.side[0]).s; });
    c.fixtures = [];
    c.plazas = [];
    for (const pz of map.plazas || []) {
      const p = frame([pz.x, pz.y, 0]);
      for (const q of map.sym === 'mirror' && Math.abs(p[0]) < 1e-6 ? [p] : [p, flip(p)]) {
        const at = toCommon(c, [q[0], q[1], pz.z * C.RISE - C.FLOOR_T / 2]), size = [pz.w * sx, pz.h * sy, C.FLOOR_T];
        c.plazas.push({ p: toCommon(c, [q[0], q[1], pz.z * C.RISE]), size, u: q[0], v: q[1], z: pz.z * C.RISE });
        c.fixtures.push({ kind: 'plaza', size, p: at, q: Q.fromAxisAngle([0, 0, 1], table.ang) });
      }
    }
    // the tracks after the plazas: a rail is left out only over a plaza's floor, or inside the lane's other route (where the fork's side
    // route leaves and joins its main route); an open circle bigger than the floor under it left gaps boulders fell through (first headset run)
    c.lanes.forEach((l, k) => {
      for (const [P, other] of [[l.main, l.side], [l.side, l.main]]) {
        if (!P) continue;
        const cum = other ? cumLen(other) : null;
        const skip = (p) => !!plazaAt(c, p) || (!!other && (() => { const n = nearest(other, cum, p); return n.d < C.LANE_W / 2 + C.RAIL_T && Math.abs(n.z - p[2]) < 0.04; })());
        // the side route's floor is left out where it lies inside its main route's lane: flat over a main route that keeps sloping down, it
        // stood up as a ledge in the main lane and turned boulders onto the side route, where they stopped (first headset run's fix)
        const under = P === l.side ? (p) => { const n = nearest(l.main, l.cumMain, p); return n.d < C.LANE_W / 2; } : () => false;
        addTrack(c, P, k, skip, under);
      }
    });
    for (const pz of c.plazas) addRim(c, pz);
    // the gates: side k's gate at the end of the lane coming at it (lane 1 - k)
    c.gates = [null, null];
    c.lanes.forEach((l, j) => {
      const P = l.main, e = P[P.length - 1], b = P[P.length - 2], d = sub(e, b), dl = Math.hypot(d[0], d[1]) || 1, u = [d[0] / dl, d[1] / dl];
      const g = [e[0] + u[0] * C.GATE_T / 2, e[1] + u[1] * C.GATE_T / 2, e[2] + C.GATE_H / 2];
      c.gates[1 - j] = g;
      c.fixtures.push({ kind: 'gate', side: 1 - j, size: [C.GATE_T, C.LANE_W + 2 * C.RAIL_T, C.GATE_H], p: g, q: Q.fromAxisAngle([0, 0, 1], Math.atan2(u[1], u[0])) });
    });
    // each side's shelf just beyond its end of the table: the stick, the tray of fixed blocks and the tray of loose ones
    const end = (k, v) => { const u = -(table.hx + C.SHELF / 2), q = k ? [-u, -v, 0] : [u, v, 0]; return toCommon(c, q); };
    c.shelves = [0, 1].map((k) => ({ p: end(k, 0), yaw: table.ang + (k ? Math.PI : 0), size: [C.SHELF, 0.32, 0.02] }));
    c.sticks = [0, 1].map((k) => end(k, 0.09));
    c.trays = [0, 1].map((k) => ({ fixed: end(k, -0.01), loose: end(k, -0.1) }));
    // the shelves are solid: a loose block taken from a tray, or put down, rests on them
    for (const sh of c.shelves) c.fixtures.push({ kind: 'shelf', size: sh.size, p: [sh.p[0], sh.p[1], sh.p[2] - sh.size[2] / 2], q: Q.fromAxisAngle([0, 0, 1], sh.yaw) });
    return c;
  }

  // a path's floors and rails: one box a segment (curves are short segments), tilted to its slope; no rail inside an open spot
  function addTrack(c, P, k, inOpen, noFloor = () => false) {
    for (let i = 0; i < P.length - 1; i++) {
      const a = P[i], b = P[i + 1], d = sub(b, a), L = Math.hypot(d[0], d[1]);
      if (L < 1e-6) continue;
      const q = Q.normalize(mul(Q.fromAxisAngle([0, 0, 1], Math.atan2(d[1], d[0])), Q.fromAxisAngle([0, 1, 0], Math.atan2(-d[2], L))));
      const n = Q.rotate(q, [0, 0, 1]), mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], len3 = Math.hypot(L, d[2]);
      if (!noFloor(mid)) c.fixtures.push({ kind: 'floor', side: k, size: [len3 + C.EXT, C.LANE_W, C.FLOOR_T], p: mid.map((v, j) => v - n[j] * C.FLOOR_T / 2), q });
      for (const s of [-1, 1]) {
        const o = Q.rotate(q, [0, s * (C.LANE_W + C.RAIL_T) / 2, 0]), p = mid.map((v, j) => v + o[j] + n[j] * (C.RAIL_H - C.FLOOR_T) / 2);
        if (!inOpen(p)) c.fixtures.push({ kind: 'rail', side: k, size: [len3 + C.EXT * 0.5, C.RAIL_T, C.RAIL_H + C.FLOOR_T], p, q });
      }
    }
  }

  // a plaza's rim: a low wall round its edge, open where a lane comes in or goes out (rim pieces of 1 cm, joined into runs)
  function addRim(c, pz) {
    const hx = pz.size[0] / 2, hy = pz.size[1] / 2, step = 0.01, gap = C.LANE_W / 2 + C.RAIL_T + 0.005;
    const paths = c.lanes.flatMap((l) => [l.main, l.side].filter(Boolean));
    const blocked = (p) => paths.some((P) => { const n = nearest(P, cumLen(P), p); return n.d < gap && Math.abs(n.z - pz.z - c.table.z) < 0.015; });
    const edges = [[[-hx, -hy], [hx, -hy]], [[hx, -hy], [hx, hy]], [[hx, hy], [-hx, hy]], [[-hx, hy], [-hx, -hy]]];
    for (const [a, b] of edges) {
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / step)), runs = [];
      let run = null;
      for (let i = 0; i < n; i++) {
        const f = (i + 0.5) / n, lu = a[0] + (b[0] - a[0]) * f, lv = a[1] + (b[1] - a[1]) * f, p = toCommon(c, [pz.u + lu, pz.v + lv, pz.z]);
        if (blocked(p)) { run = null; continue; }
        if (!run) runs.push(run = { from: i, to: i }); else run.to = i;
      }
      const ang = c.table.ang + Math.atan2(b[1] - a[1], b[0] - a[0]);
      for (const r of runs) {
        const f = ((r.from + r.to + 1) / 2) / n, lu = a[0] + (b[0] - a[0]) * f, lv = a[1] + (b[1] - a[1]) * f;
        c.fixtures.push({ kind: 'rim', size: [((r.to - r.from + 1) * L) / n, C.RAIL_T, C.RAIL_H + C.FLOOR_T], p: toCommon(c, [pz.u + lu, pz.v + lv, pz.z + (C.RAIL_H - C.FLOOR_T) / 2]), q: Q.fromAxisAngle([0, 0, 1], ang) });
      }
    }
  }
  // is a point (common) over a plaza's floor? -> the plaza or null
  function plazaAt(c, p) {
    return c.plazas.find((pz) => { const l = fromCommon(c, p); return Math.abs(l[0] - pz.u) <= pz.size[0] / 2 && Math.abs(l[1] - pz.v) <= pz.size[1] / 2; }) || null;
  }
  // the nearest point of a path: { i, t, d, z, at (distance along) }; a point at another height (a bridge over) counts as further away
  function nearest(P, cum, p) {
    let best = null;
    for (let i = 0; i < P.length - 1; i++) {
      const a = P[i], b = P[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1e-12;
      const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2));
      const x = a[0] + dx * t, y = a[1] + dy * t, z = a[2] + (b[2] - a[2]) * t, d = Math.hypot(p[0] - x, p[1] - y);
      const score = d + 0.5 * Math.max(0, Math.abs(p[2] - z) - 0.05);
      if (!best || score < best.score) {
        const ux = dx / Math.sqrt(L2), uy = dy / Math.sqrt(L2);
        best = { i, t, d, z, score, at: cum[i] + (cum[i + 1] - cum[i]) * t, dir: [ux, uy], x, y, sd: (p[0] - x) * -uy + (p[1] - y) * ux, grade: (b[2] - a[2]) / Math.sqrt(L2) };
      }
    }
    return best;
  }
  function locateMain(c, k, p) { const l = c.lanes[k], n = nearest(l.main, l.cumMain, p); return Object.assign(n, { s: n.at / l.length, side: false }); }
  function locate(c, k, p) {
    const l = c.lanes[k];
    let r = locateMain(c, k, p);
    if (l.side) {
      const n = nearest(l.side, l.cumSide, p);
      if (n.score < r.score) r = Object.assign(n, { s: l.sJoin + (n.at / l.sideLength) * (1 - l.sJoin), side: true });
    }
    r.open = c.open.some((o) => Math.hypot(p[0] - o.p[0], p[1] - o.p[1]) < o.r) || c.plazas.some((pz) => Math.hypot(p[0] - pz.p[0], p[1] - pz.p[1]) < Math.max(...pz.size) / 2);
    return r;
  }
  // where side k's boulder (radius r) waits on its start pad
  function padAt(c, k, r) { const l = c.lanes[k], p = along(l.main, l.cumMain, Math.min(0.04, l.length * 0.03)); return [p[0], p[1], p[2] + r + 0.002]; }

  Object.assign(T, { C, MIN_TABLE, MAPS: MP.MAPS, minTable: MP.minTable, plazaAt, padAt, fitCourse, toCommon, fromCommon, locate, along, mul });
})(typeof module !== 'undefined' ? module.exports : (globalThis.TUMBLE = globalThis.TUMBLE || {}));
