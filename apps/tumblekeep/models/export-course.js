// Writes courses.json next to this file: every map's course (course.js) on the 1.4 x 0.7 m table, centred on the origin with its top at z 0,
// for build.py to model in Blender. Run it after any change to maps.js or course.js, then rebuild the models:
//   node apps/tumblekeep/models/export-course.js
const fs = require('node:fs');
const path = require('node:path');
const T = require('../course.js');

const TABLE = { cx: 0, cy: 0, hx: 0.7, hy: 0.35, ang: 0, z: 0 };
const num = (v) => Math.round(v * 1e6) / 1e6 + 0;
const nums = (a) => a.map(num);

// each path's pieces: is there a floor under it, a rail on its right (-1) and its left (+1), as course.js made them
function segments(c, k, P) {
  const near = (kind, x, y, z) => c.fixtures.some((f) => f.kind === kind && f.side === k && Math.hypot(f.p[0] - x, f.p[1] - y) < 0.004 && Math.abs(f.p[2] - z) < 0.02);
  return P.slice(1).map((b, i) => {
    const a = P[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L];
    const m = [0, 1, 2].map((j) => (a[j] + b[j]) / 2), o = (T.C.LANE_W + T.C.RAIL_T) / 2;
    return [near('floor', m[0], m[1], m[2]), near('rail', m[0] - n[0] * o, m[1] - n[1] * o, m[2]), near('rail', m[0] + n[0] * o, m[1] + n[1] * o, m[2])];
  });
}
function exportMap(id) {
  const c = T.fitCourse(TABLE, id);
  return {
    lanes: c.lanes.map((l, k) => ({ pad: nums(T.padAt(c, k, 0)), paths: [l.main, l.side].filter(Boolean).map((P) => ({ pts: P.map(nums), segs: segments(c, k, P) })) })),
    fixtures: c.fixtures.map((f) => ({ kind: f.kind, side: f.side ?? null, size: nums(f.size), p: nums(f.p), q: nums(f.q) })),
  };
}
const exportAll = () => ({ C: T.C, maps: Object.fromEntries(T.MAPS.map((m) => [m.id, exportMap(m.id)])) });

if (require.main === module) {
  const all = exportAll(), file = path.join(__dirname, 'courses.json');
  fs.writeFileSync(file, JSON.stringify(all) + '\n');
  for (const [id, m] of Object.entries(all.maps)) {
    const n = {}; for (const f of m.fixtures) n[f.kind] = (n[f.kind] || 0) + 1;
    const segs = m.lanes.flatMap((l) => l.paths.flatMap((p) => p.segs));
    // (every floor and rail box must have been found again from its path, or a model would miss it; where the fork's two routes run as one, both find it)
    const got = [segs.filter((s) => s[0]).length, segs.reduce((a, s) => a + s[1] + s[2], 0)];
    console.log(id, JSON.stringify(n), got[0] >= n.floor && got[1] >= n.rail ? 'ok' : `MISMATCH ${got}`, m.lanes[0].paths.map((p) => p.pts.length).join('+'), 'points');
  }
}
module.exports = { exportAll };
