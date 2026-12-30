// Tumblekeep on createApp: the page draws the host's game (draw.js), plays its sounds (sound.js) and sends requests; it simulates nothing.
// The PC host plays the game (host.js, referee.js). What a page does itself: point at a table and pinch to pick it, the boards' buttons,
// holding the virtual table in their fists.
//   node tools/run.js tumblekeep --http      two tabs: /?name=A&frame=0,0,0&room=demo and /?name=B&frame=1,0.5,40&room=demo&ctrl=1
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createApp } from '/mumr/xr/app.js';
import { createDraw } from './draw.js';
import { RAISE } from './stand.js';
import { createSound } from './sound.js';

const A = window.APP, T = window.TUMBLE, M = window.MUMR;
const stream = T.makeStream(60);
const sound = createSound();
let app = null, draw = null, course = null, courseKey = null, lastFrame = performance.now();
const state = () => (app && app.S.doc.tumble) || null;
const serverRoom = () => (app && app.S.doc.room ? app.S.doc.room.data : null);
const hostBody = () => app.bodies[0];
const hostHere = () => !!app && (app.S.hostHere || app.S.isHost);
const MINE = new Set(['left', 'right', 'mouse']);                     // (this page's own hands: the others' pages send their own requests)

// the course, fitted from the shared table and map exactly as the host fits it
function courseOf(s) {
  const key = JSON.stringify(s && [s.table, s.map, s.set && s.set.height, s.set && s.set.features, s.trees]);
  if (key !== courseKey) { courseKey = key; course = T.courseOf(s); }
  return course;
}

// ---- picking a table: point at one (the ray from this page's pointing hands, in the common frame), then pinch or pull the trigger
const aimed = new Map();
let pointed = null;
function pickTables(a, now, s, tables) {
  pointed = null;
  for (const g of a.gestures || []) {
    if (!MINE.has(g.id)) continue;
    if (g.point) {
      const from = a.toCommon(g.point.from), tip = a.toCommon(g.point.from.map((v, i) => v + g.point.dir[i])), dir = tip.map((v, i) => v - from[i]);
      const t = M.room.rayTable(tables.filter((x) => x.ok), from, dir);
      if (t) { pointed = t.id; aimed.set(g.id, { id: t.id, at: now }); }
    }
    const last = aimed.get(g.id);
    if (g.kind === 'pinch' && g.start && last && now - last.at < 600) { hostBody().ask('table', { id: last.id }); aimed.delete(g.id); app.life(`tumblekeep: asked for table ${last.id}`); }
  }
}
// ---- the virtual table in somebody's fists (tabledrag.js): the page of whoever holds it draws it where their hands are, at once; the others see it
// where the host says it is. Let go, it is asked for there, and stays drawn there until the host has laid the course again
const drag = new T.TableDrag();
let sentAt = 0, asked = null;
function heldTable(a, now, s, snap) {
  const tb = s && s.phase === 'setup' ? s.table : null, theirs = snap && snap.drag && snap.drag.slot !== a.S.me ? snap.drag : null;
  // (a hand at a panel means the panel, never the table: headset run 2026-12-22)
  const panels = [mainPose(), sidePose(0), sidePose(1)].filter(Boolean), atPanel = (p) => panels.some((b) => Math.hypot(p[0] - b.x, p[1] - b.y, p[2] - b.h) < 0.32);
  const fists = (a.gestures || []).filter((g) => g.kind === 'fist' && g.at).map((g) => ({ id: g.id, at: a.toCommon(g.at), start: g.start && !theirs, mine: MINE.has(g.id) })).map((f) => (f.start && atPanel(f.at) ? Object.assign(f, { start: false }) : f));
  const pose = drag.update(tb, fists), done = drag.take();
  if (pose && now - sentAt >= 40) { sentAt = now; hostBody().ask('drag', pose); }
  if (done && tb) { hostBody().ask('move', done); asked = { pose: done, until: now + 1500 }; }
  if (asked && (now > asked.until || !tb || Math.hypot(tb.cx - asked.pose.cx, tb.cy - asked.pose.cy) + Math.abs(tb.ang - asked.pose.ang) < 1e-6)) asked = null;
  return pose || (asked && asked.pose) || (tb && theirs) || null;
}

// ---- the general display's stones (where the displays stand and what they say: logic.js; how they look: stand.js)
const mainPose = () => A.mainPose(courseOf(state())), sidePose = (k) => A.sidePose(courseOf(state()), k), NO_HOST = 'No host: start the server with the host';
// (a fingertip presses the stones where their tops are, RAISE out of the slab; the engine's buttons stand 4 mm out of theirs)
function pressPose() { const p = mainPose(), n = RAISE - 0.004, c = Math.cos(p.pitch); return Object.assign({}, p, { x: p.x + Math.cos(p.yaw) * c * n, y: p.y + Math.sin(p.yaw) * c * n, h: p.h + Math.sin(p.pitch) * n }); }
function press(id) {
  sound.start();
  if (id === 'start' || id === 'again' || id === 'map' || id === 'end' || id === 'normal') { hostBody().ask(id, {}); return; }
  if (id === 'settings' || id === 'main') { hostBody().ask('page', { id }); return; }
  if (id.startsWith('set:')) { hostBody().ask('set', { id: id.slice(4) }); return; }
  if (id === 'raise' || id === 'lower') { hostBody().ask('raise', { dz: id === 'raise' ? 0.05 : -0.05 }); return; }
  if (id === 'virtual') {
    const hc = app.headCommon(), d = 1.2;                  // the table's long side away from this player: they stand at one end
    hostBody().ask('virtual', { cx: hc.x + Math.cos(hc.yaw) * d, cy: hc.y + Math.sin(hc.yaw) * d, ang: hc.yaw });
  }
}
// the overgrown hands, anybody's, with the host's ids, in the common frame; and the engine is told how much of each the moss hides (its cutout and its ghost fingers give way there)
function mossyHands(a) {
  const numb = (state() || {}).numb || {};
  return (a.everyone || []).map((s) => ({ s, id: MINE.has(s.id) ? `p${a.S.me}-${s.id}` : s.id })).filter(({ s, id }) => numb[id] && !s.foot && s.points && s.points.length).map(({ s, id }) => {
    a.coverHand(s.id, T.mossCover(numb[id], a.S.serverNow()));
    return Object.assign({}, a.sourceToCommon(s), { id });
  });
}

app = await createApp({
  THREE, OrbitControls, anchorKey: 'mumr.tumblekeep.anchor',
  session: A.session,
  menu: false,
  frameRate: 72,                                             // (at 90 the bigger maps came late now and then: headset run 4)
  boards: [
    { id: 'main', w: A.FACE.main.w, panel: false, pose: pressPose, lay: () => A.board(state(), { note: hostHere() ? '' : NO_HOST }), press },      // (drawn by stand.js, like each side's, which has nothing to press)
  ],
  bodies: () => [{ token: T.TOKEN, type: 'tumble', policy: 'host', slowEvery: 0, adapter: T.pageAdapter(stream) }],
  setup: ({ common }) => { draw = createDraw({ THREE, parent: common }); },
  draw: (a, now) => {
    const s = state(), tables = s && s.phase === 'setup' ? M.room.tables(serverRoom(), T.minTable(s.map)) : [], snap = stream.at(now);
    if (s && s.phase === 'setup') pickTables(a, now, s, tables);
    draw.update({ state: s, held: heldTable(a, now, s, snap), course: courseOf(s), snap, tables, pointed, now, clock: a.S.serverNow(), hands: mossyHands(a), note: hostHere() ? '' : NO_HOST, touches: { main: a.boardTouches('main') } });
    sound.update(s, snap, Math.min(0.1, (now - lastFrame) / 1000), a.S.serverNow());
    lastFrame = now;
  },
  status: () => { const s = state(); return s ? `${s.phase}, ${s.map}${s.table ? (s.table.virtual ? ', virtual table' : ', real table') : ''}, gates ${s.gates.map(Math.round).join(':')}, gold ${s.gold.join(':')}${hostHere() ? '' : '   NO HOST'}` : 'waiting for the host'; },
});
for (const ev of ['pointerdown', 'keydown', 'touchstart']) addEventListener(ev, () => sound.start(), { passive: true });
document.getElementById('enter')?.addEventListener('click', () => sound.start());
window.__app = window.__tumble = Object.assign(app, { stream, draw, sound });
