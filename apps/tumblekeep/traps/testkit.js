// What the traps' tests share: a match on Jolt with pretend hands and a pretend clock. (The same helpers as at the head of ../referee.test.js, which also tests the mouth and what every trap shares.)
const { test, before } = require('node:test'), assert = require('node:assert'), jolt = require('../../../engine/client/physics-jolt.js'), M = require('../../../engine/client/index.js');
const K = require('../course.js'), B = require('./base.js'), { Referee } = require('../referee.js');
require('../rules.js').T.STUCK_S = 15;      // (three minutes in the game: here nobody waits so long for one that lies still)
let ok = true, made = []; before(async () => { try { await jolt.load(); } catch (e) { ok = false; } });
// a test that needs the physics; its matches are cleared away after it (at most about five at once fit in Jolt's memory: `drop` one in a loop)
const t = (name, fn) => test(name, (c) => { if (!ok) return c.skip('jolt-physics is not installed'); try { return fn(); } finally { made.forEach((x) => x.destroy()); made = []; } });
const drop = (ref) => { ref.destroy(); made = made.filter((x) => x !== ref); };
const TABLE = { cx: 0, cy: 0, hx: 0.7, hy: 0.35, ang: 0, z: 0.74 };
function run(ref, secs, hands = () => []) { for (let i = 0; i < Math.round(secs * 60); i++) { ref.clock = (ref.clock || 0) + 1 / 60; ref.step(1 / 60, ref.clock * 1000, hands(i / 60)); } }
const until = (ref, secs, cond, hands) => { for (let i = 0; i < secs * 60 && !cond(); i++) run(ref, 1 / 60, hands); return cond(); };
const hand = (id, slot, at, pinch) => ({ id, slot, pinch, points: [{ name: 'thumb', x: at[0] - 0.004, y: at[1], z: at[2] }, { name: 'index', x: at[0] + 0.004, y: at[1], z: at[2] }, { name: 'palm', x: at[0], y: at[1], z: at[2] + 0.05 }] });
function started(map = 's', height = 1) {
  const session = { peers: new Map([[0, {}], [1, {}]]), doc: {}, emit(e) { if (e.k === 'tkstate') this.doc.tumble = e.s; } }, room = { planes: [M.room.tablePlane(TABLE)] };
  const ref = new Referee({ Engine: M.physics.JoltWorld, session, room: { local: () => room }, life: () => {} }); made.push(ref); run(ref, 0.1);
  assert.ok(ref.command('map', { id: map })); while (ref.rules.s.set.height !== height) assert.ok(ref.command('set', { id: 'height' })); ref.command('page', { id: 'tables' }); assert.ok(ref.command('table', { id: M.room.tables(ref.realRoom(), K.MIN_TABLE).find((x) => x.ok).id }));
  run(ref, 0.1, () => [0, 1].map((k) => hand(`p${k}-left`, k, K.toCommon(ref.course, [(k ? 1 : -1) * (ref.course.table.hx + 0.3), 0, 0.3]), false))); assert.ok(ref.command('start')); ref.rules.s.set.meteor = 0; ref.rules.s.nuggets = []; return ref;
}
// side k's boulder on lane j's road, `back` m before the place x (spotOn) and `off` m beside the middle, rolling at v m/s
function rollAt(ref, k, j, x, back, v, off = 0) {
  if (ref.rules.s.boulders[k].state !== 'rolling') { ref.rules.s.boulders[k].since = -1e3; run(ref, 0.05); ref.flick(k, 0.05); }
  const s = K.spotOn(ref.course, j, x.at - back, off), b = ref.boulderBody(k); b.p = [s.p[0], s.p[1], s.p[2] + 0.0152]; b.v = [s.dir[0] * v, s.dir[1] * v, s.grade * v]; b.w = [-b.v[1] / 0.015, b.v[0] / 0.015, 0]; ref.world.wake(b); return b;
}
const whereOn = (ref, j, b) => K.onRoad(ref.course, j, b.p).at;
// call it every tick: side k's boulder goes along lane j's trap road at v m/s, `off` m beside its middle, as long as it rolls
function steer(ref, k, j, v, off = 0) { const b = ref.rolling(k); if (!b) return; const s = K.spotOn(ref.course, j, whereOn(ref, j, b) + 0.05, off), d = [s.p[0] - b.p[0], s.p[1] - b.p[1]], n = Math.hypot(...d) || 1; b.v[0] = (d[0] / n) * v; b.v[1] = (d[1] / n) * v; ref.world.wake(b); }
// side k's trap in place i with its button `before` m before it (or the nearest spot after that) -> its number
function setTrap(ref, k, i, kind, button = 'round', before = 0.2, off = 0) {
  const j = 1 - k, x = ref.course.traps[j][i], n = ref.rules.s.traps.length, others = ref.rules.s.traps.filter((y) => y.side === k && y.at !== null); let b = null; for (let d = before; !b && d > 0.05; d -= 0.01) { const s = K.spotOn(ref.course, j, x.at - d, off); b = B.buttonAt(ref.course, j, { i, kind, button }, [s.p[0], s.p[1], s.p[2] + 0.02], others); }
  assert.ok(b, `no room for the button of ${kind} in place ${i} on ${ref.course.map}`); assert.ok(ref.rules.trap(k, i, x.p, kind, button)); assert.ok(ref.rules.aim(n, b.at, b.off, x.p)); return n;
}
const buttonOf = (ref, n) => { const x = ref.rules.s.traps[n]; return K.spotOn(ref.course, 1 - x.side, x.at, x.off); };      // (where it lies)
// side `side` throws a loose block at v m/s at the place `up` m over the road at `at` ({ p, q }), from before it and above
function throwAt(ref, at, v, side = 1, up = 0.022) {
  const to = at.p.map((x, i) => x + M.physics.quat.rotate(at.q, [0, 0, up])[i]), from = to.map((x, i) => x + M.physics.quat.rotate(at.q, [-0.07, 0, 0.05])[i]), d = to.map((x, i) => x - from[i]), l = Math.hypot(...d);
  ref.take({ id: 'q', at: from, kind: 'pinch' }, [], 'loose', side); ref.holds.clear(); const o = ref.blocks.findLast((x) => x.kind === 'loose'); o.body.p = from.slice(); o.body.v = d.map((x) => (x / l) * v); ref.world.wake(o.body); run(ref, 0.5); if (ref.blocks.includes(o)) ref.drop(o); return o;
}
module.exports = { throwAt, t, drop, run, until, hand, started, rollAt, whereOn, steer, setTrap, buttonOf, TABLE };
