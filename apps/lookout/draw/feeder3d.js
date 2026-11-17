// The feeder house, ported from Project4/simulator/view/scene.js buildHouse (three r128, global THREE) to an ES module for three r170: THREE and the core's L are
// handed in. The same house, from the product CAD (L.DATA.geometry), the same colours; what changed is only what r170 needs (sRGB canvas textures, no scene).
// Coordinates are the core's house frame: the pole at the origin, the house at L.POLE_H above it, X to the viewer's right, Y up, the open front towards +Z.
// The caller puts the returned group (`grp`) in the room with the feeder's pose (flight.js: position (x, 0, -y), rotation.y = yaw + pi/2 in the common group).
export function createHouse(T, L) {
  const G = L.DATA.geometry;
  const toW = L.houseToWorld;
  const mm = (v) => v / 1000;
  // (the seed's grain is drawn from a fixed seed: every page makes the same one)
  let rs0 = 12345; const rnd = () => { rs0 = (rs0 * 1664525 + 1013904223) >>> 0; return rs0 / 4294967296; };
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
    const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(repeat, repeat); t.anisotropy = 4; t.colorSpace = T.SRGBColorSpace;
    return t;
  }
  function noiseFill(ctx, w, h, base, spots, n, rmin, rmax) {
    ctx.fillStyle = base; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < n; i++) { ctx.fillStyle = spots[i % spots.length]; ctx.globalAlpha = 0.25 + rnd() * 0.5; const r = rmin + rnd() * (rmax - rmin); ctx.beginPath(); ctx.ellipse(rnd() * w, rnd() * h, r, r * (0.4 + rnd() * 0.6), rnd() * 3, 0, 7); ctx.fill(); }
    ctx.globalAlpha = 1;
  }
  const GROUND = {
    snow: () => canvasTex(512, 512, (c, w, h) => noiseFill(c, w, h, '#eef2f6', ['#dfe6ee', '#ffffff', '#d3dce6', '#e8edf2'], 2600, 2, 18), 10),
    grass: () => canvasTex(512, 512, (c, w, h) => noiseFill(c, w, h, '#5d8a3e', ['#4f7a34', '#6b9a48', '#7aa955', '#4a6e2f', '#8aa95a'], 5000, 1, 6), 14),
    leaves: () => canvasTex(512, 512, (c, w, h) => noiseFill(c, w, h, '#5f7a3c', ['#b0652a', '#c98c34', '#8a4a22', '#6f6a2e', '#d1a040', '#4f6a30'], 3600, 2, 9), 12),
  };
  const seedTex = () => canvasTex(128, 128, (c, w, h) => noiseFill(c, w, h, '#7a5a34', ['#a4834e', '#3c2a18', '#c2a46c', '#5a3e22'], 900, 1, 3), 2);
  /* ---------------- the house ---------------- */
  function buildHouse(parent) {
    const grp = new T.Group(); if (parent) parent.add(grp);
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
  return buildHouse;
}
