// What moves, on the wire: both boulders, every brick and the walls being carried in ONE packet (type 24, the token 'tumble' held by the
// host), and the page's side of it (engine stream.js). No THREE and no DOM.
//   u8 n  4 x i8 sticks (side 0 forward, sideways, side 1 forward, sideways; x 127)  2 x u8 boulder states (0 building, 1 ready, 2 rolling)
//   2 x u8 build (how far each boulder has built up, x 255; while one rolls, the one after it)  2 x u8 pulls (how far each small finger is
//   pulled back, x 255)  u8 the slot + 1 of who holds the virtual table (0: nobody, STONES + 1: the Tables page's stones have just moved it)  6 x f32 where it is then and how big (PLACE), then n x ( u16 i  u8 kind  u8 side + val << 1 (val 0..127: health, or a
//   carried block's form)  3 x f32 position (m, common frame)
//   4 x i16 orientation (x 32767) )
(function (T) {
  const M = typeof module !== 'undefined' ? require('../../engine/client/index.js') : globalThis.MUMR;
  const Q = M.physics.quat;
  const TYPE = 24, TOKEN = 'tumble', HEAD = 36, ENTRY = 24, MAX = 255;
  const PLACE = ['cx', 'cy', 'ang', 'hx', 'hy', 'z'], STONES = 200;
  const KIND = { boulder: 0, loose: 1, ghost: 2, refused: 3, fixed: 4, ruin: 5, mark: 6, mill: 7, stone: 8, trap: 9, button: 10, live: 11, small: 12, spin: 13, moss: 14, trunk: 15, swing: 16, punch: 17, ramp: 18, owl: 19, pebble: 20, belly: 21 }, KINDS = Math.max(...Object.values(KIND)) + 1;   // small: one of the three a boulder was split into (val: its health, 127: whole for its size); trap: side k's in a hand (val: which of the TRAPS, + 16 x which of the BUTTONS); live: what of trap val moves all the time (traps/base.js); button: one in a hand (val: which trap's); spin: side k's row of traps on its stand (selector.js), its turn in p[0]; moss, trunk: one that lies or stands on the road (p: on the road, val: how much is left of it); swing: the angle of the trunk it follows, in p[0]; owl: where one stands and which way it looks (val: which of its side's pedestals; what it does: the shared state's owls), pebble: one it spat (val: 1 a screecher's big one)
    // belly: side k's lane's giant's, how high it is in p[0] (val 1: awake)
    // stone: one of a fallen bridge's four (val: which); mill: the millstone, its turn in q; mark: where a carried fixed block will snap (val 2 to 5: where a carried stone, 0 to 3, belongs; 6: a trap's place, 7: where its button goes, 8: a moss bed, 9: a trunk, 10: a ramp, 12: an owl)   // ghost: a carried block where it would land; refused: one that may not go here (val of both, and of ruins: which of FORMS)
  const FORMS = ['loose', 'fixed', 'moss', 'trunk', 'sleeper', 'screecher', 'ramp'];
  const swingOf = (i) => 51000 + (i % 9000);                                   // (the number of the swing that belongs to trunk i, or of the punch of ramp i: how steep its slab lies now, in p[0])
  const STATE = { building: 0, ready: 1, rolling: 2 };
  const s8 = (v) => Math.max(-127, Math.min(127, Math.round((v || 0) * 127)));

  function pack(o) {
    const items = (o.items || []).slice(0, MAX), b = new Uint8Array(HEAD + items.length * ENTRY), d = new DataView(b.buffer);
    b[0] = items.length;
    for (let k = 0; k < 2; k++) {
      const st = (o.sticks && o.sticks[k]) || [0, 0];
      d.setInt8(1 + k * 2, s8(st[0])); d.setInt8(2 + k * 2, s8(st[1]));
      b[5 + k] = (o.boulders && o.boulders[k]) | 0;
      b[7 + k] = Math.max(0, Math.min(255, Math.round(((o.build && o.build[k]) || 0) * 255)));
      b[9 + k] = Math.max(0, Math.min(255, Math.round(((o.pulls && o.pulls[k]) || 0) * 255)));
    }
    const g = o.drag;
    if (g) { b[11] = g.slot + 1; PLACE.forEach((k, j) => d.setFloat32(12 + j * 4, g[k], true)); }
    items.forEach((it, k) => {
      const at = HEAD + k * ENTRY, q = it.q, l = Math.hypot(q[0], q[1], q[2], q[3]) || 1;
      d.setUint16(at, it.i, true); b[at + 2] = it.kind | 0; b[at + 3] = (it.side & 1) | (Math.max(0, Math.min(127, it.val | 0)) << 1);
      for (let j = 0; j < 3; j++) d.setFloat32(at + 4 + j * 4, it.p[j], true);
      for (let j = 0; j < 4; j++) d.setInt16(at + 16 + j * 2, Math.round((q[j] / l) * 32767), true);
    });
    return b;
  }
  function unpack(d) {
    if (d.byteLength < HEAD) return null;
    const n = d.getUint8(0);
    if (d.byteLength !== HEAD + n * ENTRY) return null;
    const items = [];
    for (let k = 0; k < n; k++) {
      const at = HEAD + k * ENTRY, kind = d.getUint8(at + 2);
      if (kind >= KINDS) return null;
      const p = [0, 1, 2].map((j) => d.getFloat32(at + 4 + j * 4, true)), q = [0, 1, 2, 3].map((j) => d.getInt16(at + 16 + j * 2, true) / 32767);
      if (!p.every(Number.isFinite)) return null;
      const sv = d.getUint8(at + 3);
      items.push({ i: d.getUint16(at, true), kind, side: sv & 1, val: sv >> 1, p, q });
    }
    return { sticks: [0, 1].map((k) => [d.getInt8(1 + k * 2) / 127, d.getInt8(2 + k * 2) / 127]), boulders: [d.getUint8(5), d.getUint8(6)],
      build: [d.getUint8(7) / 255, d.getUint8(8) / 255], pulls: [d.getUint8(9) / 255, d.getUint8(10) / 255],
      drag: d.getUint8(11) ? Object.assign({ slot: d.getUint8(11) - 1 }, ...PLACE.map((k, j) => ({ [k]: d.getFloat32(12 + j * 4, true) }))) : null, items };
  }
  // two states, f of the way from a to b: items with the same i move between their two places; the rest is the newer state's
  function blend(a, b, f) {
    if (!a || !b) return b || a;
    const old = new Map(a.items.map((x) => [x.i, x]));
    return Object.assign({}, b, {
      sticks: b.sticks.map((s, k) => s.map((v, j) => a.sticks[k][j] + (v - a.sticks[k][j]) * f)),
      pulls: b.pulls.map((v, k) => a.pulls[k] + (v - a.pulls[k]) * f),
      drag: a.drag && b.drag && a.drag.slot === b.drag.slot ? Object.assign({}, b.drag, ...PLACE.map((k) => ({ [k]: a.drag[k] + (b.drag[k] - a.drag[k]) * f }))) : b.drag,
      items: b.items.map((y) => { const x = old.get(y.i); return x && x.kind === y.kind ? Object.assign({}, y, { p: x.p.map((v, j) => v + (y.p[j] - v) * f), q: Q.slerp(x.q, y.q, f) }) : y; }),
    });
  }
  function register() { return M.wire.register({ type: TYPE, name: 'tumble', token: TOKEN, pack, unpack, blend }); }
  if (!M.wire.spec(TYPE)) register();

  // The body adapter of a page: it never simulates or claims anything, it only takes in what the host sends (as apps/jenga net.js).
  const EMPTY = { sticks: [[0, 0], [0, 0]], boulders: [0, 0], build: [0, 0], pulls: [0, 0], drag: null, items: [] };
  const pageAdapter = (stream) => ({ reach: () => false, touching: () => false, pack: () => EMPTY, apply: (d, info) => { stream.feed(d, info); return true; }, settle: () => {}, do: () => false, moving: () => false });
  const makeStream = (delay = 60) => new M.stream.Stream(delay, blend);

  Object.assign(T, { TYPE, TOKEN, PLACE, STONES, KIND, FORMS, swingOf, STATE, pack, unpack, blend, register, pageAdapter, makeStream });
})(typeof module !== 'undefined' ? module.exports : (globalThis.TUMBLE = globalThis.TUMBLE || {}));
