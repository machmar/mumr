// The Lookout on createApp: the feeder house on its pole, the host's birds, the readout rail and the world console, drawn from shared things only (the Document
// and the flock packet). There is no simulation here: the PC host runs the core (host.js) and this page draws what it sends (draw/world3d.js, which the PC view uses
// too). The one menu is the world console, a shared board for everybody (engine `boards`, as apps/jenga): its buttons ask the host or change the shared settings.
//   node tools/run.js lookout --http          two tabs: /?name=A&frame=0,0,0 and /?name=B&frame=1,0.5,40      (a PC view: /view.html)
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createApp } from '/mumr/xr/app.js';
import { loadFonts } from './fonts.js';
import { createLookout } from './draw/world3d.js';

const K = window.LK, L = window.Lookout;
const stream = new K.Stream(100);                           // the flock, drawn 100 ms in the past: two states of the host's around then
let scene3d = null, common = null, app = null;
const camW = new THREE.Vector3(), camA = [0, 0, 0], NONE = [];
const hostHere = () => !!app && (app.S.hostHere || app.S.isHost);
const hostBody = () => app.bodies[0];
await loadFonts();                                           // (nothing is drawn on a canvas before the fonts are in)

// the console's buttons: the settings are the shared Document's (doc.js press); the rest is the host's to do (the pages only ask)
function press(id) {
  if (id.startsWith('speed:')) hostBody().ask('speed', { i: Number(id.slice(6)) });
  else if (id.startsWith('jump:')) hostBody().ask('jump', { v: id.slice(5) });
  else if (id.startsWith('f:')) hostBody().ask('fault', { id: id.slice(2) });
  else if (id === 'faults') { const c = app.S.doc.console; if (c) app.S.emit({ k: 'console', x: c.x, y: c.y, yaw: c.yaw, open: !c.open }); }
  else app.S.press(null, id);
}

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
  boards: [{ id: 'console', w: 0.6, panel: false, pose: () => (scene3d ? scene3d.console.boardPose() : null), lay: () => (scene3d ? scene3d.console.boardLay() : { w: 1024, h: 683, buttons: [] }), press }],
  setup: ({ world, scene, renderer, lights, life }) => {
    common = new THREE.Group(); world.add(common);           // the common frame: moved by this page's line-up every frame
    scene3d = createLookout({ THREE, L, LK: K, parent: common, scene, renderer, lights, life: life || ((m) => console.log(m)) });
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
    const touches = a.boardTouches('console');
    scene3d.update(a.S.doc, stream.empty ? null : stream.at(now), a.S.serverNow() / 1000, camA, { touches: touches.length ? touches : NONE, perfMs: now, dt });
    if (a.xr && a.xr()) consoleGrips(a, now);
    perf.frames++; perf.worst = Math.max(perf.worst, now - perf.last); perf.ms += performance.now() - t0; perf.last = now;
    if (now - perf.at >= 5000) {
      const i = a.renderer.info, b = scene3d.birds.info();
      a.life(`lookout perf: ${(perf.frames * 1000 / (now - perf.at)).toFixed(0)} fps, worst frame ${perf.worst.toFixed(0)} ms, scene ${(perf.ms / Math.max(1, perf.frames)).toFixed(2)} ms, ${i.render.calls} draw calls (birds ${b.draws}), ${i.render.triangles} triangles, ${i.memory.textures} textures, ${i.programs ? i.programs.length : 0} programs, flock ${stream.count} states, ${b.birds} birds, rail redraws ${scene3d.rail.redraws}, console redraws ${scene3d.console.draws}`);
      perf.at = now; perf.frames = 0; perf.worst = 0; perf.ms = 0;
    }
  },
  status: () => (hostHere() ? `flock ${stream.count} states` : 'NO HOST: the birds are not here'),
});
window.__lookout = Object.assign(app, { stream, scene3d, common, press });
