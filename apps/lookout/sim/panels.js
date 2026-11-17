/* Lookout simulator: the instrument dock (canvas charts and tables). Reads the world; never changes it. */
(function (g) {
  const L = g.Lookout;
  const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const C = () => ({ text: css('--text'), mute: css('--mute'), faint: css('--faint'), line: css('--line'), robin: css('--robin'), tit: css('--tit'), sky: css('--sky'), violet: css('--violet'), red: css('--red'), leaf: css('--leaf'), raise: css('--raise') });
  const hex = (n) => '#' + n.toString(16).padStart(6, '0');
  const spColor = (id) => { const s = L.SPECIES_BY_ID[id]; if (!s || !s.look) return '#9aa'; const c = s.look.belly; const dark = (c >> 16) + ((c >> 8) & 255) + (c & 255) < 160; return hex(dark ? (s.look.beak || 0xcccccc) : c); };
  L.spColor = spColor;
  const TYPE_COL = (c) => ({ song: c.leaf, call: c.sky, alarm: c.red });
  const fmtT = L.fmtT;
  const fmtS = (t) => { const s = ((t % 86400) + 86400) % 86400; return fmtT(t) + ':' + String(Math.floor(s % 60)).padStart(2, '0'); };

  function prep(cv) {
    const r = cv.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(r.width * d) || cv.height !== Math.round(r.height * d)) { cv.width = Math.round(r.width * d); cv.height = Math.round(r.height * d); }
    const ctx = cv.getContext('2d'); ctx.setTransform(d, 0, 0, d, 0, 0); ctx.clearRect(0, 0, r.width, r.height);
    return { ctx, w: r.width, h: r.height };
  }
  const font = (px, w = 400, fam = 'Inter, system-ui, sans-serif') => `${w} ${px}px ${fam}`;
  const mono = (px, w = 400) => `${w} ${px}px "JetBrains Mono", Consolas, monospace`;

  /* ---------- scales ---------- */
  L.drawScales = function (cv, side, world) {
    const { ctx, w, h } = prep(cv), c = C();
    const hs = world.hist.scales; if (hs.length < 2) return;
    const tNow = hs[hs.length - 1][0], span = 60, t0 = tNow - span;
    const lanes = 5, padL = 120, padR = 10, laneH = (h - 22) / lanes;
    const X = (t) => padL + (t - t0) / span * (w - padL - padR);
    const compact = laneH < 50;   // a short dock: short names, tighter text, no lower axis value
    const names = compact ? ['Tray + hopper', 'Perch 1', 'Perch 2', 'Perch 3', 'Perch 4']
      : ['Tray + hopper (3 kg cell)', 'Perch 1 (300 g)', 'Perch 2 (300 g)', 'Perch 3 (300 g)', 'Perch 4 (300 g)'];
    const app = world.app;
    for (let li = 0; li < lanes; li++) {
      const y0 = 4 + li * laneH, y1 = y0 + laneH - 6;
      const vals = hs.filter((r) => r[0] >= t0).map((r) => [r[0], r[li + 1]]);
      let lo, hi;
      if (li === 0) { const v = vals.map((x) => x[1]); lo = Math.min(...v) - 6; hi = Math.max(...v) + 6; if (hi - lo < 30) { const m = (hi + lo) / 2; lo = m - 15; hi = m + 15; } }
      else { lo = -2; hi = Math.max(34, ...vals.map((x) => x[1] + 4)); }
      const Y = (v) => y1 - (v - lo) / (hi - lo) * (y1 - y0);
      ctx.fillStyle = 'rgba(255,255,255,0.025)'; ctx.fillRect(padL, y0, w - padL - padR, y1 - y0);
      // app visits on this channel
      const slot = li === 0 ? 4 : li - 1;
      for (const v of app.visits) {
        if (v.slot !== slot || v.t1 < t0) continue;
        if (v.t0 > tNow) continue;
        const a = X(Math.max(t0, v.t0)), b = X(Math.min(tNow, v.t1));
        ctx.fillStyle = spColor(v.sp) + '33'; ctx.fillRect(a, y0, b - a, y1 - y0);
        ctx.fillStyle = c.text; ctx.font = font(10.5, 600);
        const sp = L.SPECIES_BY_ID[v.sp];
        if (b - a > 40) ctx.fillText(`${sp.en}${v.mass ? ' ' + v.mass.toFixed(1) + ' g' : ''}`, a + 3, y0 + 11);
      }
      if (li > 0) { const p = app.perch[li - 1]; if (p.occupied()) { const a = X(Math.max(t0, p.t0)); ctx.fillStyle = 'rgba(240,210,76,0.12)'; ctx.fillRect(a, y0, X(tNow) - a, y1 - y0); ctx.fillStyle = c.tit; ctx.font = font(10.5, 600); ctx.fillText('weighing…', a + 3, y1 - 4); } }
      // trace
      ctx.strokeStyle = li === 0 ? c.robin : c.sky; ctx.lineWidth = 1.4; ctx.beginPath();
      vals.forEach(([t, v], i) => { const x = X(t), y = Y(v); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.stroke();
      // labels
      const now = `${vals.length ? vals[vals.length - 1][1].toFixed(li === 0 ? 1 : 2) : '–'} g`;
      if (compact) {
        ctx.fillStyle = c.mute; ctx.font = font(10.5, 500); ctx.fillText(names[li], 8, y0 + 11);
        ctx.fillStyle = c.text; ctx.font = mono(11.5, 600); ctx.fillText(now, 8, y0 + Math.min(25, laneH - 4));
        ctx.fillStyle = c.faint; ctx.font = mono(9); ctx.fillText(hi.toFixed(0), padL - 26, y0 + 9);
      } else {
        ctx.fillStyle = c.mute; ctx.font = font(11, 500); ctx.fillText(names[li], 8, y0 + 13);
        ctx.fillStyle = c.text; ctx.font = mono(13, 600); ctx.fillText(now, 8, y0 + 31);
        ctx.fillStyle = c.faint; ctx.font = mono(9.5); ctx.fillText(hi.toFixed(0), padL - 26, y0 + 9); ctx.fillText(lo.toFixed(0), padL - 26, y1);
      }
    }
    ctx.fillStyle = c.faint; ctx.font = mono(10);
    for (let s = 0; s <= span; s += 10) { const x = X(t0 + s); ctx.fillText(s === span ? 'now' : `−${span - s} s`, x - 10, h - 6); }
    const w0 = world.weather(), l = world.nature.loads(world.t);
    side.innerHTML = `<h5>Now</h5><div class="kv">
      <span>Wind</span><span>${w0.wind.toFixed(1)} m/s</span>
      <span>Seed (true)</span><span>${world.nature.seed.toFixed(0)} g</span>
      <span>Tray load (true)</span><span>${l.tray.toFixed(1)} g</span>
      ${l.perch.map((p, i) => `<span>Perch ${i + 1} (true)</span><span>${p.toFixed(2)} g</span>`).join('')}
      <span>Snow in tray</span><span>${world.nature.snowTray.toFixed(1)} g</span></div>
      <p style="color:var(--faint);font-size:11.5px;margin:10px 0 0">10 readings/s per cell through the firmware filter (median of 5, then IIR). A weighing counts when the reading holds within ±0.2 g for 1 s.</p>`;
  };

  /* ---------- sound: spectrogram ---------- */
  L.drawSound = function (cv, side, world, truth) {
    const { ctx, w, h } = prep(cv), c = C(), tc = TYPE_COL(c);
    const span = 30, tNow = world.t, t0 = tNow - span, fMax = 10000, padL = 44, padB = 18;
    const X = (t) => padL + (t - t0) / span * (w - padL - 8);
    const Y = (f) => (h - padB) - f / fMax * (h - padB - 6);
    const w0 = world.weather(), noise = world.mic.noiseDb(w0);
    ctx.fillStyle = '#0b1210'; ctx.fillRect(padL, 6, w - padL - 8, h - padB - 6);
    // noise floor: wind is low-frequency, rain is broadband
    const nk = L.clamp((noise - 28) / 30, 0, 1);
    for (let i = 0; i < 260 * nk; i++) { const f = Math.random() < 0.7 ? Math.random() * 1800 : Math.random() * fMax; ctx.fillStyle = `rgba(90,140,120,${0.15 + 0.25 * Math.random()})`; ctx.fillRect(padL + Math.random() * (w - padL - 8), Y(f), 2, 2); }
    for (const call of world.hist.spect) {
      if (call.t > tNow || call.t + 4 < t0) continue;
      const det = call.det;
      const snr = det ? det.snr : 0;
      const a = det ? L.clamp(0.35 + snr / 40, 0.35, 1) : 0.18;
      const col = det ? tc[det.type] : '#8a9a92';
      for (const s of call.strokes) {
        const xa = X(call.t + s[0]), xb = X(call.t + s[0] + s[1]);
        if (xb < padL) continue;
        const steps = Math.max(2, Math.round((xb - xa) / 2));
        ctx.globalAlpha = a * (s[5] ?? 1);
        ctx.fillStyle = col;
        for (let k = 0; k < steps; k++) {
          const u = k / (steps - 1), f = s[2] + (s[3] - s[2]) * u, bw = Math.max(120, s[4]);
          const x = xa + (xb - xa) * u;
          ctx.fillRect(x, Y(f + bw / 2), Math.max(1.6, (xb - xa) / steps + 0.6), Math.max(1.5, Y(f - bw / 2) - Y(f + bw / 2)));
        }
      }
      ctx.globalAlpha = 1;
      const x = X(call.t);
      if (x > padL && det) {
        ctx.fillStyle = col; ctx.font = font(10.5, 600);
        const top = Math.min(...call.strokes.map((s) => Y(Math.max(s[2], s[3]) + s[4] / 2)));
        const nm = L.birdName ? L.birdName : (id) => L.SPECIES_BY_ID[id].en;
        let label = `${nm(det.sp)} · ${det.type}`;
        if (truth && (det.sp !== call.sp || L.Mic && ({ song: 'song', contact: 'call', food: 'call', alarm: 'alarm', mobbing: 'alarm', heard: 'song' })[call.type] !== det.type)) label += `  (truly ${L.SPECIES_BY_ID[call.sp].en} ${call.type})`;
        ctx.fillText(label, x, Math.max(16, top - 4));
      } else if (x > padL && truth) { ctx.fillStyle = c.faint; ctx.font = font(10); ctx.fillText(`missed: ${L.SPECIES_BY_ID[call.sp].en} ${call.type}`, x, Y(call.strokes[0][2]) - 6); }
    }
    ctx.fillStyle = c.faint; ctx.font = mono(10);
    for (let f = 0; f <= fMax; f += 2000) ctx.fillText(`${f / 1000}k`, 8, Y(f) + 3);
    for (let s = 0; s <= span; s += 5) ctx.fillText(s === span ? 'now' : `−${span - s} s`, X(t0 + s) - 10, h - 4);
    const recent = world.app.sounds.slice(0, 8);
    side.innerHTML = `<h5>Microphone</h5><div class="kv"><span>Noise floor</span><span>${noise.toFixed(0)} dB</span><span>Wind</span><span>${w0.wind.toFixed(1)} m/s</span><span>Rain</span><span>${w0.precip === 'rain' ? 'yes' : 'no'}</span></div>
      <h5 style="margin-top:12px">Classifier</h5><p style="font-size:11.5px;color:var(--mute);margin:0 0 8px">${world.mic.source}. Colours: <span style="color:${c.leaf}">song</span> · <span style="color:${c.sky}">call</span> · <span style="color:${c.red}">alarm</span>. Grey = not heard.</p>
      <h5>Last detections</h5>${recent.map((s) => `<div style="font-size:12px"><span class="mono" style="color:var(--faint)">${fmtS(s.t)}</span> ${L.SPECIES_BY_ID[s.sp].en} · <span style="color:${tc[s.type]}">${s.type}</span></div>`).join('')}`;
  };

  /* ---------- bay and power: last 24 h ---------- */
  L.drawBay = function (cv, side, world) {
    const { ctx, w, h } = prep(cv), c = C();
    const hc = world.hist.climate, now = world.t, span = 24 * 3600, t0 = now - span;
    const padL = 40, padR = 46, padT = 10, padB = 20;
    const X = (t) => padL + (t - t0) / span * (w - padL - padR);
    const rows = hc.filter((r) => r[0] >= t0);
    const temps = rows.flatMap((r) => [r[1], r[2], r[3]]);
    let lo = Math.floor(Math.min(-5, ...temps) / 5) * 5, hi = Math.ceil(Math.max(15, ...temps) / 5) * 5;
    const Y = (v) => h - padB - (v - lo) / (hi - lo) * (h - padT - padB);
    const Y2 = (p) => h - padB - p / 100 * (h - padT - padB);
    ctx.strokeStyle = c.line; ctx.lineWidth = 1; ctx.fillStyle = c.faint; ctx.font = mono(10);
    for (let v = lo; v <= hi; v += 5) { ctx.beginPath(); ctx.moveTo(padL, Y(v)); ctx.lineTo(w - padR, Y(v)); ctx.stroke(); ctx.fillText(`${v}°`, 6, Y(v) + 3); }
    for (let p = 0; p <= 100; p += 25) ctx.fillText(`${p}%`, w - padR + 6, Y2(p) + 3);
    // heater area and fan ticks
    ctx.fillStyle = 'rgba(239,108,108,0.18)'; ctx.beginPath(); ctx.moveTo(X(rows[0]?.[0] ?? now), Y2(0));
    rows.forEach((r) => ctx.lineTo(X(r[0]), Y2(r[4]))); ctx.lineTo(X(rows[rows.length - 1]?.[0] ?? now), Y2(0)); ctx.fill();
    ctx.fillStyle = c.violet; rows.forEach((r) => { if (r[5]) ctx.fillRect(X(r[0]), h - padB - 4, 1.5, 4); });
    const line = (idx, col, Yf, wd = 1.6) => { ctx.strokeStyle = col; ctx.lineWidth = wd; ctx.beginPath(); rows.forEach((r, i) => { const x = X(r[0]), y = Yf(r[idx]); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.stroke(); };
    line(1, c.sky, Y); line(2, c.robin, Y, 2); line(3, c.tit, Y, 1.2); line(6, c.leaf, Y2, 1.4);
    ctx.setLineDash([3, 3]); ctx.strokeStyle = c.red; ctx.beginPath(); ctx.moveTo(padL, Y(5)); ctx.lineTo(w - padR, Y(5)); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = c.red; ctx.font = font(10); ctx.fillText('+5 °C: no charging below', padL + 4, Y(5) - 4);
    ctx.fillStyle = c.faint; ctx.font = mono(10);
    for (let k = 0; k <= 24; k += 4) { const t = t0 + k * 3600; ctx.fillText(fmtT(t), X(t) - 14, h - 5); }
    const leg = [['outside', c.sky], ['bay', c.robin], ['battery', c.tit], ['charge %', c.leaf], ['heater %', 'rgba(239,108,108,.7)'], ['fan', c.violet]];
    let lx = padL + 8; ctx.font = font(10.5, 500); leg.forEach(([n, col]) => { ctx.fillStyle = col; ctx.fillRect(lx, padT + 2, 9, 9); ctx.fillStyle = c.mute; ctx.fillText(n, lx + 13, padT + 10); lx += ctx.measureText(n).width + 28; });
    const s = world.bay.status();
    side.innerHTML = `<h5>Bay and power now</h5><div class="kv">
      <span>Bay air</span><span>${s.bay.toFixed(1)} °C</span><span>Battery</span><span>${s.batt.toFixed(1)} °C</span>
      <span>Heater</span><span>${s.heater} % · ${s.heaterW.toFixed(2)} W</span><span>Fan</span><span>${s.fan ? 'on' : 'off'}</span>
      <span>Phone 5 V</span><span class="${s.v5 ? 'ok' : 'bad'}">${s.v5 ? 'on' : 'off'}${s.lockCold ? ' (cold lock)' : s.lockHot ? ' (hot lock)' : ''}</span>
      <span>Charge</span><span>${s.soc.toFixed(0)} %${s.charging ? ' ↑' : ''}</span><span>Battery care</span><span>${s.limit80 ? '40–80 %' : 'off'}</span>
      <span>Phone draws</span><span>${s.phoneW.toFixed(2)} W</span><span>From 12 V</span><span>${s.p12.toFixed(2)} W · ${(s.i12 * 1000).toFixed(0)} mA</span>
      <span>Phone</span><span class="${s.phoneOn ? 'ok' : 'bad'}">${s.phoneOn ? 'on' : 'off'}</span></div>
      <p style="color:var(--faint);font-size:11.5px;margin:10px 0 0">Same rules as the firmware's climate.c: heater PI to +${L.DATA.climate.heat_set_c} °C, fan on ${L.DATA.climate.fan_on_c} / off ${L.DATA.climate.fan_off_c} °C, 5 V locked below +${L.DATA.climate.charge_min_c} °C and above +${L.DATA.climate.charge_max_c} °C. Heat loss UA = ${L.DATA.thermal.ua_w_per_k.toFixed(3)} W/K from thermal.py.</p>`;
  };

  /* ---------- seed ---------- */
  L.drawSeed = function (cv, side, world) {
    const { ctx, w, h } = prep(cv), c = C();
    const hc = world.hist.climate, now = world.t, span = 72 * 3600, t0 = now - span;
    const padL = 44, padR = 10, padT = 12, padB = 20;
    const rows = hc.filter((r) => r[0] >= t0);
    const cap = world.nature.capacity;
    const top = Math.max(cap, ...rows.flatMap((r) => [r[10], r[11]])) * 1.06;    // snow and soaked seed can read above full
    const X = (t) => padL + (t - t0) / span * (w - padL - padR), Y = (v) => h - padB - v / top * (h - padT - padB);
    ctx.strokeStyle = c.line; ctx.fillStyle = c.faint; ctx.font = mono(10);
    for (let v = 0; v <= top; v += top > 1400 ? 400 : 200) { ctx.beginPath(); ctx.moveTo(padL, Y(v)); ctx.lineTo(w - padR, Y(v)); ctx.stroke(); ctx.fillText(`${v} g`, 4, Y(v) + 3); }
    ctx.setLineDash([4, 3]); ctx.strokeStyle = c.mute; ctx.beginPath(); ctx.moveTo(padL, Y(cap)); ctx.lineTo(w - padR, Y(cap)); ctx.stroke(); ctx.setLineDash([]); ctx.fillText('hopper full', w - padR - 70, Y(cap) - 4);
    // night shading
    for (let t = Math.floor(t0 / 3600) * 3600; t < now; t += 1800) { const wx = world.wx.at(t); if (wx.sunElev < 0) { ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(X(t), padT, X(t + 1800) - X(t) + 0.5, h - padT - padB); } }
    const line = (idx, col, wd) => { ctx.strokeStyle = col; ctx.lineWidth = wd; ctx.beginPath(); rows.forEach((r, i) => { const x = X(r[0]), y = Y(Math.max(0, r[idx])); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.stroke(); };
    line(10, c.mute, 1.2); line(11, c.robin, 2);
    ctx.fillStyle = c.faint; ctx.font = mono(10);
    for (let k = 0; k <= 72; k += 12) { const t = t0 + k * 3600; ctx.fillText(`${world.wx.dateOf(t).toISOString().slice(5, 10)} ${fmtT(t)}`, X(t) - 30, h - 5); }
    ctx.font = font(10.5, 500); ctx.fillStyle = c.robin; ctx.fillText('app estimate', padL + 8, padT + 10); ctx.fillStyle = c.mute; ctx.fillText('true seed', padL + 90, padT + 10);
    const fc = world.app.forecast(world.t, world.app.tray.seed());
    side.innerHTML = `<h5>Seed</h5><div class="kv"><span>True</span><span>${world.nature.seed.toFixed(0)} g</span><span>App reads</span><span>${world.app.tray.seed().toFixed(0)} g</span>
      <span>Rain in seed</span><span>${world.nature.seedWater.toFixed(1)} g</span><span>Snow in tray</span><span>${world.nature.snowTray.toFixed(1)} g</span>
      <span>Eaten</span><span>${world.nature.eaten.toFixed(0)} g</span><span>Spilled</span><span>${world.nature.spilled.toFixed(0)} g</span>
      <span>Rate (app)</span><span>${world.app.rateEwma ? world.app.rateEwma.toFixed(0) + ' g/h' : '–'}</span></div>
      <p style="font-size:12px;margin:10px 0 0">${fc.text}</p><p style="color:var(--faint);font-size:11.5px">Snow, rain soaked into the seed and spilled seed make the scale's reading differ from the truth.</p>`;
  };

  /* ---------- truth vs app ---------- */
  L.drawValid = function (el, world) {
    const m = world.metricSummary();
    const hawks = world.nature.events.filter((e) => e.kind === 'hawk').map((e) => e.t);
    const alarms = world.app.notes.filter((n) => n.title === 'Alarm').map((n) => n.t);
    const hit = hawks.filter((t) => alarms.some((a) => a > t - 5 && a < t + 120)).length;
    const fa = alarms.filter((a) => !hawks.some((t) => a > t - 5 && a < t + 120)).length;
    const pct = (v) => (v === null || v === undefined ? '–' : (v * 100).toFixed(0) + ' %');
    const tv = world.nature.truthVisits.slice(-14).reverse();
    const rows = tv.map((v) => {
      const slot = v.kind === 'perch' ? v.slot : 4;
      const a = world.app.visits.find((x) => x.slot === slot && x.t0 < v.t1 + 1 && x.t1 > v.t0 - 1);
      const sp = L.SPECIES_BY_ID[v.sp];
      return `<tr><td class="mono">${fmtS(v.t0)}</td><td>${v.kind === 'perch' ? 'perch ' + (v.slot + 1) : 'tray'}</td><td>${sp.en}</td><td class="mono">${v.mass.toFixed(2)} g</td>
        <td class="${a ? (a.sp === v.sp ? 'ok' : 'bad') : 'bad'}">${a ? L.SPECIES_BY_ID[a.sp].en + ' (' + Math.round(a.conf * 100) + ' %)' : 'missed'}</td><td class="mono">${a && a.mass ? a.mass.toFixed(2) + ' g' : '–'}</td></tr>`;
    }).join('');
    el.innerHTML = `<div class="tiles">
      <div class="tile"><div class="v">${pct(m.found)}</div><div class="l">true visits the app found</div><div class="s">${m.truth} visits scored (tray flocks count as one)</div></div>
      <div class="tile"><div class="v">${pct(m.species)}</div><div class="l">species right</div><div class="s">camera + mass + sound</div></div>
      <div class="tile"><div class="v">${m.massRms !== null ? m.massRms.toFixed(2) + ' g' : '–'}</div><div class="l">weighing error (RMS)</div><div class="s">bias ${m.massBias !== null ? m.massBias.toFixed(2) : '–'} g, ${m.n} weighings</div></div>
      <div class="tile"><div class="v">${hit} / ${hawks.length}</div><div class="l">hawk passes caught</div><div class="s">${fa} false alarm${fa === 1 ? '' : 's'}</div></div>
      <div class="tile"><div class="v">${(world.cam.quality(world.weather(), world.nature) * 100).toFixed(0)} %</div><div class="l">camera picture quality</div><div class="s">light, rain, window ${(world.nature.window * 100).toFixed(0)} % dirty</div></div>
    </div>
    <table class="t"><thead><tr><th>Landed</th><th>Where</th><th>Truth</th><th>True mass</th><th>App said</th><th>App weighed</th></tr></thead><tbody>${rows}</tbody></table>`;
  };

  L.drawLog = function (el, world) {
    const ev = world.nature.events.slice(-60).reverse().filter((e) => e.kind !== 'song');
    const names = { hawk: 'Sparrowhawk passes', cat: 'Cat arrives', 'cat-gone': 'Cat leaves', squirrel: 'Squirrel comes', 'squirrel-left': 'Squirrel leaves', 'squirrel-shooed': 'Squirrel shooed', 'squirrel-baffled': 'Squirrel stopped by the baffle', refill: 'You refill', clean: 'You clean the tray', wipe: 'You wipe the window', scout: 'Sparrow scout chirrups', flock: 'Sparrow flock arrives' };
    el.innerHTML = `<table class="t"><thead><tr><th>Time</th><th>What really happened (the app never sees this list)</th></tr></thead><tbody>${ev.map((e) => `<tr><td class="mono">d${Math.floor(e.t / 86400) + 1} ${fmtS(e.t)}</td><td>${names[e.kind] || e.kind}${e.n ? ' (' + e.n + ')' : ''}${e.chirrups ? ' (' + e.chirrups + ' chirrups)' : ''}${e.g ? ' (+' + e.g + ' g)' : ''}${e.eaten ? ' (ate ' + e.eaten + ' g)' : ''}</td></tr>`).join('')}</tbody></table>`;
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
