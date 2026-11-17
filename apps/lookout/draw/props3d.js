// The ten props (look/props3d.js models) at the Document's `prop` poses (props.js): ONE module for the headset page and the PC view. A hand that holds one sends its pose; every page draws it there.
import * as P3 from '../look/props3d.js';

export function createProps({ THREE, LK, parent, mats }) {
  const objs = {};
  for (const id of LK.IDS) { const o = P3[LK.MODEL[id]](THREE, mats); o.name = `prop:${id}`; o.visible = false; parent.add(o); objs[id] = o; }
  function update(doc) {
    const ps = doc.props; if (!ps) return;
    for (const id of LK.IDS) { const p = ps[id], o = objs[id]; if (!p) continue; o.visible = true; o.position.set(p.x, p.z, -p.y); o.rotation.y = p.yaw + Math.PI / 2; }
  }
  return { objs, update };
}
