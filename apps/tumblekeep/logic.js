// Tumblekeep's session: the shared state the host keeps in the Document (`tkstate`, read by every page as `doc.tumble`), the general board
// that stands beside the table for everybody, and each side's display at its end: what they say, and where (stand.js draws them). No THREE, no DOM, so Node tests it (app.test.js); the
// page loads it as window.APP.
(function (A) {
  const node = typeof module !== 'undefined';
  const MP = node ? require('./maps.js') : globalThis.TUMBLE;
  const R = node ? Object.assign({}, require('./rules.js'), require('./marble.js')) : globalThis.TUMBLE;
  const CO = node ? require('./course.js') : globalThis.TUMBLE;
  const SIDES = [{ label: 'Orange', colour: 0xd9822b, glow: 0xff6500 }, { label: 'Blue', colour: 0x2b8cd9, glow: 0x006fff }];
  const EMPTY = { phase: 'setup', map: 's', table: null, sides: {}, boulders: [], gates: [100, 100], gold: [0, 0], hits: [0, 0], winner: null, numb: {}, say: '' };

  const KINDS = { tkstate: {
    keep: () => ({ key: 'tumble:state' }),
    apply(sess, e) { if (e.s && typeof e.s === 'object' && typeof e.s.phase === 'string' && Array.isArray(e.s.hits)) { sess.doc.tumble = e.s; sess.notify('tumble', e.s); } },
  } };
  const players = (s, k) => Object.keys(s.sides || {}).filter((slot) => s.sides[slot] === k).map((slot) => `P${+slot + 1}`).join(' ') || 'nobody';

  // ---- the displays: what each says and where its stones (the buttons) lie, in pixels of a slab px x py big and w m wide. stand.js draws them; the engine only presses them
  // (`boards` with panel: false), by { w, h, buttons }. A stone that is `off` lies flat and mossy and cannot be pressed. bare: how much of the slab the giant's fingers need at the top
  const FACE = { main: { w: 0.56, px: 1200, py: 910, bare: 110 }, side: { w: 0.3, px: 640, py: 900 } };
  const lay = (f, face, buttons = []) => ({ w: f.px, h: f.py, buttons, face });
  const cell = (id, label, value, x, y, w, h, o) => Object.assign({ id, label, value, x, y, w, h, active: false, off: false }, o);

  // the Game settings page of the general board: one for the whole table (Rule 1), each stone goes on to its next choice
  function settingsBoard(s, info) {
    const set = s.set || {}, n = R.changed(set), stones = R.SETTINGS.map((x, i) => {
      const v = set[x.id] === undefined ? x.def : set[x.id], c = x.choices.find((q) => q[0] === v) || x.choices[0];
      return cell(`set:${x.id}`, x.label, c[1], 60 + (i % 3) * 365, 264 + Math.floor(i / 3) * 95, 350, 86, { active: v !== x.def, off: !!x.setup && s.phase !== 'setup' });
    });
    return lay(FACE.main, { kind: 'settings', title: 'Game settings', note: info.note || (s.phase === 'setup' ? 'Press a stone for its next choice' : 'The mossy ones only before a match') },
      stones.concat([cell('normal', 'Back to normal', n ? `${n} changed` : 'nothing changed', 60, 738, 532, 112, { off: !n }), cell('main', 'Done', 'back to the display', 607, 738, 533, 112)]));
  }
  // the general board: s = doc.tumble (null before the host has said anything), info = { note }
  function board(s, info = {}) {
    s = Object.assign({}, EMPTY, s || {});
    if (s.page === 'settings') return settingsBoard(s, info);
    const n = R.changed(s.set), changed = n ? `${n} changed` : 'all normal';
    if (s.phase === 'setup') {
      const t = s.table, map = MP.MAPS.find((m) => m.id === s.map) || MP.MAPS[0], min = MP.minTable(s.map), small = t && (2 * t.hx < min.l - 1e-9 || 2 * t.hy < min.w - 1e-9), still = !(t && t.virtual);
      const hint = !t ? 'Point at a real table and pinch, or put a virtual one here' : small ? `This table is too small: the map needs ${min.l} x ${min.w} m` : still ? '' : 'Move the table with a fist inside it, turn it with two';
      return lay(FACE.main, { kind: 'setup', title: 'Tumblekeep', note: info.note || s.say || hint, map: { id: map.id, label: map.label } }, [cell('map', 'Next map', '', 90, 666, 490, 92),
        cell('start', 'Start', 'stand at your end', 640, 306, 480, 190, { off: !t || !!small, big: true }), cell('virtual', 'Virtual table', t ? 'move it here' : 'put one here', 640, 522, 480, 112),
        cell('lower', 'Lower', still ? '' : `now ${Math.round(t.z * 100)} cm`, 640, 658, 230, 100, { off: still }), cell('raise', 'Higher', still ? '' : '+5 cm', 890, 658, 230, 100, { off: still }),
        cell('settings', 'Game settings', changed, 90, 780, 1030, 88, { active: n > 0 })]);
    }
    // (blue on the left: its end of the table is on the left of whoever looks at this display)
    return lay(FACE.main, { kind: 'match', title: s.phase === 'over' ? `${SIDES[s.winner].label} wins` : 'Tumblekeep', note: info.note || s.say || '', gates: [1, 0].map((k) => ({ side: k, label: SIDES[k].label, left: Math.round(s.gates[k]), hits: s.hits[k] })) },
      [cell('again', 'Again', s.phase === 'over' ? 'a new match' : 'start over', 90, 724, 320, 130), cell('settings', 'Settings', changed, 440, 724, 320, 130, { active: n > 0 }), cell('end', 'End', 'change map or table', 790, 724, 320, 130)]);
  }
  // one side's display, at its end of the table: its gold, its gate, its boulder, the prices, its players. lit: how many of the boulder's ten lights still burn; making: it is being made
  function sideBoard(s, k) {
    s = Object.assign({}, EMPTY, s || {});
    const b = s.boulders[k] || {}, hp = b.state === 'rolling' ? b.hp || 0 : 100;
    return lay(FACE.side, { kind: 'side', side: k, title: s.phase === 'over' ? (s.winner === k ? 'You win' : 'You lose') : SIDES[k].label, gold: Math.floor(s.gold[k]), gate: Math.round(s.gates[k]),
      making: b.state === 'building', lit: R.marble(b.n || 1 + k).sections.filter((x) => hp > x.dies).length, boulder: b.state === 'building' ? 'being made' : b.state === 'ready' ? 'ready!' : b.state || '-', prices: R.T.COST, trap: s.set && s.set.features === 0 ? null : (s.traps || []).filter((x) => x.side === k).length >= MP.MAPS.find((m) => m.id === s.map).traps.length ? 'all set' : 'trap', players: players(s, k) });
  }

  // where they stand (common frame; c: the course, null: no table yet): the general one beside the table, each side's at its end, turned to the player there. h: a slab's middle over the floor
  const facing = (p, at) => Math.atan2(at[1] - p[1], at[0] - p[0]);
  function mainPose(c) {
    if (!c) return { x: 0.8, y: 0, h: 1.3, yaw: Math.PI, pitch: 0.15 };
    const p = CO.toCommon(c, [0, -(c.table.hy + 0.3), 0]);
    return { x: p[0], y: p[1], h: c.table.z + 0.5, yaw: facing(p, CO.toCommon(c, [0, 0, 0])), pitch: 0.15 };
  }
  function sidePose(c, k) {
    if (!c) return null;
    const s = k ? -1 : 1, p = CO.toCommon(c, [-s * (c.table.hx + 0.12), s * (c.table.hy + 0.12), 0]);
    return { x: p[0], y: p[1], h: c.table.z + 0.45, yaw: facing(p, CO.toCommon(c, [-s * (c.table.hx + 0.6), 0, 0])), pitch: 0.2 };
  }
  // a map as a plan, as one sees the table when one looks at the general display: { roads: [{ side, P: [[right, up]] }] } in metres round its middle
  const plans = new Map();
  function plan(id) {
    if (!plans.has(id)) {
      const m = MP.minTable(id), c = CO.courseOf({ table: { cx: 0, cy: 0, ang: 0, hx: m.l / 2, hy: m.w / 2, z: 0 }, map: id }), P = (list) => list.map((p) => [-p[0], -p[1]]);
      plans.set(id, { roads: c.lanes.flatMap((l, k) => [l.main, l.side].filter(Array.isArray).map((p) => ({ side: k, P: P(p) }))) });
    }
    return plans.get(id);
  }

  const session = { game: {}, player: {}, actions: [], press: () => null, kinds: KINDS };
  Object.assign(A, { SIDES, KINDS, FACE, board, sideBoard, mainPose, sidePose, plan, session });
})(typeof module !== 'undefined' ? module.exports : (globalThis.APP = {}));
