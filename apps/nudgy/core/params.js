// Plant parameters: nominal values from design_data.js (geometry.py) and per-episode domain randomisation.
// Randomisation ranges are engineering estimates (EST) and are documented in docs/behaviour.md.
(function (N) {
  // Floor surfaces for the TPE wheels. mu: tyre-floor friction, crr: rolling resistance coefficient. EST
  // (hard ABS wheels would be ~0.3-0.45 on tiles, too little to back-drive the motor when pushed; see behaviour.md).
  N.FLOORS = {
    tiles:    { mu: 0.65, crr: 0.012, color: '#d9d4c7' },
    wood:     { mu: 0.70, crr: 0.015, color: '#b88a5a' },
    laminate: { mu: 0.65, crr: 0.013, color: '#c9a77c' },
    carpet:   { mu: 0.90, crr: 0.060, color: '#7b8fa6' },
    rug:      { mu: 0.85, crr: 0.100, color: '#a65e5e' },
  };

  function nominal(floorName = 'wood') {
    const d = N.design;
    const fl = N.FLOORS[floorName];
    return {
      g: 9.81,
      m: d.body.mass_kg,
      L: d.body.length_mm / 1000,
      W: d.body.width_mm / 1000,
      H: d.body.height_mm / 1000,
      r: d.wheel.radius_mm / 1000,
      track: d.wheel.track_mm / 1000,
      wb: d.wheel.wheelbase_mm / 1000,
      fracDriven: d.wheel.driven_axle_load_frac,
      xDriven: d.layout.axle_driven_x / 1000,   // the driven axle is the rear one, under the cab
      Jw: d.wheel.inertia_kgm2,
      Ng: d.gear.ratio,
      eta: d.gear.efficiency,
      gearFric: d.gear.friction_motor_Nm,
      Jg: d.gear.inertia_motor_kgm2,
      R: d.motor.R_ohm,
      Lm: d.motor.L_H,
      Ke: d.motor.Ke_Vs_per_rad,
      Kt: d.motor.Ke_Vs_per_rad,
      motFricC: d.motor.friction_coulomb_Nm,
      motVisc: d.motor.friction_viscous_Nms,
      Jm: d.motor.inertia_kgm2,
      rippleFrac: d.motor.ripple_frac,
      ripplePerRev: d.motor.ripple_per_rev,
      cells: d.battery.cells,
      vocCell: d.battery.voc_fresh_V,
      rIntCell: d.battery.r_int_fresh_ohm,
      rShunt: d.sense.r_shunt_ohm,
      ronN: d.sense.fet_ron_n_ohm,
      ronP: d.sense.fet_ron_p_ohm,
      ronRev: d.sense.fet_ron_rev_ohm,
      diodeV: d.sense.diode_V,
      adcBits: d.sense.adc_bits,
      adcNoise: d.sense.adc_noise_lsb,
      adcOffset: 0,        // LSB, per-unit offset (randomised)
      shuntGainErr: 1,     // shunt tolerance (randomised)
      vrefint: d.sense.vrefint_V, // actual VREFINT of this unit (1.17-1.23 V, randomised)
      floorName,
      mu: fl.mu,
      crr: fl.crr,
    };
  }

  // Domain randomisation. `rng` is a NUDGY.rng. Options can pin values (e.g. {floor:'tiles', vocCell:1.5}).
  function randomize(rng, opts = {}) {
    const floorName = opts.floor || rng.pick(Object.keys(N.FLOORS));
    const P = nominal(floorName);
    const f = (lo, hi) => rng.uniform(lo, hi);
    P.R *= f(0.85, 1.20);
    P.Ke *= f(0.88, 1.12);
    P.Kt = P.Ke * f(0.95, 1.0);
    P.Lm *= f(0.6, 1.6);
    P.motFricC *= f(0.6, 1.6);
    P.motVisc *= f(0.6, 1.6);
    P.Jm *= f(0.6, 1.6);
    P.gearFric *= f(0.5, 2.0);
    P.Jg *= f(0.5, 2.0);
    P.eta = f(0.6, 0.85);
    P.m *= f(0.90, 1.15);
    P.Jw *= f(0.7, 1.3);
    P.fracDriven = P.fracDriven * f(0.85, 1.08);   // 0.56-0.71 around the CAD value
    P.rippleFrac = f(0.02, 0.10);
    P.adcNoise = f(0.8, 3.0);
    P.adcOffset = rng.normal(0, 1.5);
    P.shuntGainErr = f(0.95, 1.05);  // 1 % shunt + layout + ADC gain (EST)
    P.vrefint = f(1.17, 1.23);        // datasheet spread; the firmware assumes 1.20 V
    // floor: base surface +- spread (dirt, texture, tread wear)
    P.mu *= f(0.75, 1.2);
    P.crr *= f(0.7, 1.5);
    // battery state of charge: Voc per cell 1.05..1.60 V, internal resistance rises as it empties
    const soc = opts.soc !== undefined ? opts.soc : rng.uniform(0, 1);
    P.vocCell = 1.05 + 0.55 * soc;
    P.rIntCell = N.design.battery.r_int_end_ohm + (N.design.battery.r_int_fresh_ohm - N.design.battery.r_int_end_ohm) * soc;
    P.rIntCell *= f(0.8, 1.3);
    if (opts.vocCell) P.vocCell = opts.vocCell;
    if (opts.Ng) P.Ng = opts.Ng;
    return P;
  }

  N.params = { nominal, randomize };
})(typeof module !== 'undefined' ? (module.exports = require('./ns.js')) : (globalThis.NUDGY = globalThis.NUDGY || {}));
