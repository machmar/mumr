const test = require('node:test');
const assert = require('node:assert');
const P = require('./props.js');
const Fl = require('./flight.js');

const land = { hopper: [0, 0, 1.7], tray: [0.1, 0, 1.45], lens: [0.05, 0, 1.5], pole: [0, 0, 0], feeder: [0, 0, 1.45] };
const run = (steps) => {
  const st = P.makeState(), acts = [];
  for (const s of steps) acts.push(...P.stepRules(st, Object.assign({ dt: 0.1, vel: {}, flags: {}, hands: [], head: null, land }, s)));
  return acts;
};
const hold = (id, pos, n, extra = {}) => Array.from({ length: n }, (_, i) => Object.assign({ now: i * 0.1, props: { [id]: pos }, held: { [id]: true } }, extra));

test('homes: ten props on an arc in front of the feeder at hand height', () => {
  const h = P.homes(Fl.makeF({ x: 1, y: 2, yaw: 0.5 }));
  assert.strictEqual(Object.keys(h).length, 10);
  for (const id of P.IDS) assert.ok(Math.abs(h[id].z - 0.9) < 1e-9 && Math.hypot(h[id].x - 1, h[id].y - 2) > 1.2);
});

test('a bag held over the hopper for a second is one refill; the cooldown stops a second one at once', () => {
  const a = run(hold('seedbag', [0, 0, 1.75], 25));
  assert.deepStrictEqual(a.map((x) => x.kind), ['refill']);
  assert.deepStrictEqual(run(hold('seedbag', [1, 1, 1.75], 25)), [], 'far from the hopper: nothing');
});

test('the rod waved near the feeder is a hawk; brush strokes on the tray clean; cloth strokes at the lens wipe', () => {
  assert.deepStrictEqual(run(hold('hawkrod', [0.5, 0, 1.5], 3, { vel: { hawkrod: 2 } })).map((x) => x.kind), ['hawk']);
  assert.deepStrictEqual(run(hold('brush', [0.1, 0, 1.45], 10, { vel: { brush: 1 } })).map((x) => x.kind), ['clean']);
  assert.deepStrictEqual(run(hold('cloth', [0.05, 0, 1.5], 5, { vel: { cloth: 1 } })).map((x) => x.kind), ['wipe']);
  assert.deepStrictEqual(run(hold('brush', [0.1, 0, 1.45], 10, { vel: { brush: 0.1 } })), [], 'too slow: no stroke');
});

test('the baffle: put on the pole is on, picked up is off; the bowl and the jar fire when put down in their place', () => {
  const on = run([{ now: 0, props: { baffle: [0.05, 0, 0.9] }, held: { baffle: true } }, { now: 0.1, props: { baffle: [0.05, 0, 0.9] }, held: {} }]);
  assert.deepStrictEqual(on, [{ kind: 'baffle', arg: true }]);
  const off = run([{ now: 0, props: { baffle: [0.05, 0, 0.9] }, held: {}, flags: { baffle: true } }, { now: 0.1, props: { baffle: [0.05, 0, 0.9] }, held: { baffle: true }, flags: { baffle: true } }]);
  assert.deepStrictEqual(off, [{ kind: 'baffle', arg: false }]);
  const drop = (id, pos) => run([{ now: 0, props: { [id]: pos }, held: { [id]: true } }, { now: 0.1, props: { [id]: pos }, held: {} }]).map((x) => x.kind);
  assert.deepStrictEqual(drop('catbowl', [1.5, 0, 0.9]), ['cat']); assert.deepStrictEqual(drop('jar', [0.3, 0, 1.0]), ['squirrel']); assert.deepStrictEqual(drop('jar', [3, 0, 1.0]), []);
});

test('the can over the feeder is rain, the globe shaken is snow, the strip pulled out is unplug and back is plugged; a fast hand or a head near the feeder is shoo', () => {
  assert.deepStrictEqual(run(hold('can', [0.2, 0, 1.7], 20)).map((x) => x.kind), ['rain']);
  assert.deepStrictEqual(run(hold('globe', [1, 1, 1], 12, { vel: { globe: 2 } })).map((x) => x.kind), ['snow']);
  const st = P.makeState(); st.home = { strip: [1, 1, 0.9] };
  assert.deepStrictEqual(P.stepRules(st, { now: 0, dt: 0.1, props: { strip: [1.5, 1, 0.9] }, held: { strip: true }, vel: {}, flags: {}, hands: [], head: null, land }), [{ kind: 'unplug', arg: true }]);
  assert.deepStrictEqual(P.stepRules(st, { now: 1, dt: 0.1, props: { strip: [1.02, 1, 0.9] }, held: {}, vel: {}, flags: { unplug: true }, hands: [], head: null, land }), [{ kind: 'unplug', arg: false }]);
  assert.deepStrictEqual(run([{ now: 0, props: {}, held: {}, hands: [{ pos: [0.5, 0, 1.4], speed: 3 }] }]).map((x) => x.kind), ['shoo']);
  assert.deepStrictEqual(run([{ now: 0, props: {}, held: {}, head: [0.3, 0, 1.5] }]).map((x) => x.kind), ['shoo']);
  assert.deepStrictEqual(run([{ now: 0, props: {}, held: {}, head: [2, 0, 1.5], hands: [{ pos: [2, 0, 1.4], speed: 3 }] }]), []);
});
