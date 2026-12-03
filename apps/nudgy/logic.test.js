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

test('the one panel shows every player\'s own Mode and Rug type, the same on every page', () => {
  const lay = A.board.layout(A.GAME, [{ slot: 0, st: { mode: 'play', rugType: 'rug' } }, { slot: 1, st: { mode: 'box', rugType: 'foam' } }], {});
  const mode = lay.buttons.find((b) => b.id === 'mode').value, rug = lay.buttons.find((b) => b.id === 'rugType').value;
  assert.ok(mode.includes('P1 play') && mode.includes('P2 mark a box'), mode);
  assert.ok(rug.includes('P2 foam'), rug);
  assert.strictEqual(A.board.layout(A.GAME, [{ slot: 0, st: { mode: 'box' } }], {}).buttons.find((b) => b.id === 'mode').value, 'mark a box', 'one player: just the value');
});

test('the scope spreads 120 samples over the whole box when told they are all there is', () => {
  // (only lineTo is recorded: the buttons' rounded boxes use arcTo; the last trace drawn is the network's output, 119 lineTo)
  const xs = [], g = new Proxy({}, { get: (t, k) => (k === 'lineTo' ? (x) => xs.push(x) : k === 'measureText' ? () => ({ width: 10 }) : t[k] !== undefined ? t[k] : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
  const lay = A.board.layout(A.GAME, A.PLAYER, {}), pts = Array.from({ length: 120 }, (_, i) => ({ x0: 0, x1: 0, x2: 0, y: i / 120 }));
  A.board.draw(g, lay, { scope: { pts, n: 120 } });
  const S = lay.scope, trace = xs.slice(-119), lo = Math.min(...trace), hi = Math.max(...trace);
  assert.ok(lo < S.x + 20 && hi > S.x + S.w - 20, `the trace spans ${lo}..${hi} of ${S.x}..${S.x + S.w}`);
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
