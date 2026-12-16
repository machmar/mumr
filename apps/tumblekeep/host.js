// The PC host's module (engine/client/host.js runs it; the server starts it): the game itself. The referee runs the table, the course,
// the boulders and the walls on Jolt with everybody's hands and sends them (net.js) and the shared state (the Document's `tkstate`); the
// headsets and PC views only draw what it sends. With no host there is no game anywhere: the board says so.
const L = require('./logic.js');
const N = require('./net.js');
const { Referee } = require('./referee.js');

module.exports = {
  session: L.session,
  async setup({ M, session, room, life }) {
    let Engine = null;
    try { await M.physics.jolt.load(); Engine = M.physics.JoltWorld; life('tumblekeep host: physics on Jolt'); }
    catch (e) { life(`tumblekeep host: no Jolt (${e.message}): the game cannot run`); session.emit({ k: 'tkstate', s: { phase: 'setup', table: null, sides: {}, boulders: [], hits: [0, 0], say: 'The host needs Jolt (npm install)', rev: 1 } }); return { bodies: [], step() {} }; }
    const ref = new Referee({ Engine, session, room, life });
    session.on('first', () => ref.joined(true));
    session.on('synced', () => ref.joined(false));
    const body = new M.body.Body(session, { token: N.TOKEN, type: 'tumble', policy: 'host', every: 22, adapter: {
      reach: () => false, touching: () => false, pack: () => ref.pack(), apply: () => false, settle: () => {},
      do: (what, args) => ref.command(what, args), moving: () => ref.moving(),
    } });
    let at = Date.now(), steps = 0, most = 0;
    return {
      bodies: [body],
      step(dt, t, hands) {
        ref.step(dt, t * 1000, hands);
        steps++; most = Math.max(most, hands.length);
        if (Date.now() - at >= 5000) { const s = ref.rules.s; life(`tumblekeep host: ${s.phase}, boulders ${s.boulders.map((b) => b.state).join('/')}, hits ${s.hits.join(':')}, walls ${ref.walls.map((w) => w.length).join('/')}, up to ${most} hands, ${steps} steps`); at = Date.now(); steps = 0; most = 0; }
      },
    };
  },
};
