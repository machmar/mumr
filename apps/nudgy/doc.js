// Nudgy's Document: what the server keeps for everybody, as engine Session kinds (spec 5, 6.1), and carrying the shared panel. No THREE and
// no DOM; the page loads it into window.NUDGY_APP, the tests require it. Everything is in the common frame.
//   mark+  { id, box } | { id, rug }   a mark made by hand (Project2 shared.js: a box the loco crashes into, or a rug with its floor type)
//   mark-  { id }                      taken away. A rug's type changed: the whole mark+ again with the same key (retype), so that a
//                                      joiner gets the new type (Project2's mark~ was not kept by the server's key)
//   net    { name }                    the trained network everybody drives with: a file in networks/ that every page fetches itself
//   board  { x, y, h, yaw }            where the shared panel stands (h: its middle above the common floor; yaw: the way it faces)
//   scope  { pts, status }             the panel's scope and status, from whoever runs the loco, 4 times a second (the PC view has no Sim)
(function (D) {
  const num = (v) => typeof v === 'number' && Number.isFinite(v);
  const okBox = (b) => !!b && typeof b === 'object' && num(b.cx) && num(b.cy);
  const okRug = (r) => !!r && typeof r === 'object' && Array.isArray(r.pts) && r.pts.length >= 3;
  const okId = (id) => typeof id === 'string' && id.length > 0 && id.length <= 64;

  function init(doc) { doc.marks = new Map(); doc.net = null; doc.board = null; doc.scope = null; }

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
      if (!Array.isArray(e.pts) || e.pts.length > 600) return;
      S.doc.scope = { pts: e.pts, status: e.status && typeof e.status === 'object' ? e.status : null }; S.notify('scope');
    } },
  };

  // the event that changes a rug's type: its mark+ again, whole (null: no such rug)
  function retype(doc, id, type) {
    const m = doc.marks.get(id);
    return m && m.rug && typeof type === 'string' ? { k: 'mark+', id, rug: Object.assign({}, m.rug, { type }) } : null;
  }

  // Where the panel is drawn: the Document's place, else 0.8 m ahead of the first player at chest height facing them, else a fixed place.
  function boardPose(doc, firstHead) {
    const b = doc && doc.board;
    if (b && [b.x, b.y, b.h, b.yaw].every(num)) return { x: b.x, y: b.y, h: b.h, yaw: b.yaw, pitch: 0 };
    if (Array.isArray(firstHead) && firstHead.every(num)) {
      const [x, y, th] = firstHead;
      return { x: x + 0.8 * Math.cos(th), y: y + 0.8 * Math.sin(th), h: 1.25, yaw: th + Math.PI, pitch: 0 };
    }
    return { x: 0.8, y: 0, h: 1.25, yaw: Math.PI, pitch: 0 };
  }

  // Carrying the panel with this page's own hands (as apps/lookout/app.js carry): a pinch that starts on its title bar, or a fist that
  // starts anywhere on it, takes it; it keeps its offset from the hand, turns as much as the hand turns, and goes up and down with it.
  // update(grips, pose, onBoard, now) -> { pose, send } while a hand holds it (send: at most every 100 ms, and on release), else null.
  // grips: [{ id, kind: 'pinch' | 'fist' | null, start, end, at: [x, y, z], yaw (the hand's heading, or null) }]; onBoard(at) -> 'title' | 'body' | null.
  const wrapPi = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  class Carry {
    constructor() { this.g = null; this.sentAt = -1e9; }
    update(grips, pose, onBoard, now) {
      if (!this.g) {
        for (const q of grips) {
          if (!q.start || !(q.kind === 'pinch' || q.kind === 'fist')) continue;
          const where = onBoard(q.at);
          if (!(where === 'title' || (q.kind === 'fist' && where === 'body'))) continue;
          this.g = { id: q.id, off: [pose.x - q.at[0], pose.y - q.at[1]], yaw0: pose.yaw, hy0: num(q.yaw) ? q.yaw : null, h0: pose.h, hz0: q.at[2], turn: 0 };
          break;
        }
        if (!this.g) return null;
      }
      const g = this.g, q = grips.find((x) => x.id === g.id);
      if (!q) { this.g = null; return { pose, send: true }; }
      if (num(q.yaw)) { if (g.hy0 === null) g.hy0 = q.yaw - g.turn; g.turn = wrapPi(q.yaw - g.hy0); }
      const c = Math.cos(g.turn), s = Math.sin(g.turn), o = [g.off[0] * c - g.off[1] * s, g.off[0] * s + g.off[1] * c];
      const next = { x: q.at[0] + o[0], y: q.at[1] + o[1], h: Math.max(0.2, Math.min(2.5, g.h0 + q.at[2] - g.hz0)), yaw: wrapPi(g.yaw0 + g.turn), pitch: 0 };
      if (q.end || !q.kind) { this.g = null; this.sentAt = now; return { pose: next, send: true }; }
      const send = now - this.sentAt >= 100; if (send) this.sentAt = now;
      return { pose: next, send };
    }
  }

  Object.assign(D, { KINDS, init, retype, boardPose, Carry });
})(typeof module !== 'undefined' ? module.exports : (globalThis.NUDGY_APP = globalThis.NUDGY_APP || {}));
