// The MUMR cube: one cube that every player can push, pick up (pinch or fist, or a controller's trigger or squeeze), put on a flat hand and
// point at, a menu that every player can press, other players' hands and heads, lining up on printed crosses, the hand wall. The headset
// page, and also the PC rehearsal: the same page in a desktop browser with a pretend line-up (?frame=x,y,deg) and the mouse as a fingertip
// (left button on the floor; right button turns the view; ?ctrl=1: the mouse is a controller).
//   node tools/run.js cube                    headsets: https://<PC>:8443/
//   node tools/run.js cube --http             two tabs: /?name=A&frame=0,0,0 and /?name=B&frame=1,0.5,40
// The cube itself is an engine prop (cube.js PROPS): createApp simulates, shares and draws it; this page gives its look and its menu.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createApp, PLAYER_COLOURS } from '/mumr/xr/app.js';
import { createPointers } from '/mumr/xr/pointer3d.js';
import { makeCube, setCube, ownerOf } from './draw.js';

const C = window.CUBE;
let pointers = null, pointing = [];
const colour = () => C.COLOURS[(app.S.game('colour') || 0) % C.COLOURS.length];
const owner = () => (app.S.connected ? ownerOf(app.S.holder('cube'), app.S.me, PLAYER_COLOURS) : null);

const app = await createApp({
  THREE, OrbitControls, anchorKey: 'mumr.cube.anchor',
  session: C.session,
  menu: C.menu,
  handWall: true,               // (the hand window on the room's longest wall, with what the engine makes of every hand)
  ghostColour: 'grips',         // (green while a hand pinches, orange while it makes a fist: what can take the cube)
  rays: false,                  // (this page draws every pointing ray itself, with a sign saying what it points at)
  roomModel: { open: (st) => !!st.model, handIrl: (st) => !!st.handIrl },        // (the cube is in it by itself: it is a prop)
  props: Object.assign({}, C.PROPS, {
    mesh: () => makeCube(THREE, C.SIZE),
    // (the outline and the label say who simulates it; the label hangs above it, not turned with it)
    paint: (g, d) => { if (!g.userData.holder.parent) g.parent.add(g.userData.holder); setCube(g, d, colour(), owner()); },
  }),
  setup: ({ world }) => { pointers = createPointers({ THREE, parent: world }); },
  // the cube's one action: put it half a metre in front of the menu's owner
  onAction: (id, from) => {
    if (id !== 'cubeHere') return;
    app.propBody().ask('place', { id: 'cube', at: app.inFront(0.5) });
    app.say(from === app.S.me || from === null ? 'The cube is in front of you' : `Player ${from + 1} put the cube in front of you`);
  },
  // every pointing hand or controller in the world gets a ray to what it points at, with a sign; the cube's edges turn yellow (props3d.js)
  draw: () => {
    pointing = app.pointing();
    pointers.update(pointing.map((p) => { const s = app.everyone.find((q) => q.id === p.id), slot = s && s.slot !== undefined ? s.slot : app.S.me;
      return { from: p.from, at: p.at, label: p.hit ? p.hit.label || p.hit.what : '', colour: slot === null ? 0xf2c14e : PLAYER_COLOURS[slot % PLAYER_COLOURS.length] }; }));
  },
  status: () => { const d = app.props.drawn(0); return `cube: ${app.propBody().mine ? 'simulated here' : (owner() || { text: 'nobody' }).text}${d.held ? ', held' : ''}`
    + `${pointing.length ? `   pointing at: ${pointing.map((p) => (p.hit ? p.hit.label || p.hit.what : 'nothing')).join(', ')}` : ''}`; },
});
window.__cube = Object.assign(app, { cube: app.props, body: app.propBody(), pointing: () => pointing });
