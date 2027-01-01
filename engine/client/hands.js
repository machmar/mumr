// HANDS: what a tracked hand (25 WebXR joints) or a controller is to the engine. No THREE and no DOM: the XR part (xr/input.js) reads
// the joints from the frame and hands them in here as numbers.
//
// A SOURCE is what the simulation and the other players get: { id, points: [{ name, x, y, z }], joints: [[x, y, z] x 25] }, on the
// floor plan (align.js Space: x = XR X, y = -XR Z, z = height above this headset's floor). The points are the five fingertips and
// the palm (halfway along the middle metacarpal).
//
// The PINCH: the headset's own pinch (a select event) or the thumb and index tips within 22 mm, let go at 35 mm (Nudgy, 2026-10-11:
// 15 mm never fired, the tip joints sit about 7 mm inside the finger pads; a recording showed tips 1 mm apart when touching).
(function (M) {
  const J = { wrist: 0, thumb: [1, 2, 3, 4], index: [5, 6, 7, 8, 9], middle: [10, 11, 12, 13, 14], ring: [15, 16, 17, 18, 19], pinky: [20, 21, 22, 23, 24] };
  const TIP = { thumb: 4, index: 9, middle: 14, ring: 19, pinky: 24 };
  const PALM = [10, 11];
  const PINCH_ON = 0.022, PINCH_OFF = 0.035;

  // jp: 75 numbers, the joints in XR space ([X, Y, Z] each); space: an align.Space (only floorY is needed for the floor plan)
  function source(id, jp, space) {
    const fy = space ? space.floorY : 0, at = (i) => [jp[i * 3], -jp[i * 3 + 2], jp[i * 3 + 1] - fy];
    const joints = [];
    for (let i = 0; i < 25; i++) joints.push(at(i));
    const points = Object.entries(TIP).map(([name, i]) => { const p = joints[i]; return { name, x: p[0], y: p[1], z: p[2] }; });
    const a = joints[PALM[0]], b = joints[PALM[1]];
    points.push({ name: 'palm', x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, z: (a[2] + b[2]) / 2 });
    return { id, points, joints };
  }
  // A CONTROLLER (issue #2, 2026-12-14) is a source with the same id as the hand it is held in ('left', 'right'), so an app needs nothing of
  // its own for it: its tip (6 cm ahead of the grip) is its `index` (and `ctrl`) point, the grip its `palm`; the trigger is its pinch, the
  // squeeze its fist (grab.js), the index finger off the trigger is pointing, along the controller. On the floor plan:
  //   { id, ctrl: true, points: [index, palm, ctrl], q (its turn, floor plan axes: forward is +y), pinch, grip, pad, profile }
  //   pad: { t (trigger 0..1), s (squeeze 0..1), x, y (thumbstick -1..1), b (bits: PAD) } for the model's moving parts and the gestures
  const PAD = { a: 1, b: 2, stick: 4, rest: 8, trigTouch: 16 };
  // tipXR, gripXR: [X, Y, Z]; qXR: the grip's orientation [x, y, z, w] in XR space
  function controller(id, tipXR, space, extra = {}, gripXR = null, qXR = null) {
    const fy = space ? space.floorY : 0, P = (p) => ({ x: p[0], y: -p[2], z: p[1] - fy }), tip = P(tipXR), grip = P(gripXR || tipXR);
    const s = Object.assign({ id, ctrl: true, points: [Object.assign({ name: 'index' }, tip), Object.assign({ name: 'palm' }, grip), Object.assign({ name: 'ctrl' }, tip)] }, extra);
    if (qXR) s.q = [qXR[0], -qXR[2], qXR[1], qXR[3]];           // (the same turn written in the floor plan's axes (x, -z, y))
    return s;
  }
  // a gamepad (xr-standard mapping) -> pad
  function padOf(gp) {
    if (!gp) return null;
    const B = (i) => gp.buttons[i] || null, v = (i) => (B(i) ? +B(i).value || (B(i).pressed ? 1 : 0) : 0), on = (i) => !!(B(i) && B(i).pressed), touch = (i) => !!(B(i) && (B(i).touched || B(i).pressed));
    const ax = gp.axes || [];
    return { t: v(0), s: v(1), x: +ax[2] || 0, y: +ax[3] || 0, b: (on(4) ? PAD.a : 0) | (on(5) ? PAD.b : 0) | (on(3) ? PAD.stick : 0) | (touch(6) ? PAD.rest : 0) | (touch(0) ? PAD.trigTouch : 0) };
  }
  // the document's kind for which controller each player holds (its WebXR input profiles, best first, with commas: a page
  // takes the first it has a model for, as the holder's own page does), so that every page draws the exact model
  const PROFILE_KIND = {
    keep: (e) => ({ key: `ctrlp:${e.slot}`, scope: 'slot' }),
    apply(S, e) { if (!Number.isInteger(e.slot)) return; S.doc.ctrlp = S.doc.ctrlp || {}; S.doc.ctrlp[e.slot] = { left: typeof e.left === 'string' ? e.left : null, right: typeof e.right === 'string' ? e.right : null }; },
  };
  const tipsDist = (jp) => Math.hypot(jp[TIP.thumb * 3] - jp[TIP.index * 3], jp[TIP.thumb * 3 + 1] - jp[TIP.index * 3 + 1], jp[TIP.thumb * 3 + 2] - jp[TIP.index * 3 + 2]);

  // the pinch of each hand, with hysteresis: update(id, jp, select) -> bool
  class Pinch {
    constructor(on = PINCH_ON, off = PINCH_OFF) { this.on = on; this.off = off; this.state = new Map(); }
    update(id, jp, select) {
      const was = this.state.get(id) || false, d = jp ? tipsDist(jp) : Infinity;
      const now = !!select || (was ? d < this.off : d < this.on);
      this.state.set(id, now);
      return now;
    }
    clear() { this.state.clear(); }
  }

  // WHICH HANDS ARE THERE (2027-01-01: "a fully extended hand shoots out of the person"). A browser goes on giving a place for a controller that is put down
  // or out of the cameras' view (Chromium: the last or a guessed one, with emulatedPosition), and for a tracked hand it never says that it guesses. A hand
  // nobody can see is not drawn and touches nothing, on any page, so it is left out here, where it comes in (xr/input.js), before anything uses it.
  const GUESS = 2000;           // ms: a controller out of view this long is still where it is guessed (what it holds does not drop); longer: it is not there
  const REACH = 1.2;            // m: a wrist or a grip further from the eyes than this is on nobody's arm (a tall person's hanging arm: 1.1)
  class Seen {
    constructor(life = () => {}) { this.life = life; this.at = new Map(); this.out = new Map(); }
    // p: the wrist or the grip [x, y, z], head: [x, y, heading, height, pitch] (floor plan); guessed: the browser's word; free: it may be anywhere
    // (while lining up a friend stands a controller on the cross)
    ok(id, now, p, head, guessed, free = false) {
      if (!guessed) this.at.set(id, now);
      const far = Math.hypot(p[0] - head[0], p[1] - head[1], p[2] - head[3]);
      const why = free ? null : !(now - this.at.get(id) <= GUESS) ? 'only guessed' : !(far <= REACH) ? `${far.toFixed(1)} m from the head` : null;
      if (why && !this.out.has(id)) this.life(`xr: ${id} left out: ${why}`);
      if (why) this.out.set(id, why); else if (this.out.delete(id)) this.life(`xr: ${id} is there again`);
      return !why;
    }
  }

  // The index fingertips as the line-up wants them: [{ id, x, y, z, pinch }] on the floor plan (a controller's tip has ctrl: true: it is a point in
  // the air, which pulls the knobs but takes no spot; stands() is how a controller does that)
  function tips(sources, pinches) {
    const out = [];
    for (const s of sources || []) {
      const p = (s.points || []).find((q) => q.name === 'index' || q.name === 'ctrl');
      if (p) out.push(Object.assign({ id: s.id, x: p.x, y: p.y, z: p.z, pinch: !!(pinches && pinches[s.id]) }, s.ctrl ? { ctrl: true } : {}));
    }
    return out;
  }
  // The controllers as the line-up wants them, to be stood on a spot and leaned round (pivot.js): [{ id, p (the grip), q, pinch }] on the floor plan
  function stands(sources) {
    const out = [];
    for (const s of sources || []) {
      const p = s.ctrl && s.q && (s.points || []).find((q) => q.name === 'palm');
      if (p) out.push({ id: s.id, p: [p.x, p.y, p.z], q: s.q, pinch: !!s.pinch });
    }
    return out;
  }
  // the nearest distance from any point or joint of the sources to a point (floor plan), and which source
  function nearest(sources, x, y, z) {
    let best = Infinity, who = null;
    for (const s of sources || []) {
      for (const p of s.points || []) { const d = Math.hypot(p.x - x, p.y - y, p.z - z); if (d < best) { best = d; who = s; } }
      for (const j of s.joints || []) { const d = Math.hypot(j[0] - x, j[1] - y, j[2] - z); if (d < best) { best = d; who = s; } }
    }
    return { d: best, source: who };
  }

  // FEET (Marek, 2026-10-23: only the feet, as in Nudgy; off unless the app turns them on). No sensor of the headset sees them: WebXR
  // body tracking gives a whole skeleton whose legs are a guess from how the head and the hands move. Each foot becomes a SHOE of two
  // points, the toe and the heel, from the ankle and the ball of the foot (Nudgy's offsets, EST): a source { id: 'left-foot', foot: true,
  // noHold: true, points: [toe, heel] }. A foot never holds anything; whether it pushes things is the app's choice.
  const SHOE = { ahead: 0.03, back: 0.02, up: 0.02, heelDown: 0.05, len: 0.16, r: 0.045 };
  // ankle, ball: [x, y, z] on the floor plan -> the source
  function shoe(side, ankle, ball) {
    const dx = ball[0] - ankle[0], dy = ball[1] - ankle[1], l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l;
    return { id: `${side}-foot`, foot: true, noHold: true, points: [
      { name: 'toe', x: ball[0] + ux * SHOE.ahead, y: ball[1] + uy * SHOE.ahead, z: ball[2] + SHOE.up },
      { name: 'heel', x: ankle[0] - ux * SHOE.back, y: ankle[1] - uy * SHOE.back, z: ankle[2] - SHOE.heelDown }] };
  }

  M.hands = { J, TIP, PALM, Seen, GUESS, REACH, PINCH_ON, PINCH_OFF, source, controller, padOf, PAD, PROFILE_KIND, Pinch, tips, stands, nearest, tipsDist, shoe, SHOE };
})(typeof module !== 'undefined' ? (module.exports = require('./ns.js')) : (globalThis.MUMR = globalThis.MUMR || {}));
