// Session counters for the mixed-reality page: what the controller did against what the ground-truth teacher says it
// should have done. The counting itself is core/metrics.js `evaluate`, the same code the test suite and the docs use;
// this file only feeds it the live records. No THREE and no DOM.
(function (N) {
  const SETTLE = 1.6;      // s: an event is counted once its whole judging window has passed
  const MAX_RECS = 360000; // one hour at 100 Hz, then the counters start again
  const CAUSE = { crash: 'hit something', lift: 'picked up', hold: 'held', timeout: 'run timeout', push: 'pushed' };

  class Stats {
    constructor() { this.reset(); }
    reset() {
      this.recs = []; this.nEvents = null; this.prevDrive = 0; this.open = null; this.lastStop = null; this.log = [];
      this.starts = 0; this._cache = null; this._cacheN = -1; this.t0 = 0;
    }
    _say(t, s) { this.log.unshift(`${t.toFixed(1).padStart(6)} s  ${s}`); if (this.log.length > 8) this.log.pop(); }

    // rec: what Loop.step() returned; teacher: the shadow N.Teacher that saw the same period.
    step(rec, teacher) {
      if (this.recs.length >= MAX_RECS || (this.recs.length && rec.t - this.t0 < this.recs[this.recs.length - 1].t)) this.reset();
      const ev = teacher.events;
      // metrics.evaluate indexes records by time from 0.01 s, so the counters keep their own clock from the reset on;
      // what the teacher said before the reset is not theirs
      if (!this.recs.length) { this.t0 = rec.t - 0.01; if (this.nEvents === null) this.nEvents = ev.length; }
      this.recs.push({ t: rec.t - this.t0, u: rec.uNext, mode: teacher.mode, override: rec.override, asleep: rec.asleep });
      const drive = rec.uNext > 0 ? 1 : rec.uNext < 0 ? -1 : 0;
      if (ev.length < this.nEvents) this.nEvents = 0;
      for (; this.nEvents < ev.length; this.nEvents++) {
        const e = ev[this.nEvents];
        if (e.type === 'start') this._say(rec.t, `should drive ${e.dir > 0 ? 'forward' : 'backward'} (pushed)`);
        else { this._say(rec.t, `should stop (${CAUSE[e.cause] || e.cause})`); this.open = this.prevDrive !== 0 || drive !== 0 ? { onset: e.onset, cause: e.cause } : null; }
      }
      if (this.prevDrive !== 0 && drive === 0) {
        if (this.open) { const lat = Math.max(0, rec.t - this.open.onset); this.lastStop = { cause: this.open.cause, latency: lat }; this._say(rec.t, `stopped ${(lat * 1000).toFixed(0)} ms after: ${CAUSE[this.open.cause] || this.open.cause}`); this.open = null; }
        else if (rec.override !== 'none') this._say(rec.t, `supervisor: ${rec.override}`);
        else this._say(rec.t, 'stopped');
      }
      if (this.prevDrive === 0 && drive !== 0) { this.starts++; this._say(rec.t, `drives ${drive > 0 ? 'forward' : 'backward'}`); }
      this.prevDrive = drive;
      this._teacher = teacher;
    }

    // Counted by metrics.evaluate over the session so far; re-evaluated at most twice a second.
    get counts() {
      const n = this.recs.length;
      if (this._cache && n - this._cacheN < 50) return this._cache;
      const now = n ? this.recs[n - 1].t : 0;
      const t0 = this.t0;
      const events = !this._teacher ? [] : this._teacher.events.filter((e) => (e.onset !== undefined && e.onset !== null ? e.onset : e.t) > t0 && e.t - t0 + SETTLE <= now)
        .map((e) => Object.assign({}, e, { t: e.t - t0, onset: e.onset - t0 }));
      const m = n ? N.metrics.evaluate({ recs: this.recs, events }) : { stopLat: [], stopMissed: 0, missedPush: 0, falseStarts: 0, falseStops: 0, pushes: 0, driveMin: 0 };
      const lat = m.stopLat.slice().sort((a, b) => a - b);
      this._cache = { starts: this.starts, pushes: m.pushes, missedPushes: m.missedPush, stops: m.stopLat.length, stopMissed: m.stopMissed,
        stopMedian: lat.length ? lat[lat.length >> 1] : null, falseStops: m.falseStops, falseStarts: m.falseStarts, driveMin: m.driveMin };
      this._cacheN = n;
      return this._cache;
    }
  }

  N.mr = N.mr || {};
  N.mr.Stats = Stats;
})(typeof module !== 'undefined' ? (module.exports = require('../core/ns.js')) : (globalThis.NUDGY = globalThis.NUDGY || {}));
