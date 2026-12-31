// A PLAYER WHO CANNOT SEE THE ROOM (a VR headset without a camera view, such as a Rift S on a PC): the plain half of what the page then does for
// them. xr/standins3d.js draws it. No THREE and no DOM. Whether a player is one is the session's own word (environmentBlendMode 'opaque'),
// never a list of headsets.
//
//   mode({ ar, vr, forced }) -> 'immersive-ar' | 'immersive-vr' | null      the session to ask for (forced: ?vr=1, VR although there is more)
//   solids(room) -> boxes    room.js boxes, with a table solid down to the floor (the scan knows its top only; a hip hits its side)
//   warn(head, hands, solids, people, at = WARN) -> { solids: Set of indices, people: Set of slots }      what is nearer than `at`
//     head [x, y, heading, height, pitch], hands [[x, y, z]], people [{ slot, items }] (bodyproxy.js items); one frame for all of them.
//     The body is an upright line from the floor to the head, measured flat; a hand is a point, measured in space.
//   notice({ connected, lined, hasRoom, unplaced }) -> { text, block } | null      the worst thing first; block: the game is not drawn;
//     unplaced: the slots of players who are here but not lined up
(function (M) {
  const WARN = 0.5;             // m: nearer than this and its outline shows over everything
  const GROW = 0.06;            // m: how much fatter than guessed a figure is drawn (it is late, and only the head and hands are measured)
  const mode = ({ ar, vr, forced }) => (vr && (forced || !ar) ? 'immersive-vr' : ar ? 'immersive-ar' : null);

  const solids = (room) => M.room.boxes(room).map((b) => (b.kind === 'top' ? Object.assign({}, b, { z0: 0 }) : b));

  // how far (x, y) is from a box's outline on the floor, 0 inside
  function flatBox(b, x, y) {
    const c = Math.cos(b.ang), s = Math.sin(b.ang), dx = x - b.cx, dy = y - b.cy;
    return Math.hypot(Math.max(0, Math.abs(dx * c + dy * s) - b.hx), Math.max(0, Math.abs(dy * c - dx * s) - b.hy));
  }
  const pointBox = (b, p) => Math.hypot(flatBox(b, p[0], p[1]), Math.max(0, b.z0 - p[2], p[2] - b.z1));
  // how far p is from the line a-b, in the first n axes
  function toLine(p, a, b, n) {
    let ab = 0, ap = 0;
    for (let i = 0; i < n; i++) { ab += (b[i] - a[i]) ** 2; ap += (p[i] - a[i]) * (b[i] - a[i]); }
    const k = ab > 0 ? Math.max(0, Math.min(1, ap / ab)) : 0;
    let d = 0;
    for (let i = 0; i < n; i++) d += (p[i] - a[i] - (b[i] - a[i]) * k) ** 2;
    return Math.sqrt(d);
  }
  function warn(head, hands, boxes, people, at = WARN) {
    const out = { solids: new Set(), people: new Set() }, eye = [head[0], head[1], head[3]];
    boxes.forEach((b, i) => { if ((b.z0 < eye[2] ? flatBox(b, eye[0], eye[1]) : pointBox(b, eye)) < at || hands.some((h) => pointBox(b, h) < at)) out.solids.add(i); });
    for (const p of people) if (p.items.some((it) => toLine(eye, it.a, it.b, 2) - it.r < at || hands.some((h) => toLine(h, it.a, it.b, 3) - it.r < at))) out.people.add(p.slot);
    return out;
  }

  function notice({ connected, lined, hasRoom, unplaced }) {
    if (!connected) return { text: 'No connection: people and room may have moved. Stand still.', block: true };
    if (!lined) return { text: 'Stand still: you are not lined up', block: true };
    if (!hasRoom) return { text: 'No room scan: you cannot see the walls. A friend: Room setup, then Upload room', block: false };
    const n = (unplaced || []).map((s) => s + 1);
    if (!n.length) return null;
    return { text: n.length === 1 ? `Player ${n[0]} is here but not placed` : `Players ${n.slice(0, -1).join(', ')} and ${n[n.length - 1]} are here but not placed`, block: false };
  }

  M.blind = { mode, solids, warn, notice, WARN, GROW };
})(typeof module !== 'undefined' ? (module.exports = require('./ns.js')) : (globalThis.MUMR = globalThis.MUMR || {}));
