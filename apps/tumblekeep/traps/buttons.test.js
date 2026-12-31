// The button (buttons.js): how much of the road it covers, and who can press it: a boulder that rolls over it, any fingertip, a loose block. node --test traps/buttons.test.js
const { test } = require('node:test'), assert = require('node:assert'), K = require('../course.js'), Ru = require('../rules.js'), B = require('./base.js'), M = require('../../../engine/client/index.js'), { t, drop, run, started, hand, rollAt, whereOn, setTrap, buttonOf, TABLE } = require('./testkit.js');
const up = (s, h) => [s.p[0], s.p[1], s.p[2] + h], X = K.C.TRAP;

test('it is round, two thirds of the road across, and lies where it is let go, anywhere across the road, never over its edge', () => {
  assert.ok(Math.abs(2 * X.button - (2 / 3) * K.C.LANE_W) < 1e-4); assert.ok(Ru.BLOCK.button[0] === Ru.BLOCK.button[1] && Ru.BLOCK.button[0] < 2 * X.button); const c = K.fitCourse(TABLE, 's'), at = (off) => { const s = K.spotOn(c, 1, c.traps[1][1].at - 0.15, off); return B.buttonAt(c, 1, { i: 1 }, up(s, 0.02)).off; };
  for (const [off, to] of [[0.035, 0.0133], [0.012, 0.012], [0, 0], [-0.002, -0.002], [-0.035, -0.0133]]) assert.ok(Math.abs(at(off) - to) < 2e-4, `${off}: ${at(off)}`);
  const p = B.buttonOf({}).loose(require('../land.js').tools).stone.p, wide = [0, 1].map((j) => { const v = p.filter((_, i) => i % 3 === j); return Math.max(...v) - Math.min(...v); }); for (const w of wide) assert.ok(Math.abs(w - 2 * X.button) < 0.001, `a circle: ${wide}`);
});
for (const { id } of K.MAPS) test(`${id}: on every table size it slides along its road only, wherever the hand is, up to 30 cm before its trap, without a jump`, () => {
  const { l, w } = K.minTable(id); for (const [hx, hy] of [[l / 2, w / 2], [0.7, 0.35], [0.9, 0.45]].filter(([a, b]) => 2 * a >= l && 2 * b >= w)) { const c = K.fitCourse({ ...TABLE, hx, hy }, id); for (const k of [0, 1]) c.traps[k].forEach((x, i) => {
    const label = `${id} ${hx} ${k} ${i}`; let at = x.at, last = null; for (let d = 0; d <= 0.36; d += 0.004) {
      const off = 0.03 * Math.sin(d * 40), s = K.spotOn(c, k, x.at - Math.min(d, 0.3), off), gap = (v) => Math.hypot(v[0] - s.p[0], v[1] - s.p[1]); let q = null, to = null;
      for (let tick = 0; tick < 5; tick++) { to = B.slideTo(c, k, { i }, up(s, 0.12), at); q = K.spotOn(c, k, to.at, to.off); at = to.at; if (last) assert.ok(Math.hypot(...q.p.map((v, j) => v - last[j])) < 0.03, `${label}: a jump at ${d}`); last = q.p; }
      assert.ok(x.at - at > -1e-9 && x.at - at <= 0.3 + 1e-9 && Math.abs(to.off) <= 0.0133 + 1e-9, label); assert.ok(gap(q.p) < Math.max(0, Math.abs(off) - 0.0133) + 0.004, `${label}: ${gap(q.p)} from the hand at ${d}, ${off}`);
    }
    let long = 0; for (let d = 0; d < 60; d++) { const [a, b] = [d, d + 1].map((n) => K.spotOn(c, k, x.at - n * 0.005).p); long += Math.hypot(...a.map((v, j) => v - b[j])); } assert.ok(Math.abs(long - 0.3) < 0.01, `${label}: 30 cm of road are ${long} m`);
    const e = K.spotOn(c, k, x.at - 0.3), back = e.p.map((v, j) => v - (e.dir[j] || 0) * 0.02), far = B.slideTo(c, k, { i }, back, x.at - 0.29); assert.ok(x.at - far.at <= 0.3 + 1e-9 && x.at - far.at > 0.29, `${label}: ${x.at - far.at}`);
  }); }
});
for (const { id } of K.MAPS) t(`${id}: a boulder whose middle comes over it presses it, one beside it does not, however fast, wherever across the road it lies`, () => {
  const ref = started(id); for (const want of [0, 0.0133, -0.0133]) {
    const n = setTrap(ref, 0, id === 's' ? 1 : 0, 'mouth', 'round', 0.15, want), q = buttonOf(ref, n), x = ref.rules.s.traps[n], c = ref.course, was = ref.before, knob = B.buttonOf(x); assert.ok(Math.abs(x.off - want) < 0.002, `${id}: ${x.off}`);
    const pressed = (off, step) => { const b = rollAt(ref, 1, 1, q, 0, 0.1), at = (d) => { const s = K.spotOn(c, 1, x.at + d, off); return up(s, 0.015); }; for (let d = -0.05 + step / 3; d < 0.05; d += step) { b.p = at(d); if (knob.over(ref, 1, [null, { at: at(d - step) }], x, n, 1)) return true; } return false; };
    for (const step of [0.002, 0.03]) for (const off of [-0.028, -0.025, -0.015, -0.012, 0.003, 0.012, 0.015, 0.025, 0.028]) assert.strictEqual(pressed(off, step), Math.abs(off - x.off) < X.button, `${id}: ${off} beside the middle, the button at ${x.off}, ${step} a tick`);
    ref.before = was; ref.rules.s.traps.splice(n, 1);
  } drop(ref);
});
t('any fingertip presses it, of either side, and so does a controller\'s tip; not one that is over it, nor an overgrown one, nor one that only stays there', () => {
  const ref = started('s'), n = setTrap(ref, 0, 1, 'mouth'), q = buttonOf(ref, n), x = ref.rules.s.traps[n], shut = () => { x.open = null; }, tip = (id, slot, h, more) => { const [a, b, z] = up(q, h); return [{ ...hand(id, slot, [a - 0.004, b, z], false), ...more }]; }; run(ref, 0.1);
  for (const [id, slot] of [['p0-right', 0], ['p1-left', 1]]) {
    run(ref, 0.3, () => tip(id, slot, 0.03)); assert.strictEqual(x.open, null, 'over it'); run(ref, 0.1, () => tip(id, slot, 0.006)); assert.ok(x.open !== null, id); assert.strictEqual(ref.rules.s.bursts.at(-1).kind, 'press');
    run(ref, 3.5, () => tip(id, slot, 0.006)); assert.strictEqual(x.open, null, 'a finger that stays does not press it again'); run(ref, 0.1, () => tip(id, slot, 0.05)); run(ref, 0.1, () => tip(id, slot, -0.004)); assert.ok(x.open !== null, 'but it does when it comes down again'); shut(); run(ref, 0.1);
  }
  const [a, b, z] = up(q, 0.005), ctrl = { id: 'p1-right', slot: 1, ctrl: true, pinch: false, points: [{ name: 'index', x: a, y: b, z }, { name: 'palm', x: a, y: b, z: z + 0.1 }] }; run(ref, 0.1, () => [ctrl]); assert.ok(x.open !== null, 'a controller'); shut(); run(ref, 0.1);
  const far = K.spotOn(ref.course, 1, x.at, x.off - 0.033); run(ref, 0.1, () => [hand('p0-right', 0, up(far, 0.005), false)]); assert.strictEqual(x.open, null, 'beside it');
  ref.rules.numb('p0-right', ref.t); run(ref, 0.1, () => tip('p0-right', 0, 0.005)); assert.strictEqual(x.open, null, 'overgrown');
});
t('the hand that lays it does not press it with that', () => {
  const ref = started('s'), c = ref.course, x = c.traps[1][1], s = K.spotOn(c, 1, x.at - 0.15, 0.01); assert.ok(ref.rules.trap(0, 1, x.p, 'mouth', 'round'));
  run(ref, 1.2, (w) => [hand('p0-right', 0, w < 0.1 ? up(x, 0.01) : up(s, 0.006), w < 0.7)]); assert.ok(ref.rules.s.traps[0].at !== null, 'it lies there'); assert.strictEqual(ref.rules.s.traps[0].open, null);
});
t('a loose block that is pushed or falls onto it presses it, once; one that flies over it does not', () => {
  const ref = started('s'), n = setTrap(ref, 0, 1, 'chisel'), q = buttonOf(ref, n), x = ref.rules.s.traps[n]; run(ref, 0.1); let id = 900;
  const block = (s, h, v = [0, 0, 0]) => { const size = Ru.BLOCK.loose.slice(), b = { id: id++, kind: 'loose', side: 1, hp: 100, size, free: 0, body: ref.world.add(M.physics.makeBox({ size, density: 4000, p: up(s, h), q: s.q })) }; b.body.v = v; ref.blocks.push(b); return b; };
  let b = block(q, 0.05, q.dir.map((d) => d * 1.5).concat(0.8)); run(ref, 0.05); assert.strictEqual(x.open, null, 'over it'); ref.drop(b);
  b = block(K.spotOn(ref.course, 1, x.at - 0.05, x.off), 0.0135); run(ref, 0.3); assert.strictEqual(x.open, null, 'beside it'); const s = K.spotOn(ref.course, 1, x.at - 0.05, x.off); let when = null;
  for (let i = 0; i < 40 && when === null; i++) { b.body.v = [s.dir[0] * 0.15, s.dir[1] * 0.15, s.grade * 0.15]; ref.world.wake(b.body); run(ref, 1 / 60); when = x.open; } assert.ok(when !== null, 'pushed onto it'); ref.drop(b); x.open = null; x.stage = 0; run(ref, 0.2);
  b = block(q, 0.04); run(ref, 0.5); assert.ok(x.open !== null, 'fallen onto it'); x.open = null; x.stage = 0; run(ref, 1); assert.strictEqual(x.open, null, 'lying there it does not press again');
});
