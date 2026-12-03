// The shared Nudgy panel (spec 6.1): ONE board in the room for everybody, in the Nudgy demo's look (Project2 mr/panel.js): a dark card,
// the live scope of the network's three inputs and its output, the status, and the buttons. Its layout and hit test have no DOM, so Node
// tests them (logic.test.js); draw() paints a 2D canvas (a texture in the headset and on the PC view).
//   layout(game, owns, info)   owns: every player's own state [{ slot, st }]: the per-player buttons show each player's value
//   hit(lay, u, v)             a button id, 'title' (where a pinch carries it) or null; u, v in 0..1 from the top left
//   draw(g, lay, look)         look: { pressed, hover, note, scope: { pts: [{ x0, x1, x2, y }], n (samples in 6 s, 600) } (the last 6 s), status: { text, color,
//                              lines: [], log: [] }, toast: { text, age (s) } }
//   describe(id, game, own)    what a press did, for the banner
(function (B) {
  const W = 1024, H = 640, PAD = 16, TITLE_H = 64;
  const TEXT = {
    ctrl: { int8: 'int8 (MCU)', float: 'float', teacher: 'teacher' },
    battery: { fresh: 'fresh 1.6 V', mid: 'half 1.3 V', low: 'low 1.1 V' },
    mode: { play: 'play', box: 'mark a box', rug: 'mark a rug', erase: 'erase a mark' },
    rugType: { rug: 'rug', fringed: 'fringed rug', carpet: 'carpet', pile: 'deep pile (est.)', foam: 'foam mat (est.)' },
    feet: { off: 'not used', show: 'ghost shoes', kick: 'they kick' },
  };

  // owns: every player's own state [{ slot, st }] (one panel for everybody shows each player's Mode and Rug type: rule 1), or one state
  function layout(game, owns, info) {
    const list = Array.isArray(owns) ? owns : [{ slot: null, st: owns || {} }];
    const s = Object.assign({}, game, list[0] ? list[0].st : {});
    const each = (key, text) => (list.length > 1 ? list.map((o) => `P${o.slot + 1} ${text(o.st[key])}`).join(' · ') : text(s[key]));
    const any = (fn) => list.some((o) => fn(o.st));
    const defs = [
      ['ctrl', 'Controller', s.ctrl === 'loaded' ? (s.netName || 'loaded network') : TEXT.ctrl[s.ctrl], false],
      ['battery', 'Battery', TEXT.battery[s.battery], false],
      ['floor', 'Floor', s.floor, false],
      ['mode', 'Mode', each('mode', (v) => TEXT.mode[v] || v || 'play'), any((q) => q.mode && q.mode !== 'play')],
      ['rugType', 'Rug type', each('rugType', (v) => TEXT.rugType[v] || v || 'rug'), any((q) => q.mode === 'rug')],
      ['reset', 'Loco here', 'in front of me', false],
      ['showObstacles', 'Obstacles', s.showObstacles ? 'shown' : 'hidden', s.showObstacles],
      ['tablesSolid', 'Tables', s.tablesSolid ? 'solid' : 'drive under', s.tablesSolid],
      ['netView', 'Network', s.netView ? 'shown' : 'hidden', s.netView],
      // a basketball to push about and to let the loco run into: up to three, then the button takes them away
      ['ball', 'Ball', s.balls >= 3 ? 'take all away' : s.balls ? `add one (${s.balls} here)` : 'drop one', s.balls > 0],
      ['feet', 'Feet', TEXT.feet[s.feet] || s.feet, s.feet === 'kick'],
    ];
    const cols = 7, bw = (W - PAD * (cols + 1)) / cols, top = 384, bh = (H - top - PAD * 2) / 2;
    const buttons = defs.map(([id, label, value, active], k) => ({ id, label, value, active, x: PAD + (k % cols) * (bw + PAD), y: top + Math.floor(k / cols) * (bh + PAD), w: bw, h: bh }));
    return { w: W, h: H, title: { x: 0, y: 0, w: W, h: TITLE_H }, scope: { x: PAD, y: TITLE_H + 8, w: 528, h: 296 }, status: { x: 560, y: TITLE_H + 8, w: W - 560 - PAD, h: 296 }, buttons, note: (info && info.note) || '' };
  }

  function hit(lay, u, v) {
    if (!(u >= 0 && u <= 1 && v >= 0 && v <= 1)) return null;
    const x = u * lay.w, y = v * lay.h;
    for (const b of lay.buttons) if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b.id;
    return y <= lay.title.h ? 'title' : null;
  }

  function describe(id, game, own) {
    if (id === 'reset') return 'Loco placed in front of you';
    const b = layout(game, own, {}).buttons.find((q) => q.id === id);
    return b ? `${b.label}: ${b.value}` : '';
  }

  const COL = { bg: 'rgba(18,20,26,0.93)', box: '#1e222c', line: '#39404f', text: '#ece9e2', dim: '#9aa3b2', speed: '#4ea1ff', current: '#ff9f43', setp: '#7bd88f', nn: '#ff6b81', on: '#2f6fc8', hot: '#f2c14e', ink: '#14161c' };
  function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  // text in a button: at its size if it fits, smaller if not (down to 13 px), never squeezed out of shape before that
  function fit(g, text, weight, size, maxW) { for (let s = size; ; s--) { g.font = `${weight}${s}px system-ui, sans-serif`; if (s <= 13 || g.measureText(text).width <= maxW) return; } }
  function button(g, b, look) {
    const pressed = look.pressed === b.id, hover = look.hover === b.id;
    g.fillStyle = pressed ? COL.hot : b.active ? COL.on : COL.box; rr(g, b.x, b.y, b.w, b.h, 12); g.fill();
    g.strokeStyle = hover ? COL.hot : COL.line; g.lineWidth = hover ? 5 : 2; rr(g, b.x, b.y, b.w, b.h, 12); g.stroke();
    g.textAlign = 'center';
    g.fillStyle = pressed ? COL.ink : b.active ? COL.text : COL.dim; fit(g, b.label, '', 17, b.w - 12); g.fillText(b.label, b.x + b.w / 2, b.y + b.h * 0.30, b.w - 12);
    g.fillStyle = pressed ? COL.ink : COL.text; fit(g, b.value, '600 ', 20, b.w - 12); g.fillText(b.value, b.x + b.w / 2, b.y + b.h * 0.64, b.w - 12);   // the value is what changes: the large line
  }

  function draw(g, lay, look = {}) {
    g.clearRect(0, 0, lay.w, lay.h);
    g.fillStyle = COL.bg; rr(g, 0, 0, lay.w, lay.h, 22); g.fill();
    g.textBaseline = 'middle';
    // title bar: where a pinch carries the panel
    g.fillStyle = COL.text; g.font = '600 26px system-ui, sans-serif'; g.textAlign = 'left'; g.fillText('Nudgy', PAD + 4, TITLE_H / 2);
    g.fillStyle = COL.dim; g.font = '17px system-ui, sans-serif'; g.fillText(look.note || lay.note || 'pinch here to carry the panel', PAD + 96, TITLE_H / 2 + 1, lay.w - PAD * 2 - 110);
    // scope: the last 6 s
    const S = lay.scope, mid = S.y + S.h / 2, amp = S.h / 2 - 22, yOf = (v) => mid - Math.max(-1.25, Math.min(1.25, v)) * amp / 1.25;
    g.fillStyle = COL.box; rr(g, S.x, S.y, S.w, S.h, 10); g.fill();
    g.strokeStyle = COL.line; g.lineWidth = 1;
    for (const v of [-1, -0.5, 0, 0.5, 1]) { g.setLineDash(v === 0 ? [] : [4, 6]); g.beginPath(); g.moveTo(S.x + 8, yOf(v)); g.lineTo(S.x + S.w - 8, yOf(v)); g.stroke(); }
    g.setLineDash([]);
    const hist = (look.scope && look.scope.pts) || [], n = Math.max(2, (look.scope && look.scope.n) || 600);     // (n: samples in 6 s; the PC view gets every 5th)
    const trace = (key, col, width) => {
      g.strokeStyle = col; g.lineWidth = width; g.beginPath();
      for (let k = 0; k < hist.length; k++) { const x = S.x + 8 + (S.w - 16) * (n - hist.length + k) / (n - 1), y = yOf(hist[k][key]); if (k) g.lineTo(x, y); else g.moveTo(x, y); }
      g.stroke();
    };
    if (look.traces !== false) { trace('x2', COL.setp, 2); trace('x1', COL.current, 2); trace('x0', COL.speed, 2.5); trace('y', COL.nn, 2.5); }     // (traces: false: the page draws them itself, every frame)
    g.font = '16px system-ui, sans-serif'; g.textAlign = 'left';
    let lx = S.x + 14;
    for (const [name, col] of [['speed', COL.speed], ['current', COL.current], ['set-point', COL.setp], ['network', COL.nn]]) {
      g.fillStyle = col; g.fillRect(lx, S.y + 13, 18, 4); g.fillStyle = COL.dim; g.fillText(name, lx + 24, S.y + 16); lx += 44 + g.measureText(name).width;
    }
    // status
    const T = lay.status, st = look.status || { text: 'waiting', color: COL.dim, lines: [], log: [] };
    g.fillStyle = COL.box; rr(g, T.x, T.y, T.w, T.h, 10); g.fill();
    g.textAlign = 'left'; g.font = '600 22px system-ui, sans-serif'; g.fillStyle = st.color || COL.dim; g.fillText(st.text || '', T.x + 14, T.y + 24);
    g.font = '18px system-ui, sans-serif'; g.fillStyle = COL.text;
    const lines = st.lines || [];
    lines.forEach((t, k) => g.fillText(t, T.x + 14, T.y + 58 + k * 27, T.w - 28));
    g.font = '15px ui-monospace, Consolas, monospace'; g.fillStyle = COL.dim;
    (st.log || []).slice(0, 4).forEach((t, k) => g.fillText(t, T.x + 14, T.y + 58 + lines.length * 27 + 10 + k * 21, T.w - 28));
    for (const b of lay.buttons) button(g, b, look);
    // the banner: one line across the scope saying what just changed, fading out
    const toast = look.toast;
    if (toast && toast.text && toast.age < 1.8) {
      const a = toast.age < 1.3 ? 1 : 1 - (toast.age - 1.3) / 0.5, bw = lay.w - 160, bh = 104, bx = 80, by = S.y + S.h / 2 - bh / 2;
      g.globalAlpha = Math.max(0, a);
      g.fillStyle = COL.hot; rr(g, bx, by, bw, bh, 20); g.fill();
      g.fillStyle = COL.ink; g.textAlign = 'center'; g.font = '700 46px system-ui, sans-serif'; g.fillText(toast.text, bx + bw / 2, by + bh / 2 + 2, bw - 48);
      g.globalAlpha = 1;
    }
  }

  Object.assign(B, { W, H, TITLE_H, TEXT, COL, layout, hit, describe, draw });
})(typeof module !== 'undefined' ? module.exports : ((globalThis.NUDGY_APP = globalThis.NUDGY_APP || {}).board = {}));
