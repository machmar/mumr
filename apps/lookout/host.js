// The PC host's module (engine/client/host.js runs it; the server starts it): the Lookout's world. It runs the product simulator's own core
// (core/, copied from Project4, never edited here) on the wall clock, maps what the core says through flight.js F into the room, and
// sends the flock (net.js, packet 41) 20 times a second while anything moves, twice a second when all is still. The pages and PC views only
// draw what it sends (Rule 1: nothing is simulated on a page). It also keeps the Document things it owns: the clock, the app's snapshot, the
// truth at the feeder (doc.js) and which way the world console faces, and does what the console asks (speed, jump, faults, how many birds).
// With no host there are no birds anywhere: the pages say so.
// Dev knobs (environment): LOOKOUT_SPEED (sim seconds per second at the start, default 1), LOOKOUT_START (hour of day, 7.4),
// LOOKOUT_FF (sim minutes to run before the first page arrives, 0), LOOKOUT_PERCHES (then run on until this many perches are taken, 0), LOOKOUT_SEED.
const D = require('./doc.js');
const N = require('./net.js');
const Fl = require('./flight.js');
const Fk = require('./flock.js');
const C = require('./ctl.js');
const { BRANCH } = require('./branch.js');

const STEP = 0.1;                          // the core's fixed step (s): the scales' 10 Hz
const env = (k, d) => { const v = Number(process.env[k]); return Number.isFinite(v) && process.env[k] !== '' && process.env[k] !== undefined ? v : d; };
const wrapPi = (a) => { a %= Math.PI * 2; return a > Math.PI ? a - Math.PI * 2 : a < -Math.PI ? a + Math.PI * 2 : a; };
const CONSOLE_HOUSE = [-0.62, 0, 0.72];    // where the console floats by default, in the house frame: in front of the feeder and to the viewer's left (the look-dev page's place)
const TURN = 20 * Math.PI / 180;           // it turns towards the people at most this fast (rad/s)

module.exports = {
  session: { game: D.GAME, player: D.PLAYER, actions: D.ACTIONS, press: D.press, kinds: D.KINDS },
  async setup({ M, session, presence, life }) {
    const L = require('./core/index.js');
    let speed = Math.max(0, env('LOOKOUT_SPEED', 1));
    const hour = env('LOOKOUT_START', 7.4), seed = env('LOOKOUT_SEED', 20270113);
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

    // ---- what the room has in it (the server's room, common frame) and where the heads are, for bending flights round them and turning the console
    let boxes = [], boxesOf = null, heads = [];
    const refreshRoom = (now) => {
      const r = session.doc.room || null;
      if (r !== boxesOf) { boxesOf = r; try { boxes = r ? M.room.boxes(r.data) : []; } catch (e) { boxes = []; life(`lookout host: the room's boxes: ${e.message}`); } }
      heads = presence.others(now).map((o) => [o.head[0], o.head[1], o.head[3]]);
    };

    // ---- the step: the world follows the wall clock; the last two states are kept, and the flock goes out as the blend between them (so that the
    // pages get a real new position in every packet, not the same one twice: DESIGN.md 8.4, "20 Hz")
    let last = performance.now(), owed = 0, prev = null, cur = null, seq = 0, stat = { at: last, steps: 0, ms: 0, worst: 0 }, ff = null, ffRate = 0;
    let clockAt = 0, snapAt = 0, lastSpeed = null, popNow = null, consoleAt = 0;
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

    // ---- what the console asks of the host (the pages `ask` it: body.ask -> a `do` event to the holder of the flock)
    const serverMs = () => (session.link && typeof session.link.serverNow === 'function' ? session.link.serverNow() : session.serverNow());   // (the clock is stamped with the server's time: not before the link knows it)
    const clockNow = (now, rate = speed) => { const sn = serverMs(); if (!session.connected || sn === null) return false; session.emit({ k: 'clock', t: world.t, at: sn, speed: Math.min(4000, rate), ff: !!ff }); clockAt = now; lastSpeed = speed; return true; };
    const doCmd = (what, args) => {
      if (what === 'speed' && Number.isInteger(args.i) && args.i >= 0 && args.i < C.SPEEDS.length) { speed = C.SPEEDS[args.i]; ff = null; owed = 0; clockNow(performance.now()); life(`lookout host: speed ${speed}x`); return true; }
      if (what === 'jump' && C.JUMPS.includes(args.v)) { ff = new C.FastForward(world, C.jumpTarget(world.t, (i) => world.wx.riseSet(i), args.v)); ffRate = 0; life(`lookout host: jump to ${args.v}: ${((ff.target - world.t) / 3600).toFixed(1)} sim hours`); clockNow(performance.now(), ffRate); return true; }
      if (what === 'phonecmd') return phoneCmd(args.cmd);
      if (what === 'fault') { const ok = C.toggleFault(world, args.id); life(`lookout host: fault ${args.id}${ok ? '' : ' (no hook in the core)'}`); return ok; }
      return false;
    };
    // the phone's commands (the web app's own: limit80, fan, cleaned, tare): done in the core at once, and told to everybody as the Document's `pstatus`: sending ... confirmed
    // (the web app's confirmPending: the feeder has moved on since the tap, and for battery care it now has the asked state; no answer after 8 s)
    const LABEL = { limit80: (c) => `battery care ${c.on ? 'on' : 'off'}`, fan: (c) => `fan ${c.v === -1 ? 'auto' : c.v ? 'on' : 'off'}`, cleaned: () => 'tray cleaned', tare: (c) => `perch ${c.ch} zeroed` };
    let pend = null, pstatus = { state: null, label: '', at: 0, banner: null }, confirmedAt = 0, lastNote = null;
    const emitStatus = () => { const sn = serverMs(); if (session.connected && sn !== null) session.emit(Object.assign({ k: 'pstatus' }, pstatus, { at: sn })); };
    const phoneCmd = (c) => {
      if (!c || !LABEL[c.type] || (c.type === 'tare' && !(c.ch >= 1 && c.ch <= 4)) || (c.type === 'fan' && ![-1, 0, 1].includes(c.v))) return false;
      world.act('phonecmd', c);
      pend = { cmd: c, label: LABEL[c.type](c), tSim: world.t, at: performance.now() };
      pstatus.state = 'sending'; pstatus.label = pend.label; emitStatus();
      life(`lookout host: phone command: ${pend.label}`);
      return true;
    };
    const watchPhone = (now, snap) => {
      if (pend) {
        const d = snap.device || {}, since = now - pend.at;
        let done = world.t > pend.tSim + 0.5;
        if (pend.cmd.type === 'limit80') done = done && !!d.limit80 === !!pend.cmd.on;
        if (done && since >= 600) { pstatus.state = 'confirmed'; pend = null; confirmedAt = now; emitStatus(); }
        else if (since > 8000) { pstatus.state = 'noanswer'; pend = null; confirmedAt = now; emitStatus(); }
      } else if (pstatus.state && now - confirmedAt > 1800) { pstatus.state = null; emitStatus(); }
      const top = snap.notes && snap.notes[0] ? snap.notes[0].id : 0;           // a new notification slides in as a banner on the phone (the Document's word, so that every page shows it at the same moment)
      if (lastNote === null) lastNote = top;
      else if (top > lastNote) { lastNote = top; const sn = serverMs(); pstatus.banner = { id: top, at: sn }; emitStatus(); }
    };
    const body = new M.body.Body(session, { token: N.TOKEN, type: N.TYPE, policy: 'host', every: 50, slowEvery: 500, adapter: {
      reach: () => false, touching: () => false, pack: () => frame(performance.now()), apply: () => false, settle: () => {}, do: (what, args) => doCmd(what, args || {}),
      moving: () => !!(cur && cur.moving),
    } });

    // ---- the Document things the host owns
    const sc = L.SCENARIOS[world.scnKey], date0 = [sc.start.y, sc.start.m, sc.start.d];
    const wstate = () => {
      const nat = world.nature, rs = nat.renderState(), bay = world.bay.status(), t = world.t, di = Math.floor(t / 86400), w = world.weather(), r = world.wx.riseSet(di), counts = {};
      for (const b of nat.birds) if (b.state !== 'away') counts[b.sp.id] = (counts[b.sp.id] || 0) + 1;
      const m = world.metricSummary(), hawks = nat.events.filter((e) => e.kind === 'hawk' && e.t >= di * 86400).length;
      const alarms = (world.app.notes || []).filter((n) => /alarm|hawk/i.test(String(n.kind || n.id || '')) && n.t >= di * 86400).length;
      return { t, seed: rs.seed, capacity: rs.capacity, dirt: rs.dirt, snowTray: rs.snowTray, baffle: !!rs.baffle, fan: !!bay.fan, heater: bay.heater || 0, phoneOn: !!bay.phoneOn,
        w: { temp: w.temp, wind: w.wind, cloud: w.cloud, precip: w.precip ? (w.precip.kind || w.precip) : null, sunElev: w.sunElev, tminNext: w.tminNext }, rise: r.rise, set: r.set, date0, scenario: sc.name,
        garden: Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([sp, n]) => ({ sp, n })),
        log: nat.events.filter((e) => e.kind !== 'song' || e.first).slice(-5).reverse().map((e) => ({ t: e.t, kind: e.kind, sp: e.sp, n: e.n, chirrups: e.chirrups, first: e.first })),
        metrics: { found: m.found, species: m.species, massRms: m.massRms, hawk: `${hawks} · ${Math.max(0, alarms - hawks)}` }, faults: C.faults(world),
        masses: nat.birds.filter((b) => b.state !== 'away').map((b) => [b.id, Math.round(b.mass() * 10) / 10]), limit80: !!bay.limit80 };
    };
    const publish = (now) => {
      if (!session.connected) return;
      if (now - clockAt > (speed > 1 || ff ? 2000 : 30000) || lastSpeed !== speed || (ff && now - clockAt > 400)) clockNow(now, ff ? ffRate : speed);
      if (pend || (pstatus.state && now - confirmedAt > 1800)) watchPhone(now, world.appSnapshot());
      if (now - snapAt >= 1000) {
        snapAt = now;
        const snap = world.appSnapshot();
        session.emit({ k: 'asnap', s: snap });
        watchPhone(now, snap);
        session.emit({ k: 'wstate', s: wstate() });
      }
    };
    // the preset of how many birds there are: the console's setting (the Document's game), done here (the simulator host's `preset`)
    const applyPop = () => {
      const id = session.game('pop');
      if (id === popNow) return;
      const p = L.POP_PRESETS.find((x) => x.id === id);
      if (!p) return;
      popNow = id; world.act('population', p.pop); world.act('rate', p.rate); life(`lookout host: ${p.name}: ${world.nature.birds.length} birds live round the garden`);
    };
    // the console floats where the Document says and turns to the people's middle, lazily (at most 20 degrees a second); the host works out the turn so that every page shows the same one
    let yawNow = null;
    const steerConsole = (now, gap) => {
      const c = session.doc.console;
      if (!c || !session.connected || !heads.length) return;
      const mx = heads.reduce((a, h) => a + h[0], 0) / heads.length, my = heads.reduce((a, h) => a + h[1], 0) / heads.length;
      if (Math.hypot(mx - c.x, my - c.y) < 0.3) return;
      if (yawNow === null) yawNow = c.yaw;
      const want = Math.atan2(my - c.y, mx - c.x), d = wrapPi(want - yawNow), k = Math.max(-TURN * gap, Math.min(TURN * gap, d));
      yawNow += k;
      if (Math.abs(wrapPi(yawNow - c.yaw)) > 0.02 && now - consoleAt > 250) { consoleAt = now; session.emit({ k: 'console', x: c.x, y: c.y, yaw: wrapPi(yawNow), open: !!c.open }); }
    };
    // the first things in an empty document: where the feeder, the branch and the console stand (anybody may move them later)
    const defaults = () => {
      if (!session.connected) return;
      if (!session.doc.feeder) session.emit(Object.assign({ k: 'feeder' }, D.DEFAULT_FEEDER));
      if (!session.doc.branch) session.emit(Object.assign({ k: 'branch' }, Fl.defaultBranch(pose())));
      let c = session.doc.console;
      if (!c) { const p = Fl.makeF(pose()).toCommon(CONSOLE_HOUSE); c = { x: p[0], y: p[1], yaw: pose().yaw, open: false }; session.emit(Object.assign({ k: 'console' }, c)); }
      if (!session.doc.bigphone) { session.emit({ k: 'bigphone', x: c.x + 0.62 * Math.sin(c.yaw), y: c.y - 0.62 * Math.cos(c.yaw), yaw: c.yaw, tab: 'live', scroll: 0 }); }
      inject();
    };
    session.on('first', defaults); session.on('synced', defaults);
    session.on('feeder', inject); session.on('branch', inject);

    life(`lookout host: the core's world is up (${world.nature.birds.length} birds live round the garden), ${speed}x from ${hour} h`);
    return {
      bodies: [body],
      step() {
        const now = performance.now(), gap = Math.min(1, (now - last) / 1000); last = now;
        refreshRoom(now); applyPop(); steerConsole(now, gap);
        const t0 = performance.now(), simT0 = world.t;
        if (ff) {
          ff.step(9);
          const dt = (performance.now() - t0) / 1000;
          if (dt > 0) ffRate = ffRate * 0.8 + ((world.t - simT0) / dt) * 0.2;
          if (ff.done) { ff = null; owed = 0; clockNow(now); life(`lookout host: jump done at ${(world.t / 3600 % 24).toFixed(2)} h`); }
          capture(now); prev = cur;
          stat.steps++; stat.ms += performance.now() - t0;
        } else if (speed > 0 && speed <= 10) {
          owed = Math.min(owed + gap * speed, Math.max(1, speed * 0.5));
          let n = 0;
          while (owed >= STEP && n < 600) {
            const t1 = performance.now();
            world.stepOnce(); owed -= STEP; n++;
            capture(now);
            const ms = performance.now() - t1; stat.ms += ms; stat.steps++; stat.worst = Math.max(stat.worst, ms);
          }
        } else if (speed > 10) {
          owed = Math.min(owed + gap * speed, speed * 0.5);
          owed -= world.advance(owed, 8);
          capture(now); prev = cur;                                   // (so fast that the birds are not glided between states)
          stat.steps++; stat.ms += performance.now() - t0;
        }
        publish(now);
        if (now - stat.at >= 5000) {
          const by = {}; for (const b of cur.birds) by[N.STATE_NAME[b.state]] = (by[N.STATE_NAME[b.state]] || 0) + 1;
          const hh = Math.floor((world.t % 86400) / 3600), mm = Math.floor((world.t % 3600) / 60);
          life(`lookout host: ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')} day ${Math.floor(world.t / 86400) + 1}, ${speed}x${ff ? ' (jumping)' : ''}, ${cur.birds.length} in view ${JSON.stringify(by)}, step ${(stat.ms / Math.max(1, stat.steps)).toFixed(2)} ms (worst ${stat.worst.toFixed(1)}), ${boxes.length} room boxes, ${heads.length} heads, seq ${seq}`);
          stat = { at: now, steps: 0, ms: 0, worst: 0 };
        }
      },
    };
  },
};
