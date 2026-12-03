// ADC model: what the PY32F002B's 12-bit ADC (reference = VCC) reads on the 4 channels.
//  adcA, adcB : motor terminals through the bias network (each terminal biased to VCC/2 with 470k/470k, 10k series).
//               Read at the end of the coast window, so A - B = back-EMF and the common mode is VCC/2.
//  adcI       : low-side shunt, read during the drive phase. Only current flowing in the drive direction is seen
//               (reverse current pulls the shunt top below GND and the ADC reads 0).
//  adcVref    : internal 1.2 V reference, used only for VCC (low-battery cut-off, stall current in amps).
(function (N) {
  class Sensors {
    constructor(P, rng) {
      this.P = P;
      this.rng = rng;
      this.full = 1 << P.adcBits;
      // per-unit static errors: bias-network mismatch after the power-up zero calibration, shunt gain
      this.offA = rng ? rng.normal(0, P.adcOffset ? Math.abs(P.adcOffset) : 1) : 0;
      this.offB = rng ? rng.normal(0, P.adcOffset ? Math.abs(P.adcOffset) : 1) : 0;
      this.offI = rng ? Math.abs(rng.normal(0, 1)) : 0;
    }
    _code(v, vcc, off) {
      const n = this.rng ? this.rng.normal(0, this.P.adcNoise) : 0;
      const c = Math.round(v / vcc * this.full + off + n);
      return Math.max(0, Math.min(this.full - 1, c));
    }
    // back-EMF channels; valid only when the bridge has been coasting long enough for the current to reach 0
    sampleBemf(plant) {
      const vcc = plant.vbus;
      const vab = plant.vAB;
      const vA = vcc / 2 + vab / 2, vB = vcc / 2 - vab / 2;
      return { adcA: this._code(vA, vcc, this.offA), adcB: this._code(vB, vcc, this.offB) };
    }
    // shunt during the drive phase; dutySign = direction the bridge is driving (0 = bridge off -> reads ~0)
    sampleShunt(plant, dutySign) {
      const vcc = plant.vbus;
      const iDir = dutySign === 0 ? 0 : Math.max(0, plant.i * dutySign);
      return this._code(iDir * this.P.rShunt * this.P.shuntGainErr, vcc, this.offI);
    }
    sampleVref(plant) {
      return this._code(this.P.vrefint || N.design.sense.vrefint_V, plant.vbus, 0);
    }
  }
  N.Sensors = Sensors;
})(typeof module !== 'undefined' ? (module.exports = require('./ns.js')) : (globalThis.NUDGY = globalThis.NUDGY || {}));
