// Writes a whole map's land (../land.js), as the pages build it, for build.py's assemble() to show in Blender:
//   node apps/tumblekeep/models/assemble.js <file> [map] [length in m] [width in m] [course height] [how far the hands are bent, post.js: 0 at rest]
// A map that has no giants yet: only its lanes and the hands with their posts.
const fs = require('node:fs');
const path = require('node:path');
const T = require('../land.js');
const K = require('../course.js');
const P = require('../post.js');
const [file, map = 's', l = '1.4', w = '0.7', h = '1', x = '0'] = process.argv.slice(2);
const course = K.fitCourse({ cx: 0, cy: 0, ang: 0, z: 0, hx: l / 2, hy: w / 2 }, map, +h);
function plain() { const list = () => ({ p: [], n: [], t: [], c: [], i: [] }), L = { stone: list(), glow: [list(), list()], place: [], giants: [] }; T.laneStrips(course, L.stone, L.glow); T.postStone(course, L.stone); return L; }
const L = course && (T.landscape({ hx: l / 2, hy: w / 2 }, map, +h) || plain());
if (!file || !L) throw new Error('usage: assemble.js <file> [map] [length] [width] [course height] (a map on a table it fits on)');
const limbs = L.giants.length ? T.limbs(L, require('./glb.js')(path.join(__dirname, `${map}.glb`)).part) : { i: [] };
const hands = P.spots(course).flatMap((s) => { const at = P.pose(s, +x); return [['hinge', at.hinge], ['hand', at.hand], ['index', at.index], ['tip', at.index]].map(([part, { p, q }]) => ({ part, p, q, s: s.size, hand: s.hand, side: s.side })); });
// (the stone screws at rest, turned to where they stand; the page draws them as pieces of their own)
(L.screws || []).forEach((w, k) => { const m = T.screwShape(w), co = Math.cos(w.yaw), si = Math.sin(w.yaw), turn = (v, z, x, y) => v.map((_, i) => (i % 3 === 0 ? co * v[i] - si * v[i + 1] + x : i % 3 === 1 ? si * v[i - 1] + co * v[i] + y : v[i] + z));
  for (const [q, o] of [[m.stone, L.stone], [m.rim, L.glow[k]]]) { const n = o.p.length / 3; o.p.push(...turn(q.p, w.z0, w.x, w.y)); o.n.push(...turn(q.n, 0, 0, 0)); o.t.push(...q.t); o.c.push(...q.c); o.i.push(...q.i.map((i) => i + n)); } });
fs.writeFileSync(file, JSON.stringify({ map, stone: L.stone, glow: L.glow, place: L.place, giants: L.giants.filter((q) => q.part === 'giant'), limbs, hands }));
