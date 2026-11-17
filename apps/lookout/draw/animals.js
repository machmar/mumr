// The squirrel, the cat and the sparrowhawk: ported from Project4/simulator/view/scene.js (makeSquirrel, makeCat, makeHawk) to three r170, made once at start
// and shown where the flock packet says (species 254, 253, 255). Facing +z at rotation 0, feet at the origin, like the birds.
export function createAnimals({ THREE: T, parent }) {
  const geo = { s: new T.SphereGeometry(1, 14, 10), cone: new T.ConeGeometry(1, 1, 10), box: new T.BoxGeometry(1, 1, 1), cyl: new T.CylinderGeometry(1, 1, 1, 6) };
  const cache = new Map();
  const M = (c) => { let m = cache.get(c); if (!m) cache.set(c, m = new T.MeshStandardMaterial({ color: c, roughness: 0.8 })); return m; };
  const part = (gm, c, sx, sy, sz, x, y, z, p) => { const m = new T.Mesh(gm, M(c)); m.scale.set(sx, sy, sz); m.position.set(x, y, z); p.add(m); return m; };

  const squirrel = new T.Group(); { const c = 0x9a4a22, cb = 0xe6d2b8, r = squirrel;
    part(geo.s, c, 0.05, 0.055, 0.1, 0, 0.06, 0, r); part(geo.s, cb, 0.035, 0.04, 0.06, 0, 0.05, 0.04, r);
    part(geo.s, c, 0.035, 0.034, 0.042, 0, 0.11, 0.08, r);
    part(geo.cone, c, 0.012, 0.03, 0.012, 0.018, 0.145, 0.075, r); part(geo.cone, c, 0.012, 0.03, 0.012, -0.018, 0.145, 0.075, r);
    part(geo.s, 0x050505, 0.006, 0.006, 0.006, 0.02, 0.118, 0.11, r); part(geo.s, 0x050505, 0.006, 0.006, 0.006, -0.02, 0.118, 0.11, r);
    for (let i = 0; i < 6; i++) part(geo.s, c, 0.04 - i * 0.002, 0.045, 0.04, 0, 0.06 + i * 0.035, -0.11 - Math.sin(i / 5 * 2) * 0.05, r); }
  const cat = new T.Group(); { const c = 0x3a3836, w = 0xe8e4dc, r = cat;
    part(geo.s, c, 0.08, 0.1, 0.17, 0, 0.12, 0, r); part(geo.s, w, 0.05, 0.07, 0.05, 0, 0.12, 0.12, r);
    part(geo.s, c, 0.06, 0.055, 0.06, 0, 0.25, 0.12, r);
    part(geo.cone, c, 0.02, 0.05, 0.015, 0.035, 0.31, 0.11, r); part(geo.cone, c, 0.02, 0.05, 0.015, -0.035, 0.31, 0.11, r);
    part(geo.s, 0xc8d038, 0.01, 0.008, 0.006, 0.022, 0.26, 0.175, r); part(geo.s, 0xc8d038, 0.01, 0.008, 0.006, -0.022, 0.26, 0.175, r);
    const tl = part(geo.cyl, c, 0.015, 0.3, 0.015, 0, 0.06, -0.24, r); tl.rotation.x = 1.3; }
  const hawk = new T.Group(); { const c = 0x6d7178, u = 0xd8cfc0, r = hawk;
    part(geo.s, c, 0.045, 0.045, 0.17, 0, 0, 0, r); part(geo.s, u, 0.038, 0.035, 0.12, 0, -0.012, 0.02, r); part(geo.s, c, 0.035, 0.033, 0.04, 0, 0.01, 0.17, r);
    const wm = new T.MeshStandardMaterial({ color: c, roughness: 0.8, side: T.DoubleSide });
    for (const s of [-1, 1]) { const w = new T.Mesh(new T.BoxGeometry(0.3, 0.008, 0.14), wm); w.position.set(s * 0.16, 0.01, 0.0); w.rotation.z = s * 0.08; r.add(w); }
    const tail = new T.Mesh(new T.BoxGeometry(0.08, 0.006, 0.16), wm); tail.position.set(0, 0, -0.2); r.add(tail); }
  for (const o of [squirrel, cat, hawk]) { o.visible = false; parent.add(o); }
  const by = { 254: squirrel, 253: cat, 255: hawk };

  // birds: the flock's birds (net.js). The animals are the ones with species 253 to 255.
  function update(birds) {
    let a = false, b = false, c = false;
    for (let i = 0; i < birds.length; i++) {
      const k = birds[i], o = by[k.sp];
      if (!o) continue;
      o.visible = true; o.position.set(k.x, k.z, -k.y); o.rotation.y = k.yaw + Math.PI / 2;
      if (k.sp === 254) a = true; else if (k.sp === 253) b = true; else c = true;
    }
    squirrel.visible = a; cat.visible = b; hawk.visible = c;
  }
  return { update, squirrel, cat, hawk };
}
