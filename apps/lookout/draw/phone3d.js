// The 15" phone (DESIGN.md 7): the aluminium phone from look/props3d.js bigPhone, leaning on its fold-out stand on a small side table, its screen the Lookout app drawn by
// appui/canvas.js from the Document's app snapshot. ONE module for the headset page and the PC view. What the screen shows (tab, scroll, the open notification, the filter,
// the command status, the banner, the camera picture) is the Document's, so it is the same on every page; the finger's own scrolling is sent by the page that has it.
// The screen is redrawn at 4 Hz, at once when something it shows changes (a press, a tab), and at 30 Hz while it scrolls or a banner slides.
import * as P3 from '../look/props3d.js';
import { drawPhone } from '../appui/canvas.js';
import { LW, LH, TEX, TOP, TAB_H } from '../appui/layout.js';

const H = 0.92, LEAN = 0.22;           // the screen's centre above the floor; how far the phone leans back
const SW = 0.1609, SH = 0.3487;        // the screen in metres (look/props3d.js)
const ease = (x) => 1 - (1 - x) ** 3;
const hhmm = (s) => String(s || '').slice(0, 5);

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
  const press = {}, ctx = { tab: 'live', scroll: 0, clock: '', lang: 'en', press, status: null, banner: null, open: null, filter: 'all', cleared: 0, fat: null, fan: '-1', cam: null, camBoxes: null, camQ: 1, name: null, look: null, names: L.SPECIES_BY_ID };
  const nameOf = (sp) => { const s = L.SPECIES_BY_ID[sp]; return s ? (ctx.lang === 'cz' && s.cz ? s.cz : s.en) : sp; };
  ctx.name = nameOf; ctx.look = (sp) => (L.SPECIES_BY_ID[sp] || {}).look;
  let lay = { w: LW, h: LH, buttons: [] }, drawnAt = -1e9, key = '', draws = 0, height = 800, shown = 0, bannerNote = null;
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
    ctx.tab = bp.tab; ctx.scroll = Math.max(0, Math.min(shown, Math.max(0, height - (LH - TOP - TAB_H)))); ctx.clock = hhmm(snap.clock); ctx.lang = g2.lang || 'en';
    ctx.open = bp.open; ctx.filter = bp.filter; ctx.cleared = bp.cleared; ctx.fat = bp.fat; ctx.fan = bp.fan; ctx.camQ = snap.device && snap.device.camQ !== null && snap.device.camQ !== undefined ? snap.device.camQ : 1;
    ctx.status = ps && ps.state && serverMs - ps.at < 12000 ? ps.state : null;
    // a banner: slides down over 220 ms, holds 3 s, slides up
    let bu = 0; ctx.banner = null;
    if (ps && ps.banner) {
      const age = serverMs - ps.banner.at;
      bu = age < 0 || age > 3440 ? 0 : age < 220 ? ease(age / 220) : age < 3220 ? 1 : 1 - ease((age - 3220) / 220);
      if (bu > 0) { if (!bannerNote || bannerNote.id !== ps.banner.id) bannerNote = (snap.notes || []).find((n) => n.id === ps.banner.id) || bannerNote; if (bannerNote && bannerNote.id === ps.banner.id) ctx.banner = { note: bannerNote, u: bu }; }
    }
    // the camera picture (one decode when a new one arrived)
    const ci = doc.camimg;
    if (ci && ci !== imgFor) { imgFor = ci; img.src = ci.jpg; }
    ctx.cam = ci && img.complete && img.naturalWidth ? img : null;
    for (const k of Object.keys(press)) delete press[k];
    let tk = '';
    for (let i = 0; i < touches.length; i++) { const t = touches[i]; press[t.button] = t.held ? 1 : 0.35; tk += `${t.button}${t.held ? '!' : '.'}`; }
    const k = `${ctx.tab}|${ctx.scroll.toFixed(0)}|${ctx.open}|${ctx.filter}|${ctx.cleared}|${ctx.fat}|${ctx.fan}|${ctx.status}|${bu.toFixed(2)}|${tk}|${ctx.lang}|${ci ? ci.at : 0}|${ctx.clock}`;
    const changed = k !== key;
    if (!(changed ? perfMs - drawnAt >= 33 : perfMs - drawnAt >= 250)) return;       // (30 Hz at most while something moves, 4 Hz otherwise)
    key = k; drawnAt = perfMs;
    const out = drawPhone(g, snap, ctx);
    height = out.height;
    // the buttons the engine's board presses: the tab bar, and what is in the picture between the header and the tabs (a button scrolled out of sight is not one)
    const bx = out.boxes, btn = [];
    for (let i = 0; i < bx.length; i++) { const b = bx[i], tabBar = b.id.startsWith('tab:'); if (tabBar || (b.y + b.h > TOP && b.y < LH - TAB_H)) btn.push(b); }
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
  return { rig, phone, update, boardPose, boardLay, toScreen, scroller, PX, get shown() { return shown; }, get height() { return height; }, get draws() { return draws; }, setShown: (v) => { shown = v; }, get ctx() { return ctx; }, canvas };
}
