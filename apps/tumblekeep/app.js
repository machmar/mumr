// Tumblekeep on createApp: the page draws the host's game (draw.js), plays its sounds (sound.js) and sends requests; it simulates nothing.
// The PC host plays the game (host.js, referee.js). What a page does itself: point at a table and pinch to pick it, the boards' buttons,
// holding the virtual table in their fists; both only on the board's Tables page.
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

// ---- the Tables page (tabledrag.js): the only time hands do anything to tables. Picking a real one: everybody's pointing lights one up, this page asks for its own player's pinch
const tablesOpen = (s) => !!s && s.phase === 'setup' && s.page === 'tables';
const picker = new T.TablePick();
function pickTables(a, now, s, tables) {
  const hands = (a.gestures || []).map((g) => {
    const from = g.point && a.toCommon(g.point.from), tip = g.point && a.toCommon(g.point.from.map((v, i) => v + g.point.dir[i]));
    return { id: g.id, mine: MINE.has(g.id), start: g.kind === 'pinch' && g.start && !!g.at, at: g.at && a.toCommon(g.at), point: g.point && { from, dir: tip.map((v, i) => v - from[i]) } };
  });
  const r = picker.update({ open: tablesOpen(s), tables, slabs: A.slabs(courseOf(s), s), over: s && s.table && s.table.virtual ? s.table : null }, hands, now);
  if (r.ask) { hostBody().ask('table', { id: r.ask }); app.life(`tumblekeep: asked for table ${r.ask}`); }
  return r.pointed;
}
// ---- the virtual table in somebody's fists (tabledrag.js): the page of whoever holds it draws it where their hands are, at once; the others see it
// where the host says it is (also after a stone's step: net.js STONES). Let go, it is asked for there, and stays drawn there until the host has laid the course again
const drag = new T.TableDrag();
let sentAt = 0, asked = null, held = null;
function heldTable(a, now, s, snap) {
  const tb = tablesOpen(s) ? s.table : null, theirs = snap && snap.drag && snap.drag.slot !== a.S.me ? snap.drag : null;
  // (a hand at a panel means the panel, never the table: headset run 2026-12-22)
  const slabs = A.slabs(courseOf(s), s), fists = (a.gestures || []).filter((g) => g.kind === 'fist' && g.at).map((g) => { const at = a.toCommon(g.at); return { id: g.id, at, start: g.start && !slabs.some((b) => T.nearSlab(at, b)), mine: MINE.has(g.id) }; });
  const pose = drag.update(theirs ? null : tb && A.shown(s, held).table, fists, s ? T.minTable(s.map) : undefined), done = drag.take();      // (somebody else's fists have it: theirs count; taken again before the host has laid it: from where it is drawn)
  if (pose && now - sentAt >= 40) { sentAt = now; hostBody().ask('drag', pose); }
  if (done && tb) { hostBody().ask('move', done); asked = { pose: done, until: now + 1500 }; }
  if (asked && (now > asked.until || !tb || Math.hypot(tb.cx - asked.pose.cx, tb.cy - asked.pose.cy) + Math.abs(tb.ang - asked.pose.ang) < 1e-6)) asked = null;
  return pose || (asked && asked.pose) || (tb && snap && snap.drag) || null;                // (the last: theirs, the stones', or our own that the host is laying now)
}

// ---- the general display's stones (where the displays stand and what they say: logic.js; how they look: stand.js)
const mainPose = () => A.mainPose(courseOf(state()), state()), NO_HOST = 'No host: start the server with the host';
// (a fingertip presses the stones where their tops are, RAISE out of the slab; the engine's buttons stand 4 mm out of theirs)
function pressPose() { const p = mainPose(), n = RAISE - 0.004, c = Math.cos(p.pitch); return Object.assign({}, p, { x: p.x + Math.cos(p.yaw) * c * n, y: p.y + Math.sin(p.yaw) * c * n, h: p.h + Math.sin(p.pitch) * n }); }
function press(id) {
  sound.start();
  if (id === 'start' || id === 'again' || id === 'map' || id === 'end' || id === 'normal') { hostBody().ask(id, {}); return; }
  if (id === 'settings' || id === 'main' || id === 'tables') { hostBody().ask('page', { id }); return; }
  if (id.startsWith('set:')) { hostBody().ask('set', { id: id.slice(4) }); return; }
  if (A.STEPS[id]) { hostBody().ask(...A.STEPS[id]); return; }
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
    { id: 'main', w: A.FACE.main.w, panel: false, pose: pressPose, lay: () => A.board(A.shown(state(), held), { note: hostHere() ? '' : NO_HOST }), press },      // (drawn by stand.js, like each side's, which has nothing to press)
  ],
  bodies: () => [{ token: T.TOKEN, type: 'tumble', policy: 'host', slowEvery: 0, adapter: T.pageAdapter(stream) }],
  setup: ({ common }) => { draw = createDraw({ THREE, parent: common }); },
  draw: (a, now) => {
    const s = state(), tables = tablesOpen(s) ? M.room.tables(serverRoom(), T.minTable(s.map)) : [], snap = stream.at(now);
    const pointed = pickTables(a, now, s, tables); held = heldTable(a, now, s, snap);
    draw.update({ state: s, held, course: courseOf(s), snap, tables, pointed, now, clock: a.S.serverNow(), hands: mossyHands(a), note: hostHere() ? '' : NO_HOST, touches: { main: a.boardTouches('main') } });
    sound.update(s, snap, Math.min(0.1, (now - lastFrame) / 1000), a.S.serverNow());
    lastFrame = now;
  },
  status: () => { const s = state(); return s ? `${s.phase}, ${s.map}${s.table ? (s.table.virtual ? ', virtual table' : ', real table') : ''}, gates ${s.gates.map(Math.round).join(':')}, gold ${s.gold.join(':')}${hostHere() ? '' : '   NO HOST'}` : 'waiting for the host'; },
});
for (const ev of ['pointerdown', 'keydown', 'touchstart']) addEventListener(ev, () => sound.start(), { passive: true });
document.getElementById('enter')?.addEventListener('click', () => sound.start());
window.__app = window.__tumble = Object.assign(app, { stream, draw, sound });
