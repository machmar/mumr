// The falling road (road.js) on Jolt: node --test traps/road.test.js
const { test } = require('node:test'), assert = require('node:assert'), K = require('../course.js'), Land = require('../land.js'), B = require('./base.js'), F = require('./road.js'), { t, drop, run, until, started, rollAt, whereOn, steer, setTrap, buttonOf, TABLE } = require('./testkit.js');

test('its steps go one after another and ever faster; and after a while they come up again, the first one first', () => {
  const n = 12, begin = 0.4, end = 0.9, at = (s) => F.fallAt(s, n, [begin, end]), when = []; let was = [0, 0]; assert.deepStrictEqual(at(begin - 0.01), [0, 0]);
  for (let s = 0; s < 12; s += 0.01) { const x = at(s); assert.ok(x[0] >= was[0] && x[1] >= was[1] && x[1] <= x[0]); for (let i = was[0]; i < x[0]; i++) when.push(s); was = x; }
  assert.deepStrictEqual(was, [n, n]); assert.ok(when[2] - when[1] > when[11] - when[10]); assert.ok(when[11] > end - 0.1 && when[11] < end); assert.deepStrictEqual(at(end + F.ROAD.DOWN - 0.1), [n, 0]);
});
test('its hole is at the end about when a boulder that only rolls is there (later where the road bends: it hits the walls there), and never begins under one that has just come over the button', () => {
  for (const m of K.MAPS) { const c = K.fitCourse(TABLE, m.id), u = 0.5; c.traps[1].forEach((x, i) => { for (const back of [0.3, 0.2, 0.1]) { const y = { i, at: x.at - back }, st = F.fallOf(c, 1, y), [begin, end] = F.fallTime(c, 1, y, u), roll = (st[1] - y.at) / u, one = (st[1] - st[0]) / F.fallSteps(st), l = `${m.id} ${i} ${back}`; assert.ok(begin >= (st[0] + one - y.at) / u && begin < 0.8 * end, `${l}: begins ${begin}`); assert.ok(end > 0.95 * roll && end < 1.5 * roll + 0.1, `${l}: ends ${end}, rolls ${roll}`); } }); }
});
test('its steps are all about as long, and begin where the road bends if that is near', () => {
  for (const m of K.MAPS) { const c = K.fitCourse(TABLE, m.id); c.traps[1].forEach((x, i) => { const st = F.fallOf(c, 1, { i, at: x.at - 0.2 }), e = F.fallEnds(c, 1, st), len = (st[1] - st[0]) / (e.length - 1); assert.deepStrictEqual([e[0], e.at(-1)], st); e.slice(1).forEach((d, j) => assert.ok(d - e[j] > 0.3 * len && d - e[j] < 1.7 * len, m.id)); }); }
});
test('on every map, at every place, there is a spot for its button; it falls from behind that to past its place, clear of the other traps and of the barrier, and no other button goes on it', () => {
  for (const m of K.MAPS) {
    const c = K.fitCourse(TABLE, m.id), X = K.C.TRAP; for (const k of [0, 1]) c.traps[k].forEach((x, i) => {
      let long = 0; for (let d = X.near; d <= X.far + 1e-9; d += 0.02) {
        const s = K.spotOn(c, k, x.at - d), b = B.buttonAt(c, k, { i, kind: 'road' }, [s.p[0], s.p[1], s.p[2] + 0.02]), label = `${m.id} ${i} ${d.toFixed(2)}`; if (!b) continue; const [from, to] = F.fallOf(c, k, { i, at: b.at }); long = Math.max(long, to - from);
        assert.ok(from > b.at + X.button && to >= x.at + X.r && to <= x.at + F.ROAD.PAST + 1e-6, label); c.traps[k].forEach((y, j) => { if (j !== i) for (const at of [y.at, y.out.at]) assert.ok(at < from - X.r || at > to + X.r, label); });
        for (const e of [from, to]) { const p = K.spotOn(c, k, e).p; assert.strictEqual(K.inWard(c, [p[0], p[1], p[2] + 0.01]), null, label); }
        const mid = K.spotOn(c, k, (from + to) / 2).p; c.traps[k].forEach((y, j) => { const q = j !== i && B.buttonAt(c, k, { i: j }, mid, [{ i, at: b.at, kind: 'road' }]); if (q) assert.ok(q.at < from - X.button || q.at > to + X.button, label); });
      }
      assert.ok(long > (c.drops.length ? 0.09 : 0.12), `${m.id} ${i}: only ${long} m`);      // (between the switchbacks' tall stones and the belly there are 12.5 cm for the hole and its button: three boulders' width is left since that is 5.3 cm across)
    });
  }
});
for (const { id } of K.MAPS) t(`${id}: at every place it catches a slow boulder, which falls and is lost; a fast one gets away; then the road comes up again`, () => {
  for (let i = 0; i < 3; i++) {
    const ref = started(id); if (ref.course.traps[1][i]) {
      const label = `${id} ${i}`, n = setTrap(ref, 0, i, 'road'), q = buttonOf(ref, n), x = ref.rules.s.traps[n], u = ref.full(1), [from, to] = F.fallOf(ref.course, 1, x); rollAt(ref, 1, 1, q, 0.03, 1.2 * u);      // (as fast as one whose stick is pushed; one that nobody pushes comes at about u)
      assert.ok(until(ref, (to - q.at + 0.15) / u, () => whereOn(ref, 1, ref.boulderBody(1)) > to, () => { steer(ref, 1, 1, 1.2 * u); assert.ok(ref.rolling(1), `${label}: a fast one is caught`); return []; }), `${label}: not past it`);
      assert.ok(until(ref, 12, () => x.fell === F.fallSteps([from, to]))); assert.ok(until(ref, 12, () => x.rose === 1)); assert.strictEqual(ref.rules.s.bursts.at(-1).kind, 'grind', label); const evn = ref.rules.s.evn; assert.ok(until(ref, 12, () => x.open === null), `${label}: up again`); assert.strictEqual(ref.rules.s.evn, evn, `${label}: it grinds once`); ref.breakBoulder(1, 'worn');
      const n0 = ref.breaks.length, b = rollAt(ref, 1, 1, q, 0.03, 0.25 * u); let low = 9; assert.ok(until(ref, 6, () => ref.breaks.length > n0, () => { steer(ref, 1, 1, 0.25 * u); if (b.belly) low = Math.min(low, b.p[2] - K.onRoad(ref.course, 1, b.p).z); return []; }), `${label}: not caught`); assert.strictEqual(ref.breaks.at(-1).why, 'lost'); assert.ok(low < -0.01, `${label}: seen falling, ${low}`);
    }
    drop(ref);
  }
});
// A boulder that comes over the button of place i at v (1: a clean run's speed, as it rolls with nobody at the stick) and whose stick is pushed along the road (m: 1; -1: back; 0: not at all) from `late` s after that: is it caught? and how long the road is up to its end, in s at that speed
function chase(ref, i, back, v, m, late) {
  const c = ref.course, u = ref.full(1), n = setTrap(ref, 0, i, 'road', 'round', back), x = ref.rules.s.traps[n], [, to] = F.fallOf(c, 1, x), n0 = ref.breaks.length, stick = ref.sticks[1]; rollAt(ref, 1, 1, buttonOf(ref, n), 0.03, v * u); stick.tilt = [0, 0]; let from = null, away = false;
  assert.ok(until(ref, 5, () => away || ref.breaks.length > n0, () => {
    const b = ref.rolling(1); if (!b) return []; const at = whereOn(ref, 1, b); if (from === null && x.open !== null) from = ref.t; if (at > to) away = true;
    if (m && from !== null && ref.t - from >= late) { const s = K.spotOn(c, 1, at + 0.05), d = [s.p[0] - b.p[0], s.p[1] - b.p[1]], l = m / Math.hypot(...d), ax = ref.stickAxes(1); stick.tilt = [ax.f, ax.r].map((e) => (d[0] * e[0] + d[1] * e[1]) * l); } return [];
  }), `${c.map} ${i} ${back} ${v} ${m}: neither caught nor away`); const long = (to - x.at) / u; stick.tilt = [0, 0]; ref.breakBoulder(1, 'worn'); ref.rules.s.traps.splice(n, 1); return { caught: !away, long };
}
for (const { id } of K.MAPS) t(`${id}: the stick forward as the button goes down gets a boulder away; where the chase is 0.65 s or longer it is also in time 0.4 s later, and one that brakes or came slowly is caught`, () => {
  const ref = started(id); ref.course.traps[1].forEach((_, i) => { for (const back of [0.3, 0.2]) {
    const l = `${id} ${i} ${back}`, one = chase(ref, i, back, 1, 1, 0); assert.ok(!one.caught, `${l}: pushed at once`); if (one.long < 0.65) continue;
    assert.ok(!chase(ref, i, back, 1, 1, 0.4).caught, `${l}: pushed 0.4 s later`); assert.ok(chase(ref, i, back, 1, -1, 0.4).caught, `${l}: braked`); assert.ok(chase(ref, i, back, 0.9, 0, 0).caught, `${l}: came slowly, nobody at the stick`);
  } }); drop(ref);
});
t('what stands or lies on it goes down with it; beside it nothing happens, and while it is down no boulder gets over', () => {
  const ref = started('s'), c = ref.course, n = setTrap(ref, 0, 1, 'road'), q = buttonOf(ref, n), [from, to] = F.fallOf(c, 1, ref.rules.s.traps[n]), s = K.spotOn(c, 1, (from + to) / 2), far = K.spotOn(c, 1, q.at - 0.08);
  for (const x of [s, far]) assert.ok(ref.plant(1, [x.p[0], x.p[1], x.p[2] + 0.02], Math.atan2(x.dir[1], x.dir[0]))); ref.rules.s.nuggets = [s, far].map((x, i) => ({ n: 7 + i, p: x.p.slice(), at: 0, sum: 5, down: true }));
  ref.rules.press(n, q.p, ref.t); assert.ok(until(ref, 6, () => ref.blocks.length === 1)); run(ref, 1); assert.strictEqual(ref.blocks.length, 1); assert.deepStrictEqual(ref.rules.s.nuggets.map((x) => x.n), [8]);
  ref.drop(ref.blocks[0]); const n0 = ref.breaks.length; rollAt(ref, 1, 1, q, -0.01, 0.8 * ref.full(1)); assert.ok(until(ref, 2, () => ref.breaks.length > n0));
});
// ---- how it is drawn: the road itself, cut into steps
const tris = (o) => (o ? o.i.length / 3 : 0), S14 = { hx: 0.7, hy: 0.35 };
// trap x with its steps v ({ s0: how far down, ... }) as one list of triangles [[a, b, c], ...], as model.js draws them
function drawn(shape, x, v) {
  const out = []; for (const { by, j, to, ...q } of shape.parts) for (const [w, stone] of Object.entries(q)) { if (w !== 'stone' && w !== 'land') continue; const s = by.pose(v, j, x); if (!s) continue; const d = s.p || [0, 0, 0], f = s.f || 0, P = (i) => [0, 1, 2].map((m) => { const a = stone.p[3 * i + m]; return a + (to ? (to.stone.p[3 * i + m] - a) * f : 0) + d[m]; }); for (let i = 0; i < stone.i.length; i += 3) out.push([P(stone.i[i]), P(stone.i[i + 1]), P(stone.i[i + 2])]); }
  return out;
}
const landOf = (L, hidden = []) => { const { p, i } = L.stone, no = new Set(hidden), out = []; for (let q = 0; q < i.length; q += 3) if (!no.has(q)) out.push([0, 1, 2].map((m) => p.slice(3 * i[q + m], 3 * i[q + m] + 3))); return out; };
// what one sees straight from above at a place, from just over its road (another one may cross it higher up): the height of the highest triangle that faces up, or -9
function seen(T, [x, y, z]) {
  let top = -9; for (const [a, b, c] of T) {
    const n = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); if (n < 1e-12) continue; const u = ((x - a[0]) * (c[1] - a[1]) - (y - a[1]) * (c[0] - a[0])) / n, w = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / n;
    const h = a[2] + (b[2] - a[2]) * u + (c[2] - a[2]) * w; if (u >= -1e-6 && w >= -1e-6 && u + w <= 1 + 1e-6 && h < z + 0.045) top = Math.max(top, h);
  } return top;
}
const near = (T, p, r) => T.filter((t) => [0, 1].every((m) => Math.min(...t.map((q) => q[m])) < p[m] + r && Math.max(...t.map((q) => q[m])) > p[m] - r));
// a set falling road on lane 1 of map id, its button about `back` before it
function lying(id, i, back, table = S14, h = 1) {
  const L = Land.landscape(table, id, h), c = L.course; let b = null; const x = B.newTrap(0, i, 'road', 'round'); for (let d = back; !b && d > 0.05; d -= 0.01) { const s = K.spotOn(c, 1, c.traps[1][i].at - d); b = B.buttonAt(c, 1, x, [s.p[0], s.p[1], s.p[2] + 0.02]); }
  Object.assign(x, b); const st = F.fallOf(c, 1, x); return { L, c, x, st, n: F.fallSteps(st), shape: B.trapShape(Land.tools, L, x, false) };
}
const down = (n) => Object.fromEntries([...Array(n).keys()].map((i) => [`s${i}`, 1]));
for (const { id } of K.MAPS) for (const i of [0, 1, 2]) test(`${id}: drawn in place ${i}: it looks like the road while it waits, is a hole when it is gone, and touches nothing beside it`, (tt) => {
  if (!K.fitCourse(TABLE, id).traps[1][i]) return tt.skip('no such place');
  for (const back of [0.3, 0.25, 0.12]) {
    const { L, c, x, st: [a, b], n, shape } = lying(id, i, back), label = `${id} ${i} ${back}`, hide = shape.hide[0]; assert.ok(hide.stone.length > n && hide.glow[1].length >= n && !hide.glow[0].length, label);
    for (const [list, of] of [[hide.stone, L.stone], [hide.glow[1], L.glow[1]]]) assert.ok(new Set(list).size === list.length && list.every((q) => q % 3 === 0 && q < of.i.length), label);
    const sum = Math.max(...[...Array(n + 1).keys()].map((m) => shape.parts.reduce((v, p) => v + (p.by.pose(down(m), p.j, x) ? tris(p.stone) + tris(p.land) + tris(p.glow) + tris(p.edge) : 0), 0))); assert.ok(sum <= 1200, `${label}: ${sum} triangles`);
    const left = landOf(L, hide.stone).concat(drawn({ parts: shape.parts.filter((p) => p.by.id === 'road') }, x, down(n))).filter((t) => { const [u, v] = [1, 2].map((i) => [0, 1].map((j) => t[i][j] - t[0][j])); if (u[0] * v[1] - u[1] * v[0] < -1e-7) return false; const m = [0, 1, 2].map((j) => (t[0][j] + t[1][j] + t[2][j]) / 3), s = K.onRoad(c, 1, m); return s.at > a + 0.012 && s.at < b - 0.012 && s.d < (c.square ? 0.038 : 0.0495) && m[2] > s.z - 0.004 && m[2] < s.z + (c.square ? 0.034 : 0.0255); });
    // (the underside of what hangs over it is another road's)
    assert.strictEqual(left.length, 0, `${label}: something hangs in the air: ${JSON.stringify(left[0])}`);
    const flying = L.glow[1].i.filter((q, j) => j % 3 === 0 && !hide.glow[1].includes(j)).filter((q) => { const o = L.glow[1].p, m = [0, 1, 2].map((j) => o[3 * q + j]), s = K.onRoad(c, 1, m); return s.at > a + 0.012 && s.at < b - 0.012 && s.d < (c.square ? 0.085 : 0.062) && Math.abs(m[2] - s.z) < 0.05; }); assert.strictEqual(flying.length, 0, `${label}: a light stays in the air`);
    const at = (d, y) => { const s = K.spotOn(c, 1, d, y); return s.p; }, mid = at((a + b) / 2, 0), R = b - a + 0.1, was = near(landOf(L), mid, R), still = near(landOf(L, hide.stone), mid, R), waits = still.concat(drawn(shape, x, {})), gone = still.concat(drawn(shape, x, down(n)));
    let same = 0, all = 0; for (let d = a - 0.02; d < b + 0.02; d += 0.0047) for (const y of [-0.075, -0.0535, -0.0445, -0.03, -0.004, 0.017, 0.036, 0.046, 0.056, 0.08]) {
      const p = at(d, y), own = K.onRoad(c, 1, p); if (Math.abs(own.d - Math.abs(y)) > 0.004 || Math.abs(own.at - d) > 0.01 || Math.hypot(...[0, 1].map((m) => p[m] - K.spotOn(c, 1, x.at, x.off).p[m])) < 0.022) continue;      // (round a sharp corner that is another place; and under the button. In the crook of a square corner a ledge stays, where no boulder comes)
      const h0 = seen(was, p), h1 = seen(waits, p), h2 = seen(gone, p), off = c.square ? 0.02 : 0.004, where = `${label}: ${(d - a).toFixed(3)} m along it, ${y} beside`; all++;
      if (Math.abs(h0 - h1) < 0.0004) same++; if (own.at < a - off || own.at > b + off || own.d > 0.0525) assert.ok(Math.abs(h0 - h2) < 0.001, `${where}: ${h0} is ${h2}, and that is not its own`);
      else if (own.at > a + off && own.at < b - off && own.d < (c.square ? 0.025 : 0.0475)) assert.ok(h2 > 0 && h0 - h2 > Math.min(F.ROAD.DEEP, h0) - 0.0025, `${where}: ${h0 - h2} deep, its bottom at ${h2}`);      // (a low road: a dark bottom just over the table)
    }
    assert.ok(all > 200 && same > 0.995 * all, `${label}: ${all - same} of ${all} places look different`);
  }
});
