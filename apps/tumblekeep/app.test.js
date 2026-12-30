// The app's logic (logic.js) with two pretend headsets on the pretend server: the shared state and the boards.
const test = require('node:test');
const assert = require('node:assert');
const M = require('../../engine/client/index.js');
const { Hub } = require('../../engine/test/hubfake.js');
const A = require('./logic.js');

const STATE = { phase: 'setup', map: 'fork', table: { id: null, cx: 1, cy: 0, hx: 0.7, hy: 0.35, ang: 0, z: 0.74, virtual: true }, sides: {}, boulders: [], gates: [100, 100], gold: [60, 60], hits: [0, 0], winner: null, numb: {}, say: '', rev: 1 };

test('the state goes to every page, and a virtual table stays when its maker leaves', () => {
  const hub = new Hub();
  const sa = new M.session.Session(hub.link('A'), A.session), sb = new M.session.Session(hub.link('B'), A.session);
  hub.flush();
  sa.emit({ k: 'tkstate', s: STATE }); hub.flush();
  assert.deepStrictEqual(sb.doc.tumble.table, STATE.table);
  hub.leave(sa.me); hub.flush();
  assert.deepStrictEqual(sb.doc.tumble.table, STATE.table);
});
const by = (lay, id) => lay.buttons.find((b) => b.id === id), can = (lay, id) => { const b = by(lay, id); return !!b && !b.off; };
test('the general board: the map as its roads, the table button (Move it here once there is a table), Start, then the gates and Again', () => {
  const lay = (s) => A.board(s, {}), none = Object.assign({}, STATE, { table: null });
  assert.match(by(lay(none), 'virtual').value, /put one here/i); assert.match(by(lay(STATE), 'virtual').value, /move it here/i);
  assert.ok(can(lay(STATE), 'map') && /fork/i.test(lay(STATE).face.map.label) && lay(STATE).face.map.id === 'fork');
  assert.ok(!can(lay(none), 'start') && can(lay(STATE), 'start')); assert.match(lay(none).face.note, /point at a real table/i);
  const small = lay(Object.assign({}, STATE, { table: Object.assign({}, STATE.table, { hx: 0.3 }) })); assert.ok(!can(small, 'start')); assert.match(small.face.note, /too small.* m/i);
  const m = Object.assign({}, STATE, { phase: 'match', gates: [80, 45], hits: [2, 3], sides: { 0: 0, 1: 1 } });
  assert.ok(can(lay(m), 'again') && !by(lay(m), 'map'));
  assert.deepStrictEqual(lay(m).face.gates.map((g) => [g.label, g.left, g.hits]).sort(), [['Blue', 45, 3], ['Orange', 80, 2]]);
  assert.match(lay(Object.assign({}, m, { phase: 'over', winner: 1 })).face.title, /blue wins/i);
  assert.ok(A.board(null, {}).buttons.length > 0, 'a board before the host has said anything'); assert.match(A.board(null, { note: 'No host' }).face.note, /no host/i);
});
test('each side\'s display: its gold, its gate, its boulder, the prices and its players', () => {
  const s = Object.assign({}, STATE, { phase: 'match', sides: { 0: 0, 2: 0, 1: 1 }, gold: [73.6, 12], gates: [100, 64], boulders: [{ n: 1, state: 'ready', hp: 100 }, { n: 2, state: 'rolling', hp: 40 }] }), f = (k) => A.sideBoard(s, k).face;
  assert.deepStrictEqual([f(0).gold, f(0).gate, f(0).players], [73, 100, 'P1 P3']); assert.match(f(0).boulder, /ready/i); assert.ok(f(0).lit.every(Boolean));
  assert.deepStrictEqual([f(1).gold, f(1).gate, f(1).boulder], [12, 64, 'rolling']);
  assert.deepStrictEqual(f(1).lit, require('./marble.js').marble(2).lines[0].map((x) => 40 > x.dies[1]), 'the boulder\'s own upper line, cracked where that is');
  assert.deepStrictEqual(f(0).prices, require('./rules.js').T.COST); assert.strictEqual(A.sideBoard(s, 0).buttons.length, 0);
  assert.strictEqual(f(0).trap, 'trap'); assert.strictEqual(A.sideBoard(Object.assign({}, s, { traps: require('./maps.js').MAPS.find((m) => m.id === s.map).traps.map((_, i) => ({ side: 0, i })) }), 0).face.trap, 'all set'); assert.strictEqual(A.sideBoard(Object.assign({}, s, { set: Object.assign({}, s.set, { features: 0 }) }), 0).face.trap, null);
  assert.match(A.sideBoard(Object.assign({}, s, { phase: 'over', winner: 1 }), 0).face.title, /you lose/i);
  assert.strictEqual(A.sideBoard(null, 0).face.gold, 0);
});
test('the board moves a virtual table up and down in Setup (fists move and turn it), and has End during and after a match', () => {
  for (const id of ['raise', 'lower']) { assert.ok(can(A.board(STATE), id), id); assert.ok(!can(A.board(Object.assign({}, STATE, { table: Object.assign({}, STATE.table, { virtual: false }) })), id), 'a real table does not move'); }
  assert.match(by(A.board(STATE), 'lower').value, /74 cm/);
  assert.ok(can(A.board(Object.assign({}, STATE, { phase: 'match', sides: {} })), 'end') && can(A.board(Object.assign({}, STATE, { phase: 'over', winner: 0, sides: {} })), 'end'));
});
test('every stone lies on its slab, below the giant\'s fingers, and none on another; a page keeps its size', () => {
  const R = require('./rules.js'), m = Object.assign({}, STATE, { phase: 'match', sides: {}, set: new R.Rules().s.set });
  for (const s of [null, STATE, Object.assign({}, STATE, { table: null }), m, Object.assign({}, m, { phase: 'over', winner: 0 }), Object.assign({}, m, { page: 'settings' }), Object.assign({}, STATE, { page: 'settings' })]) {
    const lay = A.board(s, {}); assert.deepStrictEqual([lay.w, lay.h], [A.FACE.main.px, A.FACE.main.py]);
    for (const b of lay.buttons) { assert.ok(b.x >= 40 && b.x + b.w <= lay.w - 40 && b.y >= A.FACE.main.bare && b.y + b.h <= lay.h - 35, b.id); assert.ok(b.w * (A.FACE.main.w / lay.w) >= 0.04 && b.h * (A.FACE.main.w / lay.w) >= 0.034, `${b.id} is big enough for a finger`); }
    lay.buttons.forEach((a, i) => lay.buttons.slice(i + 1).forEach((b) => assert.ok(a.x + a.w + 8 <= b.x || b.x + b.w + 8 <= a.x || a.y + a.h + 8 <= b.y || b.y + b.h + 8 <= a.y, `${a.id} and ${b.id}`)));
  }
});
test('the displays stand where they did: the general one beside the table turned to it, each side\'s at its corner turned to its player; the map is drawn as seen from there', () => {
  const T = require('./course.js'), c = T.courseOf(STATE), m = A.mainPose(c), s0 = A.sidePose(c, 0), s1 = A.sidePose(c, 1);
  assert.ok(Math.abs(m.y + 0.65) < 1e-9 && Math.abs(m.yaw - Math.PI / 2) < 1e-9 && Math.abs(m.h - 1.24) < 1e-9);
  assert.ok(s0.x < 0.3 && s1.x > 1.7 && Math.cos(s0.yaw) < 0 && Math.cos(s1.yaw) > 0); assert.ok(A.mainPose(null).h > 1 && A.sidePose(null, 0) === null);
  for (const { id } of require('./maps.js').MAPS) { const p = A.plan(id); assert.ok(p.roads.length >= 2 && p.roads.every((r) => r.P.length > 1 && (r.side === 0 || r.side === 1)), id); }
  const o = A.plan('s').roads.find((r) => r.side === 0).P[0]; assert.ok(o[0] > 0, 'orange starts at its own end: on the right for somebody who looks at this display');
});
test('beside the stand where a side chooses, a slate says in about two short sentences what the thing on it does, and changes with it; it stands at the free end of the ledge, turned to the player, in nobody\'s way', () => {
  const R = require('./rules.js'), T = require('./course.js'), s = (i, k = 0) => { const pick = [{ trap: 0, button: 0 }, { trap: 0, button: 0 }]; pick[k].trap = i; return Object.assign({}, STATE, { pick }); }, seen = new Set();
  R.ROW.forEach((id, i) => { const { title, says } = A.words(s(i, 1), 1).face; assert.ok(title && says, id); assert.ok(says.length > 40 && says.length <= 125, `${id}: ${says.length} letters`); assert.ok(says.split(/[.!?](?: |$)/).filter(Boolean).length <= 2, `${id}: ${says}`); seen.add(says); }); assert.strictEqual(seen.size, R.ROW.length); assert.notStrictEqual(A.words(s(3, 1), 0).face.says, A.words(s(3, 1), 1).face.says); assert.ok(A.words(null, 0));
  for (const { id } of require('./maps.js').MAPS) for (const k of [0, 1]) {
    const c = T.courseOf(Object.assign({}, STATE, { map: id })), p = A.wordsPose(c, k), L = c.tunnels[k], [x, y] = [p.x - L.p[0], p.y - L.p[1]], a = L.yaw, on = [x * Math.cos(a) + y * Math.sin(a), y * Math.cos(a) - x * Math.sin(a)], w = A.FACE.words.w / 2;
    assert.ok(-on[1] - w >= 0.1 - 1e-9 && -on[1] - w < 0.11, `${id}: next to the ledge, ${on}`); assert.ok(Math.cos(p.yaw - a) < -0.9, 'turned to the player'); assert.ok(p.h > L.p[2] && p.h < L.p[2] + 0.06);
    const h = ((A.FACE.words.py / A.FACE.words.px) * A.FACE.words.w * Math.sin(p.pitch)) / 2; assert.ok(on[0] + h < T.C.SHELF / 2 && on[0] - h > -T.C.SHELF / 2 - 0.02, `${id}: before the table's edge, ${on[0]} ${h}`);
  }
  assert.strictEqual(A.wordsPose(T.courseOf(Object.assign({}, STATE, { set: Object.assign(new R.Rules().s.set, { features: 0 }) })), 0), null, 'no stand, no slate'); assert.strictEqual(A.wordsPose(null, 0), null);
});
test('Game settings: a page of the general board for everybody; the board says how many are changed, also in a match', () => {
  const R = require('./rules.js'), r = new R.Rules(), s = Object.assign({}, STATE, { set: r.s.set, page: 'main' }), on = (st, id) => by(A.board(st, {}), id);
  assert.match(on(s, 'settings').value, /all normal/);
  r.set('weight', 22); r.set('height', 0.5);
  assert.match(on(s, 'settings').value, /2 changed/); assert.match(on(Object.assign({}, s, { phase: 'match' }), 'settings').value, /2 changed/);
  const p = Object.assign({}, s, { page: 'settings' });
  for (const x of R.SETTINGS) assert.ok(on(p, `set:${x.id}`), x.id);
  assert.match(on(p, 'set:weight').value, /colossal/); assert.ok(on(p, 'normal') && on(p, 'main'));
  assert.ok(!on(p, 'set:height').off && on(Object.assign({}, p, { phase: 'match' }), 'set:height').off && !on(Object.assign({}, p, { phase: 'match' }), 'set:weight').off);
});
