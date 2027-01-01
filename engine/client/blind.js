// A PLAYER WHO CANNOT SEE THE ROOM (a VR headset without a camera view, such as a Rift S on a PC): the plain half of what the page then does for
// them. xr/standins3d.js draws it. No THREE and no DOM. Whether a player is one is the session's own word (environmentBlendMode 'opaque'),
// never a list of headsets.
//
//   mode({ ar, vr, forced }) -> 'immersive-ar' | 'immersive-vr' | null      the session to ask for (forced: ?vr=1, VR although there is more)
//   solids(room) -> boxes    room.js boxes, with a table solid down to the floor (the scan knows its top only; a hip hits its side)
//   warn(head, hands, solids, people, at = WARN) -> { solids: Set of indices, people: Set of keys }      what is nearer than `at`
//     head [x, y, heading, height, pitch], hands [[x, y, z]], people [{ key, items }] (bodyproxy.js items; key: presence.js known()); one frame for all of them.
//     The body is an upright line from the floor to the head, measured flat; a hand is a point, measured in space.
//   figures(known, all) -> people      everybody presence.js known() tells of, as warn and standins3d.js want them, however low their head is; no PC tabs (all: too)
//   missing(session, presence, known) -> slots      players who are here and not drawn where they are: not lined up, or nothing heard from them yet.
//     Everybody is drawn or named: nobody is ever left out without a word (a PC tab is nobody)
//   notice({ connected, tracked, lined, trust, stopped, hasRoom, unplaced }) -> { text, block } | null      the worst thing first; block: the game is not drawn;
//     tracked: this headset knows where it is; trust: lineup.js; stopped: Last; unplaced: missing()
//   new Rest().update(now (ms), { connected, tracked, lined, trust, lining, blind }) -> { on, left (s), menus }      on: this player's hands touch nothing of the game;
//     from the first moment the line-up is right for REST more, so that the trigger that pressed Checked does not also press something in the game.
//     blind: false, a player who sees the room: only while lining up (their hands then rest on every page, not only their own), and menus: they can
//     press every menu all along, not only the wrist cards
//   new Last(): what a picture drawn after an error in the page can go by: read(now, own) the hands were read, done(now) a whole picture came through;
//     hands(now) the hands last read, if that was just now; stopped(now): no whole picture for a while
//   areaId(points) -> string | null      the Guardian area's outline (boundsGeometry: [{ x, z }]) as a name; null: no outline
//   areaIO({ space, pose, store, key, now, visible, life }) -> the io of anchor.js Keeper, with that area in place of a persistent anchor (a PC headset
//     has none): space() -> { id } | null (it may come late), pose() -> { x, y, yaw } of the area in this session, store: localStorage. An area
//     drawn again has another outline: what was kept against the old one would put every figure in a wrong place, so it is refused. But Chromium
//     gives the area's width and depth only, centred: one drawn again at the same size looks the same. So `unsure`: a friend checks what comes back.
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
    for (const p of people) if (p.items.some((it) => toLine(eye, it.a, it.b, 2) - it.r < at || hands.some((h) => toLine(h, it.a, it.b, 3) - it.r < at))) out.people.add(p.key);
    return out;
  }

  const figures = (known, all) => known.filter((p) => all || p.xr !== false).map((p) => ({ key: p.key, slot: p.slot, live: p.live, items: M.bodyproxy.build(p.head, p.sources, { grow: GROW, handGrow: 0, low: true }) }));
  const missing = (S, presence, known) => [...S.peers].filter(([slot, p]) => !p.host && (presence.who.get(slot) || {}).xr !== false && (!S.placed(slot) || !known.some((k) => k.key === slot))).map(([slot]) => slot).sort();

  const REST = 5000;            // ms
  class Rest {
    constructor() { this.until = -Infinity; }
    update(now, { connected, tracked, lined, trust, lining, blind = true }) {
      if (!blind) { this.until = -Infinity; return { on: lining, left: 0, menus: true }; }
      const wrong = !lined || trust !== 'ok' || lining;
      if (wrong) this.until = now + REST;
      return { on: wrong || !connected || !tracked || now < this.until, left: wrong ? 0 : Math.max(0, Math.ceil((this.until - now) / 1000)) };
    }
  }

  const OLD = 500, STOPPED = 1000;      // ms
  class Last {
    constructor() { this.own = []; this.at = this.doneAt = -Infinity; }
    read(now, own) { this.at = now; this.own = own; }
    done(now) { this.doneAt = now; }
    hands(now) { return now - this.at <= OLD ? this.own : []; }
    stopped(now) { return now - this.doneAt > STOPPED; }
  }

  function notice({ connected, tracked = true, lined, trust = 'ok', stopped = false, hasRoom, unplaced, rest = 0 }) {
    if (!connected) return { text: 'No connection: people and room may have moved. Stand still.', block: true };
    if (!tracked) return { text: 'Stand still: your headset does not know where it is', block: true };
    if (!lined) return { text: 'Stand still: you are not lined up', block: true };
    if (trust === 'half') return { text: 'Stand still: only one spot is done. A friend does the other one', block: true };
    if (trust === 'unsure') return { text: 'Stand still: a friend checks that your controllers sit on the real ones. Then press Checked on your wrist menu', block: true };
    if (stopped) return { text: 'Stand still: the game has stopped. Leave VR and load the page again', block: false };
    if (rest > 0) return { text: `You can play in ${rest} s`, block: false };
    if (!hasRoom) return { text: 'No room scan: you cannot see the walls. A friend: Room setup, then Upload room', block: false };
    const n = (unplaced || []).map((s) => s + 1);
    if (!n.length) return null;
    return { text: n.length === 1 ? `Player ${n[0]} is here but not placed` : `Players ${n.slice(0, -1).join(', ')} and ${n[n.length - 1]} are here but not placed`, block: false };
  }

  const SAME = 0.5;             // cm: an outline whose corners all moved less than this is the same one
  const areaId = (pts) => (pts && pts.length >= 3 ? Array.from(pts, (p) => `${(p.x * 100).toFixed(1)},${(p.z * 100).toFixed(1)}`).join(';') : null);
  function sameArea(a, b) {
    const A = String(a).split(/[;,]/).map(Number), B = String(b).split(/[;,]/).map(Number);
    return A.length === B.length && A.every((v, i) => Math.abs(v - B[i]) < SAME);
  }
  function areaIO({ space, pose, store, key, now, visible, life }) {
    const here = (id) => { const s = space(); return !!s && sameArea(s.id, id); };
    return {
      get supported() { return !!space(); },
      unsure: true,
      changed: (a) => !!space() && !here(a.id),
      stored: () => { let k = null; try { k = store.getItem(key); } catch (e) { /* blocked */ } return k && here(k) ? k : null; },
      store: (id) => { try { store.setItem(key, id); } catch (e) { /* not kept */ } },
      restore: (id) => Promise.resolve({ id }),
      create: () => { const s = space(); return s ? Promise.resolve({ id: s.id }) : Promise.reject(new Error('no play area')); },
      persist: (a) => Promise.resolve(a.id),
      pose: (a) => (here(a.id) ? pose() : null),
      visible, now, life,
    };
  }

  M.blind = { mode, Rest, REST, Last, areaId, areaIO, solids, warn, figures, missing, notice, WARN, GROW };
})(typeof module !== 'undefined' ? (module.exports = require('./ns.js')) : (globalThis.MUMR = globalThis.MUMR || {}));
