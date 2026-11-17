// The 15" phone's screen: the Lookout app of the simulator (simulator/app.html + appui/ui.js) drawn with Canvas 2D from the app's snapshot into a 1080 x 2340 texture
// (360 x 780 layout units at 3x). It is a port of the app's CSS: the same cards, order, wording, colours, fonts, sizes, line heights and icons, in the same flow
// (a line box is its CSS line-height, text sits where the browser puts it). appui/compare.html shows both side by side; appui/PARITY.md lists every handler.
// No DOM beyond the context; THREE is not needed. Sizes: appui/layout.js. Logic that is not drawing (the singing rows, the pop of a new note, the badge): appui/model.js.
//   drawPhone(g, s, ctx) -> { boxes: [{ id, x, y, w, h }], height, anim }   boxes in layout units on the screen now; height: the scrolling area's content height; anim: something still moves
//   s    the snapshot (core/app.js snapshot())
//   ctx  { L (the core's namespace), m (a Model: { notes, sing, fades, bar, camAge }), now (wall ms), tab, scroll, lang, press: { id: 0..1 }, sent: { id: wall ms }, busy: id | null,
//          status: null | { state, label }, snackU (0..1), filter, fscroll (the filter row's scroll), cleared (notes up to this id are cleared), undo (bool), seen (the newest note id seen on the Feed),
//          fat (species id), fan ('-1' | '0' | '1' | null), bird (species id | null), sheetU (0..1), stale, img (a canvas or image | null), boxes: [{ x, y, s, sp, conf }], camQ }
import { VOICE, FONT } from '../look/look.js';
import { LW, LH, TOP, TAB_H, VIEW_H, TABS, FANS } from './layout.js';
import * as M from './model.js';

const LIGHT = VOICE.product, UI = FONT.ui, DISP = FONT.display;
// the app's dark tokens (simulator/app.html, prefers-color-scheme: dark): the page follows its system's setting, as the app does
const DARK = { bg: '#0f1613', card: '#18221d', ink: '#e5ece7', mute: '#9fb0a5', faint: '#6f8076', line: '#26332c', green: '#77c79a', green2: '#1d3428', orange: '#f0935a', orange2: '#3a2618', violet: '#b49cf0', violet2: '#2a2340', red: '#ef7c7c', red2: '#3a1f1f', blue: '#7bb9e8', blue2: '#1a2c3a', yellow: '#eccf5c', yellow2: '#352d14' };
let P = LIGHT;
const MIX = (a, b, k) => { if (k <= 0) return a; if (k >= 1) return b; const x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16), c = (s) => Math.round(((x >> s) & 255) * (1 - k) + ((y >> s) & 255) * k); return `rgb(${c(16)},${c(8)},${c(0)})`; };
const lev = (n) => ({ food: [P.orange, P.orange2], alarm: [P.red, P.red2], sound: [P.violet, P.violet2], device: [P.blue, P.blue2], info: [P.green, P.green2] }[n] || [P.green, P.green2]);

// a context that draws nothing, to measure a block's height by running its drawing code once (measureText still works)
const NULLG = (() => {
  const o = { font: '', letterSpacing: '0px', canvas: null, measureText: null, createLinearGradient: () => ({ addColorStop() {} }) };
  for (const m of ['save', 'restore', 'beginPath', 'moveTo', 'lineTo', 'arcTo', 'arc', 'ellipse', 'closePath', 'fill', 'stroke', 'fillRect', 'strokeRect', 'clip', 'rect', 'translate', 'scale', 'rotate', 'setTransform', 'setLineDash', 'drawImage', 'fillText', 'clearRect']) o[m] = () => {};
  return o;
})();
let REAL = null, g = null, dry = false, boxes = null, OY = 0, NOW = 0, C = null, NM = null, S = null, ANIM = false;
const setDry = (b) => { dry = b; g = b ? NULLG : REAL; };
const fnt = (px, wt = 400, fam = UI, it = false) => `${it ? 'italic ' : ''}${wt} ${px}px ${fam}`;
const rr = (x, y, w, h, r) => { r = Math.max(0, Math.min(r, w / 2, h / 2)); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
// a box with a 1 px border inside its edge, as CSS border-box does
function boxp(x, y, w, h, r, bg, line) { rr(x, y, w, h, r); g.fillStyle = bg; g.fill(); if (line) { rr(x + 0.5, y + 0.5, w - 1, h - 1, r - 0.5); g.lineWidth = 1; g.strokeStyle = line; g.stroke(); } }

// ---- text. A line box of height lh whose top is y; the baseline where CSS puts it: the font's content area centred in the line box (the strut's, for a smaller span inside a bigger line)
const FMC = new Map(), WC = new Map(), LC = new Map();
// the fonts' own ascent and descent (em), as the browser lays them out (measured in the reference page at 8x zoom): Inter's hhea 0.96875 / 0.2412, Bricolage Grotesque's 0.9333 / 0.2733;
// canvas fontBoundingBox gives them rounded to whole pixels, which is a pixel off
function fm(f) { let m = FMC.get(f); if (!m) { const px = parseFloat(/([\d.]+)px/.exec(f)[1]), br = f.includes('Bricolage'); m = { a: (br ? 0.9333 : 0.96875) * px, d: (br ? 0.2733 : 0.2412) * px }; FMC.set(f, m); } return m; }
const normalLH = (px, wt = 400, fam = UI) => { const m = fm(fnt(px, wt, fam)); return m.a + m.d; };
function setF(o) { const f = fnt(o.px || 14, o.wt || 400, o.fam || UI, o.it); g.font = f; g.letterSpacing = o.ls ? `${o.ls}px` : '0px'; return f; }
function tw(s, o = {}) {                                                       // the width of a string in a style (tn: tabular digits, as font-variant-numeric)
  const f = fnt(o.px || 14, o.wt || 400, o.fam || UI, o.it), tn = o.tn && o.fam !== DISP, k = `${f}|${o.ls || 0}|${tn ? 1 : 0}|${s}`; let w = WC.get(k);
  if (w === undefined) {
    REAL.font = f; REAL.letterSpacing = o.ls ? `${o.ls}px` : '0px';
    if (tn && /\d/.test(s)) { const d = REAL.measureText('0').width; w = 0; for (const ch of s) w += /\d/.test(ch) ? d + (o.ls || 0) : REAL.measureText(ch).width; } else w = REAL.measureText(s).width;
    if (WC.size > 8000) WC.clear(); WC.set(k, w);
  }
  return w;
}
const ell = (s, o, max) => { if (!max || tw(s, o) <= max) return s; while (s.length > 1 && tw(s + '…', o) > max) s = s.slice(0, -1); return s + '…'; };
// draw s with its line box top at y (x: the left edge; al 'right': the right edge; 'center': the middle). o.bl: an absolute baseline instead
function T(s, x, y, lh, o) {
  if (dry || s === '' || s === null || s === undefined) return;
  s = String(s); if (o.max) s = ell(s, o, o.max);
  const f = setF(o), sm = o.strut ? fm(fnt(o.strut, o.swt || 400, UI)) : fm(f), sl = o.strut ? (o.slh || lh) : lh;
  const base = o.bl !== undefined ? o.bl : y + (sl - (sm.a + sm.d)) / 2 + sm.a, w = (o.al === 'right' || o.al === 'center') ? tw(s, o) : 0;
  const x0 = o.al === 'right' ? x - w : o.al === 'center' ? x - w / 2 : x;
  g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillStyle = o.col || P.ink;
  const a0 = g.globalAlpha; if (o.alpha !== undefined) g.globalAlpha = a0 * o.alpha;
  if (o.tn && o.fam !== DISP && /\d/.test(s)) { const d = tw('0', o); let cx = x0; for (const ch of s) { if (/\d/.test(ch)) { g.fillText(ch, cx + (d - g.measureText(ch).width) / 2, base); cx += d + (o.ls || 0); } else { g.fillText(ch, cx, base); cx += g.measureText(ch).width; } } }
  else g.fillText(s, x0, base);
  g.globalAlpha = a0;
}
const lines = (s, o, maxW) => {                                                // CSS wrapping at spaces, cached
  const k = `${fnt(o.px || 14, o.wt || 400, UI, o.it)}|${Math.round(maxW * 10)}|${s}`; let r = LC.get(k);
  if (!r) { r = M.wrapWords((t) => tw(t, o), s, maxW); if (LC.size > 3000) LC.clear(); LC.set(k, r); }
  return r;
};
// text made of a normal part and an italic part (an inline <i>): greedy wrapping at spaces, each word measured in its own style; -> lines of [word, italic]
const richLines = (parts, o, maxW) => {
  const words = []; for (const [t, it] of parts) for (const w of t.split(' ')) if (w) words.push([w, it]);
  const sp = tw(' ', o), out = []; let line = [], x = 0;
  for (const wd of words) { const w = tw(wd[0], Object.assign({}, o, { it: wd[1] })); if (line.length && x + sp + w > maxW) { out.push(line); line = []; x = 0; } x += (line.length ? sp : 0) + w; line.push(wd); }
  out.push(line); return out;
};
const LH125 = 12.5 * 1.42;                                                      // .muted: 12.5 px on the page's 1.42 line height

// ---- icons: SVG paths on a 24 x 24 box
const PATHS = new Map();
const P2 = (d) => { let p = PATHS.get(d); if (!p) { p = new Path2D(d); PATHS.set(d, p); } return p; };
const IC = {
  live: [['p', 'M3 11 12 4l9 7'], ['p', 'M6 10v10h12V10'], ['c', 12, 15, 2.2]],
  feed: [['p', 'M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8'], ['p', 'M10 20a2 2 0 0 0 4 0']],
  birds: [['p', 'M4 15c3 0 4-5 9-5 3 0 5 2 7 1-1 4-4 7-9 7-3 0-5-1-7-3z'], ['c', 16, 11, 0.8, 1], ['p', 'M9 18l-1 3M12 18l1 3']],
  insights: [['p', 'M4 20V10M10 20V4M16 20v-7M22 20H2']],
  device: [['r', 7, 2, 10, 20, 2], ['p', 'M11 18h2']],
  food: [['p', 'M4 12h16l-2 8H6z'], ['p', 'M8 12c0-3 2-5 4-5s4 2 4 5']],
  alarm: [['p', 'M12 3 2 20h20z'], ['p', 'M12 10v4M12 17v.5']],
  sound: [['p', 'M4 10v4M8 7v10M12 4v16M16 8v8M20 11v2']],
  info: [['c', 12, 12, 9], ['p', 'M12 11v5M12 8v.5']],
  call: [['p', 'M5 10v4M9 7v10M13 4v16M17 8v8M21 11v2']],
  arrive: [['p', 'M3 12h13M11 6l6 6-6 6M21 4v16']],
  leave: [['p', 'M12 14 5 7M12 14l7-7M12 14v7M5 7v4M5 7h4M19 7v4M19 7h-4']],
  back: [['p', 'm5 12 5 5 9-10']],
  wait: [['c', 12, 12, 8], ['p', 'M12 8v4l3 2']],
  cat: [['p', 'M5 20v-9l-1-6 4 3h8l4-3-1 6v9z'], ['c', 9.5, 13, 0.9, 1], ['c', 14.5, 13, 0.9, 1]],
  globe: [['c', 12, 12, 9], ['p', 'M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18']],
};
const TISW = { call: 2.2, arrive: 2.2, leave: 2.2, back: 2.4, wait: 2.2, cat: 2 };
function icon(name, x, y, size, col, sw, round = false) {
  g.save(); g.translate(x, y); g.scale(size / 24, size / 24); g.strokeStyle = col; g.fillStyle = col; g.lineWidth = sw; g.lineCap = round ? 'round' : 'butt'; g.lineJoin = round ? 'round' : 'miter';
  for (const sh of IC[name]) {
    if (sh[0] === 'p') g.stroke(P2(sh[1]));
    else if (sh[0] === 'c') { g.beginPath(); g.arc(sh[1], sh[2], sh[3], 0, 7); sh[4] ? g.fill() : g.stroke(); }
    else { rr(sh[1], sh[2], sh[3], sh[4], sh[5]); g.stroke(); }
  }
  g.restore();
}
const rgba = (h, a) => { const x = parseInt(h.slice(1), 16); return `rgba(${(x >> 16) & 255},${(x >> 8) & 255},${x & 255},${a})`; };
const hex = (n) => '#' + ((n ?? 0x999999) >>> 0).toString(16).padStart(6, '0');
// a bird portrait from the species' colours (the app's avatar(): an SVG on a 48 grid)
function avatar(id, x, y, size) {
  const sp = C.L.SPECIES_BY_ID[id], k = sp && sp.look;
  g.save(); g.translate(x, y); g.scale(size / 48, size / 48);
  g.fillStyle = P.bg; g.beginPath(); g.arc(24, 24, k ? 23 : 22, 0, 7); g.fill();
  if (k) {
    const el = (cx, cy, rx, ry, c) => { g.fillStyle = hex(c); g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, 7); g.fill(); };
    g.fillStyle = hex(k.wing); g.fill(P2('M8 30 L2 36 L12 33 Z'));
    el(21, 29, 13, 10, k.back); el(25, 32, 10, 7, k.belly);
    g.fillStyle = hex(k.wing); g.fill(P2('M12 26 Q20 22 27 30 Q19 33 12 26Z'));
    g.fillStyle = hex(k.head); g.beginPath(); g.arc(31, 18, 8, 0, 7); g.fill();
    if (k.cheek !== k.head) el(31, 19, 5, 3.6, k.cheek);
    if (k.face) el(33, sp.id === 'robin' ? 26 : 20, sp.id === 'robin' ? 8 : 5, sp.id === 'robin' ? 9 : 4, k.face);
    if (k.stripe) { g.strokeStyle = hex(k.stripe); g.lineWidth = 2; g.stroke(P2('M26 16 L38 18')); }
    if (k.bib) el(33, 25, 3.5, 4, k.bib);
    g.fillStyle = '#111'; g.beginPath(); g.arc(33.5, 16.5, 1.4, 0, 7); g.fill();
    g.fillStyle = hex(k.beak); g.fill(P2('M38.5 18 L44 19.3 L38.5 20.6Z'));
    g.strokeStyle = '#6a5a4a'; g.lineWidth = 1.2; g.stroke(P2('M20 38 L19 43 M24 38 L25 43'));
  }
  g.restore();
}

// ---- a press on something shrinks it a little (CSS :active scale), from its middle
const pr = (id) => (C.press && C.press[id]) || 0;
function scaled(id, x, y, w, h, k, fn) {
  const d = id ? pr(id) : 0;
  if (!d) { fn(); return; }
  const s = 1 - k * d; g.save(); g.translate(x + w / 2, y + h / 2); g.scale(s, s); g.translate(-(x + w / 2), -(y + h / 2)); fn(); g.restore();
}
const hit = (id, x, y, w, h) => { if (!dry && boxes && id) boxes.push({ id, x, y: y + OY, w, h }); };
// the "sent" animation of a pill after a tap (0.9 s): a ring that grows 7 px while it fades, the orange wash that goes at 60 %
const sentU = (id) => { const at = C.sent && C.sent[id]; if (at === undefined) return -1; const u = (NOW - at) / 900; if (u >= 1 || u < 0) return -1; ANIM = true; return u; };
// a .pill button: its top left, text 13 px 500, padding 8 12, 1 px border, radius 10; on: green
function pill(id, label, x, y, on = false) {
  const px = 13, lh = px * 1.42, w = tw(label, { px, wt: 500 }) + 26, h = lh + 18, k = C.m.fades.at('p:' + id, on ? 1 : 0, NOW), su = sentU(id);
  scaled(id, x, y, w, h, 0.06, () => {
    if (su >= 0) { const f = Math.min(su / 0.6, 1); if (f < 1) { g.save(); rr(x - 7 * f, y - 7 * f, w + 14 * f, h + 14 * f, 10 + 7 * f); rr(x, y, w, h, 10); g.fillStyle = `${rgba(P.orange, 1 - f)}`; g.fill('evenodd'); g.restore(); } }
    let bg = MIX(P.bg, P.green, k); if (su >= 0) bg = MIX(bg, P.orange2, su < 0.6 ? 1 : 1 - (su - 0.6) / 0.4);
    boxp(x, y, w, h, 10, bg, MIX(P.line, P.green, k));
    T(label, x + w / 2, y + 9, lh, { px, wt: 500, col: MIX(P.ink, '#ffffff', k), al: 'center' });
    if (C.busy === id) { ANIM = true; const bx = (-1 + ((NOW % 1000) / 1000) * 3.6) * (w * 0.4); g.save(); rr(x, y, w, h, 10); g.clip(); g.fillStyle = P.orange; g.fillRect(x + bx, y + h - 2, w * 0.4, 2); g.restore(); }
  });
  hit(id, x, y, w, h);
  return w;
}
// a card: run body(y0) (it returns the y after its content) once to measure and once to draw it over the card's box; the card is the content + 15 above and below (border 1 + padding 14)
function card(x, y, w, body, bg = P.card) {
  setDry(true); const e = body(y + 15); setDry(false);
  const h = e - y + 15; boxp(x, y, w, h, 16, bg, P.line); body(y + 15);
  return h;
}
const H3 = { px: 15, wt: 600, fam: DISP, ls: -0.075 };
const h3 = (s, x, y, o = {}) => { const lh = normalLH(15, 600, DISP); T(s, x, y, lh, Object.assign({}, H3, o)); return lh; };
const h3H = () => normalLH(15, 600, DISP);

// ---- a notification (the app's .note): grid 34px 1fr, gap 10, padding 12
function note(n, x, y, w, key) {
  const [c, c2] = lev(n.level), tw0 = w - 24 - 2 - 34 - 10, title = NM.tr(n.title), text = NM.tr(n.text), time = M.fmtT(n.t), lh = 14 * 1.42, plh = 13 * 1.42;
  const to = { px: 11.5, wt: 500, tn: true }, timeW = tw(time, to), tl = lines(title, { px: 14, wt: 600 }, tw0 - timeW - 8), pl = lines(text, { px: 13 }, tw0);
  const h = Math.max(34, tl.length * lh + 2 + pl.length * plh) + 24 + 2;
  if (dry) return h;
  if (C.dbg) C.dbg.push([n.id, y, h]);
  const pop = C.m.notes.pop(key, n.id, NOW); if (pop < 1) ANIM = true;
  g.save(); if (pop < 1) { g.globalAlpha *= pop; g.translate(0, -4 * (1 - pop)); }
  boxp(x, y, w, h, 14, P.card, P.line);
  rr(x + 13, y + 13, 34, 34, 10); g.fillStyle = c2; g.fill(); icon(n.level in IC ? n.level : 'info', x + 13 + 8, y + 13 + 8, 18, c, 2);
  const tx = x + 13 + 34 + 10;
  tl.forEach((l, i) => T(l, tx, y + 13 + i * lh, lh, { px: 14, wt: 600 }));
  T(time, tx + tw0, y + 13, 11.5 * 1.42, Object.assign({ col: P.faint, al: 'right' }, to));
  pl.forEach((l, i) => T(l, tx, y + 13 + tl.length * lh + 2 + i * plh, plh, { px: 13, col: P.mute }));
  g.restore();
  return h;
}
function noteList(list, x, y, w, key) { list.forEach((n, i) => { y += note(n, x, y, w, key) + (i < list.length - 1 ? 8 : 0); }); return y; }

// ================================================================ the header, the banner, the tab bar, the snack
function header(s) {
  const bad = !s.online || C.stale;
  g.fillStyle = C.dark ? '#1d3a2b' : P.green; g.fillRect(0, 0, LW, TOP);
  T('Garden feeder', 16, 34, 19 * 1.1, { px: 19, wt: 700, fam: DISP, col: '#fff', ls: -0.19, max: 310 });
  const dy = 34 + (19 * 1.1) / 2;
  g.fillStyle = bad ? 'rgba(255,155,155,0.25)' : 'rgba(158,240,184,0.25)'; g.beginPath(); g.arc(340, dy, 7, 0, 7); g.fill(); g.fillStyle = bad ? '#ff9b9b' : '#9ef0b8'; g.beginPath(); g.arc(340, dy, 4, 0, 7); g.fill();
  const w = s.weather, o = { px: 12, col: 'rgba(255,255,255,0.88)', tn: true }, sy = 34 + 19 * 1.1 + 3, lh = 12 * 1.42;
  const a = `${s.date.slice(8)}.${s.date.slice(5, 7)}. ${s.clock}`, b = `${w.temp < 0 ? '−' : ''}${Math.abs(w.temp).toFixed(0)} °C · ${w.wind.toFixed(0)} m/s${w.precip ? (w.precip === 'snow' ? ' ❄' : ' ☂') : ''}`, c = `☀ ${w.rise}–${w.set}`;
  const wa = tw(a, o), wb = tw(b, o);
  T(a, 16, sy, lh, o); T(b, 16 + wa + 10, sy, lh, o); T(c, 16 + wa + wb + 20, sy, lh, Object.assign({ max: Math.max(0, 344 - (16 + wa + wb + 20)) }, o));
}
function bannerMsg(s) {                                                         // the red strip at the top of the page (the app's #banner)
  const d = s.device || {};
  return C.stale ? 'No news from the feeder for a while. Is the laptop simulator still running?' : !s.online ? 'The phone in the feeder is off: its battery is empty. Check the 12 V cable.' : d.unplugged ? `Running on battery (${d.soc.toFixed(0)} %): the 12 V cable is unplugged.` : '';
}
function nav(s) {
  const ny = LH - TAB_H;
  g.fillStyle = P.card; g.fillRect(0, ny, LW, TAB_H); g.fillStyle = P.line; g.fillRect(0, ny, LW, 1);
  const badge = M.badgeCount(s, C.seen, C.cleared, C.tab);
  TABS.forEach(([id, l], i) => {
    const w = LW / 5, x = i * w, on = id === C.tab, col = on ? P.green : P.faint, bid = `tab:${id}`;
    scaled(bid, x, ny + 1, w, TAB_H - 1, 0.06, () => {
      icon(id, x + (w - 22) / 2, ny + 8, 22, col, 1.8);
      T(l, x + w / 2, ny + 8 + 22 + 2, 10.5 * 1.42, { px: 10.5, wt: 500, col, al: 'center' });
      if (id === 'feed' && badge) {
        const bw = Math.max(16, tw(badge, { px: 10 }) + 8), bx = x + (w - (bw + 16)) / 2 + 16, by = ny + 8 - 2;
        rr(bx, by, bw, 16, 8); g.fillStyle = P.orange; g.fill(); T(badge, bx + bw / 2, by, 16, { px: 10, col: '#fff', al: 'center' });
      }
    });
    hit(bid, x, ny - OY, w, TAB_H);
  });
}
function snack() {
  const sn = M.snackOf(C.status); if (!sn || !(C.snackU > 0.001)) return;
  // position: fixed; left: 50%: it shrinks to fit the half of the screen to its right, so a long text wraps
  const u = M.ease(C.snackU), o = { px: 13, wt: 500 }, w = Math.min(LW - 32, Math.max(60, Math.min(tw(sn.text, o) + 28 + 16, LW / 2))), ls = lines(sn.text, o, w - 28 - 16), lh = 13 * 1.42, h = ls.length * lh + 18;
  const x = (LW - w) / 2, y = LH - 66 - h + 20 * (1 - u);
  g.save(); g.globalAlpha = u; rr(x, y, w, h, 12); g.fillStyle = P.ink; g.fill();
  g.fillStyle = sn.ok ? P.green : P.orange; g.beginPath(); g.arc(x + 14 + 4, y + h / 2, 4, 0, 7); g.fill();
  ls.forEach((l, i) => T(l, x + 14 + 16, y + 9 + i * lh, lh, { px: 13, wt: 500, col: P.card }));
  g.restore();
}

// ================================================================ Live
const ROWH = 36;
function live(s, y) {
  const x = 12, w = 336, nm = NM.name;
  { // the camera, 4:3, with the boxes the app found
    const h = w * 0.75, dark = s.weather.sunElev < -3, show = C.img && s.online && !dark;
    g.save(); rr(x, y, w, h, 16); g.clip(); g.fillStyle = '#1b2420'; g.fillRect(x, y, w, h);
    if (show) g.drawImage(C.img, x, y, w, h);
    else {
      const msg = !s.online ? 'Camera off' : dark ? `Dark outside. The camera starts again at sunrise (${s.weather.rise}).` : 'Waiting for the first picture…';
      const o = { px: 13, col: '#b9c4bd' }, ls = lines(msg, o, w - 40), lh = 13 * 1.42, y0 = y + (h - ls.length * lh) / 2;
      ls.forEach((l, i) => T(l, x + w / 2, y0 + i * lh, lh, Object.assign({ al: 'center' }, o)));
    }
    g.restore();
    if (show) {
      const q = C.camQ ?? 1; C.m.camAge = `LIVE · ${q > 0.7 ? 'sharp' : q > 0.4 ? 'soft' : 'poor light'}`;
      for (const b of C.boxes || []) {
        const bw = Math.max(28, b.s * h), bx = x + b.x * w - bw / 2, by = y + b.y * h - bw / 2, lab = `${nm(b.sp)} ${Math.round(b.conf * 100)}%`, o = { px: 10.5, wt: 700 }, lw = tw(lab, o) + 12, lh = 10.5 * 1.42;
        g.save(); rr(x, y, w, h, 16); g.clip();
        rr(bx + 1, by + 1, bw - 2, bw - 2, 5); g.lineWidth = 2; g.strokeStyle = '#ffd84a'; g.stroke();
        g.beginPath(); g.moveTo(bx, by - 18); g.arcTo(bx + lw, by - 18, bx + lw, by - 18 + lh + 2, 5); g.arcTo(bx + lw, by - 18 + lh + 2, bx, by - 18 + lh + 2, 5); g.lineTo(bx, by - 18 + lh + 2); g.closePath(); g.fillStyle = '#ffd84a'; g.fill();
        T(lab, bx + 6, by - 17, lh, Object.assign({ col: '#1a1608' }, o)); g.restore();
        if (C.L.SPECIES_BY_ID[b.sp]) hit(`sp:${b.sp}`, bx, by, bw, bw);
      }
    }
    const txt = C.m.camAge || 'LIVE', o = { px: 11, wt: 600 }, bw = tw(txt, o) + 16 + 7 + 6, bh = 11 * 1.42 + 6;
    rr(x + 10, y + 10, bw, bh, 999); g.fillStyle = 'rgba(0,0,0,0.55)'; g.fill();
    g.fillStyle = '#ff5c5c'; g.beginPath(); g.arc(x + 10 + 8 + 3.5, y + 10 + bh / 2, 3.5, 0, 7); g.fill();
    T(txt, x + 10 + 8 + 7 + 6, y + 10 + 3, 11 * 1.42, Object.assign({ col: '#fff' }, o));
    y += h + 12;
  }
  { // the perches
    const pw = (w - 30 - 24) / 4, o = { px: 10.5 }, nlh = 10.5 * 1.2;
    const cells = s.live.perch.map((p, i) => (p ? { p, ls: lines(p.sp ? nm(p.sp) : 'weighing', o, pw - 14), i } : { i }));
    const ph = Math.max(84, ...cells.map((c) => (c.p ? 2 + 16 + 34 + 3 + 14 * 1.42 + 3 + c.ls.length * nlh : 0)));
    const tray = s.live.heavy ? `Heavy visitor on the tray: ${s.live.heavy} g` : s.live.tray ? `On the tray: about ${Math.round(s.live.tray.mass)} g of birds${s.live.tray.sp ? ' (' + nm(s.live.tray.sp) + ')' : ''}` : 'Tray: nobody';
    y += card(x, y, w, (yy) => {
      T('ON THE PERCHES NOW', x + 15, yy, 11 * 1.42, { px: 11, wt: 600, ls: 0.77, col: P.faint }); yy += 11 * 1.42 + 8;
      cells.slice().reverse().forEach((c, j) => {                                 // right to left: the camera looks out from inside the house, so perch 1 is on the right
        const px = x + 15 + j * (pw + 8);
        if (!c.p) { boxp(px, yy, pw, ph, 12, P.bg, P.line); T(`perch ${c.i + 1}`, px + pw / 2, yy + ph / 2 - 11 * 1.42, 11 * 1.42, { px: 11, col: P.faint, al: 'center' }); T('free', px + pw / 2, yy + ph / 2, 11 * 1.42, { px: 11, col: P.faint, al: 'center' }); return; }
        scaled(c.p.sp ? `sp:${c.p.sp}` : '', px, yy, pw, ph, 0.03, () => {
          boxp(px, yy, pw, ph, 12, P.bg, P.line);
          let cy = yy + 9; if (c.p.sp) avatar(c.p.sp, px + (pw - 34) / 2, cy, 34); cy += 34 + 3;
          T(c.p.mass ? c.p.mass.toFixed(1) + ' g' : '…', px + pw / 2, cy, 14 * 1.42, { px: 14, wt: 700, al: 'center', tn: true }); cy += 14 * 1.42 + 3;
          c.ls.forEach((l, k) => T(l, px + pw / 2, cy + k * nlh, nlh, { px: 10.5, col: P.mute, al: 'center' }));
        });
        hit(c.p.sp ? `sp:${c.p.sp}` : '', px, yy, pw, ph);
      });
      yy += ph + 8; T(tray, x + 15, yy, LH125, { px: 12.5, col: P.mute }); return yy + LH125;
    }) + 12;
  }
  { // the seed
    const fc = s.seed.pct < 0.02 ? 'Empty. Refill through the flap at the back.' : s.seed.forecast, fl = lines(fc, { px: 12.5 }, w - 30), hh = 14 * 1.42;
    y += card(x, y, w, (yy) => {
      const m14 = fm(fnt(14, 700)), bl = yy + (hh - (m14.a + m14.d)) / 2 + m14.a;
      T('Seed', x + 15, 0, 0, Object.assign({}, H3, { bl })); T(`${Math.round(s.seed.g)} g`, x + w - 15, yy, hh, { px: 14, wt: 700, al: 'right', tn: true }); yy += hh + 8;
      boxp(x + 15, yy, w - 30, 12, 6, P.bg, P.line);
      const bw = (w - 32) * Math.min(1, s.seed.pct);
      if (bw > 0) { const gr = g.createLinearGradient(x + 16, 0, x + 16 + (w - 32), 0); gr.addColorStop(0, P.orange); gr.addColorStop(1, P.yellow); rr(x + 16, yy + 1, bw, 10, 6); g.fillStyle = gr; g.fill(); }
      yy += 12 + 8; fl.forEach((l, i) => T(l, x + 15, yy + i * LH125, LH125, { px: 12.5, col: P.mute })); return yy + fl.length * LH125;
    }) + 12;
  }
  { // the three numbers
    const sw = (w - 16) / 3, sh = 22 * 1.1 + 14 * 1.42 + 22;
    [[s.counts.visits, 'visits today'], [s.counts.seen, 'species seen'], [s.counts.heard, 'more heard']].forEach(([v, l], i) => {
      const sx = x + i * (sw + 8); boxp(sx, y, sw, sh, 14, P.card, P.line);
      T(String(v), sx + 13, y + 11, 22 * 1.1, { px: 22, wt: 700, fam: DISP, tn: true }); T(l, sx + 13, y + 11 + 22 * 1.1, 14 * 1.42, { px: 11.5, col: P.mute, strut: 14 });
    });
    y += sh + 12;
  }
  { // singing now
    const sing = C.m.sing; sing.prune(NOW);
    const rows = sing.order, total = sing.flow(NOW);
    y += card(x, y, w, (yy) => {
      h3('Singing now', x + 15, yy); yy += h3H() + 8;
      if (!rows.length) { T(sing.emptyText(), x + 15, yy, LH125, { px: 12.5, col: P.mute }); return yy + LH125; }
      g.save(); g.beginPath(); g.rect(x + 1, yy, w - 2, total); g.clip();
      rows.forEach((r, i) => {
        const rh = sing.height(r, NOW), ry = yy + r.flow + sing.offset(r, NOW), a = sing.alpha(r, NOW);
        if (rh < 0.5) return;
        const enter = !r.out && NOW - r.inAt < 320 ? -8 * (1 - M.ease(Math.min(1, (NOW - r.inAt) / 320))) : 0, cy = ry + rh / 2 + enter, ix = x + 15 + 2, ex = x + w - 15 - 2;
        g.save(); g.beginPath(); g.rect(x + 1, ry, w - 2, rh); g.clip(); g.globalAlpha *= a;
        if (pr(`sp:${r.sp}`)) { rr(x + 15, ry, w - 30, rh, 8); g.fillStyle = P.bg; g.fill(); }
        if (i > 0) { g.fillStyle = P.line; g.fillRect(x + 15, ry, w - 30, 1); }
        const tc = r.type === 'alarm' ? [P.red, P.red2] : r.type === 'call' ? [P.blue, P.blue2] : r.type === 'song' ? [P.green, P.green2] : [P.violet, P.violet2];
        const co = { px: 12, wt: 500 }, cw = tw(r.type, co) + 18, chh = 12 * 1.42 + 8, chx = ex - 52 - 8 - cw, ago = r.age < 3 ? 'now' : `${Math.round(r.age)} s ago`;
        avatar(r.sp, ix, cy - 13, 26);
        T(NM.name(r.sp), ix + 26 + 8, cy - 13.5 * 1.42 / 2, 13.5 * 1.42, { px: 13.5, wt: 600, max: chx - 8 - (ix + 26 + 8) });
        rr(chx, cy - chh / 2, cw, chh, 999); g.fillStyle = tc[1]; g.fill(); T(r.type, chx + cw / 2, cy - 12 * 1.42 / 2, 12 * 1.42, Object.assign({ col: tc[0], al: 'center' }, co));
        T(ago, ex, cy - 11.5 * 1.42 / 2, 11.5 * 1.42, { px: 11.5, col: P.mute, al: 'right', tn: true });
        g.restore();
        if (!r.out) hit(`sp:${r.sp}`, x + 15, ry, w - 30, rh);
      });
      g.restore();
      return yy + total;
    }) + 12;
    if (sing.animating(NOW)) ANIM = true;
  }
  const want = M.visibleNotes(s, C.cleared).slice(0, 3);
  if (!dry) C.m.notes.sync('live', want.map((n) => n.id), C.lang, NOW);
  return noteList(want, x, y, w, 'live') + (want.length ? 0 : -12);
}

// ================================================================ Feed
function feedBar(s, all, y) {                                      // the sticky bar: y its top (content coordinates); -> the filter row's full width
  const x = 12, w = 336, o16 = { px: 16.38, wt: 700 }, lh16 = 16.38 * 1.42, ty = y + 2, rowH = 13 * 1.42 + 18 + 0.0 + 0.0;
  boxp(x, y, w, 2 + rowH + 8 + 12.5 * 1.42 + 12 + 8, 0, P.bg, null);
  T('Notifications', x, ty + (rowH - lh16) / 2, lh16, o16);
  if (all.length) T(String(all.length), x + tw('Notifications', o16) + 4, 0, 0, { px: 13, wt: 500, col: P.faint, tn: true, bl: ty + (rowH - lh16) / 2 + (lh16 - (fm(fnt(16.38, 700)).a + fm(fnt(16.38, 700)).d)) / 2 + fm(fnt(16.38, 700)).a });
  pill('feed:clear', 'Clear all', x + w - (tw('Clear all', { px: 13, wt: 500 }) + 26), ty);
  const fy = ty + rowH + 8, fh = 12.5 * 1.42 + 12; let fx = x - (C.fscroll || 0);        // the filter row clips at its edges and scrolls sideways
  g.save(); g.beginPath(); g.rect(x, fy - 2, w, fh + 4); g.clip();
  for (const [id, label] of M.FILTERS) {
    const k = M.countOf(all, id), on = (C.filter || 'all') === id, o = { px: 12.5, wt: 500 }, ko = { px: 12.5, wt: 500, tn: true }, cw = tw(label, o) + (k ? 4 + tw(String(k), ko) : 0) + 24, bid = `filter:${id}`, f = C.m.fades.at('f:' + id, on ? 1 : 0, NOW);
    scaled(bid, fx, fy, cw, fh, 0.06, () => {
      boxp(fx, fy, cw, fh, 999, MIX(P.card, P.ink, f), MIX(P.line, P.ink, f));
      const col = MIX(P.mute, P.card, f); T(label, fx + 12, fy + 6, 12.5 * 1.42, Object.assign({ col }, o));
      if (k) T(String(k), fx + 12 + tw(label, o) + 4, fy + 6, 12.5 * 1.42, Object.assign({ col, alpha: 0.65 }, ko));
    });
    if (fx + cw > x && fx < x + w) hit(bid, Math.max(fx, x), fy, Math.min(fx + cw, x + w) - Math.max(fx, x), fh);
    fx += cw + 6;
  }
  g.restore();
  return fx + (C.fscroll || 0) - 6 - x;
}
const BAR_H = 2 + (13 * 1.42 + 18) + 8 + (12.5 * 1.42 + 12) + 8;
function feed(s, y) {
  const x = 12, w = 336, all = M.visibleNotes(s, C.cleared), want = M.LEVELS[C.filter || 'all'], list = want ? all.filter((n) => want.includes(n.level)) : all;
  C._bar = { y, all }; y += BAR_H + 12;
  if (!list.length) {
    const head = all.length ? 'Nothing of this kind' : s.notes.length ? 'All caught up' : 'Nothing yet', sub = all.length ? 'Try another filter.' : s.notes.length ? 'New notifications from the feeder appear here.' : 'Notifications from the feeder appear here.', undo = C.undo && !all.length;
    y += card(x, y, w, (yy) => {
      yy += 13; const cx = x + w / 2;
      T(head, cx, yy, 15 * 1.42, { px: 15, wt: 700, al: 'center' }); yy += 15 * 1.42 + 4;
      T(sub, cx, yy, 14 * 1.42, { px: 12.5, col: P.mute, al: 'center', strut: 14 }); yy += 14 * 1.42;
      if (undo) { yy += 12; pill('feed:undo', 'Undo clear', cx - (tw('Undo clear', { px: 13, wt: 500 }) + 26) / 2, yy); yy += 13 * 1.42 + 18; }
      return yy + 13;
    }) + 12;
    return y;
  }
  C.m.notes.sync('feed', list.slice(0, 60).map((n) => n.id), C.lang, NOW);
  for (const gr of M.groupNotes(list)) {
    T(M.dayLabel(s, gr.notes[0].t).toUpperCase(), x + 2, y + 2, 11.5 * 1.42, { px: 11.5, wt: 600, ls: 0.69, col: P.faint }); y += 2 + 11.5 * 1.42 + 8;
    y = noteList(gr.notes, x, y, w, 'feed') + 12;
  }
  return y;
}

// ================================================================ Birds
// a species row: grid 48px 1fr auto, gap 10, padding 10 0, a hairline under it
function spRow(sp, x, y, w, last) {
  const o12 = { px: 12, col: P.mute }, ctO = { px: 16, wt: 700, tn: true }, lh = 14 * 1.42;
  const ctW = Math.max(tw(String(sp.today), ctO), tw('today', { px: 11 }), tw(`${sp.week} this week`, { px: 11 })), nmW = w - 48 - 20 - ctW;
  const mass = sp.massMed ? `${sp.massMed.toFixed(1)} g median (${sp.massN} weighings, typical ${sp.typical} g)` : 'not weighed yet';
  const l1 = richLines([[`${NM.other(sp.id)} · `, false], [sp.la, true]], o12, nmW), l2 = lines(mass, o12, nmW), bins = M.histBins(sp), hl = bins ? 22 + (lh - 15.06 > 0 ? 4.88 : 4.88) : 0;
  const nmH = lh + (l1.length + l2.length) * lh + hl, ctH = 16 * 1.42 + 2 * lh, inner = Math.max(nmH, ctH, 44), h = inner + 20 + (last ? 0 : 1);
  if (dry) return h;
  scaled(`sp:${sp.id}`, x, y, w, h, 0.03, () => {
    const cy = y + 10 + inner / 2; avatar(sp.id, x, cy - 22, 44);
    let ty = cy - nmH / 2; const tx = x + 58;
    T(NM.name(sp.id), tx, ty, lh, { px: 14, wt: 700, max: nmW }); ty += lh;
    for (const l of l1) { let lx = tx; l.forEach(([wd, it]) => { T(wd, lx, ty, lh, Object.assign({ strut: 14, it }, o12)); lx += tw(wd + ' ', Object.assign({ it }, o12)); }); ty += lh; }
    for (const l of l2) { T(l, tx, ty, lh, Object.assign({ strut: 14 }, o12)); ty += lh; }
    if (bins) {                                                         // the mass histogram: an SVG 14 x 6 wide, 18 high, centred in a 160 px box, 4 px above its line
      const mx = Math.max(1, ...bins), x0 = tx + (Math.min(160, nmW) - bins.length * 6) / 2, bottom = ty + 22; g.fillStyle = P.green;
      bins.forEach((b, i) => { const bh = (b / mx) * 16; rr(x0 + i * 6, bottom - bh, 5, bh, 1); g.fill(); });
    }
    let c2 = cy - ctH / 2;
    T(String(sp.today), x + w, c2, 16 * 1.42, Object.assign({ al: 'right' }, ctO)); c2 += 16 * 1.42;
    T('today', x + w, c2, lh, { px: 11, col: P.faint, al: 'right', strut: 14 }); c2 += lh;
    T(`${sp.week} this week`, x + w, c2, lh, { px: 11, col: P.faint, al: 'right', strut: 14 });
  });
  if (!last) { g.fillStyle = P.line; g.fillRect(x, y + h - 1, w, 1); }
  hit(`sp:${sp.id}`, x, y, w, h);
  return h;
}
const typew = (k) => ({ song: P.green, call: P.blue, alarm: P.red }[k]);
function stackW(n, k) { const u = Math.min(4, k); return 26 + (u - 1) * 17 + (n > u ? 4 + tw(`+${n - u}`, { px: 11.5, tn: true }) : 0); }
// bird talk: a linked call and what followed, as a small timeline
function chain(c, x, y, w) {
  const snap = S, today = Math.floor(snap.t / 86400), d = Math.floor(c.t / 86400), when = (d === today ? '' : M.dayLabel(snap, c.t) + ' ') + M.fmtT(c.t), nm = NM.name, steps = [];
  let title;
  if (c.kind === 'food') {
    title = 'News spreads'; steps.push({ ic: 'call', main: nm(c.call.sp), sub: `food call ×${c.call.n}`, av: [c.call.sp], n: 1 });
    steps.push({ ic: 'arrive', main: `${c.then.n}× ${nm(c.then.sp)} arrived`, sub: `within ${c.then.mins} min`, av: new Array(c.then.n).fill(c.then.sp), n: c.then.n, stack: true });
  } else if (c.kind === 'alarm') {
    title = c.call ? 'Alarm' : 'Silent alarm';
    if (c.call) steps.push({ ic: 'call', main: c.call.sp ? nm(c.call.sp) : 'Alarm call', sub: `alarm call ×${c.call.n}`, av: c.call.sp ? [c.call.sp] : [], n: 1 });
    steps.push({ ic: 'leave', main: `${c.then.n} left at once`, sub: `in under ${c.then.secs} s${c.call ? '' : ', with no call heard'}`, av: c.then.sps || [], n: c.then.n, stack: true });
    steps.push(c.back ? { ic: 'back', main: `Back after ${c.back.mins < 1 ? Math.round(c.back.mins * 60) + ' s' : Math.round(c.back.mins) + ' min'}`, sub: `${nm(c.back.sp)} first`, av: [c.back.sp], n: 1 } : { ic: 'wait', main: 'Nobody back yet', sub: 'probably a sparrowhawk', av: [], n: 0 });
  } else if (c.kind === 'scold') {
    title = 'Scolding'; steps.push({ ic: 'call', main: nm(c.call.sp), sub: `scolding ×${c.call.n} in ${Math.max(1, c.call.mins)} min`, av: [c.call.sp], n: 1 });
    steps.push({ ic: 'cat', main: 'A cat nearby?', sub: 'almost nobody came to the feeder', av: [], n: 0 });
  } else return 0;
  const [col, col2] = c.kind === 'food' ? [P.orange, P.orange2] : c.kind === 'alarm' ? [P.red, P.red2] : [P.violet, P.violet2];
  const iw = w - 3 - 22, hh = 11.5 * 1.42, tl = 13 * 1.3, sl = 12 * 1.3;
  const lay = steps.map((st) => {
    const rw = st.av.length ? (st.stack ? stackW(st.n, st.av.length) : 26) : 0, txw = iw - 24 - 18 - rw, l1 = lines(st.main, { px: 13, wt: 600 }, txw), l2 = st.sub ? lines(st.sub, { px: 12 }, txw) : [];
    return { st, rw, l1, l2, h: Math.max(34, l1.length * tl + l2.length * sl) };
  });
  const h = 9 + hh + 4 + lay.reduce((a, b) => a + b.h, 0) + 7;
  if (dry) return h;
  rr(x, y, w, h, 12); g.fillStyle = P.bg; g.fill(); g.save(); rr(x, y, w, h, 12); g.clip(); g.fillStyle = col; g.fillRect(x, y, 3, h); g.restore();
  const cx = x + 3 + 11; T(title.toUpperCase(), cx, y + 9, hh, { px: 11.5, wt: 700, ls: 0.575, col });
  T(when, cx + iw, y + 9, hh, { px: 11.5, wt: 500, col: P.faint, al: 'right', tn: true });
  let yy = y + 9 + hh + 4;
  lay.forEach((q, i) => {
    const st = q.st, sh = q.h, ny = yy + (sh - 24) / 2;
    if (i > 0) { g.save(); g.globalAlpha = 0.55; g.fillStyle = col; for (let dy = -9; dy < 3; dy += 4) { g.beginPath(); g.arc(cx + 12, yy + dy + 1, 1, 0, 7); g.fill(); } g.restore(); }
    rr(cx, ny, 24, 24, 12); g.fillStyle = col2; g.fill(); icon(st.ic, cx + 5, ny + 5, 14, col, TISW[st.ic], true);
    const tx = cx + 24 + 9, th = q.l1.length * tl + q.l2.length * sl; let ty = yy + (sh - th) / 2;
    for (const l of q.l1) { T(l, tx, ty, tl, { px: 13, wt: 600 }); ty += tl; } for (const l of q.l2) { T(l, tx, ty, sl, { px: 12, col: P.mute }); ty += sl; }
    if (st.av.length) {
      const u = st.av.slice(0, 4), ax = cx + iw - q.rw;
      u.forEach((sp, k) => { const px = ax + k * (st.stack ? 17 : 0); if (st.stack) { g.fillStyle = P.bg; g.beginPath(); g.arc(px + 13, yy + sh / 2, 15, 0, 7); g.fill(); } avatar(sp, px, yy + (sh - 26) / 2, 26); });
      if (st.stack && st.n > u.length) T(`+${st.n - u.length}`, ax + 26 + (u.length - 1) * 17 + 4, yy + (sh - 11.5 * 1.42) / 2, 11.5 * 1.42, { px: 11.5, col: P.mute, tn: true });
    }
    yy += sh;
  });
  return h;
}
function talkCard(s, x, y, w) {
  const ct = s.callTypes || { song: 0, call: 0, alarm: 0 }, total = ct.song + ct.call + ct.alarm, sum = total ? `${total} heard today` : '', keys = ['song', 'call', 'alarm'], bar = C.m.bar;
  for (const k of keys) {                                           // flex-grow eases over 600 ms
    const target = total ? ct[k] : 1, b = bar[k] || (bar[k] = { v: target, from: target, to: target, at: NOW });
    if (b.to !== target) { b.from = b.v; b.to = target; b.at = NOW; }
    const u = Math.min(1, (NOW - b.at) / 600); b.v = b.from + (b.to - b.from) * M.ease(u); if (u < 1) ANIM = true;
  }
  const para = lines('Calls the microphone heard, linked to what the scales and the camera saw next. Song is told apart well; contact and alarm calls are often confused, so an alarm only counts when the scales agree.', { px: 12.5 }, w - 30);
  const emptyL = lines('Nothing linked yet. A sparrow\'s food calls, alarm calls and scolding show up here with what followed.', { px: 12.5 }, w - 30);
  return card(x, y, w, (yy) => {
    const lh = h3('Bird talk', x + 15, yy), ch = Math.max(lh, LH125);
    if (sum) T(sum, x + w - 15, yy + (ch - LH125) / 2, LH125, { px: 12.5, col: P.mute, al: 'right' }); yy += ch + 8;
    rr(x + 15, yy, w - 30, 10, 5); g.fillStyle = P.bg; g.fill();
    g.save(); rr(x + 15, yy, w - 30, 10, 5); g.clip();
    const act = keys.filter((k) => !(total && !ct[k])), room = w - 30 - 2 * (act.length - 1), gsum = act.reduce((a, k) => a + bar[k].v, 0) || 1; let bx = x + 15;
    for (const k of act) { const bw = Math.max(3, bar[k].v / gsum * room); g.fillStyle = typew(k); g.fillRect(bx, yy, bw, 10); bx += bw + 2; }
    g.restore(); yy += 10 + 6;
    let lx = x + 15; const lo = { px: 12, tn: true };
    for (const k of keys) { const lab = `${k === 'song' ? 'song' : k === 'call' ? 'calls' : 'alarms'} ${ct[k]}`; rr(lx, yy + (12 * 1.42 - 8) / 2, 8, 8, 2); g.fillStyle = typew(k); g.fill(); T(lab, lx + 13, yy, 12 * 1.42, Object.assign({ col: P.mute }, lo)); lx += 13 + tw(lab, lo) + 12; }
    yy += 12 * 1.42 + 10;
    if (!s.convo.length) { emptyL.forEach((l, i) => T(l, x + 15, yy + i * LH125, LH125, { px: 12.5, col: P.mute })); yy += emptyL.length * LH125; }
    else { let first = true; for (const c of s.convo) { const hh = chain(c, x + 15, yy + (first ? 0 : 0), w - 30); if (hh) { yy += hh + 8; first = false; } } yy -= 8; }
    yy += 8; para.forEach((l, i) => T(l, x + 15, yy + i * LH125, LH125, { px: 12.5, col: P.mute })); return yy + para.length * LH125;
  });
}
function birds(s, y) {
  const x = 12, w = 336, rows = s.species.filter((q) => q.week);
  y += card(x, y, w, (yy) => {
    yy += h3('At the feeder', x + 15, yy) + 8;
    if (!rows.length) { T('No visitors yet.', x + 15, yy, LH125, { px: 12.5, col: P.mute }); return yy + LH125; }
    rows.forEach((r, i) => { yy += spRow(r, x + 15, yy, w - 30, i === rows.length - 1); });
    return yy;
  }) + 12;
  y += talkCard(s, x, y, w) + 12;
  y += card(x, y, w, (yy) => {                                       // heard, not seen
    yy += h3('Heard, not seen', x + 15, yy) + 8;
    if (!s.heardOnly.length) { T('Nothing yet today.', x + 15, yy, LH125, { px: 12.5, col: P.mute }); return yy + LH125; }
    let cx = x + 15; const cw = w - 30, ch = 12 * 1.42 + 8, o = { px: 12, wt: 500 };
    for (const q of s.heardOnly) {
      const a = `${NM.name(q.id)} `, b = `× ${q.n}`, wd = tw(a, o) + tw(b, o) + 18;
      if (cx > x + 15 && cx + wd > x + 15 + cw) { cx = x + 15; yy += ch + 6; }
      const px = cx;
      scaled(`sp:${q.id}`, px, yy, wd, ch, 0.03, () => { rr(px, yy, wd, ch, 999); g.fillStyle = P.violet2; g.fill(); T(a, px + 9, yy + 4, 12 * 1.42, Object.assign({ col: P.violet }, o)); T(b, px + 9 + tw(a, o), yy + 4, 12 * 1.42, Object.assign({ col: P.violet, alpha: 0.7 }, o)); });
      hit(`sp:${q.id}`, px, yy, wd, ch); cx += wd + 6;
    }
    return yy + ch;
  }) + 12;
  y += card(x, y, w, (yy) => {                                       // the dawn chorus
    yy += h3('Dawn chorus today', x + 15, yy) + 8;
    if (!s.firstSong.length) { T('No songs yet today.', x + 15, yy, LH125, { px: 12.5, col: P.mute }); return yy + LH125; }
    for (const f of s.firstSong) {
      const t0 = M.fmtT(f.t), o = { px: 12.5, tn: true };
      scaled(`sp:${f.sp}`, x + 15, yy, w - 30, LH125, 0.03, () => { T(t0, x + 15, yy, LH125, Object.assign({ col: P.faint }, o)); T(NM.name(f.sp), x + 15 + tw(t0, o) + tw(' ', { px: 12.5 }), yy, LH125, { px: 12.5, col: P.mute }); });
      hit(`sp:${f.sp}`, x + 15, yy, w - 30, LH125); yy += LH125;
    }
    return yy;
  }) + 12;
  return y - 12;
}

// ================================================================ Insights: the three charts, the app's own drawing code on a canvas as wide as the card's inside
let CH = null;
function ctext(s, x, y, px = 10, col = CH.m, wt = 400) { g.font = fnt(px, wt); g.letterSpacing = '0px'; g.fillStyle = col; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillText(s, x, y); }
function chartHours(s, x0, y0, w, h) {
  const mx = Math.max(4, ...s.hourly, ...(s.hourlyY || [0])), bw = (w - 24) / 24;
  for (let i = 0; i < 24; i++) { const v = s.hourly[i], bh = v / mx * (h - 22); g.fillStyle = CH.g; g.fillRect(x0 + 20 + i * bw + 1, y0 + h - 16 - bh, bw - 2, bh); if (i % 3 === 0) ctext(String(i).padStart(2, '0'), x0 + 20 + i * bw, y0 + h - 3); }
  if (s.hourlyY) { g.strokeStyle = CH.o; g.lineWidth = 1.5; g.beginPath(); s.hourlyY.forEach((v, i) => { const x = x0 + 20 + i * bw + bw / 2, y = y0 + h - 16 - v / mx * (h - 22); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); }
  ctext(String(mx), x0, y0 + 10);
}
function chartSeed(s, x0, y0, w, h) {
  const d = s.seedHist, top = Math.max(s.seed.cap, ...d.map((q) => q[1])) * 1.05, step = top > 1200 ? 500 : 250;
  if (d.length > 1) {
    const t0 = d[0][0], t1 = d[d.length - 1][0], X = (t) => x0 + 32 + (t - t0) / Math.max(1, t1 - t0) * (w - 38), Y = (v) => y0 + h - 16 - v / top * (h - 24);
    g.lineWidth = 1; g.strokeStyle = CH.l; for (let v = 0; v <= top; v += step) { g.beginPath(); g.moveTo(x0 + 32, Y(v)); g.lineTo(x0 + w, Y(v)); g.stroke(); ctext(String(v), x0, Y(v) + 3); }
    g.setLineDash([4, 3]); g.strokeStyle = CH.m; g.beginPath(); g.moveTo(x0 + 32, Y(s.seed.cap)); g.lineTo(x0 + w, Y(s.seed.cap)); g.stroke(); g.setLineDash([]);
    g.fillStyle = rgba(P.orange, 0.2); g.beginPath(); g.moveTo(X(t0), Y(0)); d.forEach(([t, v]) => g.lineTo(X(t), Y(v))); g.lineTo(X(t1), Y(0)); g.fill();
    g.strokeStyle = CH.o; g.lineWidth = 2; g.beginPath(); d.forEach(([t, v], i) => (i ? g.lineTo(X(t), Y(v)) : g.moveTo(X(t), Y(v)))); g.stroke();
    ctext(M.fmtT(t0), x0 + 32, y0 + h - 3); ctext(M.fmtT(t1), x0 + w - 30, y0 + h - 3); ctext('full', x0 + w - 22, Y(s.seed.cap) - 3);
  } else ctext('Collecting hourly readings…', x0 + 10, y0 + 30, 12);
}
function fatIds(s) {
  const days = s.fat.filter((d) => Object.keys(d.sp).length);
  return { days, ids: [...new Set(days.flatMap((d) => Object.keys(d.sp)))].sort((a, b) => days.reduce((n, d) => n + (d.sp[b] ? d.sp[b].nm + d.sp[b].ne : 0), 0) - days.reduce((n, d) => n + (d.sp[a] ? d.sp[a].nm + d.sp[a].ne : 0), 0)).slice(0, 3) };
}
function chartFat(s, x0, y0, w, h, days, sel) {
  if (!sel) { ctext('Needs a morning and an evening of weighings.', x0 + 10, y0 + 30, 12); return; }
  const base = C.L.SPECIES_BY_ID[sel].mass, vals = days.flatMap((d) => (d.sp[sel] ? [d.sp[sel].m, d.sp[sel].e] : [])).filter(Boolean);
  const lo = Math.min(base * 0.93, ...vals) - 0.2, hi = Math.max(base * 1.12, ...vals) + 0.2, n = Math.max(days.length, 3), cw = (w - 40) / n, Y = (v) => y0 + 10 + (hi - v) / (hi - lo) * (h - 70);
  g.lineWidth = 1;
  for (const v of [lo + 0.2, base, hi - 0.2]) { g.strokeStyle = CH.l; g.beginPath(); g.moveTo(x0 + 32, Y(v)); g.lineTo(x0 + w, Y(v)); g.stroke(); ctext(v.toFixed(1), x0, Y(v) + 3); }
  days.forEach((d, i) => {
    const x = x0 + 40 + i * cw + cw / 2, e = d.sp[sel];
    if (e && e.m && e.e) { g.strokeStyle = CH.g; g.lineWidth = 3; g.beginPath(); g.moveTo(x, Y(e.m)); g.lineTo(x, Y(e.e)); g.stroke(); ctext(`+${((e.e - e.m) / e.m * 100).toFixed(0)}%`, x - 12, Y(e.e) - 7, 10.5, CH.ink, 600); }
    if (e && e.m) { g.fillStyle = CH.card; g.strokeStyle = CH.g; g.lineWidth = 2; g.beginPath(); g.arc(x, Y(e.m), 4.5, 0, 7); g.fill(); g.stroke(); }
    if (e && e.e) { g.fillStyle = CH.g; g.beginPath(); g.arc(x, Y(e.e), 4.5, 0, 7); g.fill(); }
    const bh = Math.max(1, -Math.min(0, d.low) * 2.4); g.fillStyle = CH.b + '88'; g.fillRect(x - 9, y0 + h - 44, 18, bh);
    ctext(d.date.slice(8) + '.' + d.date.slice(5, 7) + '.', x - 13, y0 + h - 48); ctext(`${d.low}°`, x - 8, y0 + h - 40 + bh + 10, 10, CH.b);
  });
  ctext(`${NM.name(sel)}, g`, x0 + 34, y0 + 9);
}
function chartBox(x, y, w, h, fn) { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); fn(); g.restore(); }
function insights(s, y) {
  const x = 12, w = 336, cw = w - 30;
  y += card(x, y, w, (yy) => { yy += h3('Visits by hour', x + 15, yy) + 8; chartBox(x + 15, yy, cw, 150, () => chartHours(s, x + 15, yy, cw, 150)); yy += 150; T('Bars: today. Line: yesterday.', x + 15, yy, LH125, { px: 12.5, col: P.mute }); return yy + LH125; }) + 12;
  y += card(x, y, w, (yy) => { yy += h3('Seed over 3 days', x + 15, yy) + 8; chartBox(x + 15, yy, cw, 140, () => chartSeed(s, x + 15, yy, cw, 140)); return yy + 140; }) + 12;
  { // winter fattening: the title and the species switch share a row; when they do not fit, both shrink and their text wraps (a flex row)
    const { days, ids } = fatIds(s), sel = ids.includes(C.fat) ? C.fat : ids[0] || null, so = { px: 12.5, wt: 400 };
    const labs = ids.map((id) => NM.name(id).replace('House ', '').replace(/ (obecná|obecný|domácí|zahradní|lesní)$/, ''));
    const bw0 = labs.map((l) => tw(l, so) + 20), min = labs.map((l) => Math.max(...l.split(' ').map((q) => tw(q, so))) + 20), segW0 = bw0.reduce((a, b) => a + b, 0) + 2, segMin = min.reduce((a, b) => a + b, 0) + 2;
    const h3w = tw('Winter fattening', H3), h3min = Math.max(...'Winter fattening'.split(' ').map((q) => tw(q, H3)));
    const [h3W, segW] = ids.length ? M.flexShrink([h3w, segW0], [h3min, segMin], cw, 8) : [h3w, 0];
    const bws = ids.length ? M.flexShrink(bw0, min, segW - 2, 0) : [], bl = labs.map((l, i) => lines(l, so, bws[i] - 20)), bh = ids.length ? Math.max(...bl.map((b) => b.length)) * LH125 + 12 + 2 : 0, hl = h3H();
    const h3L = lines('Winter fattening', H3, h3W + 0.01), headH = Math.max(h3L.length * hl, bh);
    y += card(x, y, w, (yy) => {
      h3L.forEach((l, i) => h3(l, x + 15, yy + (headH - h3L.length * hl) / 2 + i * hl));
      if (ids.length) {
        const sx = x + 15 + cw - segW, sy = yy + (headH - bh) / 2;
        g.save(); rr(sx, sy, segW, bh, 10); g.clip(); g.fillStyle = P.line; g.fillRect(sx, sy, segW, bh);
        let bx = sx + 1;
        ids.forEach((id, i) => {
          const on = id === sel, f = C.m.fades.at('seg:' + id, on ? 1 : 0, NOW), bid = `fat:${id}`, bwid = bws[i];
          scaled(bid, bx, sy + 1, bwid, bh - 2, 0.06, () => { g.fillStyle = MIX(P.bg, P.green, f); g.fillRect(bx, sy + 1, bwid, bh - 2); bl[i].forEach((l, k) => T(l, bx + bwid / 2, sy + 1 + 6 + k * LH125, LH125, { px: 12.5, col: MIX(P.ink, '#ffffff', f), al: 'center' })); });
          hit(bid, bx, sy + 1, bwid, bh - 2); bx += bwid;
        });
        g.restore(); rr(sx + 0.5, sy + 0.5, segW - 1, bh - 1, 9.5); g.lineWidth = 1; g.strokeStyle = P.line; g.stroke();
      }
      yy += headH + 8; chartBox(x + 15, yy, cw, 190, () => chartFat(s, x + 15, yy, cw, 190, days, sel)); yy += 190;
      const para = lines('Median weight on the perches: ○ first 2 h after sunrise, ● last 2 h before sunset. Bars: the night\'s low.', { px: 12.5 }, cw);
      para.forEach((l, i) => T(l, x + 15, yy + i * LH125, LH125, { px: 12.5, col: P.mute })); return yy + para.length * LH125;
    }) + 12;
  }
  return y - 12;
}

// ================================================================ Device
function kv(rows, x, y, w) {                                       // a grid 1fr auto, gap 8 12, 13.5 px
  const lh = 13.5 * 1.42; rows.forEach(([a, b], i) => { T(a, x, y + i * (lh + 8), lh, { px: 13.5, col: P.mute }); T(b, x + w, y + i * (lh + 8), lh, { px: 13.5, wt: 600, al: 'right', tn: true }); });
  return y + rows.length * lh + (rows.length - 1) * 8;
}
function row2(items, x, y, w) {                                   // flex wrap, gap 8: [id, label, on]
  const lh = 13 * 1.42 + 18; let cx = x, cy = y;
  for (const [id, label, on] of items) { const wd = tw(label, { px: 13, wt: 500 }) + 26; if (cx > x && cx + wd > x + w) { cx = x; cy += lh + 8; } pill(id, label, cx, cy, on); cx += wd + 8; }
  return cy + lh;
}
function device(s, y) {
  const x = 12, w = 336, d = s.device || {}, fmt = (v, u, k = 1) => (v === undefined || v === null ? '–' : v.toFixed(k) + u);
  const rows1 = [['Phone in the bay', d.phoneOn ? 'on' : 'off'], ['Battery', `${fmt(d.soc, ' %', 0)}${d.charging ? ' · charging' : ''}`], ['Bay temperature', fmt(d.bay, ' °C')], ['Battery temperature', fmt(d.batt, ' °C')],
    ['Heater', `${d.heater ?? '–'} %`], ['Fan', d.fan ? 'on' : 'off'], ['Charging', d.lockCold ? 'paused (bay too cold)' : d.lockHot ? 'paused (bay too hot)' : d.v5 ? 'allowed' : 'off'],
    ['Camera', `${d.camQ !== null && d.camQ !== undefined ? Math.round(d.camQ * 100) + ' % sharp' : '–'}${d.cameraDuty < 1 ? ' · half rate' : ''}`], ['Power from the adapter', fmt(d.p12, ' W', 2)]];
  const sc = d.scales || [], rows2 = ['Tray + hopper', 'Perch 1', 'Perch 2', 'Perch 3', 'Perch 4'].map((n, i) => [n, sc[i] !== undefined ? sc[i].toFixed(1) + ' g' : '–']);
  const days = d.lastClean !== undefined ? Math.max(0, Math.round((s.t - d.lastClean) / 86400)) : '–', clean = `${days} days and ${d.visitsSinceClean ?? '–'} visits since the tray was last cleaned.`;
  const pt = (t, yy) => { const ls = lines(t, { px: 12.5 }, w - 30); ls.forEach((l, i) => T(l, x + 15, yy + i * LH125, LH125, { px: 12.5, col: P.mute })); return yy + ls.length * LH125 + 12.5; };   // (the p keeps its 1 em bottom margin)
  const cards = [
    (yy) => kv(rows1, x + 15, yy + h3('Feeder', x + 15, yy) + 8, w - 30),
    (yy) => row2([['cmd:limit80:on', 'On', !!d.limit80], ['cmd:limit80:off', 'Off', !d.limit80]], x + 15, pt('Keeps the phone between 40 and 80 % so its battery lasts longer in the warm bay.', yy + h3('Battery care', x + 15, yy) + 8), w - 30),
    (yy) => row2([['lang:en', 'English', C.lang === 'en'], ['lang:cz', 'Česky', C.lang === 'cz']], x + 15, yy + h3('Bird names', x + 15, yy) + 8, w - 30),
    (yy) => row2(FANS.map(([v, l]) => [`cmd:fan:${v}`, l, String(C.fan) === v]), x + 15, yy + h3('Fan', x + 15, yy) + 8, w - 30),
    (yy) => row2([1, 2, 3, 4].map((i) => [`cmd:tare:${i}`, `Zero perch ${i}`, false]), x + 15, kv(rows2, x + 15, yy + h3('Scales', x + 15, yy) + 8, w - 30) + 10, w - 30),
    (yy) => row2([['cmd:cleaned', 'I cleaned the tray', false]], x + 15, pt(clean, yy + h3('Cleaning', x + 15, yy) + 8), w - 30),
  ];
  for (const c of cards) y += card(x, y, w, c) + 12;
  const f = lines('Lookout L1 · school project (KTE). Everything stays on your Wi-Fi: no account, no cloud.', { px: 12.5 }, w);
  y += 12.5; f.forEach((l, i) => T(l, LW / 2, y + i * LH125, LH125, { px: 12.5, col: P.mute, al: 'center' }));
  return y + f.length * LH125 + 12.5;
}

// ================================================================ the bird sheet
function sheet(s) {
  const u = C.sheetU; if (!(u > 0.001) || !C.bird) return;
  const id = C.bird, sp = NM.SP(id), st = s.species.find((q) => q.id === id), ho = s.heardOnly.find((q) => q.id === id);
  g.save(); g.fillStyle = `rgba(0,0,0,${0.42 * Math.min(1, u / 0.78)})`; g.fillRect(0, 0, LW, LH);
  boxes.length = 0;
  const pw = LW - 32, wiki = C.lang === 'cz' ? 'Open on Czech Wikipedia' : 'Open on Wikipedia', heardOnly = C.L.HEARD_ONLY.some((q) => q.id === id);
  const gal = heardOnly ? 'Heard only: this bird hasn\'t come to the feeder, so the camera has no photos of it yet.' : 'No photos yet. The feeder keeps one whenever the camera is sure it\'s this bird, at most one every 2 minutes.';
  const galL = lines(gal, { px: 13 }, pw - 28), par = lines('The photos are kept on the phone in the feeder (the newest 30 of each bird) and come to this phone over your Wi-Fi. Wikipedia opens in your browser.', { px: 12.5 }, pw);
  const facts = st ? [[st.today, 'visits today'], [st.week, 'this week'], [st.massMed ? st.massMed.toFixed(1) + ' g' : '–', st.massMed ? `median of ${st.massN}` : 'not weighed yet']] : [[ho ? ho.n : 0, 'calls heard today'], ['–', 'visits'], ['–', 'weight']];
  const factH = 19 * 1.1 + 14 * 1.42 + 22, wikiH = 13 * 1.42 + 22, galH = galL.length * 13 * 1.42 + 36, hl = Math.max(h3H(), LH125), wl = 13 * 1.42;
  const phh = 6 + 4 + 4 + 12 + 64 + 14 + factH + 10 + 6 + hl + 8 + galH + 14 + wikiH + 10 + par.length * LH125 + 18;
  const ph = Math.min(phh, LH * 0.9), top = LH - ph * M.easeApp(u);
  boxes.push({ id: 'sheet:close', x: 0, y: 0, w: LW, h: LH }, { id: 'sheet:panel', x: 0, y: top, w: LW, h: LH - top });      // (the scrim closes it; the panel does not; the close box and the link are on top)
  g.shadowColor = 'rgba(0,0,0,0.18)'; g.shadowBlur = 30; g.shadowOffsetY = -8; rr(0, top, LW, ph + 40, 22); g.fillStyle = P.bg; g.fill(); g.shadowColor = 'transparent'; g.shadowBlur = 0; g.shadowOffsetY = 0;
  g.save(); rr(0, top, LW, ph + 40, 22); g.clip();
  let y = top + 6; rr(LW / 2 - 20, y + 4, 40, 4, 2); g.fillStyle = P.line; g.fill(); y += 4 + 4 + 12;
  avatar(id, 16, y, 64);
  const nx = 16 + 64 + 12; T(NM.name(id), nx, y + (64 - (22.8 + 18.46 + 19.88)) / 2, 22.8, { px: 19, wt: 700, fam: DISP, max: LW - 16 - nx - 48 });
  T(NM.other(id), nx, y + (64 - (22.8 + 18.46 + 19.88)) / 2 + 22.8, 13 * 1.42, { px: 13, col: P.mute }); T(sp.la || '', nx, y + (64 - (22.8 + 18.46 + 19.88)) / 2 + 22.8 + 18.46, 14 * 1.42, { px: 12.5, col: P.faint, it: true, strut: 14 });
  rr(LW - 16 - 36, y + 14, 36, 36, 18); g.fillStyle = P.card; g.fill(); T('×', LW - 16 - 18, y + 14 + 18 - 10, 20, { px: 20, col: P.mute, al: 'center' });
  hit('sheet:close', LW - 16 - 36, y + 14 - OY, 36, 36);
  y += 64 + 14;
  const fw = (pw - 16) / 3; facts.forEach(([v, l], i) => { const fx = 16 + i * (fw + 8); boxp(fx, y, fw, factH, 14, P.card, P.line); T(String(v), fx + 13, y + 11, 19 * 1.1, { px: 19, wt: 700, fam: DISP, tn: true }); T(l, fx + 13, y + 11 + 19 * 1.1, 14 * 1.42, { px: 11.5, col: P.mute, strut: 14 }); });
  y += factH + 10 + 6; T('Photos from the feeder', 16, y + (hl - h3H()) / 2, h3H(), H3); y += hl + 8;
  boxp(16, y, pw, galH, 12, P.card, null); galL.forEach((l, i) => T(l, LW / 2, y + 18 + i * 13 * 1.42, 13 * 1.42, { px: 13, col: P.mute, al: 'center' })); y += galH + 14;
  boxp(16, y, pw, wikiH, 10, P.card, P.line); const ww = 18 + 8 + tw(wiki, { px: 13, wt: 500 }); icon('globe', LW / 2 - ww / 2, y + 11 + (wl - 18) / 2, 18, P.ink, 1.8); T(wiki, LW / 2 - ww / 2 + 26, y + 11, wl, { px: 13, wt: 500 });
  hit('sheet:wiki', 16, y - OY, pw, wikiH); y += wikiH + 10;
  par.forEach((l, i) => T(l, LW / 2, y + i * LH125, LH125, { px: 12.5, col: P.mute, al: 'center' }));
  g.restore(); g.restore();
}

// ================================================================ the whole screen
export function drawPhone(gg, s, ctx) {
  REAL = gg; setDry(false); C = ctx; P = ctx.dark ? DARK : LIGHT; CH = { g: P.green, o: P.orange, m: P.faint, l: P.line, b: P.blue, ink: P.ink, card: P.card }; S = s; NOW = ctx.now; ANIM = false; boxes = [];
  NM = ctx.nm && ctx.nm.lang === ctx.lang ? ctx.nm : (ctx.nm = Object.assign(M.namer(ctx.L, ctx.lang), { lang: ctx.lang }));
  const tab = ctx.tab || 'live', k = g.canvas.width / LW;
  g.save(); g.setTransform(k, 0, 0, k, 0, 0);
  g.fillStyle = P.bg; g.fillRect(0, 0, LW, LH);
  g.save(); g.beginPath(); g.rect(0, TOP, LW, VIEW_H); g.clip();
  const sy = Math.max(0, ctx.scroll || 0); OY = TOP - sy; g.translate(0, OY);
  let y = 12; const msg = bannerMsg(s);
  if (msg) { const ls = lines(msg, { px: 13, wt: 500 }, 336 - 24), bh = ls.length * 13 * 1.42 + 20; rr(12, y, 336, bh, 12); g.fillStyle = P.red2; g.fill(); ls.forEach((l, i) => T(l, 24, y + 10 + i * 13 * 1.42, 13 * 1.42, { px: 13, wt: 500, col: P.red })); y += bh + 12; }
  const end = tab === 'live' ? live(s, y) : tab === 'feed' ? feed(s, y) : tab === 'birds' ? birds(s, y) : tab === 'insights' ? insights(s, y) : device(s, y);
  if (tab === 'feed' && C._bar) { const by = Math.max(C._bar.y, sy - 1), fw = feedBar(s, C._bar.all, by); C.fullW = fw; }
  g.restore();
  header(s);
  nav(s);
  sheet(s);
  snack();
  g.restore();
  return { boxes, height: end + 18, anim: ANIM || C.m.notes.animating(NOW), top: TOP };
}
