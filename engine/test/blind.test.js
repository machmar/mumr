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
