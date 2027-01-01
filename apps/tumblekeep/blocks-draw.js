// Draws the blocks (models/blocks.glb, made in Blender by models/blocks.py): sleeping stone faces, one on each side. A fixed one opens its eyes and cracks as it is worn, and falls into pieces; its foot stays. A loose one
// never breaks. And the moss bed and the swinging trunk (models/extras.glb, made by models/extras.py), and the ramp (models/ramp.glb, models/ramp.py). Everything comes from the shared state (Rule 1): how much of a block is left, and that its ruins are there. THREE is handed in. A block's own frame: x its thin way, about its middle (rules.js BLOCK).
//   const blocks = createBlocks(THREE, root);
//   blocks.make(kind: 'fixed' | 'loose' | 'foot' | 'moss' | 'trunk' | 'ramp' | 'ruin' (a trunk's), side, small: as it is in a hand) -> a thing to place, plain boxes until the model is there;  blocks.look(o, how): 'side' | 'dim' (its side cannot pay) | 'refused' (red)
//   blocks.wear(o, left: 0..127) -> true when it got worse;  blocks.fall(o, from: { x, z } | null, now): the block o (or the ramp) has just been broken, pushed that way;  blocks.update(now)
//   const p = createPair(THREE, make: (side) -> a thing as blocks.make() makes it);  p.mesh;  p.set([side 0's place (a Matrix4) or null, side 1's], [side 0 cannot pay for it, side 1]);  p.look(): once a frame
//     what stands on both sides' trays and stands and never changes its shape: one mesh for both, one draw call
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const T = window.TUMBLE, GLOW = window.APP.SIDES.map((s) => s.glow), COLOUR = window.APP.SIDES.map((s) => s.colour);
const STAGES = { fixed: [[126, 'whole'], [64, 'cracked'], [0, 'worn']], moss: [[126, 'moss'], [64, 'moss_2'], [0, 'moss_1']], trunk: [[115, 'trunk'], [89, 'trunk_1'], [64, 'trunk_2'], [38, 'trunk_3'], [0, 'trunk_4']], ramp: [[115, 'slab'], [89, 'slab_1'], [64, 'slab_2'], [38, 'slab_3'], [0, 'slab_4']] };                                    // (from how much on)
const FALL = { G: 2.2, LIE: 1.4, GO: 1.0, PUSH: 0.16, OUT: 4, UP: 0.14 };                       // the pieces: how fast they come down (slow, they are giants' things), how long they lie there and take to go (s), their speeds (m/s; OUT: for each m off the middle)

// ---- what blows do to a trunk and its frame, one stage for each fifth, made from the model's own two shapes when it loads: dark cracks laid on the bark and the stone, bites out of the beam, and at last a rope torn through (how crooked it then hangs: trunk.js hungAt)
// cracks: on the trunk as [[how far along it, which way round it (degrees, 90: up)], ...], on the frame as [[across the road, up], ...] on both its faces; bites out of its top: [across the road, half as wide, how deep]; each stage has those of the ones before it as well
const BLOWS = [
  { log: [[[-0.012, 20], [-0.006, 50], [-0.008, 80], [0.001, 105], [-0.002, 140]]], frame: [[[0.012, 0.064], [0.0095, 0.0605], [0.0125, 0.0575], [0.0105, 0.053]]] },
  { log: [[[0.015, 160], [0.009, 130], [0.011, 95], [0.004, 60], [0.008, 25]]], frame: [[[0.0425, 0.052], [0.046, 0.0475], [0.044, 0.042], [0.049, 0.037], [0.0475, 0.031]]], bite: [[0.012, 0.009, 0.0045]] },
  { log: [[[-0.027, 30], [-0.0235, 70], [-0.0265, 110], [-0.022, 150]]], frame: [[[-0.019, 0.064], [-0.0215, 0.06], [-0.0185, 0.0575], [-0.021, 0.053]], [[-0.05, 0.05], [-0.0455, 0.045], [-0.048, 0.04], [-0.043, 0.034], [-0.0445, 0.028]]], bite: [[-0.02, 0.01, 0.0055]] },
  { log: [[[0.028, 20], [0.0225, 60], [0.0265, 100], [0.021, 145]]], frame: [[[0.03, 0.064], [0.0265, 0.06], [0.029, 0.0565], [0.0255, 0.053]]], bite: [[0.051, 0.012, 0.0095]] }], DARK = 0x14110e;
function blows(THREE, all) {
  const ray = new THREE.Raycaster(), skin = new THREE.MeshBasicMaterial(), V = (...a) => new THREE.Vector3(...a);
  // ribbons on the shape `geo` where rays from the points `from` to `to` meet it
  const cracks = (geo, lines) => {
    const solid = new THREE.Mesh(geo, skin), P = [], I = []; for (const { pts, w } of lines) {
      const fine = pts.flatMap((p, i) => (i ? [0.34, 0.67, 1].map((f) => p.map((v, j) => v.clone().lerp(pts[i - 1][j], 1 - f))) : [p])), hit = fine.map(([from, to]) => { ray.set(from, to.clone().sub(from).normalize()); return ray.intersectObject(solid)[0]; }).filter(Boolean); if (hit.length < 2) continue; const at = P.length / 3;
      hit.forEach((h, i) => { const along = hit[Math.min(hit.length - 1, i + 1)].point.clone().sub(hit[Math.max(0, i - 1)].point), n = h.face.normal, side = n.clone().cross(along).normalize().multiplyScalar(w * (i && i < hit.length - 1 ? 0.5 + 0.5 * Math.abs(Math.sin(i * 2.4)) : 0.05)); for (const s of [1, -1]) P.push(...h.point.clone().addScaledVector(n, 0.0004).addScaledVector(side, s).toArray()); if (i) { const k = at + 2 * i; I.push(k - 2, k - 1, k, k, k - 1, k + 1); } });
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); return g;
  };
  const bitten = (geo, bites) => { const g = geo.clone(), p = g.attributes.position; for (let i = 0; i < p.count; i++) for (const [y, wide, deep] of bites) { const d = (-p.getZ(i) - y) / wide; if (Math.abs(d) < 1) p.setY(i, Math.min(p.getY(i), 0.0625 - deep * (1 - d * d) * (0.8 + 0.4 * Math.abs(Math.sin(i * 7.1))))); } return g; };      // (only ever lower: bits of its top are gone)
  const torn = (geo) => { const g = geo.clone(), p = g.attributes.position, c = V(), I = g.index.array, keep = []; for (let i = 0; i < I.length; i += 3) { c.set(0, 0, 0); for (let j = 0; j < 3; j++) c.add(V().fromBufferAttribute(p, I[i + j])); c.divideScalar(3); if (!(c.x > 0 && c.y > -0.025 && c.y < -0.009)) keep.push(I[i], I[i + 1], I[i + 2]); } g.setIndex(keep); return g; };
  BLOWS.forEach((_, n) => {
    const done = BLOWS.slice(0, n + 1), all_ = (k) => done.flatMap((s) => s[k] || []), log = n < 2 ? all.trunk : n < 3 ? all.trunk_worn : torn(all.trunk_worn), frame = bitten(all.frame, all_('bite'));
    all[`trunk_${n + 1}`] = log; all[`frame_${n + 1}`] = frame; const round = (x, a) => [V(x, -T.TRUNK.ROPE + 0.02 * Math.sin((a * Math.PI) / 180), 0.02 * Math.cos((a * Math.PI) / 180)), V(x, -T.TRUNK.ROPE, 0)];
    all[`trunk_${n + 1}_cracks`] = cracks(log, all_('log').flatMap((l) => [0, 180].map((e) => ({ w: 0.001, pts: l.map(([x, a]) => round(e ? -x : x, a + e)) })))); all[`frame_${n + 1}_cracks`] = cracks(frame, all_('frame').flatMap((l) => [1, -1].map((s) => ({ w: 0.0007, pts: l.map(([y, z]) => [V(s * 0.03, z, -y), V(0, z, -y)]) }))));
  });
}

export function createPair(THREE, make) {
  const from = make(0), mesh = new THREE.InstancedMesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial(), 2), tint = new THREE.Color(), plain = new THREE.Color(0x777777); mesh.count = 0; mesh.visible = false;
  let skin = null, at = [null, null], dim = [false, false];
  // its parts joined, once they are loaded (plain boxes until then). The colour of each one is that of its light, not of its stone (as the owls': owl-draw.js); without any it is dark
  function look() {
    if (skin && skin.map) return; let now = null; const parts = []; from.traverse((o) => { if (o.isMesh) { now = o.material; parts.push(o); } }); if (!now || now === skin) return; skin = now;
    from.updateMatrixWorld(true); mesh.geometry.dispose(); mesh.geometry = mergeGeometries(parts.map((o) => { const g = new THREE.BufferGeometry(); for (const n of ['position', 'normal', 'uv']) g.setAttribute(n, o.geometry.attributes[n].clone()); g.setIndex(o.geometry.index.clone()); return g.applyMatrix4(o.matrixWorld); }));
    const m = mesh.material = skin.clone(); if (skin.map) { m.emissive.set(0xffffff); m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `if (vColor.r + vColor.g + vColor.b < 0.001) diffuseColor.rgb *= ${plain.r.toFixed(6)};`).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vColor;'); }; } else m.color.set(0xffffff);
    show();
  }
  function show() {
    let n = 0; at.forEach((m, k) => { if (!m) return; mesh.setMatrixAt(n, m); mesh.setColorAt(n++, skin && skin.map ? tint.set(dim[k] ? 0 : GLOW[k]) : tint.set(COLOUR[k])); });
    mesh.count = n; mesh.visible = !!skin && n > 0; if (!mesh.visible) return; mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true; mesh.computeBoundingSphere();
  }
  return { mesh, look, set(at_, dim_) { if (at_ === at && dim_[0] === dim[0] && dim_[1] === dim[1]) return; at = at_; dim = dim_; show(); } };
}

export function createBlocks(THREE, root) {
  const waiting = [], falling = [], half = T.BLOCK.fixed[2] / 2, rnd = (i, j) => { const x = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return x - Math.floor(x); }; let part = null, bits = [], looks = null, extra = null, skins = null, ramp = null;
  const paints = (m) => { const look = (o) => Object.assign(m.clone(), o); return { side: GLOW.map((g) => look({ emissive: new THREE.Color(g), emissiveIntensity: 1.3 })), dim: look({ emissive: new THREE.Color(0), color: new THREE.Color(0x777777) }), refused: look({ emissive: new THREE.Color(0xff2010), emissiveIntensity: 1.5, color: new THREE.Color(0xff5a4a) }) }; };
  const plain = new THREE.BoxGeometry(1, 1, 1), stone = COLOUR.map((color) => new THREE.MeshStandardMaterial({ color, roughness: 0.9 }));
  new GLTFLoader().loadAsync(new URL('models/blocks.glb', import.meta.url).href).then(({ scene }) => {
    part = {}; scene.updateMatrixWorld(true); scene.traverse((o) => { if (o.isMesh) part[o.name] = o; }); bits = Object.keys(part).filter((n) => /^bit\d/.test(n)).sort().map((n) => part[n]);
    looks = paints(part.whole.material);
    for (const o of waiting.splice(0)) dress(o);
  }, (e) => console.error('tumblekeep: the blocks did not load', e));
  new GLTFLoader().loadAsync(new URL('models/extras.glb', import.meta.url).href).then(({ scene }) => {
    const all = {}; scene.updateMatrixWorld(true); scene.traverse((o) => { if (o.isMesh) all[o.name] = o.geometry.applyMatrix4(o.matrixWorld); if (o.isMesh && !skins) skins = paints(o.material); }); blows(THREE, all); extra = all; for (const o of late.splice(0)) fill(o);
  }, (e) => console.error('tumblekeep: the moss bed and the trunk did not load', e));
  // the ramp: its slab turns about its hinge; its fingers are drawn out of the road with it (their feet stay where they are): one shape for that, `up`
  new GLTFLoader().loadAsync(new URL('models/ramp.glb', import.meta.url).href).then(({ scene }) => {
    const all = {}, R = T.RAMP; let skin = null; scene.updateMatrixWorld(true); scene.traverse((o) => { if (o.isMesh) { all[o.name] = o.geometry.applyMatrix4(o.matrixWorld); skin ||= paints(o.material); } });
    const p = all.fist.attributes.position, up = p.clone(), c = Math.cos(R.UP - R.REST), s = Math.sin(R.UP - R.REST); for (let i = 0; i < p.count; i++) { const x = p.getX(i) - R.FOOT, y = p.getY(i), t = Math.max(0, Math.min(1, y / 0.009)), w = t * t * (3 - 2 * t); up.setXYZ(i, w * (x * c - y * s - x), w * (x * s + y * c - y), 0); }
    all.fist.morphAttributes.position = [up]; all.fist.morphTargetsRelative = true; ramp = { ...all, skin }; for (const o of lateRamps.splice(0)) fillRamp(o);
  }, (e) => console.error('tumblekeep: the ramp did not load', e));
  const lateRamps = [], SMALL = T.HELD.ramp[1] / T.BLOCK.ramp[1];
  function fillRamp(o) {
    const b = o.userData.block, m = ramp.skin[b.how][b.side] || ramp.skin[b.how], g = new THREE.Group(); o.clear(); b.hung = new THREE.Mesh(ramp[b.stage], m); b.hung.position.x = T.RAMP.FOOT; b.fist = new THREE.Mesh(ramp.fist, m); b.fist.frustumCulled = false; g.add(b.hung, b.fist); o.add(g);
    if (b.small) { g.scale.setScalar(SMALL); g.position.y = -T.HELD.ramp[2] / 2; } swing(o, b.angle === undefined ? T.RAMP.REST : b.angle);
  }
  // the moss bed and the trunk: a group with its meshes in it (the trunk swings about the point it hangs from); in a hand and on the stand (selector-draw.js) the bed is a small roll, and the trunk small, on a bit of road
  const dark = new THREE.MeshBasicMaterial({ color: DARK, side: THREE.DoubleSide }), late = [], H = T.HELD, HALF = H.trunk[1] / T.BLOCK.trunk[1];
  function fill(o) {
    const b = o.userData.block, m = skins[b.how][b.side] || skins[b.how]; o.clear(); const put = (n) => { const x = new THREE.Mesh(extra[n], m); o.add(x); return x; };
    if (b.kind === 'ruin') return void put('ruin'); if (b.kind === 'moss') return void (b.small ? put('moss_roll').scale.setScalar(H.moss[1] / 0.05) : put(b.stage));
    const worn = b.stage.slice(5), hung = new THREE.Group(); put(`frame${worn}`); hung.add(new THREE.Mesh(extra[b.stage], m)); hung.position.y = T.TRUNK.TOP; o.add(hung); b.hung = hung; swing(o, b.angle || 0); if (worn) { hung.add(new THREE.Mesh(extra[`trunk${worn}_cracks`], dark)); o.add(new THREE.Mesh(extra[`frame${worn}_cracks`], dark)); } if (b.small) { put('base'); for (const x of o.children) { x.scale.setScalar(HALF); x.position.y = (x === hung ? T.TRUNK.TOP : 0) * HALF - (T.TRUNK.HIGH * HALF - H.trunk[2] / 2); } }
  }
  function swing(o, a) { const b = o.userData.block; b.angle = a; if (b.fist) { b.hung.rotation.z = a; b.fist.morphTargetInfluences[0] = (a - T.RAMP.REST) / (T.RAMP.UP - T.RAMP.REST); } else if (b.hung) { const q = T.hungAt(a, b.left === undefined ? 1 : b.left / 127); b.hung.quaternion.set(q[0], q[2], -q[1], q[3]); } }

  function dress(o) { const { stage, side, how } = o.userData.block; o.geometry = part[stage].geometry; o.scale.setScalar(1); o.material = looks[how][side] || looks[how]; }
  function make(kind, side, small = false) {
    if (kind === 'ramp') { const o = new THREE.Group(); o.userData.block = { kind, stage: 'slab', side, how: 'side', small }; if (ramp) fillRamp(o); else lateRamps.push(o); return o; }
    if (kind === 'moss' || kind === 'trunk' || kind === 'ruin') { const o = new THREE.Group(); o.userData.block = { kind, stage: kind, side, how: 'side', small }; if (extra) fill(o); else late.push(o); return o; }
    const o = new THREE.Mesh(plain, stone[side]), s = T.BLOCK[kind] || [T.BLOCK.fixed[0], T.BLOCK.fixed[1], 0.004]; o.userData.block = { kind, stage: kind === 'fixed' ? 'whole' : kind, side, how: 'side' };
    if (part) dress(o); else { o.scale.set(s[0], s[2], s[1]); waiting.push(o); } return o;
  }
  function look(o, how) { const b = o.userData.block; if (b.how !== how) { b.how = how; again(o); } }
  function again(o) { if (o.userData.block.kind === 'ramp') { if (ramp) fillRamp(o); } else if (o.isMesh ? part : extra) (o.isMesh ? dress : fill)(o); }
  function wear(o, left) { const b = o.userData.block, was = b.stage, first = b.left === undefined; b.left = left; b.stage = STAGES[b.kind].find(([n]) => left >= n)[1]; if (b.stage !== was) again(o); return b.stage !== was && !first; }

  // the pieces start where they are in the block and move in its frame (y up off the road): each has one flight, a little hop of its own, and then lies there until it is gone
  function fall(o, from, now) {
    if (!part) return; const g = new THREE.Group(); g.position.copy(o.position); g.quaternion.copy(o.quaternion); if (o.userData.block.kind !== 'fixed') g.position.y += half; root.add(g);
    const way = from ? new THREE.Vector3(o.position.x - from.x, 0, o.position.z - from.z).normalize().applyQuaternion(o.quaternion.clone().invert()).multiplyScalar(FALL.PUSH) : new THREE.Vector3(), n = o.id;
    const list = bits.map((b, j) => {
      const m = new THREE.Mesh(b.geometry, looks.side[0]); m.position.copy(b.position); g.add(m); b.geometry.computeBoundingSphere();
      const p = b.position, up = FALL.UP * (0.3 + rnd(j, 2)), k = (p.y + half) / (2 * half), v = new THREE.Vector3(way.x * (0.4 + k) + p.x * FALL.OUT + (rnd(j, 3) - 0.5) * 0.05, up, way.z * (0.4 + k) + p.z * FALL.OUT + (rnd(j, 4) - 0.5) * 0.05);
      const drop = Math.max(0, p.y + half - b.geometry.boundingSphere.radius * 0.45), land = (up + Math.sqrt(up * up + 2 * FALL.G * drop)) / FALL.G;
      return { m, p, v, land, axis: new THREE.Vector3(rnd(j, 5) - 0.5, rnd(j, 6) - 0.5, rnd(j, 7) - 0.5).normalize(), spin: 3 + 6 * rnd(j, 8) };
    });
    falling.push({ g, list, t0: now, n });
  }
  function update(now) {
    for (const f of falling.slice()) {
      const t = (now - f.t0) / 1000; let left = false;
      for (const { m, p, v, land, axis, spin } of f.list) {
        const a = Math.min(t, land), roll = t > land ? 0.12 * (1 - Math.exp(-(t - land) * 8)) : 0, s = 1 - Math.max(0, Math.min(1, (t - land - FALL.LIE) / FALL.GO)); left ||= s > 0; m.visible = s > 0; if (!m.visible) continue;
        m.position.set(p.x + v.x * (a + roll), p.y + v.y * a - (FALL.G * a * a) / 2 - (1 - s) * 0.003, p.z + v.z * (a + roll)); m.quaternion.setFromAxisAngle(axis, spin * (a + roll)); m.scale.setScalar(s);
      }
      if (!left) { root.remove(f.g); falling.splice(falling.indexOf(f), 1); }
    }
  }
  return { make, look, wear, swing, fall, update };
}
