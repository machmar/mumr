// Tumblekeep's drawing (THREE, in the engine's common-frame group): the tables that can be picked, the virtual table, the course (its floors,
// rails, plazas and gates as instanced boxes), each side's shelf with its stick and trays, the boulders (building up, ready with a ring,
// rolling with the steering arrow), the fixed blocks by wear, the loose blocks, a block being carried (green where it may go, red where not),
// and the frost on numb hands. Plain shapes. It draws only what the shared state and the host's packet say (Rule 1).
//   inside `common`, common (x, y, z) is THREE (x, z, -y), a quaternion [qx, qy, qz, qw] is THREE (qx, qz, -qy, qw)
const T = window.TUMBLE, A = window.APP;

export function createDraw({ THREE, parent }) {
  const root = new THREE.Group(); root.name = 'tumblekeep'; parent.add(root);
  const v3 = (p) => new THREE.Vector3(p[0], p[2], -p[1]);
  const q3 = (q) => new THREE.Quaternion(q[0], q[2], -q[1], q[3]);
  const setQ = (o, q) => o.quaternion.copy(q3(q));
  const mat = (colour, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: colour, roughness: 0.75, metalness: 0 }, o));
  const SIDE = A.SIDES.map((s) => s.colour), grey = new THREE.Color(0x3a3a3a);
  const M = { floor: mat(0xc9c2b4), rail: mat(0x6f6a62), plaza: mat(0xf0dfb8), wood: mat(0x8a6a48), stick: mat(0x333333), side: SIDE.map((c) => mat(c)),
    loose: SIDE.map((c) => mat(new THREE.Color(c).lerp(new THREE.Color(0xffffff), 0.4))), ghost: mat(0x3ccf6e, { transparent: true, opacity: 0.5 }),
    refused: mat(0xe04040, { transparent: true, opacity: 0.6 }), rubble: mat(0x4a4540, { roughness: 1 }), held: SIDE.map((c) => mat(c, { transparent: true, opacity: 0.9 })),
    mark: new THREE.LineBasicMaterial({ color: 0x3ccf6e }), frost: mat(0xbfe6ff, { transparent: true, opacity: 0.45 }), dim: mat(0x888888, { transparent: true, opacity: 0.5 }) };
  const BOX = new THREE.BoxGeometry(1, 1, 1), BALL = new THREE.SphereGeometry(1, 24, 16), ROD = new THREE.CylinderGeometry(0.004, 0.004, 1, 8);
  const box = (size, m) => { const o = new THREE.Mesh(BOX, m); o.scale.set(size[0], size[2], size[1]); return o; };
  const place = (o, p, q) => { o.position.copy(v3(p)); if (q) setQ(o, q); return o; };

  // ---- the tables (Setup): an outline on each top, white if it can be picked, red if too small; the pointed one brighter
  const tableG = new THREE.Group(); root.add(tableG);
  let tablesKey = null;
  function drawTables(list, pointed, show) {
    tableG.visible = show;
    if (!show) return;
    const key = JSON.stringify(list.map((t) => [t.id, t.ok]));
    if (key !== tablesKey) {
      tablesKey = key; tableG.clear();
      for (const t of list) {
        const c = Math.cos(t.ang), s = Math.sin(t.ang), pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => v3([t.cx + i * t.hx * c - j * t.hy * s, t.cy + i * t.hx * s + j * t.hy * c, t.z + 0.004]));
        const line = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: t.ok ? 0xffffff : 0xff4040, transparent: true, opacity: 0.35 }));
        line.userData.id = t.id; tableG.add(line);
      }
    }
    for (const l of tableG.children) l.material.opacity = l.userData.id === pointed ? 1 : 0.35;
  }

  // ---- the virtual table: a top and four legs
  const virt = new THREE.Group(); root.add(virt);
  let virtKey = null;
  function drawVirtual(t) {
    virt.visible = !!(t && t.virtual);
    if (!virt.visible) return;
    const key = JSON.stringify(t);
    if (key === virtKey) return;
    virtKey = key; virt.clear();
    const g = new THREE.Group(), top = box([2 * t.hx, 2 * t.hy, 0.04], M.wood); top.position.set(0, t.z - 0.02, 0); g.add(top);
    for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const leg = box([0.05, 0.05, t.z - 0.04], M.wood); leg.position.set(i * (t.hx - 0.06), (t.z - 0.04) / 2, -j * (t.hy - 0.06)); g.add(leg); }
    g.position.set(t.cx, 0, -t.cy); g.rotation.y = t.ang; virt.add(g);
  }

  // ---- the course: one instanced mesh a kind of fixture (a few hundred boxes), the shelves, the trays
  const courseG = new THREE.Group(); root.add(courseG);
  const sticks = [0, 1].map((k) => { const g = new THREE.Group(), rod = new THREE.Mesh(ROD, M.stick), knob = new THREE.Mesh(BALL, M.side[k]), base = new THREE.Mesh(BALL, M.stick); knob.scale.setScalar(0.012); base.scale.set(0.02, 0.006, 0.02); g.add(rod, knob, base); root.add(g); return { g, rod, knob, base }; });
  const trays = [0, 1].map(() => ({ fixed: null, loose: null }));
  let courseKey = null;
  function drawCourse(c) {
    const key = c ? JSON.stringify([c.table, c.map]) : null;
    courseG.visible = !!c; for (const st of sticks) st.g.visible = !!c;
    if (key === courseKey) return;
    courseKey = key; courseG.clear();
    if (!c) return;
    const groups = {};
    for (const f of c.fixtures) { if (f.kind === 'shelf') continue; const g = f.kind === 'gate' ? `gate${f.side}` : f.kind; (groups[g] = groups[g] || []).push(f); }     // (the shelves are drawn below with their posts)
    const m4 = new THREE.Matrix4(), sc = new THREE.Vector3();
    for (const [g, list] of Object.entries(groups)) {
      const m = g === 'floor' ? M.floor : g === 'rail' || g === 'rim' ? M.rail : g === 'plaza' ? M.plaza : M.side[+g.slice(4)];
      const inst = new THREE.InstancedMesh(BOX, m, list.length);
      list.forEach((f, i) => { sc.set(f.size[0], f.size[2], f.size[1]); m4.compose(v3(f.p), q3(f.q), sc); inst.setMatrixAt(i, m4); });
      inst.instanceMatrix.needsUpdate = true; courseG.add(inst);
    }
    for (const k of [0, 1]) {
      const sh = c.shelves[k], g = new THREE.Group(), top = box(sh.size, M.wood); top.position.y = -0.01; g.add(top);
      const post = box([0.04, 0.04, c.table.z - 0.02], M.wood); post.position.y = -(c.table.z) / 2; g.add(post);
      g.position.copy(v3(sh.p)); g.rotation.y = sh.yaw; courseG.add(g);
      const fixed = box(T.BLOCK.fixed, M.side[k]), loose = box(T.BLOCK.loose, M.loose[k]);
      place(fixed, [c.trays[k].fixed[0], c.trays[k].fixed[1], c.trays[k].fixed[2] + T.BLOCK.fixed[2] / 2]).rotation.y = sh.yaw;
      place(loose, [c.trays[k].loose[0], c.trays[k].loose[1], c.trays[k].loose[2] + T.BLOCK.loose[2] / 2]).rotation.y = sh.yaw;
      courseG.add(fixed, loose); trays[k] = { fixed, loose };
    }
  }
  // a tray's block is greyed out while its side cannot pay for it
  function drawTrays(state) {
    for (const k of [0, 1]) for (const kind of ['fixed', 'loose']) {
      const o = trays[k][kind];
      if (o) o.material = state && state.gold && state.gold[k] < T.T.COST[kind] ? M.dim : kind === 'fixed' ? M.side[k] : M.loose[k];
    }
  }
  function drawSticks(c, tilts) {
    if (!c) return;
    for (const k of [0, 1]) {
      const a = c.table.ang + (k ? Math.PI : 0), f = [Math.cos(a), Math.sin(a)], r = [Math.sin(a), -Math.cos(a)], t = (tilts && tilts[k]) || [0, 0], b = c.sticks[k];
      const lean = 0.03, kp = [b[0] + (f[0] * t[0] + r[0] * t[1]) * lean, b[1] + (f[1] * t[0] + r[1] * t[1]) * lean, b[2] + T.STICK.H];
      const st = sticks[k], p0 = v3(b), p1 = v3(kp), mid = p0.clone().add(p1).multiplyScalar(0.5), d = p1.clone().sub(p0);
      st.base.position.copy(p0); st.knob.position.copy(p1);
      st.rod.position.copy(mid); st.rod.scale.set(1, d.length(), 1); st.rod.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    }
  }

  // ---- the bodies from the host's packet, a boulder building up on its pad, the ready ring, the steering arrow
  const bodies = new Map();
  const stone = (k, val) => new THREE.Color(SIDE[k]).lerp(new THREE.Color(0x9a948a), 0.7).lerp(grey, 1 - val / 127);
  const building = [0, 1].map((k) => { const o = new THREE.Mesh(BALL, mat(stone(k, 127))); o.visible = false; root.add(o); return o; });
  const rings = [0, 1].map((k) => { const o = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.003, 8, 32), mat(SIDE[k], { emissive: SIDE[k], emissiveIntensity: 0.6 })); o.rotation.x = Math.PI / 2; o.visible = false; root.add(o); return o; });
  const arrows = [0, 1].map((k) => { const g = new THREE.Group(), shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 1, 8), mat(SIDE[k])), head = new THREE.Mesh(new THREE.ConeGeometry(0.009, 0.018, 12), mat(SIDE[k]));
    g.add(shaft, head); g.visible = false; root.add(g); return { g, shaft, head }; });
  const formOf = (it) => (it.kind === 2 || it.kind === 3 || it.kind === 6 ? it.val : 0);           // (a carried block's shape: fixed or loose)
  function meshFor(it) {
    let o = bodies.get(it.i);
    if (o && (o.userData.kind !== it.kind || o.userData.side !== it.side || o.userData.form !== formOf(it))) { root.remove(o); o = null; }
    if (!o) {
      if (it.kind === 0) { o = new THREE.Mesh(BALL, mat(stone(it.side, it.val))); o.scale.setScalar(T.BALL.r); }
      else if (it.kind === 4) o = box(T.BLOCK.fixed, mat(SIDE[it.side]));
      else if (it.kind === 1) o = box(T.BLOCK.loose, M.loose[it.side]);
      else if (it.kind === 5) {                                                     // (the ruins of a fixed block: low dark rubble)
        o = new THREE.Group();
        for (const [x, y, s] of [[-0.012, -0.01, 0.012], [0.008, 0.012, 0.01], [0.014, -0.008, 0.008], [-0.004, 0.004, 0.009]]) { const r = box([s, s * 1.3, s * 0.5], M.rubble); r.position.set(x, s * 0.25, -y); r.rotation.y = x * 90; o.add(r); }
      }
      else if (it.kind === 6) { o = new THREE.LineSegments(new THREE.EdgesGeometry(BOX), M.mark); const b = T.BLOCK.fixed; o.scale.set(b[0], b[2], b[1]); }   // (the snap outline)
      else o = box(it.val ? T.BLOCK.fixed : T.BLOCK.loose, it.kind === 2 ? M.held[it.side] : M.refused);                                          // (a block in the hand)
      Object.assign(o.userData, { kind: it.kind, side: it.side, form: formOf(it), val: -1 });
      bodies.set(it.i, o); root.add(o);
    }
    if ((it.kind === 0 || it.kind === 4) && o.userData.val !== it.val) {             // (a boulder greys and a fixed block darkens as it wears)
      o.userData.val = it.val;
      o.material.color.copy(it.kind === 0 ? stone(it.side, it.val) : new THREE.Color(SIDE[it.side]).lerp(grey, 0.8 * (1 - it.val / 127)));
    }
    return o;
  }
  function drawBodies(c, snap, state, now) {
    const seen = new Set();
    for (const it of (snap && snap.items) || []) { place(meshFor(it), it.p, it.q); seen.add(it.i); }
    for (const [i, o] of bodies) if (!seen.has(i)) { root.remove(o); bodies.delete(i); }
    for (const k of [0, 1]) {
      const playing = !!(c && state && state.phase === 'match' && snap), b = building[k], ring = rings[k], ar = arrows[k];
      b.visible = playing && snap.boulders[k] === 0;
      if (b.visible) { place(b, T.padAt(c, k, T.BALL.r)); b.scale.setScalar(T.BALL.r * (0.3 + 0.7 * snap.build[k])); }
      const boulder = snap && snap.items.find((x) => x.kind === 0 && x.side === k);
      ring.visible = playing && snap.boulders[k] === 1 && !!boulder;
      if (ring.visible) { place(ring, [boulder.p[0], boulder.p[1], boulder.p[2] - T.BALL.r + 0.002]); ring.scale.setScalar(1 + 0.15 * Math.sin(now / 180)); }
      // the steering arrow: on top of a rolling boulder, the way its stick pushes it (forward along its lane, sideways to the lane's right)
      const tilt = (snap && snap.sticks[k]) || [0, 0], m = Math.hypot(tilt[0], tilt[1]);
      ar.g.visible = playing && snap.boulders[k] === 2 && !!boulder && m > 0.15;
      if (ar.g.visible) {
        const a = c.table.ang + (k ? Math.PI : 0), f = [Math.cos(a), Math.sin(a)], r = [Math.sin(a), -Math.cos(a)], L = 0.02 + 0.04 * Math.min(1, m);
        const w = [f[0] * tilt[0] + r[0] * tilt[1], f[1] * tilt[0] + r[1] * tilt[1]];          // (the stick's own directions, as the host pushes)
        const base = [boulder.p[0], boulder.p[1], boulder.p[2] + T.BALL.r + 0.012], dir = new THREE.Vector3(w[0], 0, -w[1]).normalize();
        ar.g.position.copy(v3(base)); ar.g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
        ar.shaft.scale.set(1, L, 1); ar.shaft.position.y = L / 2; ar.head.position.y = L + 0.009;
      }
    }
  }
  // ---- frost on numb hands (hands: [{ id (the host's id, 'p1-left'), points: [[x, y, z] common] }])
  const frost = [];
  function drawFrost(state, hands) {
    const numb = (state && state.numb) || {}, list = (hands || []).filter((h) => numb[h.id]);
    while (frost.length < list.length) { const o = new THREE.Mesh(BALL, M.frost); o.scale.setScalar(0.045); root.add(o); frost.push(o); }
    frost.forEach((o, i) => { o.visible = i < list.length; if (o.visible) { const p = list[i].points[0]; place(o, p); } });
  }

  // ---- money popping up: '-25' out of the tray a block was taken from, '+30' over the side's shelf for a gain (state.events, numbered;
  // only events newer than the first state this page saw, so a page that joins does not get a burst)
  const pops = [];
  let seenEvn = null;
  function popText(text, colour) {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 96;
    const g = cv.getContext('2d'); g.font = 'bold 64px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 8; g.strokeStyle = 'rgba(0,0,0,0.6)'; g.strokeText(text, 128, 48); g.fillStyle = colour; g.fillText(text, 128, 48);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthTest: false }));
    sp.scale.set(0.09, 0.034, 1); root.add(sp); return sp;
  }
  function drawPops(state, c, now) {
    const evs = (state && state.events) || [], top = evs.length ? evs[evs.length - 1].n : 0;
    if (seenEvn === null || !c) seenEvn = top;
    for (const e of evs) if (e.n > seenEvn && c) {
      const at = e.amount < 0 && c.trays[e.side][e.what] ? c.trays[e.side][e.what] : c.shelves[e.side].p;
      const sp = popText(`${e.amount > 0 ? '+' : ''}${e.amount}`, e.amount < 0 ? '#ff7a6b' : '#ffd84a');
      pops.push({ sp, from: [at[0], at[1], at[2] + 0.05], t0: now });
    }
    seenEvn = Math.max(seenEvn, top);
    for (let i = pops.length - 1; i >= 0; i--) {
      const p = pops[i], f = (now - p.t0) / 1500;
      if (f >= 1) { root.remove(p.sp); p.sp.material.map.dispose(); p.sp.material.dispose(); pops.splice(i, 1); continue; }
      place(p.sp, [p.from[0], p.from[1], p.from[2] + 0.12 * f]); p.sp.material.opacity = 1 - f * f;
    }
  }

  function update({ state, course, snap, tables, pointed, now, hands }) {
    drawPops(state, course, now || 0);
    drawTables(tables || [], pointed, !!state && state.phase === 'setup');
    drawVirtual(state && state.table);
    drawCourse(course);
    drawTrays(state);
    drawSticks(course, snap && snap.sticks);
    drawBodies(course, snap, state, now || 0);
    drawFrost(state, hands);
  }
  return { root, update };
}
