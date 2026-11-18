// Where everything stands, as one set: the feeder, the waiting branch, the console, the phone, the instrument board and the props table, placed round the
// feeder in its house frame (flight.js makeF: X sideways, Z the feeder's front, metres), and fitted into the room the headsets scanned (the server's
// `room`, common frame) so that nothing stands outside the walls or inside the furniture. No THREE and no DOM; tested in layout.test.js.
//   poses(feeder, flip) -> { branch, console, bigphone, dock, table }   every thing's { x, y, yaw } (common frame) for a feeder pose; flip mirrors the set
//   fit(roomData, R, at) -> { feeder, flip, clear } | null              R: the engine's M.room; clear: the worst gap to a wall or furniture (m, < 0: it does not fit);
//                                                                       at: { x, y, yaw | null } where a person stands: the set is built round them (VIEW on them, the feeder ahead)
(function (K) {
  const F = typeof module !== 'undefined' ? require('./flight.js') : K;
  // [X, Z] in the feeder's house frame, and the room each needs round it (m). The people stand at VIEW, in front of the feeder; the things face them.
  const AT = { branch: [-1.0, -0.75], console: [-0.55, 0.8], dock: [-1.25, 0.5], bigphone: [0.25, 0.85], table: [0.95, 0.5] };
  const VIEW = [-0.2, 1.55];
  const NEED = [[0, 0, 0.35], [...AT.branch, 0.4], [...AT.console, 0.36], [...AT.dock, 0.3], [...AT.bigphone, 0.22], [...AT.table, 0.48], [...VIEW, 0.35]];

  function poses(feeder, flip = false) {
    const f = F.makeF(feeder), s = flip ? -1 : 1, v = f.toCommon([s * VIEW[0], 0, VIEW[1]]), out = {};
    for (const [id, [X, Z]] of Object.entries(AT)) {
      const p = f.toCommon([s * X, 0, Z]);
      out[id] = { x: p[0], y: p[1], yaw: id === 'branch' ? feeder.yaw : Math.atan2(v[1] - p[1], v[0] - p[0]) };
    }
    return out;
  }

  // the distance from (x, y) to the polygon's edge: > 0 inside, < 0 outside
  function edgeGap(poly, x, y) {
    let d = Infinity, inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [ax, ay] = poly[j], [bx, by] = poly[i], ex = bx - ax, ey = by - ay, L = ex * ex + ey * ey || 1e-9;
      const t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / L));
      d = Math.min(d, Math.hypot(x - ax - t * ex, y - ay - t * ey));
      if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) inside = !inside;
    }
    return inside ? d : -d;
  }
  // the distance from (x, y) to a turned box { cx, cy, hx, hy, ang }: < 0 inside
  function boxGap(b, x, y) {
    const c = Math.cos(b.ang), s = Math.sin(b.ang), dx = x - b.cx, dy = y - b.cy;
    const u = Math.abs(dx * c + dy * s) - b.hx, v = Math.abs(-dx * s + dy * c) - b.hy;
    return u > 0 || v > 0 ? Math.hypot(Math.max(u, 0), Math.max(v, 0)) : Math.max(u, v);
  }

  // the worst gap of the whole set for one feeder pose
  function clearance(floor, solids, feeder, flip) {
    const c = Math.cos(feeder.yaw), s = Math.sin(feeder.yaw), m = flip ? -1 : 1;
    let worst = Infinity;
    for (const [X0, Z, r] of NEED) {
      const X = m * X0, x = feeder.x + Z * c - X * s, y = feeder.y + Z * s + X * c;          // (makeF's toCommon, written out: this runs ~10^6 times)
      let g = edgeGap(floor, x, y) - r;
      for (const b of solids) { if (g < worst - 1e9) break; g = Math.min(g, boxGap(b, x, y) - r); }
      worst = Math.min(worst, g);
      if (worst < -5) break;
    }
    return worst;
  }

  // the room's floor (the largest one of the scan) and what stands on it below hand height (walls and furniture); a grid of feeder places 10 cm apart,
  // 24 headings and both mirrorings; the one with the widest gap wins, up to 25 cm (more is not better: then the nearest to the floor's middle, or, given
  // `at`, the one whose viewing spot is nearest to that person, 50 cm of distance weighing as much as 25 cm of gap, with the feeder ahead of where they look)
  function fit(room, R, at = null) {
    if (!room || !Array.isArray(room.planes) || !R) return null;
    const rooms = R.splitRooms(room).filter((r) => r.floor && r.floor.length >= 2).sort((a, b) => b.w * b.d - a.w * a.d);
    if (!rooms.length) return null;
    let floor = rooms[0].floor;
    if (floor.length === 2) { const [[x0, y0], [x1, y1]] = floor; floor = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]; }
    const solids = R.boxes(room).filter((b) => b.z0 < 1.0);
    const xs = floor.map((p) => p[0]), ys = floor.map((p) => p[1]);
    const mx = (Math.min(...xs) + Math.max(...xs)) / 2, my = (Math.min(...ys) + Math.max(...ys)) / 2;
    let best = null;
    for (let x = Math.min(...xs); x <= Math.max(...xs); x += 0.1) {
      for (let y = Math.min(...ys); y <= Math.max(...ys); y += 0.1) {
        if (edgeGap(floor, x, y) < 0.35) continue;
        for (let k = 0; k < 24; k++) {
          const yaw = (k / 24) * Math.PI * 2 - Math.PI;
          for (const flip of [false, true]) {
            const clear = clearance(floor, solids, { x, y, yaw }, flip);
            let score = Math.min(clear, 0.25) + 5 * Math.min(clear, 0);                        // (standing in a wall or the sofa costs far more than any distance)
            if (!at) score -= 0.01 * Math.hypot(x - mx, y - my);
            else {
              const c = Math.cos(yaw), s = Math.sin(yaw), X = (flip ? -1 : 1) * VIEW[0], vx = x + VIEW[1] * c - X * s, vy = y + VIEW[1] * s + X * c;
              score -= 0.5 * Math.hypot(vx - at.x, vy - at.y);
              if (typeof at.yaw === 'number') score -= 0.05 * (1 - Math.cos(Math.atan2(y - vy, x - vx) - at.yaw));
            }
            if (!best || score > best.score) best = { feeder: { x, y, yaw }, flip, clear, score };
          }
        }
      }
    }
    return best && { feeder: best.feeder, flip: best.flip, clear: best.clear };
  }

  Object.assign(K, { LAYOUT: AT, VIEW, poses, fit, edgeGap, boxGap });
})(typeof module !== 'undefined' ? module.exports : (globalThis.LK = globalThis.LK || {}));
