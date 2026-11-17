// Fewer draw calls (the Quest's main cost here): the meshes under `root` that share a material become one mesh each. Only for parts that never move on their own;
// `keep`: meshes and groups to leave as they are (a knob that turns, a screen whose texture changes, ...). Positions are baked into root's own frame.
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function mergeStatic(THREE, root, keep = []) {
  const kept = new Set(keep), m4 = new THREE.Matrix4(), inv = new THREE.Matrix4();
  root.updateMatrixWorld(true); inv.copy(root.matrixWorld).invert();
  const by = new Map(), drop = [];
  const walk = (o) => {
    for (const c of o.children) {
      if (kept.has(c)) continue;
      if (c.isMesh && !c.isInstancedMesh && !c.isSkinnedMesh && !Array.isArray(c.material)) {
        let g = c.geometry.clone().applyMatrix4(m4.multiplyMatrices(inv, c.matrixWorld));
        if (g.index) g = g.toNonIndexed();
        for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
        if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
        if (!g.attributes.normal) g.computeVertexNormals();
        (by.get(c.material) || by.set(c.material, { geos: [], cast: c.castShadow, recv: c.receiveShadow }).get(c.material)).geos.push(g);
        drop.push(c);
      }
      walk(c);
    }
  };
  walk(root);
  let n = 0;
  for (const [mat, { geos, cast, recv }] of by) {
    const geo = mergeGeometries(geos, false);
    if (!geo) continue;                                                      // (could not merge: keep those meshes)
    const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = recv; root.add(m); n++;
    for (const d of drop) if (d.material === mat && d.parent) d.parent.remove(d);
  }
  return { before: drop.length, after: n };
}
