// The page's side of a body the host simulates (apps/jenga, apps/tumblekeep): the host's states with the time they were taken (its clock
// turned into ours: the smallest arrival-minus-clock of the last 2 to 4 s, the packet that came quickest), and `at(nowMs)` the state as it
// was `delay` ms ago, between the two around then (`blend(a, b, f)`, the app's own). No THREE and no DOM.
//   const s = new M.stream.Stream(60, blend); body adapter apply: (d, info) => s.feed(d, info); each frame: s.at(performance.now())
(function (M) {
  class Stream {
    constructor(delay = 60, blend = (a, b) => b) { this.delay = delay; this.blend = blend; this.buf = []; this.clk = { cur: null, prev: null, at: 0 }; this.count = 0; }
    hostTime(clock, nowMs) {
      const c = this.clk, d = nowMs - clock;
      if (nowMs - c.at > 2000) { c.prev = c.cur; c.cur = null; c.at = nowMs; }
      if (c.cur === null || d < c.cur) c.cur = d;
      return clock + Math.min(c.cur, c.prev === null ? Infinity : c.prev);
    }
    // data: the unpacked state; info: body.js apply's { clock, now, first }
    feed(data, info) {
      if (info.first) this.buf = [];
      const t = this.hostTime(info.clock, info.now);
      if (this.buf.length && t <= this.buf[this.buf.length - 1].t) return false;
      this.buf.push({ t, data });
      if (this.buf.length > 14) this.buf.shift();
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
      return this.blend(x.data, y.data, (T - x.t) / (y.t - x.t));
    }
  }
  M.stream = { Stream };
})(typeof module !== 'undefined' ? (module.exports = require('./ns.js')) : (globalThis.MUMR = globalThis.MUMR || {}));
