// Two players: the packets that carry motion between the headsets, as bytes. Latest wins: nothing here is numbered
// or repeated (what must arrive, in order, goes as JSON events: see session.js). No THREE and no DOM.
//
// Every packet: byte 0 its type, byte 1 the sender's slot (the server writes it), then little-endian:
//   S  the simulation's state, from whoever simulates it
//        u32 sender's clock (ms)  u16 count  u8 balls  u8 flags  u16 numbers
//        then that many float32 (capture.js: FAST), then 14 float32 a ball
//   P  a player: the head and the hands
//        u32 clock  5 x i16 head (x mm, y mm, heading 1e-4 rad, height mm, pitch 1e-4 rad)  u8 sources
//        a source: u8 id (ID)  u8 flags  i16 yaw (1e-4 rad)
//                  flag 1: 75 x i16, the 25 joints in mm;  otherwise u8 n, then n x (u8 name (NAMES), 3 x i16 mm)
//        flags: 1 joints, 2 shoe, 4 grip, 8 may push but not hold, 16 pinching away from the menus
//   H  the network viewer, from whoever simulates it
//        4 x float32 where it floats (x, y, z, yaw)  i16 touched node  u16 nodes, 3 x float32 each
//        u16 pushed wires, (u16 wire, 3 x float32) each
//   M  a player's menus, where they float, and what that player is drawing: JSON (ten times a second, small)
// Positions are in the common frame (align.js), heights above the sender's own floor.
(function (N) {
  const T = { S: 1, P: 2, H: 3, M: 4 };
  const ID = ['left', 'right', 'hand', 'left-foot', 'right-foot', 'mouse', 'remote', 'mouse-foot'];
  const NAMES = ['index', 'thumb', 'middle', 'ring', 'pinky', 'palm', 'ctrl', 'toe', 'heel'];
  const TIPS = { thumb: 4, index: 9, middle: 14, ring: 19, pinky: 24 }, PALM = [10, 11];
  const BALL = 14, MAX_BALLS = 8, MAX_SOURCES = 8, MAX_POINTS = 12;
  const i16 = (v) => Math.max(-32767, Math.min(32767, Math.round(+v || 0)));
  const mm = (v) => i16((+v || 0) * 1000);
  const ang = (a) => i16(Math.atan2(Math.sin(+a || 0), Math.cos(+a || 0)) * 1e4);
  const view = (buf) => (buf instanceof ArrayBuffer ? new DataView(buf) : new DataView(buf.buffer, buf.byteOffset, buf.byteLength));

  function packState(s) {
    const nums = s.nums || [], balls = (s.balls || []).slice(0, MAX_BALLS);
    const out = new Uint8Array(12 + nums.length * 4 + balls.length * BALL * 4), d = new DataView(out.buffer);
    out[0] = T.S;
    d.setUint32(2, (s.clock || 0) >>> 0, true); d.setUint16(6, (s.count || 0) & 0xffff, true);
    out[8] = balls.length; out[9] = (s.flags || 0) & 0xff; d.setUint16(10, nums.length, true);
    let o = 12;
    for (let i = 0; i < nums.length; i++, o += 4) d.setFloat32(o, +nums[i] || 0, true);
    for (const b of balls) for (let i = 0; i < BALL; i++, o += 4) d.setFloat32(o, +b[i] || 0, true);
    return out;
  }
  function unpackState(buf) {
    const d = view(buf);
    if (d.byteLength < 12 || d.getUint8(0) !== T.S) return null;
    const nb = d.getUint8(8), nn = d.getUint16(10, true);
    if (nb > MAX_BALLS || d.byteLength !== 12 + nn * 4 + nb * BALL * 4) return null;
    const s = { slot: d.getUint8(1), clock: d.getUint32(2, true), count: d.getUint16(6, true), flags: d.getUint8(9), nums: new Array(nn), balls: [] };
    let o = 12;
    for (let i = 0; i < nn; i++, o += 4) s.nums[i] = d.getFloat32(o, true);
    for (let k = 0; k < nb; k++) { const b = new Array(BALL); for (let i = 0; i < BALL; i++, o += 4) b[i] = d.getFloat32(o, true); s.balls.push(b); }
    for (const v of s.nums) if (!Number.isFinite(v)) return null;
    for (const b of s.balls) for (const v of b) if (!Number.isFinite(v)) return null;
    return s;
  }

  const whole = (s) => Array.isArray(s.joints) && s.joints.length === 25 && s.joints.every((j) => Number.isFinite(j[0]) && Number.isFinite(j[1]) && Number.isFinite(j[2]));
  function packPresence(p) {
    const sources = (p.sources || []).slice(0, MAX_SOURCES);
    let size = 17;
    for (const s of sources) size += 4 + (whole(s) ? 150 : 1 + Math.min(MAX_POINTS, (s.points || []).length) * 7);
    const out = new Uint8Array(size), d = new DataView(out.buffer), h = p.head || [];
    out[0] = T.P;
    d.setUint32(2, (p.clock || 0) >>> 0, true);
    d.setInt16(6, mm(h[0]), true); d.setInt16(8, mm(h[1]), true); d.setInt16(10, ang(h[2]), true); d.setInt16(12, mm(h[3]), true); d.setInt16(14, ang(h[4]), true);
    out[16] = sources.length;
    let o = 17;
    for (const s of sources) {
      const w = whole(s), id = ID.indexOf(String(s.id));
      out[o] = id < 0 ? 2 : id;
      out[o + 1] = (w ? 1 : 0) + (s.foot ? 2 : 0) + (s.grip ? 4 : 0) + (s.noHold ? 8 : 0) + (s.pinch ? 16 : 0);
      d.setInt16(o + 2, s.yaw === undefined ? -32768 : ang(s.yaw), true);
      o += 4;
      if (w) for (const j of s.joints) { d.setInt16(o, mm(j[0]), true); d.setInt16(o + 2, mm(j[1]), true); d.setInt16(o + 4, mm(j[2]), true); o += 6; }
      else {
        const pts = (s.points || []).slice(0, MAX_POINTS);
        out[o++] = pts.length;
        for (const q of pts) { out[o] = Math.max(0, NAMES.indexOf(q.name)); d.setInt16(o + 1, mm(q.x), true); d.setInt16(o + 3, mm(q.y), true); d.setInt16(o + 5, mm(q.z), true); o += 7; }
      }
    }
    return out;
  }
  function unpackPresence(buf) {
    const d = view(buf);
    if (d.byteLength < 17 || d.getUint8(0) !== T.P) return null;
    const n = d.getUint8(16);
    if (n > MAX_SOURCES) return null;
    const p = { slot: d.getUint8(1), clock: d.getUint32(2, true), head: [d.getInt16(6, true) / 1000, d.getInt16(8, true) / 1000, d.getInt16(10, true) / 1e4, d.getInt16(12, true) / 1000, d.getInt16(14, true) / 1e4], sources: [] };
    let o = 17;
    for (let k = 0; k < n; k++) {
      if (o + 4 > d.byteLength) return null;
      const fl = d.getUint8(o + 1), yaw = d.getInt16(o + 2, true), s = { id: ID[d.getUint8(o)] || 'hand', points: [] };
      if (fl & 2) s.foot = true;
      if (fl & 4) s.grip = true;
      if (fl & 8) s.noHold = true;
      if (fl & 16) s.pinch = true;
      if (yaw !== -32768) s.yaw = yaw / 1e4;
      o += 4;
      if (fl & 1) {
        if (o + 150 > d.byteLength) return null;
        s.joints = [];
        for (let i = 0; i < 25; i++, o += 6) s.joints.push([d.getInt16(o, true) / 1000, d.getInt16(o + 2, true) / 1000, d.getInt16(o + 4, true) / 1000]);
        for (const [name, i] of Object.entries(TIPS)) s.points.push({ name, x: s.joints[i][0], y: s.joints[i][1], z: s.joints[i][2] });
        const a = s.joints[PALM[0]], b = s.joints[PALM[1]];
        s.points.push({ name: 'palm', x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, z: (a[2] + b[2]) / 2 });
      } else {
        if (o + 1 > d.byteLength) return null;
        const m = d.getUint8(o++);
        if (m > MAX_POINTS || o + m * 7 > d.byteLength) return null;
        for (let i = 0; i < m; i++, o += 7) s.points.push({ name: NAMES[d.getUint8(o)] || 'index', x: d.getInt16(o + 1, true) / 1000, y: d.getInt16(o + 3, true) / 1000, z: d.getInt16(o + 5, true) / 1000 });
      }
      p.sources.push(s);
    }
    return o === d.byteLength ? p : null;
  }

  // h: { anchor: [x, y, z, yaw], touched, nodes: [[x, y, z], ...], pushed: [[wire, x, y, z], ...] }
  function packHolo(h) {
    const nodes = h.nodes || [], pushed = h.pushed || [];
    const out = new Uint8Array(24 + nodes.length * 12 + pushed.length * 14), d = new DataView(out.buffer), a = h.anchor || [];
    out[0] = T.H;
    for (let i = 0; i < 4; i++) d.setFloat32(2 + i * 4, +a[i] || 0, true);
    d.setInt16(18, Number.isInteger(h.touched) ? h.touched : -1, true); d.setUint16(20, nodes.length, true); d.setUint16(22, pushed.length, true);
    let o = 24;
    for (const q of nodes) for (let i = 0; i < 3; i++, o += 4) d.setFloat32(o, +q[i] || 0, true);
    for (const q of pushed) { d.setUint16(o, q[0], true); o += 2; for (let i = 1; i < 4; i++, o += 4) d.setFloat32(o, +q[i] || 0, true); }
    return out;
  }
  function unpackHolo(buf) {
    const d = view(buf);
    if (d.byteLength < 24 || d.getUint8(0) !== T.H) return null;
    const nn = d.getUint16(20, true), np = d.getUint16(22, true);
    if (d.byteLength !== 24 + nn * 12 + np * 14) return null;
    const h = { slot: d.getUint8(1), anchor: [0, 1, 2, 3].map((i) => d.getFloat32(2 + i * 4, true)), touched: d.getInt16(18, true), nodes: [], pushed: [] };
    let o = 24;
    for (let k = 0; k < nn; k++, o += 12) h.nodes.push([d.getFloat32(o, true), d.getFloat32(o + 4, true), d.getFloat32(o + 8, true)]);
    for (let k = 0; k < np; k++, o += 14) h.pushed.push([d.getUint16(o, true), d.getFloat32(o + 2, true), d.getFloat32(o + 6, true), d.getFloat32(o + 10, true)]);
    for (const q of [h.anchor, ...h.nodes, ...h.pushed]) for (const v of q) if (!Number.isFinite(v)) return null;
    return h;
  }

  const enc = new TextEncoder(), dec = new TextDecoder();
  function packMenus(obj) {
    const body = enc.encode(JSON.stringify(obj)), out = new Uint8Array(2 + body.length);
    out[0] = T.M; out.set(body, 2);
    return out;
  }
  function unpackMenus(buf) {
    const d = view(buf);
    if (d.byteLength < 4 || d.getUint8(0) !== T.M) return null;
    try {
      const obj = JSON.parse(dec.decode(new Uint8Array(d.buffer, d.byteOffset + 2, d.byteLength - 2)));
      if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
      obj.slot = d.getUint8(1);
      return obj;
    } catch (e) { return null; }
  }
  const typeOf = (buf) => { const d = view(buf); return d.byteLength >= 2 ? d.getUint8(0) : 0; };
  const slotOf = (buf) => { const d = view(buf); return d.byteLength >= 2 ? d.getUint8(1) : -1; };

  N.mr = N.mr || {};
  N.mr.wire = { T, ID, NAMES, BALL, packState, unpackState, packPresence, unpackPresence, packHolo, unpackHolo, packMenus, unpackMenus, typeOf, slotOf };
})(typeof module !== 'undefined' ? (module.exports = require('../core/ns.js')) : (globalThis.NUDGY = globalThis.NUDGY || {}));
