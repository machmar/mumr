// The PC's view of the Lookout: a watcher (WorldFeed), no logic. The room, the feeder, the birds and the readout rail come from draw/world3d.js, the same module as
// the headsets' page, so they cannot differ; everybody's head and hands are dots, as in the cube's view. Everything is in the common frame, which is this page's floor plan.
//   http://<PC>:8766/view.html          (?shot=hero|feeder|birds|branch sets the camera)
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { PLAYER_COLOURS } from '/mumr/xr/players3d.js';
import { createRoom3d } from '/mumr/xr/room3d.js';
import { createCameraMarks } from '/mumr/xr/cammark3d.js';
import { loadFonts } from './fonts.js';
import { createLookout } from './draw/world3d.js';
import { createSim, loadSimScene } from './sim.js';
import { createPhoneApp } from './phone.js';
import { createInstruments } from './instruments.js';

const M = window.MUMR, K = window.LK, L = window.Lookout, q = new URLSearchParams(location.search);
let DELAY = Math.max(0, Math.min(1000, Number(q.get('delay') ?? 100)));      // (presence is drawn this far in the past; the simulator's own frames are interpolated by its RemoteWorld)
const canvas = document.getElementById('view'), hud = document.getElementById('hud');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(2, devicePixelRatio));
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x14181a);
const camera = new THREE.PerspectiveCamera(46, 1, 0.02, 80);
const SHOTS = { hero: [[2.6, 1.9, 2.9], [-0.35, 1.2, 0.4]], feeder: [[0.9, 1.62, 0.55], [0, 1.52, 0]], birds: [[0.25, 1.56, 0.3], [0, 1.5, 0.05]], branch: [[1.2, 1.7, 3.4], [-1.2, 1.3, 1.2]] };
const shot = SHOTS[q.get('shot')] || SHOTS.hero;
camera.position.set(...shot[0]);
const controls = new OrbitControls(camera, canvas); controls.target.set(...shot[1]); controls.enableDamping = true; controls.update();
const world = new THREE.Group(); scene.add(world);
const floor = new THREE.Mesh(new THREE.CircleGeometry(6, 64), new THREE.MeshStandardMaterial({ color: 0x77736b, roughness: 0.9 })); floor.rotation.x = -Math.PI / 2; floor.name = 'floor'; world.add(floor);
const grid = new THREE.GridHelper(12, 24, 0x55605c, 0x353d3a); grid.position.y = 0.001; world.add(grid);
const room3d = createRoom3d({ THREE, parent: world });
const camMarks = createCameraMarks({ THREE, group: world });

const info = await fetch('/info').then((r) => r.json()).catch(() => ({ build: 0 }));
const life = M.life.make({ name: 'PC view' });
life(`PC view loaded (${navigator.userAgent.slice(0, 90)})`);
await loadFonts();                                           // (nothing is drawn on a canvas before the fonts are in)
await loadSimScene(THREE, OrbitControls);                    // (the simulator's scene.js, unchanged, under r170: L.SceneParts)
let feed = null;
const sim = createSim(L);
const phoneApp = createPhoneApp({ L, K, sim, request: () => false, emit: (e) => feed && feed.announce(e), me: () => null, serverNow: () => (feed && feed.serverNow()) || Date.now(), getDoc: () => (feed ? feed.session.doc : {}), life });   // (the PC view only looks: it never sends a tap or a command)
const instruments = createInstruments({ L, sim, life });
const lookout = createLookout({ THREE, L, LK: K, parent: world, scene, renderer, life, emit: (e) => feed && feed.announce(e), sim, phoneApp, instruments });
feed = M.worldfeed.WorldFeed.connect(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`, { build: info.build, name: 'PC view', session: { game: K.GAME, player: K.PLAYER, kinds: K.KINDS } });

// each player: a cone for the head and a dot for every joint (the cube's view draws them the same way)
const drawn = new Map(), mtx = new THREE.Matrix4(), toV = (x, y, z) => new THREE.Vector3(x, z, -y);
function playerObj(slot) {
  let o = drawn.get(slot);
  if (o) return o;
  const col = PLAYER_COLOURS[slot % PLAYER_COLOURS.length];
  const headM = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.16, 20), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.8 })); headM.geometry.rotateZ(-Math.PI / 2);
  const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.008, 8, 6), new THREE.MeshBasicMaterial({ color: col }), 160); dots.frustumCulled = false;
  world.add(headM, dots); o = { headM, dots }; drawn.set(slot, o);
  return o;
}
const NOTOUCH = [], camL = [0, 0, 0]; let lastNow = performance.now();
const perf0 = null,  perf = { t0: performance.now(), frames: 0, p0: 0 };
function frame() {
  const sn = feed.serverNow(), at = sn === null ? undefined : sn - DELAY, S = feed.session, now = performance.now();
  room3d.set(S.doc.room ? S.doc.room.data : null);
  camL[0] = camera.position.x; camL[1] = camera.position.y; camL[2] = camera.position.z;
  sim.update(S.doc); phoneApp.update(S.doc, sn === null ? Date.now() : sn, now);
  lookout.update(S.doc, (sn === null ? Date.now() : sn) / 1000, camL, { touches: NOTOUCH, phoneTouches: NOTOUCH, rank: 0, synced: sn !== null, perfMs: now, dt: Math.min(0.1, (now - lastNow) / 1000) });
  lastNow = now;
  const here = new Set();
  for (const p of feed.players()) {
    here.add(p.slot);
    const o = playerObj(p.slot), pr = feed.sample('presence', p.slot, at);
    o.headM.visible = !!pr;
    let n = 0;
    if (pr) {
      const h = pr.data.head; o.headM.position.copy(toV(h[0], h[1], h[3])); o.headM.rotation.set(0, h[2], 0);
      for (const s of pr.data.sources) if (!s.foot) for (const qq of (s.joints || s.points.map((x) => [x.x, x.y, x.z]))) if (n < 160) { const v = toV(qq[0], qq[1], qq[2]); mtx.makeTranslation(v.x, v.y, v.z); o.dots.setMatrixAt(n++, mtx); }
    }
    o.dots.count = n; o.dots.instanceMatrix.needsUpdate = true;
  }
  for (const [slot, o] of [...drawn]) if (!here.has(slot)) { world.remove(o.headM, o.dots); drawn.delete(slot); }
  camMarks.update(Object.values(S.doc.cameras));
  const st = feed.status(), bi = lookout.birds.info(), fl = bi.birds;
  hud.textContent = `${feed.ready ? 'connected' : 'waiting for the server'}, ${st.players} here, ${st.packets} packets
`
    + `${fl ? `${fl} in view` : S.doc.simhost ? 'the garden is empty' : 'NO HOST: no world'}   ${bi.draws} bird draws   ${sim.world ? `sim ${K.clockStr(sim.world.t)} at ${sim.speed}x` : 'waiting for the simulator'}`;
  controls.update();
  renderer.render(scene, camera);
  perf.frames++;
  if (now - perf.t0 >= 10000) {
    life(`view: ${(perf.frames * 1000 / (now - perf.t0)).toFixed(0)} fps, ${((st.packets - perf.p0) * 1000 / (now - perf.t0)).toFixed(0)} packets/s, ${renderer.info.render.calls} draw calls, ${fl} birds, ${lookout.rail.redraws} rail redraws, frames ${sim.frames}`);
    perf.t0 = now; perf.frames = 0; perf.p0 = st.packets;
  }
}
function resize() { const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();
renderer.setAnimationLoop(frame);
// a hidden or minimised page gets no animation frames: its timers (about 1 Hz) keep the mirror, the phone, the camera picture and the photos going (only the drawing stops)
setInterval(() => { if (performance.now() - lastNow > 700) frame(); }, 500);
// what the webcam page (phase 9) and the review screenshots need of this view (shot: tools/save-server.js, a dev helper, saves the PNG into review/)
const grab = () => new Promise((ok) => { frame(); renderer.domElement.toBlob(ok, 'image/png'); });          // (frame() updates and renders: the pane may not run the animation loop)
// aim the camera at the console's face from its normal (the face leans back 60 degrees from upright), d metres away
const aimConsole = (d = 0.7) => { const r = lookout.console.rig, p = new THREE.Vector3(); r.updateMatrixWorld(true); lookout.console.top.localToWorld(p.set(0, 0, 0)); const n = new THREE.Vector3(0, 1, 0).transformDirection(lookout.console.top.matrixWorld); camera.position.copy(p).addScaledVector(n, d); controls.target.copy(p); controls.update(); };
const aimPhone = (d = 0.55) => { const sc = lookout.phone.phone.userData.screen, p = new THREE.Vector3(); lookout.phone.rig.updateMatrixWorld(true); sc.localToWorld(p.set(0, 0, 0)); const n = new THREE.Vector3(0, 0, 1).transformDirection(sc.matrixWorld); camera.position.copy(p).addScaledVector(n, d); controls.target.copy(p); controls.update(); };
window.view = { aimConsole, aimPhone, phoneApp, sim, feed, scene, camera, renderer, orbit: controls, setDelay: (ms) => { DELAY = ms; }, camMarks, world, lookout, frame, grab,
  shot: (name) => grab().then((b) => fetch(`http://localhost:8791/save/${name}.png`, { method: 'POST', body: b }).then((r) => r.text())) };
setInterval(async () => { try { const i = await (await fetch('/info')).json(); if (i.build && info.build && i.build !== info.build) location.reload(); } catch (e) { /* the server is away */ } }, 3000);

// the link for real phones on the same Wi-Fi (the simulator's phone link and QR code): /phone.html on the laptop's address
if (document.getElementById('link')) fetch('/lan.json').then((r) => r.json()).then((j) => {
  const url = `${location.protocol}//${j.ips[0]}:${location.port}/phone.html`;
  document.getElementById('lan').textContent = location.protocol === 'http:' ? `${url} (plain http serves this PC only: start without --http for phones)` : url;
  if (!window.QRCode) { document.getElementById('qr').remove(); return; }
  const qr = document.getElementById('qr');
  new QRCode(qr, { text: url, width: 512, height: 512, colorDark: '#0f1714', colorLight: '#ffffff', correctLevel: QRCode.CorrectLevel.M });      // (drawn large, shown at the box's size)
  // its size: drag its top-left corner (it sits in the bottom-right one); remembered in this browser
  const KEY = 'lookout:qrSize', grip = document.createElement('div'); grip.className = 'grip'; grip.title = 'Drag to resize'; qr.appendChild(grip);
  let size = 96; try { size = +localStorage.getItem(KEY) || 96; } catch (e) { /* no storage: the default */ }
  const setSize = (v) => { size = Math.max(64, Math.min(Math.min(innerWidth, innerHeight) - 80, v)); qr.style.width = qr.style.height = `${size}px`; };
  setSize(size);
  grip.addEventListener('pointerdown', (e) => {
    e.preventDefault(); e.stopPropagation(); grip.setPointerCapture(e.pointerId);
    const x0 = e.clientX, y0 = e.clientY, s0 = size;
    const move = (m) => setSize(s0 + Math.max(x0 - m.clientX, y0 - m.clientY));
    const up = () => { grip.removeEventListener('pointermove', move); grip.removeEventListener('pointerup', up); try { localStorage.setItem(KEY, String(Math.round(size))); } catch (err) { /* not kept */ } };
    grip.addEventListener('pointermove', move); grip.addEventListener('pointerup', up);
  });
}).catch(() => document.getElementById('link').remove());
