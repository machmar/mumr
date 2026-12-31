// Draws the stone owls, their pedestals and the pebbles they spit (owl.js; models/owl.glb, made in Blender by models/owl.py), from the shared state and the host's packet (Rule 1). THREE is handed in.
//   const owls = createOwls(THREE, root);  owls.update(state, snap, course, kit, now, fly: nature.js fly)
//   owls.with(blocks) -> blocks (blocks-draw.js) that can also make and light the small owl that is on the stand and in a hand
// Asleep the light in their eyes is low and comes and goes with their breath; breathing in they lean back, swell and light up; resting it is nearly out, and a screecher that was silenced has none.
// Draw calls: the columns, the caps, the pebbles, and one for each kind of owl that stands there (a hit sleeper is another kind).
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const T = window.TUMBLE, GLOW = window.APP.SIDES.map((s) => s.glow), KINDS = ['sleeper', 'sleeper_2', 'sleeper_1', 'screecher'], MOST = 6;

export function createOwls(THREE, root) {
  const lights = GLOW.map((c) => new THREE.Color(c)), late = [], acts = new Map(), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), ONE = new THREE.Vector3(1, 1, 1), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p3 = new THREE.Vector3(), s3 = new THREE.Vector3(), tint = new THREE.Color();
  const v3 = (p) => p3.set(p[0], p[2], -p[1]), isOwl = (kind) => !!T.OWLS[kind]; let part = null, skins = null, many = null, columns = null, key = null, was = new Map(), seen = 0;
  new GLTFLoader().loadAsync(new URL('models/owl.glb', import.meta.url).href).then(({ scene }) => {
    const all = {}; let m = null; scene.updateMatrixWorld(true); scene.traverse((o) => { if (o.isMesh) { all[o.name] = o.geometry.applyMatrix4(o.matrixWorld); m = o.material; } });
    const look = (o) => Object.assign(m.clone(), o); skins = { side: GLOW.map((g) => look({ emissive: new THREE.Color(g), emissiveIntensity: 1.3 })), dim: look({ emissive: new THREE.Color(0), color: new THREE.Color(0x777777) }), refused: look({ emissive: new THREE.Color(0xff2010), emissiveIntensity: 1.5, color: new THREE.Color(0xff5a4a) }) };
    // (the colour of each one that stands there is that of its light, not of its stone)
    const lit = look({ emissive: new THREE.Color(0xffffff), emissiveIntensity: 1.3 }); lit.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vColor;'); };
    many = Object.fromEntries(['cap', ...KINDS].map((n) => { const o = new THREE.InstancedMesh(all[n], lit, MOST); for (let i = 0; i < MOST; i++) o.setColorAt(i, tint.set(0)); o.count = 0; o.frustumCulled = false; root.add(o); return [n, o]; }));
    part = all; for (const o of late.splice(0)) dress(o);
  }, (e) => console.error('tumblekeep: the owls did not load', e));
  const lump = new THREE.IcosahedronGeometry(1, 1); { const P = lump.attributes.position, near = new Map(); for (let i = 0; i < P.count; i++) { const v = [P.getX(i), P.getY(i), P.getZ(i)], k = v.map((x) => x.toFixed(3)).join(); if (!near.has(k)) near.set(k, 0.86 + 0.24 * ((near.size * 0.618) % 1)); P.setXYZ(i, ...v.map((x) => x * near.get(k))); } lump.computeVertexNormals(); }
  const pebbles = new THREE.InstancedMesh(lump, new THREE.MeshStandardMaterial({ color: 0xaaa69c, roughness: 0.9, flatShading: true }), T.PEBBLE.MOST); pebbles.count = 0; pebbles.frustumCulled = false; root.add(pebbles);

  // ---- the small one: about its middle, as everything in a hand is
  function dress(o) { const { kind, side, how } = o.userData.owl; o.clear(); const m = new THREE.Mesh(part[kind], skins[how][side] || skins[how]); m.scale.setScalar(T.owlSmall(kind)); m.position.y = -T.HELD[kind][2] / 2; m.rotation.y = Math.PI; o.add(m); }     // (turned round: it looks at the player at its stand)
  function make(kind, side) { const o = new THREE.Group(); o.userData.owl = { kind, side, how: 'side' }; if (part) dress(o); else late.push(o); return o; }
  function look(o, how) { const u = o.userData.owl; if (u.how !== how) { u.how = how; if (part) dress(o); } }
  const withOwls = (blocks) => Object.assign({}, blocks, { make: (kind, ...a) => (isOwl(kind) ? make(kind, a[0]) : blocks.make(kind, ...a)), look: (o, how) => (o.userData.owl ? look(o, how) : blocks.look(o, how)) });

  // what an owl does shows for how long it has done it: how bright its light is, how much bigger it is, how far it leans back
  function manner(o, now) {
    const id = `${o.side} ${o.i}`; let a = acts.get(id); if (!a || a.act !== o.act || a.kind !== o.kind) acts.set(id, a = { act: o.act, kind: o.kind, t0: a && a.kind === o.kind ? now : -1e9 });
    const t = (now - a.t0) / 1000, X = T.OWLS[o.kind], calm = o.kind === 'sleeper' ? 0.42 + 0.16 * Math.sin(now / 900 + o.i * 2 + o.side) : 0.95;
    if (o.act === 'in') { const f = Math.min(1, t / X.in), e = f * f * (3 - 2 * f); return { light: calm + (2.3 - calm) * e, size: 1 + (o.kind === 'sleeper' ? 0.09 : 0.03) * e, lean: 0.13 * e }; }
    if (o.act === 'out') { const f = Math.min(1, t / 0.12); return { light: 2.3, size: 1 + (o.kind === 'sleeper' ? 0.09 : 0.03) * (1 - f) - 0.03 * f, lean: 0.13 - 0.23 * f }; }
    if (o.act === 'rest') { const f = Math.exp(-t * 5), up = Math.max(0, Math.min(1, t - X.rest + 1)); return { light: 2.1 * f + 0.16 + (calm - 0.16) * up, size: 1 - 0.03 * f, lean: -0.1 * f }; }
    if (o.act === 'quiet') { const back = Math.max(0, Math.min(1, (t - X.quiet + 0.6) / 0.6)); return { light: calm * back, size: 1, lean: -0.07 * (1 - back) + 0.05 * Math.sin(t * 40) * Math.exp(-t * 6) }; }
    return { light: calm, size: 1, lean: 0 };
  }
  // (the column of one that stands on a belly is made anew at every step of the belly's way: it grows at its foot)
  function pedestals(state, course, kit) {
    const all = course && state ? state.perches.flatMap((list, side) => list.map((P) => T.perchNow(course, side, P))) : [], k = JSON.stringify([!!kit, all]); if (k === key) return; key = k;
    if (columns) { root.remove(columns); columns.geometry.dispose(); columns = null; }
    if (kit && all.length) { columns = kit.stone(T.pillars(all.map((P, i) => ({ x: P.p[0], y: P.p[1], r: T.PERCH.R, yaw: P.yaw, top: P.p[2] - T.PERCH.CAP + 0.0006, foot: P.foot, broken: P.hangs, v: i % 4 })))); root.add(columns); }
  }
  function update(state, snap, course, kit, now, fly) {
    pedestals(state, course, kit); const items = (snap && snap.items) || [], n = Object.fromEntries(['cap', ...KINDS].map((x) => [x, 0]));
    if (many) {
      const put = (name, light) => { const o = many[name], i = n[name]++; o.setMatrixAt(i, m4); o.setColorAt(i, light); }, owls = state && course && state.phase !== 'setup' ? state.owls : [];
      if (state && course) state.perches.forEach((list, side) => list.forEach((P, i) => { const o = owls.find((x) => x.side === side && x.i === i); m4.compose(v3(T.perchNow(course, side, P).p), q.setFromAxisAngle(Y, P.yaw), ONE); put('cap', tint.copy(lights[side]).multiplyScalar(o ? 1 : 0.3)); }));
      for (const o of owls) {
        const at = state.perches[o.side] && state.perches[o.side][o.i], P = at && T.perchNow(course, o.side, at), it = items.find((x) => x.kind === T.KIND.owl && x.side === o.side && x.val === o.i), a = manner(o, now); if (!P) continue;
        q.setFromAxisAngle(Y, it ? 2 * Math.atan2(it.q[2], it.q[3]) : P.yaw).multiply(new THREE.Quaternion().setFromAxisAngle(Z, a.lean)); m4.compose(v3(P.p), q, s3.set(a.size, 1 + (a.size - 1) / 2, a.size));
        put(o.kind === 'sleeper' && o.hp < T.OWLS.sleeper.breaks ? `sleeper_${Math.max(1, o.hp)}` : o.kind, tint.copy(lights[o.side]).multiplyScalar(a.light));
      }
      for (const [name, o] of Object.entries(many)) { o.count = n[name]; o.visible = o.count > 0; o.instanceMatrix.needsUpdate = true; o.instanceColor.needsUpdate = true; }
    }
    const list = items.filter((x) => x.kind === T.KIND.pebble).slice(0, T.PEBBLE.MOST), is = new Map();
    list.forEach((x, i) => { const r = T.OWLS[x.val ? 'screecher' : 'sleeper'].r; pebbles.setMatrixAt(i, m4.compose(v3(x.p), q.set(x.q[0], x.q[2], -x.q[1], x.q[3]), s3.set(r, r, r))); is.set(x.i, x); }); pebbles.count = list.length; pebbles.visible = list.length > 0; pebbles.instanceMatrix.needsUpdate = true;
    // (one that is gone beside a boulder broke on it)
    for (const [i, x] of was) if (!is.has(i) && items.some((b) => T.onBall(x, b))) fly('chip', x.p, 9000 + seen++, x.side, now); was = is;
  }
  return { with: withOwls, update };
}
