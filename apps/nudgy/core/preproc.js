// Integer pre-processing: raw ADC codes -> the 3 NN inputs in Q12. Mirrors firmware preproc.c exactly.
// Everything is expressed as a fraction of V_NOM = 3.0 V, so the NN sees the same numbers whatever the battery
// voltage (the ADC reference is VCC, so VCC is measured through VREFINT), times a fixed input gain G = 4 (the raw
// fractions are only 0.05-0.3; scaled up, the GRU learns the lift signature far more easily, see behaviour.md):
//   vcc_mV     = 1200 * 4096 / adcVref
//   x0 speed   = (adcA - adcB) * vcc_mV * G / 3000                    G * back-EMF / V_NOM
//   x1 current = (adcI * K_I >> 8) * vcc_mV * G / 3000, signed by the drive direction   G * I * R_nom / V_NOM
//   x2 prev    = G * the motor voltage command applied while the samples were taken (Q12 of V_NOM)
// Integer division truncates toward zero (C semantics; Math.trunc here).
(function (N) {
  const Q = 4096;
  const VNOM_MV = Math.round(N.design.control.v_nom_V * 1000);          // 3000
  const VREF_MV = Math.round(N.design.sense.vrefint_V * 1000);          // 1200
  // K_I = R_nom / R_shunt in Q8 (baked into the firmware header)
  const K_I = Math.round(N.design.motor.R_ohm / N.design.sense.r_shunt_ohm * 256);
  const G = N.design.control.nn_input_gain;
  const clamp16 = (v) => Math.max(-32768, Math.min(32767, v));
  const tdiv = (a, b) => Math.trunc(a / b);

  function vccMv(adcVref) { return tdiv(VREF_MV * Q + (adcVref >> 1), Math.max(1, adcVref)); }

  function run(raw, prevUQ) {
    const vcc = vccMv(raw.adcVref);
    const xq = new Int16Array(3);
    xq[0] = clamp16(tdiv((raw.adcA - raw.adcB) * vcc * G, VNOM_MV));
    const mag = tdiv(((raw.adcI * K_I) >> 8) * vcc * G, VNOM_MV);
    xq[1] = clamp16(prevUQ > 0 ? mag : prevUQ < 0 ? -mag : 0);
    xq[2] = clamp16(prevUQ * G);
    return { xq, vcc };
  }
  // motor voltage command (Q12 of V_NOM) -> PWM duty (Q12 of 1.0) at this VCC, saturating
  function uToDuty(uQ, vcc) {
    const d = tdiv(uQ * VNOM_MV, Math.max(1, vcc));
    return Math.max(-Q, Math.min(Q, d));
  }
  function dutyToU(dQ, vcc) { return tdiv(dQ * vcc, VNOM_MV); }
  function toFloat(xq) { return [xq[0] / Q, xq[1] / Q, xq[2] / Q]; }
  N.preproc = { run, toFloat, uToDuty, dutyToU, vccMv, Q, K_I, VNOM_MV, VREF_MV, G };
})(typeof module !== 'undefined' ? (module.exports = require('./ns.js')) : (globalThis.NUDGY = globalThis.NUDGY || {}));
