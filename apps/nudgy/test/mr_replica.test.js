const test = require('node:test');
const assert = require('node:assert');
const N = require('../mr/index.js');
const C = N.mr.capture, W = N.mr.wire, { Replica } = N.mr.replica, BALL = N.mr.things.BALL;

const FPS = 90, DT = 1 / FPS;
// (it starts 1.3 mm further back than in the other test files: from -0.11 the fingertip is exactly ON the loco's
// rear face in one frame, to the last bit, and whether that counts as touching then hangs on float32 rounding)
const pusher = (T) => (T < 0.1 || T > 0.7 ? [] : [{ id: 'R', points: [{ name: 'index', x: -0.1113 + 0.3 * (T - 0.1), y: 0, z: 0.04 }] }]);
const packet = (sim, clock) => W.unpackState(W.packState(Object.assign({ clock: Math.round(clock * 1000), count: 0 }, C.fast(sim, null))));
// Two headsets, 90 frames a second. `a` simulates and sends its state 45 times a second; each packet arrives at `b`
// when arrive(k) says (frames later). Both get the same hands. Returns how far b's picture was from a's truth, and
// how uneven b's steps were: against a's own step of LAG frames before (the simulation itself takes one or two
// control periods a frame, so a's own steps are not all the same; what b must not do is add to that).
const LAG = 2;
function follow(a, b, rep, frames, arrive, hands, t0 = 0) {
  const inbox = [], truth = [];
  let worst = 0, uneven = 0, last = null, steps = [];
  for (let f = 0; f < frames; f++) {
    const T = t0 + f * DT, src = hands ? hands(T) : [];
    a.advance(DT, src);
    if (f % 2 === 0) inbox.push({ due: f + arrive(f / 2), p: packet(a, T), clock: T });
    b.advance(DT, hands ? hands(T - LAG * DT) : []);      // (the other player's hands reach b as late as the state does)
    for (let i = 0; i < inbox.length;) if (inbox[i].due <= f) { rep.apply(inbox[i].p, inbox[i].clock, T, null); inbox.splice(i, 1); } else i++;
    const d = rep.drawn(DT);
    worst = Math.max(worst, Math.hypot(d.x - a.plant.x, d.y - a.plant.y));
    truth.push([a.plant.x, a.plant.y]);
    const t1 = truth[f - LAG], t0_ = truth[f - LAG - 1];
    if (last && t0_ && f > 12) steps.push({ got: Math.hypot(d.x - last.x, d.y - last.y), want: Math.hypot(t1[0] - t0_[0], t1[1] - t0_[1]), even: Math.abs(a.plant.v) * DT });
    last = d;
  }
  // (own: how uneven the sender's own steps are against the even one, for scale)
  let own = 0;
  for (const s of steps) if (s.even > 0.002) { uneven = Math.max(uneven, Math.abs(s.got - s.want) / s.even); own = Math.max(own, Math.abs(s.want - s.even) / s.even); }
  return { worst, uneven, own };
}
const pair = (opts) => { const a = new N.mr.Sim(opts), b = new N.mr.Sim(opts); return { a, b, rep: new Replica(b) }; };

test('following: the other headset\'s loco is drawn within 15 mm of the truth, in even steps', () => {
  for (const ctrl of ['teacher', 'int8']) {
    const { a, b, rep } = pair({ ctrl });
    const r = follow(a, b, rep, 2 * FPS, () => 2, pusher);                       // every packet 22 ms late
    assert.ok(Math.abs(a.plant.x) > 0.15, `${ctrl}: it drove (${a.plant.x} m)`);
    assert.ok(r.worst < 0.015, `${ctrl}: ${(r.worst * 1000).toFixed(1)} mm off at worst`);
    assert.ok(r.uneven < 0.4, `${ctrl}: steps within 40 % of even (${(r.uneven * 100).toFixed(0)} %)`);
    assert.ok(rep.count > 80 && rep.corr < 0.005, `the corrections are small: ${(rep.corr * 1000).toFixed(2)} mm`);
  }
});

test('packets that arrive in clumps: three at once every 66 ms, still within 25 mm and even', () => {
  const { a, b, rep } = pair({ ctrl: 'teacher' });
  const r = follow(a, b, rep, 2 * FPS, (k) => 2 + (2 - (k % 3)) * 2, pusher);
  assert.ok(r.worst < 0.025, `${(r.worst * 1000).toFixed(1)} mm`);
  assert.ok(r.uneven < 0.4, `${(r.uneven * 100).toFixed(0)} %`);
});

test('nothing arrives: the copy carries on by itself; an old packet after a newer one is left out', () => {
  const { a, b, rep } = pair({ ctrl: 'teacher' });
  follow(a, b, rep, FPS, () => 2, pusher);
  const x0 = b.plant.x, n = rep.count;
  for (let f = 0; f < 0.6 * FPS; f++) { a.advance(DT, []); b.advance(DT, []); rep.drawn(DT); }
  assert.ok(b.plant.x - x0 > 0.05, 'it kept driving');
  assert.ok(Math.abs(b.plant.x - a.plant.x) < 0.02, 'and stayed near the truth');
  assert.ok(rep.age(1 + 0.6) > 0.55);
  assert.strictEqual(rep.apply(packet(a, 0.5), 0.5, 2, null), false, 'older than the last one');
  assert.strictEqual(rep.count, n); assert.strictEqual(rep.dropped, 1);
  assert.strictEqual(rep.apply({ nums: [1], balls: [] }, 99, 2, null), false, 'rubbish');
});

test('the loco is put somewhere else: drawn there at once, no gliding across the room', () => {
  const { a, b, rep } = pair({ ctrl: 'teacher' });
  follow(a, b, rep, 30, () => 2, null);
  a.placeLoco(1.5, 0.8, 1);
  rep.apply(packet(a, 5), 5, 5, null);
  const d = rep.drawn(DT);
  assert.ok(Math.hypot(d.x - 1.5, d.y - 0.8) < 1e-6 && Math.abs(d.th - 1) < 1e-6);
});

test('the balls follow too', () => {
  const { a, b, rep } = pair({ ctrl: 'teacher' });
  a.placeLoco(0, 3, 0); b.placeLoco(0, 3, 0);
  a.things.add(0, 0, 0.6, [0.5, 0, 0]);
  const inbox = [];
  let worst = 0;
  const truth = [];
  for (let f = 0; f < FPS; f++) {
    a.advance(DT, []); if (f % 2 === 0) inbox.push([f + 2, packet(a, f * DT), f * DT]);
    truth.push([a.things.balls[0].x, a.things.balls[0].y, a.things.balls[0].z]);
    b.advance(DT, []);
    while (inbox.length && inbox[0][0] <= f) { const q = inbox.shift(); rep.apply(q[1], q[2], f * DT, null); }
    const d = rep.drawn(DT), t = truth[f - 2];      // (where the sender had it when the packet left: a falling ball is fast)
    if (f > 6) worst = Math.max(worst, Math.hypot(d.balls[0][0] - t[0], d.balls[0][1] - t[1], d.balls[0][2] - t[2]));
  }
  assert.strictEqual(b.things.balls.length, 1);
  assert.ok(worst < 0.01, `${(worst * 1000).toFixed(1)} mm`);
});

test('who should simulate: a hand that reaches for the loco or a ball, and one that is on it', () => {
  const sim = new N.mr.Sim(), rep = new Replica(sim), P = sim.P;
  sim.placeLoco(1, 1, Math.PI / 2);                    // heading along +y: its sides are at x = 1 +- W/2
  const tip = (x, y, z, extra) => [Object.assign({ id: 'right', points: [{ name: 'index', x, y, z }] }, extra)];
  assert.strictEqual(rep.reaching(tip(1 + P.W / 2 + 0.05, 1, 0.03)), true, '5 cm from its side');
  assert.strictEqual(rep.reaching(tip(1 + P.W / 2 + 0.08, 1, 0.03)), false, '8 cm');
  assert.strictEqual(rep.reaching(tip(1, 1, P.H + 0.05)), true, '5 cm above its roof');
  assert.strictEqual(rep.reaching(tip(1, 1 + P.L / 2 + 0.05, 0.03)), true, '5 cm in front of it');
  assert.ok(P.L - P.W > 0.01, 'it is longer than it is wide');
  assert.strictEqual(rep.reaching(tip(1 + P.L / 2 + 0.059, 1, 0.03)), false, 'its length does not count sideways');
  sim.placeLoco(1, 1, 0); assert.strictEqual(rep.reaching(tip(1 + P.L / 2 + 0.059, 1, 0.03)), true, 'turned to face that way, it does');
  sim.placeLoco(1, 1, Math.PI / 2);
  assert.strictEqual(rep.reaching(tip(3, 3, 1.2)), false, 'at a panel across the room');
  assert.strictEqual(rep.reaching([{ id: 'left', points: [], joints: [[3, 3, 1], [1, 1, P.H + 0.04, 0]] }]), true, 'any joint of a whole hand');
  assert.strictEqual(rep.reaching(tip(1, 1 + P.L / 2 + 0.05, 0.03, { foot: true })), true, 'a shoe counts');
  assert.strictEqual(rep.reaching(tip(NaN, 1, 0)), false); assert.strictEqual(rep.reaching([]), false); assert.strictEqual(rep.reaching(null), false);
  const b = sim.things.add(-1, -1);
  assert.strictEqual(rep.reaching(tip(-1 + b.r + 0.05, -1, b.r)), true, '5 cm from a ball');
  assert.strictEqual(rep.reaching(tip(-1 + b.r + 0.09, -1, b.r)), false);
  // on it: closer than 2 cm
  assert.strictEqual(rep.busy(tip(1 + P.W / 2 + 0.05, 1, 0.03)), false); assert.strictEqual(rep.busy(tip(1 + P.W / 2 + 0.01, 1, 0.03)), true);
  // the network viewer
  const nodes = [[0, 1.2, -1], [0.3, 1.2, -1]];
  assert.strictEqual(rep.reachingHolo(nodes, [{ at: [0.05, 1.2, -1] }]), true, '5 cm from a node');
  assert.strictEqual(rep.reachingHolo(nodes, [{ at: [0.15, 1.29, -1] }]), false, '9 cm and more');
  assert.strictEqual(rep.reachingHolo(nodes, [{ pts: [[9, 9, 9], [0.3, 1.25, -1]] }]), true);
});

test('handing over: the follower carries on from the last packet, and nothing steps at the change', () => {
  const a = new N.mr.Sim(), b = new N.mr.Sim(), ra = new Replica(a), rb = new Replica(b);
  follow(a, b, rb, FPS, () => 2, pusher);
  assert.ok(Math.abs(a.plant.v) > 0.05, 'it is driving on the network');
  // the last packet, then the roles change: b simulates, a follows b
  const last = packet(a, 1);
  assert.ok(rb.apply(last, 1, 1, null));
  assert.deepStrictEqual(C.snapshot(b).h, C.decode(last).h.map(Math.round), 'the network\'s hidden state is the sender\'s');
  let prev = { a: ra.drawn(0), b: rb.drawn(0) }, step = 0;
  const inbox = [];
  for (let f = 0; f < FPS; f++) {
    b.advance(DT, []); if (f % 2 === 0) inbox.push([f + 2, packet(b, 2 + f * DT), 2 + f * DT]);
    a.advance(DT, []);
    while (inbox.length && inbox[0][0] <= f) { const q = inbox.shift(); ra.apply(q[1], q[2], 2 + f * DT, null); }
    const now = { a: ra.drawn(DT), b: rb.drawn(DT) };
    step = Math.max(step, Math.hypot(now.a.x - prev.a.x, now.a.y - prev.a.y), Math.hypot(now.b.x - prev.b.x, now.b.y - prev.b.y));
    prev = now;
  }
  assert.ok(step < 0.005 + 0.4 * DT, `no frame's step over 5 mm more than driving gives: ${(step * 1000).toFixed(1)} mm`);
  assert.ok(Math.hypot(a.plant.x - b.plant.x, a.plant.y - b.plant.y) < 0.015, 'and they are together');
});

test("another player's hand, which arrives in packets, pushes a ball at the hand's speed and not three times as fast", () => {
  // the hand moves at 0.5 m/s towards the ball; we draw 90 frames a second and get a new position every third frame
  const push = (stamped) => {
    const sim = new N.mr.Sim(); sim.placeLoco(0, 3, 0);
    const b = sim.things.add(0.3, 0);
    let vmax = 0;
    for (let f = 0; f < 180; f++) {
      const sentAt = Math.floor(f / 3) * 3 / 90, x = Math.min(0.5, -0.2 + 0.5 * sentAt);         // where it was when its last packet was sent
      const src = { id: '1-left', points: [{ name: 'index', x, y: 0, z: 0.12 }] };
      if (stamped) src.time = 40 + sentAt;
      sim.advance(1 / 90, [src]); vmax = Math.max(vmax, b.vx);
    }
    return { vmax, x: b.x };
  };
  const good = push(true), bad = push(false);
  assert.ok(good.vmax > 0.4 && good.vmax < 0.75, `with the sender's clock: the ball goes at ${good.vmax} m/s for a hand at 0.5`);
  assert.ok(bad.vmax > 1.2, `without it: ${bad.vmax} m/s`);
  assert.ok(good.x > 0.5 + BALL.r - 0.02, 'and it was pushed all the way');
});

test('a new sender, with a clock of its own: the first packets of it are taken, whatever its clock reads', () => {
  const { a, b, rep } = pair({ ctrl: 'teacher' });
  follow(a, b, rep, 30, () => 2, null);
  const late = packet(a, 1);
  assert.ok(rep.apply(late, 5000.0, 1, null), 'the old sender, clock 5000 s');
  assert.strictEqual(rep.apply(packet(a, 1.1), 4998.0, 1.1, null), false, 'a clock 2 s back is a packet that came late');
  assert.ok(rep.apply(packet(a, 1.15), 40.0, 1.15, null), 'far back it is taken as a sender that started again (a page loaded later)');
  rep.apply(packet(a, 1.16), 4999.0, 1.16, null); rep.apply(packet(a, 1.17), 5000.5, 1.17, null);
  rep.newSender();
  assert.ok(rep.apply(packet(a, 1.2), 5000.0, 1.2, null), 'told that it is a new sender: its first packet is taken even a moment back on the old clock');
  assert.strictEqual(rep.apply(packet(a, 1.3), 4999.0, 1.3, null), false, 'and from then on it is ordered by that clock');
  const c = rep.count; rep.newSender(); assert.strictEqual(rep.count, c, 'the picture is not reset: its corrections keep fading');
});
