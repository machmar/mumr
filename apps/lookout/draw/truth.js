// Show > Truth and Show > Camera (DESIGN.md 6): the truth tags (WORLD voice: the bird's name, sex and TRUE mass, 5 cm over every visible bird, keeping their angular size by
// tags.tagScale) and the camera's frustum (six thin amber lines from the lens down to the tray). A pool of tags made at start; a tag's canvas is redrawn only when its text changes.
import { materials } from '../look/look.js';
import { drawTruthTag, tagScale } from '../look/tags.js';

export function createTruth({ THREE, L, parent, house, mats, n = 12 }) {
  const M = mats || materials(THREE), pool = [];
  for (let i = 0; i < n; i++) {
    const canvas = Object.assign(document.createElement('canvas'), { width: 512, height: 128 }), tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 0.0175), M.litAlpha(tex)); mesh.renderOrder = 11; mesh.visible = false; mesh.frustumCulled = false; parent.add(mesh);
    pool.push({ mesh, g: canvas.getContext('2d'), tex, key: '' });
  }
  // the camera's frustum: from the lens to the four corners of the tray, and two to its middle line (in the house frame: a child of the feeder's group)
  const G = L.DATA.geometry, TR = G.TRAY, lens = L.houseToWorld(G.BAY.window_x, G.camera.lens_yz[0], G.camera.lens_yz[1]);
  const corner = (sx, y) => L.houseToWorld(sx * TR.x / 2, y, TR.z_floor);
  const ends = [corner(-1, TR.y0), corner(1, TR.y0), corner(1, TR.y1), corner(-1, TR.y1), corner(0, TR.y0), corner(0, TR.y1)];
  const pos = new Float32Array(ends.length * 6);
  ends.forEach((e, i) => { pos.set(lens, i * 6); pos.set(e, i * 6 + 3); });
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const cone = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0xf2b45a, transparent: true, opacity: 0.3, depthWrite: false, toneMapped: false }));
  cone.renderOrder = 12; cone.frustumCulled = false; cone.visible = false; house.add(cone);

  const masses = new Map(); let massesOf = null;
  // birds: the blended flock's birds; wstate: the Document's (its masses: the TRUE mass of each bird, once a second); on: Show > Truth; lang: 'en' | 'cz'; cam: the camera's place (THREE, this frame)
  function update(birds, wstate, on, lang, cam, showCone) {
    cone.visible = !!showCone;
    if (wstate !== massesOf) { massesOf = wstate; masses.clear(); if (wstate && wstate.masses) for (const m of wstate.masses) masses.set(m[0], m[1]); }
    let used = 0;
    if (on) for (let i = 0; i < birds.length && used < pool.length; i++) {
      const b = birds[i];
      if (b.sp >= 250 || b.state === 0 || !masses.has(b.id)) continue;
      const sp = L.SPECIES[b.sp]; if (!sp) continue;
      const t = pool[used++], name = lang === 'cz' ? sp.cz || sp.en : sp.en, mass = masses.get(b.id), key = `${name}|${mass}|${b.male}`;
      if (key !== t.key) { t.key = key; drawTruthTag(t.g, { name, mass, sex: b.male ? 'm' : 'f' }); t.tex.needsUpdate = true; }
      t.mesh.visible = true; t.mesh.position.set(b.x, b.z + 0.05, -b.y);
      if (cam) { t.mesh.lookAt(cam[0], cam[1], cam[2]); const d = Math.hypot(cam[0] - b.x, cam[1] - b.z - 0.05, cam[2] + b.y); t.mesh.scale.setScalar(tagScale(d)); }
    }
    for (let i = used; i < pool.length; i++) pool[i].mesh.visible = false;
    return used;
  }
  return { update, cone, pool };
}
