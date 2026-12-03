// The hand-drawn marks (boxes and rugs) and the balls, as THREE meshes. One drawing for all pages that show the world: the headset (app.js, in its own
// frame), the world view (view.js, in the common frame) and the mixed view, so that everybody sees the same things. The pictures are painted by
// textures.js; the sizes here are real, so nothing is stretched.
//
//   const md = createMarkDrawing({ THREE, textures, ballR });     textures: N.mr.textures (textures.js); ballR: things.js BALL.r
//   md.box(o, group)    o: a marked box { cx, cy, hx, hy, hz, ang, look } in the floor frame of that scene: adds one mesh, wrapped in a picture that suits it
//   md.rug(p, group)    p: { pts: [[x, y], ...], type }: adds the woven picture, a border and, for the fringed kind, thread ends
//   md.ballGeo, md.ballMat    an orange sphere with dark seams, so that its rolling shows
// Every mesh of a mark says what it is in userData.mark ('box' or 'rug'): the mixed view's switches go by it (mixedshow.js). The materials are shared
// between meshes: whoever clears a group disposes the geometries only.
// In three.js axes a floor point (x, y, z) is (x, z, -y).
export function createMarkDrawing({ THREE, textures, ballR }) {
  const TX = textures;
  const yawQ = (a) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), a);
  const texOf = new Map(), matOf = new Map();
  function lam(c, both) {
    const key = both ? 'b' : 'f';
    let per = matOf.get(c); if (!per) matOf.set(c, per = {});
    if (!per[key]) {
      let t = texOf.get(c);
      if (!t) { t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; texOf.set(c, t); }
      per[key] = new THREE.MeshLambertMaterial({ map: t, side: both ? THREE.DoubleSide : THREE.FrontSide });
    }
    return per[key];
  }
  const flat = new Map();
  const flatMat = (col) => { if (!flat.has(col)) flat.set(col, new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide })); return flat.get(col); };

  function box(o, group) {
    const L = TX.box(o.look), z0 = o.z0 || 0, w = o.hx * 2, h = o.hz - z0, d = o.hy * 2, g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv;
    // BoxGeometry's faces, four corners each: +x, -x (d wide, h high), +y, -y (w by d), +z, -z (w by h)
    const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let f = 0; f < 6; f++) {
      const top = f === 2 || f === 3, stretch = top ? L.topStretch : L.sideStretch, [a, b] = dims[f];
      for (let i = f * 4; i < f * 4 + 4; i++) {
        let u = uv.getX(i), v = uv.getY(i);
        if (!stretch) { u *= a / L.tile; v *= b / L.tile; }
        if (top ? d > w : L.sideUp) { const t = u; u = v; v = t; }        // the grain along the longer side; up a leg
        uv.setXY(i, u, v);
      }
    }
    const side = lam(L.side), up = lam(L.top || L.side), mesh = new THREE.Mesh(g, [side, side, up, up, side, side]);
    mesh.position.set(o.cx, z0 + h / 2, -o.cy); mesh.quaternion.copy(yawQ(o.ang || 0)); mesh.userData.mark = 'box';
    group.add(mesh);
    return mesh;
  }
  function flatMesh(group, pos, mat, y) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const m = new THREE.Mesh(g, mat); m.position.y = y; m.frustumCulled = false; m.userData.mark = 'rug'; group.add(m);
  }
  function rug(p, group) {
    const T = TX.rug(p.type), P = p.pts, n = P.length;
    const g = new THREE.ShapeGeometry(new THREE.Shape(P.map(([x, y]) => new THREE.Vector2(x, y)))), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / T.tile, uv.getY(i) / T.tile);     // its uv are the floor's metres
    g.rotateX(-Math.PI / 2);                                                    // (x, y) on the floor is THREE (x, 0, -y)
    const mesh = new THREE.Mesh(g, lam(T.map, true)); mesh.position.y = 0.003; mesh.userData.mark = 'rug'; group.add(mesh);
    // which side of the outline is inside, then every edge's normal pointing in
    let area = 0;
    for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
    const sg = area >= 0 ? 1 : -1;
    const en = (i) => { const a = P[i], b = P[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l * sg, (b[0] - a[0]) / l * sg]; };
    const inw = P.map((_, i) => { const e0 = en((i + n - 1) % n), e1 = en(i), l = Math.hypot(e0[0] + e1[0], e0[1] + e1[1]) || 1; return [(e0[0] + e1[0]) / l, (e0[1] + e1[1]) / l]; });
    // the border: a band 2.5 cm wide along the outline
    const band = [], B = 0.025;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, a = P[i], b = P[j], ai = [a[0] + inw[i][0] * B, a[1] + inw[i][1] * B], bi = [b[0] + inw[j][0] * B, b[1] + inw[j][1] * B];
      band.push(a[0], 0, -a[1], b[0], 0, -b[1], bi[0], 0, -bi[1], a[0], 0, -a[1], bi[0], 0, -bi[1], ai[0], 0, -ai[1]);
    }
    flatMesh(group, band, flatMat(T.edge), 0.0045);
    if (!T.fringe) return;
    // thread ends on the two ends of the rug: the stretches of outline that face along its long direction. Drawing
    // only: for the loco the rug is its outline.
    let mx = 0, my = 0, sxx = 0, syy = 0, sxy = 0;
    for (const q of P) { mx += q[0] / n; my += q[1] / n; }
    for (const q of P) { sxx += (q[0] - mx) ** 2; syy += (q[1] - my) ** 2; sxy += (q[0] - mx) * (q[1] - my); }
    const th = 0.5 * Math.atan2(2 * sxy, sxx - syy), ax = Math.cos(th), ay = Math.sin(th), fr = [], hw = 0.002;
    let seed = 12345; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    for (let i = 0; i < n; i++) {
      const a = P[i], b = P[(i + 1) % n], e = en(i), ox = -e[0], oy = -e[1];
      if (Math.abs(ox * ax + oy * ay) < 0.77) continue;
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]), tx = (b[0] - a[0]) / (len || 1), ty = (b[1] - a[1]) / (len || 1);
      for (let s = 0.005; s < len; s += 0.011) {
        const x = a[0] + tx * s, y = a[1] + ty * s, l = 0.038 + 0.014 * rnd(), k = (rnd() - 0.5) * 0.35;     // no two threads alike
        const ex = x + (ox + tx * k) * l, ey = y + (oy + ty * k) * l;
        fr.push(x - tx * hw, 0, -(y - ty * hw), x + tx * hw, 0, -(y + ty * hw), ex + tx * hw, 0, -(ey + ty * hw),
          x - tx * hw, 0, -(y - ty * hw), ex + tx * hw, 0, -(ey + ty * hw), ex - tx * hw, 0, -(ey - ty * hw));
      }
    }
    if (fr.length) flatMesh(group, fr, flatMat(T.fringe), 0.002);
  }

  // the ball: an orange sphere with dark seams
  const ballTex = (() => {
    const c = document.createElement('canvas'); c.width = 512; c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = '#d9692a'; g.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${i % 2 ? '255,170,110' : '120,50,10'},0.10)`; g.fillRect((i * 97.3) % 512, (i * 53.7) % 256, 2, 2); }      // the pebbled skin
    g.strokeStyle = '#1c1512'; g.lineWidth = 5;
    g.beginPath(); g.moveTo(0, 128); g.lineTo(512, 128); g.stroke();                                    // the seam round the middle
    for (const u of [0, 128, 256, 384, 512]) { g.beginPath(); g.moveTo(u, 0); g.lineTo(u, 256); g.stroke(); }   // and two over the poles
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return t;
  })();
  const ballGeo = new THREE.SphereGeometry(ballR, 36, 24), ballMat = new THREE.MeshLambertMaterial({ map: ballTex });      // (the cheap lit material: a ball fills a good part of the view)

  return { box, rug, ballGeo, ballMat };
}
