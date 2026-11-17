// A finger on the big phone's glass, plain (no THREE, no DOM): when it is a tap, a long press or a drag, and a scroll that goes on by itself after a drag (DESIGN.md 7).
//   The finger: p = { u, v (metres on the screen plane, from its top left), d (metres in front of the glass, + towards the person) } or null.
//   It touches the glass when |d| <= 6 mm. A tap lasts under 350 ms and moves under 8 mm; a press that stays put for 600 ms is a long press (once); more movement is a drag.
(function (K) {
  const TOUCH_MM = 6, TAP_MS = 350, TAP_MM = 8, LONG_MS = 600;
  class Touch {
    constructor() { this.s = null; this.ev = { type: null, u: 0, v: 0, du: 0, dv: 0, vu: 0, vv: 0 }; this.hist = []; }
    get down() { return !!this.s; }
    // -> the one event of this call (the same object every time: read it at once) or null: down, drag (du, dv since the last), long, tap, up (vu, vv: the speed on release, m/s)
    update(now, p) {
      const e = this.ev, touching = !!p && Math.abs(p.d) <= TOUCH_MM / 1000;
      e.type = null; e.du = e.dv = e.vu = e.vv = 0;
      if (touching && !this.s) { this.s = { t: now, u: p.u, v: p.v, lu: p.u, lv: p.v, moved: false, long: false }; this.hist.length = 0; this.hist.push(now, p.u, p.v); e.type = 'down'; e.u = p.u; e.v = p.v; return e; }
      const s = this.s;
      if (!s) return null;
      if (touching) {
        e.u = p.u; e.v = p.v;
        if (!s.moved && Math.hypot(p.u - s.u, p.v - s.v) * 1000 > TAP_MM) s.moved = true;
        this.hist.push(now, p.u, p.v); if (this.hist.length > 30) this.hist.splice(0, 3);
        if (s.moved) { e.type = 'drag'; e.du = p.u - s.lu; e.dv = p.v - s.lv; s.lu = p.u; s.lv = p.v; return e; }
        if (!s.long && now - s.t >= LONG_MS) { s.long = true; e.type = 'long'; return e; }
        return null;
      }
      // the finger left the glass (or went away)
      this.s = null; e.u = s.lu; e.v = s.lv;
      if (!s.moved && !s.long && now - s.t < TAP_MS) { e.type = 'tap'; e.u = s.u; e.v = s.v; return e; }
      const h = this.hist; let k = h.length - 3;                                  // the speed over the last ~100 ms
      while (k > 0 && now - h[k] < 100) k -= 3;
      const dt = (h[h.length - 3] - h[k]) / 1000;
      if (dt > 0.01) { e.vu = (h[h.length - 2] - h[k + 1]) / dt; e.vv = (h[h.length - 1] - h[k + 2]) / dt; }
      e.type = 'up';
      return e;
    }
  }
  // the Live list and the other tabs scroll in layout px: a drag moves it one to one, a release goes on with the speed it had and slows by 0.92 a frame (at 60 Hz)
  class Scroller {
    constructor() { this.pos = 0; this.vel = 0; this.max = 0; this.held = false; }
    drag(dy) { this.held = true; this.vel = 0; this.pos = Math.max(0, Math.min(this.max, this.pos - dy)); }
    release(vel) { this.held = false; this.vel = -vel; }
    step(dt) {
      if (this.held) return false;
      if (Math.abs(this.vel) < 5) { this.vel = 0; return false; }
      this.pos += this.vel * dt; this.vel *= Math.pow(0.92, dt * 60);
      if (this.pos < 0 || this.pos > this.max) { this.pos = Math.max(0, Math.min(this.max, this.pos)); this.vel = 0; }
      return true;
    }
    set(pos, max) { this.max = Math.max(0, max); this.pos = Math.max(0, Math.min(this.max, pos)); }
  }
  // the box a point is in (layout units; boxes in the order they were drawn: the last one drawn is on top), or null
  const hit = (boxes, x, y) => { for (let i = boxes.length - 1; i >= 0; i--) { const b = boxes[i]; if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b; } return null; };
  Object.assign(K, { Touch, Scroller, hitBox: hit, TOUCH_MM, TAP_MS, TAP_MM, LONG_MS });
})(typeof module !== 'undefined' ? module.exports : (globalThis.LK = globalThis.LK || {}));
