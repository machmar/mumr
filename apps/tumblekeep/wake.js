// Draws the giant's ending (ending.js says what happens when): the giant of the side that lost is swapped for the same giant in stones, whose eyes open; light bursts out, its side's lines go dark from it
// outwards, it cracks and settles into a hill of rocks. Again puts it back together: the same, fast and backwards. Everything follows from the shared state (Rule 1).
//   const w = createWake(THREE, root, fly);  w.land(land or null, course)  (model.js; whenever another one is built)
//   w.update(state, now)      fly(kind, p, n, side, now): nature.js
// While it runs it draws four more things (six where the giant's own arm falls with it): the stones, what glows on them, the pines on them with the ground under them, and the light.
const T = window.TUMBLE, GLOW = window.APP.SIDES.map((s) => s.glow), BACK = 5;      // (BACK: how many times faster it goes together again)

export function createWake(THREE, root, fly) {
  let land = null, course = null, ways = null, worker = null, ask = 0, on = null, t0 = null, back = null, seen = false;
  const v = new THREE.Vector3(), q = new THREE.Quaternion(), m4 = new THREE.Matrix4(), Y = new THREE.Vector3(0, 1, 0), size = new THREE.Vector3();
  // a beam of light: thin at its foot, wide and gone at its end
  const cone = new THREE.CylinderGeometry(1, 0.45, 1, 14, 1, true); cone.translate(0, 0.5, 0); { const p = cone.attributes.position, c = []; for (let i = 0; i < p.count; i++) c.push(1, 1, 1, p.getY(i) > 0.5 ? 0 : 0.8); cone.setAttribute('color', new THREE.Float32BufferAttribute(c, 4)); }
  const beamM = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  // (soft at its sides: it fades where one looks along its skin)
  beamM.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vSoft;').replace('#include <project_vertex>', '#include <project_vertex>\nvSoft = abs(dot(normalize(normalMatrix * mat3(instanceMatrix) * vec3(normal.x, 0.0, normal.z)), normalize(mvPosition.xyz)));');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vSoft;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= diffuseColor.a * vSoft * vSoft;');
  };

  function drop() { if (!on) return; for (const m of on.meshes) { root_.remove(m); if (m.geometry !== cone) m.geometry.dispose(); if (m.isInstancedMesh) m.dispose(); } on.skeleton.dispose(); for (const m of on.own) m.dispose(); if (land) { land.whole(on.k, true); land.dark(on.k, null, 0); } on = null; }
  const root_ = new THREE.Group(); root.add(root_);
  function setLand(l, c) {
    drop(); land = l; course = c; ways = null; ask++; if (!l) return;
    if (!worker) { worker = new Worker(new URL('ending-worker.js', import.meta.url)); worker.onmessage = ({ data }) => { if (--worker.waits === 0) ways = data; }; worker.onerror = (e) => console.error('tumblekeep: the giants cannot fall', e.message); worker.waits = 0; }
    worker.waits++; worker.postMessage({ table: { hx: c.table.hx, hy: c.table.hy }, map: c.map, height: c.height, features: c.features, trees: c.drawn, parts: land.asleep });
  }

  function build(k) {
    const e = ways[k], bones = [], bone = (at, into) => { const b = new THREE.Bone(); b.position.set(...at); (into || mesh).add(b); bones.push(b); return b; }, geo = (a) => { const g = new THREE.BufferGeometry(); for (const [n, x, s] of a) g.setAttribute(n, new THREE.BufferAttribute(x, s)); return g; };
    const weights = (n) => { const w = new Float32Array(4 * n); for (let i = 0; i < n; i++) w[4 * i] = 1; return w; }, skinned = (g, m, b) => { g.setAttribute('skinIndex', new THREE.BufferAttribute(b, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(weights(b.length / 4), 4)); const s = new THREE.SkinnedMesh(g, m); s.frustumCulled = false; return s; };
    // (a piece rounds off into a rock while it falls)
    const fall = { value: 0 }, limb = e.stone.limb, rocks = [land.skin, ...(limb ? [land.hands.mesh.material] : [])].map((skin) => { const m = skin.clone(); m.onBeforeCompile = (s) => {
      s.uniforms.fall = fall; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float fall;\nattribute vec3 rock;\nattribute vec3 rockNormal;\nattribute vec2 when;\nattribute float shade;\nvarying float vShade;')
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nfloat round_ = smoothstep(0.1, 0.8, (fall - when.x) / when.y);\nobjectNormal = normalize(mix(objectNormal, rockNormal, round_));').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = mix(transformed, rock, round_);\nvShade = 1.0 - shade * (1.0 - round_);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vShade;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vShade;');
    }; return m; });
    const mesh = skinned(geo([['position', e.stone.p, 3], ['normal', e.stone.n, 3], ['uv', e.stone.t, 2], ['rock', e.stone.r, 3], ['rockNormal', e.stone.m, 3], ['when', e.stone.w, 2], ['shade', e.stone.s, 1]]), limb ? rocks : rocks[0], e.stone.b); if (limb) { const [a, b] = limb; mesh.geometry.addGroup(0, a, 0); mesh.geometry.addGroup(a, b - a, 1); mesh.geometry.addGroup(b, e.stone.s.length - b, 0); }      // (its own arm has a picture of its own)
    const up = (p) => [p[0], p[2], -p[1]]; for (const b of e.bones) bone(up(b.at)); for (const l of e.lids) bone(l.at.map((x, j) => x - bones[l.bone].position.getComponent(j)), bones[l.bone]); const still = bones.length; bone([0, 0, 0]);
    const u = { reach: { value: 0 }, eyes: { value: 0 }, crack: { value: 1 } }, litM = new THREE.MeshBasicMaterial({ color: GLOW[k], side: THREE.DoubleSide });
    litM.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float far;\nattribute float eye;\nvarying vec2 vLit;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLit = vec2(far, eye);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float reach;\nuniform float eyes;\nuniform float crack;\nvarying vec2 vLit;').replace('#include <color_fragment>', '#include <color_fragment>\nfloat lit = vLit.y > 0.5 ? eyes : step(vLit.x, reach) * crack;\nif (lit < 0.03) discard;\ndiffuseColor.rgb = vLit.y > 0.5 ? mix(vec3(1.0), diffuseColor.rgb, smoothstep(-0.25, 0.4, vLit.x)) * lit : diffuseColor.rgb * lit;');
    };
    const lit = skinned(geo([['position', e.cracks.p, 3], ['far', e.cracks.d, 1], ['eye', e.cracks.eye, 1]]), litM, e.cracks.b), r = land.ruin(e.pines, still), wood = skinned(r.geometry, land.stone, r.bones);
    const beams = new THREE.InstancedMesh(cone, beamM, 4); beams.frustumCulled = false; for (let i = 0; i < 4; i++) beams.setColorAt(i, new THREE.Color(GLOW[k]).lerp(new THREE.Color(0xffffff), 0.12));
    mesh.updateMatrixWorld(true); const skeleton = new THREE.Skeleton(bones), one = new THREE.Matrix4(); for (const m of [mesh, lit, wood]) m.bind(skeleton, one);
    on = { k, e, bones, skeleton, own: [litM, ...rocks], fall, u, beams, meshes: [mesh, lit, wood, beams], down: new Set(), lit: false }; root_.add(...on.meshes); land.whole(k, false);
  }

  function show(t, now, forward) {
    const { e, k, bones, u, beams } = on, a = T.endAt(t), ear = v3(e.ear), here = (p) => T.toCommon(course, p);
    e.bones.forEach((b, i) => { const p = T.bonePose(b, a.fall), o = bones[i], shake = a.crack > 0 && a.fall < b.from ? 0.0005 * a.crack * Math.sin(now / 17 + i * 2.1) : 0; o.position.set(p.p[0], p.p[2] + shake, -p.p[1]); o.quaternion.set(p.q[0], p.q[2], -p.q[1], p.q[3]);
      if (forward && a.fall > 0.8 * b.takes + b.from && !on.down.has(i)) { on.down.add(i); if (i % 2 === 0) fly('rubble', here([b.to[0], b.to[1], 0.01]), i, 0, now); } });
    e.lids.forEach((l, i) => bones[e.bones.length + i].quaternion.setFromAxisAngle(v.set(...l.axis), l.turn * a.lids));
    if (forward && !on.lit) { on.lit = true; fly('life', here(e.ear), 7, k, now); fly('life', here(e.ear), 8, k, now); }
    on.fall.value = a.fall; u.reach.value = a.crack * 1.02; u.eyes.value = t < T.END.EYES ? 0 : a.eyes; u.crack.value = 1 - Math.min(1, a.fall / 0.6); land.dark(k, ear, a.dark * 1.05 * land.reach);
    beams.visible = a.beam > 0.01; e.light.forEach((l, i) => { const w = a.beam * (0.93 + 0.07 * Math.sin(now / 40 + i * 2)); m4.compose(v.set(...l.p), q.setFromUnitVectors(Y, size.set(...l.n)), new THREE.Vector3(l.r * 2.6 * w, 0.3 * w, l.r * 2.6 * w)); beams.setMatrixAt(i, m4); }); beams.instanceMatrix.needsUpdate = true;
  }
  const v3 = (p) => new THREE.Vector3(p[0], p[2], -p[1]);

  function update(state, now) {
    if (land) { root_.position.copy(land.position); root_.rotation.copy(land.rotation); }
    const over = !!state && state.phase === 'over' && state.winner !== null, E = T.END.LAST;
    if (over) { if (t0 === null || back !== null) { t0 = seen ? now : now - 1e9; back = null; if (on) drop(); } } else if (t0 !== null && back === null) back = { at: now, t: Math.min(E, (now - t0) / 1000) };
    if (state) seen = true;
    if (t0 === null) return;
    const t = back ? back.t - (BACK * (now - back.at)) / 1000 : Math.min(E, (now - t0) / 1000);
    if (t <= 0 && back) { t0 = back = null; drop(); return; }
    if (!on && over && land && ways && !(land.handAway && land.handAway(1 - state.winner))) build(1 - state.winner);      // (its hand goes back to rest first: giant-hand-draw.js)
    if (!on) return;
    const still = t === E && !back; if (still && on.rests) return; on.rests = still; show(t, now, !back);
  }
  return { land: setLand, update };
}
