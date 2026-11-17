// Lookout MR: the 15" phone's Live tab, drawn with Canvas 2D from the app's snapshot (core/app.js snapshot()).
// This is the VISUAL TARGET for appui/canvas.js (DESIGN.md section 7): the same cards, order, colours and wording as
// simulator/app.html's Live tab, laid out for a 1080 x 2340 texture (360 x 780 layout units at 3x).
// Sonnet: extend this into appui/canvas.js with the other four tabs; keep drawLive's look exactly.
//
//   drawLive(g, s, ctx) -> { boxes: [{ id, x, y, w, h }] }   (layout units; the touch hit test uses them)
//     s    the snapshot; ctx: { now (ms), clock 'hh:mm', cam: a canvas or image of the phone camera (or null), camBoxes,
//          camQ (0..1), name(sp), look(sp) (species look colours), press: { id: 0..1 }, status: null | 'sending' | 'confirmed',
//          banner: null | { note, u (0..1 slide) }, scroll (px, the Live list's scroll) }
import { VOICE, FONT, CALL } from './look.js';

const P = VOICE.product, LW = 360, LH = 780;
const rr = (g, x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
function t(g, s, x, y, { px = 13, wt = 500, fam = FONT.ui, col = P.ink, al = 'left', base = 'alphabetic', max = 0 } = {}) {
  g.font = `${wt} ${px}px ${fam}`; g.fillStyle = col; g.textAlign = al; g.textBaseline = base;
  if (max) while (s.length > 1 && g.measureText(s).width > max) s = s.slice(0, -2) + '…';
  g.fillText(s, x, y);
}
const card = (g, x, y, w, h) => { rr(g, x, y, w, h, 14); g.fillStyle = P.card; g.fill(); g.lineWidth = 1; g.strokeStyle = P.line; g.stroke(); };
const hex = (n) => '#' + (n >>> 0).toString(16).padStart(6, '0');

export function avatar(g, look, cx, cy, r) {
  g.fillStyle = P.bg; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill();
  if (!look) return;
  const k = r / 24, X = (x) => cx + (x - 24) * k, Y = (y) => cy + (y - 24) * k;
  const el = (x, y, rx, ry, c) => { g.fillStyle = hex(c); g.beginPath(); g.ellipse(X(x), Y(y), rx * k, ry * k, 0, 0, 7); g.fill(); };
  g.fillStyle = hex(look.wing); g.beginPath(); g.moveTo(X(8), Y(30)); g.lineTo(X(2), Y(36)); g.lineTo(X(12), Y(33)); g.fill();
  el(21, 29, 13, 10, look.back); el(25, 32, 10, 7, look.belly); el(31, 19, 9, 8.5, look.head);
  if (look.cheek !== look.head) el(31, 19, 5, 3.6, look.cheek);
  if (look.face) el(33, 20, 5, 4, look.face);
  el(34, 17, 1.6, 1.6, 0x111111);
  g.fillStyle = hex(look.beak); g.beginPath(); g.moveTo(X(39), Y(18)); g.lineTo(X(44), Y(19.5)); g.lineTo(X(39), Y(21)); g.fill();
}

export function drawLive(g, s, ctx) {
  const boxes = [], k = g.canvas.width / LW;
  g.save(); g.setTransform(k, 0, 0, k, 0, 0);
  g.fillStyle = P.bg; g.fillRect(0, 0, LW, LH);
  const press = (id) => (ctx.press && ctx.press[id]) || 0;
  // status bar and header (one line, never wraps: fixed-width clock, ellipsis)
  t(g, ctx.clock, 20, 20, { px: 12, wt: 600 }); t(g, '▮▮▮  ◔ 82%', LW - 20, 20, { px: 11, col: P.mute, al: 'right' });
  t(g, 'Lookout', 16, 58, { px: 24, wt: 800, fam: FONT.display });
  const on = s.online, pill = on ? 'Feeder online' : 'Feeder offline';
  g.font = `600 11px ${FONT.ui}`; const pw = g.measureText(pill).width + 26;
  rr(g, LW - 16 - pw, 41, pw, 22, 11); g.fillStyle = on ? P.green2 : P.red2; g.fill();
  g.fillStyle = on ? P.green : P.red; g.beginPath(); g.arc(LW - 16 - pw + 11, 52, 3.5, 0, 7); g.fill();
  t(g, pill, LW - 16 - pw + 19, 56, { px: 11, wt: 600, col: on ? P.green : P.red });

  g.save(); g.beginPath(); g.rect(0, 72, LW, LH - 72 - 58); g.clip(); g.translate(0, -(ctx.scroll || 0));
  // the camera tile, 4:3
  const cx = 12, cy = 78, cw = LW - 24, ch = cw * 0.75;
  rr(g, cx, cy, cw, ch, 14); g.save(); g.clip(); g.fillStyle = '#1d2621'; g.fillRect(cx, cy, cw, ch);
  const dark = s.weather.sunElev < -3;
  if (ctx.cam && on && !dark) {
    g.drawImage(ctx.cam, cx, cy, cw, ch);
    for (const b of ctx.camBoxes || []) {
      const w = Math.max(26, b.s * ch), bx = cx + b.x * cw - w / 2, by = cy + b.y * ch - w / 2;
      g.lineWidth = 2; g.strokeStyle = '#ffffff'; rr(g, bx, by, w, w, 6); g.stroke();
      const lab = `${ctx.name(b.sp)} ${Math.round(b.conf * 100)}%`; g.font = `600 10px ${FONT.ui}`; const lw = g.measureText(lab).width + 10;
      rr(g, bx, by - 17, lw, 15, 4); g.fillStyle = 'rgba(255,255,255,0.92)'; g.fill(); t(g, lab, bx + 5, by - 6, { px: 10, wt: 600 });
    }
    const q = ctx.camQ ?? 1, live = `LIVE · ${q > 0.7 ? 'sharp' : q > 0.4 ? 'soft' : 'poor light'}`;
    g.font = `700 10px ${FONT.ui}`; const lw = g.measureText(live).width + 16;
    rr(g, cx + 10, cy + 10, lw, 20, 10); g.fillStyle = 'rgba(0,0,0,0.55)'; g.fill(); t(g, live, cx + 18, cy + 24, { px: 10, wt: 700, col: '#fff' });
  } else {
    t(g, !on ? 'Camera off' : dark ? `Dark outside. The camera starts again at sunrise (${s.weather.rise}).` : 'Waiting for the first picture…', cx + cw / 2, cy + ch / 2, { px: 12, col: '#c9d2cc', al: 'center', max: cw - 30 });
  }
  g.restore();

  // perches, right to left as the camera sees them
  const py = cy + ch + 10, gap = 8, pw4 = (LW - 24 - 3 * gap) / 4;
  s.live.perch.slice().reverse().forEach((p, j) => {
    const i = s.live.perch.length - 1 - j, x = 12 + j * (pw4 + gap);
    card(g, x, py, pw4, 86);
    if (!p) { t(g, `perch ${i + 1}`, x + pw4 / 2, py + 40, { px: 11, col: P.faint, al: 'center' }); t(g, 'free', x + pw4 / 2, py + 55, { px: 11, col: P.faint, al: 'center' }); return; }
    if (p.sp) avatar(g, ctx.look(p.sp), x + pw4 / 2, py + 24, 16);
    t(g, p.mass ? `${p.mass.toFixed(1)} g` : '…', x + pw4 / 2, py + 61, { px: 15, wt: 800, fam: FONT.display, al: 'center' });
    t(g, p.sp ? ctx.name(p.sp) : 'weighing', x + pw4 / 2, py + 76, { px: 10, col: P.mute, al: 'center', max: pw4 - 8 });
  });
  const tray = s.live.heavy ? `Heavy visitor on the tray: ${s.live.heavy} g` : s.live.tray ? `On the tray: about ${Math.round(s.live.tray.mass)} g of birds` : 'Tray: nobody';
  t(g, tray, 16, py + 108, { px: 12, col: P.mute, max: LW - 32 });

  // seed
  const sy = py + 120; card(g, 12, sy, LW - 24, 84);
  t(g, 'Seed', 26, sy + 24, { px: 12, wt: 600, col: P.mute }); t(g, `${Math.round(s.seed.g)} g`, LW - 26, sy + 26, { px: 20, wt: 800, fam: FONT.display, al: 'right' });
  rr(g, 26, sy + 36, LW - 52, 10, 5); g.fillStyle = P.line; g.fill();
  const pct = Math.min(1, s.seed.pct); rr(g, 26, sy + 36, Math.max(10, (LW - 52) * pct), 10, 5); g.fillStyle = pct < 0.15 ? P.orange : P.green; g.fill();
  t(g, s.seed.pct < 0.02 ? 'Empty. Refill through the flap at the back.' : s.seed.forecast, 26, sy + 68, { px: 12, col: P.ink, max: LW - 52 });

  // today's counts
  const ky = sy + 96, kw = (LW - 24 - 2 * gap) / 3;
  [['Visits', s.counts.visits], ['Species seen', s.counts.seen], ['Heard only', s.counts.heard]].forEach(([l, v], i) => {
    const x = 12 + i * (kw + gap); card(g, x, ky, kw, 60);
    t(g, String(v), x + 14, ky + 32, { px: 22, wt: 800, fam: FONT.display }); t(g, l, x + 14, ky + 50, { px: 11, col: P.mute });
  });

  // notifications (newest first, 3)
  let ny = ky + 74; t(g, 'Today', 16, ny + 4, { px: 13, wt: 700 }); ny += 14;
  const lev = { food: P.orange, alarm: P.red, sound: P.violet, device: P.blue, info: P.green };
  for (const n of (s.notes || []).slice(0, 3)) {
    card(g, 12, ny, LW - 24, 62); const c = lev[n.level] || P.green;
    g.fillStyle = c; g.globalAlpha = 0.14; g.beginPath(); g.arc(36, ny + 31, 15, 0, 7); g.fill(); g.globalAlpha = 1;
    g.fillStyle = c; g.beginPath(); g.arc(36, ny + 31, 5, 0, 7); g.fill();
    const title = typeof n.title === 'string' ? n.title : (n.title && n.title.en) || '';
    const body = typeof n.text === 'string' ? n.text : (n.text && n.text.en) || '';
    t(g, title, 60, ny + 25, { px: 13, wt: 700, max: LW - 130 }); t(g, n.time || '', LW - 26, ny + 25, { px: 10, col: P.faint, al: 'right' });
    t(g, body, 60, ny + 44, { px: 11, col: P.mute, max: LW - 86 });
    boxes.push({ id: `note:${n.id}`, x: 12, y: ny - (ctx.scroll || 0), w: LW - 24, h: 62 });
    ny += 70;
  }
  g.restore();

  // the command status bar (DESIGN.md 7.3), above the tabs
  if (ctx.status) {
    const ok = ctx.status === 'confirmed';
    rr(g, 12, LH - 96, LW - 24, 30, 15); g.fillStyle = ok ? P.green : P.ink; g.fill();
    t(g, ok ? '✓  Feeder confirmed' : 'Sending to the feeder…', LW / 2, LH - 76, { px: 12, wt: 600, col: '#fff', al: 'center' });
  }
  // tab bar
  g.fillStyle = P.card; g.fillRect(0, LH - 58, LW, 58); g.fillStyle = P.line; g.fillRect(0, LH - 58, LW, 1);
  ['Live', 'Feed', 'Birds', 'Insights', 'Device'].forEach((l, i) => {
    const w = LW / 5, x = i * w, id = `tab:${l.toLowerCase()}`, on = i === 0, d = press(id);
    if (d) { rr(g, x + 6, LH - 54, w - 12, 46, 12); g.fillStyle = `rgba(45,90,67,${0.08 + 0.1 * d})`; g.fill(); }
    g.fillStyle = on ? P.green : P.faint; rr(g, x + w / 2 - 10, LH - 46, 20, 16, 5); g.globalAlpha = on ? 1 : 0.45; g.fill(); g.globalAlpha = 1;
    t(g, l, x + w / 2, LH - 16, { px: 10, wt: on ? 700 : 500, col: on ? P.green : P.mute, al: 'center' });
    boxes.push({ id, x, y: LH - 58, w, h: 58 });
  });
  // a notification banner slides down over everything
  if (ctx.banner) {
    const n = ctx.banner.note, y = -80 + 92 * ctx.banner.u;
    g.shadowColor = 'rgba(0,0,0,0.25)'; g.shadowBlur = 16; rr(g, 10, y, LW - 20, 70, 16); g.fillStyle = P.card; g.fill(); g.shadowColor = 'transparent';
    const c = { alarm: P.red, food: P.orange }[n.level] || P.green;
    g.fillStyle = c; g.beginPath(); g.arc(34, y + 35, 6, 0, 7); g.fill();
    t(g, typeof n.title === 'string' ? n.title : n.title.en, 52, y + 29, { px: 13, wt: 700, max: LW - 80 });
    t(g, typeof n.text === 'string' ? n.text : n.text.en, 52, y + 48, { px: 11, col: P.mute, max: LW - 80 });
  }
  g.restore();
  return { boxes };
}
export { CALL };
