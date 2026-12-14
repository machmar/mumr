// The line-up sheets 1 to 3 as a webcam sees them (markers.js findSpots): each sheet's marker found, and its centre, the dot, where it really is.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const M = require('../client/webcam/index.js');
const WC = M.webcam, MK = M.markers;

const W = 1280, H = 720, PAGE = [210, 297], S = MK.SPOT_SHEET;
const POS = [15, 40], CX = POS[0] + S.side / 2, CY = POS[1] + S.side / 2;      // (tools/make_align_sheets.py SPOT_MARKER_POS_MM)

// what the printed sheet n (0..2) is at (x, y) mm: 0 black .. 1 white
function ink(n, x, y) {
  const d = Math.hypot(x - CX, y - CY);
  if (d <= S.dot / 2) return 0;
  if (d <= S.ring / 2) return 1;
  const c = Math.floor((x - POS[0]) / (S.side / 6)), r = Math.floor((y - POS[1]) / (S.side / 6));
  if (c < 0 || r < 0 || c > 5 || r > 5) return 1;
  return MK.cellsOf(MK.SPOT_CODES[n])[r * 6 + c] ? 0 : 1;
}
// a grey floor with sheets on it; each sheet: { n, quad: where its page's corners are in the picture (top left, top right, bottom right, bottom left) }
function render(sheets, seed = 3) {
  let s = seed; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const img = new Uint8Array(W * H), back = sheets.map((sh) => WC.homography(sh.quad, [[0, 0], [PAGE[0], 0], [PAGE[0], PAGE[1]], [0, PAGE[1]]]));
  // (only round the sheets is anything but floor: painting just there keeps the test light enough not to slow the timing tests that run beside it)
  const near = (u, v) => sheets.some((sh) => u >= Math.min(...sh.quad.map((q) => q[0])) - 2 && u <= Math.max(...sh.quad.map((q) => q[0])) + 2 && v >= Math.min(...sh.quad.map((q) => q[1])) - 2 && v <= Math.max(...sh.quad.map((q) => q[1])) + 2);
  for (let v = 0; v < H; v++) for (let u = 0; u < W; u++) {
    if (!near(u, v)) { img[v * W + u] = Math.max(0, Math.min(255, 80 + (rnd() - 0.5) * 8)); continue; }
    let sum = 0;
    for (const [du, dv] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]) {
      let g = 80;
      sheets.forEach((sh, k) => { const [x, y] = WC.applyH(back[k], u + du, v + dv); if (x >= 0 && y >= 0 && x <= PAGE[0] && y <= PAGE[1]) g = 30 + 190 * ink(sh.n, x, y); });
      sum += g;
    }
    img[v * W + u] = Math.max(0, Math.min(255, sum / 4 + (rnd() - 0.5) * 8));
  }
  return img;
}
const truthOf = (sh) => WC.applyH(WC.homography([[0, 0], [PAGE[0], 0], [PAGE[0], PAGE[1]], [0, PAGE[1]]], sh.quad), CX, CY);

test('the three sheets on a floor, seen from above at a slant and at different sizes: each found, its dot within a pixel', () => {
  const sheets = [
    { n: 0, quad: [[120, 420], [330, 400], [370, 650], [110, 690]] },          // near, big, slanted
    { n: 1, quad: [[620, 260], [740, 255], [755, 380], [610, 390]] },          // further, smaller
    { n: 2, quad: [[1000, 120], [1080, 125], [1078, 205], [995, 200]] },       // far, small (its marker about 65 px)
  ];
  const found = MK.findSpots(render(sheets), W, H);
  assert.deepStrictEqual(found.map((f) => f.i), [0, 1, 2]);
  for (const f of found) {
    const t = truthOf(sheets[f.i]), e = Math.hypot(f.uv[0] - t[0], f.uv[1] - t[1]);
    assert.ok(e < 1, `sheet ${f.i + 1}: the dot ${e.toFixed(2)} px off`);
  }
});

test('a sheet turned upside down or sideways is the same sheet; the field-of-view sheet\'s finder does not take it', () => {
  const q = [[400, 200], [800, 210], [790, 600], [410, 590]];
  for (let k = 0; k < 4; k++) {
    const quad = q.slice(k).concat(q.slice(0, k)), img = render([{ n: 1, quad }]), f = MK.findSpots(img, W, H);
    assert.deepStrictEqual(f.map((x) => x.i), [1], `turned ${k * 90} degrees`);
    const t = truthOf({ quad }); assert.ok(Math.hypot(f[0].uv[0] - t[0], f[0].uv[1] - t[1]) < 1);
    if (k === 0) assert.deepStrictEqual(MK.detect(img, W, H), [], 'not a field-of-view marker');
  }
});

test('the codes: 6 bits apart from each other in any turn, the 4 middle cells black, none like the other dictionaries', () => {
  const POP = (x) => { let n = 0; while (x) { n += x & 1; x >>>= 1; } return n; };
  const turn = (code) => { let out = 0; for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) if ((code >> (r * 4 + c)) & 1) out |= 1 << (c * 4 + (3 - r)); return out; };
  const turns = (c) => { const t = [c]; for (let i = 0; i < 3; i++) t.push(turn(t[i])); return t; };
  const apart = (a, b) => Math.min(...turns(b).map((t) => POP(a ^ t)));
  const C = MK.SPOT_CODES, MID = (1 << 5) | (1 << 6) | (1 << 9) | (1 << 10);
  for (let i = 0; i < C.length; i++) {
    assert.strictEqual(C[i] & MID, MID, `sheet ${i + 1}: the middle is black, round the white circle`);
    for (const t of turns(C[i]).slice(1)) assert.ok(POP(C[i] ^ t) >= 4, `sheet ${i + 1} against its own turn`);
    for (const o of [...MK.FOV_CODES, ...M.screencodes.CODES]) assert.ok(apart(C[i], o) >= 4, `sheet ${i + 1} against ${o}`);
    for (let j = i + 1; j < C.length; j++) assert.ok(apart(C[i], C[j]) >= 6, `sheets ${i + 1} and ${j + 1}`);
  }
  // the circle stays inside the middle cells' unread corners (readCells samples at 0.3..0.7 of a cell)
  assert.ok(S.ring / 2 < 0.3 * Math.SQRT2 * (S.side / 6));
});

test('the sheets in make_align_sheets.py are the ones the finder assumes', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'tools', 'make_align_sheets.py'), 'utf8');
  assert.deepStrictEqual(JSON.parse(/SPOT_CODES\s*=\s*(\[[^\]]*\])/.exec(src)[1]), MK.SPOT_CODES);
  assert.strictEqual(+/SPOT_MARKER_MM\s*=\s*(\d+)/.exec(src)[1], S.side);
  assert.deepStrictEqual(/SPOT_MARKER_POS_MM\s*=\s*\((\d+),\s*(\d+)\)/.exec(src).slice(1).map(Number), POS);
  const rd = /SPOT_RING_MM, SPOT_DOT_MM\s*=\s*(\d+),\s*(\d+)/.exec(src).slice(1).map(Number);
  assert.deepStrictEqual(rd, [S.ring, S.dot]);
});
