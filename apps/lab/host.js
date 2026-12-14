// The lab's host module (engine/client/host.js runs it on the PC, the server starts it): it simulates the pile and the island ALL the time
// with everybody's hands, and the headsets only show what it sends (Marek, 2026-10-26). The pile is an engine prop set (props.js hostSetup);
// the island the lab's own World, on the same physics. Reset, Drop the pile and a box moved in a room model come as requests (body.ask).
const L = require('./boxes.js');

module.exports = {
  session: L.session,
  async setup(ctx) {
    const { M, session: S, room, life } = ctx;
    const pile = await M.props.hostSetup([L.PILE], ctx);           // (loads Jolt, or says it fell back to the built-in physics)
    const island = new L.World(L.ISLAND, pile.Engine);
    island.layout('stack', L.ISLAND, [0.5, 0]);
    let mode = null, simMs = 0, steps = 0, lagged = 0, most = 0, at = Date.now();
    const bodies = L.TYPES.map((t, i) => new M.body.Body(S, { token: t.token, type: t.name, policy: 'host', adapter: L.adapter(island, i, (s) => s, () => mode === 'island') }));
    return {
      bodies: pile.bodies.concat(bodies),
      step(dt, t, hands) {
        const m = S.game('mode') || 'pile';
        if (m !== mode) { mode = m; if (m === 'island') island.layout('stack', L.ISLAND, [0.5, 0]); life(`lab host: ${m}`); }
        const t0 = performance.now();
        pile.step(dt, t, hands);
        if (m === 'island') { island.room = room.local(); island.step(dt, t, hands); if (island.pw.lagged) lagged++; }
        else if (m === 'pile' && pile.sets[0].lagged) lagged++;
        if (m === 'drift') return;
        simMs += performance.now() - t0; steps++; most = Math.max(most, hands.length);
        if (Date.now() - at >= 5000) {
          life(`lab host: ${m === 'pile' ? `pile of ${pile.sets[0].length}` : 'island'}: simulation ${(simMs / steps).toFixed(2)} ms a step, ${steps} steps in ${((Date.now() - at) / 1000).toFixed(1)} s, ${m === 'pile' ? pile.sets[0].movingCount() : island.movingCount()} moving, up to ${most} hands, cut short in ${lagged}`);
          simMs = 0; steps = 0; lagged = 0; most = 0; at = Date.now();
        }
      },
    };
  },
};
