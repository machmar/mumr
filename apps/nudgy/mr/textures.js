// What the hand-drawn marks look like: small pictures painted by code on a canvas (nothing to download), for the
// page to wrap around marked boxes and lay on marked rugs. Browser only (it needs a canvas); no THREE.
//
//   box(look)  -> { side, top, tile, sideUp, sideStretch }   look: plank | leg | box | sofa | cabinet (marks.js lookFor)
//   rug(type)  -> { map, tile, edge, fringe }                type: rug | fringed | carpet | pile | foam (marks.js RUG_TYPES)
//
// `tile` is the size in metres that one picture covers before it repeats, so nothing is stretched with the mark's
// size. sideUp: the picture's grain runs up the sides. sideStretch: the side picture fits each side once (a door).
(function (N) {
  const S = 256;
  // a small repeatable random number source, so a look is the same every time
  const rnd = (seed) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  function canvas(paint, w = S, h = S) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    paint(c.getContext('2d'), w, h);
    return c;
  }
  // Wood, the grain running across the picture (left to right). It repeats without a seam along the grain.
  function wood(base, dark, light, seed) {
    return canvas((g, w, h) => {
      const r = rnd(seed);
      g.fillStyle = base; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 70; i++) {
        const y = r() * h, amp = 1 + r() * 3, waves = 1 + Math.floor(r() * 3), ph = r() * 6.28;
        g.strokeStyle = r() < 0.6 ? dark : light; g.globalAlpha = 0.10 + r() * 0.25; g.lineWidth = 0.6 + r() * 1.6;
        for (const off of [-h, 0, h]) {              // drawn three times so a line near an edge comes back on the other
          g.beginPath();
          for (let x = 0; x <= w; x += 8) { const yy = y + off + amp * Math.sin(ph + x / w * waves * 6.283); if (x) g.lineTo(x, yy); else g.moveTo(x, yy); }
          g.stroke();
        }
      }
      g.globalAlpha = 1;
    });
  }
  function speckle(g, w, h, r, n, cols, a0, a1, len) {
    for (let i = 0; i < n; i++) {
      const x = r() * w, y = r() * h, a = r() * 6.283, l = len * (0.4 + r());
      g.strokeStyle = cols[Math.floor(r() * cols.length)]; g.globalAlpha = a0 + r() * (a1 - a0); g.lineWidth = 1 + r();
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
    g.globalAlpha = 1;
  }
  const cardboard = (tape) => canvas((g, w, h) => {
    const r = rnd(7);
    g.fillStyle = '#b8915e'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#8f6c40'; g.lineWidth = 1;
    for (let x = 0; x < w; x += 8) { g.globalAlpha = 0.10 + r() * 0.10; g.beginPath(); g.moveTo(x + 0.5, 0); g.lineTo(x + 0.5, h); g.stroke(); }   // the flutes showing through
    g.globalAlpha = 1;
    speckle(g, w, h, r, 500, ['#d2b083', '#8a673c'], 0.10, 0.30, 3);
    if (tape) {                                        // the top: flaps meeting in the middle, taped shut
      g.strokeStyle = '#6f5230'; g.globalAlpha = 0.8; g.lineWidth = 2; g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke();
      g.globalAlpha = 0.72; g.fillStyle = '#e2cf9f'; g.fillRect(0, h / 2 - 22, w, 44);
      g.globalAlpha = 0.35; g.fillStyle = '#ffffff'; g.fillRect(0, h / 2 - 22, w, 6);
      g.globalAlpha = 1;
    }
  });
  const fabric = (base, lo, hi, seed) => canvas((g, w, h) => {
    const r = rnd(seed);
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 4) for (let x = 0; x < w; x += 4) {            // a plain weave: over, under
      g.fillStyle = ((x + y) / 4) % 2 ? lo : hi; g.globalAlpha = 0.18 + r() * 0.20;
      if (((x + y) / 4) % 2) g.fillRect(x, y + 1, 4, 2); else g.fillRect(x + 1, y, 2, 4);
    }
    g.globalAlpha = 1;
  });
  // A cupboard's side: wood with the grain upright, a door frame set in from the edge and a knob. Fitted once per side.
  const door = () => canvas((g, w, h) => {
    g.save(); g.translate(w / 2, h / 2); g.rotate(Math.PI / 2); g.drawImage(wood('#a87a4c', '#6e4a28', '#c79a6a', 21), -h / 2, -w / 2, h, w); g.restore();
    g.strokeStyle = '#5c3d20'; g.lineWidth = 5; g.globalAlpha = 0.85; g.strokeRect(14, 14, w - 28, h - 28);
    g.strokeStyle = '#d7b07e'; g.lineWidth = 2; g.globalAlpha = 0.6; g.strokeRect(20, 20, w - 40, h - 40);
    g.globalAlpha = 1; g.fillStyle = '#3a2a1a'; g.beginPath(); g.arc(w - 40, h / 2, 7, 0, 6.283); g.fill();
  });

  const BOX = {
    plank: () => ({ side: wood('#c49a66', '#8a6238', '#dcb888', 3), tile: 0.30 }),
    leg: () => ({ side: wood('#7c5633', '#4b3018', '#9a7148', 5), tile: 0.25, sideUp: true }),
    box: () => ({ side: cardboard(false), top: cardboard(true), tile: 0.30, topStretch: true }),
    sofa: () => ({ side: fabric('#6f7f95', '#4d5a6e', '#93a3b8', 11), tile: 0.10 }),
    cabinet: () => ({ side: door(), top: wood('#a87a4c', '#6e4a28', '#c79a6a', 21), tile: 0.35, sideStretch: true }),
  };

  // ---- rugs
  const woven = (base, lo, hi, motif, seed) => canvas((g, w, h) => {
    g.drawImage(fabric(base, lo, hi, seed), 0, 0);
    motif(g, w, h);
  });
  const diamonds = (col) => (g, w, h) => {
    g.strokeStyle = col; g.lineWidth = 5; g.globalAlpha = 0.55;
    for (const [cx, cy] of [[w / 2, h / 2], [0, 0], [w, 0], [0, h], [w, h]]) { g.beginPath(); g.moveTo(cx, cy - 70); g.lineTo(cx + 70, cy); g.lineTo(cx, cy + 70); g.lineTo(cx - 70, cy); g.closePath(); g.stroke(); }
    g.globalAlpha = 1;
  };
  const bands = (cols) => (g, w, h) => {
    const n = 8, bh = h / n;
    for (let i = 0; i < n; i++) { g.fillStyle = cols[i % cols.length]; g.globalAlpha = 0.55; g.fillRect(0, i * bh + bh * 0.25, w, bh * 0.5); }
    g.strokeStyle = '#3d2c1e'; g.lineWidth = 2; g.globalAlpha = 0.5;
    for (let i = 0; i < n; i += 2) { g.beginPath(); for (let x = 0; x <= w; x += 16) g.lineTo(x, i * bh + bh / 2 + (x / 16 % 2 ? 5 : -5)); g.stroke(); }
    g.globalAlpha = 1;
  };
  const RUG = {
    rug: () => ({ map: woven('#a4514f', '#6f2f2f', '#c98078', diamonds('#f1d9b5'), 31), tile: 0.30, edge: '#5e2726' }),
    fringed: () => ({ map: woven('#c7ad84', '#8e7550', '#e3d0ad', bands(['#9c3d2e', '#2f5d73', '#c58a2b']), 37), tile: 0.30, edge: '#7c6442', fringe: '#efe6d2' }),
    carpet: () => ({ map: canvas((g, w, h) => { const r = rnd(41); g.fillStyle = '#75899f'; g.fillRect(0, 0, w, h); speckle(g, w, h, r, 2600, ['#5b6d82', '#93a6bb', '#687c92'], 0.25, 0.6, 2.5); }), tile: 0.20, edge: '#4c5b6d' }),
    pile: () => ({ map: canvas((g, w, h) => { const r = rnd(43); g.fillStyle = '#d6cbb8'; g.fillRect(0, 0, w, h); speckle(g, w, h, r, 2200, ['#b9ab93', '#efe7d8', '#a79a84'], 0.3, 0.75, 9); }), tile: 0.22, edge: '#a39680' }),
    foam: () => ({ map: canvas((g, w, h) => {                 // play-mat tiles: four colours, a dark joint between them
      const cols = ['#3fa7a0', '#f0c04a', '#e36b5b', '#5b8fd9'];
      for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { g.fillStyle = cols[(i + 2 * j) % 4]; g.fillRect(i * w / 2, j * h / 2, w / 2, h / 2); }
      const r = rnd(47); speckle(g, w, h, r, 700, ['#ffffff', '#000000'], 0.03, 0.09, 2);
      g.strokeStyle = '#2a2f38'; g.lineWidth = 3; g.globalAlpha = 0.8;
      for (const t of [0, 0.5, 1]) { g.beginPath(); g.moveTo(t * w, 0); g.lineTo(t * w, h); g.stroke(); g.beginPath(); g.moveTo(0, t * h); g.lineTo(w, t * h); g.stroke(); }
      g.globalAlpha = 1;
    }), tile: 0.60, edge: '#2a2f38' }),
  };

  const made = { box: {}, rug: {} };
  N.mr = N.mr || {};
  N.mr.textures = {
    box(look) { const k = BOX[look] ? look : 'box'; return made.box[k] || (made.box[k] = BOX[k]()); },
    rug(type) { const k = RUG[type] ? type : 'rug'; return made.rug[k] || (made.rug[k] = RUG[k]()); },
    LOOKS: Object.keys(BOX), TYPES: Object.keys(RUG),
  };
})(globalThis.NUDGY = globalThis.NUDGY || {});
