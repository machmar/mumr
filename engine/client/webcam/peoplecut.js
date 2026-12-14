// REAL PEOPLE HIDE THE WORLD on the webcam page (Marek, 2026-10-31; remade for issue #6, 2026-12-14): each player's stand-in body (bodyproxy.js, from the
// presence stream, drawn DELAY ms in the past so that it sits on the person as the picture shows them) is drawn depth-only, like the room's occluders (mixed.js
// occMat): invisible itself, but what is behind it is not drawn, which leaves the camera's picture there. It changes only what this page draws, from data it
// already gets (Rule 1). Only players whose headset is in mixed reality get one (their menus' info.xr): a PC tab rehearsing, or a headset lying on a table,
// is nobody in the picture.
//   'none'    nothing is drawn (the group is hidden: not one draw call more than before)
//   'crude'   the stand-ins as they are: a blocky outline
//   'ml'      the person detector (segmenter.js: MediaPipe's pose landmarker, a mask for each person) and peoplematch.js say which person in the picture is
//             which player. Each player's stand-in, a little fatter, is kept only where THAT person's mask is (the stand-in gives the depth, the mask the
//             outline), and a FILL (a quad facing the camera at the player's tracked distance, just in front of their face) covers the rest of their outline:
//             legs, a body that sits or bends, whatever the stand-in guessed wrong. A player the detector does not see gets nothing; a person the headsets do
//             not know (a spectator) is left alone: the world is drawn over them, as it has no depth for them.
//             The fragment's place on the screen is its place in the picture; with a lens (lenspass.js) the world is drawn into a wider, straight target, so that
//             place is first taken back to the ideal picture (x m), then through the lens to the picture (lens.js lensPicture). The mask's rows run from the top
//             of the picture down, gl_FragCoord's from the bottom up: v is turned over (1 - y).
// The stand-ins are spheres, open cylinders (a capsule is a cylinder with a sphere at each end) and quads, three InstancedMeshes filled again each frame (each
// instance carries its player's slot, aSlot), nothing made per frame. ?people=debug in the address also draws them as wireframes in the players' colours.
//
//   const pc = createPeopleCut({ THREE, scene, feed, renderer, camera, debug, dim })
//   pc.update(mode, { solved, delayMs, lensPlan, mask })   once a frame, before drawing: mask is the segmenter ({ ready, texture, threshold, poses }) in 'ml' mode
//   pc.stats   { players, proxies, seen (players the detector found), people (persons it found) }
import * as THREE_NS from 'three';

const STALE = 400;               // ms: a player whose presence has not come for this long is not covered (they left, or their headset is off)
const MAX_SPHERES = 600, MAX_TUBES = 300, MAX_FILLS = 8;
const THRESHOLD = 0.5;           // the mask's confidence above which a fragment is a person
const FILL_FRONT = 0.12;         // m: the fill stands this much nearer the camera than the player's eyes (the face and chest are in front of them)
const FILL_W = 2.2;              // m: the fill's width (arms out); its height reaches from above the head to below the floor
const COLOURS = [0xf2c14e, 0x4ea1ff, 0xff6b6b, 0x7bd88f];
const MAXP = 4;                  // people the detector reports (segmenter.js MAX_PEOPLE)

// dim (dim3d.js, optional): while the room's dim covers people (dim.over) the stand-ins are its covers: they dim and light themselves from where the person is,
// drawn before the relit walls, so a wall's light and its furniture's shadows are never painted over a person (issue #5); else depth only (bright people).
export function createPeopleCut({ THREE = THREE_NS, scene, feed, renderer, camera, debug = false, dim = null }) {
  const M = window.MUMR, BP = M.bodyproxy, LN = M.lens, PM = M.peoplematch;
  const group = new THREE.Group(); group.name = 'peoplecut'; group.visible = false; scene.add(group);
  const sphereGeo = new THREE.SphereGeometry(1, 16, 12), tubeGeo = new THREE.CylinderGeometry(1, 1, 1, 16, 1, true), fillGeo = new THREE.PlaneGeometry(1, 1);
  // depth only (or the dim's covers), drawn before the room's dim and the room's occluders, before the world; no polygon offset: a person wins a tie
  const crude = new THREE.MeshBasicMaterial({ colorWrite: false });
  const owners = new Array(MAXP + 1).fill(-1);          // (the mask's person k + 1 -> that player's slot, -1: nobody's)
  const U = { uMask: { value: null }, uWho: { value: null }, uThreshold: { value: THRESHOLD }, uViewport: { value: new THREE.Vector2(1, 1) }, uLensOn: { value: 0 }, uA1: { value: 0 }, uA2: { value: 0 }, uM: { value: 1 },
    uSize: { value: new THREE.Vector2(16 / 9, 1) }, uOwner: { value: owners } };
  const ml = new THREE.MeshBasicMaterial({ colorWrite: false });
  const mlPatch = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = 'attribute float aSlot; varying float vSlot;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vSlot = aSlot;');
    sh.fragmentShader = [`uniform sampler2D uMask; uniform sampler2D uWho; uniform float uThreshold; uniform vec2 uViewport; uniform float uLensOn; uniform float uA1; uniform float uA2; uniform float uM; uniform vec2 uSize; uniform float uOwner[${MAXP + 1}]; varying float vSlot;`, LN.glsl(), sh.fragmentShader].join('\n')
      .replace('void main() {', [
        'void main() {',
        '  vec2 pic = gl_FragCoord.xy / uViewport;',                                      // (the screen is the picture, without a lens)
        '  if (uLensOn > 0.5) pic = lensPicture(0.5 + (pic - 0.5) * uM, uA1, uA2, uSize);', // (with one: the wider straight target -> the ideal picture -> the picture)
        '  vec2 mp = vec2(pic.x, 1.0 - pic.y);',                                            // (the mask's first row is the top of the picture)
        '  if (texture2D(uMask, mp).r < uThreshold) discard;',
        '  int who = int(texture2D(uWho, mp).r * 255.0 + 0.5);',
        `  if (who < 1 || who > ${MAXP}) discard;`,
        '  float own = -1.0;',
        `  for (int k = 1; k <= ${MAXP}; k++) if (k == who) own = uOwner[k];`,              // (an index that is not a constant: a loop, as GLSL ES 1 wants)
        '  if (abs(own - vSlot) > 0.5) discard;',                                           // (another person's outline does not cut this player's stand-in)
      ].join('\n'));
  };
  ml.onBeforeCompile = mlPatch;
  ml.customProgramCacheKey = () => 'mumr-peoplecut-ml3';
  const covers = dim ? { crude: dim.cover(null, 'people'), ml: dim.cover(mlPatch, 'people-ml3') } : null;
  const mk = (geo, max) => { const m = new THREE.InstancedMesh(geo, crude, max); geo.setAttribute('aSlot', new THREE.InstancedBufferAttribute(new Float32Array(max), 1)); m.frustumCulled = false; m.count = 0; group.add(m); return m; };
  const spheres = mk(sphereGeo, MAX_SPHERES), tubes = mk(tubeGeo, MAX_TUBES), fills = mk(fillGeo, MAX_FILLS);
  const meshes = [spheres, tubes, fills];
  // the wireframes (?people=debug): the same instances, in the players' colours
  let wire = null;
  if (debug) {
    const wm = new THREE.MeshBasicMaterial({ wireframe: true, transparent: true, opacity: 0.45, depthWrite: false });
    for (const m of meshes) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(3 * m.instanceMatrix.count), 3);
    wire = meshes.map((m) => { const w = new THREE.InstancedMesh(m.geometry, wm, m.instanceMatrix.count); w.instanceMatrix = m.instanceMatrix; w.instanceColor = m.instanceColor; w.renderOrder = 10; w.frustumCulled = false; w.count = 0; group.add(w); return w; });
  }

  const pool = { items: [], n: 0 }, owner = [];       // owner[k]: the slot of pool item k
  const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Quaternion(), pa = new THREE.Vector3(), pb = new THREE.Vector3(), mid = new THREE.Vector3(), dir = new THREE.Vector3(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color(), dbs = new THREE.Vector2(), pj = new THREE.Vector3(), fw = new THREE.Vector3();
  const stats = { players: 0, proxies: 0, seen: 0, people: 0 };
  const setV = (v, p) => v.set(p[0], p[2], -p[1]);                 // (floor plan -> three.js)
  const put = (mesh, k, slot) => { mesh.setMatrixAt(k, mtx); mesh.geometry.getAttribute('aSlot').array[k] = slot; if (debug) mesh.setColorAt(k, col.setHex(COLOURS[((slot % 4) + 4) % 4])); };
  // a point of the floor plan in the picture (0..1, top-left origin; through the lens when there is one), or null behind the camera
  function toPic(p, plan) {
    setV(pj, p).project(camera);
    if (pj.z > 1 || pj.z < -1) return null;
    let u = 0.5 + pj.x / 2, v = 0.5 - pj.y / 2;
    if (plan) [u, v] = LN.pictureUV(plan.a1, plan.a2, [plan.aspect, 1], u, v);
    return [u, v];
  }
  // a player's headset is in mixed reality (createApp puts xr in the menus' info); no word yet counts as yes
  const inXR = (slot) => { const m = feed.sample('menus', slot), i = m && m.data && m.data.info; return !i || i.xr !== false; };

  function update(mode, ctx = {}) {
    stats.players = 0; stats.proxies = 0; stats.seen = 0; stats.people = 0;
    if (mode === 'none' || !ctx.solved) { group.visible = false; return; }
    const t = feed.serverNow(), at = t === null ? undefined : t - (ctx.delayMs || 0), grow = mode === 'ml' ? BP.GROW_ML : BP.GROW_CRUDE;
    const mask = mode === 'ml' && ctx.mask && ctx.mask.ready && ctx.mask.texture && ctx.mask.owners ? ctx.mask : null, plan = ctx.lensPlan && ctx.lensPlan.distort ? ctx.lensPlan : null;
    pool.n = 0;
    const heads = [];                                                // (in ml mode: each player's eyes and wrists in the picture, for the pairing)
    camera.getWorldDirection(fw);
    const tanV = Math.tan((camera.fov * Math.PI) / 360);
    for (const p of feed.players()) {
      const age = feed.age('presence', p.slot);
      if (age === null || age > STALE || !inXR(p.slot)) continue;
      const pr = feed.sample('presence', p.slot, at);
      if (!pr || !pr.data) continue;
      const h = pr.data.head;
      if (mask) {
        const e = toPic([h[0], h[1], h[3]], plan), d = setV(pa, [h[0], h[1], h[3]]).sub(camera.position).dot(fw);
        if (!e || !(d > 0.2)) continue;
        const hands = [];
        for (const s of pr.data.sources || []) { if (s.foot) continue; const w = s.joints ? s.joints[0] : s.points && s.points[0] ? [s.points[0].x, s.points[0].y, s.points[0].z] : null; const hp = w && toPic(w, plan); if (hp) hands.push(hp); }
        heads.push({ slot: p.slot, head: e, hands, perM: 1 / (2 * tanV * d), eye: [h[0], h[1], h[3]] });
      }
      const n0 = pool.n, n = BP.buildInto(pool, h, pr.data.sources, { grow });
      if (!n) continue;
      for (let k = n0; k < pool.n; k++) owner[k] = p.slot;
      stats.players++;
    }
    // ml: which person in the picture is which player
    owners.fill(-1);
    let nf = 0;
    if (mask) {
      const poses = mask.poses || [];
      stats.people = poses.filter(Boolean).length;
      const pairs = PM.match(heads, poses, plan ? plan.aspect : camera.aspect);
      for (const [i, slot] of pairs) {
        if (i + 1 > MAXP) continue;
        owners[i + 1] = slot; stats.seen++;
        const pl = heads.find((x) => x.slot === slot);
        if (!pl || nf >= MAX_FILLS) continue;
        // the fill: facing the camera, just in front of the eyes, from above the head to below the floor
        setV(pa, pl.eye); dir.subVectors(pa, camera.position); const dist = dir.length(); dir.multiplyScalar(1 / dist);
        mid.copy(camera.position).addScaledVector(dir, Math.max(0.2, dist - FILL_FRONT));
        mtx.compose(mid, camera.quaternion, sc.set(FILL_W, 2 * (pl.eye[2] + 0.35), 1)); put(fills, nf++, slot);
      }
    }
    let ns = 0, nt = 0;
    for (let k = 0; k < pool.n; k++) {
      const it = pool.items[k], slot = owner[k];
      setV(pa, it.a); if (ns < MAX_SPHERES) { mtx.compose(pa, one, sc.set(it.r, it.r, it.r)); put(spheres, ns++, slot); }
      if (it.kind === 'capsule') {
        setV(pb, it.b); if (ns < MAX_SPHERES) { mtx.compose(pb, one, sc.set(it.r, it.r, it.r)); put(spheres, ns++, slot); }
        dir.subVectors(pb, pa); const len = dir.length();
        if (len > 1e-4 && nt < MAX_TUBES) { mid.addVectors(pa, pb).multiplyScalar(0.5); q.setFromUnitVectors(up, dir.multiplyScalar(1 / len)); mtx.compose(mid, q, sc.set(it.r, len, it.r)); put(tubes, nt++, slot); }
      }
    }
    stats.proxies = pool.n;
    spheres.count = ns; tubes.count = nt; fills.count = mask ? nf : 0;
    for (const m of meshes) { m.instanceMatrix.needsUpdate = true; m.geometry.getAttribute('aSlot').needsUpdate = true; }
    if (debug) { meshes.forEach((m, i) => { if (m.instanceColor) m.instanceColor.needsUpdate = true; wire[i].count = m.count; }); }
    // the material: depth only, trimmed by each person's mask once there is one; the dim's covers while the dim covers people
    const cov = covers && dim.over ? covers : null;
    const mat = mask ? (cov ? cov.ml : ml) : (cov ? cov.crude : crude), order = cov ? -102 : -100;     // (before the room's dim and the relit walls: dim3d.js)
    for (const m of meshes) { if (m.material !== mat) m.material = mat; m.renderOrder = order; }
    if (mask) {
      renderer.getDrawingBufferSize(dbs);
      if (plan) U.uViewport.value.set(Math.min(4096, Math.max(2, Math.round(dbs.x * plan.m))), Math.min(4096, Math.max(2, Math.round(dbs.y * plan.m))));      // (lenspass.js: the target's size)
      else U.uViewport.value.copy(dbs);
      U.uLensOn.value = plan ? 1 : 0; U.uA1.value = plan ? plan.a1 : 0; U.uA2.value = plan ? plan.a2 : 0; U.uM.value = plan ? plan.m : 1; U.uSize.value.set(plan ? plan.aspect : 1, 1);
      U.uMask.value = mask.texture; U.uWho.value = mask.owners; U.uThreshold.value = Number.isFinite(mask.threshold) ? mask.threshold : THRESHOLD;
    }
    group.visible = ns > 0 || nt > 0;
  }

  function dispose() { scene.remove(group); for (const g of [sphereGeo, tubeGeo, fillGeo]) g.dispose(); crude.dispose(); ml.dispose(); if (covers) { covers.crude.dispose(); covers.ml.dispose(); } for (const m of meshes) m.dispose(); }
  return { update, dispose, stats, get box() { return null; }, group, uniforms: U };
}
