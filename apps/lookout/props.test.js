const test = require('node:test');
const assert = require('node:assert');
const P = require('./props.js');

const land = { hopper: [0, 0, 1.7], tray: [0.1, 0, 1.45], lens: [0.05, 0, 1.5], pole: [0, 0, 0], feeder: [0, 0, 1.45], branch: [-1, -1, 2.2] };
const pose = (x, y, z) => ({ x, y, z, yaw: 0 });
const run = (steps) => {
  const st = P.makeState(), acts = [];
  for (const s of steps) acts.push(...P.stepRules(st, Object.assign({ dt: 0.1, vel: {}, flags: {}, hands: [], head: null, land }, s)));
  return acts;
};
const hold = (id, p, n, extra = {}) => Array.from({ length: n }, (_, i) => Object.assign({ now: i * 0.1, props: { [id]: p }, held: { [id]: true } }, extra));

test('homes: four props on the table top; a pinch at a grip takes the prop, a pinch at its foot does not', () => {
  const h = P.homes({ x: 1, y: 2, yaw: 0.5 });
  assert.deepStrictEqual(Object.keys(h), P.IDS);
  for (const id of P.IDS) assert.ok(Math.abs(h[id].z - P.TABLE.h) < 1e-9 && Math.hypot(h[id].x - 1, h[id].y - 2) < P.TABLE.w / 2);
  const bag = h.seedbag;
  assert.strictEqual(P.pick([bag.x, bag.y, bag.z + 0.3], h, new Set()), 'seedbag', 'the bag by its rolled top');
  assert.strictEqual(P.pick([bag.x, bag.y, bag.z + 0.3], h, new Set(['seedbag'])), null, 'not one a hand has');
  assert.strictEqual(P.pick([bag.x + 0.5, bag.y + 0.5, bag.z + 0.3], h, new Set()), null);
});

test('the bag\'s mouth over the hopper for a second is one refill; brush strokes on the tray clean; cloth strokes at the lens wipe', () => {
  assert.deepStrictEqual(run(hold('seedbag', pose(0, 0, 1.45), 25)).map((x) => x.kind), ['refill'], 'its mouth (0.3 m up) at the hopper');
  assert.deepStrictEqual(run(hold('seedbag', pose(1, 1, 1.45), 25)), [], 'far from the hopper: nothing');
  assert.deepStrictEqual(run(hold('brush', pose(0.1, 0, 1.45), 10, { vel: { brush: 1 } })).map((x) => x.kind), ['clean']);
  assert.deepStrictEqual(run(hold('cloth', pose(0.05, 0, 1.5), 5, { vel: { cloth: 1 } })).map((x) => x.kind), ['wipe']);
  assert.deepStrictEqual(run(hold('brush', pose(0.1, 0, 1.45), 10, { vel: { brush: 0.1 } })), [], 'too slow: no stroke');
});

test('the baffle let go round the pole is on, picked up is off; it rests on the pole there and on its spot elsewhere', () => {
  const at = pose(0.05, 0, 0.85);
  assert.deepStrictEqual(run([{ now: 0, props: { baffle: at }, held: { baffle: true } }, { now: 0.1, props: { baffle: at }, held: {} }]), [{ kind: 'baffle', arg: true }]);
  assert.deepStrictEqual(run([{ now: 0, props: { baffle: at }, held: {}, flags: { baffle: true } }, { now: 0.1, props: { baffle: at }, held: { baffle: true }, flags: { baffle: true } }]), [{ kind: 'baffle', arg: false }]);
  assert.deepStrictEqual(run([{ now: 0, props: { baffle: pose(1, 1, 0.85) }, held: { baffle: true } }, { now: 0.1, props: { baffle: pose(1, 1, 0.85) }, held: {} }]), [], 'not at the pole');
  assert.strictEqual(P.restFor('baffle', at, land, 'home', 'pole'), 'pole');
  assert.strictEqual(P.restFor('baffle', pose(1, 1, 0.85), land, 'home', 'pole'), 'home');
  assert.strictEqual(P.restFor('brush', at, land, 'home', 'pole'), 'home');
});

test('a hand near the feeder or the branch, or a head near the feeder, is a shoo; far away is nothing', () => {
  assert.deepStrictEqual(run([{ now: 0, props: {}, held: {}, hands: [{ pos: [0.3, 0, 1.4], speed: 0.1 }] }]).map((x) => x.kind), ['shoo'], 'a slow hand is enough');
  assert.deepStrictEqual(run([{ now: 0, props: {}, held: {}, hands: [{ pos: [-1, -1, 2.0], speed: 0 }] }]).map((x) => x.kind), ['shoo'], 'at the branch');
  assert.deepStrictEqual(run([{ now: 0, props: {}, held: {}, head: [0.3, 0, 1.5] }]).map((x) => x.kind), ['shoo']);
  assert.deepStrictEqual(run([{ now: 0, props: {}, held: {}, head: [2, 0, 1.5], hands: [{ pos: [2, 0, 1.4], speed: 3 }] }]), []);
});

test('at: a prop held turned (q) puts its grips where the turn puts them; q of its plain heading is the same as yaw', () => {
  const yaw = 0.6, th = yaw + Math.PI / 2, p = { x: 1, y: 2, z: 0.9, yaw }, q = { x: 1, y: 2, z: 0.9, yaw, q: [0, Math.sin(th / 2), 0, Math.cos(th / 2)] };
  for (const off of [[0, 0.3, 0], [0.1, 0.05, 0.2]]) P.at(p, off).forEach((v, i) => assert.ok(Math.abs(v - P.at(q, off)[i]) < 1e-9, `the same point (${off})`));
  const flat = { x: 0, y: 0, z: 1, yaw: 0, q: [Math.sin(Math.PI / 4), 0, 0, Math.cos(Math.PI / 4)] };       // tipped 90 degrees about THREE x: its up goes to THREE +z, common -y
  const t = P.at(flat, [0, 0.3, 0]);
  assert.ok(Math.abs(t[0]) < 1e-9 && Math.abs(t[1] + 0.3) < 1e-9 && Math.abs(t[2] - 1) < 1e-9, `the bag's top tipped over: ${t}`);
});
