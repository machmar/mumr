// A hand nobody can see (2027-01-01: "a fully extended hand shoots out of the person"). The browser goes on giving a place for a controller that is
// put down or out of the cameras' view (only emulatedPosition says it is guessed), and for a tracked hand it never says that it guesses. Such a hand is
// not sent, not drawn and touches nothing. Here: the browser's frame -> xr/input.js -> the wire -> the figure another page draws.
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const M = require('../client/index.js');
globalThis.MUMR = M;
const input = () => import(pathToFileURL(path.join(__dirname, '../client/xr/input.js')).href);

const pose = (p, guessed = false) => ({ transform: { position: { x: p[0], y: p[1], z: p[2] }, orientation: { x: 0, y: 0, z: 0, w: 1 } }, emulatedPosition: guessed });
const space = new M.align.Space({ x: 0, y: 0, yaw: 0, z: 0 }, 0), HEAD = [1, 0, 0, 1.6, 0];
const CTL = { handedness: 'right', gripSpace: {}, gamepad: null, profiles: ['x'] };
const HAND = { handedness: 'left', hand: new Map(Array.from({ length: 25 }, (_, i) => [i, { i }])) };
// one headset: look(t ms, source, place of the grip or of joint i (XR space), { guessed, head, free }) -> what readInput says
async function headset() {
  const { readInput } = await input(), seen = new M.hands.Seen(), pinch = new M.hands.Pinch();
  return (now, src, at, { guessed = false, head = HEAD, free = false } = {}) => {
    const xr = { refSpace: {}, select: new Map(), session: { inputSources: [src] } };
    return readInput(xr, { getPose: () => pose(at, guessed), getJointPose: (s) => pose(at(s.i)) }, space, pinch, { seen, now, head, free });
  };
}
const spread = (x) => (i) => [x, 1.1, -0.2 - i * 0.004];

test('a controller in the hand, and one that is out of sight for a moment, are there all the time', async () => {
  const look = await headset();
  for (let t = 0; t < 1000; t += 100) assert.equal(look(t, CTL, [1.3, 1.1, 0.2]).sources.length, 1);
  for (let t = 1000; t <= 2900; t += 100) assert.equal(look(t, CTL, [1.3, 1.1, 0.2], { guessed: true }).sources.length, 1, `a held thing does not drop, ${t} ms`);
  assert.equal(look(3000, CTL, [1.3, 1.1, 0.2]).sources.length, 1);
});

test('a controller the browser only guesses is gone after 2 s, back at once when it is seen; one never seen is not there at all', async () => {
  const look = await headset();
  assert.equal(look(0, CTL, [1.2, 1.1, 0.2], { guessed: true }).sources.length, 0, 'never seen yet');
  look(100, CTL, [1.3, 1.1, 0.2]);
  const r = look(2200, CTL, [1.3, 1.1, 0.2], { guessed: true });
  assert.deepEqual([r.sources.length, r.hands.length, r.unseen.has(CTL)], [0, 0, true]);
  const back = look(2300, CTL, [1.3, 1.1, 0.2]);
  assert.deepEqual([back.sources.length, back.hands.length, back.unseen.size], [1, 1, 0]);
});

test('a hand or a controller further from the head than an arm goes is nobody\'s hand, whatever the browser says of it', async () => {
  const look = await headset();
  assert.equal(look(0, CTL, [4, 0.8, 0.2]).sources.length, 0);
  assert.equal(look(1, HAND, spread(1.3)).sources.length, 1);
  assert.equal(look(2, HAND, spread(4)).sources.length, 0);
  assert.equal(look(3, CTL, [1, 0.55, 0.2], { head: [1, 0, 0, 1.6, 0] }).sources.length, 1, 'an arm hanging down');
});

test('a hand with a joint missing, or with no size at all, is not there (the missing joint was sent as the middle of the common frame)', async () => {
  const look = await headset();
  assert.equal(look(0, HAND, (i) => (i === 14 ? [NaN, NaN, NaN] : spread(1.3)(i))).sources.length, 0);
  assert.equal(look(1, HAND, () => [1, 1.3, 0]).sources.length, 0, 'every joint in one place: that would be a pinch');
});

test('while lining up a controller may stand anywhere, seen or not: a friend leans it on the cross', async () => {
  const look = await headset();
  assert.equal(look(0, CTL, [4, 0.1, 0.2], { guessed: true, free: true }).sources.length, 1);
});

test('no figure gets an arm longer than an arm, whatever was sent', () => {
  const src = (x) => [{ id: 'right', points: [{ name: 'index', x, y: 0, z: 0.8 }, { name: 'palm', x, y: 0.06, z: 0.8 }] }];
  assert.ok(M.bodyproxy.build(HEAD, src(1.5)).length > 3);
  assert.deepEqual(M.bodyproxy.build(HEAD, src(4)), M.bodyproxy.build(HEAD, []));
});
