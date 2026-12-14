// SETTINGS made from one table (2026-12-14): what a settings button does is usually a toggle, the next of a few choices, or a step, so an app
// says which and gets the Session's `game`, `player` and `press` (session.js) without writing a press() of its own. No THREE and no DOM.
//
//   const set = M.settings.make({
//     game:   { count: 0, colour: { value: 0, cycle: 5 }, mode: { value: 'pile', choices: ['pile', 'island'] }, n: { value: 10, step: 10, min: 10 } },
//     player: { ghost: true },
//   });
//   new Session(link, { game: set.game, player: set.player, press: set.press })        (createApp: session: { ...set, actions, kinds })
//
// The button ids: a setting's own name; with `step`, also name+ and name- (the name alone adds a step). What each does:
//   true / false               toggles                      { cycle: n }          the next of 0 .. n-1
//   { choices: [...] }         the next of the list          { step, min, max }    adds or takes a step, kept between min and max
//   a plain number             adds 1                        { value, fixed: true } no button: the app sets it (S.setGame)
// press(id, st) for an id that is none of them returns `more(id, st)` if given (an app's own buttons), else null.
(function (M) {
  function make({ game = {}, player = {}, more = null } = {}) {
    const rules = {}, out = { game: {}, player: {} };
    for (const [part, table] of [['game', game], ['player', player]]) {
      for (const [name, d] of Object.entries(table)) {
        const r = d !== null && typeof d === 'object' && !Array.isArray(d) ? d : { value: d };
        out[part][name] = r.value;
        rules[name] = r;
      }
    }
    const clamp = (r, v) => Math.max(r.min === undefined ? -Infinity : r.min, Math.min(r.max === undefined ? Infinity : r.max, v));
    function press(id, st) {
      const m = /^(.*?)([+-])$/.exec(id), name = m && rules[m[1]] ? m[1] : id, r = rules[name];
      if (!r || r.fixed) return more ? more(id, st) : null;
      const v = st[name] === undefined ? r.value : st[name];
      let next;
      if (m && rules[m[1]]) next = clamp(r, v + (m[2] === '+' ? 1 : -1) * (r.step || 1));
      else if (typeof r.value === 'boolean') next = !v;
      else if (r.choices) next = r.choices[(r.choices.indexOf(v) + 1) % r.choices.length];
      else if (r.cycle) next = ((v | 0) + 1) % r.cycle;
      else if (typeof r.value === 'number') next = clamp(r, v + (r.step || 1));
      else return more ? more(id, st) : null;
      return Object.assign({}, st, { [name]: next });
    }
    return { game: out.game, player: out.player, press };
  }
  M.settings = { make };
})(typeof module !== 'undefined' ? (module.exports = require('./ns.js')) : (globalThis.MUMR = globalThis.MUMR || {}));
