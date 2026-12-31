// The giant's own hand while it makes a boulder (giant-hand.js, giant-hand-<map>.js, models/giant_hand_<map>.glb), on every map that has one, every table size and course height: it goes through
// nothing, never hangs over a road, holds what it makes, throws it exactly where the host's boulder then lies, and goes back to where it slept. No THREE, no DOM.
const test = require('node:test'), assert = require('node:assert'), path = require('node:path'), fs = require('node:fs');
const K = require('./course.js'), SC = require('./screw.js'), P = require('./post.js'), Ln = require('./land.js'), G = require('./giant-hand.js'), glb = require('./models/glb.js'), Q = require('../../engine/client/index.js').physics.quat;
const C = K.C, WALL = C.LANE_W / 2 + C.RAIL_T, BALL = 0.015, COL = require('./models/kit.js').KIT.column.r, mm = (v) => (v * 1000).toFixed(1), file = (m) => path.join(__dirname, 'models', `giant_hand_${m}.glb`);
const SIZES = [[1.4, 0.7], [1.8, 0.7], [1.4, 1.0], [2.0, 1.0], [2.4, 0.8], [2.4, 1.0], [1.5, 1.5]], LENGTHS = [20, 40, 60];
const COURSES = (map) => { const s = K.minTable(map); return [[s.l, s.w], ...SIZES].flatMap(([l, w]) => [1, 0.5, 1.5].map((h) => ({ label: `${map}, ${l} x ${w}, height ${h}`, c: K.fitCourse({ cx: 0, cy: 0, ang: 0, z: 0, hx: l / 2, hy: w / 2 }, map, h) })).filter((q) => q.c)); };
// (PART=1/4: only every fourth course, from the first: a map with many stones can be looked at in parts, side by side)
const [PART, PARTS] = (process.env.PART || '1/1').split('/').map(Number);
const MAPS = K.MAPS.map((m) => m.id).filter((m) => (!process.env.MAP || process.env.MAP === m) && G.handMoves(m) && fs.existsSync(file(m)));
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), at = (M, p) => Q.rotate(M.q, p).map((v, i) => v + M.p[i]);
// (a slanted piece of the plaza's corners: the box round it as it lies comes out past the plaza's edge, the piece itself does not. The tables here lie straight)
const upright = ({ kind, bank }) => { const [lo, hi] = [Math.min, Math.max].map((m) => [0, 1, 2].map((d) => m(...bank.map((p) => p[d])))); lo[2] -= C.FLOOR_T / 2; return { kind, p: lo.map((v, d) => (v + hi[d]) / 2), q: [0, 0, 0, 1], size: lo.map((v, d) => hi[d] - v) }; };
const matrix = (q) => [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map((a) => Q.rotate(q, a)), boxOf = (f) => { if (f.bank) f = upright(f); const [a, b, c] = matrix(f.q); return { kind: f.kind, p: f.p, a, b, c, h: f.size.map((v) => v / 2) }; };
const far = ({ p, a, b, c, h }, v) => { const x = v[0] - p[0], y = v[1] - p[1], z = v[2] - p[2], u = Math.abs(x * a[0] + y * a[1] + z * a[2]) - h[0], w = Math.abs(x * b[0] + y * b[1] + z * b[2]) - h[1], t = Math.abs(x * c[0] + y * c[1] + z * c[2]) - h[2], m = Math.max(u, w, t); return m < 0 ? m : Math.hypot(Math.max(u, 0), Math.max(w, 0), Math.max(t, 0)); };
// how far a point is from the round stone between a and b
const round = (v, a, b, ra, rb) => { const d = b.map((x, i) => x - a[i]), l = d[0] * d[0] + d[1] * d[1] + d[2] * d[2], t = l < 1e-12 ? 0 : Math.max(0, Math.min(1, ((v[0] - a[0]) * d[0] + (v[1] - a[1]) * d[1] + (v[2] - a[2]) * d[2]) / l)); return Math.hypot(v[0] - a[0] - d[0] * t, v[1] - a[1] - d[1] * t, v[2] - a[2] - d[2] * t) - ra - (rb - ra) * t; };
// every moment: evenly through the making, and closely where it goes from one thing to the next
const moments = (h, secs) => { const out = []; for (let i = 0; i <= 60; i++) out.push((i / 60) * (secs + h.moves.back)); for (let t = 0; t < 8; t += 0.12) out.push(secs - 5.5 + t); return out.filter((t) => t > 0 && t < secs + h.moves.back); };
// the arm at a moment, as round pieces in the common frame
const arm = (h, d, m) => { const o = G.poseHand(h, m); return { o, caps: d.shapes.filter((s) => o.bones[s[0]]).map(([bone, a, b, ra, rb]) => ({ bone, a: K.toCommon(h.course, G.fromHand(h, at(o.bones[bone], a))), b: K.toCommon(h.course, G.fromHand(h, at(o.bones[bone], b))), ra: (ra * h.s) / 10, rb: (rb * h.s) / 10 })) }; };

test('at least the S has its giant\'s hand', { skip: !!process.env.MAP && process.env.MAP !== 's' }, () => assert.ok(MAPS.includes('s'), `only ${MAPS.join(', ') || 'none'}`));
// (seen in the browser: the page fell behind the host, and the real boulder stood on the pad while the thrown one was still 6 cm away)
test('a page that draws slowly has the boulder on the pad before the host\'s is there', () => {
  for (const secs of LENGTHS) for (const frame of [1 / 72, 1 / 30, 1 / 15, 0.2]) for (let start = 0; start < 0.2; start += 0.013) {
    let made = 0, last = 0, real = start; for (; real < secs; real += frame) { last = made; made = G.smoothMade(made, Math.round((real / secs) * 255) / 255, frame, secs); assert.ok(made >= last, 'it goes back'); assert.ok(Math.abs(made * secs - real) < 0.13 || made === 1, `${(made * secs - real).toFixed(3)} s off at ${real.toFixed(2)} of ${secs} s, ${frame.toFixed(3)} s a frame`); }
    assert.ok(made * secs >= G.landAt(secs), `still in the air at ${(made * secs).toFixed(2)} of ${secs} s, ${frame.toFixed(3)} s a frame`);
  }
});
// (Marek, headset run 5: while it made the boulder, blew and threw, the arm lay half round about its own length, and bent backwards. Every number here is 0 as it sleeps, and in degrees: how far the skin of the upper arm
// is turned away from the way the elbow bends; the forearm turned palm up (+) or palm away (-); the wrist bent to the palm (+) or back (-), and to the thumb (+) or away from it (-). The last move, back to sleep, looked right to Marek: its upper arm keeps the turn it had)
test('s: the arm bends like a real right arm at every moment: the elbow the way its skin says, forearm and wrist no further than they can', { skip: !!process.env.MAP && process.env.MAP !== 's' }, (t) => {
  const d = glb(file('s')).extras('arm'), a = G.makeArm(d), sub = (p, q) => p.map((v, i) => v - q[i]), dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2], unit = (p) => p.map((v) => v / Math.hypot(...p)), cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], off = (v, x) => unit(sub(v, x.map((q) => q * dot(v, x)))), about = (p, q, x) => Math.atan2(dot(cross(off(p, x), off(q, x)), x), dot(off(p, x), off(q, x))), deg = 180 / Math.PI;
  const u0 = unit(sub(d.E, d.S)), w0 = unit(sub(d.W, d.E)), hinge = unit(cross(u0, w0)), most = {}, see = (n, v, when) => { const m = most[n] = most[n] || { lo: 999, hi: -999 }; if (v < m.lo) Object.assign(m, { lo: v, at_lo: when }); if (v > m.hi) Object.assign(m, { hi: v, at_hi: when }); };
  for (const { c, label } of COURSES('s')) { const L = Ln.landscape(c.table, 's', c.height), h = G.planHand(a, G.handMoves('s'), L, c, 0); for (let i = 1; i < 426; i += 2) {
    const s = i / 10, m = G.handAt(h, s, 40), { bones: B, E, W } = G.poseHand(h, m), S = d.S.map((v, j) => v + m.P.up[j]), u = unit(sub(E, S)), w = unit(sub(W, E)), x = cross(u, w), when = `${s} s, ${label}`; if (Math.hypot(...x) < 0.35) continue;      // (an arm that is nearly straight bends no way)
    const f = Q.rotate(B.hand.q, d.f), p = Q.rotate(B.hand.q, d.p), T_ = Q.rotate(B.hand.q, d.t), k = about(off(x, w), off(p, w), w) - about(hinge, d.p, w0);
    if (s <= 40.3) see('elbow', about(Q.rotate(B.upper.q, hinge), x, u) * deg, when); see('forearm', (((k * deg + 540) % 360) + 360) % 360 - 180, when); see('wrist', -Math.asin(dot(w, p)) * deg, when); see('sideways', -Math.asin(dot(w, unit(T_))) * deg, when); assert.ok(dot(w, f) > 0.2, `the hand is folded back at ${when}`);
  } }
  t.diagnostic(Object.entries(most).map(([n, m]) => `${n} ${m.lo.toFixed(0)} (${m.at_lo}) to ${m.hi.toFixed(0)} (${m.at_hi})`).join('; '));
  for (const [n, lo, hi] of [['elbow', -35, 35], ['forearm', -100, 95], ['wrist', -65, 75], ['sideways', -40, 25]]) assert.ok(most[n].lo >= lo && most[n].hi <= hi, `${n}: ${JSON.stringify(most[n])}`);
});
// (the crossing's hand once looked for the roads in the wrong frame: it was only right on a table that stands straight in the room's middle)
for (const id of MAPS) test(`${id}: the hand moves the same over its table wherever that stands in the room`, () => {
  const d = glb(file(id)).extras('arm'), a = G.makeArm(d), moves = G.handMoves(id), bone = d.shapes[d.shapes.length - 1][0];
  const path_ = (t) => { const c = K.fitCourse({ hx: 0.7, hy: 0.35, ...t }, id, 1), L = Ln.landscape(c.table, id, 1); return [0, 1].flatMap((k) => { const h = G.planHand(a, moves, L, c, k); return [null, 2, 5, 7, 20, 38, 40.5].map((s) => G.fromHand(h, at(G.poseHand(h, G.handAt(h, s, 40)).bones[bone], [0, 0, 0]))); }); };
  const here = path_({ cx: 0, cy: 0, ang: 0, z: 0 }); path_({ cx: 0.3, cy: -0.2, ang: 0.4, z: 0.74 }).forEach((p, i) => assert.ok(dist(p, here[i]) < 1e-6, `${mm(dist(p, here[i]))} mm off, moment ${i}`));
});
// a hand that comes out of the rock (the switchbacks, the double spiral): its own place, its own end for the boulder, set down or rolled there instead of thrown. Tried with the S's arm
// (Marek, headset run 5: when the hand lifts the boulder to the giant's face, a breath you can see blows the dust off)
test('s: a breath you can see goes from the giant\'s mouth to the boulder, round it and on, and takes the dust with it', { skip: !!process.env.MAP && process.env.MAP !== 's' }, () => {
  const d = glb(file('s')).extras('arm'), a = G.makeArm(d);
  for (const { c, label } of COURSES('s')) for (const k of [0, 1]) for (const secs of LENGTHS) {
    const h = G.planHand(a, G.handMoves('s'), Ln.landscape(c.table, 's', c.height), c, k), mouth = K.toCommon(c, G.fromHand(h, h.moves.mouth)), t0 = G.landAt(secs) + h.moves.blow, see = (t) => { const m = G.handAt(h, t, secs); const o = G.poseHand(h, m); return { ball: o.ball, puffs: G.breath(h, m, o) }; };
    for (const t of [null, 0.1 * secs, t0 - 0.05, G.landAt(secs) - h.flight, secs + 1]) assert.strictEqual(see(t).puffs.length, 0, `${label}: a breath at ${t}`);
    const { ball, puffs } = see(t0 + 0.6), way = ball.p.map((v, i) => v - mouth[i]), l = Math.hypot(...way), on = (p) => p.slice(0, 3).reduce((s, v, i) => s + ((v - mouth[i]) * way[i]) / l, 0), air = puffs.filter((p) => !p[5]), dust = puffs.filter((p) => p[5]);
    assert.ok(l > 0.04 && l < 0.12, `${label}: the boulder is ${mm(l)} mm from its mouth`); assert.ok(way[2] / l > 0.5, 'the mouth of a giant on its back blows up');
    for (let i = 0; i < 6; i++) assert.ok(air.some((p) => Math.abs(on(p) - (l * i) / 3) < p[3] && p[4] > 0.1), `${label}: no breath ${i}/3 of the way to the boulder`);
    assert.ok(dust.length > 8 && dust.every((p) => on(p) > l - 0.02), `${label}: dust between the mouth and the boulder`); assert.ok(dust.some((p) => on(p) > l + 0.05), `${label}: the dust does not get away`);
    for (let t = t0; t < t0 + 2; t += 0.1) { const q = see(t); for (const p of q.puffs) { assert.ok(p.slice(0, 5).every(Number.isFinite) && p[3] > 0.003 && p[3] < 0.05 && p[4] >= 0 && p[4] <= 1); if (q.ball) assert.ok(dist(p, q.ball.p) > BALL * 0.9, `${label}: a puff inside the boulder`); } assert.ok(q.puffs.length <= G.BREATH.PUFFS); }
    assert.deepStrictEqual(see(t0 + 0.6).puffs, puffs, 'the same moment looks the same on every page');
  }
});
test('a hand may stand anywhere, and set the boulder down or let it roll to a place of its own', { skip: !!process.env.MAP && process.env.MAP !== 's' }, () => {
  const d = glb(file('s')).extras('arm'), c = K.fitCourse({ cx: 0.2, cy: 0.1, ang: 0.4, z: 0.7, hx: 0.7, hy: 0.35 }, 's', 1), L = Ln.landscape(c.table, 's', 1), end = (c_, k) => K.toCommon(c_, [k ? 0.2 : -0.2, 0.05, 0.08]);
  for (const fly of [undefined, (f, from, h) => from.map((v, i) => v + (h.pad[i] - v) * f * f)]) for (const k of [0, 1]) {
    const moves = { ...G.handMoves('s'), part: undefined, place: (land, course, side) => { assert.ok(land === L && course === c); return { x: side ? 0.3 : -0.3, y: 0, z: 0.01, yaw: side * Math.PI, s: 1 }; }, target: end, flight: 0.25, settle: 1.2, turns: 0, high: () => 0, fly }, h = G.planHand(G.makeArm(d), moves, L, c, k);
    assert.ok(dist([h.x, h.y, h.z], [k ? 0.3 : -0.3, 0, 0.01]) < 1e-9 && h.flight === 0.25 && h.x_.flight === 0.25 && dist(h.padAt, end(c, k)) < 1e-9);
    let was = null; for (let t = 30; t < 40; t += 0.01) { const b = G.poseHand(h, G.handAt(h, t, 40)).ball; if (was) { const far = 2 * Math.acos(Math.min(1, Math.abs(Q.mul(b.q, Q.conj(was.q))[3]))); assert.ok(t < 34.5 || far < 0.12, `turned ${far.toFixed(2)} at once at ${t.toFixed(2)} s`); } was = b; if (t > G.landAt(40) - 0.25) assert.ok(Math.abs(b.q[3]) > 1 - 1e-6, `it lies askew when it is let go, at ${t.toFixed(2)} s`); if (t > G.landAt(40)) assert.ok(dist(b.p, end(c, k)) < 1e-9); }
    const e = K.fitCourse({ ...c.table, cx: 0.5 }, 's', 1); G.aimHand(h, e); assert.ok(h.course === e && dist(h.padAt, end(e, k)) < 1e-9);      // (the table is carried on)
  }
});
test('columns a hand comes through are left out of the land\'s mesh, not out of what is solid', { skip: !!process.env.MAP && process.env.MAP !== 's' }, () => {
  const c = K.fitCourse({ cx: 0, cy: 0, ang: 0, z: 0, hx: 0.7, hy: 0.35 }, 's', 1), moves = G.handMoves('s'), build = () => Ln.landscape(c.table, 's', 1), all = build(), one = all.columns.filter((q) => !q.foot && !q.step).sort((a, b) => b.h - a.h)[0], seen = (L, z) => { let n = 0; for (let i = 0; i < L.stone.p.length; i += 3) if (Math.hypot(L.stone.p[i] - one.x, L.stone.p[i + 1] - one.y) < 0.03 && Math.abs(L.stone.p[i + 2] - z) < 1e-6) n++; return n; };
  moves.takes = (q, course) => course.map === 's' && Math.hypot(q.x - one.x, q.y - one.y) < 1e-6;
  try {
    const L = build(), q = L.columns.filter((x) => x.taken); assert.strictEqual(q.length, 1); assert.strictEqual(L.columns.length, all.columns.length); assert.ok(q[0].r > 0.005 && q[0].v >= 0 && q[0].yaw !== undefined && q[0].h === one.h);
    assert.strictEqual(Ln.solids(L, c).length, Ln.solids(all, c).length); assert.ok(seen(L, one.h) < seen(all, one.h), 'it is still drawn');
  } finally { delete moves.takes; }
});
for (const map of MAPS) {
  const M = glb(file(map)), d = M.extras('arm'), a = G.makeArm(d), moves = G.handMoves(map), courses = COURSES(map).filter((_, i) => i % PARTS === PART - 1).map((q) => ({ ...q, L: Ln.landscape(q.c.table, map, q.c.height) })), all = (f) => { for (const q of courses) for (const k of [0, 1]) f(G.planHand(a, moves, q.L, q.c, k), `${q.label}, side ${k}`, q); };

  test(`${map}: the hand is at rest before and after, and nothing jumps in between`, () => all((h, label) => {
    for (const t of [null, 0, 40 + moves.back]) { const o = G.poseHand(h, G.handAt(h, t, 40)); assert.strictEqual(o.ball, null); for (const [n, b] of Object.entries(o.bones)) if (!(d.extra || []).includes(n)) assert.ok(Math.hypot(...b.p) < 1e-6 && Math.abs(b.q[3]) > 1 - 1e-9, `${label}: ${n} is not as it sleeps`); }
    if (h.k || h.course.height !== 1) return; const tip = d.fingers[0].at(-1), end = d.bones.find((b) => b[0] === tip)[3]; let was = null, ball = null;
    for (let t = 0.02; t < 40 + moves.back; t += 0.02) {
      const o = G.poseHand(h, G.handAt(h, t, 40)), p = at(o.bones[tip], end), q = o.ball && o.ball.p; if (was) assert.ok(dist(p, was) < 0.9, `${label}: the fingertip jumps ${dist(p, was).toFixed(2)} at ${t.toFixed(2)} s`);
      if (q && ball) assert.ok(dist(q, ball) < 0.05, `${label}: the boulder jumps ${mm(dist(q, ball))} mm at ${t.toFixed(2)} s`); was = p; ball = q;
    }
  }));
  test(`${map}: the boulder lands exactly where the host has it, turned the same way, both bands drawn`, () => all((h, label) => { for (const secs of LENGTHS) {
    const m = G.handAt(h, 0.997 * secs, secs), b = G.poseHand(h, m).ball, pad = moves.target ? moves.target(h.course, h.k, BALL) : K.padAt(h.course, h.k, BALL); assert.ok(dist(b.p, pad) < 1e-6 && Math.abs(b.q[3]) > 1 - 1e-6, `${label}: ${mm(dist(b.p, pad))} mm off`); assert.ok(m.land && m.size === 1 && m.rough === 0);
    require('./marble.js').marble(3).lines.forEach((l, band) => { for (const { u } of l) assert.ok(m.lit(band, u), 'a band that is not whole'); });
  } }));
  test(`${map}: it reaches every place of its way, and the fingers are on what they make`, (t) => {
    const w = { off: 0, into: 0 };
    all((h, label) => {
      for (const q of h.keys) assert.ok(!(q.short > 0.02), `${label}: ${(q.short * 10).toFixed(1)} cm too far for it at ${JSON.stringify([q.at, q.end, q.after])}`);
      if (h.k) return;
      for (let u = 0.2; u < 0.99; u += 0.011) { const m = G.handAt(h, u * (G.landAt(40) - moves.tail), 40), { o, caps } = arm(h, d, m), r = BALL * m.size, near = caps.map((c) => ({ bone: c.bone, d: round(o.ball.p, c.a, c.b, c.ra, c.rb) - r })); const on = (n) => Math.min(...near.filter((q) => n.includes(q.bone)).map((q) => q.d)); w.off = Math.max(w.off, on(d.thumb)); for (const q of near) if (q.d < -w.into) { w.into = -q.d; w.what = `${q.bone} at ${u.toFixed(3)}, ${label}`; } }
    });
    t.diagnostic(`thumb at most ${mm(w.off)} mm off, ${mm(w.into)} mm in (${w.what})`); assert.ok(w.off < 0.008, `the thumb lets go: ${mm(w.off)} mm`); assert.ok(w.into < 0.002, `${mm(w.into)} mm into the boulder: ${w.what}`);
  });
  // (moves.under: a hand out of the rock sets the boulder down on its own start, where no other can be then: that piece of road does not count as one)
  // (the crossing's arm sleeps in its own giant's broken arm and under its own low road, and may go through those two as it comes out and goes home: Marek, 2026-12-25. The boxes here are too coarse to tell them
  // from what is beside them, so its own test holds the arm against the roads, the columns and that broken arm as they are drawn; here stays all the rest, and its boulder against everything)
  const DRAWN = map === 'crossing' ? ['arm_up', 'arm_down'] : null;
  test(`${map}: it goes through nothing and hangs over no road, the boulder in its hand and in the air neither`, (t) => {
    const worst = { d: 9 }, road = { d: 9 }, less = (o, v, what) => { if (v < o.d) { o.d = v; o.what = what(); } };
    all((h, label, { c, L }) => {
      // (the columns it moves out of its way are its map's own test to look at)
      const mine = (p) => d.pines.some((q) => dist(G.fromHand(h, q.slice(0, 3).map((v, i) => v * 10 + d.origin[i])), [p.x, p.y, p.z]) < 0.004), land = { ...L, columns: L.columns.filter((q) => !q.taken), giants: L.giants.filter((g) => !(g.side === h.k && ['giant', moves.part].includes(g.part))), place: L.place.filter((p) => !(p.part === 'pine' && mine(p))) };
      const shafts = [0, 1].map((k) => SC.screwOf(c, k)).filter(Boolean);      // (the host has a square box round a stone screw; a hand that works beside it is held against the round one: giant-hand-spiral.test.js; and there each column counts by itself, not in the host's rows, which are wider)
      const col = (q) => ({ kind: 'column', size: [2 * COL, Math.sqrt(3) * COL, q.h - (q.foot || 0)], p: K.toCommon(c, [q.x, q.y, (q.h + (q.foot || 0)) / 2]), q: Q.fromAxisAngle([0, 0, 1], c.table.ang) });
      const F = c.fixtures.concat(Ln.solids(shafts.length ? { ...land, columns: [] } : land, c), shafts.length ? L.columns.map(col) : [], P.postSolids(c).map((b) => ({ ...b, kind: 'post' }))).filter((f) => f.kind !== 'stop' && !shafts.some((w) => f.kind === 'scenery' && Math.hypot(f.p[0] - w.x, f.p[1] - w.y) < 1e-6)).map(boxOf), hands = P.spots(c).map((s) => ({ s, at: P.pose(s, 0) })), lanes = c.lanes.flatMap((l) => [l.main, l.side].filter(Boolean)).map((R) => R.map((p) => K.toCommon(c, p)));
      const rest = arm(h, d, G.handAt(h, null, 40)).caps, S = K.toCommon(c, G.fromHand(h, d.S)), reach = (d.shapes.reduce((q, s) => Math.max(q, dist(s[3] ? s[1] : d.S, d.S)), 0) * 1.6 * h.s) / 10;      // (what the arm cannot come near only matters to the boulder it throws)
      const near = lanes.flatMap((R) => R.slice(1).map((b, i) => [R[i], b])).filter(([p, q]) => !(moves.under !== undefined && dist(p, h.padAt) < 0.1 && Math.abs(p[2] - h.padAt[2]) < 0.025) && round([S[0], S[1], 0], [p[0], p[1], 0], [q[0], q[1], 0], 0, 0) < reach + WALL);
      const other = DRAWN ? Ln.solids({ ...land, columns: [], giants: land.giants.filter((g) => !(g.side === h.k && DRAWN.includes(g.part))) }, c).concat(c.fixtures.filter((f) => !['floor', 'rail', 'pier', 'stop'].includes(f.kind)), P.postSolids(c).map((b) => ({ ...b, kind: 'post' }))).map(boxOf) : F;
      const close = other.filter((b) => dist(b.p, S) - Math.hypot(...b.h) < reach);
      for (const secs of [LENGTHS[0], LENGTHS[2]]) for (const t of moments(h, secs)) {
        const m = G.handAt(h, t, secs), { o, caps } = arm(h, d, m), say = (w) => () => `${w} at ${t.toFixed(2)} of ${secs} s, ${label}`, pts = caps.flatMap((q, i) => (dist(q.a, rest[i].a) + dist(q.b, rest[i].b) < 0.004 ? [] : ((mid, most, by = close.filter((b) => dist(b.p, mid) < Math.hypot(...b.h) + most)) => [0, 0.25, 0.5, 0.75, 1].map((f) => ({ n: q.bone, by, p: q.a.map((v, j) => v + (q.b[j] - v) * f), was: rest[i].a.map((v, j) => v + (rest[i].b[j] - v) * f), r: q.ra + (q.rb - q.ra) * f })))(q.a.map((v, j) => (v + q.b[j]) / 2), dist(q.a, q.b) / 2 + Math.max(q.ra, q.rb) + Math.max(0.001, worst.d))));
        const held = o.ball && !m.free; if (o.ball && !m.land) pts.push({ n: 'boulder', p: o.ball.p, r: BALL * m.size });
        for (const q of pts) {
          for (const b of q.by || F) { if (q.n === 'boulder' && dist(q.p, h.padAt) < 0.05) continue; const x = b.p[0] - q.p[0], y = b.p[1] - q.p[1], z = b.p[2] - q.p[2], most = Math.hypot(...b.h) + q.r + Math.max(0.001, worst.d); if (x * x + y * y + z * z > most * most) continue; const e = far(b, q.p) - q.r; if (e >= worst.d) continue;
            // (what touches a thing in its sleep, as the hand that carries the plaza, may leave it and come home to it, but goes no deeper)
            if (q.was) { const e0 = far(b, q.was) - q.r; if (e0 < 0.001 && e > e0 - 0.001) continue; } less(worst, e, say(`${q.n} and ${b.kind}`)); }
          for (const { s } of hands) if (q.n !== 'boulder' || dist(q.p, h.padAt) > 0.05) less(worst, Math.min(round(q.p, [...s.hinge, s.top], [...s.hinge, s.wrist], 0.012 * s.size, 0.012 * s.size), round(q.p, [...s.hinge, s.wrist], s.tip, 0.02 * s.size, 0.006)) - q.r, say(`${q.n} and a flick hand`));
          if (q.n === 'boulder' ? !held : DRAWN) continue;
          for (const [a, b] of near) { const x = b[0] - a[0], y = b[1] - a[1], f = Math.max(0, Math.min(1, ((q.p[0] - a[0]) * x + (q.p[1] - a[1]) * y) / (x * x + y * y || 1))), i = q.p[0] - a[0] - x * f, j = q.p[1] - a[1] - y * f, most = q.r + C.LANE_W / 2 + Math.max(0.001, road.d); if (i * i + j * j < most * most && q.p[2] + q.r > a[2] + (b[2] - a[2]) * f - C.FLOOR_T) less(road, Math.hypot(i, j) - q.r - C.LANE_W / 2, say(`${q.n} and a road`)); }
        }
      }
    });
    t.diagnostic(`least room: ${mm(worst.d)} mm (${worst.what}); beside a road: ${mm(road.d)} mm (${road.what})`); assert.ok(worst.d > 0.001, `${mm(worst.d)} mm: ${worst.what}`); assert.ok(road.d > 0.001, `over a road by ${mm(-road.d)} mm: ${road.what}`);
  });
  if (d.cut.length) test(`${map}: it stays out of its own giant, but for the scoop`, (t) => {
    const B = glb(path.join(__dirname, 'models', `${map}.glb`)), g = B.part('giant'), gone = new Set(d.cut), keep = new Set(); for (let i = 0; i < g.i.length; i += 3) if (!gone.has(i / 3)) for (const j of [0, 1, 2]) keep.add(g.i[i + j]);
    const V = [...keep].map((i) => [0, 1, 2].map((j) => g.p[3 * i + j] * 10 + d.origin[j])).filter((v) => dist(v, d.S) < 4.5), worst = { d: 9 }, q0 = courses[0];
    for (const { c, L, label } of courses) { const h = G.planHand(a, moves, L, c, 0); for (const t of moments(h, 40)) {
      const m = G.handAt(h, t, 40), u = t / (G.landAt(40) - moves.tail); if (m.away < 1 || u < 0.17 || t > 40 + moves.back - 0.8) continue; const o = G.poseHand(h, m), P_ = d.shapes.filter((s) => o.bones[s[0]] && !['upper'].includes(s[0])).map(([bone, x, y, ra, rb]) => [bone, at(o.bones[bone], x), at(o.bones[bone], y), ra, rb]); if (o.at) P_.push(['boulder', o.at, o.at, h.R * m.size, h.R * m.size]);
      for (const [n, x, y, ra, rb] of P_) { const o_ = x.map((v, i) => (v + y[i]) / 2), most = (dist(x, y) / 2 + Math.max(ra, rb) + Math.max(0, worst.d)) ** 2; for (const v of V) { const i = v[0] - o_[0], j = v[1] - o_[1], k = v[2] - o_[2]; if (i * i + j * j + k * k > most) continue; const e = round(v, x, y, ra, rb); if (e < worst.d) { worst.d = e; worst.what = `${n} at ${t.toFixed(2)} s, ${label}, body ${v.map((z) => z.toFixed(2))}`; } } }
    } }
    t.diagnostic(`least room: ${(worst.d * 100).toFixed(0)} mm (${worst.what})`); assert.ok(worst.d > -0.03, `${(worst.d * 100).toFixed(0)} mm: ${worst.what}`);
  });
  test(`${map}: light enough for a headset`, (t) => { const n = M.part('arm').i.length / 3; t.diagnostic(`${n} triangles an arm, ${2 * n} for both, ${(M.bytes / 1e6).toFixed(2)} MB`); assert.ok(n <= 4600 && M.bytes < 2.5e6); });
}
