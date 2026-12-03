// What Nudgy draws, ONE module for the headset page, the PC view and the webcam page (NOTES item 13: drawing code must not drift between
// them). Moved from Project2 mr/app.js "scene". Everything in `parent`, a group whose frame is a floor plan (THREE (x, z, -y): the
// page's own floor plan on a headset, the common frame on the PC); sim (x, y, z) sits at THREE (x, z, -y).
//   const w = createWorld({ THREE, parent, renderer })
//   w.setLoco({ x, y, th, height, baseZ, plant, inAir }, dt)     where to draw it (the Replica's drawn place where it has one)
//   w.setBalls([[x, y, z, qx, qy, qz, qw, under], ...])
//   w.setRoom(room, showObstacles)     a Nudgy Room (mr/room.js): marks and rugs always, what the headset found only when shown
//   w.setPreview(pv)                   what a hand is marking now: { path } for a rug, { cx, cy, hx, hy, hz, ang, rug } for a box, or null
//   w.board: { mesh, canvas, draw(lay, look), pose(p) }    the shared panel (board.js), p: { x, y, h, yaw, pitch } in `parent`'s frame
import { createMarkDrawing } from './mr/markdraw.js';

export function createWorld({ THREE, parent }) {
  const N = window.NUDGY, A = window.NUDGY_APP;
  const toV = (x, y, z) => new THREE.Vector3(x, z, -y);
  const yawQ = (a) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), a);

  const { group: loco, wheels, R: wheelR } = N.buildLoco(THREE, N.design, { shadows: false });
  parent.add(loco);
  // a soft blob under the loco, so it sits on the real floor (or table) instead of floating over the picture of it
  const blob = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 6, 64, 64, 62);
    gr.addColorStop(0, 'rgba(0,0,0,0.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.14), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.renderOrder = -1;
    return m;
  })();
  parent.add(blob);
  function setLoco(d, dt) {
    loco.position.copy(toV(d.x, d.y, d.height)); loco.rotation.y = d.th;
    blob.position.copy(toV(d.x, d.y, d.baseZ + 0.0015)); blob.rotation.z = d.th; blob.material.opacity = Math.max(0.15, 1 - (d.height - d.baseZ) * 4);
    for (const w of wheels) w.g.rotation.z = N.wheelSpin(w, d.plant, !d.inAir, dt, wheelR);
  }

  // the balls: an orange sphere with dark seams, so that its rolling shows, and a soft blob under it
  const BALL_R = N.mr.things.BALL.r, MD = createMarkDrawing({ THREE, textures: N.mr.textures, ballR: BALL_R });
  const ballMeshes = Array.from({ length: N.mr.things.BALL.max }, () => {
    const m = new THREE.Mesh(MD.ballGeo, MD.ballMat), sh = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.34), blob.material.clone());
    sh.rotation.x = -Math.PI / 2; sh.renderOrder = -1; m.visible = sh.visible = false; parent.add(m); parent.add(sh);
    return { m, sh };
  });
  function setBalls(list) {
    ballMeshes.forEach((o, i) => {
      const b = list[i];
      o.m.visible = o.sh.visible = !!b;
      if (!b) return;
      o.m.position.set(b[0], b[2], -b[1]); o.m.quaternion.set(b[3], b[5], -b[4], b[6]);
      o.sh.position.set(b[0], (b[7] || 0) + 0.002, -b[1]); o.sh.material.opacity = Math.max(0.12, 1 - (b[2] - BALL_R - (b[7] || 0)) * 1.5);
    });
  }

  // what the loco can crash into or stand on, as translucent boxes; marks drawn solid (they stand for the real thing)
  const overlays = new THREE.Group(), marks = new THREE.Group(); parent.add(overlays); parent.add(marks);
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const KIND = { wall: { color: 0x4ea1ff, opacity: 0.16, cap: 0.30 }, furniture: { color: 0x7bd88f, opacity: 0.22, cap: 3 }, mesh: { color: 0xff9f43, opacity: 0.30, cap: 0.09 }, mark: { color: 0xf2c14e, opacity: 0.38, cap: 3 } };
  const kindMat = {};
  for (const [k, v] of Object.entries(KIND)) kindMat[k] = new THREE.MeshBasicMaterial({ color: v.color, transparent: true, opacity: v.opacity, depthWrite: false });
  const topMat = new THREE.MeshBasicMaterial({ color: 0x7bd88f, transparent: true, opacity: 0.16, depthWrite: false });
  const doorMat = new THREE.MeshBasicMaterial({ color: 0x7bd88f, transparent: true, opacity: 0.45, depthWrite: false });
  let drawnFor = null;
  function setRoom(room, show) {
    const key = `${room.version}:${!!show}`;
    if (key === drawnFor) return;
    drawnFor = key;
    for (const grp of [overlays, marks]) while (grp.children.length) { const c = grp.children[0]; if (c.geometry !== unitBox) c.geometry.dispose(); grp.remove(c); }
    for (const o of room.obstacles) if (o.kind === 'mark') MD.box(o, marks);
    for (const p of room.patches) if (p.pts && p.pts.length >= 3) MD.rug(p, marks);
    if (!show) return;
    const by = {};
    for (const o of room.obstacles) if (o.kind !== 'fence' && o.kind !== 'mark') (by[o.kind] = by[o.kind] || []).push(o);
    const m = new THREE.Matrix4();
    for (const [kind, list] of Object.entries(by)) {
      const im = new THREE.InstancedMesh(unitBox, kindMat[kind] || kindMat.mark, list.length);
      list.forEach((o, i) => { const h = Math.min(o.hz, (KIND[kind] || KIND.mark).cap); m.compose(toV(o.cx, o.cy, h / 2), yawQ(o.ang || 0), new THREE.Vector3(o.hx * 2, h, o.hy * 2)); im.setMatrixAt(i, m); });
      im.frustumCulled = false; overlays.add(im);
    }
    const slab = (s, z, mat) => { const mesh = new THREE.Mesh(unitBox, mat); mesh.position.copy(toV(s.cx, s.cy, z)); mesh.quaternion.copy(yawQ(s.ang || 0)); mesh.scale.set(s.hx * 2, 0.004, s.hy * 2); overlays.add(mesh); };
    for (const s of room.surfaces || []) if (s.label !== 'mark') slab(s, s.z + 0.002, topMat);
    for (const d of room.doors || []) slab({ cx: d.cx + d.dx * d.depth / 2, cy: d.cy + d.dy * d.depth / 2, hx: d.half, hy: d.depth / 2 + 0.06, ang: Math.atan2(d.ty, d.tx) }, 0.003, doorMat);
  }

  // what is being marked: a rug's outline as a line, a box as a box
  const preview = new THREE.Mesh(unitBox, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false }));
  preview.visible = false; parent.add(preview);
  const pathLine = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xff8c7a }));
  pathLine.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * 260), 3));
  pathLine.frustumCulled = false; pathLine.visible = false; parent.add(pathLine);
  function setPreview(pv) {
    const path = pv && pv.path;
    pathLine.visible = !!path && path.length > 1;
    if (pathLine.visible) {
      const a = pathLine.geometry.attributes.position, n = Math.min(path.length, 258);
      for (let i = 0; i < n; i++) a.setXYZ(i, path[i][0], 0.006, -path[i][1]);
      a.setXYZ(n, path[0][0], 0.006, -path[0][1]);
      a.needsUpdate = true; pathLine.geometry.setDrawRange(0, n + 1);
    }
    preview.visible = !!pv && !path;
    if (pv && !path) {
      preview.position.copy(toV(pv.cx, pv.cy, pv.hz / 2)); preview.quaternion.copy(yawQ(pv.ang)); preview.scale.set(pv.hx * 2, pv.hz, pv.hy * 2);
      preview.material.color.setHex(pv.rug ? 0xa65e5e : 0xf2c14e);
    }
  }

  // the shared panel: one plane with board.js's picture on it, seen from behind as a blank card
  const B = A.board, BW = 0.48, canvas = document.createElement('canvas'); canvas.width = B.W; canvas.height = B.H;
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(BW, BW * B.H / B.W), new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.FrontSide }));
  const back = new THREE.Mesh(mesh.geometry, new THREE.MeshBasicMaterial({ color: 0x14161c, side: THREE.BackSide }));
  mesh.add(back); mesh.name = 'nudgy-board'; parent.add(mesh);
  const board = {
    mesh, canvas, w: BW, h: BW * B.H / B.W,
    draw(lay, look) { B.draw(canvas.getContext('2d'), lay, look); tex.needsUpdate = true; },
    // (a follower pose -> a mesh, as Project2's posePanel: yaw = the way it faces, pitch = how far it leans back)
    pose(p) { mesh.position.set(p.x, p.h, -p.y); mesh.rotation.set(-(p.pitch || 0), Math.atan2(Math.cos(p.yaw), -Math.sin(p.yaw)), 0, 'YXZ'); },
  };

  return { loco, setLoco, setBalls, setRoom, setPreview, board };
}
