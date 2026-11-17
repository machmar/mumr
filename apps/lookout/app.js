// The Lookout on createApp (DESIGN.md 17): the simulator's own world, drawn in the room. The PC host runs the simulator's host.js and relays its messages as Document things (host.js);
// this page mirrors them with the simulator's L.RemoteWorld (sim.js), draws the simulator's own house, animals and weather inside one group at the feeder's pose (draw/world3d.js, which the PC
// view uses too), plays its calls through HRTF panners (sound3d.js), and holds the simulator's own phone app in a hidden iframe whose screen is the 15" phone (phone.js). There is no
// simulation here. The one menu is the world console, a shared board for everybody (engine `boards`, as apps/jenga): each button sends the simulator the op its own World panel sends.
//   node tools/run.js lookout --http          two tabs: /?name=A&frame=0,0,0 and /?name=B&frame=1,0.5,40      (a PC view: /view.html)
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createApp } from '/mumr/xr/app.js';
import { loadFonts } from './fonts.js';
import { createLookout } from './draw/world3d.js';
import { createSim, loadSimScene } from './sim.js';
import { createPhoneApp } from './phone.js';
import { createInstruments } from './instruments.js';
import * as Fl from './flight.js';
import { createSound } from './sound3d.js';

const K = window.LK, L = window.Lookout;
let scene3d = null, common = null, app = null;
const camW = new THREE.Vector3(), camA = [0, 0, 0], NONE = [];
const hostHere = () => !!app && !!app.S.doc.simhost;
await loadFonts();                                           // (nothing is drawn on a canvas before the fonts are in)
await loadSimScene(THREE, OrbitControls);                    // (the simulator's scene.js, unchanged, under r170: L.SceneParts)
const sim = createSim(L), sound = createSound(L, THREE);
let phoneApp = null, instruments = null;

// the simulator's ops: a page asks the host (it owns `lookout:simhost`), which writes the op to the simulator's stdin
let armedUntil = 0;
const simOp = (op) => !!op && app.S.request('lookout:simhost', op);

// the console's buttons: the settings are the shared Document's (doc.js press) and, where the simulator keeps them too, its op as well; the rest is the op the World panel sends (ops.js)
function press(id) {
  if (id === 'faults') { const c = app.S.doc.console; if (c) app.S.emit({ k: 'console', x: c.x, y: c.y, yaw: c.yaw, open: !c.open, more: c.more }); return; }
  if (id.startsWith('d:')) { app.S.emit({ k: 'dtab', tab: id.slice(2) }); return; }
  if (id.startsWith('e:')) { phoneApp.press(id); return; }
  if (id === 'more') { const c = app.S.doc.console; if (c) app.S.emit({ k: 'console', x: c.x, y: c.y, yaw: c.yaw, open: c.open, more: !c.more }); return; }
  if (id === 'snd') { if (sound.on) sound.stop(); else sound.start(); return; }               // (per page: it is the listener's ears)
  if (id === 'reset') { if (Date.now() > armedUntil) { armedUntil = Date.now() + 3000; return; } armedUntil = 0; }      // New world: press twice within 3 s
  simOp(K.opFor(id, sim.flags, sim.settings));
  app.S.press(null, id);
}

// ---- the 15" phone: a finger's drag on the glass (a headset) or the mouse wheel over it (the desktop) scrolls the app: a shared event that every page replays into its own copy
const touches = new Map(), tmpS = { u: 0, v: 0, d: 0 };
let scrollAt = 0, scrollDy = 0, scrollXY = [0, 0];
function phoneFingers(a, now) {
  const ph = scene3d.phone;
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
      if (e && e.type === 'drag') { scrollDy += -e.dv * ph.PX; scrollXY[0] = e.u * ph.PX; scrollXY[1] = e.v * ph.PX; }
    }
    for (const id of [...touches.keys()]) if (!seen.has(id)) { touches.get(id).update(now, null); touches.delete(id); }
  }
  if (scrollDy && now - scrollAt >= 100) { scrollAt = now; phoneApp.scroll(scrollXY[0], scrollXY[1], scrollDy); scrollDy = 0; }
}
const ray = new THREE.Raycaster();
addEventListener('wheel', (e) => {
  if (!scene3d || !app || !e.target || e.target !== app.renderer.domElement) return;
  const ph = scene3d.phone; if (!ph.rig.visible) return;
  const r = e.target.getBoundingClientRect(); ray.setFromCamera({ x: ((e.clientX - r.left) / r.width) * 2 - 1, y: -((e.clientY - r.top) / r.height) * 2 + 1 }, app.camera);
  const hit = ray.intersectObject(ph.phone.userData.screen, false)[0];
  if (!hit) return;
  e.preventDefault(); e.stopImmediatePropagation();
  phoneApp.scroll(hit.uv.x * 360, (1 - hit.uv.y) * 780, e.deltaY * 0.6);
}, { passive: false, capture: true });

// ---- the knob and the lever in a headset: a pinch at the knob turns it with the hand (the thumb-to-index line on the glass is the hand's roll, one to one) and it
// snaps to a detent on release; a pinch at the lever slides it, and letting go on a notch makes the world jump. What the hand is doing goes to everybody as the Document's
// `ctl` (10 times a second), so the knob and the lever turn and slide on every page; the simulator is asked (speed, jump) when the hand lets go.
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
      const ctl = a.S.doc.ctl || {};
      if (Math.hypot(mid[0] - con.KNOB.x, mid[1] - con.KNOB.y) < 80) {
        const ang = Math.atan2(I[0] - T[0], -(I[1] - T[1])) * 180 / Math.PI, k0 = K.stopAngle(K.speedIndex(sim.speed));
        grips.set(s.id, g = { what: 'knob', a0: ang, k0, last: K.speedIndex(sim.speed), angle: k0 });
      } else if (ctl.lever === undefined || ctl.lever === null) {
        const u = (mid[0] - con.LEVER.x0) / (con.LEVER.x1 - con.LEVER.x0), cur = K.REST;
        if (Math.abs(mid[0] - (con.LEVER.x0 + (cur) * (con.LEVER.x1 - con.LEVER.x0))) < 70 && Math.abs(mid[1] - con.LEVER.y) < 60) grips.set(s.id, g = { what: 'lever', u });
      }
    }
    if (!g) continue;
    if (!s.pinch) {                                           // let go: the knob snaps to its detent, the lever's notch (if any) makes the jump, both go home
      if (g.what === 'knob') { simOp(K.opFor(`speed:${g.last}`)); sendCtl(now, null, null, null, true); }
      else { const notch = K.notchFor(g.u); if (notch) simOp(K.opFor(`jump:${notch}`)); sendCtl(now, null, null, null, true); }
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

// ---- the props: a pinch within reach of one picks it up, the hand carries it (sent 10 times a second), letting go puts it down; props.js says which acts that makes (this page runs it for its own hands)
const grabs = new Map(), held = {}, vel = {}, rulesState = K.makeState(), lastPos = new Map();
let propAt = 0;
function propsWork(a, now, dt) {
  const sp = a.space, doc = a.S.doc, props = doc.props;
  if (!sp.ok || !props || !doc.feeder) return;
  const F = K.makeF(doc.feeder), G = L.DATA.geometry, h = (p) => F.toCommon(p), mine = {}, hands = [];
  for (const id of K.IDS) mine[id] = props[id] ? [props[id].x, props[id].y, props[id].z] : null;
  for (const s of a.everyone || []) {
    if (s.foot || !(s.slot === undefined || s.slot === null)) continue;
    const th = (s.points || []).find((q) => q.name === 'thumb'), ix = (s.points || []).find((q) => q.name === 'index'); if (!th || !ix) continue;
    const t = sp.toCommon([th.x, th.y, th.z]), i = sp.toCommon([ix.x, ix.y, ix.z]), mid = [(t[0] + i[0]) / 2, (t[1] + i[1]) / 2, (t[2] + i[2]) / 2];
    const was = lastPos.get(s.id); lastPos.set(s.id, mid);
    const speed = was ? Math.hypot(mid[0] - was[0], mid[1] - was[1], mid[2] - was[2]) / Math.max(dt, 0.011) : 0; hands.push({ pos: mid, speed });
    let g = grabs.get(s.id);
    if (!g && s.pinch) { let best = null, bd = K.REACH; for (const id of K.IDS) { if (!mine[id] || [...grabs.values()].some((x) => x.id === id)) continue; const d = Math.hypot(mid[0] - mine[id][0], mid[1] - mine[id][1], mid[2] - mine[id][2]); if (d < bd) { bd = d; best = id; } } if (best && ![...grabs.values()].some((x) => x.id === best)) grabs.set(s.id, g = { id: best, off: [mine[best][0] - mid[0], mine[best][1] - mid[1], mine[best][2] - mid[2]] }); }
    if (g && !s.pinch) { grabs.delete(s.id); held[g.id] = false; props[g.id] && a.S.emit(Object.assign({ k: 'prop', id: g.id }, props[g.id])); continue; }
    if (g) { const pos = [mid[0] + g.off[0], mid[1] + g.off[1], mid[2] + g.off[2]]; held[g.id] = true; vel[g.id] = speed; mine[g.id] = pos; props[g.id] = { x: pos[0], y: pos[1], z: pos[2], yaw: props[g.id].yaw };
      if (now - propAt >= 100) { propAt = now; a.S.emit(Object.assign({ k: 'prop', id: g.id }, props[g.id])); } }
  }
  const camL = common.worldToLocal(camW.clone()), pole = h([0, 0, -G.POLE.y / 1000]), lens = L.houseToWorld(G.BAY.window_x, G.camera.lens_yz[0], G.camera.lens_yz[1]);
  rulesState.home = { strip: mine.strip && K.homes(F).strip ? [K.homes(F).strip.x, K.homes(F).strip.y, K.homes(F).strip.z] : null };
  const acts = K.stepRules(rulesState, { now: now / 1000, dt, props: mine, held, vel, flags: sim.flags, hands, head: [camL.x, -camL.z, camL.y],
    land: { hopper: h([0, L.POLE_H + 0.2, 0]), tray: h([0, L.POLE_H - 0.02, 0.12]), lens: h([lens[0], lens[1], lens[2]]), pole, feeder: h([0, L.POLE_H, 0]) } });
  for (const x of acts) simOp({ op: 'act', kind: x.kind, arg: x.arg });
}

// Everything but the drawing: the mirror of the simulator, the phone's iframe, the camera picture and the photos, the sound. It runs every frame while the page is drawn, and from a timer
// while it is not (a hidden or minimised tab gets no animation frames and its timers slow to about 1 Hz: enough for the 1 Hz camera, as in the simulator's view/main.js), so that the
// phone camera, the gallery and the sound never stop. Only the drawing stops.
let workAt = 0;
function work(a, now, dt) {
  workAt = now;
  const sp = a.space;
  if (sp.ok) { common.position.set(sp.frame.x, sp.fz, -sp.frame.y); common.rotation.set(0, sp.frame.yaw, 0); } else { common.position.set(0, 0, 0); common.rotation.set(0, 0, 0); }
  common.updateMatrixWorld(true);
  a.camera.getWorldPosition(camW); camA[0] = camW.x; camA[1] = camW.y; camA[2] = camW.z;
  const doc = a.S.doc, sn = a.S.serverNow() / 1000;
  sim.update(doc); sim.sound = sound.on; sim.armed = Date.now() < armedUntil;
  phoneApp.update(doc, sn * 1000, now);
  propsWork(a, now, dt);
  const ct = a.boardTouches('console'), pt = a.boardTouches('phone');
  scene3d.update(doc, sn, camA, { touches: ct.length ? ct : NONE, phoneTouches: pt.length ? pt : NONE, rank: 1 + (a.S.me || 0), perfMs: now, dt });
  // the sound starts at the first touch of the page (a browser needs one) or when a headset session starts
  if (!soundTried && ((a.xr && a.xr()) || navigator.userActivation.hasBeenActive)) { soundTried = true; sound.start(); }
  sound.listen(a.camera);
  if (sim.world && sim.world.cur) sound.frame(sim, scene3d.feeder, sim.world.weather(), sim.world.t);
}
setInterval(() => { const now = performance.now(); if (app && scene3d && now - workAt > 700) work(app, now, Math.min(1, (now - workAt) / 1000)); }, 500);

const perf = { at: 0, frames: 0, worst: 0, ms: 0, last: performance.now() };
let aimed = false, soundTried = false;
app = await createApp({
  THREE, OrbitControls, anchorKey: 'mumr.lookout.anchor',
  session: { game: K.GAME, player: K.PLAYER, actions: K.ACTIONS, press: K.press, kinds: K.KINDS },
  menu: false,                                               // no menu of each player's own: the world console is the one menu, for everybody
  handMask: true,
  bodies: () => [],                                          // (nothing moves by itself here: the simulator's world is the Document's simf)
  boards: [{ id: 'phone', w: 0.1609, panel: false, pose: () => (scene3d ? scene3d.phone.boardPose() : null), lay: () => (scene3d ? scene3d.phone.boardLay() : { w: 360, h: 780, buttons: [] }), press },
    { id: 'dock', w: 0.6, panel: false, pose: () => (scene3d ? scene3d.dock.boardPose() : null), lay: () => (scene3d ? scene3d.dock.boardLay() : { w: 900, h: 560, buttons: [] }), press },
    { id: 'console', w: 0.6, panel: false, pose: () => (scene3d ? scene3d.console.boardPose() : null), lay: () => (scene3d ? scene3d.console.boardLay() : { w: 1024, h: 683, buttons: [] }), press }],
  setup: ({ world, scene, renderer, lights, life }) => {
    common = new THREE.Group(); world.add(common);           // the common frame: moved by this page's line-up every frame
    const say = life || ((m) => console.log(m));
    phoneApp = createPhoneApp({ L, K, sim, request: simOp, emit: (e) => app && app.S.emit(e), me: () => (app ? app.S.me : null), serverNow: () => (app ? app.S.serverNow() : 0), getDoc: () => (app ? app.S.doc : {}), life: say });
    instruments = createInstruments({ L, sim, life: say });
    scene3d = createLookout({ THREE, L, LK: K, parent: common, scene, renderer, lights, life: say, emit: (e) => app && app.S.emit(e), sim, phoneApp, instruments });
    scene.userData.lookout = scene3d;
  },
  draw: (a, now) => {
    const t0 = performance.now(), sp = a.space, dt = Math.min(0.1, (now - perf.last) / 1000);
    // the desktop rehearsal's camera starts in front of the feeder (the feeder faces +x, the common frame's x axis: THREE +x), at standing height
    if (!aimed && a.controls) { aimed = true; if (!new URLSearchParams(location.search).has('cam')) { a.camera.position.set(1.7, 1.65, 1.2); a.controls.target.set(0, 1.4, 0); a.controls.update(); } }
    work(a, now, dt);
    phoneFingers(a, now);
    if (a.xr && a.xr()) consoleGrips(a, now);
    perf.frames++; perf.worst = Math.max(perf.worst, now - perf.last); perf.ms += performance.now() - t0; perf.last = now;
    if (now - perf.at >= 5000) {
      const i = a.renderer.info, b = scene3d.birds.info();
      a.life(`lookout perf: ${(perf.frames * 1000 / (now - perf.at)).toFixed(0)} fps, worst frame ${perf.worst.toFixed(0)} ms, scene ${(perf.ms / Math.max(1, perf.frames)).toFixed(2)} ms, ${i.render.calls} draw calls (birds ${b.draws}), ${i.render.triangles} triangles, ${i.memory.textures} textures, ${i.programs ? i.programs.length : 0} programs, frames ${sim.frames}, ${b.birds} birds, rail redraws ${scene3d.rail.redraws}, console redraws ${scene3d.console.draws}, phone redraws ${scene3d.phone.draws}, camera pictures ${scene3d.camshot ? scene3d.camshot.sent : 0}, sound ${sound.on ? 'on' : 'off'}`);
      perf.at = now; perf.frames = 0; perf.worst = 0; perf.ms = 0;
    }
  },
  status: () => (hostHere() ? (sim.world ? `simulator ${sim.frames} frames, ${sim.speed}x` : 'waiting for the simulator') : 'NO HOST: the world is not here'),
});
window.__lookout = Object.assign(app, { sim, scene3d, common, press, phoneApp, sound });
