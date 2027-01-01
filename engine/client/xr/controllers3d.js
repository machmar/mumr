// CONTROLLERS DRAWN (issue #2, 2026-12-14): a controller is not cut out of the picture like a hand; the exact model of the controller that is
// held (its WebXR input profile: three.js's XRControllerModelFactory, the models from the WebXR input profiles' CDN) is drawn where the real one
// is, with its trigger, squeeze, stick and buttons moving, on every page (Rule 1):
//   this headset's own: from the XR grip spaces (three.js moves them);
//   another player's (or this page's pretend one on the desktop, ?ctrl=1): from the presence stream (hands.js controller: the grip as `palm`, the
//   turn `q`, the buttons `pad`), its profile from the document (hands.js PROFILE_KIND: doc.ctrlp[slot]).
// An ES module; THREE handed in, the page's import map must have three/addons/.
//
//   const ctl = createControllers({ THREE, renderer, scene, world })
//   ctl.update(list, unseen)   every frame: [{ key, slot, source, profile }] the controllers drawn from presence (floor plan of `world`); unseen: this
//                      headset's input sources that nobody can see (input.js): not drawn
import { XRControllerModelFactory } from 'three/addons/webxr/XRControllerModelFactory.js';

const BUTTONS = 7;            // xr-standard: trigger, squeeze, touchpad, thumbstick, A/X, B/Y, thumbrest

export function createControllers({ THREE, renderer, scene, world }) {
  const factory = new XRControllerModelFactory();
  // One model per connection, in a holder of its own that is taken out with it, never used again. (Used again while its files load, as when a browser
  // goes generic -> Touch -> the right one, the factory's model keeps all three on top of each other, and until the right file is here the factory takes the Touch file for
  // it, for every player's controllers on this page. Told 'disconnected' while they load, it throws.)
  function attach(parent, source) {
    const holder = new THREE.Group(); holder.add(factory.createControllerModel(holder)); parent.add(holder);
    holder.dispatchEvent({ type: 'connected', data: source });
    return holder;
  }
  // this headset's own: the grips three.js moves (a hand-tracking source gets no model: the factory skips it)
  const own = [0, 1].map((i) => {
    const grip = renderer.xr.getControllerGrip(i), o = { grip, src: null }; let holder = null;
    const off = () => { if (holder) holder.removeFromParent(); holder = null; };
    grip.addEventListener('connected', (e) => { off(); holder = attach(grip, e.data); o.src = e.data; });
    grip.addEventListener('disconnected', off);
    scene.add(grip);
    return o;
  });
  const remote = new Map();      // key -> { holder (Object3D in world), source (a pretend XRInputSource), profile }
  const P = (s, name) => (s.points || []).find((q) => q.name === name);
  function make(key, profile, side) {
    const source = { handedness: side, targetRayMode: 'tracked-pointer', profiles: (profile ? profile.split(',') : []).concat('generic-trigger-squeeze-thumbstick', 'generic-trigger'), hand: null,
      gamepad: { mapping: 'xr-standard', buttons: Array.from({ length: BUTTONS }, () => ({ value: 0, pressed: false, touched: false })), axes: [0, 0, 0, 0] } };
    const r = { holder: attach(world, source), source, profile };
    remote.set(key, r);
    return r;
  }
  function drop(key) { const r = remote.get(key); if (!r) return; r.holder.removeFromParent(); remote.delete(key); }
  function update(list, unseen = new Set()) {
    for (const o of own) if (unseen.has(o.src)) o.grip.visible = false;      // (three.js shows it again in the next frame)
    const seen = new Set();
    for (const c of list || []) {
      const s = c.source, grip = s && P(s, 'palm');
      if (!s || !s.q || !grip) continue;
      const side = /left/.test(s.id) ? 'left' : /right/.test(s.id) ? 'right' : 'none';
      let r = remote.get(c.key);
      if (r && r.profile !== c.profile) { drop(c.key); r = null; }          // (another controller in that hand: its own model)
      if (!r) r = make(c.key, c.profile, side);
      seen.add(c.key);
      r.holder.position.set(grip.x, grip.z, -grip.y);
      r.holder.quaternion.set(s.q[0], s.q[2], -s.q[1], s.q[3]);            // (floor plan (x, y, z) is THREE (x, z, -y))
      const pad = s.pad || { t: 0, s: 0, x: 0, y: 0, b: 0 }, B = r.source.gamepad.buttons, bit = (m) => !!(pad.b & m), H = window.MUMR.hands.PAD;
      const set = (i, v, on, touch) => { B[i].value = v; B[i].pressed = on; B[i].touched = touch || on; };
      set(0, pad.t, pad.t > 0.5, bit(H.trigTouch)); set(1, pad.s, pad.s > 0.5, false); set(3, bit(H.stick) ? 1 : 0, bit(H.stick), false);
      set(4, bit(H.a) ? 1 : 0, bit(H.a), false); set(5, bit(H.b) ? 1 : 0, bit(H.b), false); set(6, 0, false, bit(H.rest));
      r.source.gamepad.axes[2] = pad.x; r.source.gamepad.axes[3] = pad.y;
    }
    for (const key of [...remote.keys()]) if (!seen.has(key)) drop(key);
  }
  return { update, get count() { return remote.size; } };
}
