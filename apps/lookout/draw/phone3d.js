// The 15" phone (DESIGN.md 7, 17): the aluminium phone from look/props3d.js bigPhone, leaning on its fold-out stand on a small side table. Its screen is the simulator's OWN app
// (app.html + appui/ui.js, in a hidden iframe: phone.js), rasterised onto the screen texture; this module only holds the body, the pose and the board the engine presses.
// ONE module for the headset page and the PC view. Where it stands is the Document's `bigphone`; what the screen shows is the app's, the same on every page (phone.js replays every touch).
import * as P3 from '../look/props3d.js';
import { mergeStatic } from './merge.js';

const H = 0.92, LEAN = 0.22;           // the screen's centre above the floor; how far the phone leans back
const SW = 0.1609, SH = 0.3487;        // the screen in metres (look/props3d.js)

// app: phone.js's object (its canvas, its buttons, whether a new picture is ready), or null while there is none
export function createPhone({ THREE, L, LK, parent, mats, app = null }) {
  const canvas = app ? app.canvas : Object.assign(document.createElement('canvas'), { width: 8, height: 16 });
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const rig = new THREE.Group(); rig.name = 'bigphone'; parent.add(rig);
  const phone = P3.bigPhone(THREE, mats, tex); phone.rotation.x = -LEAN; rig.add(phone);
  // a small side table under it (the design has none: the phone has to stand on something, and a real room's table may not be there)
  const table = new THREE.Group(); rig.add(table);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.03, 40), mats.ash); top.position.set(0, -(H - 0.705), -0.02); table.add(top);
  const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.69, 12), mats.steel); leg.position.set(0, -(H - 0.345), -0.02); table.add(leg);
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.16, 0.02, 32), mats.steelDark); foot.position.set(0, -(H - 0.01), -0.02); table.add(foot);
  mergeStatic(THREE, phone, [phone.userData.screen]); mergeStatic(THREE, table);
  const legM = table.children.find((c) => c.material === mats.steel), footM = table.children.find((c) => c.material === mats.steelDark), LT = -(H - 0.69);      // (the leg's top in the rig's frame; its foot at -H)
  let lay = { w: 360, h: 780, buttons: [] }, shown = -1, draws = 0;
  const pose = { x: 0, y: 0, yaw: 0, z: 0 }, eased = { yaw: null };
  const _v = new THREE.Vector3();

  // doc: the Document; touches: this frame's fingertips at the phone's board (unused: the app shows its own press)
  function update(doc, touches, perfMs, dt) {
    const bp = doc.bigphone;
    if (!bp) { rig.visible = false; return; }
    rig.visible = true; pose.x = bp.x; pose.y = bp.y; pose.yaw = bp.yaw; pose.z = bp.z || 0;
    if (eased.yaw === null) eased.yaw = bp.yaw;
    eased.yaw += Math.atan2(Math.sin(bp.yaw - eased.yaw), Math.cos(bp.yaw - eased.yaw)) * (1 - Math.exp(-dt * 10));
    rig.position.set(bp.x, H + pose.z, -bp.y);
    { const s = (0.69 + pose.z) / 0.69; legM.scale.y = s; legM.position.y = LT * (1 - s); footM.position.y = -pose.z; } rig.rotation.set(0, eased.yaw + Math.PI / 2, 0);      // (lifted: the table's leg grows down to the floor, its foot stays on it)
    if (app) { lay = app.lay; if (app.drawn !== shown) { shown = app.drawn; tex.needsUpdate = true; draws++; } }
  }
  const boardPose = () => (rig.visible ? { x: pose.x, y: pose.y, h: H + pose.z, yaw: eased.yaw === null ? pose.yaw : eased.yaw, pitch: LEAN } : null);
  const boardLay = () => lay;
  // a point in `parent`'s frame (THREE) on the glass: { u, v (m from the top left), d (m in front of it) } into `out`
  function toScreen(p, out) {
    const s = phone.userData.screen; _v.set(p[0], p[1], p[2]); parent.localToWorld(_v); s.worldToLocal(_v);
    out.u = _v.x + SW / 2; out.v = SH / 2 - _v.y; out.d = _v.z; return out;
  }
  const PX = 360 / SW;                     // the app's px per metre of glass
  return { rig, phone, update, boardPose, boardLay, toScreen, PX, get draws() { return draws; } };
}
