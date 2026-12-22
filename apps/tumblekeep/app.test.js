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
test('the general board: the map picker, the table button (Move it here once there is a table), Start, then the score and Again', () => {
  const lay = (s) => A.board(s, {}), ids = (s) => lay(s).buttons.map((b) => b.id);
  const none = Object.assign({}, STATE, { table: null });
  assert.ok(lay(none).buttons.some((b) => b.id === 'virtual' && /put one here/i.test(b.value)));
  assert.ok(lay(STATE).buttons.some((b) => b.id === 'virtual' && /move it here/i.test(b.value)));
  assert.ok(lay(STATE).buttons.some((b) => b.id === 'map' && /fork/i.test(b.value)));
  assert.ok(!ids(none).includes('start') && ids(STATE).includes('start'));
  const m = Object.assign({}, STATE, { phase: 'match', gates: [80, 45], sides: { 0: 0, 1: 1 } });
  assert.ok(ids(m).includes('again') && !ids(m).includes('map'));
  assert.ok(lay(m).buttons.some((b) => /80/.test(b.value) && /45/.test(b.value)));
  const over = Object.assign({}, m, { phase: 'over', winner: 1 });
  assert.ok(lay(over).buttons.some((b) => /blue wins/i.test(b.value + b.label)));
  assert.ok(A.board(null, {}).buttons.length > 0, 'a board before the host has said anything');
});
test('each side\'s display: its gold, its gate, its boulder and its players', () => {
  const s = Object.assign({}, STATE, { phase: 'match', sides: { 0: 0, 2: 0, 1: 1 }, gold: [73, 12], gates: [100, 64], boulders: [{ state: 'ready', hp: 100 }, { state: 'rolling', hp: 40 }] });
  const text = (k) => A.sideBoard(s, k, {}).buttons.map((b) => `${b.label} ${b.value}`).join(' | ');
  assert.match(text(0), /73/); assert.match(text(0), /ready/i); assert.match(text(0), /P1.*P3|P3.*P1/);
  assert.match(text(1), /12/); assert.match(text(1), /64/); assert.match(text(1), /40/);
  assert.ok(A.sideBoard(null, 0, {}).buttons.length > 0);
});
test('the board moves a virtual table up and down in Setup (fists move and turn it), and has End during and after a match', () => {
  const ids = (s) => A.board(s, {}).buttons.map((b) => b.id);
  for (const id of ['raise', 'lower']) assert.ok(ids(STATE).includes(id), id);
  assert.ok(!ids(Object.assign({}, STATE, { table: Object.assign({}, STATE.table, { virtual: false }) })).includes('raise'), 'a real table does not move');
  assert.ok(ids(Object.assign({}, STATE, { phase: 'match', sides: {} })).includes('end'));
  assert.ok(ids(Object.assign({}, STATE, { phase: 'over', winner: 0, sides: {} })).includes('end'));
});
test('Game settings: a page of the general board for everybody; the board says how many are changed, also in a match', () => {
  const R = require('./rules.js'), r = new R.Rules(), s = Object.assign({}, STATE, { set: r.s.set, page: 'main' }), by = (st, id) => A.board(st, {}).buttons.find((b) => b.id === id);
  assert.match(by(s, 'settings').value, /all normal/);
  r.set('weight', 22); r.set('height', 0.5);
  assert.match(by(s, 'settings').value, /2 changed/); assert.match(by(Object.assign({}, s, { phase: 'match' }), 'settings').value, /2 changed/);
  const p = Object.assign({}, s, { page: 'settings' });
  for (const x of R.SETTINGS) assert.ok(by(p, `set:${x.id}`), x.id);
  assert.match(by(p, 'set:weight').value, /colossal/); assert.ok(by(p, 'normal') && by(p, 'main'));
  assert.ok(!by(p, 'set:height').off && by(Object.assign({}, p, { phase: 'match' }), 'set:height').off && !by(Object.assign({}, p, { phase: 'match' }), 'set:weight').off);
});
