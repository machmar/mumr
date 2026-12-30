// The stone owls that spit pebbles (STYLE.md, art/owl-2.jpg, art/owl-3.jpg): a side buys one on the stand between the tunnels and sets it on one of its pedestals (three, on the crossing two) beside the other side's road, for the whole match.
//   sleeper: sleeps until a boulder comes, breathes in, and blows five pebbles along the road, each to where the boulder would be if it rolled on as it did when the owl began to breathe in; then it rests. Thrown blocks break it
//   screecher: spits one big slow stone at where the boulder is going, which shoves it to the far wall; a thrown block silences it for a while
// The host does all of it: the pebbles are bodies in its physics that everybody is sent (net.js KIND.pebble), like which way each owl looks (KIND.owl). Where the pedestals are and what each owl does now is in the shared state:
//   s.perches: [side 0's pedestals, side 1's], each [{ p (the middle of its top), yaw (it looks at the road), road (the road's middle there), foot (how far down its column goes), hangs (from its road, not up from the table), rides (only where it stands on a giant's belly: how far it goes up with that on a whole breath, m) }]
//   s.owls: [{ side, i (which of its pedestals), kind, hp (the sleeper: so many thrown blocks it still stands), act: 'sleep' | 'in' (it breathes in) | 'out' | 'rest' | 'quiet' }]
// How it looks: owl-draw.js. No THREE, no DOM.
//   perches(course, scenery) -> s.perches;  perchNow(course, side, one of them) -> it as high as it is now, with the belly under it (up: so much higher than asleep);  perchSolids(course, s.perches), owlBox(perch, kind): boxes for the physics;  owlSmall(kind): how big the one on the stand and in a hand is;  new Owls(referee): below
(function (T) {
  const node = typeof module !== 'undefined', need = (n) => (node ? require(`./${n}.js`) : T), K = need('course'), Be = need('belly'), Tw = need('log'), Ru = need('rules'), N = need('net'), M = node ? require('../../engine/client/index.js') : globalThis.MUMR, Q = M.physics.quat;
  // OFF: a pedestal's middle from the road's; R: its column's radius, OWL: that of the room round it; HIGH: its top over the road; CAP: its stone's thickness; UP: how high the room over it is; HANG: how far down one goes that hangs
  const PERCH = { OFF: 0.069, R: 0.017, OWL: 0.029, HIGH: 0.0335, CAP: 0.0086, UP: 0.07, HANG: 0.045, NEAR: 0.07, APART: 0.07 };
  // in, rest: s; hurts: health of a whole boulder's 100; r: a pebble's radius; speed: m/s; pull: how fast it falls on its way, as a share of other things (a giant's world is slow); mouth: how high it is; high, wide: its box; breaks: so many thrown blocks; shove: how fast (u) a hit throws the boulder aside; gap: between two pebbles; sees: m
  const OWLS = {
    sleeper: { in: 0.8, shots: 5, gap: 0.07, rest: 4, hurts: 6, r: 0.0027, speed: 0.55, pull: 0.3, mouth: 0.0272, high: 0.049, breaks: 3, sees: 1 },
    screecher: { in: 0.5, shots: 1, gap: 0.2, rest: 2.3, hurts: 25, r: 0.0062, speed: 0.36, pull: 0.08, mouth: 0.0375, high: 0.067, shove: 0.45, quiet: 5, sees: 0.33 },
  };
  // a pebble is gone LIFE s after it was spat, and there are never more than MOST; TURN: rad/s; a block faster than THROWN m/s hits an owl, once in AGAIN s
  const PEBBLE = { LIFE: 2.2, MOST: 24 }, TURN = 5, WALLS = 0.25, THROWN = 0.5, AGAIN = 0.4, WIDE = 0.034, G = 9.81;
  // where the map's pedestals are: how far along the lane (on the fork its long road), and on which side of it (1: the left). plaza: between the two plazas, at the big one's edge, there (its outer edge lies in the giants' hands). The crossing has only two: a third stood in the giant's arm (Marek, 2026-12-25)
  const WANT = { s: [[0.32, 1], [0.68, 1], [0.8, 1]], crossing: [[0.2, 1], [0.47, -1]], switchbacks: [[0.28, 1], [0.52, 1], [0.76, 1]], spiral: [[0.22, -1], [0.47, -1], [0.72, -1]], fork: [['plaza', 0.62], [0.5, 1], [0.75, 1]] };
  const owlSmall = (kind) => Ru.HELD[kind][2] / OWLS[kind].high, sub = (a, b) => a.map((v, i) => v - b[i]), flat = (a) => Math.hypot(a[0], a[1]), turnTo = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a)), about = (yaw) => Q.fromAxisAngle([0, 0, 1], yaw);

  function perches(c, scenery) {
    const out = [[], []], want = WANT[c.map], map = K.MAPS.find((m) => m.id === c.map), X = PERCH; if (!c.features || !want) return out;
    const inside = (o, p) => { const l = Q.rotate(Q.conj(o.q), sub(p, o.p)); return l.every((v, j) => Math.abs(v) < o.size[j] / 2); };
    const free = (x, y, z0, z1, r, list) => { const near = list.filter((o) => Math.hypot(o.p[0] - x, o.p[1] - y) < r + Math.hypot(...o.size) / 2); for (let z = z0; near.length && z <= z1; z += 0.006) for (let a = 0; a < 8; a++) for (const f of [1, 0.5]) { const p = [x + f * r * Math.cos((a * Math.PI) / 4), y + f * r * Math.sin((a * Math.PI) / 4), z]; if (near.some((o) => inside(o, p))) return false; } return true; };
    // is there room at (x, y) beside a road that is z high there -> how far down its column can go: to the table, a little way, or null
    const foot = (x, y, z) => {
      const [u, v] = K.fromCommon(c, [x, y, 0]); if (Math.abs(u) > c.table.hx - X.R || Math.abs(v) > c.table.hy - X.R || !free(x, y, z + 0.026, z + X.HIGH, 0.021, c.fixtures) || !free(x, y, z + X.HIGH + 0.004, z + X.HIGH + X.UP, X.OWL, c.fixtures) || !free(x, y, z + 0.03, z + X.HIGH + X.UP, 0.021, scenery)) return null;
      return free(x, y, c.table.z + 0.002, z + 0.026, X.R, c.fixtures) ? c.table.z : free(x, y, z - X.HANG, z + 0.026, X.R, c.fixtures) ? z - X.HANG : null;
    };
    for (const k of [0, 1]) {
      const n = c.lanes[k], P = n.side || n.main, cum = n.side ? n.cumSide : n.cumMain, L = cum[cum.length - 1], mirror = k && map.sym === 'mirror' ? -1 : 1, list = out[1 - k];
      const put = (x, y, road, up = 0) => {                                   // (up: so much higher the wall beside it is where the road leans)
        const f = foot(x, y, road[2] + up), p = [x, y, road[2] + up + X.HIGH]; if (f === null || out.flat().some((o) => Math.hypot(o.p[0] - x, o.p[1] - y) < X.APART) || c.traps.flat().some((q) => Math.hypot(q.p[0] - x, q.p[1] - y) < 0.072 && Math.abs(q.p[2] - road[2]) < 0.055)) return false;
        const r = (v) => +v.toFixed(5); list.push({ p: p.map(r), yaw: r(Math.atan2(road[1] - y, road[0] - x)), road: road.map(r), foot: r(f), hangs: f !== c.table.z }); return true;
      };
      // on the wanted side as near as can be to the wanted place, else on the other side
      const beside = (f, side) => { for (const e of [side, -side]) for (let i = 0; i * 0.004 < 0.3 * L; i++) for (const s of i ? [1, -1] : [1]) {
        const d = f * L + s * i * 0.004; if (d < 0.12 * L || d > L || K.onClimb(c, k, d)) continue;      // (nor beside the way up out of a valley: a slow boulder there would be hit over and over)
        const p = K.along(P, cum, d), h = K.locate(c, k, p); if (h.open || K.inWard(c, [p[0], p[1], p[2] + 0.01]) !== null) continue;
        if (put(p[0] - h.dir[1] * X.OFF * e, p[1] + h.dir[0] * X.OFF * e, p, Math.max(0, h.lean * e) * (K.C.LANE_W / 2 + K.C.RAIL_T))) { const B = c.bellies[k]; if (B && d > B.from && d < B.to) list[list.length - 1].rides = +Be.bellyLift(B, (d - B.from) / B.len).toFixed(5); return; } } };
      const plaza = (f) => { const z = c.plazas[0], out_ = -Math.sign(z.v), far = z.size[1] / 2 + X.OFF - K.C.LANE_W / 2; for (let i = 0; i < 40; i++) for (const s of i ? [1, -1] : [1]) {
        const u = z.u + (f - 0.5 + s * i * 0.01) * z.size[0] * (k ? -1 : 1), at = K.toCommon(c, [u, z.v + out_ * far, 0]), road = K.toCommon(c, [u, z.v + out_ * (z.size[1] / 2 - K.C.LANE_W / 2), 0]); if (put(at[0], at[1], [road[0], road[1], z.p[2]])) return; } };
      for (const [f, side] of want) if (f === 'plaza') plaza(side); else beside(f, side * mirror);
    }
    return out;
  }
  function perchNow(c, side, P) { const B = P.rides && c.bellies[1 - side], up = B ? B.up * P.rides : 0, lift = (p) => [p[0], p[1], p[2] + up]; return up ? { ...P, p: lift(P.p), road: lift(P.road), up } : P; }
  // (a six-sided column as a box a little narrower than its corners; one that rides on a belly is so much longer at its foot, under the table while the giant sleeps)
  const perchSolids = (c, all) => all.flat().map((P) => { const foot = P.foot + (P.up || 0) - (P.rides || 0); return { kind: 'scenery', size: [1.8 * PERCH.R, 1.8 * PERCH.R, P.p[2] - foot], p: [P.p[0], P.p[1], (P.p[2] + foot) / 2], q: about(P.yaw), rides: !!P.rides }; });
  const owlBox = (P, kind) => { const h = OWLS[kind].high; return { kind: 'owl', size: [WIDE, WIDE, h], p: [P.p[0], P.p[1], P.p[2] + h / 2], q: about(P.yaw) }; };
  // how to throw something from a to b at `speed` when it falls so much more slowly -> { v, time }
  function throwTo(a, b, { speed, pull }) { const d = sub(b, a), time = Math.max(0.1, Math.hypot(...d) / speed); return { v: [d[0] / time, d[1] / time, d[2] / time + (pull * G * time) / 2], time }; }

  // The host's half. Once a tick: steps(dt) before the physics, after(dt) after it. near(b), seat(b): the one in a hand; free(side): pedestals with none; items() for the packet; solids() of those that stand
  class Owls {
    constructor(ref) { this.ref = ref; this.pebbles = []; this.live = new Map(); this.riders = new Map(); this.made = 0; }      // (live: what only the host needs of each: its clock, which way it looks; riders: the boxes that go up and down with a belly)
    get s() { return this.ref.rules.s; }
    clear() { for (const p of this.pebbles) this.ref.world.remove(p.b); this.pebbles = []; this.live.clear(); for (const r of this.riders.values()) for (const b of r.bodies) this.ref.world.remove(b); this.riders.clear(); }
    perch(o) { const P = this.s.perches[o.side][o.i]; return P && perchNow(this.ref.course, o.side, P); }
    // the pedestals on the bellies and the owls on them are moved by their speed in the step, like the bellies (belly.js), so that what lies on one is carried
    ride(dt) {
      for (const side of [0, 1]) {
        const i = this.s.perches[side].findIndex((P) => P.rides), was = this.riders.get(side); if (i < 0) continue;
        const P = this.perch({ side, i }), o = this.s.phase !== 'setup' && this.s.owls.find((x) => x.side === side && x.i === i), key = `${i} ${o ? o.kind : ''}`, up = P.up || 0, X = perchSolids(this.ref.course, [[P]]).concat(o ? [owlBox(P, o.kind)] : []); let r = was;
        if (!r || r.key !== key) { if (r) for (const b of r.bodies) this.ref.world.remove(b); this.riders.set(side, r = { key, up, v: 0, bodies: X.map((x) => { const b = M.physics.makeBox({ size: x.size, p: x.p, q: x.q }); b.kinematic = true; this.ref.world.add(b); return b; }) }); }
        const v = (up - r.up) / dt; if (!v && !r.v) continue; r.bodies.forEach((b, j) => { Object.assign(b, { p: [X[j].p[0], X[j].p[1], X[j].p[2] - (up - r.up)], v: [0, 0, v], w: [0, 0, 0] }); this.ref.world.wake(b); }); Object.assign(r, { up, v });
      }
    }
    of(o) { const k = `${o.side} ${o.i}`; let L = this.live.get(k); if (!L) this.live.set(k, L = { t: 0, yaw: this.perch(o).yaw, hit: 9, plan: null, shot: 0 }); return L; }
    go(o, act) { if (o.act !== act) { o.act = act; this.ref.rules._touch(); } Object.assign(this.of(o), { t: 0, shot: 0 }); }
    rest(side, i) { const o = this.s.owls.find((x) => x.side === side && x.i === i); if (o) this.go(o, 'sleep'); }

    // ---- setting one down
    free(k) { if (!this.s.set.shooters) return []; return this.s.perches[k].map((_, i) => i).filter((i) => !this.s.owls.some((o) => o.side === k && o.i === i)); }
    full(k, kind) { return !!OWLS[kind] && this.free(k).length <= this.ref.blocks.filter((b) => OWLS[b.kind] && b.side === k).length; }
    near(b) { const at = (i) => { const P = this.perch({ side: b.side, i }).p; return Math.hypot(P[0] - b.body.p[0], P[1] - b.body.p[1], P[2] + 0.02 - b.body.p[2]); }, i = this.free(b.side).sort((x, y) => at(x) - at(y))[0]; return i !== undefined && at(i) < PERCH.NEAR ? i : null; }
    seat(b) { const i = this.near(b); if (i === null) { this.ref.rules.say('An owl goes on one of your pedestals beside the other side\'s road'); return false; } this.ref.drop(b); return this.stand(b.side, i, b.kind); }
    stand(side, i, kind) {
      const { rules } = this.ref, P = this.perch({ side, i }); if (this.s.phase !== 'match' || !P || !this.free(side).includes(i)) return false;
      this.s.owls.push({ side, i, kind, hp: OWLS[kind].breaks || 1, act: 'sleep' }); this.live.delete(`${side} ${i}`); rules.say(''); rules.burst(P.p, 'laid', side); this.ref.refreshFixtures(); this.ref.life(`tumblekeep: ${side ? 'blue' : 'orange'} set a ${Ru.NAMES[kind]} on pedestal ${i + 1}`); return true;
    }
    solids() { return this.s.phase === 'setup' ? [] : this.s.owls.filter((o) => this.perch(o) && !this.perch(o).rides).map((o) => owlBox(this.perch(o), o.kind)); }

    // ---- where boulder b (side k's) will be t s from now (up to 1.8) if its player goes on along the road as now (free 1: it holds the stick so; 0: it keeps the speed; walls: how much a bend slows it, 0 for a short while): (t, off) -> [x, y, z]; off: so far to the left of the road's middle, else .side(t), where it will be. Straight on over a plaza
    foresee(k, b, free = 1, walls = WALLS) {
      const { ref } = this, c = ref.course, at = ref.spot(k, b.p); if (at.open) { const p = b.p.slice(), u = b.v.slice(); return Object.assign((t) => [p[0] + u[0] * t, p[1] + u[1] * t, p[2]], { side: () => 0 }); }
      const l = c.lanes[at.own ? k : 1 - k], P = at.side ? l.side : l.main, cum = at.side ? l.cumSide : l.cumMain, L = cum[cum.length - 1], room = K.C.LANE_W / 2 - b.ball, st = ref.sticks[k], ax = ref.stickAxes(k), f = Ru.stickForce(st.tilt, st.heldS), on = [0, 1].reduce((s, j) => s + (ax.f[j] * f[0] + ax.r[j] * f[1]) * at.dir[j], 0);
      const road = (d) => { const p = K.along(P, cum, Math.max(0, Math.min(L, d) - 0.004)), q = K.along(P, cum, Math.min(L, Math.max(0, d) + 0.004)), e = sub(q, p), n = flat(e) || 1, m = K.along(P, cum, Math.max(0, Math.min(L, d))); return { p: m, dir: [e[0] / n, e[1] / n], grade: e[2] / n, lean: c.climb.length ? K.locate(c, at.own ? k : 1 - k, m).lean : 0 }; };
      // (rolled along the road in short steps: the slope, the stick, and in a bend it swings out to the wall, which slows it)
      const STEP = 0.05, way = [[at.at, at.sd]], pull = (5 / 7) * ref.pull(k); let v = b.v[0] * at.dir[0] + b.v[1] * at.dir[1], w = b.v[1] * at.dir[0] - b.v[0] * at.dir[1], d = at.at, y = at.sd;
      for (let i = 0; i < 36; i++) {
        const { dir: e, grade, lean } = road(d), q = road(d + 0.02).dir, bend = Math.atan2(e[0] * q[1] - e[1] * q[0], e[0] * q[0] + e[1] * q[1]) / 0.02;
        v += free * pull * (on - grade) * STEP - Math.sign(v) * Math.min(Math.abs(v), walls * Math.abs(bend) * v * v * STEP); w -= (bend * v * v + pull * lean) * STEP;      // (on a banked bend it also rolls down to the inside)
        d = Math.max(0, Math.min(L, d + v * STEP)); y += w * STEP; if (Math.abs(y) > room) { y = Math.sign(y) * room; w = 0; } way.push([d, y]);
      }
      const mid = (t, j) => { const i = Math.min(way.length - 2, Math.floor(t / STEP)); return way[i][j] + (way[i + 1][j] - way[i][j]) * (t / STEP - i); }, side = (t) => mid(t, 1);
      return Object.assign((t, off = side(t)) => { const r = road(mid(t, 0)); return [r.p[0] - r.dir[1] * off, r.p[1] + r.dir[0] * off, r.p[2] + r.lean * off + b.ball]; }, { side });
    }
    // is p at the bottom of a valley or on the way out? The screecher throws no stone there: knocked back each time, a boulder would never get out
    climbing(k, p) { const c = this.ref.course; if (!c.climb.length) return false; const { at } = K.locate(c, k, p); return K.onClimb(c, k, at) || K.onClimb(c, k, at + 0.04); }
    // the other side's boulder that owl o sees, the nearest one: { k, b }
    seen(o, far) { const P = this.perch(o), k = 1 - o.side; return [k, k + 2, k + 4].map((n) => this.ref.rolling(n)).filter((b) => b && !Tw.inTree(this.ref.course, k, b.p) && Math.max(b.p[2] - P.road[2], P.road[2] - b.p[2] - (P.up || 0)) < 0.08 + 0.15 * flat(sub(b.p, P.p)) && flat(sub(b.p, P.p)) < far).sort((a, b) => flat(sub(a.p, P.p)) - flat(sub(b.p, P.p)))[0] || null; }

    steps(dt) {
      const { ref } = this, held = new Set([...ref.holds.values()].map((h) => h.blk)); this.ride(dt);
      if (this.s.phase !== 'match') return;
      for (const o of [...this.s.owls]) {
        const P = this.perch(o), X = OWLS[o.kind]; if (!P) continue; const L = this.of(o); L.t += dt; L.hit += dt;
        const box = owlBox(P, o.kind), hit = L.hit > AGAIN && ref.blocks.find((b) => b.kind === 'loose' && b.body && !held.has(b) && Math.hypot(...b.body.v) > THROWN && [0, 0.5, 1].some((f) => { const l = Q.rotate(Q.conj(box.q), b.body.p.map((v, i) => v + b.body.v[i] * dt * f - box.p[i])); return Math.hypot(...l.map((v, i) => Math.max(0, Math.abs(v) - box.size[i] / 2))) < 0.016; }));
        if (hit) { L.hit = 0; if (this.struck(o, P, hit)) continue; }
        let to = P.yaw; const look = (p) => { to = Math.atan2(p[1] - P.p[1], p[0] - P.p[0]); };
        if (o.act === 'sleep') this.wake(o, P, X, L);
        if (o.act === 'in') { look(L.plan(0)); if (L.t >= X.in) this.go(o, 'out'); }
        if (o.act === 'out') { look(L.plan(Math.min(L.shot, X.shots - 1))); while (L.shot < X.shots && L.t >= L.shot * X.gap) this.spit(P, o, X, L.plan(L.shot++)); if (L.t >= X.shots * X.gap) this.go(o, 'rest'); }
        if (o.act === 'quiet' && L.t >= X.quiet) this.go(o, 'sleep');
        if (o.act === 'rest' && L.t >= X.rest) this.go(o, 'sleep');
        const most = TURN * dt * (o.act === 'rest' || o.act === 'sleep' ? 0.3 : 1); L.yaw += Math.max(-most, Math.min(most, turnTo(L.yaw, to)));
      }
    }
    // a boulder comes: the screecher takes any it sees, the sleeper one that will be before it when its breath gets there
    wake(o, P, X, L) {
      const k = 1 - o.side, b = this.seen(o, X.sees); if (!b) return; const where = this.foresee(k, b), lead = X.in + (X.shots >> 1) * X.gap + 0.12, reach = K.locate(this.ref.course, k, P.road).open ? 0.17 : 0.035; let near = o.kind !== 'sleeper'; for (let t = 0; t <= lead + 1e-9 && !near; t += lead / 24) near = flat(sub(where(t), P.road)) < reach; if (!near) return;
      // (now it is settled how far along the road each pebble goes, the first to where the boulder is if its player lets it roll, the last nearly to where it is if they keep its speed: whoever brakes or races on after this is missed. To which side of it, it sees as it spits)
      const from = [P.p[0], P.p[1], P.p[2] + X.mouth];
      const at = Array.from({ length: X.shots }, (_, j) => { const where = this.foresee(k, b, 1 - 0.2 * j); let fly = 0.12; for (let i = 0; i < 6; i++) fly = throwTo(from, where(X.in + j * X.gap + fly), X).time; return { where, t: X.in + j * X.gap + fly, fly }; });
      L.plan = (j) => at[j].where(at[j].t, this.ref.boulders.includes(b) ? this.foresee(k, b).side(at[j].fly) : undefined); const mid = L.plan(X.shots >> 1); if (flat(sub(mid, P.p)) < 0.3 && !(X.shove && this.climbing(k, mid))) this.go(o, 'in');
    }
    // a thrown block hit it -> true: it is gone
    struck(o, P, blk) {
      const { rules } = this.ref, X = OWLS[o.kind], at = blk.body.p.slice(); this.ref.life(`tumblekeep: a thrown block hit a ${Ru.NAMES[o.kind]}`); if (X.quiet) { rules.burst(at, 'crack', o.side); this.go(o, 'quiet'); return false; }
      if (--o.hp > 0) { rules.burst(at, 'crack', o.side); return false; }
      this.s.owls.splice(this.s.owls.indexOf(o), 1); this.live.delete(`${o.side} ${o.i}`); rules.burst([P.p[0], P.p[1], P.p[2] + 0.02], 'crumble', o.side); this.ref.refreshFixtures(); return true;
    }
    spit(P, o, X, to) {
      if (this.pebbles.length >= PEBBLE.MOST) return; const d = sub(to, P.p), n = flat(d) || 1, out = 0.025 + X.r, from = [P.p[0] + (d[0] / n) * out, P.p[1] + (d[1] / n) * out, P.p[2] + X.mouth], { v, time } = throwTo(from, to, X);
      const b = this.ref.world.add(Object.assign(M.physics.makeBall({ r: X.r, density: 4000, restitution: 0.25, p: from }), { gravity: X.pull })); b.v = v; b.w = [-v[1] * 40, v[0] * 40, 0]; this.ref.world.wake(b);
      this.pebbles.push({ b, kind: o.kind, side: o.side, t: 0, time, was: from, v, i: 60420 + (this.made++ % 64) });
    }
    // after the physics: a pebble that met a boulder is broken on it; one that missed lies there for a moment. (It counts only while it flies: one that lies on the road does no harm, and stops nobody)
    after(dt) {
      const { ref } = this, c = ref.course;
      this.pebbles = this.pebbles.filter((p) => {
        p.t += dt; const X = OWLS[p.kind]; let met = -1; if (p.t > p.time) p.b.gravity = 0.4;
        for (let n = 0; n < 6 && met < 0; n++) { const b = ref.rolling(n), from = b && (ref.before[n] ? ref.before[n].at : b.p); if (!b) continue; for (const f of [0, 0.25, 0.5, 0.75, 1]) { const e = [0, 1, 2].map((j) => p.was[j] + (p.b.p[j] - p.was[j]) * f - from[j] - (b.p[j] - from[j]) * f); if (Math.hypot(...e) < X.r + b.ball + 0.0015) met = n; } }
        if (met >= 0 && p.t < p.time + 0.15 && (met & 1) !== p.side) this.hits(met, X, p.v);
        p.was = p.b.p.slice(); p.v = p.b.v.slice(); const [u, v, z] = K.fromCommon(c, p.b.p), keep = met < 0 && p.t < PEBBLE.LIFE && Math.abs(u) < c.table.hx - 0.01 && Math.abs(v) < c.table.hy - 0.01 && z > 0; if (!keep) ref.world.remove(p.b); return keep;
      });
    }
    hits(n, X, v) {
      const { ref } = this, k = n & 1, b = ref.boulders[n], l = flat(v);
      if (X.shove && l > 0.01) { const u = X.shove * ref.full(k); for (const j of [0, 1]) b.v[j] += (v[j] / l) * u; b.w = [-b.v[1] / b.ball, b.v[0] / b.ball, 0]; ref.world.wake(b); }
      if (ref.rules.hurt(k, X.hurts, n >> 1)) ref.breakBoulder(n, 'worn');
    }

    busy() { return this.pebbles.length > 0 || this.s.owls.some((o) => o.act !== 'sleep'); }
    items() {
      if (this.s.phase === 'setup') return []; const V = N.KIND, out = this.s.owls.filter((o) => this.perch(o)).map((o) => ({ i: 60400 + o.side * 8 + o.i, kind: V.owl, side: o.side, val: o.i, p: this.perch(o).p, q: about(this.of(o).yaw) }));
      return out.concat(this.pebbles.map((p) => ({ i: p.i, kind: V.pebble, side: p.side, val: +(p.kind === 'screecher'), p: p.b.p, q: p.b.q })));
    }
  }
  // (for a page: is the pebble x beside a boulder of the packet, so that it breaks on it when it goes)
  const onBall = (x, b) => ((b.kind === N.KIND.boulder && b.i < 2) || b.kind === N.KIND.small) && b.side !== x.side && Math.hypot(...b.p.map((v, i) => v - x.p[i])) < 0.03;
  Object.assign(T, { onBall, OWLS, PERCH, PEBBLE, Owls, perches, perchNow, perchSolids, owlBox, owlSmall });
})(typeof module !== 'undefined' ? module.exports : (globalThis.TUMBLE = globalThis.TUMBLE || {}));
