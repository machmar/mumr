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

  // Which of this player's hands marks: the one that started a mark keeps it until the mark is finished (busy: the marker is in the middle
  // of one, a box's steps included), whatever the other hand does (Marek, 2026-12-03: it swapped hands mid-draw). Between marks a pinching
  // hand starts the next one; with no pinch the last hand aims, or the first one there. own: [{ id, pinch }]; -> a hand id or null.
  function markHand(locked, own, busy) {
    if (locked && busy) return locked;
    const p = (own || []).find((s) => s.pinch);
    if (p) return p.id;
    return (own || []).some((s) => s.id === locked) ? locked : own && own.length ? own[0].id : null;
  }

  // Where a marking ray comes down (Marek, 2026-12-04: boxes on tables and on other boxes): on the first top it meets on its way down
  // (surfaces: Nudgy Room surfaces { cx, cy, hx, hy, ang, z }, the room's tops and the marked boxes'), else on the floor. from: [x, y, h]
  // on the floor plan, dir: its direction there (z up). -> { to: [x, y], z } or null when it does not come down within 8 m.
  function aimHit(from, dir, surfaces) {
    if (!(dir[2] < -0.08)) return null;
    let best = { t: -from[2] / dir[2], z: 0 };
    if (!(best.t > 0 && best.t < 8)) return null;
    for (const s of surfaces || []) {
      const t = (s.z - from[2]) / dir[2];
      if (!(t > 0 && t < best.t)) continue;
      const x = from[0] + dir[0] * t - s.cx, y = from[1] + dir[1] * t - s.cy, c = Math.cos(s.ang || 0), sn = Math.sin(s.ang || 0);
      if (Math.abs(c * x + sn * y) <= s.hx && Math.abs(-sn * x + c * y) <= s.hy) best = { t, z: s.z };
    }
    return { to: [from[0] + dir[0] * best.t, from[1] + dir[1] * best.t], z: best.z };
  }

  A.sources = { forSim, withPlat, markHand, aimHit };
  if (typeof module !== 'undefined') module.exports = A.sources;
})(typeof module !== 'undefined' ? {} : (globalThis.NUDGY_APP = globalThis.NUDGY_APP || {}));
