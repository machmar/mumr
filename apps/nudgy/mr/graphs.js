// The graphs once they are out of the main panel: each signal on its own axis, large, with its own scale. Either
// all four on one big panel, or one panel each. Canvas drawing and layouts only (a texture in the headset, a plain
// canvas on the PC); no THREE, and nothing a 2D context does not have, so Node can test it.
(function (N) {
  const COL = { bg: 'rgba(18,20,26,0.93)', box: '#1e222c', line: '#39404f', text: '#ece9e2', dim: '#9aa3b2', on: '#2f6fc8', hot: '#f2c14e', ink: '#14161c', teacher: '#c9ced8' };
  // key: the field of a scope record (sim.hist). marks: levels worth a line. overlay: a second record field, dashed.
  const LIST = [
    { id: 'speed', title: 'Speed', sub: 'network input 1 · the motor\'s back-EMF, signed (× 4 gain)', key: 'x0', color: '#4ea1ff' },
    { id: 'current', title: 'Current', sub: 'network input 2 · shunt current, signed by the drive direction (× 4 gain)', key: 'x1', color: '#ff9f43' },
    { id: 'setp', title: 'Set-point', sub: 'network input 3 · the motor command that was applied (× 4 gain)', key: 'x2', color: '#7bd88f' },
    { id: 'net', title: 'Network output', sub: 'drive command · starts at ±0.5, stops inside ±0.25 · dashed: what the teacher says', key: 'y', color: '#ff6b81',
      marks: [[0.5, 'start'], [0.25, 'stop']], overlay: 'ut', fixed: 1 },
  ];
  const ALL = { W: 1280, H: 896, PW: 0.80 }, ONE = { W: 1024, H: 400, PW: 0.60 };       // canvas pixels, panel width in metres
  const PAD = 16, TITLE_H = 64, SPAN = 600;                                                // records on show: 6 s
  // The card at the inside of a wrist: 13 x 10 cm, read from 30-40 cm, so few words and large ones. Its top bar has
  // the loco's state and one button that switches between one graph with all four traces and four graphs.
  const WRIST = { W: 832, H: 640, PW: 0.13, BAR: 112 };

  // Full scale for a graph: the smallest of these that holds everything on show, so small signals are not flat lines.
  function scaleFor(hist, def) {
    if (def.fixed) return def.fixed;
    let m = 0;
    for (const h of hist) m = Math.max(m, Math.abs(h[def.key]));
    for (const s of [0.25, 0.5, 1, 2, 4, 8]) if (m <= s * 0.92) return s;
    return 16;
  }
  function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  const fmt = (v) => (Math.abs(v) < 0.0005 ? '0.00' : (v > 0 ? '+' : '−') + Math.abs(v).toFixed(2));

  // One graph in the rectangle r = { x, y, w, h }.
  function drawGraph(g, r, hist, def) {
    g.fillStyle = COL.box; rr(g, r.x, r.y, r.w, r.h, 12); g.fill();
    g.textBaseline = 'middle';
    const big = r.h > 250, px = r.x + 70, pw = r.w - 70 - 150, py = r.y + (big ? 62 : 44), ph = r.h - (big ? 62 : 44) - 26;
    const s = scaleFor(hist, def), mid = py + ph / 2, yOf = (v) => mid - Math.max(-1.08, Math.min(1.08, v / s)) * (ph / 2 - 4);
    const xOf = (k) => px + pw * (SPAN - hist.length + k) / (SPAN - 1);
    // title and what the signal is
    g.textAlign = 'left'; g.fillStyle = def.color; g.font = `600 ${big ? 30 : 24}px system-ui, sans-serif`;
    g.fillText(def.title, r.x + 16, r.y + (big ? 28 : 22));
    const tw = g.measureText(def.title).width;
    g.fillStyle = COL.dim; g.font = `${big ? 18 : 15}px system-ui, sans-serif`;
    g.fillText(def.sub, r.x + 30 + tw, r.y + (big ? 30 : 23), r.w - 60 - tw - 150);
    // the grid: zero, half and full scale, and a tick every second
    g.font = '15px ui-monospace, Consolas, monospace'; g.textAlign = 'right';
    for (const f of [-1, -0.5, 0, 0.5, 1]) {
      g.strokeStyle = COL.line; g.lineWidth = f === 0 ? 1.5 : 1; g.setLineDash(f === 0 ? [] : [4, 6]);
      g.beginPath(); g.moveTo(px, yOf(f * s)); g.lineTo(px + pw, yOf(f * s)); g.stroke();
      g.fillStyle = COL.dim; g.fillText(f === 0 ? '0' : fmt(f * s).replace(/\.?0+$/, ''), px - 8, yOf(f * s));
    }
    g.setLineDash([]); g.textAlign = 'center';
    for (let sec = 0; sec <= 6; sec++) {
      const x = px + pw * (1 - sec / 6);
      g.strokeStyle = COL.line; g.lineWidth = 1; g.beginPath(); g.moveTo(x, py + ph); g.lineTo(x, py + ph + 5); g.stroke();
      g.fillStyle = COL.dim; g.fillText(sec === 0 ? 'now' : `−${sec} s`, x - (sec === 0 ? 14 : 0), py + ph + 15);
    }
    // levels that matter for this signal
    for (const [v, name] of def.marks || []) for (const sg of [1, -1]) {
      g.strokeStyle = COL.hot; g.globalAlpha = v >= 0.5 ? 0.9 : 0.45; g.lineWidth = 1.5; g.setLineDash([10, 6]);
      g.beginPath(); g.moveTo(px, yOf(sg * v)); g.lineTo(px + pw, yOf(sg * v)); g.stroke();
      if (sg > 0) { g.fillStyle = COL.hot; g.textAlign = 'left'; g.fillText(name, px + 6, yOf(v) - 11); }
    }
    g.globalAlpha = 1; g.setLineDash([]);
    const trace = (key, col, width, dash) => {
      g.strokeStyle = col; g.lineWidth = width; g.setLineDash(dash || []); g.beginPath();
      for (let k = 0; k < hist.length; k++) { const y = yOf(hist[k][key] || 0); if (k) g.lineTo(xOf(k), y); else g.moveTo(xOf(k), y); }
      g.stroke(); g.setLineDash([]);
    };
    if (def.overlay) trace(def.overlay, COL.teacher, 2, [6, 6]);
    trace(def.key, def.color, 3);
    // the value now, large
    const last = hist.length ? hist[hist.length - 1][def.key] : 0;
    g.textAlign = 'right'; g.fillStyle = def.color; g.font = `600 ${big ? 44 : 34}px ui-monospace, Consolas, monospace`;
    g.fillText(fmt(last), r.x + r.w - 16, mid);
    g.fillStyle = COL.dim; g.font = '14px system-ui, sans-serif';
    g.fillText(`full scale ±${s}`, r.x + r.w - 16, mid + (big ? 38 : 30));
  }
  // A graph for the wrist card: the name, the value now, the trace on its own scale. No axis labels.
  function drawSmall(g, r, hist, def) {
    g.fillStyle = COL.box; rr(g, r.x, r.y, r.w, r.h, 12); g.fill();
    // the name and the value have the top line to themselves; the trace runs under it
    const s = scaleFor(hist, def), top = r.y + 42, mid = top + (r.h - 48) / 2, yOf = (v) => mid - Math.max(-1.05, Math.min(1.05, v / s)) * ((r.h - 48) / 2 - 2);
    const px = r.x + 10, pw = r.w - 20, xOf = (k) => px + pw * (SPAN - hist.length + k) / (SPAN - 1);
    g.strokeStyle = COL.line; g.lineWidth = 1.5; g.beginPath(); g.moveTo(px, mid); g.lineTo(px + pw, mid); g.stroke();
    for (const [v] of def.marks || []) for (const sg of [1, -1]) {
      g.strokeStyle = COL.hot; g.globalAlpha = v >= 0.5 ? 0.8 : 0.4; g.setLineDash([10, 6]);
      g.beginPath(); g.moveTo(px, yOf(sg * v)); g.lineTo(px + pw, yOf(sg * v)); g.stroke();
    }
    g.globalAlpha = 1; g.setLineDash([]);
    const trace = (key, col, width, dash) => {
      g.strokeStyle = col; g.lineWidth = width; g.setLineDash(dash || []); g.beginPath();
      for (let k = 0; k < hist.length; k++) { const y = yOf(hist[k][key] || 0); if (k) g.lineTo(xOf(k), y); else g.moveTo(xOf(k), y); }
      g.stroke(); g.setLineDash([]);
    };
    if (def.overlay) trace(def.overlay, COL.teacher, 2.5, [8, 8]);
    trace(def.key, def.color, 4);
    g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillStyle = def.color; g.font = '600 28px system-ui, sans-serif';
    g.fillText(def.title, r.x + 14, r.y + 22);
    const last = hist.length ? hist[hist.length - 1][def.key] : 0;
    g.textAlign = 'right'; g.font = '600 32px ui-monospace, Consolas, monospace'; g.fillText(fmt(last), r.x + r.w - 14, r.y + 24);
  }
  // All four traces on one plot, as the main panel's scope has them.
  function drawTogether(g, r, hist) {
    g.fillStyle = COL.box; rr(g, r.x, r.y, r.w, r.h, 12); g.fill();
    const top = r.y + 56, ph = r.h - 56 - 12, mid = top + ph / 2, yOf = (v) => mid - Math.max(-1.25, Math.min(1.25, v)) * (ph / 2) / 1.25;
    const px = r.x + 12, pw = r.w - 24, xOf = (k) => px + pw * (SPAN - hist.length + k) / (SPAN - 1);
    for (const v of [-1, -0.5, 0, 0.5, 1]) {
      g.strokeStyle = COL.line; g.lineWidth = v === 0 ? 1.5 : 1; g.setLineDash(v === 0 ? [] : [4, 6]);
      g.beginPath(); g.moveTo(px, yOf(v)); g.lineTo(px + pw, yOf(v)); g.stroke();
    }
    g.setLineDash([]);
    for (const def of LIST.slice().reverse()) {
      g.strokeStyle = def.color; g.lineWidth = 4; g.beginPath();
      for (let k = 0; k < hist.length; k++) { const y = yOf(hist[k][def.key] || 0); if (k) g.lineTo(xOf(k), y); else g.moveTo(xOf(k), y); }
      g.stroke();
    }
    g.textBaseline = 'middle'; g.textAlign = 'left'; g.font = '600 26px system-ui, sans-serif';
    let x = r.x + 16;
    for (const def of LIST) { const name = def.id === 'net' ? 'Network' : def.title; g.fillStyle = def.color; g.fillText(name, x, r.y + 28); x += g.measureText(name).width + 28; }
  }
  function button(g, b, info, size = 19) {
    const pressed = info.pressed === b.id, hover = info.hover === b.id;
    g.fillStyle = pressed ? COL.hot : b.active ? COL.on : COL.box; rr(g, b.x, b.y, b.w, b.h, 12); g.fill();
    g.strokeStyle = hover ? COL.hot : COL.line; g.lineWidth = hover ? 5 : 2; rr(g, b.x, b.y, b.w, b.h, 12); g.stroke();
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = pressed ? COL.ink : COL.text; g.font = `600 ${size}px system-ui, sans-serif`;
    g.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2 + 1, b.w - 12);
  }

  // The big panel with all four. state: the panel state (the PC shows this panel also when they are split).
  function layoutAll(state) {
    const split = !!state && state.graphs === 'split';
    const gh = (ALL.H - TITLE_H - PAD) / LIST.length;
    return { w: ALL.W, h: ALL.H, kind: 'all',
      graphs: LIST.map((def, i) => ({ def, x: PAD, y: TITLE_H + i * gh, w: ALL.W - 2 * PAD, h: gh - PAD })),
      buttons: [
        { id: 'split', label: split ? 'On one panel' : 'One panel each', active: split, x: ALL.W - PAD - 2 * 200 - PAD, y: 10, w: 200, h: TITLE_H - 20 },
        { id: 'graphsClose', label: 'Back into the panel', x: ALL.W - PAD - 200, y: 10, w: 200, h: TITLE_H - 20 },
      ] };
  }
  // One panel for the graph `id`.
  function layoutOne(id) {
    const def = LIST.find((d) => d.id === id) || LIST[0];
    return { w: ONE.W, h: ONE.H, kind: 'one', graphs: [{ def, x: PAD, y: PAD, w: ONE.W - 2 * PAD, h: ONE.H - 2 * PAD }],
      buttons: [{ id: 'split', label: 'Join', x: ONE.W - PAD - 150 - 16, y: PAD + 8, w: 150, h: 34 }] };
  }
  // The wrist card. state.wristMode: 'four' (each graph on its own scale) or 'one' (all traces together).
  function layoutWrist(state) {
    const four = !state || state.wristMode !== 'one', gap = 10, bw = 290;
    const area = { x: PAD, y: WRIST.BAR, w: WRIST.W - 2 * PAD, h: WRIST.H - WRIST.BAR - PAD }, gh = (area.h - 3 * gap) / 4;
    return { w: WRIST.W, h: WRIST.H, kind: 'wrist', four,
      status: { x: PAD + 6, y: 8, w: WRIST.W - 3 * PAD - bw - 6, h: WRIST.BAR - 16 },
      graphs: four ? LIST.map((def, i) => ({ def, x: area.x, y: area.y + i * (gh + gap), w: area.w, h: gh })) : [{ def: null, x: area.x, y: area.y, w: area.w, h: area.h }],
      // big enough to poke: 4.5 x 1.5 cm on the 13 cm card
      buttons: [{ id: 'wristMode', label: four ? 'One graph' : 'Four graphs', x: WRIST.W - PAD - bw, y: 8, w: bw, h: WRIST.BAR - 16 }] };
  }
  // u, v in 0..1 from the top-left corner. Returns a button id or null.
  function hit(lay, u, v) {
    const x = u * lay.w, y = v * lay.h;
    if (u < 0 || u > 1 || v < 0 || v > 1) return null;
    for (const b of lay.buttons) if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b.id;
    return null;
  }
  // sim: an N.mr.Sim or the remote's view of one (only .hist is read). info: { pressed, hover }.
  function draw(g, lay, sim, info = {}) {
    g.clearRect(0, 0, lay.w, lay.h);
    g.fillStyle = COL.bg; rr(g, 0, 0, lay.w, lay.h, 22); g.fill();
    const hist = sim ? sim.hist : [];
    if (lay.kind === 'all') {
      g.textBaseline = 'middle'; g.textAlign = 'left';
      g.fillStyle = COL.text; g.font = '600 28px system-ui, sans-serif'; g.fillText('Nudgy', PAD + 4, TITLE_H / 2);
      g.fillStyle = COL.dim; g.font = '18px system-ui, sans-serif'; g.fillText('what the MCU sees, and what its network answers · the last 6 s', PAD + 104, TITLE_H / 2 + 1);
    }
    if (lay.kind === 'wrist') {
      const now = N.mr.panel.stateText(sim);
      g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillStyle = now.color; g.font = '600 34px system-ui, sans-serif';
      g.fillText(now.text, lay.status.x, lay.status.y + lay.status.h / 2, lay.status.w);
      for (const r of lay.graphs) if (r.def) drawSmall(g, r, hist, r.def); else drawTogether(g, r, hist);
      for (const b of lay.buttons) button(g, b, info, 32);
      return;
    }
    for (const r of lay.graphs) drawGraph(g, r, hist, r.def);
    for (const b of lay.buttons) button(g, b, info);
  }

  N.mr = N.mr || {};
  N.mr.graphs = { LIST, ALL, ONE, WRIST, scaleFor, layoutAll, layoutOne, layoutWrist, hit, draw };
})(typeof module !== 'undefined' ? (module.exports = require('../core/ns.js')) : (globalThis.NUDGY = globalThis.NUDGY || {}));
