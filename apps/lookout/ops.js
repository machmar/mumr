// What a console button asks of the simulator: the SAME op object the simulator's own World panel sends (Project4 simulator/view/main.js ctl, view/panels.js), and nothing else:
//   { op: 'speed', s } | { op: 'jump', v } | { op: 'act', kind, arg } | { op: 'preset', id } | { op: 'set', lang }
// host.js passes it on to the simulator's host.js as it is (after checking its shape). No THREE and no DOM; tested in ctl.test.js.
(function (K) {
  const C = typeof module !== 'undefined' ? require('./ctl.js') : K;
  const JUMP = { dawn: 'dawn', '0900': 'morning', noon: 'noon', dusk: 'dusk' };              // (the lever's notch names -> the simulator's jump targets)
  // id: the console's button; flags: the simulator's { unplug, powercut } (its dock's `flags`), to toggle. -> the op, or null when the button is not the simulator's (the settings and the
  // faults cover are the Document's: doc.js press, app.js)
  const clamp = (v) => Math.round(Math.max(0.2, Math.min(2.5, v)) * 100) / 100;
  // settings: the simulator's { pop, rate } (its `settings` message), for the steps
  function opFor(id, flags = {}, settings = {}) {
    const [k, v] = String(id).split(':');
    if (k === 'speed' && C.SPEEDS[+v] !== undefined) return { op: 'speed', s: C.SPEEDS[+v] };
    if (k === 'jump' && JUMP[v]) return { op: 'jump', v: JUMP[v] };
    if (k === 'f' && v === 'v12') return { op: 'act', kind: 'unplug', arg: !flags.unplug };
    if (k === 'f' && v === 'power') return { op: 'act', kind: 'powercut', arg: !flags.powercut };
    if (k === 'scn' && ['winter', 'spring', 'summer', 'autumn'].includes(v)) return { op: 'scenario', key: v };
    if (id === 'reset') return { op: 'reset' };
    if (k === 'n' || k === 'r') { const cur = (k === 'n' ? settings.pop : settings.rate) ?? 1; return { op: 'act', kind: k === 'n' ? 'population' : 'rate', arg: clamp(cur + (v === '+' ? 0.25 : -0.25)) }; }
    if (k === 'ev' && ['0', '1', '2.5'].includes(v)) return { op: 'act', kind: 'events', arg: +v };
    if (k === 'do' && ['hawk', 'cat', 'squirrel', 'rain', 'snow'].includes(v)) return { op: 'act', kind: v };
    if (k === 'pop') return { op: 'preset', id: v };
    if (k === 'lang' && (v === 'en' || v === 'cz')) return { op: 'set', lang: v };
    return null;
  }
  Object.assign(K, { opFor });
})(typeof module !== 'undefined' ? module.exports : (globalThis.LK = globalThis.LK || {}));
