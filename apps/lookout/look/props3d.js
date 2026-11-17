// Lookout MR: the things you use with your hands, the console, the 15" phone, the waiting branch and the garden portal
// (DESIGN.md section 4). An ES module; THREE and the materials (look.js materials()) are handed in. Copy to apps/lookout/look/props3d.js.
// Every builder returns a THREE.Group in metres, y up, standing on y = 0 (or centred, where it says so), with userData for the app:
//   grip: where a pinch holds it (local), size: the Body's box [x, y, z] for physics, and any moving parts by name.
// Sizes are real (DESIGN.md 4.1 has the table). Triangle counts are kept low on purpose: about 200-1500 each.
import { PAL } from './look.js';
import { KNOB, LEVER } from './console-face.js';

const box = (T, w, h, d, m) => new T.Mesh(new T.BoxGeometry(w, h, d), m);
const cyl = (T, r0, r1, h, m, seg = 20, open = false) => new T.Mesh(new T.CylinderGeometry(r0, r1, h, seg, 1, open), m);
const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };
const shadowAll = (g) => { g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); return g; };
function rand(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function roundedRect(T, w, h, r) {
  const s = new T.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}
function canvasTex(T, w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.anisotropy = 4; if ('colorSpace' in t) t.colorSpace = T.SRGBColorSpace; return t; }

// ---------------------------------------------------------------- the world console (DESIGN.md 5)
// Centred on its glass; the group's origin is the face centre, the face tilted 30 deg towards +z (the players).
// userData: face (the lit plane: its material.map is the drawConsole canvas), knob, lever, cover (hinge at its top edge),
// faceToLocal(u, v): layout units (1024 x 683) to the group's local point on the glass (for fingertips and the 3D knob).
export function consoleBody(T, M, faceTex) {
  const g = new T.Group(), top = new T.Group(); g.add(top);
  top.rotation.x = Math.PI / 6;                                    // 30 deg: the near (+z) edge low, like a lectern
  const fw = 0.60, fh = 0.40, rim = 0.022, th = 0.034;
  // a flat ash shelf along the high back edge, for the peanut jar and the snow globe (a tilted top would let them slide)
  const back = fh / 2 + rim, shelfY = Math.sin(Math.PI / 6) * back, shelfZ = -Math.cos(Math.PI / 6) * back - 0.05;
  g.add(at(box(T, fw + 2 * rim, 0.018, 0.1, M.ash), 0, shelfY - 0.009, shelfZ));
  g.add(at(box(T, fw + 2 * rim, 0.03, 0.006, M.ash), 0, shelfY + 0.006, shelfZ - 0.047));
  // ash frame: four bars with a walnut inlay line, and a dark tray under the glass
  const bar = (w, d, x, z) => top.add(at(box(T, w, th, d, M.ash), x, -th / 2 + 0.004, z));
  bar(fw + 2 * rim, rim, 0, -(fh / 2 + rim / 2)); bar(fw + 2 * rim, rim, 0, fh / 2 + rim / 2);
  bar(rim, fh, -(fw / 2 + rim / 2), 0); bar(rim, fh, fw / 2 + rim / 2, 0);
  top.add(at(box(T, fw + 2 * rim + 0.002, 0.003, 0.004, M.walnut), 0, 0.0035, fh / 2 + rim - 0.003));
  top.add(at(box(T, fw, 0.012, fh, M.walnut), 0, -th + 0.008, 0));
  // the underside: a shallow ash body that tapers, so it reads as a lectern top, not a slab
  const under = new T.Mesh(new T.CylinderGeometry(0.2, 0.26, 0.08, 4, 1), M.ashDark); under.rotation.y = Math.PI / 4; under.scale.set(1.25, 1, 0.85);
  top.add(at(under, 0, -th - 0.04, 0));
  const face = new T.Mesh(new T.PlaneGeometry(fw, fh), M.lit(faceTex)); face.rotation.x = -Math.PI / 2; face.position.y = 0.0005; top.add(face);
  const glass = new T.Mesh(new T.PlaneGeometry(fw, fh), M.glass); glass.rotation.x = -Math.PI / 2; glass.position.y = 0.004; top.add(glass);
  const faceToLocal = (u, v) => new T.Vector3((u / 1024 - 0.5) * fw, 0.004, (v / 683 - 0.5) * fh);
  // the speed knob: walnut cap with a brass pointer, standing through the glass
  const knob = new T.Group(); knob.position.copy(faceToLocal(KNOB.x, KNOB.y));
  const kr = (KNOB.r / 1024) * fw * 0.92;
  knob.add(at(cyl(T, kr, kr * 1.04, 0.026, M.walnut, 40), 0, 0.013, 0));
  knob.add(at(cyl(T, kr * 0.96, kr, 0.003, M.brass, 40), 0, 0.0275, 0));
  const ptr = at(box(T, 0.004, 0.004, kr * 0.8, M.cream), 0, 0.03, -kr * 0.45); knob.add(ptr);
  for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2, r = at(box(T, 0.002, 0.022, 0.004, M.walnut), Math.sin(a) * kr * 1.02, 0.013, Math.cos(a) * kr * 1.02); r.rotation.y = a; knob.add(r); }
  top.add(knob);
  // the jump lever: a steel stalk in the slot with a walnut ball; userData.at(0..1) slides it
  const lever = new T.Group(); const l0 = faceToLocal(LEVER.x0, LEVER.y), l1 = faceToLocal(LEVER.x1, LEVER.y);
  lever.add(at(cyl(T, 0.004, 0.004, 0.014, M.steel, 12), 0, 0.007, 0)); lever.add(at(new T.Mesh(new T.SphereGeometry(0.011, 20, 14), M.walnut), 0, 0.022, 0));
  lever.userData.at = (u) => lever.position.lerpVectors(l0, l1, u);
  lever.userData.at(0); top.add(lever);
  // the faults cover: smoked acrylic in an ash edge, hinged at its top edge
  const c0 = faceToLocal(716, 564), c1 = faceToLocal(1000, 659);
  const cover = new T.Group(); cover.position.set((c0.x + c1.x) / 2, 0.006, c0.z);
  const cw = c1.x - c0.x, cd = c1.z - c0.z;
  cover.add(at(box(T, cw, 0.004, cd, M.glass), 0, 0.002, cd / 2));
  cover.add(at(box(T, cw, 0.006, 0.008, M.ash), 0, 0.003, cd - 0.004));
  cover.add(at(box(T, 0.03, 0.008, 0.012, M.brass), 0, 0.006, cd + 0.002));   // the finger tab
  top.add(cover);
  g.userData = { face, glass, knob, lever, cover, top, faceToLocal, shelf: new T.Vector3(0, shelfY, shelfZ), size: [fw + 2 * rim, 0.12, fh + 2 * rim] };
  return shadowAll(g);
}

// ---------------------------------------------------------------- the 15" phone (DESIGN.md 7)
// Centred on its screen, screen facing +z, portrait. userData.screen.material.map = the app canvas. userData.stand: the fold-out leg.
export function bigPhone(T, M, screenTex) {
  const g = new T.Group(), sw = 0.1609, sh = 0.3487, bez = 0.009, d = 0.009, r = 0.025;
  const body = new T.Mesh(new T.ExtrudeGeometry(roundedRect(T, sw + 2 * bez, sh + 2 * bez, r), { depth: d, bevelEnabled: true, bevelThickness: 0.0015, bevelSize: 0.0015, bevelSegments: 2, curveSegments: 10 }), M.aluminium);
  body.position.z = -d; g.add(body);
  const glassFront = new T.Mesh(new T.ShapeGeometry(roundedRect(T, sw + 2 * bez - 0.002, sh + 2 * bez - 0.002, r - 0.001), 10), M.screenOff);
  glassFront.position.z = 0.0016; g.add(glassFront);
  const screen = new T.Mesh(new T.ShapeGeometry(roundedRect(T, sw, sh, r - bez * 0.6), 10), M.lit(screenTex));
  // ShapeGeometry UVs are in metres: map them to 0..1 over the screen
  const uv = screen.geometry.attributes.uv, pos = screen.geometry.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / sw + 0.5, pos.getY(i) / sh + 0.5);
  screen.position.z = 0.0018; g.add(screen);
  g.add(at(new T.Mesh(new T.CircleGeometry(0.0035, 20), M.rubber), 0, sh / 2 - 0.012, 0.0022));              // punch-hole camera
  for (const [y, l] of [[0.07, 0.04], [0.02, 0.04]]) g.add(at(box(T, 0.002, l, 0.004, M.aluminium), sw / 2 + bez + 0.0015, y, -d / 2));  // volume
  g.add(at(box(T, 0.002, 0.03, 0.004, M.aluminium), -(sw / 2 + bez + 0.0015), 0.06, -d / 2));                // power
  const island = new T.Mesh(new T.ExtrudeGeometry(roundedRect(T, 0.06, 0.06, 0.012), { depth: 0.002, bevelEnabled: false }), M.aluminium);
  island.position.set(-0.04, sh / 2 - 0.05, -d - 0.002); g.add(island);
  for (const [x, y] of [[-0.052, sh / 2 - 0.038], [-0.028, sh / 2 - 0.038], [-0.052, sh / 2 - 0.062]]) { const lens = new T.Mesh(new T.CircleGeometry(0.008, 24), M.rubber); lens.position.set(x, y, -d - 0.0025); lens.rotation.y = Math.PI; g.add(lens); }
  const stand = new T.Group(); stand.position.set(0, -0.02, -d - 0.001);
  stand.add(at(box(T, 0.09, 0.2, 0.004, M.aluminium), 0, -0.1, 0)); stand.rotation.x = 0.42; g.add(stand);
  g.userData = { screen, stand, grip: new T.Vector3(sw / 2 + bez, 0, -d / 2), size: [sw + 2 * bez, sh + 2 * bez, d] };
  return shadowAll(g);
}

// ---------------------------------------------------------------- props (DESIGN.md 4)
export function seedBag(T, M) {
  const g = new T.Group();
  const prof = []; for (let i = 0; i <= 12; i++) { const u = i / 12; prof.push(new T.Vector2(0.09 + 0.028 * Math.sin(Math.PI * Math.min(1, u * 1.15)) - 0.012 * u, u * 0.3)); }
  const sack = new T.Mesh(new T.LatheGeometry(prof, 28), M.jute); sack.scale.set(1.15, 1, 0.68); g.add(sack);
  const cuff = new T.Mesh(new T.TorusGeometry(0.084, 0.012, 8, 28), M.juteDark); cuff.rotation.x = Math.PI / 2; cuff.scale.set(1.15, 0.68, 1); cuff.position.y = 0.3; g.add(cuff);
  const seedTop = new T.Mesh(new T.CircleGeometry(0.082, 28), new T.MeshStandardMaterial({ color: 0x6f5232, roughness: 1 })); seedTop.rotation.x = -Math.PI / 2; seedTop.scale.set(1.12, 0.66, 1); seedTop.position.y = 0.285; g.add(seedTop);
  const label = canvasTex(T, 256, 256, (c, w, h) => {
    c.fillStyle = '#efe6cf'; c.fillRect(0, 0, w, h); c.fillStyle = '#2d5a43'; c.fillRect(0, 0, w, 46);
    c.fillStyle = '#efe6cf'; c.font = '700 28px Inter, sans-serif'; c.textAlign = 'center'; c.fillText('LOOKOUT', w / 2, 33);
    c.fillStyle = '#2d5a43'; c.font = '800 40px "Bricolage Grotesque", sans-serif'; c.fillText('Sunflower', w / 2, 112); c.fillText('hearts', w / 2, 152);
    c.font = '600 30px Inter, sans-serif'; c.fillText('2 kg', w / 2, 206);
  });
  const lab = new T.Mesh(new T.PlaneGeometry(0.1, 0.1), new T.MeshStandardMaterial({ map: label, roughness: 0.9 })); lab.position.set(0, 0.14, 0.081); g.add(lab);
  g.userData = { grip: new T.Vector3(0, 0.3, 0.06), mouth: new T.Vector3(0, 0.3, 0), size: [0.25, 0.31, 0.15] };
  return shadowAll(g);
}

export function brush(T, M) {
  const g = new T.Group();
  g.add(at(box(T, 0.16, 0.022, 0.05, M.ash), 0, 0.034, 0));
  g.add(at(box(T, 0.15, 0.024, 0.044, M.bristle), 0, 0.012, 0));
  const loop = new T.Mesh(new T.TorusGeometry(0.028, 0.006, 8, 20, Math.PI), M.walnut); loop.position.set(0, 0.045, 0); g.add(loop);
  g.userData = { grip: new T.Vector3(0, 0.07, 0), bristles: new T.Vector3(0, 0, 0), size: [0.16, 0.075, 0.05] };
  return shadowAll(g);
}

export function cloth(T, M) {
  const g = new T.Group();
  g.add(at(box(T, 0.15, 0.004, 0.15, M.felt), 0, 0.002, 0));
  const fold = at(box(T, 0.15, 0.004, 0.075, M.felt), 0, 0.006, -0.0375); fold.rotation.x = 0.04; g.add(fold);
  g.userData = { grip: new T.Vector3(0, 0.008, 0.05), size: [0.15, 0.01, 0.15] };
  return shadowAll(g);
}

export function baffle(T, M) {
  const g = new T.Group();
  const cone = cyl(T, 0.03, 0.22, 0.18, M.steel, 40, true); cone.material = M.steel.clone(); cone.material.side = T.DoubleSide; cone.position.y = 0.09; g.add(cone);
  g.add(at(cyl(T, 0.034, 0.034, 0.03, M.steelDark, 24), 0, 0.18, 0));
  const lip = new T.Mesh(new T.TorusGeometry(0.22, 0.004, 6, 48), M.steel); lip.rotation.x = Math.PI / 2; g.add(lip);
  g.userData = { grip: new T.Vector3(0.2, 0.02, 0), size: [0.44, 0.18, 0.44] };
  return shadowAll(g);
}

// a flat sparrowhawk silhouette (wings spread, long tail) on a line from a 1.2 m rod; lying along +z from the handle at the origin
export function hawkRod(T, M) {
  const g = new T.Group(), rod = new T.Group(); g.add(rod);
  const stick = cyl(T, 0.007, 0.004, 1.2, M.walnut, 10); stick.rotation.x = Math.PI / 2; stick.position.z = 0.6; rod.add(stick);
  const handle = at(cyl(T, 0.011, 0.011, 0.14, M.rubber, 12), 0, 0, 0.07); handle.rotation.x = Math.PI / 2; rod.add(handle);
  const s = new T.Shape([[0, 0.17], [0.025, 0.12], [0.07, 0.07], [0.3, 0.06], [0.28, 0.035], [0.1, 0.0], [0.04, -0.04], [0.045, -0.2], [0, -0.21],
    [-0.045, -0.2], [-0.04, -0.04], [-0.1, 0.0], [-0.28, 0.035], [-0.3, 0.06], [-0.07, 0.07], [-0.025, 0.12]].map(([x, y]) => new T.Vector2(x, y)));
  // the silhouette hangs on a 0.35 m line from the tip: `hang` is a pendulum the app keeps pointing down (spring-damped, DESIGN.md 4.2)
  const hang = new T.Group(); hang.position.set(0, 0, 1.2); g.add(hang);
  const hawk = new T.Mesh(new T.ExtrudeGeometry(s, { depth: 0.006, bevelEnabled: false }), M.walnut);
  hawk.rotation.x = -Math.PI / 2; hawk.position.set(0, -0.35, 0.05);
  const line = cyl(T, 0.0008, 0.0008, 0.35, M.cream, 4); line.position.set(0, -0.175, 0);
  hang.add(hawk, line);
  g.userData = { grip: new T.Vector3(0, 0, 0.07), tip: new T.Vector3(0, 0, 1.2), hang, hawk, size: [0.04, 0.04, 1.2] };
  return shadowAll(g);
}

export function catBowl(T, M) {
  const g = new T.Group(), p = [[0.045, 0], [0.06, 0.004], [0.072, 0.04], [0.066, 0.045], [0.056, 0.012], [0, 0.012]].map(([x, y]) => new T.Vector2(x, y));
  g.add(new T.Mesh(new T.LatheGeometry(p, 32), M.ceramic));
  const band = new T.Mesh(new T.TorusGeometry(0.07, 0.003, 6, 40), M.ceramicBlue); band.rotation.x = Math.PI / 2; band.position.y = 0.04; g.add(band);
  g.userData = { grip: new T.Vector3(0.07, 0.04, 0), size: [0.15, 0.045, 0.15] };
  return shadowAll(g);
}

export function peanutJar(T, M) {
  const g = new T.Group(), rnd = rand(7);
  const jar = cyl(T, 0.045, 0.045, 0.11, M.glass, 28); jar.position.y = 0.055; g.add(jar);
  g.add(at(cyl(T, 0.047, 0.047, 0.018, M.brass, 28), 0, 0.119, 0));
  const nutM = new T.MeshStandardMaterial({ color: 0xc89a62, roughness: 0.85 }), nutG = new T.SphereGeometry(0.009, 8, 6);
  const nuts = new T.InstancedMesh(nutG, nutM, 60), o = new T.Object3D();
  for (let i = 0; i < 60; i++) { const a = rnd() * 6.28, r = rnd() * 0.034; o.position.set(Math.cos(a) * r, 0.01 + rnd() * 0.075, Math.sin(a) * r); o.scale.set(1, 1.6, 1); o.rotation.set(rnd() * 3, rnd() * 3, 0); o.updateMatrix(); nuts.setMatrixAt(i, o.matrix); }
  g.add(nuts);
  g.userData = { grip: new T.Vector3(0, 0.12, 0), mouth: new T.Vector3(0, 0.12, 0), nut: () => at(new T.Mesh(nutG, nutM), 0, 0, 0), size: [0.09, 0.13, 0.09] };
  return shadowAll(g);
}

export function wateringCan(T, M) {
  const g = new T.Group();
  g.add(at(cyl(T, 0.085, 0.095, 0.2, M.steel, 28), 0, 0.1, 0));
  g.add(at(cyl(T, 0.087, 0.087, 0.01, M.steelDark, 28), 0, 0.2, 0));
  const spout = cyl(T, 0.008, 0.014, 0.26, M.steel, 10); spout.position.set(0, 0.17, 0.17); spout.rotation.x = 0.9; g.add(spout);
  const rose = cyl(T, 0.025, 0.012, 0.03, M.steelDark, 16); rose.position.set(0, 0.255, 0.27); rose.rotation.x = 0.9; g.add(rose);
  const handle = new T.Mesh(new T.TorusGeometry(0.08, 0.008, 8, 24, Math.PI), M.steel); handle.position.set(0, 0.2, -0.02); handle.rotation.y = Math.PI / 2; g.add(handle);
  g.userData = { grip: new T.Vector3(0, 0.28, -0.02), rose: new T.Vector3(0, 0.255, 0.27), size: [0.19, 0.29, 0.4] };
  return shadowAll(g);
}

// a snow globe on a walnut base with a tiny Lookout house inside
export function snowGlobe(T, M) {
  const g = new T.Group(), rnd = rand(3);
  g.add(at(cyl(T, 0.045, 0.055, 0.035, M.walnut, 28), 0, 0.0175, 0));
  const glass = new T.Mesh(new T.SphereGeometry(0.05, 28, 20), M.glass); glass.position.y = 0.08; g.add(glass);
  const mini = new T.Group(); mini.position.y = 0.04; mini.scale.setScalar(0.09);
  mini.add(at(box(T, 0.3, 0.22, 0.25, new T.MeshStandardMaterial({ color: PAL.houseWall, roughness: 0.85 })), 0, 0.2, 0));
  const roof = new T.Mesh(new T.ConeGeometry(0.24, 0.14, 4), new T.MeshStandardMaterial({ color: PAL.houseRoof, roughness: 0.7 })); roof.rotation.y = Math.PI / 4; roof.position.y = 0.38; mini.add(roof);
  mini.add(at(cyl(T, 0.02, 0.02, 0.1, M.steelDark, 8), 0, 0.05, 0));
  g.add(mini);
  const flakes = new T.InstancedMesh(new T.SphereGeometry(0.0016, 5, 4), new T.MeshBasicMaterial({ color: 0xffffff }), 70), o = new T.Object3D();
  for (let i = 0; i < 70; i++) { const v = new T.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize().multiplyScalar(0.044 * Math.cbrt(rnd())); o.position.set(v.x, 0.08 + v.y, v.z); o.updateMatrix(); flakes.setMatrixAt(i, o.matrix); }
  g.add(flakes);
  g.userData = { grip: new T.Vector3(0, 0.08, 0), flakes, size: [0.11, 0.13, 0.11] };
  return shadowAll(g);
}

export function powerStrip(T, M) {
  const g = new T.Group(), white = new T.MeshStandardMaterial({ color: 0xe9e9e4, roughness: 0.5 });
  g.add(at(box(T, 0.3, 0.04, 0.055, white), 0, 0.02, 0));
  for (let i = 0; i < 3; i++) g.add(at(cyl(T, 0.017, 0.017, 0.003, new T.MeshStandardMaterial({ color: 0xd8d8d2, roughness: 0.6 }), 20), -0.06 + i * 0.07, 0.041, 0));
  const rocker = at(box(T, 0.022, 0.01, 0.03, new T.MeshStandardMaterial({ color: 0xc8352f, emissive: 0xff3a2a, emissiveIntensity: 0.6, roughness: 0.4 })), -0.12, 0.043, 0); g.add(rocker);
  g.add(at(box(T, 0.05, 0.06, 0.04, new T.MeshStandardMaterial({ color: 0x2b2e31, roughness: 0.6 })), 0.08, 0.06, 0));   // the 12 V adapter in a socket
  g.userData = { rocker, size: [0.3, 0.04, 0.055] };
  return shadowAll(g);
}

// ---------------------------------------------------------------- where the birds wait (DESIGN.md 4.3)
// A bare branch in a heavy floor vase, about 1.7 m. userData.perches: 16 tip points (local), handed to the core as L.GARDEN.TREE.branches.
export function waitingBranch(T, M, seed = 11) {
  const g = new T.Group(), rnd = rand(seed), perches = [];
  const vp = [[0.0, 0], [0.11, 0.0], [0.15, 0.12], [0.13, 0.3], [0.085, 0.42], [0.09, 0.45], [0.0, 0.45]].map(([x, y]) => new T.Vector2(x, y));
  g.add(new T.Mesh(new T.LatheGeometry(vp, 32), M.ceramicBlue));
  const up = new T.Vector3(0, 1, 0);
  function limb(from, dir, len, r, depth) {
    const to = from.clone().addScaledVector(dir, len);
    const m = cyl(T, r * 0.7, r, len, M.branch, 7);
    m.position.copy(from).lerp(to, 0.5); m.quaternion.setFromUnitVectors(up, dir.clone().normalize()); g.add(m);
    if (depth === 0) { perches.push(to); return; }
    const kids = depth > 2 ? 2 : 2 + (rnd() < 0.5 ? 1 : 0);
    for (let i = 0; i < kids; i++) {
      const d = dir.clone().add(new T.Vector3((rnd() - 0.5) * 1.3, 0.25 + rnd() * 0.35, (rnd() - 0.5) * 1.3)).normalize();
      limb(to, d, len * (0.62 + rnd() * 0.15), r * 0.62, depth - 1);
    }
  }
  limb(new T.Vector3(0, 0.4, 0), new T.Vector3(0.05, 1, 0.02).normalize(), 0.62, 0.016, 4);
  perches.sort((a, b) => b.y - a.y);
  g.userData = { perches: perches.slice(0, 16), size: [0.3, 1.7, 0.3] };
  return shadowAll(g);
}

// ---------------------------------------------------------------- no window marked: a garden opening on the farthest wall (DESIGN.md 4.4)
// A rounded opening w x h (metres) with a deep reveal, showing a winter garden (sky by the sun's elevation: call userData.paint(sky)).
export function gardenPortal(T, w = 1.2, h = 1.0) {
  const g = new T.Group();
  const tex = canvasTex(T, 1024, 854, () => {});
  const paint = ({ top = '#9cc3e8', bottom = '#e7ecef', ground = '#eef2f6', trees = '#4b4038' } = {}) => {
    const c = tex.image.getContext('2d'), W = 1024, H = 854, r = rand(5);
    const sky = c.createLinearGradient(0, 0, 0, H * 0.75); sky.addColorStop(0, top); sky.addColorStop(1, bottom); c.fillStyle = sky; c.fillRect(0, 0, W, H);
    c.fillStyle = ground; c.fillRect(0, H * 0.74, W, H);
    c.strokeStyle = trees; c.lineCap = 'round';
    const tree = (x, y, len, a, wdt, d) => { if (d === 0 || len < 4) return; const x2 = x + Math.sin(a) * len, y2 = y - Math.cos(a) * len; c.lineWidth = wdt; c.beginPath(); c.moveTo(x, y); c.lineTo(x2, y2); c.stroke();
      tree(x2, y2, len * 0.74, a - 0.35 - r() * 0.3, wdt * 0.7, d - 1); tree(x2, y2, len * 0.72, a + 0.3 + r() * 0.3, wdt * 0.7, d - 1); };
    c.globalAlpha = 0.45; tree(170, H * 0.76, 120, 0.05, 9, 7); tree(860, H * 0.77, 140, -0.04, 10, 7); c.globalAlpha = 1;
    tree(520, H * 0.8, 190, 0.02, 16, 8);
    tex.needsUpdate = true;
  };
  paint();
  const view = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: tex, toneMapped: false })); view.position.z = -0.12; g.add(view);
  const reveal = new T.MeshStandardMaterial({ color: 0xd9d4c8, roughness: 0.9, side: T.BackSide });
  const tube = new T.Mesh(new T.BoxGeometry(w, h, 0.12, 1, 1, 1), reveal); tube.position.z = -0.06; g.add(tube);
  const frame = new T.MeshStandardMaterial({ color: PAL.ash, roughness: 0.6 });
  for (const [fw, fh, x, y] of [[w + 0.08, 0.04, 0, h / 2 + 0.02], [w + 0.08, 0.06, 0, -h / 2 - 0.03], [0.04, h, -w / 2 - 0.02, 0], [0.04, h, w / 2 + 0.02, 0]]) g.add(at(box(T, fw, fh, 0.03, frame), x, y, 0.005));
  g.userData = { paint, size: [w, h, 0.12] };
  return g;
}
