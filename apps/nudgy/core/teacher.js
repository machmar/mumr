// Teacher: a rule policy that reads the simulator's ground truth (hand forces, contact forces, lift) and decides what
// the toy *should* do. The GRU learns to imitate it from motor signals only. The teacher is a function of the world,
// not of what the student did, so it can label any state the student visits (DAgger).
//
// Modes: IDLE, DRIVE (dir = +1 forward, -1 backward).
//  IDLE -> DRIVE(dir): the wheels are driven along dir faster than V_PUSH for >= 150 ms (leaky count) while a hand
//                      touches it or touched it in the last 0.3 s (a shove that is let go still counts), not lifted,
//                      and not within 0.3 s of the last stop.
//  DRIVE -> IDLE:      lifted for >= 30 ms, or pushed back (wall/obstacle or a hand) while nearly stopped, or pushed
//                      back hard, for >= 50 ms, or 20 s of driving (the supervisor's run timeout).
//  Output: the drive command the NN learns to produce: +1 forward, -1 backward, 0 stop. The supervisor turns it into
//  the motor set-point (soft start, cruise, dither, PWM duty for the measured VCC), exactly as for the NN.
// Every transition records its cause and the onset time of the physical event (for latency metrics).
(function (N) {
  const DEF = {
    HAND_RECENT: 0.3,  // s, a hand touched it this recently
    V_PUSH: 0.04,      // m/s, wheel surface speed along the push direction
    PUSH_TICKS: 15,    // periods (150 ms) of push in the leaky counter
    F_BLOCK: 0.6,      // N, opposing force along the drive direction that stops it even while still moving
    F_BLOCK_SOFT: 0.05,// N, opposing force that stops it once it is (nearly) stopped
    V_STOPPED: 0.04,   // m/s
    BLOCK_TICKS: 5,    // 50 ms
    LIFT_TICKS: 3,     // 30 ms
    REFRACTORY: 0.3,   // s after a stop before a new push may count
    RUN_TIMEOUT: N.design ? N.design.supervisor.run_timeout_s : 20,
    // Training only (trainer.episodeData; never in the scoring metrics): if the toy is not actually being driven
    // (applied command x2 == 0) for SYNC_TICKS while the teacher is in DRIVE (the student missed the push, or stopped
    // too early), the teacher gives up and goes IDLE instead of labelling "drive" for 20 s on at-rest inputs.
    sync: false,
    SYNC_TICKS: 30,    // 0.3 s
  };

  class Teacher {
    constructor(cfg = {}) {
      this.cfg = Object.assign({}, DEF, cfg);
      this.reset();
    }
    static cruiseDuty() { return N.cruiseCommand(); }   // kept for the studies; the supervisor owns the set-point
    reset() {
      this.mode = 'IDLE'; this.dir = 0; this.tStart = 0; this.tStop = -1e9; this.lastHand = -1e9;
      this.pushF = 0; this.pushR = 0; this.blockN = 0; this.liftN = 0; this.idleN = 0;
      this.blockOnset = null; this.liftOnset = null; this.pushOnset = null;
      this.events = [];   // {t, type:'start'|'stop', dir, cause, onset}
      this.duty = 0;
    }
    // Same signature as every controller; only `truth` is used.
    act(x, xq, tr, t) {
      const c = this.cfg;
      if (tr.handActive) this.lastHand = t;
      if (this.mode === 'IDLE') {
        const canStart = !tr.lifted && t - this.tStop > c.REFRACTORY && t - this.lastHand < c.HAND_RECENT;
        const leaky = (cond, n) => (cond ? n + 1 : Math.max(0, n - 0.5));
        const fwd = canStart && tr.wheelSpeed > c.V_PUSH;
        const rev = canStart && tr.wheelSpeed < -c.V_PUSH;
        if ((fwd || rev) && this.pushF === 0 && this.pushR === 0) this.pushOnset = t;
        this.pushF = leaky(fwd, this.pushF);
        this.pushR = leaky(rev, this.pushR);
        if (!canStart) { this.pushF = 0; this.pushR = 0; }
        const d = this.pushF >= c.PUSH_TICKS ? 1 : this.pushR >= c.PUSH_TICKS ? -1 : 0;
        if (d) {
          this.mode = 'DRIVE'; this.dir = d; this.tStart = t;
          this.events.push({ t, type: 'start', dir: d, cause: 'push', onset: this.pushOnset });
          this.pushF = 0; this.pushR = 0; this.blockN = 0; this.liftN = 0; this.idleN = 0;
        }
      } else {
        // blocked: pushed back (wall, obstacle or hand) and nearly stopped, or pushed back hard
        const opp = Math.min(tr.contactAlong * this.dir, 0) + Math.min(tr.handAlong * this.dir, 0); // <= 0
        const blocked = (opp < -c.F_BLOCK_SOFT && tr.v * this.dir < c.V_STOPPED) || opp < -c.F_BLOCK;
        if (blocked) { if (this.blockN === 0) this.blockOnset = t; this.blockN++; } else this.blockN = 0;
        if (tr.lifted) { if (this.liftN === 0) this.liftOnset = t; this.liftN++; } else this.liftN = 0;
        let cause = null, onset = t;
        if (this.liftN >= c.LIFT_TICKS) { cause = 'lift'; onset = this.liftOnset; }
        else if (this.blockN >= c.BLOCK_TICKS) {
          cause = (tr.handActive && tr.handAlong * this.dir < -c.F_BLOCK_SOFT) ? 'hold' : 'crash';
          onset = this.blockOnset;
        } else if (t - this.tStart >= c.RUN_TIMEOUT) cause = 'timeout';
        if (c.sync) {
          if (xq && xq[2] === 0) this.idleN++; else this.idleN = 0;
          if (!cause && this.idleN >= c.SYNC_TICKS) cause = 'sync';
        }
        if (cause) {
          this.events.push({ t, type: 'stop', dir: this.dir, cause, onset });
          this.mode = 'IDLE'; this.dir = 0;
          if (cause !== 'sync') this.tStop = t;   // a push that is still going on may restart it right away
        }
      }
      this.duty = this.mode === 'DRIVE' ? this.dir : 0;
      return this.duty;
    }
  }
  N.Teacher = Teacher;
})(typeof module !== 'undefined' ? (module.exports = require('./ns.js')) : (globalThis.NUDGY = globalThis.NUDGY || {}));
