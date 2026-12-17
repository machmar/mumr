// Tumblekeep's session: the shared state the host keeps in the Document (`tkstate`, read by every page as `doc.tumble`), the general board
// that stands beside the table for everybody, and each side's display at its end. No THREE, no DOM, so Node tests it (app.test.js); the
// page loads it as window.APP.
(function (A) {
  const node = typeof module !== 'undefined';
  const M = node ? require('../../engine/client/index.js') : globalThis.MUMR;
  const MP = node ? require('./maps.js') : globalThis.TUMBLE;
  const R = node ? require('./rules.js') : globalThis.TUMBLE;
  const SIDES = [{ label: 'Orange', colour: 0xd9822b }, { label: 'Blue', colour: 0x2b8cd9 }];
  const EMPTY = { phase: 'setup', map: 's', table: null, sides: {}, boulders: [], gates: [100, 100], gold: [0, 0], hits: [0, 0], winner: null, numb: {}, say: '' };

  const KINDS = { tkstate: {
    keep: () => ({ key: 'tumble:state' }),
    apply(sess, e) { if (e.s && typeof e.s === 'object' && typeof e.s.phase === 'string' && Array.isArray(e.s.hits)) { sess.doc.tumble = e.s; sess.notify('tumble', e.s); } },
  } };
  const players = (s, k) => Object.keys(s.sides || {}).filter((slot) => s.sides[slot] === k).map((slot) => `P${+slot + 1}`).join(' ') || 'nobody';

  // the general board: s = doc.tumble (null before the host has said anything), info = { note }
  function board(s, info = {}) {
    s = Object.assign({}, EMPTY, s || {});
    const map = (MP.MAPS.find((m) => m.id === s.map) || MP.MAPS[0]).label, rows = [];
    if (s.phase === 'setup') {
      rows.push([{ id: 'map', label: 'Map', value: map }, { id: 'virtual', label: 'Virtual table', value: s.table ? 'move it here' : 'put one here' }]);
      const min = MP.minTable(s.map), small = s.table && (2 * s.table.hx < min.l - 1e-9 || 2 * s.table.hy < min.w - 1e-9);
      rows.push([!s.table ? { id: 'pick', label: 'Or a real table', value: 'point at one, pinch', off: true }
        : small ? { id: 'small', label: 'Table too small', value: `this map needs ${min.l} x ${min.w} m`, off: true } : { id: 'start', label: 'Start', value: 'stand at your end' }]);
      if (s.table && s.table.virtual) rows.push([{ id: 'lower', label: 'Lower', value: `${Math.round(s.table.z * 100)} cm` }, { id: 'raise', label: 'Higher', value: '+5 cm' }, { id: 'turnL', label: 'Turn', value: 'left' }, { id: 'turnR', label: 'Turn', value: 'right' }]);
    } else {
      const score = `${SIDES[0].label} ${Math.round(s.gates[0])} : ${Math.round(s.gates[1])} ${SIDES[1].label}`;
      rows.push([{ id: 'score', label: s.phase === 'over' ? `${SIDES[s.winner].label} wins` : 'Gates', value: score, off: true }, { id: 'again', label: 'Again', value: s.phase === 'over' ? 'a new match' : 'start over' }]);
      rows.push([{ id: 'hits', label: 'Gate hits', value: `${s.hits[0]} : ${s.hits[1]}`, off: true }, { id: 'end', label: 'End', value: 'change the map or table' }]);
    }
    return M.menus.grid({ w: 1024, title: 'Tumblekeep', note: s.say || info.note || '', rows });
  }
  // one side's display, at its end of the table: its gold, its gate, its boulder, the prices, its players
  function sideBoard(s, k, info = {}) {
    s = Object.assign({}, EMPTY, s || {});
    const b = s.boulders[k] || {}, st = b.state === 'rolling' ? `rolling, ${Math.round(b.hp || 0)}% whole` : b.state || '-';
    return M.menus.grid({ w: 768, title: SIDES[k].label, note: s.phase === 'over' ? (s.winner === k ? 'You win' : 'You lose') : info.note || '',
      rows: [[{ id: `gold${k}`, label: 'Gold', value: String(Math.floor(s.gold[k])), off: true }, { id: `gate${k}`, label: 'Your gate', value: `${Math.round(s.gates[k])}`, off: true }],
        [{ id: `boulder${k}`, label: 'Your boulder', value: st, off: true }, { id: `prices${k}`, label: 'Blocks', value: `fixed ${R.T.COST.fixed}, loose ${R.T.COST.loose}`, off: true }],
        [{ id: `players${k}`, label: 'Players', value: players(s, k), off: true }]] });
  }

  const session = { game: {}, player: {}, actions: [], press: () => null, kinds: KINDS };
  Object.assign(A, { SIDES, KINDS, board, sideBoard, session });
})(typeof module !== 'undefined' ? module.exports : (globalThis.APP = {}));
