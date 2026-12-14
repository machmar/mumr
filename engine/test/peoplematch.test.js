// Who is who in the webcam's picture (engine/client/webcam/peoplematch.js, issue #6): the detected people paired with the tracked players.
const test = require('node:test');
const assert = require('node:assert');
const M = require('../client/webcam/index.js');
const PM = M.peoplematch;

// 33 landmarks with the nose and eyes at `head`, the wrists at `l` and `r` (picture 0..1), all seen
const lms = (head, l, r) => { const a = Array.from({ length: 33 }, () => ({ x: head[0], y: head[1] + 0.3, visibility: 0.9 })); for (const i of [0, 2, 5]) a[i] = { x: head[0], y: head[1], visibility: 0.99 }; a[15] = { x: l[0], y: l[1], visibility: 0.9 }; a[16] = { x: r[0], y: r[1], visibility: 0.9 }; return a; };

test('a pose: the head is the nose and eyes that are seen, the wrists that are seen, a box round all of it', () => {
  const p = PM.poseOf(lms([0.5, 0.3], [0.4, 0.5], [0.6, 0.5]));
  assert.deepStrictEqual(p.head, [0.5, 0.3]); assert.strictEqual(p.hands.length, 2);
  const hidden = lms([0.5, 0.3], [0.4, 0.5], [0.6, 0.5]); hidden[15].visibility = 0.1;
  assert.strictEqual(PM.poseOf(hidden).hands.length, 1, 'a wrist it does not see is not used');
  assert.strictEqual(PM.poseOf([]), null);
});

test('two players and two people: each gets the nearest, a near one and a far one are judged in metres, a spectator is nobody\'s', () => {
  const near = { slot: 0, head: [0.30, 0.30], hands: [[0.25, 0.5]], perM: 0.5 }, far = { slot: 2, head: [0.62, 0.40], hands: [], perM: 0.12 };
  const poses = [PM.poseOf(lms([0.63, 0.41], [0.6, 0.5], [0.66, 0.5])), PM.poseOf(lms([0.32, 0.31], [0.26, 0.5], [0.4, 0.5])), PM.poseOf(lms([0.9, 0.3], [0.85, 0.5], [0.95, 0.5]))];
  const m = PM.match([near, far], poses, 16 / 9);
  assert.deepStrictEqual([...m.entries()].sort(), [[0, 2], [1, 0]]);
  assert.ok(!m.has(2), 'the spectator at the edge of the picture is left alone');
});

test('a player the detector does not see gets no person; two players near one person: only the nearer has it', () => {
  const a = { slot: 0, head: [0.5, 0.3], hands: [], perM: 0.2 }, b = { slot: 1, head: [0.56, 0.3], hands: [], perM: 0.2 };
  const one = [PM.poseOf(lms([0.505, 0.3], [0.4, 0.5], [0.6, 0.5]))];
  assert.deepStrictEqual([...PM.match([a, b], one).entries()], [[0, 0]]);
  assert.strictEqual(PM.match([{ slot: 3, head: [0.1, 0.1], hands: [], perM: 0.2 }], one).size, 0, 'too far (more than GATE m): not that person');
});
