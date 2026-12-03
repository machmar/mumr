// Nudgy's Document kinds (doc.js) with pretend headsets on the pretend server, and carrying the shared panel.
const test = require('node:test');
const assert = require('node:assert');
const M = require('../../engine/client/index.js');
const { Hub } = require('../../engine/test/hubfake.js');
const A = require('./logic.js');
const D = require('./doc.js');

const mk = (link) => new M.session.Session(link, { game: A.GAME, player: A.PLAYER, actions: A.ACTIONS, press: A.press, kinds: D.KINDS, init: D.init });
const BOX = { cx: 0.5, cy: 0.2, hx: 0.2, hy: 0.3, ang: 0 }, RUG = { pts: [[0, 0], [1, 0], [1, 1]], type: 'rug' };

test('marks: add, change a rug\'s type, remove, for both', () => {
  const hub = new Hub(), sa = mk(hub.link('A')), sb = mk(hub.link('B'));
  hub.flush();
  sa.emit({ k: 'mark+', id: 'a1', box: BOX }); sa.emit({ k: 'mark+', id: 'a2', rug: RUG }); hub.flush();
  assert.strictEqual(sb.doc.marks.size, 2);
  sb.emit(D.retype(sb.doc, 'a2', 'fringed')); hub.flush();
  assert.strictEqual(sa.doc.marks.get('a2').rug.type, 'fringed');
  sa.emit({ k: 'mark-', id: 'a1' }); hub.flush();
  assert.deepStrictEqual([...sb.doc.marks.keys()], ['a2']);
});

test('a joiner sees a rug\'s changed type', () => {
  const hub = new Hub(), sa = mk(hub.link('A')); hub.flush();
  sa.emit({ k: 'mark+', id: 'a2', rug: RUG }); hub.flush();
  sa.emit(D.retype(sa.doc, 'a2', 'fringed')); hub.flush();
  const sc = mk(hub.link('C')); hub.flush();
  assert.strictEqual(sc.doc.marks.get('a2').rug.type, 'fringed');
  assert.strictEqual(sa.doc.marks.get('a2').rug.type, 'fringed');
});

test('joiner gets marks, net and board', () => {
  const hub = new Hub(), sa = mk(hub.link('A'));
  hub.flush();
  sa.emit({ k: 'mark+', id: 'a1', box: BOX }); sa.emit({ k: 'net', name: 'shipped-gru12-float.json' }); sa.emit({ k: 'board', x: 1, y: 2, h: 1.2, yaw: 0.5 });
  hub.flush();
  const sc = mk(hub.link('C')); hub.flush();
  assert.ok(sc.doc.marks.get('a1'));
  assert.deepStrictEqual(sc.doc.net, { name: 'shipped-gru12-float.json' });
  assert.deepStrictEqual(sc.doc.board, { x: 1, y: 2, h: 1.2, yaw: 0.5 });
});

test('bad events are not kept', () => {
  const hub = new Hub(), sa = mk(hub.link('A')); hub.flush();
  sa.emit({ k: 'mark+', id: 'x', box: { cx: 'no' } }); sa.emit({ k: 'board', x: NaN, y: 0, h: 1, yaw: 0 }); sa.emit({ k: 'net', name: '../secret' }); hub.flush();
  assert.strictEqual(sa.doc.marks.size, 0); assert.strictEqual(sa.doc.board, null); assert.strictEqual(sa.doc.net, null);
});

test('the marks are placed again when this headset\'s frame changes', () => {
  const hub = new Hub(), sa = mk(hub.link('A')); hub.flush();
  sa.emit({ k: 'mark+', id: 'a1', box: BOX }); hub.flush();
  const f1 = { x: 0, y: 0, yaw: 0, z: 0 }, f2 = { x: 0.5, y: 0, yaw: 0, z: 0 };
  assert.notStrictEqual(D.marksKey(sa.doc, f1), D.marksKey(sa.doc, f2), 'a new frame is a new key');
  const a = D.marksLocal(sa.doc, f1).boxes[0], b = D.marksLocal(sa.doc, f2).boxes[0];
  assert.ok(Math.abs(Math.hypot(a.cx - b.cx, a.cy - b.cy) - 0.5) < 1e-9, 'the same mark, half a metre over in the moved frame');
});

test('what was said goes to everybody, and a stale saying is not shown', () => {
  const hub = new Hub(), sa = mk(hub.link('A')), sb = mk(hub.link('B')); hub.flush();
  sa.emit({ k: 'say', text: 'Battery: half 1.3 V', at: 1000 }); hub.flush();
  assert.strictEqual(D.saying(sb.doc, 1500).text, 'Battery: half 1.3 V');
  assert.strictEqual(D.saying(sb.doc, 3000), null);
});

test('malformed scope and marks are not kept', () => {
  const hub = new Hub(), sa = mk(hub.link('A')); hub.flush();
  sa.emit({ k: 'scope', pts: [{ x0: 1, x1: 0, x2: 0, y: 0 }], status: { text: 'x', lines: 'not a list' } });
  sa.emit({ k: 'scope', pts: [{ x0: 'a' }], status: null });
  sa.emit({ k: 'mark+', id: 'b', box: { cx: 1, cy: 1, hx: NaN, hy: 0.2, ang: 0 } });
  sa.emit({ k: 'mark+', id: 'r', rug: { pts: [[0, 0], [1, 'x'], [1, 1]], type: 'rug' } });
  hub.flush();
  assert.strictEqual(sa.doc.scope, null); assert.strictEqual(sa.doc.marks.size, 0);
  sa.emit({ k: 'scope', pts: [{ x0: 1, x1: 0, x2: 0, y: 0 }], status: { text: 'ok', color: '#fff', lines: ['a'], log: [] } }); hub.flush();
  assert.deepStrictEqual(sa.doc.scope.status.lines, ['a']);
});

test('boardPose falls back to the default, leaning back by its height', () => {
  assert.deepStrictEqual(D.boardPose({}, null), { x: 0.8, y: 0, h: 1.25, yaw: Math.PI, pitch: D.tilt(1.25) });
  const p = D.boardPose({ board: { x: NaN } }, [0, 0, 0]);
  assert.ok(Math.abs(p.x - 0.8) < 1e-9 && Math.abs(p.y) < 1e-9 && p.h === 1.25 && Math.abs(p.yaw - Math.PI) < 1e-9);
  assert.deepStrictEqual(D.boardPose({ board: { x: 1, y: 2, h: 1.1, yaw: 0.3 } }, null), { x: 1, y: 2, h: 1.1, yaw: 0.3, pitch: D.tilt(1.1) });
});

test('the panel faces the eyes of a 178 cm player 60 cm in front of it', () => {
  assert.ok(Math.abs(D.tilt(1.67)) < 1e-9, 'at eye height it stands upright');
  assert.ok(Math.abs(D.tilt(1.25) - Math.atan2(0.42, 0.6)) < 1e-9, `at 1.25 m: ${D.tilt(1.25)}`);
  assert.ok(D.tilt(2.1) < 0, 'above the eyes it tips down');
  assert.ok(Math.abs(D.tilt(0.2) - Math.PI / 3) < 1e-9 && Math.abs(D.tilt(3) + Math.PI / 3) < 1e-9, 'never more than 60 degrees');
});

test('the heading of a hand: wrist to middle knuckle on the floor plan, none when the hand points up or down', () => {
  const j = Array.from({ length: 25 }, () => [0, 0, 1]);
  j[0] = [0, 0, 1]; j[11] = [0, 0.09, 1.01];
  assert.ok(Math.abs(D.handYaw(j) - Math.PI / 2) < 1e-9);
  j[11] = [0.01, 0, 0.91];
  assert.strictEqual(D.handYaw(j), null);
  assert.strictEqual(D.handYaw(null), null);
});

test('carry follows a pinch on the handle and sends ten times a second', () => {
  const c = new D.Carry();
  let pose = { x: 0.8, y: 0, h: 1.25, yaw: Math.PI, pitch: 0 }, sends = 0, last = null;
  for (let i = 0; i <= 60; i++) {
    const t = i * 1000 / 60, at = [0.8 + 0.3 * i / 60, 0, 1.0 + 0.2 * i / 60];
    const r = c.update([{ id: 'right', kind: 'pinch', start: i === 0, end: false, at, yaw: 0 }], pose, () => 'handle', t);
    assert.ok(r, `held at step ${i}`);
    pose = r.pose; if (r.send) sends++;
  }
  assert.ok(Math.abs(pose.h - 1.45) < 1e-6 && Math.abs(pose.pitch - D.tilt(1.45)) < 1e-9, `leans by its height while carried: ${pose.pitch}`);
  last = c.update([{ id: 'right', kind: null, start: false, end: true, at: [1.1, 0, 1.2], yaw: 0 }], pose, () => 'handle', 1020);
  assert.ok(last && last.send);
  assert.ok(Math.abs(last.pose.x - 1.1) < 1e-6, `moved with the hand: ${last.pose.x}`);
  assert.ok(sends >= 9 && sends <= 12, `sent ${sends} times`);
  assert.strictEqual(c.update([], last.pose, () => 'handle', 1100), null);
});

test('a fist does not carry it, nor a pinch on the body; a pinch on the title or the handle does', () => {
  const c = new D.Carry(), pose = { x: 0.8, y: 0, h: 1.25, yaw: Math.PI, pitch: 0 };
  assert.strictEqual(c.update([{ id: 'left', kind: 'fist', start: true, end: false, at: [0.8, 0, 1.25], yaw: 0 }], pose, () => 'body', 0), null);
  assert.strictEqual(c.update([{ id: 'left', kind: 'fist', start: true, end: false, at: [0.8, 0, 1.0], yaw: 0 }], pose, () => 'handle', 0), null);
  assert.strictEqual(c.update([{ id: 'left', kind: 'pinch', start: true, end: false, at: [0.8, 0, 1.25], yaw: 0 }], pose, () => 'body', 0), null);
  assert.ok(c.update([{ id: 'right', kind: 'pinch', start: true, end: false, at: [0.8, 0, 1.4], yaw: 0 }], pose, () => 'title', 10));
  assert.ok(new D.Carry().update([{ id: 'right', kind: 'pinch', start: true, end: false, at: [0.8, 0, 1.0], yaw: 0 }], pose, () => 'handle', 10));
});

test('carry turns the panel about the hand as much as the hand turns', () => {
  const c = new D.Carry(), pose = { x: 0.8, y: 0, h: 1.25, yaw: Math.PI, pitch: 0 };
  c.update([{ id: 'r', kind: 'pinch', start: true, end: false, at: [0.8, 0, 1.0], yaw: 0 }], pose, () => 'handle', 0);
  const r = c.update([{ id: 'r', kind: 'pinch', start: false, end: false, at: [0.8, 0, 1.0], yaw: 0.4 }], pose, () => 'handle', 20);
  assert.ok(Math.abs(r.pose.yaw - (Math.PI + 0.4 - 2 * Math.PI)) < 1e-9 || Math.abs(r.pose.yaw - (Math.PI + 0.4)) < 1e-9);
});

test('a marking player\'s pointer and half-drawn mark reach the other player and a joiner, and go when stale or stopped', () => {
  const hub = new Hub(), sa = mk(hub.link('A')), sb = mk(hub.link('B')); hub.flush();
  const a = { k: 'aim', slot: sa.me, at: 1000, from: [0.1, 0.2, 1.1], to: [0.8, 0.3], down: true, pv: { cx: 0.8, cy: 0.3, hx: 0.2, hy: 0.1, ang: 0.3, hz: 0.4 } };
  sa.emit(a); hub.flush();
  const seen = D.aims(sb.doc, 1500, sb.me);
  assert.strictEqual(seen.length, 1); assert.deepStrictEqual(seen[0].to, [0.8, 0.3]); assert.strictEqual(seen[0].pv.hz, 0.4);
  assert.strictEqual(D.aims(sa.doc, 1500, sa.me).length, 0, 'not its own');
  const sc = mk(hub.link('C')); hub.flush();
  assert.strictEqual(D.aims(sc.doc, 1500, sc.me).length, 1, 'a joiner sees it');
  assert.strictEqual(D.aims(sb.doc, 1000 + D.AIM_MS + 1, sb.me).length, 0, 'stale');
  sa.emit({ k: 'aim', slot: sa.me, at: 1600, from: null, to: null, down: false, pv: null }); hub.flush();
  assert.strictEqual(D.aims(sb.doc, 1700, sb.me).length, 0, 'stopped');
  sa.emit({ k: 'aim', slot: sa.me, at: 1800, from: null, to: [0, 0], down: false, pv: { path: [[0, 0], [1, 0]] } }); hub.flush();
  assert.deepStrictEqual(D.aims(sb.doc, 1900, sb.me)[0].pv.path, [[0, 0], [1, 0]], 'a rug\'s outline');
  for (const bad of [{ to: ['x', 0] }, { from: [0, 0] }, { pv: { cx: 1 } }, { pv: { path: [[0, 'a']] } }, { at: 'now' }]) {
    sa.emit(Object.assign({}, a, { at: 2000 }, bad)); hub.flush();
    assert.notStrictEqual(sb.doc.aims[sa.me].at, 2000, `refused ${JSON.stringify(bad)}`);
  }
});
