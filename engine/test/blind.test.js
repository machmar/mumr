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

test('a lost friend keeps no hands: where they are now nobody knows', () => {
  const { hub, P: [A, B] } = room4(2), at = { points: [{ name: 'index', x: 1.3, y: 0, z: 1 }] };
  A.now = 1000; B.presence.send(1000, [1, 0, 0, 1.6, 0], [Object.assign({ id: 'left' }, at), Object.assign({ id: 'left-foot', foot: true }, at)]); hub.flush();
  const ids = (t) => A.presence.known(t)[0].sources.map((s) => s.id);
  assert.deepEqual(ids(1100), ['left', 'left-foot']);
  assert.deepEqual(ids(1600), ['left-foot']);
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
  say(hub, A, C, 9050, [1.4, 0, 0, 1.6, 0]);
  assert.deepEqual(A.presence.known(9051).map((p) => p.slot), [1, 2], 'a friend helping them, 40 cm away: still there');
  A.presence.tag(2, 'pc', false);
  say(hub, A, C, 9075, [1.1, 0, 0, 1.6, 0]);
  assert.deepEqual(A.presence.known(9076).map((p) => p.slot), [1, 2], 'a PC tab is nobody');
  A.presence.tag(2, 'c', true);
  say(hub, A, C, 9100, [1.15, 0, 0, 1.6, 0]);
  assert.deepEqual(A.presence.known(9101).map((p) => p.slot), [2], 'a real player stands there now');
  assert.deepEqual(A.presence.known(9102).map((p) => p.slot), [2], 'and it does not come back');
});

test('a lost friend stays when somebody else gets their slot, and goes when the same headset is back', () => {
  const { hub, P: [A, B, C] } = room4(3);
  A.presence.tag(1, 'b', true); A.presence.tag(2, 'c', true);
  say(hub, A, C, 1000, [1, 0, 0, 1.6, 0]);
  hub.leave(2); hub.flush();
  const join = (page) => {
    const S = new M.session.Session(hub.link('Quest'), {}), space = new M.align.Space(Object.assign({}, FRAME), 0), p = { S, space, presence: new M.presence.Presence(S, space) };
    hub.flush(); S.setLined({ dist: 1.5, how: 'points' }); hub.flush(); A.presence.tag(S.me, page, true); return p;
  };
  const D = join('d'); assert.equal(D.S.me, 2);
  say(hub, A, D, 2000, [4, 0, 0, 1.6, 0]);
  const both = A.presence.known(2001);
  assert.deepEqual(both.map((p) => [Math.round(p.head[0]), p.live]).sort(), [[1, false], [4, true]]);
  assert.equal(new Set(both.map((p) => p.key)).size, 2, 'each has its own key');
  const E = join('c'); say(hub, A, E, 2100, [6, 0, 0, 1.6, 0]);
  assert.deepEqual(A.presence.known(2101).map((p) => Math.round(p.head[0])).sort(), [4, 6]);
});

test('a player who took the headset off stays a player, a PC tab never was one', () => {
  const { hub, P: [A, B] } = room4(2);
  say(hub, A, B, 1000, [1, 0, 0, 1.6, 0]);
  A.presence.tag(1, 'b', true); A.presence.tag(1, 'b', false);
  assert.equal(A.presence.known(1001)[0].xr, true);
});

test('everybody is drawn or named: a silent friend, an unplaced one; not the host, not a placed PC tab', () => {
  const { hub, P: [A, B, C] } = room4(3);
  const who = () => M.blind.missing(A.S, A.presence, A.presence.known(1001));
  assert.deepEqual(who(), [1, 2], 'nothing ever came from them');
  say(hub, A, B, 1000, [1, 0, 0, 1.6, 0]);
  assert.deepEqual(who(), [2]);
  A.presence.tag(2, 'pc', false); assert.deepEqual(who(), []);
  C.S.setLined(null); hub.flush(); assert.deepEqual(who(), [], 'an open PC tab is nobody, lined up or not');
  A.presence.tag(2, 'pc', undefined); assert.deepEqual(who(), [2], 'a headset whose player has not entered yet is somebody');
  A.presence.tag(2, 'pc', true); A.presence.tag(2, 'pc', false); assert.deepEqual(who(), [2], 'and one who left again still is');
  A.S.peers.set(15, { host: true }); assert.deepEqual(who(), [2]);
});

test('a friend who does the line-up again: between the first new spot and the second they are not placed', () => {
  const { hub, P: [A, B] } = room4(2), L = new M.lineup.LineUp(B.S, B.space, {});
  const at = (now) => { const k = A.presence.known(now); return { live: k[0].live, x: +k[0].head[0].toFixed(2), named: M.blind.missing(A.S, A.presence, k) }; };
  const take = (i, p) => { L.aligner._take(i, p); L._took(i); L._tell(true); B.space.set(L.frame, 0); hub.flush(); };
  L.press('lineUp'); take(0, [0, 0, 0]); take(1, [2, 0, 0]); L.press('lineUp');
  say(hub, A, B, 1000, [1, 0, 0, 1.6, 0]); assert.deepEqual(at(1001), { live: true, x: 1, named: [] });
  L.press('lineUp'); take(0, [0, 2, 0]);                                  // (the new spot 1 with the old spot 2: a wrong frame)
  say(hub, A, B, 1100, [1, 0, 0, 1.6, 0]); assert.deepEqual(at(1101), { live: false, x: 1, named: [1] }, 'grey where they were last seen right, and named');
  take(1, [2, 2, 0]);
  say(hub, A, B, 1200, [1, 2, 0, 1.6, 0]); assert.deepEqual(at(1201), { live: true, x: 1, named: [] });
  L.press('lineUp'); L.press('lineUp'); take(0, [0.01, 2, 0]); assert.equal(at(1202).live, false);
  L.press('lineUp'); L.update(1290, 0.02, []); hub.flush();
  say(hub, A, B, 1300, [1, 2, 0, 1.6, 0]); assert.deepEqual(at(1301).named, [], 'who sees the crosses and is content with one new spot is placed');
});

test('everybody known is drawn, a friend on the floor and a headset put down on it too', () => {
  const { hub, P: [A, B] } = room4(2);
  for (const [i, h] of [1.6, 0.8, 0.5, 0.1, -0.3].entries()) {
    say(hub, A, B, 1000 + i * 50, [1, 0, 0, h, 0]);
    const [f] = M.blind.figures(A.presence.known(1000 + i * 50));
    assert.ok(f.items.length >= 3, `eyes ${h} m above the floor: drawn`);
    assert.ok(f.items.every((it) => it.a[2] >= 0 && it.b[2] >= 0), 'and not under the floor');
    assert.equal(M.blind.warn([1.3, 0, 0, 1.6, 0], [], [], [f]).people.size, 1, 'and warned about');
  }
  A.presence.tag(1, 'pc', false);
  assert.equal(M.blind.figures(A.presence.known(1201)).length, 0, 'a PC tab is nobody');
  assert.equal(M.blind.figures(A.presence.known(1201), true).length, 1, 'but for a rehearsal');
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
  const who = [{ key: 2, items: [{ kind: 'capsule', a: [0, 0, 1.4], b: [0, 0, 0.8], r: 0.2 }] }];
  assert.deepEqual([...M.blind.warn(far, [[0.69, 0, 1.1]], [], who).people], [2]);
  assert.equal(M.blind.warn(far, [[0.71, 0, 1.1]], [], who).people.size, 0);
  assert.deepEqual([...M.blind.warn([0.69, 0, 0, 1.9, 0], [], [], who).people], [2], 'the whole body, not only the eyes');
});

test('the message: the worst thing first', () => {
  const n = M.blind.notice, ok = { connected: true, lined: true, hasRoom: true, unplaced: [] };
  assert.equal(n(ok), null);
  assert.deepEqual(n({ connected: false, lined: false, hasRoom: false, unplaced: [1] }), { text: 'No connection: people and room may have moved. Stand still.', block: true });
  assert.deepEqual(n({ ...ok, tracked: false }), { text: 'Stand still: your headset does not know where it is', block: true });
  assert.deepEqual(n({ ...ok, trust: 'half' }), { text: 'Stand still: only one spot is done. A friend does the other one', block: true });
  assert.deepEqual(n({ ...ok, trust: 'unsure' }), { text: 'Stand still: a friend checks that your controllers sit on the real ones. Then press Checked on your wrist menu', block: true });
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
  const io = M.blind.areaIO({ space: () => { const id = M.blind.areaId(bounds()); return id ? { id } : null; }, pose: () => (typeof at === 'function' ? at() : at), store: st, key: 'k.area', now: () => 0, visible: () => true, life: () => {} });
  const K = new M.anchor.Keeper(io); L.setKeeper(K, true);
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
  assert.equal(b.L.trust, 'unsure', 'the outline is two sizes only (Chromium): a friend must look');
  assert.ok(b.L.press('lineOk')); assert.equal(b.L.trust, 'ok');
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

// ---- when a line-up counts, for a player who cannot see (Chromium names a play area by its width and depth only, centred)
const RECT = (w, d) => [[-w, -d], [w, -d], [w, d], [-w, d]].map(([x, z]) => ({ x: x / 2, z: z / 2 }));
const frames = async (s, n = 5) => { for (let i = 0; i < n; i++) { s.K.update(); s.L.update(i * 20, 0.02, []); await null; await null; await null; } };
const place = (s) => { s.L.press('lineUp'); for (const [i, p] of [[0, [1, 1, 0]], [1, [2, 1.5, 0]]]) { s.L.aligner._take(i, p); s.L._took(i); } s.L.press('lineUp'); };

test('an area 3 cm wider is another one', async () => {
  const st = store(), a = session(st, { x: 0, y: 0, yaw: 0 }, () => RECT(3, 2.5)); await frames(a); place(a); await frames(a);
  const b = session(st, { x: 0, y: 0, yaw: 0 }, () => RECT(3.03, 2.47)); await frames(b); assert.equal(b.L.lined, false);
  const c = session(st, { x: 0, y: 0, yaw: 0 }, () => RECT(3, 2.5)); await frames(c); assert.equal(c.L.lined, false);
});
test('a reset with nothing to carry the line-up by: it is dropped', async () => {
  const s = session(store(), { x: 0, y: 0, yaw: 0 }, () => null); await frames(s); place(s); await frames(s);
  assert.equal(s.L.lined, true); assert.equal(s.L.trust, 'ok');
  s.K.reset(null); await frames(s); assert.equal(s.L.lined, false);
});
test('a reset with the area still there: the line-up follows it, and a friend checks', async () => {
  let at = { x: 0, y: 0, yaw: 0 }; const s = session(store(), () => at, () => RECT(3, 2.5)); await frames(s); place(s); await frames(s);
  assert.equal(s.L.trust, 'ok');
  at = { x: 0.5, y: 0, yaw: 0 }; s.K.reset(null); await frames(s);
  assert.ok(Math.abs(s.L.aligner.points[0][0] - 1.5) < 1e-6); assert.equal(s.L.trust, 'unsure');
});
test('Guardian drawn again while playing: dropped, and the next line-up stays and is kept', async () => {
  let b = RECT(3, 2.5); const s = session(store(), { x: 0, y: 0, yaw: 0 }, () => b); await frames(s); place(s); await frames(s);
  b = RECT(2, 2); await frames(s); assert.equal(s.L.lined, false);
  place(s); await frames(s, 9); assert.equal(s.L.lined, true); assert.equal(s.L.trust, 'ok'); assert.ok(s.K.canSave);
});
test('lined up again: not trusted between the first spot and the second', async () => {
  const s = session(store(), { x: 0, y: 0, yaw: 0 }, () => null); await frames(s); place(s);
  s.L.press('lineUp'); assert.equal(s.L.trust, 'ok', 'only looking');
  s.L.aligner._take(0, [1, 0, 0]); s.L._took(0); assert.equal(s.L.trust, 'half');
  s.L.press('lineUp'); assert.equal(s.L.trust, 'half', 'closing the menu does not mend it');
  s.L.press('lineUp'); s.L.aligner._take(1, [2, 0, 0]); s.L._took(1); assert.equal(s.L.trust, 'ok');
});
test('a player who sees the room: a reset never drops the line-up', async () => {
  const s = session(store(), { x: 0, y: 0, yaw: 0 }, () => null); s.L.setKeeper(s.K, false); place(s);
  const K = new M.anchor.Keeper(s.io); s.L.setKeeper(K); K.reset(null); s.L.update(0, 0.02, []); assert.equal(s.L.lined, true);
});
test('the wrist menu offers Checked or lining up again', () => {
  const ids = (unsure) => M.sysmenu.SysMenu.layout({ open: true, lined: true, unsure }).buttons.map((b) => b.id);
  assert.ok(ids(true).includes('lineOk') && ids(true).includes('lineUp') && ids(true).includes('sysClose') === ids(false).includes('sysClose'));
  assert.ok(!ids(false).includes('lineOk')); assert.ok(M.sysmenu.SysMenu.ACTIONS.includes('lineOk'));
});

// ---- the game is left alone until the line-up is right (headset run 2026-12-31: the trigger that pressed Checked also picked a table)
test('resting: until the line-up is checked and 5 s after, never for a short loss of tracking after that', () => {
  const r = new M.blind.Rest(), ok = { connected: true, tracked: true, lined: true, trust: 'ok', lining: false }, at = (t, o) => r.update(t, Object.assign({}, ok, o));
  assert.deepEqual(at(0, { lined: false }), { on: true, left: 0 });
  assert.deepEqual(at(100, { trust: 'unsure' }), { on: true, left: 0 });
  assert.deepEqual(at(200, { trust: 'half' }), { on: true, left: 0 });
  assert.deepEqual(at(1000, { lining: true }), { on: true, left: 0 });
  assert.deepEqual(at(1001), { on: true, left: 5 });
  assert.deepEqual(at(5500), { on: true, left: 1 });
  assert.deepEqual(at(6000), { on: false, left: 0 });
  assert.equal(at(7000, { tracked: false }).on, true); assert.equal(at(7001).on, false, 'back at once');
  assert.equal(at(8000, { connected: false }).on, true); assert.equal(at(8001).on, false);
  assert.equal(new M.blind.Rest().update(0, ok).on, false, 'lined up from the start');
  assert.deepEqual(M.blind.notice({ connected: true, lined: true, hasRoom: true, unplaced: [], rest: 3 }), { text: 'You can play in 3 s', block: false });
});

test('a player who sees the room rests while lining up, can press every menu, and plays on right after', () => {
  const r = new M.blind.Rest(), at = (t, lining) => r.update(t, { connected: true, tracked: true, lined: true, trust: 'half', lining, blind: false });
  assert.deepEqual(at(0, true), { on: true, left: 0, menus: true });
  assert.deepEqual(at(1, false), { on: false, left: 0, menus: true });
});

test('after an error: the hands last read for half a second, and the word that the game has stopped after one', () => {
  const l = new M.blind.Last(), own = [{ id: 'right' }];
  l.read(1000, own); l.done(1000);
  for (let t = 1020; t <= 9000; t += 20) { l.read(t, own); assert.equal(l.hands(t), own, 'input is still read: the hands are warned about all along'); }
  assert.equal(l.stopped(9000), true);
  assert.equal(l.hands(9500), own); assert.deepEqual(l.hands(9501), [], 'input is not read any more: old hands go');
  l.done(9600); assert.equal(l.stopped(10600), false); assert.equal(l.stopped(10601), true);
  const n = (o) => M.blind.notice({ connected: true, lined: true, hasRoom: true, unplaced: [1], stopped: true, ...o }).text;
  assert.match(n(), /^Stand still: the game has stopped/); assert.match(n({ connected: false }), /^No connection/);
});

test('a resting hand is sent and drawn for everybody, and no simulation gets it', () => {
  const { hub, P: [A, B] } = room4(2), s = (id, more) => Object.assign({ id, pinch: true, points: [{ name: 'index', x: 0, y: 0, z: 1 }] }, more);
  A.now = 1000; B.presence.send(1000, [1, 0, 0, 1.6, 0], [s('left', { rest: true }), s('right')]); hub.flush();
  assert.deepEqual(A.presence.others(1000)[0].sources.map((q) => q.id), ['left', 'right']);
  assert.deepEqual(A.presence.hands([s('left', { rest: true }), s('right')], 1000).map((q) => q.id), ['right', 'p1-right']);
  assert.deepEqual(A.presence.hands([s('left', { rest: true })], 1000, true).map((q) => q.id), ['left', 'p1-left', 'p1-right']);
});
