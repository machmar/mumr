/* Lookout simulator: the 3D garden (Three.js r128, global THREE). Builds the house from design.json, the garden,
   procedural birds and animals, weather, the X-ray view and the phone-camera view from the real lens position. */
(function (g) {
  const L = g.Lookout;
  const T = g.THREE;
  const G = L.DATA.geometry;
  const toW = L.houseToWorld;
  const mm = (v) => v / 1000;

  const mat = (c, o = {}) => new T.MeshStandardMaterial({ color: c, roughness: o.r ?? 0.75, metalness: o.m ?? 0, transparent: o.op !== undefined, opacity: o.op ?? 1, emissive: o.e ?? 0x000000, side: o.side ?? T.FrontSide, depthWrite: o.dw ?? true });
  const SH = (m) => { m.castShadow = true; m.receiveShadow = true; return m; };

  /* box in house coordinates (mm) */
  function hbox(x0, x1, y0, y1, z0, z1, material) {
    const m = new T.Mesh(new T.BoxGeometry(mm(x1 - x0), mm(z1 - z0), mm(y1 - y0)), material);
    const c = toW((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    m.position.set(c[0], c[1], c[2]);
    return SH(m);
  }

  /* canvas textures */
  function canvasTex(w, h, draw, repeat = 1) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(repeat, repeat); t.anisotropy = 4;
    return t;
  }
  function noiseFill(ctx, w, h, base, spots, n, rmin, rmax) {
    ctx.fillStyle = base; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < n; i++) { ctx.fillStyle = spots[i % spots.length]; ctx.globalAlpha = 0.25 + Math.random() * 0.5; const r = rmin + Math.random() * (rmax - rmin); ctx.beginPath(); ctx.ellipse(Math.random() * w, Math.random() * h, r, r * (0.4 + Math.random() * 0.6), Math.random() * 3, 0, 7); ctx.fill(); }
    ctx.globalAlpha = 1;
  }
  const GROUND = {
    snow: () => canvasTex(512, 512, (c, w, h) => noiseFill(c, w, h, '#eef2f6', ['#dfe6ee', '#ffffff', '#d3dce6', '#e8edf2'], 2600, 2, 18), 10),
    grass: () => canvasTex(512, 512, (c, w, h) => noiseFill(c, w, h, '#5d8a3e', ['#4f7a34', '#6b9a48', '#7aa955', '#4a6e2f', '#8aa95a'], 5000, 1, 6), 14),
    leaves: () => canvasTex(512, 512, (c, w, h) => noiseFill(c, w, h, '#5f7a3c', ['#b0652a', '#c98c34', '#8a4a22', '#6f6a2e', '#d1a040', '#4f6a30'], 3600, 2, 9), 12),
  };
  const seedTex = () => canvasTex(128, 128, (c, w, h) => noiseFill(c, w, h, '#7a5a34', ['#a4834e', '#3c2a18', '#c2a46c', '#5a3e22'], 900, 1, 3), 2);

  /* ---------------- the house ---------------- */
  function buildHouse(scene) {
    const grp = new T.Group(); scene.add(grp);
    const C = { wall: 0xe8e2d0, base: 0x3f5f49, roof: 0x5a3b2e, feeder: 0xdedad0, dark: 0x2c2f33, glass: 0xbfe0ee, foam: 0xf0d870, pcb: 0x1f7a44, cell: 0xb8bcc2, wood: 0xb98a5a };
    const M = {
      wall: mat(C.wall, { r: 0.85 }), base: mat(C.base), roof: mat(C.roof, { r: 0.7 }), feeder: mat(C.feeder), dark: mat(C.dark, { r: 0.5 }),
      glass: mat(C.glass, { op: 0.28, r: 0.1, dw: false }), wood: mat(C.wood, { r: 0.8 }), cell: mat(C.cell, { r: 0.35, m: 0.6 }),
    };
    const B = G.BASE, W = G.WALL, R = G.ROOF, TR = G.TRAY, H = G.HOPPER, P = G.PERCH;
    const hx = B.x / 2;
    const parts = { xray: [], shell: [] };

    // pole and socket
    const pole = SH(new T.Mesh(new T.CylinderGeometry(0.02, 0.02, L.POLE_H - 0.01, 18), mat(0x3a3d40, { r: 0.4, m: 0.5 })));
    pole.position.set(0, (L.POLE_H - 0.01) / 2, -mm(G.POLE.y)); grp.add(pole);
    const sock = SH(new T.Mesh(new T.CylinderGeometry(mm(G.POLE.od / 2), mm(G.POLE.od / 2), mm(G.POLE.depth), 24), M.base));
    sock.position.set(0, L.POLE_H - mm(G.POLE.depth) / 2, -mm(G.POLE.y)); grp.add(sock);
    // baffle (toggle)
    const baffle = SH(new T.Mesh(new T.ConeGeometry(0.22, 0.18, 32, 1, true), mat(0x9aa3a8, { r: 0.3, m: 0.7, side: T.DoubleSide })));
    baffle.position.set(0, 0.95, -mm(G.POLE.y)); baffle.visible = false; grp.add(baffle);

    // base plate and front beam
    grp.add(hbox(-hx, hx, B.y0, B.y1, 0, B.t, M.base));
    grp.add(hbox(-hx, hx, B.y0, B.y0 + 22, B.t, B.t + 10, M.base));

    // side walls (profile follows the roof) with a round window, extruded along x
    const zr = (y) => R.ridge_z - Math.abs(y) * (R.ridge_z - R.eave_z) / R.half_depth - 1;
    const yf = B.y0 + 15;
    for (const sx of [-1, 1]) {
      const sh = new T.Shape();
      const pts = [[yf, B.t], [B.y1, B.t], [B.y1, zr(B.y1)], [0, zr(0)], [yf, zr(yf)]];
      pts.forEach(([y, z], i) => { const u = mm(-y), v = mm(z); i ? sh.lineTo(u, v) : sh.moveTo(u, v); });
      const hole = new T.Path(); hole.absarc(mm(45), mm(110), mm(35), 0, Math.PI * 2, true); sh.holes.push(hole);
      const geo = new T.ExtrudeGeometry(sh, { depth: mm(W), bevelEnabled: false });
      const m = SH(new T.Mesh(geo, M.wall));
      m.rotation.y = -Math.PI / 2;
      m.position.set(sx > 0 ? mm(hx) : mm(-hx + W), L.POLE_H, 0);
      grp.add(m); parts.shell.push(m);
    }
    // back wall + fill flap
    const back = hbox(-hx + W, hx - W, G.BACK.y - W, G.BACK.y, B.t, zr(G.BACK.y), M.wall); grp.add(back); parts.shell.push(back);
    const flap = hbox(-G.BACK.flap_w / 2 - 6, G.BACK.flap_w / 2 + 6, G.BACK.y, G.BACK.y + W, H.z1 - 9, H.z1 - 5 + G.BACK.flap_h + 4, M.roof); grp.add(flap);

    // roof: two slabs and a ridge cap
    const slope = Math.atan2(R.ridge_z - R.eave_z, R.half_depth);
    const Ls = R.half_depth / Math.cos(slope) + 4;
    for (const s of [-1, 1]) {
      const m = SH(new T.Mesh(new T.BoxGeometry(mm(2 * R.half_x), mm(R.t), mm(Ls)), M.roof));
      m.rotation.x = s * slope;
      const mid = toW(0, s * R.half_depth / 2, (R.ridge_z + R.eave_z) / 2 + R.t / 2);
      m.position.set(0, mid[1], s * mm(R.half_depth) / 2);   // s = +1: front slope (+Z), tilted down to the front
      grp.add(m); parts.shell.push(m);
    }
    const cap = SH(new T.Mesh(new T.CylinderGeometry(mm(5), mm(5), mm(2 * R.half_x), 12), M.roof)); cap.rotation.z = Math.PI / 2;
    cap.position.set(0, L.POLE_H + mm(R.ridge_z + 1), 0); grp.add(cap);

    // floating feeding unit: tray + hopper, the seed in both
    const tx = TR.x / 2;
    grp.add(hbox(-tx, tx, TR.y0, TR.y1, TR.z_floor - W, TR.z_floor, M.feeder));
    grp.add(hbox(-tx, tx, TR.y0, TR.y0 + W, TR.z_floor, TR.z_floor + TR.rim, M.feeder));
    grp.add(hbox(-tx, -tx + W, TR.y0, TR.y1, TR.z_floor, TR.z_floor + TR.rim, M.feeder));
    grp.add(hbox(tx - W, tx, TR.y0, TR.y1, TR.z_floor, TR.z_floor + TR.rim, M.feeder));
    const hxp = H.x / 2;
    grp.add(hbox(-hxp, -hxp + W, H.y0, H.y1, H.z0, H.z1, M.feeder));
    grp.add(hbox(hxp - W, hxp, H.y0, H.y1, H.z0, H.z1, M.feeder));
    grp.add(hbox(-hxp, hxp, H.y1 - W, H.y1, H.z0, H.z1, M.feeder));
    grp.add(hbox(-hxp, hxp, H.y0, H.y0 + W, H.z0 + H.slot, H.z0 + 25, M.feeder));
    grp.add(hbox(-hxp, hxp, H.y0, H.y0 + W, H.z1 - 15, H.z1, M.feeder));
    const hwin = hbox(-hxp + 18, hxp - 18, H.y0 + 0.5, H.y0 + 2.5, H.z0 + 23, H.z1 - 13, M.glass); hwin.castShadow = false; grp.add(hwin);
    const sMat = mat(0xffffff, { r: 0.95 }); sMat.map = seedTex();
    const hopSeed = hbox(-hxp + W, hxp - W, H.y0 + W, H.y1 - W, H.z0, H.z0 + 10, sMat); grp.add(hopSeed);
    const traySeed = hbox(-tx + W + 6, tx - W - 6, TR.y0 + W + 8, TR.y1 - 2, TR.z_floor, TR.z_floor + 3, sMat); grp.add(traySeed);
    const snowMat = mat(0xf6f8fb, { r: 0.9 });
    const traySnow = hbox(-tx + W, tx - W, TR.y0 + W, TR.y0 + 60, TR.z_floor, TR.z_floor + 1, snowMat); traySnow.visible = false; grp.add(traySnow);
    const dirt = hbox(-tx + W + 2, tx - W - 2, TR.y0 + W + 2, TR.y1 - 2, TR.z_floor + 0.2, TR.z_floor + 0.6, mat(0x4a3a24, { op: 0.0, dw: false })); grp.add(dirt);

    // perches on their cells, dividers
    const perchMeshes = [];
    G.perch_x.forEach((x) => {
      const rod = SH(new T.Mesh(new T.CylinderGeometry(mm(P.d / 2), mm(P.d / 2), mm(P.len), 12), M.wood));
      rod.rotation.z = Math.PI / 2; const c = toW(x, P.y, P.z); rod.position.set(c[0], c[1], c[2]); grp.add(rod); perchMeshes.push(rod);
      grp.add(hbox(x - 3, x + 3, P.y - 3, P.y + 3, G.PERCH_CELL.z0 + G.PERCH_CELL.h, P.z, M.wood));
    });
    for (let i = 0; i < 3; i++) { const x = (G.perch_x[i] + G.perch_x[i + 1]) / 2; grp.add(hbox(x - 1, x + 1, P.y - 6, P.y + 6, P.z - 6, P.z + P.divider_h, M.feeder)); }

    // load cells (bright in X-ray)
    const cellMats = [];
    const cellMesh = (x0, x1, y0, y1, z0, z1) => { const m2 = mat(C.cell, { r: 0.35, m: 0.6, e: 0x000000 }); cellMats.push(m2); const b = hbox(x0, x1, y0, y1, z0, z1, m2); grp.add(b); return b; };
    const tc = G.TRAY_CELL;
    cellMesh(-tc.w / 2, tc.w / 2, tc.y_free - 6, tc.y_fixed + 20, tc.z0, tc.z0 + tc.h);
    G.perch_x.forEach((x) => cellMesh(x - 3.2, x + 3.2, P.y - 4, P.y - 4 + G.PERCH_CELL.len, G.PERCH_CELL.z0 + 4, G.PERCH_CELL.z0 + 4 + G.PERCH_CELL.h));

    // the phone bay (a group in the bay's own frame)
    const bf = G.bay_frame, BY = G.BAY;
    const bay = new T.Group();
    const bc = toW(bf.centre[0], bf.centre[1], bf.centre[2]);
    bay.position.set(bc[0], bc[1], bc[2]);
    bay.rotation.x = -bf.slope_deg * Math.PI / 180;      // local +Y = out through the back roof, local +Z = up the slope (towards the ridge)
    grp.add(bay);
    const [ox, oy, oz] = bf.outer, [ix, iy, iz] = BY.inner;
    // local axes: x = house x, y = outward normal (towards the roof), z = down the slope towards the back... built so the window faces down-forward
    const bayShellMat = mat(0xd8d4c6, { op: 1 });
    const shell = SH(new T.Mesh(new T.BoxGeometry(mm(ox), mm(oz), mm(oy)), bayShellMat)); bay.add(shell);
    const foamMat = mat(C.foam, { op: 0.45, dw: false }); const foam = new T.Mesh(new T.BoxGeometry(mm(ox - 2 * W), mm(oz - 2 * W), mm(oy - 2 * W)), foamMat); foam.visible = false; bay.add(foam);
    const wy = oy / 2 - BY.window_s;                      // window centre, measured from the ridge end (+Z)
    const win = new T.Mesh(new T.BoxGeometry(mm(BY.window[0]), mm(1.5), mm(BY.window[1])), mat(0x223344, { r: 0.05, m: 0.4, op: 0.85 }));
    win.position.set(mm(BY.window_x), -mm(oz / 2) - 0.0008, mm(wy)); bay.add(win);
    const phoneM = SH(new T.Mesh(new T.BoxGeometry(mm(165), mm(9), mm(76)), mat(0x16181b, { r: 0.3, m: 0.3 })));
    phoneM.position.set(0, -mm(iz / 2) + mm(14), 0); phoneM.visible = false; bay.add(phoneM);
    const screen = new T.Mesh(new T.PlaneGeometry(mm(150), mm(68)), mat(0x1a2a3a, { e: 0x0b1a26 })); screen.rotation.x = -Math.PI / 2; screen.position.set(0, mm(4.6), 0); phoneM.add(screen);
    const boardMat = mat(C.pcb, { r: 0.5, e: 0x000000 });
    const board = SH(new T.Mesh(new T.BoxGeometry(mm(G.BOARD.x), mm(1.6), mm(G.BOARD.y)), boardMat)); board.position.set(-mm(ix / 2) + mm(G.BOARD.x / 2 + 4), -mm(iz / 2) + mm(5), 0); board.visible = false; bay.add(board);
    const fan = new T.Group(); fan.position.set(-mm(ox / 2) - mm(10), mm(iz / 4), mm(-iy / 4)); bay.add(fan);
    const fanBlade = new T.Mesh(new T.BoxGeometry(mm(3), mm(26), mm(6)), mat(0x222222)); fan.add(fanBlade);
    const fanBlade2 = fanBlade.clone(); fanBlade2.rotation.x = Math.PI / 2; fan.add(fanBlade2);
    const fanRing = new T.Mesh(new T.TorusGeometry(mm(15), mm(1.5), 6, 18), mat(0x303030)); fanRing.rotation.y = Math.PI / 2; fan.add(fanRing);
    const door = SH(new T.Mesh(new T.BoxGeometry(mm(14), mm(iz + 10), mm(iy + 10)), mat(0x3f5f49))); door.position.set(mm(hx - (ox / 2)) + mm(ox / 2) - mm(7) + mm(2), 0, 0); bay.add(door);
    parts.shell.push(shell);

    return {
      grp, baffle, hopSeed, traySeed, traySnow, dirt, perchMeshes, cellMats, bay, foam, phoneM, board, boardMat, fan, screen, shellMat: bayShellMat, parts, M,
      setXray(on) {
        for (const m of parts.shell) { m.material.transparent = on; m.material.opacity = on ? 0.16 : 1; m.material.depthWrite = !on; m.castShadow = !on; }
        foam.visible = on; phoneM.visible = on; board.visible = on;
      },
      update(rs, appSnap, t) {
        const frac = L.clamp(rs.seed / rs.capacity, 0, 1);
        const hh = Math.max(0.5, (H.z1 - H.z0 - 4) * L.clamp((rs.seed - 25) / (rs.capacity - 25), 0, 1));
        hopSeed.scale.y = hh / 10; hopSeed.position.y = L.POLE_H + mm(H.z0 + hh / 2); hopSeed.visible = rs.seed > 25;
        traySeed.visible = rs.seed > 2; traySeed.scale.y = L.clamp(rs.seed / 40, 0.2, 1);
        traySnow.visible = rs.snowTray > 0.5; traySnow.scale.y = L.clamp(rs.snowTray / 3, 0.3, 4);
        dirt.material.opacity = 0.5 * rs.dirt;
        baffle.visible = rs.baffle;
        fan.rotation.x += rs.bay.fan ? 0.9 : 0;
        boardMat.emissive.setRGB(0.9 * rs.bay.heater / 100, 0.18 * rs.bay.heater / 100, 0);
        screen.material.emissive.setHex(rs.bay.phoneOn ? 0x1c4060 : 0x000000);
        const loads = rs.cellLoads || [0, 0, 0, 0, 0];
        cellMats.forEach((m, i) => { const k = i === 0 ? L.clamp((loads[0] - G.feeder_tare_g) / 900, 0, 1) : L.clamp(loads[i] / 40, 0, 1); m.emissive.setRGB(0.95 * k, 0.55 * k, 0.1 * k); });
      },
    };
  }

  /* ---------------- birds and animals ---------------- */
  const geo = { s: new T.SphereGeometry(1, 14, 10), cone: new T.ConeGeometry(1, 1, 10), box: new T.BoxGeometry(1, 1, 1), cyl: new T.CylinderGeometry(1, 1, 1, 6) };
  const mcache = {};
  const M2 = (c) => (mcache[c] ||= new T.MeshStandardMaterial({ color: c, roughness: 0.8 }));
  function part(gm, c, sx, sy, sz, x, y, z, parent) { const m = new T.Mesh(gm, M2(c)); m.scale.set(sx, sy, sz); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; }

  function makeBird(spId, male) {
    const sp = L.SPECIES_BY_ID[spId], k = sp.look;
    let look = { ...k };
    if (spId === 'sparrow' && !male) look = { ...k, head: 0x8f7458, cheek: 0xc8b79a, bib: null, back: 0x8f6a44 };
    if (spId === 'chaffinch' && !male) look = { ...k, head: 0x8f8a74, cheek: 0xb9ae94, belly: 0xc8bea8, back: 0x8a8068 };
    const root = new T.Group(), body = new T.Group(); root.add(body);
    const s = sp.len / 14;
    body.scale.setScalar(s);
    part(geo.s, look.back, 0.03, 0.029, 0.046, 0, 0.034, 0, body);
    part(geo.s, look.belly, 0.027, 0.025, 0.038, 0, 0.028, 0.008, body);
    if (spId === 'robin') part(geo.s, look.face, 0.024, 0.024, 0.02, 0, 0.042, 0.03, body);
    const head = new T.Group(); head.position.set(0, 0.064, 0.03); body.add(head);
    part(geo.s, look.head, 0.021, 0.02, 0.021, 0, 0, 0, head);
    if (look.cheek !== look.head) { part(geo.s, look.cheek, 0.006, 0.011, 0.012, 0.016, -0.003, 0.004, head); part(geo.s, look.cheek, 0.006, 0.011, 0.012, -0.016, -0.003, 0.004, head); }
    if (look.face && spId !== 'robin') part(geo.s, look.face, 0.013, 0.011, 0.01, 0, -0.002, 0.014, head);
    if (spId === 'robin') part(geo.s, look.face, 0.016, 0.013, 0.012, 0, -0.004, 0.011, head);
    if (look.stripe) { part(geo.s, look.stripe, 0.004, 0.003, 0.016, 0.018, 0.003, 0.006, head); part(geo.s, look.stripe, 0.004, 0.003, 0.016, -0.018, 0.003, 0.006, head); }
    if (look.bib && male) part(geo.s, look.bib, 0.011, 0.012, 0.008, 0, -0.016, 0.014, head);
    if (look.collar) part(geo.box, look.collar, 0.03, 0.004, 0.006, 0, -0.012, -0.012, head);
    part(geo.s, 0x050505, 0.0035, 0.0035, 0.0035, 0.013, 0.004, 0.014, head);
    part(geo.s, 0x050505, 0.0035, 0.0035, 0.0035, -0.013, 0.004, 0.014, head);
    const beakLen = spId === 'blackbird' ? 0.022 : spId === 'nuthatch' ? 0.02 : spId === 'dove' ? 0.012 : sp.mass < 20 ? 0.011 : 0.014;
    const beak = part(geo.cone, look.beak, 0.0055, beakLen, 0.0055, 0, -0.002, 0.02 + beakLen / 2, head); beak.rotation.x = Math.PI / 2;
    const tail = part(geo.box, look.wing, 0.024, 0.004, 0.05, 0, 0.034, -0.062, body); tail.rotation.x = 0.35;
    const wings = [];
    for (const side of [-1, 1]) {
      const pivot = new T.Group(); pivot.position.set(side * 0.025, 0.046, 0.006); body.add(pivot);
      part(geo.s, look.wing, 0.006, 0.02, 0.042, side * 0.004, 0, -0.012, pivot);
      if (look.bar) part(geo.box, look.bar, 0.004, 0.004, 0.026, side * 0.009, -0.004, -0.006, pivot);
      wings.push(pivot);
    }
    const legs = [];
    for (const side of [-1, 1]) legs.push(part(geo.cyl, 0x6a5a4a, 0.0016, 0.02, 0.0016, side * 0.008, 0.008, 0.01, body));
    root.userData = { body, head, wings, legs, s, spId };
    return root;
  }

  function animateBird(o, b, t) {
    const u = o.userData;
    o.position.set(b.pos[0], b.pos[1], b.pos[2]);
    o.rotation.y = b.yaw;
    const flying = b.state === 'fly';
    u.legs.forEach((l) => (l.visible = !flying));
    if (flying) {
      const ph = Math.sin((b.wing >= 0 ? b.wing : 0) * Math.PI * 2);
      u.wings[0].rotation.z = 0.25 + 1.15 * ph; u.wings[1].rotation.z = -(0.25 + 1.15 * ph);
      u.body.rotation.x = -0.15;
      o.position.y -= 0.04 * u.s;
    } else {
      u.wings[0].rotation.z = 0.05; u.wings[1].rotation.z = -0.05;
      u.body.rotation.x = b.pitch * 0.55;
      u.head.rotation.x = b.pitch * 0.4;
      u.head.rotation.y = Math.sin(t * 2.2 + b.id) * 0.25 * (b.state === 'wait' ? 1.5 : 0.6);
    }
  }

  function makeSquirrel() {
    const r = new T.Group(); const c = 0x9a4a22, cb = 0xe6d2b8;
    part(geo.s, c, 0.05, 0.055, 0.1, 0, 0.06, 0, r); part(geo.s, cb, 0.035, 0.04, 0.06, 0, 0.05, 0.04, r);
    const h = part(geo.s, c, 0.035, 0.034, 0.042, 0, 0.11, 0.08, r);
    part(geo.cone, c, 0.012, 0.03, 0.012, 0.018, 0.145, 0.075, r); part(geo.cone, c, 0.012, 0.03, 0.012, -0.018, 0.145, 0.075, r);
    part(geo.s, 0x050505, 0.006, 0.006, 0.006, 0.02, 0.118, 0.11, r); part(geo.s, 0x050505, 0.006, 0.006, 0.006, -0.02, 0.118, 0.11, r);
    for (let i = 0; i < 6; i++) part(geo.s, c, 0.04 - i * 0.002, 0.045, 0.04, 0, 0.06 + i * 0.035, -0.11 - Math.sin(i / 5 * 2) * 0.05, r);
    return r;
  }
  function makeCat() {
    const r = new T.Group(); const c = 0x3a3836, w = 0xe8e4dc;
    part(geo.s, c, 0.08, 0.1, 0.17, 0, 0.12, 0, r); part(geo.s, w, 0.05, 0.07, 0.05, 0, 0.12, 0.12, r);
    part(geo.s, c, 0.06, 0.055, 0.06, 0, 0.25, 0.12, r);
    part(geo.cone, c, 0.02, 0.05, 0.015, 0.035, 0.31, 0.11, r); part(geo.cone, c, 0.02, 0.05, 0.015, -0.035, 0.31, 0.11, r);
    part(geo.s, 0xc8d038, 0.01, 0.008, 0.006, 0.022, 0.26, 0.175, r); part(geo.s, 0xc8d038, 0.01, 0.008, 0.006, -0.022, 0.26, 0.175, r);
    const tl = part(geo.cyl, c, 0.015, 0.3, 0.015, 0, 0.06, -0.24, r); tl.rotation.x = 1.3;
    return r;
  }
  function makeHawk() {
    const r = new T.Group(); const c = 0x6d7178, u = 0xd8cfc0;
    part(geo.s, c, 0.045, 0.045, 0.17, 0, 0, 0, r); part(geo.s, u, 0.038, 0.035, 0.12, 0, -0.012, 0.02, r);
    part(geo.s, c, 0.035, 0.033, 0.04, 0, 0.01, 0.17, r);
    const wm = new T.MeshStandardMaterial({ color: c, roughness: 0.8, side: T.DoubleSide });
    for (const s of [-1, 1]) { const w = new T.Mesh(new T.BoxGeometry(0.3, 0.008, 0.14), wm); w.position.set(s * 0.16, 0.01, 0.0); w.rotation.z = s * 0.08; r.add(w); }
    const tail = new T.Mesh(new T.BoxGeometry(0.08, 0.006, 0.16), wm); tail.position.set(0, 0, -0.2); r.add(tail);
    return r;
  }

  /* ---------------- garden ---------------- */
  function buildGarden(scene, season, groundKind) {
    const grp = new T.Group(); scene.add(grp);
    const gm = new T.MeshStandardMaterial({ map: GROUND[groundKind](), roughness: 1 });
    const ground = new T.Mesh(new T.PlaneGeometry(60, 60), gm); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; grp.add(ground);
    // spilled seed under the feeder: a darker patch that grows
    const spill = new T.Mesh(new T.CircleGeometry(0.55, 32), new T.MeshStandardMaterial({ map: seedTex(), transparent: true, opacity: 0, roughness: 1, depthWrite: false }));
    spill.rotation.x = -Math.PI / 2; spill.position.set(0, 0.003, 0.05); grp.add(spill);
    // the waiting tree
    const bark = mat(0x5a4636, { r: 0.95 });
    const Tb = L.GARDEN.TREE.base;
    // The birds sit on the core's branch points (L.GARDEN.TREE.branches); the tree is drawn round them. Each branch leaves
    // the trunk lower down, rises through its point (a bird sits about two thirds of the way out, where a branch carries
    // it) and goes on to a thin tip. Twigs fork off in the branch's own direction; leaves sit at the tips, clear of the birds.
    const TRUNK_H = 3.9;
    const trunk = SH(new T.Mesh(new T.CylinderGeometry(0.06, 0.14, TRUNK_H, 12), bark)); trunk.position.set(Tb[0], TRUNK_H / 2, Tb[2]); grp.add(trunk);
    const trunkR = (y) => 0.14 - 0.08 * Math.min(1, y / TRUNK_H);
    const leafy = season === 'spring' || season === 'summer';
    const leafMat = mat(season === 'spring' ? 0x86b04a : 0x4f7a30, { r: 0.9 });
    const leafGeo = new T.IcosahedronGeometry(1, 1), up = new T.Vector3(0, 1, 0);
    const limb = (a, b, r0, r1) => {
      const len = a.distanceTo(b); if (len < 1e-3) return;
      const m = SH(new T.Mesh(new T.CylinderGeometry(r1, r0, len, 6), bark));
      m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(up, b.clone().sub(a).normalize()); grp.add(m);
    };
    const leaf = (p, s) => { if (!leafy) return; const lf = SH(new T.Mesh(leafGeo, leafMat)); lf.scale.set(s, s * 0.75, s); lf.position.copy(p); grp.add(lf); };
    // a twig: from p, along dir turned by yaw (radians, about the vertical) and lifted by rise (radians)
    const twig = (p, dir, yaw, rise, len, r) => {
      const h = Math.atan2(dir.z, dir.x) + yaw, el = Math.asin(Math.max(-1, Math.min(1, dir.y))) + rise;
      const q = p.clone().add(new T.Vector3(Math.cos(h) * Math.cos(el), Math.sin(el), Math.sin(h) * Math.cos(el)).multiplyScalar(len));
      limb(p, q, r, r * 0.35); return q;
    };
    L.GARDEN.TREE.branches.forEach((bp, i) => {
      const perch = new T.Vector3(...bp);
      const out = new T.Vector3(perch.x - Tb[0], 0, perch.z - Tb[2]); const reach = out.length(); out.normalize();
      const y0 = Math.max(1.2, perch.y - 0.3 - 0.45 * reach);
      const base = new T.Vector3(Tb[0], y0, Tb[2]).addScaledVector(out, trunkR(y0) * 0.6);
      const dir = perch.clone().sub(base).normalize();
      const tip = perch.clone().addScaledVector(dir, 0.45 + 0.1 * (i % 3)).add(new T.Vector3(0, 0.1, 0));
      const r0 = Math.min(0.045, 0.022 + 0.012 * reach);
      limb(base, perch, r0, 0.014); limb(perch, tip, 0.014, 0.004);
      const tipDir = tip.clone().sub(perch).normalize(), s = i % 2 ? 1 : -1;
      // twigs: one fork before the bird, two near the tip, turned to alternate sides
      const mid = base.clone().lerp(perch, 0.55);
      const t1 = twig(mid, dir, 0.6 * s, 0.35, 0.35, 0.01);
      const t2 = twig(tip.clone().lerp(perch, 0.35), tipDir, -0.7 * s, 0.25, 0.28, 0.006);
      const t3 = twig(tip, tipDir, 0.45 * s, 0.4, 0.18, 0.004);
      leaf(tip.clone().add(new T.Vector3(0, 0.12, 0)), 0.34); leaf(t1, 0.24); leaf(t2, 0.22); leaf(t3, 0.18);
    });
    // a crown: a few shoots from the top of the trunk
    for (let k = 0; k < 5; k++) {
      const a = k * 2.4 + 0.5, top = new T.Vector3(Tb[0], TRUNK_H - 0.15, Tb[2]);
      const q = top.clone().add(new T.Vector3(Math.cos(a) * 0.45, 0.55 + 0.1 * (k % 2), Math.sin(a) * 0.45));
      limb(top, q, 0.02, 0.005); leaf(q, 0.3);
    }
    if (leafy) leaf(new T.Vector3(Tb[0], TRUNK_H + 0.3, Tb[2]), 0.55);
    // an evergreen bush
    const bushMat = mat(0x2f5a34, { r: 0.95 });
    const Bb = L.GARDEN.BUSH.base;
    for (let i = 0; i < 9; i++) { const s = SH(new T.Mesh(new T.IcosahedronGeometry(0.35 + (i % 3) * 0.08, 1), bushMat)); s.position.set(Bb[0] + Math.cos(i * 2.1) * 0.35, 0.35 + (i % 4) * 0.16, Bb[2] + Math.sin(i * 2.1) * 0.35); grp.add(s); }
    // fence and hedge round the garden, a house wall behind
    const fenceMat = mat(0x7a6048, { r: 0.9 });
    for (let x = -10; x <= 10; x += 0.14) { const p = SH(new T.Mesh(new T.BoxGeometry(0.11, 1.4, 0.03), fenceMat)); p.position.set(x, 0.7, -7); grp.add(p); }
    for (const sx of [-1, 1]) { const h = SH(new T.Mesh(new T.BoxGeometry(0.9, 1.8, 14), mat(0x2f4f2f, { r: 1 }))); h.position.set(sx * 10.5, 0.9, 0); grp.add(h); }
    const wall = new T.Mesh(new T.BoxGeometry(14, 6, 0.3), mat(0xd9cdb8, { r: 1 })); wall.position.set(-2, 3, -12); grp.add(wall);
    const roof = new T.Mesh(new T.BoxGeometry(14.6, 0.3, 4), mat(0x7a3a2a)); roof.position.set(-2, 6.2, -11); roof.rotation.x = 0.5; grp.add(roof);
    for (let i = 0; i < 4; i++) { const w = new T.Mesh(new T.PlaneGeometry(1.2, 1.4), mat(0x2a3a4a, { r: 0.2, e: 0x000000 })); w.position.set(-7 + i * 3.2, 3.2, -11.84); grp.add(w); w.userData.window = true; grp.userData.windows = (grp.userData.windows || []).concat(w); }
    return { grp, spill, ground };
  }

  /* ---------------- weather particles ---------------- */
  /* Each drop and flake has its own speed, and one that reaches the ground goes back up by exactly the 8 m height,
     keeping its overshoot. Restarting all of them at 8 m (and one speed for all) snapped the drops that landed in the
     same frame onto one height, so after a few seconds the rain fell in sheets. */
  function buildPrecip(scene) {
    const N = 4000, H = 8, pos = new Float32Array(N * 3), vr = new Float32Array(N), vs = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 16; pos[i * 3 + 1] = Math.random() * H; pos[i * 3 + 2] = (Math.random() - 0.5) * 16;
      vr[i] = 6.2 + Math.random() * 2.6;                // rain 6–9 m/s (drops of 1–3 mm)
      vs[i] = 0.55 + Math.random() * 0.5;               // snow 0.5–1 m/s
    }
    const gsnow = new T.BufferGeometry(); gsnow.setAttribute('position', new T.BufferAttribute(pos, 3));
    const snow = new T.Points(gsnow, new T.PointsMaterial({ color: 0xffffff, size: 0.035, transparent: true, opacity: 0.9, depthWrite: false }));
    const rp = new Float32Array(N * 6);
    for (let i = 0; i < N; i++) { const x = (Math.random() - 0.5) * 16, y = Math.random() * H, z = (Math.random() - 0.5) * 16; rp.set([x, y, z, x, y - 0.18, z], i * 6); }
    const grain = new T.BufferGeometry(); grain.setAttribute('position', new T.BufferAttribute(rp, 3));
    const rain = new T.LineSegments(grain, new T.LineBasicMaterial({ color: 0xaabbcc, transparent: true, opacity: 0.45 }));
    snow.visible = rain.visible = false; scene.add(snow, rain);
    return {
      update(w, dt) {
        snow.visible = w.precip === 'snow'; rain.visible = w.precip === 'rain';
        if (snow.visible) {
          const a = gsnow.attributes.position.array, n = Math.floor(N * L.clamp(w.intensity, 0.15, 1));
          gsnow.setDrawRange(0, n);
          for (let i = 0; i < n; i++) {
            a[i * 3 + 1] -= dt * vs[i]; a[i * 3] += dt * (w.wind * 0.15 + Math.sin(a[i * 3 + 1] * 2 + i) * 0.2);
            if (a[i * 3 + 1] < 0) { a[i * 3 + 1] = ((a[i * 3 + 1] % H) + H) % H; a[i * 3] = (Math.random() - 0.5) * 16; }
            if (a[i * 3] > 8) a[i * 3] -= 16;
          }
          gsnow.attributes.position.needsUpdate = true;
        }
        if (rain.visible) {
          const a = grain.attributes.position.array, n = Math.floor(N * L.clamp(w.intensity, 0.2, 1));
          grain.setDrawRange(0, n * 2);
          for (let i = 0; i < n; i++) {
            let y = a[i * 6 + 1] - dt * vr[i], x = a[i * 6] + dt * w.wind * 0.4;
            if (y < 0) { y = ((y % H) + H) % H; x = (Math.random() - 0.5) * 16; }
            if (x > 8) x -= 16;
            a[i * 6] = x; a[i * 6 + 1] = y; a[i * 6 + 3] = x - w.wind * 0.01; a[i * 6 + 4] = y - vr[i] * 0.026;   // streak ~ the distance in 1/40 s
          }
          grain.attributes.position.needsUpdate = true;
        }
      },
    };
  }

  /* ---------------- the scene ---------------- */
  L.Scene = class {
    constructor(canvas, world) {
      this.canvas = canvas; this.world = world;
      const r = (this.renderer = new T.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true }));
      r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
      r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap;
      r.outputEncoding = T.sRGBEncoding; r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.0;
      const scene = (this.scene = new T.Scene());
      scene.fog = new T.Fog(0xaac4dc, 14, 45);
      this.cam = new T.PerspectiveCamera(42, 1, 0.02, 120);
      this.cam.position.set(1.15, 1.9, 1.75);
      this.controls = new T.OrbitControls(this.cam, canvas);
      this.controls.target.set(0, L.POLE_H + 0.12, 0); this.controls.enableDamping = true; this.controls.maxPolarAngle = Math.PI * 0.495; this.controls.minDistance = 0.25; this.controls.maxDistance = 16;
      this.hemi = new T.HemisphereLight(0xdfe8f2, 0x6a6a5a, 0.55); scene.add(this.hemi);
      this.sun = new T.DirectionalLight(0xfff2dc, 1.6); this.sun.castShadow = true;
      this.sun.shadow.mapSize.set(2048, 2048); const sc = this.sun.shadow.camera; sc.left = -4; sc.right = 4; sc.top = 4; sc.bottom = -4; sc.near = 1; sc.far = 40; this.sun.shadow.bias = -0.0004;
      scene.add(this.sun, this.sun.target);
      this.lamp = new T.PointLight(0xffc27a, 0, 9); this.lamp.position.set(-1.6, 2.6, -11.5); scene.add(this.lamp);
      const scn = L.SCENARIOS[world.scnKey];
      this.garden = buildGarden(scene, scn.season, scn.ground);
      this.house = buildHouse(scene);
      this.precip = buildPrecip(scene);
      this.birdObjs = new Map();
      this.squirrel = makeSquirrel(); this.cat = makeCat(); this.hawk = makeHawk();
      [this.squirrel, this.cat, this.hawk].forEach((o) => { o.visible = false; o.traverse((m) => (m.castShadow = true)); scene.add(o); });
      // the phone camera, from the real lens position along the window normal
      const cam = G.camera, ui = G.bay_frame.u_in;
      const lens = toW(G.BAY.window_x, cam.lens_yz[0], cam.lens_yz[1]);
      this.pcam = new T.PerspectiveCamera(62, 4 / 3, 0.01, 30);
      this.pcam.position.set(lens[0], lens[1] - 0.004, lens[2]);
      const dir = new T.Vector3(0, ui[2], -ui[1]).normalize();
      this.pcam.up.set(0, 1, 0);
      this.pcam.lookAt(this.pcam.position.clone().add(dir));
      this.view = 'garden'; this.xray = false; this.truthLabels = false; this.pip = true;
      this.overlay = null;
    }
    setView(v) {
      this.view = v;
      const presets = { garden: [[3.2, 2.4, 4.6], [0, 1.3, 0]], close: [[0.32, 1.66, 0.62], [0, L.POLE_H + 0.1, -0.02]], tree: [[-1.2, 2.6, 2.4], [-1.6, 2.0, -0.6]] };
      if (presets[v]) { this.cam.position.set(...presets[v][0]); this.controls.target.set(...presets[v][1]); }
    }
    setXray(on) { this.xray = on; this.house.setXray(on); }
    resize() {
      const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
      if (this.canvas.width !== Math.floor(w * this.renderer.getPixelRatio()) || this.canvas.height !== Math.floor(h * this.renderer.getPixelRatio())) {
        this.renderer.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
      }
    }
    sky(w) {
      const e = w.sunElev, cl = w.cloud;
      const day = new T.Color(cl > 0.6 ? 0xb9c3cc : 0x9cc3e8), dusk = new T.Color(0xe7a07a), night = new T.Color(0x0b1224), twi = new T.Color(0x3e4a78);
      let c;
      if (e > 8) c = day; else if (e > 0) c = dusk.clone().lerp(day, e / 8); else if (e > -6) c = twi.clone().lerp(dusk, (e + 6) / 6); else c = night.clone().lerp(twi, L.clamp((e + 12) / 6, 0, 1));
      if (w.precip) c.lerp(new T.Color(0x8a939c), 0.5);
      this.scene.background = c; this.scene.fog.color = c;
      const lux = Math.log10(Math.max(1, w.lux)) / 5;
      this.sun.intensity = e > 0 ? 2.2 * Math.min(1, e / 20 + 0.15) * (1 - 0.7 * cl) : 0;
      this.hemi.intensity = 0.08 + 0.75 * L.clamp(lux, 0, 1);
      const az = w.sunAz * Math.PI / 180, el = Math.max(2, e) * Math.PI / 180;
      this.sun.position.set(Math.sin(az) * Math.cos(el) * 20, Math.sin(el) * 20, -Math.cos(az) * Math.cos(el) * 20);
      this.sun.color.setHex(e < 6 ? 0xffc08a : 0xfff2dc);
      this.lamp.intensity = e < -2 ? 1.2 : 0;
      (this.garden.grp.userData.windows || []).forEach((m) => m.material.emissive.setHex(e < -2 ? 0x8a6a30 : 0x000000));
      this.renderer.toneMappingExposure = e > 0 ? 1.0 : 1.25;
    }
    update(rs, dtReal) {
      this.sky(rs.w);
      this.precip.update(rs.w, dtReal);
      this.house.update(rs);
      this.garden.spill.material.opacity = L.clamp(this.world.nature.spilled / 300, 0, 0.85);
      const seen = new Set();
      for (const b of rs.birds) {
        let o = this.birdObjs.get(b.id);
        if (!o) { o = makeBird(b.sp, b.male); this.birdObjs.set(b.id, o); this.scene.add(o); }
        animateBird(o, b, rs.t); o.visible = true; seen.add(b.id);
      }
      for (const [id, o] of this.birdObjs) if (!seen.has(id)) o.visible = false;
      const place = (o, s, y = 0) => { o.visible = !!s; if (s) { o.position.set(s.pos[0], s.pos[1] + y, s.pos[2]); o.rotation.y = s.yaw; } };
      place(this.squirrel, rs.squirrel); if (rs.squirrel && rs.squirrel.state === 'climb') { this.squirrel.rotation.x = -Math.PI / 2; this.squirrel.position.z = 0.04; } else this.squirrel.rotation.x = 0;
      place(this.cat, rs.cat); place(this.hawk, rs.hawk);
      this.controls.update();
    }
    render() {
      this.resize();
      const r = this.renderer, w = this.canvas.clientWidth, h = this.canvas.clientHeight;
      r.setScissorTest(false);
      if (this.view === 'phone') { this.pcam.aspect = w / h; this.pcam.updateProjectionMatrix(); r.setViewport(0, 0, w, h); r.render(this.scene, this.pcam); this.pcam.aspect = 4 / 3; this.pcam.updateProjectionMatrix(); return; }
      r.setViewport(0, 0, w, h); r.render(this.scene, this.cam);
      if (this.pip) {
        const pw = Math.round(Math.min(340, w * 0.3)), ph = Math.round(pw * 3 / 4), m = 14;
        this.pipRect = { x: m, y: h - ph - m, w: pw, h: ph };
        r.setScissorTest(true); r.setScissor(m, m, pw, ph); r.setViewport(m, m, pw, ph);
        r.render(this.scene, this.pcam); r.setScissorTest(false);
      } else this.pipRect = null;
    }
    /* project a world point into a camera's image rectangle */
    project(p, cam, rect) {
      const v = new T.Vector3(p[0], p[1], p[2]).project(cam);
      return { x: rect.x + (v.x + 1) / 2 * rect.w, y: rect.y + (1 - v.y) / 2 * rect.h, in: v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1 };
    }
    /* A photo for the gallery: the phone camera's own view, narrowed onto one bird (the phone crops its full-size
       picture; 12 MP leaves plenty for a 400 px close-up), with the same window dirt and low-light grain */
    photo(p, size = 400) {
      if (!this.photoRT) { this.photoRT = new T.WebGLRenderTarget(size, size); this.photoCanvas = document.createElement('canvas'); this.photoCanvas.width = this.photoCanvas.height = size; this.photoBuf = new Uint8Array(size * size * 4); this.photoCam = new T.PerspectiveCamera(10, 1, 0.01, 30); }
      const cam = this.photoCam, target = new T.Vector3(p[0], p[1] + 0.03, p[2]);
      cam.position.copy(this.pcam.position); cam.up.set(0, 1, 0); cam.lookAt(target);
      cam.fov = 2 * Math.atan(0.17 / 2 / cam.position.distanceTo(target)) * 180 / Math.PI; cam.updateProjectionMatrix();
      const r = this.renderer, xr = this.xray; if (xr) this.house.setXray(false);
      r.setRenderTarget(this.photoRT); r.render(this.scene, cam); r.readRenderTargetPixels(this.photoRT, 0, 0, size, size, this.photoBuf); r.setRenderTarget(null);
      if (xr) this.house.setXray(true);
      const ctx = this.photoCanvas.getContext('2d'), img = ctx.createImageData(size, size);
      for (let y = 0; y < size; y++) img.data.set(this.photoBuf.subarray((size - 1 - y) * size * 4, (size - y) * size * 4), y * size * 4);
      ctx.putImageData(img, 0, 0);
      const q = this.world.cam.quality(this.world.weather(), this.world.nature);
      if (this.world.nature.window > 0.1) { ctx.fillStyle = `rgba(200,205,210,${0.35 * this.world.nature.window})`; ctx.fillRect(0, 0, size, size); }
      if (q < 0.6) { const n = ctx.getImageData(0, 0, size, size); for (let i = 0; i < n.data.length; i += 4) { const k = (Math.random() - 0.5) * 70 * (1 - q); n.data[i] += k; n.data[i + 1] += k; n.data[i + 2] += k; } ctx.putImageData(n, 0, 0); }
      return this.photoCanvas.toDataURL('image/jpeg', 0.82);
    }
    /* a small JPEG of what the phone camera sees, for the app */
    snapshot(w = 320, h = 240) {
      if (!this.snapRT) { this.snapRT = new T.WebGLRenderTarget(w, h); this.snapCanvas = document.createElement('canvas'); this.snapCanvas.width = w; this.snapCanvas.height = h; this.snapBuf = new Uint8Array(w * h * 4); }
      const r = this.renderer;
      const xr = this.xray; if (xr) this.house.setXray(false);
      r.setRenderTarget(this.snapRT); r.render(this.scene, this.pcam); r.readRenderTargetPixels(this.snapRT, 0, 0, w, h, this.snapBuf); r.setRenderTarget(null);
      if (xr) this.house.setXray(true);
      const ctx = this.snapCanvas.getContext('2d'), img = ctx.createImageData(w, h);
      for (let y = 0; y < h; y++) img.data.set(this.snapBuf.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
      ctx.putImageData(img, 0, 0);
      // the window: smudge when dirty, grain at low light
      const q = this.world.cam.quality(this.world.weather(), this.world.nature);
      if (this.world.nature.window > 0.1) { ctx.fillStyle = `rgba(200,205,210,${0.35 * this.world.nature.window})`; ctx.fillRect(0, 0, w, h); }
      if (q < 0.6) { const n = ctx.getImageData(0, 0, w, h); for (let i = 0; i < n.data.length; i += 4) { const k = (Math.random() - 0.5) * 70 * (1 - q); n.data[i] += k; n.data[i + 1] += k; n.data[i + 2] += k; } ctx.putImageData(n, 0, 0); }
      const boxes = [];
      const rect = { x: 0, y: 0, w, h };
      const fr = this.world.app.lastFrame;
      if (fr && this.world.t - fr.t < 2) for (const d of fr.det) {
        let p;
        if (d.slot === 'tray') { const s = this.world.nature.squirrel; if (!s) continue; p = s.pos; }
        else { const b = this.world.nature.slots[d.slot]; if (!b) continue; p = b.pos; }
        const c = this.project([p[0], p[1] + 0.035, p[2]], this.pcam, rect);
        const dist = this.pcam.position.distanceTo(new T.Vector3(...p));
        const sz = (d.slot === 'tray' && d.sp === 'squirrel' ? 0.16 : 0.07) / dist * h * 0.9;
        boxes.push({ x: c.x / w, y: c.y / h, s: sz / h, sp: d.sp, conf: d.conf });
      }
      return { url: this.snapCanvas.toDataURL('image/jpeg', 0.72), boxes, t: this.world.t, q };
    }
  };
  /* the parts, for a page that draws the house, the animals and the weather in a scene of its own (the MR app: under one group, at the feeder's place) */
  L.SceneParts = { buildHouse, makeSquirrel, makeCat, makeHawk, buildPrecip };
})(typeof globalThis !== 'undefined' ? globalThis : this);
