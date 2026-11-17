// The Lookout on createApp: the feeder house on its pole, the host's birds and the readout rail, drawn from shared things only (Document and the flock packet).
// There is no simulation here: the PC host runs the core (host.js) and this page draws what it sends (draw/world3d.js, which the PC view uses too).
//   node tools/run.js lookout --http          two tabs: /?name=A&frame=0,0,0 and /?name=B&frame=1,0.5,40      (a PC view: /view.html)
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createApp } from '/mumr/xr/app.js';
import { loadFonts } from './fonts.js';
import { createLookout } from './draw/world3d.js';

const K = window.LK, L = window.Lookout;
const stream = new K.Stream(100);                           // the flock, drawn 100 ms in the past: two states of the host's around then
let scene3d = null, common = null, app = null;
const camW = new THREE.Vector3(), camA = [0, 0, 0];
const hostHere = () => !!app && (app.S.hostHere || app.S.isHost);
await loadFonts();                                           // (nothing is drawn on a canvas before the fonts are in)

const perf = { at: 0, frames: 0, worst: 0, ms: 0, last: performance.now() };
let aimed = false;
app = await createApp({
  THREE, OrbitControls, anchorKey: 'mumr.lookout.anchor',
  session: { game: K.GAME, player: K.PLAYER, actions: K.ACTIONS, press: K.press, kinds: K.KINDS },
  menu: false,                                               // no menu of each player's own: the world console comes in phase 3
  handMask: true,
  bodies: () => [{ token: K.TOKEN, type: 'flock', policy: 'host', slowEvery: 0, adapter: K.pageAdapter(stream) }],
  setup: ({ world, scene, renderer, lights, life }) => {
    common = new THREE.Group(); world.add(common);           // the common frame: moved by this page's line-up every frame
    scene3d = createLookout({ THREE, L, LK: K, parent: common, scene, renderer, lights, life: life || ((m) => console.log(m)) });
    scene.userData.lookout = scene3d;
  },
  draw: (a, now) => {
    const t0 = performance.now(), sp = a.space;
    // the desktop rehearsal's camera starts in front of the feeder (the feeder faces +x, the common frame's x axis: THREE +x), at standing height
    if (!aimed && a.controls) { aimed = true; if (!new URLSearchParams(location.search).has('cam')) { a.camera.position.set(1.7, 1.65, 1.2); a.controls.target.set(0, 1.4, 0); a.controls.update(); } }
    if (sp.ok) { common.position.set(sp.frame.x, sp.fz, -sp.frame.y); common.rotation.set(0, sp.frame.yaw, 0); } else { common.position.set(0, 0, 0); common.rotation.set(0, 0, 0); }
    common.updateMatrixWorld(true);
    a.camera.getWorldPosition(camW); common.worldToLocal(camW);
    camA[0] = camW.x; camA[1] = camW.y; camA[2] = camW.z;
    scene3d.update(a.S.doc, stream.empty ? null : stream.at(now), now / 1000, camA);
    perf.frames++; perf.worst = Math.max(perf.worst, now - perf.last); perf.ms += performance.now() - t0; perf.last = now;
    if (now - perf.at >= 5000) {
      const i = a.renderer.info, b = scene3d.birds.info();
      a.life(`lookout perf: ${(perf.frames * 1000 / (now - perf.at)).toFixed(0)} fps, worst frame ${perf.worst.toFixed(0)} ms, scene ${(perf.ms / Math.max(1, perf.frames)).toFixed(2)} ms, ${i.render.calls} draw calls (birds ${b.draws}), ${i.render.triangles} triangles, ${i.memory.textures} textures, ${i.programs ? i.programs.length : 0} programs, flock ${stream.count} states, ${b.birds} birds, rail redraws ${scene3d.rail.redraws}`);
      perf.at = now; perf.frames = 0; perf.worst = 0; perf.ms = 0;
    }
  },
  status: () => (hostHere() ? `flock ${stream.count} states` : 'NO HOST: the birds are not here'),
});
window.__lookout = Object.assign(app, { stream, scene3d, common });
