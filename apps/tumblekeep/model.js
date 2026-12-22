// Draws a map's land (land.js) with THREE: loads the kit once (models/kit.glb, made in Blender by models/build.py), and joins the strips, the
// columns, the ground and every piece that stands still into one mesh, the two giants into one instanced mesh, what shines into one mesh a
// side, and the gates' doors and eyes apart. So a whole map is eight draw calls, and the two sticks, which move, four more.
// shortcut: the eyelids are joined to the giants, nothing moves them yet; give them a mesh of their own (the kit has them apart) with the giant's ending.
//   const kit = await loadKit(THREE);  kit.land(landscape(...)) -> Group (dispose() it; open(side, f): that gate's doors, 0 shut to 1 swung open);  kit.stick(side) -> Group, its foot at its origin
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const GLOW = window.APP.SIDES.map((s) => s.glow);

export async function loadKit(THREE) {
  const { scene } = await new GLTFLoader().loadAsync(new URL('models/kit.glb', import.meta.url).href), part = {};
  scene.updateMatrixWorld(true);
  scene.traverse((o) => { if (o.isMesh) part[o.name] = o; });
  const stone = part.gate.material.clone(); stone.vertexColors = true; stone.map.anisotropy = 4;
  const skin = part.giant.material, glow = GLOW.map((c) => { const m = part.eye.material.clone(); m.color.set(c); m.vertexColors = true; return m; });

  const list = () => ({ p: [], n: [], t: [], c: [], i: [] });
  const UP = new THREE.Vector3(0, 1, 0), at = (x, y, z, yaw, s) => new THREE.Matrix4().compose(new THREE.Vector3(x, z, -y), new THREE.Quaternion().setFromAxisAngle(UP, yaw), new THREE.Vector3(s, s, s));
  // the land's own points: (x, y, z) up is z becomes THREE (x, z, -y)
  function own(o, L) { for (let k = 0; k < L.p.length; k += 3) o.p.push(L.p[k], L.p[k + 2], -L.p[k + 1]); for (let k = 0; k < (L.n || []).length; k += 3) o.n.push(L.n[k], L.n[k + 2], -L.n[k + 1]); for (const k of ['t', 'c', 'i']) for (const v of L[k] || []) o[k].push(v); return o; }
  const v = new THREE.Vector3();
  function add(o, mesh, m) {
    const a = mesh.geometry.attributes, k = o.p.length / 3, full = m.clone().multiply(mesh.matrixWorld);
    for (let j = 0; j < a.position.count; j++) {
      v.fromBufferAttribute(a.position, j).applyMatrix4(full); o.p.push(v.x, v.y, v.z);
      v.fromBufferAttribute(a.normal, j).transformDirection(full); o.n.push(v.x, v.y, v.z);
      if (a.uv) o.t.push(a.uv.getX(j), a.uv.getY(j));
      if (a.color) o.c.push(a.color.getX(j), a.color.getY(j), a.color.getZ(j)); else o.c.push(1, 1, 1);
    }
    for (const j of mesh.geometry.index.array) o.i.push(j + k);
  }
  function geometry(o, shines) {
    const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute('position', f(o.p, 3)); g.setAttribute('color', f(o.c, 3)); g.setIndex(o.i);
    if (!shines) { g.setAttribute('normal', f(o.n, 3)); g.setAttribute('uv', f(o.t, 2)); }
    g.computeBoundingSphere(); return g;
  }
  const skins = list(); for (const n of ['giant', 'eyelids']) add(skins, part[n], new THREE.Matrix4());
  const giant = geometry(skins); giant.deleteAttribute('color');
  const sticks = [0, 1].map((k) => { const tip = list(), foot = list(), m = new THREE.Matrix4(); add(foot, part.stick, m); add(tip, part.stick_tip, m); return [new THREE.Mesh(geometry(foot), stone), new THREE.Mesh(geometry(tip, true), glow[k])]; });

  function land(L) {
    const g = new THREE.Group(), still = own(list(), L.stone), shine = L.glow.map((x) => own(list(), x));
    const doors = { door_left: [], door_right: [] }, eyes = [];
    for (const q of L.place) if (q.gate !== undefined) { if (q.part === 'eye') eyes[q.gate] = q; else doors[q.part][q.gate] = q; } else add(q.glow === undefined ? still : shine[q.glow], part[q.part], at(q.x, q.y, q.z, q.yaw, q.s));
    const both = new THREE.InstancedMesh(giant, skin, 2); L.giants.forEach((q, k) => both.setMatrixAt(k, at(q.x, q.y, 0, q.yaw, 1))); both.computeBoundingSphere();
    const one = (part, shines) => { const o = list(); add(o, part, new THREE.Matrix4()); return geometry(o, shines); };
    const leaves = Object.keys(doors).map((n) => new THREE.InstancedMesh(one(part[n]), stone, 2)), lit = eyes.map((q, k) => { const m = new THREE.Mesh(one(part.eye, true), glow[k]); m.applyMatrix4(at(q.x, q.y, q.z, q.yaw, 1)); return m; });
    // the doors swing open, away from whoever broke them, against the walls of the track behind
    g.open = (k, f) => { leaves.forEach((m, i) => { const q = Object.values(doors)[i][k]; m.setMatrixAt(k, at(q.x, q.y, q.z, q.yaw + (i ? -1 : 1) * 1.27 * f, 1)); m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); }); lit[k].visible = f === 0; };
    for (const k of [0, 1]) g.open(k, 0);
    g.add(new THREE.Mesh(geometry(still), stone), both, ...shine.map((x, k) => new THREE.Mesh(geometry(x, true), glow[k])), ...leaves, ...lit);
    g.userData.triangles = g.children.reduce((a, m) => a + (m.geometry.index.count / 3) * (m.isInstancedMesh ? 2 : 1), 0);
    g.dispose = () => { for (const m of g.children) { if (m.isInstancedMesh) m.dispose(); if (m !== both) m.geometry.dispose(); } };
    return g;
  }
  return { land, stick: (k) => { const g = new THREE.Group(); g.add(...sticks[k]); return g; } };
}
