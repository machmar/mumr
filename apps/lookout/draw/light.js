// The scene's own light: a reflection environment (three's RoomEnvironment through PMREM, intensity 0.35, DESIGN.md 3.6), a hemisphere light and a sun, with
// three r170's physical intensities (the old r128 values times pi: DESIGN.md 14.6). The same for the headset page and the PC view. Phase 6 makes the sun, the
// colour and the dim follow the sim's sky (look.js sky(), shade()); until then it is a still winter morning.
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export function createLight({ THREE, scene, renderer, lights = null }) {
  if (lights) { lights.hemi.visible = false; lights.sun.visible = false; }       // (the engine's own two lights: the Lookout lights itself)
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;   // (as the look-dev page that made the renders)
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.35; pm.dispose();
  const hemi = new THREE.HemisphereLight(0xf4f1ea, 0x6a6258, Math.PI * 0.55);
  const sun = new THREE.DirectionalLight(0xf4f1ea, Math.PI * 1.1); sun.position.set(2.5, 6, 3); sun.target.position.set(0, 1, 0);
  scene.add(hemi, sun, sun.target);
  return { hemi, sun };
}
