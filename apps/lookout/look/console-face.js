// Lookout MR: the world console's glass face (DESIGN.md section 5). Canvas 2D, no THREE, no DOM beyond the context.
// Copy to apps/lookout/look/console-face.js. The 3D console (props3d.js consoleBody) puts this texture under its glass.
//
//   drawConsole(g, st, now)  draws the whole face into a 2048 x 1366 canvas (layout units are 1024 x 683, drawn at 2x)
//                            and returns { w: 1024, h: 683, buttons: [{ id, x, y, w, h }] } for the engine's board hit test.
//   KNOB, LEVER              where the physical knob and lever sit on the face (layout units), for props3d and the hit test
//
// st (all plain data, worked out from the Document and the host's snapshot; every page draws the same face from it):
//   { clock: '07:42:15', date: 'Day 3 · Wed 13 Jan 2027', scenario, rise: '07:52', set: '16:21', sunElev, sunT (0..1 along the day),
//     speed: 0..5, ff: bool (fast-forward: hands blur), jump: null | 'dawn' | '0900' | 'noon' | 'dusk' (lever held there),
//     wx: { temp, wind, sky, low }, seed: { truth, app, cap }, garden: [{ name, n, c1, c2 }], log: [{ t, text, kind }],
//     tiles: { found, species, weigh, hawk }, pop: 'balcony' | 'garden' | 'village', lang: 'en' | 'cz',
//     show: { truth, xray, cone }, faultsOpen, faults: { v12, power, batt, frost, heat },
//     press: { id: depth 0..1 } (this frame's fingertips from app.boardTouches), held: id | null }
import { VOICE, FONT } from './look.js';

const W = 1024, H = 683, C = VOICE.world;
export const KNOB = { x: 556, y: 150, r: 46, arc: 96, stops: ['pause', '1×', '10×', '1 min/s', '10 min/s', '1 h/s'] };
export const LEVER = { x0: 432, x1: 680, y: 286, stops: [['dawn', 'Dawn'], ['0900', '09:00'], ['noon', 'Noon'], ['dusk', 'Dusk']] };

const rr = (g, x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
const font = (g, px, fam = FONT.ui, wt = 500) => { g.font = `${wt} ${px}px ${fam}`; };
function text(g, s, x, y, { px = 18, fam = FONT.ui, wt = 500, col = C.ink, al = 'left', base = 'alphabetic', max = 0, track = 0 } = {}) {
  font(g, px, fam, wt); g.fillStyle = col; g.textAlign = al; g.textBaseline = base;
  if ('letterSpacing' in g) g.letterSpacing = `${track}px`;
  if (max) { let t = s; while (t.length > 1 && g.measureText(t).width > max) t = t.slice(0, -2) + '…'; s = t; }
  g.fillText(s, x, y);
  if ('letterSpacing' in g) g.letterSpacing = '0px';
}
const caps = (g, s, x, y, col = C.mute) => text(g, s.toUpperCase(), x, y, { px: 13, fam: FONT.mono, wt: 600, col, track: 1.6 });

// a button: outline, lit fill when on, darker and 4 % smaller while a fingertip is in it (DESIGN.md 3.5)
function button(g, out, st, id, x, y, w, h, label, on = false, { px = 16, col } = {}) {
  out.push({ id, x, y, w, h });
  const d = (st.press && st.press[id]) || 0, held = st.held === id;
  const k = held ? 0.04 : 0.04 * d;
  g.save(); g.translate(x + w / 2, y + h / 2); g.scale(1 - k, 1 - k); g.translate(-(x + w / 2), -(y + h / 2));
  rr(g, x, y, w, h, 9);
  g.fillStyle = on ? C.accentGlow : 'rgba(239,232,216,0.04)'; g.fill();
  if (held || d > 0) { g.fillStyle = `rgba(0,0,0,${0.12 + 0.18 * (held ? 1 : d)})`; g.fill(); }
  g.lineWidth = on ? 2 : 1.25; g.strokeStyle = on ? C.accent : 'rgba(239,232,216,0.28)'; g.stroke();
  if (d > 0 && !held) { g.lineWidth = 2; g.strokeStyle = `rgba(242,180,90,${0.25 + 0.5 * d})`; rr(g, x + 3, y + 3, w - 6, h - 6, 7); g.stroke(); }   // fingertip ring
  text(g, label, x + w / 2, y + h / 2 + 1, { px, al: 'center', base: 'middle', col: col || (on ? C.ink : C.mute), wt: on ? 600 : 500, max: w - 10 });
  g.restore();
}
function segmented(g, out, st, prefix, x, y, w, h, opts, cur) {
  const sw = w / opts.length;
  opts.forEach(([id, label], i) => button(g, out, st, `${prefix}:${id}`, x + i * sw + (i ? 2 : 0), y, sw - (i ? 2 : 0), h, label, cur === id, { px: 15 }));
}
const panel = (g, x, y, w, h) => { rr(g, x, y, w, h, 14); g.fillStyle = 'rgba(239,232,216,0.035)'; g.fill(); g.lineWidth = 1; g.strokeStyle = C.line; g.stroke(); };

export function drawConsole(g, st, now = 0) {
  const out = [];
  g.save(); g.setTransform(g.canvas.width / W, 0, 0, g.canvas.height / H, 0, 0);
  // smoked glass, lit from below: a warm glow at the bottom edge, a cool sheen at the top
  const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, C.glass1); bg.addColorStop(1, C.glass0);
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  const glow = g.createRadialGradient(W / 2, H + 80, 40, W / 2, H + 80, 620); glow.addColorStop(0, 'rgba(242,180,90,0.16)'); glow.addColorStop(1, 'rgba(242,180,90,0)');
  g.fillStyle = glow; g.fillRect(0, 0, W, H);

  // ---- A1: the clock
  panel(g, 24, 24, 372, 296);
  caps(g, 'Lookout · world time', 44, 54);
  const blur = st.ff ? 0.45 + 0.25 * Math.sin(now * 0.02) : 1;
  g.globalAlpha = blur; text(g, st.clock, 42, 140, { px: 76, fam: FONT.mono, wt: 500, track: -1 }); g.globalAlpha = 1;
  if (st.ff) text(g, '▶▶', 368, 82, { px: 18, col: C.accent, al: 'right' });
  text(g, st.date, 44, 172, { px: 18, col: C.mute, max: 330 });
  // sun dial: the day's arc, the horizon, the sun (or the moon under the horizon)
  const dx = 60, dw = 300, dy = 270, dh = 70;
  g.strokeStyle = C.line; g.lineWidth = 1.25; g.beginPath(); g.moveTo(dx - 10, dy); g.lineTo(dx + dw + 10, dy); g.stroke();
  g.setLineDash([3, 5]); g.strokeStyle = 'rgba(239,232,216,0.32)'; g.beginPath();
  for (let i = 0; i <= 40; i++) { const u = i / 40, px = dx + u * dw, py = dy - Math.sin(Math.PI * u) * dh; i ? g.lineTo(px, py) : g.moveTo(px, py); }
  g.stroke(); g.setLineDash([]);
  const su = Math.max(0, Math.min(1, st.sunT ?? 0.5)), up = (st.sunElev ?? 10) > 0;
  const sx = dx + su * dw, sy = up ? dy - Math.sin(Math.PI * su) * dh : dy + 14;
  const sg = g.createRadialGradient(sx, sy, 2, sx, sy, 22); sg.addColorStop(0, up ? 'rgba(255,214,140,0.9)' : 'rgba(170,190,235,0.7)'); sg.addColorStop(1, 'rgba(255,214,140,0)');
  g.fillStyle = sg; g.beginPath(); g.arc(sx, sy, 22, 0, 7); g.fill();
  g.fillStyle = up ? '#ffd68c' : '#c7d3f0'; g.beginPath(); g.arc(sx, sy, 7, 0, 7); g.fill();
  text(g, `↑ ${st.rise}`, dx - 8, dy + 26, { px: 15, fam: FONT.mono, col: C.mute });
  text(g, `${st.set} ↓`, dx + dw + 8, dy + 26, { px: 15, fam: FONT.mono, col: C.mute, al: 'right' });

  // ---- A2: speed knob (the knob itself is 3D; the face draws its well and the detents) and the jump lever
  panel(g, 412, 24, 288, 296);
  caps(g, 'Speed', 432, 40);
  g.fillStyle = C.well; g.beginPath(); g.arc(KNOB.x, KNOB.y, KNOB.r + 8, 0, 7); g.fill();
  g.strokeStyle = C.line; g.lineWidth = 1; g.stroke();
  KNOB.stops.forEach((label, i) => {
    const a = (-135 + i * 54) * Math.PI / 180, on = st.speed === i;
    const cx = KNOB.x + Math.sin(a) * (KNOB.r + 14), cy = KNOB.y - Math.cos(a) * (KNOB.r + 14);
    g.fillStyle = on ? C.accent : 'rgba(239,232,216,0.35)'; g.beginPath(); g.arc(cx, cy, on ? 4 : 2.5, 0, 7); g.fill();
    const lx = KNOB.x + Math.sin(a) * KNOB.arc, ly = KNOB.y - Math.cos(a) * KNOB.arc;
    button(g, out, st, `speed:${i}`, lx - 35, ly - 15, 70, 30, label, on, { px: 13 });
  });
  caps(g, 'Jump', 432, 254);
  rr(g, LEVER.x0 - 10, LEVER.y - 7, LEVER.x1 - LEVER.x0 + 20, 14, 7); g.fillStyle = C.well; g.fill(); g.strokeStyle = C.line; g.stroke();
  LEVER.stops.forEach(([id, label], i) => {
    const x = LEVER.x0 + (i / (LEVER.stops.length - 1)) * (LEVER.x1 - LEVER.x0), on = st.jump === id;
    g.fillStyle = on ? C.accent : 'rgba(239,232,216,0.4)'; g.fillRect(x - 1, LEVER.y - 14, 2, 6);
    button(g, out, st, `jump:${id}`, x - 31, LEVER.y + 9, 62, 24, label, on, { px: 12 });
  });

  // ---- A3: weather and seed (truth against what the app reads)
  panel(g, 716, 24, 284, 296);
  caps(g, 'Weather now', 736, 54);
  text(g, `${st.wx.temp > 0 ? '+' : ''}${st.wx.temp.toFixed(0)} °C`.replace('-', '−'), 734, 112, { px: 50, fam: FONT.mono, wt: 500 });
  [['Wind', `${st.wx.wind.toFixed(1)} m/s`], ['Sky', st.wx.sky], ['Tonight', `${st.wx.low.toFixed(0)} °C`.replace('-', '−')]].forEach(([k, v], i) => {
    text(g, k, 736, 148 + i * 26, { px: 15, col: C.mute }); text(g, v, 980, 148 + i * 26, { px: 15, fam: FONT.mono, al: 'right', max: 160 });
  });
  caps(g, 'Seed in the tray', 736, 246);
  const bx = 736, bw = 244, cap = st.seed.cap || 1;
  rr(g, bx, 258, bw, 10, 5); g.fillStyle = C.well; g.fill();
  rr(g, bx, 258, Math.max(10, bw * Math.min(1, st.seed.truth / cap)), 10, 5); g.fillStyle = C.ink; g.fill();
  g.fillStyle = VOICE.world.ok; g.fillRect(bx + bw * Math.min(1, st.seed.app / cap) - 1.5, 252, 3, 22);   // the app's reading, a green tick
  text(g, `true ${Math.round(st.seed.truth)} g`, bx, 296, { px: 14, fam: FONT.mono });
  text(g, `app ${Math.round(st.seed.app)} g`, bx + bw, 296, { px: 14, fam: FONT.mono, col: VOICE.world.ok, al: 'right' });

  // ---- B1: who is round the garden now
  panel(g, 24, 336, 372, 212);
  caps(g, 'In the garden now', 44, 366);
  st.garden.slice(0, 8).forEach((b, i) => {
    const x = 44 + (i % 2) * 176, y = 386 + Math.floor(i / 2) * 38;
    g.fillStyle = '#' + b.c2.toString(16).padStart(6, '0'); g.beginPath(); g.arc(x + 13, y + 13, 13, 0, 7); g.fill();
    g.fillStyle = '#' + b.c1.toString(16).padStart(6, '0'); g.beginPath(); g.arc(x + 13, y + 13, 13, Math.PI, 0); g.fill();
    text(g, String(b.n), x + 34, y + 19, { px: 17, fam: FONT.mono, wt: 600 });
    text(g, b.name, x + 58, y + 19, { px: 15, col: C.mute, max: 108 });
  });

  // ---- B2: what really happened (the World log)
  panel(g, 412, 336, 288, 212);
  caps(g, 'What really happened', 432, 366);
  st.log.slice(0, 3).forEach((e, i) => {
    const y = 396 + i * 30, col = e.kind === 'alarm' ? C.bad : e.kind === 'event' ? C.accent : C.ink;
    text(g, e.t, 432, y, { px: 13, fam: FONT.mono, col: C.faint });
    text(g, e.text, 484, y, { px: 15, col: i ? C.mute : col, max: 204 });
  });

  caps(g, 'Make it happen', 432, 488);
  [['hawk', 'Hawk', 46], ['cat', 'Cat', 40], ['squirrel', 'Squirrel', 66], ['rain', 'Rain', 46], ['snow', 'Snow', 46]].reduce((x, [id, label, w]) => { button(g, out, st, `do:${id}`, x, 498, w, 40, label, false, { px: 12 }); return x + w + 4; }, 428);

  // ---- B3: truth against the app
  panel(g, 716, 336, 284, 212);
  caps(g, 'Truth vs app', 736, 366);
  [['Visits found', st.tiles.found], ['Species right', st.tiles.species], ['Weighing', st.tiles.weigh], ['Hawk passes', st.tiles.hawk]].forEach(([k, v], i) => {
    const x = 732 + (i % 2) * 134, y = 380 + Math.floor(i / 2) * 80;
    rr(g, x, y, 128, 72, 10); g.fillStyle = 'rgba(239,232,216,0.05)'; g.fill();
    text(g, v, x + 12, y + 38, { px: 24, fam: FONT.mono, wt: 500, max: 110 });
    text(g, k, x + 12, y + 60, { px: 13, col: C.mute, max: 110 });
  });

  // ---- C1: the world's settings
  panel(g, 24, 564, 676, 95);
  button(g, out, st, 'snd', 540, 570, 72, 22, st.sound ? 'Sound on' : 'Sound off', st.sound, { px: 12 });
  button(g, out, st, 'more', 620, 570, 72, 22, st.more ? 'Back' : 'World', st.more, { px: 12 });
  if (!st.more) {
    caps(g, 'Birds', 44, 592); segmented(g, out, st, 'pop', 44, 604, 270, 40, [['balcony', 'Balcony'], ['garden', 'Garden'], ['village', 'Village']], st.pop);
    caps(g, 'Names', 334, 592); segmented(g, out, st, 'lang', 334, 604, 96, 40, [['en', 'EN'], ['cz', 'CZ']], st.lang);
    caps(g, 'Show', 450, 592);
    button(g, out, st, 'show:truth', 450, 604, 78, 40, 'Truth', st.show.truth, { px: 15 });
    button(g, out, st, 'show:xray', 532, 604, 78, 40, 'X-ray', st.show.xray, { px: 15 });
    button(g, out, st, 'show:cone', 614, 604, 78, 40, 'Camera', st.show.cone, { px: 15 });
  } else {                                                   // the simulator's World panel: scenario, new world, how many birds, how often they come, predators
    caps(g, 'Scenario', 44, 592); segmented(g, out, st, 'scn', 44, 604, 200, 40, [['winter', 'Win'], ['spring', 'Spr'], ['summer', 'Sum'], ['autumn', 'Aut']], st.scn);
    caps(g, 'World', 258, 592); button(g, out, st, 'reset', 258, 604, 84, 40, st.armed ? 'Sure?' : 'New', st.armed, { px: 15 });
    caps(g, `Birds ${st.nBirds}`, 354, 592); button(g, out, st, 'n:-', 354, 604, 40, 40, '−', false, { px: 18 }); button(g, out, st, 'n:+', 398, 604, 40, 40, '+', false, { px: 18 });
    caps(g, `Visits ×${st.rate.toFixed(1)}`, 450, 592); button(g, out, st, 'r:-', 450, 604, 40, 40, '−', false, { px: 18 }); button(g, out, st, 'r:+', 494, 604, 40, 40, '+', false, { px: 18 });
    caps(g, 'Predators', 546, 592); segmented(g, out, st, 'ev', 546, 604, 150, 40, [['0', 'No'], ['1', 'Mid'], ['2.5', 'Lots']], String(st.events));
  }

  // ---- C2: faults, under a hinged cover (the cover is 3D; closed, the face shows the status lamps through a slot)
  panel(g, 716, 564, 284, 95);
  const f = st.faults, lamp = (x, y, on, label) => {
    g.fillStyle = on ? C.ok : C.bad; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill();
    g.fillStyle = on ? 'rgba(143,211,168,0.25)' : 'rgba(239,124,124,0.3)'; g.beginPath(); g.arc(x, y, 10, 0, 7); g.fill();
    text(g, label, x + 14, y + 5, { px: 14, fam: FONT.mono, col: C.mute });
  };
  if (!st.faultsOpen) {
    caps(g, 'Faults · lift the cover', 736, 592, C.faint);
    lamp(744, 626, f.v12, '12 V'); lamp(824, 626, f.power, 'mains'); lamp(916, 626, f.batt > 0.2, `${Math.round(f.batt * 100)} %`);
    out.push({ id: 'faults', x: 716, y: 564, w: 284, h: 95 });
  } else {
    button(g, out, st, 'f:v12', 728, 574, 62, 36, '12 V', f.v12, { px: 14 });
    button(g, out, st, 'f:power', 794, 574, 62, 36, 'Mains', f.power, { px: 14 });
    button(g, out, st, 'f:frost', 860, 574, 64, 36, 'Frost', f.frost, { px: 14 });
    button(g, out, st, 'f:heat', 928, 574, 64, 36, 'Heat', f.heat, { px: 14 });
    text(g, 'Battery', 730, 640, { px: 14, col: C.mute });
    rr(g, 794, 630, 84, 12, 6); g.fillStyle = C.well; g.fill();
    rr(g, 794, 630, Math.max(12, 84 * f.batt), 12, 6); g.fillStyle = f.batt > 0.2 ? C.ok : C.bad; g.fill();
    text(g, `${Math.round(f.batt * 100)}%`, 914, 641, { px: 13, fam: FONT.mono, al: 'right' });
    out.push({ id: 'f:batt', x: 794, y: 620, w: 84, h: 32 });
    button(g, out, st, 'faults', 924, 618, 68, 32, 'Close', false, { px: 13 });
  }
  g.restore();
  return { w: W, h: H, buttons: out };
}
