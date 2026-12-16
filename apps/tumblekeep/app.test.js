// The app's logic (logic.js) with two pretend headsets on the pretend server: the shared state and the board.
const test = require('node:test');
const assert = require('node:assert');
const M = require('../../engine/client/index.js');
const { Hub } = require('../../engine/test/hubfake.js');
const A = require('./logic.js');

const STATE = { phase: 'setup', table: { id: null, cx: 1, cy: 0, hx: 0.7, hy: 0.35, ang: 0, z: 0.74, virtual: true }, sides: {}, boulders: [], hits: [0, 0], say: '', rev: 1 };

test('the state goes to every page, and a virtual table stays when its maker leaves', () => {
  const hub = new Hub();
  const sa = new M.session.Session(hub.link('A'), A.session), sb = new M.session.Session(hub.link('B'), A.session);
  hub.flush();
  sa.emit({ k: 'tkstate', s: STATE }); hub.flush();
  assert.deepStrictEqual(sb.doc.tumble.table, STATE.table);
  hub.leave(sa.me); hub.flush();
  assert.deepStrictEqual(sb.doc.tumble.table, STATE.table);
});
test('the board: Virtual table in Setup, Start once a table is picked, Again during a match, and the hits', () => {
  const ids = (s) => A.board(s, {}).buttons.map((b) => b.id);
  assert.ok(ids(Object.assign({}, STATE, { table: null })).includes('virtual'));
  assert.ok(!ids(Object.assign({}, STATE, { table: null })).includes('start'));
  assert.ok(ids(STATE).includes('start'));
  const m = Object.assign({}, STATE, { phase: 'match', hits: [2, 1], sides: { 0: 0, 1: 1 } });
  assert.ok(ids(m).includes('again') && !ids(m).includes('virtual'));
  assert.ok(A.board(m, {}).buttons.some((b) => /2/.test(b.value) && /1/.test(b.value)));
  assert.ok(A.board(null, {}).buttons.length > 0, 'a board before the host has said anything');
});
