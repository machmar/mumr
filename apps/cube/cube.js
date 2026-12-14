// The cube demo's own logic, with no THREE and no DOM (the headset page, the PC view, the host and the Node tests all use it):
//   * the CUBE: a 12 cm cube of hard plastic, one of the engine's props (engine/client/props.js: pushed by any part of a hand or a controller,
//     held by a pinch or a fist that starts at it, turned with the hand, thrown, carried on a flat hand, resting on the room's tables). Its
//     token 'cube' follows touch; the host keeps it while nobody touches it (this file is the host module too: mumr.json "host": "cube.js");
//   * the settings and the MENU: the app's own (the engine's menu, with Line up, Room setup and Exit, is on the wrist: engine/client/sysmenu.js);
//     the same layout for this player's menu, another player's menu, and the PC view.
(function (C) {
  const M = typeof module !== 'undefined' ? require('../../engine/client/index.js') : globalThis.MUMR;
  const SIZE = 0.12, HALF = SIZE / 2;
  const COLOURS = ['#e8a33d', '#4ea1ff', '#7bd88f', '#ff6b81', '#c792ea'];

  // the cube as a prop: packet 16 belongs to the token 'cube' (mumr.json)
  const PROPS = { name: 'cube', type: 16, items: [{ id: 'cube', label: 'cube', size: SIZE, at: [0.5, 0, HALF] }] };

  const SET = M.settings.make({
    game: { count: 0, colour: { value: 0, cycle: COLOURS.length } },
    player: { ghost: true, model: false, handIrl: false },
  });
  const ACTIONS = ['cubeHere'];                    // (the app's own; the engine's are engine/client/sysmenu.js SysMenu.ACTIONS)

  function menu(st, info) {
    info = info || {};
    return M.menus.grid({ w: 1024, title: 'MUMR cube', note: info.note || '',
      rows: [
        [{ id: 'count', label: 'Count', value: String(st.count) }, { id: 'colour', label: 'Cube colour', value: COLOURS[st.colour % COLOURS.length].slice(1), active: true }, { id: 'cubeHere', label: 'Cube here', value: 'in front of me' }],
        [{ id: 'ghost', label: 'Ghost fingers', value: st.ghost ? 'shown' : 'hidden', active: !!st.ghost }, { label: 'Players', value: String(info.players || 1) }],
        [{ id: 'model', label: 'Room model', value: st.model ? 'shown: move the cube or the viewer' : 'hidden', active: !!st.model, span: 2 }, { id: 'handIrl', label: 'Show hand IRL', value: st.handIrl ? 'on' : 'off', active: !!st.handIrl }],
      ] });
  }

  const session = { game: SET.game, player: SET.player, press: SET.press, actions: ACTIONS };
  // (session and props: what engine/client/host.js takes from a host module)
  Object.assign(C, { SIZE, HALF, COLOURS, PROPS, SET, GAME: SET.game, PLAYER: SET.player, ACTIONS, press: SET.press, menu, session, props: [PROPS] });
})(typeof module !== 'undefined' ? module.exports : (globalThis.CUBE = {}));
