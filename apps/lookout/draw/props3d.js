// The four props (look/props3d.js models) at the Document's `prop` poses (props.js), and the props table they live on (the Document's `table`), each spot with a plate
// saying what the prop is and how to use it. ONE module for the headset page and the PC view. A hand that holds a prop sends its pose; every page draws it there.
// While the baffle is on the pole the simulator's own baffle is drawn there (scene.js), so the prop is hidden then.
import * as P3 from '../look/props3d.js';
import { FONT } from '../look/look.js';
import { mergeStatic } from './merge.js';

// a name plate: the name, and a line or two on how to use the thing, on a cream card w metres wide
export function plaque(THREE, title, body, w = 0.2) {
  const c = Object.assign(document.createElement('canvas'), { width: 512, height: 200 }), g = c.getContext('2d');
  g.fillStyle = '#efe6cf'; g.beginPath(); g.roundRect(0, 0, 512, 200, 22); g.fill();
  g.fillStyle = '#2d3a33'; g.font = `700 44px ${FONT.ui}`; g.textBaseline = 'alphabetic'; g.fillText(title, 26, 58);
  g.fillStyle = '#4a5550'; g.font = `500 29px ${FONT.ui}`;
  const lines = []; let line = '';
  for (const word of body.split(' ')) { const t = line ? `${line} ${word}` : word; if (g.measureText(t).width > 460 && line) { lines.push(line); line = word; } else line = t; }
  lines.push(line);
  lines.slice(0, 3).forEach((l, i) => g.fillText(l, 26, 104 + i * 36));
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, w * 200 / 512), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
}

export function createProps({ THREE, LK, parent, mats }) {
  const objs = {};
  for (const id of LK.IDS) { const o = P3[LK.MODEL[id]](THREE, mats); o.name = `prop:${id}`; o.visible = false; parent.add(o); objs[id] = o; }
  // the table: an ash top on four steel legs, a plate under each spot on its front edge, leaning back so that a standing person reads it
  const T = LK.TABLE, table = new THREE.Group(); table.name = 'propstable'; table.visible = false; parent.add(table);
  const top = new THREE.Mesh(new THREE.BoxGeometry(T.w, 0.03, T.d), mats.ash); top.position.y = T.h - 0.015; table.add(top);
  const legGeo = new THREE.CylinderGeometry(0.012, 0.012, T.h - 0.03, 10);
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const l = new THREE.Mesh(legGeo, mats.steel); l.position.set(x * (T.w / 2 - 0.04), (T.h - 0.03) / 2, z * (T.d / 2 - 0.04)); table.add(l); }
  for (const id of LK.IDS) {
    const p = plaque(THREE, ...LK.LABEL[id], 0.2); p.position.set(T.spots[id], T.h - 0.085, T.d / 2 + 0.025); p.rotation.x = -0.35; table.add(p);      // (its top edge 2 cm below the top and in front of its edge: leaning back, it would cut into it)
  }
  mergeStatic(THREE, table);
  const legs = table.children.find((c) => c.material === mats.steel), LEG = T.h - 0.03;      // (the four legs, merged: 0 to LEG in the table's frame)
  let placed = '';
  function update(doc, flags = {}) {
    const t = doc.table;
    if (t) { const k = `${t.x}|${t.y}|${t.yaw}|${t.z || 0}`; if (k !== placed) { placed = k; table.visible = true; table.position.set(t.x, t.z || 0, -t.y); const z = t.z || 0; legs.scale.y = (LEG + z) / LEG; legs.position.y = -z; table.rotation.y = t.yaw + Math.PI / 2; } }      // (lifted: the legs grow down to the floor)
    const ps = doc.props; if (!ps) return;
    for (const id of LK.IDS) { const p = ps[id], o = objs[id]; if (!p) continue; o.visible = !(id === 'baffle' && flags.baffle); o.position.set(p.x, p.z, -p.y); if (p.q) o.quaternion.set(p.q[0], p.q[1], p.q[2], p.q[3]); else o.rotation.set(0, p.yaw + Math.PI / 2, 0); }      // (q: turned as the hand holds it)
  }
  return { objs, table, update };
}
