// Tumblekeep's session: the shared state the host keeps in the Document (`tkstate`, read by every page as `doc.tumble`), the general board
// that stands beside the table for everybody, and each side's display at its end: what they say, and where (stand.js draws them). No THREE, no DOM, so Node tests it (app.test.js); the
// page loads it as window.APP.
(function (A) {
  const node = typeof module !== 'undefined';
  const MP = node ? require('./maps.js') : globalThis.TUMBLE;
  const R = node ? Object.assign({}, require('./rules.js'), require('./marble.js')) : globalThis.TUMBLE;
  const CO = node ? require('./course.js') : globalThis.TUMBLE, TD = node ? require('./tabledrag.js') : globalThis.TUMBLE, N = node ? require('./net.js') : globalThis.TUMBLE;
  const SIDES = [{ label: 'Orange', colour: 0xd9822b, glow: 0xff6500 }, { label: 'Blue', colour: 0x2b8cd9, glow: 0x006fff }];
  const EMPTY = { phase: 'setup', map: 's', table: null, sides: {}, boulders: [], gates: [100, 100], gold: [0, 0], hits: [0, 0], winner: null, numb: {}, say: '' };

  const KINDS = { tkstate: {
    keep: () => ({ key: 'tumble:state' }),
    apply(sess, e) { if (e.s && typeof e.s === 'object' && typeof e.s.phase === 'string' && Array.isArray(e.s.hits)) { sess.doc.tumble = e.s; sess.notify('tumble', e.s); } },
  } };
  const players = (s, k) => Object.keys(s.sides || {}).filter((slot) => s.sides[slot] === k).map((slot) => `P${+slot + 1}`).join(' ') || 'nobody';

  // ---- the displays: what each says and where its stones (the buttons) lie, in pixels of a slab px x py big and w m wide. stand.js draws them; the engine only presses them
  // (`boards` with panel: false), by { w, h, buttons }. A stone that is `off` lies flat and mossy and cannot be pressed. bare: how much of the slab the giant's fingers need at the top
  const FACE = { main: { w: 0.56, px: 1200, py: 910, bare: 110 }, side: { w: 0.3, px: 640, py: 900 }, words: { w: 0.17, px: 800, py: 480 } };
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
  // the Tables page, the only place where tables can be changed, and only in Setup: pick a real one, or put a virtual one and change it with fists (tabledrag.js) or with these stones,
  // each one step: what it asks the host for (referee.js). Left, right, away and nearer as one sees the table from before this board
  const STEPS = { shorter: ['nudge', { l: -0.1 }], longer: ['nudge', { l: 0.1 }], narrower: ['nudge', { w: -0.1 }], wider: ['nudge', { w: 0.1 }], lower: ['raise', { dz: -0.05 }], raise: ['raise', { dz: 0.05 }],
    turnleft: ['nudge', { turn: Math.PI / 12 }], turnright: ['nudge', { turn: -Math.PI / 12 }], left: ['nudge', { x: 0.05 }], right: ['nudge', { x: -0.05 }], away: ['nudge', { y: -0.05 }], nearer: ['nudge', { y: 0.05 }] };
  const metres = (v) => v.toFixed(2), needs = (map) => { const m = MP.minTable(map.id); return `${map.label} needs ${m.l} x ${m.w} m`; };
  const tooSmall = (t, id) => { const m = MP.minTable(id); return !!t && (2 * t.hx < m.l - 1e-9 || 2 * t.hy < m.w - 1e-9); };
  function tablesBoard(s, info) {
    const t = s.table, map = MP.mapById(s.map), small = tooSmall(t, s.map), own = !!t && !!t.virtual, l = t ? 2 * t.hx : 0, w = t ? 2 * t.hy : 0, min = MP.minTable(s.map), [low, high] = MP.HEIGHTS, e = 1e-6;
    const can = { shorter: l > min.l + e, longer: l < MP.MAX_TABLE.l - e, narrower: w > min.w + e, wider: w < Math.min(l, MP.MAX_TABLE.w) - e, lower: t && t.z > low + e, raise: t && t.z < high - e };
    const step = (id, icon, x, y, w_, h) => cell(id, '', '', x, y, w_, h, { icon, off: !own || can[id] === false });
    const rows = [['Length', t && `${metres(l)} m`, 'shorter', 'longer'], ['Width', t && `${metres(w)} m`, 'narrower', 'wider'], ['Height', t && `${Math.round(t.z * 100)} cm`, 'lower', 'raise']];
    const hint = !t ? 'Point at a real table and pinch, or put a virtual one here' : small ? `This table is too small: ${needs(map)}` : own ? 'One fist inside the table moves it. Two turn it, and pull it bigger or smaller' : 'Point at another table and pinch, or put a virtual one here';
    return lay(FACE.main, { kind: 'tables', title: 'Tables', note: info.note || s.say || hint, table: t && { l, w, what: own ? 'Virtual table' : 'Real table' }, map: { id: map.id, needs: needs(map) }, rows: rows.map(([label, value], i) => ({ label, value: value || '-', y: 330 + i * 154 })) },
      [step('turnleft', 'ccw', 60, 264, 130, 100), step('away', 'up', 236, 264, 180, 100), step('turnright', 'cw', 462, 264, 130, 100), step('left', 'left', 60, 424, 110, 146), step('right', 'right', 482, 424, 110, 146), step('nearer', 'down', 236, 620, 180, 100),
        ...rows.flatMap(([, , less, more], i) => [step(less, 'minus', 640, 264 + i * 154, 130, 132), step(more, 'plus', 1010, 264 + i * 154, 130, 132)]),
        cell('virtual', 'Virtual table', own ? 'move it here' : 'put one here', 60, 744, 532, 112), cell('main', 'Done', 'back to the display', 607, 744, 533, 112)]);
  }
  // the state as it looks while the virtual table is held by fists or moved by the stones, before the course is laid there. held: { cx, cy, ang, hx, hy, z } (net.js), or null
  const shown = (s, held) => (s && s.table && held ? Object.assign({}, s, { table: Object.assign({}, s.table, ...N.PLACE.map((k) => ({ [k]: held[k] }))) }) : s);
  // the general board: s = doc.tumble (null before the host has said anything), info = { note }
  function board(s, info = {}) {
    s = Object.assign({}, EMPTY, s || {});
    if (s.page === 'settings') return settingsBoard(s, info);
    if (s.page === 'tables' && s.phase === 'setup') return tablesBoard(s, info);
    const n = R.changed(s.set), changed = n ? `${n} changed` : 'all normal';
    if (s.phase === 'setup') {
      const t = s.table, map = MP.mapById(s.map), small = tooSmall(t, s.map), must = !t || small;
      const hint = !t ? 'First a table: press Tables' : small ? `This table is too small: ${needs(map)}. Press Tables` : '';
      return lay(FACE.main, { kind: 'setup', title: 'Tumblekeep', note: info.note || s.say || hint, map: { id: map.id, label: map.label } }, [cell('map', 'Next map', '', 90, 666, 490, 92),
        cell('start', 'Start', 'stand at your end', 640, 306, 480, 270, { off: must, big: true }), cell('tables', 'Tables', !t ? 'pick a real one, or a virtual one' : `${t.virtual ? 'virtual' : 'real'}, ${metres(2 * t.hx)} x ${metres(2 * t.hy)} m`, 640, 600, 480, 268, { big: must, active: must }),
        cell('settings', 'Game settings', changed, 90, 780, 490, 88, { active: n > 0 })]);
    }
    // (blue on the left: its end of the table is on the left of whoever looks at this display)
    return lay(FACE.main, { kind: 'match', title: s.phase === 'over' ? `${SIDES[s.winner].label} wins` : 'Tumblekeep', note: info.note || s.say || '', gates: [1, 0].map((k) => ({ side: k, label: SIDES[k].label, left: Math.round(s.gates[k]), hits: s.hits[k] })) },
      [cell('again', 'Again', s.phase === 'over' ? 'a new match' : 'start over', 90, 724, 320, 130), cell('settings', 'Settings', changed, 440, 724, 320, 130, { active: n > 0 }), cell('end', 'End', 'change map or table', 790, 724, 320, 130)]);
  }
  // one side's display, at its end of the table: its gold, its gate, its boulder, the prices, its players. lit: which places of the boulder's upper line (marble.js) still shine; making: it is being made
  function sideBoard(s, k) {
    s = Object.assign({}, EMPTY, s || {});
    const b = s.boulders[k] || {}, hp = b.state === 'rolling' ? b.hp || 0 : 100;
    return lay(FACE.side, { kind: 'side', side: k, title: s.phase === 'over' ? (s.winner === k ? 'You win' : 'You lose') : SIDES[k].label, gold: Math.floor(s.gold[k]), gate: Math.round(s.gates[k]),
      making: b.state === 'building', lit: R.marble(b.n || 1 + k).lines[0].map((x) => hp > x.dies[1]), boulder: b.state === 'building' ? 'being made' : b.state === 'ready' ? 'ready!' : b.state || '-', prices: R.T.COST, trap: s.set && s.set.features === 0 ? null : (s.traps || []).filter((x) => x.side === k).length >= MP.MAPS.find((m) => m.id === s.map).traps.length ? 'all set' : 'trap', players: players(s, k) });
  }

  // beside the stand where side k chooses (selector.js): what the thing on it does
  const WORDS = {
    mouth: ['The mouth', 'Opens across the road and swallows a slow boulder. It spits it out further back.'],
    road: ['The falling road', 'The road drops away behind the boulder. If the hole catches up with it, it is lost.'],
    chisel: ['The chisel', 'Drops on a boulder and splits it into three small ones. Eight thrown blocks break it.'],
    trunk: ['The trunk', 'Swings and knocks boulders into the wall. Crashes and five thrown blocks break it.'],
    moss: ['The moss bed', 'Takes half of a boulder\u2019s speed. After three boulders it is torn away.'],
    sleeper: ['The sleeper', 'An owl that blows five pebbles at each boulder. Three thrown blocks break it.'],
    screecher: ['The screecher', 'An owl that spits a big stone at boulders. A thrown block keeps it quiet for a while.'],
    ramp: ['The ramp', 'Kicks a boulder ahead: ridden badly, it flies off the road. Five thrown blocks break it.'],
  };
  function words(s, k) { const [title, says] = WORDS[R.ROW[s && s.pick ? s.pick[k].trap : 0]]; return lay(FACE.words, { kind: 'words', side: k, title, says }); }

  // where they stand (common frame; c: the course, null: no table yet): the general one beside the table, each side's at its end, turned to the player there. h: a slab's middle over the floor
  const facing = (p, at) => Math.atan2(at[1] - p[1], at[0] - p[0]);
  // (s: the shared state: while the Tables page is open the board stands beside `seat`, rules.js setTable)
  function mainPose(c, s) {
    const t = s && s.page === 'tables' ? s.seat : c ? c.table : s && s.table;
    if (!t) return { x: 0.8, y: 0, h: 1.3, yaw: Math.PI, pitch: 0.15 };
    const p = TD.boardAt(t);
    return { x: p[0], y: p[1], h: t.z + 0.5, yaw: facing(p, [t.cx, t.cy]), pitch: 0.15 };
  }
  function sidePose(c, k) {
    if (!c) return null;
    const s = k ? -1 : 1, p = CO.toCommon(c, [-s * (c.table.hx + 0.12), s * (c.table.hy + 0.12), 0]);
    return { x: p[0], y: p[1], h: c.table.z + 0.45, yaw: facing(p, CO.toCommon(c, [-s * (c.table.hx + 0.6), 0, 0])), pitch: 0.2 };
  }
  // the words' slate lies back at the free end of the ledge with the tunnels (course.js), like the page of a book; no ledge, no slate
  function wordsPose(c, k) {
    const L = c && c.tunnels[k]; if (!L) return null; const f = FACE.words, y = -(CO.C.TUNNELS.wide / 2 + 0.002 + f.w / 2), x = -0.005, pitch = 0.9;
    return { x: L.p[0] + x * Math.cos(L.yaw) - y * Math.sin(L.yaw), y: L.p[1] + x * Math.sin(L.yaw) + y * Math.cos(L.yaw), h: L.p[2] + ((f.w * f.py) / f.px / 2) * Math.cos(pitch) - 0.004, yaw: L.yaw + Math.PI, pitch };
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

  // the boards as slabs that a hand or a pointing ray meets (tabledrag.js TablePick)
  const slabs = (c, s) => [[mainPose(c, s), FACE.main], [sidePose(c, 0), FACE.side], [sidePose(c, 1), FACE.side]].filter(([p]) => p).map(([p, f]) => Object.assign(p, { w: f.w, tall: (f.w * f.py) / f.px }));
  const session = { game: {}, player: {}, actions: [], press: () => null, kinds: KINDS };
  Object.assign(A, { SIDES, KINDS, FACE, STEPS, shown, board, sideBoard, words, mainPose, sidePose, wordsPose, slabs, plan, session });
})(typeof module !== 'undefined' ? module.exports : (globalThis.APP = {}));
