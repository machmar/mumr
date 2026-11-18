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
test('the finger counts from 6 mm in front of the glass to 40 mm behind it', () => {
  assert.deepStrictEqual(run([[0, on(0.05, 0.1, 0.02)], [100, on(0.05, 0.1, 0.02)]]), [], 'hovering: nothing');
  assert.deepStrictEqual(run([[0, on(0.05, 0.1, 0.007)]]), [], '7 mm: not yet');
  assert.deepStrictEqual(run([[0, on(0.05, 0.1, -0.005)], [100, null]]).map((x) => x[0]), ['down', 'tap']);
  assert.deepStrictEqual(run([[0, on(0.05, 0.1, -0.035)], [100, null]]).map((x) => x[0]), ['down', 'tap'], 'pushed 35 mm in: still on it');
  assert.deepStrictEqual(run([[0, on(0.05, 0.1, -0.05)]]), [], '50 mm behind: through it');
});
test('the speed on release comes from the last 100 ms', () => {
  const t = new T.Touch(); let e; t.update(0, on(0.05, 0.3)); for (let i = 1; i <= 10; i++) t.update(i * 20, on(0.05, 0.3 - i * 0.01));
  e = t.update(220, null); assert.strictEqual(e.type, 'up'); assert.ok(Math.abs(e.vv - (-0.5)) < 0.05, `0.5 m/s up the glass (${e.vv})`);
});
