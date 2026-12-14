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
