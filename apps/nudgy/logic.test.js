// Nudgy's settings (logic.js) and the shared panel's layout (board.js), with two pretend headsets on the pretend server.
const test = require('node:test');
const assert = require('node:assert');
const M = require('../../engine/client/index.js');
const { Hub } = require('../../engine/test/hubfake.js');
const A = require('./logic.js');

const BUTTONS = ['ctrl', 'battery', 'floor', 'mode', 'rugType', 'reset', 'showObstacles', 'tablesSolid', 'netView', 'ball', 'feet'];

test('press cycles and toggles as Nudgy did', () => {
  assert.strictEqual(A.press('battery', { battery: 'fresh' }).battery, 'mid');
  assert.strictEqual(A.press('ctrl', { ctrl: 'teacher', hasNet: false }).ctrl, 'int8');
  assert.strictEqual(A.press('ctrl', { ctrl: 'teacher', hasNet: true }).ctrl, 'loaded');
  assert.strictEqual(A.press('tablesSolid', { tablesSolid: false }).tablesSolid, true);
  assert.strictEqual(A.press('feet', { feet: 'kick' }).feet, 'off');
  assert.strictEqual(A.press('reset', {}), null);
  assert.strictEqual(A.press('nothing', {}), null);
});

test('the panel has the eleven buttons in order', () => {
  const lay = A.board.layout(A.GAME, A.PLAYER, {});
  assert.deepStrictEqual(lay.buttons.map((b) => b.id), BUTTONS);
  assert.strictEqual(lay.w, 1024); assert.strictEqual(lay.h, 640);
});

test('hit finds a button and the title', () => {
  const lay = A.board.layout(A.GAME, A.PLAYER, {}), b = lay.buttons.find((x) => x.id === 'ball');
  assert.strictEqual(A.board.hit(lay, (b.x + b.w / 2) / lay.w, (b.y + b.h / 2) / lay.h), 'ball');
  assert.strictEqual(A.board.hit(lay, 0.5, 0.02), 'title');
  assert.strictEqual(A.board.hit(lay, 1.2, 0.5), null);
});

test('own key acts for the presser, game key for all', () => {
  const hub = new Hub(), mk = (link) => new M.session.Session(link, { game: A.GAME, player: A.PLAYER, actions: A.ACTIONS, press: A.press });
  const sa = mk(hub.link('A')), sb = mk(hub.link('B'));
  hub.flush();
  sa.press(null, 'mode'); sa.press(null, 'battery'); hub.flush();
  assert.strictEqual(sb.stateOf(sa.me).mode, 'box');
  assert.strictEqual(sb.stateOf(null).mode, 'play');
  assert.strictEqual(sb.game('battery'), 'mid');
});
