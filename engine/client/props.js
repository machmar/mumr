// PROPS: shared things to pick up (2026-12-14). Boxes on the engine's physics (physics.js; Jolt on the host) that every player can push with
// any part of a hand or a controller, hold with a pinch or a fist (they turn with the hand, and keep its speed when let go: a throw), carry
// on a flat hand, move in the room model, and that rest on the room's floor, tables and furniture. Everything the cube and the lab used to
// write themselves: an app now lists its props and draws them (createApp's `props` does even that). No THREE and no DOM.
//
// Rule 1: a set of props is ONE Body (one token, one packet type): the holder's simulation is the game's, every other page simulates too and
// glides to the holder's state; with `hosted: true` the PC host simulates them all the time and the pages show what it sends, 50 ms behind.
// Everything is in the COMMON frame (positions above the common floor): hands come in through `toCommon`, the room is the server's.
//
//   const spec = { name: 'cube', type: 16, items: [{ id: 'cube', size: 0.12, at: [0.5, 0, 0.06], colour: 0xe8a33d }],
//                  hosted: false, cfg: { ... DEF }, physics: { ... World options }, jolt: { ... JoltWorld options } };
//   items may be a function (args) -> list: the starting layout ({}), and what a 'reset' request with args lays out (the lab's piles).
//   An item: { id, size: m | [x, y, z], at: [x, y, z] (its middle), q, colour, label, density, restitution, friction, sleep }
//
//   const P = new M.props.Props(spec, Engine)       Engine: a physics world class (M.physics.JoltWorld on the host), or the built-in one
//   P.step(dt, t, hands)                             every frame, hands in the common frame (presence.hands(), turned: createApp does it)
//   P.show(nowMs)                                    instead of step() on a page while the host simulates them (P.smooth = true)
//   P.drawn(i) -> { x, y, z, q, held, other }        where to draw item i (common frame)
//   P.adapter(indices)                               the Body adapter (createApp and host.js make the Body); `toCommon` turns this page's hands
//   requests (body.ask): 'place' { i | id, at: [x, y] or [x, y, z] }, 'steer' { i, at | null }, 'reset' { ...args for items() }
//   P.events: what happened in the last step: [{ kind: 'grab' | 'drop' | 'throw', i, id, by }]
(function (M) {
  const Q = () => M.physics.quat;
  const DEF = { gravity: 9.81, touch: 0.012, palm: 0.025, grab: 0.03, grabFist: 0.08, spring: 20, holdSpeed: 5, breakAway: 0.3, closeNear: 0.05,
    reach: 0.06, busy: 0.02, flat: true, lite: false, kick: false, footTouch: 0.045, far: 8, snap: 0.25, smooth: 12, quiet: 0.3 };
  const N = 14, SHOW_DELAY = 50, REST_EVERY = 250, PER_PACKET = 64, HAND_MAX = 4, SANE = 1e5;
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const pt = (s, name) => (s.points || []).find((p) => p.name === name);
  const heading = (q) => { const r = Q().rotate(q, [1, 0, 0]); return Math.atan2(r[1], r[0]); };
  const sizeOf = (it) => (Array.isArray(it.size) ? it.size.slice(0, 3) : [it.size || 0.1, it.size || 0.1, it.size || 0.1]);
  // a hand's own speed (presence.js gives the other players' hands one): the mean of its thumb and index tips (or its tip), or null
  const handSpeed = (s) => { const v = ((s && s.points) || []).filter((p) => (p.name === 'thumb' || p.name === 'index') && p.v).map((p) => p.v); return v.length ? [0, 1, 2].map((i) => v.reduce((a, q) => a + q[i], 0) / v.length) : null; };

  // the packet of a set: [n, then for each prop in it: its index and 14 numbers (x y z, q, v, w, flags: 1 held)] (float32)
  function register({ type, name }) {
    if (M.wire.spec(name)) return M.wire.spec(name);
    return M.wire.register({ type, name, token: name,
      pack: (s) => { const b = new Uint8Array(s.length * 4), d = new DataView(b.buffer); s.forEach((v, i) => d.setFloat32(i * 4, +v || 0, true)); return b; },
      unpack: (d) => {
        if (d.byteLength < 4 || d.byteLength % 4) return null;
        const n = d.getFloat32(0, true), len = d.byteLength / 4;
        if (!Number.isInteger(n) || n < 1 || n > SANE || (len - 1) % (N + 1) || (len - 1) / (N + 1) > n) return null;
        const s = []; for (let i = 0; i < len; i++) s.push(d.getFloat32(i * 4, true));
        for (let o = 1; o < len; o += N + 1) if (!Number.isInteger(s[o]) || s[o] < 0 || s[o] >= n) return null;
        return s.every(Number.isFinite) ? s : null;
      },
      // (a watcher between two samples: the props both have moved, the turn the short way; the rest as the nearer sample has them)
      blend: (a, b, f) => {
        const out = (f < 0.5 ? a : b).slice(), at = new Map();
        for (let o = 1; o < b.length; o += N + 1) at.set(b[o], o);
        for (let o = 1; o < a.length; o += N + 1) {
          const ob = at.get(a[o]), oo = out === a ? o : ob;
          if (ob === undefined || oo === undefined) continue;
          for (let k = 1; k <= N; k++) out[oo + k] = a[o + k] + (b[ob + k] - a[o + k]) * f;
          const q = Q().slerp(a.slice(o + 4, o + 8), b.slice(ob + 4, ob + 8), f);
          for (let k = 0; k < 4; k++) out[oo + 4 + k] = q[k];
          out[oo + N] = (f < 0.5 ? a[o + N] : b[ob + N]);
        }
        return out;
      } });
  }
  // a set's packet as a list of states for whoever draws it (a PC view): [{ i, x, y, z, q, yaw, held }]
  function unpack(s) {
    const out = [];
    for (let o = 1; o + N < s.length; o += N + 1) out.push({ i: s[o], x: s[o + 1], y: s[o + 2], z: s[o + 3], q: s.slice(o + 4, o + 8), yaw: heading(s.slice(o + 4, o + 8)), held: s[o + N] > 0.5 });
    return out;
  }

  class Props {
    constructor(spec, Engine) {
      this.spec = spec; this.name = spec.name;
      this.cfg = Object.assign({}, DEF, spec.cfg || {});
      register({ type: spec.type, name: spec.name });
      this.pw = Engine ? new Engine(Object.assign({ gravity: this.cfg.gravity }, spec.jolt || {})) : new M.physics.World(Object.assign({ gravity: this.cfg.gravity }, spec.physics || {}));
      this.grips = new M.grab.Grips();
      this.prev = new Map();               // source id -> [x, y, z, t]: a holding hand's speed
      this.free = new Map();               // source id -> time (s) until which that hand pushes nothing: it has just let go
      this.room = null;                    // room.js { planes } in the common frame, or null: the floor only
      this.smooth = false;                 // a page that only shows what the host simulates: show() instead of step()
      this.clk = { cur: null, prev: null, at: 0 };
      this.events = [];
      this.list = [];
      this.layout({});
    }
    get length() { return this.list.length; }
    // spec.follow(session) -> args: the layout follows a shared setting (the lab's number of cubes): laid out again whenever args change
    follow(args) { const k = JSON.stringify(args); if (k !== this._followed) { const first = this._followed === undefined; this._followed = k; if (!first || JSON.stringify(this._laid) !== k) this.layout(args); } }
    item(i) { return this.list[i] ? this.list[i].item : null; }
    index(id) { return this.list.findIndex((p) => p.item.id === id); }
    // lay the props out again: the spec's items (or items(args))
    layout(args = {}) {
      const items = typeof this.spec.items === 'function' ? this.spec.items(args) : this.spec.items;
      this._laid = args;
      for (const b of this.pw.bodies.slice()) this.pw.remove(b);
      this.pw._warm = null;
      this.list = (items || []).map((it, i) => {
        const size = sizeOf(it), at = it.at || [0.5 + i * 0.2, 0, size[2] / 2];
        const body = M.physics.makeBox(Object.assign({ size, p: at, q: it.q || [0, 0, 0, 1] }, it.density ? { density: it.density } : {}, it.restitution !== undefined ? { restitution: it.restitution } : {},
          it.friction ? { friction: it.friction } : {}, it.sleep ? { sleep: it.sleep } : {}));
        this.pw.add(body);
        return { item: Object.assign({ id: `p${i}` }, it, { size }), body, start: at.slice(), held: null, steer: null, steerAt: 0, other: false, off: [0, 0, 0], qShow: null, qFade: 0, buf: [], sentAt: 0, onHand: null };
      });
      this.prev.clear(); this.free.clear();
    }
    // how far a point (common frame) is from prop i's surface (0 inside)
    dist(i, x, y, z) {
      const p = this.list[i], b = p.body, h = p.item.size, l = Q().rotate(Q().conj(b.q), [x - b.p[0], y - b.p[1], z - b.p[2]]);
      return Math.hypot(Math.max(0, Math.abs(l[0]) - h[0] / 2), Math.max(0, Math.abs(l[1]) - h[1] / 2), Math.max(0, Math.abs(l[2]) - h[2] / 2));
    }
    nearest(i, sources) {
      let best = Infinity;
      for (const s of sources || []) {
        if (s.foot && !this.cfg.kick) continue;
        for (const p of s.points || []) best = Math.min(best, this.dist(i, p.x, p.y, p.z));
        for (const j of s.joints || []) best = Math.min(best, this.dist(i, j[0], j[1], j[2]));
      }
      return best;
    }
    _vel(key, p, t) {
      const q = this.prev.get(key), v = q && t > q[3] ? [(p[0] - q[0]) / (t - q[3]), (p[1] - q[1]) / (t - q[3]), (p[2] - q[2]) / (t - q[3])] : [0, 0, 0];
      this.prev.set(key, [p[0], p[1], p[2], t]);
      const s = Math.hypot(...v);
      return s > HAND_MAX ? v.map((c) => (c * HAND_MAX) / s) : v;
    }
    // a hand closing on a prop (about to grip it: the thumb and index coming together, the fingers curling, a squeeze going in) pushes nothing
    _closing(s) {
      const C = this.cfg;
      if (this.grips.of(s.id).gesture === 'point') return false;
      if (!this.list.some((_, i) => this.nearest(i, [s]) <= C.closeNear)) return false;
      const th = pt(s, 'thumb'), ix = pt(s, 'index');
      return (th && ix && Math.hypot(th.x - ix.x, th.y - ix.y, th.z - ix.z) < 0.05) || M.grab.closing(s) > 0.6;
    }
    // one step of dt seconds at time t (s) with every hand there is (common frame)
    step(dt, t, sources) {
      const t0 = Date.now();
      this._step(dt, t, sources);
      this.ms = Date.now() - t0; this.lagged = !!this.pw.lagged;             // (how long the last step took, and whether the physics ran out of time)
    }
    _step(dt, t, sources) {
      const C = this.cfg, L = this.list, pw = this.pw, grips = this.grips.update(sources), noHold = new Set((sources || []).filter((s) => s.noHold).map((s) => s.id));
      const src = (id) => (sources || []).find((s) => s.id === id);
      this.events = [];
      if (pw.room !== this.room) pw.setRoom(this.room);
      pw.gravity = C.gravity;
      // let go: the grip ended (or the hand was lost): it keeps the hand's speed and spin
      for (const [i, p] of L.entries()) if (p.held && !grips.some((g) => g.id === p.held.by && g.kind === p.held.kind)) this._drop(i, t, 'throw');
      // take hold: a pinch starting within grab of a prop, a fist within grabFist; the nearest; one prop a hand
      for (const g of grips) {
        if (!g.start || !g.at || !g.kind || noHold.has(g.id) || L.some((p) => p.held && p.held.by === g.id)) continue;
        const lim = g.kind === 'fist' ? C.grabFist : C.grab;
        let best = -1, bd = Infinity;
        L.forEach((p, i) => { const d = this.dist(i, g.at[0], g.at[1], g.at[2]); if (!p.held && d <= lim && d < bd) { best = i; bd = d; } });
        if (best < 0) continue;
        const p = L[best], hq = M.physics.handQuat(src(g.id)), off = sub(p.body.p, g.at);
        p.held = { by: g.id, kind: g.kind, off, hold: hq ? { loff: Q().rotate(Q().conj(hq), off), qoff: Q().mul(Q().conj(hq), p.body.q) } : null, fix: p.body.q.slice() };
        pw.wake(p.body);
        this.events.push({ kind: 'grab', i: best, id: p.item.id, by: g.id });
      }
      // what is held (or steered from a room model) follows its target as a motor; the rest is let go
      const holding = new Set();
      for (const [i, p] of L.entries()) {
        if (p.steerAt && Date.now() - p.steerAt > 500) { p.steer = null; p.steerAt = 0; }        // (a steer from another page whose drop was lost)
        if (!p.held && !p.steer) { if (p.body.held) pw.release(p.body); continue; }
        let target;
        if (p.held) {
          const g = grips.find((q) => q.id === p.held.by), H = p.held, hs = src(g.id), hq = H.hold ? M.physics.handQuat(hs) : null, o = hq ? Q().rotate(hq, H.hold.loff) : H.off;
          target = { p: [g.at[0] + o[0], g.at[1] + o[1], g.at[2] + o[2]], q: hq ? Q().mul(hq, H.hold.qoff) : H.fix, v: handSpeed(hs) || this._vel(`${g.id}:hold`, g.at, t) };
          holding.add(H.by);
        } else target = { p: p.steer.slice(), q: p.body.q.slice() };
        if (pw.hold(p.body, target, { spring: C.spring, speed: C.holdSpeed, breakAway: p.held ? C.breakAway : Infinity }) === 'released' && p.held) this._drop(i, t, 'drop');
        p.onHand = null;
      }
      // the hands: every point and joint a small sphere that pushes; a flat hand a plate things lie on; not a hand that holds, has just let go,
      // or is closing on a prop
      const hands = [];
      for (const s of sources || []) {
        if (s.foot && !C.kick) continue;
        const g = grips.find((q) => q.id === s.id), quiet = holding.has(s.id) || (this.free.get(s.id) || 0) > t || this._closing(s);
        const flat = C.flat && !quiet && !!g && !!g.palm && !g.kind && (g.gesture === 'flat' || L.some((p) => p.onHand === s.id));
        hands.push({ id: s.id, spheres: quiet || flat ? [] : C.lite ? M.physics.handLite(s, C.touch, C.palm) : M.physics.handSpheres(s, s.foot ? C.footTouch : C.touch), plate: flat ? M.physics.plate(g) : null });
      }
      pw.setHands(hands, t);
      pw.step(dt);
      // which flat hand each lies on (the hand keeps it up while it tilts a little further than it takes it)
      for (const p of L) {
        p.onHand = null;
        if (p.held) continue;
        const b = p.body, h = p.item.size[2] / 2;
        for (const pl of (pw.kin && pw.kin.plates) || []) {
          const rel = sub(b.p, pl.centre), ln = rel[0] * pl.normal[0] + rel[1] * pl.normal[1] + rel[2] * pl.normal[2];
          if (ln > h * 0.8 && ln < h * 1.6 && Math.abs(rel[0] * pl.axes[0][0] + rel[1] * pl.axes[0][1] + rel[2] * pl.axes[0][2]) < pl.half[0] + 0.03 && Math.abs(rel[0] * pl.axes[1][0] + rel[1] * pl.axes[1][1] + rel[2] * pl.axes[1][2]) < pl.half[1] + 0.03) p.onHand = pl.id;
        }
      }
      const k = Math.exp(-C.smooth * dt);
      for (const [i, p] of L.entries()) {
        p.off = p.off.map((v) => v * k);
        if (p.qFade > 0.01) { p.qFade *= k; p.qShow = Q().slerp(p.body.q, p.qShow, p.qFade); } else p.qFade = 0;
        if (Math.hypot(p.body.p[0], p.body.p[1]) > C.far) this.place(i, p.start);            // (gone too far: back where it started)
      }
    }
    _drop(i, t, kind) { const p = this.list[i]; this.free.set(p.held.by, t + this.cfg.quiet); this.events.push({ kind, i, id: p.item.id, by: p.held.by }); p.held = null; }
    // put prop i at [x, y] (on the floor) or [x, y, z] (its middle at least there, out of any wall or furniture: it falls onto what is under it)
    place(i, at, q) {
      const p = this.list[i];
      if (!p) return false;
      const b = p.body, h = p.item.size, r = Math.max(h[0], h[1]) * 0.65;
      b.p = [at[0], at[1], Math.max(h[2] / 2, at.length > 2 ? at[2] : h[2] / 2)]; b.q = (q || [0, 0, 0, 1]).slice(); b.v = [0, 0, 0]; b.w = [0, 0, 0]; b.held = null;
      if (at.length > 2 && this.room) { const w = M.room.pushOut(this.room, b.p[0], b.p[1], b.p[2] - h[2] / 2 + 0.005, b.p[2] + h[2] / 2 - 0.005, r); if (w) { b.p[0] = w.x; b.p[1] = w.y; } }
      this.pw.wake(b);
      p.held = null; p.onHand = null; p.off = [0, 0, 0]; p.qFade = 0; p.buf = [];
      return true;
    }
    steer(i, at) { const p = this.list[i]; if (!p) return; p.steer = at ? at.slice() : null; p.steerAt = 0; if (at) this.pw.wake(p.body); }
    isMoving(p) { return !!p.held || !!p.steer || !!p.other || !!p.onHand || !p.body.asleep; }
    moving() { return this.list.some((p) => this.isMoving(p)); }
    movingCount() { return this.list.filter((p) => this.isMoving(p)).length; }
    drawn(i) {
      const p = this.list[i], b = p.body, q = p.qFade > 0 ? p.qShow : b.q;
      return { x: b.p[0] + p.off[0], y: b.p[1] + p.off[1], z: b.p[2] + p.off[2], q: q.slice(), yaw: heading(q), held: !!p.held || !!p.steer || p.other, other: p.other };
    }
    // ---- a page that only shows what the host simulates: each prop's states with the time they were taken (the host's clock in ours), drawn
    // SHOW_DELAY ms ago between the two around then; past the newest, on along its speed for at most 100 ms
    hostTime(clock, nowMs) {
      const c = this.clk, d = nowMs - clock;
      if (nowMs - c.at > 2000) { c.prev = c.cur; c.cur = null; c.at = nowMs; }
      if (c.cur === null || d < c.cur) c.cur = d;
      return clock + Math.min(c.cur, c.prev === null ? Infinity : c.prev);
    }
    show(nowMs) {
      const T = nowMs - SHOW_DELAY;
      for (const p of this.list) {
        const buf = p.buf, y = p.body;
        if (!buf.length) continue;
        let i = buf.length - 1;
        while (i > 0 && buf[i - 1].t >= T) i--;
        const a = buf[Math.max(0, i - 1)], c = buf[i];
        let s;
        if (T >= c.t) {
          const k = Math.min(0.1, (T - c.t) / 1000), w = c.s.slice(10, 13), wn = Math.hypot(...w);
          s = c.s.slice(); for (let j = 0; j < 3; j++) s[j] += s[7 + j] * k;
          s.splice(3, 4, ...(wn > 1e-6 ? Q().normalize(Q().mul(Q().fromAxisAngle(w, wn * k), c.s.slice(3, 7))) : c.s.slice(3, 7)));
        } else if (a === c || T <= a.t) s = a.s;
        else { const f = (T - a.t) / (c.t - a.t); s = a.s.map((v, j) => v + (c.s[j] - v) * f); s.splice(3, 4, ...Q().slerp(a.s.slice(3, 7), c.s.slice(3, 7), f)); s[13] = c.s[13]; }
        y.p = s.slice(0, 3); y.q = s.slice(3, 7); y.v = s.slice(7, 10); y.w = s.slice(10, 13); y.held = null;
        y.asleep = Math.hypot(...y.v) < 0.03 && Math.hypot(...y.w) < 0.3; p.held = null; p.other = s[13] > 0.5; p.off = [0, 0, 0];
      }
    }
    _feed(i, t, s, o) {
      const p = this.list[i];
      if (!p || (p.buf.length && t <= p.buf[p.buf.length - 1].t)) return;
      p.buf.push({ t, s: s.slice(o, o + N) }); if (p.buf.length > 12) p.buf.shift();
    }
    // the holder's state of prop i (s from o): taken over, what was drawn gliding to it unless it is far or the first
    _apply(i, s, o, first) {
      const p = this.list[i];
      if (!p) return;
      const y = p.body, was = this.drawn(i);
      y.p = [s[o], s[o + 1], s[o + 2]]; y.q = Q().normalize([s[o + 3], s[o + 4], s[o + 5], s[o + 6]]); y.v = [s[o + 7], s[o + 8], s[o + 9]]; y.w = [s[o + 10], s[o + 11], s[o + 12]];
      p.held = null; y.held = null; y.asleep = Math.hypot(...y.v) < 0.03 && Math.hypot(...y.w) < 0.3; y.calm = 0;
      const far = first || Math.hypot(was.x - y.p[0], was.y - y.p[1], was.z - y.p[2]) > this.cfg.snap;
      p.off = far ? [0, 0, 0] : [was.x - y.p[0], was.y - y.p[1], was.z - y.p[2]];
      if (far) { p.qFade = 0; } else { p.qShow = was.q; p.qFade = 1; }
      p.other = s[o + 13] > 0.5;
      this.pw.wake(y);
    }
    _pack(i) { const p = this.list[i], y = p.body; return [y.p[0], y.p[1], y.p[2], y.q[0], y.q[1], y.q[2], y.q[3], y.v[0], y.v[1], y.v[2], y.w[0], y.w[1], y.w[2], p.held || p.steer ? 1 : 0]; }
    // what another page asks of the holder (body.ask), in the common frame
    request(what, a = {}) {
      const i = Number.isInteger(a.i) ? a.i : a.id !== undefined ? this.index(a.id) : -1, pt3 = (v) => Array.isArray(v) && (v.length === 2 || v.length === 3) && v.every(Number.isFinite);
      if (what === 'place' && this.list[i] && pt3(a.at)) return this.place(i, a.at, Array.isArray(a.q) && a.q.length === 4 && a.q.every(Number.isFinite) ? a.q : undefined);
      if (what === 'steer' && this.list[i]) {
        const ok = Array.isArray(a.at) && a.at.length === 3 && a.at.every(Number.isFinite);
        this.list[i].steer = ok ? a.at.slice() : null; this.list[i].steerAt = ok ? Date.now() : 0;
        if (ok) this.pw.wake(this.list[i].body);
        return true;
      }
      if (what === 'reset') { this.layout(a); return true; }
      return this.spec.request ? !!this.spec.request(this, what, a) : false;
    }
    // The Body adapter for the props at `indices` (all of them when left out): this page's hands go into the common frame with toCommon(sources)
    // (identity on the host); active() false leaves them alone (the lab's experiments that are not chosen)
    adapter(indices, toCommon = (s) => s, active = () => true) {
      const all = () => (indices || this.list.map((_, i) => i)).filter((i) => this.list[i]), C = this.cfg;
      const near = (own, lim) => { const h = toCommon(own); return all().some((i) => !!this.list[i].steer || this.nearest(i, h) <= lim); };
      return {
        reach: (own) => active() && near(own, C.reach),
        touching: (own) => active() && (near(own, C.busy) || all().some((i) => !!this.list[i].held && (own || []).some((s) => s.id === this.list[i].held.by))),
        // the props that move, and those at rest not sent for REST_EVERY ms; at most PER_PACKET, the ones that waited longest first
        pack: () => {
          const now = Date.now(), out = [this.list.length], due = all().filter((i) => this.isMoving(this.list[i]) || !(now - this.list[i].sentAt < REST_EVERY));
          if (due.length > PER_PACKET) due.sort((x, y) => this.list[x].sentAt - this.list[y].sentAt).length = PER_PACKET;
          for (const i of due.sort((x, y) => x - y)) { this.list[i].sentAt = now; out.push(i, ...this._pack(i)); }
          return out;
        },
        apply: (s, info) => {
          if (!active()) return false;
          if (this.list.length !== s[0]) this.layout({ n: s[0] });                   // (the holder laid out another number: a reset this page missed)
          const t = this.smooth ? this.hostTime(info.clock, info.now) : 0;
          if (info.first) for (const p of this.list) p.buf = [];
          for (let o = 1; o < s.length; o += N + 1) { if (this.smooth) this._feed(s[o], t, s, o + 1); else this._apply(s[o], s, o + 1, info.first); }
          return true;
        },
        settle: (mine) => { if (mine) for (const i of all()) this.list[i].other = false; },
        do: (what, args) => this.request(what, args),
        moving: () => all().some((i) => this.isMoving(this.list[i])),
      };
    }
  }

  // A host module made of props (engine/client/host.js takes a module that exports `props` and no `setup`): the same specs as the pages, on
  // Jolt when the package is there, the built-in physics if not.
  async function hostSetup(specs, { M: MM, session, room, life }) {
    let Engine = null;
    try { await MM.physics.jolt.load(); Engine = MM.physics.JoltWorld; life('props: physics on Jolt'); } catch (e) { life(`props: no Jolt (${e.message}), the built-in physics`); }
    const sets = specs.map((spec) => new Props(spec, Engine));
    const bodies = sets.map((P) => new MM.body.Body(session, { token: P.name, type: P.name, policy: P.spec.hosted ? 'host' : 'touch', adapter: P.adapter(null, undefined, () => !P.spec.active || P.spec.active(session)) }));
    return { bodies, sets, Engine, step(dt, t, hands) { for (const P of sets) { if (P.spec.follow) P.follow(P.spec.follow(session)); if (P.spec.active && !P.spec.active(session)) continue; P.room = room.local(); P.step(dt, t, hands); } } };
  }

  M.props = { Props, register, unpack, hostSetup, DEF, SHOW_DELAY, heading, sizeOf };
})(typeof module !== 'undefined' ? (module.exports = require('./ns.js')) : (globalThis.MUMR = globalThis.MUMR || {}));
