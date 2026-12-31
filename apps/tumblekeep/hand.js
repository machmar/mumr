// The stone hands that flick the boulders (STYLE.md): a small one beside each stick, reaching in from the side, whose index finger (its tip glows) a player pulls back, and a big copy of it
// behind each start pad, whose finger does the same at the same time. They bend like springs, with a glowing band to the fingers that pull. Where they stand and how they turn: post.js; their
// shape: models/hand.glb (models/hand.py); their posts are part of the map (land.js). All four are one skinned mesh, three bones a hand, their glowing tips another and the bands a third.
//   const h = createHands(THREE);  h.group;  h.update(course, pulls, states, now, made)      made: how far each side's boulder is made: where a screw brings it (screw.js), the big hand bends back to let it past
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const T = window.TUMBLE, GLOW = window.APP.SIDES.map((s) => s.glow);

export function createHands(THREE) {
  const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), group = new THREE.Group();
  const bones = Array.from({ length: 12 }, () => new THREE.Bone()), skeleton = new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4())); group.add(...bones);      // (a hand: its hinge, the hand, the index finger)
  let parts = null, meshes = [], built = '';
  new GLTFLoader().loadAsync(new URL('models/hand.glb', import.meta.url).href).then(({ scene }) => { parts = {}; scene.updateMatrixWorld(true); scene.traverse((o) => { if (o.isMesh) parts[o.name] = o; }); parts.hand.material.map.anisotropy = 4; }, (e) => console.error('tumblekeep: the hands did not load', e));
  // the four hands joined, each piece on its bone; one that reaches in from the right is a real copy seen in a mirror, turned the right way out
  function build(spots) {
    for (const m of meshes) { group.remove(m); m.geometry.dispose(); }
    const join = (names, material) => {
      const o = { position: [], normal: [], uv: [], color: [], skinIndex: [], skinWeight: [] }, index = [], tint = new THREE.Color(), v = V(0, 0, 0);
      spots.forEach((s, h) => { tint.set(GLOW[s.side]); for (const [name, bone] of names) {
        const m = parts[name], a = m.geometry.attributes, first = o.position.length / 3, i = m.geometry.index.array;
        for (let k = 0; k < a.position.count; k++) {
          v.fromBufferAttribute(a.position, k).applyMatrix4(m.matrixWorld); o.position.push(v.x, v.y, v.z * s.hand); v.fromBufferAttribute(a.normal, k).transformDirection(m.matrixWorld); o.normal.push(v.x, v.y, v.z * s.hand);
          if (a.color) { const b = a.color.getX(k); o.color.push(tint.r * b, tint.g * b, tint.b * b); } else o.uv.push(a.uv.getX(k), a.uv.getY(k));
          o.skinIndex.push(3 * h + bone, 0, 0, 0); o.skinWeight.push(1, 0, 0, 0);
        }
        for (let k = 0; k < i.length; k += 3) index.push(first + i[k], first + i[k + (s.hand > 0 ? 1 : 2)], first + i[k + (s.hand > 0 ? 2 : 1)]);
      } });
      const g = new THREE.BufferGeometry(); g.setIndex(index); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(o.skinIndex, 4));
      for (const [n, size] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3], ['skinWeight', 4]]) if (o[n].length) g.setAttribute(n, new THREE.Float32BufferAttribute(o[n], size));
      const mesh = new THREE.SkinnedMesh(g, material); mesh.bind(skeleton, new THREE.Matrix4()); mesh.frustumCulled = false; group.add(mesh); return mesh;
    };
    meshes = [join([['hinge', 0], ['hand', 1], ['index', 2]], parts.hand.material), join([['tip', 2]], glow)];
  }
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true });
  // the band: from the fingertip to the fingers that pull it, only on the small hands
  const band = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 6, 1, true), new THREE.MeshBasicMaterial({ color: 0xffffff }), 2); band.frustumCulled = false; group.add(band);
  for (const k of [0, 1]) band.setColorAt(k, new THREE.Color(GLOW[k]));
  // each side's hands bend on a spring: `x` follows how far the finger is pulled (1: all the way), swings past and trembles when it is let go
  const spring = [0, 1].map(() => ({ x: 0, v: 0, was: 0, pull: 0 })), m4 = new THREE.Matrix4(), rot = new THREE.Quaternion(), tipAt = V(0, 0, 0), KNUCKLE = T.HAND.KNUCKLE;
  let last = null;
  function set(h, s, x) {
    const at = T.pose(s, x); [at.hinge, at.hand, at.index].forEach(({ p, q }, i) => { const b = bones[3 * h + i]; b.position.set(p[0], p[2], -p[1]); b.quaternion.set(q[0], q[2], -q[1], q[3]); b.scale.setScalar(s.size); });
    const b = bones[3 * h + 2]; tipAt.set(-KNUCKLE[0], -KNUCKLE[2], KNUCKLE[1] * s.hand).multiplyScalar(s.size).applyQuaternion(b.quaternion).add(b.position);
  }
  const aside = [0, 0];
  function update(c, pulls, states, now, made) {
    group.visible = !!c && !!parts;
    if (!group.visible) return;
    const spots = T.spots(c), key = spots.map((s) => s.hand).join(); if (key !== built) { built = key; build(spots); }
    const dt = Math.min(0.05, last === null ? 0 : (now - last) / 1000); last = now; band.visible = false;
    for (const k of [0, 1]) {
      const st = states ? states[k] : 0, pull = (pulls && pulls[k]) || 0, s = spring[k];
      if (s.was === 1 && st === 2) s.v -= 22 + 40 * s.pull;                                // (the flick: it whips forward)
      s.was = st; if (pull > 0 || st !== 1) s.pull = pull;
      const far = pull * T.FLICK.SPAN, bend = 1 - Math.exp(-far / 0.16);      // (it bends most at first and still a little further at the very end; the more, the harder it trembles)
      const target = pull > 0 ? bend + 0.05 * pull * Math.sin(now / 15) : st === 1 ? 0.06 + 0.02 * Math.sin(now / 350) : 0;      // (ready, it waits)
      const stiff = pull > 0 ? 900 : 420, damp = pull > 0 ? 40 : 7;          // (tight while it is held, loose when it is let go)
      for (let n = 0; n < 5; n++) { const h = dt / 5; s.v += (stiff * (target - s.x) - damp * s.v) * h; s.x += s.v * h; }
      s.x = Math.max(T.SWING.LEAST, Math.min(T.SWING.MOST, s.x));
      aside[k] += ((made && T.screwOf(c, k) ? T.handBack(made[k]) : 0) - aside[k]) * (1 - Math.exp(-dt / 0.1));
      set(2 + k, spots[2 + k], aside[k] > 0.01 ? Math.max(s.x, aside[k]) : s.x); set(k, spots[k], s.x);
      const f = c.flicks[k], yaw = spots[k].yaw, q = pull * T.FLICK.SPAN + 0.004, to = V(f[0] - Math.cos(yaw) * q, f[2] + T.FLICK.H, -(f[1] - Math.sin(yaw) * q)), e = to.clone().sub(tipAt), len = e.length(), w = pull > 0.01 ? 0.0026 - 0.0016 * pull : 0;
      if (w) band.visible = true;
      band.setMatrixAt(k, m4.compose(tipAt.clone().add(to).multiplyScalar(0.5), rot.setFromUnitVectors(UP, e.normalize()), V(w, w ? len : 0, w)));      // (thinner the further it is stretched)
    }
    band.instanceMatrix.needsUpdate = true;
  }
  return { group, update };
}
