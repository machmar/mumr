// What moves, on the wire: the flock (packet type 41, the token 'flock' held by the host), and the page's side of it. No THREE and no DOM.
//   u8 n   u8 flags (1 hawk present, 2 squirrel present, 4 cat present)   u16 seq        then n x 16 bytes:
//   u16 id   u8 species (index in the core's L.SPECIES; 255 hawk, 254 squirrel, 253 cat)   u8 state (low 4 bits) | male (16) | on a hand (32)
//   3 x i16 position (mm, common frame)   u16 yaw (0..65535 = 0..2 pi, the heading in the common frame)   i8 pitch (x 0.01 rad)
//   u8 wing phase (0..255 = 0..1)   u8 perch slot (255 none)   u8 hand owner slot (255 none)
// 30 birds are 484 bytes. The host sends it 20 times a second while any bird is moving, twice a second when all are still (DESIGN.md 8.4).
// A bird is { id, sp, state, male, onHand, x, y, z (m), yaw (rad, 0..2 pi), pitch (rad), phase (0..1), perch (-1 none), hand (-1 none) }.
(function (K) {
  const M = typeof module !== 'undefined' ? require('../../engine/client/index.js') : globalThis.MUMR;
  const TYPE = 41, TOKEN = 'flock', NAME = 'flock', HEAD = 4, ENTRY = 16, MAX = 64;
  const STATE = { away: 0, fly: 1, land: 2, perch: 3, peck: 4, hop: 5, wait: 6, flee: 7, hand: 8 };
  const STATE_NAME = Object.keys(STATE);
  const SP = { hawk: 255, squirrel: 254, cat: 253 };
  const FLAG = { hawk: 1, squirrel: 2, cat: 4 };
  const TAU = Math.PI * 2;
  const wrap = (a) => { a %= TAU; return a < 0 ? a + TAU : a; };
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  // the shortest way round from a to b on a circle of the given period, as a signed step
  const turn = (a, b, period) => { let d = (b - a) % period; if (d > period / 2) d -= period; else if (d < -period / 2) d += period; return d; };

  function flagsOf(birds) {
    let f = 0;
    for (const b of birds) { if (b.sp === SP.hawk) f |= FLAG.hawk; else if (b.sp === SP.squirrel) f |= FLAG.squirrel; else if (b.sp === SP.cat) f |= FLAG.cat; }
    return f;
  }
  function pack(o) {
    const birds = (o.birds || []).slice(0, MAX), buf = new Uint8Array(HEAD + birds.length * ENTRY), d = new DataView(buf.buffer);
    d.setUint8(0, birds.length); d.setUint8(1, flagsOf(birds)); d.setUint16(2, (o.seq || 0) & 0xffff, true);
    birds.forEach((b, k) => {
      const at = HEAD + k * ENTRY;
      d.setUint16(at, b.id & 0xffff, true); d.setUint8(at + 2, b.sp & 255);
      d.setUint8(at + 3, (b.state & 15) | (b.male ? 16 : 0) | (b.onHand ? 32 : 0));
      d.setInt16(at + 4, clamp(Math.round(b.x * 1000), -32768, 32767), true);
      d.setInt16(at + 6, clamp(Math.round(b.y * 1000), -32768, 32767), true);
      d.setInt16(at + 8, clamp(Math.round(b.z * 1000), -32768, 32767), true);
      d.setUint16(at + 10, Math.round(wrap(b.yaw) / TAU * 65536) & 0xffff, true);
      d.setInt8(at + 12, clamp(Math.round(b.pitch * 100), -127, 127));
      d.setUint8(at + 13, Math.floor(wrap((b.phase || 0) * TAU) / TAU * 256) & 255);
      d.setUint8(at + 14, b.perch >= 0 ? b.perch : 255);
      d.setUint8(at + 15, b.hand >= 0 ? b.hand : 255);
    });
    return buf;
  }
  function unpack(d) {
    if (d.byteLength < HEAD) return null;
    const n = d.getUint8(0);
    if (n > MAX || d.byteLength !== HEAD + n * ENTRY) return null;
    const birds = [], seen = new Set();
    for (let k = 0; k < n; k++) {
      const at = HEAD + k * ENTRY, id = d.getUint16(at, true), sb = d.getUint8(at + 3), perch = d.getUint8(at + 14), hand = d.getUint8(at + 15);
      if (seen.has(id) || (sb & 15) >= STATE_NAME.length) return null;
      seen.add(id);
      birds.push({ id, sp: d.getUint8(at + 2), state: sb & 15, male: !!(sb & 16), onHand: !!(sb & 32),
        x: d.getInt16(at + 4, true) / 1000, y: d.getInt16(at + 6, true) / 1000, z: d.getInt16(at + 8, true) / 1000,
        yaw: d.getUint16(at + 10, true) / 65536 * TAU, pitch: d.getInt8(at + 12) / 100, phase: d.getUint8(at + 13) / 256,
        perch: perch === 255 ? -1 : perch, hand: hand === 255 ? -1 : hand });
    }
    return { seq: d.getUint16(2, true), flags: d.getUint8(1), birds };
  }
  // two samples of the flock, f of the way from a to b. Birds are matched by id: one that is new in b is shown as it is; position and pitch
  // are linear, the yaw and the wing phase go the short way round. A bird that changed its state (or is far from where it was: it left and
  // came back) is not glided: the new state is shown at once.
  // `out` (optional): a { seq, flags, birds: [] } to fill in place, with its bird objects kept from call to call: a page draws every frame and must not
  // allocate (DESIGN.md 14.4). Without it a fresh result is made (the PC view's WorldFeed does that).
  function blend(a, b, f, out) {
    if (!a || !b) return b || a;
    const res = out || { seq: 0, flags: 0, birds: [] }, A = a.birds, B = b.birds;
    res.seq = b.seq; res.flags = b.flags;
    for (let k = 0; k < B.length; k++) {
      const y = B[k];
      let x = A[k] && A[k].id === y.id ? A[k] : null;
      if (!x) for (let j = 0; j < A.length; j++) if (A[j].id === y.id) { x = A[j]; break; }
      const o = res.birds[k] || (res.birds[k] = { id: 0, sp: 0, state: 0, male: false, onHand: false, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, phase: 0, perch: -1, hand: -1 });
      o.id = y.id; o.sp = y.sp; o.male = y.male; o.onHand = y.onHand; o.perch = y.perch; o.hand = y.hand;
      if (!x || Math.hypot(y.x - x.x, y.y - x.y, y.z - x.z) > 3) { o.state = y.state; o.x = y.x; o.y = y.y; o.z = y.z; o.yaw = y.yaw; o.pitch = y.pitch; o.phase = y.phase; continue; }
      o.state = f < 0.5 && x.state !== y.state ? x.state : y.state;
      o.x = x.x + (y.x - x.x) * f; o.y = x.y + (y.y - x.y) * f; o.z = x.z + (y.z - x.z) * f;
      o.yaw = wrap(x.yaw + turn(x.yaw, y.yaw, TAU) * f); o.pitch = x.pitch + (y.pitch - x.pitch) * f; o.phase = wrap((x.phase + turn(x.phase, y.phase, 1) * f) * TAU) / TAU;
    }
    res.birds.length = B.length;
    return res;
  }
  function register() { return M.wire.register({ type: TYPE, name: NAME, pack, unpack, blend, token: TOKEN }); }
  if (!M.wire.spec(TYPE)) register();

  // The page's side: the host's states with the time they were taken (its clock turned into ours: the smallest arrival-minus-clock of the last
  // 2 to 4 s, the packet that came quickest), and `at(nowMs)` the flock as it was `delay` ms ago, between the two states around then.
  class Stream {
    constructor(delay = 100) { this.delay = delay; this.out = { seq: 0, flags: 0, birds: [] }; this.buf = []; this.clk = { cur: null, prev: null, at: 0 }; this.count = 0; }
    hostTime(clock, nowMs) {
      const c = this.clk, d = nowMs - clock;
      if (nowMs - c.at > 2000) { c.prev = c.cur; c.cur = null; c.at = nowMs; }
      if (c.cur === null || d < c.cur) c.cur = d;
      return clock + Math.min(c.cur, c.prev === null ? Infinity : c.prev);
    }
    // data: unpack's result; info: body.js apply's { clock, now, first }
    feed(data, info) {
      if (info.first) this.buf = [];
      const t = this.hostTime(info.clock, info.now);
      if (this.buf.length && t <= this.buf[this.buf.length - 1].t) return false;
      this.buf.push({ t, data });
      if (this.buf.length > 16) this.buf.shift();
      this.count++;
      return true;
    }
    get empty() { return !this.buf.length; }
    newest() { return this.buf.length ? this.buf[this.buf.length - 1].data : null; }
    at(nowMs) {
      const T = nowMs - this.delay, b = this.buf;
      if (!b.length) return null;
      let i = b.length - 1;
      while (i > 0 && b[i - 1].t >= T) i--;
      const x = b[Math.max(0, i - 1)], y = b[i];
      if (T >= y.t || x === y || T <= x.t) return T >= y.t ? y.data : x.data;
      return blend(x.data, y.data, (T - x.t) / (y.t - x.t), this.out);       // (the same object every frame: use it before the next call)
    }
  }
  // The body adapter of a page (headset or PC view): it never simulates or claims anything, it only takes in what the host sends (body.js).
  const pageAdapter = (stream) => ({ reach: () => false, touching: () => false, pack: () => ({ seq: 0, birds: [] }), apply: (d, info) => { stream.feed(d, info); return true; }, settle: () => {}, do: () => false, moving: () => false });

  Object.assign(K, { TYPE, TOKEN, STATE, STATE_NAME, SP, FLAG, pack, unpack, blend, register, Stream, pageAdapter, wrap, turn });
})(typeof module !== 'undefined' ? module.exports : (globalThis.LK = globalThis.LK || {}));
