// The world console (DESIGN.md 5): the lectern top from look/props3d.js consoleBody, its glass face drawn by look/console-face.js drawConsole from the Document,
// the 3D knob, the jump lever and the faults cover, a soft contact shadow under it. ONE module for the headset page and the PC view. Where it floats, which way it faces and
// what its knob, lever and cover are doing are all Document things (console, ctl, clock), so every page draws the same console; the host turns it to the people.
// The face is redrawn at most twice a second (and at once when a fingertip arrives or leaves a button): a canvas upload is expensive.
import * as P3 from '../look/props3d.js';
import { drawConsole, KNOB, LEVER } from '../look/console-face.js';
import { mergeStatic } from './merge.js';

const H = 1.0, PITCH = Math.PI / 3;           // the face centre's height, and how far the face leans back from upright (the top is tilted 30 degrees from flat)
const REDRAW_MS = 1000;                        // the face is redrawn at most once a second (and at once when a fingertip arrives or leaves a button): a canvas upload is expensive
const DISABLED = new Set(['f:frost', 'f:heat', 'f:batt']);   // faults the simulator has no op for

export function createConsole({ THREE, L, LK, parent, mats }) {
  const canvas = Object.assign(document.createElement('canvas'), { width: 1536, height: 1024 }), g = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const rig = new THREE.Group(); rig.name = 'console'; parent.add(rig);
  const body = P3.consoleBody(THREE, mats, tex); rig.add(body);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.36, 40), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.18, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.set(0, 0.002 - H, -0.05); shadow.scale.set(1.1, 0.8, 1); rig.add(shadow);
  const U = body.userData;
  mergeStatic(THREE, U.knob); mergeStatic(THREE, body, [U.knob, U.lever, U.cover, U.face, U.glass]);      // (45 meshes -> about 10 draw calls)
  let lay = { w: 1024, h: 683, buttons: [] }, key = '', drawnAt = -1e9, touchKey = '', st = null, draws = 0;
  const pose = { x: 0, y: 0, yaw: 0 }, eased = { yaw: null, knob: null, lever: null, cover: 0 };
  const press = {};

  function redraw(now) {
    const out = drawConsole(g, st, now);
    lay = { w: out.w, h: out.h, buttons: out.buttons.map((b) => (DISABLED.has(b.id) ? Object.assign({ off: true }, b) : b)) };
    tex.needsUpdate = true; draws++;
  }
  // doc: the Document; sim: { world, speed, ff, scenario } (the page's mirror of the simulator host); touches: app.boardTouches('console') (this frame's fingertips: [{ button, top, push, held }]); perfMs: performance.now();
  // dt: seconds since the last frame
  function update(doc, sim, touches, perfMs, dt) {
    const c = doc.console;
    if (!c) { rig.visible = false; return; }
    rig.visible = true;
    pose.x = c.x; pose.y = c.y; pose.yaw = c.yaw;
    // turning: the host sends the turn in small steps; this page eases between them
    if (eased.yaw === null) eased.yaw = c.yaw;
    const dy = Math.atan2(Math.sin(c.yaw - eased.yaw), Math.cos(c.yaw - eased.yaw)); eased.yaw += dy * (1 - Math.exp(-dt * 10));
    rig.position.set(c.x, H, -c.y); rig.rotation.set(0, eased.yaw + Math.PI / 2, 0);
    // the knob, the lever and the cover: from the Document (the hand that holds one sends where it is: ctl)
    const ctl = doc.ctl || {}, k = 1 - Math.exp(-dt * 18);
    const kt = ctl.knob !== null && ctl.knob !== undefined ? ctl.knob : LK.stopAngle(sim && sim.world ? LK.speedIndex(sim.speed) : 1);
    eased.knob = eased.knob === null ? kt : eased.knob + (kt - eased.knob) * k;
    U.knob.rotation.y = -eased.knob * Math.PI / 180;
    const lt = leverU(doc);
    eased.lever = eased.lever === null ? lt : eased.lever + (lt - eased.lever) * (ctl.lever !== null && ctl.lever !== undefined ? k : 1 - Math.exp(-dt * 12));
    U.lever.userData.at(eased.lever);
    eased.cover += ((c.open ? 1 : 0) - eased.cover) * (1 - Math.exp(-dt * 14));
    U.cover.rotation.x = -eased.cover * 100 * Math.PI / 180;
    // the face: at most twice a second, and at once when a fingertip arrives or leaves a button
    let tk = '';
    for (let i = 0; i < touches.length; i++) tk += `${touches[i].button}${touches[i].held ? '!' : '.'}`;
    const touched = tk !== touchKey;
    if (!touched && perfMs - drawnAt < REDRAW_MS) return;
    for (const id of Object.keys(press)) delete press[id];
    let held = null;
    for (let i = 0; i < touches.length; i++) { const t = touches[i]; press[t.button] = t.held ? 1 : 0.35; if (t.held) held = t.button; }
    const next = LK.faceState(doc, sim, L.SPECIES_BY_ID, press, held);
    if (!next) return;
    const nk = touched ? null : JSON.stringify(next);
    if (!touched && nk === key) { drawnAt = perfMs; return; }
    st = next; key = nk === null ? '' : nk; touchKey = tk; drawnAt = perfMs;
    redraw(perfMs);
  }
  // where the lever stands (0..1 along its slot): where a hand holds it, else on the notch of the last jump, else at rest
  function leverU(doc) {
    const ctl = doc.ctl || {}, j = doc.console && doc.console.jump ? LK.JUMPS.indexOf(doc.console.jump) : -1;
    return ctl.lever !== null && ctl.lever !== undefined ? ctl.lever : j >= 0 ? j / 3 : LK.REST;
  }
  // the engine board's pose (common frame; h: the face centre above the floor) and layout (the face's buttons in its own units)
  const boardPose = () => (rig.visible ? { x: pose.x, y: pose.y, h: H, yaw: eased.yaw === null ? pose.yaw : eased.yaw, pitch: PITCH } : null);
  const boardLay = () => lay;
  // faceToLocal for a hand: the face's own frame (u, v in layout units) of a point in this group's parent frame (THREE), for grabbing the knob and the lever
  const _v = new THREE.Vector3();
  function toFace(p) { _v.set(p[0], p[1], p[2]); U.top.worldToLocal(parent.localToWorld(_v)); return _v; }
  return { rig, body, update, boardPose, boardLay, toFace, leverU, KNOB, LEVER, get draws() { return draws; }, get state() { return st; }, top: U.top, knob: U.knob, lever: U.lever, cover: U.cover };
}
