// Reads the parts of a .glb that build.py made (kit.glb, s.glb ...), for the scripts next to this file and the tests; the pages use THREE's own loader.
//   glb(file) -> { bytes, names, extras(name): that part's own notes, part(name) -> { p, n, t, i, by }: points and normals (metres, z up), places in the texture, triangles; by (only of one with bones): the bones each point hangs on, [[name, share], ..] }
const fs = require('node:fs');
module.exports = (file) => {
  const b = fs.readFileSync(file), jl = b.readUInt32LE(12), J = JSON.parse(b.subarray(20, 20 + jl).toString()), bin = b.subarray(28 + jl);
  const typed = (i, A) => { const a = J.accessors[i], v = J.bufferViews[a.bufferView], n = a.count * { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type], at = (v.byteOffset || 0) + (a.byteOffset || 0); return new A(bin.buffer.slice(bin.byteOffset + at, bin.byteOffset + at + n * A.BYTES_PER_ELEMENT)); };
  const up = (P) => { const o = []; for (let k = 0; k < P.length; k += 3) o.push(P[k], -P[k + 2], P[k + 1]); return o; };      // (glTF's (x, y, z) is (x, -z, y) here)
  const nodes = J.nodes.filter((n) => n.mesh !== undefined);
  return { bytes: b.length, names: nodes.map((n) => n.name), extras: (name) => nodes.find((n) => n.name === name).extras, part(name) {
    const { attributes: a, indices } = J.meshes[nodes.find((n) => n.name === name).mesh].primitives[0], f = (k) => (a[k] === undefined ? [] : typed(a[k], Float32Array));
    const w = f('WEIGHTS_0'), bone = a.JOINTS_0 === undefined ? [] : typed(a.JOINTS_0, J.accessors[a.JOINTS_0].componentType === 5121 ? Uint8Array : Uint16Array), by = w.length ? { by: Array.from({ length: w.length / 4 }, (_, k) => [0, 1, 2, 3].map((j) => [J.nodes[J.skins[0].joints[bone[4 * k + j]]].name, w[4 * k + j]])) } : {};
    return { ...by, p: up(f('POSITION')), n: up(f('NORMAL')), t: [...f('TEXCOORD_0')], i: [...typed(indices, J.accessors[indices].componentType === 5125 ? Uint32Array : Uint16Array)] };
  } };
};
