// The Lookout on createApp: the feeder house on its pole, the host's birds, the readout rail and the world console, drawn from shared things only (the Document
// and the flock packet). There is no simulation here: the PC host runs the core (host.js) and this page draws what it sends (draw/world3d.js, which the PC view uses
// too). The one menu is the world console, a shared board for everybody (engine `boards`, as apps/jenga): its buttons ask the host or change the shared settings.
//   node tools/run.js lookout --http          two tabs: /?name=A&frame=0,0,0 and /?name=B&frame=1,0.5,40      (a PC view: /view.html)
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createApp } from '/mumr/xr/app.js';
import { loadFonts } from './fonts.js';
import { press as phoneTap, wikiUrl } from './appui/press.js';
import { VIEW_H } from './appui/layout.js';
import { createLookout } from './draw/world3d.js';

const K = window.LK, L = window.Lookout;
const stream = new K.Stream(100);                           // the flock, drawn 100 ms in the past: two states of the host's around then
let scene3d = null, common = null, app = null;
const camW = new THREE.Vector3(), camA = [0, 0, 0], NONE = [];
const hostHere = () => !!app && (app.S.hostHere || app.S.isHost);
const hostBody = () => app.bodies[0];
const PHONE_IDS = /^(tab|filter|feed|fat|cmd|sp|sheet):/;
await loadFonts();                                           // (nothing is drawn on a canvas before the fonts are in)

// the console's buttons: the settings are the shared Document's (doc.js press); the rest is the host's to do (the pages only ask)
function press(id) {
  if (id.startsWith('speed:')) hostBody().ask('speed', { i: Number(id.slice(6)) });
  else if (id.startsWith('jump:')) hostBody().ask('jump', { v: id.slice(5) });
  else if (id.startsWith('f:')) hostBody().ask('fault', { id: id.slice(2) });
  else if (id === 'faults') { const c = app.S.doc.console; if (c) app.S.emit({ k: 'console', x: c.x, y: c.y, yaw: c.yaw, open: !c.open }); }
  else if (PHONE_IDS.test(id)) phonePress(id);
  else app.S.press(null, id);
}

// ---- the 15" phone: its taps (the engine's board press: a fingertip at the glass, or the mouse) change the shared `bigphone` or ask the host; the host answers in `pstatus`
const setPhone = (patch) => { const b = app.S.doc.bigphone; if (b) app.S.emit(Object.assign({ k: 'bigphone' }, b, patch, { by: app.S.me })); };
function phonePress(id) {                                      // what the simulator app's own handlers do (appui/press.js), on the shared state
  const b = app.S.doc.bigphone, snap = app.S.doc.asnap;
  if (!b || !snap) return;
  const r = phoneTap(id, b, snap);
  if (Object.keys(r.patch).length) setPhone(r.patch);
  if (id.startsWith('feed:clear') || id === 'feed:undo' || id.startsWith('lang:')) scene3d.phone.tapped(id, performance.now());
  if (r.cmd) hostBody().ask('phonecmd', { cmd: r.cmd });
  if (r.wiki && !(app.renderer && app.renderer.xr && app.renderer.xr.isPresenting)) window.open(wikiUrl(L, r.wiki, (app.S.doc.game || {}).lang), '_blank', 'noopener');      // (a headset cannot open a page: the link is for the PC view)
}
// scrolling: a drag of the finger on the glass (a headset) or the mouse wheel over it (the desktop); the page that scrolls sends the position 10 times a second
const touches = new Map(), tmpS = { u: 0, v: 0, d: 0 };
let scrollAt = 0, scrollSent = -1, scrolling = false, rowScroll = null, rowEnd = false;
const inFilterRow = (y) => ph0().boardLay().buttons.some((b) => b.id.startsWith('filter:') && y >= b.y - 4 && y <= b.y + b.h + 4);
const ph0 = () => scene3d.phone;
function phoneScroll(a, now, dt) {
  const ph = scene3d.phone, sc = ph.scroller, view = VIEW_H;
  if (a.xr && a.xr() && a.space.ok) {
    const sp = a.space, seen = new Set();
    for (const s of a.everyone || []) {
      if (s.foot || !(s.slot === undefined || s.slot === null)) continue;
      const ix = (s.points || []).find((q) => q.name === 'index'); if (!ix) continue;
      seen.add(s.id);
      const c = sp.toCommon([ix.x, ix.y, ix.z]); ph.toScreen([c[0], c[2], -c[1]], tmpS);
      let t = touches.get(s.id); if (!t) touches.set(s.id, t = new K.Touch());
      const onGlass = tmpS.u > 0 && tmpS.u < 0.1609 && tmpS.v > 0 && tmpS.v < 0.3487;
      const e = t.update(now, onGlass ? tmpS : null);
      if (!e || !e.type) continue;
      if (e.type === 'down') { sc.set(ph.shown, ph.height - view); t.mode = null; t.inRow = inFilterRow(e.v * ph.PX); }
      else if (e.type === 'drag') {                                       // a drag that starts on the Feed's filter row and goes sideways scrolls the row (as in the app); any other scrolls the page
        if (!t.mode) t.mode = t.inRow && Math.abs(e.du) > Math.abs(e.dv) ? 'row' : 'page';
        if (t.mode === 'row') { const b = app.S.doc.bigphone, max = Math.max(0, (ph.view.ctx.fullW || 336) - 336); if (b) { rowScroll = Math.max(0, Math.min(max, (rowScroll === null ? b.fscroll : rowScroll) - e.du * ph.PX)); scrolling = true; } }
        else { sc.drag(e.dv * ph.PX); scrolling = true; }
      }
      else if (e.type === 'up') { if (t.mode !== 'row') sc.release(e.vv * ph.PX); else rowEnd = true; }
    }
    for (const id of [...touches.keys()]) if (!seen.has(id)) { touches.get(id).update(now, null); touches.delete(id); }
  }
  const moving = sc.step(dt);
  if (sc.held || moving) scrolling = true;
  if (scrolling && now - scrollAt >= 100) {
    scrollAt = now;
    if (rowScroll !== null) { setPhone({ fscroll: rowScroll }); if (rowEnd) { rowScroll = null; rowEnd = false; } }
    if (Math.abs(sc.pos - scrollSent) > 0.5) { scrollSent = sc.pos; setPhone({ scroll: sc.pos }); }
    if (!sc.held && !moving && rowScroll === null) { scrolling = false; setPhone({ scroll: sc.pos }); }
  }
}
addEventListener('wheel', (e) => {
  if (!scene3d || !app || !e.target || e.target !== app.renderer.domElement) return;
  const ph = scene3d.phone; if (!ph.rig.visible) return;
  const r = e.target.getBoundingClientRect(); ray.setFromCamera({ x: ((e.clientX - r.left) / r.width) * 2 - 1, y: -((e.clientY - r.top) / r.height) * 2 + 1 }, app.camera);
  if (!ray.intersectObject(ph.phone.userData.screen, false).length) return;
  e.preventDefault(); e.stopImmediatePropagation();
  const dx = e.deltaX || (e.shiftKey ? e.deltaY : 0);                    // a sideways wheel scrolls the Feed's filter row (the app's overflow-x), a plain one the page
  if (dx) { const b = app.S.doc.bigphone; if (b && b.tab === 'feed' && ph.view.ctx.fullW) { setPhone({ fscroll: Math.max(0, Math.min(Math.max(0, ph.view.ctx.fullW - 336), b.fscroll + dx * 0.6)) }); return; } }
  ph.scroller.set(scrolling ? ph.scroller.pos : ph.shown, ph.height - VIEW_H); ph.scroller.drag(-e.deltaY * 0.6); ph.scroller.vel = 0; scrolling = true;
}, { passive: false, capture: true });
const ray = new THREE.Raycaster();

// ---- the knob and the lever in a headset: a pinch at the knob turns it with the hand (the thumb-to-index line on the glass is the hand's roll, one to one) and it
// snaps to a detent on release; a pinch at the lever slides it, and letting go on a notch makes the world jump. What the hand is doing goes to everybody as the Document's
// `ctl` (10 times a second), so the knob and the lever turn and slide on every page; the host does the speed and the jump when the hand lets go.
const grips = new Map();                                      // hand id -> { what: 'knob' | 'lever', ... }
let ctlAt = 0, ctlKey = '';
const tmpP = [0, 0, 0];
function sendCtl(now, knob, lever, jump, force = false) {
  const key = `${knob === null ? '-' : knob.toFixed(0)}|${lever === null ? '-' : lever.toFixed(2)}|${jump}`;
  if (!force && (key === ctlKey || now - ctlAt < 100)) return;
  ctlAt = now; ctlKey = key; app.S.emit({ k: 'ctl', knob, lever, jump, by: app.S.me });
}
function consoleGrips(a, now) {
  const con = scene3d.console, sp = a.space;
  if (!sp.ok || !con.rig.visible) return;
  const face = (p) => { sp.toCommon(p).forEach((v, i) => { tmpP[i] = v; }); const c = [tmpP[0], tmpP[2], -tmpP[1]], f = con.toFace(c); return [(f.x / 0.6 + 0.5) * 1024, (f.z / 0.4 + 0.5) * 683, f.y]; };
  const seen = new Set();
  for (const s of a.everyone || []) {
    if (s.foot || !(s.slot === undefined || s.slot === null)) continue;
    const th = (s.points || []).find((q) => q.name === 'thumb'), ix = (s.points || []).find((q) => q.name === 'index');
    if (!th || !ix) continue;
    seen.add(s.id);
    const T = face([th.x, th.y, th.z]), I = face([ix.x, ix.y, ix.z]), mid = [(T[0] + I[0]) / 2, (T[1] + I[1]) / 2, (T[2] + I[2]) / 2];
    let g = grips.get(s.id);
    if (!g && s.pinch && Math.abs(mid[2]) < 0.07) {
      const clk = a.S.doc.clock, ctl = a.S.doc.ctl || {};
      if (Math.hypot(mid[0] - con.KNOB.x, mid[1] - con.KNOB.y) < 80) {
        const ang = Math.atan2(I[0] - T[0], -(I[1] - T[1])) * 180 / Math.PI, k0 = K.stopAngle(K.speedIndex(clk ? clk.speed : 1));
        grips.set(s.id, g = { what: 'knob', a0: ang, k0, last: K.speedIndex(clk ? clk.speed : 1), angle: k0 });
      } else if (ctl.lever === undefined || ctl.lever === null) {
        const u = (mid[0] - con.LEVER.x0) / (con.LEVER.x1 - con.LEVER.x0), cur = K.REST;
        if (Math.abs(mid[0] - (con.LEVER.x0 + (cur) * (con.LEVER.x1 - con.LEVER.x0))) < 70 && Math.abs(mid[1] - con.LEVER.y) < 60) grips.set(s.id, g = { what: 'lever', u });
      }
    }
    if (!g) continue;
    if (!s.pinch) {                                           // let go: the knob snaps to its detent, the lever's notch (if any) makes the jump, both go home
      if (g.what === 'knob') { hostBody().ask('speed', { i: g.last }); sendCtl(now, null, null, null, true); }
      else { const notch = K.notchFor(g.u); if (notch) hostBody().ask('jump', { v: notch }); sendCtl(now, null, null, null, true); }
      grips.delete(s.id); continue;
    }
    if (g.what === 'knob') {
      const ang = Math.atan2(I[0] - T[0], -(I[1] - T[1])) * 180 / Math.PI;
      let d = ang - g.a0; d = ((d + 540) % 360) - 180;
      g.angle = Math.max(-150, Math.min(150, g.k0 + d)); g.last = K.detentFor(g.angle, g.last);
      sendCtl(now, g.angle, null, null);
    } else {
      g.u = Math.max(K.REST, Math.min(1.08, (mid[0] - con.LEVER.x0) / (con.LEVER.x1 - con.LEVER.x0)));
      sendCtl(now, null, g.u, K.notchFor(g.u));
    }
  }
  for (const id of [...grips.keys()]) if (!seen.has(id)) { grips.delete(id); sendCtl(now, null, null, null, true); }      // (the hand went away)
}

const perf = { at: 0, frames: 0, worst: 0, ms: 0, last: performance.now() };
let aimed = false;
app = await createApp({
  THREE, OrbitControls, anchorKey: 'mumr.lookout.anchor',
  session: { game: K.GAME, player: K.PLAYER, actions: K.ACTIONS, press: K.press, kinds: K.KINDS },
  menu: false,                                               // no menu of each player's own: the world console is the one menu, for everybody
  handMask: true,
  bodies: () => [{ token: K.TOKEN, type: 'flock', policy: 'host', slowEvery: 0, adapter: K.pageAdapter(stream) }],
  boards: [{ id: 'phone', w: 0.1609, panel: false, pose: () => (scene3d ? scene3d.phone.boardPose() : null), lay: () => (scene3d ? scene3d.phone.boardLay() : { w: 360, h: 780, buttons: [] }), press },
    { id: 'console', w: 0.6, panel: false, pose: () => (scene3d ? scene3d.console.boardPose() : null), lay: () => (scene3d ? scene3d.console.boardLay() : { w: 1024, h: 683, buttons: [] }), press }],
  setup: ({ world, scene, renderer, lights, life }) => {
    common = new THREE.Group(); world.add(common);           // the common frame: moved by this page's line-up every frame
    scene3d = createLookout({ THREE, L, LK: K, parent: common, scene, renderer, lights, life: life || ((m) => console.log(m)), emit: (e) => app && app.S.emit(e) });
    scene.userData.lookout = scene3d;
  },
  draw: (a, now) => {
    const t0 = performance.now(), sp = a.space, dt = Math.min(0.1, (now - perf.last) / 1000);
    // the desktop rehearsal's camera starts in front of the feeder (the feeder faces +x, the common frame's x axis: THREE +x), at standing height
    if (!aimed && a.controls) { aimed = true; if (!new URLSearchParams(location.search).has('cam')) { a.camera.position.set(1.7, 1.65, 1.2); a.controls.target.set(0, 1.4, 0); a.controls.update(); } }
    if (sp.ok) { common.position.set(sp.frame.x, sp.fz, -sp.frame.y); common.rotation.set(0, sp.frame.yaw, 0); } else { common.position.set(0, 0, 0); common.rotation.set(0, 0, 0); }
    common.updateMatrixWorld(true);
    a.camera.getWorldPosition(camW); common.worldToLocal(camW);
    camA[0] = camW.x; camA[1] = camW.y; camA[2] = camW.z;
    const ct = a.boardTouches('console'), pt = a.boardTouches('phone');
    phoneScroll(a, now, dt);
    scene3d.update(a.S.doc, stream.empty ? null : stream.at(now), a.S.serverNow() / 1000, camA, { touches: ct.length ? ct : NONE, phoneTouches: pt.length ? pt : NONE, mineScroll: scrolling, rank: 1 + (a.S.me || 0), perfMs: now, dt });
    if (a.xr && a.xr()) consoleGrips(a, now);
    perf.frames++; perf.worst = Math.max(perf.worst, now - perf.last); perf.ms += performance.now() - t0; perf.last = now;
    if (now - perf.at >= 5000) {
      const i = a.renderer.info, b = scene3d.birds.info();
      a.life(`lookout perf: ${(perf.frames * 1000 / (now - perf.at)).toFixed(0)} fps, worst frame ${perf.worst.toFixed(0)} ms, scene ${(perf.ms / Math.max(1, perf.frames)).toFixed(2)} ms, ${i.render.calls} draw calls (birds ${b.draws}), ${i.render.triangles} triangles, ${i.memory.textures} textures, ${i.programs ? i.programs.length : 0} programs, flock ${stream.count} states, ${b.birds} birds, rail redraws ${scene3d.rail.redraws}, console redraws ${scene3d.console.draws}, phone redraws ${scene3d.phone.draws}, camera pictures ${scene3d.camshot ? scene3d.camshot.sent : 0}`);
      perf.at = now; perf.frames = 0; perf.worst = 0; perf.ms = 0;
    }
  },
  status: () => (hostHere() ? `flock ${stream.count} states` : 'NO HOST: the birds are not here'),
});
window.__lookout = Object.assign(app, { stream, scene3d, common, press });
