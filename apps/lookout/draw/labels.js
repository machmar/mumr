// The perch readout rail (DESIGN.md 6): ONE strip under the four perch segments, a cell under each, drawn in the PRODUCT voice from the app's own snapshot
// (what the Lookout knows, not what is true). Redrawn only when its text changes (a canvas upload is expensive); never moves, never covers a bird.
import { materials } from '../look/look.js';
import { drawPerchRail } from '../look/tags.js';

export function createRail({ THREE, L, parent, mats }) {
  const canvas = Object.assign(document.createElement('canvas'), { width: 1024, height: 160 }), g = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.224, 0.035), (mats || materials(THREE)).litAlpha(tex));
  mesh.renderOrder = 10; mesh.name = 'perch-rail';
  // house mm (0, -142, 8): in front of and a little under the perch rail, tilted back towards the people (the look-dev placement)
  const p = L.houseToWorld(0, -142, 8); mesh.position.set(p[0], p[1], p[2]); mesh.rotation.x = -0.32;
  parent.add(mesh);
  // the four slots in order of their x (left to right as seen from the front: the house's X goes to the viewer's right)
  const order = [0, 1, 2, 3].sort((a, b) => L.DATA.geometry.perch_x[a] - L.DATA.geometry.perch_x[b]);
  const nameOf = (sp, lang) => { const s = L.SPECIES_BY_ID[sp]; return s ? (lang === 'cz' && s.cz ? s.cz : s.en) : sp || ''; };
  let key = null, redraws = 0;
  // snap: the app's snapshot (core/app.js snapshot(): live.perch[i] is null or { mass, sp })
  function update(snap, lang = 'en') {
    const perch = snap && snap.live ? snap.live.perch : null;
    const cells = order.map((i) => { const p = perch ? perch[i] : null; return p ? { mass: Math.round((p.mass || 0) * 10) / 10, name: p.sp ? nameOf(p.sp, lang) : '', state: p.mass ? 'still' : 'weighing' } : null; });
    const k = JSON.stringify(cells);
    if (k === key) return false;
    key = k; redraws++;
    drawPerchRail(g, cells); tex.needsUpdate = true;
    return true;
  }
  update(null);
  return { mesh, update, get redraws() { return redraws; }, get text() { return key; } };
}
