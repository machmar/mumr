// The rules, with no physics, no THREE and no DOM: the phases, each side's boulder (building up, ready, rolling), the gate hits, which side a
// player is on, where a wall may go, and how hard the joystick pushes. The referee (referee.js) runs them on the host.
//   s = { phase: 'setup' | 'match' | 'over', table: null | { id, cx, cy, hx, hy, ang, z, virtual }, sides: { [slot]: 0 | 1 },
//         boulders: [{ state: 'building' | 'ready' | 'rolling', since }, x2], hits: [side 0's gate hits, side 1's], say, rev }
(function (T) {
  const need = (n) => (typeof module !== 'undefined' ? require(`./${n}.js`) : T);
  const K = need('course');
  const R = { BUILD_S: 20, STUCK_S: 6, STUCK_V: 0.02, G_CAP: 0.3 * 9.81, RAMP: [0.3, 1.5], GRID: 0.02, TURN: Math.PI / 4, AHEAD: 0.15, WALLS_MAX: 8 };
  const WALL = { l: 0.18, t: 0.03 };                                      // a wall's footprint: 3 bricks long, 1 brick thick
  const boulder = (nowS) => ({ state: 'building', since: nowS });
  // a wall turned yaw (course frame; 0 is straight across the lane): its half extents along the lane and across it
  function wallHalf(yaw) { const s = Math.abs(Math.sin(yaw)), c = Math.abs(Math.cos(yaw)); return [(WALL.l / 2) * s + (WALL.t / 2) * c, (WALL.l / 2) * c + (WALL.t / 2) * s]; }

  class Rules {
    constructor() { this.s = { phase: 'setup', table: null, sides: {}, boulders: [boulder(0), boulder(0)], hits: [0, 0], say: '', rev: 0 }; }
    _touch() { this.s.rev++; return true; }
    say(text) { this.s.say = text; return this._touch(); }
    setTable(t) { if (this.s.phase !== 'setup') return false; this.s.table = t ? Object.assign({}, t) : null; return this._touch(); }
    resetBoulders(nowS) { this.s.boulders = [boulder(nowS), boulder(nowS)]; return this._touch(); }
    toSetup(why) { this.s.phase = 'setup'; this.s.table = null; this.s.say = why || ''; return this._touch(); }
    // slots: the players here; sideOf(slot) -> 0 | 1
    start(slots, sideOf, nowS) {
      if (this.s.phase !== 'setup' || !this.s.table) return false;
      this.s.sides = {}; for (const k of slots) this.s.sides[k] = sideOf(k);
      return this.again(nowS, true);
    }
    again(nowS, force) {
      if (!force && this.s.phase === 'setup') return false;
      Object.assign(this.s, { phase: 'match', boulders: [boulder(nowS), boulder(nowS)], hits: [0, 0], say: '' });
      return this._touch();
    }
    tick(nowS) {
      if (this.s.phase !== 'match') return false;
      let did = false;
      for (const b of this.s.boulders) if (b.state === 'building' && nowS - b.since >= R.BUILD_S) { b.state = 'ready'; b.since = nowS; did = true; }
      return did && this._touch();
    }
    built(k, nowS) { const b = this.s.boulders[k]; return b.state === 'building' ? Math.max(0, Math.min(1, (nowS - b.since) / R.BUILD_S)) : 1; }
    launch(k, nowS) {
      const b = this.s.boulders[k];
      if (this.s.phase !== 'match' || b.state !== 'ready') return false;
      b.state = 'rolling'; b.since = nowS; return this._touch();
    }
    // the boulder of side k broke: 'gate' (it reached the other side's gate: a hit for side k), 'lost' (off the course), 'stuck'
    broke(k, why, nowS) {
      if (this.s.phase !== 'match') return false;
      if (why === 'gate') this.s.hits[k]++;
      this.s.boulders[k] = boulder(nowS);
      return this._touch();
    }
    view() { return JSON.parse(JSON.stringify(this.s)); }
  }

  // which end of the course a point (common frame) is nearer
  function sideOf(course, p) { return K.fromCommon(course, [p[0], p[1], 0])[0] < 0 ? 0 : 1; }

  // A wall that side `side` lets go at `at` (common frame), turned `yaw`: it goes on the lane coming at that side (lane 1 - side), in its
  // build zone, snapped to the grid, the lane's surface and turns of 45 degrees; never within AHEAD ahead of that lane's rolling boulder
  // (`rolling`: its position, or null). -> { ok, p, yaw, why }
  function placeWall(course, side, at, yaw, rolling) {
    const k = 1 - side, lane = course.lanes[k], h = course.len / 2, c = K.fromCommon(course, at);
    if (Math.abs(c[1] - lane.v) > K.C.LANE_W / 2 || Math.abs(c[0]) > h) return { ok: false, why: 'lane' };
    const turn = Math.round(yaw / R.TURN) * R.TURN, room = Math.max(0, K.C.LANE_W / 2 - wallHalf(turn)[1] - 0.004);
    const u = Math.round(c[0] / R.GRID) * R.GRID, v = lane.v + Math.max(-room, Math.min(room, Math.round((c[1] - lane.v) / R.GRID) * R.GRID));
    const p = K.toCommon(course, [u, v, K.surface(course, k, u)]), f = K.along(course, k, p);
    if (f < K.C.BUILD[0] || f > K.C.BUILD[1]) return { ok: false, why: 'zone' };
    if (rolling) { const fb = K.along(course, k, rolling); if (fb <= f && (f - fb) * course.len <= R.AHEAD) return { ok: false, why: 'ahead' }; }
    return { ok: true, p, yaw: turn };
  }

  // The joystick's push: tilt [forward, sideways] in -1..1, held in the same direction for heldS -> [forward, sideways] in m/s^2
  function stickForce(tilt, heldS) {
    const m = Math.min(1, Math.hypot(tilt[0], tilt[1]));
    if (m < 1e-6) return [0, 0];
    const ramp = R.RAMP[0] + (1 - R.RAMP[0]) * Math.min(1, Math.max(0, heldS) / R.RAMP[1]), n = Math.hypot(tilt[0], tilt[1]), k = (m * ramp * R.G_CAP) / n;
    return [tilt[0] * k, tilt[1] * k];
  }

  Object.assign(T, { T: R, WALL, Rules, sideOf, placeWall, wallHalf, stickForce });
})(typeof module !== 'undefined' ? module.exports : (globalThis.TUMBLE = globalThis.TUMBLE || {}));
