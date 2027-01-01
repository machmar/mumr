// The switchbacks' two map features (STYLE.md; docs/superpowers/specs/2026-12-16-tumblekeep-design.md): the big drop, where the road breaks off and goes on a third of the course's height lower, and the giant's belly, on which the road lies
// a little further on. A boulder that lands straight lets the giant sleep: the belly is nearly flat. One that touches the tall stones round the landing wakes it: it gasps, and its belly rises under the road, a hill, for as long as the
// game settings say; then it sinks again. The host does all of it (Bellies); everybody sees the belly as high as the host has it (net.js KIND.belly, p[0]: 0 flat to 1).
// Worked out from the table like the rest of the course (course.js calls the first four). No THREE, no DOM.
//   shapeRoad(P, map, rise, height, scale, at(x, y)) -> { P, i (the point where the drop begins, and its foot), b: [first, last point of the belly], amp, len }: side 0's lane (course frame) with both in it; at: a point of the maps picture in the course frame
//   lift(B, f) -> how much higher the road is on a whole breath, f (0 to 1) along the belly B
//   setBelly(course, k, up): lane k's own points as they are with its belly so high: everything that asks the course (locate, along) gets the road as it lies now
//   bellyBoxes(course, k, up) -> [{ kind, size, p, q }]: its floor and walls as boxes, always the same ones in the same order
//   dropBoxes(course, k) -> the cliff under the road's end, and the tall stones round the landing
//   shut(course, k, at, e) -> is anything within e m of `at` (m along lane k) the drop, where a boulder comes down, or the belly: nothing may be set down there
//   bellyFar(x, y) -> how far a place is from the belly as it was made (models/belly.py; its own frame, m: the origin in the middle of its road, x along that, y to the table's edge), less than 0: over it;  PINES: [x, y, z, height, turn] on it
//   bellyRise(B, z, f, h) -> [how much higher a point of the belly is on a whole breath, how steeply that grows along it]: the point f of the way along it and h over the table, z: the road's height there
//   new Bellies(referee): reset(); steps(dt): once a tick before the physics; leaps(b, at, k, full): does a boulder go over the drop badly just now, so that nothing helps it down; pull(b, at, k): how hard one that goes over it well is pulled down (or null); free(b, at, j, met): is it on the risen belly of lane j or flying off it, where only the physics moves it; up: [0 to 1, of both lanes]; items(); moving()
(function (T) {
  const node = typeof module !== 'undefined', Q = (node ? require('../../engine/client/index.js') : globalThis.MUMR).physics.quat, G = 9.81;
  // SHARE: of the course's height that the drop takes, RUN: how long its cliff is along the road; STONES round the landing, each WIDE along it, the first TALL over the others' height, or LOW of the fall; FAR: how far on a boulder comes down, in no less than LEAST s, and
  // pulled at most HARD times its weight, if it goes over the edge no faster than BRAVE times a whole road's speed and no more than CROOKED of that across the road; any other one falls as it came. LEN: the belly at the giant's own size; HILL: how high it rises, as a share of that; EASY: how steep the road is over a sleeping belly, as a share of the rest; N: the pieces it is made of
  // LOW: on a low course the road behind the belly is so many times as steep as before it: it stays above the sleeping giant's back until it is past him (land.test.js)
  // RISE, SINK: how long it takes to go up and down (s); NEAR: so near to a wall a boulder touches it
  const DROP = { SHARE: 1 / 3, RUN: 0.008, STONES: 8, WIDE: 0.0205, TALL: 0.036, LOW: 0.2, FAR: 0.075, LEAST: 0.09, HARD: 3, BRAVE: 1.4, CROOKED: 0.2 }, BELLY = { LEN: 0.212, HILL: 0.4, EASY: 0.45, LOW: 2.5, N: 18, RISE: 0.6, SINK: 3, NEAR: 0.0015 };
  const HALF = 0.04, WALL = 0.05, TOP = 0.025, THICK = 0.01;      // (the road's: course.js C)
  const mul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
  const lerp = (a, b, f) => a + (b - a) * f, ease = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
  const lift = (B, f) => (f <= 0 || f >= 1 ? 0 : B.amp * Math.sin(Math.PI * f) ** 2);
  const landing = DROP.STONES * DROP.WIDE;

  const BLOBS = [[0, 0.196, 0.108], [-0.172, 0.085, 0.075], [0.162, 0.082, 0.094]], bellyFar = (x, y) => Math.min(...BLOBS.map(([u, a, b]) => (Math.hypot((x - u) / a, (y + 0.012) / b) - 1) * Math.min(a, b)));
  const PINES = [[-0.0357, -0.0789, -0.016, 0.3576, 2.8008], [-0.0009, -0.0686, -0.004, 0.3536, 2.0375], [0.0529, -0.0659, -0.0074, 0.3343, 0.6212], [-0.1879, -0.0499, -0.0575, 0.4718, 5.1702], [0.0148, 0.061, -0.0206, 0.4919, 1.5021], [-0.0295, 0.0603, -0.0214, 0.3325, 3.9768], [0.0827, -0.0685, -0.0183, 0.3057, 3.8493],
    [-0.0891, -0.064, -0.0168, 0.4502, 6.1967], [-0.1995, -0.0237, -0.0515, 0.5888, 5.454], [-0.1859, 0.0282, -0.0576, 0.3021, 3.1858], [0.0616, 0.0589, -0.0268, 0.4462, 0.5521], [-0.1391, -0.0613, -0.0446, 0.3391, 0.9171], [-0.0609, -0.0635, -0.0077, 0.595, 4.4345]];
  const bellyRise = (B, z, f, h) => { const w = Math.max(0, Math.min(1, h / Math.max(0.01, 0.7 * z - 0.009))); return f <= 0 || f >= 1 ? [0, 0] : [w * lift(B, f), (w * B.amp * Math.PI * Math.sin(2 * Math.PI * f)) / B.len]; };

  function shapeRoad(P, map, rise, height, scale, at) {
    const cum = [0]; for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
    const L = cum[cum.length - 1], on = (d) => { let i = 1; while (i < P.length - 1 && cum[i] < d) i++; const f = (d - cum[i - 1]) / (cum[i] - cum[i - 1]); return [lerp(P[i - 1][0], P[i][0], f), lerp(P[i - 1][1], P[i][1], f)]; };
    const far = (q) => { let best = 9, d = 0; for (let x = 0; x <= L; x += 0.0005) { const p = on(x), e = Math.hypot(p[0] - q[0], p[1] - q[1]); if (e < best) { best = e; d = x; } } return d; };
    const lip = far(at(...map.drop)), foot = lip + DROP.RUN, len = BELLY.LEN * scale, b0 = far(at(...map.belly)) - len / 2, b1 = b0 + len, down = rise * DROP.SHARE, late = height < 1 ? BELLY.LOW : 1;
    const g = (rise - down) / (L - DROP.RUN - len * (1 - BELLY.EASY) + (late - 1) * (L - b1)), over = (d, a, b) => Math.max(0, Math.min(b, d) - a);
    const z = (d) => rise - g * (d - over(d, lip, foot) - (1 - BELLY.EASY) * over(d, b0, b1) + (late - 1) * over(d, b1, L)) - down * (over(d, lip, foot) / DROP.RUN);
    const D = [lip, foot]; for (let i = 0; i <= BELLY.N; i++) D.push(b0 + (len * i) / BELLY.N);
    const all = cum.filter((d) => !(d > b0 && d < b1) && !D.some((e) => Math.abs(d - e) < 0.002)).concat(D).sort((a, b) => a - b);
    return { P: all.map((d) => [...(d >= L ? P[P.length - 1] : on(d)).slice(0, 2), Math.max(0, z(d))]), i: all.indexOf(lip), b: [all.indexOf(b0), all.indexOf(D[D.length - 1])], amp: BELLY.HILL * len * Math.min(1, height), len };
  }

  function setBelly(c, k, up) { const B = c.bellies[k], P = c.lanes[k].main; B.up = up; B.z.forEach((z, j) => { P[B.i0 + j][2] = z + up * lift(B, j / BELLY.N); }); }
  function bellyBoxes(c, k, up) {
    const B = c.bellies[k], P = c.lanes[k].main, out = [];
    for (let j = 0; j < BELLY.N; j++) {
      const [a, b] = [j, j + 1].map((m) => [P[B.i0 + m][0], P[B.i0 + m][1], B.z[m] + up * lift(B, m / BELLY.N)]), d = b.map((v, i) => v - a[i]), L = Math.hypot(d[0], d[1]), most = B.z[j + 1] - B.z[j] + lift(B, (j + 1) / BELLY.N) - lift(B, j / BELLY.N);
      const q = Q.normalize(mul(Q.fromAxisAngle([0, 0, 1], Math.atan2(d[1], d[0])), Q.fromAxisAngle([0, 1, 0], Math.atan2(-d[2], L)))), long = Math.max(Math.hypot(L, most), Math.hypot(L, B.z[j + 1] - B.z[j])) + 0.002, put = (l) => Q.rotate(q, l).map((v, i) => v + (a[i] + b[i]) / 2);
      out.push({ kind: 'floor', size: [long, 2 * HALF, THICK], p: put([0, 0, -THICK / 2]), q });
      for (const s of [1, -1]) out.push({ kind: 'rail', friction: 0, size: [long, WALL - HALF, TOP + THICK], p: put([0, (s * (HALF + WALL)) / 2, (TOP - THICK) / 2]), q });
    }
    // (and the belly itself, up to just under the road: what is thrown at it stays outside)
    for (let j = 0; j < BELLY.N; j += 3) {
      const [a, b] = [j, j + 3].map((m) => [P[B.i0 + m][0], P[B.i0 + m][1], B.z[m], lift(B, m / BELLY.N)]), rise = Math.min(a[3], b[3]), full = Math.min(a[2], b[2]) + rise - THICK - 0.002, top = full - (1 - up) * rise, wide = 0.155 * (B.len / BELLY.LEN) * (j && j < BELLY.N - 3 ? 1 : 0.9), high = Math.max(0.004, full - c.table.z);
      out.push({ kind: 'belly', size: [Math.hypot(b[0] - a[0], b[1] - a[1]), wide, high], p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, top - high / 2], q: Q.fromAxisAngle([0, 0, 1], Math.atan2(b[1] - a[1], b[0] - a[0])) });
    }
    return out.map((x) => ({ ...x, side: k, belly: true }));
  }
  // how high the tall stone number n is over the road where that falls so many m (land.js draws them): lower and lower, and none quite like the next. Under a low edge they are low too: what goes over it badly must be able to fly over them
  const stoneTop = (n, falls) => TOP + Math.min(DROP.TALL, DROP.LOW * falls) * (1 - n / DROP.STONES) + 0.002 * (((n * 7) % 3) - 1);
  function dropBoxes(c, k) {
    const D = c.drops[k], P = c.lanes[k].main, a = P[D.i], b = P[D.i + 1], e = P[D.i + 2], L = Math.hypot(e[0] - b[0], e[1] - b[1]), u = [(e[0] - b[0]) / L, (e[1] - b[1]) / L], q = Q.fromAxisAngle([0, 0, 1], Math.atan2(u[1], u[0])), top = a[2] - THICK, low = b[2] - THICK;
    const out = [{ kind: 'pier', side: k, drop: true, size: [THICK, 2 * WALL, top - low], p: [a[0] - (u[0] * THICK) / 2, a[1] - (u[1] * THICK) / 2, (top + low) / 2], q }];
    out.push({ kind: 'floor', side: k, drop: true, size: [DROP.RUN + 0.006, 2 * WALL, THICK], p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, b[2] - THICK / 2], q });
    for (let n = 0; n < DROP.STONES; n++) for (const s of [1, -1]) {
      const x = DROP.WIDE * (n + 0.5), z = b[2] + ((e[2] - b[2]) / L) * x, h = stoneTop(n, a[2] - b[2]), y = (s * (HALF + WALL)) / 2;
      out.push({ kind: 'rail', friction: 0, side: k, drop: true, size: [DROP.WIDE + 0.001, WALL - HALF, h + THICK], p: [b[0] + u[0] * x - u[1] * y, b[1] + u[1] * x + u[0] * y, z + (h - THICK) / 2], q });
    }
    return out;
  }
  function shut(c, k, at, e = 0) { const D = c.drops[k], B = c.bellies[k]; return (!!D && at + e > D.lip - 0.03 && at - e < D.foot + DROP.FAR + 0.03) || (!!B && at + e > B.from - 0.01 && at - e < B.to + 0.01); }

  class Bellies {
    constructor(ref) { this.ref = ref; this.bodies = [[], []]; this.course = null; this.reset(); }
    reset() { this.t = [0, 0]; this.left = [0, 0]; this.up = [0, 0]; this.went = [false, false]; this.course = null; }
    moving() { return this.went.some(Boolean); }
    items() { return this.up.flatMap((up, k) => (up > 0 ? [{ i: 60300 + k, kind: (node ? require('./net.js') : T).KIND.belly, side: k, val: this.left[k] > 0 ? 1 : 0, p: [up, 0, 0], q: [0, 0, 0, 1] }] : [])); }
    // (another course: other boxes)
    build(M) {
      const { ref } = this, c = ref.course; for (const b of this.bodies.flat()) ref.world.remove(b); this.course = c; this.bodies = [[], []]; if (!c) return;
      c.bellies.forEach((B, k) => { setBelly(c, k, this.up[k]); this.bodies[k] = bellyBoxes(c, k, this.up[k]).map((x) => { const b = M.physics.makeBox({ size: x.size, p: x.p, q: x.q, friction: { s: x.friction ?? 0.4, k: x.friction ?? 0.4 } }); b.kinematic = true; ref.world.add(b); return b; }); });
    }
    wake(k) { const { ref } = this; if (!(this.left[k] > 0)) ref.life('tumblekeep: a boulder landed crooked: the giant wakes and its belly rises'); this.left[k] = ref.rules.s.set.belly; }
    steps(dt, M) {
      const { ref } = this; if (this.course !== ref.course) this.build(M); const c = this.course; if (!c.bellies.length) return;
      const on = ref.rules.s.phase === 'match';
      if (on) for (const n of [0, 1, 2, 3, 4, 5]) {
        const b = ref.rolling(n); if (!b) continue; const at = ref.spot(n & 1, b.p), j = at.own ? n & 1 : 1 - (n & 1), D = c.drops[j];
        // (a boulder that rolls back down the belly and up between the stones again has not landed: it would keep the giant awake for good)
        if (at.at < D.lip) b.landed = false; else if (at.at >= D.land) b.landed = true;
        if (at.at > D.foot && !b.landed && at.d > HALF - b.ball - BELLY.NEAR) this.wake(j);
      }
      for (const k of [0, 1]) {
        this.left[k] = on ? Math.max(0, this.left[k] - dt) : 0; const was = this.up[k];
        this.t[k] = this.left[k] > 0 ? Math.min(1, this.t[k] + dt / BELLY.RISE) : Math.max(0, this.t[k] - dt / BELLY.SINK); const up = ease(this.t[k]); if (up === was && !this.went[k]) continue;
        const A = bellyBoxes(c, k, was), Z = bellyBoxes(c, k, up); this.went[k] = up !== was; this.up[k] = up; setBelly(c, k, up);
        const lane = c.lanes[k].main, B = c.bellies[k], a = lane[B.i0], e = lane[B.i0 + 1], l = Math.hypot(e[0] - a[0], e[1] - a[1]), across = [-(e[1] - a[1]) / l, (e[0] - a[0]) / l, 0], steep = (q) => Math.asin(Q.rotate(q, [1, 0, 0])[2]);
        // (moved by its speed in the step, so that what lies or rolls on it is carried)
        this.bodies[k].forEach((b, i) => { const w = -(steep(Z[i].q) - steep(A[i].q)) / dt; Object.assign(b, { p: A[i].p, q: A[i].q, v: Z[i].p.map((v, j) => (v - A[i].p[j]) / dt), w: across.map((v) => v * w) }); ref.world.wake(b); });
      }
    }
    // (at: where a boulder is on lane k) between the edge and the end of the tall stones no knock costs it health: the belly is what a crooked landing costs
    soft(at, k) { const D = this.course && !at.side && this.course.drops[k]; return !!D && at.at > D.lip && at.at < D.land; }
    // is boulder b (at: where it is on lane j) on the risen belly, or in the air since then (met: it touched something in this step)? There only the physics moves it: on its own pull (in the air BLAST.AIR, headset run 8), glued to nothing, and no wall gives it its speed back (headset run 7; referee.js roll, wear)
    free(b, at, j, met = false) {
      const B = this.course && !at.side && this.course.bellies[j];
      if (B && this.up[j] > 0 && at.at > B.from && at.at < B.to && at.d < WALL) b.hill = true; else if (met) b.hill = false;
      return !!b.hill;
    }
    // is boulder b just going over the edge of lane k, and not as one should: faster than BRAVE (full: a whole road's speed), or too far across the road? Then nothing helps it down: it flies as it came and falls for real (referee.js roll: as one that was blasted away)
    leaps(b, at, k, full) {
      const D = this.course && !at.side && this.course.drops[k], [x, y] = at.dir, fast = b.v[0] * x + b.v[1] * y; if (!D || at.at <= D.lip) { b.over = false; return false; } if (b.over || at.at > D.land) return false;
      b.over = true; return b.p[2] - b.ball - D.z > 0.02 && fast > 0 && (fast > DROP.BRAVE * full || Math.abs(b.v[1] * x - b.v[0] * y) > DROP.CROOKED * fast);
    }
    // over the edge one that goes straight at a sensible speed is pulled down just so that it lands a little way on: a slow one falls lightly
    pull(b, at, k, light) {
      const D = this.course && !at.side && this.course.drops[k]; if (!D || at.at <= D.lip || at.at > D.land + 0.1) return null;
      const h = b.p[2] - b.ball - D.z; if (h < 0.004) return null; const fast = b.v[0] * at.dir[0] + b.v[1] * at.dir[1], gone = at.at < D.foot ? 0 : at.at - D.foot, t = Math.max(0.02, DROP.LEAST * (1 - gone / DROP.FAR), (DROP.FAR - gone) / Math.max(0.02, fast));
      return Math.max(light, Math.min(DROP.HARD, (2 * (b.v[2] * t + h)) / (t * t * G)));
    }
  }

  Object.assign(T, { DROP, BELLY, dropLanding: landing, bellyFar, PINES, bellyRise, shapeRoad, bellyLift: lift, setBelly, bellyBoxes, dropBoxes, stoneTop, shut, Bellies });
})(typeof module !== 'undefined' ? module.exports : (globalThis.TUMBLE = globalThis.TUMBLE || {}));
