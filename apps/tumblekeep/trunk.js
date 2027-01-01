// The swinging trunk (STYLE.md): a tree trunk that hangs from a stone frame over the road and swings from wall to wall, a side buys it and sets it anywhere across the road (rules.js placeBlock). The host swings it and
// everybody sees it where the host has it (net.js KIND.swing: its angle in p[0]). Frame of all shapes here: the road's own at its place: x along it, y to the left, z up from the floor; metres. No THREE, no DOM.
//   swing(s, dt, free) : one step of s = { a (its angle), w (rad/s) }; free(a) says whether the trunk may be there: if not it bounces back
//   logAt(at, a) -> { p, q, size }: the trunk itself at angle a, as a box (at.hp: of 100, what is left of it; worn it hangs crooked, hungAt);  frame(at) -> its posts and beam, as still boxes;  at: { p (on the road), q }
//   spaceFor(c, k, spot, more): is nothing of the course (or of the boxes `more`) where the frame of a trunk on lane k would stand;  reaches(at, a, to, o): would the trunk, going from angle a to `to`, press the ball o ({ p, r }) against a wall
(function (T) {
  const node = typeof module !== 'undefined', K = node ? require('./course.js') : T, Q = (node ? require('../../engine/client/index.js') : globalThis.MUMR).physics.quat;
  // the trunk: LEN long, R thick; its middle hangs ROPE under the beam at TOP. It swings SWING to both sides, there and back in TURN s. BACK: with how much of its speed it bounces off something. WIDE: how far the posts go to each side
  // HITS: so many thrown blocks bring it down (referee.js thrownSteps). CROOKED: how far it hangs askew once a rope is torn (down at one end, turned), rad: it stays off the floor and the walls
  const TRUNK = { LEN: 0.06, R: 0.008, TOP: 0.0535, ROPE: 0.042, SWING: 0.74, TURN: 1.9, BACK: 0.4, WIDE: 0.053, HIGH: 0.0625, HITS: 5, CROOKED: [0.09, 0.1] }, W = (2 * Math.PI) / TRUNK.TURN;
  const X = { post: [0.0395, TRUNK.WIDE, 0.015], beam: 0.0125 };                 // (the posts: from, to, how thick along the road)
  const hang = (a) => [0, TRUNK.ROPE * Math.sin(a), TRUNK.TOP - TRUNK.ROPE * Math.cos(a)], put = (at, l) => Q.rotate(at.q, l).map((v, i) => v + at.p[i]);

  // a pendulum that is kept going: slower than it should be it is pushed on, faster it is held back
  function swing(s, dt, free = () => true) {
    s.w -= W * W * s.a * dt; const e = Math.hypot(s.w, W * s.a) / (W * TRUNK.SWING); s.w += Math.sign(s.w || 1) * W * W * TRUNK.SWING * 0.5 * (1 - e) * dt;
    const to = s.a + s.w * dt; if (free(to)) s.a = to; else s.w *= -TRUNK.BACK;
  }
  // how the trunk hangs at angle a, turned about its beam, with that share of it left: one rope frays, then tears (blocks-draw.js shows it)
  const hungAt = (a, left = 1) => { const f = left < 0.3 ? 1 : left < 0.5 ? 0.4 : 0; return K.mul(Q.fromAxisAngle([1, 0, 0], a), K.mul(Q.fromAxisAngle([0, 1, 0], f * TRUNK.CROOKED[0]), Q.fromAxisAngle([0, 0, 1], f * TRUNK.CROOKED[1]))); };
  const logAt = (at, a) => { const q = hungAt(a, at.hp === undefined ? 1 : at.hp / 100), l = Q.rotate(q, [0, 0, -TRUNK.ROPE]); return { p: put(at, [l[0], l[1], TRUNK.TOP + l[2]]), q: Q.normalize(K.mul(at.q, q)), size: [TRUNK.LEN, 2 * TRUNK.R, 2 * TRUNK.R] }; };
  const frame = (at) => [1, -1].map((s) => [[X.post[2], X.post[1] - X.post[0], TRUNK.HIGH - K.C.RAIL_H], [0, (s * (X.post[0] + X.post[1])) / 2, (TRUNK.HIGH + K.C.RAIL_H) / 2]]).concat([[[X.beam, 2 * X.post[0], TRUNK.HIGH - TRUNK.TOP], [0, 0, (TRUNK.HIGH + TRUNK.TOP) / 2]]]).map(([size, l]) => ({ kind: 'post', size, p: put(at, l), q: at.q }));
  function reaches(at, a, to, o) {
    const l = Q.rotate(Q.conj(at.q), o.p.map((v, i) => v - at.p[i])), y0 = hang(a)[1], [, y, z] = hang(to), s = l[1] < y0 ? -1 : 1;
    if (Math.abs(l[0]) > TRUNK.LEN / 2 + 0.7 * o.r || l[2] < 0 || l[2] > TRUNK.TOP || s * (y - y0) <= 0) return false;
    return Math.hypot(s * Math.max(K.C.LANE_W / 2 - o.r - 0.0005, Math.abs(l[1])) - y, l[2] - z) < TRUNK.R + o.r + 0.0005;
  }
  function spaceFor(c, k, s, more = []) {
    const own = (o) => o.kind === 'rail' && o.side === k && !o.drop && o.p[2] - o.size[2] / 2 < s.p[2] + 0.01, near = c.fixtures.concat(more).filter((o) => !own(o) && Math.hypot(o.p[0] - s.p[0], o.p[1] - s.p[1]) < 0.08 + Math.hypot(...o.size) / 2);      // (own: the walls it stands on)
    for (const a of [-0.007, 0, 0.007]) for (const h of [0.034, 0.045, TRUNK.HIGH]) for (let n = -13; n <= 13; n++) {
      const b = (n / 13) * TRUNK.WIDE, p = [s.p[0] + s.dir[0] * a - s.dir[1] * b, s.p[1] + s.dir[1] * a + s.dir[0] * b, s.p[2] + s.grade * a + (s.lean || 0) * b + h];
      if (near.some((o) => Q.rotate(Q.conj(o.q), p.map((v, j) => v - o.p[j])).every((v, j) => Math.abs(v) < o.size[j] / 2))) return false;
    }
    return true;
  }
  Object.assign(T, { TRUNK, swing, hungAt, logAt, trunkFrame: frame, reaches, spaceFor });
})(typeof module !== 'undefined' ? module.exports : (globalThis.TUMBLE = globalThis.TUMBLE || {}));
