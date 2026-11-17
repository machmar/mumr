// What the phone camera sees: a 640 x 480 render of the scene from the camera's real lens (Project4 simulator/view/scene.js: the lens in the bay's window, looking along the
// window's normal, 62 degrees), once a second, as a JPEG under 40 KB. ONE page makes it for everybody (Rule 1): the PC view if one is open, else the lowest player; it goes into the
// Document as the owned thing `camimg` and every phone screen shows that picture. The camera is a child of the feeder's group, so it stays at the lens wherever the feeder stands.
export function createCamShot({ THREE, L, feeder, scene, renderer, emit, life = () => {} }) {
  const G = L.DATA.geometry, lens = L.houseToWorld(G.BAY.window_x, G.camera.lens_yz[0], G.camera.lens_yz[1]), ui = G.bay_frame.u_in;
  const cam = new THREE.PerspectiveCamera(62, 4 / 3, 0.01, 30); feeder.add(cam);
  cam.position.set(lens[0], lens[1] - 0.004, lens[2]);
  const eye = cam.position.clone(), dir = new THREE.Vector3(0, ui[2], -ui[1]).normalize();
  cam.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(eye, eye.clone().add(dir), new THREE.Vector3(0, 1, 0)));
  const W = 640, H = 480, rt = new THREE.WebGLRenderTarget(W, H), buf = new Uint8Array(W * H * 4);
  const flat = Object.assign(document.createElement('canvas'), { width: W, height: H }), fg = flat.getContext('2d'), out = Object.assign(document.createElement('canvas'), { width: W, height: H }), og = out.getContext('2d');
  const id = fg.createImageData(W, H);
  let busy = false, last = -1e9, sent = 0;
  function render() {
    const xr = renderer.xr.enabled; renderer.xr.enabled = false;           // (a render into a target, also while a headset is presenting)
    const was = renderer.getRenderTarget(); renderer.setRenderTarget(rt); renderer.render(scene, cam); renderer.readRenderTargetPixels(rt, 0, 0, W, H, buf); renderer.setRenderTarget(was); renderer.xr.enabled = xr;
    id.data.set(buf); fg.putImageData(id, 0, 0);
    og.save(); og.translate(0, H); og.scale(1, -1); og.drawImage(flat, 0, 0); og.restore();                  // (the pixels come bottom row first)
  }
  const encode = (q) => new Promise((ok) => out.toBlob((b) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(b); }, 'image/jpeg', q));
  // doc.camimg: the newest picture; rank: 0 for the PC view, 1 + the slot for a player (a lower rank takes over the moment a higher one is late); perfMs: this page's clock
  async function maybe(doc, serverMs, perfMs, rank) {
    const ci = doc.camimg, age = ci ? serverMs - ci.at : 1e9;
    if (busy || perfMs - last < 900 || age < 1000 + 700 * rank + (rank ? 1500 : 0)) return false;
    busy = true; last = perfMs;
    try {
      render();
      let q = 0.65, jpg = await encode(q);
      while (jpg.length > 52000 && q > 0.3) { q -= 0.15; jpg = await encode(q); }              // (40 KB of picture is 53 KB as base64)
      emit({ k: 'camimg', jpg, at: serverMs }); sent++;
    } catch (e) { life(`lookout: the camera picture failed: ${e.message}`); }
    busy = false;
    return true;
  }
  return { maybe, cam, get sent() { return sent; } };
}
