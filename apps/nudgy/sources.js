// Everybody's hands and feet for Nudgy's simulation (sim.advance). The engine's sources (hands.js: { id, points, joints }, on this page's
// floor plan, this player's and the others' alike) are Nudgy's own format, less the flat hand's platform, which Project2's share.js worked
// out for the other players' hands (withPlat): here it is worked out for every hand with 25 joints. Feet (sources marked `foot`) push the
// loco only while the game's Feet setting is 'kick'. No THREE and no DOM.
(function (A) {
  const N = typeof module !== 'undefined' ? require('./mr/index.js') : globalThis.NUDGY;

  // (WebXR joint order: wrist 0, index knuckle 6, middle knuckle 11 and tip 14, little finger knuckle 21.)
  function withPlat(s) {
    const j = s.joints;
    if (s.plat !== undefined || !Array.isArray(j) || j.length !== 25) return s;
    const plat = N.mr.hands.palmPlatform({ wrist: j[0], index: j[6], middle: j[11], pinky: j[21], tip: j[14] });
    return plat ? Object.assign({}, s, { plat }) : s;
  }

  function forSim(everyone, game) {
    const kick = !!game && game.feet === 'kick', out = [];
    for (const s of everyone || []) if (!s.foot || kick) out.push(s.foot ? s : withPlat(s));
    return out;
  }

  A.sources = { forSim, withPlat };
  if (typeof module !== 'undefined') module.exports = A.sources;
})(typeof module !== 'undefined' ? {} : (globalThis.NUDGY_APP = globalThis.NUDGY_APP || {}));
