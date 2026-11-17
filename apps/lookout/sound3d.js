// The simulator's own sound (sim/audio.js L.Sound, unchanged) played in the room: every call is a voice at the bird's place in the room, through a WebAudio HRTF panner, and the listener is
// the page's camera (the head, in a headset). audio.js makes a StereoPanner and a gain by distance for each voice; the one seam it has is ctx.createStereoPanner, which is answered here
// with an HRTF PannerNode at the voice's place, and the camera it is given sits on the bird so that its own pan and distance gain come out neutral (the PannerNode does both).
// As the simulator's view/main.js: only at 1x and 10x, and only calls from the last 1.5 s; ambience (wind, rain) follows the frame's weather.
export function createSound(L, THREE) {
  const sound = new L.Sound(), at = { x: 0, y: 0, z: 0 }, cam = { position: at, rotation: { y: 0 } }, played = new WeakSet(), p = new THREE.Vector3(), q = new THREE.Quaternion(), fwd = new THREE.Vector3(), up = new THREE.Vector3();
  let patched = false;
  function patch() {
    if (patched || !sound.ctx) return; patched = true;
    const ctx = sound.ctx;
    ctx.createStereoPanner = () => {
      const n = ctx.createPanner(); n.panningModel = 'HRTF'; n.distanceModel = 'inverse'; n.refDistance = 0.5; n.rolloffFactor = 1.2; n.maxDistance = 30;
      n.positionX.value = at.x; n.positionY.value = at.y; n.positionZ.value = at.z;
      n.pan = { value: 0 };                                                       // (audio.js sets it; the PannerNode ignores it)
      return n;
    };
  }
  return {
    sound,
    get on() { return sound.on; },
    stop() { sound.stop(); },
    start() { const ok = sound.on || sound.start(); patch(); return ok; },
    // the listener: the camera (world): its place and the way it faces
    listen(camera) {
      if (!sound.on) return;
      const l = sound.ctx.listener; camera.getWorldPosition(p); camera.getWorldQuaternion(q); fwd.set(0, 0, -1).applyQuaternion(q); up.set(0, 1, 0).applyQuaternion(q);
      if (l.positionX) { l.positionX.value = p.x; l.positionY.value = p.y; l.positionZ.value = p.z; l.forwardX.value = fwd.x; l.forwardY.value = fwd.y; l.forwardZ.value = fwd.z; l.upX.value = up.x; l.upY.value = up.y; l.upZ.value = up.z; }
    },
    // calls: the frames' new calls (house frame positions); group: the feeder's group (its matrix is the house -> room transform); sim: sim.js
    frame(sim, group, rsW, nowT) {
      if (!sound.on) return;
      sound.ambience(rsW);
      const fast = sim.speed > 10 || !!sim.ff;
      for (const c of sim.calls) {
        if (played.has(c)) continue; played.add(c);
        if (fast || nowT - c.t >= 1.5) continue;
        p.set(c.pos[0], c.pos[1], c.pos[2]); group.localToWorld(p); at.x = p.x; at.y = p.y; at.z = p.z;
        sound.play(c, cam);
      }
    },
  };
}
