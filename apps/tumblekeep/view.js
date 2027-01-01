// Tumblekeep's PC view: a watcher of the shared world (engine WorldFeed), no game logic. It draws the room, every player (head and hands)
// and the game with the same drawing module the headsets use (draw.js), so the two cannot differ (Rule 1).
//   /view.html     (?delay=ms: how far in the past it draws, default 60)
//   /webcam.html   the same view over a webcam's picture (the engine's webcam page, docs/ARCHITECTURE.md 6c: window.view below)
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { PLAYER_COLOURS } from '/mumr/xr/players3d.js';
import { createRoom3d } from '/mumr/xr/room3d.js';
import { createCameraMarks } from '/mumr/xr/cammark3d.js';
import { createControllers } from '/mumr/xr/controllers3d.js';
import { createDraw } from './draw.js';
import { createSound } from './sound.js';

const M = window.MUMR, A = window.APP, T = window.TUMBLE;
let DELAY = Math.max(0, Math.min(1000, Number(new URLSearchParams(location.search).get('delay') ?? 60)));
const canvas = document.getElementById('view'), hud = document.getElementById('hud');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x20242c);
const camera = new THREE.PerspectiveCamera(50, 1, 0.02, 60); camera.position.set(-1.6, 2.4, 2.6);
const controls = new OrbitControls(camera, canvas); controls.target.set(0.6, 0.7, -0.4); controls.update();
scene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 1.6));
const sun = new THREE.DirectionalLight(0xffffff, 1.4); sun.position.set(1, 3, 2); scene.add(sun);
const world = new THREE.Group(); scene.add(world);                     // (the common frame: (x, y, z) is THREE (x, z, -y))
const grid = new THREE.GridHelper(8, 40, 0x55607a, 0x353b4a); world.add(grid);
const camMarks = createCameraMarks({ THREE, group: world });             // the real cameras a webcam page aligned, where they really are
const room3d = createRoom3d({ THREE, parent: world });
const draw = createDraw({ THREE, parent: world });
// the headsets' sounds, on the webcam page only (window.mixed): its recorder takes the game's sound from what this page plays, from the first click or key
const sound = createSound(); let last = performance.now();
for (const ev of ['pointerdown', 'keydown', 'touchstart']) addEventListener(ev, () => { if (window.mixed) sound.start(); }, { passive: true });
const toV = (x, y, z) => new THREE.Vector3(x, z, -y);

const info = await fetch('/info').then((r) => r.json()).catch(() => ({ build: 0 }));
const feed = M.worldfeed.WorldFeed.connect(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`, { build: info.build, name: 'PC view', session: Object.assign({}, A.session, { kinds: Object.assign({ ctrlp: M.hands.PROFILE_KIND }, A.session.kinds) }) });
let course = null, courseKey = null;
const courseOf = (s) => { const k = JSON.stringify(s && [s.table, s.map, s.set && s.set.height, s.set && s.set.features, s.trees]); if (k !== courseKey) { courseKey = k; course = T.courseOf(s); } return course; };

// each player: a cone for the head (pointing where they look) and a dot on every hand joint, in the player's colour; a controller is its own model, as on the headsets
const ctlGroup = new THREE.Group(); world.add(ctlGroup);
const controllers = createControllers({ THREE, renderer, scene, world: ctlGroup });
// which tables the players could pick and which ones they point at, worked out from everybody's hands just as their own pages do it (tabledrag.js)
const grips = new M.grab.Grips(), picker = new T.TablePick();
const drawn = new Map(), mtx = new THREE.Matrix4();
function playerObj(slot) {
  let o = drawn.get(slot);
  if (o) return o;
  const col = PLAYER_COLOURS[slot % PLAYER_COLOURS.length];
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.16, 20), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.85 }));
  head.geometry.rotateZ(-Math.PI / 2);
  const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.008, 8, 6), new THREE.MeshBasicMaterial({ color: col }), 160);
  world.add(head, dots);
  o = { head, dots }; drawn.set(slot, o);
  return o;
}

function frame() {
  const t = feed.serverNow(), at = t === null ? undefined : t - DELAY, S = feed.session, s = S.doc.tumble || null;
  room3d.set(S.doc.room ? S.doc.room.data : null);
  camMarks.update(Object.values(S.doc.cameras));
  const here = new Set(), hands = [], held = [];
  for (const p of feed.players()) {
    here.add(p.slot);
    const o = playerObj(p.slot), pr = feed.sample('presence', p.slot, at);
    o.head.visible = !!pr;
    let n = 0;
    if (pr) {
      const h = pr.data.head;
      o.head.position.copy(toV(h[0], h[1], h[3])); o.head.rotation.set(0, h[2], 0);
      for (const src of pr.data.sources) {
        if (src.foot) continue;
        if (src.points.length) hands.push(Object.assign({}, src, { id: `p${p.slot}-${src.id}` }));
        if (src.ctrl && src.q) { held.push({ key: `${p.slot}:${src.id}`, slot: p.slot, source: src, profile: ((S.doc.ctrlp || {})[p.slot] || {})[src.id] || null }); continue; }
        for (const q of (src.joints || src.points.map((x) => [x.x, x.y, x.z]))) if (n < 160) { const v = toV(q[0], q[1], q[2]); mtx.makeTranslation(v.x, v.y, v.z); o.dots.setMatrixAt(n++, mtx); }
      }
    }
    o.dots.count = n; o.dots.instanceMatrix.needsUpdate = true;
  }
  for (const [slot, o] of [...drawn]) if (!here.has(slot)) { world.remove(o.head, o.dots); drawn.delete(slot); }
  controllers.update(held); ctlGroup.visible = true;                   // (shown again each frame: the webcam page's Hands switch hides it)
  const smp = feed.sample(T.TOKEN, null, at);
  const now = performance.now(), c = courseOf(s), { tables, pointed } = picker.see(s, S.doc.room ? S.doc.room.data : null, A.slabs(c, s), grips.update(hands).filter((g) => !hands.some((h) => h.id === g.id && h.rest)), now);      // (a resting hand touches nothing: app.js)
  draw.update({ state: s, held: smp && smp.data.drag, course: c, snap: smp ? smp.data : null, tables, pointed, now, clock: at, hands });
  sound.update(s, smp ? smp.data : null, Math.min(0.1, (now - last) / 1000), at); last = now;
  const st = feed.status();
  hud.textContent = `${feed.ready ? 'connected' : 'waiting for the server'}, ${st.players} player(s)` +
    (s ? `\n${s.phase}, map ${s.map}, gates orange ${Math.round(s.gates[0])} : ${Math.round(s.gates[1])} blue, gold ${s.gold.join(' : ')}${s.phase === 'over' ? `, ${['orange', 'blue'][s.winner]} wins` : ''}` : '\nno game state yet (is the host running?)');
  controls.update();                                                   // (the webcam page puts its own camera in here)
  renderer.render(scene, camera);
}
function resize() { const w = canvas.clientWidth, h = canvas.clientHeight; renderer.setSize(w, h, false); camera.aspect = w / Math.max(1, h); camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();
renderer.setAnimationLoop(frame);
// What the webcam page (engine/client/webcam/mixed.js) needs of this view, and the parts its Show menu switches (the displays are the game's, not menus)
const each = (k) => () => [...drawn.values()].map((o) => o[k]);
window.view = { feed, scene, camera, renderer, orbit: controls, setDelay: (ms) => { DELAY = ms; }, camMarks, world, frame,
  parts: {
    hands: () => [ctlGroup, ...each('dots')()],
    head: each('head'),
    floor: { objects: () => [room3d.group], static: true },
    grid: { objects: () => [grid], static: true },
    cameras: { objects: () => [camMarks.group], static: true },
  } };
