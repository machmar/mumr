// The loco and the balls as an engine Body (body.js), token 'sim', packet 1 (spec 5, 6.5). Every page runs its own Sim all the time with
// everybody's hands, so the loco answers a hand in the frame the hand touches it; the holder's Sim is the game's, and its state goes out 45
// times a second; the others take it into theirs through the Replica, which glides to it. The rules are Project2's share.js (reach and
// hold), replica.js (taking a state in) and capture.js (the state in the common frame). No THREE and no DOM.
//   register()                         once: packet 1 'sim' on the engine's wire
//   adapter(sim, replica, space)       the Body adapter
// Packet 1's body is Project2's S packet after its first 6 bytes (type, slot, clock: exactly the engine's header): u16 count, u8 balls,
// u8 flags, u16 numbers, the numbers (float32, capture.js FAST), 14 float32 a ball.
(function (A) {
  const M = typeof module !== 'undefined' ? require('../../engine/client/index.js') : globalThis.MUMR;
  const N = typeof module !== 'undefined' ? require('./mr/index.js') : globalThis.NUDGY;
  const HEADER = 6, num = Number.isFinite;
  let n = 0;

  function register() {
    if (M.wire.spec('sim')) return;
    M.wire.register({
      type: 1, name: 'sim', token: 'sim',
      pack: (o) => N.mr.wire.packState({ clock: 0, count: n++ & 0xffff, flags: 0, nums: o.nums, balls: o.balls }).subarray(HEADER),
      unpack: (d) => {
        const whole = new Uint8Array(HEADER + d.byteLength);
        whole[0] = N.mr.wire.T.S;
        whole.set(new Uint8Array(d.buffer, d.byteOffset, d.byteLength), HEADER);
        const s = N.mr.wire.unpackState(whole);
        return s ? { nums: s.nums, balls: s.balls } : null;
      },
    });
  }

  function adapter(sim, replica, space) {
    const f = () => (space.ok ? space.frame : null);
    const withPlat = (A.sources || (typeof module !== 'undefined' ? require('./sources.js') : null)).withPlat;
    // a joiner's keyframe can come before this page is lined up: the common frame means nothing here yet, so it waits until it does
    let early = null;
    const late = () => { if (early && space.ok) { N.mr.capture.setFull(sim, early, f()); early = null; } };
    return {
      reach: (hands) => (late(), replica.reaching((hands || []).map(withPlat))),
      touching: (hands) => replica.busy((hands || []).map(withPlat)),
      pack: () => N.mr.capture.fast(sim, f()),
      apply: (data, info) => {
        late();
        if (info.first) replica.newSender();
        return replica.apply(data, info.clock / 1000, info.now / 1000, f());
      },
      settle: (mine) => { replica.newSender(); if (mine) replica.markInStep(); },
      keyframe: () => N.mr.capture.full(sim, f()),
      takeKeyframe: (d) => { if (space.ok) return N.mr.capture.setFull(sim, d, f()); early = d; return false; },
      moving: () => true,                       // (Project2 sent it 45 times a second, still or not)
      // something done to the loco or the balls for a player: args in the common frame (alone and not lined up: this page's)
      do: (what, a) => {
        a = a && typeof a === 'object' ? a : {};
        if (what === 'clearBalls') { sim.things.clear(); return true; }
        let { x, y, th } = a;
        if (!num(x) || !num(y)) return false;
        if (space.ok) { [x, y] = space.fromCommon([x, y]); if (num(th)) th = space.yawFromCommon(th); }
        if (what === 'place') { sim.placeLoco(x, y, num(th) ? th : 0); return true; }
        if (what === 'ball') return !!sim.things.add(x, y, num(a.z) ? a.z : 0.4);
        if (what === 'eraseBall') return sim.things.removeAt(x, y);
        return false;
      },
    };
  }

  A.loco = { register, adapter };
  if (typeof module !== 'undefined') module.exports = A.loco;
})(typeof module !== 'undefined' ? {} : (globalThis.NUDGY_APP = globalThis.NUDGY_APP || {}));
