// Controllers (issue #2): a controller is a source with the hand's id, its turn and buttons go to everybody, and the engine's gestures read it
// as they read a hand: the trigger a pinch, the squeeze a fist, the index finger off the trigger pointing along it.
const test = require('node:test');
const assert = require('node:assert');
const M = require('../client/index.js');

const space = new M.align.Space({ x: 0, y: 0, yaw: 0, z: 0 }, 0);
// a right controller held level at (0.3, 0, 1) (XR: Y up, -Z ahead), turned to face XR -X (a quarter turn left about Y)
const qXR = [0, Math.sin(Math.PI / 4), 0, Math.cos(Math.PI / 4)];
const ctl = (pad, extra = {}) => M.hands.controller('right', [0.24, 1, 0], space, Object.assign({ pad, grip: pad.s > 0.5, pinch: pad.t > 0.5 }, extra), [0.3, 1, 0], qXR);

test('a controller is a source with the hand\'s id, a tip and a grip, and a forward that is where it points', () => {
  const s = ctl({ t: 0, s: 0, x: 0, y: 0, b: 0 });
  assert.strictEqual(s.id, 'right'); assert.strictEqual(s.ctrl, true);
  assert.deepStrictEqual(s.points.map((p) => p.name), ['index', 'palm', 'ctrl']);
  const f = M.grab.ctrlDir(s.q);              // XR -X is floor plan -x
  assert.ok(Math.abs(f[0] + 1) < 1e-9 && Math.abs(f[1]) < 1e-9 && Math.abs(f[2]) < 1e-9, `forward ${f}`);
});

test('the trigger is a pinch, the squeeze a fist, and a finger off the trigger points along the controller', () => {
  const g = new M.grab.Grips();
  const off = g.update([ctl({ t: 0, s: 0, x: 0, y: 0, b: 0 })])[0];
  assert.strictEqual(off.gesture, 'point'); assert.ok(off.ctrl);
  assert.ok(Math.abs(off.point.dir[0] + 1) < 1e-9 && Math.abs(off.point.from[0] - 0.24) < 1e-9, JSON.stringify(off.point));
  const rest = g.update([ctl({ t: 0, s: 0, x: 0, y: 0, b: M.hands.PAD.trigTouch })])[0];
  assert.strictEqual(rest.gesture, 'open', 'a finger resting on the trigger: not pointing');
  const pinch = g.update([ctl({ t: 1, s: 0, x: 0, y: 0, b: M.hands.PAD.trigTouch })])[0];
  assert.deepStrictEqual([pinch.kind, pinch.start], ['pinch', true]);
  g.update([]);
  const fist = g.update([ctl({ t: 0, s: 1, x: 0, y: 0, b: M.hands.PAD.trigTouch })])[0];
  assert.strictEqual(fist.kind, 'fist');
  assert.deepStrictEqual(M.physics.handQuat(ctl({ t: 0, s: 1, x: 0, y: 0, b: 0 })), ctl({ t: 0, s: 1, x: 0, y: 0, b: 0 }).q, 'a held thing turns with the controller');
});

test('presence carries a controller\'s turn and buttons, into and out of the common frame', () => {
  const H = M.hands.PAD, pad = { t: 0.5, s: 1, x: -0.25, y: 0.75, b: H.a | H.rest };
  const p = { head: [0, 0, 0, 1.6, 0], sources: [ctl(pad)] }, back = M.wire.decode(M.wire.encode('presence', p, 5)).data.sources[0];
  assert.ok(back.ctrl && back.pad.b === pad.b && Math.abs(back.pad.t - 0.5) < 0.01 && Math.abs(back.pad.y - 0.75) < 0.01);
  back.q.forEach((v, i) => assert.ok(Math.abs(v - p.sources[0].q[i]) < 1e-4));
  const hand = M.wire.encode('presence', { head: [0, 0, 0, 1.6, 0], sources: [{ id: 'left', points: [{ name: 'index', x: 0, y: 0, z: 1 }] }] }, 5);
  assert.strictEqual(hand.length, M.wire.HEADER + 11 + 4 + 1 + 7, 'a source that is no controller is as it was');
  // a page turned 90 degrees against the common frame: the controller's forward turns with the positions
  const sp = new M.align.Space({ x: 1, y: 2, yaw: Math.PI / 2, z: 0 }, 0), s = ctl(pad), f0 = M.grab.ctrlDir(s.q);
  const q = M.presence.turnZ(sp.yawToCommon(0), s.q), f1 = M.grab.ctrlDir(q);
  const a = sp.toCommon([0, 0]), b = sp.toCommon([f0[0], f0[1]]);
  assert.ok(Math.abs(b[0] - a[0] - f1[0]) < 1e-9 && Math.abs(b[1] - a[1] - f1[1]) < 1e-9, `${f1} vs ${[b[0] - a[0], b[1] - a[1]]}`);
});

// ---- the wrist menu on the left controller (nobody without a tracked hand could line up or leave)
test('the wrist menu floats over a controller that is looked at, turned to the eyes', () => {
  const now = { t: 0 }, sys = () => new M.sysmenu.SysMenu({ others: 0 }, null, { now: () => now.t });
  // the head at the origin of the floor, 1.6 m up, looking along floor plan +x; a grip `d` m away, `deg` to the side of the gaze
  const head = [0, 0, 0, 1.6, 0], grip = (d, deg) => [d * Math.cos(deg * Math.PI / 180), 1.6, -d * Math.sin(deg * Math.PI / 180)];
  const s = sys(), g = [0.4 * Math.cos(-0.3), 1.6 + 0.4 * Math.sin(-0.3), 0], p = s.placeCtrl(head, g, 0);
  assert.ok(p, 'shown');
  assert.ok(Math.hypot(p.x - g[0], p.h - g[1] - 0.12, p.y - 0) < 1e-6, '12 cm over the grip');
  const n = M.menus.axes(p).normal, e = [0 - p.x, 1.6 - p.h, p.y], l = Math.hypot(...e);
  assert.ok((n[0] * e[0] + n[1] * e[1] + n[2] * e[2]) / l > Math.cos(Math.PI / 180), 'its front to the eyes');
  assert.ok(!sys().placeCtrl(head, grip(0.4, 35), 0), '35 degrees off: it does not come');
  const t = sys(); assert.ok(t.placeCtrl(head, grip(0.4, 20), 0)); assert.ok(t.placeCtrl(head, grip(0.4, 35), 0), 'but it stays');
  assert.ok(!t.placeCtrl(head, grip(0.4, 41), 0), 'until 40');
  assert.ok(!sys().placeCtrl(head, grip(0.71, 0), 0), 'too far away');
  assert.ok(!sys().placeCtrl(head, null, 0), 'no controller');
  const f = sys(); f.press('sysOpen'); f.placeCtrl(head, grip(0.4, 60), 0); now.t = M.sysmenu.HIDDEN + 1; f.placeCtrl(head, grip(0.4, 60), 0);
  assert.equal(f.open, false, 'the open home menu folds out of view');
});
