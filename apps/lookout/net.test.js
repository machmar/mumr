const test = require('node:test');
const assert = require('node:assert');
const M = require('../../engine/client/index.js');
const N = require('./net.js');

const bird = (o) => Object.assign({ id: 1, sp: 0, state: N.STATE.perch, male: true, onHand: false, x: 0, y: 0, z: 1.5, yaw: 0, pitch: 0, phase: 0, perch: -1, hand: -1 }, o);
const near = (a, b, eps, what) => assert.ok(Math.abs(a - b) <= eps, `${what}: ${a} vs ${b}`);

test('the flock packet is 4 + 16 per bird bytes and round-trips', () => {
  const o = { seq: 70000, birds: [
    bird({ id: 7, sp: 3, state: N.STATE.peck, male: false, x: 1.2345, y: -2.5, z: 1.4567, yaw: 5.5, pitch: -0.4, phase: 0.75, perch: 2 }),
    bird({ id: 65535, sp: N.SP.hawk, state: N.STATE.fly, x: -30, y: 12, z: 3, yaw: 0.1, pitch: 0.3 }),
    bird({ id: 9, sp: 1, state: N.STATE.hand, onHand: true, hand: 1, perch: -1 }),
  ] };
  const bytes = N.pack(o);
  assert.strictEqual(bytes.length, 4 + 3 * 16);
  const u = N.unpack(new DataView(bytes.buffer));
  assert.strictEqual(u.seq, 70000 & 0xffff);
  assert.strictEqual(u.flags, N.FLAG.hawk);
  assert.strictEqual(u.birds.length, 3);
  const a = u.birds[0];
  assert.strictEqual(a.id, 7); assert.strictEqual(a.sp, 3); assert.strictEqual(a.state, N.STATE.peck); assert.strictEqual(a.male, false); assert.strictEqual(a.perch, 2);
  near(a.x, 1.235, 0.001, 'x'); near(a.y, -2.5, 0.001, 'y'); near(a.z, 1.457, 0.001, 'z'); near(a.yaw, 5.5, 0.0001, 'yaw'); near(a.pitch, -0.4, 0.005, 'pitch'); near(a.phase, 0.75, 1 / 256, 'phase');
  assert.strictEqual(u.birds[1].id, 65535); assert.strictEqual(u.birds[1].sp, 255);
  assert.strictEqual(u.birds[2].onHand, true); assert.strictEqual(u.birds[2].hand, 1); assert.strictEqual(u.birds[2].perch, -1);
});

test('30 birds are 484 bytes; flags say which animals are there', () => {
  const birds = Array.from({ length: 30 }, (_, i) => bird({ id: i, sp: i % 11 }));
  assert.strictEqual(N.pack({ seq: 1, birds }).length, 484);
  const u = N.unpack(new DataView(N.pack({ seq: 1, birds: [bird({ sp: N.SP.squirrel }), bird({ id: 2, sp: N.SP.cat })] }).buffer));
  assert.strictEqual(u.flags, N.FLAG.squirrel | N.FLAG.cat);
});

test('a broken packet is refused', () => {
  const good = N.pack({ seq: 1, birds: [bird({ id: 1 }), bird({ id: 2 })] });
  assert.strictEqual(N.unpack(new DataView(good.buffer, 0, good.length - 1)), null);              // wrong length
  const dup = good.slice(); dup[4 + 16] = 1; dup[4 + 17] = 0;                                       // the second bird has the first one's id
  assert.strictEqual(N.unpack(new DataView(dup.buffer)), null);
  const bad = good.slice(); bad[7] = 15;                                                            // a state that does not exist
  assert.strictEqual(N.unpack(new DataView(bad.buffer)), null);
  assert.strictEqual(N.unpack(new DataView(new Uint8Array(2).buffer)), null);
});

test('blend: position is linear, yaw and phase go the short way round', () => {
  const a = { seq: 1, flags: 0, birds: [bird({ x: 0, yaw: 6.2, phase: 0.95 })] }, b = { seq: 2, flags: 0, birds: [bird({ x: 1, yaw: 0.1, phase: 0.05 })] };
  const m = N.blend(a, b, 0.5).birds[0];
  near(m.x, 0.5, 1e-9, 'x');
  const yaw = m.yaw > Math.PI ? m.yaw - 2 * Math.PI : m.yaw;
  near(yaw, (6.2 - 2 * Math.PI + 0.1) / 2, 1e-9, 'yaw through zero, not through pi');
  const ph = m.phase > 0.5 ? m.phase - 1 : m.phase;
  near(ph, 0, 1e-9, 'phase through zero');
});

test('blend: a new bird shows as it is, a bird that jumped is not glided, a state change waits for the middle', () => {
  const a = { seq: 1, flags: 0, birds: [bird({ id: 1, x: 0 }), bird({ id: 2, x: 0, state: N.STATE.fly })] };
  const b = { seq: 2, flags: 0, birds: [bird({ id: 1, x: 10 }), bird({ id: 2, x: 0.1, state: N.STATE.land }), bird({ id: 3, x: 5 })] };
  const m = N.blend(a, b, 0.25);
  assert.strictEqual(m.birds.length, 3);
  assert.strictEqual(m.birds.find((x) => x.id === 1).x, 10);        // 10 m in a step: it left and came back
  assert.strictEqual(m.birds.find((x) => x.id === 3).x, 5);
  assert.strictEqual(m.birds.find((x) => x.id === 2).state, N.STATE.fly);
  assert.strictEqual(N.blend(a, b, 0.75).birds.find((x) => x.id === 2).state, N.STATE.land);
});

test('the packet is registered with the engine and goes through wire.encode / decode', () => {
  const s = M.wire.spec(N.TYPE);
  assert.ok(s && s.name === 'flock' && s.token === 'flock');
  const bytes = M.wire.encode(N.TYPE, { seq: 5, birds: [bird({ id: 4, x: 0.5 })] }, 1234);
  const p = M.wire.decode(bytes instanceof Uint8Array ? bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) : bytes);
  assert.ok(p && p.name === 'flock');
  assert.strictEqual(p.data.birds[0].id, 4);
});

test('Stream: shows the flock 100 ms in the past, between the two states around then', () => {
  const st = new N.Stream(100);
  const at = (x) => ({ seq: x, flags: 0, birds: [bird({ x })] });
  for (let k = 0; k < 5; k++) st.feed(at(k), { clock: 1000 + k * 50, now: 5000 + k * 50, first: k === 0 });
  assert.strictEqual(st.count, 5);
  // now = 5200 -> T = 5100 -> between the states of 5100 (x 2) and 5150 (x 3)... the state of clock 1100 arrived at 5100
  near(st.at(5225).birds[0].x, 2.5, 1e-9, 'half way between 2 and 3');
  assert.strictEqual(st.at(0).birds[0].x, 0);                         // before everything: the oldest
  assert.strictEqual(st.at(99999).birds[0].x, 4);                     // after everything: the newest
  assert.strictEqual(st.feed(at(9), { clock: 1000, now: 6000, first: false }), false);   // an old one is dropped
});

test('blend into `out` gives the same flock and reuses its objects (a page draws every frame and must not allocate)', () => {
  const a = { seq: 1, flags: 0, birds: [bird({ id: 1, x: 0, yaw: 6.2 }), bird({ id: 2, x: 1 })] }, b = { seq: 2, flags: 0, birds: [bird({ id: 2, x: 2 }), bird({ id: 1, x: 1, yaw: 0.1 }), bird({ id: 3, x: 7 })] };
  const fresh = N.blend(a, b, 0.4), out = { seq: 0, flags: 0, birds: [] };
  const r1 = N.blend(a, b, 0.4, out), o0 = r1.birds[0];
  assert.strictEqual(r1, out);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(r1)), JSON.parse(JSON.stringify(fresh)));
  const r2 = N.blend(a, b, 0.9, out);
  assert.strictEqual(r2.birds[0], o0, 'the same bird object is reused');
  assert.strictEqual(r2.birds.length, 3);
  assert.strictEqual(N.blend(a, { seq: 3, flags: 0, birds: [bird({ id: 2 })] }, 0.5, out).birds.length, 1, 'a shorter flock shortens the list');
});
