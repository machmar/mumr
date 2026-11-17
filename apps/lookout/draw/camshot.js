// What the phone camera sees (DESIGN.md 17): the simulator's OWN L.Scene.prototype.snapshot (sim/scene.js, unchanged): a 320 x 240 render from the camera's real lens position, with the window's
// smudge and the low-light grain, and the boxes of what the app found, as a JPEG and a list. It needs the pieces of an L.Scene it uses (renderer, scene, pcam, house, world, project): this
// module hands it those, with the camera a child of the feeder's group so that it stays at the lens wherever the feeder stands. Once a second, ONE page makes it for everybody (Rule 1): the
// PC view if one is open, else the lowest player; it goes into the Document as the owned thing `camimg` and every phone screen shows that picture.
export function createCamShot({ THREE, L, feeder, scene, renderer, sim, house, emit, life = () => {} }) {
  const G = L.DATA.geometry, lens = L.houseToWorld(G.BAY.window_x, G.camera.lens_yz[0], G.camera.lens_yz[1]), ui = G.bay_frame.u_in;
  const pcam = new THREE.PerspectiveCamera(62, 4 / 3, 0.01, 30); feeder.add(pcam);
  pcam.position.set(lens[0], lens[1] - 0.004, lens[2]);
  const eye = pcam.position.clone(), dir = new THREE.Vector3(0, ui[2], -ui[1]).normalize();
  pcam.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(eye, eye.clone().add(dir), new THREE.Vector3(0, 1, 0)));
  const v = new THREE.Vector3();
  // the parts of L.Scene that snapshot() reads; project() gets house-frame points (the slots' places) and the camera is in the room, so they go through the feeder's matrix
  const fake = { renderer, scene, pcam, house, xray: false, get world() { return sim.world; },
    project(p, cam, rect) { v.set(p[0], p[1], p[2]); feeder.localToWorld(v); v.project(cam); return { x: rect.x + (v.x + 1) / 2 * rect.w, y: rect.y + (1 - v.y) / 2 * rect.h, in: v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1 }; } };
  let busy = false, last = -1e9, sent = 0;
  // doc.camimg: the newest picture; rank: 0 for the PC view, 1 + the slot for a player (a lower rank takes over the moment a higher one is late); xray: Show > X-ray; perfMs: this page's clock
  function maybe(doc, serverMs, perfMs, rank, xray) {
    const ci = doc.camimg, age = ci ? serverMs - ci.at : 1e9;
    if (busy || !sim.world || !sim.world.app.online || perfMs - last < 900 || age < 1000 + 700 * rank + (rank ? 1500 : 0)) return false;
    busy = true; last = perfMs;
    try {
      const xr = renderer.xr.enabled; renderer.xr.enabled = false;              // (a render into a target, also while a headset is presenting)
      fake.xray = !!xray; feeder.updateMatrixWorld(true);
      let img; try { img = L.Scene.prototype.snapshot.call(fake); } finally { renderer.xr.enabled = xr; }
      emit({ k: 'camimg', img: { url: img.url, boxes: img.boxes, t: img.t, q: img.q }, at: serverMs }); sent++;
    } catch (e) { life(`lookout: the camera picture failed: ${e.message}`); }
    busy = false;
    return true;
  }
  return { maybe, cam: pcam, get sent() { return sent; } };
}
