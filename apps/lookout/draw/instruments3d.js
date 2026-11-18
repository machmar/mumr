// The instrument board (DESIGN.md 17): a framed glass on a stand beside the console, its texture the instruments.js picture. Where it stands is the Document's `dock`; which of the six
// panels it shows is `dtab`. ONE module for the headset page and the PC view.
const H = 1.0, PITCH = Math.atan2(1.68 - H, 1.0), SW = 0.6, SH = 0.6 * 560 / 900;

export function createDock({ THREE, parent, mats, app }) {
  const tex = new THREE.CanvasTexture(app.canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const rig = new THREE.Group(); rig.name = 'instruments'; parent.add(rig);
  const lean = new THREE.Group(); lean.rotation.x = -PITCH; rig.add(lean);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(SW + 0.04, SH + 0.04, 0.02), mats.ash); frame.position.z = -0.011; lean.add(frame);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(SW, SH), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })); lean.add(glass);
  const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, H - 0.1, 12), mats.steel); leg.position.set(0, -(H - 0.1) / 2 - 0.05, -0.06); rig.add(leg);
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.17, 0.02, 32), mats.steelDark); foot.position.set(0, -H + 0.01, -0.06); rig.add(foot);
  const pose = { x: 0, y: 0, yaw: 0, z: 0 }; let shown = -1, eased = null;
  function update(doc, dt) {
    const d = doc.dock;
    if (!d) { rig.visible = false; return; }
    rig.visible = true; pose.x = d.x; pose.y = d.y; pose.yaw = d.yaw; pose.z = d.z || 0;
    if (eased === null) eased = d.yaw;
    eased += Math.atan2(Math.sin(d.yaw - eased), Math.cos(d.yaw - eased)) * (1 - Math.exp(-dt * 10));
    rig.position.set(d.x, H + pose.z, -d.y);
    leg.scale.y = (H - 0.1 + pose.z) / (H - 0.1); leg.position.y = -(H - 0.1) / 2 - 0.05 - pose.z / 2; foot.position.y = -H + 0.01 - pose.z; rig.rotation.set(0, eased + Math.PI / 2, 0);      // (lifted: the stand grows down to the floor)
    if (app.drawn !== shown) { shown = app.drawn; tex.needsUpdate = true; }
  }
  return { rig, glass, update, boardPose: () => (rig.visible ? { x: pose.x, y: pose.y, h: H + pose.z, yaw: eased === null ? pose.yaw : eased, pitch: PITCH } : null), boardLay: () => app.lay };
}
