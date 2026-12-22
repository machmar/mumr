// The stone hands that flick the boulders (STYLE.md): a small one beside each stick, reaching in from the side, whose index finger (its tip glows) a player pulls back, and a big copy of it
// behind each start pad, whose finger does the same at the same time. They bend like springs, with a glowing band to the fingers that pull. All four are one instanced mesh, their fingers another, and the tips a third.
// shortcut: a plain stand-in of simple shapes, until Blender makes the giant's hand that also makes the boulder (step 4 of the design)
//   const h = createHands(THREE);  h.group;  h.update(course, pulls, states, now)
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const T = window.TUMBLE;
const KNUCKLE = 0.0225, INDEX = -0.0055, SMALL = 1, BIG = 1.5;                      // where the index finger's knuckle is (m up, and to the left), the two sizes

export function createHands(THREE) {
  const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
  // a rounded piece from a to b; x is the way it flicks, y up
  const limb = (a, b, r) => { const d = b.clone().sub(a), g = new THREE.CapsuleGeometry(r, d.length(), 2, 7); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.clone().normalize())); const m = a.clone().add(b).multiplyScalar(0.5); return g.translate(m.x, m.y, m.z); };
  // an open hand, upright, its palm to the boulder (a fist with one finger up looked rude)
  const palm = new THREE.SphereGeometry(1, 10, 7).scale(0.0075, 0.0125, 0.0155).translate(-0.001, 0.0145, 0.004);
  const body = mergeGeometries([palm, limb(V(-0.002, -0.004, 0.004), V(-0.0015, 0.006, 0.004), 0.0085),
    ...[[0.0028, 0.0195], [0.0098, 0.0175], [0.0162, 0.0125]].flatMap(([z, l]) => [limb(V(-0.0005, 0.022, z), V(0.001, 0.022 + l * 0.55, z * 1.08), 0.0035), limb(V(0.001, 0.022 + l * 0.55, z * 1.08), V(0.0045, 0.022 + l, z * 1.1), 0.0031)]),
    limb(V(0.001, 0.009, -0.009), V(0.0045, 0.0175, -0.0155), 0.0039), limb(V(0.0045, 0.0175, -0.0155), V(0.0075, 0.0245, -0.0165), 0.0034)]);
  // The hands reach in from the side, hinged at the wrist on a six-sided stone post that stands right beside the track (or on the shelf): pulled back, a hand
  // turns on it like a door. The shapes here stand upright, y from the wrist to the fingers; LAY lays them over, so that y points across the lane and z down.
  // post: 1 m high, standing on its foot; PIN: how far it sticks up over the wrist
  const post = mergeGeometries([new THREE.CylinderGeometry(0.0085, 0.0095, 1, 6).toNonIndexed().translate(0, 0.5, 0)]), PIN = 0.011; post.computeVertexNormals();
  const finger = mergeGeometries([limb(V(0, 0, 0), V(0.001, 0.011, 0), 0.0039), limb(V(0.001, 0.011, 0), V(0.0025, 0.0195, 0), 0.0035)]);
  const tip = new THREE.SphereGeometry(0.0046, 10, 7).translate(0.003, 0.0215, 0);
  const stone = new THREE.MeshStandardMaterial({ color: 0x95938b, roughness: 0.9, metalness: 0 }), white = new THREE.MeshBasicMaterial({ color: 0xffffff });
  // the same hand for the other side of a track, seen in a mirror: a real copy, turned the right way out
  const mirrored = (g) => { const m = g.clone().scale(1, 1, -1), x = m.index.array; for (let k = 0; k < x.length; k += 3) { const t = x[k]; x[k] = x[k + 1]; x[k + 1] = t; } const n = m.attributes.normal; for (let k = 0; k < n.count; k++) n.setXYZ(k, g.attributes.normal.getX(k), g.attributes.normal.getY(k), -g.attributes.normal.getZ(k)); return m; };
  const group = new THREE.Group(), many = (g, m) => new THREE.InstancedMesh(g, m, 4), kinds = [false, true].map((mir) => { const f = mir ? mirrored : (g) => g; return { bodies: many(f(body), stone), fingers: many(f(finger), stone), tips: many(f(tip), white) }; });
  const posts = many(post, stone), all = [posts, ...kinds.flatMap((k) => Object.values(k))];
  for (const k of kinds) for (let i = 0; i < 4; i++) k.tips.setColorAt(i, new THREE.Color(window.APP.SIDES[i % 2].glow));
  for (const m of all) { m.frustumCulled = false; group.add(m); }
  const NONE = new THREE.Matrix4().makeScale(0, 0, 0);
  const LAY = [1, -1].map((s) => new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), (s * Math.PI) / 2)), REACH = KNUCKLE + 0.0215;      // REACH: from the wrist to the fingertip
  // the band: from the fingertip to the fingers that pull it, only on the small hands
  const bandM = new THREE.MeshBasicMaterial({ color: 0xffffff }), band = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 6), bandM, 2); band.frustumCulled = false; group.add(band);
  for (const k of [0, 1]) band.setColorAt(k, new THREE.Color(window.APP.SIDES[k].glow));
  // each side's hands bend on a spring: `x` follows how far the finger is pulled (1: all the way), swings past and trembles when it is let go
  const spring = [0, 1].map(() => ({ x: 0, v: 0, was: 0, pull: 0 })), m4 = new THREE.Matrix4(), lean = new THREE.Matrix4(), rot = new THREE.Quaternion(), tipAt = V(0, 0, 0);
  let last = null;
  // p: where the fingertip is at rest; foot: the height its post stands on; side: 1: it reaches in from the left, -1: from the right
  function set(i, p, yaw, size, x, foot, side = 1) {
    const l = REACH * size * side, mir = side < 0 ? 1 : 0, { bodies, fingers, tips } = kinds[mir];
    for (const m of Object.values(kinds[1 - mir])) m.setMatrixAt(i, NONE);
    p = [p[0] - Math.sin(yaw) * l, p[1] + Math.cos(yaw) * l, p[2] + INDEX * size];
    const top = p[2] + PIN * size; m4.compose(V(p[0], foot, -p[1]), rot.setFromAxisAngle(UP, yaw), V(size, top - foot, size)); posts.setMatrixAt(i, m4);
    // the whole hand leans back from its wrist, and the index finger bends further: both go on to the very end of the pull
    m4.compose(V(p[0], p[2], -p[1]), rot.setFromAxisAngle(UP, yaw).multiply(LAY[mir]), V(size, size, size)); m4.multiply(lean.makeRotationZ(0.62 * x)); bodies.setMatrixAt(i, m4);
    m4.multiply(lean.makeRotationZ(0.95 * x).setPosition(0, KNUCKLE, INDEX * side)); fingers.setMatrixAt(i, m4); tips.setMatrixAt(i, m4);
    tipAt.set(0.003, 0.0215, 0).applyMatrix4(m4);
  }
  function update(c, pulls, states, now) {
    group.visible = !!c;
    if (!c) return;
    const dt = Math.min(0.05, last === null ? 0 : (now - last) / 1000); last = now;
    for (const k of [0, 1]) {
      const st = states ? states[k] : 0, pull = (pulls && pulls[k]) || 0, s = spring[k];
      if (s.was === 1 && st === 2) s.v -= 22 + 40 * s.pull;                                // (the flick: it whips forward)
      s.was = st; if (pull > 0 || st !== 1) s.pull = pull;
      const far = pull * T.FLICK.SPAN, bend = 1 - Math.exp(-far / 0.16);      // (it bends most at first and still a little further at the very end; the more, the harder it trembles)
      const target = pull > 0 ? bend + 0.05 * pull * Math.sin(now / 15) : st === 1 ? 0.06 + 0.02 * Math.sin(now / 350) : 0;      // (ready, it waits)
      const stiff = pull > 0 ? 900 : 420, damp = pull > 0 ? 40 : 7;          // (tight while it is held, loose when it is let go)
      for (let n = 0; n < 5; n++) { const h = dt / 5; s.v += (stiff * (target - s.x) - damp * s.v) * h; s.x += s.v * h; }
      s.x = Math.max(-1.1, Math.min(1.15, s.x));
      const P = c.lanes[k].main, d = [P[1][0] - P[0][0], P[1][1] - P[0][1]], l = Math.hypot(...d), at = T.padAt(c, k, T.BALL.r), back = T.BALL.r + 0.016, yaw = c.table.ang + (k ? Math.PI : 0);
      // (from the side where its post can stand on the table; on a table too small for either, the post ends above the road)
      const hg = c.hinges[k]; set(2 + k, [at[0] - (d[0] / l) * back, at[1] - (d[1] / l) * back, at[2] + 0.004], Math.atan2(d[1], d[0]), BIG, s.x, hg.clear ? c.table.z : at[2] - 0.045, hg.side);
      const f = c.flicks[k]; set(k, [f[0], f[1], f[2] + T.FLICK.H], yaw, SMALL, s.x, f[2]);
      const q = pull * T.FLICK.SPAN + 0.004, to = V(f[0] - Math.cos(yaw) * q, f[2] + T.FLICK.H, -(f[1] - Math.sin(yaw) * q)), e = to.clone().sub(tipAt), len = e.length(), w = pull > 0.01 ? 0.0026 - 0.0016 * pull : 0;
      band.setMatrixAt(k, m4.compose(tipAt.clone().add(to).multiplyScalar(0.5), rot.setFromUnitVectors(UP, e.normalize()), V(w, w ? len : 0, w)));      // (thinner the further it is stretched)
    }
    for (const m of all) m.instanceMatrix.needsUpdate = true;
    band.instanceMatrix.needsUpdate = true;
  }
  return { group, update };
}
