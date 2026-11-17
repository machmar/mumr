// The 15" phone's screen: the five tabs of the Lookout app (simulator/app.html + appui/ui.js) drawn with Canvas 2D from the app's snapshot into a 1080 x 2340 texture
// (360 x 780 layout units at 3x). The Live tab is look/phone-live.js drawLive, unchanged; the other four are ported from ui.js (same cards, order, wording and tokens),
// with the same header, status bar, tab bar and banner. No DOM beyond the context; THREE is not needed. Sizes and strings: appui/layout.js.
//   drawPhone(g, s, ctx) -> { boxes: [{ id, x, y, w, h }], height }   boxes in layout units, as they are on the screen now; height: how far the tab's content reaches
//   s    the snapshot (core/app.js snapshot()); ctx: { tab, scroll, clock 'hh:mm', lang, press: { id: 0..1 }, status: null | 'sending' | 'confirmed' | 'noanswer',
//        banner: null | { note, u }, open: id of the expanded notification, filter, cleared (notes up to this id are cleared), fat (species id), cam, camBoxes, camQ, name(sp), look(sp), names }
import { VOICE, FONT } from '../look/look.js';
import { drawLive, avatar } from '../look/phone-live.js';
import { LW, LH, TAB_H, TOP, LIVE_H, TABS, LEVELS, FILTERS, FANS, STR, cap } from './layout.js';

const P = VOICE.product;
const rr = (g, x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
function t(g, s, x, y, { px = 13, wt = 500, fam = FONT.ui, col = P.ink, al = 'left', base = 'alphabetic', max = 0 } = {}) {
  g.font = `${wt} ${px}px ${fam}`; g.fillStyle = col; g.textAlign = al; g.textBaseline = base;
  if (max) while (s.length > 1 && g.measureText(s).width > max) s = s.slice(0, -2) + '…';
  g.fillText(s, x, y);
}
const card = (g, x, y, w, h) => { rr(g, x, y, w, h, 14); g.fillStyle = P.card; g.fill(); g.lineWidth = 1; g.strokeStyle = P.line; g.stroke(); };
const LEV = { food: P.orange, alarm: P.red, sound: P.violet, device: P.blue, info: P.green };
const txt = (v, lang = 'en') => (typeof v === 'string' ? v : v ? v[lang] || v.en || '' : '');
const two = (n) => String(n).padStart(2, '0');
const fmtT = (s) => { s = ((s % 86400) + 86400) % 86400; return `${two(Math.floor(s / 3600))}:${two(Math.floor((s % 3600) / 60))}`; };
// a pill button: green when on, a darker wash while a fingertip is in it (DESIGN.md 3.4)
function pill(g, boxes, ctx, id, x, y, w, h, label, on = false, px = 12) {
  const d = (ctx.press && ctx.press[id]) || 0, k = 0.04 * d;
  g.save(); g.translate(x + w / 2, y + h / 2); g.scale(1 - k, 1 - k); g.translate(-(x + w / 2), -(y + h / 2));
  rr(g, x, y, w, h, h / 2); g.fillStyle = on ? P.green2 : P.card; g.fill(); g.lineWidth = 1.2; g.strokeStyle = on ? P.green : P.line; g.stroke();
  if (d) { rr(g, x, y, w, h, h / 2); g.fillStyle = `rgba(45,90,67,${0.08 + 0.12 * d})`; g.fill(); }
  t(g, label, x + w / 2, y + h / 2 + 1, { px, wt: 600, col: on ? P.green : P.ink, al: 'center', base: 'middle', max: w - 8 });
  g.restore();
  boxes.push({ id, x, y: y - (ctx._sy || 0), w, h });
}
function wrap(g, s, maxW, px, wt) { g.font = `${wt} ${px}px ${FONT.ui}`; const out = []; let line = ''; for (const w of s.split(' ')) { const tryL = line ? `${line} ${w}` : w; if (g.measureText(tryL).width > maxW && line) { out.push(line); line = w; } else line = tryL; } if (line) out.push(line); return out; }

// a notification card (the Live tab's, with the same dot, title, time and one line), expanded to its full text when it is the open one
function note(g, boxes, ctx, n, y) {
  const lang = ctx.lang, open = ctx.open === n.id, title = txt(n.title, lang), body = txt(n.text, lang);
  let lines = [body], h = 62;
  if (open) { lines = wrap(g, body, LW - 86, 11, 500); h = 52 + lines.length * 14; }
  card(g, 12, y, LW - 24, h); const c = LEV[n.level] || P.green;
  g.fillStyle = c; g.globalAlpha = 0.14; g.beginPath(); g.arc(36, y + 31, 15, 0, 7); g.fill(); g.globalAlpha = 1; g.fillStyle = c; g.beginPath(); g.arc(36, y + 31, 5, 0, 7); g.fill();
  t(g, title, 60, y + 25, { px: 13, wt: 700, max: LW - 130 }); t(g, n.time || '', LW - 26, y + 25, { px: 10, col: P.faint, al: 'right' });
  lines.forEach((l, i) => t(g, l, 60, y + 44 + i * 14, { px: 11, col: P.mute, max: open ? 0 : LW - 86 }));
  boxes.push({ id: `note:${n.id}`, x: 12, y: y - (ctx._sy || 0), w: LW - 24, h });
  return h + 8;
}

function dayLabel(s, tt) {
  const d = Math.floor(tt / 86400), today = Math.floor(s.t / 86400);
  if (d === today) return 'Today'; if (d === today - 1) return 'Yesterday';
  const dt = new Date(Date.parse(`${s.date}T00:00:00Z`) - (today - d) * 86400000);
  return dt.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'UTC' });
}

// ---------------------------------------------------------------- Feed
function feed(g, s, ctx, boxes) {
  const all = (s.notes || []).filter((n) => !(ctx.cleared && n.id <= ctx.cleared)), want = LEVELS[ctx.filter || 'all'], list = want ? all.filter((n) => want.includes(n.level)) : all;
  t(g, 'Notifications', 16, 94, { px: 16, wt: 700, fam: FONT.display }); if (all.length) t(g, String(all.length), 112, 94, { px: 12, col: P.faint });
  pill(g, boxes, ctx, 'feed:clear', LW - 16 - 78, 78, 78, 24, 'Clear all', false, 11);
  let x = 12; const fy = 112;
  for (const [id, label] of FILTERS) {
    const lv = LEVELS[id], k = lv ? all.filter((n) => lv.includes(n.level)).length : all.length, lab = k ? `${label} ${k}` : label;
    g.font = `600 11px ${FONT.ui}`; const w = g.measureText(lab).width + 20;
    pill(g, boxes, ctx, `filter:${id}`, x, fy, w, 24, lab, (ctx.filter || 'all') === id, 11); x += w + 6;
  }
  let y = 152;
  if (!list.length) {
    const [a, b] = all.length ? STR.noneOfKind : (s.notes || []).length ? STR.caughtUp : STR.feedEmpty;
    card(g, 12, y, LW - 24, 76); t(g, a, 28, y + 32, { px: 14, wt: 700 }); t(g, b, 28, y + 54, { px: 11, col: P.mute, max: LW - 56 });
    return y + 90;
  }
  let day = null;
  for (const n of list.slice(0, 60)) {
    const d = Math.floor(n.t / 86400);
    if (d !== day) { day = d; t(g, dayLabel(s, n.t).toUpperCase(), 16, y + 12, { px: 10, wt: 700, col: P.faint }); y += 22; }
    y += note(g, boxes, ctx, n, y);
  }
  return y + 10;
}

// ---------------------------------------------------------------- Birds
function birds(g, s, ctx, boxes) {
  const name = (id) => { const sp = ctx.names[id] || {}; return ctx.lang === 'cz' ? cap(sp.cz || id) : sp.en || id; }, other = (id) => { const sp = ctx.names[id] || {}; return ctx.lang === 'cz' ? sp.en || id : cap(sp.cz || id); };
  const rows = (s.species || []).filter((x) => x.week);
  let y = 84; const h = 14 + 24 + Math.max(1, rows.length) * 78;
  card(g, 12, y, LW - 24, h); t(g, 'At the feeder', 26, y + 28, { px: 14, wt: 700 }); y += 40;
  if (!rows.length) t(g, 'No visitors yet.', 26, y + 20, { px: 12, col: P.mute });
  for (const x of rows) {
    avatar(g, ctx.look(x.id), 46, y + 26, 20);
    t(g, name(x.id), 76, y + 18, { px: 13, wt: 700, max: 170 });
    t(g, `${other(x.id)} · ${x.la}`, 76, y + 32, { px: 10, col: P.mute, max: 170 });
    t(g, x.massMed ? `${x.massMed.toFixed(1)} g median (${x.massN} weighings, typical ${x.typical} g)` : 'not weighed yet', 76, y + 46, { px: 10, col: P.mute, max: 190 });
    if (x.masses && x.masses.length >= 5) {                                  // the mass histogram (ui.js hist)
      const lo = x.typical * 0.8, hi = x.typical * 1.25, n = 14, bins = new Array(n).fill(0);
      for (const m of x.masses) { const k = Math.floor((m - lo) / (hi - lo) * n); if (k >= 0 && k < n) bins[k]++; }
      const mx = Math.max(1, ...bins); g.fillStyle = P.green;
      bins.forEach((b, i) => { const bh = (b / mx) * 16; rr(g, 76 + i * 6, y + 70 - bh, 5, bh, 1); g.fill(); });
    }
    t(g, String(x.today), LW - 30, y + 24, { px: 20, wt: 800, fam: FONT.display, al: 'right' }); t(g, 'today', LW - 30, y + 38, { px: 10, col: P.mute, al: 'right' });
    t(g, `${x.week} this week`, LW - 30, y + 52, { px: 10, col: P.mute, al: 'right' });
    boxes.push({ id: `sp:${x.id}`, x: 12, y: y - (ctx._sy || 0), w: LW - 24, h: 72 });
    y += 78;
  }
  y += 16;
  card(g, 12, y, LW - 24, 78); t(g, 'Heard, not seen', 26, y + 26, { px: 14, wt: 700 });
  let cx = 26; const hear = s.heardOnly || [];
  if (!hear.length) t(g, 'Nothing yet today.', 26, y + 52, { px: 12, col: P.mute });
  for (const h2 of hear.slice(0, 6)) { const lab = `${name(h2.id)} × ${h2.n}`; g.font = `600 11px ${FONT.ui}`; const w = g.measureText(lab).width + 18; if (cx + w > LW - 26) break; rr(g, cx, y + 38, w, 24, 12); g.fillStyle = P.green2; g.fill(); t(g, lab, cx + 9, y + 54, { px: 11, wt: 600, col: P.green }); cx += w + 6; }
  y += 92;
  const fs = s.firstSong || [], ch = 40 + Math.max(1, fs.length) * 18;
  card(g, 12, y, LW - 24, ch); t(g, 'Dawn chorus today', 26, y + 26, { px: 14, wt: 700 });
  if (!fs.length) t(g, 'No songs yet today.', 26, y + 50, { px: 12, col: P.mute });
  fs.forEach((f, i) => { t(g, fmtT(f.t), 26, y + 50 + i * 18, { px: 12, col: P.faint }); t(g, name(f.sp), 70, y + 50 + i * 18, { px: 12 }); });
  return y + ch + 14;
}

// ---------------------------------------------------------------- Insights
function insights(g, s, ctx, boxes) {
  const cw = LW - 24 - 28, C = { g: P.green, o: P.orange, m: P.faint, l: P.line, b: P.blue, ink: P.ink, card: P.card };
  let y = 84;
  { // visits by hour: bars today, a line for yesterday
    card(g, 12, y, LW - 24, 214); t(g, 'Visits by hour', 26, y + 28, { px: 14, wt: 700 });
    const x0 = 26, h = 150, top = y + 40, mx = Math.max(4, ...s.hourly, ...(s.hourlyY || [0])), bw = (cw - 6) / 24;
    for (let i = 0; i < 24; i++) { const bh = s.hourly[i] / mx * (h - 22); g.fillStyle = C.g; g.fillRect(x0 + 20 + i * bw + 1, top + h - 16 - bh, bw - 2, bh); if (i % 3 === 0) t(g, two(i), x0 + 20 + i * bw, top + h - 3, { px: 10, col: C.m }); }
    if (s.hourlyY) { g.strokeStyle = C.o; g.lineWidth = 1.5; g.beginPath(); s.hourlyY.forEach((v, i) => { const x = x0 + 20 + i * bw + bw / 2, yy = top + h - 16 - v / mx * (h - 22); i ? g.lineTo(x, yy) : g.moveTo(x, yy); }); g.stroke(); }
    t(g, String(mx), x0, top + 10, { px: 10, col: C.m }); t(g, 'Bars: today. Line: yesterday.', 26, y + 204, { px: 11, col: P.mute });
    y += 228;
  }
  { // seed over 3 days
    card(g, 12, y, LW - 24, 200); t(g, 'Seed over 3 days', 26, y + 28, { px: 14, wt: 700 });
    const d = s.seedHist || [], x0 = 26, h = 140, top = y + 40, topV = Math.max(s.seed.cap, ...d.map((v) => v[1]), 1) * 1.05, step = topV > 1200 ? 500 : 250;
    if (d.length > 1) {
      const t0 = d[0][0], t1 = d[d.length - 1][0], X = (tt) => x0 + 32 + (tt - t0) / Math.max(1, t1 - t0) * (cw - 38), Y = (v) => top + h - 16 - v / topV * (h - 24);
      g.lineWidth = 1; g.strokeStyle = C.l; for (let v = 0; v <= topV; v += step) { g.beginPath(); g.moveTo(x0 + 32, Y(v)); g.lineTo(x0 + cw, Y(v)); g.stroke(); t(g, String(v), x0, Y(v) + 3, { px: 10, col: C.m }); }
      g.setLineDash([4, 3]); g.strokeStyle = C.m; g.beginPath(); g.moveTo(x0 + 32, Y(s.seed.cap)); g.lineTo(x0 + cw, Y(s.seed.cap)); g.stroke(); g.setLineDash([]);
      g.fillStyle = 'rgba(217,105,43,0.2)'; g.beginPath(); g.moveTo(X(t0), Y(0)); d.forEach(([tt, v]) => g.lineTo(X(tt), Y(v))); g.lineTo(X(t1), Y(0)); g.fill();
      g.strokeStyle = C.o; g.lineWidth = 2; g.beginPath(); d.forEach(([tt, v], i) => (i ? g.lineTo(X(tt), Y(v)) : g.moveTo(X(tt), Y(v)))); g.stroke();
      t(g, fmtT(t0), x0 + 32, top + h - 3, { px: 10, col: C.m }); t(g, fmtT(t1), x0 + cw - 30, top + h - 3, { px: 10, col: C.m }); t(g, 'full', x0 + cw - 22, Y(s.seed.cap) - 3, { px: 10, col: C.m });
    } else t(g, 'Collecting hourly readings…', 26, y + 70, { px: 12, col: C.m });
    y += 214;
  }
  { // winter fattening
    card(g, 12, y, LW - 24, 292); t(g, 'Winter fattening', 26, y + 28, { px: 14, wt: 700 });
    const days = (s.fat || []).filter((d) => Object.keys(d.sp).length);
    const ids = [...new Set(days.flatMap((d) => Object.keys(d.sp)))].sort((a, b) => days.reduce((n, d) => n + (d.sp[b] ? d.sp[b].nm + d.sp[b].ne : 0), 0) - days.reduce((n, d) => n + (d.sp[a] ? d.sp[a].nm + d.sp[a].ne : 0), 0)).slice(0, 3);
    const sel = ids.includes(ctx.fat) ? ctx.fat : ids[0] || null;
    let sx = LW - 26;
    for (const id of ids.slice().reverse()) { const sp = ctx.names[id] || {}, lab = (ctx.lang === 'cz' ? cap(sp.cz || id) : sp.en || id).replace('House ', '').replace(/ (obecná|obecný|domácí|zahradní|lesní)$/, ''); g.font = `600 10px ${FONT.ui}`; const w = g.measureText(lab).width + 14; sx -= w; pill(g, boxes, ctx, `fat:${id}`, sx, y + 12, w, 22, lab, id === sel, 10); sx -= 4; }
    const x0 = 26, h = 190, top = y + 50;
    if (!sel) t(g, 'Needs a morning and an evening of weighings.', 26, y + 80, { px: 12, col: C.m });
    else {
      const base = ctx.names[sel].mass, vals = days.flatMap((d) => (d.sp[sel] ? [d.sp[sel].m, d.sp[sel].e] : [])).filter(Boolean);
      const lo = Math.min(base * 0.93, ...vals) - 0.2, hi = Math.max(base * 1.12, ...vals) + 0.2, n = Math.max(days.length, 3), cwd = (cw - 40) / n, Y = (v) => top + 10 + (hi - v) / (hi - lo) * (h - 70);
      g.lineWidth = 1;
      for (const v of [lo + 0.2, base, hi - 0.2]) { g.strokeStyle = C.l; g.beginPath(); g.moveTo(x0 + 32, Y(v)); g.lineTo(x0 + cw, Y(v)); g.stroke(); t(g, v.toFixed(1), x0, Y(v) + 3, { px: 10, col: C.m }); }
      days.forEach((d, i) => {
        const x = x0 + 40 + i * cwd + cwd / 2, e = d.sp[sel];
        if (e && e.m && e.e) { g.strokeStyle = C.g; g.lineWidth = 3; g.beginPath(); g.moveTo(x, Y(e.m)); g.lineTo(x, Y(e.e)); g.stroke(); t(g, `+${((e.e - e.m) / e.m * 100).toFixed(0)}%`, x - 12, Y(e.e) - 7, { px: 10, wt: 600 }); }
        if (e && e.m) { g.fillStyle = C.card; g.strokeStyle = C.g; g.lineWidth = 2; g.beginPath(); g.arc(x, Y(e.m), 4.5, 0, 7); g.fill(); g.stroke(); }
        if (e && e.e) { g.fillStyle = C.g; g.beginPath(); g.arc(x, Y(e.e), 4.5, 0, 7); g.fill(); }
        const bh = Math.max(1, -Math.min(0, d.low) * 2.4); g.fillStyle = 'rgba(47,115,168,0.53)'; g.fillRect(x - 9, top + h - 44, 18, bh);
        t(g, `${d.date.slice(8)}.${d.date.slice(5, 7)}.`, x - 13, top + h - 48, { px: 10, col: C.m }); t(g, `${d.low}°`, x - 8, top + h - 40 + bh + 10, { px: 10, col: C.b });
      });
      const sp = ctx.names[sel]; t(g, `${ctx.lang === 'cz' ? cap(sp.cz) : sp.en}, g`, 58, top + 4, { px: 10, col: C.m });
    }
    t(g, '○ first 2 h after sunrise, ● last 2 h before sunset. Bars: the night\'s low.', 26, y + 282, { px: 9, col: P.mute, max: LW - 52 });
    y += 306;
  }
  return y + 10;
}

// ---------------------------------------------------------------- Device
function device(g, s, ctx, boxes) {
  const d = s.device || {}, fmt = (v, u, k = 1) => (v === undefined || v === null ? '–' : v.toFixed(k) + u);
  let y = 84;
  const kv = (rows, y0) => rows.forEach(([a, b], i) => { t(g, a, 26, y0 + i * 20, { px: 12, col: P.mute }); t(g, b, LW - 26, y0 + i * 20, { px: 12, wt: 600, al: 'right', max: 190 }); });
  const rows1 = [['Phone in the bay', d.phoneOn ? 'on' : 'off'], ['Battery', `${fmt(d.soc, ' %', 0)}${d.charging ? ' · charging' : ''}`], ['Bay temperature', fmt(d.bay, ' °C')], ['Battery temperature', fmt(d.batt, ' °C')],
    ['Heater', `${d.heater ?? '–'} %`], ['Fan', d.fan ? 'on' : 'off'], ['Charging', d.lockCold ? 'paused (bay too cold)' : d.lockHot ? 'paused (bay too hot)' : d.v5 ? 'allowed' : 'off'],
    ['Camera', `${d.camQ !== null && d.camQ !== undefined ? `${Math.round(d.camQ * 100)} % sharp` : '–'}${d.cameraDuty < 1 ? ' · half rate' : ''}`], ['Power from the adapter', fmt(d.p12, ' W', 2)]];
  card(g, 12, y, LW - 24, 56 + rows1.length * 20 - 12); t(g, 'Feeder', 26, y + 28, { px: 14, wt: 700 }); kv(rows1, y + 52); y += 56 + rows1.length * 20 - 12 + 10;
  card(g, 12, y, LW - 24, 112); t(g, 'Battery care', 26, y + 28, { px: 14, wt: 700 });
  wrap(g, STR.batteryCare, LW - 52, 11, 500).forEach((l, i) => t(g, l, 26, y + 46 + i * 14, { px: 11, col: P.mute }));
  pill(g, boxes, ctx, 'cmd:limit80:on', 26, y + 78, 150, 26, 'On', !!d.limit80); pill(g, boxes, ctx, 'cmd:limit80:off', 184, y + 78, 150, 26, 'Off', !d.limit80); y += 122;
  card(g, 12, y, LW - 24, 78); t(g, 'Bird names', 26, y + 28, { px: 14, wt: 700 });
  pill(g, boxes, ctx, 'lang:en', 26, y + 40, 150, 26, 'English', ctx.lang === 'en'); pill(g, boxes, ctx, 'lang:cz', 184, y + 40, 150, 26, 'Česky', ctx.lang === 'cz'); y += 88;
  card(g, 12, y, LW - 24, 78); t(g, 'Fan', 26, y + 28, { px: 14, wt: 700 });
  FANS.forEach(([v, l], i) => pill(g, boxes, ctx, `cmd:fan:${v}`, 26 + i * 104, y + 40, 98, 26, l, ctx.fan === v)); y += 88;
  card(g, 12, y, LW - 24, 174); t(g, 'Scales', 26, y + 28, { px: 14, wt: 700 });
  const sc = d.scales || []; kv(['Tray + hopper', 'Perch 1', 'Perch 2', 'Perch 3', 'Perch 4'].map((n, i) => [n, sc[i] !== undefined ? `${sc[i].toFixed(1)} g` : '–']), y + 50);
  [1, 2, 3, 4].forEach((i) => pill(g, boxes, ctx, `cmd:tare:${i}`, 26 + ((i - 1) % 2) * 158, y + 118 + Math.floor((i - 1) / 2) * 28, 150, 24, `Zero perch ${i}`, false, 11)); y += 184;
  const days = d.lastClean !== undefined ? Math.max(0, Math.round((s.t - d.lastClean) / 86400)) : '–';
  card(g, 12, y, LW - 24, 108); t(g, 'Cleaning', 26, y + 28, { px: 14, wt: 700 });
  wrap(g, `${days} days and ${d.visitsSinceClean ?? '–'} visits since the tray was last cleaned.`, LW - 52, 11, 500).forEach((l, i) => t(g, l, 26, y + 46 + i * 14, { px: 11, col: P.mute }));
  pill(g, boxes, ctx, 'cmd:cleaned', 26, y + 74, 160, 26, 'I cleaned the tray'); y += 118;
  wrap(g, STR.footer, LW - 40, 10, 500).forEach((l, i) => t(g, l, LW / 2, y + 12 + i * 13, { px: 10, col: P.faint, al: 'center' }));
  return y + 50;
}

const CONTENT = { feed, birds, insights, device };

// the status bar, the header and the pill, the command status, the tab bar and a notification banner round a tab that is not Live (Live's are drawLive's own)
function chrome(g, s, ctx, boxes, active) {
  t(g, ctx.clock, 20, 20, { px: 12, wt: 600 }); t(g, '▮▮▮  ◔ 82%', LW - 20, 20, { px: 11, col: P.mute, al: 'right' });
  t(g, TABS.find((q) => q[0] === active)[1] === 'Feed' ? 'Feed' : TABS.find((q) => q[0] === active)[1], 16, 58, { px: 24, wt: 800, fam: FONT.display });
  const on = s.online, pill2 = on ? 'Feeder online' : 'Feeder offline';
  g.font = `600 11px ${FONT.ui}`; const pw = g.measureText(pill2).width + 26;
  rr(g, LW - 16 - pw, 41, pw, 22, 11); g.fillStyle = on ? P.green2 : P.red2; g.fill(); g.fillStyle = on ? P.green : P.red; g.beginPath(); g.arc(LW - 16 - pw + 11, 52, 3.5, 0, 7); g.fill();
  t(g, pill2, LW - 16 - pw + 19, 56, { px: 11, wt: 600, col: on ? P.green : P.red });
}
function bars(g, s, ctx, boxes, active) {
  if (ctx.status) {
    const ok = ctx.status === 'confirmed', bad = ctx.status === 'noanswer';
    rr(g, 12, LH - 96, LW - 24, 30, 15); g.fillStyle = ok ? P.green : bad ? P.red : P.ink; g.fill();
    t(g, ok ? STR.confirmed : bad ? STR.noAnswer : STR.sending, LW / 2, LH - 76, { px: 12, wt: 600, col: '#fff', al: 'center' });
  }
  g.fillStyle = P.card; g.fillRect(0, LH - TAB_H, LW, TAB_H); g.fillStyle = P.line; g.fillRect(0, LH - TAB_H, LW, 1);
  TABS.forEach(([id, l], i) => {
    const w = LW / 5, x = i * w, on = id === active, d = (ctx.press && ctx.press[`tab:${id}`]) || 0;
    if (d) { rr(g, x + 6, LH - 54, w - 12, 46, 12); g.fillStyle = `rgba(45,90,67,${0.08 + 0.1 * d})`; g.fill(); }
    g.fillStyle = on ? P.green : P.faint; rr(g, x + w / 2 - 10, LH - 46, 20, 16, 5); g.globalAlpha = on ? 1 : 0.45; g.fill(); g.globalAlpha = 1;
    t(g, l, x + w / 2, LH - 16, { px: 10, wt: on ? 700 : 500, col: on ? P.green : P.mute, al: 'center' });
    if (active !== 'live') boxes.push({ id: `tab:${id}`, x, y: LH - TAB_H, w, h: TAB_H });
  });
  if (ctx.banner && active !== 'live') {
    const n = ctx.banner.note, y = -80 + 92 * ctx.banner.u;
    g.shadowColor = 'rgba(0,0,0,0.25)'; g.shadowBlur = 16; rr(g, 10, y, LW - 20, 70, 16); g.fillStyle = P.card; g.fill(); g.shadowColor = 'transparent';
    g.fillStyle = { alarm: P.red, food: P.orange }[n.level] || P.green; g.beginPath(); g.arc(34, y + 35, 6, 0, 7); g.fill();
    t(g, txt(n.title, ctx.lang), 52, y + 29, { px: 13, wt: 700, max: LW - 80 }); t(g, txt(n.text, ctx.lang), 52, y + 48, { px: 11, col: P.mute, max: LW - 80 });
  }
}

export function drawPhone(g, s, ctx) {
  const tab = ctx.tab || 'live';
  if (tab === 'live') { const r = drawLive(g, s, Object.assign({}, ctx, { name: ctx.name })); return { boxes: r.boxes, height: LIVE_H }; }
  const k = g.canvas.width / LW, boxes = [];
  g.save(); g.setTransform(k, 0, 0, k, 0, 0);
  g.fillStyle = P.bg; g.fillRect(0, 0, LW, LH);
  chrome(g, s, ctx, boxes, tab);
  g.save(); g.beginPath(); g.rect(0, TOP, LW, LH - TOP - TAB_H); g.clip();
  const sy = Math.max(0, ctx.scroll || 0); g.translate(0, -sy);
  const c2 = Object.assign({}, ctx, { _sy: sy });
  const height = CONTENT[tab](g, s, c2, boxes);
  g.restore();
  bars(g, s, ctx, boxes, tab);
  g.restore();
  return { boxes, height };
}
