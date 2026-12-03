const test = require('node:test');
const assert = require('node:assert');
const N = require('../mr/index.js');
const M = N.mr.marks;
const near = (a, b, msg) => assert.ok(Math.abs(a - b) <= 1e-9, `${msg || ''} ${a} vs ${b}`);

// A box, the way it is drawn: pinch at A, drag to B, let go; aim at `w` for the width; pinch, raise the hand by
// `rise`, let go. The hand is 0.9 m up when it pinches.
function drawBox(mk, A, B, w, rise) {
  const hints = [mk.hint];
  mk.pinch(false, [A[0], A[1], 0.9]);
  mk.pinch(true, [A[0], A[1], 0.9]); hints.push(mk.hint);
  mk.pinch(true, [B[0], B[1], 0.9]);
  mk.pinch(false, [B[0], B[1], 0.9]); hints.push(mk.hint);
  mk.pinch(false, [w[0], w[1], 0.9]);
  const widthPreview = mk.preview;
  mk.pinch(true, [w[0], w[1], 0.9]); hints.push(mk.hint);
  mk.pinch(true, [w[0], w[1], 0.9 + rise]);
  const heightPreview = mk.preview;
  mk.pinch(false, [w[0], w[1], 0.9 + rise]);
  return { hints, widthPreview, heightPreview };
}
// A rug: pinch at the first point, drag through the rest, let go at the last.
function drawRug(mk, pts) {
  mk.pinch(false, [pts[0][0], pts[0][1], 0.9]);
  for (const p of pts) mk.pinch(true, [p[0], p[1], 0.9]);
  const preview = mk.preview;
  mk.pinch(false, [pts[pts.length - 1][0], pts[pts.length - 1][1], 0.9]);
  return preview;
}
const square = (cx, cy, r, n = 40) => Array.from({ length: n }, (_, i) => [cx + r * Math.cos(i / n * 2 * Math.PI), cy + r * Math.sin(i / n * 2 * Math.PI)]);

test('a box: an edge, then the width, then the height by raising the hand; the hint names every step', () => {
  const mk = new M.Marker(); mk.setMode('box');
  const r = drawBox(mk, [0, 0], [0.3, 0], [0.1, 0.2], 0.25);
  assert.deepStrictEqual(r.hints, [M.HINT.box, M.HINT.edge, M.HINT.width, M.HINT.height]);
  assert.strictEqual(r.widthPreview.phase, 'width'); near(r.widthPreview.hy, 0.10);
  assert.strictEqual(r.heightPreview.phase, 'height');
  const b = mk.boxes[0];
  near(b.cx, 0.15); near(b.cy, 0.10); near(b.hx, 0.15); near(b.hy, 0.10); near(b.ang, 0);
  assert.ok(Math.abs(b.hz - 0.28) < 1e-9, `as high as the hand rose, plus the 3 cm it starts at (${b.hz})`);
  assert.strictEqual(b.kind, 'mark');
  assert.strictEqual(mk.preview, null);
  assert.strictEqual(mk.hint, M.HINT.box, 'ready for the next one');
  drawBox(mk, [0, 0], [0.3, 0], [0.1, -0.2], 0);            // the other side of the edge, and no raise: a low sill
  near(mk.boxes[1].cy, -0.10);
  assert.ok(Math.abs(mk.boxes[1].hz - 0.03) < 1e-9);
});

test('a drag too short to be an edge starts nothing', () => {
  const mk = new M.Marker(); mk.setMode('box');
  mk.pinch(true, [0, 0, 0.9]); mk.pinch(true, [0.02, 0, 0.9]); mk.pinch(false, [0.02, 0, 0.9]);
  assert.strictEqual(mk.preview, null);
  assert.strictEqual(mk.hint, M.HINT.box);
  mk.pinch(true, [0.5, 0.5, 0.9]); mk.pinch(false, [0.5, 0.5, 0.9]);
  assert.strictEqual(mk.boxes.length, 0);
});

test('a rug is any outline drawn in one pinch; it closes itself and carries the rug\'s grip', () => {
  const mk = new M.Marker(); mk.setMode('rug');
  // an L-shaped rug: no rectangle could say this
  const L = [[0, 0], [1, 0], [1, 0.4], [0.4, 0.4], [0.4, 1], [0, 1]];
  const path = [];
  for (let i = 0; i < L.length; i++) { const a = L[i], b = L[(i + 1) % L.length]; for (let k = 0; k < 10; k++) path.push([a[0] + (b[0] - a[0]) * k / 10, a[1] + (b[1] - a[1]) * k / 10]); }
  const pv = drawRug(mk, path);
  assert.ok(pv.rug && pv.path.length > 20, 'the outline shows while it is drawn');
  assert.strictEqual(mk.patches.length, 1);
  const rug = mk.patches[0];
  assert.strictEqual(rug.mu, N.FLOORS.rug.mu); assert.strictEqual(rug.crr, N.FLOORS.rug.crr);
  assert.ok(M.contains(rug, 0.2, 0.8) && M.contains(rug, 0.8, 0.2), 'both arms of the L');
  assert.ok(!M.contains(rug, 0.8, 0.8), 'and not the corner it leaves out');
  for (let i = 1; i < rug.pts.length; i++) assert.ok(Math.hypot(rug.pts[i][0] - rug.pts[i - 1][0], rug.pts[i][1] - rug.pts[i - 1][1]) >= 0.03 - 1e-9, 'points no closer than 3 cm');
  assert.strictEqual(mk.boxes.length, 0);
  // a tap, and a scribble under 10 cm, make no rug
  mk.pinch(true, [2, 2, 0.9]); mk.pinch(false, [2, 2, 0.9]);
  drawRug(mk, square(3, 3, 0.03, 12));
  assert.strictEqual(mk.patches.length, 1);
});

test('changing the mode cancels what is being drawn', () => {
  const mk = new M.Marker(); mk.setMode('box');
  mk.pinch(true, [0, 0, 0.9]); mk.pinch(true, [0.3, 0, 0.9]); mk.pinch(false, [0.3, 0, 0.9]); mk.pinch(false, [0.3, 0.2, 0.9]);
  assert.ok(mk.preview);
  mk.setMode('play');
  assert.strictEqual(mk.preview, null); assert.strictEqual(mk.hint, '');
  mk.pinch(true, [0, 0.2, 0.9]); mk.pinch(false, [0, 0.2, 0.9]);
  assert.strictEqual(mk.boxes.length, 0);
});

test('erase removes the shape under the aim and nothing else', () => {
  const mk = new M.Marker(); mk.setMode('box');
  drawBox(mk, [0, 0], [0.3, 0], [0.1, 0.2], 0.1);
  mk.setMode('rug');
  drawRug(mk, square(2, 2, 0.5));
  mk.setMode('erase');
  assert.strictEqual(mk.hint, M.HINT.erase);
  mk.pinch(true, [5, 5, 0.9]); mk.pinch(false, [5, 5, 0.9]);
  assert.deepStrictEqual([mk.boxes.length, mk.patches.length], [1, 1]);
  mk.pinch(true, [0.15, 0.1, 0.9]); mk.pinch(false, [0.15, 0.1, 0.9]);
  assert.deepStrictEqual([mk.boxes.length, mk.patches.length], [0, 1]);
  mk.pinch(true, [2.2, 2.1, 0.9]);
  assert.deepStrictEqual([mk.boxes.length, mk.patches.length], [0, 0]);
});

test('shapes are stored in the anchor frame: a new session with another origin puts them in the same real place', () => {
  const F1 = { x: 1, y: 2, yaw: 0.4 }, F2 = { x: -3, y: 0.5, yaw: -1.0 };
  const a = new M.Marker(); a.setFrame(F1); a.setMode('box');
  drawBox(a, [1, 2], [1 + 0.3 * Math.cos(0.4), 2 + 0.3 * Math.sin(0.4)], [1, 2.5], 0.2);
  a.setMode('rug'); drawRug(a, square(2, 3, 0.4));
  const b = new M.Marker(); b.setFrame(F2);
  let changed = 0; b.onChange = () => changed++;
  assert.ok(b.restore(a.serialize()));
  // in the anchor's own frame both sessions have the same shapes
  const box1 = M.toFrame(a.boxes[0], F1), box2 = M.toFrame(b.boxes[0], F2);
  near(box1.cx, box2.cx); near(box1.cy, box2.cy); near(box1.ang, box2.ang); near(box1.ang, 0); near(b.boxes[0].ang, -1.0);
  const rug1 = M.toFrame(a.patches[0], F1), rug2 = M.toFrame(b.patches[0], F2);
  rug1.pts.forEach((p, i) => { near(p[0], rug2.pts[i][0]); near(p[1], rug2.pts[i][1]); });
  assert.ok(Math.hypot(b.patches[0].pts[0][0] - a.patches[0].pts[0][0], b.patches[0].pts[0][1] - a.patches[0].pts[0][1]) > 1, 'and they moved with the frame');
  assert.strictEqual(changed, 1);
  assert.strictEqual(b.restore('not json'), false);
  assert.strictEqual(b.boxes.length, 1);
});

test('rugs saved as rectangles by the earlier version come back as outlines', () => {
  const mk = new M.Marker();
  assert.ok(mk.restore(JSON.stringify({ boxes: [], patches: [{ cx: 1, cy: 1, hx: 0.5, hy: 0.25, ang: Math.PI / 2, mu: 0.85, crr: 0.1, kind: 'rug' }] })));
  const rug = mk.patches[0];
  assert.strictEqual(rug.pts.length, 4);
  assert.ok(M.contains(rug, 1, 1.4) && !M.contains(rug, 1.4, 1), 'turned a quarter: long along y');
  assert.strictEqual(rug.mu, 0.85);
});

test('a marked box gets a look from its size, once, and keeps it', () => {
  const look = (w, d, h) => M.lookFor({ hx: w / 2, hy: d / 2, hz: h });
  assert.strictEqual(look(0.80, 0.04, 0.03), 'plank', 'a threshold');
  assert.strictEqual(look(0.05, 0.05, 0.70), 'leg', 'a table leg');
  assert.strictEqual(look(0.30, 0.30, 0.25), 'box', 'a carton');
  assert.strictEqual(look(0.45, 0.20, 0.45), 'box');
  assert.strictEqual(look(1.60, 0.80, 0.42), 'sofa');
  assert.strictEqual(look(0.60, 0.40, 1.80), 'cabinet');
  assert.strictEqual(look(0.10, 0.10, 0.20), 'box', 'thin but short: not a leg');
  const mk = new M.Marker(); mk.setMode('box');
  drawBox(mk, [0, 0], [0.3, 0], [0.1, 0.2], 0.25);
  assert.strictEqual(mk.boxes[0].look, 'box');
  assert.strictEqual(JSON.parse(mk.serialize()).boxes[0].look, 'box', 'stored with the box');
  // a box saved before boxes had looks gets one from its size when it is loaded
  const old = new M.Marker();
  assert.ok(old.restore(JSON.stringify({ boxes: [{ cx: 0, cy: 0, hx: 0.4, hy: 0.02, ang: 0, hz: 0.03, k: 3000, c: 12, mu: 0.4, kind: 'mark' }], rugs: [] })));
  assert.strictEqual(old.boxes[0].look, 'plank');
});

test('rug types: the next rug is the selected type, with that type\'s grip; two are the trained floors, one is only a look', () => {
  const T = M.RUG_TYPES;
  assert.deepStrictEqual(Object.keys(T), ['rug', 'fringed', 'carpet', 'pile', 'foam']);
  assert.deepStrictEqual(M.rugPhys('rug'), { mu: N.FLOORS.rug.mu, crr: N.FLOORS.rug.crr });
  assert.deepStrictEqual(M.rugPhys('fringed'), M.rugPhys('rug'), 'the fringe is styling only');
  assert.ok(T.fringed.fringe && !T.rug.fringe);
  assert.deepStrictEqual(M.rugPhys('carpet'), { mu: N.FLOORS.carpet.mu, crr: N.FLOORS.carpet.crr });
  assert.ok(T.pile.est && T.foam.est && !T.rug.est && !T.fringed.est && !T.carpet.est, 'the estimates say so');
  assert.ok(M.rugPhys('pile').crr > M.rugPhys('rug').crr && M.rugPhys('foam').crr < M.rugPhys('carpet').crr);
  const mk = new M.Marker(); mk.setMode('rug');
  drawRug(mk, square(0, 0, 0.4));
  mk.setRugType('carpet'); drawRug(mk, square(2, 0, 0.4));
  mk.setRugType('nonsense'); assert.strictEqual(mk.rugType, 'rug');
  assert.deepStrictEqual(mk.patches.map((p) => p.type), ['rug', 'carpet']);
  assert.strictEqual(mk.patches[1].mu, N.FLOORS.carpet.mu); assert.strictEqual(mk.patches[1].crr, N.FLOORS.carpet.crr);
  // only the type is stored: the numbers are looked up when the marks are loaded
  const saved = JSON.parse(mk.serialize());
  assert.deepStrictEqual(saved.rugs.map((r) => [r.type, r.mu]), [['rug', undefined], ['carpet', undefined]]);
  const b = new M.Marker(); assert.ok(b.restore(mk.serialize()));
  assert.deepStrictEqual(b.patches.map((p) => [p.type, p.mu, p.crr]), [['rug', 0.85, 0.1], ['carpet', N.FLOORS.carpet.mu, N.FLOORS.carpet.crr]]);
});

test('a short, still pinch inside a rug changes its type; a slow one, a moving one, one under the loco, one outside do not', () => {
  const mk = new M.Marker(); mk.setMode('rug');
  drawRug(mk, square(0, 0, 0.5)); drawRug(mk, square(3, 0, 0.5));
  let changed = 0; mk.onChange = () => changed++;
  const tap = (x, y, t0, dur, dx = 0) => { mk.pinch(false, [x, y, 0.9], t0 - 0.1); mk.pinch(true, [x, y, 0.9], t0); mk.pinch(true, [x + dx, y, 0.9], t0 + dur / 2); mk.pinch(false, [x + dx, y, 0.9], t0 + dur); };
  mk.setRugType('foam');
  tap(0.1, 0.1, 10, 0.2);
  assert.deepStrictEqual(mk.patches.map((p) => p.type), ['foam', 'rug'], 'the one that was tapped');
  assert.strictEqual(mk.patches[0].crr, M.rugPhys('foam').crr);
  assert.strictEqual(changed, 1); assert.strictEqual(mk.last, 'retyped to foam');
  assert.strictEqual(mk.patches.length, 2, 'and no new rug');
  mk.setRugType('pile');
  tap(0.1, 0.1, 20, 0.8); assert.strictEqual(mk.patches[0].type, 'foam', 'held too long: not a tap');
  tap(0.1, 0.1, 30, 0.2, 0.08); assert.strictEqual(mk.patches[0].type, 'foam', 'moved 8 cm: not a tap');
  tap(1.5, 0.0, 40, 0.2); assert.deepStrictEqual(mk.patches.map((p) => p.type), ['foam', 'rug'], 'between the rugs: nothing');
  mk.noRetype = (x, y) => Math.hypot(x - 3, y) < 0.2;      // the loco stands in the middle of the second rug
  tap(3.05, 0.0, 50, 0.2); assert.strictEqual(mk.patches[1].type, 'rug', 'aiming at the loco changes nothing');
  tap(3.35, 0.0, 60, 0.2); assert.strictEqual(mk.patches[1].type, 'pile', 'beside it, it does');
  assert.strictEqual(changed, 2);
  tap(3.35, 0.0, 70, 0.2); assert.strictEqual(changed, 2, 'already that type: nothing to do');
  // in the other modes a tap is not a retype
  mk.setMode('box'); mk.setRugType('carpet'); tap(0.1, 0.1, 80, 0.2);
  assert.strictEqual(mk.patches[0].type, 'foam');
});

// ---- two players: finished marks are reported (onOp) and come back through setAll, with ids
test('shared: a finished box is reported once and is not kept until setAll gives it back', () => {
  const mk = new M.Marker(); mk.setMode('box');
  const ops = []; mk.onOp = (op) => { ops.push(op); return true; };
  drawBox(mk, [0, 0], [0.3, 0], [0.1, 0.2], 0.25);
  assert.strictEqual(ops.length, 1); assert.strictEqual(ops[0].k, 'mark+');
  const b = ops[0].box; near(b.cx, 0.15); near(b.cy, 0.10); near(b.hz, 0.28); assert.strictEqual(b.look, 'box');
  assert.strictEqual(mk.boxes.length, 0, 'nothing is kept before it comes back'); assert.strictEqual(mk.preview, null, 'but the drawing is over');
  mk.setAll([Object.assign({ id: '0-a' }, b)], []);
  assert.strictEqual(mk.boxes.length, 1); assert.strictEqual(mk.boxes[0].id, '0-a'); near(mk.boxes[0].cx, 0.15);
});
test('shared: a rug is reported with its outline and type; a tap in it reports mark~ with its id; erasing reports mark-', () => {
  const mk = new M.Marker(); mk.setMode('rug'); mk.setRugType('carpet');
  const ops = []; mk.onOp = (op) => { ops.push(op); return true; };
  drawRug(mk, square(1, 1, 0.4));
  assert.strictEqual(ops.length, 1); assert.strictEqual(ops[0].k, 'mark+'); assert.strictEqual(ops[0].rug.type, 'carpet'); assert.ok(ops[0].rug.pts.length >= 10);
  assert.strictEqual(mk.patches.length, 0);
  mk.setAll([], [Object.assign({ id: '1-a' }, ops[0].rug)]);
  assert.strictEqual(mk.patches.length, 1); assert.strictEqual(mk.patches[0].id, '1-a');
  mk.setRugType('foam'); mk.pinch(false, [1, 1, 0.9], 0); mk.pinch(true, [1, 1, 0.9], 0.1); mk.pinch(false, [1, 1, 0.9], 0.2);
  assert.deepStrictEqual(ops[1], { k: 'mark~', id: '1-a', type: 'foam' }); assert.strictEqual(mk.patches[0].type, 'carpet', 'it is retyped when the change comes back');
  mk.setMode('erase'); mk.pinch(false, [1, 1, 0.9]); mk.pinch(true, [1, 1, 0.9]);
  assert.deepStrictEqual(ops[2], { k: 'mark-', id: '1-a' }); assert.strictEqual(mk.patches.length, 1, 'and gone when the erasing comes back');
  mk.setAll([], []); assert.strictEqual(mk.patches.length, 0);
});
test('shared: setAll in the middle of a drawing keeps the drawing; the shapes are put into the anchor frame as ever', () => {
  const mk = new M.Marker(); mk.setMode('box'); mk.setFrame({ x: 2, y: 1, yaw: 0.5 });
  mk.onOp = () => true;
  mk.pinch(false, [0, 0, 0.9]); mk.pinch(true, [0, 0, 0.9]); mk.pinch(true, [0.3, 0, 0.9]);
  const before = mk.preview; assert.ok(before);
  mk.setAll([{ id: 'x', cx: 3, cy: 3, hx: 0.2, hy: 0.1, ang: 0.3, hz: 0.2, k: 3000, c: 12, mu: 0.4, kind: 'mark' }], []);
  assert.deepStrictEqual(mk.preview, before); assert.strictEqual(mk.hint, M.HINT.edge);
  near(mk.boxes[0].cx, 3); near(mk.boxes[0].ang, 0.3);
  mk.setFrame({ x: 2.5, y: 1, yaw: 0.5 });
  near(mk.boxes[0].cx, 3.5, 'a mark is fixed to the anchor: it goes with it');
});
test('shared: an op that is not taken (onOp says false, or no onOp) is done here, as alone', () => {
  const mk = new M.Marker(); mk.setMode('box'); mk.onOp = () => false;
  drawBox(mk, [0, 0], [0.3, 0], [0.1, 0.2], 0.25);
  assert.strictEqual(mk.boxes.length, 1);
});

test('a box started on a top (a table, another box) stands on it: its bottom there, its height as the hand rose', () => {
  const mk = new M.Marker(); mk.setMode('box');
  const at = (x, y, h) => [x, y, h, 0.74];          // (the 4th number: how high the aimed point is, the top under it)
  mk.pinch(false, at(0, 0, 1.0)); mk.pinch(true, at(0, 0, 1.0)); mk.pinch(true, at(0.3, 0, 1.0)); mk.pinch(false, at(0.3, 0, 1.0));
  mk.pinch(false, at(0.1, 0.2, 1.0));
  mk.pinch(true, at(0.1, 0.2, 1.0)); mk.pinch(true, at(0.1, 0.2, 1.2));
  assert.ok(Math.abs(mk.preview.z0 - 0.74) < 1e-9 && Math.abs(mk.preview.hz - (0.74 + 0.23)) < 1e-9, `preview ${mk.preview.z0} .. ${mk.preview.hz}`);
  mk.pinch(false, at(0.1, 0.2, 1.2));
  const b = mk.boxes[0];
  assert.ok(Math.abs(b.z0 - 0.74) < 1e-9, `bottom ${b.z0}`);
  assert.ok(Math.abs(b.hz - 0.97) < 1e-9, `top ${b.hz}: 74 cm, the 3 cm it starts at and the 20 cm the hand rose`);
  assert.strictEqual(b.look, M.lookFor({ hx: b.hx, hy: b.hy, hz: 0.23 }), 'it looks like what its own height says');
  drawBox(mk, [1, 0], [1.3, 0], [1.1, 0.2], 0.1);
  assert.strictEqual(mk.boxes[1].z0 || 0, 0, 'without a top under it: on the floor');
});
