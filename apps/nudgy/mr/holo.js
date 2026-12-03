// The network viewer as a thing in the room: its nodes hang on soft springs, a hand moving through pushes nodes and
// wires aside and they swing back, a pinched node comes with the hand and stays where it is let go.
// No THREE and no DOM. All positions are in the headset's frame (x right, y up, z towards you at the start), metres.
//
// `anchor` is where the whole thing floats: { x, y, z, yaw }. A node's `home` is in the anchor's own frame (x to the
// right of whoever faces it, y up, z towards them), so carrying the anchor carries everything, pinned nodes included.
(function (N) {
  const DEF = {
    k: 70, c: 6.5,             // node spring (1/s^2) and damping (1/s): a swing back in about a second, one overshoot
    wk: 160, wc: 13,           // the slack point of a wire: tighter, so wires follow their ends
    rNode: 0.026, rIO: 0.034,  // m, radius of a unit and of an input or output node
    rHand: 0.016,              // m, how thick each tracked hand joint counts
    rWire: 0.006,              // m, half the thickness a wire's slack point has for the hand
    grab: 0.06,                // m: a pinch this near a node takes it
    handle: 0.08,              // m: a pinch this near the bar under it carries all of it
    preGrab: 0.07,             // m: thumb and index closer than this are about to pinch: their tips do not push
    drop: -0.40,               // m: the bar and the reset node hang this far under the middle
    side: 0.26,                // m: the reset node is this far to the right of the bar
  };

  // Where the nodes sit, in the anchor's frame: the inputs in a column on the left, the units on a ring in the
  // middle that is turned a little so it reads as a ring from the front, the output on the right. A metre across.
  const SIZE = { R: 0.26, half: 0.50, pitch: 0.17 };
  function layout(I, H) {
    const out = [], R = SIZE.R, turn = 0.85;
    for (let j = 0; j < I; j++) out.push([-SIZE.half, (I - 1) / 2 * SIZE.pitch - j * SIZE.pitch, 0]);
    for (let i = 0; i < H; i++) {
      const a = i / H * 2 * Math.PI, y = R * Math.cos(a), z = R * Math.sin(a);
      out.push([z * Math.sin(turn), y, z * Math.cos(turn)]);
    }
    out.push([SIZE.half, 0, 0]);
    return out;
  }

  // the way a hand points on the floor (rad, the anchor's yaw sense): wrist to middle knuckle (joints 0 and 11), null when it points up or down
  function heading(h) {
    const P = h && h.pts;
    if (!P || P.length !== 25 || !P[0] || !P[11]) return null;
    const dx = P[11][0] - P[0][0], dz = P[11][2] - P[0][2];
    return Math.hypot(dx, dz) >= 0.03 ? Math.atan2(-dz, dx) : null;
  }
  const wrapPi = (a) => Math.atan2(Math.sin(a), Math.cos(a));

  class Holo {
    // graph: from netgraph.build() (ok). cfg: overrides for DEF.
    constructor(graph, cfg = {}) {
      this.cfg = Object.assign({}, DEF, cfg);
      this.I = graph.I; this.H = graph.H;
      this.anchor = { x: 0, y: 1.2, z: -0.6, yaw: 0 };
      const homes = layout(graph.I, graph.H);
      this.nodes = homes.map((h, i) => ({ kind: i < graph.I ? 'in' : i < graph.I + graph.H ? 'unit' : 'out', i, home: h.slice(), first: h.slice(), p: [0, 0, 0], v: [0, 0, 0], pinned: false, held: null,
        r: i < graph.I || i >= graph.I + graph.H ? this.cfg.rIO : this.cfg.rNode }));
      this.wires = graph.wires.map((w) => ({ kind: w.kind, a: w.from, b: w.to, w: w.w, mag: w.mag, m: [0, 0, 0], v: [0, 0, 0] }));
      this.drag = null; this._pinch = new Map(); this.resets = 0;
      this.settle();
    }
    // a point of the anchor's frame, in the room
    toWorld(l) { const a = this.anchor, c = Math.cos(a.yaw), s = Math.sin(a.yaw); return [a.x + l[0] * c + l[2] * s, a.y + l[1], a.z - l[0] * s + l[2] * c]; }
    toLocal(p) { const a = this.anchor, c = Math.cos(a.yaw), s = Math.sin(a.yaw), x = p[0] - a.x, z = p[2] - a.z; return [x * c - z * s, p[1] - a.y, x * s + z * c]; }
    get handleAt() { return this.toWorld([0, this.cfg.drop, 0]); }
    get resetAt() { return this.toWorld([this.cfg.side, this.cfg.drop, 0]); }
    // Put it somewhere, facing along yaw (its front looks towards +z turned by yaw), everything at rest in its place.
    place(pos, yaw) { this.anchor = { x: pos[0], y: pos[1], z: pos[2], yaw }; this.settle(); }
    settle() {
      for (const n of this.nodes) { n.p = this.toWorld(n.home); n.v = [0, 0, 0]; n.held = null; }
      for (const w of this.wires) { const a = this.nodes[w.a].p, b = this.nodes[w.b].p; w.m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]; w.v = [0, 0, 0]; }
      this.drag = null;
    }
    // every node back to where the layout has it
    reset() { for (const n of this.nodes) { n.home = n.first.slice(); n.pinned = false; n.held = null; } this.resets++; }

    // One frame. hands: [{ id, pts: [[x, y, z], ...] (tracked joints), tips: [thumb tip index, index tip index] into
    // pts (or null), gap: metres between thumb and index tip, pinch: bool, at: [x, y, z] the pinch point }].
    // Returns what happened: { grabbed, released, reset, carrying } (for sounds).
    step(dt, hands) {
      const C = this.cfg, ev = { grabbed: false, released: false, reset: false, carrying: !!this.drag };
      dt = Math.max(0, Math.min(dt, 1 / 30));
      hands = hands || [];
      // ---- pinches: take a node, the bar, or the reset node; let go
      for (const h of hands) {
        const was = this._pinch.get(h.id) || false;
        if (h.pinch && !was) {
          let best = null, bd = C.grab;
          for (const n of this.nodes) { if (n.held) continue; const d = Math.hypot(n.p[0] - h.at[0], n.p[1] - h.at[1], n.p[2] - h.at[2]); if (d < bd) { bd = d; best = n; } }
          const dist = (q) => Math.hypot(q[0] - h.at[0], q[1] - h.at[1], q[2] - h.at[2]);
          if (best) { best.held = h.id; ev.grabbed = true; }
          else if (dist(this.resetAt) < C.handle * 0.7) { this.reset(); ev.reset = true; }
          else if (!this.drag && dist(this.handleAt) < C.handle) { this.drag = { id: h.id, off: [this.anchor.x - h.at[0], this.anchor.y - h.at[1], this.anchor.z - h.at[2]], yaw0: this.anchor.yaw, hy0: heading(h), turn: 0 }; ev.grabbed = true; }
        }
        if (!h.pinch && was) {
          for (const n of this.nodes) if (n.held === h.id) { n.held = null; n.home = this.toLocal(n.p); n.pinned = true; n.v = [0, 0, 0]; ev.released = true; }
          if (this.drag && this.drag.id === h.id) { this.drag = null; ev.released = true; }
        }
        this._pinch.set(h.id, h.pinch);
      }
      for (const id of [...this._pinch.keys()]) if (!hands.some((h) => h.id === id)) {       // a hand that tracking lost lets go
        this._pinch.delete(id);
        for (const n of this.nodes) if (n.held === id) { n.held = null; n.home = this.toLocal(n.p); n.pinned = true; }
        if (this.drag && this.drag.id === id) this.drag = null;
      }
      // ---- carrying all of it by the bar: everything moves as one, and turns about the hand as the hand turns (Marek, 2026-12-03)
      if (this.drag) {
        const D = this.drag, h = hands.find((q) => q.id === D.id), hy = heading(h);
        if (hy !== null) { if (D.hy0 === null) D.hy0 = hy - D.turn; D.turn = wrapPi(hy - D.hy0); }
        const c = Math.cos(D.turn), s = Math.sin(D.turn), o = D.off;
        const old = Object.assign({}, this.anchor), step = wrapPi(D.yaw0 + D.turn - old.yaw), cs = Math.cos(step), sn = Math.sin(step);
        this.anchor = { x: h.at[0] + o[0] * c + o[2] * s, y: h.at[1] + o[1], z: h.at[2] - o[0] * s + o[2] * c, yaw: D.yaw0 + D.turn };
        const now = this.anchor, move = (p) => { this.anchor = old; const l = this.toLocal(p); this.anchor = now; const q = this.toWorld(l); p[0] = q[0]; p[1] = q[1]; p[2] = q[2]; };
        const turnV = (v) => { const x = v[0], z = v[2]; v[0] = x * cs + z * sn; v[2] = -x * sn + z * cs; };
        for (const n of this.nodes) if (!n.held) { move(n.p); turnV(n.v); }
        for (const w of this.wires) { move(w.m); turnV(w.v); }
      }
      // ---- what of the hands can push: every tracked joint, except the two fingertips of a hand that is closing
      // for a pinch (or a node would squirt away from between them before they meet)
      const push = [];
      for (const h of hands) {
        const skip = h.tips && h.gap < C.preGrab ? h.tips : null;
        h.pts.forEach((q, i) => { if (!(skip && skip.includes(i))) push.push(q); });
      }
      const shove = (p, v, r) => {
        for (const q of push) {
          const dx = p[0] - q[0], dy = p[1] - q[1], dz = p[2] - q[2], d = Math.hypot(dx, dy, dz), R = r + C.rHand;
          if (d >= R || d < 1e-6) continue;
          const nx = dx / d, ny = dy / d, nz = dz / d, vn = v[0] * nx + v[1] * ny + v[2] * nz;
          p[0] = q[0] + nx * R; p[1] = q[1] + ny * R; p[2] = q[2] + nz * R;
          if (vn < 0) { v[0] -= vn * nx; v[1] -= vn * ny; v[2] -= vn * nz; }
        }
      };
      const spring = (p, v, t, k, c, h) => { for (let a = 0; a < 3; a++) { v[a] += (-k * (p[a] - t[a]) - c * v[a]) * h; p[a] += v[a] * h; } };
      const sub = dt > 0 ? Math.max(1, Math.ceil(dt / 0.008)) : 0, hstep = sub ? dt / sub : 0;
      for (let s = 0; s < sub; s++) {
        for (const n of this.nodes) {
          if (n.held) {
            const h = hands.find((q) => q.id === n.held);
            if (h) { for (let a = 0; a < 3; a++) { n.v[a] = (h.at[a] - n.p[a]) / hstep; n.p[a] = h.at[a]; } }
            continue;
          }
          spring(n.p, n.v, this.toWorld(n.home), C.k, C.c, hstep);
          shove(n.p, n.v, n.r);
        }
        for (const w of this.wires) {
          const a = this.nodes[w.a].p, b = this.nodes[w.b].p;
          spring(w.m, w.v, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], C.wk, C.wc, hstep);
          shove(w.m, w.v, C.rWire);
        }
      }
      ev.carrying = !!this.drag;
      return ev;
    }
    // how many nodes are out of their place right now (more than a centimetre), how many are held, how many pinned
    get counts() {
      let out = 0, held = 0, pinned = 0;
      for (const n of this.nodes) { const t = this.toWorld(n.home); if (Math.hypot(n.p[0] - t[0], n.p[1] - t[1], n.p[2] - t[2]) > 0.01) out++; if (n.held) held++; if (n.pinned) pinned++; }
      return { out, held, pinned, resets: this.resets };
    }
    // the node a point touches (within its radius plus `r`), or -1
    touched(q, r = 0.012) {
      let best = -1, bd = Infinity;
      this.nodes.forEach((n, i) => { const d = Math.hypot(n.p[0] - q[0], n.p[1] - q[1], n.p[2] - q[2]) - n.r - r; if (d < 0 && d < bd) { bd = d; best = i; } });
      return best;
    }
  }

  N.mr = N.mr || {};
  N.mr.holo = { DEF, SIZE, layout, heading, Holo };
})(typeof module !== 'undefined' ? (module.exports = require('../core/ns.js')) : (globalThis.NUDGY = globalThis.NUDGY || {}));
