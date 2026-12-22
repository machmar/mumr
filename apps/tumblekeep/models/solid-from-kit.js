// Writes solid.js next to this file: the giant (and the pine and the standing stone) of kit.glb as plain boxes, for the physics. Run it after
// every export of the kit:   node apps/tumblekeep/models/solid-from-kit.js
//   The giant: how high it is in every CELL of its outline from above, then cells of about the same height joined into bigger boxes. Everything
//   under a height counts as solid (the ear's hollow too: the boulder never goes there, the match is won at its mouth).
const fs = require('node:fs');
const path = require('node:path');
const CELL = 0.02, STEP = 0.016;

const b = fs.readFileSync(path.join(__dirname, 'kit.glb')), jl = b.readUInt32LE(12), J = JSON.parse(b.subarray(20, 20 + jl).toString()), bin = b.subarray(28 + jl);
const typed = (i, A) => { const a = J.accessors[i], v = J.bufferViews[a.bufferView], n = a.count * { SCALAR: 1, VEC2: 2, VEC3: 3 }[a.type], at = (v.byteOffset || 0) + (a.byteOffset || 0); return new A(bin.buffer.slice(bin.byteOffset + at, bin.byteOffset + at + n * A.BYTES_PER_ELEMENT)); };
// a part's triangles, z up: glTF's (x, y, z) is (x, -z, y) here
function triangles(name) {
  const p = J.meshes[J.nodes.find((n) => n.name === name).mesh].primitives[0], P = typed(p.attributes.POSITION, Float32Array), I = typed(p.indices, J.accessors[p.indices].componentType === 5125 ? Uint32Array : Uint16Array), out = [];
  const v = (i) => [P[3 * i], -P[3 * i + 2], P[3 * i + 1]];
  for (let k = 0; k < I.length; k += 3) out.push([v(I[k]), v(I[k + 1]), v(I[k + 2])]);
  return out;
}
// the highest point over the middle of every cell
function heights(tris) {
  const H = new Map();
  for (const [a, q, c] of tris) {
    const lo = [0, 1].map((j) => Math.floor(Math.min(a[j], q[j], c[j]) / CELL)), hi = [0, 1].map((j) => Math.floor(Math.max(a[j], q[j], c[j]) / CELL)), D = (q[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (q[1] - a[1]);
    if (Math.abs(D) < 1e-12) continue;
    for (let i = lo[0]; i <= hi[0]; i++) for (let j = lo[1]; j <= hi[1]; j++) {
      const x = (i + 0.5) * CELL, y = (j + 0.5) * CELL, u = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / D, w = ((q[0] - a[0]) * (y - a[1]) - (x - a[0]) * (q[1] - a[1])) / D;
      if (u < -1e-6 || w < -1e-6 || u + w > 1 + 1e-6) continue;
      const z = a[2] + u * (q[2] - a[2]) + w * (c[2] - a[2]), k = `${i},${j}`; if (z > (H.get(k) || 0)) H.set(k, z);
    }
  }
  return H;
}
// [x, y, half length, half width, height]: the biggest rectangles of cells whose heights are within STEP
function boxes(H) {
  const S = new Map([...H].filter(([, z]) => z > 0.006).map(([k, z]) => [k, Math.max(1, Math.round(z / STEP))])), out = [];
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
const one = (name, f) => { const v = triangles(name).flat(), m = (j, g) => g(...v.map((p) => p[j])); return [f * (m(0, Math.max) - m(0, Math.min)) / 2, f * (m(1, Math.max) - m(1, Math.min)) / 2, m(2, Math.max)]; };

const giant = boxes(heights(triangles('giant'))), num = (a) => a.map((v) => Math.round(v * 1e4) / 1e4);
const SOLID = { giant: giant.map(num), pine: num(one('pine', 0.5)), stone: num(one('stone', 0.8)) };
fs.writeFileSync(path.join(__dirname, 'solid.js'), '// Written by solid-from-kit.js: do not edit. The kit\'s big pieces as plain boxes, for the physics: the giant [x, y, half length, half width, height]\n// in its own frame, a pine and a standing stone [half length, half width, height] at full size.\n(function (T) {\n  T.SOLID = '
  + JSON.stringify(SOLID) + ';\n})(typeof module !== \'undefined\' ? module.exports : (globalThis.TUMBLE = globalThis.TUMBLE || {}));\n');
console.log(`giant: ${giant.length} boxes, highest ${Math.max(...giant.map((q) => q[4]))} m; pine ${SOLID.pine}; stone ${SOLID.stone}`);
