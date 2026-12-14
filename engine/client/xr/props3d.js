// Props drawn (props.js): one mesh for each prop, in the common-frame group (createApp's app.common). The look is the app's if it gives one:
//   spec.mesh(item, THREE) -> Object3D            (default: a box of the item's size and colour with dark edges)
//   spec.paint(obj, drawn, item, i, app)           every frame after it is placed (default: white edges while held, yellow while pointed at)
// An ES module; THREE handed in.
export function createProps3d({ THREE, parent }) {
  const sets = new Map();                       // Props -> [Object3D]
  function box(item) {
    const s = item.size, m = new THREE.Mesh(new THREE.BoxGeometry(s[0], s[2], s[1]), new THREE.MeshStandardMaterial({ color: item.colour === undefined ? 0xe8a33d : item.colour, roughness: 0.55, metalness: 0.05 }));
    m.add(new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), new THREE.LineBasicMaterial({ color: 0x14161c })));
    return m;
  }
  function paint(obj, d) { const e = obj.children[0]; if (e && e.material) e.material.color.set(d.held ? 0xffffff : d.pointed ? 0xf2c14e : 0x14161c); }
  function update(P, app, visible = true, pointed = null) {
    let list = sets.get(P);
    if (!list) sets.set(P, list = []);
    const spec = P.spec;
    while (list.length < P.length) { const it = P.item(list.length), o = spec.mesh ? spec.mesh(it, THREE) : box(it); parent.add(o); list.push(o); }
    while (list.length > P.length) parent.remove(list.pop());
    list.forEach((o, i) => {
      o.visible = visible;
      if (!visible) return;
      if (o.userData.item !== P.item(i) && !spec.mesh) { parent.remove(o); o = list[i] = box(P.item(i)); parent.add(o); }      // (a reset with other sizes)
      o.userData.item = P.item(i);
      const d = P.drawn(i);
      d.pointed = !!pointed && pointed.has(P.item(i).id);
      o.position.set(d.x, d.z, -d.y); o.quaternion.set(d.q[0], d.q[2], -d.q[1], d.q[3]);        // (common frame (x, y, z) is THREE (x, z, -y))
      (spec.paint || paint)(o, d, P.item(i), i, app);
    });
  }
  return { update, meshes: (P) => sets.get(P) || [] };
}
