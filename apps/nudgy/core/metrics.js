// Metrics: run a controller through episodes with a "shadow" teacher (which sees the ground truth and says what
// should happen), then compare. "Driving" = the supervisor's output for the next period is non-zero.
//   stop latency   : physical event onset (wall contact, lift, hand hold) -> controller output becomes 0
//   missed push    : the teacher starts, the controller does not drive that way within 0.5 s
//   false start    : controller drives while the teacher is idle (outside the tolerance windows around events)
//   false stop     : controller stops while the teacher drives (after the soft start, outside tolerance windows)
// Thresholds below are the pass criteria the docs quote.
(function (N) {
  const THRESHOLDS = { stopP95: 0.20, missedPush: 0.05, falseStartsPerMin: 1.0, falseStopsPerMin: 0.5 };

  // Run one episode. ctrl may be null to let the teacher drive. Returns per-period records + teacher events.
  // opts.watch (optional): {start(kind, script, P), step(r, loop, teacherCommand)} sees the episode as it runs
  // (the viewer's training view); opts.kind labels it ('teacher' | 'network' | 'forced' | 'test').
  function runEpisode(script, P, rng, ctrl, opts = {}) {
    const teacher = new N.Teacher(opts.teacher || {});
    const actor = ctrl || teacher;
    const wrap = {
      reset() { if (ctrl && ctrl.reset) ctrl.reset(); teacher.reset(); },
      act(x, xq, truth, t) {
        const ut = teacher.act(x, xq, truth, t);
        const u = actor === teacher ? ut : actor.act(x, xq, truth, t);
        wrap.lastTeacher = ut; wrap.lastMode = teacher.mode; wrap.lastDir = teacher.dir;
        return u;
      },
    };
    const L = N.scenarios.build(script, P, rng, wrap, opts.sup);
    const W = opts.watch;
    if (W) W.start(opts.kind || 'episode', script, P);
    const n = Math.round(script.duration * 100);
    const recs = new Array(n);
    for (let k = 0; k < n; k++) {
      wrap.lastTeacher = 0; wrap.lastMode = teacher.mode; wrap.lastDir = teacher.dir;
      const r = L.step();
      if (W) W.step(r, L, wrap.lastTeacher);
      recs[k] = { t: r.t, u: r.uNext, uNN: r.dutyNN, ut: wrap.lastTeacher, mode: wrap.lastMode, dir: wrap.lastDir,
        x: r.x, xq: r.xq, asleep: r.asleep, override: r.override, truth: r.truth, raw: r.raw, vcc: r.vcc,
        uApplied: r.uApplied, dutyApplied: r.dutyApplied };
    }
    return { recs, events: teacher.events.slice(), loop: L };
  }

  // Evaluate one episode's records against the teacher events.
  function evaluate(ep) {
    const { recs, events } = ep;
    const drv = (r) => (r.u > 0 ? 1 : r.u < 0 ? -1 : 0);
    const out = { stopLat: [], stopMissed: 0, stopCauses: {}, pushes: 0, missedPush: 0, wrongDir: 0,
      falseStarts: 0, falseStops: 0, idleMin: 0, driveMin: 0, startLat: [], supervisorRefused: 0 };
    const tolerant = new Array(recs.length).fill(false);
    const idxAt = (t) => Math.max(0, Math.min(recs.length - 1, Math.round(t * 100) - 1));
    for (const e of events) {
      if (e.type === 'start') {
        const i0 = idxAt(e.t - 0.3), i1 = idxAt(e.t + 0.5);
        // pushes the supervisor refused (low battery, latched cut-off) are not the controller's misses
        let sup = false;
        for (let i = i0; i <= i1; i++) if (recs[i].override !== 'none' && recs[i].override !== 'sleep') sup = true;
        for (let i = i0; i <= idxAt(e.t + 0.8); i++) tolerant[i] = true;
        if (sup) { out.supervisorRefused++; continue; }
        out.pushes++;
        let ok = false;
        for (let i = i0; i <= i1; i++) {
          if (drv(recs[i]) === e.dir) { ok = true; out.startLat.push(recs[i].t - e.t); break; }
          if (drv(recs[i]) === -e.dir) { out.wrongDir++; break; }
        }
        if (!ok) out.missedPush++;
      } else if (e.type === 'stop') {
        const iOn = idxAt(e.onset);
        for (let i = idxAt(e.onset - 0.1); i <= idxAt(e.t + 1.0); i++) tolerant[i] = true;
        if (e.cause === 'timeout') continue;
        // only meaningful if the controller was driving when the event began
        if (drv(recs[iOn]) === 0) continue;
        let lat = null;
        for (let i = iOn; i < recs.length && recs[i].t <= e.onset + 1.5; i++) if (drv(recs[i]) === 0) { lat = recs[i].t - e.onset; break; }
        out.stopCauses[e.cause] = out.stopCauses[e.cause] || [];
        if (lat === null) { out.stopMissed++; out.stopLat.push(1.5); out.stopCauses[e.cause].push(1.5); }
        else { out.stopLat.push(lat); out.stopCauses[e.cause].push(lat); }
      }
    }
    // false starts / stops, counted as onsets of segments >= 0.1 s outside the tolerance windows
    let segF = 0, segS = 0;
    for (let i = 0; i < recs.length; i++) {
      const r = recs[i];
      if (r.asleep) { segF = 0; segS = 0; continue; }
      const teacherDrives = r.mode === 'DRIVE';
      if (teacherDrives) out.driveMin += 0.01 / 60; else out.idleMin += 0.01 / 60;
      if (tolerant[i]) { segF = 0; segS = 0; continue; }
      if (!teacherDrives && drv(r) !== 0) { if (++segF === 10) out.falseStarts++; } else segF = 0;
      if (teacherDrives && drv(r) === 0 && r.override === 'none') { if (++segS === 10) out.falseStops++; } else segS = 0;
    }
    return out;
  }

  function merge(list) {
    const m = { stopLat: [], stopMissed: 0, stopCauses: {}, pushes: 0, missedPush: 0, wrongDir: 0, falseStarts: 0,
      falseStops: 0, idleMin: 0, driveMin: 0, startLat: [], supervisorRefused: 0 };
    for (const o of list) {
      m.stopLat.push(...o.stopLat); m.startLat.push(...o.startLat);
      for (const k of ['stopMissed', 'pushes', 'missedPush', 'wrongDir', 'falseStarts', 'falseStops', 'idleMin', 'driveMin', 'supervisorRefused']) m[k] += o[k];
      for (const [c, v] of Object.entries(o.stopCauses)) (m.stopCauses[c] = m.stopCauses[c] || []).push(...v);
    }
    return m;
  }
  const pct = (arr, p) => { if (!arr.length) return null; const s = arr.slice().sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
  function summarize(m) {
    const s = {
      stops: m.stopLat.length,
      stopMedian: pct(m.stopLat, 0.5), stopP95: pct(m.stopLat, 0.95), stopMissed: m.stopMissed,
      byCause: Object.fromEntries(Object.entries(m.stopCauses).map(([c, v]) => [c, { n: v.length, median: pct(v, 0.5), p95: pct(v, 0.95) }])),
      pushes: m.pushes, missedPushRate: m.pushes ? m.missedPush / m.pushes : 0, wrongDir: m.wrongDir,
      startMedian: pct(m.startLat, 0.5),
      falseStartsPerMin: m.idleMin ? m.falseStarts / m.idleMin : 0, falseStopsPerMin: m.driveMin ? m.falseStops / m.driveMin : 0,
      falseStarts: m.falseStarts, falseStops: m.falseStops, idleMin: m.idleMin, driveMin: m.driveMin,
      supervisorRefused: m.supervisorRefused,
    };
    s.pass = (s.stopP95 === null || s.stopP95 <= THRESHOLDS.stopP95) && s.missedPushRate <= THRESHOLDS.missedPush &&
      s.falseStartsPerMin <= THRESHOLDS.falseStartsPerMin && s.falseStopsPerMin <= THRESHOLDS.falseStopsPerMin;
    return s;
  }

  // Pass/fail of one suite scenario's expectations for the controller (not the teacher).
  function checkSuite(sc, ep) {
    const recs = ep.recs, drv = (r) => (r.u > 0 ? 1 : r.u < 0 ? -1 : 0);
    const segs = []; let cur = null;
    for (const r of recs) {
      const d = drv(r);
      if (d !== 0 && (!cur || cur.dir !== d)) { if (cur) cur.t1 = r.t; cur = { dir: d, t0: r.t, t1: null }; segs.push(cur); }
      else if (d === 0 && cur) { cur.t1 = r.t; cur = null; }
    }
    const lasting = segs.filter((s) => (s.t1 === null ? recs[recs.length - 1].t : s.t1) - s.t0 >= 0.1);
    const ev = evaluate(ep);
    const why = [];
    const e = sc.expect;
    if (e.start === 0) { if (lasting.length) why.push('drove'); }
    else {
      if (!lasting.length) why.push('never started');
      else if (lasting[0].dir !== e.start) why.push('wrong direction');
    }
    if (e.stop) {
      const stopEv = ep.events.find((x) => x.type === 'stop' && x.cause === e.stop);
      if (!stopEv) why.push('teacher saw no ' + e.stop);
      else if (ev.stopMissed) why.push('did not stop');
      else if (ev.stopLat.length && Math.max(...ev.stopLat) > 0.3) why.push(`slow stop ${Math.max(...ev.stopLat).toFixed(2)} s`);
    }
    if (e.stayStopped && lasting.length > 1) why.push('restarted');
    if (e.noFalseStop && (lasting.length !== 1 || lasting[0].t1 !== null)) why.push('stopped on the way');
    if (e.restart && !(lasting.length >= 2 && lasting[1].dir === e.restart)) why.push('no restart');
    return { name: sc.name, pass: why.length === 0, why, stopLat: ev.stopLat, segs: lasting.map((s) => [s.dir, +s.t0.toFixed(2), s.t1 && +s.t1.toFixed(2)]) };
  }

  // Run the fixed suite and `nRandom` held-out random episodes. makeCtrl() returns a fresh controller (or null).
  function runSuite(makeCtrl, opts = {}) {
    const results = [], evs = [];
    for (const sc of N.scenarios.suite()) {
      const { P, rng } = N.scenarios.suiteParams(sc);
      const ep = runEpisode(sc, P, rng, makeCtrl(), opts);
      results.push(checkSuite(sc, ep));
      evs.push(evaluate(ep));
    }
    const nRandom = opts.nRandom === undefined ? 40 : opts.nRandom;
    const evR = [];
    for (let i = 0; i < nRandom; i++) {
      const rng = N.rng(777000 + i);
      const P = N.params.randomize(rng);
      const sc = N.scenarios.random(rng, P);
      const ep = runEpisode(sc, P, rng.fork(), makeCtrl(), opts);
      evR.push(evaluate(ep));
    }
    return {
      suite: results, suitePassed: results.filter((r) => r.pass).length, suiteTotal: results.length,
      suiteMetrics: summarize(merge(evs)), random: summarize(merge(evR)), randomEpisodes: nRandom,
    };
  }

  N.metrics = { runEpisode, evaluate, merge, summarize, checkSuite, runSuite, THRESHOLDS };
})(typeof module !== 'undefined' ? (module.exports = require('./ns.js')) : (globalThis.NUDGY = globalThis.NUDGY || {}));
