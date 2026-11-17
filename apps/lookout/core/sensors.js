/* The hardware between the world and the app: five load cells through the firmware's filter, the phone bay's heat
   and power (the firmware's climate rules, ported one to one from firmware/sizetest/climate.c), the microphone and the
   phone camera. Each takes the truth from birds.js and gives what the real device would report. */
(function (g) {
  const L = (g.Lookout = g.Lookout || {});

  /* ---------------- load cells + HX711-class ADC + firmware filter (median 5, IIR shift 1) ---------------- */
  L.Scales = class {
    constructor(D, rnd) {
      this.rnd = rnd;
      this.cells = D.cells.map((c, i) => ({
        name: c.name, range: c.range_g,
        enoise: i === 0 ? 0.06 : 0.008,             // electrical noise at 10 SPS, g rms (EST from HX711 noise vs. full scale)
        wind: i === 0 ? 0.035 : 0.022,              // wind shake, g rms per (m/s)^2 (EST)
        drift: (i === 0 ? 0.06 : 0.006) * (rnd() < 0.5 ? -1 : 1),   // zero drift, g per K from 10 °C
        hist: [0, 0, 0, 0, 0], hi: 0, filt: null, raw: 0, out: 0, gust: 0,
      }));
      this.offline = false;
    }
    /* one 10 Hz sample; loads: { tray, perch[4] } in g; returns the firmware's filtered values in g (0.001 g steps) */
    sample(loads, w, bayTemp) {
      const r = this.rnd, out = [];
      const truth = [loads.tray, ...loads.perch];
      this.cells.forEach((c, i) => {
        c.gust = c.gust * 0.8 + 0.2 * r.gauss();
        const windN = c.wind * w.wind * w.wind * (0.6 * c.gust + 0.4 * r.gauss());
        const rainN = w.precip === 'rain' ? (i === 0 ? 0.4 : 0.12) * w.intensity * r.gauss() : 0;
        const tempC = w.temp;
        let x = truth[i] + c.drift * (tempC - 10) + c.enoise * r.gauss() + windN + rainN;
        x = Math.min(x, c.range * 1.5);
        c.raw = x;
        if (c.filt === null) c.hist.fill(x);              // start the median from the first reading, not from zeros
        c.hist[c.hi] = x; c.hi = (c.hi + 1) % 5;
        const m = [...c.hist].sort((a, b) => a - b)[2];
        c.filt = c.filt === null ? m : c.filt + (m - c.filt) / 2;
        c.out = Math.round(c.filt * 1000) / 1000;
        out.push(c.out);
      });
      return out;
    }
  };

  /* ---------------- phone bay: heat, the firmware's climate rules, the phone and the power ---------------- */
  L.Bay = class {
    constructor(D, rnd, t0Temp) {
      this.D = D; this.rnd = rnd;
      const th = D.thermal, cl = D.climate;
      this.ua = th.ua_w_per_k; this.C = 420;        // J/K: phone 150 g, drawer, board, the air and some of the foam (EST)
      this.cl = cl; this.T = t0Temp + 4; this.battT = this.T;
      this.integ = 0; this.heaterPct = 0; this.fan = 0; this.fanOvr = -1; this.lockCold = 0; this.lockHot = 0;
      this.chargeReq = 1; this.phone5v = 0; this.limit80 = true; this.pwm = 0;
      this.soc = 64; this.phoneOn = true; this.phoneW = 0.8; this.unplugged = false; this.powerCut = false;
      this.history = [];
    }
    /* firmware climate_task(), once a second (same thresholds and hysteresis as climate.c) */
    control() {
      const cl = this.cl;
      if (this.powerCut) { this.heaterPct = 0; this.fan = 0; this.phone5v = 0; return; }
      const err = cl.heat_set_c - this.T;
      this.integ = L.clamp(this.integ + err * cl.heat_ki, 0, 100);
      let out = err * cl.heat_kp + this.integ;
      if (this.T > cl.heat_set_c + 3) { out = 0; this.integ = 0; }
      this.heaterPct = L.clamp(Math.round(out), 0, 100);
      if (this.fanOvr >= 0) this.fan = this.fanOvr; else if (this.T >= cl.fan_on_c) this.fan = 1; else if (this.T <= cl.fan_off_c) this.fan = 0;
      if (this.T < cl.charge_min_c) this.lockCold = 1; else if (this.T >= cl.charge_min_c + 2) this.lockCold = 0;
      if (this.T > cl.charge_max_c) this.lockHot = 1; else if (this.T <= cl.charge_max_c - 3) this.lockHot = 0;
      this.phone5v = this.chargeReq && !this.lockCold && !this.lockHot ? 1 : 0;
    }
    /* phone power from what the app is doing (camera duty, inference, screen off), W (EST) */
    phonePower(appBusy, lux) {
      if (!this.phoneOn) return 0;
      const cam = lux > 40 ? 0.75 * appBusy.cameraDuty : 0.05;
      return 0.32 + cam + 0.45 * appBusy.inference + 0.08 * appBusy.audio;
    }
    step(dt, w, appBusy) {
      const th = this.D.thermal;
      // battery care: the app asks for 5 V only between 40 and 80 % when the limit is on
      if (this.limit80) { if (this.soc >= 80) this.chargeReq = 0; else if (this.soc <= 40) this.chargeReq = 1; } else this.chargeReq = 1;
      this.pwm += dt; if (this.pwm >= 1) { this.pwm -= 1; this.control(); }
      const heaterW = this.cl.heater_w * this.heaterPct / 100;
      const pPhone = this.phonePower(appBusy, w.lux);
      const v5 = this.phone5v && !this.unplugged && !this.powerCut;
      // charging: CC up to 10 W below 70 %, tapering to 80/100 %; the phone's own BMS refuses below 0 or above 45 °C
      let pCharge = 0;
      const top = this.limit80 ? 80 : 100;
      if (v5 && this.battT > 0 && this.battT < 45 && this.soc < top) pCharge = this.soc < 70 ? 9 : 9 * (top - this.soc) / (top - 70) + 0.5;
      const lossCharge = pCharge * 0.12;
      const cap = 15.4 * 3600;                     // 4000 mAh, 3.85 V (EST, a typical old phone)
      this.soc += ((v5 ? pCharge : 0) - (v5 || !this.phoneOn ? 0 : pPhone)) * dt / cap * 100;   // a phone that is off still charges
      this.soc = L.clamp(this.soc, 0, 100);
      if (this.phoneOn && this.soc <= 1) { this.phoneOn = false; }
      if (!this.phoneOn && this.soc >= 4 && v5) this.phoneOn = true;
      // heat balance of the bay node
      const roofT = w.temp + th.roof_absorptance * w.irradiance / th.h_out;
      const rRoof = th.foam_t / (th.foam_k * th.roof_area_m2);
      const gFan = this.fan ? th.rho_cp * th.fan_flow_m3s : 0;
      const pIn = pPhone + lossCharge + heaterW + 0.08;
      const dT = (pIn + this.ua * (w.temp - this.T) + (roofT - this.T) / rRoof + gFan * (w.temp - this.T)) / this.C;
      this.T += dT * dt;
      this.battT += ((this.T + (pPhone + lossCharge) * 2.6) - this.battT) * dt / 600;
      this.phoneW = pPhone;
      // supply current at 12 V: module 0.12 W, buck at 88 %, heater, fan 0.45 W
      const p12 = this.powerCut ? 0 : 0.12 + (v5 ? (pCharge + (pCharge ? pPhone : 0)) / 0.88 : 0) + heaterW + (this.fan ? 0.45 : 0);
      this.p12 = p12; this.i12 = p12 / this.D.supply.v; this.pCharge = pCharge; this.heaterW = heaterW;
    }
    status() {
      return { bay: this.T, batt: this.battT, heater: this.heaterPct, heaterW: this.heaterW, fan: this.fan, v5: this.phone5v && !this.unplugged && !this.powerCut ? 1 : 0,
               lockCold: this.lockCold, lockHot: this.lockHot, soc: this.soc, phoneOn: this.phoneOn, phoneW: this.phoneW, p12: this.p12, i12: this.i12,
               charging: this.pCharge > 0, limit80: this.limit80, unplugged: this.unplugged, powerCut: this.powerCut };
    }
  };

  /* ---------------- microphone + the call classifier ---------------- */
  // spike types: song / call / alarm call. World types map: contact, food -> call; alarm, mobbing -> alarm call
  const TYPE_IDX = { song: 0, contact: 1, food: 1, alarm: 2, mobbing: 2, heard: 0 };
  const TYPE_NAMES = ['song', 'call', 'alarm'];
  L.Mic = class {
    constructor(D, rnd) {
      this.rnd = rnd;
      const ct = D.calltype;
      // confusion matrix rows = true, cols = predicted, normalised (from the Perch spike when present)
      const cm = ct ? ct.cm : [[83, 16, 1], [16, 57, 27], [5, 34, 61]];
      this.P = cm.map((row) => { const s = row.reduce((a, b) => a + b, 0); return row.map((v) => v / s); });
      this.source = ct ? `Perch spike, ${ct.recordings} recordings, balanced accuracy ${(ct.balanced_accuracy * 100).toFixed(0)} %` : 'default (spike not run)';
    }
    noiseDb(w) { return 28 + 18 * Math.log10(1 + w.wind * w.wind / 4) + (w.precip === 'rain' ? 16 * w.intensity : 0) + (w.precip === 'snow' ? 2 : 0); }
    /* a call -> detection or null */
    hear(call, w) {
      const r = this.rnd;
      const src = 72 + 14 * call.level;                     // dB SPL at 1 m (EST: small songbirds 70-90 dB)
      const lvl = src - 20 * Math.log10(call.dist) - 0.004 * call.dist * 10;
      const snr = lvl - this.noiseDb(w);
      const pDet = 1 / (1 + Math.exp(-(snr - 4) / 2.5));
      if (r() > pDet) return null;
      const ti = TYPE_IDX[call.type] ?? 1;
      const p = this.P[ti];
      // poorer SNR flattens the classifier towards chance
      const k = L.clamp((snr - 2) / 18, 0, 1);
      const pr = p.map((v) => k * v + (1 - k) / 3);
      let u = r(), guess = 0; for (let j = 0; j < 3; j++) { u -= pr[j]; if (u <= 0) { guess = j; break; } }
      const spOk = r() < 0.6 + 0.38 * k;                     // species from sound: 98 % at good SNR (spike)
      let sp = call.sp;
      if (!spOk) { const pool = [...L.SPECIES, ...L.HEARD_ONLY].filter((s) => s.id !== call.sp); sp = r.pick(pool).id; }
      return { t: call.t, sp, spTrue: call.sp, type: TYPE_NAMES[guess], typeTrue: call.type, snr, conf: L.clamp(0.45 + 0.5 * k + 0.05 * r.gauss(), 0.2, 0.99),
               strokes: call.strokes, dist: call.dist, heardOnly: call.type === 'heard' };
    }
  };

  /* ---------------- phone camera through the bay window ---------------- */
  const LOOKALIKE = { greattit: ['coaltit', 'bluetit'], coaltit: ['greattit'], bluetit: ['greattit', 'coaltit'], sparrow: ['chaffinch', 'greenfinch'],
                      chaffinch: ['sparrow'], greenfinch: ['sparrow', 'chaffinch'], goldfinch: ['chaffinch'], robin: ['chaffinch'],
                      nuthatch: ['bluetit'], blackbird: ['dove'], dove: ['blackbird'] };
  L.Camera = class {
    constructor(rnd) { this.rnd = rnd; }
    quality(w, nature) {
      const light = L.clamp((Math.log10(Math.max(w.lux, 0.1)) - 1.2) / 2, 0, 1);           // ~15 lux nothing, ~1500 lux full
      const rain = w.precip ? 1 - 0.3 * w.intensity : 1;
      const glass = 1 - 0.8 * nature.window;
      return light * rain * glass;
    }
    /* detections for every occupied slot (one frame) */
    frame(w, nature) {
      const q = this.quality(w, nature), r = this.rnd, out = [];
      nature.slots.forEach((b, i) => {
        if (!b || b.state !== 'feed') return;
        const moving = b.activity === 'peck' || b.activity === 'shuffle' ? 0.85 : 1;
        if (r() > 0.25 + 0.73 * q * moving) return;
        const pOk = 0.5 + 0.4 * q;
        let sp = b.sp.id;
        if (r() > pOk) sp = r.pick(LOOKALIKE[sp] || [sp]);
        if (sp === 'sparrow' && b.sp.id === 'sparrow' && !b.male && r() < 0.25) sp = 'chaffinch';   // female sparrows are the classic confusion
        // bid: which bird is in the box (what the picture shows; the app never reads it, the view uses it for photos)
        out.push({ slot: i, sp, spTrue: b.sp.id, bid: b.id, conf: L.clamp(0.35 + 0.6 * q * (sp === b.sp.id ? 1 : 0.7) + 0.05 * r.gauss(), 0.1, 0.99) });
      });
      if (nature.squirrel && nature.squirrel.state === 'eating' && r() < 0.3 + 0.6 * q) out.push({ slot: 'tray', sp: 'squirrel', spTrue: 'squirrel', conf: 0.8 * q + 0.15 });
      return { q, det: out };
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
