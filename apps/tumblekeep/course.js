// The course fitted to a table: two lanes side by side, each a ramp running downhill from one side's start to the other side's gate, with
// rails, the gates, and where each side's stick and tray stand. Worked out from the table (shared data, common frame), so the host's physics
// and every page get the same course (Rule 1). No THREE, no DOM.
//   The course frame: u along the table's long side (side 0's end at u < 0), v across, z up from the table top.
//   fitCourse(table) -> null (too small) | { table, len, lanes, fixtures, gates, sticks, trays }
//   toCommon(course, [u, v, z]), fromCommon(course, [x, y, z]), along(course, k, p) (0 at lane k's start, 1 at its gate)
(function (T) {
  const M = typeof module !== 'undefined' ? require('../../engine/client/index.js') : globalThis.MUMR;
  const Q = M.physics.quat;
  const C = { LEN_MIN: 0.8, LEN_MAX: 1.6, END: 0.1, LANE_W: 0.2, RAIL_T: 0.015, RAIL_H: 0.03, RISE: 0.15, FLOOR_T: 0.01, GATE_T: 0.02, GATE_H: 0.06,
    PAD: [0, 0.12], BUILD: [0.15, 0.85], APRON: [0.85, 1] };
  const MIN_TABLE = { l: C.LEN_MIN + 2 * C.END, w: 2 * C.LANE_W + 3 * C.RAIL_T + 0.04 };
  const mul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];

  function toCommon(c, p) { const t = c.table, co = Math.cos(t.ang), s = Math.sin(t.ang); return [t.cx + p[0] * co - p[1] * s, t.cy + p[0] * s + p[1] * co, t.z + p[2]]; }
  function fromCommon(c, p) { const t = c.table, co = Math.cos(t.ang), s = Math.sin(t.ang), dx = p[0] - t.cx, dy = p[1] - t.cy; return [dx * co + dy * s, -dx * s + dy * co, p[2] - t.z]; }
  function along(c, k, p) { const l = c.lanes[k], u = fromCommon(c, p)[0]; return (u - l.from[0]) / (l.to[0] - l.from[0]); }
  // the lane's surface height at course-frame u
  function surface(c, k, u) { const l = c.lanes[k], f = (u - l.from[0]) / (l.to[0] - l.from[0]); return l.from[2] + (l.to[2] - l.from[2]) * f; }

  // where side k's boulder (radius r) waits on its start pad, common frame (the host puts it there, the pages draw it building up there)
  function padAt(c, k, r) { const l = c.lanes[k], u = l.from[0] + (l.to[0] - l.from[0]) * 0.06; return toCommon(c, [u, l.v, surface(c, k, u) + r + 0.002]); }
  function fitCourse(table) {
    if (!table || ![table.cx, table.cy, table.hx, table.hy, table.ang, table.z].every(Number.isFinite)) return null;
    if (2 * table.hx < MIN_TABLE.l - 1e-9 || 2 * table.hy < MIN_TABLE.w - 1e-9) return null;
    const len = Math.max(C.LEN_MIN, Math.min(C.LEN_MAX, 2 * table.hx - 2 * C.END)), h = len / 2;
    const c = { table: Object.assign({}, table), len };
    const off = (C.LANE_W + C.RAIL_T) / 2;
    c.lanes = [{ side: 0, v: -off, from: [-h, -off, C.RISE], to: [h, -off, 0] }, { side: 1, v: off, from: [h, off, C.RISE], to: [-h, off, 0] }];
    const yaw = Q.fromAxisAngle([0, 0, 1], table.ang), a = Math.atan2(C.RISE, len), L = Math.hypot(len, C.RISE);
    const fix = (size, p, qLocal) => ({ size, p: toCommon(c, p), q: Q.normalize(mul(yaw, qLocal)) });
    c.fixtures = [];
    for (const k of [0, 1]) {
      const v = c.lanes[k].v, q = Q.fromAxisAngle([0, 1, 0], k ? -a : a), n = Q.rotate(q, [0, 0, 1]), mid = [0, v, C.RISE / 2];
      c.fixtures.push(fix([L, C.LANE_W, C.FLOOR_T], mid.map((x, i) => x - n[i] * C.FLOOR_T / 2), q));                           // the floor
      const ov = v + (k ? 1 : -1) * (C.LANE_W + C.RAIL_T) / 2;                                                                 // the outer rail
      c.fixtures.push(fix([L, C.RAIL_T, C.RAIL_H + C.FLOOR_T], [0, ov, C.RISE / 2].map((x, i) => x + n[i] * (C.RAIL_H - C.FLOOR_T) / 2), q));
    }
    c.fixtures.push(fix([len, C.RAIL_T, C.RISE + C.RAIL_H], [0, 0, (C.RISE + C.RAIL_H) / 2], [0, 0, 0, 1]));                    // the rail between them
    // the gates: at the bottom of the lane coming at each side (side 0's at u = -h, the bottom of lane 1)
    c.gates = [[-h - C.GATE_T / 2, off, C.GATE_H / 2], [h + C.GATE_T / 2, -off, C.GATE_H / 2]];
    for (const g of c.gates) c.fixtures.push(fix([C.GATE_T, C.LANE_W, C.GATE_H], g, [0, 0, 0, 1]));
    c.gates = c.gates.map((g) => toCommon(c, g));
    // each side's stick beside its own lane's start, its tray beside the stick (behind its gate)
    c.sticks = [toCommon(c, [-h - C.END / 2, -off, 0]), toCommon(c, [h + C.END / 2, off, 0])];
    c.trays = [toCommon(c, [-h - C.END / 2, off, 0]), toCommon(c, [h + C.END / 2, -off, 0])];
    return c;
  }

  Object.assign(T, { C, MIN_TABLE, padAt, fitCourse, toCommon, fromCommon, along, surface, mul });
})(typeof module !== 'undefined' ? module.exports : (globalThis.TUMBLE = globalThis.TUMBLE || {}));
