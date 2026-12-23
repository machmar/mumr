// Draws a map's land (land.js) with THREE: loads the kit once (models/kit.glb, made in Blender by models/build.py) and the giants of the map in use
// (models/<map>.glb), and joins the strips, the columns, the ground and every piece that stands still into one mesh, the two giants into one
// instanced mesh (into a plain one on a map whose halves are mirrored), their arms where a map has them into one more, what shines into one mesh a side, and the gates' doors and eyes apart. So a whole
// map is eight or nine draw calls, and the two sticks, which move, four more.
// When a giant falls (wake.js draws that), it, its pines and its life are left out here: they lie at the ends of their lists, so that takes no draw call.
//   const kit = await loadKit(THREE);  kit.giants(map, ready) -> are this map's giants here? If not they are fetched now, and ready() is called when they are
//   kit.stone(points): a mesh of the kit's stone from a list as land.js makes them (the hands' posts on a map without giants)
//   kit.land(landscape(...)) -> Group (its map's giants must be here; dispose() it; open(side, f): that gate's doors, 0 shut to 1 swung open; turn(side, f): its stone screw, mill(f): its millstone, bridge(side, n, lies): its crumbling bridge after n boulders, lies: where each of its three stones is ({ p, q }, null: in the road), on a map that has them;
//     for a giant's ending: whole(side, yes): is that giant there; dark(side, from, reach): its side's lines are out up to `reach` m from there; ruin(pines, still): the pines that fall and the bare ground, with their bones; parts, skin, stone, reach);  kit.stick(side) -> Group, its foot at its origin
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const GLOW = window.APP.SIDES.map((s) => s.glow);

export async function loadKit(THREE) {
  const parts = async (file) => { const { scene } = await new GLTFLoader().loadAsync(new URL(`models/${file}.glb`, import.meta.url).href), out = {}; scene.updateMatrixWorld(true); scene.traverse((o) => { if (o.isMesh) out[o.name] = o; }); return out; };
  const part = await parts('kit');
  const stone = part.gate.material.clone(); stone.vertexColors = true; stone.map.anisotropy = 4;
  const glow = GLOW.map((c) => { const m = part.eye.material.clone(); m.color.set(c); m.vertexColors = true; return m; });

  const list = () => ({ p: [], n: [], t: [], c: [], i: [] });
  const UP = new THREE.Vector3(0, 1, 0), at = (x, y, z, yaw, s, flip) => new THREE.Matrix4().compose(new THREE.Vector3(x, z, -y), new THREE.Quaternion().setFromAxisAngle(UP, yaw), new THREE.Vector3(flip ? -s : s, s, s));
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
    const I = mesh.geometry.index.array, turn = full.determinant() < 0; for (let j = 0; j < I.length; j += 3) o.i.push(I[j] + k, I[j + (turn ? 2 : 1)] + k, I[j + (turn ? 1 : 2)] + k);      // (in a mirror a triangle's corners go round the other way)
  }
  function geometry(o, shines) {
    const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute('position', f(o.p, 3)); g.setAttribute('color', f(o.c, 3)); g.setIndex(o.i);
    if (!shines) { g.setAttribute('normal', f(o.n, 3)); g.setAttribute('uv', f(o.t, 2)); }
    g.computeBoundingSphere(); return g;
  }
  // each map's giants once they are here: { part, skin, giant (its geometry), flat(name): a piece as land.js wants it, z up }. Only the map in use keeps its pictures on the graphics card
  const maps = new Map(); let shown = null;
  function giants(map, ready) {
    if (map !== shown) { const old = maps.get(shown); if (old && old.skin) for (const t of [old.skin.map, old.skin.normalMap]) t.dispose(); shown = map; }
    if (!maps.has(map)) {
      maps.set(map, {});
      parts(map).then((p) => {
        const skins = list(); for (const n of ['giant', 'eyelids']) add(skins, p[n], new THREE.Matrix4());
        const giant = geometry(skins); giant.deleteAttribute('color');
        const flat = (n) => { const a = p[n].geometry.attributes, up = (b) => { const o = []; for (let j = 0; j < b.count; j++) o.push(b.getX(j), -b.getZ(j), b.getY(j)); return o; }; return { p: up(a.position), n: up(a.normal), t: [...a.uv.array], i: [...p[n].geometry.index.array] }; };
        Object.assign(maps.get(map), { part: p, skin: p.giant.material, giant, flat }); ready();
      }, (e) => console.error(`tumblekeep: the giants of ${map} did not load, plain boxes instead`, e));
    }
    return !!maps.get(map).skin;
  }
  const sticks = [0, 1].map((k) => { const tip = list(), foot = list(), m = new THREE.Matrix4(); add(foot, part.stick, m); add(tip, part.stick_tip, m); return [new THREE.Mesh(geometry(foot), stone), new THREE.Mesh(geometry(tip, true), glow[k])]; });

  function land(L) {
    const { part: mine, skin, giant, flat } = maps.get(L.map), all = Object.assign({}, part, mine);
    const g = new THREE.Group(), still = own(list(), L.stone), shine = L.glow.map((x) => own(list(), x));
    const doors = { door_left: [], door_right: [] }, eyes = [], apart = (o, some) => { const n = o.i.length; for (const q of some) add(o, all[q.part], at(q.x, q.y, q.z, q.yaw, q.s, q.flip)); return o.i.splice(n); }, stands = L.place.filter((q) => q.gate === undefined);
    for (const q of L.place) if (q.gate !== undefined) { if (q.part === 'eye') eyes[q.gate] = q; else doors[q.part][q.gate] = q; }
    // (what goes with a giant is kept at the ends: side 0's pines, all that stays, side 1's pines; the life last)
    for (const q of stands) if (q.on === undefined && q.part !== 'life') add(q.glow === undefined ? still : shine[q.glow], all[q.part], at(q.x, q.y, q.z, q.yaw, q.s, q.flip));
    const wood = [0, 1].map((k) => apart(still, stands.filter((q) => q.on === k))), life = [0, 1].map((k) => apart(shine[k], stands.filter((q) => q.part === 'life' && q.glow === k))); still.i = wood[0].concat(still.i, wood[1]); shine.forEach((o, k) => { o.i = o.i.concat(life[k]); });
    const lying = L.giants.filter((q) => q.part === 'giant'), where = (q) => at(q.x, q.y, 0, q.yaw, q.s, q.flip); let both;
    if (lying.some((q) => q.flip)) { const o = list(); for (const q of lying) add(o, { geometry: giant, matrixWorld: new THREE.Matrix4() }, where(q)); const j = geometry(o); j.deleteAttribute('color'); both = new THREE.Mesh(j, skin); }      // (instances cannot be mirrored)
    else { both = new THREE.InstancedMesh(giant, skin, 2); lying.forEach((q, k) => both.setMatrixAt(k, where(q))); both.computeBoundingSphere(); }
    const set = window.TUMBLE.limbs(Object.assign({}, L, { giants: L.giants.filter((q) => !q.turns) }), flat), limbs = [];
    if (set.i.length) { const o = geometry(own(list(), Object.assign(set, { c: [] }))); o.deleteAttribute('color'); limbs.push(new THREE.Mesh(o, skin)); }
    const one = (part, shines) => { const o = list(); add(o, part, new THREE.Matrix4()); return geometry(o, shines); };
    const leaves = Object.keys(doors).map((n) => new THREE.InstancedMesh(one(part[n]), stone, 2)), lit = eyes.map((q, k) => { const m = new THREE.Mesh(one(part.eye, true), glow[k]); m.applyMatrix4(at(q.x, q.y, q.z, q.yaw, 1)); return m; });
    // the doors swing open, away from whoever broke them, against the walls of the track behind
    g.open = (k, f) => { leaves.forEach((m, i) => { const q = Object.values(doors)[i][k]; m.setMatrixAt(k, at(q.x, q.y, q.z, q.yaw + (i ? -1 : 1) * 1.27 * f, 1)); m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); }); lit[k].visible = f === 0; };
    for (const k of [0, 1]) g.open(k, 0);
    // the stone screws (screw.js): both in one mesh, their shining rims in another; turn(side, how far)
    const W = L.screws || [], screws = [];
    if (W.length) {
      const s = window.TUMBLE.screwShape(W[0]), a = new THREE.InstancedMesh(geometry(own(list(), s.stone)), stone, 2), b = new THREE.InstancedMesh(geometry(own(list(), s.rim), true), new THREE.MeshBasicMaterial(), 2); screws.push(a, b); GLOW.forEach((c, k) => b.setColorAt(k, new THREE.Color(c)));
      g.turn = (k, f) => { for (const m of screws) { m.setMatrixAt(k, at(W[k].x, W[k].y, W[k].z0, W[k].yaw + f, 1)); m.instanceMatrix.needsUpdate = true; } };
      for (const k of [0, 1]) g.turn(k, 0); for (const m of screws) m.computeBoundingSphere();
    }
    // the millstone: the round in the plaza's floor, turned by mill(how far)
    const M_ = L.giants.find((q) => q.turns), mill = M_ && new THREE.Mesh(one(mine.round), skin);
    if (mill) { mill.geometry.deleteAttribute('color'); mill.matrixAutoUpdate = false; g.mill = (f) => { mill.matrix.copy(at(M_.x, M_.y, M_.z, M_.yaw + f, M_.s)); mill.matrixWorldNeedsUpdate = true; }; g.mill(0); limbs.push(mill); }
    const loose = [];
    // each side's lines go dark from its giant outwards when it dies
    const out = [0, 1].map(() => ({ from: { value: new THREE.Vector3() }, reach: { value: 0 } })), runes = shine.map((x, k) => {
      const m = glow[k].clone(); m.onBeforeCompile = (s) => {
        s.uniforms.outFrom = out[k].from; s.uniforms.outReach = out[k].reach; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOut;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOut = position;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 outFrom;\nuniform float outReach;\nvarying vec3 vOut;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.03), smoothstep(0.0, 0.05, outReach - distance(vOut, outFrom)));');
      };
      return new THREE.Mesh(geometry(x, true), m);
    }), earth = new THREE.Mesh(geometry(still), stone), shown_ = [true, true];
    // the crumbling bridges: each side's pieces in one mesh, their lines of light in another; a piece's points are moved here
    const B = L.bridges.map((b, k) => ['stone', 'glow'].map((n) => {
      const o = list(), from = [], shines = n === 'glow'; b.forEach((s) => { from.push(o.p.length / 3); const at0 = o.p.length / 3; own(o, Object.assign({}, s[n], { i: s[n].i.map((x) => x + at0) })); }); from.push(o.p.length / 3);
      const m = new THREE.Mesh(geometry(o, shines), shines ? runes[k].material : stone); m.frustumCulled = false; loose.push(m);      // (its stones may be carried anywhere)
      return { m, from, p: m.geometry.attributes.position.array.slice(), n: m.geometry.attributes.normal && m.geometry.attributes.normal.array.slice() };
    })), was = [];
    if (B.length) g.bridge = (k, n, lies) => {
      const T = window.TUMBLE, id = JSON.stringify([n, lies.map((x) => x && [...x.p, ...x.q].map((v) => Math.round(v * 1e4)))]); if (was[k] === id) return; was[k] = id; const v = new THREE.Vector3(), q = new THREE.Quaternion();
      L.bridges[k].forEach((s, j) => { const f = T.bridgePose(L.bridges[k], j, n, lies[j]); q.set(f.q[0], f.q[2], -f.q[1], f.q[3]); for (const { m, from, p, n: N } of B[k]) { const A = m.geometry.attributes; for (let i = from[j]; i < from[j + 1]; i++) { v.fromArray(p, 3 * i); v.x -= s.c[0]; v.y -= s.c[2]; v.z += s.c[1]; v.multiplyScalar(f.s).applyQuaternion(q); A.position.setXYZ(i, v.x + f.p[0], v.y + f.p[2], v.z - f.p[1]); if (N) { v.fromArray(N, 3 * i).applyQuaternion(q); A.normal.setXYZ(i, v.x, v.y, v.z); } } } });
      for (const { m } of B[k]) { m.geometry.attributes.position.needsUpdate = true; if (m.geometry.attributes.normal) m.geometry.attributes.normal.needsUpdate = true; }
    };
    g.dark = (k, from, reach) => { if (from) out[k].from.value.copy(from); out[k].reach.value = reach; }; g.reach = 2 * Math.hypot(L.course.table.hx, L.course.table.hy) + 0.1;
    g.whole = (k, yes) => {
      shown_[k] = yes; const [a, b] = shown_, n0 = a ? 0 : wood[0].length; earth.geometry.setDrawRange(n0, still.i.length - n0 - (b ? 0 : wood[1].length)); runes[k].geometry.setDrawRange(0, shine[k].i.length - (yes ? 0 : life[k].length));
      if (both.isInstancedMesh) { lying.forEach((q, j) => both.setMatrixAt(j, shown_[q.side] ? where(q) : new THREE.Matrix4().makeScale(0, 0, 0))); both.instanceMatrix.needsUpdate = true; } else { const h = giant.index.count; both.geometry.setDrawRange(a ? 0 : h, (a && b ? 2 : a || b ? 1 : 0) * h); }
    };
    g.ruin = (pines, still_) => { const o = own(list(), L.bare), b = o.p.map(() => 0).slice(0, o.p.length / 3).fill(still_); for (const q of pines) { add(o, all.pine, at(q.x, q.y, q.z, q.yaw, q.s, q.flip)); while (b.length < o.p.length / 3) b.push(q.bone); } const j = new Uint16Array(4 * b.length); b.forEach((x, i) => { j[4 * i] = x; }); return { geometry: geometry(o), bones: j }; };
    Object.assign(g, { skin, stone, parts: { giant: flat('giant'), eyelids: flat('eyelids') } });
    g.add(...loose, ...screws, earth, both, ...limbs, ...runes, ...leaves, ...lit);
    g.userData.triangles = g.children.reduce((a, m) => a + (m.geometry.index.count / 3) * (m.isInstancedMesh ? 2 : 1), 0);
    g.dispose = () => { for (const m of g.children) { if (m.isInstancedMesh) m.dispose(); if (m.geometry !== giant) m.geometry.dispose(); } for (const m of runes) m.material.dispose(); };
    return g;
  }
  return { giants, land, stone: (L) => new THREE.Mesh(geometry(own(list(), L)), stone), stick: (k) => { const g = new THREE.Group(); g.add(...sticks[k]); return g; } };
}
