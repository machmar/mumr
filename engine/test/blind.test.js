// A player whose headset cannot see the room (blind.js): which session to ask for, who is where, what is near, what to say.
const test = require('node:test');
const assert = require('node:assert');
const M = require('../client/index.js');

test('which session a page asks for', () => {
  const m = M.blind.mode;
  assert.equal(m({ ar: true, vr: true }), 'immersive-ar');
  assert.equal(m({ ar: false, vr: true }), 'immersive-vr');
  assert.equal(m({ ar: true, vr: true, forced: true }), 'immersive-vr');
  assert.equal(m({ ar: true, vr: false, forced: true }), 'immersive-ar');
  assert.equal(m({ ar: false, vr: false }), null);
});

// ---- two pretend headsets: A cannot see the room, B is a friend
const { Hub } = require('./hubfake.js');
const FRAME = { x: 0, y: 0, yaw: 0, z: 0 };
function room4(n) {
  const hub = new Hub(), out = [];
  for (let i = 0; i < n; i++) {
    const S = new M.session.Session(hub.link('P' + i), {}), space = new M.align.Space(Object.assign({}, FRAME), 0), presence = new M.presence.Presence(S, space), p = { S, space, presence, now: 0 };
    S.link.onBin = (b) => presence.receive(M.wire.decode(b), p.now);
    out.push(p);
  }
  hub.flush();
  for (const p of out) p.S.setLined({ dist: 1.5, how: 'points' });
  hub.flush();
  return { hub, P: out };
}
const say = (hub, A, B, now, head) => { A.now = now; assert.ok(B.presence.send(now, head, []), 'it was sent'); hub.flush(); };

test('a friend who goes quiet stays where they were, not live', () => {
  const { hub, P: [A, B] } = room4(2);
  say(hub, A, B, 1000, [1, 0, 0.5, 1.6, 0]);
  const live = A.presence.known(1400);
  assert.equal(live.length, 1); assert.equal(live[0].slot, 1); assert.equal(live[0].live, true);
  const lost = A.presence.known(1600);
  assert.equal(lost.length, 1); assert.equal(lost[0].live, false);
  assert.ok(Math.abs(lost[0].head[0] - 1) < 0.002 && Math.abs(lost[0].head[3] - 1.6) < 0.002);
  assert.equal(A.presence.others(1600).length, 0, 'a simulation gets no old hands');
});

test('a friend whose page closes stays too, and so do all when the server goes', () => {
  const { hub, P: [A, B, C] } = room4(3);
  say(hub, A, B, 1000, [1, 0, 0, 1.6, 0]); say(hub, A, C, 1000, [3, 0, 0, 1.6, 0]);
  hub.leave(1); hub.flush();
  assert.deepEqual(A.presence.known(1100).map((p) => [p.slot, p.live]), [[1, false], [2, true]]);
  hub.leave(0);
  assert.deepEqual(A.presence.known(1100).map((p) => [p.slot, p.live]), [[1, false], [2, false]]);
});

test('a lost friend follows a new line-up of this headset', () => {
  const { hub, P: [A, B] } = room4(2);
  say(hub, A, B, 1000, [1, 0, 0, 1.6, 0]);
  A.space.set({ x: 1, y: 0, yaw: 0, z: 0 }, 0);
  assert.ok(Math.abs(A.presence.known(3000)[0].head[0] - 2) < 0.002);
});

test('a lost figure goes only when its place is known again', () => {
  const { hub, P: [A, B, C] } = room4(3);
  say(hub, A, B, 1000, [1, 0, 0, 1.6, 0]);
  say(hub, A, C, 9000, [1.6, 0, 0, 1.6, 0]);
  assert.deepEqual(A.presence.known(9001).map((p) => p.slot), [1, 2], '60 cm away: still there');
  say(hub, A, C, 9100, [1.4, 0, 0, 1.6, 0]);
  assert.deepEqual(A.presence.known(9101).map((p) => p.slot), [2], 'a real player stands there now');
  assert.deepEqual(A.presence.known(9102).map((p) => p.slot), [2], 'and it does not come back');
});

// ---- what is near
const ROOM = { planes: [
  { l: 'table', v: false, p: [[1, 0, 0.72], [2, 0, 0.72], [2, 0.6, 0.72], [1, 0.6, 0.72]] },
  { l: 'wall', v: true, p: [[-1, 3, 0], [4, 3, 0], [4, 3, 2.4], [-1, 3, 2.4]] },
] };

test('the hip against a table: a table is solid down to the floor, a player is as wide as they are tall', () => {
  const s = M.blind.solids(ROOM), near = (x) => M.blind.warn([x, 0.3, 0, 1.65, 0], [], s, []).solids.size;
  assert.equal(s.find((b) => b.kind === 'top').z0, 0);
  assert.equal(near(0.55), 1);
  assert.equal(near(0.45), 0);
});

test('a hand near a wall and near a person', () => {
  const s = M.blind.solids(ROOM), far = [0, -5, 0, 1.65, 0], face = 3 - M.room.WALL_T / 2;
  assert.equal(M.blind.warn(far, [[0, face - 0.49, 1.2]], s, []).solids.size, 1);
  assert.equal(M.blind.warn(far, [[0, face - 0.51, 1.2]], s, []).solids.size, 0);
  const who = [{ slot: 2, items: [{ kind: 'capsule', a: [0, 0, 1.4], b: [0, 0, 0.8], r: 0.2 }] }];
  assert.deepEqual([...M.blind.warn(far, [[0.69, 0, 1.1]], [], who).people], [2]);
  assert.equal(M.blind.warn(far, [[0.71, 0, 1.1]], [], who).people.size, 0);
  assert.deepEqual([...M.blind.warn([0.69, 0, 0, 1.9, 0], [], [], who).people], [2], 'the whole body, not only the eyes');
});

test('the message: the worst thing first', () => {
  const n = M.blind.notice, ok = { connected: true, lined: true, hasRoom: true, unplaced: [] };
  assert.equal(n(ok), null);
  assert.deepEqual(n({ connected: false, lined: false, hasRoom: false, unplaced: [1] }), { text: 'No connection: people and room may have moved. Stand still.', block: true });
  assert.deepEqual(n({ ...ok, lined: false, hasRoom: false }), { text: 'Stand still: you are not lined up', block: true });
  assert.deepEqual(n({ ...ok, hasRoom: false, unplaced: [1] }), { text: 'No room scan: you cannot see the walls. A friend: Room setup, then Upload room', block: false });
  assert.deepEqual(n({ ...ok, unplaced: [1] }), { text: 'Player 2 is here but not placed', block: false });
  assert.deepEqual(n({ ...ok, unplaced: [1, 2] }), { text: 'Players 2 and 3 are here but not placed', block: false });
});

// ---- the line-up kept against the Guardian area (no anchors on a PC headset)
const settle = async (K, n = 5) => { for (let i = 0; i < n; i++) { K.update(); await null; await null; await null; } };
const store = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v) }; };
const AREA = [{ x: -1, z: -1 }, { x: 2, z: -1 }, { x: 2, z: 1.5 }, { x: -1, z: 1.5 }];
// one session: `at` is where the area lies in this session's own floor plan; bounds() its outline
function session(st, at, bounds) {
  const S = { me: 0, doc: { checks: {} }, setLined() {}, setCheck() {} }, said = [], L = new M.lineup.LineUp(S, new M.align.Space(null, 0), { store: st, say: (t) => said.push(t) });
  const io = M.blind.areaIO({ space: () => { const id = M.blind.areaId(bounds()); return id ? { id } : null; }, pose: () => at, store: st, key: 'k.area', now: () => 0, visible: () => true, life: () => {} });
  const K = new M.anchor.Keeper(io); L.setKeeper(K);
  return { L, K, io, said };
}
async function lineUpOnce(st) {
  const a = session(st, { x: 0.3, y: 0.2, yaw: 0.5 }, () => AREA);
  await settle(a.K);
  a.L.aligner.points = [[1, 1, 0], [2, 1.5, 0]]; a.L.aligner._refit(); a.L.aligner.rev++;
  assert.equal(a.L.save(), true);
  return a;
}
test('the area has a name while it has an outline', () => {
  assert.equal(M.blind.areaId([]), null); assert.equal(M.blind.areaId(null), null); assert.equal(M.blind.areaId(AREA.slice(0, 2)), null);
  assert.equal(typeof M.blind.areaId(AREA), 'string');
});
test('the next session, with another origin, has the line-up back in the same real place', async () => {
  const st = store(); await lineUpOnce(st);
  const at = { x: -2, y: 1, yaw: -1.1 }, b = session(st, at, () => AREA.map((p) => ({ x: p.x + 0.0004, z: p.z })));
  await settle(b.K);
  const real = (f, p) => M.align.toCommon(f, p[0], p[1]), was = [[1, 1], [2, 1.5]].map((p) => real({ x: 0.3, y: 0.2, yaw: 0.5 }, p));
  assert.ok(b.L.lined);
  b.L.aligner.points.forEach((p, i) => { const q = real(at, p); assert.ok(Math.hypot(q[0] - was[i][0], q[1] - was[i][1]) < 0.001); });
  assert.ok(b.said.includes('Line-up restored: a friend checks that your controllers sit on the real ones'));
});
test('Guardian drawn again: the old line-up is refused and forgotten', async () => {
  const st = store(); await lineUpOnce(st);
  const other = AREA.map((p, i) => (i === 2 ? { x: p.x, z: p.z + 0.1 } : p)), b = session(st, { x: 0, y: 0, yaw: 0 }, () => other);
  await settle(b.K); assert.equal(b.L.lined, false);
  const c = session(st, { x: 0, y: 0, yaw: 0 }, () => AREA); await settle(c.K); assert.equal(c.L.lined, false, 'nothing is left of it');
});
test('drawn again while playing: the area is not followed any more', async () => {
  let b = AREA; const st = store(), s = session(st, { x: 0, y: 0, yaw: 0 }, () => b);
  await settle(s.K); assert.ok(s.io.pose(s.K.anchor));
  b = AREA.map((p) => ({ x: p.x + 0.5, z: p.z })); assert.equal(s.io.pose(s.K.anchor), null);
});
test('an outline that comes late still restores; none at all is no anchor and no error', async () => {
  const st = store(); await lineUpOnce(st);
  let n = 0; const b = session(st, { x: 1, y: 1, yaw: 1 }, () => (n > 50 ? AREA : [])); for (; n < 60; n++) await settle(b.K, 1);
  await settle(b.K); assert.ok(b.L.lined);
  const c = session(store(), { x: 0, y: 0, yaw: 0 }, () => null); await settle(c.K); assert.equal(c.io.supported, false); assert.equal(c.K.anchor, null);
});
