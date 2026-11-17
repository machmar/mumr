const test = require('node:test');
const assert = require('node:assert');
const T = require('./touch.js');

const run = (steps) => { const t = new T.Touch(), out = []; for (const [now, p] of steps) { const e = t.update(now, p); if (e && e.type) out.push([e.type, e.type === 'tap' ? [e.u, e.v] : null, e.type === 'drag' ? [+e.du.toFixed(4), +e.dv.toFixed(4)] : null]); } return out; };
const on = (u, v, d = 0.002) => ({ u, v, d });

test('a quick touch that stays put is a tap, at the place where it started', () => {
  const o = run([[0, on(0.05, 0.1)], [100, on(0.051, 0.1)], [200, null]]);
  assert.deepStrictEqual(o.map((x) => x[0]), ['down', 'tap']); assert.deepStrictEqual(o[1][1], [0.05, 0.1]);
});
test('too slow (350 ms) is not a tap; held 600 ms without moving is a long press, once, and then not a tap either', () => {
  assert.deepStrictEqual(run([[0, on(0.05, 0.1)], [400, on(0.05, 0.1)], [450, null]]).map((x) => x[0]), ['down', 'up']);
  const o = run([[0, on(0.05, 0.1)], [300, on(0.05, 0.1)], [650, on(0.05, 0.1)], [900, on(0.05, 0.1)], [950, null]]);
  assert.deepStrictEqual(o.map((x) => x[0]), ['down', 'long', 'up']);
});
test('moving 8 mm or more is a drag (no tap, no long press), reported as the change since the last', () => {
  const o = run([[0, on(0.05, 0.1)], [50, on(0.05, 0.105)], [100, on(0.05, 0.12)], [150, on(0.05, 0.14)], [200, null]]);
  assert.deepStrictEqual(o.map((x) => x[0]), ['down', 'drag', 'drag', 'up']);
  assert.deepStrictEqual(o[1][2], [0, 0.02]); assert.deepStrictEqual(o[2][2], [0, 0.02]);
});
test('the finger counts only within 6 mm of the glass, in front or behind', () => {
  assert.deepStrictEqual(run([[0, on(0.05, 0.1, 0.02)], [100, on(0.05, 0.1, 0.02)]]), [], 'hovering: nothing');
  assert.deepStrictEqual(run([[0, on(0.05, 0.1, 0.007)]]), [], '7 mm: not yet');
  assert.deepStrictEqual(run([[0, on(0.05, 0.1, -0.005)], [100, null]]).map((x) => x[0]), ['down', 'tap']);
});
test('the speed on release comes from the last 100 ms', () => {
  const t = new T.Touch(); let e; t.update(0, on(0.05, 0.3)); for (let i = 1; i <= 10; i++) t.update(i * 20, on(0.05, 0.3 - i * 0.01));
  e = t.update(220, null); assert.strictEqual(e.type, 'up'); assert.ok(Math.abs(e.vv - (-0.5)) < 0.05, `0.5 m/s up the glass (${e.vv})`);
});
test('the scroller: a drag moves it one to one, a release goes on and slows by 0.92 a frame, and it stops at the ends', () => {
  const s = new T.Scroller(); s.set(0, 200);
  s.drag(-50); assert.strictEqual(s.pos, 50); s.drag(-1000); assert.strictEqual(s.pos, 200, 'stops at the end');
  s.set(50, 200); s.release(-600);                           // the finger went up the glass at 600 px/s: the list goes on up the page
  const p0 = s.pos; let steps = 0; while (s.step(1 / 60) && steps < 1000) steps++;
  assert.ok(s.pos > p0 + 100 && s.pos <= 200, `it went on (${p0} -> ${s.pos.toFixed(0)})`); assert.ok(steps > 20 && steps < 200, `and stopped by itself (${steps} frames)`);
  const s2 = new T.Scroller(); s2.set(10, 200); s2.release(2000); const w = s2.step(1 / 60); assert.ok(w); assert.ok(s2.pos <= 200);
});
test('hit: the last box drawn that holds the point', () => {
  const b = [{ id: 'a', x: 0, y: 0, w: 100, h: 100 }, { id: 'b', x: 50, y: 50, w: 100, h: 100 }];
  assert.strictEqual(T.hitBox(b, 60, 60).id, 'b'); assert.strictEqual(T.hitBox(b, 10, 10).id, 'a'); assert.strictEqual(T.hitBox(b, 500, 5), null);
});
