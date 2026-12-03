// The PC's view of the Nudgy world: a watcher (WorldFeed), no game of its own. Everything comes in the common frame, which is this page's
// floor plan (spot 1 of the line-up is the origin). It shows the world and the ONE shared Nudgy panel, not the players' wrist menus (spec
// 6.2), and it only watches. The loco and the balls: a Sim of this page's that is never stepped, only set from the holder's packets, so
// that draw.js draws it as the headsets do. The viewer: from the holder's holo packets. Drawn a little in the past (DELAY), as cube's view.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { PLAYER_COLOURS } from '/mumr/xr/players3d.js';
import { makeShoes } from '/mumr/xr/feet3d.js';
import { createRoom3d } from '/mumr/xr/room3d.js';
import { createCameraMarks } from '/mumr/xr/cammark3d.js';
import { createWorld } from './draw.js';
import { createViewer3d } from './draw/viewer3d.js';

const M = window.MUMR, N = window.NUDGY, A = window.NUDGY_APP;
let DELAY = Math.max(0, Math.min(1000, Number(new URLSearchParams(location.search).get('delay') ?? 50)));
const canvas = document.getElementById('view'), hud = document.getElementById('hud');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(1);
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x20242c);
const camera = new THREE.PerspectiveCamera(55, 1, 0.02, 60); camera.position.set(-1.5, 2.6, 3.2);
const controls = new OrbitControls(camera, canvas); controls.target.set(0.4, 0.3, -0.6); controls.update();
scene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 1.6));
const sun = new THREE.DirectionalLight(0xffffff, 1.4); sun.position.set(1, 3, 2); scene.add(sun);
const world = new THREE.Group(); scene.add(world);
const grid = new THREE.GridHelper(8, 40, 0x55607a, 0x353b4a); world.add(grid);
const camMarks = createCameraMarks({ THREE, group: world }), room3d = createRoom3d({ THREE, parent: world });
const w3 = createWorld({ THREE, parent: world }), v3 = createViewer3d({ THREE, scene, renderer, LineSegments2, LineSegmentsGeometry, LineMaterial });
const toV = (x, y, z) => new THREE.Vector3(x, z, -y);

A.loco.register(); A.viewer.register();
const info = await fetch('/info').then((r) => r.json()).catch(() => ({ build: 0 }));
const life = M.life.make({ name: 'PC view' });
life(`PC view loaded (${navigator.userAgent.slice(0, 90)})`);
const feed = M.worldfeed.WorldFeed.connect(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`, { build: info.build, name: 'PC view', session: { game: A.GAME, player: A.PLAYER, kinds: A.KINDS, init: A.init } });

// the loco: this page's Sim, set from the newest packet (the common frame is this page's floor plan: no frame to move it by)
const sim = new N.mr.Sim(), marker = new N.mr.marks.Marker(); marker.setFrame({ x: 0, y: 0, yaw: 0 });
let roomFor, marksFor, applied = {}, netFor = null, holo = null, graphFor = null, graph = null, boardAt = 0, last = performance.now();
async function settle(S) {
  const g = S.stateOf(null);
  if (S.doc.net && S.doc.net.name !== netFor) {
    netFor = S.doc.net.name;
    try { sim.opts.net = await (await fetch('networks/' + encodeURIComponent(netFor), { cache: 'no-store' })).json(); applied.ctrl = null; } catch (e) { life(`view: network ${netFor}: ${e.message}`); }
  }
  if (applied.ctrl !== g.ctrl) sim.setController(g.ctrl, sim.opts.net);
  const room = S.doc.room ? S.doc.room.data : null;
  if (room !== roomFor || applied.tablesSolid !== g.tablesSolid) { roomFor = room; sim.room.setPlanes(A.roomPlanes(room), { floorY: 0, inside: [0, 0], tablesSolid: g.tablesSolid }); }
  const key = JSON.stringify([...S.doc.marks.values()]);
  if (key !== marksFor) { marksFor = key; const boxes = [], rugs = []; for (const m of S.doc.marks.values()) (m.box ? boxes : rugs).push(Object.assign({}, m.box || m.rug, { id: m.id })); marker.setAll(boxes, rugs); sim.room.setMarks(marker.boxes, marker.patches); }
  applied = g;
}

// each player: a cone for the head, a dot for every joint, the shoes, the check mark
const drawn = new Map(), mtx = new THREE.Matrix4();
function playerObj(slot) {
  let o = drawn.get(slot);
  if (o) return o;
  const col = PLAYER_COLOURS[slot % PLAYER_COLOURS.length], mat = new THREE.MeshBasicMaterial({ color: col });
  const headM = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.16, 20), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.8 }));
  headM.geometry.rotateZ(-Math.PI / 2);
  const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.008, 8, 6), mat, 160);
  const check = new THREE.Mesh(new THREE.RingGeometry(0.045, 0.06, 32), new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide })); check.rotation.x = -Math.PI / 2;
  world.add(headM, dots, check);
  o = { headM, dots, check, feet: makeShoes(THREE, world, col) };
  drawn.set(slot, o);
  return o;
}
const spotMat = new THREE.MeshBasicMaterial({ color: 0xece9e2, side: THREE.DoubleSide }), spots = [0, 1].map(() => { const m = new THREE.Mesh(new THREE.RingGeometry(0.05, 0.065, 32), spotMat); m.rotation.x = -Math.PI / 2; m.position.y = 0.002; world.add(m); return m; });

function frame() {
  const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000), t = feed.serverNow(), at = t === null ? undefined : t - DELAY, S = feed.session; last = now;
  settle(S);
  room3d.set(S.doc.room ? S.doc.room.data : null);
  // the loco and the balls, from the holder's newest state
  const s = feed.sample('sim', null, at), snap = s && s.data ? N.mr.capture.decode(s.data) : null;
  if (snap) { if (snap.ctrl === undefined) snap.ctrl = sim.opts.ctrl; N.mr.capture.restore(sim, snap); }       // (the fast state names no controller: it is the game's, as capture.setFast does; then the network's hidden state is taken too)
  w3.setLoco({ x: sim.plant.x, y: sim.plant.y, th: sim.plant.th, height: sim.height, baseZ: sim.baseZ, plant: sim.plant, inAir: false }, dt);
  w3.setBalls(sim.things.balls.map((b) => [b.x, b.y, b.z, b.q[0], b.q[1], b.q[2], b.q[3], b.sup]));
  w3.setRoom(sim.room, S.stateOf(null).showObstacles);
  w3.setOthers(A.aims(S.doc, feed.serverNow(), null).filter((q) => feed.players().some((pl) => pl.slot === q.slot)).map((q) => Object.assign({}, q, { z: q.to[2] || 0 })));     // (the marking players' pointers and marks being drawn)
  // the shared panel, where the Document has it, with the holder's scope and status
  const p = A.boardPose(S.doc, null); w3.board.pose(p);
  if (now - boardAt > 250) { boardAt = now; const sc = S.doc.scope; const owns = feed.players().map((q) => ({ slot: q.slot, st: S.stateOf(q.slot) })).sort((a, b) => a.slot - b.slot), said = A.saying(S.doc, feed.serverNow());
    w3.board.draw(A.board.layout(S.stateOf(null), owns, {}), { scope: sc ? { pts: sc.pts, n: 120 } : null, status: sc ? sc.status : null, toast: said ? { text: said.text, age: (feed.serverNow() - said.at) / 1000 } : null }); }
  // the viewer: the holder's picture (common frame = this page's XR: x, height, -y)
  const hp = feed.sample('holo', null, at);
  if (S.game('netView') && graphFor !== sim.ctrl) { graphFor = sim.ctrl; graph = N.mr.netgraph.build(sim.ctrl); holo = graph.ok ? new N.mr.holo.Holo(graph) : null; v3.build(graph, holo); }
  if (!S.game('netView')) { holo = null; graphFor = null; }
  v3.show(!!S.game('netView') && !!hp && !!holo);
  if (holo && hp && hp.data.nodes.length === holo.nodes.length) {
    const X = (c) => [c[0], c[2], -c[1]], a = X(hp.data.anchor);
    holo.anchor = { x: a[0], y: a[1], z: a[2], yaw: hp.data.anchor[3] };
    holo.nodes.forEach((q, i) => { q.p = X(hp.data.nodes[i]); });
    const off = new Map(hp.data.pushed.map((q) => [q[0], X(q.slice(1))]));
    holo.wires.forEach((w, j) => { const P = holo.nodes[w.a].p, Q = holo.nodes[w.b].p; w.m = off.get(j) || [(P[0] + Q[0]) / 2, (P[1] + Q[1]) / 2, (P[2] + Q[2]) / 2]; });
    const live = graph.live(), g = S.stateOf(null);
    v3.update({ vals: { x: [0, 0, 0], h: live.h, z: live.z, r: live.r, y: 0 }, touched: hp.data.touched, eye: [camera.position.x, camera.position.y, camera.position.z], dt, nowS: now / 1000, xr: false, ctrlText: g.ctrl === 'loaded' ? g.netName : g.ctrl, camera });
  }
  // the players
  const here = new Set();
  let dist = null;
  for (const pl of feed.players()) {
    here.add(pl.slot);
    const o = playerObj(pl.slot);
    if (pl.lined) dist = pl.lined.dist;
    const pr = feed.sample('presence', pl.slot, at);
    o.headM.visible = !!pr;
    let n = 0;
    if (pr) {
      const h = pr.data.head;
      o.headM.position.copy(toV(h[0], h[1], h[3])); o.headM.rotation.set(0, h[2], 0);
      for (const q of pr.data.sources) if (!q.foot) for (const j of (q.joints || q.points.map((x) => [x.x, x.y, x.z]))) if (n < 160) { const v = toV(j[0], j[1], j[2]); mtx.makeTranslation(v.x, v.y, v.z); o.dots.setMatrixAt(n++, mtx); }
    }
    o.dots.count = n; o.dots.instanceMatrix.needsUpdate = true;
    o.feet.update(pr && S.game('feet') !== 'off' ? pr.data.sources : []);
    o.check.visible = !!pl.check;
    if (pl.check) o.check.position.copy(toV(pl.check[0], pl.check[1], (pl.check[2] || 0) + 0.003));
  }
  for (const [slot, o] of [...drawn]) if (!here.has(slot)) { for (const x of [o.headM, o.dots, o.check]) world.remove(x); o.feet.dispose(); drawn.delete(slot); }
  spots[0].visible = spots[1].visible = dist !== null;
  if (dist !== null) spots[1].position.set(dist, 0.002, 0);
  camMarks.update(Object.values(S.doc.cameras));
  const st = feed.status();
  hud.textContent = `${feed.ready ? 'connected' : 'waiting for the server'}, ${st.players} player(s), drawn ${DELAY} ms in the past (?delay=), ${st.packets} packets\n`
    + `loco: ${s ? `${sim.plant.x.toFixed(2)}, ${sim.plant.y.toFixed(2)} m, simulated by ${S.holder('sim') === null ? 'nobody' : `player ${S.holder('sim') + 1}`}` : 'not seen yet'}   marks ${S.doc.marks.size}   balls ${sim.things.balls.length}   room: ${S.doc.room ? `${S.doc.room.data.planes.length} planes` : 'none'}`;
  controls.update();
  renderer.render(scene, camera);
}
function resize() { const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();
renderer.setAnimationLoop(frame);
window.__view = { feed, frame, sim, viewer: v3, holo: () => holo };
// what the webcam page (webcam.html, engine/client/webcam/) needs of this view, as cube's view.js gives it
const each = (f) => [...drawn.values()].flatMap(f);
window.view = { feed, scene, camera, renderer, orbit: controls, setDelay: (ms) => { DELAY = ms; }, camMarks, world, frame,
  parts: {
    hands: () => each((o) => [o.dots]),
    head: () => each((o) => [o.headM]),
    floor: { objects: () => [room3d.group], static: true },
    grid: { objects: () => [grid], static: true },
    marks: () => spots.concat(each((o) => [o.check])),
    cameras: { objects: () => [camMarks.group], static: true },
    menus: () => [w3.board.mesh],
  } };
setInterval(async () => { try { const i = await (await fetch('/info')).json(); if (i.build && info.build && i.build !== info.build) location.reload(); } catch (e) { /* the server is away */ } }, 3000);
