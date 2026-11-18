// Where everything stands, as one set: the feeder, the waiting branch, the console, the phone, the instrument board and the props table, placed round the
// feeder in its house frame (flight.js makeF: X sideways, Z the feeder's front, metres), and fitted into the room the headsets scanned (the server's
// `room`, common frame) so that nothing stands outside the walls or inside the furniture. No THREE and no DOM; tested in layout.test.js.
//   poses(feeder, flip) -> { branch, console, bigphone, dock, table }   every thing's { x, y, yaw } (common frame) for a feeder pose; flip mirrors the set
//   fit(roomData, R, at) -> { poses, flip, clear, moved, feeder } | null   R: the engine's M.room; at: { x, y, yaw | null } where a person stands: the set is built round them
(function (K) {
  const F = typeof module !== 'undefined' ? require('./flight.js') : K;
  // [X, Z] in the feeder's house frame, and the room each needs round it (m). The people stand at VIEW, in front of the feeder; the things face them.
  const AT = { branch: [-1.0, -0.75], console: [-0.55, 0.8], dock: [-1.25, 0.5], bigphone: [0.25, 0.85], table: [0.95, 0.5] };
  const VIEW = [-0.2, 1.55];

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

  // The set built round a person (`at`: where they stand and look, common frame; without it, the middle of the floor, the best of 8 headings): they stand on
  // the viewing spot, the feeder ahead of where they look, and each thing goes to the nearest free place to its own place in the set (a spiral 5 cm at a
  // time, up to 3 m): on the floor they stand on, clear of the walls and the furniture, of them and of the things already placed, and in their sight (no
  // wall or tall furniture between them and it). The things face them; the branch keeps the feeder's heading. Both mirrorings are tried: the one that
  // moves things least (and fits) wins.
  //   -> { poses: { feeder, branch, console, bigphone, dock, table }, flip, clear (the worst gap, m: < 0 where nothing free was found), moved (m, summed) }
  const ORDER = [['feeder', 0, 0, 0.35], ['table', ...AT.table, 0.48], ['console', ...AT.console, 0.36], ['bigphone', ...AT.bigphone, 0.22], ['dock', ...AT.dock, 0.3], ['branch', ...AT.branch, 0.4]];
  const ME = 0.35;                                                          // (the room the person needs round them)
  function fit(room, R, at = null) {
    if (!room || !Array.isArray(room.planes) || !R) return null;
    const rooms = R.splitRooms(room, at ? [at.x, at.y] : undefined).filter((r) => r.floor && r.floor.length >= 2);
    if (!rooms.length) return null;
    const pick = rooms.find((r) => r.here) || rooms.slice().sort((a, b) => b.w * b.d - a.w * a.d)[0];
    let floor = pick.floor;
    if (floor.length === 2) { const [[x0, y0], [x1, y1]] = floor; floor = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]; }
    const solids = R.boxes(room).filter((b) => b.z0 < 1.0), tall = solids.filter((b) => b.z1 > 1.3);
    const xs = floor.map((q) => q[0]), ys = floor.map((q) => q[1]);
    const U = at ? { x: at.x, y: at.y } : { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
    const looks = at && typeof at.yaw === 'number' ? [at.yaw] : [0, 1, 2, 3, 4, 5, 6, 7].map((k) => k * Math.PI / 4);
    const seen = (x, y) => { const n = Math.ceil(Math.hypot(x - U.x, y - U.y) / 0.05); for (let k = 1; k < n; k++) { const t = k / n, px = U.x + (x - U.x) * t, py = U.y + (y - U.y) * t; for (const b of tall) if (boxGap(b, px, py) < 0) return false; } return true; };
    const gapAt = (x, y, r, placed) => {
      let g = edgeGap(floor, x, y) - r;
      for (const b of solids) g = Math.min(g, boxGap(b, x, y) - r);
      for (const q of placed) g = Math.min(g, Math.hypot(x - q.x, y - q.y) - r - q.r);
      return g;
    };
    // the nearest free place to (wx, wy): the first ring that has one (its nearest point), else the place with the widest gap
    const nearest = (wx, wy, r, placed) => {
      let bestG = -Infinity, best = null;
      for (let d = 0; d <= 3.0001; d += 0.05) {
        const n = d === 0 ? 1 : Math.ceil((2 * Math.PI * d) / 0.05);
        for (let k = 0; k < n; k++) {
          const a = (k / n) * 2 * Math.PI, x = wx + d * Math.cos(a), y = wy + d * Math.sin(a), g = gapAt(x, y, r, placed);
          if (g >= 0 && seen(x, y)) return { x, y, g };
          if (g > bestG && edgeGap(floor, x, y) > 0) { bestG = g; best = { x, y, g }; }
        }
      }
      return best || { x: wx, y: wy, g: gapAt(wx, wy, r, placed) };
    };
    let out = null;
    for (const look of looks) for (const flip of [false, true]) {
      const m = flip ? -1 : 1, X = m * VIEW[0], Z = VIEW[1];
      const yaw = look - Math.PI - Math.atan2(X, Z), c = Math.cos(yaw), s = Math.sin(yaw);
      const ideal = { x: U.x - (Z * c - X * s), y: U.y - (Z * s + X * c), yaw };          // (the feeder where VIEW falls on the person)
      const f = F.makeF(ideal), placed = [{ x: U.x, y: U.y, r: ME }], poses = {};
      let clear = Infinity, moved = 0;
      for (const [id, aX, aZ, r] of ORDER) {
        const w = f.toCommon([m * aX, 0, aZ]), p = nearest(w[0], w[1], r, placed);
        moved += Math.hypot(p.x - w[0], p.y - w[1]); clear = Math.min(clear, p.g); placed.push({ x: p.x, y: p.y, r });
        poses[id] = { x: p.x, y: p.y, yaw: Math.atan2(U.y - p.y, U.x - p.x) };
      }
      poses.branch.yaw = poses.feeder.yaw;
      const score = (clear >= 0 ? 0 : 100 - clear * 10) + moved;
      if (!out || score < out.score) out = { poses, flip, clear, moved, score };
    }
    return { poses: out.poses, flip: out.flip, clear: out.clear, moved: out.moved, feeder: out.poses.feeder };
  }

  Object.assign(K, { LAYOUT: AT, VIEW, poses, fit, edgeGap, boxGap });
})(typeof module !== 'undefined' ? module.exports : (globalThis.LK = globalThis.LK || {}));
