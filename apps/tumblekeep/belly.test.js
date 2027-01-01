// The switchbacks' big drop and the giant's belly (belly.js): the road's shape, what may be put there, and the host's part, on Jolt with a pretend clock.
const { test, before } = require('node:test');
const assert = require('node:assert');
const M = require('../../engine/client/index.js'), jolt = require('../../engine/client/physics-jolt.js');
const K = require('./course.js'), Be = require('./belly.js'), Ru = require('./rules.js'), N = require('./net.js'), { Referee } = require('./referee.js');
before(() => jolt.load());
const SIZES = [[1.2, 0.6], [1.4, 0.7], [1.8, 0.7], [1.4, 1], [2.4, 0.8], [2.4, 1.2]], table = (l, w) => ({ cx: 0.3, cy: -0.2, hx: l / 2, hy: w / 2, ang: 0.4, z: 0.7 });
const all = (f) => { for (const [l, w] of SIZES) for (const h of [1, 0.5, 1.5]) f(K.fitCourse(table(l, w), 'switchbacks', h), `${l} x ${w}, height ${h}`); };
const made = [];
function match(l = 1.4, w = 0.7, height = 1) {
  const planes = [M.room.tablePlane(table(l, w))], session = { peers: new Map([[0, {}], [1, {}]]), doc: {}, emit() {} }, ref = new Referee({ Engine: M.physics.JoltWorld, session, room: { local: () => ({ planes }) }, life: () => {} }); made.push(ref);
  ref.step(1 / 60, 16, []); ref.command('map', { id: 'switchbacks' }); while (ref.rules.s.set.height !== height) ref.command('set', { id: 'height' });
  ref.command('page', { id: 'tables' }); ref.command('table', { id: M.room.tables(ref.realRoom(), K.minTable('switchbacks')).find((x) => x.ok).id }); assert.ok(ref.command('start')); return ref;
}
let clock = 0; const tick = (ref) => { clock += 1000 / 60; ref.step(1 / 60, clock, []); };
// side k's boulder rolls from `at` (m along its lane), `off` beside its middle, at `u` (1: as fast as rolling the whole course down) -> the boulder
function put(ref, k, at, off = 0, u = 0.5) {
  ref.rules.s.boulders[k].since = -1e3; tick(ref); assert.ok(ref.rules.launch(k, ref.t)); const b = ref.boulderBody(k), s = K.spotOn(ref.course, k, at, off), v = u * ref.full(k);
  b.p = [s.p[0], s.p[1], s.p[2] + b.ball + 0.0005]; b.v = [s.dir[0] * v, s.dir[1] * v, s.grade * v]; b.w = [-b.v[1] / b.ball, b.v[0] / b.ball, 0]; ref.world.keepAwake(b, true); ref.world.wake(b); return b;      // (awake, as the flick keeps it)
}
const t = (name, f) => test(name, () => { try { f(); } finally { made.splice(0).forEach((x) => x.destroy()); } });

test('the road breaks off once, by a third of the height, and is nearly flat over the sleeping belly; with the map features off it is one even slope', () => {
  all((c, what) => c.lanes.forEach((l, k) => {
    const D = c.drops[k], B = c.bellies[k], z = (d) => K.along(l.main, l.cumMain, d)[2]; assert.ok(D && B, what); assert.ok(Math.abs(z(D.lip) - z(D.foot) - c.rise / 3) < 1e-6, what);
    assert.ok(D.land + 0.02 < B.from, `${what}: room between the landing and the belly`); for (let i = 1; i < l.main.length; i++) assert.ok(l.main[i][2] < l.main[i - 1][2], `${what}: always downhill`);
    const g = (a, b) => (z(a) - z(b)) / (b - a); assert.ok(g(B.from, B.to) < 0.5 * g(D.foot, B.from), what); assert.ok(Math.abs(l.main[0][2] - 0.7 - c.rise) < 1e-9 && Math.abs(l.main.at(-1)[2] - 0.7) < 1e-9, what);
  }));
  const c = K.fitCourse(table(1.4, 0.7), 'switchbacks', 1, false), l = c.lanes[0]; assert.ok(!c.drops.length && !c.bellies.length);
  for (let i = 1; i < l.main.length; i++) assert.ok(Math.abs((l.main[i - 1][2] - l.main[i][2]) / Math.hypot(l.main[i][0] - l.main[i - 1][0], l.main[i][1] - l.main[i - 1][1]) - 0.15) < 0.002);
  assert.ok(!K.fitCourse(table(1.4, 0.7), 's').drops.length, 'no other map has them');
});
test('nothing is set down under the drop or on the belly: no trap, no gold, no block that takes root', () => {
  all((c, what) => { assert.strictEqual(c.traps[0].length, 3, what); for (const k of [0, 1]) for (const x of c.traps[k]) for (const s of [x, x.out]) assert.ok(!Be.shut(c, k, s.at, K.C.TRAP.r - 0.002), what); });
  const c = K.fitCourse(table(1.4, 0.7), 'switchbacks'), D = c.drops[0], B = c.bellies[0], kind = (x) => Ru.placeBlock(c, 1, 'fixed', K.along(c.lanes[0].main, c.lanes[0].cumMain, x), 0.4, null);
  for (const x of [D.lip, D.foot + 0.05, B.from, (B.from + B.to) / 2, B.to]) assert.strictEqual(kind(x).why, 'belly', `${x}`); assert.ok(kind((D.land + B.from) / 2).ok, 'between them'); assert.ok(kind(B.to + 0.1).ok, 'behind it');
  let seed = 7; const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 400; i++) { const p = Ru.goldSpot(c, 0, random); assert.ok(p && !Be.shut(c, 0, K.locate(c, 0, p).at)); }
});
t('a straight landing lets the giant sleep; one that touches the tall stones wakes it, and its belly is up before the boulder is there', () => {
  for (const [l, w] of [[1.2, 0.6], [1.4, 0.7], [2.4, 1.2]]) for (const k of [0, 1]) for (const u of [0.35, 0.6, 1]) for (const off of [0, 0.0245]) {
    const ref = match(l, w), c = ref.course, D = c.drops[k], B = c.bellies[k], b = put(ref, k, D.lip - 0.03, off, u); let at = null;
    for (let i = 0; i < 600; i++) { tick(ref); at = ref.spot(k, b.p); if (at.at > B.from) break; }
    assert.ok(at.at > B.from, 'it gets there'); assert.strictEqual(ref.rules.s.boulders[k].hp, 100, 'the landing costs nothing'); const what = `${l} x ${w}, side ${k}, ${u} u, ${off}`;
    assert.ok(ref.bellies.up[1 - k] === 0, 'the other one sleeps'); if (off) assert.ok(ref.bellies.up[k] > 0.35, `${what}: ${ref.bellies.up[k]}`); else assert.strictEqual(ref.bellies.up[k], 0, what); made.pop().destroy();
  }
});
// side 0's boulder goes over the edge at `u`, turned `turn` to the left, `off` beside the middle; nobody steers, and the giant sleeps on -> 'road' (it lands and stays on the same road), 'other' (on the other side's, which leads to its own gate), 'own gate', 'lost', 'stuck'
function over(ref, u, turn, off = 0) {
  const D = ref.course.drops[0], full = ref.full(0); ref.clearSide(0); ref.rules.s.boulders[0] = ref.rules._boulder(ref.t); ref.rules.s.gates = [100, 100]; ref.bellies.left[0] = ref.bellies.t[0] = 0;
  const b = put(ref, 0, D.lip - 0.004, off, u), s = K.spotOn(ref.course, 0, D.lip - 0.004, off), [x, y] = s.dir, v = u * full; b.v = [(x * Math.cos(turn) - y * Math.sin(turn)) * v, (y * Math.cos(turn) + x * Math.sin(turn)) * v, s.grade * v]; b.w = [-b.v[1] / b.ball, b.v[0] / b.ball, 0]; let on = 0, last = '';
  for (let i = 0; i < 60 * 8; i++) { ref.bellies.left[0] = 0; tick(ref); if (ref.boulders[0] !== b) return ref.breaks.at(-1).why === 'lost' ? 'lost' : ref.rules.s.gates[0] < 100 ? 'own gate' : 'road'; const at = ref.spot(0, b.p), is = at.d > 0.04 || Math.abs(b.p[2] - b.ball - at.z) > 0.004 || (at.own && at.at < D.foot) ? '' : at.own ? 'road' : 'other'; on = is && is === last ? on + 1 : 0; last = is; if (on > 15) return is; }
  return 'stuck';
}
for (const [l, w, h] of [[1.2, 0.6, 1], [1.4, 0.7, 0.5], [1.4, 0.7, 1], [2.4, 1.2, 1]]) t(`${l} x ${w}, height ${h}: fairly straight at a sensible speed a boulder lands at the foot of the edge; crooked or far too fast it falls for real, mostly off the table or onto the road to its own gate`, () => {
  const ref = match(l, w, h), seen = {}; let bad = 0, wrong = 0; for (const [u, turn, off] of [[0.3, 0, 0], [0.6, 0.15, 0], [0.9, -0.15, 0.01], [1.3, 0, 0.0245], [1.2, 0.08, -0.02]]) assert.strictEqual(over(ref, u, turn, off), 'road', `${u} u, ${turn}, ${off}`);
  for (const how of [[1.2, 0.5], [1.2, -0.5], [1, 0.7], [1, -0.7], [1.6, 0.2], [1.6, -0.2], [2.5, 0.12], [2.5, -0.12]]) { const is = over(ref, ...how); assert.ok(is !== 'stuck', `${how}`); bad++; if (is !== 'road') wrong++; seen[is] = (seen[is] || 0) + 1; } assert.ok(wrong >= bad / 2, `${wrong} of ${bad}: ${JSON.stringify(seen)}`);      // (half on a low course, whose edge is only 6 cm high; elsewhere more)
});
t('in the air after a bad jump it falls as a hard-flicked boulder does: it does not float', () => {
  const ref = match(), D = ref.course.drops[0]; over(ref, 1.2, 0.6); ref.clearSide(0); ref.rules.s.boulders[0] = ref.rules._boulder(ref.t); const b = put(ref, 0, D.lip - 0.002, 0, 1.2), d = K.spotOn(ref.course, 0, D.lip, 0).dir, v = 1.2 * ref.full(0); b.v = [(d[0] - 0.6 * d[1]) * v * 0.86, (d[1] + 0.6 * d[0]) * v * 0.86, 0]; let n = 0;
  for (let i = 0; i < 12; i++) { const z = b.v[2]; tick(ref); if (i > 1 && i < 10 && Math.abs(z - b.v[2] - (0.3 * 9.81) / 60) < 0.002) n++; } assert.ok(n >= 7, `${n} of 8 steps`);
});
t('on every table and course height a boulder nobody steers goes over the edge well, whatever its weight', () => {
  for (const [l, w] of SIZES) for (const h of [1, 0.5, 1.5]) { const ref = match(l, w, h), D = ref.course.drops[0]; for (const heavy of [7, 22]) { ref.clearSide(0); ref.rules.s.boulders[0] = ref.rules._boulder(ref.t); ref.rules.s.set.weight = ref.rules.s.boulders[0].weight = heavy; const b = put(ref, 0, D.lip - 0.1, 0, 0.55), what = `${l} x ${w}, height ${h}, ${heavy}`; let at = null; for (let i = 0; i < 60 * 12; i++) { tick(ref); assert.ok(ref.boulders[0] === b && !b.leapt, `${what}: it fell`); at = ref.spot(0, b.p); if (at.at > D.land) break; } assert.ok(at.own && at.at > D.land && at.d < 0.04, `${what}: ${at.at}`); } made.pop().destroy(); }
});
t('the belly stays up as long as the game settings say, everybody is sent how high it is, and it sinks again', () => {
  const x = Ru.SETTINGS.find((q) => q.id === 'belly'); assert.deepStrictEqual([x.def, x.choices.map((q) => q[0])], [15, [15, 20, 30, 5, 10]]);
  for (const secs of [15, 20, 5]) {
    const ref = match(); assert.ok(ref.rules.set('belly', secs)); ref.bellies.wake(0); let up = 0, last = 0, most = 0;
    const page = () => { const u = N.pack(ref.pack()), it = N.unpack(new DataView(u.buffer, u.byteOffset, u.byteLength)).items.filter((q) => q.kind === N.KIND.belly); assert.ok(it.length < 2); return it.length ? it[0].p[0] : 0; };
    for (let i = 0; i < 60 * (secs + 5); i++) { tick(ref); const p = page(); assert.ok(Math.abs(p - ref.bellies.up[0]) < 1e-6); most = Math.max(most, Math.abs(p - last)); last = p; if (p > 0.99) up += 1 / 60; if (p !== 0 && p !== 1) assert.ok(ref.moving()); }
    assert.ok(Math.abs(up - (secs - 0.3)) < 0.6, `${secs}: ${up}`); assert.strictEqual(last, 0); assert.ok(most < 0.06, 'no jump'); made.pop().destroy();
  }
});
t('the road rises with it: what lies there is lifted, the course knows it, and at the end of the match it is flat', () => {
  const ref = match(), c = ref.course, B = c.bellies[0], mid = (B.from + B.to) / 2, z = () => K.locate(c, 0, K.along(c.lanes[0].main, c.lanes[0].cumMain, mid)).z, flat = z(), b = put(ref, 0, mid, 0, 0); ref.bellies.wake(0); let high = 0;
  for (let i = 0; i < 40; i++) { tick(ref); const at = ref.spot(0, b.p); if (at.at > B.from && at.at < B.to) assert.ok(b.p[2] - at.z > 0.012 && b.p[2] - at.z < 0.028, `on the road, or tossed a centimetre: ${b.p[2] - at.z}`); high = Math.max(high, b.p[2] - 0.015 - flat); }
  assert.ok(Math.abs(z() - flat - B.amp) < 1e-6 && B.amp > 0.095 && B.amp < 0.105, `10 cm on a 1.4 m table: ${B.amp}`); assert.ok(high > 0.8 * B.amp, `lifted by ${high}`); ref.command('end'); tick(ref); assert.ok(Math.abs(z() - flat) < 1e-9);
});
// (headset run 7: on the risen belly nothing but the physics may move a boulder. No creep, no glue, no other pull than its own)
const risen = (l, w, h) => { const ref = match(l, w, h); ref.bellies.wake(0); for (let i = 0; i < 60; i++) tick(ref); return ref; };
t('a fast boulder jumps off the top of the risen belly, higher the faster it comes; a slow one goes up as far as its speed carries it and rolls back', () => {
  for (const h of [1, 0.5, 1.5]) {
    const over = [1.6, 2.2].map((u) => { const ref = risen(1.4, 0.7, h), B = ref.course.bellies[0], b = put(ref, 0, B.from - 0.01, 0, u); let most = 0; for (let i = 0; i < 90 && ref.boulders[0]; i++) { tick(ref); const at = ref.spot(0, b.p); if (at.at > (B.from + B.to) / 2) most = Math.max(most, b.p[2] - b.ball - at.z); } made.pop().destroy(); return most; });
    assert.ok(over[0] > 0.02 && over[1] > over[0] + 0.01, `height ${h}: ${over.map((x) => (x * 100).toFixed(1))} cm over the road`);
    const ref = risen(1.4, 0.7, h), B = ref.course.bellies[0], b = put(ref, 0, B.from - 0.01, 0, 0.3), z0 = b.p[2], worth = (0.7 * (0.3 * ref.full(0)) ** 2) / ref.pull(0); let top = z0, far = 0, at = 0;
    for (let i = 0; i < 150; i++) { tick(ref); at = ref.spot(0, b.p).at; top = Math.max(top, b.p[2]); far = Math.max(far, at); }
    assert.ok(far > B.from + 0.01 && far < (B.from + B.to) / 2 && far - at > 0.01, `height ${h}: up to ${far - B.from}, then at ${at - B.from}`); assert.ok(top - z0 < worth * 1.15 + 0.004, `it rose ${top - z0}, its speed is worth ${worth}`); made.pop().destroy();
  }
});
t('from the foot of the risen belly until it is back on the road only the physics changes a boulder\'s speed, and it is pulled as it is anywhere, in the air as hard as a blasted one (headset run 8): slow or fast, in the middle or along a wall, also a blasted one', () => {
  for (const [u, off, blast] of [[0.3, 0, false], [0.7, 0.0245, false], [1, 0, false], [1.5, 0.0245, false], [3, 0, true]]) {
    const ref = risen(), B = ref.course.bellies[0], b = put(ref, 0, B.from + 0.002, off, u), step = ref.world.step.bind(ref.world), what = `${u} u, ${off}`; ref.blast[0] = ref.onRoad[0] = blast; let was = null, n = 0, air = false, flew = 0;
    ref.world.step = (dt) => { if (was) { assert.deepStrictEqual([...b.v, ...b.w], was, `${what}: its speed was changed`); assert.strictEqual(b.gravity, air ? 0.3 : 1 / 14, `${what}: pulled ${b.gravity}, in the air: ${air}`); n++; if (air) flew++; } const v = [...b.v]; step(dt); const at = ref.spot(0, b.p); air = Math.hypot(b.v[0] - v[0], b.v[1] - v[1], b.v[2] - v[2] + 9.81 * b.gravity * dt) < 0.002; was = at.at > B.from && (at.at < B.to || (was && air)) ? [...b.v, ...b.w] : null; };
    for (let i = 0; i < 60 && ref.boulders[0]; i++) tick(ref); assert.ok(n > 8 && (u < 1.5 || flew > 8), `${what}: ${n}, in the air ${flew}`); made.pop().destroy();
  }
});
t('a boulder that jumped off the belly is not lost in the air, however far beside the road, but only where it comes down', () => {
  const ref = risen(), B = ref.course.bellies[0], b = put(ref, 0, B.from - 0.01, 0, 2.5); let beside = 0, up = 0, v = 0, fell = 0;
  for (let i = 0; i < 60 * 6 && !ref.breaks.length; i++) { const at = ref.spot(0, b.p); if (b.p[2] - b.ball - at.z > 0.03) { up++; beside = Math.max(beside, at.d); } v = b.v[2]; tick(ref); fell = b.v[2] - v; }
  assert.ok(up > 20 && beside > 0.07, `in the air ${up} ticks, ${beside} beside the road`); assert.ok(fell > 0.02, `it broke without touching anything: ${fell}`);
});
t('a boulder let go with the stick rolls back down the hill too: it does not fall asleep on it', () => {
  const ref = match(); ref.rules.s.boulders[0].since = -1e3; tick(ref); tick(ref); ref.sticks[0].tilt = [1, 0]; tick(ref); assert.strictEqual(ref.rules.s.boulders[0].state, 'rolling'); assert.ok(ref.boulders[0].noSleep);
});
t('a boulder that rolls back between the tall stones does not wake the giant again; one that lands there anew does', () => {
  const ref = match(), D = ref.course.drops[0], spot = (at) => { const s = K.spotOn(ref.course, 0, at, 0.0249); Object.assign(b, { p: [s.p[0], s.p[1], s.p[2] + b.ball], v: [0, 0, 0], w: [0, 0, 0] }); tick(ref); }, b = put(ref, 0, D.lip - 0.03, 0.0249, 0);
  spot(D.foot + 0.05); assert.ok(ref.bellies.left[0] > 0, 'landed crooked'); spot(D.land + 0.02); ref.bellies.left[0] = 0; spot(D.foot + 0.05); assert.strictEqual(ref.bellies.left[0], 0, 'rolled back'); spot(D.lip - 0.03); spot(D.foot + 0.05); assert.ok(ref.bellies.left[0] > 0, 'landed again');
});
t('the hill itself costs a boulder no health, and one that stays at its foot goes on to the gate when the belly has sunk', () => {
  for (const [l, w, h] of [[1.2, 0.6, 1], [2.4, 1.2, 1], [1.4, 0.7, 0.5], [1.4, 0.7, 1.5]]) for (const u of [0.3, 0.6, 1]) {
    const ref = match(l, w, h), D = ref.course.drops[0], what = `${l} x ${w}, height ${h}, ${u} u`; assert.ok(ref.rules.set('belly', 5)); const b = put(ref, 0, D.lip - 0.03, 0.0245, u); let hp = 100;
    for (let i = 0; i < 60 * 40 && !ref.breaks.length; i++) { tick(ref); if (u > 0.3 && ref.spot(0, b.p).at > ref.course.bellies[0].to) break; if (ref.boulders[0]) hp = ref.rules.s.boulders[0].hp; }
    assert.strictEqual(hp, 100, what); if (u === 0.3) assert.strictEqual(ref.breaks.length && ref.breaks[0].why, 'gate', `${what}: ${b.p}`); made.pop().destroy();
  }
});
for (const [l, w] of [[1.2, 0.6], [1.4, 0.7], [2.4, 1.2]]) t(`${l} x ${w}: a boulder nobody steers gets to the gate over the sleeping belly, low and high`, () => {
  for (const h of [1, 0.5, 1.5]) {
    const ref = match(l, w, h), b = put(ref, 0, 0.03, 0, 0.2), what = `height ${h}`;
    for (let i = 0; i < 60 * 40 && !ref.breaks.length; i++) { ref.bellies.left[0] = 0; tick(ref); } assert.strictEqual(ref.breaks.length && ref.breaks[0].why, 'gate', `${what}: at ${ref.boulders[0] && ref.spot(0, b.p).at} of ${ref.course.lanes[0].length}`); made.pop().destroy();
  }
});
t('a hard flick keeps to the road over the drop, as far as it does on the plain road (over a sleeping belly)', () => {
  for (const pull of [0.1, 0.2, 0.3, 0.4]) { const ref = match(); ref.rules.s.boulders[0].since = -1e3; tick(ref); ref.flick(0, pull); for (let i = 0; i < 60 * 30 && !ref.breaks.length; i++) { ref.bellies.left[0] = 0; tick(ref); } assert.strictEqual(ref.breaks.length && ref.breaks[0].why, 'gate', `${pull}`); made.pop().destroy(); }
});
test('drawn: the belly lies close under its road and never comes through it, asleep, half up and awake; its road rises as far as the host\'s, and nothing else moves', () => {
  const Ln = require('./land.js'), part = require('./models/glb.js')(require('node:path').join(__dirname, 'models', 'belly.glb')).part('belly');
  for (const [l, w] of [[1.2, 0.6], [1.4, 0.7], [2.4, 0.8], [2.4, 1.2]]) for (const h of [0.5, 1, 1.5]) {
    const L = Ln.landscape({ hx: l / 2, hy: w / 2 }, 'switchbacks', h), c = L.course, B = c.bellies[0], label = `${l} x ${w}, ${h}`, o = Ln.bellies(L, part), r = Ln.riseOf(L, L.stone.p, L.stone.n), P = c.lanes[0].main;
    let most = 0; for (let i = 0; i < r.length; i += 4) { most = Math.max(most, Math.abs(r[i])); if (r[i]) assert.ok(Be.bellyFar(...((q) => { const x = L.stone.p[(i / 4) * 3] - q.x, y = L.stone.p[(i / 4) * 3 + 1] - q.y, a = -q.yaw; return [(x * Math.cos(a) - y * Math.sin(a)) / q.s, 0]; })(L.bellies[r[i] < 0 ? 1 : 0])) < 0.01, `${label}: a point far from the belly rises`); }
    assert.ok(Math.abs(most - B.amp) < 0.002, `${label}: the road is drawn ${most} up, the host's ${B.amp}`);
    // (each triangle's corners and middle against the road over it)
    for (const up of [0, 0.5, 1]) for (let k = 0; k < o.i.length; k += 3) {
      const V = [0, 1, 2].map((j) => o.i[k + j]); if (V.some((v) => o.rise[4 * v] < 0)) continue; const C_ = V.map((v) => [o.p[3 * v], o.p[3 * v + 1], o.p[3 * v + 2] + up * o.rise[4 * v]]), m = [0, 1, 2].map((j) => (C_[0][j] + C_[1][j] + C_[2][j]) / 3); if (m[1] < 0) continue;
      for (const p of [...C_, m]) for (let i = 0; i < Be.BELLY.N; i++) { const [a, b] = [P[B.i0 + i], P[B.i0 + i + 1]], e = [b[0] - a[0], b[1] - a[1]], n = Math.hypot(...e), f = ((p[0] - a[0]) * e[0] + (p[1] - a[1]) * e[1]) / (n * n), side = Math.abs((p[0] - a[0]) * e[1] - (p[1] - a[1]) * e[0]) / n; if (f < 0 || f >= 1 || side > K.C.LANE_W / 2) continue;
        const z = B.z[i] + (B.z[i + 1] - B.z[i]) * f + up * Be.bellyLift(B, (i + f) / Be.BELLY.N); assert.ok(p[2] < z - 0.0005, `${label}, ${up} up: the belly comes ${((p[2] - z) * 1000).toFixed(1)} mm over the road`); }
    }
  }
});
