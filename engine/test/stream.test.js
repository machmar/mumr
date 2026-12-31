// The host-state stream (stream.js): a page keeps the host's states with their time and shows them a little in the past, blended.
const test = require('node:test');
const assert = require('node:assert');
const M = require('../client/index.js');

test('a stream shows the host states delay ms ago, blended between the two around then', () => {
  const s = new M.stream.Stream(50, (a, b, f) => ({ x: a.x + (b.x - a.x) * f }));
  assert.ok(s.empty);
  s.feed({ x: 0 }, { clock: 1000, now: 1000, first: true });
  s.feed({ x: 10 }, { clock: 1100, now: 1100 });
  assert.strictEqual(s.feed({ x: 5 }, { clock: 1050, now: 1100 }), false, 'an older state than the newest is dropped');
  assert.ok(Math.abs(s.at(1100).x - 5) < 1e-9);
  assert.strictEqual(s.newest().x, 10);
});
