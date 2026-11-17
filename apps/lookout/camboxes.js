// The boxes the app draws on the phone camera's picture: where each bird the app saw (its newest frame's detections) is in the picture, as simulator/view/scene.js snapshot() works them out.
// Plain (host side): the camera is the real lens (core data), 62 degrees vertically, 4:3, looking along the window's normal; a box is { x, y (0..1 of the picture), s (its size / the picture's height), sp, conf }.
(function (K) {
  const FOV = 62 * Math.PI / 180, ASPECT = 4 / 3;
  const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  // the camera of the core's data L.DATA.geometry (house frame, y up)
  function camera(L) {
    const G = L.DATA.geometry, ui = G.bay_frame.u_in, lens = L.houseToWorld(G.BAY.window_x, G.camera.lens_yz[0], G.camera.lens_yz[1]);
    const eye = [lens[0], lens[1] - 0.004, lens[2]], f = norm([0, ui[2], -ui[1]]), r = norm(cross(f, [0, 1, 0])), u = cross(r, f);
    return { eye, f, r, u };
  }
  // a point -> { x, y, in, dist } in the picture
  function project(cam, p) {
    const rel = [p[0] - cam.eye[0], p[1] - cam.eye[1], p[2] - cam.eye[2]], z = dot(rel, cam.f), th = Math.tan(FOV / 2);
    if (z <= 0.01) return { x: 0, y: 0, in: false, dist: Math.hypot(...rel) };
    const nx = dot(rel, cam.r) / (z * th * ASPECT), ny = dot(rel, cam.u) / (z * th);
    return { x: (nx + 1) / 2, y: (1 - ny) / 2, in: Math.abs(nx) < 1.1 && Math.abs(ny) < 1.1, dist: Math.hypot(...rel) };
  }
  // the boxes of the app's newest frame (world: a core World; max age 2 sim seconds, as the app's own overlay)
  function boxes(L, world, cam) {
    const fr = world.app.lastFrame, out = [];
    if (!fr || world.t - fr.t >= 2) return out;
    const nat = world.nature;
    for (const d of fr.det) {
      let p;
      if (d.slot === 'tray') { const s = nat.squirrel; if (!s) continue; p = s.pos; } else { const b = nat.slots[d.slot]; if (!b) continue; p = b.pos; }
      const c = project(cam, [p[0], p[1] + 0.035, p[2]]), sz = (d.slot === 'tray' && d.sp === 'squirrel' ? 0.16 : 0.07) / c.dist * 0.9;
      out.push({ x: Math.round(c.x * 1000) / 1000, y: Math.round(c.y * 1000) / 1000, s: Math.round(sz * 1000) / 1000, sp: d.sp, conf: Math.round(d.conf * 100) / 100 });
    }
    return out;
  }
  Object.assign(K, { camera, project, boxes });
})(typeof module !== 'undefined' ? module.exports : (globalThis.LK = globalThis.LK || {}));
