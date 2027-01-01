// What hands do to tables on the Tables page (logic.js tablesBoard; the host refuses it anywhere else, referee.js). Two things, no THREE and no DOM:
// The virtual table in fists: a fist that closes inside the table takes it. One fist moves it; with a second one it also turns, as the line between the
// two hands does, and grows or shrinks as they go apart or together. Anybody's hands count, also one hand of each of two players. The page whose own
// fist took it first works out where it is, draws it there at once and tells the host, which passes it on to everybody (Rule 1); it is the table's new
// place and size when let go.
//   const d = new TableDrag();  d.update(table, fists, min) -> { cx, cy, ang, hx, hy, z } while it is held, else null
//     fists: [{ id, at: [x, y, z] (common frame), start (it closed just now), mine (a hand of this page's player) }]; min: { l, w } the map's (maps.js minTable)
//   d.take() -> the place it was let go at, once
// Picking a real table: point at it, then pinch or pull the trigger.
//   const p = new TablePick();  p.update({ open, tables, slabs, over }, hands, nowMs) -> { ask: a table's id or null, pointed: Set of ids }
//   p.see(s, room, slabs, gestures, nowMs, { toCommon, mine }) -> that and `tables`, from the shared state, the server's room and everybody's gestures (the engine's grab.js): what a player's page calls, and the PC view, which has no hands (Rule 1)
//     toCommon: from the page's own floor plan (left out: they are in the common frame); mine(id): a hand of this page's player
//     open: the Tables page is; slabs: the boards, { x, y, h, yaw, pitch, w, tall }; over: the virtual table, or null; hands: [{ id, mine, start (a pinch began), at, point: { from, dir } }]
(function (T) {
  const node = typeof module !== 'undefined', MP = node ? require('./maps.js') : T, M = node ? require('../../engine/client/index.js') : globalThis.MUMR;
  const REACH = { side: 0, under: 0.2, over: 0.15 };                       // how far outside the table's edge, under its top and over it a fist still takes it: really inside it
  const SLACK = 0.05;                                                      // (m: hands that only turn the table are never just as far apart; it keeps its size that far)
  const SOON = 600, NEAR = 0.15;                                           // ms from pointing to the pinch; m from a board within which a hand means the board
  function inside(t, p) {
    const c = Math.cos(t.ang), s = Math.sin(t.ang), x = p[0] - t.cx, y = p[1] - t.cy;
    return Math.abs(x * c + y * s) <= t.hx + REACH.side && Math.abs(-x * s + y * c) <= t.hy + REACH.side && p[2] > t.z - REACH.under && p[2] < t.z + REACH.over;
  }
  class TableDrag {
    constructor() { this.hands = []; this.pose = null; this.done = null; }
    // where the hands hold the table is taken anew whenever a hand comes or goes, so it never jumps
    _hold(fists) { this.from = Object.assign({}, this.pose); this.at0 = this.hands.map((id) => fists.find((f) => f.id === id).at.slice()); }
    update(table, fists, min = { l: 0, w: 0 }) {
      const here = (id) => fists.some((f) => f.id === id);
      if (!table || !table.virtual) { this.hands = []; this.pose = null; return null; }
      const kept = this.hands.filter(here), at = Object.assign({}, table, this.pose);
      const more = fists.filter((f) => f.start && !kept.includes(f.id) && (kept.length || f.mine) && inside(at, f.at)).map((f) => f.id);
      const now = kept.concat(more).slice(0, 2);
      if (!now.length) { if (this.pose) { this.done = this.pose; this.pose = null; } this.hands = []; return null; }
      if (now.join() !== this.hands.join()) { if (!this.pose) this.pose = { cx: table.cx, cy: table.cy, ang: table.ang, hx: table.hx, hy: table.hy, z: table.z }; this.hands = now; this._hold(fists); }
      const p = now.map((id) => fists.find((f) => f.id === id).at), a = this.at0, mid = (q) => (q.length > 1 ? [(q[0][0] + q[1][0]) / 2, (q[0][1] + q[1][1]) / 2] : q[0]);
      const m0 = mid(a), m = mid(p), { hx, hy } = this.from;
      let turn = 0, k = 1;
      if (p.length > 1) {
        const apart = (q) => Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]), was = apart(a), by = apart(p) - was;
        if (was > 0.05) {
          turn = Math.atan2(p[1][1] - p[0][1], p[1][0] - p[0][0]) - Math.atan2(a[1][1] - a[0][1], a[1][0] - a[0][0]);
          k = Math.max(min.l / 2 / hx, min.w / 2 / hy, Math.min(MP.MAX_TABLE.l / 2 / hx, MP.MAX_TABLE.w / 2 / hy, 1 + (Math.sign(by) * Math.max(0, Math.abs(by) - SLACK)) / was));
        }
      }
      const c = Math.cos(turn) * k, s = Math.sin(turn) * k, dx = this.from.cx - m0[0], dy = this.from.cy - m0[1];
      this.pose = { cx: m[0] + dx * c - dy * s, cy: m[1] + dx * s + dy * c, ang: this.from.ang + turn, hx: hx * k, hy: hy * k, z: this.from.z };
      return this.pose;
    }
    take() { const d = this.done; this.done = null; return d; }
  }

  // ---- the boards, as what a hand or a pointing ray meets: a point in a slab's own directions (right, up, out of its front)
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const axes = (b) => { const c = Math.cos(b.yaw), s = Math.sin(b.yaw), cp = Math.cos(b.pitch || 0), sp = Math.sin(b.pitch || 0); return [[-s, c, 0], [-c * sp, -s * sp, cp], [c * cp, s * cp, sp]]; };
  const local = (p, b) => { const d = [p[0] - b.x, p[1] - b.y, p[2] - b.h]; return axes(b).map((u) => dot(d, u)); };
  function nearSlab(p, b) { const [x, y, z] = local(p, b); return Math.hypot(Math.max(0, Math.abs(x) - b.w / 2), Math.max(0, Math.abs(y) - b.tall / 2), z) < NEAR; }
  // how far along dir a ray meets a slab, or null
  function meets(b, from, dir) { const [x, y, z] = local(from, b), [u, v, w] = axes(b).map((e) => dot(dir, e)), k = -z / w; return k > 0 && Math.abs(x + u * k) <= b.w / 2 && Math.abs(y + v * k) <= b.tall / 2 ? k : null; }
  const tablesOpen = (s) => !!s && s.phase === 'setup' && s.page === 'tables';
  class TablePick {
    constructor() { this.aimed = new Map(); }                              // hand id -> { id, at }: the table it pointed at last, and when
    update({ open, tables, slabs, over }, hands, now) {
      const pointed = new Set(); let ask = null;
      if (!open) { this.aimed.clear(); return { ask, pointed }; }
      for (const h of hands) {
        if (h.point) {
          const { from, dir } = h.point, t = M.room.rayTable(tables.concat(over || []), from, dir), k = t && (t.z - from[2]) / dir[2];
          if (slabs.some((b) => nearSlab(from, b)) || (t && (t === over || slabs.some((b) => { const q = meets(b, from, dir); return q !== null && q < k; })))) this.aimed.delete(h.id); else if (t) { pointed.add(t.id); this.aimed.set(h.id, { id: t.id, at: now }); }
        }
        const last = this.aimed.get(h.id);
        if (!h.start || !last) continue;
        this.aimed.delete(h.id); if (h.mine && now - last.at < SOON && !slabs.some((b) => nearSlab(h.at, b))) ask = last.id;
      }
      return { ask, pointed };
    }
    see(s, room, slabs, gestures, now, { toCommon = (p) => p, mine = () => false } = {}) {
      const open = tablesOpen(s), tables = open ? M.room.tables(room, MP.minTable(s.map)) : [], hands = gestures.map((g) => {
        const from = g.point && toCommon(g.point.from), tip = g.point && toCommon(g.point.from.map((v, i) => v + g.point.dir[i]));
        return { id: g.id, mine: mine(g.id), start: g.kind === 'pinch' && g.start && !!g.at, at: g.at && toCommon(g.at), point: g.point && { from, dir: tip.map((v, i) => v - from[i]) } };
      });
      return Object.assign(this.update({ open, tables, slabs, over: s && s.table && s.table.virtual ? s.table : null }, hands, now), { tables });
    }
  }
  // where the general board stands beside a table: [x, y]; and how far a point is from a table's edge (0: over it)
  const boardAt = (t) => { const y = -(t.hy + 0.3); return [t.cx - y * Math.sin(t.ang), t.cy + y * Math.cos(t.ang)]; };
  function tableGap(t, p) { const c = Math.cos(t.ang), s = Math.sin(t.ang), x = p[0] - t.cx, y = p[1] - t.cy; return Math.hypot(Math.max(0, Math.abs(x * c + y * s) - t.hx), Math.max(0, Math.abs(-x * s + y * c) - t.hy)); }
  Object.assign(T, { TableDrag, TablePick, tablesOpen, insideTable: inside, nearSlab, boardAt, tableGap });
})(typeof module !== 'undefined' ? module.exports : (globalThis.TUMBLE = globalThis.TUMBLE || {}));
