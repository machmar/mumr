// Nudgy's Document: what the server keeps for everybody, as engine Session kinds (spec 5, 6.1), and carrying the shared panel. No THREE and
// no DOM; the page loads it into window.NUDGY_APP, the tests require it. Everything is in the common frame.
//   mark+  { id, box } | { id, rug }   a mark made by hand (Project2 shared.js: a box the loco crashes into, or a rug with its floor type)
//   mark-  { id }                      taken away. A rug's type changed: the whole mark+ again with the same key (retype), so that a
//                                      joiner gets the new type (Project2's mark~ was not kept by the server's key)
//   net    { name }                    the trained network everybody drives with: a file in networks/ that every page fetches itself
//   board  { x, y, h, yaw }            where the shared panel stands (h: its middle above the common floor; yaw: the way it faces)
//   aim    { slot, at, from, to, down, pv }   a marking player's pointer (from: where the ray starts [x, y, h], to: the point it aims
//                                      at [x, y, h] (on the floor or a top), or null when it stopped), whether they pinch, the mark they are drawing (pv), 10 times a second
//   scope  { pts, status }             the panel's scope and status, from whoever runs the loco, 4 times a second (the PC view has no Sim)
(function (D) {
  const num = (v) => typeof v === 'number' && Number.isFinite(v);
  const okBox = (b) => !!b && typeof b === 'object' && ['cx', 'cy', 'hx', 'hy'].every((k) => num(b[k])) && ['ang', 'hz', 'z0'].every((k) => b[k] === undefined || num(b[k]));
  const okRug = (r) => !!r && typeof r === 'object' && Array.isArray(r.pts) && r.pts.length >= 3 && r.pts.length <= 400 && r.pts.every((p) => Array.isArray(p) ? num(p[0]) && num(p[1]) : !!p && num(p.x) && num(p.y));
  const okId = (id) => typeof id === 'string' && id.length > 0 && id.length <= 64;
  const strs = (a) => Array.isArray(a) && a.length <= 12 && a.every((t) => typeof t === 'string' && t.length <= 200);
  const okStatus = (s) => !!s && typeof s === 'object' && typeof s.text === 'string' && strs(s.lines || []) && strs(s.log || []);
  const okPts = (p) => Array.isArray(p) && p.length <= 600 && p.every((q) => !!q && num(q.x0) && num(q.x1) && num(q.x2) && num(q.y));

  const okXY = (p) => Array.isArray(p) && p.length === 2 && num(p[0]) && num(p[1]) && Math.abs(p[0]) < 1000 && Math.abs(p[1]) < 1000;
  const okXYH = (p) => Array.isArray(p) && p.length === 3 && okXY(p.slice(0, 2)) && num(p[2]) && Math.abs(p[2]) < 10;
  const okPv = (v) => v === null || (!!v && typeof v === 'object' && (Array.isArray(v.path) ? v.path.length <= 260 && v.path.every(okXY)
    : ['cx', 'cy', 'hx', 'hy', 'ang', 'hz'].every((k) => num(v[k]))));

  function init(doc) { doc.marks = new Map(); doc.net = null; doc.board = null; doc.scope = null; doc.say = null; doc.aims = {}; }

  const KINDS = {
    'mark+': { keep: (e) => ({ key: `mark:${e.id}` }), apply(S, e) {
      if (!okId(e.id) || !(okBox(e.box) || okRug(e.rug))) return;
      S.doc.marks.set(e.id, e.box ? { id: e.id, box: e.box } : { id: e.id, rug: e.rug }); S.notify('marks');
    } },
    'mark-': { keep: (e) => ({ key: `mark:${e.id}`, drop: true }), apply(S, e) { if (S.doc.marks.delete(e.id)) S.notify('marks'); } },
    net: { keep: () => ({ key: 'net' }), apply(S, e) {
      if (typeof e.name !== 'string' || !/^[\w.-]{1,80}\.json$/.test(e.name) || e.name.startsWith('.')) return;
      S.doc.net = { name: e.name }; S.notify('net', S.doc.net);
    } },
    board: { keep: () => ({ key: 'board' }), apply(S, e) {
      if (![e.x, e.y, e.h, e.yaw].every(num) || Math.abs(e.x) > 1000 || Math.abs(e.y) > 1000 || e.h < 0 || e.h > 3) return;
      S.doc.board = { x: e.x, y: e.y, h: e.h, yaw: e.yaw }; S.notify('board', S.doc.board);
    } },
    scope: { keep: () => ({ key: 'scope' }), apply(S, e) {
      if (!okPts(e.pts) || !okStatus(e.status)) return;
      S.doc.scope = { pts: e.pts, status: e.status }; S.notify('scope');
    } },
    aim: { keep: (e) => ({ key: `aim:${e.slot}` }), apply(S, e, from) {
      const slot = Number.isInteger(from) ? from : e.slot;
      if (!Number.isInteger(slot) || !num(e.at) || !(e.to === null || okXY(e.to) || okXYH(e.to)) || !(e.from === null || okXYH(e.from)) || !okPv(e.pv === undefined ? null : e.pv)) return;
      S.doc.aims[slot] = { slot, at: e.at, from: e.from, to: e.to, down: !!e.down, pv: e.pv || null };
    } },
    // what the panel's banner says (a press, Loco here, a ball), for everybody: at is the server's clock when it was said
    say: { keep: () => ({ key: 'say' }), apply(S, e) {
      if (typeof e.text !== 'string' || e.text.length > 120 || !num(e.at)) return;
      S.doc.say = { text: e.text, at: e.at }; S.notify('say');
    } },
  };
  const SAY_MS = 1800, AIM_MS = 1500;
  // the other players' pointers to draw at serverNow (ms): fresh ones that aim somewhere
  const aims = (doc, serverNow, me) => Object.values(doc.aims || {}).filter((a) => a.slot !== me && a.to && num(serverNow) && serverNow - a.at < AIM_MS && serverNow - a.at > -AIM_MS);
  // the banner to show at serverNow (ms), or null when nothing was said lately
  const saying = (doc, serverNow) => (doc.say && num(serverNow) && serverNow - doc.say.at >= -500 && serverNow - doc.say.at < SAY_MS ? doc.say : null);

  // the marks in this headset's floor plan, and a key that changes when they or the frame change (a new line-up moves them)
  const C = () => (typeof module !== 'undefined' ? require('./mr/index.js') : globalThis.NUDGY).mr.capture;
  function marksKey(doc, frame) {
    const f = frame ? [frame.x, frame.y, frame.yaw, frame.z || 0].map((v) => +(+v || 0).toFixed(5)).join(',') : 'none';
    return `${f}|${JSON.stringify([...doc.marks.values()])}`;
  }
  function marksLocal(doc, frame) {
    const boxes = [], rugs = [];
    for (const m of doc.marks.values()) (m.box ? boxes : rugs).push(Object.assign(C().shapeFromCommon(frame || null, m.box || m.rug), { id: m.id }));
    return { boxes, rugs };
  }

  // the event that changes a rug's type: its mark+ again, whole (null: no such rug)
  function retype(doc, id, type) {
    const m = doc.marks.get(id);
    return m && m.rug && typeof type === 'string' ? { k: 'mark+', id, rug: Object.assign({}, m.rug, { type }) } : null;
  }

  // How far the panel leans back (rad, + = its face looks up): to face the eyes of a 178 cm player (eyes at 167 cm) standing 60 cm in front of
  // it, never more than 60 degrees either way (Marek, 2026-12-03). It is worked out from the height, so every page draws the same angle.
  const EYE = 1.67, VIEW = 0.6, TILT_MAX = Math.PI / 3;
  const tilt = (h) => Math.max(-TILT_MAX, Math.min(TILT_MAX, Math.atan2(EYE - h, VIEW)));
  // Where the panel is drawn: the Document's place, else 0.8 m ahead of the first player at chest height facing them, else a fixed place.
  function boardPose(doc, firstHead) {
    const b = doc && doc.board;
    if (b && [b.x, b.y, b.h, b.yaw].every(num)) return { x: b.x, y: b.y, h: b.h, yaw: b.yaw, pitch: tilt(b.h) };
    if (Array.isArray(firstHead) && firstHead.every(num)) {
      const [x, y, th] = firstHead;
      return { x: x + 0.8 * Math.cos(th), y: y + 0.8 * Math.sin(th), h: 1.25, yaw: th + Math.PI, pitch: tilt(1.25) };
    }
    return { x: 0.8, y: 0, h: 1.25, yaw: Math.PI, pitch: tilt(1.25) };
  }
  // The way a hand points on the floor plan (rad): from the wrist to the middle knuckle (WebXR joints 0 and 11), or null when the hand
  // points almost straight up or down (then the heading means nothing).
  function handYaw(j) {
    if (!Array.isArray(j) || j.length !== 25 || !j[0] || !j[11]) return null;
    const dx = j[11][0] - j[0][0], dy = j[11][1] - j[0][1];
    return Math.hypot(dx, dy) >= 0.03 ? Math.atan2(dy, dx) : null;
  }

  // Carrying the panel with this page's own hands: a pinch that starts on its title bar or on the handle under it takes it (a fist does not:
  // Marek, 2026-12-03, "annoying and not intuitive"); it keeps its offset from the hand, turns about the hand as much as the hand turns,
  // goes up and down with it, and leans back by its height (tilt).
  // update(grips, pose, onBoard, now) -> { pose, send } while a hand holds it (send: at most every 100 ms, and on release), else null.
  // grips: [{ id, kind: 'pinch' | 'fist' | null, start, end, at: [x, y, z], yaw (handYaw, or null) }]; onBoard(at) -> 'title' | 'handle' | 'body' | null.
  const wrapPi = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  class Carry {
    constructor() { this.g = null; this.sentAt = -1e9; }
    update(grips, pose, onBoard, now) {
      if (!this.g) {
        for (const q of grips) {
          if (!q.start || q.kind !== 'pinch') continue;
          const where = onBoard(q.at);
          if (where !== 'title' && where !== 'handle') continue;
          this.g = { id: q.id, off: [pose.x - q.at[0], pose.y - q.at[1]], yaw0: pose.yaw, hy0: num(q.yaw) ? q.yaw : null, h0: pose.h, hz0: q.at[2], turn: 0 };
          break;
        }
        if (!this.g) return null;
      }
      const g = this.g, q = grips.find((x) => x.id === g.id);
      if (!q) { this.g = null; return { pose, send: true }; }
      if (num(q.yaw)) { if (g.hy0 === null) g.hy0 = q.yaw - g.turn; g.turn = wrapPi(q.yaw - g.hy0); }
      const c = Math.cos(g.turn), s = Math.sin(g.turn), o = [g.off[0] * c - g.off[1] * s, g.off[0] * s + g.off[1] * c];
      const h = Math.max(0.2, Math.min(2.5, g.h0 + q.at[2] - g.hz0)), next = { x: q.at[0] + o[0], y: q.at[1] + o[1], h, yaw: wrapPi(g.yaw0 + g.turn), pitch: tilt(h) };
      if (q.end || !q.kind) { this.g = null; this.sentAt = now; return { pose: next, send: true }; }
      const send = now - this.sentAt >= 100; if (send) this.sentAt = now;
      return { pose: next, send };
    }
  }

  Object.assign(D, { KINDS, init, aims, AIM_MS, retype, boardPose, tilt, handYaw, Carry, saying, SAY_MS, marksKey, marksLocal });
})(typeof module !== 'undefined' ? module.exports : (globalThis.NUDGY_APP = globalThis.NUDGY_APP || {}));
