// The Lookout's document: its settings and the things the Document keeps (DESIGN.md 9.4, 17). No THREE and no DOM; the page loads it as window.LK,
// the host and the tests require it.
//   feeder   { x, y, yaw }   where the feeder stands on the floor (common frame; yaw: the way its front faces, radians)       anybody asks, the host keeps
//   branch   { x, y, yaw }   where the waiting branch (the birds' waiting tree) stands                                          (the host puts it behind-left of the feeder)
//   console  { x, y, yaw, open, more, jump }   where the world console stands, whether the faults cover is open, which page its settings show, the lever's notch (the last jump)
//   ctl      { knob, lever, jump, by }  what a hand is doing at the console's knob (degrees) and lever (0..1), live, or null when let go
//   bigphone { x, y, yaw }   where the 15" phone stands; its screen is the simulator's own app, in a hidden iframe on every page (phone.js)
//   dock     { x, y, yaw }   where the instrument board stands;  dtab  which of its six panels it shows
//   table    { x, y, yaw }   where the props table stands (its spots are the props' homes: props.js)
//   layout   { room, flip, clear }   the room (its upload time) the set was last fitted into by the host (layout.js), so that it is fitted once per room
//   prop     { id, x, y, z, yaw }   one of the four props (props.js): where it is, sent by the hand that holds it
//   ptap     { n (the sender's count), kind, x, y, dy, at, by }   the last touch on that screen (a tap, or a scroll by dy px) at x, y in the app's 360 x 780 px: every page replays it into its own iframe; by: the player who touched (only that page forwards the app's command)
//   pstore   { ... }         what the app keeps in localStorage (language, the cleared notes): one for everybody
//   camimg   the phone camera's picture, a JPEG, from one page
//   The simulator host's own messages, relayed unchanged by host.js (the page builds an L.RemoteWorld from them, as the simulator's view/main.js does):
//   simfull  the start (and again every minute)   simf frames, 10 Hz   simd the dock, 2 Hz   simsnap the app's snapshot, 1 Hz   simset the settings   (each is `{ k, m }`, m = the message)
//   simhost  the host owns it: a page asks it for something with session.request('lookout:simhost', op) and the op goes to the simulator host as it is (host.js)
(function (K) {
  const P = typeof module !== 'undefined' ? require('./props.js') : K;
  const num = (v) => typeof v === 'number' && Number.isFinite(v);
  const tag = (s) => (typeof s === 'string' && /^[a-z0-9]{1,12}$/.test(s) ? s : 'x');
  // a thing's pose on the floor plan, and its height above the floor when a hand lifted it (z, metres, at most 2; absent on the floor)
  const pose = (e) => (num(e.x) && num(e.y) && num(e.yaw) && Math.abs(e.x) < 1000 && Math.abs(e.y) < 1000 ? Object.assign({ x: e.x, y: e.y, yaw: e.yaw }, num(e.z) && e.z > 0.001 ? { z: Math.min(2, e.z) } : {}) : null);
  // a held prop's turn as the hand holds it: a unit quaternion [x, y, z, w] in the common group's THREE frame (x, z up, -y), or null (upright, turned by yaw)
  const quat = (q) => (Array.isArray(q) && q.length === 4 && q.every(num) && Math.abs(Math.hypot(...q) - 1) < 0.01 ? q.slice() : null);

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
    console: { keep: () => ({ key: 'lookout:console' }), apply(S, e) { const p = pose(e); if (p) { S.doc.console = { x: p.x, y: p.y, yaw: p.yaw, z: p.z, open: !!e.open, more: !!e.more, jump: ['dawn', '0900', 'noon', 'dusk'].includes(e.jump) ? e.jump : null }; S.notify('console', S.doc.console); } } },
    ctl: {
      keep: () => ({ key: 'lookout:ctl' }),
      apply(S, e) { S.doc.ctl = { knob: num(e.knob) ? e.knob : null, lever: num(e.lever) ? e.lever : null, jump: typeof e.jump === 'string' ? e.jump : null, by: Number.isInteger(e.by) ? e.by : null }; S.notify('ctl', S.doc.ctl); },
    },
    bigphone: { keep: () => ({ key: 'lookout:bigphone' }), apply(S, e) { const p = pose(e); if (p) { S.doc.bigphone = p; S.notify('bigphone', p); } } },
    // where the person who uploaded the room stood and looked (common frame), for the host's fit round them
    fitat: { keep: () => ({ key: 'lookout:fitat' }), apply(S, e) { if (num(e.room) && num(e.x) && num(e.y) && Math.abs(e.x) < 1000 && Math.abs(e.y) < 1000) { S.doc.fitat = { room: e.room, x: e.x, y: e.y, yaw: num(e.yaw) ? e.yaw : null }; S.notify('fitat', S.doc.fitat); } } },
    table: { keep: () => ({ key: 'lookout:table' }), apply(S, e) { const p = pose(e); if (p) { S.doc.table = p; S.notify('table', p); } } },
    layout: { keep: () => ({ key: 'lookout:layout' }), apply(S, e) { S.doc.layout = { room: num(e.room) ? e.room : null, flip: !!e.flip, clear: num(e.clear) ? e.clear : null }; S.notify('layout', S.doc.layout); } },
    dock: { keep: () => ({ key: 'lookout:dock' }), apply(S, e) { const p = pose(e); if (p) { S.doc.dock = p; S.notify('dock', p); } } },
    dtab: { keep: () => ({ key: 'lookout:dtab' }), apply(S, e) { if (['scales', 'sound', 'bay', 'seed', 'valid', 'log'].includes(e.tab)) { S.doc.dtab = e.tab; S.notify('dtab', e.tab); } } },
    prop: {
      keep: (e) => ({ key: `lookout:prop:${e.id}` }),
      apply(S, e) { const p = pose(e); if (p && typeof e.id === 'string' && P.IDS.includes(e.id) && num(e.z)) { (S.doc.props = S.doc.props || {})[e.id] = Object.assign({ x: p.x, y: p.y, z: e.z, yaw: p.yaw }, quat(e.q) ? { q: quat(e.q) } : {}); S.notify('prop', e.id); } },
    },
    ptap: {
      keep: () => ({ key: 'lookout:ptap' }),
      apply(S, e) {
        if (!Number.isInteger(e.n) || !['tap', 'scroll'].includes(e.kind) || !num(e.x) || !num(e.y)) return;
        const t = S.doc.ptap = { n: e.n, seq: (S.doc.ptapSeq = (S.doc.ptapSeq || 0) + 1), kind: e.kind, x: Math.max(0, Math.min(360, e.x)), y: Math.max(0, Math.min(780, e.y)), dy: num(e.dy) ? Math.max(-2000, Math.min(2000, e.dy)) : 0, at: num(e.at) ? e.at : 0, by: Number.isInteger(e.by) ? e.by : null };
        (S.doc.ptaps = S.doc.ptaps || []).push(t); if (S.doc.ptaps.length > 16) S.doc.ptaps.shift();       // (every touch that arrives, in order: a page that draws late replays them all)
        S.notify('ptap', t);
      },
    },
    pstore: { keep: () => ({ key: 'lookout:pstore' }), apply(S, e) { if (e.kv && typeof e.kv === 'object' && JSON.stringify(e.kv).length < 20000) { S.doc.pstore = e.kv; S.notify('pstore', e.kv); } } },
    // the phone camera's picture, the simulator's own snapshot() { url (a 320 x 240 JPEG data URL), boxes, t, q }, once a second from one page (camshot.js picks which). Each page sends
    // it under its own key (src: a tag of the page; owned, so that a viewer may send it), and `camimg` is the newest of them: a page that stalls (a hidden tab) is overtaken, not waited for.
    camimg: {
      keep: (e) => ({ key: `lookout:camimg:${tag(e.src)}`, own: true, gone: { k: 'camimg', src: tag(e.src), img: null, at: 0 } }),
      apply(S, e) {
        const i = e.img, ok = i && typeof i.url === 'string' && i.url.startsWith('data:image/jpeg;base64,') && i.url.length < 120000 && Array.isArray(i.boxes) && num(i.t) && num(i.q);
        const all = S.doc.camimgs = S.doc.camimgs || {};
        if (ok) all[tag(e.src)] = { img: { url: i.url, boxes: i.boxes.filter((b) => num(b.x) && num(b.y) && num(b.s) && typeof b.sp === 'string' && num(b.conf)).slice(0, 8), t: i.t, q: i.q }, at: num(e.at) ? e.at : 0 };
        else delete all[tag(e.src)];
        // the one that came in last is shown (the hub keeps them in that order, also for a page that joins): a wrong stamp cannot hold the screen
        S.doc.camimg = ok ? all[tag(e.src)] : Object.values(all).reduce((a, b) => (!a || b.at > a.at ? b : a), null); S.notify('camimg', S.doc.camimg);
      },
    },
    simhost: { keep: () => ({ key: 'lookout:simhost', own: true, gone: { k: 'simhost', up: false } }), apply(S, e) { S.doc.simhost = !!e.up; S.notify('simhost', S.doc.simhost); } },
  };
  // what the simulator host says: kept as the host sent it (`m`), the newest only
  for (const k of ['simfull', 'simf', 'simd', 'simsnap', 'simset']) KINDS[k] = { keep: () => ({ key: `lookout:${k}` }), apply(S, e) { if (e.m && typeof e.m === 'object') { S.doc[k] = e.m; S.notify(k, e.m); } } };

  Object.assign(K, { GAME, PLAYER, ACTIONS, press, KINDS, DEFAULT_FEEDER, pose });
})(typeof module !== 'undefined' ? module.exports : (globalThis.LK = globalThis.LK || {}));
