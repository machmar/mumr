// The least view the webcam page needs (engine/client/webcam/mixed.js `window.view`): the world's feed, a scene with the floor grid and the real cameras, and
// `calibrate: true`, which starts the camera and opens the calibration mode. No game: this app is only for calibrating webcams (node tools/run.js webcam).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createCameraMarks } from '/mumr/xr/cammark3d.js';

const M = window.MUMR;
const canvas = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x20242c);
const camera = new THREE.PerspectiveCamera(55, 1, 0.02, 60); camera.position.set(-1.5, 2.5, 3);
const controls = new OrbitControls(camera, canvas); controls.target.set(0.5, 0, 0); controls.update();
scene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 1.6));
const world = new THREE.Group(); scene.add(world);
const grid = new THREE.GridHelper(8, 40, 0x55607a, 0x353b4a); world.add(grid);
const camMarks = createCameraMarks({ THREE, group: world });
const info = await fetch('/info').then((r) => r.json()).catch(() => ({ build: 0 }));
const feed = M.worldfeed.WorldFeed.connect(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`, { build: info.build, name: 'webcam calibration' });

function resize() { const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();
function frame() {
  camMarks.update(Object.values(feed.session.doc.cameras || {}));
  controls.update();
  renderer.render(scene, camera);
}
renderer.setAnimationLoop(frame);
window.view = { feed, scene, camera, renderer, orbit: controls, setDelay: () => {},          // (nothing here is drawn from a stream: no delay to keep)
  camMarks, world, frame, calibrate: true,
  parts: { grid: { objects: () => [grid], static: true }, cameras: { objects: () => [camMarks.group], static: true } } };
