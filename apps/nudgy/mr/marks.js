// Hand-drawn obstacles and rugs for the mixed-reality page. No THREE and no DOM.
//
// The page aims a ray from the hand (or controller) at the floor and calls pinch(down, [x, y, h, top]) every frame:
// (x, y) is where the ray meets the floor or a top, h the height of the hand, top the height of what it meets (0 the floor),
// `down` whether it pinches (or pulls the trigger). A box stands on the top its first corner was on: { z0 (its bottom), hz (its top) }.
// The scheme follows the headset's own "add furniture" tool:
//
//  box  : 1. aim at one corner, pinch and drag along one edge of the object, let go
//         2. aim to set the width, then pinch, raise the hand to the object's height, let go
//  rug  : aim at its edge, pinch and draw around it (any shape), let go: the outline closes itself.
//         A short pinch inside a rug that is already there gives it the type that is selected now.
//  erase: aim at a box or a rug and pinch
//
// `hint` always says what the next step is; `preview` is the shape being drawn.
//
// Shapes are kept in the frame of one persistent anchor, so they survive a session whose origin is somewhere else.
// `frame` = the anchor's pose in the current session's sim frame: { x, y, yaw }.
//
// Two players: when `onOp` is set and answers true, a finished mark is not kept here. It is reported as an operation
// ({ k: 'mark+', box } | { k: 'mark+', rug } | { k: 'mark-', id } | { k: 'mark~', id, type }, in this headset's own
// frame) and comes back through setAll(boxes, rugs) with the others' marks, each with an id. Alone, or when onOp
// answers false, the marker keeps its marks itself, as it always did.
(function (N) {
  const MIN_EDGE = 0.05, MIN_WIDTH = 0.03, MIN_H = 0.03, MAX_H = 2.0;
  const STEP = 0.03, MAX_PTS = 240, MIN_RUG = 0.10;      // a rug's outline: a point every 3 cm, at least 10 cm across
  const TAP_TIME = 0.4, TAP_MOVE = 0.05;                 // a pinch this short, this still, is a tap
  // What a rug can be. `floor` names one of the simulator's floors (the values the network was trained on); types
  // with their own numbers are estimates outside its training (est). `fringe` is only how it is drawn.
  const RUG_TYPES = {
    rug: { label: 'rug', floor: 'rug' },
    fringed: { label: 'fringed rug', floor: 'rug', fringe: true },
    carpet: { label: 'carpet', floor: 'carpet' },
    pile: { label: 'deep pile', mu: 0.90, crr: 0.16, est: true },
    foam: { label: 'foam mat', mu: 0.80, crr: 0.03, est: true },
  };
  const rugPhys = (type) => { const T = RUG_TYPES[type] || RUG_TYPES.rug, f = T.floor ? N.FLOORS[T.floor] : T; return { mu: f.mu, crr: f.crr }; };
  // What a marked box looks like, from its size alone (s: half sizes hx, hy and the height hz, in metres).
  function lookFor(s) {
    const wide = 2 * Math.max(s.hx, s.hy), h = s.hz - (s.z0 || 0);
    if (h < 0.06) return 'plank';                        // a sill, a threshold
    if (wide < 0.12 && h > 0.25) return 'leg';           // a table or chair leg
    if (h > 0.70) return 'cabinet';
    if (wide > 0.50) return 'sofa';
    return 'box';
  }
  const rot = (x, y, a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
  const HINT = {
    play: '',
    box: 'Aim at a corner of the object on the floor. Pinch (or trigger) and drag along one edge.',
    edge: 'Drag along the edge, then let go.',
    width: 'Aim to set the width. Then pinch, raise your hand to its height, and let go.',
    height: 'Raise or lower your hand for the height. Let go to finish.',
    rug: 'Aim at the edge of the rug. Pinch (or trigger) and draw around it, then let go.',
    draw: 'Draw around the rug. Let go to close the shape.',
    erase: 'Aim at a box or a rug and pinch (or trigger) to remove it.',
  };

  // A shape is a rectangle { cx, cy, hx, hy, ang, ... } or an outline { pts: [[x, y], ...], ... }.
  function toFrame(s, f) {
    if (s.pts) return Object.assign({}, s, { pts: s.pts.map(([x, y]) => rot(x - f.x, y - f.y, -f.yaw)) });
    const [cx, cy] = rot(s.cx - f.x, s.cy - f.y, -f.yaw);
    return Object.assign({}, s, { cx, cy, ang: s.ang - f.yaw });
  }
  function fromFrame(s, f) {
    if (s.pts) return Object.assign({}, s, { pts: s.pts.map(([x, y]) => { const [dx, dy] = rot(x, y, f.yaw); return [f.x + dx, f.y + dy]; }) });
    const [dx, dy] = rot(s.cx, s.cy, f.yaw);
    return Object.assign({}, s, { cx: f.x + dx, cy: f.y + dy, ang: s.ang + f.yaw });
  }
  function inOutline(pts, x, y) {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const a = pts[i], b = pts[j];
      if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
    }
    return inside;
  }
  function contains(s, x, y) {
    if (s.pts) return inOutline(s.pts, x, y);
    const [qx, qy] = rot(x - s.cx, y - s.cy, -s.ang);
    return Math.abs(qx) <= s.hx && Math.abs(qy) <= s.hy;
  }
  // The four corners of a rectangle, as an outline (rugs that were saved as rectangles become outlines).
  function outlineOf(s) {
    if (s.pts) return s.pts;
    return [[s.hx, s.hy], [-s.hx, s.hy], [-s.hx, -s.hy], [s.hx, -s.hy]].map(([x, y]) => { const [dx, dy] = rot(x, y, s.ang || 0); return [s.cx + dx, s.cy + dy]; });
  }
  // The footprint spanned by the edge A-B and the point p, as a rectangle.
  function shapeFrom(A, B, p) {
    const len = Math.hypot(B[0] - A[0], B[1] - A[1]);
    const tx = (B[0] - A[0]) / len, ty = (B[1] - A[1]) / len, nx = -ty, ny = tx;
    let w = (p[0] - A[0]) * nx + (p[1] - A[1]) * ny;
    if (Math.abs(w) < MIN_WIDTH) w = (w < 0 ? -1 : 1) * MIN_WIDTH;
    return { cx: (A[0] + B[0]) / 2 + nx * w / 2, cy: (A[1] + B[1]) / 2 + ny * w / 2, hx: len / 2, hy: Math.abs(w) / 2, ang: Math.atan2(ty, tx) };
  }

  class Marker {
    constructor() {
      this.mode = 'play';
      this.frame = { x: 0, y: 0, yaw: 0 };
      this._local = { boxes: [], rugs: [] };
      this.boxes = []; this.patches = [];      // patches: the rugs, as outlines { pts, type, mu, crr, kind }
      this.preview = null; this.hint = '';
      this.onChange = null;
      this.onOp = null;                        // (op) => true when somebody else keeps the marks (see the top)
      this.rugType = 'rug';                    // what the next rug will be
      this.noRetype = null;                    // (x, y) => true where a tap must not change a rug (under the loco)
      this.last = '';                          // what the last finished pinch did, for the diagnostics
      this._st = null; this._down = false;
    }
    setMode(mode) { this.mode = mode; this._st = null; this.preview = null; this.hint = HINT[mode] || ''; }
    setFrame(f) { this.frame = { x: f.x, y: f.y, yaw: f.yaw }; this._derive(); }
    setRugType(type) { this.rugType = RUG_TYPES[type] ? type : 'rug'; }
    _derive() {
      this.boxes = this._local.boxes.map((s) => Object.assign({ look: lookFor(s) }, fromFrame(s, this.frame)));
      // a rug keeps only its type: its grip and rolling resistance are that type's, as they stand today
      this.patches = this._local.rugs.map((s) => { const type = RUG_TYPES[s.type] ? s.type : 'rug'; return Object.assign(fromFrame(s, this.frame), { type }, rugPhys(type)); });
      if (this.onChange) this.onChange(this);
    }
    clear() { this._local = { boxes: [], rugs: [] }; this._derive(); }
    // Every finished mark, from outside: boxes and rugs in the sim frame, each with its id. A drawing in progress goes on.
    setAll(boxes, rugs) {
      this._local = { boxes: (boxes || []).map((s) => toFrame(s, this.frame)), rugs: (rugs || []).map((s) => toFrame(s, this.frame)) };
      this._derive();
    }
    _op(op) { return !!(this.onOp && this.onOp(op)); }
    _cancel() { this._st = null; this.preview = null; this.hint = HINT[this.mode] || ''; }

    // Call every frame. down: pinching / trigger held. p = [x, y, h]: the aimed floor point and the hand's height.
    // t: the time in seconds (only a tap needs it; without it every short pinch counts as quick enough).
    pinch(down, p, t) {
      const press = down && !this._down, release = !down && this._down;
      this._down = down;
      if (this.mode === 'erase') {
        if (press) {
          const bi = this.boxes.findIndex((s) => contains(s, p[0], p[1])), ri = this.patches.findIndex((s) => contains(s, p[0], p[1]));
          const was = bi >= 0 ? this.boxes[bi] : ri >= 0 ? this.patches[ri] : null;
          if (was && was.id !== undefined && this._op({ k: 'mark-', id: was.id })) { this.last = 'erased a ' + (bi >= 0 ? 'box' : 'rug'); return; }
          if (bi >= 0) this._local.boxes.splice(bi, 1); else if (ri >= 0) this._local.rugs.splice(ri, 1);
          if (bi >= 0 || ri >= 0) { this.last = 'erased a ' + (bi >= 0 ? 'box' : 'rug'); this._derive(); }
        }
        return;
      }
      if (this.mode === 'rug') return this._rug(press, release, down, p, t);
      if (this.mode === 'box') return this._box(press, release, p);
    }

    // A tap inside a rug: it becomes the selected type. (x, y) is where the pinch started.
    _retype(x, y) {
      const i = this.patches.findIndex((s) => contains(s, x, y));
      if (i < 0 || (this.noRetype && this.noRetype(x, y))) return false;
      if (this._local.rugs[i].type === this.rugType) { this.last = 'tap: already ' + this.rugType; return false; }
      if (this._local.rugs[i].id !== undefined && this._op({ k: 'mark~', id: this._local.rugs[i].id, type: this.rugType })) { this.last = 'retyped to ' + this.rugType; return true; }
      this._local.rugs[i].type = this.rugType; this.last = 'retyped to ' + this.rugType;
      this._derive();
      return true;
    }

    _rug(press, release, down, p, t) {
      if (!this._st) {
        if (press) { this._st = { path: [[p[0], p[1]]], t0: t, far: 0 }; this.hint = HINT.draw; }
        return;
      }
      this._st.far = Math.max(this._st.far, Math.hypot(p[0] - this._st.path[0][0], p[1] - this._st.path[0][1]));
      const path = this._st.path, last = path[path.length - 1];
      if (down && path.length < MAX_PTS && Math.hypot(p[0] - last[0], p[1] - last[1]) >= STEP) path.push([p[0], p[1]]);
      this.preview = { rug: true, path: path.concat([[p[0], p[1]]]) };
      if (release) {
        let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
        for (const q of path) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }
        if (path.length >= 3 && Math.hypot(x1 - x0, y1 - y0) >= MIN_RUG) {
          const rug = { pts: path.slice(), type: this.rugType, kind: 'rug' };
          this.last = 'drew a ' + this.rugType; this._cancel();
          if (!this._op({ k: 'mark+', rug })) { this._local.rugs.push(toFrame(rug, this.frame)); this._derive(); }
        } else {
          // a scribble too small to be a rug starts nothing; a tap (short and still) retypes the rug under it
          const st = this._st, quick = t === undefined || st.t0 === undefined || t - st.t0 <= TAP_TIME;
          this._cancel(); this.last = 'nothing';
          if (quick && st.far < TAP_MOVE) this._retype(path[0][0], path[0][1]);
        }
      }
    }

    _box(press, release, p) {
      const st = this._st;
      if (!st) {
        if (press) { this._st = { phase: 'edge', A: [p[0], p[1]], z0: Number.isFinite(p[3]) && p[3] > 0 ? p[3] : 0 }; this.hint = HINT.edge; }
        return;
      }
      if (st.phase === 'edge') {
        const len = Math.hypot(p[0] - st.A[0], p[1] - st.A[1]);
        this.preview = len >= MIN_EDGE ? Object.assign(shapeFrom(st.A, [p[0], p[1]], [p[0], p[1]]), { hy: 0.004, z0: st.z0, hz: st.z0 + MIN_H, phase: 'edge' }) : null;
        if (release) { if (len < MIN_EDGE) this._cancel(); else { st.phase = 'width'; st.B = [p[0], p[1]]; this.hint = HINT.width; } }
        return;
      }
      if (st.phase === 'width') {
        st.shape = shapeFrom(st.A, st.B, p);
        this.preview = Object.assign({}, st.shape, { z0: st.z0, hz: st.z0 + MIN_H, phase: 'width' });
        if (press) { st.phase = 'height'; st.h0 = p[2]; this.hint = HINT.height; }
        return;
      }
      // height: the top follows how far the hand has risen since the pinch
      const hz = st.z0 + Math.max(MIN_H, Math.min(MAX_H, MIN_H + (p[2] - st.h0)));
      this.preview = Object.assign({}, st.shape, { z0: st.z0, hz, phase: 'height' });
      if (release) {
        const box = Object.assign({}, st.shape, st.z0 > 0 ? { z0: st.z0 } : {}, { hz, k: 3000, c: 12, mu: 0.4, kind: 'mark' });
        box.look = lookFor(box);                  // decided once, here: it does not change if the rules do
        this.last = 'drew a box (' + box.look + ')'; this._cancel();
        if (!this._op({ k: 'mark+', box })) { this._local.boxes.push(toFrame(box, this.frame)); this._derive(); }
      }
    }

    serialize() { return JSON.stringify(this._local); }
    restore(str) {
      try {
        const o = JSON.parse(str);
        if (o && Array.isArray(o.boxes) && (Array.isArray(o.rugs) || Array.isArray(o.patches))) {
          // rugs saved before they could be any shape were rectangles under "patches"
          // (and before they had a type, every rug was the plain one)
          const rugs = (o.rugs || o.patches).map((s) => ({ pts: s.pts || outlineOf(s), type: RUG_TYPES[s.type] ? s.type : 'rug', kind: 'rug' }));
          this._local = { boxes: o.boxes, rugs }; this._derive(); return true;
        }
      } catch (e) { /* not ours: keep what we have */ }
      return false;
    }
  }

  N.mr = N.mr || {};
  N.mr.marks = { Marker, toFrame, fromFrame, contains, inOutline, outlineOf, shapeFrom, lookFor, rugPhys, RUG_TYPES, MIN_EDGE, HINT };
})(typeof module !== 'undefined' ? (module.exports = require('../core/ns.js')) : (globalThis.NUDGY = globalThis.NUDGY || {}));
