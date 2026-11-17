/* The phone app (what runs on the old phone in the bay). It sees only the sensors: five filtered scale channels at
   10 Hz, the microphone's detections, the camera's detections and the bay status; plus the weather forecast it would
   fetch online. Everything the user sees on the phone comes from here (snapshot()). */
(function (g) {
  const L = (g.Lookout = g.Lookout || {});
  const SP = () => L.SPECIES;
  const fmtT = (t) => { const s = ((t % 86400) + 86400) % 86400; const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`; };
  const fmtH = (h) => fmtT(h * 3600);
  L.fmtT = fmtT;
  const median = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); const k = s.length >> 1; return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2; };
  const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
  L.median = median;

  /* ---------- one perch segment: landing / weighing / leaving ---------- */
  L.PerchDetector = class {
    constructor(slot) { this.slot = slot; this.state = 'empty'; this.b = null; this.win = []; this.cnt = 0; this.weighs = []; this.t0 = 0; this.peak = 0; this.emptyBuf = []; }
    /* returns a closed visit {slot, t0, t1, mass, weighed, nWeigh} or null */
    push(t, x, opts = {}) {
      if (this.b === null) this.b = x;
      const d = x - this.b;
      if (this.state === 'empty') {
        if (Math.abs(d) < 1.2) { this.b += d * 0.03; this.emptyBuf.push(x); if (this.emptyBuf.length > 20) this.emptyBuf.shift(); }
        if (d > 3.5) { this.cnt++; if (this.cnt === 1) this.t0 = t; if (this.cnt >= 3) { this.state = 'occ'; this.win = []; this.weighs = []; this.peak = d; this.lowCnt = 0; } }
        else this.cnt = 0;
        return null;
      }
      // occupied
      this.peak = Math.max(this.peak, d);
      this.win.push(d); if (this.win.length > 10) this.win.shift();
      if (this.win.length === 10 && !opts.wet) {
        const mn = Math.min(...this.win), mx = Math.max(...this.win);
        if (mx - mn <= 0.4) { const m = mean(this.win); if (!this.weighs.length || this.cnt++ % 5 === 0) this.weighs.push(m); }
      }
      if (d < 2) this.lowCnt++; else this.lowCnt = 0;
      if (this.lowCnt >= 4) {
        const t1 = t - 0.3;
        this.state = 'empty'; this.cnt = 0;
        const emp = this.emptyBuf.length ? median(this.emptyBuf) : this.b;
        this.b = L.lerp(this.b, x, 0.5) * 0.5 + emp * 0.5;
        const dur = t1 - this.t0;
        // a gust or a knock: short, never still, small; not a visit
        if (!this.weighs.length && (dur < 2 || this.peak < 6)) return null;
        return { slot: this.slot, kind: 'perch', t0: this.t0, t1, mass: this.weighs.length ? median(this.weighs) : null, weighed: this.weighs.length > 0, nWeigh: this.weighs.length };
      }
      return null;
    }
    occupied() { return this.state === 'occ'; }
    current() { return this.state === 'occ' ? (this.weighs.length ? median(this.weighs) : null) : null; }
  };

  /* ---------- the tray (hopper + tray on one cell): seed baseline, birds on the tray, heavy visitors, refills ---------- */
  L.TrayDetector = class {
    constructor(tare) { this.tare = tare; this.B = null; this.state = 'idle'; this.cnt = 0; this.occ = []; this.t0 = 0; this.stillCnt = 0; this.lastStill = []; this.preB = 0; }
    /* camQuiet: the camera has seen nothing on the tray for the last 30 s (a raised level then is seed, not an animal) */
    push(t, x, camQuiet = false) {
      if (this.B === null) this.B = x;
      const d = x - this.B, ev = [];
      this.lastStill.push(x); if (this.lastStill.length > 10) this.lastStill.shift();
      const still = this.lastStill.length === 10 && Math.max(...this.lastStill) - Math.min(...this.lastStill) < 1.5;
      if (this.state === 'idle') {
        if (Math.abs(d) < 2.5 && still) this.B += (mean(this.lastStill) - this.B) * 0.05;
        if (d > 7) { this.cnt++; if (this.cnt === 1) this.t0 = t; if (this.cnt >= 5) { this.state = 'occ'; this.occ = []; this.preB = this.B; this.lowCnt = 0; this.stillCnt = 0; } }
        else if (d < -15 && still) { this.B = mean(this.lastStill); }
        else this.cnt = 0;
        return ev;
      }
      this.occ.push(d); if (this.occ.length > 6000) this.occ.shift();
      if (d < 4) this.lowCnt++; else this.lowCnt = 0;
      this.stillCnt = still ? this.stillCnt + 1 : 0;
      if (this.lowCnt >= 10) {
        const t1 = t - 1;
        const loadMed = median(this.occ.filter((v) => v > 4)) ?? 0;
        const settled = mean(this.lastStill);
        this.state = 'idle'; this.cnt = 0;
        const eatenEst = Math.max(0, this.preB - settled);
        this.B = settled;
        if (t1 - this.t0 > 1.5) ev.push({ type: 'tray', t0: this.t0, t1, mass: loadMed, eaten: eatenEst });
        return ev;
      }
      // a new level that holds still for 30 s with nothing on camera is seed poured in: a refill
      if (d > 30 && this.stillCnt > 300 && camQuiet) {
        const lvl = mean(this.lastStill);
        ev.push({ type: 'refill', t, g: lvl - this.preB });
        this.B = lvl; this.state = 'idle'; this.cnt = 0; this.stillCnt = 0;
      }
      return ev;
    }
    seed() { return Math.max(0, (this.B ?? this.tare) - this.tare); }
    occupant() { return this.state === 'occ' ? median(this.occ.slice(-20)) : 0; }
  };

  /* ---------- the app ---------- */
  L.App = class {
    constructor(D, weather, opts = {}) {
      this.D = D; this.wx = weather; this.cap = D.geometry.seed_capacity_g;
      this.perch = [0, 1, 2, 3].map((i) => new L.PerchDetector(i));
      this.tray = new L.TrayDetector(D.geometry.feeder_tare_g + (opts.tareError ?? 0.4));
      this.camVotes = [[], [], [], [], []];   // per perch + tray: recent camera detections
      this.visits = []; this.notes = []; this.sounds = []; this.convo = []; this.cool = {}; this.days = {};
      this.photoT = {}; this.photoReq = [];   // when each species was last photographed; photos to take (the page renders them)
      this.seen = {}; this.firstSeenEver = {}; this.heardToday = {}; this.seedHourly = []; this.rateEwma = null;
      this.emptySince = -1; this.emptyLast = -1e9; this.emptySlot = '';   // feeder empty: since when, last reminder, its half-day
      this.lastRefill = -1e9; this.awaitFirst = null; this.lastClean = -3 * 86400; this.visitsSinceClean = 900;
      this.foodBursts = []; this.recentDepart = []; this.alarmQuiet = null; this.mobbing = []; this.pendingAlarms = [];
      this.camQ = []; this.busy = { cameraDuty: 1, inference: 0.2, audio: 1 };
      this.online = true; this.limit80 = true; this.bayStatus = null; this.heavy = null;
      this.idSeq = 1; this.liveTray = null; this.rain = false; this.lastHour = -1;
    }

    day(t) { const di = Math.floor(t / 86400); if (!this.days[di]) this.days[di] = { di, hourly: new Array(24).fill(0), species: {}, heard: {}, firstSong: {}, fat: {}, maxSim: {}, visits: 0 }; return this.days[di]; }

    note(t, key, level, title, text, coolS = 3600) {
      if (this.cool[key] && t - this.cool[key] < coolS) return;
      this.cool[key] = t;
      this.notes.unshift({ id: this.idSeq++, t, level, title, text });
      if (this.notes.length > 120) this.notes.pop();
      return true;
    }
    /* bird talk: a call (or a silent burst of departures) and what the scales and the camera saw follow it.
       Plain data with species ids, so the app draws it and names the birds in the chosen language. */
    addTalk(c) {
      c.id = this.idSeq++;
      this.convo.unshift(c); if (this.convo.length > 40) this.convo.pop();
      return c;
    }

    /* ---- inputs ---- */
    onScales(t, vals, w) {
      if (!this.online) return;
      const rain = w.precip === 'rain';
      this.rain = rain;
      for (let i = 0; i < 4; i++) {
        const v = this.perch[i].push(t, vals[i + 1], { wet: rain });
        if (v) this.closeVisit(t, v, w);
      }
      const camQuiet = !this.camVotes[4].some((c) => t - c.t < 30) && !(this.squirrelSeen && t - this.squirrelSeen < 30);
      for (const e of this.tray.push(t, vals[0], camQuiet)) {
        if (e.type === 'refill') this.onRefill(t, e.g, w);
        else this.closeTray(t, e, w);
      }
      // heavy visitor while it is still there
      const occ = this.tray.occupant();
      if (occ > 220) { if (!this.heavy) this.heavy = { t0: t, mass: occ, seed0: this.tray.preB - this.tray.tare }; else this.heavy.mass = Math.max(this.heavy.mass, occ); }
      // live occupancy for the "now" view
      this.liveTray = occ;
    }

    onCamera(t, frame) {
      if (!this.online) return;
      this.camQ.push(frame.q); if (this.camQ.length > 600) this.camQ.shift();
      for (const d of frame.det) {
        const k = d.slot === 'tray' ? 4 : d.slot < 4 ? d.slot : 4;
        this.camVotes[k].push({ t, sp: d.sp, conf: d.conf });
        if (this.camVotes[k].length > 60) this.camVotes[k].shift();
        if (d.sp === 'squirrel') this.squirrelSeen = t;
      }
      this.lastFrame = { t, q: frame.q, det: frame.det };
      // Photos for the gallery, kept on this phone. One per species every 2 min at most, and only when the phone is
      // sure: this frame's label at 75 % or more, the last 4 s of frames on that seat agreeing, and on a perch the
      // weight fitting the species. One frame alone is wrong about 1 time in 8; this rule files few photos wrongly.
      if (frame.q >= 0.55) for (const d of frame.det) {
        if (typeof d.slot !== 'number' || d.sp === 'squirrel' || d.conf < 0.75) continue;
        if (t - (this.photoT[d.sp] ?? -1e9) < 120) continue;
        const votes = this.camVotes[d.slot < 4 ? d.slot : 4].filter((v) => t - v.t < 4), agree = votes.filter((v) => v.sp === d.sp).length;
        if (agree < 3 || agree < 0.85 * votes.length) continue;
        if (d.slot < 4) { const m = this.perch[d.slot].current(), typ = L.SPECIES_BY_ID[d.sp].mass; if (!m || Math.abs(m - typ) / typ > 0.25) continue; }
        this.photoT[d.sp] = t;
        this.photoReq.unshift({ id: this.idSeq++, t, sp: d.sp, slot: d.slot, conf: Math.round(d.conf * 100) / 100, bid: d.bid });
        if (this.photoReq.length > 20) this.photoReq.pop();
      }
    }

    onSound(t, det, w) {
      if (!this.online) return;
      this.sounds.unshift(det); if (this.sounds.length > 300) this.sounds.pop();
      const dd = this.day(t), sp = L.SPECIES_BY_ID[det.sp];
      dd.heard[det.sp] = (dd.heard[det.sp] || 0) + 1;
      dd.types = dd.types || { song: 0, call: 0, alarm: 0 }; dd.types[det.type] = (dd.types[det.type] || 0) + 1;
      // dawn chorus: the first song of each species today
      if (det.type === 'song' && !dd.firstSong[det.sp] && w.hour < w.rise + 3) {
        dd.firstSong[det.sp] = t;
        const before = (w.rise - w.hour) * 60;
        if (Object.keys(dd.firstSong).length === 1)
          this.note(t, 'chorus' + dd.di, 'sound', 'Dawn chorus', `${sp.en} sang first today at ${fmtT(t)}, ${before > 0 ? Math.round(before) + ' min before' : Math.round(-before) + ' min after'} sunrise.`, 20 * 3600);
      }
      // heard-only species
      const isHeardOnly = L.HEARD_ONLY.some((h) => h.id === det.sp);
      const neverSeen = !isHeardOnly && !this.seen[det.sp] && w.hour > w.rise + 4 && w.hour < w.set && dd.heard[det.sp] >= 4;
      if ((isHeardOnly && dd.heard[det.sp] >= 2) || neverSeen) {
        if (!dd.species[det.sp]) {
          const extra = { bullfinch: ' Bullfinches like sunflower hearts on a flat tray.', woodpecker: ' A fat block on the side often brings woodpeckers in.', jay: ' Jays come for whole peanuts.', owl: ' A tawny owl calling at night: nothing to do, just enjoy it.' }[det.sp] || '';
          this.note(t, 'heard-' + det.sp + dd.di, 'sound', 'Heard nearby', `${sp.en} is calling near the garden but hasn't come to the feeder.${extra}`, 20 * 3600);
        }
      }
      // sparrow food calls: a burst of 'call' detections from sparrows
      if (det.sp === 'sparrow' && det.type === 'call') {
        const fb = this.foodBursts.find((b) => t - b.last < 15);
        if (fb) { fb.n++; fb.last = t; } else this.foodBursts.push({ t0: t, last: t, n: 1, arrivals: 0, done: false });
      }
      // alarm-like calls: confirmed only if the scales agree (perches empty fast)
      if (det.type === 'alarm') {
        this.addAlarm({ t, sp: det.sp, conf: det.conf, occ: this.perch.filter((p) => p.occupied()).length + (this.tray.state === 'occ' ? 1 : 0) });
        this.mobbing.push({ t, sp: det.sp }); this.mobbing = this.mobbing.filter((x) => t - x.t < 300);
      }
    }

    addAlarm(a) {
      // one candidate per 5 s; a call keeps the larger perch count seen
      const near = this.pendingAlarms.find((x) => Math.abs(x.t - a.t) < 5);
      if (near) { near.occ = Math.max(near.occ, a.occ); if (!a.silent) { near.n = (near.n || 0) + 1; near.silent = false; } return; }
      a.n = a.silent ? 0 : 1;
      this.pendingAlarms.push(a);
    }

    onBay(t, s) {
      this.bayStatus = s; this.limit80 = s.limit80;
      const wasOnline = this.online;
      this.online = s.phoneOn;
      if (!wasOnline && this.online) this.note(t, 'back', 'device', 'Back online', 'The phone has power again and is watching the feeder.', 600);
      if (s.lockCold) this.note(t, 'coldlock', 'device', 'Bay below +5 °C', `Charging paused so the battery isn't charged in the cold. The heater is warming the bay (${s.bay.toFixed(1)} °C now).`, 6 * 3600);
      if (s.bay >= 40) { this.busy.cameraDuty = 0.5; this.note(t, 'hot', 'device', `Bay ${s.bay.toFixed(0)} °C`, 'The fan is on and the camera is running at half rate to keep the phone cool.', 3 * 3600); }
      else if (s.bay < 37) this.busy.cameraDuty = 1;
      if (s.unplugged) this.note(t, 'unplug', 'device', 'Power cable unplugged', `Running on the phone's battery (${s.soc.toFixed(0)} %). Plug the 12 V adapter back in.`, 3600);
    }

    /* ---- visits ---- */
    speciesGuess(v, kind, t) {
      const k = kind === 'tray' ? 4 : v.slot;
      const votes = this.camVotes[k].filter((c) => c.t >= v.t0 - 1 && c.t <= v.t1 + 1);
      const camSum = {}; let camTot = 0;
      for (const c of votes) { camSum[c.sp] = (camSum[c.sp] || 0) + c.conf; camTot += c.conf; }
      const heard = {};
      for (const s of this.sounds) { if (s.t < v.t0 - 30) break; if (s.t <= v.t1 + 5) heard[s.sp] = 1; }
      let best = null, bestS = -1e9, scores = [];
      for (const sp of SP()) {
        let s = 0;
        const pc = camTot ? ((camSum[sp.id] || 0) + 0.05) / (camTot + 0.05 * SP().length) : 1 / SP().length;
        s += Math.log(pc) * 1.2;
        if (v.mass !== null && v.mass !== undefined) {
          const mu = sp.mass * 1.035, sd = sp.sd * 1.6 + (kind === 'tray' ? 3 : 0.5);
          s += -0.5 * ((v.mass - mu) / sd) ** 2 - Math.log(sd);
        }
        if (kind === 'perch' && sp.use === 'tray') s += Math.log(0.15);
        if (kind === 'tray' && sp.use === 'perch') s += Math.log(0.25);
        if (heard[sp.id]) s += Math.log(1.4);
        scores.push([sp.id, s]);
        if (s > bestS) { bestS = s; best = sp.id; }
      }
      const z = scores.reduce((a, [, s]) => a + Math.exp(s - bestS), 0);
      return { sp: best, conf: 1 / z, cam: votes.length, camTop: Object.entries(camSum).sort((a, b) => b[1] - a[1])[0]?.[0] || null };
    }

    closeVisit(t, v, w) {
      const gss = this.speciesGuess(v, 'perch', t);
      this.recordVisit(t, { ...v, ...gss }, w);
    }

    closeTray(t, e, w) {
      if (this.heavy) {
        const h = this.heavy || { t0: e.t0, mass: e.mass };
        const dur = (e.t1 - h.t0) / 60;
        const isSq = this.squirrelSeen && t - this.squirrelSeen < 900;
        const dove = this.camVotes[4].some((c) => c.sp === 'dove' && c.t > h.t0 - 5);
        if (h.mass > 150 && dur > 1 && (isSq || dove)) {
          if (isSq) this.note(t, 'squirrel', 'alarm', 'Squirrel on the tray', `Something of ${Math.round(h.mass)} g sat on the tray for ${dur.toFixed(0)} min and took about ${Math.round(e.eaten)} g of seed. A cone baffle on the pole stops squirrels climbing.`, 1800);
          else if (dove) this.note(t, 'dove', 'info', 'Collared dove', `A ${Math.round(h.mass)} g visitor fed on the tray for ${dur.toFixed(0)} min (camera: collared dove).`, 4 * 3600);
        }
        this.heavy = null;
        if (h.mass > 150) return;
      }
      const gss = this.speciesGuess({ t0: e.t0, t1: e.t1, mass: e.mass < 60 ? e.mass : null, slot: 4 }, 'tray', t);
      this.recordVisit(t, { slot: 4, kind: 'tray', t0: e.t0, t1: e.t1, mass: e.mass < 60 ? e.mass : null, weighed: e.mass < 60, ...gss }, w);
    }

    recordVisit(t, v, w) {
      v.id = this.idSeq++;
      this.visits.unshift(v); if (this.visits.length > 800) this.visits.pop();
      const dd = this.day(v.t0);
      const h = Math.floor((v.t0 % 86400) / 3600);
      dd.hourly[h]++; dd.visits++;
      dd.species[v.sp] = (dd.species[v.sp] || 0) + 1;
      this.visitsSinceClean++;
      const sp = L.SPECIES_BY_ID[v.sp];
      if (!this.firstSeenEver[v.sp] && v.conf > 0.5) {
        this.firstSeenEver[v.sp] = t;
        if (Object.keys(this.firstSeenEver).length > 3) this.note(t, 'new-' + v.sp, 'food', 'New at the feeder', `${sp.en} (${sp.la}) visited for the first time${v.mass ? `, ${v.mass.toFixed(1)} g` : ''}.`, 1e9);
      }
      this.seen[v.sp] = t;
      // winter fattening: weighings on the perches, morning (2 h after sunrise) and evening (2 h before sunset), not in rain
      if (v.kind === 'perch' && v.weighed && v.conf > 0.6 && !this.rain) {
        const hh = (v.t0 % 86400) / 3600;
        const f = dd.fat[v.sp] || (dd.fat[v.sp] = { m: [], e: [] });
        if (hh >= w.rise && hh < w.rise + 2) f.m.push(v.mass);
        if (hh >= w.set - 2 && hh < w.set) f.e.push(v.mass);
      }
      // first visitor after a refill
      if (this.awaitFirst && v.t0 > this.awaitFirst.t) {
        const mins = (v.t0 - this.awaitFirst.t) / 60;
        this.note(t, 'first-after', 'food', 'First visitor after the refill', `${sp.en} after ${mins < 1 ? Math.round(mins * 60) + ' s' : mins.toFixed(0) + ' min'}${v.mass ? `, ${v.mass.toFixed(1)} g` : ''}.`, 60);
        this.awaitFirst = null;
      }
      // food-call bursts collect arrivals
      for (const b of this.foodBursts) if (!b.done && v.t0 > b.t0 && v.t0 - b.t0 < 420 && v.sp === 'sparrow') b.arrivals++;
      this.recentDepart.push(v.t1); this.recentDepart = this.recentDepart.filter((x) => t - x < 6);
      // everyone leaving at once is an alarm even if no alarm call was heard (checked like one, a minute later)
      const burst = this.recentDepart.filter((x) => Math.abs(x - v.t1) < 1.5).length;
      if (burst >= 3) this.addAlarm({ t: v.t1 - 0.5, sp: null, conf: 0.5, occ: burst, silent: true });
      if (this.alarmQuiet && v.t0 > this.alarmQuiet.t + 30) {
        const mins = (v.t0 - this.alarmQuiet.t) / 60;
        this.note(t, 'allclear', 'info', 'All clear', `Birds are back after ${mins.toFixed(0)} min (${sp.en} first).`, 300);
        // the alarm's chain gets its last step: who came back first, and when
        const ch = this.alarmQuiet.chain;
        if (ch) ch.back = { sp: v.sp, mins: Math.round((v.t0 - ch.t) / 6) / 10 };
        this.alarmQuiet = null;
      }
    }

    onRefill(t, g2, w) {
      this.lastRefill = t; this.awaitFirst = { t };
      this.note(t, 'refill', 'food', 'Refilled', `+${Math.round(g2)} g of seed. Now ${Math.round(this.tray.seed())} g in the feeder. Waiting for the first visitor…`, 60);
      this.cool['low'] = 0; this.cool['empty'] = 0; this.emptySince = -1; this.emptyLast = -1e9; this.emptySlot = '';
    }

    /* ---- periodic rules: every 10 s ---- */
    tick(t, w) {
      if (!this.online) return;
      const seed = this.tray.seed(), pct = seed / this.cap;
      const hour = Math.floor(t / 3600);
      if (hour !== this.lastHour) {
        this.lastHour = hour;
        this.seedHourly.push({ t, seed, heavy: !!this.heavy, day: w.sunElev > 0 });
        if (this.seedHourly.length > 24 * 8) this.seedHourly.shift();
        this.updateRate();
      }
      // seed
      const fc = this.forecast(t, seed);
      const awake = w.hour > w.rise - 0.5 && w.hour < w.set + 1;
      if (seed >= 15) this.emptySince = -1;
      else if (seed < 8 && this.emptySince < 0) this.emptySince = t;
      if (!awake) { /* seed rules sleep at night */ }
      else if (seed < 8) {
        // empty: one note when it runs out, then a reminder twice a day (morning, afternoon, at least 4 h apart) until it is filled
        const slot = Math.floor(t / 86400) + (w.hour < 12 ? 'am' : 'pm');
        if (slot !== this.emptySlot && t - this.emptyLast >= 4 * 3600) {
          const first = this.emptyLast < this.emptySince, hrs = (t - this.emptySince) / 3600;
          const since = `Empty since ${fmtT(this.emptySince)}${Math.floor(t / 86400) > Math.floor(this.emptySince / 86400) ? (Math.floor(t / 86400) - Math.floor(this.emptySince / 86400) > 1 ? ', ' + Math.round(hrs / 24) + ' days ago' : ' yesterday') : ''}.`;
          const when = fc.daylightLeft > 1 ? 'There are still ' + fc.daylightLeft.toFixed(0) + ' h of daylight today.' : 'Fill it before tomorrow morning.';
          this.note(t, 'empty', 'alarm', first ? 'Feeder empty' : 'Feeder still empty', first ? `The scale reads ${Math.max(0, seed).toFixed(0)} g of seed. ${when}` : `${since} ${when}`, 0);
          this.emptySlot = slot; this.emptyLast = t;
        }
      }
      else if (pct < 0.15) this.note(t, 'low', 'food', 'Seed running low', `${Math.round(seed)} g left (${Math.round(pct * 100)} %). ${fc.text}`, 8 * 3600);
      if (w.hour > 13.5 && w.hour < 14 && w.tminNext <= -5 && pct < 0.5)
        this.note(t, 'cold' + Math.floor(t / 86400), 'food', `${w.tminNext.toFixed(0)} °C tonight`, `Top up before dusk: small birds can lose around a tenth of their body mass on a night like this. ${Math.round(seed)} g in the feeder now.`, 20 * 3600);
      // food-call bursts: did they bring a flock?
      for (const b of this.foodBursts) {
        if (!b.done && t - b.t0 > 420) {
          b.done = true;
          if (b.n >= 4 && b.arrivals >= 3) {
            const text = `${b.n} sparrow chirrups at ${fmtT(b.t0)}, then ${b.arrivals} sparrows arrived within ${Math.round((t - b.t0) / 60)} min.`;
            this.note(t, 'news', 'food', 'News spreads', text, 3 * 3600);
            // in a busy garden this happens every few minutes: one chain per 20 min keeps the list readable
            if (!this.convo.some((c) => c.kind === 'food' && b.t0 - c.t < 1200)) this.addTalk({ t: b.t0, kind: 'food', call: { sp: 'sparrow', type: 'call', n: b.n }, then: { what: 'arrived', sp: 'sparrow', n: b.arrivals, mins: Math.round((t - b.t0) / 60) } });
          }
        }
      }
      this.foodBursts = this.foodBursts.filter((b) => t - b.t0 < 900);
      // alarm: an alarm-like call and the perches emptying within 3 s
      // checked a minute later: after a real alarm nobody comes back for a while
      for (const a of this.pendingAlarms.filter((x) => t - x.t > 60)) {
        this.pendingAlarms.splice(this.pendingAlarms.indexOf(a), 1);
        if (this.alarmQuiet && Math.abs(this.alarmQuiet.t - a.t) < 120) continue;
        if ((this.heavy && Math.abs(this.heavy.t0 - a.t) < 20) || (this.squirrelSeen && Math.abs(this.squirrelSeen - a.t) < 30)) continue;   // a squirrel arriving, not a hawk
        const left = this.visits.filter((v) => v.t1 > a.t - 1 && v.t1 < a.t + 3).length;
        const back = this.visits.filter((v) => v.t0 > a.t + 3 && v.t0 < a.t + 60).length + (this.perch.some((p) => p.occupied() && p.t0 > a.t + 3) ? 1 : 0);
        const ok = a.silent ? left >= 3 : a.n >= 2 && left >= Math.max(2, Math.ceil(0.7 * a.occ));
        if (ok && back === 0) {
          this.note(t, 'alarm', 'alarm', 'Alarm', a.silent ? `${left} birds left the feeder at the same moment and nobody came back for a minute. Probably a sparrowhawk.` : `High "seee" alarm calls, and ${left} birds left the feeder within 3 s. Probably a sparrowhawk overhead.`, 900);
          const leavers = this.visits.filter((v) => v.t1 > a.t - 1 && v.t1 < a.t + 3).map((v) => v.sp);
          const chain = this.addTalk({ t: a.t, kind: 'alarm', call: a.silent ? null : { sp: a.sp, type: 'alarm', n: a.n }, then: { what: 'left', n: left, secs: 3, sps: leavers.slice(0, 6) } });
          this.alarmQuiet = { t, chain };
        }
      }
      // repeated scolding without anyone leaving: a cat?
      if (this.mobbing.length >= 6 && w.sunElev > 2 && seed > 20 && !(this.alarmQuiet && t - this.alarmQuiet.t < 600)) {
        const recentVisits = this.visits.filter((v) => t - v.t0 < 600).length;
        if (recentVisits < 3) {
          if (this.note(t, 'cat', 'alarm', 'A cat nearby?', `${this.mobbing.length} scolding calls in 5 min and almost nobody at the feeder. Birds mob cats like this from the trees.`, 1800)) {
            const by = {}; for (const m of this.mobbing) by[m.sp] = (by[m.sp] || 0) + 1;
            const top = Object.entries(by).sort((x, y) => y[1] - x[1])[0][0];
            this.addTalk({ t: this.mobbing[0].t, kind: 'scold', call: { sp: top, type: 'alarm', n: this.mobbing.length, mins: Math.round((t - this.mobbing[0].t) / 60) }, then: { what: 'cat' } });
          }
          this.mobbing = [];
        }
      }
      // hygiene
      if ((t - this.lastClean > 12 * 86400 || this.visitsSinceClean > 1500) && w.hour > 9 && w.hour < 17)
        this.note(t, 'clean', 'info', 'Time to clean the tray', `${Math.round((t - this.lastClean) / 86400)} days and ${this.visitsSinceClean} visits since the last clean. Greenfinches and chaffinches catch trichomonosis at dirty feeders: wash the tray in hot water and let it dry.`, 86400);
      // camera window
      if (this.camQ.length > 300 && w.lux > 3000) {
        const q = mean(this.camQ.slice(-300));
        if (q < 0.55) this.note(t, 'window', 'device', 'Camera window needs a wipe', 'Pictures have been soft for a while: the window is probably wet, frosty or dirty.', 86400);
      }
      // quiet feeder diagnosis (late morning)
      if (w.hour > 10.5 && w.hour < 10.6) {
        const dd = this.day(t), y = this.days[dd.di - 1];
        if (y) {
          const today = dd.hourly.slice(0, 11).reduce((a, b) => a + b, 0), yday = y.hourly.slice(0, 11).reduce((a, b) => a + b, 0);
          if (yday > 30 && today < yday * 0.35) {
            const why = seed < 15 ? 'the feeder is nearly empty' : this.alarmQuiet ? 'a hawk scared them this morning' : w.precip ? 'it is ' + (w.precip === 'rain' ? 'raining' : 'snowing') : w.wind > 7 ? 'it is very windy' : w.temp > 8 ? 'it is mild, and natural food is easy to find' : 'no clear reason: maybe a cat or a hawk hunting nearby';
            this.note(t, 'quiet' + dd.di, 'info', 'Quiet morning', `${today} visits by 11:00 against ${yday} yesterday. Likely reason: ${why}.`, 20 * 3600);
          }
        }
      }
      // evening: fattening summary and the daily digest
      if (w.hour > w.set + 0.2 && w.hour < w.set + 0.4) this.fatSummary(t, w);
      if (w.hour > w.set + 0.5 && w.hour < w.set + 0.7) this.digest(t, w);
      // a weekly food tip
      if (w.hour > 8 && w.hour < 8.2) this.foodTip(t, w);
      // camera and inference load for the phone power model
      const occ = this.perch.filter((p) => p.occupied()).length + (this.tray.state === 'occ' ? 1 : 0);
      this.busy.inference = w.lux > 40 ? 0.15 + 0.12 * occ : 0.02;
    }

    updateRate() {
      // daylight consumption from hourly seed readings, skipping hours with a refill or a heavy visitor
      const h = this.seedHourly;
      const drops = [];
      for (let i = 1; i < h.length; i++) {
        const a = h[i - 1], b = h[i];
        if (!a.day || !b.day || a.heavy || b.heavy) continue;
        const d = a.seed - b.seed;
        if (d < -5 || d > 120) continue;            // refills and squirrels
        drops.push(Math.max(0, d));
      }
      if (drops.length >= 2) {
        const r = mean(drops.slice(-12));
        this.rateEwma = this.rateEwma === null ? r : 0.7 * this.rateEwma + 0.3 * r;
      }
    }

    forecast(t, seed) {
      const rate = this.rateEwma;
      const w = this.wx.at(t);
      const daylightLeft = Math.max(0, w.set - w.hour);
      if (!rate || rate < 0.3) return { text: 'Not enough data yet for a forecast.', hours: null, daylightLeft };
      let left = Math.max(0, seed) / rate;            // daylight hours of feeding
      let di = Math.floor(t / 86400), h = w.hour, steps = 0;
      while (left > 0 && steps++ < 30) {
        const rs = this.wx.riseSet(di);
        const from = Math.max(h, rs.rise), avail = Math.max(0, rs.set - from);
        if (left <= avail) { h = from + left; left = 0; break; }
        left -= avail; di++; h = 0;
      }
      const days = ['today', 'tomorrow'];
      const d0 = Math.floor(t / 86400);
      const dname = di - d0 < 2 ? days[di - d0] : this.wx.dateOf(di * 86400).toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' });
      return { text: `At about ${Math.round(rate)} g per daylight hour it will be empty ${dname} around ${fmtH(h)}.`, hours: Math.max(0, seed) / rate, empty: { day: di, hour: h, label: `${dname} ${fmtH(h)}` }, daylightLeft, rate };
    }

    fatSummary(t, w) {
      const dd = this.day(t);
      const parts = [];
      for (const [sp, f] of Object.entries(dd.fat)) {
        if (f.m.length >= 3 && f.e.length >= 3) {
          const m = median(f.m), e = median(f.e);
          parts.push({ sp, m, e, gain: (e - m) / m, nm: f.m.length, ne: f.e.length });
        }
      }
      if (!parts.length) return;
      parts.sort((a, b) => b.ne + b.nm - a.ne - a.nm);
      const p = parts[0], sp = L.SPECIES_BY_ID[p.sp];
      this.note(t, 'fat' + dd.di, 'food', 'Winter fattening', `${sp.en}: the birds gained ${(p.gain * 100).toFixed(1)} % today, ${p.m.toFixed(1)} g in the morning, ${p.e.toFixed(1)} g this evening (${p.nm} and ${p.ne} weighings). Tonight ${w.tminNext.toFixed(0)} °C.`, 20 * 3600);
    }

    digest(t, w) {
      const dd = this.day(t);
      const seen = Object.keys(dd.species).length, heardOnly = Object.keys(dd.heard).filter((s) => !dd.species[s]).length;
      const top = Object.entries(dd.species).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([s, n]) => `${L.SPECIES_BY_ID[s].en} ${n}`).join(', ');
      this.note(t, 'digest' + dd.di, 'info', 'Today at the feeder', `${dd.visits} visits, ${seen} species seen and ${heardOnly} more heard. Most visits: ${top}. Seed eaten today: about ${Math.round(this.eatenToday(t))} g.`, 20 * 3600);
    }

    eatenToday(t) {
      const d0 = Math.floor(t / 86400) * 86400;
      const h = this.seedHourly.filter((x) => x.t >= d0);
      let s = 0; for (let i = 1; i < h.length; i++) { const d = h[i - 1].seed - h[i].seed; if (d > 0 && d < 150) s += d; }
      return s;
    }

    foodTip(t, w) {
      const wk = Math.floor(t / (86400 * 3));
      const seen = Object.keys(this.firstSeenEver);
      let tip = null;
      if (w.season === 'spring') tip = 'Spring: no loose whole peanuts (chicks can choke on them). Sunflower hearts and a mesh peanut feeder are fine.';
      else if (seen.includes('goldfinch')) tip = 'Goldfinches visit: a small nyjer seed feeder next to the house brings more of them.';
      else if (seen.includes('blackbird') || seen.includes('robin')) tip = 'Blackbirds and robins feed low: a handful of mealworms or chopped apple on the ground suits them.';
      else tip = 'Sunflower hearts suit almost everyone here. In frost, add a fat block.';
      this.note(t, 'tip' + wk, 'info', 'Food tip', tip, 3 * 86400);
    }

    /* ---- commands from the phone UI ---- */
    command(t, cmd, world) {
      if (cmd.type === 'tare' && cmd.ch >= 1 && cmd.ch <= 4) { this.perch[cmd.ch - 1].b = null; this.note(t, 'tare' + cmd.ch, 'device', 'Perch tared', `Perch ${cmd.ch} zeroed.`, 5); }
      if (cmd.type === 'limit80') { world.bay.limit80 = !!cmd.on; this.note(t, 'limit', 'device', cmd.on ? 'Battery care on' : 'Battery care off', cmd.on ? 'The phone is kept between 40 and 80 % so the battery lasts longer in the warm bay.' : 'The phone charges to 100 %.', 5); }
      if (cmd.type === 'fan') { world.bay.fanOvr = cmd.v; }
      if (cmd.type === 'cleaned') { this.lastClean = t; this.visitsSinceClean = 0; this.note(t, 'cleaned', 'info', 'Marked as cleaned', 'Next reminder in about 12 days.', 5); }
    }

    /* ---- what the phone shows ---- */
    snapshot(t, w, extra = {}) {
      const dd = this.day(t), yd = this.days[dd.di - 1];
      const seed = this.tray.seed(), fc = this.forecast(t, seed);
      const weekStart = t - 7 * 86400;
      const spStats = SP().map((sp) => {
        const vs = this.visits.filter((v) => v.sp === sp.id);
        const masses = vs.filter((v) => v.mass && v.kind === 'perch' && v.conf > 0.6).map((v) => v.mass);
        return { id: sp.id, en: sp.en, cz: sp.cz, la: sp.la, today: dd.species[sp.id] || 0, week: vs.filter((v) => v.t0 > weekStart).length,
                 last: vs[0] ? vs[0].t0 : null, massMed: median(masses), massN: masses.length, masses: masses.slice(0, 150), heard: dd.heard[sp.id] || 0, typical: sp.mass, look: sp.look };
      }).filter((s) => s.week || s.heard).sort((a, b) => b.today - a.today || b.week - a.week);
      const heardOnly = Object.entries(dd.heard).filter(([s]) => !dd.species[s]).map(([s, n]) => ({ id: s, en: L.SPECIES_BY_ID[s].en, cz: L.SPECIES_BY_ID[s].cz, n }));
      const fat = Object.values(this.days).slice(-7).map((d) => {
        const rs = this.wx.riseSet(d.di), low = this.wx.day(d.di + 1).tmin;
        const sp = {};
        for (const [k, f] of Object.entries(d.fat)) if (f.m.length >= 2 || f.e.length >= 2) sp[k] = { m: median(f.m), e: median(f.e), nm: f.m.length, ne: f.e.length };
        return { di: d.di, date: this.wx.dateOf(d.di * 86400).toISOString().slice(0, 10), low, rise: rs.rise, set: rs.set, sp };
      });
      const live = this.perch.map((p, i) => {
        if (!p.occupied()) return null;
        const v = this.camVotes[i].filter((c) => t - c.t < 4);
        const top = v.length ? Object.entries(v.reduce((a, c) => ((a[c.sp] = (a[c.sp] || 0) + c.conf), a), {})).sort((a, b) => b[1] - a[1])[0][0] : null;
        return { sp: top, mass: p.current() };
      });
      const trayV = this.camVotes[4].filter((c) => t - c.t < 4);
      return {
        t, clock: fmtT(t), date: this.wx.dateOf(t).toISOString().slice(0, 10), weekday: this.wx.dateOf(t).toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' }),
        online: this.online,
        weather: { temp: w.temp, precip: w.precip, wind: w.wind, rise: fmtH(w.rise), set: fmtH(w.set), tminNext: w.tminNext, sunElev: w.sunElev, lux: w.lux, season: w.season },
        seed: { g: seed, pct: seed / this.cap, cap: this.cap, forecast: fc.text, empty: fc.empty ? fc.empty.label : null, rate: this.rateEwma },
        live: { perch: live, tray: this.tray.state === 'occ' ? { mass: this.tray.occupant(), sp: trayV.length ? trayV[trayV.length - 1].sp : null } : null, heavy: this.heavy ? Math.round(this.heavy.mass) : null },
        counts: { visits: dd.visits, seen: Object.keys(dd.species).length, heard: heardOnly.length, yesterday: yd ? yd.visits : null },
        notes: this.notes.slice(0, 60),
        visits: this.visits.slice(0, 80).map((v) => ({ id: v.id, t0: v.t0, t1: v.t1, sp: v.sp, conf: v.conf, mass: v.mass, kind: v.kind, slot: v.slot, cam: v.cam })),
        species: spStats, heardOnly,
        hourly: dd.hourly, hourlyY: yd ? yd.hourly : null,
        seedHist: this.seedHourly.slice(-72).map((x) => [x.t, Math.round(x.seed)]),
        fat,
        sounds: this.sounds.slice(0, 40).map((s) => ({ t: s.t, sp: s.sp, type: s.type, conf: s.conf, snr: s.snr, heardOnly: s.heardOnly })),
        photoReq: this.photoReq.slice(0, 10),
        convo: this.convo.slice(0, 20), callTypes: dd.types || { song: 0, call: 0, alarm: 0 },
        device: { ...(this.bayStatus || {}), camQ: this.camQ.length ? mean(this.camQ.slice(-60)) : null, scales: extra.scales || null, cameraDuty: this.busy.cameraDuty,
                  lastClean: this.lastClean, visitsSinceClean: this.visitsSinceClean },
        firstSong: Object.entries(dd.firstSong).map(([s, tt]) => ({ sp: s, en: L.SPECIES_BY_ID[s].en, t: tt })).sort((a, b) => a.t - b.t),
        ...extra.top,
      };
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
