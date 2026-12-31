// Moving the virtual table with fists (Setup): a fist that closes inside the table takes it. One fist moves it; with a second one it also turns,
// as the line between the two hands does. Anybody's hands count, also one hand of each of two players. The page whose own fist took it first works
// out where it is, draws it there at once and tells the host, which passes it on to everybody (Rule 1); it is the table's new place when let go.
// No THREE and no DOM.
//   const d = new TableDrag();  d.update(table, fists) -> { cx, cy, ang } while it is held, else null
//     fists: [{ id, at: [x, y, z] (common frame), start (it closed just now), mine (a hand of this page's player) }]
//   d.done -> the place it was let go at, once
(function (T) {
  const REACH = { side: 0, under: 0.2, over: 0.15 };                       // how far outside the table's edge, under its top and over it a fist still takes it: really inside it
  function inside(t, p) {
    const c = Math.cos(t.ang), s = Math.sin(t.ang), x = p[0] - t.cx, y = p[1] - t.cy;
    return Math.abs(x * c + y * s) <= t.hx + REACH.side && Math.abs(-x * s + y * c) <= t.hy + REACH.side && p[2] > t.z - REACH.under && p[2] < t.z + REACH.over;
  }
  class TableDrag {
    constructor() { this.hands = []; this.pose = null; this.done = null; }
    // where the hands hold the table is taken anew whenever a hand comes or goes, so it never jumps
    _hold(fists) { this.from = Object.assign({}, this.pose); this.at0 = this.hands.map((id) => fists.find((f) => f.id === id).at.slice()); }
    update(table, fists) {
      const here = (id) => fists.some((f) => f.id === id);
      if (!table || !table.virtual) { this.hands = []; this.pose = null; return null; }
      const kept = this.hands.filter(here), at = Object.assign({}, table, this.pose);
      const more = fists.filter((f) => f.start && !kept.includes(f.id) && (kept.length || f.mine) && inside(at, f.at)).map((f) => f.id);
      const now = kept.concat(more).slice(0, 2);
      if (!now.length) { if (this.pose) { this.done = this.pose; this.pose = null; } this.hands = []; return null; }
      if (now.join() !== this.hands.join()) { if (!this.pose) this.pose = { cx: table.cx, cy: table.cy, ang: table.ang }; this.hands = now; this._hold(fists); }
      const p = now.map((id) => fists.find((f) => f.id === id).at), a = this.at0, mid = (q) => (q.length > 1 ? [(q[0][0] + q[1][0]) / 2, (q[0][1] + q[1][1]) / 2] : q[0]);
      const m0 = mid(a), m = mid(p);
      let turn = 0;
      if (p.length > 1 && Math.hypot(a[1][0] - a[0][0], a[1][1] - a[0][1]) > 0.05) turn = Math.atan2(p[1][1] - p[0][1], p[1][0] - p[0][0]) - Math.atan2(a[1][1] - a[0][1], a[1][0] - a[0][0]);
      const c = Math.cos(turn), s = Math.sin(turn), dx = this.from.cx - m0[0], dy = this.from.cy - m0[1];
      this.pose = { cx: m[0] + dx * c - dy * s, cy: m[1] + dx * s + dy * c, ang: this.from.ang + turn };
      return this.pose;
    }
    take() { const d = this.done; this.done = null; return d; }
  }
  Object.assign(T, { TableDrag, insideTable: inside });
})(typeof module !== 'undefined' ? module.exports : (globalThis.TUMBLE = globalThis.TUMBLE || {}));
