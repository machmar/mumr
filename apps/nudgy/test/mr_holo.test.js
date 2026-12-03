const test = require('node:test');
const assert = require('node:assert');
const N = require('../mr/index.js');
const NG = N.mr.netgraph, { Holo, layout, DEF } = N.mr.holo;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const pusher = (T) => (T < 0.1 || T > 0.7 ? [] : [{ id: 'R', points: [{ name: 'index', x: -0.11 + 0.3 * (T - 0.1), y: 0, z: 0.04 }] }]);
const graphOf = (ctrl) => { const sim = new N.mr.Sim({ ctrl }); return { sim, g: NG.build(sim.ctrl) }; };

test('the driving network as a graph: 3 inputs, 12 units, 1 output, their wires, and the live values', () => {
  for (const ctrl of ['int8', 'float']) {
    const { sim, g } = graphOf(ctrl);
    assert.ok(g.ok, ctrl);
    assert.deepStrictEqual([g.I, g.H, g.names], [3, 12, ['speed', 'current', 'set-point']]);
    const by = (k) => g.wires.filter((w) => w.kind === k);
    assert.strictEqual(by('in').length, 36); assert.strictEqual(by('out').length, 12); assert.strictEqual(by('rec').length, NG.REC_SHOWN);
    for (const w of by('in')) assert.ok(w.from < 3 && w.to >= 3 && w.to < 15);
    for (const w of by('out')) assert.ok(w.from >= 3 && w.from < 15 && w.to === 15);
    for (const w of by('rec')) assert.ok(w.from >= 3 && w.from < 15 && w.to >= 3 && w.to < 15 && w.from !== w.to);
    for (const k of ['in', 'rec', 'out']) { const m = by(k).map((w) => w.mag); assert.ok(Math.abs(Math.max(...m) - 1) < 1e-9 && Math.min(...m) >= 0, `${k}: sizes scaled to 0..1`); }
    assert.ok(by('in').some((w) => w.w > 0) && by('in').some((w) => w.w < 0), 'both signs occur');
    // drive it: the live values are the network's own
    let T = 0; for (let k = 0; k < 120; k++) { T += 0.01; sim.advance(0.01, pusher(T)); }
    const v = g.live();
    assert.strictEqual(v.h.length, 12); assert.strictEqual(v.z.length, 12); assert.strictEqual(v.r.length, 12);
    assert.ok(v.h.some((x) => Math.abs(x) > 0.05), 'the units are alive after a push');
    assert.ok(v.h.every((x) => Math.abs(x) <= 1.0001) && v.z.every((x) => x >= 0 && x <= 1.0001) && v.r.every((x) => x >= 0 && x <= 1.0001));
    const own = ctrl === 'int8' ? Array.from(sim.ctrl.net.h, (q) => q / 4096) : Array.from(sim.ctrl.h);
    assert.deepStrictEqual(v.h, own);
    // the output follows from the units and the output wires, as in the network
    const pre = by('out').reduce((s, w) => s + w.w * v.h[w.from - 3], 0);
    assert.ok(Math.sign(Math.tanh(pre)) === Math.sign(sim.last.dutyNN) || Math.abs(sim.last.dutyNN) < 0.2, `output ${sim.last.dutyNN} vs wires ${Math.tanh(pre)}`);
  }
  const t = NG.build(new N.mr.Sim({ ctrl: 'teacher' }).ctrl);
  assert.strictEqual(t.ok, false); assert.ok(/teacher/.test(t.why));
  assert.strictEqual(NG.build({ gru: { type: 'lstm' } }).ok, false);
});

const make = () => { const h = new Holo(graphOf('int8').g); h.place([0, 1.2, -0.6], 0); return h; };
const run = (h, sec, hands) => { let ev = {}; for (let k = 0; k < Math.round(sec * 90); k++) { const e = h.step(1 / 90, typeof hands === 'function' ? hands(k / 90) : hands); for (const key of Object.keys(e)) ev[key] = ev[key] || e[key]; } return ev; };

test('the layout: inputs left, the units on a ring that has depth, the output right; nothing on top of anything', () => {
  const L = layout(3, 12);
  assert.strictEqual(L.length, 16);
  assert.ok(L.slice(0, 3).every((p) => p[0] < -0.4) && L[15][0] > 0.4, 'a metre across');
  const ring = L.slice(3, 15);
  assert.ok(Math.max(...ring.map((p) => p[2])) > 0.16 && Math.min(...ring.map((p) => p[2])) < -0.16, 'the ring comes towards you and goes away');
  assert.ok(Math.max(...ring.map((p) => Math.abs(p[0]))) > 0.10, 'and is turned, so it reads as a ring from the front');
  for (let i = 0; i < 16; i++) for (let j = i + 1; j < 16; j++) assert.ok(dist(L[i], L[j]) > 0.09, `${i} and ${j} are apart`);
  const h = make();
  assert.strictEqual(h.nodes.length, 16); assert.strictEqual(h.wires.length, 36 + 12 + NG.REC_SHOWN);
  assert.deepStrictEqual(h.counts, { out: 0, held: 0, pinned: 0, resets: 0 });
  // turned to face another way, it is the same shape
  const g = make(); g.place([1, 1.2, 0.5], 1.1);
  assert.ok(Math.abs(dist(g.nodes[0].p, g.nodes[15].p) - dist(h.nodes[0].p, h.nodes[15].p)) < 1e-9);
  for (const n of g.nodes) { const l = g.toLocal(n.p); assert.ok(dist(l, n.home) < 1e-9); }
});

test('a hand moving through pushes nodes and wires aside; taken away, they swing back and settle', () => {
  const h = make(), unit = h.nodes[3 + 3], start = unit.p.slice();
  const wire = h.wires.find((w) => w.kind === 'in'), w0 = wire.m.slice();
  // an open hand, a few joints high and deep, sweeps through the top of the ring from the right to the left
  const fist = (t) => { const x = 0.3 - 0.6 * t; return [{ id: 'right', pinch: false, gap: 0.1, tips: [0, 1], at: [x, 1.44, -0.6], pts: [-0.04, -0.02, 0, 0.02, 0.04].flatMap((dy) => [-0.15, -0.1, -0.05, 0, 0.05, 0.1, 0.15].map((dz) => [x, 1.44 + dy, -0.6 + dz])) }]; };
  let most = 0, wireMost = 0;
  for (let k = 0; k < 90; k++) {
    h.step(1 / 90, fist(k / 90));
    most = Math.max(most, h.counts.out); wireMost = Math.max(wireMost, dist(wire.m, w0));
    for (const n of h.nodes) for (const q of fist(k / 90)[0].pts) assert.ok(dist(n.p, q) > n.r + DEF.rHand - 1e-6, 'no node is left inside the hand');
  }
  assert.ok(most >= 3, `several nodes were pushed out of place: ${most}`);
  // hand gone: after a moment they are still swinging, after three seconds everything is home again
  run(h, 0.15, []);
  assert.ok(h.nodes.some((n) => Math.hypot(...n.v) > 0.02), 'still swinging');
  run(h, 3, []);
  assert.strictEqual(h.counts.out, 0);
  assert.ok(dist(unit.p, start) < 0.002 && dist(wire.m, w0) < 0.003, 'back where they were');
  assert.ok(h.nodes.every((n) => !n.pinned), 'pushing pins nothing');
  assert.ok(wireMost >= 0 && Number.isFinite(wireMost));
});

test('a pinched node comes with the hand and stays where it is let go; fingers closing for the pinch do not shove it away', () => {
  const h = make(), n = h.nodes[3], p0 = n.p.slice();
  const hand = (at, pinch, gap) => [{ id: 'left', pinch, gap, at, tips: [0, 1], pts: [[at[0] - gap / 2, at[1], at[2]], [at[0] + gap / 2, at[1], at[2]]] }];
  // thumb and index close onto the node from both sides: it must still be there when they meet
  for (let k = 0; k <= 30; k++) h.step(1 / 90, hand(p0, false, 0.06 - 0.05 * k / 30));
  assert.ok(dist(n.p, p0) < 0.004, `it did not squirt away: ${dist(n.p, p0)}`);
  let ev = h.step(1 / 90, hand(p0, true, 0.01));
  assert.ok(ev.grabbed); assert.strictEqual(n.held, 'left'); assert.strictEqual(h.counts.held, 1);
  // carried 25 cm up and to the side
  const to = [p0[0] + 0.15, p0[1] + 0.2, p0[2] + 0.05];
  for (let k = 1; k <= 45; k++) h.step(1 / 90, hand([0, 1, 2].map((a) => p0[a] + (to[a] - p0[a]) * k / 45), true, 0.01));
  assert.ok(dist(n.p, to) < 1e-9, 'it is where the pinch is');
  const w = h.wires.find((q) => q.a === 3 || q.b === 3), other = h.nodes[w.a === 3 ? w.b : w.a];
  run(h, 1, hand(to, true, 0.01));
  assert.ok(dist(w.m, [0, 1, 2].map((a) => (n.p[a] + other.p[a]) / 2)) < 0.01, 'its wires stretched after it');
  ev = h.step(1 / 90, hand(to, false, 0.05));
  assert.ok(ev.released); assert.strictEqual(n.held, null); assert.ok(n.pinned);
  run(h, 3, []);
  assert.ok(dist(n.p, to) < 0.002, `it stays where it was left: ${dist(n.p, to)}`);
  assert.deepStrictEqual([h.counts.out, h.counts.pinned], [0, 1]);
  // a pinch in the air far from any node takes nothing
  ev = h.step(1 / 90, hand([0.6, 1.9, -0.6], true, 0.01));
  assert.ok(!ev.grabbed); h.step(1 / 90, hand([0.6, 1.9, -0.6], false, 0.05));
  // the reset node puts it back
  ev = h.step(1 / 90, hand(h.resetAt, true, 0.01));
  assert.ok(ev.reset && !n.pinned); h.step(1 / 90, hand(h.resetAt, false, 0.05));
  run(h, 3, []);
  assert.ok(dist(n.p, p0) < 0.002, 'home again'); assert.strictEqual(h.counts.resets, 1);
});

test('the bar under it carries all of it, a pinned node included; a hand that tracking loses lets go', () => {
  const h = make();
  h.nodes[5].home = [0.1, 0.25, 0.1]; h.nodes[5].pinned = true; h.settle();
  const before = h.nodes.map((n) => n.p.slice()), bar = h.handleAt;
  const hand = (at, pinch) => [{ id: 'right', pinch, gap: pinch ? 0.01 : 0.08, at, tips: null, pts: [] }];
  assert.ok(h.step(1 / 90, hand(bar, true)).grabbed);
  for (let k = 1; k <= 60; k++) h.step(1 / 90, hand([bar[0] + 0.4 * k / 60, bar[1] - 0.1 * k / 60, bar[2] + 0.3 * k / 60], true));
  assert.ok(h.step(1 / 90, hand([bar[0] + 0.4, bar[1] - 0.1, bar[2] + 0.3], false)).released);
  run(h, 1, []);
  h.nodes.forEach((n, i) => assert.ok(dist(n.p, [before[i][0] + 0.4, before[i][1] - 0.1, before[i][2] + 0.3]) < 0.003, `node ${i} moved with it`));
  assert.ok(Math.abs(h.anchor.x - 0.4) < 1e-9 && Math.abs(h.anchor.y - 1.1) < 1e-9);
  // holding a node when the hand disappears: it stays there, pinned
  const n = h.nodes[8], at = n.p.slice();
  h.step(1 / 90, [{ id: 'left', pinch: true, gap: 0.01, at, tips: null, pts: [] }]);
  assert.strictEqual(n.held, 'left');
  h.step(1 / 90, [{ id: 'left', pinch: true, gap: 0.01, at: [at[0], at[1] + 0.1, at[2]], tips: null, pts: [] }]);
  h.step(1 / 90, []);
  assert.strictEqual(n.held, null); assert.ok(n.pinned);
  run(h, 2, []);
  assert.ok(dist(n.p, [at[0], at[1] + 0.1, at[2]]) < 0.002);
  assert.ok(h.touched(n.p) === 8 && h.touched([9, 9, 9]) === -1);
});

test('carried by the bar, it turns about the hand as the hand turns', () => {
  const h = make(), bar = h.handleAt, yaw0 = h.anchor.yaw;
  // a hand whose wrist (joint 0) is 10 cm behind the pinch and middle knuckle (11) 3 cm behind it, pointing along `dir` (XR x, z)
  const hand = (at, dir, pinch) => {
    const pts = Array.from({ length: 25 }, () => at.slice());
    pts[0] = [at[0] - 0.10 * dir[0], at[1], at[2] - 0.10 * dir[1]]; pts[11] = [at[0] - 0.03 * dir[0], at[1], at[2] - 0.03 * dir[1]];
    return [{ id: 'right', pinch, gap: pinch ? 0.01 : 0.08, at, tips: [4, 9], pts }];
  };
  const out = h.nodes.map((n) => [n.p[0] - bar[0], n.p[1] - bar[1], n.p[2] - bar[2]]);
  assert.ok(h.step(1 / 90, hand(bar, [0, -1], true)).grabbed);              // pointing away from you (XR -z)
  for (let k = 1; k <= 45; k++) { const a = Math.PI / 2 * k / 45; h.step(1 / 90, hand(bar, [-Math.sin(a), -Math.cos(a)], true)); }  // turned a quarter to the left
  assert.ok(Math.abs(wrapA(h.anchor.yaw - yaw0 - Math.PI / 2)) < 0.02, `turned ${(h.anchor.yaw - yaw0).toFixed(3)} rad`);
  h.step(1 / 90, hand(bar, [-1, 0], false));
  run(h, 1, []);
  // every node turned a quarter about the bar: (x, z) -> (z, -x)
  h.nodes.forEach((n, i) => { const o = out[i], want = [bar[0] + o[2], bar[1] + o[1], bar[2] - o[0]]; assert.ok(dist(n.p, want) < 0.01, `node ${i} at ${n.p.map((v) => v.toFixed(3))}, want ${want.map((v) => v.toFixed(3))}`); });
});
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
