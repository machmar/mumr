// The PC host's module (engine/client/host.js runs it; the server starts it): the Lookout's world. It runs the product simulator's own core
// (core/, copied from Project4, never edited here) at 10 Hz on the wall clock, maps what the core says through flight.js F into the room, and
// sends the flock (net.js, packet 41) 20 times a second while anything moves, twice a second when all is still. The pages and PC views only
// draw what it sends (Rule 1: nothing is simulated on a page). It also keeps the Document things it owns: the clock, the app's snapshot, the
// truth at the feeder (doc.js). With no host there are no birds anywhere: the pages say so.
// Dev knobs (environment): LOOKOUT_SPEED (sim seconds per second, default 1; phase 3 makes it a control), LOOKOUT_START (hour of day, 7.4),
// LOOKOUT_FF (sim minutes to run before the first page arrives, 0), LOOKOUT_PERCHES (then run on until this many perches are taken, 0), LOOKOUT_SEED.
const D = require('./doc.js');
const N = require('./net.js');
const Fl = require('./flight.js');
const Fk = require('./flock.js');
const { BRANCH } = require('./branch.js');

const STEP = 0.1;                          // the core's fixed step (s): the scales' 10 Hz
const env = (k, d) => { const v = Number(process.env[k]); return Number.isFinite(v) && process.env[k] !== '' && process.env[k] !== undefined ? v : d; };

module.exports = {
  session: { game: D.GAME, player: D.PLAYER, actions: D.ACTIONS, press: D.press, kinds: D.KINDS },
  async setup({ M, session, presence, life }) {
    const L = require('./core/index.js');
    const speed = Math.max(0, env('LOOKOUT_SPEED', 1)), hour = env('LOOKOUT_START', 7.4), seed = env('LOOKOUT_SEED', 20270113);
    const pose = () => session.doc.feeder || D.DEFAULT_FEEDER;
    const branchPose = () => session.doc.branch || Fl.defaultBranch(pose());

    // ---- the garden the core is given (flight.js): from the feeder and the branch in the Document; again whenever either moves
    let gardenKey = '';
    const inject = () => {
      const f = pose(), b = branchPose(), key = JSON.stringify([f, b]);
      if (key === gardenKey) return;
      gardenKey = key;
      Fl.inject(L, Fl.garden({ feeder: f, branch: b, tips: BRANCH.tips }));
      life(`lookout host: garden for the feeder at (${f.x.toFixed(2)}, ${f.y.toFixed(2)}) turned ${(f.yaw * 180 / Math.PI).toFixed(0)} deg, branch at (${b.x.toFixed(2)}, ${b.y.toFixed(2)})`);
    };
    inject();
    const world = new L.World({ scenario: 'winter', seed, startHour: hour });
    const ffMin = env('LOOKOUT_FF', 0);
    if (ffMin > 0) { world.advance(ffMin * 60, 1e9); life(`lookout host: ran ${ffMin} sim minutes first`); }
    const wantPerches = env('LOOKOUT_PERCHES', 0);       // dev: then on (at most an hour more) until that many perches are taken, so that there is something to see at once
    if (wantPerches > 0) { const t1 = world.t + 3600; while (world.t < t1 && world.nature.slots.slice(0, 4).filter(Boolean).length < wantPerches) world.stepOnce(); life(`lookout host: ${world.nature.slots.slice(0, 4).filter(Boolean).length} perches taken at ${(world.t / 3600).toFixed(2)} h`); }
    let F = Fl.makeF(pose());
    const avoid = new Fl.Avoider();

    // ---- what the room has in it (the server's room, common frame) and where the heads are, for bending flights round them
    let boxes = [], boxesOf = null, heads = [];
    const refreshRoom = (now) => {
      const r = session.doc.room || null;
      if (r !== boxesOf) { boxesOf = r; try { boxes = r ? M.room.boxes(r.data) : []; } catch (e) { boxes = []; life(`lookout host: the room's boxes: ${e.message}`); } }
      heads = presence.others(now).map((o) => [o.head[0], o.head[1], o.head[3]]);
    };

    // ---- the step: the world follows the wall clock; the last two states are kept, and the flock goes out as the blend between them (so that the
    // pages get a real new position in every packet, not the same one twice: DESIGN.md 8.4, "20 Hz")
    let last = performance.now(), owed = 0, prev = null, cur = null, steps = 0, seq = 0, stat = { at: last, steps: 0, ms: 0, worst: 0 };
    const capture = (now) => {
      F = Fl.makeF(pose());
      const birds = Fk.sample(L, world.nature, world.t, F, avoid, boxes, heads);
      prev = cur || { wall: now - STEP * 1000, birds };
      cur = { wall: now, birds, moving: Fk.moving(birds) };
    };
    capture(last);
    const frame = (now) => {
      if (!cur) return { seq, birds: [] };
      const f = prev && cur.wall > prev.wall ? Math.max(0, Math.min(1, (now - cur.wall) / (cur.wall - prev.wall))) : 1;
      return N.blend({ birds: prev.birds }, { seq: ++seq, flags: 0, birds: cur.birds }, f);
    };
    const body = new M.body.Body(session, { token: N.TOKEN, type: N.TYPE, policy: 'host', every: 50, slowEvery: 500, adapter: {
      reach: () => false, touching: () => false, pack: () => frame(performance.now()), apply: () => false, settle: () => {}, do: () => false,
      moving: () => !!(cur && cur.moving),
    } });

    // ---- the Document things the host owns
    let clockAt = 0, snapAt = 0, lastSpeed = null;
    // (the clock is stamped with the server's time: not before the link knows it, or a page would be half a day out)
    const serverMs = () => (session.link && typeof session.link.serverNow === 'function' ? session.link.serverNow() : session.serverNow());
    const emitClock = (now) => { const sn = serverMs(); if (!session.connected || sn === null) return false; session.emit({ k: 'clock', t: world.t, at: sn, speed }); clockAt = now; lastSpeed = speed; return true; };
    const publish = (now) => {
      if (!session.connected) return;
      if (now - clockAt > 30000 || lastSpeed !== speed) emitClock(now);                // (until it can: tried again every step)
      if (now - snapAt >= 1000) {
        snapAt = now;
        const rs = world.nature.renderState(), bay = world.bay.status();
        session.emit({ k: 'asnap', s: world.appSnapshot() });
        session.emit({ k: 'wstate', s: { t: world.t, seed: rs.seed, capacity: rs.capacity, dirt: rs.dirt, snowTray: rs.snowTray, baffle: !!rs.baffle, fan: !!bay.fan, heater: bay.heater || 0, phoneOn: !!bay.phoneOn } });
      }
    };
    // the first things in an empty document: where the feeder and the branch stand (anybody may move them later)
    const defaults = () => {
      if (!session.connected) return;
      if (!session.doc.feeder) session.emit(Object.assign({ k: 'feeder' }, D.DEFAULT_FEEDER));
      if (!session.doc.branch) session.emit(Object.assign({ k: 'branch' }, Fl.defaultBranch(pose())));
      inject();
    };
    session.on('first', defaults); session.on('synced', defaults);
    session.on('feeder', inject); session.on('branch', inject);

    life(`lookout host: the core's world is up (${world.nature.birds.length} birds live round the garden), ${speed}x from ${hour} h`);
    return {
      bodies: [body],
      step() {
        const now = performance.now(), gap = Math.min(1, (now - last) / 1000); last = now;
        refreshRoom(now);
        owed = Math.min(owed + gap * speed, Math.max(1, speed * 0.5));
        let n = 0;
        while (owed >= STEP && n < 600) {
          const t0 = performance.now();
          world.stepOnce(); owed -= STEP; n++; steps++;
          capture(now);
          const ms = performance.now() - t0; stat.ms += ms; stat.steps++; stat.worst = Math.max(stat.worst, ms);
        }
        publish(now);
        if (now - stat.at >= 5000) {
          const by = {}; for (const b of cur.birds) by[N.STATE_NAME[b.state]] = (by[N.STATE_NAME[b.state]] || 0) + 1;
          const hh = Math.floor((world.t % 86400) / 3600), mm = Math.floor((world.t % 3600) / 60);
          life(`lookout host: ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')} day ${Math.floor(world.t / 86400) + 1}, ${cur.birds.length} in view ${JSON.stringify(by)}, step ${(stat.ms / Math.max(1, stat.steps)).toFixed(2)} ms (worst ${stat.worst.toFixed(1)}), ${boxes.length} room boxes, ${heads.length} heads, seq ${seq}`);
          stat = { at: now, steps: 0, ms: 0, worst: 0 };
        }
      },
    };
  },
};
