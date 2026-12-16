// The app's plain logic: its settings, its props, its menu. No THREE, no DOM, so Node tests it (app.test.js), the page loads it as window.APP,
// and the PC host runs it (mumr.json "host": "logic.js": it exports `session` and `props`). Copy this folder (tools/new-app.js does) and change it.
// docs/GUIDE.md says what to use for what.
(function (A) {
  const M = typeof module !== 'undefined' ? require('../../engine/client/index.js') : globalThis.MUMR;
  const COLOURS = ['tomato', 'gold', 'mediumseagreen', 'deepskyblue', 'orchid'];

  // the settings (engine/client/settings.js): a button with the same id changes each one, for everybody (game) or for its player (player)
  const SET = M.settings.make({
    game: { count: 0 },                                          // (a plain number: its button adds 1)
    player: { colour: { value: 0, cycle: COLOURS.length } },     // (the next of five)
  });
  const ACTIONS = ['hello'];                  // buttons that happen at the menu owner's headset (app.js onAction)

  // a shared thing to pick up (engine/client/props.js): every player can push it, pinch or grab it, throw it; packet 16 belongs to its token
  // (mumr.json "bodies" and "owned"); the host keeps it while nobody touches it
  const PROPS = { name: 'block', type: 16, items: [{ id: 'block', label: 'block', size: [0.1, 0.06, 0.06], at: [0.5, 0, 0.03], colour: 0x4ea1ff }] };

  // The app's floating menu: for this player, for the others' and for the PC view. st = that player's state, info = what its owner says about it.
  function menu(st, info) {
    info = info || {};
    return M.menus.grid({ w: 1024, title: 'MUMR tumblekeep', note: info.note || '',
      rows: [[{ id: 'count', label: 'Count', value: String(st.count) }, { id: 'colour', label: 'My colour', value: COLOURS[st.colour % COLOURS.length], active: true }, { id: 'hello', label: 'Say hello', value: 'at my headset' }]] });
  }

  const session = { game: SET.game, player: SET.player, press: SET.press, actions: ACTIONS };
  Object.assign(A, { COLOURS, SET, ACTIONS, PROPS, menu, session, props: [PROPS], press: SET.press });
})(typeof module !== 'undefined' ? module.exports : (globalThis.APP = {}));
