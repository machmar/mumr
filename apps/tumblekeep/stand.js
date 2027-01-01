// The displays, as things of the giants' world (STYLE.md; THREE is handed in): the general one is a slab of slate that a giant's arm holds up out of the floor, each side's leans on basalt
// columns at its end of the table. Light stones on a slab are its buttons: one goes in under a fingertip, one that cannot be pressed now lies flat and is overgrown. What they say, where the
// stones lie and where it all stands: logic.js (board, sideBoard, mainPose, sidePose), from the shared state, so every page draws the same (Rule 1); the engine only presses the stones (app.js).
// Beside the stand between the tunnels a small slate says what the thing on it does (logic.js words, wordsPose).
//   const st = createStands(THREE);  st.group;  st.still (the general one's slab, arm and columns: it does not go along while the table is carried)
//    st.kit(kit)  (model.js, once it is loaded: the columns)
//   st.update({ state, course, note, touches: { main: app.boardTouches('main') }, build: [0..1, 0..1], now })
//   RAISE: how high a stone stands out of its slab: app.js lets a fingertip press there
// Draw calls: the arm, the columns (two), and one for all five slabs with their stones (a words' slate: 246 triangles).
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const A = window.APP, T = window.TUMBLE;
export const RAISE = 0.0145;
const FLAT = 0.003, IN = 0.002, DEEP = 0.034;                          // how high a stone lies that cannot be pressed, and one that is pressed in; how thick a slab is
const HEAD = 'Cinzel, Georgia, "Noto Serif", serif', BODY = '"Segoe UI", Roboto, system-ui, sans-serif', PALE = '#e9e4d8', DIM = '#b1aea5', GOLD = '#ffd84a', INK = '#1d1b17', INK2 = '#3b372f', DEAD = '#17181a';
const CINZEL = 'https://cdn.jsdelivr.net/npm/@fontsource/cinzel@5.0.8/files/cinzel-latin-800-normal.woff2';      // (from where three.js comes; without it: the next serif)
const css = (c) => `#${c.toString(16).padStart(6, '0')}`, GLOW = A.SIDES.map((s) => css(s.glow)), COLOUR = A.SIDES.map((s) => css(s.colour));
const mix = (a, b, t) => a + (b - a) * t, chance = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
const soft = (t) => t * t * (3 - 2 * t), noise = (x, y, z) => { const X = Math.floor(x), Y = Math.floor(y), u = soft(x - X), v = soft(y - Y), c = (i, j) => chance(X + i, Y + j, z); return mix(mix(c(0, 0), c(1, 0), u), mix(c(0, 1), c(1, 1), u), v); };

// ---- painting. A display's picture: its slab's front, under it as big a sheet of the light stone for its buttons (each at its own place), under that a strip of bare slate for the slab's back
const PLAIN = 120, FINE = 0.85, bases = new Map();                                        // FINE: pixels of the picture for one of the layout
function sheet(f, stones) {      // (its bare stone is worked out at half the size, and once for both sides: it is what takes time)
  const H = f.py * (stones ? 2 : 1) + PLAIN, c = document.createElement('canvas'); c.width = Math.round(f.px * FINE); c.height = Math.round(H * FINE);
  const base = bases.get(f) || document.createElement('canvas'); if (!bases.has(f)) { bases.set(f, base); stoneOn(base, c.width >> 1, c.height >> 1, FINE / 2, f, stones); }
  const ctx = c.getContext('2d'); return { c, H, start: () => { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(base, 0, 0, c.width, c.height); ctx.setTransform(FINE, 0, 0, FINE, 0, 0); return ctx; } };
}
function stoneOn(c, w, h, fine, f, stones) {
  c.width = w; c.height = h; const g = c.getContext('2d'), im = g.createImageData(w, h);
  const tones = [[[52, 55, 59], [36, 38, 41]], [[188, 182, 169], [158, 151, 139]]];
  for (let j = 0; j < c.height; j++) for (let i = 0; i < c.width; i++) {
    const x = i / fine, y = j / fine, light = stones && y >= f.py && y < 2 * f.py, [a, b] = tones[light ? 1 : 0], n = Math.min(1, Math.max(0, 1.02 * noise(x / 130, y / (light ? 90 : 34), 3) + 0.6 * noise(x / 40, y / (light ? 36 : 13), 7) - 0.3)), k = 0.96 + 0.08 * chance(i, j, 5), o = 4 * (j * c.width + i);
    for (let q = 0; q < 3; q++) im.data[o + q] = mix(a[q], b[q], n) * k; im.data[o + 3] = 255;
  }
  g.putImageData(im, 0, 0);
}
// words cut into the stone (a dark edge above, a light one below), smaller where they would not fit into w
function cut(g, s, x, y, px, { font = HEAD, weight = 800, fill = PALE, align = 'center', w = 1e9, deep = true } = {}) {
  const set = () => { g.font = `${weight} ${px}px ${font}`; }; set(); const wide = g.measureText(s).width; if (wide > w) { px *= w / wide; set(); }
  g.textAlign = align; g.textBaseline = 'middle'; if (deep) { g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillText(s, x - 1.5, y - 2.5); g.fillStyle = 'rgba(255,255,255,0.22)'; g.fillText(s, x + 1, y + 2); } g.fillStyle = fill; g.fillText(s, x, y);
}
const say = (g, s, x, y, px, o) => cut(g, s, x, y, px, Object.assign({ font: BODY, weight: 600, fill: DIM, deep: false }, o));
const dot = (g, x, y, r, c) => { g.fillStyle = 'rgba(0,0,0,0.6)'; g.beginPath(); g.arc(x, y - 1.5, r + 3, 0, 7); g.fill(); g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
// a gate's seven lights, as its lintel has them (draw.js): the last one still lit is dimmer
const lights = (g, side, left, at, r) => { for (let i = 0; i < 7; i++) { const f = Math.max(0, Math.min(1, (left / 100) * 7 - i)), [x, y] = at(i); dot(g, x, y, r, DEAD); if (f > 0.02) { g.globalAlpha = 0.35 + 0.65 * f; g.fillStyle = GLOW[side]; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.globalAlpha = 1; } } };
function drawPlan(g, id, x, y, w, h) {
  const { roads } = A.plan(id), all = roads.flatMap((r) => r.P), k = Math.min(w / 2 / Math.max(...all.map((p) => Math.abs(p[0]))), h / 2 / Math.max(...all.map((p) => Math.abs(p[1])))), at = (p) => [x + p[0] * k, y - p[1] * k];
  g.lineJoin = g.lineCap = 'round'; const line = (r) => { g.beginPath(); r.P.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...at(p))); g.stroke(); };
  for (const r of roads) { g.strokeStyle = '#15171a'; g.lineWidth = 24; line(r); g.strokeStyle = GLOW[r.side]; g.lineWidth = 9; line(r); }
  for (const r of roads) dot(g, ...at(r.P[0]), 12, PALE);
}
// what a stone with no words does, cut into it: an arrow, a turn, more, less
function drawIcon(g, what, x, y, r, ink) {
  const line = (...P) => { g.beginPath(); P.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...p)); g.stroke(); };
  g.save(); g.translate(x, y); g.strokeStyle = ink; g.lineWidth = r * 0.34; g.lineCap = g.lineJoin = 'round';
  if (what === 'minus' || what === 'plus') { line([-r, 0], [r, 0]); if (what === 'plus') line([0, -r], [0, r]); }
  else if (what === 'cw' || what === 'ccw') { if (what === 'ccw') g.scale(-1, 1); g.beginPath(); g.arc(0, 0, r, -2.6, 1.2); g.stroke(); const a = 1.2, [u, v] = [r * Math.cos(a), r * Math.sin(a)]; line([u + 0.62 * r, v + 0.1 * r], [u, v], [u + 0.12 * r, v - 0.66 * r]); }
  else { g.rotate({ right: 0, down: 1.5708, left: 3.14159, up: -1.5708 }[what]); line([-r, 0], [r, 0]); line([0.3 * r, -0.7 * r], [r, 0], [0.3 * r, 0.7 * r]); }
  g.restore();
}
// the Tables page: the table as a plan in the middle of the stones that move it, in its own shape and with the map's roads, and its numbers between the stones that change them
function drawTable(g, s) {
  const x = 326, y = 470, t = s.table, k = t ? Math.min(270 / t.l, 190 / t.w) : 0;
  if (t) { g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(x - (t.l * k) / 2, y - (t.w * k) / 2, t.l * k, t.w * k); drawPlan(g, s.map.id, x, y, t.l * k - 36, t.w * k - 36); g.strokeStyle = PALE; g.lineWidth = 5; g.strokeRect(x - (t.l * k) / 2, y - (t.w * k) / 2, t.l * k, t.w * k); }
  cut(g, t ? t.what : 'No table yet', x, t ? 592 : y, 32, { w: 300 });
  for (const r of s.rows) { say(g, r.label, 890, r.y - 34, 30); cut(g, r.value, 890, r.y + 16, 56, { w: 220 }); }
}
function drawGate(g, q, x, y) {
  const c = GLOW[q.side]; cut(g, q.label, x, y, 46); y += 42;
  g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(x - 164, y + 8, 328, 262); g.fillStyle = '#5d5a55'; g.fillRect(x - 148, y + 64, 145, 198); g.fillRect(x + 3, y + 64, 145, 198); g.fillStyle = '#75726b'; g.fillRect(x - 178, y, 356, 64);
  lights(g, q.side, q.left, (i) => [x - 132 + i * 44, y + 32], 13);
  if (q.left > 0) { g.fillStyle = '#111'; g.beginPath(); g.arc(x, y + 162, 62, 0, 7); g.fill(); g.strokeStyle = c; g.lineWidth = 15; g.beginPath(); g.arc(x, y + 162, 40, 0, 7); g.stroke(); g.fillStyle = c; g.beginPath(); g.ellipse(x, y + 162, 8, 27, 0, 0, 7); g.fill(); }
  else { g.fillStyle = '#0d0e0f'; g.fillRect(x - 100, y + 64, 200, 198); }                                                            // (it has fallen: open)
  g.strokeStyle = '#141210'; g.lineWidth = 5; g.lineJoin = 'miter';
  [[[40, 76], [66, 116], [58, 148], [96, 196], [88, 256]], [[-60, 70], [-92, 118], [-78, 168], [-120, 214]], [[-20, 250], [-46, 212], [-34, 190]], [[132, 72], [104, 120], [126, 160]]].slice(0, Math.floor((100 - q.left) / 22)).forEach((P) => { g.beginPath(); P.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](x + p[0], y + p[1])); g.stroke(); });
  cut(g, String(q.left), x, y + 312, 64); say(g, `${q.hits} ${q.hits === 1 ? 'hit' : 'hits'}`, x, y + 362, 28);
}
function paintMain(g, f, lay) {
  const s = lay.face, W = f.px;
  g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 4; g.strokeRect(34, f.bare + 22, W - 68, f.py - f.bare - 52); g.strokeStyle = 'rgba(255,255,255,0.10)'; g.lineWidth = 2; g.strokeRect(37, f.bare + 26, W - 74, f.py - f.bare - 58);
  cut(g, s.title.toUpperCase(), W / 2, 200, 54, { w: W - 160 }); if (s.note) say(g, s.note, W / 2, 246, s.kind === 'setup' || s.kind === 'match' ? 30 : 26, { w: W - 130 });      // (below the fingertips, also for somebody who looks from above)
  if (s.kind === 'setup') { drawPlan(g, s.map.id, 335, 430, 430, 230); cut(g, s.map.label, 335, 612, 50, { w: 490 }); }
  if (s.kind === 'tables') { drawTable(g, s); say(g, s.map.needs, 890, 722, 26, { w: 500 }); }
  if (s.kind === 'match') s.gates.forEach((q, i) => drawGate(g, q, i ? 880 : 320, 296));
  for (const b of lay.buttons) {                                       // the stones' faces, a sheet lower than where they lie
    const y = b.y + f.py, x = b.x + b.w / 2, ink = b.off ? 'rgba(40,38,32,0.75)' : INK, w = b.w - 56;
    if (b.off) for (let i = 0; i < 900; i++) { const u = chance(i, 1, b.x) * b.w, v = chance(i, 2, b.y) * b.h; if (Math.min(u, b.w - u, v, b.h - v) > Math.min(30, 0.13 * b.h) * chance(i, 3, 3) + 4) continue; g.fillStyle = chance(i, 4, 4) > 0.5 ? '#3c5d24' : '#537e34'; g.beginPath(); g.arc(b.x + u, y + v, 4 + 7 * chance(i, 5, 5), 0, 7); g.fill(); }
    if (b.icon) { drawIcon(g, b.icon, x, y + b.h / 2, 26, ink); continue; }
    const big = b.big ? 78 : Math.min(42, b.h * 0.38); cut(g, b.label, x, y + b.h * (b.value ? (b.big ? 0.42 : 0.36) : 0.53), big, { fill: ink, w }); if (b.value) say(g, b.value, x, y + b.h * (b.big ? 0.79 : 0.72), b.big ? 32 : 29, { fill: b.off ? ink : INK2, w, weight: b.active ? 800 : 600 });
    if (b.active) { g.strokeStyle = INK; g.lineWidth = 5; g.strokeRect(b.x + 15, y + 13, b.w - 30, b.h - 26); }                      // (it is not as it normally is: a line carved round it)
  }
}
function paintSide(g, f, lay, made) {
  const s = lay.face, W = f.px, c = GLOW[s.side];
  cut(g, s.title.toUpperCase(), W / 2, 74, 58, { w: W - 130 }); for (const [w, q] of [[14, 'rgba(0,0,0,0.6)'], [7, c]]) { g.strokeStyle = q; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(110, 124); g.lineTo(W - 110, 124); g.stroke(); }
  for (const [x, y] of [[132, 232], [120, 216], [138, 200]]) for (const [dy, rx, ry, q] of [[7, 52, 30, '#5a4410'], [0, 52, 30, '#d9ac22'], [-2, 40, 21, GOLD]]) { g.fillStyle = q; g.beginPath(); g.ellipse(x, y + dy, rx, ry, 0, 0, 7); g.fill(); }
  cut(g, String(s.gold), 232, 214, 128, { fill: GOLD, align: 'left', w: 350 });
  say(g, 'Your gate', 70, 332, 34, { align: 'left' }); cut(g, String(s.gate), W - 70, 332, 44, { align: 'right' }); lights(g, s.side, s.gate, (i) => [92 + i * 76, 392], 23);
  const x = 160, y = 556, N = s.lit.length, step = 6.28319 / N; g.fillStyle = '#6f6d67'; g.beginPath(); g.arc(x, y, 72, 0, 7); g.fill(); g.fillStyle = '#9b9992'; g.beginPath(); g.arc(x - 5, y - 6, 62, 0, 7); g.fill();
  g.lineCap = 'butt'; g.lineWidth = 17; g.strokeStyle = DEAD; g.beginPath(); g.arc(x, y, 88, 0, 7); g.stroke(); g.strokeStyle = c; for (let i = 0; i < N; i++) if (s.making ? i < Math.floor(10 * made) * (N / 10) : s.lit[i]) { g.beginPath(); g.arc(x, y, 88, -1.5708 + i * step, -1.5708 + (i + 1) * step + 0.01); g.stroke(); }
  say(g, 'Your boulder', 290, 514, 34, { align: 'left' }); cut(g, s.boulder, 290, 574, 48, { align: 'left', w: 300 });
  g.strokeStyle = 'rgba(255,255,255,0.14)'; g.lineWidth = 3; g.beginPath(); g.moveTo(60, 682); g.lineTo(W - 60, 682); g.stroke();
  // the prices: what each thing looks like, what it costs, what it is
  const price = (x, y, w, name, cost, draw) => { g.save(); g.translate(x, y); draw(); g.restore(); cut(g, String(cost), x + w + 10, y, 42, { fill: GOLD, align: 'left' }); say(g, name, x + w + (String(cost).length > 2 ? 92 : 68), y + 2, 25, { align: 'left' }); }, up = 726, down = 796;
  price(46, up, 30, 'fixed', s.prices.fixed, () => { g.fillStyle = COLOUR[s.side]; g.fillRect(0, -26, 30, 52); g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(22, -26, 8, 52); });
  price(212, up, 40, 'loose', s.prices.loose, () => { g.fillStyle = '#e1d7bf'; g.fillRect(0, -20, 40, 40); g.fillStyle = 'rgba(0,0,0,0.2)'; g.fillRect(30, -20, 10, 40); });
  if (s.trap) price(46, down, 52, 'moss bed', s.prices.moss, () => { g.fillStyle = '#537e34'; for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(6 + 5 * i, 6 - 4 * (i % 3), 10, 0, 7); g.fill(); } g.fillStyle = '#3c5d24'; g.fillRect(0, 8, 52, 12); });
  if (s.trap) price(330, down, 60, 'trunk', s.prices.trunk, () => { g.fillStyle = '#9b9992'; g.fillRect(0, -26, 60, 10); g.fillRect(2, -16, 9, 42); g.fillRect(49, -16, 9, 42); g.strokeStyle = '#8a6a48'; g.lineWidth = 3; g.beginPath(); g.moveTo(30, -16); g.lineTo(24, 6); g.stroke(); g.fillStyle = '#6d4f35'; g.beginPath(); g.arc(24, 12, 11, 0, 7); g.fill(); g.fillStyle = '#c9a877'; g.beginPath(); g.arc(24, 12, 6, 0, 7); g.fill(); });
  if (s.trap) price(388, up, 52, s.trap, `${s.prices.mouth}+`, () => { g.fillStyle = '#8d8a82'; g.beginPath(); g.arc(26, 0, 26, 0, 7); g.fill(); g.fillStyle = '#15130f'; g.strokeStyle = c; g.lineWidth = 4; g.beginPath(); g.ellipse(26, 0, 19, 10, 0, 0, 7); g.fill(); g.stroke(); });
  say(g, `Players: ${s.players}`, W / 2, 848, 30, { w: W - 120 });
}

// ---- shapes. A piece of stone w x h big round (x, y), z0 thick: a chipped outline, a worn edge, its front at 0 (its points' z are moved later). spot(x, y) -> its place in the picture
function piece(o, x, y, w, h, thick, rough, seed, spot, crest = 0, back = null) {
  const P = [], e = Math.min(0.004, w * 0.08), along = (x0, y0, x1, y1, n) => {
    for (let i = 0; i < n; i++) { const t = i / n, q = chance(seed, P.length, 3), j = rough * (i === 0 ? -0.9 : 0.25 * q - (q > 0.8 ? 0.7 : 0)), dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy), up = crest && y0 > 0 && y1 > 0 && Math.abs(dy) < 1e-6 ? crest * Math.sin(Math.PI * Math.min(1, t * 1.15)) : 0; P.push([x0 + dx * t + (dy / L) * j, y0 + dy * t - (dx / L) * j + up]); }
  };
  along(-w / 2, -h / 2, w / 2, -h / 2, 9); along(w / 2, -h / 2, w / 2, h / 2, 6); along(w / 2, h / 2, -w / 2, h / 2, 9); along(-w / 2, h / 2, -w / 2, -h / 2, 6);
  const inner = P.map(([a, b]) => [a * (1 - (2 * e) / w), b * (1 - (2 * e) / h)]), first = o.p.length / 3, n = P.length;
  const put = ([a, b], z, at = spot) => { o.p.push(x + a, y + b, z); o.t.push(...at(x + a, y + b)); }, tri = (a, b, c) => { for (const [p, z, at] of [a, b, c]) put(p, z, at); };
  for (const [a, b, c] of o.three.ShapeUtils.triangulateShape(inner.map((p) => new o.three.Vector2(...p)), [])) { tri([inner[a], 0], [inner[b], 0], [inner[c], 0]); if (back) tri([P[a], -thick, back], [P[c], -thick, back], [P[b], -thick, back]); }
  for (let i = 0; i < n; i++) { const k = (i + 1) % n; tri([inner[i], 0], [P[i], -e], [P[k], -e]); tri([inner[i], 0], [P[k], -e], [inner[k], 0]); tri([P[i], -e], [P[i], -thick], [P[k], -thick]); tri([P[i], -e], [P[k], -thick], [P[k], -e]); }
  return [first, o.p.length / 3];
}

function paintWords(g, f, { face: s }) {
  cut(g, s.title.toUpperCase(), f.px / 2, 72, 56, { w: f.px - 110 }); g.strokeStyle = GLOW[s.side]; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(120, 118); g.lineTo(f.px - 120, 118); g.stroke();
  const px = 58, lines = ['']; g.font = `600 ${px}px ${BODY}`; for (const w of s.says.split(' ')) { const l = lines[lines.length - 1]; if (l && g.measureText(`${l} ${w}`).width > f.px - 100) lines.push(w); else lines[lines.length - 1] = l ? `${l} ${w}` : w; }
  lines.forEach((l, i) => say(g, l, f.px / 2, 290 + (i - (lines.length - 1) / 2) * 74, px, { fill: PALE, w: f.px - 90 }));
}
export function createStands(THREE) {
  const group = new THREE.Group(), still = new THREE.Group(); let fonts = 0, arm = null, armKey = null, kit = null;
  document.fonts.load && new FontFace('Cinzel', `url(${CINZEL})`, { weight: '800' }).load().then((f) => { document.fonts.add(f); fonts++; }, () => {});
  new GLTFLoader().loadAsync(new URL('models/arm.glb', import.meta.url).href).then(({ scene }) => { scene.updateMatrixWorld(true); scene.traverse((o) => { if (o.isMesh) { arm = new THREE.Mesh(o.geometry.clone().applyMatrix4(o.matrixWorld), o.material); arm.userData.y = arm.geometry.attributes.position.array.slice(); } }); if (arm) still.add(arm); }, (e) => console.error('tumblekeep: the arm did not load, its slab floats', e));

  function display(f, stones, rough, crest, paint, into = group) {
    const S = sheet(f, stones), tex = new THREE.CanvasTexture(S.c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const bone = new THREE.Bone(), own = { bone, tex, p: null, n: null, t: null, fresh: false, moved: false }, k = f.w / f.px, h = f.py * k; bone.rotation.order = 'YXZ'; into.add(bone);
    const spot = (down) => (x, y) => [x / f.w + 0.5, 1 - ((0.5 - y / h) * f.py + down) / S.H], bare = (x, y) => [x / f.w + 0.5, (0.1 + 0.8 * Math.min(1, Math.max(0, y / h + 0.5))) * (PLAIN / S.H)];
    let shape = null, look = null, ranges = [], last = 0, seen = null; const height = new Map();
    return { own, show(pose, lay, extra, touches, now) {
      bone.scale.setScalar(pose ? 1 : 0); if (!pose) return;
      bone.position.set(pose.x, pose.h, -pose.y); bone.rotation.set(-pose.pitch, Math.atan2(Math.cos(pose.yaw), -Math.sin(pose.yaw)), 0);
      const same = seen === lay; seen = lay;                             // (the same as the last time: nothing to compare)
      const s = same ? shape : JSON.stringify(lay.buttons.map((b) => [b.id, b.x, b.y, b.w, b.h]));
      if (s !== shape) {
        shape = s; const o = { p: [], t: [], three: THREE }; piece(o, 0, 0, f.w, h, Math.min(DEEP, f.w * 0.12), rough, 11 + f.px, spot(0), crest, bare);
        ranges = lay.buttons.map((b) => [b.id, ...piece(o, (b.x + b.w / 2) * k - f.w / 2, h / 2 - (b.y + b.h / 2) * k, b.w * k, b.h * k, 0.016, 0.0035, b.x + b.y, spot(f.py))]);
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3)); g.computeVertexNormals(); Object.assign(own, { p: g.attributes.position.array, n: g.attributes.normal.array, t: o.t, fresh: true });
        for (const id of [...height.keys()]) if (!ranges.some((r) => r[0] === id)) height.delete(id);
        for (const r of ranges) r.push(0);                              // (what its points have been moved by)
      }
      const l = same ? look : JSON.stringify([lay, extra, fonts]); if (l !== look) { look = l; paint(S.start(), f, lay, extra); tex.needsUpdate = true; }
      const ease = 1 - Math.exp(-Math.min(0.1, (now - last) / 1000) * 16); last = now;
      for (const r of ranges) {                                         // a stone comes out of the slab, goes in under a fingertip (at once), and sinks when it cannot be pressed
        const b = lay.buttons.find((q) => q.id === r[0]), t = (touches || []).find((q) => q.button === b.id && q.held), was = height.has(b.id) ? height.get(b.id) : 0, goal = b.off ? FLAT : t ? IN : RAISE, z = t && goal < was ? goal : Math.abs(goal - was) < 1e-5 ? goal : was + (goal - was) * ease;
        height.set(b.id, z); if (z === r[3]) continue; for (let i = r[1]; i < r[2]; i++) own.p[3 * i + 2] += z - r[3]; r[3] = z; own.moved = true;
      }
    } };
  }
  // all the slabs in one mesh, each on its own bone, and each with its own picture (its bone's number says which): one that is painted anew does not touch the others'
  let slabs = null;
  function join(all) {
    if (all.some((d) => d.fresh)) {
      const g = new THREE.BufferGeometry(), size = all.map((d) => (d.p ? d.p.length / 3 : 0)), n = size.reduce((a, b) => a + b, 0), P = new Float32Array(3 * n), N = new Float32Array(3 * n), U = new Float32Array(2 * n), I = new Uint16Array(4 * n), Q = new Float32Array(4 * n); let at = 0;
      all.forEach((d, j) => { d.first = at; if (!size[j]) return; P.set(d.p, 3 * at); N.set(d.n, 3 * at); U.set(d.t, 2 * at); for (let i = at; i < at + size[j]; i++) { I[4 * i] = j; Q[4 * i] = 1; } at += size[j]; });
      for (const [name, a, w] of [['position', P, 3], ['normal', N, 3], ['uv', U, 2], ['skinIndex', I, 4], ['skinWeight', Q, 4]]) g.setAttribute(name, new THREE.BufferAttribute(a, w));
      if (slabs) { slabs.geometry.dispose(); slabs.geometry = g; } else {
        const look = new THREE.MeshStandardMaterial({ roughness: 0.9, emissive: 0xffffff, emissiveIntensity: 0.35 }), faces = { value: all.map((d) => d.tex) }; look.defines.USE_UV = '';
        look.onBeforeCompile = (s) => {
          s.uniforms.faces = faces; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vFace;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFace = skinIndex.x;');
          s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D faces[${all.length}];\nvarying float vFace;`)
            .replace('#include <map_fragment>', `vec4 face = ${all.map((_, j) => (j < all.length - 1 ? `vFace < ${j}.5 ? texture2D(faces[${j}], vUv) : ` : `texture2D(faces[${j}], vUv)`)).join('')};\ndiffuseColor *= face;`).replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= face.rgb;');
        };
        slabs = new THREE.SkinnedMesh(g, look); slabs.frustumCulled = false; slabs.bind(new THREE.Skeleton(all.map((d) => d.bone), all.map(() => new THREE.Matrix4())), new THREE.Matrix4()); group.add(slabs);
      }
    } else for (const d of all) if (d.moved) { const a = slabs.geometry.attributes.position; a.array.set(d.p, 3 * d.first); a.needsUpdate = true; }
    for (const d of all) d.fresh = d.moved = false;
  }
  const main = display(A.FACE.main, true, 0.012, 0, paintMain, still), sides = [0, 1].map(() => display(A.FACE.side, false, 0.012, 0.03, paintSide)), slates = [0, 1].map(() => display(A.FACE.words, false, 0.003, 0, paintWords));

  // the arm reaches down to the floor: what of it would be under the floor is pressed flat there (it is as long as the highest table needs)
  function setArm(pose) {
    arm.position.set(pose.x, pose.h, -pose.y); arm.rotation.y = Math.atan2(Math.cos(pose.yaw), -Math.sin(pose.yaw)); const key = pose.h.toFixed(3); if (key === armKey) return; armKey = key;
    const p = arm.geometry.attributes.position, was = arm.userData.y; for (let i = 0; i < p.count; i++) p.setY(i, Math.max(was[3 * i + 1], -pose.h)); p.needsUpdate = true; arm.geometry.computeBoundingSphere();
  }
  // the columns: the map's own (land.js), GROWN times as big: broken ones round the arm's foot, and those that carry each side's slab
  const GROWN = 2.3, R = 0.0155, STEP = Math.sqrt(3) * R;
  function columns(pose, list, n) {                                     // list: [[column, row (behind the slab), its top over the floor]]; -> as pillars() wants them, small
    const a = pose.yaw + Math.PI / 2, at = (x, z) => [(pose.x / GROWN) + Math.cos(a) * x + Math.cos(pose.yaw) * z, (pose.y / GROWN) + Math.sin(a) * x + Math.sin(pose.yaw) * z];
    return list.map(([i, j, top], m) => { const [x, y] = at(i * 1.5 * R, -(j + (Math.abs(i) % 2) * 0.5) * STEP); return { x, y, r: R * 0.985, yaw: a, top: top / GROWN, foot: 0, broken: false, v: (m * 7 + n) % 4 }; });
  }
  const FOOT = [[-3, 0, 0.05], [-2, -1, 0.09], [-1, -1, 0.04], [0, -1, 0.07], [1, -1, 0.05], [3, 0, 0.12], [4, 1, 0.16], [4, 2, 0.08], [3, 3, 0.15], [2, 5, 0.1], [0, 5, 0.17], [-1, 5, 0.12], [-3, 3, 0.09], [-3, 2, 0.13], [5, 2, 0.05]].map(([i, j, t]) => [i, j + 2, t]);      // (round the arm, which comes out of the floor 18 cm behind the slab)
  const CARRY = (b) => [[-1, 0, b], [0, 0, b - 0.02], [1, 0, b], [0, 1, b + 0.17], [-1, 1, b + 0.09], [1, 1, b + 0.05], [-2, 1, 0.5 * b], [2, 1, 0.36 * b], [-2, 0, 0.16], [2, 0, 0.24], [0, 2, 0.66 * b], [-1, -1, 0.07], [1, -1, 0.12], [-3, 1, 0.2], [3, 0, 0.08], [1, 2, 0.42 * b], [-1, 2, 0.54 * b]];
  const stones = new Map();                                             // (group -> { key, mesh })
  function setStone(into, poses, list) {
    const key = JSON.stringify(poses), was = stones.get(into); if (was && was.key === key) return; if (was && was.mesh) { into.remove(was.mesh); was.mesh.geometry.dispose(); }
    const all = poses.flatMap((p, k) => (p ? list(p, k) : [])); let mesh = null;
    if (all.length) { const L = T.pillars(all); L.p = L.p.map((v) => v * GROWN); mesh = kit.stone(L); into.add(mesh); } stones.set(into, { key, mesh });
  }
  const SIDE_H = (A.FACE.side.py / A.FACE.side.px) * A.FACE.side.w, foot = (p) => columns(p, FOOT, 1), carry = (p, k) => columns(p, CARRY(p.h - (SIDE_H / 2) * Math.cos(p.pitch) - 0.006), 2 + k);
  // what they say is worked out ten times a second (their stones move in every picture): it was a quarter of the game's own work on a headset (run 6)
  const EVERY = 100; let laid = null;
  function lay({ state, course, note, build, now }) {
    if (laid && laid.course === course && now >= laid.now && now - laid.now < EVERY) return laid;
    return laid = { course, now, pose: A.mainPose(course, state), at: [A.sidePose(course, 0), A.sidePose(course, 1)], main: A.board(state, { note: note || '' }), sides: [0, 1].map((k) => { const l = A.sideBoard(state, k); return [l, l.face.making ? Math.floor(10 * ((build && build[k]) || 0)) / 10 : 0]; }), slates: [0, 1].map((k) => [A.wordsPose(course, k), A.words(state, k)]) };
  }
  return { group, still, kit: (k) => { kit = k; }, update({ state, course, note, touches, build, now }) {
    const L = lay({ state, course, note, build, now }), { pose, at } = L;
    main.show(pose, L.main, 0, touches && touches.main, now); sides.forEach((s, k) => s.show(at[k], ...L.sides[k], null, now)); slates.forEach((s, k) => s.show(...L.slates[k], 0, null, now)); join([main, ...sides, ...slates].map((d) => d.own));
    if (arm) setArm(pose); if (kit) { setStone(still, [pose], foot); setStone(group, at, carry); }
  } };
}
