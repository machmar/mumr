/* The whole simulation: weather + nature (truth) -> sensors -> the app. Fixed 0.1 s steps (the scales' 10 Hz).
   advance(simSeconds, budgetMs) runs as many steps as fit in the time budget, so fast-forward stays smooth. */
(function (g) {
  const L = (g.Lookout = g.Lookout || {});

  L.World = class {
    constructor(opts = {}) {
      const D = L.DATA;
      this.D = D; this.opts = opts;
      this.scnKey = opts.scenario || 'winter';
      this.rnd = L.rng(opts.seed ?? 20270111);
      this.wx = new L.Weather(L.SCENARIOS[this.scnKey], D.site, this.rnd);
      this.t = (opts.startHour ?? 6.25) * 3600;
      this.nature = new L.Nature(D.geometry, this.wx, this.rnd, { seed0: opts.seed0, popScale: opts.popScale, rateScale: opts.rateScale, eventScale: opts.eventScale });
      this.scales = new L.Scales(D, this.rnd);
      const w0 = this.wx.at(this.t);
      this.bay = new L.Bay(D, this.rnd, w0.temp);
      this.mic = new L.Mic(D, this.rnd);
      this.cam = new L.Camera(this.rnd);
      this.app = new L.App(D, this.wx, opts);
      this.dt = 0.1; this.k = 0;
      this.hist = { scales: [], climate: [], spect: [] };   // scales: last 120 s at 10 Hz; climate: per minute, 3 days
      this.lastVals = [0, 0, 0, 0, 0];
      this.callIdx = 0; this.metrics = { truth: 0, matched: 0, spOk: 0, massErr: [], missed: 0, extra: 0 };
      this.matchedTruth = new Set(); this.lastMetricT = 0;
      // warm-up: let the detectors settle on their baselines
      for (let i = 0; i < 40; i++) this.stepOnce(true);
    }

    weather() { return this.wx.at(this.t); }

    stepOnce(warm = false) {
      const dt = this.dt, t = this.t, nat = this.nature;
      this.wx.step(dt);
      const w = this.wx.at(t);
      if (!warm) nat.step(t, dt);
      // scales at 10 Hz
      const vals = this.scales.sample(nat.loads(t), w, this.bay.T);
      this.lastVals = vals;
      const link = this.bay.phoneOn && !this.bay.powerCut;
      if (link) this.app.onScales(t, vals, w);
      if (!warm) {
        this.hist.scales.push([t, ...vals]); if (this.hist.scales.length > 1200) this.hist.scales.shift();
      }
      // microphone: every new call
      while (this.callIdx < nat.calls.length) {
        const c = nat.calls[this.callIdx];
        if (c.t > t) break;
        this.callIdx++;
        const det = link ? this.mic.hear(c, w) : null;
        this.hist.spect.push({ ...c, det });
        if (det) this.app.onSound(t, det, w);
      }
      if (nat.calls.length > 600) { nat.calls.splice(0, this.callIdx); this.callIdx = 0; }
      this.hist.spect = this.hist.spect.filter((c) => t - c.t < 40);
      // camera: 2 frames/s in daylight (1/s when the bay is hot)
      this.k++;
      const camEvery = this.app.busy.cameraDuty < 1 ? 10 : 5;
      if (link && this.k % camEvery === 0 && w.lux > 15) this.app.onCamera(t, this.cam.frame(w, nat));
      // bay
      this.bay.step(dt, w, this.app.busy);
      if (this.k % 10 === 0) this.app.onBay(t, this.bay.status());
      if (this.k % 100 === 0) this.app.tick(t, w);
      if (this.k % 600 === 0) {
        const s = this.bay.status();
        this.hist.climate.push([t, w.temp, s.bay, s.batt, s.heater, s.fan, s.soc, s.p12, w.lux, w.wind, nat.seed, this.app.tray.seed()]);
        if (this.hist.climate.length > 60 * 24 * 3) this.hist.climate.shift();
      }
      if (this.k % 50 === 0) this.score(t);
      this.t += dt;
    }

    /* truth vs. app: match each finished true perch visit to an app visit on the same perch that overlaps it */
    score(t) {
      const tv = this.nature.truthVisits, av = this.app.visits;
      for (let i = tv.length - 1; i >= 0; i--) {
        const v = tv[i];
        if (v.t1 > t - 8) continue;
        if (v.t1 < t - 120) break;
        if (this.matchedTruth.has(v)) continue;
        this.matchedTruth.add(v);
        this.metrics.truth++;
        const slotApp = v.kind === 'perch' ? v.slot : 4;
        const m = av.find((a) => a.slot === slotApp && a.t0 < v.t1 + 1 && a.t1 > v.t0 - 1);
        if (!m) { this.metrics.missed++; continue; }
        this.metrics.matched++;
        if (m.sp === v.sp) this.metrics.spOk++;
        if (m.mass && v.kind === 'perch') { this.metrics.massErr.push(m.mass - v.mass); if (this.metrics.massErr.length > 500) this.metrics.massErr.shift(); }
      }
      if (this.matchedTruth.size > 4000) this.matchedTruth = new Set([...this.matchedTruth].slice(-2000));
    }

    advance(simSeconds, budgetMs = 14) {
      const n = Math.round(simSeconds / this.dt);
      const t0 = (typeof performance !== 'undefined' ? performance : Date).now();
      let i = 0;
      for (; i < n; i++) {
        this.stepOnce();
        if ((i & 63) === 63 && (typeof performance !== 'undefined' ? performance : Date).now() - t0 > budgetMs) { i++; break; }
      }
      return i * this.dt;
    }

    /* ---------- controls from the desktop ---------- */
    act(kind, arg) {
      const t = this.t, n = this.nature;
      switch (kind) {
        case 'hawk': case 'cat': case 'squirrel': n.trigger(kind, t); break;
        case 'shoo': n.shoo(t); break;
        case 'spook': n.spook(t, arg && arg.p, arg && Number.isFinite(arg.r) ? Math.min(1, Math.max(0.05, arg.r)) : 0.3); break;
        case 'refill': n.refill(t, arg); break;
        case 'clean': n.clean(t); break;
        case 'wipe': n.wipeWindow(t); break;
        case 'baffle': n.baffle = !!arg; break;
        case 'rain': this.wx.manual = { kind: 'rain', intensity: 0.7, until: t + (arg || 20) * 60 }; break;
        case 'snow': this.wx.manual = { kind: 'snow', intensity: 0.6, until: t + (arg || 30) * 60 }; break;
        case 'unplug': this.bay.unplugged = !!arg; break;
        case 'powercut': this.bay.powerCut = !!arg; break;
        case 'phonecmd': this.app.command(t, arg, this); break;
        case 'population': n.setPopulation(arg); break;
        case 'rate': n.rateScale = arg; break;
        case 'events': n.eventScale = arg; n.sched = n.sched.filter((e) => !['hawk', 'cat', 'squirrel'].includes(e.kind) || arg > 0); break;
      }
    }

    /* ---------- out ---------- */
    renderState() { return { t: this.t, w: this.weather(), ...this.nature.renderState(), bay: this.bay.status() }; }
    appSnapshot() {
      const w = this.weather();
      return this.app.snapshot(this.t, w, { scales: this.lastVals.map((v) => Math.round(v * 10) / 10), top: { scenario: L.SCENARIOS[this.scnKey].name, site: this.D.site.name } });
    }
    metricSummary() {
      const m = this.metrics, me = m.massErr;
      const rms = me.length ? Math.sqrt(me.reduce((a, b) => a + b * b, 0) / me.length) : null;
      const bias = me.length ? me.reduce((a, b) => a + b, 0) / me.length : null;
      return { truth: m.truth, found: m.truth ? m.matched / m.truth : null, species: m.matched ? m.spOk / m.matched : null, massRms: rms, massBias: bias, n: me.length, mic: this.mic.source };
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
