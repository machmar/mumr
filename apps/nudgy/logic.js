// Nudgy's settings: what is one for the game and what is each player's own, what a button does (the state after it). No THREE, no DOM:
// Node tests it (logic.test.js), the page loads it as window.NUDGY_APP. The keys are Project2's mr/panel.js minus what one shared panel
// replaces (follow, graphs out, wrist graphs, panel hidden, ghost fingers) and what the engine does (line-up, room setup, room supply);
// Obstacles and Feet are game keys here (rule 1: everybody sees the same). Spec 6.1.
(function (A) {
  const GAME = { ctrl: 'int8', battery: 'fresh', floor: 'wood', tablesSolid: false, showObstacles: true, netView: false, hasNet: false, netName: '', balls: 0, feet: 'kick' };
  const PLAYER = { mode: 'play', rugType: 'rug' };
  const OWN = Object.keys(PLAYER);
  const ACTIONS = ['reset', 'ball'];
  const CYCLES = {
    ctrl: ['int8', 'float', 'teacher', 'loaded'],
    battery: ['fresh', 'mid', 'low'],
    floor: ['wood', 'laminate', 'tiles', 'carpet'],
    mode: ['play', 'box', 'rug', 'erase'],
    rugType: ['rug', 'fringed', 'carpet', 'pile', 'foam'],      // marks.js RUG_TYPES; (est.) = not one of the trained floors
    feet: ['off', 'show', 'kick'],                              // the headset's guess of the feet: not used, ghost shoes, shoes that kick
  };
  const TOGGLES = ['showObstacles', 'tablesSolid', 'netView'];

  function press(id, st) {
    const s = Object.assign({}, GAME, PLAYER, st);
    if (CYCLES[id]) {
      const list = id === 'ctrl' && !s.hasNet ? CYCLES.ctrl.filter((k) => k !== 'loaded') : CYCLES[id];
      s[id] = list[(list.indexOf(s[id]) + 1) % list.length];
    } else if (TOGGLES.includes(id)) s[id] = !s[id];
    else return null;
    return s;
  }

  Object.assign(A, { GAME, PLAYER, OWN, ACTIONS, CYCLES, TOGGLES, press });
  if (typeof module !== 'undefined') A.board = require('./board.js');
})(typeof module !== 'undefined' ? module.exports : (globalThis.NUDGY_APP = globalThis.NUDGY_APP || {}));
