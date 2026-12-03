// Nudgy on MUMR: the headset page (placeholder until the page task; createApp does the scene, the headset, the wrist menu, lining up).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createApp } from '/mumr/xr/app.js';

const app = await createApp({ THREE, OrbitControls, anchorKey: 'mumr.nudgy.anchor', session: { game: {}, player: {}, actions: [], press: () => null }, menu: false });
window.__nudgy = app;
