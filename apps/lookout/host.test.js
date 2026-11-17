// The whole host with pretend headsets on the pretend server and a stand-in for the simulator's host.js (the same JSON lines): the host spawns it with the garden, relays what it says to every
// page unchanged as Document things, writes the ops the pages ask for (and only well-formed ones) to its stdin, and sends the garden again when the feeder or the branch moves.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lookout-host-')), OPS = path.join(dir, 'ops.jsonl'), FAKE = path.join(dir, 'fake-sim.js');
fs.writeFileSync(FAKE, `
const fs = require('fs'), rl = require('readline');
fs.appendFileSync(${JSON.stringify(OPS)}, JSON.stringify({ env: JSON.parse(process.env.LOOKOUT_GARDEN), state: process.env.LOOKOUT_STATE }) + '\\n');
const out = (o) => process.stdout.write(JSON.stringify(o) + '\\n');
let t = 0;
rl.createInterface({ input: process.stdin }).on('line', (l) => { const m = JSON.parse(l); fs.appendFileSync(${JSON.stringify(OPS)}, l + '\\n'); if (m.op === 'init') out({ type: 'reply', rid: m.rid, data: { frame: { type: 'f', t }, dock: { type: 'd' }, snap: { worldId: 'w1' }, worldId: 'w1', scenario: 'winter', settings: { speed: 1 } } }); });
setInterval(() => { t += 0.1; out({ type: 'f', t, sim: { speed: 1, worldId: 'w1' } }); }, 100);
setInterval(() => { out({ type: 'd', t }); out({ type: 'snap', snap: { worldId: 'w1', t } }); }, 500);
`);
Object.assign(process.env, { LOOKOUT_SIM: FAKE, LOOKOUT_STATE: path.join(dir, 'state') });
const M = require('../../engine/client/index.js');
const { Hub } = require('../../engine/test/hubfake.js');
const D = require('./doc.js');
const Fl = require('./flight.js');
const HOST = require('./host.js');

const OPTS = HOST.session, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ops = () => fs.readFileSync(OPS, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
async function host(hub) {
  const sess = new M.session.Session(hub.link('host', 'host'), OPTS), space = new M.align.Space({ x: 0, y: 0, yaw: 0, z: 0 }, 0);
  sess.setLined({ dist: 0, how: 'host' });
  const presence = new M.presence.Presence(sess, space), logs = [];
  const w = await HOST.setup({ M, session: sess, space, presence, room: null, life: (x) => logs.push(x) });
  return { sess, w, logs };
}
async function run(h, hub, ms) { const t0 = performance.now(); while (performance.now() - t0 < ms) { h.w.step(0.011, performance.now() / 1000, []); hub.flush(); await sleep(11); } }

test('the host relays the simulator\'s messages unchanged, takes ops from the pages, and moves the garden with the feeder', async () => {
  const hub = new Hub({ bodies: [], owned: {} });
  const h = await host(hub); hub.flush(); h.sess.notify('first'); hub.flush();
  const a = new M.session.Session(hub.link('A'), OPTS), b = new M.session.Session(hub.link('B'), OPTS), feed = new M.worldfeed.WorldFeed({ link: hub.link('view', 'viewer'), session: OPTS });
  hub.flush();
  await run(h, hub, 1300);
  // the garden went in with the start: the branch's 16 tips, five exits and the bush, in the house frame (flight.js garden)
  const first = ops()[0];
  assert.strictEqual(first.env.tree.branches.length, 16); assert.strictEqual(first.env.exits.length, 5); assert.strictEqual(first.env.bush.branches.length, 6);
  assert.deepStrictEqual(first.env.tree.base, Fl.garden({ feeder: D.DEFAULT_FEEDER, branch: Fl.defaultBranch(D.DEFAULT_FEEDER), tips: require('./branch.js').BRANCH.tips }).tree.base);
  assert.ok(first.state.endsWith('state'));
  // every page and the PC view have the simulator's messages as the host got them, and the host's own things
  for (const S of [a, b, feed.session]) {
    assert.ok(S.doc.simfull && S.doc.simfull.worldId === 'w1' && S.doc.simfull.frame, 'the start'); assert.ok(S.doc.simf && S.doc.simf.t > 0 && S.doc.simf.sim.worldId === 'w1', 'a frame');
    assert.ok(S.doc.simd && S.doc.simd.type === 'd', 'the dock'); assert.ok(S.doc.simsnap && S.doc.simsnap.snap.worldId === 'w1', 'the snapshot');
    assert.deepStrictEqual(S.doc.feeder, D.DEFAULT_FEEDER); assert.ok(S.doc.branch && S.doc.console && S.doc.bigphone && S.doc.simhost === true);
  }
  assert.strictEqual(JSON.stringify(a.doc.simf), JSON.stringify(b.doc.simf));
  // a page asks for things: well-formed ops reach the simulator as they are, the rest does not
  const n0 = ops().length;
  a.request('lookout:simhost', { op: 'speed', s: 10 }); a.request('lookout:simhost', { op: 'jump', v: 'noon' }); a.request('lookout:simhost', { op: 'act', kind: 'unplug', arg: true });
  b.request('lookout:simhost', { op: 'preset', id: 'village' }); b.request('lookout:simhost', { op: 'set', lang: 'cz' }); b.request('lookout:simhost', { op: 'scenario', key: 'spring' }); b.request('lookout:simhost', { op: 'act', kind: 'rate', arg: 1.25 });
  for (const bad of [{ op: 'speed', s: 1e9 }, { op: 'act', kind: 'rm' }, { op: 'quit' }, { op: 'scenario', key: 'mars' }, { op: 'act', kind: 'rate', arg: 99 }, { op: 'jump', v: 'never' }, 'speed', null]) a.request('lookout:simhost', bad);
  hub.flush(); await run(h, hub, 300);
  assert.deepStrictEqual(ops().slice(n0).filter((o) => o.op !== 'init' && o.op !== 'garden').map((o) => JSON.stringify(o)), [
    '{"op":"speed","s":10}', '{"op":"jump","v":"noon"}', '{"op":"act","kind":"unplug","arg":true}', '{"op":"preset","id":"village"}', '{"op":"set","lang":"cz"}', '{"op":"scenario","key":"spring"}', '{"op":"act","kind":"rate","arg":1.25}']);
  assert.ok(h.logs.filter((l) => /refused an op/.test(l)).length >= 8, 'the bad ones were refused and logged');
  // moving the feeder moves the garden: the simulator is sent { op: 'garden' } with the tree over the branch's new place
  a.emit({ k: 'feeder', x: 4, y: 2, yaw: 1 }); a.emit({ k: 'branch', x: 3, y: -1, yaw: 1 }); hub.flush();
  await run(h, hub, 300);
  const g = ops().filter((o) => o.op === 'garden').pop();
  assert.ok(g, 'a garden op'); const tip = Fl.makeF({ x: 4, y: 2, yaw: 1 }).toCommon(g.garden.tree.branches[0]);
  assert.ok(Math.hypot(tip[0] - 3, tip[1] + 1) < 2.5, `a tip of the tree is over the branch (${tip.map((v) => v.toFixed(2))})`);
  // a newcomer has the things at once
  const c = new M.session.Session(hub.link('C'), OPTS); hub.flush();
  assert.ok(c.doc.simf && c.doc.simfull && c.doc.feeder, 'a newcomer has the simulator\'s newest and the poses');
  h.w.stop();
});
