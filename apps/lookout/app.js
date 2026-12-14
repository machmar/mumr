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
const conEmit = (patch) => { const c = app.S.doc.console; if (c) app.S.emit(Object.assign({ k: 'console' }, c, patch)); };
function press(id) {
  if (id === 'faults') { conEmit({ open: !(app.S.doc.console || {}).open }); return; }
  if (id.startsWith('d:')) { app.S.emit({ k: 'dtab', tab: id.slice(2) }); return; }
  if (id.startsWith('e:')) { phoneApp.press(id); return; }
  if (id === 'more') { conEmit({ more: !(app.S.doc.console || {}).more }); return; }
  if (id === 'snd') { if (sound.on) sound.stop(); else sound.start(); return; }               // (per page: it is the listener's ears)
  if (id === 'reset') { if (Date.now() > armedUntil) { armedUntil = Date.now() + 3000; return; } armedUntil = 0; }      // New world: press twice within 3 s
  simOp(K.opFor(id, sim.flags, sim.settings));
  app.S.press(null, id);
}

// ---- the 15" phone: a finger's drag on the glass (a headset) or the mouse wheel over it (the desktop) scrolls the app: a shared event that every page replays into its own copy
const toC = (sp, p) => app.toCommon(p);        // (createApp's: not lined up, the common frame is this headset's own, as work() draws it)
const touches = new Map(), tmpS = { u: 0, v: 0, d: 0 };
let scrollAt = 0, scrollDy = 0, scrollXY = [0, 0];
function phoneFingers(a, now) {
  const ph = scene3d.phone;
  if (a.xr && a.xr()) {
    const sp = a.space, seen = new Set();
    for (const s of a.everyone || []) {
      if (s.foot || !(s.slot === undefined || s.slot === null)) continue;
      const ix = (s.points || []).find((q) => q.name === 'index'); if (!ix) continue;
      seen.add(s.id);
      const c = toC(sp, [ix.x, ix.y, ix.z]); ph.toScreen([c[0], c[2], -c[1]], tmpS);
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

// what a hand of this page is doing this frame: where it holds (common frame), whether it holds (a pinch, or a fist: the engine's grab.js), whether that began this frame.
// A fist holds at the middle of the fist; a hand whose fist the engine took (its menu, a window, the room model: noHold) holds nothing here.
const handNow = new Map(), pinchWas = new Map();
// the hand's turn in the common group's THREE frame, from the wrist and the index and little knuckles (common points): x across the knuckles, z from the wrist to them
const _hx = new THREE.Vector3(), _hy = new THREE.Vector3(), _hz = new THREE.Vector3(), _hm = new THREE.Matrix4();
function handQuat(W, A, B) {
  const t = (p, v) => v.set(p[0], p[2], -p[1]);
  t(B, _hx).sub(t(A, _hy)); if (_hx.lengthSq() < 1e-4) return null; _hx.normalize();
  t(A, _hz).add(t(B, _hy)).multiplyScalar(0.5).sub(t(W, _hy));
  _hz.addScaledVector(_hx, -_hz.dot(_hx)); if (_hz.lengthSq() < 1e-4) return null; _hz.normalize();
  _hy.crossVectors(_hz, _hx);
  return new THREE.Quaternion().setFromRotationMatrix(_hm.makeBasis(_hx, _hy, _hz));
}
function hands(a) {
  handNow.clear();
  const sp = a.space, gs = new Map((a.gestures || []).map((g) => [g.id, g]));
  for (const s of a.everyone || []) {
    if (s.foot || !(s.slot === undefined || s.slot === null)) continue;
    const th = (s.points || []).find((q) => q.name === 'thumb'), ix = (s.points || []).find((q) => q.name === 'index'); if (!th || !ix) continue;
    const g = gs.get(s.id), fist = !s.noHold && !!g && g.kind === 'fist' && !!g.at, hold = fist || (!!s.pinch && !s.noHold);
    const t = toC(sp, [th.x, th.y, th.z]), i = toC(sp, [ix.x, ix.y, ix.z]);
    // its heading on the floor: the line across the knuckles (index to little finger), which a pinch and a fist both keep; null without joints (the desktop mouse)
    let yaw = null; const j = s.joints;
    if (j && j[6] && j[21]) { const A = toC(sp, j[6]), B = toC(sp, j[21]); if (Math.hypot(B[0] - A[0], B[1] - A[1]) > 0.03) yaw = Math.atan2(B[1] - A[1], B[0] - A[0]); }
    const quat = j && j[0] && j[6] && j[21] ? handQuat(toC(sp, j[0]), toC(sp, j[6]), toC(sp, j[21])) : null;
    handNow.set(s.id, { mid: fist ? toC(sp, g.at) : [(t[0] + i[0]) / 2, (t[1] + i[1]) / 2, (t[2] + i[2]) / 2], pinch: hold, fist, yaw, quat, started: hold && !pinchWas.get(s.id) });
    pinchWas.set(s.id, hold);
  }
  for (const id of [...pinchWas.keys()]) if (!handNow.has(id)) pinchWas.delete(id);
}

// ---- moving the feeder, the waiting branch, the 15" phone, the console, the instrument board and the props table: a pinch on the thing (not on its glass) or a fist anywhere
// on it carries it over the floor, and it turns with the hand (about the hand, as much as the hand turns: twist()). The props on the table go with it. Sent 10 times a
// second; every page draws it where the Document says (the host gives the simulator the moved garden: host.js regarden).
const carried = new Map(), _cw = new THREE.Vector3(), _cb = new THREE.Box3();
let carryAt = 0;
const CARRY = () => [['bigphone', scene3d.phone.rig, scene3d.phone.phone.userData.screen], ['console', scene3d.console.rig, scene3d.console.face], ['dock', scene3d.dock.rig, scene3d.dock.glass], ['table', scene3d.props.table, null],
  ['feeder', scene3d.house.grp, null], ['branch', scene3d.branch, null]];
// how far the hand has turned since the grip began (rad); a hand whose heading was unknown at the start counts from when it is first known
const wrapPi = (a) => Math.atan2(Math.sin(a), Math.cos(a));
function twist(g, hd) { if (hd.yaw === null) return g.turn || 0; if (g.hy0 === null) g.hy0 = hd.yaw - (g.turn || 0); return (g.turn = wrapPi(hd.yaw - g.hy0)); }
const turned = (off, d) => { const c = Math.cos(d), s = Math.sin(d); return [off[0] * c - off[1] * s, off[0] * s + off[1] * c]; };
function onGlass(mesh, w) {                                    // w (world) on a flat screen, or just in front of or behind it: that is a press, not a carry
  if (!mesh) return false;
  const geo = mesh.geometry; if (!geo.boundingBox) geo.computeBoundingBox();
  const p = mesh.worldToLocal(_cw.copy(w)), b = geo.boundingBox;
  return p.x > b.min.x - 0.01 && p.x < b.max.x + 0.01 && p.y > b.min.y - 0.01 && p.y < b.max.y + 0.01 && Math.abs(p.z) < 0.05;
}
// here every frame (this page draws it at once), to everybody 10 times a second and when let go
function sendPlace(doc, g, send = true) {
  const e = Object.assign({}, doc[g.k], { k: g.k, x: g.x, y: g.y, yaw: g.yaw, z: g.z });
  doc[g.k] = Object.assign({}, e); delete doc[g.k].k;
  if (send) app.S.emit(e);
  if (g.k === 'table' && doc.props) { const h = K.homes(e); for (const id of K.IDS) if (!held[id] && !(id === 'baffle' && sim.flags.baffle)) { doc.props[id] = h[id]; if (send) app.S.emit(Object.assign({ k: 'prop', id }, h[id])); } }
}
function carry(a, now) {
  const doc = a.S.doc;
  for (const [hid, hd] of handNow) {
    let g = carried.get(hid);
    if (!g && hd.started && !grabs.has(hid)) {
      const w = common.localToWorld(new THREE.Vector3(hd.mid[0], hd.mid[2], -hd.mid[1]));
      for (const [k, rig, glass] of CARRY()) {
        const p = doc[k];
        if (!p || !rig.visible || (!hd.fist && onGlass(glass, w)) || !_cb.setFromObject(rig).expandByScalar(0.03).containsPoint(w)) continue;
        carried.set(hid, g = { k, off: [p.x - hd.mid[0], p.y - hd.mid[1]], x: p.x, y: p.y, yaw: p.yaw, yaw0: p.yaw, hy0: hd.yaw, turn: 0, z0: p.z || 0, hz0: hd.mid[2], z: p.z || 0 }); break;
      }
    }
    if (!g) continue;
    const d = twist(g, hd), o = turned(g.off, d);
    g.x = hd.mid[0] + o[0]; g.y = hd.mid[1] + o[1]; g.yaw = wrapPi(g.yaw0 + d); g.z = Math.max(0, Math.min(2, g.z0 + hd.mid[2] - g.hz0));      // (lifted with the hand; never below the floor)
    if (!hd.pinch) { carried.delete(hid); sendPlace(doc, g); continue; }
    const send = now - carryAt >= 100; if (send) carryAt = now;
    sendPlace(doc, g, send);
  }
  for (const hid of [...carried.keys()]) if (!handNow.has(hid)) carried.delete(hid);
}

// ---- the props: a pinch or a fist that starts at a prop's grip picks it up (props.js pick), the hand carries it (sent 10 times a second), letting go puts it back on its spot on
// the table, or the baffle onto the pole; props.js says which acts the gestures make (this page runs it for its own hands)
const grabs = new Map(), held = {}, vel = {}, rulesState = K.makeState(), lastPos = new Map(), tips = [];
let propAt = 0, spookAt = 0;
const SPOOK = 0.3;                                             // m: how near a hand comes before a bird flies
function propsWork(a, now, dt) {
  const doc = a.S.doc, props = doc.props;
  if (!props || !doc.feeder) return;
  const F = K.makeF(doc.feeder), G = L.DATA.geometry, h = (p) => F.toCommon(p), moving = [];
  const lens = L.houseToWorld(G.BAY.window_x, G.camera.lens_yz[0], G.camera.lens_yz[1]), pz = -G.POLE.y / 1000;
  const land = { hopper: h([0, L.POLE_H + 0.2, 0]), tray: h([0, L.POLE_H - 0.02, 0.12]), lens: h([lens[0], lens[1], lens[2]]), pole: h([0, 0, pz]), feeder: h([0, L.POLE_H, 0]) };
  if (doc.branch) { K.branchTips(doc.branch, K.BRANCH.tips, tips); land.branch = [0, 1, 2].map((k) => tips.reduce((s, q) => s + q[k], 0) / tips.length); }
  const bf = h([0, 0.86, pz]), baffleRest = { x: bf[0], y: bf[1], z: bf[2], yaw: doc.feeder.yaw }, homes = K.homes(doc.table);
  if (sim.flags.baffle && !held.baffle && props.baffle) props.baffle = baffleRest;           // (the baffle is on the pole, wherever its prop was left: a pinch there takes it off)
  const taken = new Set([...grabs.values()].map((g) => g.id));
  const letGo = (id) => { held[id] = false; const r = K.restFor(id, props[id], land, homes[id], baffleRest); if (r) { props[id] = Object.assign({}, r); a.S.emit(Object.assign({ k: 'prop', id }, r)); } };
  for (const [hid, hd] of handNow) {
    const mid = hd.mid, was = lastPos.get(hid); lastPos.set(hid, mid);
    const speed = was ? Math.hypot(mid[0] - was[0], mid[1] - was[1], mid[2] - was[2]) / Math.max(dt, 0.011) : 0; moving.push({ pos: mid, speed });
    let g = grabs.get(hid);
    if (!g && hd.started && !carried.has(hid)) { const id = K.pick(mid, props, taken); if (id) { const p = props[id]; grabs.set(hid, g = { id, off: [p.x - mid[0], p.y - mid[1], p.z - mid[2]], yaw0: p.yaw, hy0: hd.yaw, turn: 0, qh0: hd.quat ? hd.quat.clone().invert() : null, qo0: p.q ? new THREE.Quaternion(...p.q) : new THREE.Quaternion().setFromEuler(new THREE.Euler(0, p.yaw + Math.PI / 2, 0)) }); taken.add(id); } }
    if (g && !hd.pinch) { grabs.delete(hid); letGo(g.id); continue; }
    if (g) {
      held[g.id] = true; vel[g.id] = speed;
      if (g.qh0 && hd.quat) {                                                                 // the hand's whole turn since the grip: the prop turns with it, about the hand
        const dq = hd.quat.clone().multiply(g.qh0), qo = dq.clone().multiply(g.qo0), v = new THREE.Vector3(g.off[0], g.off[2], -g.off[1]).applyQuaternion(dq);
        const f = new THREE.Vector3(0, 0, 1).applyQuaternion(qo);
        props[g.id] = { x: mid[0] + v.x, y: mid[1] - v.z, z: mid[2] + v.y, yaw: Math.atan2(-f.z, f.x), q: [qo.x, qo.y, qo.z, qo.w] };
      } else { const d = twist(g, hd), o = turned(g.off, d); props[g.id] = { x: mid[0] + o[0], y: mid[1] + o[1], z: mid[2] + g.off[2], yaw: wrapPi(g.yaw0 + d) }; }      // (no joints: its heading only)
      if (now - propAt >= 100) { propAt = now; a.S.emit(Object.assign({ k: 'prop', id: g.id }, props[g.id])); } }
  }
  for (const [hid, g] of [...grabs]) if (!handNow.has(hid)) { grabs.delete(hid); letGo(g.id); }       // (the hand went away: the prop goes back)
  for (const hid of [...lastPos.keys()]) if (!handNow.has(hid)) lastPos.delete(hid);
  const camL = common.worldToLocal(camW.clone());
  const acts = K.stepRules(rulesState, { now: now / 1000, dt, props, held, vel, flags: sim.flags, hands: moving, head: [camL.x, -camL.z, camL.y], land });
  for (const x of acts) simOp({ op: 'act', kind: x.kind, arg: x.arg });
  // a hand that reaches near a bird sitting on the feeder or the tree spooks it: it flies off (the simulator's spook, house frame)
  if (now - spookAt > 250 && sim.world && sim.world.cur && moving.length) {
    const bs = sim.world.renderState().birds;
    for (const m of moving) {
      const hp = F.toHouse(m.pos);
      if (bs.some((b) => (b.state === 'feed' || b.state === 'wait') && Math.hypot(b.pos[0] - hp[0], b.pos[1] - hp[1], b.pos[2] - hp[2]) < SPOOK)) { spookAt = now; simOp({ op: 'act', kind: 'spook', arg: { p: hp.map((v) => +v.toFixed(3)), r: SPOOK } }); break; }
    }
  }
}

// Everything but the drawing: the mirror of the simulator, the phone's iframe, the camera picture and the photos, the sound. It runs every frame while the page is drawn, and from a timer
// while it is not (a hidden or minimised tab gets no animation frames and its timers slow to about 1 Hz: enough for the 1 Hz camera, as in the simulator's view/main.js), so that the
// phone camera, the gallery and the sound never stop. Only the drawing stops.
// in front of this page's camera (within about 70 degrees of where it looks) and nearer than 4 m: a screen out of sight is not redrawn (a raster of the phone's page is the
// headset's longest frame)
const _sv = new THREE.Vector3(), _sd = new THREE.Vector3();
function inView(a, o) { if (!o.visible) return false; o.getWorldPosition(_sv).sub(camW); const d = _sv.length(); a.camera.getWorldDirection(_sd); return d < 4 && _sv.dot(_sd) > 0.35 * d; }
let workAt = 0, fitAsked = null;
function work(a, now, dt) {
  workAt = now;
  const sp = a.space;
  if (sp.ok) { common.position.set(sp.frame.x, sp.fz, -sp.frame.y); common.rotation.set(0, sp.frame.yaw, 0); } else { common.position.set(0, 0, 0); common.rotation.set(0, 0, 0); }
  common.updateMatrixWorld(true);
  a.camera.getWorldPosition(camW); camA[0] = camW.x; camA[1] = camW.y; camA[2] = camW.z;
  const doc = a.S.doc, sn = a.S.serverNow() / 1000;
  // this page uploaded the room: where its person stands and looks goes with it, so that the host builds the set round them (host.js fitRoom)
  const rm = doc.room;
  if (rm && rm.at && rm.by === a.S.me && a.S.me !== null && rm.at !== fitAsked) {
    fitAsked = rm.at;
    const c = common.worldToLocal(camW.clone()), f = common.worldToLocal(a.camera.getWorldDirection(new THREE.Vector3()).add(camW));
    a.S.emit({ k: 'fitat', room: rm.at, x: c.x, y: -c.z, yaw: Math.atan2(-(f.z - c.z), f.x - c.x) });
  }
  const seen = { phone: inView(a, scene3d.phone.rig), dock: inView(a, scene3d.dock.rig), console: inView(a, scene3d.console.rig) };
  phoneApp.paused = !seen.phone;
  sim.update(doc); sim.sound = sound.on; sim.armed = Date.now() < armedUntil;
  phoneApp.update(doc, sn * 1000, now);
  hands(a);
  propsWork(a, now, dt);
  carry(a, now);                                                              // (before the drawing: a carried thing is drawn where the hand is this frame)
  const ct = a.boardTouches('console'), pt = a.boardTouches('phone');
  scene3d.update(doc, sn, camA, { touches: ct.length ? ct : NONE, phoneTouches: pt.length ? pt : NONE, rank: 1 + (a.S.me || 0), seen, synced: !!(a.S.link && a.S.link.serverNow && a.S.link.serverNow() !== null), perfMs: now, dt });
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
  setup: ({ common: cg, scene, renderer, lights, life }) => {
    common = cg;                                             // the common frame (the engine's group, moved by this page's line-up; work() also sets it while no frames run)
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
    perf.frames++; perf.worst = Math.max(perf.worst, now - perf.last); perf.ms += performance.now() - t0; perf.last = now;
    if (now - perf.at >= 5000) {
      const i = a.renderer.info, b = scene3d.birds.info();
      a.life(`lookout perf: ${(perf.frames * 1000 / (now - perf.at)).toFixed(0)} fps, worst frame ${perf.worst.toFixed(0)} ms, scene ${(perf.ms / Math.max(1, perf.frames)).toFixed(2)} ms, ${i.render.calls} draw calls (birds ${b.draws}), ${i.render.triangles} triangles, ${i.memory.textures} textures, ${i.programs ? i.programs.length : 0} programs, frames ${sim.frames}, ${b.birds} birds, rail redraws ${scene3d.rail.redraws}, console redraws ${scene3d.console.draws}, phone redraws ${scene3d.phone.draws}, camera pictures ${scene3d.camshot ? scene3d.camshot.sent : 0}, phone raster last ${phoneApp.stats.last.toFixed(0)} ms worst ${phoneApp.stats.worst.toFixed(0)} ms${phoneApp.paused ? " (out of sight)" : ""}, sound ${sound.on ? "on" : "off"}`); phoneApp.stats.worst = 0;
      perf.at = now; perf.frames = 0; perf.worst = 0; perf.ms = 0;
    }
  },
  status: () => (hostHere() ? (sim.world ? `simulator ${sim.frames} frames, ${sim.speed}x` : 'waiting for the simulator') : 'NO HOST: the world is not here'),
});
// the other pages of this app, from the base one (the engine's header)
document.querySelector('header')?.insertAdjacentHTML('beforeend', `<nav style="margin-left:auto;display:flex;gap:14px;font-size:13px">${[['sim.html', 'Simulator page'], ['view.html', 'PC view'], ['phone.html', 'Phone app']].map(([h, t]) => `<a href="${h}" style="color:#9fd3b8">${t}</a>`).join('')}</nav>`);
window.__lookout = Object.assign(app, { sim, scene3d, common, press, phoneApp, sound, carry, handNow });        // (carry, handNow: for a desktop check of the headset-only carry)
