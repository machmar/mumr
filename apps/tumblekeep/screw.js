// The turning stone screws of a map with `screw` (maps.js; the double spiral): one inside the mountain behind each start. A boulder is made beside its foot by a giant's hidden hand (giant-hand-spiral.js); then the screw turns under it, a
// slender column keeps it from turning along, and so it rides up; at the top it rolls off past the big hand onto its pad. All of it takes exactly the time a boulder takes to be made on any map.
// Worked out from the course and from how far that boulder is (rules.js built()), so the host and every page have the same (Rule 1). It only shows a boulder on its way: no physics.
//   screwOf(course, k) -> null | { x, y (its axis), z0, z1 (its foot; its top: the start's floor), r, core, pitch (whole turns from foot to top), at (which way from the axis the boulder rides), rods: [[x, y]], rod (their radius), yaw (the start's way) }
//   screwRide(course, k, f, r) -> where side k's boulder (radius r) is when its making is f done (0 to 1): { p, q, size (a share of r while it is made), up: is it made and on its way }
//   screwHand(course, k) -> { x, y (the middle of the rock that the giant's hidden hand comes out of, beside the screw), yaw }
//   screwTurn(screw, z) -> how far the screw is turned (radians) when the boulder it carries lies on it at height z
//   handBack(f) -> how far the big hand bends out of the boulder's way (post.js: 1 pulled all the way back)
(function (T) {
  const node = typeof module !== 'undefined', K = node ? require('./course.js') : T, MP = node ? require('./maps.js') : T, Q = (node ? require('../../engine/client/index.js') : globalThis.MUMR).physics.quat;
  // metres, from the start's end: back along the road and to the side away from the big hand's hinge. MADE, TOP: shares of the time
  const S = { BACK: 0.0355, SIDE: -0.0025, RIDE: [0.0125, 0.0155], R: 0.028, CORE: 0.005, PITCH: 0.045, FOOT: 0.012, ROD: 0.003, MADE: 0.5, TOP: 0.92, HOLE: [-0.01, -0.103] };

  function screwOf(c, k) {
    if (!c || !MP.mapById(c.map).screw) return null;
    const [a, b] = c.lanes[k].main, l = Math.hypot(b[0] - a[0], b[1] - a[1]), d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], s = -c.hinges[k].side, n = [-d[1] * s, d[0] * s];
    const x = a[0] - d[0] * S.BACK + n[0] * S.SIDE, y = a[1] - d[1] * S.BACK + n[1] * S.SIDE, z0 = c.table.z + S.FOOT, z1 = a[2], [f, g] = S.RIDE, m = Math.hypot(f, g), u = [(d[0] * f + n[0] * g) / m, (d[1] * f + n[1] * g) / m], far = 0.015 + S.ROD;
    const rods = [-1].map((e) => [x + u[0] * (m + far * 0.5) - u[1] * e * far * 0.866, y + u[1] * (m + far * 0.5) + u[0] * e * far * 0.866]);
    return { x, y, z0, z1, r: S.R, core: S.CORE, pitch: (z1 - z0) / Math.max(1, Math.round((z1 - z0) / S.PITCH)), at: Math.atan2(u[1], u[0]), ride: [x + u[0] * m, y + u[1] * m], rods, rod: S.ROD, yaw: Math.atan2(d[1], d[0]) };
  }
  function screwRide(c, k, f, r) {
    const w = screwOf(c, k), up = f > S.MADE, on = Math.max(0, Math.min(1, (f - S.MADE) / (S.TOP - S.MADE))), z = w.z0 + (w.z1 - w.z0) * on, pad = K.padAt(c, k, r), from = [...w.ride, z + r], t = Math.max(0, Math.min(1, (f - S.TOP) / (1 - S.TOP)));
    const g = t * t * (3 - 2 * t), v = pad.map((p, j) => p - from[j]), L = Math.hypot(v[0], v[1]) || 1;
    return { p: from.map((p, j) => p + v[j] * g), q: Q.fromAxisAngle([-v[1] / L, v[0] / L, 0], (L * g) / r), size: up ? 1 : 0.3 + (0.7 * f) / S.MADE, up };
  }
  // (how far round the screw it lies, degrees: found by search, clear of the roads, of the big hand's post and of the giant that sleeps beside it)
  const ROUND = [[0.6, 52], [0.7, 30]], TURNED = [[0.417, -90], [0.5, -105], [0.714, -124], [1, -136]], along = (R, v) => { let i = 0; while (i < R.length - 2 && v > R[i + 1][0]) i++; const f = Math.max(0, Math.min(1, (v - R[i][0]) / (R[i + 1][0] - R[i][0]))); return R[i][1] + (R[i + 1][1] - R[i][1]) * f; };
  function screwHand(c, k) { const w = screwOf(c, k), turned = Math.sin(w.at - w.yaw) < 0, a = w.yaw + ((turned ? along(TURNED, c.table.hy / c.table.hx) : along(ROUND, c.table.hx)) * Math.PI) / 180; return { x: w.x + Math.cos(a) * S.HOLE[0] - Math.sin(a) * S.HOLE[1], y: w.y + Math.sin(a) * S.HOLE[0] + Math.cos(a) * S.HOLE[1], yaw: a }; }
  const screwTurn = (w, z) => -2 * Math.PI * Math.max(0, Math.min(1, (z - w.z0) / (w.z1 - w.z0))) * ((w.z1 - w.z0) / w.pitch);
  const handBack = (f) => (f >= 1 ? 0 : Math.max(0, Math.min(1, (f - 0.86) / 0.05)));

  Object.assign(T, { SCREW: S, screwOf, screwHand, screwRide, screwTurn, handBack });
})(typeof module !== 'undefined' ? module.exports : (globalThis.TUMBLE = globalThis.TUMBLE || {}));
