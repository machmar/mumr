// The stand with the tunnels where a side chooses its trap (selector.js), on Jolt with pretend hands.
const assert = require('node:assert'), K = require('./course.js'), N = require('./net.js'), Ru = require('./rules.js'), B = require('./traps/base.js'), { CAROUSEL, carouselPose } = require('./carousel.js'), { cannotBuy } = require('./selector.js'), { t, run, hand, started } = require('./traps/testkit.js');
const n = Ru.ROW.length, off = (ref, k, right, up = 0) => { const p = ref.trayAt(k, 'trap'), a = ref.course.shelves[k].yaw; return [p[0] + Math.sin(a) * right, p[1] - Math.cos(a) * right, p[2] + up]; };      // (right: to the player's right)
// slot k's right hand pinches on side j's stand and goes `right` m that way in `secs`, stays there for `rest` s, and lets go
const drag = (ref, k, right, { j = k, secs = 0.3, rest = 0.4, up = 0 } = {}) => run(ref, secs + rest + 0.1, (s) => { const f = Math.min(1, Math.max(0, (s - 0.05) / secs)); return [hand(`p${k}-right`, k, off(ref, j, right * f, up * f), s < secs + rest)]; });
const turn = (ref, k) => ref.pack().items.find((x) => x.kind === N.KIND.spin && x.side === k).p[0], on = (ref, k) => ((Math.round(turn(ref, k)) % n) + n) % n;

t('pinched and pushed sideways the row of traps goes with the hand, one a slot, and snaps; the one on the stand is that side\'s choice, and everybody is sent the same turn', () => {
  const ref = started('s'); run(ref, 0.1); assert.deepStrictEqual([on(ref, 0), on(ref, 1)], [0, 0]);
  drag(ref, 0, CAROUSEL.SLOT); run(ref, 1.5); assert.strictEqual(on(ref, 0), 1 % n); assert.strictEqual(ref.rules.s.pick[0].trap, 1 % n); assert.strictEqual(ref.rules.s.pick[1].trap, 0); assert.ok(Math.abs(turn(ref, 0) - Math.round(turn(ref, 0))) < 1e-6, 'it lies still');
  drag(ref, 1, -CAROUSEL.SLOT * 0.8, { j: 0 }); run(ref, 1.5); assert.strictEqual(on(ref, 0), 0, 'any hand, also back'); drag(ref, 0, CAROUSEL.SLOT * 0.3); run(ref, 1.5); assert.strictEqual(on(ref, 0), 0, 'a little push falls back');
  assert.strictEqual(ref.blocks.length, 0); assert.strictEqual(ref.rules.s.traps.length, 0);
});
t('the trap on the stand goes with the hand: to the player\'s right when that goes right', () => {
  const ref = started('s'); let seen = null; run(ref, 0.5, (s) => { if (s > 0.4) seen = turn(ref, 0); return [hand('p0-right', 0, off(ref, 0, s < 0.1 ? 0 : 0.02), true)]; }); const p = carouselPose(0, seen, 3).p; assert.ok(p[1] < -0.01, `${p}`);
});
t('a flick lets it spin on by itself, the harder the further', () => {
  const far = [0.15, 0.9].map((v) => { const ref = started('s'), w = 0.12; run(ref, 0.05); const a = turn(ref, 0); run(ref, 0.05 + w, (s) => [hand('p0-right', 0, off(ref, 0, Math.max(0, s - 0.05) * v), true)]); run(ref, 3); return turn(ref, 0) - a; });
  assert.ok(far[1] >= far[0] + 2, `${far}`); assert.ok(far.every((x) => Math.abs(x - Math.round(x)) < 1e-6));
});
t('lifted off the stand it is bought, the kind that stood there; without the gold, or with every place taken, it stays', () => {
  const ref = started('s'), lift = (up = 0.12) => { let kind = null; run(ref, 0.5, (s) => { const b = ref.blocks.find((x) => x.kind === 'trap'); if (b) kind = B.TRAPS[b.n]; return [hand('p0-right', 0, off(ref, 0, 0, s < 0.1 ? 0 : up), s < 0.45)]; }); run(ref, 0.2); return kind; }, cost = Ru.T.COST[B.TRAPS[1 % n]];
  assert.strictEqual(lift(), null); assert.match(ref.rules.s.say, /gold/);
  ref.rules.s.gold[0] = cost + 5; drag(ref, 0, CAROUSEL.SLOT); run(ref, 1.5); assert.strictEqual(lift(0.01), null, 'not at the first twitch'); assert.strictEqual(lift(), B.TRAPS[1 % n]); assert.ok(ref.rules.s.gold[0] >= cost, 'let go in the air it is paid back'); assert.strictEqual(on(ref, 0), 1 % n);
  ref.course.traps[1].forEach((x, i) => ref.rules.trap(0, i, x.p)); ref.rules.s.gold[0] = cost + 5; assert.strictEqual(lift(), null); assert.ok(ref.rules.s.gold[0] >= cost);
});
t('the trunk and the moss bed come round with the traps, each at its own price', () => {
  assert.deepStrictEqual(Ru.ROW.slice(0, B.TRAPS.length), B.TRAPS); const ref = started('s'); ref.rules.set('trickle', 0);
  for (const kind of ['moss', 'trunk']) {
    const i = Ru.ROW.indexOf(kind); while (on(ref, 0) !== i) { drag(ref, 0, -CAROUSEL.SLOT); run(ref, 1.5); } assert.strictEqual(on(ref, 0), i); const lift = (gold) => { ref.rules.s.gold[0] = gold; let got = null; run(ref, 0.5, (s) => { if (ref.blocks.length) got = [ref.blocks[0].kind, ref.rules.s.gold[0]]; return [hand('p0-right', 0, off(ref, 0, 0, s < 0.1 ? 0 : 0.12), s < 0.45)]; }); run(ref, 0.2); return got; }, cost = Ru.T.COST[kind];
    assert.strictEqual(lift(cost - 5), null); assert.ok(ref.rules.s.say.includes(`${Ru.NAMES[kind]} (${cost})`), ref.rules.s.say); assert.deepStrictEqual(lift(cost + 5), [kind, 5]); assert.strictEqual(ref.rules.s.gold[0], cost + 5); assert.strictEqual(ref.blocks.length, 0);
  }
});
t('a new match begins with the first one again; without the map\'s features there is no stand', () => {
  const ref = started('s'); drag(ref, 0, CAROUSEL.SLOT); run(ref, 1.5); ref.rules.s.pick = [{ trap: 0, button: 0 }, { trap: 0, button: 0 }]; run(ref, 0.1); assert.strictEqual(on(ref, 0), 0);
  ref.course.traps = []; run(ref, 0.1); assert.ok(!ref.pack().items.some((x) => x.kind === N.KIND.spin));
});
t('what a side cannot pay for goes dark, every kind at its own price, wherever it is in the row; the other side\'s gold does not matter; it lights up again with the gold', () => {
  const ref = started('s'), s = ref.rules.s, dark = (k) => Ru.ROW.filter((_, i) => cannotBuy(s, ref.course, ref.pack().items, k, i)), dearer = (gold) => Ru.ROW.filter((_, i) => Ru.T.COST[Ru.ROW[i]] > gold); s.gold = [0, 1000];
  assert.deepStrictEqual(dark(0), Ru.ROW); assert.deepStrictEqual(dark(1), []); for (const gold of [15, 40, 74, 75, 80, 149]) { s.gold[0] = gold; assert.deepStrictEqual(dark(0), dearer(gold)); assert.strictEqual(dark(0).includes('mouth'), gold < 75); assert.ok(dark(0).includes('road') && dark(0).includes('chisel')); } s.gold[0] = Ru.T.COST.road; assert.deepStrictEqual(dark(0), []);
  ref.course.traps[1].forEach((x, i) => ref.rules.trap(0, i, x.p)); assert.deepStrictEqual(dark(0), B.TRAPS, 'no place is left'); assert.deepStrictEqual(dark(1), []);
});
