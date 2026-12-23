// Writes solid.js next to this file: every map's giants (<map>.glb), and the kit's pine and standing stone, as plain boxes, for the physics. Run it
// after every export of the kit or of a map's giants:   node apps/tumblekeep/models/solid-from-kit.js
//   A giant: how high it is in every CELL of its outline from above, then cells of about the same height joined into bigger boxes. Everything
//   under a height counts as solid (the ear's hollow too: the boulder never goes there, the match is won at its mouth).
const fs = require('node:fs');
const path = require('node:path');
const glb = require('./glb.js'), { GIANTS } = require('./giants.js');
const STEP = 0.016; let CELL = 0.02;                                       // (a map whose giants are shaped finer, build.py `fine`, has finer boxes for them too: the way to its ear is short)

const triangles = (file, name) => { const { p, i } = file.part(name), v = (k) => p.slice(3 * k, 3 * k + 3), out = []; for (let k = 0; k < i.length; k += 3) out.push([v(i[k]), v(i[k + 1]), v(i[k + 2])]); return out; };
// the highest point over the middle of every cell
function heights(tris, low) {
  const H = new Map();
  for (const [a, q, c] of tris) {
    const lo = [0, 1].map((j) => Math.floor(Math.min(a[j], q[j], c[j]) / CELL)), hi = [0, 1].map((j) => Math.floor(Math.max(a[j], q[j], c[j]) / CELL)), D = (q[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (q[1] - a[1]);
    if (Math.abs(D) < 1e-12) continue;
    for (let i = lo[0]; i <= hi[0]; i++) for (let j = lo[1]; j <= hi[1]; j++) {
      const x = (i + 0.5) * CELL, y = (j + 0.5) * CELL, u = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / D, w = ((q[0] - a[0]) * (y - a[1]) - (x - a[0]) * (q[1] - a[1])) / D;
      if (u < -1e-6 || w < -1e-6 || u + w > 1 + 1e-6) continue;
      const z = a[2] + u * (q[2] - a[2]) + w * (c[2] - a[2]), k = `${i},${j}`; if (z > (H.get(k) ?? low)) H.set(k, z);
    }
  }
  return H;
}
// [x, y, half length, half width, height]: the biggest rectangles of cells whose heights are within STEP
// hangs: a part that stands as deep as its place asks (its origin is at its top): its heights may be less than 0
function boxes(H, hangs) {
  const S = new Map([...H].filter(([, z]) => hangs || z > 0.006).map(([k, z]) => [k, hangs ? Math.round(z / STEP) : Math.max(1, Math.round(z / STEP))])), out = [];
  while (S.size) {
    let best = null;
    for (const [k, s] of S) {
      const [i, j] = k.split(',').map(Number); let w = 1e9;
      for (let h = 0; ; h++) { let n = 0; while (n < w && S.get(`${i + n},${j + h}`) === s) n++; if (!n) break; w = n; if (!best || w * (h + 1) > best.w * best.h) best = { i, j, w, h: h + 1, s }; }
    }
    for (let x = 0; x < best.w; x++) for (let y = 0; y < best.h; y++) S.delete(`${best.i + x},${best.j + y}`);
    out.push([(best.i + best.w / 2) * CELL, (best.j + best.h / 2) * CELL, (best.w * CELL) / 2, (best.h * CELL) / 2, best.s * STEP]);
  }
  return out;
}
// a pine and a stone: one box, half as wide as the whole (a pine is a cone)
const kit = glb(path.join(__dirname, 'kit.glb')), num = (a) => a.map((v) => Math.round(v * 1e4) / 1e4);
const one = (name, f) => { const v = triangles(kit, name).flat(), m = (j, g) => g(...v.map((p) => p[j])); return [f * (m(0, Math.max) - m(0, Math.min)) / 2, f * (m(1, Math.max) - m(1, Math.min)) / 2, m(2, Math.max)]; };

const SOLID = { pine: num(one('pine', 0.5)), stone: num(one('stone', 0.8)) };
for (const [map, g] of Object.entries(GIANTS)) {
  const file = glb(path.join(__dirname, `${map}.glb`)); SOLID[map] = {};
  for (const name of Object.keys(g.parts)) { CELL = name === 'giant' ? Math.round((g.parts.giant.cell / 0.006) * 20) / 1000 : 0.02; const t = triangles(file, name), hangs = t.flat().some((p) => p[2] < -0.1), b = boxes(heights(t, hangs ? -9 : 0), hangs); SOLID[map][name] = b.map(num); console.log(`${map} ${name}: ${b.length} boxes, highest ${Math.max(...b.map((q) => q[4])).toFixed(3)} m`); }
}
fs.writeFileSync(path.join(__dirname, 'solid.js'), '// Written by solid-from-kit.js: do not edit. The big pieces as plain boxes, for the physics: every map\'s giants, a part at a time\n// [x, y, half length, half width, height] in its own frame, a pine and a standing stone [half length, half width, height] at full size.\n(function (T) {\n  T.SOLID = {\n'
  + Object.entries(SOLID).map(([k, v]) => `    ${k}: ${JSON.stringify(v)},\n`).join('') + '  };\n})(typeof module !== \'undefined\' ? module.exports : (globalThis.TUMBLE = globalThis.TUMBLE || {}));\n');
