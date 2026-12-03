// One control period (10 ms) of the firmware against the plant:
//   drive phase (9 ms, bridge at the duty decided last period) -> shunt + VREFINT sampled near its end
//   coast phase (1 ms, all FETs off)                              -> back-EMF sampled at its end
//   pre-processing -> controller (teacher / NN) -> supervisor -> duty for the next period
// A `driver` (scenario script or the viewer's mouse) may move the hand and the world before each period.
// Controllers: { reset(), act(x: number[3], xq: Int16Array(3), truth, t) -> motor voltage command u, 1.0 = V_NOM }
(function (N) {
  const Q = 4096;
  class Loop {
    constructor(plant, sensors, supervisor, controller, opts = {}) {
      this.plant = plant; this.sensors = sensors; this.sup = supervisor; this.ctrl = controller;
      const c = N.design.control;
      this.dt = opts.dt || 0.2e-3;
      this.period = 1 / c.f_ctrl_Hz;
      this.nSub = Math.round(this.period / this.dt);
      this.nCoast = Math.max(1, Math.round(c.coast_ms / 1000 / this.dt));
      this.nDrive = this.nSub - this.nCoast;
      this.dutyQ = 0;          // PWM duty applied in the current period (Q12)
      this.uQ = 0;             // the motor voltage command it came from (Q12 of V_NOM); the NN's prev_out input
      this.k = 0;
      this.driver = opts.driver || null;
      if (this.ctrl && this.ctrl.reset) this.ctrl.reset();
    }
    step() {
      const pl = this.plant;
      if (this.driver) this.driver(this, pl.t);
      const dq = this.dutyQ;
      const duty = dq / Q;
      const sgn = Math.sign(dq);
      let adcI = 0, adcVref = 0, iSample = 0;
      const kSample = Math.max(0, this.nDrive - 3);
      for (let k = 0; k < this.nSub; k++) {
        const driving = k < this.nDrive && dq !== 0;
        pl.step(this.dt, { coast: !driving, duty });
        if (k === kSample) {
          adcI = this.sensors.sampleShunt(pl, driving ? sgn : 0);
          adcVref = this.sensors.sampleVref(pl);
          iSample = pl.i;
        }
      }
      const bemf = this.sensors.sampleBemf(pl);
      const raw = { adcA: bemf.adcA, adcB: bemf.adcB, adcI, adcVref };
      const uq = this.uQ;
      const pp = N.preproc.run(raw, uq);
      const xq = pp.xq;
      const x = N.preproc.toFloat(xq);
      const truth = pl.truth();
      let nnDuty = 0, override = 'none', nextQ = 0, nextU = 0;
      const wasAsleep = this.sup.asleep;
      if (this.sup.asleep) {
        if (this.sup.pollWake(xq[0])) {
          if (this.ctrl && this.ctrl.reset) this.ctrl.reset();
        }
        override = 'sleep';
      } else {
        nnDuty = this.ctrl ? this.ctrl.act(x, xq, truth, pl.t) : 0;
        const nnQ = Math.max(-Q, Math.min(Q, Math.round(nnDuty * Q)));
        const r = this.sup.apply(nnQ, raw, xq[0], pp.vcc);
        nextQ = r.dutyQ; nextU = r.uQ; override = r.override;
      }
      this.dutyQ = nextQ;
      this.uQ = nextU;
      this.k++;
      return { k: this.k, t: pl.t, raw, xq, x, vcc: pp.vcc, dutyNN: nnDuty, uApplied: uq / Q, dutyApplied: dq / Q,
               uNext: nextU / Q, dutyNext: nextQ / Q, nnQ: Math.max(-Q, Math.min(Q, Math.round(nnDuty * Q))),
               override, asleep: wasAsleep, iSample, truth };
    }
  }
  N.Loop = Loop;
})(typeof module !== 'undefined' ? (module.exports = require('./ns.js')) : (globalThis.NUDGY = globalThis.NUDGY || {}));
