// Lookout MR: the birds' bodies (DESIGN.md section 8). Procedural, low-poly, one vertex-coloured material for every bird.
// Copy to apps/lookout/look/birds3d.js. Replaces simulator/view/scene.js makeBird() in the MR app (and can in the simulator).
//
//   birdParts(THREE, sp, male)  -> { body, head, wing, tail, beak, eye, leg } BufferGeometries for one species (cache per sp+sex),
//                                  in metres, feet at the origin, facing +z. Plumage is in the vertex colours.
//   makeBird(THREE, sp, male, mat) -> a Group with the userData that scene.js animateBird() expects
//                                  ({ body, head, wings: [l, r], legs: [l, r], tail, s, spId }), so it is a drop-in replacement.
//   birdMaterial(THREE)         the one material (MeshStandard, vertexColors, roughness 0.85)
//   PROPORTIONS                 per-species shape (plumpness, head size, tail length, beak), on top of the core's look colours
//
// For 30 birds on Quest: build an InstancedMesh per (species, part) from birdParts() and write each bird's part matrices
// (DESIGN.md 8.3). makeBird() is the simple path for the desktop and the look-dev page.
const P0 = { fat: 1, head: 1, tail: 1, beak: 1, beakW: 1, legs: 1, crest: 0 };
export const PROPORTIONS = {
  greattit: { fat: 1.0, head: 1.0, tail: 1.05, beak: 0.9 },
  bluetit: { fat: 1.08, head: 1.06, tail: 0.85, beak: 0.7 },
  coaltit: { fat: 1.04, head: 1.08, tail: 0.75, beak: 0.75 },
  sparrow: { fat: 1.08, head: 1.02, tail: 0.95, beak: 1.0, beakW: 1.4 },
  chaffinch: { fat: 0.96, head: 0.95, tail: 1.1, beak: 1.0, beakW: 1.2 },
  goldfinch: { fat: 1.0, head: 1.0, tail: 0.85, beak: 1.25, beakW: 1.1 },
  robin: { fat: 1.15, head: 1.04, tail: 0.95, beak: 0.85, legs: 1.5 },
  nuthatch: { fat: 1.0, head: 1.0, tail: 0.6, beak: 1.7 },
  greenfinch: { fat: 1.08, head: 1.05, tail: 0.85, beak: 1.1, beakW: 1.5 },
  blackbird: { fat: 0.95, head: 0.92, tail: 1.25, beak: 1.3, legs: 1.3 },
  dove: { fat: 1.05, head: 0.7, tail: 1.3, beak: 0.8, legs: 0.8 },
};

const C = (THREE, hex) => new THREE.Color(hex);
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// paint every vertex of a geometry with fn(x, y, z) -> THREE.Color (in the geometry's own frame, before it is placed)
function paint(THREE, geo, fn) {
  const p = geo.attributes.position, col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const c = fn(p.getX(i), p.getY(i), p.getZ(i)); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}
// a sphere pushed into a shape: (x, y, z) on the unit sphere -> the new point
function blob(THREE, seg, ring, fn) {
  const g = new THREE.SphereGeometry(1, seg, ring), p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.set(p.getX(i), p.getY(i), p.getZ(i)); fn(v); p.setXYZ(i, v.x, v.y, v.z); }
  g.computeVertexNormals();
  return g;
}

export function birdMaterial(THREE) { return new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 }); }

const cache = new Map();
export function birdParts(THREE, sp, male = true) {
  const key = sp.id + (male ? 'm' : 'f');
  if (cache.has(key)) return cache.get(key);
  const pr = { ...P0, ...(PROPORTIONS[sp.id] || {}) };
  let k = { ...sp.look };
  if (sp.id === 'sparrow' && !male) k = { ...k, head: 0x8f7458, cheek: 0xc8b79a, bib: null, back: 0x8f6a44 };
  if (sp.id === 'chaffinch' && !male) k = { ...k, head: 0x8f8a74, cheek: 0xb9ae94, belly: 0xc8bea8, back: 0x8a8068 };
  const col = (h) => C(THREE, h ?? 0x808080), back = col(k.back), belly = col(k.belly), head = col(k.head), cheek = col(k.cheek ?? k.head), wing = col(k.wing);
  const face = k.face != null ? col(k.face) : null, stripe = k.stripe != null ? col(k.stripe) : null, bib = k.bib != null && male ? col(k.bib) : null;
  const bar = k.bar != null ? col(k.bar) : null, collar = k.collar != null ? col(k.collar) : null, beakC = col(k.beak);
  const dark = wing.clone().multiplyScalar(0.55), mixed = (a, b, t) => a.clone().lerp(b, t);

  // body: an egg, fuller at the breast, tapering to the tail; 7 cm long for a 14 cm bird before the species' fat
  const bw = 0.021 * pr.fat, bh = 0.024 * pr.fat, bl = 0.036;
  const body = blob(THREE, 18, 12, (v) => {
    const z = v.z, rear = z < 0 ? 1 + 0.42 * z : 1 + 0.08 * z;          // taper towards the tail
    const breast = z > 0 && v.y < 0.2 ? 1 + 0.12 * z : 1;                // the breast pushes forward
    v.set(v.x * bw * rear, v.y * bh * rear * breast, v.z * bl * (z > 0 ? 0.95 : 1.05));
  });
  paint(THREE, body, (x, y, z) => {
    const up = smooth(-0.004, 0.008, y + 0.004 * z / bl);                // back above, belly below, a soft line
    let c = mixed(belly, back, up);
    if (face && sp.id === 'robin' && z > 0 && y > -0.012) c = mixed(c, face, smooth(0.0, 0.012, z) * (1 - up * 0.6));   // the red breast
    if (stripe && sp.id === 'greattit' && Math.abs(x) < 0.0045 + 0.002 * (y / bh) && y < 0.004 && z > -0.02) c = stripe.clone();  // the tie
    if (sp.id === 'greattit' && Math.abs(x) < 0.006 && y < 0.004 && z > -0.02 && stripe == null && bib) c = bib.clone();
    if (collar && z > 0.01 && y > 0.008) c = mixed(c, collar, 0.85);
    return c;
  });
  body.translate(0, 0.034, 0);

  // head: slightly flattened sphere, a cap, cheeks, a face mask, a bib under the beak; centred on its pivot
  const hr = 0.0175 * pr.head;
  const headG = blob(THREE, 16, 12, (v) => { v.set(v.x * hr, v.y * hr * 0.94, v.z * hr * 1.05 + (v.z > 0 ? 0.002 : 0)); });
  paint(THREE, headG, (x, y, z) => {
    const u = y / hr, s = Math.abs(x) / hr, f = z / hr;
    let c = head.clone();
    if (cheek && s > 0.45 && u < 0.35 && u > -0.55 && f > -0.55) c = cheek.clone();
    if (face && sp.id !== 'robin' && f > 0.45 && u > -0.45 && u < 0.45) c = face.clone();                       // goldfinch red, bullfinch-style masks
    if (face && sp.id === 'robin' && (f > 0.3 || u < -0.2) && u < 0.25) c = face.clone();                         // the robin's orange face
    if (stripe && sp.id !== 'greattit' && s > 0.6 && Math.abs(u - 0.05) < 0.14 && f > -0.6) c = stripe.clone();  // the nuthatch's eye-stripe
    if (bib && u < -0.35 && f > 0.1) c = bib.clone();                                                             // a male sparrow's bib
    if (sp.id === 'greattit' && u < -0.3 && f > -0.2) c = head.clone();                                            // black throat into the tie
    return c;
  });

  // a wing: a flattened, pointed paddle; the bar across it, the primaries darker at the tip
  const wl = 0.042, ww = 0.004, wh = 0.0155 * pr.fat;
  const wingG = blob(THREE, 10, 8, (v) => { const tip = v.z < 0 ? 1 + 0.5 * v.z : 1; v.set(v.x * ww, v.y * wh * tip, v.z * wl * 0.5 - wl * 0.38); });
  paint(THREE, wingG, (x, y, z) => {
    const t = (-z) / wl;                                                  // 0 at the shoulder, ~0.9 at the tip
    let c = mixed(mixed(back, wing, smooth(0.05, 0.3, t)), dark, smooth(0.5, 0.9, t));   // coverts like the back, primaries dark
    if (bar && Math.abs(t - 0.32) < 0.05) c = bar.clone();
    if (sp.id === 'goldfinch' && t > 0.22 && t < 0.4) c = C(THREE, 0xf2c81e);   // the gold band
    return c;
  });

  // the tail: a thin fan going back and a little down
  const tl = 0.05 * pr.tail;
  const tailG = new THREE.BoxGeometry(0.011, 0.0025, tl, 2, 1, 3); const tp = tailG.attributes.position;
  for (let i = 0; i < tp.count; i++) { const z = tp.getZ(i); tp.setX(i, tp.getX(i) * (1 + 0.6 * (-z / tl + 0.5))); }
  tailG.translate(0, 0, -tl / 2); tailG.computeVertexNormals();
  paint(THREE, tailG, () => dark.clone());

  // beak, eye (black with a highlight), leg
  const bkl = 0.0105 * pr.beak, bkr = 0.0042 * pr.beakW;
  const beakG = new THREE.ConeGeometry(bkr, bkl, 8); beakG.rotateX(Math.PI / 2); beakG.translate(0, -0.002, hr * 1.02 + bkl / 2 - 0.002);
  paint(THREE, beakG, () => beakC.clone());
  const eyeG = new THREE.SphereGeometry(0.0028, 8, 6); paint(THREE, eyeG, () => C(THREE, 0x0b0b0b));
  const legG = new THREE.CylinderGeometry(0.0011, 0.0013, 0.018 * pr.legs, 5); legG.translate(0, 0.009 * pr.legs, 0);
  paint(THREE, legG, () => C(THREE, sp.id === 'blackbird' ? 0x4a3a2a : 0x7a6a5a));
  const parts = { body, head: headG, wing: wingG, tail: tailG, beak: beakG, eye: eyeG, leg: legG, hr, pr, bh };
  cache.set(key, parts);
  return parts;
}

export function makeBird(THREE, sp, male, mat) {
  const P = birdParts(THREE, sp, male), s = sp.len / 14;
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); body.scale.setScalar(s);
  const mesh = (g) => { const m = new THREE.Mesh(g, mat); m.castShadow = true; return m; };
  body.add(mesh(P.body));
  const head = new THREE.Group(); head.position.set(0, 0.034 + P.bh * 0.82, 0.024); body.add(head);
  head.add(mesh(P.head), mesh(P.beak));
  const shine = new THREE.MeshBasicMaterial({ color: 0xffffff });
  for (const sx of [-1, 1]) {
    const e = mesh(P.eye); e.position.set(sx * P.hr * 0.72, P.hr * 0.18, P.hr * 0.55); head.add(e);
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.0008, 4, 3), shine); h.position.set(sx * P.hr * 0.8, P.hr * 0.28, P.hr * 0.66); head.add(h);
  }
  const tail = mesh(P.tail); tail.position.set(0, 0.031, -0.028); tail.rotation.x = -0.22; body.add(tail);   // a little down from the body's line
  const wings = [];
  for (const sx of [-1, 1]) {
    const pivot = new THREE.Group(); pivot.position.set(sx * 0.0155 * P.pr.fat, 0.046, 0.012); body.add(pivot);
    const w = mesh(P.wing); w.rotation.set(-0.26, 0, -sx * 0.1); pivot.add(w); wings.push(pivot);   // folded along the body, the top tucked in
  }
  const legs = [];
  for (const sx of [-1, 1]) { const l = mesh(P.leg); l.position.set(sx * 0.006, 0, 0.006); body.add(l); legs.push(l); }
  root.userData = { body, head, wings, legs, tail, s, spId: sp.id };
  return root;
}
