// Tumblekeep's session: the shared state the host keeps in the Document (`tkstate`, read by every page as `doc.tumble`) and the one board
// that stands by the table for everybody. No THREE, no DOM, so Node tests it (app.test.js); the page loads it as window.APP.
(function (A) {
  const M = typeof module !== 'undefined' ? require('../../engine/client/index.js') : globalThis.MUMR;
  const SIDES = [{ label: 'Orange', colour: 0xd9822b }, { label: 'Blue', colour: 0x2b8cd9 }];

  const KINDS = { tkstate: {
    keep: () => ({ key: 'tumble:state' }),
    apply(sess, e) { if (e.s && typeof e.s === 'object' && typeof e.s.phase === 'string' && Array.isArray(e.s.hits)) { sess.doc.tumble = e.s; sess.notify('tumble', e.s); } },
  } };

  // the board: s = doc.tumble (null before the host has said anything), info = { note }
  function board(s, info = {}) {
    s = s || { phase: 'setup', table: null, sides: {}, hits: [0, 0], say: '' };
    const who = (k) => Object.keys(s.sides || {}).filter((slot) => s.sides[slot] === k).map((slot) => `P${+slot + 1}`).join(' ') || 'nobody';
    const rows = [];
    if (s.phase === 'setup') {
      rows.push([{ id: 'virtual', label: 'Virtual table', value: s.table && s.table.virtual ? 'here (drag its edge)' : 'put one here' },
        s.table ? { id: 'start', label: 'Start', value: 'stand at your end' } : { id: 'pick', label: 'Pick a table', value: 'point at one, pinch', off: true }]);
    } else {
      rows.push([{ id: 'hits', label: 'Gate hits', value: `${SIDES[0].label} ${s.hits[0]} : ${s.hits[1]} ${SIDES[1].label}`, off: true }, { id: 'again', label: 'Again', value: 'new boulders' }]);
      rows.push([{ id: 'side0', label: SIDES[0].label, value: who(0), off: true }, { id: 'side1', label: SIDES[1].label, value: who(1), off: true }]);
    }
    return M.menus.grid({ w: 1024, title: 'Tumblekeep', note: s.say || info.note || '', rows });
  }

  const session = { game: {}, player: {}, actions: [], press: () => null, kinds: KINDS };
  Object.assign(A, { SIDES, KINDS, board, session });
})(typeof module !== 'undefined' ? module.exports : (globalThis.APP = {}));
