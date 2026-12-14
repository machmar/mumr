// WHO IS WHO in the webcam's picture (issue #6, 2026-12-14): the person detector (segmenter.js, MediaPipe's pose landmarker) finds people in the picture with
// 33 landmarks and a mask each, but not which player each one is; the players' headsets say where their eyes and wrists are. Each tracked player is projected
// into the picture and paired with the detected person whose head (and wrists) are nearest, measured in metres at that player's distance, so that a near and a
// far player are judged alike. A pair further apart than GATE is no pair: a person the headsets do not know (a spectator) is left alone, and a player the
// detector does not see gets no mask (the page then draws nothing for them rather than a blob where nobody is). No THREE and no DOM.
//
//   match(players, poses) -> Map(poseIndex -> slot)
//     players  [{ slot, head: [u, v], hands: [[u, v], ...], perM }]   (picture 0..1, top-left origin; perM: picture units (of the height) per metre at the
//                                                                     player's distance; u is scaled by the picture's aspect before measuring)
//     poses    [{ head: [u, v] | null, hands: [[u, v], ...] }]       (poseOf(landmarks) makes one from MediaPipe's 33 landmarks)
//     aspect   width / height of the picture (default 16 / 9)
//   poseOf(landmarks, minVis) -> { head, hands, box }                 the head: the mean of the nose and the eyes that are seen; the wrists that are seen
(function (M) {
  const GATE = 0.45;            // m: a player's head this far from a person's head (plus half the wrists' miss) is not that person
  const HAND_W = 0.5;           // how much the wrists count against the head
  const MIN_VIS = 0.5;          // a landmark less visible than this is not used
  const HEAD = [0, 2, 5], WRISTS = [15, 16];

  function poseOf(lm, minVis = MIN_VIS) {
    if (!Array.isArray(lm) || lm.length < 17) return null;
    const seen = (i) => lm[i] && Number.isFinite(lm[i].x) && Number.isFinite(lm[i].y) && (lm[i].visibility === undefined || lm[i].visibility >= minVis);
    const hs = HEAD.filter(seen), head = hs.length ? [hs.reduce((a, i) => a + lm[i].x, 0) / hs.length, hs.reduce((a, i) => a + lm[i].y, 0) / hs.length] : null;
    const hands = WRISTS.filter(seen).map((i) => [lm[i].x, lm[i].y]);
    let x0 = 1, y0 = 1, x1 = 0, y1 = 0;
    for (const p of lm) if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }
    return { head, hands, box: x1 > x0 ? [x0, y0, x1, y1] : null };
  }

  function match(players, poses, aspect = 16 / 9) {
    const d = (a, b) => Math.hypot((a[0] - b[0]) * aspect, a[1] - b[1]);
    const pairs = [];
    (players || []).forEach((pl) => {
      if (!pl || !pl.head || !(pl.perM > 0)) return;
      (poses || []).forEach((po, i) => {
        if (!po || !po.head) return;
        let cost = d(pl.head, po.head) / pl.perM;
        const ph = pl.hands || [], qh = po.hands || [];
        if (ph.length && qh.length) cost += HAND_W * (ph.reduce((a, h) => a + Math.min(...qh.map((q) => d(h, q))), 0) / ph.length) / pl.perM;
        if (cost < GATE) pairs.push({ i, slot: pl.slot, cost });
      });
    });
    pairs.sort((a, b) => a.cost - b.cost);
    const out = new Map(), taken = new Set();
    for (const p of pairs) if (!out.has(p.i) && !taken.has(p.slot)) { out.set(p.i, p.slot); taken.add(p.slot); }
    return out;
  }

  M.peoplematch = { match, poseOf, GATE, HAND_W, MIN_VIS };
})(typeof module !== 'undefined' ? (module.exports = require('../ns.js')) : (globalThis.MUMR = globalThis.MUMR || {}));
