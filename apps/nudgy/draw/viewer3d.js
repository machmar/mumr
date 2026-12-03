// The network viewer's drawing (Project2 mr/app.js "the network viewer", moved here so that the headset page and the PC view draw it the
// same way). The driving network floats in the room: a ball for each input, its memory units and its output, each with its value beside
// it, and the wires between them. Positions are the Holo's own (holo.js: XR space of the page that draws it; on the PC view the common
// frame as XR: x, height, -y).
//   a node   green is positive, red negative, grey nothing; larger and brighter the further it is from zero
//   a wire   how thick: the size of its weight (fixed). Its colour and brightness: what it carries right now (weight x the value at its start)
//   a bead   runs along a wire that carries something;   rings round a memory unit: the inner one is its keep gate, the outer one its reset gate
// Touch a node (on the PC: the mouse over it) and the rest fades; each of its wires then shows its number.
//   const v = createViewer3d({ THREE, scene, renderer, LineSegments2, LineSegmentsGeometry, LineMaterial })
//   v.build(graph, holo)     graph: netgraph.build(ctrl) (graph.ok false: only a note with graph.why); holo: the Holo it draws
//   v.update({ vals: { x, h, z, r, y }, touched, eye: [X, Y, Z], dt, nowS, xr, ctrlText, mouse: [ndcX, ndcY] | null, camera })
//   v.show(on)
export function createViewer3d({ THREE, scene, renderer, LineSegments2, LineSegmentsGeometry, LineMaterial }) {
  const NV = { group: new THREE.Group(), graph: null, holo: null, t: 0, turn: 0, flip: false, labels: [] };
  NV.group.visible = false; scene.add(NV.group);
  const NV_SEG = 7, NV_NEG = new THREE.Color(0xff4a4a), NV_POS = new THREE.Color(0x3fe06c), NV_DIM = new THREE.Color(0x39424f), NV_GREY = new THREE.Color(0x46505f);
  const NV_WIDTH = [0.0013, 0.0024, 0.0040], NV_WIRE_LABELS = 14;
  const nvC = new THREE.Color(), nvM = new THREE.Matrix4(), nvQ = new THREE.Quaternion(), nvQL = new THREE.Quaternion(), nvS = new THREE.Vector3(), nvP = new THREE.Vector3(), nvS2 = new THREE.Vector2();
  const nvGlowTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 2, 32, 32, 31);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();
  const nvBall = new THREE.SphereGeometry(1, 20, 14), nvRing = new THREE.TorusGeometry(1, 0.05, 6, 40), nvPlane = new THREE.PlaneGeometry(1, 1);
  const handleGeo = new THREE.CapsuleGeometry(0.008, 0.14, 4, 12); handleGeo.rotateZ(Math.PI / 2);
  const nvValue = (v, out, floor = 0) => (Math.abs(v) < 0.005 ? out.copy(NV_DIM) : out.copy(NV_DIM).lerp(v < 0 ? NV_NEG : NV_POS, Math.min(1, floor + (1 - floor) * Math.pow(Math.min(1, Math.abs(v)), 0.6))));
  const nvNum = (v) => (Math.abs(v) < 0.005 ? '0.00' : (v > 0 ? '+' : '−') + Math.abs(v).toFixed(2));
  // Numbers that change all the time are rows of small squares, each showing one character of one fixed picture of "0123456789+−." (a new
  // picture handed to the GPU every frame cost the Quest Pro about 9 frames a second)
  const NV_GLYPHS = '0123456789+−.', NV_CHARS = 5;
  const nvGlyphTex = (() => {
    const cw = 48, ch = 72, c = document.createElement('canvas'); c.width = cw * NV_GLYPHS.length; c.height = ch;
    const g = c.getContext('2d');
    g.font = '700 58px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    [...NV_GLYPHS].forEach((t, i) => { g.strokeStyle = 'rgba(6,9,14,0.92)'; g.lineWidth = 9; g.strokeText(t, (i + 0.5) * cw, ch / 2 + 2); g.fillStyle = '#ffffff'; g.fillText(t, (i + 0.5) * cw, ch / 2 + 2); });
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter;
    return t;
  })();
  function nvPut(slot, text, x, y, z, gh, col) {
    const at = NV.digits.geometry.attributes, P = at.position.array, U = at.uv.array, C = at.color.array;
    const gw = gh * 0.60, len = text.length, F = NV.face, n = NV_GLYPHS.length;
    x += F[2] * 0.003; z += F[3] * 0.003;
    for (let k = 0; k < NV_CHARS; k++) {
      let p = (slot * NV_CHARS + k) * 18;
      if (k >= len) { for (let i = 0; i < 18; i++) P[p + i] = 0; continue; }
      const gi = Math.max(0, NV_GLYPHS.indexOf(text[k])), cx = (k - (len - 1) / 2) * gw * 0.72;
      const x0 = x + F[0] * (cx - gw / 2), z0 = z + F[1] * (cx - gw / 2), x1 = x + F[0] * (cx + gw / 2), z1 = z + F[1] * (cx + gw / 2), y0 = y - gh / 2, y1 = y + gh / 2;
      const u0 = gi / n, u1 = (gi + 1) / n;
      const quad = [x0, y0, z0, u0, 0, x1, y0, z1, u1, 0, x1, y1, z1, u1, 1, x0, y0, z0, u0, 0, x1, y1, z1, u1, 1, x0, y1, z0, u0, 1];
      let u = (slot * NV_CHARS + k) * 12;
      for (let i = 0; i < 6; i++) { P[p++] = quad[i * 5]; P[p++] = quad[i * 5 + 1]; P[p++] = quad[i * 5 + 2]; U[u++] = quad[i * 5 + 3]; U[u++] = quad[i * 5 + 4]; }
      p -= 18;
      for (let i = 0; i < 6; i++) { C[p + i * 3] = col.r; C[p + i * 3 + 1] = col.g; C[p + i * 3 + 2] = col.b; }
    }
  }
  const nvTint = new THREE.Color(), NV_ZERO = new THREE.Color(0xaab4c2);
  const nvNumCol = (v) => (Math.abs(v) < 0.005 ? NV_ZERO : nvValue(v, nvTint, 0.6));
  function nvLabel(w, h, metres, plain) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter;
    const m = new THREE.Mesh(nvPlane, new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
    m.scale.set(metres, metres * h / w, 1); m.renderOrder = 4; NV.group.add(m);
    const L = { c, g: c.getContext('2d'), tex, m, key: null, plain: !!plain };
    NV.labels.push(L);
    return L;
  }
  function nvText(L, lines, color) {
    const key = lines.join('|') + color;
    if (key === L.key) return false;
    L.key = key;
    const g = L.g, W = L.c.width, H = L.c.height, n = lines.length;
    g.clearRect(0, 0, W, H);
    if (!L.plain) {
      g.fillStyle = 'rgba(10,14,20,0.80)'; g.beginPath(); g.roundRect(0, 0, W, H, 22); g.fill();
      g.strokeStyle = color; g.lineWidth = 3; g.beginPath(); g.roundRect(2, 2, W - 4, H - 4, 20); g.stroke();
    }
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    lines.forEach((q, i) => {
      const t = Array.isArray(q) ? q[0] : q, col = Array.isArray(q) ? q[1] : color, y = !L.plain && n === 2 ? H * (i ? 0.66 : 0.25) : H * (i + 0.5) / n + 1;
      const two = !L.plain && n === 2, px = two ? H * (i ? 0.44 : 0.27) : H / (n + (L.plain ? 0.3 : 0.9));
      g.font = `${L.plain || two || (i === 0 && n < 3) ? '700 ' : ''}${Math.round(px)}px system-ui, sans-serif`;
      if (L.plain) { g.strokeStyle = 'rgba(6,9,14,0.92)'; g.lineWidth = H * 0.16; g.strokeText(t, W / 2, y, W - 16); }
      g.fillStyle = col; g.fillText(t, W / 2, y, W - (L.plain ? 16 : 28));
    });
    L.tex.needsUpdate = true;
    return true;
  }

  function build(graph, holo) {
    for (const c of NV.group.children.slice()) { NV.group.remove(c); if (c.geometry && ![nvBall, nvRing, nvPlane, handleGeo].includes(c.geometry)) c.geometry.dispose(); if (c.material && c.material.map && c.material.map !== nvGlowTex && c.material.map !== nvGlyphTex) c.material.map.dispose(); if (c.material) c.material.dispose(); }
    NV.labels = []; NV.graph = graph; NV.holo = graph && graph.ok ? holo : null;
    NV.note = nvLabel(1280, 112, 0.80);
    if (!NV.holo) return;
    const h = NV.holo, n = h.nodes.length, H = h.H, W = h.wires.length;
    NV.balls = new THREE.InstancedMesh(nvBall, new THREE.MeshBasicMaterial(), n + 1);        // + the reset node
    // glow without a post-processing pass: the bright things drawn again, larger and fainter, added onto the picture
    const glowMat = (size, opacity) => new THREE.PointsMaterial({ size, opacity, map: nvGlowTex, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    NV.glow = new THREE.Points(new THREE.BufferGeometry(), glowMat(0.16, 1));
    NV.glow.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    NV.glow.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    NV.beads = new THREE.Points(new THREE.BufferGeometry(), glowMat(0.034, 1));
    NV.beads.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(W * 3), 3));
    NV.beads.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(W * 3), 3));
    NV.ringZ = new THREE.InstancedMesh(nvRing, new THREE.MeshBasicMaterial(), H); NV.ringR = new THREE.InstancedMesh(nvRing, new THREE.MeshBasicMaterial(), H);
    NV.slot = new Array(W);
    NV.sets = NV_WIDTH.map((width, c) => {
      const mine = []; h.wires.forEach((w, k) => { if ((w.mag < 0.34 ? 0 : w.mag < 0.67 ? 1 : 2) === c) mine.push(k); });
      const size = Math.max(1, mine.length) * NV_SEG * 6, set = { pos: new Float32Array(size), col: new Float32Array(size), n: mine.length };
      mine.forEach((k, i) => { NV.slot[k] = { set, o: i * NV_SEG * 6 }; });
      const lg = new LineSegmentsGeometry(); lg.setPositions(set.pos); lg.setColors(set.col);
      set.line = new LineSegments2(lg, new LineMaterial({ vertexColors: true, worldUnits: true, linewidth: width }));
      set.line.visible = mine.length > 0;
      return set;
    });
    NV.bar = new THREE.Mesh(handleGeo, new THREE.MeshBasicMaterial({ color: 0xece9e2, transparent: true, opacity: 0.85 }));
    for (const o of [NV.balls, NV.glow, NV.beads, NV.ringZ, NV.ringR, ...NV.sets.map((q) => q.line), NV.bar]) { o.frustumCulled = false; NV.group.add(o); }
    NV.inL = graph.names.map(() => nvLabel(352, 160, 0.19)); NV.outL = nvLabel(352, 160, 0.19);
    NV.info = nvLabel(720, 264, 0.34); NV.info.m.visible = false; NV.info.m.renderOrder = 7;
    NV.resetL = nvLabel(256, 96, 0.09);
    NV.slots = n + NV_WIRE_LABELS;
    const dg = new THREE.BufferGeometry(), dv = NV.slots * NV_CHARS * 6;
    dg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(dv * 3), 3)); dg.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(dv * 2), 2)); dg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(dv * 3), 3));
    NV.digits = new THREE.Mesh(dg, new THREE.MeshBasicMaterial({ map: nvGlyphTex, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    NV.digits.renderOrder = 6; NV.digits.frustumCulled = false; NV.group.add(NV.digits); NV.infoT = 0;
    NV.legend = nvLabel(1280, 232, 0.80);
  }

  function update(p) {
    const h = NV.holo, graph = NV.graph;
    if (!graph || !NV.note) return;
    const a = h ? h.anchor : { x: 0, y: 1.2, z: -0.6, yaw: 0 }, eye = p.eye || [0, 1.6, 0];
    const front = (eye[0] - a.x) * Math.sin(a.yaw) + (eye[2] - a.z) * Math.cos(a.yaw);
    if (front < -0.08) NV.flip = true; else if (front > 0.08) NV.flip = false;
    nvQ.setFromAxisAngle(nvP.set(0, 1, 0), a.yaw); nvQL.setFromAxisAngle(nvP, a.yaw + (NV.flip ? Math.PI : 0));
    for (const L of NV.labels) L.m.quaternion.copy(nvQL);
    NV.note.m.position.set(a.x, a.y + 0.26 + 0.18, a.z);
    if (!h) { nvText(NV.note, [graph.why || 'no network'], '#f2c14e'); return; }
    nvText(NV.note, [`What drives the loco: ${p.ctrlText || ''}`], '#9fd0ff');
    const I = h.I, H = h.H, n = h.nodes.length, V = p.vals, dt = p.dt || 0;
    let T = Number.isInteger(p.touched) ? p.touched : -1;
    if (!p.xr && T < 0 && p.mouse && p.camera) {        // the PC: the node under the mouse counts as touched
      let bd = 0.05;
      h.nodes.forEach((q, i) => { nvP.set(q.p[0], q.p[1], q.p[2]).applyMatrix4(NV.group.matrixWorld).project(p.camera); const d = Math.hypot((nvP.x - p.mouse[0]) * p.camera.aspect, nvP.y - p.mouse[1]); if (nvP.z < 1 && d < bd) { bd = d; T = i; } });
    }
    if (!V) return;
    const val = (i) => (i < I ? V.x[i] : i < I + H ? V.h[i - I] : V.y) || 0;
    const gp = NV.glow.geometry.attributes.position, gc = NV.glow.geometry.attributes.color;
    for (let i = 0; i < n; i++) {
      const q = h.nodes[i], v = val(i), hot = i === T || q.held, size = Math.min(1, Math.abs(v));
      nvM.compose(nvP.set(q.p[0], q.p[1], q.p[2]), nvQ, nvS.setScalar(q.r * (hot ? 1.3 : 0.7 + 0.5 * size)));
      NV.balls.setMatrixAt(i, nvM); NV.balls.setColorAt(i, hot ? nvC.set(0xfff2c0) : nvValue(v, nvC, 0.12));
      gp.setXYZ(i, q.p[0], q.p[1], q.p[2]);
      nvValue(v, nvC, 0.2).multiplyScalar(0.22 + 1.05 * size); gc.setXYZ(i, nvC.r, nvC.g, nvC.b);
    }
    const rp = h.resetAt;
    nvM.compose(nvP.set(rp[0], rp[1], rp[2]), nvQ, nvS.setScalar(0.02)); NV.balls.setMatrixAt(n, nvM); NV.balls.setColorAt(n, nvC.set(0xf2c14e));
    NV.balls.instanceMatrix.needsUpdate = true; NV.balls.instanceColor.needsUpdate = true; gp.needsUpdate = true; gc.needsUpdate = true;
    const tiltR = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 1.2).premultiply(nvQ);
    for (let i = 0; i < H; i++) {
      const q = h.nodes[I + i];
      nvM.compose(nvP.set(q.p[0], q.p[1], q.p[2]), nvQ, nvS.setScalar(q.r * 1.42)); NV.ringZ.setMatrixAt(i, nvM);
      NV.ringZ.setColorAt(i, nvC.set(0x4ea1ff).multiplyScalar(0.10 + 0.90 * (V.z[i] || 0)));
      nvM.compose(nvP, tiltR, nvS.setScalar(q.r * 1.85)); NV.ringR.setMatrixAt(i, nvM);
      NV.ringR.setColorAt(i, nvC.set(0xd070ff).multiplyScalar(0.10 + 0.90 * (V.r[i] || 0)));
    }
    for (const r of [NV.ringZ, NV.ringR]) { r.instanceMatrix.needsUpdate = true; r.instanceColor.needsUpdate = true; }
    // the wires: a curve through each one's slack point; what it carries now is its colour and brightness; a bead runs along it
    NV.t += dt;
    const GAIN = { in: 1.0, rec: 1.6, out: 2.2 }, bp3 = NV.beads.geometry.attributes.position, bc3 = NV.beads.geometry.attributes.color, mineW = [];
    h.wires.forEach((w, k) => {
      const A = h.nodes[w.a].p, B = h.nodes[w.b].p, m = w.m, cx = 2 * m[0] - (A[0] + B[0]) / 2, cy = 2 * m[1] - (A[1] + B[1]) / 2, cz = 2 * m[2] - (A[2] + B[2]) / 2;
      const carried = w.w * val(w.a), act = Math.min(1, Math.abs(carried) * GAIN[w.kind]), lit = Math.pow(act, 0.6), mine = T === w.a || T === w.b;
      const fade = T < 0 ? 1 : mine ? 1.2 : 0.16;
      if (mine) mineW.push({ w, carried });
      nvC.copy(NV_GREY).lerp(carried < 0 ? NV_NEG : NV_POS, Math.min(1, lit * 1.2));
      const cr = nvC.r, cg = nvC.g, cb = nvC.b, bead = (NV.t * 0.85 + k * 0.137) % 1;
      { const u = bead, e = 1 - u, sp = act * act * 1.5 * fade; bp3.setXYZ(k, e * e * A[0] + 2 * u * e * cx + u * u * B[0], e * e * A[1] + 2 * u * e * cy + u * u * B[1], e * e * A[2] + 2 * u * e * cz + u * u * B[2]); bc3.setXYZ(k, (0.4 + 0.6 * cr) * sp, (0.4 + 0.6 * cg) * sp, (0.4 + 0.6 * cb) * sp); }
      const sl = NV.slot[k], P = sl.set.pos, C = sl.set.col;
      let px = A[0], py = A[1], pz = A[2], pb = 0;
      for (let s = 1; s <= NV_SEG; s++) {
        const u = s / NV_SEG, e = 1 - u, qx = e * e * A[0] + 2 * u * e * cx + u * u * B[0], qy = e * e * A[1] + 2 * u * e * cy + u * u * B[1], qz = e * e * A[2] + 2 * u * e * cz + u * u * B[2];
        const near = Math.max(0, 1 - Math.abs(u - bead) * 5), br = (0.55 + 0.45 * lit + 0.35 * act * near) * fade, o = sl.o + (s - 1) * 6, b0 = s === 1 ? br : pb;
        P[o] = px; P[o + 1] = py; P[o + 2] = pz; P[o + 3] = qx; P[o + 4] = qy; P[o + 5] = qz;
        C[o] = cr * b0; C[o + 1] = cg * b0; C[o + 2] = cb * b0; C[o + 3] = cr * br; C[o + 4] = cg * br; C[o + 5] = cb * br;
        px = qx; py = qy; pz = qz; pb = br;
      }
    });
    renderer.getDrawingBufferSize(nvS2);
    for (const q of NV.sets) { const at = q.line.geometry.attributes; at.instanceStart.data.needsUpdate = true; at.instanceColorStart.data.needsUpdate = true; q.line.material.resolution.copy(nvS2); }
    bp3.needsUpdate = true; bc3.needsUpdate = true;
    // the bar, and the words
    const bp = h.handleAt, c = Math.cos(a.yaw), s = Math.sin(a.yaw), rx = c, rz = -s, jobs = [];
    NV.bar.position.set(bp[0], bp[1], bp[2]); NV.bar.quaternion.copy(nvQ); NV.bar.material.color.setHex(h.drag ? 0x4ea1ff : 0xece9e2);
    const fl = NV.flip ? -1 : 1; NV.face = [rx * fl, rz * fl, s * fl, c * fl];
    const cardH = 0.19 * 160 / 352;
    NV.inL.forEach((L, j) => {
      const q = h.nodes[j], x0 = q.p[0] - rx * (q.r + 0.12), z0 = q.p[2] - rz * (q.r + 0.12);
      L.m.position.set(x0, q.p[1], z0); jobs.push([L, [[graph.names[j], '#c9d4e2'], ''], '#5a6676']);
      nvPut(j, nvNum(V.x[j] || 0), x0, q.p[1] - 0.16 * cardH, z0, 0.42 * cardH, nvNumCol(V.x[j] || 0));
    });
    {
      const q = h.nodes[n - 1], x0 = q.p[0] + rx * (q.r + 0.12), z0 = q.p[2] + rz * (q.r + 0.12);
      NV.outL.m.position.set(x0, q.p[1], z0); jobs.push([NV.outL, [['drive', '#c9d4e2'], ''], '#5a6676']);
      nvPut(n - 1, nvNum(V.y || 0), x0, q.p[1] - 0.16 * cardH, z0, 0.42 * cardH, nvNumCol(V.y || 0));
    }
    for (let i = 0; i < H; i++) {
      const q = h.nodes[I + i], l = h.toLocal(q.p), d = Math.hypot(l[0], l[1]), ux = d > 0.02 ? l[0] / d : 0, uy = d > 0.02 ? l[1] / d : -1, off = q.r * 1.85 + 0.038;
      nvPut(I + i, nvNum(V.h[i] || 0), q.p[0] + rx * ux * off * 1.25, q.p[1] + uy * off, q.p[2] + rz * ux * off * 1.25, 0.032, nvNumCol(V.h[i] || 0));
    }
    NV.resetL.m.position.set(rp[0], rp[1] - 0.055, rp[2]); jobs.push([NV.resetL, ['reset'], '#f2c14e']);
    NV.legend.m.position.set(a.x, a.y + h.cfg.drop - 0.17, a.z);
    jobs.push([NV.legend, [['Node: green is positive, red negative. The number beside it is its value.', '#dfe6ee'], ['Wire: thicker = a stronger weight. Colour and brightness = what it carries now.', '#dfe6ee'],
      [p.xr ? 'Touch a node: the numbers on its wires. Pinch a node to move it, pinch the bar to carry all of it.' : 'Point at a node with the mouse: the numbers on its wires (weight × value).', '#9fd0ff']], '#3d4a5c']);
    mineW.sort((x, y) => Math.abs(y.carried) - Math.abs(x.carried));
    for (let i = 0; i < NV_WIRE_LABELS; i++) {
      const e = mineW[i];
      if (e) nvPut(n + i, nvNum(e.carried), e.w.m[0], e.w.m[1] + 0.014, e.w.m[2], 0.028, nvNumCol(e.carried * 2)); else nvPut(n + i, '', 0, 0, 0, 0.028, NV_ZERO);
    }
    { const at = NV.digits.geometry.attributes; at.position.needsUpdate = true; at.uv.needsUpdate = true; at.color.needsUpdate = true; }
    NV.info.m.visible = T >= 0;
    if (T >= 0 && p.nowS - NV.infoT > 0.25) {
      NV.infoT = p.nowS;
      const i = T - I, at = h.toWorld([0.56, 0.25, 0]);
      NV.info.m.position.set(at[0], at[1], at[2]);
      jobs.push([NV.info, T < I ? [`input: ${graph.names[T]}  ${nvNum(val(T))}`, 'goes to every memory unit', 'on each wire: weight × this value']
        : T < I + H ? [`memory unit ${i + 1}:  ${nvNum(V.h[i] || 0)}`, `keeps ${Math.round((V.z[i] || 0) * 100)} % of what it held`, `old memory let in: ${Math.round((V.r[i] || 0) * 100)} %`]
          : [`output: drive  ${nvNum(V.y || 0)}`, 'made from what its wires carry', 'the duty the network asks for'], '#fff2c0']);
    }
    let drawn = 0;
    for (let k = 0; k < jobs.length && drawn < (NV.t < 1 ? 4 : 1); k++) { const j = jobs[(NV.turn + k) % jobs.length]; if (nvText(j[0], j[1], j[2])) drawn++; }
    NV.turn += 3;
  }

  return { group: NV.group, build, update, show: (on) => { NV.group.visible = !!on; }, get graph() { return NV.graph; }, get holo() { return NV.holo; } };
}
