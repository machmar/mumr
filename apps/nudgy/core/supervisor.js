// Supervisor: plain integer logic around the NN, mirrors firmware supervisor.c.
// The NN outputs a drive command y in -1..+1 (Q12). The supervisor turns it into the motor voltage command u
// (Q12 of V_NOM = 3 V) and finally into a PWM duty for the measured VCC:
//  - hysteresis: start driving when |y| >= 0.5, stop when y (in the driving direction) drops below 0.25
//  - restart hold-off: no new start for 0.3 s after any stop (the teacher's refractory time). Right after a stop the
//    wheels still turn without drive, which looks exactly like a push; the hold-off lets them run down first.
//  - set-point: u = dir * (U0 + (CRUISE - U0) * min(t, 0.5 s) / 0.5 s)  (soft start from U0 to the cruise command)
//  - run timeout: motor off after RUN_TIMEOUT of continuous driving, until the NN itself lets go
//  - stall cut-off: current above STALL_A for STALL_TIME -> off, until the NN lets go
//  - low battery: VCC under load below LOW_BATT_V -> off for 10 s
//  - sleep: after SLEEP_AFTER stopped and still -> stop mode; LPTIM poll every 50 ms; wake on back-EMF
//  - dither: +-DITHER square wave on the command while driving (makes a lift visible, see the separability study)
// It can only ever force the motor off; it never starts it on its own.
(function (N) {
  const Q = 4096;
  // cruise command (fraction of V_NOM) for the nominal cruise speed on a smooth floor, nominal motor
  // (0.9 = drive fraction of each period; 0.5 ohm ~ FETs + shunt + battery)
  N.cruiseCommand = function () {
    const P = N.params.nominal('wood');
    const kq = P.Ng / P.r;
    const w = N.design.control.cruise_speed_mps * kq;
    const inl = (P.motFricC + P.gearFric + P.motVisc * w) / P.Kt;
    return Math.min(1, (P.Ke * w + inl * (P.R + 0.5)) / (0.9 * N.design.control.v_nom_V));
  };

  class Supervisor {
    constructor(cfg = {}) {
      const s = N.design.supervisor, se = N.design.sense, c = N.design.control;
      this.ticksPerS = c.f_ctrl_Hz;
      this.onQ = 2048;                                                              // |y| >= 0.5 starts
      this.offQ = 1024;                                                             // y*dir < 0.25 stops
      this.cruiseQ = Math.round((cfg.cruise !== undefined ? cfg.cruise : N.cruiseCommand()) * Q);
      this.u0Q = Math.round(0.12 * Q);
      this.rampT = Math.round(0.5 * this.ticksPerS);
      this.runTimeoutT = Math.round((cfg.runTimeout || s.run_timeout_s) * this.ticksPerS);
      this.sleepAfterT = Math.round((cfg.sleepAfter || s.sleep_after_s) * this.ticksPerS);
      this.stallT = Math.round(s.stall_time_s * this.ticksPerS);
      // I > STALL_A  <=>  adcI * (VREF / (Rsh * STALL_A)) > adcVref   (ADC reference = VCC)
      this.stallK = Math.round(se.vrefint_V / (se.r_shunt_ohm * s.stall_current_A) * 16); // Q4
      // VCC < LOW_BATT  <=>  adcVref > VREF * 4096 / LOW_BATT
      this.lowBattVrefCode = Math.round(se.vrefint_V * Q / se.low_batt_cutoff_V);
      this.lowBattHoldT = 10 * this.ticksPerS;
      this.releaseT = Math.round(0.3 * this.ticksPerS);
      this.restartT = Math.round(0.3 * this.ticksPerS);                             // hold-off after a stop
      this.pollEvery = Math.round(c.sleep_poll_ms / 1000 * this.ticksPerS);         // 5 periods
      // thresholds on the speed input x0 (which carries the NN input gain G)
      this.wakeQ = cfg.wakeQ !== undefined ? cfg.wakeQ : 100 * N.preproc.G;        // back-EMF > 2.4 % of 3 V (~3.5 cm/s)
      this.stillQ = 60 * N.preproc.G;
      this.ditherQ = Math.round((cfg.ditherAmp !== undefined ? cfg.ditherAmp : s.dither_amp) * Q);
      this.ditherHalf = Math.max(1, Math.round(this.ticksPerS / (2 * (cfg.ditherHz || s.dither_Hz))));
      this.reset();
    }
    reset() {
      this.tick = 0; this.dir = 0; this.runT = 0; this.stallCnt = 0; this.stillT = 0; this.releaseCnt = 0;
      this.latched = 'none'; this.lowBattCnt = 0; this.asleep = false; this.holdT = 0;
    }
    // Called once per control period with the NN drive command y (Q12), the raw samples of the period just finished
    // and the VCC computed from them. Returns the command for the next period (uQ, Q12 of V_NOM, and dutyQ, its PWM
    // duty) and the reason if the supervisor overrode the NN.
    apply(yQ, raw, speedQ, vcc) {
      this.tick++;
      const prevDir = this.dir;
      if (this.holdT > 0) this.holdT--;
      // latched overrides release only when the NN itself has let go for 0.3 s
      if (this.latched !== 'none') {
        if (this.latched === 'lowbatt') {
          if (--this.lowBattCnt <= 0) this.latched = 'none';
        } else if (Math.abs(yQ) < this.offQ) {
          if (++this.releaseCnt >= this.releaseT) { this.latched = 'none'; this.releaseCnt = 0; }
        } else this.releaseCnt = 0;
      }
      // drive decision with hysteresis (a reversal always passes through "stopped")
      let want = this.dir;
      if (this.dir === 0) want = this.holdT > 0 ? 0 : yQ >= this.onQ ? 1 : yQ <= -this.onQ ? -1 : 0;
      else if (this.dir * yQ < this.offQ) want = 0;
      if (this.latched !== 'none') want = 0;
      if (want !== this.dir) { this.dir = want; this.runT = 0; this.stallCnt = 0; }
      // run timeout + stall + low battery while driving
      if (this.dir !== 0) {
        if (++this.runT >= this.runTimeoutT) this.latched = 'timeout';
        if (raw.adcI * this.stallK > raw.adcVref * 16) {
          if (++this.stallCnt >= this.stallT) this.latched = 'stall';
        } else this.stallCnt = 0;
        if (raw.adcVref > this.lowBattVrefCode) { this.latched = 'lowbatt'; this.lowBattCnt = this.lowBattHoldT; }
        if (this.latched !== 'none') { this.dir = 0; this.runT = 0; this.stallCnt = 0; this.releaseCnt = 0; }
      }
      if (prevDir !== 0 && this.dir === 0) this.holdT = this.restartT;
      // set-point with soft start
      let d = 0;
      if (this.dir !== 0) {
        const r = Math.min(this.runT, this.rampT);
        d = this.dir * (this.u0Q + Math.trunc((this.cruiseQ - this.u0Q) * r / this.rampT));
      }
      // sleep bookkeeping
      if (this.dir === 0 && Math.abs(speedQ) < this.stillQ) this.stillT++; else this.stillT = 0;
      if (this.stillT >= this.sleepAfterT) { this.asleep = true; this.stillT = 0; }
      // dither
      if (d !== 0 && this.ditherQ && Math.abs(d) >= 2 * this.ditherQ) {
        const ph = Math.floor(this.tick / this.ditherHalf) & 1;
        d += ph ? this.ditherQ : -this.ditherQ;
      }
      // saturate to what this VCC can deliver (duty 1.0), then convert to the PWM duty
      const dutyQ = N.preproc.uToDuty(d, vcc);
      const uQ = Math.abs(dutyQ) >= Q ? N.preproc.dutyToU(dutyQ, vcc) : d;
      const override = (Math.abs(yQ) >= this.onQ && this.latched !== 'none') ? this.latched : 'none';
      return { uQ, dutyQ, override };
    }
    // While asleep: called every period; returns true when the MCU should wake (only polls every pollEvery periods).
    pollWake(speedQ) {
      this.tick++;
      if (this.tick % this.pollEvery !== 0) return false;
      if (Math.abs(speedQ) > this.wakeQ) { this.asleep = false; this.stillT = 0; this.dir = 0; return true; }
      return false;
    }
  }
  N.Supervisor = Supervisor;
})(typeof module !== 'undefined' ? (module.exports = require('./ns.js')) : (globalThis.NUDGY = globalThis.NUDGY || {}));
