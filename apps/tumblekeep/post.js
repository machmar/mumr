// The stone hands that flick the boulders (STYLE.md): where each one stands, how it swings, and the post that carries it. One hand for all maps, big behind each start pad and small on
// each shelf. It reaches in from the side over the wall of the road, its index finger down behind the middle of the boulder, and turns on an upright hinge.
// Worked out from the course alone, so the host, the pages and the tests all have the same (Rule 1). The shapes: models/hand.py (hand.glb); drawn by hand.js. No THREE, no DOM.
//   spots(course) -> [orange small, blue small, orange big, blue big]: { side (whose), big, tip: where the fingertip is at rest, hinge: [x, y], yaw (the way it flicks), size, hand (1: it
//     reaches in from the left, -1: from the right), pitch (how far it bends down over the wall), top, foot (heights of its post) }
//   pose(spot, x) -> { hinge, hand, index: each { p, q } }: where its three pieces are; x: how far the spring is bent (0 at rest, 1 pulled all the way back, less than 0: swung past),
//     from LEAST to MOST. The pieces are made for a hand from the left; one from the right is the same seen in a mirror (y -> -y)
//   posts(course) -> [{ x, y, yaw, r, top, foot, v, broken }]: the columns the hands stand on, whole ones of the map's own basalt. Where one can go down to the table it does (foot: the table);
//     where a road is in the way, a few of them hang from under the start's own road like a broken cliff (broken: their lower ends), and leave room for a boulder on the road below
//   postSolids(course) -> the same as boxes for the physics, only the big hands' (the host only)
(function (T) {
  const node = typeof module !== 'undefined', K = node ? require('./course.js') : T, KIT = (node ? require('./models/kit.js') : T).KIT;
  const Q = (node ? require('../../engine/client/index.js') : globalThis.MUMR).physics.quat, C = K.C, WALL = C.LANE_W / 2 + C.RAIL_T, R = KIT.column.r;
  // metres at the small size, from the fingertip at rest: the hinge's axis, the wrist's height over it, the index finger's knuckle (hand.py has the same: hand.test.js). NECK: from the wrist down to the post's top
  const HAND = { SMALL: 1, BIG: 1.5, AXIS: [-0.003, 0.044], WRIST: 0.01267, KNUCKLE: [-0.005, 0.022, 0.01333], NECK: 0.012, H: 0.045 };
  // how far it turns at x = 1: the whole hand on its hinge, and the finger at its knuckle, which rises over the others as it goes back (TILT). Swinging past it goes only FORWARD as far:
  // more, and it would hit the wall of its own road (hand.test.js). PITCH: over a wall beside its hinge (the fork's second road) it bends further down, from a higher post
  const LEAN = 0.62, BEND = 0.95, TILT = 0.9, FORWARD = 0.6, PITCH = [5, 22].map((d) => (d * Math.PI) / 180), LEAST = -1.1, MOST = 1.15;
  const ROOM = 0.046, NEAR = 0.008;                                          // under a bracket, over the road below: a boulder and a little more; the least gap between a column and a lower road's wall
  const mul = K.mul, add = (a, b) => a.map((v, i) => v + b[i]), turn = (a) => Q.fromAxisAngle([0, 0, 1], a);

  function spots(c) {
    const pitch = PITCH[c.ramp ? 1 : 0], one = (side, big, tip, yaw, hand, bend, foot) => {
      const size = big ? HAND.BIG : HAND.SMALL, [ax, ay] = HAND.AXIS.map((v, i) => v * size * (i ? hand : 1)), z = HAND.WRIST, s = Math.sin(bend), co = Math.cos(bend);
      const up = ((HAND.AXIS[1] + z * s) / co) * s + z * co;                 // (how high the wrist is over the tip where it goes through the hinge's axis)
      return { side, big, tip, yaw, hand, size, pitch: bend, hinge: [tip[0] + ax * Math.cos(yaw) - ay * Math.sin(yaw), tip[1] + ax * Math.sin(yaw) + ay * Math.cos(yaw)], wrist: tip[2] + up * size, top: tip[2] + (up - HAND.NECK) * size, foot };
    };
    // (over a high course's steeper start the fingertip rests up to 4 mm higher)
    return [0, 1].map((k) => { const f = c.flicks[k]; return one(k, false, [f[0] + HAND.AXIS[0] * -Math.cos(c.table.ang + k * Math.PI), f[1] + HAND.AXIS[0] * -Math.sin(c.table.ang + k * Math.PI), f[2] + HAND.H], c.table.ang + k * Math.PI, 1, PITCH[0], c.table.z); }).concat([0, 1].map((k) => {
      const P = c.lanes[k].main, d = [P[1][0] - P[0][0], P[1][1] - P[0][1]], l = Math.hypot(...d), at = K.padAt(c, k, 0.015), back = 0.031 + HAND.AXIS[0] * HAND.BIG;
      return one(k, true, [at[0] - (d[0] / l) * back, at[1] - (d[1] / l) * back, at[2] + (c.ramp ? 0.002 : 0.001) + Math.max(0, c.height - 1) * (c.ramp ? 0.0075 : 0.003)], Math.atan2(d[1], d[0]), c.hinges[k].side, pitch, c.table.z);
    }));
  }

  function pose(s, x) {
    const past = x < 0 ? FORWARD : 1, about = turn(s.yaw - s.hand * LEAN * x * past), q = mul(about, Q.fromAxisAngle([1, 0, 0], s.hand * s.pitch));
    const p = add([s.hinge[0], s.hinge[1], s.wrist], Q.rotate(about, [-HAND.AXIS[0] * s.size, -HAND.AXIS[1] * s.size * s.hand, s.tip[2] - s.wrist])), t = x > 0 ? TILT : 0;
    return { hinge: { p: [s.hinge[0], s.hinge[1], s.wrist], q: about }, hand: { p, q },
      index: { p: add(p, Q.rotate(q, HAND.KNUCKLE.map((v, i) => v * s.size * (i === 1 ? s.hand : 1)))), q: mul(q, Q.fromAxisAngle([Math.sin(t), 0, Math.cos(t)], -s.hand * BEND * x * past)) } };
  }

  // the nearest place of a path (its stretches that `has` takes) to a point: { d, z, dir }
  function near(paths, x, y, has = () => true) {
    let best = { d: 9, z: 0, dir: 0 };
    for (const P of paths) for (let i = 1; i < P.length; i++) {
      const a = P[i - 1], b = P[i], u = [b[0] - a[0], b[1] - a[1]], l2 = u[0] * u[0] + u[1] * u[1]; if (l2 < 1e-12) continue;
      const n = Math.ceil(Math.sqrt(l2) / 0.004), f = Math.max(0, Math.min(1, ((x - a[0]) * u[0] + (y - a[1]) * u[1]) / l2));
      for (const t of has.length ? Array.from({ length: n + 1 }, (_, j) => j / n) : [f]) { const z = a[2] + (b[2] - a[2]) * t, d = Math.hypot(a[0] + u[0] * t - x, a[1] + u[1] * t - y); if (d < best.d && has(z)) best = { d, z, dir: Math.atan2(u[1], u[0]) }; }
    }
    return best;
  }
  function posts(c) {
    const out = [];
    for (const s of spots(c)) {
      const [x, y] = s.hinge;
      if (!s.big) { out.push({ x, y, yaw: s.yaw, r: R / 2, top: s.top, foot: s.foot - 0.002, v: s.side, big: false, side: s.side }); continue; }
      const l = c.lanes[s.side], start = l.main[0][2], roads = c.lanes.flatMap((q) => [q.main, q.side].filter(Boolean)), low = (z) => z < start - 0.03;
      // its flat side lies along the wall it stands beside: the start's own (on the fork that of the second road, which leaves at an angle)
      const own = [l.main, l.side].filter(Boolean).map((P) => near([P.slice(0, 2)], x, y)).sort((a, b) => a.d - b.d)[0], flat = (Math.sqrt(3) / 2) * R, side = Math.sign(-Math.sin(own.dir) * (l.main[0][0] - x) + Math.cos(own.dir) * (l.main[0][1] - y));
      const post = { x, y, yaw: own.dir, r: R, top: s.top, foot: s.foot, v: s.side, big: true, side: s.side };
// (at: the heights of the roads whose walls come within r of a place; over, below: what is over a neighbour's corners, sides and middle)
      const at = (px, py, r) => roads.flatMap((P) => P.slice(1).flatMap((b, i) => { const a = P[i], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.005) || 1; return Array.from({ length: n + 1 }, (_, j) => a.map((v, m) => v + ((b[m] - v) * j) / n)); })).filter((q) => Math.hypot(q[0] - px, q[1] - py) < WALL + r).map((q) => q[2]);
      const below = (px, py, r) => Math.max(-9, ...at(px, py, r).filter(low));
      if (c.hinges[s.side].clear && own.d > WALL + flat && near(roads, x, y, low).d > WALL + R + NEAR) { out.push(post); continue; }
      out.push(Object.assign(post, { broken: true, foot: Math.max(start - 0.05, below(x, y, R) + ROOM) }));
      // and its neighbours on the same six-sided grid, under the floor of the start's own road
      for (const [i, j, deep] of [[1, 0.5, 0.022], [0, 1, 0.03], [1, 1.5, 0.034], [2, 1, 0.02]]) {
        const a = i * 1.5 * R, b = j * Math.sqrt(3) * R * side, px = x + Math.cos(own.dir) * a - Math.sin(own.dir) * b, py = y + Math.sin(own.dir) * a + Math.cos(own.dir) * b, over = [...Array(13).keys()].flatMap((n) => { const e = own.dir + (n * Math.PI) / 6, q = n === 12 ? 0 : n % 2 ? flat : R; return [l.main, l.side].filter(Boolean).map((P) => near([P], px + q * Math.cos(e), py + q * Math.sin(e), (z) => !low(z))).filter((o) => o.d < WALL).map((o) => o.z); });
        const top = Math.min(...over) - C.FLOOR_T - 0.001, foot = Math.max(top - deep, below(px, py, R) + ROOM);
        if (over.length && top - foot > 0.008) out.push({ x: px, y: py, yaw: own.dir, r: R, top, foot, v: (i + 2 * s.side) % 4, broken: true, big: true, side: s.side });
      }
    }
    return out;
  }
  const postSolids = (c) => posts(c).filter((p) => p.big).map((p) => ({ kind: 'scenery', size: [1.5 * p.r, Math.sqrt(3) * p.r, p.top - p.foot], p: [p.x, p.y, (p.top + p.foot) / 2], q: turn(p.yaw) }));

  Object.assign(T, { HAND, SWING: { LEAN, BEND, TILT, FORWARD, PITCH, LEAST, MOST }, spots, pose, posts, postSolids });
})(typeof module !== 'undefined' ? module.exports : (globalThis.TUMBLE = globalThis.TUMBLE || {}));
