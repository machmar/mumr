// The Lookout's document: its settings and the things the Document keeps (DESIGN.md 9.4). No THREE and no DOM; the page loads it as window.LK,
// the host and the tests require it.
//   feeder   { x, y, yaw }   where the feeder stands on the floor (common frame; yaw: the way its front faces, radians)       anybody asks, the host keeps
//   branch   { x, y, yaw }   where the waiting branch (the birds' waiting tree) stands                                          (the host puts it behind-left of the feeder)
//   clock    { t, at, speed } the sim's time: t sim seconds at the server time `at` (ms), running at `speed` x since then       the host's
//   asnap    the app's snapshot (core/app.js snapshot()), once a second: what the product knows (the readout rail, later the phone)  the host's
//   wstate   what is really so at the feeder: seed, capacity, dirt, snow, baffle, the bay's fan and heater (the house draws it)  the host's
(function (K) {
  const num = (v) => typeof v === 'number' && Number.isFinite(v);
  const pose = (e) => (num(e.x) && num(e.y) && num(e.yaw) && Math.abs(e.x) < 1000 && Math.abs(e.y) < 1000 ? { x: e.x, y: e.y, yaw: e.yaw } : null);

  const GAME = { pop: 'garden', lang: 'en', truth: false, xray: false, cone: false, volume: 0.7 };      // one set for everybody
  const PLAYER = { quality: null };                                                                      // each player's own: null = automatic
  const ACTIONS = [];
  const press = () => null;                                                                              // no settings button yet (phase 3: the console)

  const DEFAULT_FEEDER = { x: 0, y: 0, yaw: 0 };

  const KINDS = {
    feeder: { keep: () => ({ key: 'lookout:feeder' }), apply(S, e) { const p = pose(e); if (p) { S.doc.feeder = p; S.notify('feeder', p); } } },
    branch: { keep: () => ({ key: 'lookout:branch' }), apply(S, e) { const p = pose(e); if (p) { S.doc.branch = p; S.notify('branch', p); } } },
    clock: {
      keep: () => ({ key: 'lookout:clock' }),
      apply(S, e) { if (num(e.t) && num(e.at) && num(e.speed) && e.speed >= 0 && e.speed <= 4000) { S.doc.clock = { t: e.t, at: e.at, speed: e.speed }; S.notify('clock', S.doc.clock); } },
    },
    asnap: { keep: () => ({ key: 'lookout:asnap' }), apply(S, e) { if (e.s && typeof e.s === 'object' && e.s.live) { S.doc.asnap = e.s; S.notify('asnap', e.s); } } },
    wstate: { keep: () => ({ key: 'lookout:wstate' }), apply(S, e) { if (e.s && typeof e.s === 'object' && num(e.s.seed)) { S.doc.wstate = e.s; S.notify('wstate', e.s); } } },
  };

  // the sim's time of day now, in sim seconds, from the Document's clock and the server's time
  const simTime = (clock, serverNowMs) => (clock ? clock.t + Math.max(0, serverNowMs - clock.at) / 1000 * clock.speed : null);

  Object.assign(K, { GAME, PLAYER, ACTIONS, press, KINDS, DEFAULT_FEEDER, simTime, pose });
})(typeof module !== 'undefined' ? module.exports : (globalThis.LK = globalThis.LK || {}));
