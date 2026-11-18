// The PC host's module (engine/client/host.js runs it; the server starts it): it runs the product simulator's OWN host (Project4/simulator/host.js, a Node process that speaks
// JSON lines on stdin/stdout, as serve.py uses it) and RELAYS what it says to the pages, unchanged, as keyed Document things (doc.js: simfull, simf, simd, simsnap, simset).
// The pages build the simulator's L.RemoteWorld from them and draw the simulator's own scene (DESIGN.md 17). Nothing is simulated here, and nothing is mapped by hand.
// What this module adds is what a room needs: the garden (where the branch's tips and the window's exits are, in the feeder's frame: LOOKOUT_GARDEN, then { op: 'garden' } when the
// feeder or the branch is moved), the Document things it owns (where everything stands, fitted into the room: layout.js) and the one door the pages
// use to ask the simulator for something: session.request('lookout:simhost', op), an op the simulator's own World panel sends (act, speed, jump, preset, set).
// Dev knobs (environment): LOOKOUT_SIM (the simulator's host.js), LOOKOUT_SPEED (sim seconds per second at the start), LOOKOUT_JUMP (dawn, morning, noon, dusk at the start).
const path = require('node:path');
const fs = require('node:fs');
const readline = require('node:readline');
const { spawn } = require('node:child_process');
const D = require('./doc.js');
const Fl = require('./flight.js');
const P = require('./props.js');
const Y = require('./layout.js');
const { BRANCH } = require('./branch.js');

const SIM_HOST = process.env.LOOKOUT_SIM || path.resolve(__dirname, '..', '..', '..', 'SchoolShit', 'Semestr9', 'KTE', 'Project4', 'simulator', 'host.js');
const STATE = process.env.LOOKOUT_STATE || path.join(__dirname, 'state');

// what the pages may ask the simulator host for: the ops of its World panel (view/main.js ctl), checked here because the page is not trusted
const ACTS = new Set(['refill', 'clean', 'wipe', 'baffle', 'hawk', 'cat', 'squirrel', 'rain', 'snow', 'unplug', 'powercut', 'shoo', 'spook', 'phonecmd', 'population', 'rate', 'events']);
function checkOp(o) {
  if (!o || typeof o !== 'object') return null;
  switch (o.op) {
    case 'act': return ACTS.has(o.kind) && (o.kind === 'phonecmd' ? o.arg && typeof o.arg.type === 'string' && o.arg.type.length < 24 : o.kind === 'spook' ? !!o.arg && Array.isArray(o.arg.p) && o.arg.p.length === 3 && o.arg.p.every((v) => Number.isFinite(v) && Math.abs(v) < 50) && Number.isFinite(o.arg.r) && o.arg.r > 0 && o.arg.r <= 1 : !['population', 'rate', 'events'].includes(o.kind) || (Number.isFinite(o.arg) && o.arg >= 0 && o.arg <= 2.5)) ? { op: 'act', kind: o.kind, arg: o.arg, from: typeof o.from === 'string' ? o.from.slice(0, 12) : undefined } : null;
    case 'speed': return Number.isFinite(o.s) && o.s >= 0 && o.s <= 4000 ? { op: 'speed', s: o.s } : null;
    case 'jump': return ['dawn', 'morning', 'noon', 'dusk', 'day'].includes(o.v) ? { op: 'jump', v: o.v } : null;
    case 'preset': return typeof o.id === 'string' && o.id.length < 24 ? { op: 'preset', id: o.id } : null;
    case 'scenario': return ['winter', 'spring', 'summer', 'autumn'].includes(o.key) ? { op: 'scenario', key: o.key } : null;
    case 'reset': return { op: 'reset' };
    case 'set': return o.lang === 'en' || o.lang === 'cz' ? { op: 'set', lang: o.lang } : null;
    default: return null;
  }
}

module.exports = {
  session: { game: D.GAME, player: D.PLAYER, actions: D.ACTIONS, press: D.press, kinds: D.KINDS },
  checkOp,
  async setup({ M, session, presence, life }) {
    const pose = () => session.doc.feeder || D.DEFAULT_FEEDER;
    const branchPose = () => session.doc.branch || Fl.defaultBranch(pose());
    const garden = () => Fl.garden({ feeder: pose(), branch: branchPose(), tips: BRANCH.tips });

    // ---- the simulator's host: its world is saved in STATE, and runs on at its own speed whether or not a page is open
    fs.mkdirSync(STATE, { recursive: true });
    let gardenKey = JSON.stringify([pose(), branchPose()]);
    const child = spawn(process.execPath, [SIM_HOST], { env: Object.assign({}, process.env, { LOOKOUT_STATE: STATE, LOOKOUT_GARDEN: JSON.stringify(garden()) }), stdio: ['pipe', 'pipe', 'pipe'] });
    const sim = (op) => { if (child.stdin.writable) child.stdin.write(JSON.stringify(op) + '\n'); };
    child.on('error', (e) => life(`lookout host: the simulator host did not start (${SIM_HOST}): ${e.message}`));
    child.on('exit', (c) => life(`lookout host: the simulator host ended (code ${c})`));
    readline.createInterface({ input: child.stderr }).on('line', (l) => life(`sim ${l}`));
    process.on('exit', () => { try { child.kill(); } catch (e) { /* gone already */ } });
    let counts = { f: 0, d: 0, snap: 0 };
    // its messages, relayed as they are (the newest of each kind is the Document's); nothing is sent while no page is connected
    const KIND = { f: 'simf', d: 'simd', snap: 'simsnap', settings: 'simset' };
    readline.createInterface({ input: child.stdout }).on('line', (line) => {
      let m; try { m = JSON.parse(line); } catch (e) { return; }
      if (m.type === 'reply') { if (session.connected) session.emit({ k: 'simfull', m: m.data }); return; }
      if (m.type === 'reload') { sim({ op: 'init', rid: 1 }); return; }
      const k = KIND[m.type]; if (!k) return;
      counts[m.type] = (counts[m.type] || 0) + 1;
      if (session.connected) session.emit({ k, m });
    });
    const full = () => sim({ op: 'init', rid: 1 });
    full();
    if (process.env.LOOKOUT_SPEED && Number(process.env.LOOKOUT_SPEED) >= 0) sim({ op: 'speed', s: Number(process.env.LOOKOUT_SPEED) });
    if (process.env.LOOKOUT_JUMP) sim({ op: 'jump', v: process.env.LOOKOUT_JUMP });
    // the one door: a page asks (session.request), the op goes to the simulator as it is
    session.on('ask', (key, m, from) => {
      if (key !== 'lookout:simhost') return;
      const op = checkOp(m);
      if (!op) { life(`lookout host: refused an op from player ${from}: ${JSON.stringify(m).slice(0, 80)}`); return; }
      sim(op); life(`lookout host: ${JSON.stringify(op).slice(0, 100)}`);
    });
    // a moved feeder or branch is a moved garden
    const regarden = () => { const key = JSON.stringify([pose(), branchPose()]); if (key === gardenKey) return; gardenKey = key; sim({ op: 'garden', garden: garden() }); life('lookout host: the garden follows the feeder and the branch'); };
    session.on('feeder', regarden); session.on('branch', regarden);

    // ---- where everything stands (layout.js): round the feeder in an empty document, and fitted into the room once a headset has given the server one (once per room);
    // anybody may move the phone afterwards. The props go to their spots on the table.
    const place = (feeder, flip, given = null) => {                                     // given: every thing's pose (layout.js fit); else the set round the feeder
      const q = given || Y.poses(feeder, flip), c = session.doc.console || {};
      session.emit(Object.assign({ k: 'feeder' }, feeder));
      session.emit(Object.assign({ k: 'branch' }, q.branch));
      session.emit(Object.assign({ k: 'console', open: !!c.open, more: !!c.more, jump: c.jump || null }, q.console));
      for (const id of ['bigphone', 'dock', 'table']) session.emit(Object.assign({ k: id }, q[id]));
      const h = P.homes(q.table); for (const id of P.IDS) session.emit(Object.assign({ k: 'prop', id }, h[id]));
    };
    const fitRoom = () => {
      const r = session.doc.room;
      if (!session.connected || !r || !r.data) return false;
      const key = r.at || 1;
      if (session.doc.layout && session.doc.layout.room === key) return true;
      const fa = session.doc.fitat, at = fa && fa.room === r.at ? fa : null;                  // (round the person who uploaded it: their page says where they stand)
      const t0 = performance.now(), f = Y.fit(r.data, M.room, at);
      session.emit({ k: 'layout', room: key, flip: f ? f.flip : false, clear: f ? f.clear : null });
      if (!f) { life('lookout host: the room has no floor to fit the set on'); return true; }
      place(f.feeder, f.flip, f.poses);
      life(`lookout host: the set is fitted into the room ${at ? `round the uploader at (${at.x.toFixed(2)}, ${at.y.toFixed(2)})` : '(nobody said where they stand)'} (${(performance.now() - t0).toFixed(0)} ms): feeder at (${f.feeder.x.toFixed(2)}, ${f.feeder.y.toFixed(2)}) turned ${(f.feeder.yaw * 180 / Math.PI).toFixed(0)} deg${f.flip ? ', mirrored' : ''}, things moved ${f.moved.toFixed(2)} m from their places in the set, worst gap ${(f.clear * 100).toFixed(0)} cm${f.clear < 0 ? ' (NO FREE PLACE FOR SOMETHING: IT OVERLAPS A WALL, FURNITURE OR ANOTHER THING)' : ''}`);
      return true;
    };
    const defaults = () => {
      if (!session.connected) return;
      if (!session.doc.layout) { if (!fitRoom()) { place(session.doc.feeder || D.DEFAULT_FEEDER, false); session.emit({ k: 'layout', room: null, flip: false, clear: null }); } }
      else {
        fitRoom();
        const q = Y.poses(pose(), session.doc.layout.flip);
        for (const id of ['branch', 'console', 'bigphone', 'dock', 'table']) if (!session.doc[id]) session.emit(Object.assign({ k: id }, q[id]));
        const h = P.homes(session.doc.table || q.table); for (const id of P.IDS) if (!(session.doc.props || {})[id]) session.emit(Object.assign({ k: 'prop', id }, h[id]));
      }
      session.emit({ k: 'simhost', up: true }); full();
      regarden();
    };
    // a new room: fitted when its uploader's page says where they stand, or after 2 s without that (a page of another app, or one that left)
    let fitTimer = null;
    session.on('room', () => { clearTimeout(fitTimer); fitTimer = setTimeout(fitRoom, 2000); });
    session.on('fitat', () => { clearTimeout(fitTimer); fitRoom(); });
    session.on('first', defaults); session.on('synced', defaults);

    life(`lookout host: the simulator host runs (${SIM_HOST}), its world is saved in ${STATE}`);
    let last = performance.now(), fullAt = last, statAt = last;
    return {
      bodies: [],
      stop() { try { child.kill(); } catch (e) { /* gone already */ } },
      step() {
        const now = performance.now(); last = now;
        if (now - fullAt > 60000) { fullAt = now; full(); }               // (a page that opens later builds its mirror from a recent start)
        if (now - statAt >= 10000) { life(`lookout host: relayed ${counts.f} frames, ${counts.d} docks, ${counts.snap} snapshots in ${((now - statAt) / 1000).toFixed(0)} s`); counts = { f: 0, d: 0, snap: 0 }; statAt = now; }
      },
    };
  },
};
