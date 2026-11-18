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
  // L.Scene.prototype.photo makes its own camera in house-frame numbers: it goes into the feeder's group and aims at house-frame points (Object3D.lookAt takes world ones)
  let pc = null;
  Object.defineProperty(fake, 'photoCam', { get: () => pc, set: (c) => { pc = c; feeder.add(c); const la = c.lookAt.bind(c); c.lookAt = (t) => la(feeder.localToWorld(t.clone())); } });
  let busy = false, last = -1e9, sent = 0, lastAt = -1;
  // doc.camimg: the newest picture; rank: 0 for the PC view, 1 + the slot for a player (also the key it sends its picture under, so that a reloaded page takes its old key back); xray: Show > X-ray; perfMs: this page's clock
  function maybe(doc, serverMs, perfMs, rank, xray) {
    const ci = doc.camimg, age = ci && ci.at <= serverMs ? serverMs - ci.at : 1e9, mine = !!ci && ci.at === lastAt;
    // the page whose picture is the newest sends the next one a second later; when it is late (gone, or a hidden tab that gets one timer a minute) the others step in, the PC view
    // first, then the players by slot (2.5 s + 0.7 s a rank)
    if (busy || !sim.world || !sim.world.app.online || perfMs - last < 900 || age < (mine ? 1000 : 2500 + 700 * rank)) return false;
    busy = true; last = perfMs;
    try {
      const xr = renderer.xr.enabled; renderer.xr.enabled = false;              // (a render into a target, also while a headset is presenting)
      fake.xray = !!xray; feeder.updateMatrixWorld(true);
      let img; try { img = L.Scene.prototype.snapshot.call(fake); } finally { renderer.xr.enabled = xr; }
      emit({ k: 'camimg', src: `r${rank}`, img: { url: img.url, boxes: img.boxes, t: img.t, q: img.q }, at: serverMs }); sent++; lastAt = serverMs;
    } catch (e) { life(`lookout: the camera picture failed: ${e.message}`); }
    busy = false;
    return true;
  }
  // Gallery photos, as the simulator's view/main.js photos() does them: the feeder phone's software asks (frame.photoReq), the page that makes the camera picture renders the close-up with the
  // simulator's own L.Scene.prototype.photo and posts it to api/photo (the simulator's serve.py code keeps it: start.py). A request is dropped when it is 20 s old or the bird has left the slot.
  const shot = new Set();
  function photos(doc, xray) {
    const w = sim.world, ci = doc.camimg;
    if (!w || !w.cur || !ci || ci.at !== lastAt) return 0;                          // (only the page whose camera picture is the Document's)
    let n = 0;
    for (const r of w.cur.photoReq || []) {
      if (shot.has(r.id)) continue; shot.add(r.id);
      if (w.t - r.t > 20) continue;
      const b = w.nature.slots[r.slot]; if (!b || (r.bid !== undefined && b.id !== r.bid)) continue;
      let jpeg; try { fake.xray = !!xray; feeder.updateMatrixWorld(true); jpeg = L.Scene.prototype.photo.call(fake, b.pos); } catch (e) { life(`lookout: a photo failed: ${e.message}`); continue; }
      fetch('api/photo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: r.id, sp: r.sp, t: r.t, slot: r.slot, conf: r.conf, scenario: sim.scenario, local: null, img: jpeg }) }).catch(() => {});
      n++;
    }
    return n;
  }
  return { maybe, photos, cam: pcam, get sent() { return sent; } };
}
