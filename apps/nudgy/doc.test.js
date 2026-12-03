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

test('boardPose falls back to the default', () => {
  assert.deepStrictEqual(D.boardPose({}, null), { x: 0.8, y: 0, h: 1.25, yaw: Math.PI, pitch: 0 });
  const p = D.boardPose({ board: { x: NaN } }, [0, 0, 0]);
  assert.ok(Math.abs(p.x - 0.8) < 1e-9 && Math.abs(p.y) < 1e-9 && p.h === 1.25 && Math.abs(p.yaw - Math.PI) < 1e-9);
  assert.deepStrictEqual(D.boardPose({ board: { x: 1, y: 2, h: 1.1, yaw: 0.3 } }, null), { x: 1, y: 2, h: 1.1, yaw: 0.3, pitch: 0 });
});

test('carry follows a fist and sends ten times a second', () => {
  const c = new D.Carry();
  let pose = { x: 0.8, y: 0, h: 1.25, yaw: Math.PI, pitch: 0 }, sends = 0, last = null;
  for (let i = 0; i <= 60; i++) {
    const t = i * 1000 / 60, at = [0.8 + 0.3 * i / 60, 0, 1.25];
    const r = c.update([{ id: 'right', kind: 'fist', start: i === 0, end: false, at, yaw: 0 }], pose, () => 'body', t);
    assert.ok(r, `held at step ${i}`);
    pose = r.pose; if (r.send) sends++;
  }
  last = c.update([{ id: 'right', kind: null, start: false, end: true, at: [1.1, 0, 1.25], yaw: 0 }], pose, () => 'body', 1020);
  assert.ok(last && last.send);
  assert.ok(Math.abs(last.pose.x - 1.1) < 1e-6, `moved with the hand: ${last.pose.x}`);
  assert.ok(sends >= 9 && sends <= 12, `sent ${sends} times`);
  assert.strictEqual(c.update([], last.pose, () => 'body', 1100), null);
});

test('a pinch on the body does not carry it, a pinch on the title does', () => {
  const c = new D.Carry(), pose = { x: 0.8, y: 0, h: 1.25, yaw: Math.PI, pitch: 0 };
  assert.strictEqual(c.update([{ id: 'left', kind: 'pinch', start: true, end: false, at: [0.8, 0, 1.25], yaw: 0 }], pose, () => 'body', 0), null);
  assert.ok(c.update([{ id: 'right', kind: 'pinch', start: true, end: false, at: [0.8, 0, 1.4], yaw: 0 }], pose, () => 'title', 10));
});

test('carry turns the panel as much as the hand turns', () => {
  const c = new D.Carry(), pose = { x: 0.8, y: 0, h: 1.25, yaw: Math.PI, pitch: 0 };
  c.update([{ id: 'r', kind: 'fist', start: true, end: false, at: [0.8, 0, 1.25], yaw: 0 }], pose, () => 'body', 0);
  const r = c.update([{ id: 'r', kind: 'fist', start: false, end: false, at: [0.8, 0, 1.25], yaw: 0.4 }], pose, () => 'body', 20);
  assert.ok(Math.abs(r.pose.yaw - (Math.PI + 0.4 - 2 * Math.PI)) < 1e-9 || Math.abs(r.pose.yaw - (Math.PI + 0.4)) < 1e-9);
});
