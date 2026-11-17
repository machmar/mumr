// The PC host's module (engine/client/host.js runs it; the server starts it): it runs the product simulator's OWN host (Project4/simulator/host.js, a Node process that speaks
// JSON lines on stdin/stdout, as serve.py uses it) and RELAYS what it says to the pages, unchanged, as keyed Document things (doc.js: simfull, simf, simd, simsnap, simset).
// The pages build the simulator's L.RemoteWorld from them and draw the simulator's own scene (DESIGN.md 17). Nothing is simulated here, and nothing is mapped by hand.
// What this module adds is what a room needs: the garden (where the branch's tips and the window's exits are, in the feeder's frame: LOOKOUT_GARDEN, then { op: 'garden' } when the
// feeder or the branch is moved), the Document things it owns (the poses of the feeder, branch, console and phone; the console turns to the people) and the one door the pages
// use to ask the simulator for something: session.request('lookout:simhost', op), an op the simulator's own World panel sends (act, speed, jump, preset, set).
// Dev knobs (environment): LOOKOUT_SIM (the simulator's host.js), LOOKOUT_SPEED (sim seconds per second at the start), LOOKOUT_JUMP (dawn, morning, noon, dusk at the start).
const path = require('node:path');
const fs = require('node:fs');
const readline = require('node:readline');
const { spawn } = require('node:child_process');
const D = require('./doc.js');
const Fl = require('./flight.js');
const P = require('./props.js');
const { BRANCH } = require('./branch.js');

const wrapPi = (a) => { a %= Math.PI * 2; return a > Math.PI ? a - Math.PI * 2 : a < -Math.PI ? a + Math.PI * 2 : a; };
const CONSOLE_HOUSE = [-0.62, 0, 0.72];    // where the console floats by default, in the house frame: in front of the feeder and to the viewer's left (the look-dev page's place)
const TURN = 20 * Math.PI / 180;           // it turns towards the people at most this fast (rad/s)
const SIM_HOST = process.env.LOOKOUT_SIM || path.resolve(__dirname, '..', '..', '..', 'SchoolShit', 'Semestr9', 'KTE', 'Project4', 'simulator', 'host.js');
const STATE = process.env.LOOKOUT_STATE || path.join(__dirname, 'state');

// what the pages may ask the simulator host for: the ops of its World panel (view/main.js ctl), checked here because the page is not trusted
const ACTS = new Set(['refill', 'clean', 'wipe', 'baffle', 'hawk', 'cat', 'squirrel', 'rain', 'snow', 'unplug', 'powercut', 'shoo', 'phonecmd', 'population', 'rate', 'events']);
function checkOp(o) {
  if (!o || typeof o !== 'object') return null;
  switch (o.op) {
    case 'act': return ACTS.has(o.kind) && (o.kind === 'phonecmd' ? o.arg && typeof o.arg.type === 'string' && o.arg.type.length < 24 : !['population', 'rate', 'events'].includes(o.kind) || (Number.isFinite(o.arg) && o.arg >= 0 && o.arg <= 2.5)) ? { op: 'act', kind: o.kind, arg: o.arg, from: typeof o.from === 'string' ? o.from.slice(0, 12) : undefined } : null;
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

    // ---- the heads, for turning the console
    let heads = [];
    const refreshHeads = (now) => { heads = presence.others(now).map((o) => [o.head[0], o.head[1], o.head[3]]); };
    // the console floats where the Document says and turns to the people's middle, lazily (at most 20 degrees a second); the host works out the turn so that every page shows the same one
    let yawNow = null, consoleAt = 0;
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
    // the first things in an empty document: where the feeder, the branch, the console and the phone stand (anybody may move them later)
    const defaults = () => {
      if (!session.connected) return;
      if (!session.doc.feeder) session.emit(Object.assign({ k: 'feeder' }, D.DEFAULT_FEEDER));
      if (!session.doc.branch) session.emit(Object.assign({ k: 'branch' }, Fl.defaultBranch(pose())));
      let c = session.doc.console;
      if (!c) { const p = Fl.makeF(pose()).toCommon(CONSOLE_HOUSE); c = { x: p[0], y: p[1], yaw: pose().yaw, open: false }; session.emit(Object.assign({ k: 'console' }, c)); }
      if (!session.doc.bigphone) session.emit({ k: 'bigphone', x: c.x + 0.62 * Math.sin(c.yaw), y: c.y - 0.62 * Math.cos(c.yaw), yaw: c.yaw });
      if (!session.doc.props) { const h = P.homes(Fl.makeF(pose())); for (const id of P.IDS) session.emit(Object.assign({ k: 'prop', id }, h[id])); }
      if (!session.doc.dock) session.emit({ k: 'dock', x: c.x - 0.72 * Math.sin(c.yaw), y: c.y + 0.72 * Math.cos(c.yaw), yaw: c.yaw });
      session.emit({ k: 'simhost', up: true }); full();
      regarden();
    };
    session.on('first', defaults); session.on('synced', defaults);

    life(`lookout host: the simulator host runs (${SIM_HOST}), its world is saved in ${STATE}`);
    let last = performance.now(), fullAt = last, statAt = last;
    return {
      bodies: [],
      stop() { try { child.kill(); } catch (e) { /* gone already */ } },
      step() {
        const now = performance.now(), gap = Math.min(1, (now - last) / 1000); last = now;
        refreshHeads(now); steerConsole(now, gap);
        if (now - fullAt > 60000) { fullAt = now; full(); }               // (a page that opens later builds its mirror from a recent start)
        if (now - statAt >= 10000) { life(`lookout host: relayed ${counts.f} frames, ${counts.d} docks, ${counts.snap} snapshots in ${((now - statAt) / 1000).toFixed(0)} s, ${heads.length} heads`); counts = { f: 0, d: 0, snap: 0 }; statAt = now; }
      },
    };
  },
};
