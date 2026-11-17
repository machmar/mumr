// Lookout MR: the small floating things over birds (DESIGN.md section 6). Canvas 2D drawings plus one THREE helper.
// Copy to apps/lookout/look/tags.js.
//
//   drawMassTag(g, { mass, name, state })   PRODUCT voice: what the perch scale measured. 512 x 192 canvas.
//                                           state 'weighing' (dots), 'still' (the number), 'wet' (the number, struck grey)
//   drawTruthTag(g, { name, mass, sex })    WORLD voice: the truth over any bird (Show > Truth). 512 x 128 canvas.
//   drawCallWord(g, type, label)            the word under a call ring ('song', 'chirrup', 'alarm' ...). 256 x 64 canvas.
//   tagScale(dist)                          the scale of a tag at a distance, so it keeps its angular size (SIZE.tag)
//   makeRingPool(THREE, parent, n)          n call rings, reused (no allocation per call): pool.fire(pos, type, t); pool.update(t, camPos)
import { VOICE, FONT, CALL, SIZE, ease } from './look.js';

const P = VOICE.product, Wd = VOICE.world;
const rr = (g, x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };

export function drawMassTag(g, { mass, name, state = 'still' }) {
  const w = g.canvas.width, h = g.canvas.height, k = w / 512;
  g.clearRect(0, 0, w, h); g.save(); g.scale(k, k);
  // an enamel pill with a soft shadow and a tail pointing down at the bird
  g.shadowColor = 'rgba(0,0,0,0.28)'; g.shadowBlur = 18; g.shadowOffsetY = 6;
  rr(g, 16, 14, 480, 132, 40); g.fillStyle = P.card; g.fill();
  g.shadowColor = 'transparent';
  g.beginPath(); g.moveTo(236, 144); g.lineTo(256, 176); g.lineTo(276, 144); g.closePath(); g.fill();
  rr(g, 16, 14, 18, 132, 9); g.fillStyle = P.green; g.fill();                    // the app's green edge: "the product says"
  g.fillStyle = P.ink; g.textBaseline = 'alphabetic'; g.textAlign = 'left';
  if (state === 'weighing') {
    g.font = `600 30px ${FONT.ui}`; g.fillStyle = P.mute; g.fillText('weighing', 60, 92);
    const ph = (performance.now() / 300) % 3;
    for (let i = 0; i < 3; i++) { g.fillStyle = i <= ph ? P.green : P.line; g.beginPath(); g.arc(230 + i * 22, 82, 7, 0, 7); g.fill(); }
  } else {
    g.font = `700 70px ${FONT.display}`; g.fillStyle = state === 'wet' ? P.faint : P.ink;
    const m = `${mass.toFixed(1)} g`; g.fillText(m, 58, 102);
    const mw = g.measureText(m).width;
    if (state === 'wet') { g.fillRect(56, 80, mw + 4, 4); }
    g.font = `500 30px ${FONT.ui}`; g.fillStyle = P.mute;
    let n = name; while (n.length > 1 && g.measureText(n).width > 470 - 80 - mw) n = n.slice(0, -2) + '…';
    g.fillText(n, 58 + mw + 18, 100);
  }
  g.restore();
}

// The perch readout rail: ONE fixed strip just under the four perch segments, a cell under each segment (56 mm pitch).
// Four separate tags over birds 56 mm apart collide; a rail never does, never jumps, and reads like the product's own scale display.
// cells: left to right as seen from the front, each null (free) or { mass, name, state } as drawMassTag. 1024 x 160 canvas.
export function drawPerchRail(g, cells) {
  const w = g.canvas.width, h = g.canvas.height, k = w / 1024;
  g.clearRect(0, 0, w, h); g.save(); g.scale(k, k);
  g.shadowColor = 'rgba(0,0,0,0.3)'; g.shadowBlur = 14; g.shadowOffsetY = 4;
  rr(g, 6, 10, 1012, 140, 26); g.fillStyle = P.card; g.fill(); g.shadowColor = 'transparent';
  cells.forEach((c, i) => {
    const x = 6 + i * 253;
    if (i) { g.fillStyle = P.line; g.fillRect(x, 30, 2, 100); }
    g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    // a small notch at the top points up at the perch segment
    g.fillStyle = c ? P.green : P.line; rr(g, x + 106, 16, 42, 7, 3.5); g.fill();
    if (!c) { g.font = `500 30px ${FONT.ui}`; g.fillStyle = P.faint; g.fillText(`perch ${i + 1} · free`, x + 127, 96); return; }
    if (c.state === 'weighing') { g.font = `600 34px ${FONT.ui}`; g.fillStyle = P.mute; g.fillText('weighing…', x + 127, 92); return; }
    g.font = `800 62px ${FONT.display}`; g.fillStyle = c.state === 'wet' ? P.faint : P.ink; g.fillText(`${c.mass.toFixed(1)} g`, x + 127, 92);
    g.font = `500 26px ${FONT.ui}`; g.fillStyle = P.mute;
    let n = c.name; while (n.length > 1 && g.measureText(n).width > 230) n = n.slice(0, -2) + '…';
    g.fillText(n, x + 127, 128);
  });
  g.restore();
}

export function drawTruthTag(g, { name, mass, sex }) {
  const w = g.canvas.width, h = g.canvas.height, k = w / 512;
  g.clearRect(0, 0, w, h); g.save(); g.scale(k, k);
  rr(g, 8, 20, 496, 88, 16); g.fillStyle = 'rgba(16,24,20,0.72)'; g.fill();
  g.lineWidth = 2; g.strokeStyle = 'rgba(239,232,216,0.35)'; g.stroke();
  g.font = `600 34px ${FONT.mono}`; g.fillStyle = Wd.ink; g.textBaseline = 'middle'; g.textAlign = 'left';
  const s = `${sex === 'm' ? '♂ ' : sex === 'f' ? '♀ ' : ''}${name}`;
  g.fillText(s, 30, 66);
  g.textAlign = 'right'; g.fillStyle = Wd.accent; g.fillText(`${mass.toFixed(1)} g`, 486, 66);
  g.restore();
}

export function drawCallWord(g, type, label) {
  const w = g.canvas.width, h = g.canvas.height;
  g.clearRect(0, 0, w, h);
  g.font = `700 ${Math.round(h * 0.46)}px ${FONT.ui}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = h * 0.12; g.strokeStyle = 'rgba(10,14,12,0.55)'; g.strokeText(label, w / 2, h / 2);
  g.fillStyle = (CALL[type] || CALL.call)[0]; g.fillText(label, w / 2, h / 2);
}

export function tagScale(dist) {
  const T = SIZE.tag;
  if (dist < T.near) return dist / T.near;            // closer than 0.6 m it behaves like a real object
  return Math.min(dist, T.far) / T.near;              // keeps its angular size out to 2.5 m, then shrinks
}

// Call rings: a flat ring that faces the viewer, grows and fades. Normal blending (additive vanishes over a bright real room), drawn last. Pooled.
export function makeRingPool(THREE, parent, n = 12) {
  const R = SIZE.ring, geo = new THREE.RingGeometry(1 - R.width / R.r1, 1, 48);
  const pool = [];
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
    m.visible = false; m.renderOrder = 20; parent.add(m); pool.push({ m, t0: -1e9 });
  }
  let next = 0;
  return {
    fire(pos, type, t) {
      const r = pool[next]; next = (next + 1) % n;
      r.m.position.copy(pos); r.m.material.color.set((CALL[type] || CALL.call)[0]); r.t0 = t; r.m.visible = true;
    },
    update(t, camPos) {
      for (const r of pool) {
        if (!r.m.visible) continue;
        const u = (t - r.t0) / R.life;
        if (u >= 1) { r.m.visible = false; continue; }
        const s = R.r0 + (R.r1 - R.r0) * ease.outCubic(u);
        r.m.scale.setScalar(s); r.m.lookAt(camPos); r.m.material.opacity = 0.9 * (1 - u) ** 1.5;
      }
    },
  };
}
