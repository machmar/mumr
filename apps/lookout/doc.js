// The Lookout's document: its settings and the things the Document keeps (DESIGN.md 9.4). No THREE and no DOM; the page loads it as window.LK,
// the host and the tests require it.
//   feeder   { x, y, yaw }   where the feeder stands on the floor (common frame; yaw: the way its front faces, radians)       anybody asks, the host keeps
//   branch   { x, y, yaw }   where the waiting branch (the birds' waiting tree) stands                                          (the host puts it behind-left of the feeder)
//   clock    { t, at, speed } the sim's time: t sim seconds at the server time `at` (ms), running at `speed` x since then       the host's
//   console  { x, y, yaw, open }   where the world console floats (its face turned to the people by the host), and whether the faults cover is open
//   ctl      { knob, lever, jump, by }  what a hand is doing at the console's knob (degrees) and lever (0..1), live, or null when let go
//   bigphone { x, y, yaw, tab, scroll, fscroll, filter, cleared, undo, seen, bird, fat, fan, by }   the 15" phone: where it stands and what its screen shows, the same for everybody: what the app keeps in
//             one phone (the tab, the Feed's filter and sideways scroll, the cleared notes and the undo of Clear, the newest note seen, the open bird, the fattening species, the fan pill; by: the finger that scrolls)
//   pstatus  the host's word on the phone's last command (the app's snack);  camimg  the phone camera's picture, a JPEG, from one page
//   asnap    the app's snapshot (core/app.js snapshot()), once a second: what the product knows (the readout rail, the phone), and `boxes`: where its newest frame's birds are in the phone camera's picture (camboxes.js)  the host's
//   wstate   what is really so at the feeder: seed, capacity, dirt, snow, baffle, the bay's fan and heater (the house draws it)  the host's
(function (K) {
  const num = (v) => typeof v === 'number' && Number.isFinite(v);
  const pose = (e) => (num(e.x) && num(e.y) && num(e.yaw) && Math.abs(e.x) < 1000 && Math.abs(e.y) < 1000 ? { x: e.x, y: e.y, yaw: e.yaw } : null);

  const GAME = { pop: 'garden', lang: 'en', truth: false, xray: false, cone: false, volume: 0.7 };      // one set for everybody
  const PLAYER = { quality: null };                                                                      // each player's own: null = automatic
  const ACTIONS = [];
  const POPS = ['balcony', 'garden', 'village'], LANGS = ['en', 'cz'], SHOWS = ['truth', 'xray', 'cone'];
// the console's settings buttons: the state after the press, or null when it is not one (its other buttons ask the host: app.js)
const press = (id, st) => {
  const [k, v] = String(id).split(':');
  if (k === 'pop' && POPS.includes(v)) return Object.assign({}, st, { pop: v });
  if (k === 'lang' && LANGS.includes(v)) return Object.assign({}, st, { lang: v });
  if (k === 'show' && SHOWS.includes(v)) return Object.assign({}, st, { [v]: !st[v] });
  return null;
};

  const DEFAULT_FEEDER = { x: 0, y: 0, yaw: 0 };

  const KINDS = {
    feeder: { keep: () => ({ key: 'lookout:feeder' }), apply(S, e) { const p = pose(e); if (p) { S.doc.feeder = p; S.notify('feeder', p); } } },
    branch: { keep: () => ({ key: 'lookout:branch' }), apply(S, e) { const p = pose(e); if (p) { S.doc.branch = p; S.notify('branch', p); } } },
    clock: {
      keep: () => ({ key: 'lookout:clock' }),
      apply(S, e) { if (num(e.t) && num(e.at) && num(e.speed) && e.speed >= 0 && e.speed <= 4000) { S.doc.clock = { t: e.t, at: e.at, speed: e.speed, ff: !!e.ff }; S.notify('clock', S.doc.clock); } },
    },
    console: { keep: () => ({ key: 'lookout:console' }), apply(S, e) { const p = pose(e); if (p) { S.doc.console = { x: p.x, y: p.y, yaw: p.yaw, open: !!e.open }; S.notify('console', S.doc.console); } } },
    ctl: {
      keep: () => ({ key: 'lookout:ctl' }),
      apply(S, e) { S.doc.ctl = { knob: num(e.knob) ? e.knob : null, lever: num(e.lever) ? e.lever : null, jump: typeof e.jump === 'string' ? e.jump : null, by: Number.isInteger(e.by) ? e.by : null }; S.notify('ctl', S.doc.ctl); },
    },
    bigphone: {
      keep: () => ({ key: 'lookout:bigphone' }),
      apply(S, e) {
        const p = pose(e); if (!p) return;
        const tabs = ['live', 'feed', 'birds', 'insights', 'device'], str = (v, d) => (typeof v === 'string' && v.length < 40 ? v : d);
        const id = (v) => (Number.isInteger(v) && v >= 0 ? v : null);
        S.doc.bigphone = { x: p.x, y: p.y, yaw: p.yaw, tab: tabs.includes(e.tab) ? e.tab : 'live', scroll: num(e.scroll) ? Math.max(0, Math.min(6000, e.scroll)) : 0, fscroll: num(e.fscroll) ? Math.max(0, Math.min(400, e.fscroll)) : 0,
          filter: ['all', 'food', 'alarm', 'sound', 'device'].includes(e.filter) ? e.filter : 'all', cleared: id(e.cleared) || 0, undo: id(e.undo), seen: id(e.seen), bird: str(e.bird, null),
          fat: str(e.fat, null), fan: ['-1', '0', '1'].includes(e.fan) ? e.fan : null, by: Number.isInteger(e.by) ? e.by : null };
        S.notify('bigphone', S.doc.bigphone);
      },
    },
    // the host's word on the last command from the phone ('sending' | 'confirmed' | 'noanswer' | null)
    pstatus: {
      keep: () => ({ key: 'lookout:pstatus' }),
      apply(S, e) { S.doc.pstatus = { state: ['sending', 'confirmed', 'noanswer'].includes(e.state) ? e.state : null, label: typeof e.label === 'string' ? e.label.slice(0, 60) : '', at: num(e.at) ? e.at : 0 }; S.notify('pstatus', S.doc.pstatus); },
    },
    // the phone camera's picture (a JPEG data URL, 640 x 480, under 40 KB), made once a second by one page: the PC view if one is open, else the lowest player (it is that page's, so a viewer may send it)
    camimg: {
      keep: () => ({ key: 'lookout:camimg', own: true, gone: { k: 'camimg', jpg: null, at: 0 } }),
      apply(S, e) { const ok = typeof e.jpg === 'string' && e.jpg.startsWith('data:image/jpeg;base64,') && e.jpg.length < 60000; S.doc.camimg = ok ? { jpg: e.jpg, at: num(e.at) ? e.at : 0 } : null; S.notify('camimg', S.doc.camimg); },
    },
    asnap: { keep: () => ({ key: 'lookout:asnap' }), apply(S, e) {
        if (e.s && typeof e.s === 'object' && e.s.live) { S.doc.asnap = e.s; S.doc.camboxes = Array.isArray(e.boxes) ? e.boxes.filter((b) => num(b.x) && num(b.y) && num(b.s) && typeof b.sp === 'string' && num(b.conf)).slice(0, 8) : []; S.notify('asnap', e.s); }
      } },
    wstate: { keep: () => ({ key: 'lookout:wstate' }), apply(S, e) { if (e.s && typeof e.s === 'object' && num(e.s.seed)) { S.doc.wstate = e.s; S.notify('wstate', e.s); } } },
  };

  // the sim's time of day now, in sim seconds, from the Document's clock and the server's time
  const simTime = (clock, serverNowMs) => (clock ? clock.t + Math.max(0, serverNowMs - clock.at) / 1000 * clock.speed : null);

  Object.assign(K, { GAME, PLAYER, ACTIONS, press, KINDS, DEFAULT_FEEDER, simTime, pose });
})(typeof module !== 'undefined' ? module.exports : (globalThis.LK = globalThis.LK || {}));
