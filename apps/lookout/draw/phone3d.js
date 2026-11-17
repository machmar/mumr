// The 15" phone (DESIGN.md 7): the aluminium phone from look/props3d.js bigPhone, leaning on its fold-out stand on a small side table, its screen the Lookout app of the simulator drawn by
// appui/canvas.js (through appui/view.js) from the Document's app snapshot. ONE module for the headset page and the PC view. What the screen shows (tab, scroll, the Feed's filter and its
// cleared notes, the open bird, the command status, the camera picture) is the Document's, so it is the same on every page; the finger's own scrolling is sent by the page that has it.
// The screen is redrawn at 4 Hz, at once when something it shows changes (a press, a tab), and at 30 Hz while it scrolls or something on it moves.
import * as P3 from '../look/props3d.js';
import { createView } from '../appui/view.js';
import { LW, LH, TEX, TOP, TAB_H, VIEW_H } from '../appui/layout.js';

const H = 0.92, LEAN = 0.22;           // the screen's centre above the floor; how far the phone leans back
const SW = 0.1609, SH = 0.3487;        // the screen in metres (look/props3d.js)

export function createPhone({ THREE, L, LK, parent, mats }) {
  const canvas = Object.assign(document.createElement('canvas'), { width: TEX[0], height: TEX[1] }), g = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const rig = new THREE.Group(); rig.name = 'bigphone'; parent.add(rig);
  const phone = P3.bigPhone(THREE, mats, tex); phone.rotation.x = -LEAN; rig.add(phone);
  // a small side table under it (the design has none: the phone has to stand on something, and a real room's table may not be there)
  const table = new THREE.Group(); rig.add(table);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.03, 40), mats.ash); top.position.set(0, -(H - 0.705), -0.02); table.add(top);
  const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.69, 12), mats.steel); leg.position.set(0, -(H - 0.345), -0.02); table.add(leg);
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.16, 0.02, 32), mats.steelDark); foot.position.set(0, -(H - 0.01), -0.02); table.add(foot);
  const img = new Image(); let imgFor = null;
  const view = createView(L), press = {}, dark = typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches;
  const st = { dark, tab: 'live', scroll: 0, lang: 'en', filter: 'all', fscroll: 0, cleared: 0, undo: null, seen: 0, bird: null, fat: null, fan: null, status: null, press, img: null, boxes: null, camQ: 1, stale: false };
  let lay = { w: LW, h: LH, buttons: [] }, drawnAt = -1e9, key = '', draws = 0, height = 800, shown = 0, anim = false, lastSnap = null;
  const pose = { x: 0, y: 0, yaw: 0 }, eased = { yaw: null }, scroller = new LK.Scroller();
  const _v = new THREE.Vector3();

  // doc: the Document; serverMs: the server's time; touches: this frame's fingertips at the phone's board; mine: whether this page's finger has the scroll (it owns `scroller`)
  function update(doc, serverMs, touches, perfMs, dt, mine) {
    const bp = doc.bigphone, snap = doc.asnap;
    if (!bp) { rig.visible = false; return; }
    rig.visible = true; pose.x = bp.x; pose.y = bp.y; pose.yaw = bp.yaw;
    if (eased.yaw === null) eased.yaw = bp.yaw;
    eased.yaw += Math.atan2(Math.sin(bp.yaw - eased.yaw), Math.cos(bp.yaw - eased.yaw)) * (1 - Math.exp(-dt * 10));
    rig.position.set(bp.x, H, -bp.y); rig.rotation.set(0, eased.yaw + Math.PI / 2, 0);
    if (!snap) return;
    // the scroll: this page's finger (and the momentum after it), else the one the Document says, eased
    shown = mine ? scroller.pos : shown + (bp.scroll - shown) * (1 - Math.exp(-dt * 14));
    const ps = doc.pstatus, g2 = doc.game || {};
    st.tab = bp.tab; st.scroll = Math.max(0, Math.min(shown, Math.max(0, height - VIEW_H))); st.lang = g2.lang || 'en';
    st.filter = bp.filter; st.fscroll = bp.fscroll; st.cleared = bp.cleared; st.undo = bp.undo; st.seen = bp.seen === null ? 0 : bp.seen; st.bird = bp.bird; st.fat = bp.fat; st.fan = bp.fan;
    st.camQ = snap.device && snap.device.camQ !== null && snap.device.camQ !== undefined ? snap.device.camQ : 1;
    st.status = ps && ps.state && serverMs - ps.at < 12000 ? { state: ps.state, label: ps.label } : null;
    // the camera picture (one decode when a new one arrived) and the boxes the app found in it (the host's, once a second)
    const ci = doc.camimg;
    if (ci && ci !== imgFor) { imgFor = ci; img.src = ci.jpg; }
    st.img = ci && img.complete && img.naturalWidth ? img : null; st.boxes = doc.camboxes || null;
    for (const k of Object.keys(press)) delete press[k];
    let tk = '';
    for (let i = 0; i < touches.length; i++) { const t = touches[i]; press[t.button] = t.held ? 1 : 0.35; tk += `${t.button}${t.held ? '!' : '.'}`; }
    const k = `${st.tab}|${st.scroll.toFixed(0)}|${st.filter}|${st.fscroll.toFixed(0)}|${st.cleared}|${st.undo}|${st.seen}|${st.bird}|${st.fat}|${st.fan}|${st.status ? st.status.state + st.status.label : ''}|${tk}|${st.lang}|${ci ? ci.at : 0}|${snap === lastSnap ? 0 : 1}`;
    const changed = k !== key;
    if (!(changed ? perfMs - drawnAt >= 33 : perfMs - drawnAt >= (anim ? 33 : 250))) return;       // (30 Hz at most while something moves, 4 Hz otherwise)
    key = k; drawnAt = perfMs; lastSnap = snap;
    const out = view.draw(g, snap, st, perfMs);
    height = out.height; anim = out.anim;
    // the buttons the engine's board presses: the tab bar, the bird sheet's, and what is in the picture between the header and the tabs (a button scrolled out of sight is not one)
    const bx = out.boxes, btn = [];
    for (let i = 0; i < bx.length; i++) { const b = bx[i]; if (b.id.startsWith('tab:') || b.id.startsWith('sheet:') || (b.y + b.h > TOP && b.y < LH - TAB_H)) btn.push(b); }
    lay = { w: LW, h: LH, buttons: btn };
    tex.needsUpdate = true; draws++;
  }
  const boardPose = () => (rig.visible ? { x: pose.x, y: pose.y, h: H, yaw: eased.yaw === null ? pose.yaw : eased.yaw, pitch: LEAN } : null);
  const boardLay = () => lay;
  // a point in `parent`'s frame (THREE) on the glass: { u, v (m from the top left), d (m in front of it) } into `out`
  function toScreen(p, out) {
    const s = phone.userData.screen; _v.set(p[0], p[1], p[2]); parent.localToWorld(_v); s.worldToLocal(_v);
    out.u = _v.x + SW / 2; out.v = SH / 2 - _v.y; out.d = _v.z; return out;
  }
  const PX = LW / SW;                      // layout units per metre of glass
  return { rig, phone, update, boardPose, boardLay, toScreen, scroller, PX, view, get shown() { return shown; }, get height() { return height; }, get draws() { return draws; }, setShown: (v) => { shown = v; }, get ctx() { return st; }, canvas, tapped: (id, now) => view.tapped(id, now) };
}
