// Nudgy on MUMR: the headset page (and the desktop rehearsal: the same page with a pretend line-up, ?name=A&frame=x,y,deg, the mouse as a
// fingertip, Shift a pinch, Ctrl a fist). createApp does the scene, the headset, the wrist menu (line up, room setup, exit), lining up,
// everybody's hands, the room; this page is the game (spec: docs/superpowers/specs/2026-12-03-nudgy-on-mumr-design.md):
//   the loco and the balls (loco.js, token sim), the network viewer (viewer.js, token holo), the marks and the loaded network and the
//   shared panel's place (doc.js), ONE shared Nudgy panel for everybody (board.js, an engine board drawn here), the drawing (draw.js).
// Every page runs its own Sim all the time with everybody's hands; the one that holds 'sim' is the game's.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { createApp } from '/mumr/xr/app.js';
import { createWorld } from './draw.js';
import { createViewer3d } from './draw/viewer3d.js';
import { sfx } from './sound.js';

const M = window.MUMR, N = window.NUDGY, A = window.NUDGY_APP, R = N.mr.room;
const sim = new N.mr.Sim(), replica = new N.mr.replica.Replica(sim), marker = new N.mr.marks.Marker(), carry = new A.Carry();
marker.setFrame({ x: 0, y: 0, yaw: 0 });               // (the marks are kept in the Document: this page's floor plan is the marker's frame)
let holo = null, graph = null, graphFor = null, world3d = null, viewer3d = null, roomFor, marksFor = null, applied = {}, boardInit = false;
let APP = null, S = null, space = null;      // (from setup(): the callbacks below may run before createApp's promise settles)
let markDown = false, markAt = [0, 0, 0], carried = null, handleLook = 'idle', markHandId = null, pointer = null, aimAt = 0, aimSent = false;
const bumpAt = new Map();
let boardAt = 0, scopeAt = 0, drawn = null, lastFrame = performance.now(), nMark = 0, heldBy = null, onPalm = null, droppedAt = null, fps = 0;
const BOARD = 'nudgy', CTRL_TEXT = { int8: 'the int8 network, as on the MCU', float: 'the same network in floating point', teacher: 'the teacher' };

A.loco.register(); A.viewer.register();
const app = await createApp({
  THREE, OrbitControls, anchorKey: 'mumr.nudgy.anchor', name: 'nudgy',
  session: { game: A.GAME, player: A.PLAYER, actions: A.ACTIONS, press: A.press, kinds: A.KINDS, init: A.init },
  menu: false,                                          // (no menu of each player's own: the shared panel is a board)
  feet: 'kick',                                         // (read always; the game's Feet setting decides what they do: APP.feet below)
  bodies: ({ space }) => [
    { token: 'sim', type: 'sim', adapter: A.loco.adapter(sim, replica, space) },
    Object.assign({ token: 'holo', type: 'holo', adapter: A.viewer.adapter(() => holo, space) }, A.viewer.BODY),
  ],
  boards: [{ id: BOARD, w: 0.48, panel: false, pose: () => boardPose(), lay: () => boardLay(), press: (id) => boardPress(id) }],
  setup: (a) => {
    const { world, scene, renderer } = a; APP = a; S = a.S; space = a.space;
    // full sharpness to the edges: three.js asks the headset for its strongest fixed foveation, which made everything outside the middle of
    // the view pixelated (Marek, 2026-12-03; Project2 turned it off the same way)
    if (renderer.xr.setFoveation) renderer.xr.setFoveation(0);
    world3d = createWorld({ THREE, parent: world });
    viewer3d = createViewer3d({ THREE, scene, renderer, LineSegments2, LineSegmentsGeometry, LineMaterial });
  },
  step: (dt, t, all, own) => step(dt, all, own),
  draw: () => draw(),
  onAction: (id, from) => action(id, from),
  ghostColour: (id, own, g) => (g && g.kind ? 0x2e8b57 : g && g.gesture === 'point' ? 0xf2c14e : 0x0b0d12),
  status: () => `loco: ${APP.bodies[0].mine ? 'simulated here' : APP.S.connected ? `player ${(APP.S.holder('sim') ?? 0) + 1}` : 'here'}   ${A.board.describe('ctrl', APP.S.stateOf(null), {})}   marks ${APP.S.doc.marks.size}   balls ${sim.things.balls.length}`,
});
window.__nudgy = Object.assign(app, { sim, replica, marker, loco: APP.bodies[0], viewer: APP.bodies[1], holo: () => holo });

// ---- the settings, applied to this page's Sim when they change (game keys for everybody, the player's own for this page's hands)
function settle() {
  const st = S.stateOf(null), ch = (k) => applied[k] !== st[k];
  if (ch('ctrl')) sim.setController(st.ctrl, sim.opts.net);
  if (ch('battery')) sim.setBattery(st.battery);
  if (ch('floor')) sim.setFloor(st.floor);
  if (ch('mode')) marker.setMode(st.mode);
  if (ch('rugType')) marker.setRugType(st.rugType);
  if (ch('feet')) APP.feet = st.feet;
  const room = APP.room.local();
  if (room !== roomFor || ch('tablesSolid')) { roomFor = room; sim.room.setPlanes(A.roomPlanes(room), { floorY: 0, inside: [0, 0], tablesSolid: st.tablesSolid }); }
  applied = st;
}

// ---- the marks: made by this page's marker, kept in the Document, back into the marker and the Sim from there
marker.onOp = (op) => {
  const f = space.ok ? space.frame : null, C = N.mr.capture, round = (o) => JSON.parse(JSON.stringify(o, (k, v) => (typeof v === 'number' ? +v.toFixed(4) : v)));
  if (op.k === 'mark+') S.emit(op.box ? { k: 'mark+', id: `${S.me ?? 'x'}-${Date.now().toString(36)}-${nMark++}`, box: round(C.shapeToCommon(f, op.box)) } : { k: 'mark+', id: `${S.me ?? 'x'}-${Date.now().toString(36)}-${nMark++}`, rug: round(C.shapeToCommon(f, op.rug)) });
  else if (op.k === 'mark-') S.emit({ k: 'mark-', id: op.id });
  else if (op.k === 'mark~') { const e = A.retype(S.doc, op.id, op.type); if (e) S.emit(e); }
  return true;
};
marker.onChange = () => sim.room.setMarks(marker.boxes, marker.patches);
function marksIn() {
  const f = space.ok ? space.frame : null, key = A.marksKey(S.doc, f);       // (a new line-up moves them: the frame is in the key)
  if (key === marksFor) return;
  marksFor = key;
  const { boxes, rugs } = A.marksLocal(S.doc, f);
  marker.setAll(boxes, rugs);
  sim.room.setMarks(marker.boxes, marker.patches);
}

// ---- the trained network everybody drives with: a file in networks/ (the list is on the page before mixed reality)
let netFor = null;
async function netIn() {
  const n = S.doc.net;
  if (!n || n.name === netFor) return;
  netFor = n.name;
  try {
    const json = await (await fetch('networks/' + encodeURIComponent(n.name), { cache: 'no-store' })).json();
    N.nets.fromJSON(json);                               // (throws on a file that is not a network)
    sim.opts.net = json; applied.ctrl = null;            // (settle() sets it again with the network)
    APP.say(`Controller: ${n.name.replace(/(\.nudgy)?\.json$/, '')}`);
  } catch (e) { APP.life(`nudgy: network ${n.name} could not be loaded: ${e.message}`); }
}
function useNetwork(name) {
  sfx.unlock();
  S.emit({ k: 'net', name });
  S.setGame('hasNet', true); S.setGame('netName', name.replace(/(\.nudgy)?\.json$/, '')); S.setGame('ctrl', 'loaded');
}
(async () => {
  try {
    const list = await (await fetch('networks.json', { cache: 'no-store' })).json();
    const html = list.map((n) => `<button class="net" data-n="${n}" style="font:600 13px system-ui;padding:6px 10px;border-radius:8px;border:1px solid #39404f;background:#1e222c;color:#ece9e2;cursor:pointer">${n.replace(/\.json$/, '')}</button>`).join(' ');
    document.querySelector('header')?.insertAdjacentHTML('beforeend', `<span style="margin-left:auto;display:flex;gap:8px;align-items:center;font-size:13px;color:#9aa3b2">Drive with: ${html || 'no networks'} <a href="view.html" target="_blank" style="color:#4ea1ff">PC view</a></span>`);
    for (const b of document.querySelectorAll('button.net')) b.onclick = () => useNetwork(b.dataset.n);
  } catch (e) { /* (no list: the server is away) */ }
})();

// ---- the shared panel: where it stands (common frame), what is on it, what its buttons do
function headCommon() { const h = APP.head(); if (!space.ok) return [h[0], h[1], h[2]]; const c = space.toCommon([h[0], h[1]]); return [c[0], c[1], space.yawToCommon(h[2])]; }
function boardPose() {
  if (!S.doc.board && !boardInit && (S.connected ? space.ok : true)) {    // the first page that knows where it stands puts it in front of its player
    boardInit = true;
    const p = A.boardPose({}, headCommon());
    S.emit({ k: 'board', x: +p.x.toFixed(3), y: +p.y.toFixed(3), h: p.h, yaw: +p.yaw.toFixed(4) });
  }
  return carried || A.boardPose(S.doc, null);            // (while this page's hand carries it: where the hand has it now, not the last echo)
}
// every player here, each with their own Mode and Rug type: the one panel shows them all, the same on every page (rule 1)
function owners() {
  const me = S.me === null ? 0 : S.me, list = [{ slot: me, st: S.stateOf(null) }];
  for (const k of Object.keys(S.doc.players)) { const slot = +k; if (slot !== me && S.peers.has(slot)) list.push({ slot, st: S.stateOf(slot) }); }
  return list.sort((a, b) => a.slot - b.slot);
}
function boardLay() { return A.board.layout(S.stateOf(null), owners(), {}); }
// the panel's banner, for everybody (a kept 'say' event, shown for SAY_MS by the server's clock)
const say = (text) => S.emit({ k: 'say', text: String(text).slice(0, 120), at: Math.round(S.serverNow ? S.serverNow() ?? performance.now() : performance.now()) });
function boardPress(id) {
  sfx.unlock();                                          // (the engine plays the press's click)
  S.press(null, id);                                     // (it acts for the player who pressed it: a game key for everybody, Mode and Rug type for them)
  if (!A.ACTIONS.includes(id)) say(A.board.describe(id, S.stateOf(null), {}));
}
// what the panel says about the loco: Project2 panel.js's status block
function statusOf() {
  const r = sim.last, c = sim.stats.counts, hi = sim.handInfo, now = N.mr.panel.stateText(sim), lines = [];
  if (r) lines.push(`${(Math.abs(r.truth.v) * 100).toFixed(0)} cm/s  ·  ${(r.vcc / 1000).toFixed(2)} V  ·  hand: ${hi ? hi.mode : 'none'}`);
  if (c) { lines.push(`starts ${c.starts}  ·  stops ${c.stops}  ·  missed pushes ${c.missedPushes}`); lines.push(`false stops ${c.falseStops}  ·  false starts ${c.falseStarts}  ·  missed stops ${c.stopMissed}`); }
  const ls = sim.stats.lastStop;
  lines.push(ls ? `last stop: ${(ls.latency * 1000).toFixed(0)} ms after it was ${ls.cause === 'crash' ? 'blocked' : ls.cause === 'lift' ? 'lifted' : ls.cause === 'hold' ? 'held' : ls.cause}` : 'last stop: –');
  const k = sim.room.counts; lines.push(`room: ${k.walls} walls · ${k.furniture} furniture · ${k.marks} marked · ${k.rugs} rugs`);
  return { text: now.text, color: now.color, lines, log: sim.stats.log.slice(0, 4) };
}
// the scope's last 6 s, every 5th sample (the PC view draws the panel from this: it has no Sim)
const scopeNow = () => ({ pts: sim.hist.filter((_, i) => (sim.hist.length - i) % 5 === 0).map((q) => ({ x0: +q.x0.toFixed(2), x1: +q.x1.toFixed(2), x2: +q.x2.toFixed(2), y: +q.y.toFixed(2) })), status: statusOf() });
// a hand at the panel: where it is on it ('title' and 'handle' carry it, 'body' is the rest), from a point in the common frame
const handleAt = (at) => { const p = carried || A.boardPose(S.doc, null), lay = boardLay(); return M.menus.handleDist(p, 0.48 * lay.h / lay.w, [at[0], at[2], -at[1]]); };
function onBoard(at) {
  if (handleAt(at) < 0.05) return 'handle';
  const p = A.boardPose(S.doc, null), ax = M.menus.axes(p), lay = boardLay(), w = 0.48, h = w * lay.h / lay.w;
  const q = [at[0] - ax.pos[0], at[2] - ax.pos[1], -at[1] - ax.pos[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  if (Math.abs(dot(q, ax.normal)) > 0.06) return null;
  const u = dot(q, ax.right) / w + 0.5, v = 0.5 - dot(q, ax.up) / h;
  if (u < 0 || u > 1 || v < 0 || v > 1) return null;
  return A.board.hit(lay, u, v) === 'title' ? 'title' : 'body';
}
function carryBoard(now, own) {
  const grips = APP.gestures.filter((g) => own.some((s) => s.id === g.id)).map((g) => {
    const s = own.find((q) => q.id === g.id), j = s && s.joints, at = g.at ? (space.ok ? space.toCommon(g.at) : g.at) : null;
    return at ? { id: g.id, kind: g.kind, start: !!g.start, end: !!g.end, at, yaw: A.handYaw(j) } : null;     // (only its turns count: this page's floor plan will do)
  }).filter(Boolean);
  const r = carry.update(grips, carried || A.boardPose(S.doc, null), onBoard, now);
  handleLook = carry.g ? 'held' : grips.some((q) => handleAt(q.at) < 0.06) ? 'near' : 'idle';
  carried = r && carry.g ? r.pose : null;                  // (drawn where the hand is every frame; the others get it ten times a second)
  if (r && r.send) S.emit({ k: 'board', x: +r.pose.x.toFixed(3), y: +r.pose.y.toFixed(3), h: +r.pose.h.toFixed(3), yaw: +r.pose.yaw.toFixed(4) });
  return !!r;
}

// ---- the actions (they happen at the page of the player who pressed: in front of them)
function action(id) {
  const h = APP.head();
  if (id === 'reset') {
    const x = h[0] + 0.6 * Math.cos(h[2]), y = h[1] + 0.6 * Math.sin(h[2]), c = space.ok ? space.toCommon([x, y]) : [x, y];
    APP.bodies[0].ask('place', { x: c[0], y: c[1], th: space.ok ? space.yawToCommon(h[2]) : h[2] });
    say('Loco placed in front of you');
  }
  if (id === 'ball') {
    const n = sim.things.balls.length;
    if (n >= N.mr.things.BALL.max) { APP.bodies[0].ask('clearBalls', {}); S.setGame('balls', 0); sfx.off(); say('Balls: all taken away'); return; }
    // 45 cm in front of you from chest height (not onto the loco: then beside it, to your right)
    let x = h[0] + 0.45 * Math.cos(h[2]), y = h[1] + 0.45 * Math.sin(h[2]);
    const pl = sim.plant;
    if (Math.hypot(x - pl.x, y - pl.y) < 0.35) { x += 0.45 * Math.sin(h[2]); y -= 0.45 * Math.cos(h[2]); }
    const c = space.ok ? space.toCommon([x, y]) : [x, y];
    APP.bodies[0].ask('ball', { x: c[0], y: c[1], z: Math.max(0.25, Math.min(1.4, h[3] - 0.35)) });
    S.setGame('balls', n + 1); sfx.on();
    say(n === 0 ? 'A basketball: push it, or let the loco run into it' : `Balls: ${n + 1}`);
  }
}

// ---- the viewer: built for the controller that drives; placed 0.9 m in front of the first one to show it
function viewerHands(all) {
  const fy = space.floorY, out = [];
  for (const s of all) {
    if (!s.joints || s.joints.length !== 25) { const p = s.points && s.points.find((q) => q.name === 'index'); if (p) out.push({ id: s.id, pinch: !!s.pinch, gap: 0.1, at: R.simToXr([p.x, p.y, p.z], fy), tips: null, pts: [R.simToXr([p.x, p.y, p.z], fy)] }); continue; }
    const pts = s.joints.map((j) => R.simToXr(j, fy)), th = pts[4], ix = pts[9];
    out.push({ id: s.slot === undefined ? s.id : `p${s.slot}-${s.id}`, pinch: !!s.pinch, gap: Math.hypot(th[0] - ix[0], th[1] - ix[1], th[2] - ix[2]), at: [(th[0] + ix[0]) / 2, (th[1] + ix[1]) / 2, (th[2] + ix[2]) / 2], tips: [4, 9], pts });
  }
  return out;
}
function viewerStep(dt, all) {
  const on = !!S.game('netView');
  if (!on) { if (holo) { holo = null; graphFor = null; } return; }
  if (graphFor !== sim.ctrl) {
    graphFor = sim.ctrl; graph = N.mr.netgraph.build(sim.ctrl);
    const was = holo ? holo.anchor : null;
    holo = graph.ok ? new N.mr.holo.Holo(graph) : null;
    if (holo) {
      if (was) holo.place([was.x, was.y, was.z], was.yaw);
      else { const h = APP.head(), pos = [h[0] + 0.9 * Math.cos(h[2]), h[3] + space.floorY - 0.22, -(h[1] + 0.9 * Math.sin(h[2]))]; holo.place(pos, Math.atan2(h[0] - pos[0], -h[1] - pos[2])); }
    }
    viewer3d.build(graph, holo);
  }
  if (!holo) return;
  const V = APP.bodies[1], inc = V.mine ? null : V.a.incoming(performance.now());
  if (inc) {
    // the holder's viewer: where it says the nodes are and which wires a hand pushed aside, eased (10 to 30 a second)
    const k = 1 - Math.exp(-dt * 18);
    holo.anchor = Object.assign({}, inc.anchor);
    if (inc.nodes.length === holo.nodes.length) {
      holo.nodes.forEach((q, i) => { for (let c = 0; c < 3; c++) q.p[c] += (inc.nodes[i][c] - q.p[c]) * k; });
      const off = new Map(); for (const m of inc.pushed) off.set(m[0], m);
      holo.wires.forEach((w, j) => { const P = holo.nodes[w.a].p, Q = holo.nodes[w.b].p, o = off.get(j); for (let c = 0; c < 3; c++) { const t = o ? o[1 + c] : (P[c] + Q[c]) / 2; w.m[c] = o ? w.m[c] + (t - w.m[c]) * k : t; } });
    }
  } else {
    const ev = holo.step(dt, viewerHands(all));          // (everybody's hands push and take its nodes)
    if (ev.grabbed) sfx.grab(); if (ev.released) sfx.drop(); if (ev.reset) APP.say('Network: every node back in its place');
  }
}

// ---- the loco in this page's hands, in the always-on log (Marek, 2026-12-03: hard to grab, it fell out of his hand): every hold, every
// let-go and why, onto and off a flat hand, with the frame rate. This page's own hands only (each page simulates; the holder's is the game's).
function holdLog(dt, own) {
  if (dt > 0) fps += (1 / dt - fps) * 0.05;
  const H = sim.hands, mine = (id) => own.some((s) => s.id === id), cm = (v) => (Number.isFinite(v) ? (v * 100).toFixed(1) : '-');
  const g = H && H.grasp, now = g && mine(g.id) ? g.id : null, who = APP.bodies[0].mine ? 'simulated here' : `simulated by ${APP.ownerText(S.holder('sim'))}`;
  if (now && now !== heldBy) APP.life(`loco: taken by ${now} (thumb + ${g.finger || 'grip'}), ${Math.round(fps)} fps, ${who}`);
  const d = H && H.dropped;
  if (d && d !== droppedAt) {
    droppedAt = d;
    if (mine(d.id)) APP.life(`loco: let go by ${d.id}: ${d.why === 'opened' ? `fingers opened to ${cm(d.ap)} cm (tightest ${cm(d.minAp)} cm)` : d.why === 'lost' ? 'the hand was not tracked for 0.25 s' : d.why === 'far' ? `the hand ${cm(d.away)} cm from the loco's middle` : 'the grip button'}${d.lifting ? ', in the air' : ''}, ${Math.round(fps)} fps`);
  }
  heldBy = now;
  const p = sim.onHand && mine(sim.onHand) ? sim.onHand : null;
  if (p !== onPalm) APP.life(p ? `loco: onto the flat ${p} hand` : `loco: off the flat ${onPalm} hand${sim.height > 0.05 ? `, ${cm(sim.height)} cm up` : ''}`);
  onPalm = p;
}

// ---- marking: where this player's marking hand points (Project2's aim: the hand's ray down to the floor, or to the first top it meets: a
// table, a marked box; on the desktop, or with the ray not coming down within 8 m, the highest top under the fingertip), and the pointer
// and the mark being drawn for everybody (doc.js aim). -> { from: [x, y, h] | null, to: [x, y], z (the height it meets) }
function aimOf(id, tip) {
  const X = APP.xr(), fy = space.floorY;
  if (X && X.frame) for (const src of X.session.inputSources) {
    if (src.handedness !== id || !src.targetRaySpace) continue;
    const pose = X.frame.getPose(src.targetRaySpace, X.refSpace);
    if (!pose) break;
    const p = pose.transform.position, q = pose.transform.orientation;
    const d = [-2 * (q.x * q.z + q.w * q.y), -2 * (q.y * q.z - q.w * q.x), -(1 - 2 * (q.x * q.x + q.y * q.y))];      // (its -Z axis)
    const from = [p.x, -p.z, p.y - fy], hit = A.sources.aimHit(from, [d[0], -d[2], d[1]], sim.room.surfaces);
    if (hit) return { from, to: hit.to, z: hit.z };
    break;
  }
  return { from: null, to: [tip.x, tip.y], z: sim.room.supportAt(tip.x, tip.y, tip.z, 0) };
}
const srvNow = () => Math.round(S.serverNow ? S.serverNow() ?? performance.now() : performance.now());
function shareAim(now) {
  const me = S.me === null ? -1 : S.me;
  if (!pointer) { if (aimSent) { aimSent = false; S.emit({ k: 'aim', slot: me, at: srvNow(), from: null, to: null, down: false, pv: null }); } return; }
  if (now - aimAt < 100) return;
  aimAt = now; aimSent = true;
  const f = space.ok ? space.frame : null, C = N.mr.capture, r = (v) => +v.toFixed(3), c = (p) => (space.ok ? space.toCommon(p) : p).map(r), pv = marker.preview;
  const box = pv && !pv.path ? (f ? C.shapeToCommon(f, pv) : pv) : null;
  S.emit({ k: 'aim', slot: me, at: srvNow(), from: pointer.from ? c(pointer.from) : null, to: c(pointer.to).concat([r(pointer.z || 0)]), down: pointer.down,
    pv: !pv ? null : pv.path ? { path: pv.path.map((q) => c(q)) } : { cx: r(box.cx), cy: r(box.cy), hx: r(box.hx), hy: r(box.hy), ang: +box.ang.toFixed(4), z0: r(box.z0 || 0), hz: r(box.hz) } });
}
// the others' pointers and marks being drawn, in this page's floor plan
function othersAim() {
  const f = space.ok ? space.frame : null, C = N.mr.capture, l = (p) => (space.ok ? space.fromCommon(p) : p);
  return A.aims(S.doc, S.serverNow ? S.serverNow() : null, S.me).filter((a) => S.peers.has(a.slot)).map((a) => ({ from: a.from ? l(a.from) : null, to: l(a.to.slice(0, 2)), z: a.to[2] || 0, down: a.down,
    pv: !a.pv ? null : a.pv.path ? { path: a.pv.path.map((q) => l(q)) } : f ? C.shapeFromCommon(f, a.pv) : a.pv }));
}
// ---- the balls' bounces, as this page's own Sim has them (every page simulates them, so every player hears them where they are)
function bounceSounds() {
  const B = sim.things.bumps.splice(0), h = APP.head(), now = performance.now();
  for (const b of B) {
    if (now - (bumpAt.get(b.id) || -1e9) < 45) continue;           // (one ball in a corner, or rolling on a wall's foot, is not a drum roll)
    bumpAt.set(b.id, now);
    const dx = b.x - h[0], dy = b.y - h[1], side = Math.atan2(dy, dx) - h[2];
    sfx.bounce(b.v, b.kind, -Math.sin(side), Math.hypot(dx, dy, b.z - h[3]));
  }
}

// ---- every frame
function step(dt, all, own) {
  settle(); marksIn(); netIn();
  const st = S.stateOf(null), now = performance.now();
  // marking: this player's pinch, at the floor under it (play mode: nothing; a hand that carries the panel does not mark)
  const carrying = carryBoard(now, own);
  pointer = null;
  if (st.mode !== 'play' && !carrying) {
    // one hand draws a mark from its start to its end (a box's three steps included); the height is the fingertip's (a box is pulled up)
    markHandId = A.sources.markHand(markHandId, own, !!marker.preview || markDown);
    const h = own.find((s) => s.id === markHandId), tip = h && h.points && (h.points.find((p) => p.name === 'index') || h.points[0]);
    if (tip) { const a = aimOf(h.id, tip); pointer = { from: a.from, to: a.to, z: a.z, down: !!h.pinch }; markAt = [a.to[0], a.to[1], tip.z, a.z]; markDown = !!h.pinch; marker.pinch(markDown, markAt, now); }
    else if (markDown) { markDown = false; marker.pinch(false, markAt, now); }       // (the hand went (the mouse let go, tracking lost): the pinch ended where it was)
  } else markHandId = null;
  shareAim(now);
  sim.advance(dt, A.sources.forSim(all, st));
  holdLog(dt, own);
  bounceSounds();
  viewerStep(dt, all);
  if (APP.bodies[0].mine && S.connected && now - scopeAt > 250) { scopeAt = now; S.emit(Object.assign({ k: 'scope' }, scopeNow())); }
}
function draw() {
  const now = performance.now(), dt = Math.min(0.05, (now - lastFrame) / 1000), st = S.stateOf(null); lastFrame = now;
  const D = !APP.bodies[0].mine && S.connected ? replica.drawn(dt) : null, pl = sim.plant;
  drawn = D || { x: pl.x, y: pl.y, th: pl.th, height: sim.height, balls: null };
  world3d.setLoco({ x: drawn.x, y: drawn.y, th: drawn.th, height: drawn.height ?? sim.height, baseZ: sim.baseZ, plant: pl, inAir: !!(sim.last && sim.last.truth.lifted) }, dt);
  world3d.setBalls(sim.things.balls.map((b, i) => { const d = D && D.balls && D.balls[i]; return [d ? d[0] : b.x, d ? d[1] : b.y, d ? d[2] : b.z, b.q[0], b.q[1], b.q[2], b.q[3], b.sup]; }));
  world3d.setRoom(sim.room, st.showObstacles);
  world3d.setPreview(marker.preview); world3d.setPointer(pointer); world3d.setOthers(othersAim());
  // the panel, where the Document has it (in this page's floor plan), redrawn four times a second and at once on a press
  const p = boardPose(), lp = space.ok ? space.poseFromCommon(p) : p;
  world3d.board.pose(lp); world3d.board.handle(handleLook);
  const touches = APP.boardTouches(BOARD), held = touches.find((t) => t.held), lay = boardLay();
  const said = A.saying(S.doc, S.serverNow ? S.serverNow() : null);
  world3d.board.scope(lay, said ? [] : sim.hist, 600);        // (the traces every frame, from this page's own Sim; hidden under the banner)
  if (now - boardAt > 250 || held) {
    boardAt = now;
    // (one panel, the same on every page: the holder's status (this page's own Sim's counts drift from the game's; a page lined up with
    // nobody shows its own), the banner from the Document; the marking hint is the marking player's own, so it is not on it)
    const status = APP.bodies[0].mine || !S.sharing() || !S.doc.scope ? statusOf() : S.doc.scope.status;
    world3d.board.draw(lay, { pressed: held ? held.button : null, hover: touches.length ? touches[0].button : null, traces: false, status,
      toast: said ? { text: said.text, age: (S.serverNow() - said.at) / 1000 } : null });
  }
  // the viewer
  viewer3d.show(!!holo || (!!S.game('netView') && graph && !graph.ok));
  if (holo || graph) {
    const live = graph && graph.ok ? graph.live() : null, h = APP.head();
    viewer3d.update({ vals: live ? { x: sim.last ? sim.last.x : [0, 0, 0], h: live.h, z: live.z, r: live.r, y: sim.last ? sim.last.dutyNN : 0 } : null, touched: -1,
      eye: [h[0], h[3] + space.floorY, -h[1]], dt, nowS: now / 1000, xr: !!APP.xr(), ctrlText: st.ctrl === 'loaded' ? (st.netName || 'the loaded network') : CTRL_TEXT[st.ctrl] || st.ctrl, camera: APP.camera });
  }
}
