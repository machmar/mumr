// The template app: what an app gives MUMR (settings, props, a menu) on createApp, which does the rest: the scene, the headset, hands and
// controllers, the wrist menu, lining up, the other players, sharing and drawing the props, the desktop rehearsal.
//   node tools/run.js tumblekeep --http          two tabs: /?name=A&frame=0,0,0 and /?name=B&frame=1,0.5,40   (&ctrl=1: the mouse is a controller)
// What to add next, and with what: docs/GUIDE.md.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createApp } from '/mumr/xr/app.js';

const A = window.APP;

const app = await createApp({
  THREE, OrbitControls, anchorKey: 'mumr.tumblekeep.anchor',
  session: A.session,
  menu: A.menu,
  props: A.PROPS,
  onAction: (id, from) => { if (id === 'hello') app.say(from === app.S.me || from === null ? 'Hello' : `Player ${from + 1} says hello`); },
  status: () => `count ${app.S.game('count')}`,
});
window.__app = app;
