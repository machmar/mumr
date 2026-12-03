// What the loco is doing, in a few words, and the colour to say it in (moved out of Project2's mr/panel.js, whose menu is gone: the shared
// panel is board.js). Kept as N.mr.panel.stateText, the name graphs.js calls it by.
(function (N) {
  const COL = { dim: '#9aa3b2', setp: '#7bd88f', current: '#ff9f43' };
  function stateText(sim) {
    const r = sim && sim.last;
    let text = 'waiting', color = COL.dim;
    if (r) {
      if (r.asleep) text = 'asleep';
      else if (r.uNext !== 0) { text = r.uNext > 0 ? 'driving forward' : 'driving backward'; color = COL.setp; }
      else text = 'stopped';
      if (r.override !== 'none' && r.override !== 'sleep') { text += ` · supervisor: ${r.override}`; color = COL.current; }
      if (r.truth.lifted) text += ' · in the air';
    }
    return { text, color };
  }
  N.mr = N.mr || {};
  N.mr.panel = Object.assign(N.mr.panel || {}, { stateText });
})(typeof module !== 'undefined' ? (module.exports = require('../core/ns.js')) : (globalThis.NUDGY = globalThis.NUDGY || {}));
