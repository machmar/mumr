// The button (buttons.js): how much of the road it covers, and who can press it: a boulder that rolls over it, any fingertip, a loose block. node --test traps/buttons.test.js
const { test } = require('node:test'), assert = require('node:assert'), K = require('../course.js'), Ru = require('../rules.js'), B = require('./base.js'), M = require('../../../engine/client/index.js'), { t, drop, run, started, hand, rollAt, whereOn, setTrap, buttonOf, TABLE } = require('./testkit.js');
const up = (s, h) => [s.p[0], s.p[1], s.p[2] + h], X = K.C.TRAP;

test('it covers three quarters of the road\'s width, always from one wall on: the one it was let go nearer to', () => {
  assert.strictEqual((2 * X.wide) / K.C.LANE_W, 0.75); const c = K.fitCourse(TABLE, 's'), at = (off) => { const s = K.spotOn(c, 1, c.traps[1][0].at - 0.15, off); return B.buttonAt(c, 1, { i: 0 }, up(s, 0.02)).off; };
  const p = K.fitCourse(TABLE, 'spiral'), bend = p.traps[1].flatMap((x, i) => [0.1, 0.15, 0.2, 0.25].map((d) => [0.02, -0.02].map((off) => B.buttonAt(p, 1, { i }, up(K.spotOn(p, 1, x.at - d, off), 0.02))))); assert.ok(bend.some(([a, b]) => a && b && a.off === b.off), 'in a bend it goes to the inner wall, whichever the hand chose');
  for (const [off, to] of [[0.03, 0.01], [0.002, 0.01], [-0.002, -0.01], [-0.03, -0.01]]) assert.ok(Math.abs(at(off) - to) < 1e-6, `${off}: ${at(off)}`);
});
for (const { id } of K.MAPS) t(`${id}: a boulder along the other wall gets past it, one anywhere else rolls over it, however fast`, () => {
  const ref = started(id); for (const want of [1, -1]) {
    const n = setTrap(ref, 0, 0, 'mouth', 'round', 0.15, 0.01 * want), q = buttonOf(ref, n), x = ref.rules.s.traps[n], side = Math.sign(x.off), c = ref.course, was = ref.before, knob = B.buttonOf(x);
    const pressed = (off, step) => { const b = rollAt(ref, 1, 1, q, 0, 0.1), at = (d) => { const s = K.spotOn(c, 1, x.at + d, off); return up(s, 0.015); }; for (let d = -0.05 + step / 3; d < 0.05; d += step) { b.p = at(d); if (knob.over(ref, 1, [null, { at: at(d - step) }], x, n, 1)) return true; } return false; };
    for (const step of [0.002, 0.03]) { for (const off of [-0.0185, 0, 0.012, 0.025]) assert.ok(pressed(off * side, step), `${id} ${side}: ${off} beside the middle, ${step} a tick`); assert.ok(!pressed(-0.0215 * side, step), `${id} ${side}: along the free wall`); }
    ref.before = was; ref.rules.s.traps.splice(n, 1);
  } drop(ref);
});
t('any fingertip presses it, of either side, and so does a controller\'s tip; not one that is over it, nor an overgrown one, nor one that only stays there', () => {
  const ref = started('s'), n = setTrap(ref, 0, 0, 'mouth'), q = buttonOf(ref, n), x = ref.rules.s.traps[n], shut = () => { x.open = null; }, tip = (id, slot, h, more) => { const [a, b, z] = up(q, h); return [{ ...hand(id, slot, [a - 0.004, b, z], false), ...more }]; }; run(ref, 0.1);
  for (const [id, slot] of [['p0-right', 0], ['p1-left', 1]]) {
    run(ref, 0.3, () => tip(id, slot, 0.03)); assert.strictEqual(x.open, null, 'over it'); run(ref, 0.1, () => tip(id, slot, 0.006)); assert.ok(x.open !== null, id); assert.strictEqual(ref.rules.s.bursts.at(-1).kind, 'press');
    run(ref, 3.5, () => tip(id, slot, 0.006)); assert.strictEqual(x.open, null, 'a finger that stays does not press it again'); run(ref, 0.1, () => tip(id, slot, 0.05)); run(ref, 0.1, () => tip(id, slot, -0.004)); assert.ok(x.open !== null, 'but it does when it comes down again'); shut(); run(ref, 0.1);
  }
  const [a, b, z] = up(q, 0.005), ctrl = { id: 'p1-right', slot: 1, ctrl: true, pinch: false, points: [{ name: 'index', x: a, y: b, z }, { name: 'palm', x: a, y: b, z: z + 0.1 }] }; run(ref, 0.1, () => [ctrl]); assert.ok(x.open !== null, 'a controller'); shut(); run(ref, 0.1);
  const far = K.spotOn(ref.course, 1, x.at, -0.03); run(ref, 0.1, () => [hand('p0-right', 0, up(far, 0.005), false)]); assert.strictEqual(x.open, null, 'beside it');
  ref.rules.numb('p0-right', ref.t); run(ref, 0.1, () => tip('p0-right', 0, 0.005)); assert.strictEqual(x.open, null, 'overgrown');
});
t('the hand that lays it does not press it with that', () => {
  const ref = started('s'), c = ref.course, x = c.traps[1][1], s = K.spotOn(c, 1, x.at - 0.15, 0.01); assert.ok(ref.rules.trap(0, 1, x.p, 'mouth', 'round'));
  run(ref, 1.2, (w) => [hand('p0-right', 0, w < 0.1 ? up(x, 0.01) : w < 0.3 ? up(x, 0.1) : up(s, 0.006), w < 0.7)]); assert.ok(ref.rules.s.traps[0].at !== null, 'it lies there'); assert.strictEqual(ref.rules.s.traps[0].open, null);
});
t('a loose block that is pushed or falls onto it presses it, once; one that flies over it does not', () => {
  const ref = started('s'), n = setTrap(ref, 0, 0, 'chisel'), q = buttonOf(ref, n), x = ref.rules.s.traps[n]; run(ref, 0.1); let id = 900;
  const block = (s, h, v = [0, 0, 0]) => { const size = Ru.BLOCK.loose.slice(), b = { id: id++, kind: 'loose', side: 1, hp: 100, size, free: 0, body: ref.world.add(M.physics.makeBox({ size, density: 4000, p: up(s, h), q: s.q })) }; b.body.v = v; ref.blocks.push(b); return b; };
  let b = block(q, 0.05, q.dir.map((d) => d * 1.5).concat(0.8)); run(ref, 0.05); assert.strictEqual(x.open, null, 'over it'); ref.drop(b);
  b = block(K.spotOn(ref.course, 1, x.at - 0.05, 0.01), 0.0135); run(ref, 0.3); assert.strictEqual(x.open, null, 'beside it'); const s = K.spotOn(ref.course, 1, x.at - 0.05, 0.01); let when = null;
  for (let i = 0; i < 40 && when === null; i++) { b.body.v = [s.dir[0] * 0.15, s.dir[1] * 0.15, s.grade * 0.15]; ref.world.wake(b.body); run(ref, 1 / 60); when = x.open; } assert.ok(when !== null, 'pushed onto it'); ref.drop(b); x.open = null; x.stage = 0; run(ref, 0.2);
  b = block(q, 0.04); run(ref, 0.5); assert.ok(x.open !== null, 'fallen onto it'); x.open = null; x.stage = 0; run(ref, 1); assert.strictEqual(x.open, null, 'lying there it does not press again');
});
for (const { id } of K.MAPS) t(`${id}: wherever the button lies, whoever holds the stick towards the free wall gets past it (in a bend that is the outer one)`, () => {
  const ref = started(id), a = ref.sticks[1]; ref.course.traps[1].forEach((_, i) => { const seen = new Set(); for (const back of [0.07, 0.11, 0.15, 0.19, 0.23, 0.27, 0.3]) for (const want of [1, -1]) {
    if (!B.buttonAt(ref.course, 1, { i }, up(K.spotOn(ref.course, 1, ref.course.traps[1][i].at - back), 0.02))) continue; let bad = 0; const v = [0.6, 1, 1.2], label = []; for (const u of v) {
      const n = setTrap(ref, 0, i, 'mouth', 'round', back, 0.01 * want), x = ref.rules.s.traps[n], side = Math.sign(x.off), key = `${x.at} ${side} ${u}`; if (seen.has(key)) { ref.rules.s.traps.splice(n, 1); continue; } seen.add(key); const b = rollAt(ref, 1, 1, buttonOf(ref, n), 0.06, u * ref.full(1), -0.024 * side); let far = -9;
      for (let j = 0; j < 90 && ref.rolling(1) && far < x.at + 0.03; j++) { const r = K.onRoad(ref.course, 1, b.p), d = r.dir, w = [d[1] * side, -d[0] * side], ax = ref.stickAxes(1); a.tilt = [ax.f, ax.r].map((e) => w[0] * e[0] + w[1] * e[1]); run(ref, 1 / 60); far = whereOn(ref, 1, b); }
      a.tilt = [0, 0]; if (x.open !== null || far < x.at + 0.02) { bad++; label.push(`${u}: ${far} of ${x.at}, side ${side}`); } ref.rules.s.traps.splice(n, 1); ref.breakBoulder(1, 'worn');
    }
    assert.ok(!bad, `${id} ${i}, ${back} before it: ${label.join('; ')}`);
  } }); drop(ref);
});
