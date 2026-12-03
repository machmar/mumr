// The loco as a Three.js group, built from the design dimensions (design_data.js). Shared by the simulator
// (index.html, global THREE r128) and the mixed-reality page (mr.html, a module build), so THREE is passed in.
// Group frame: x forward (chimney end), y up, z = -left; the origin is on the floor under the body centre.
(function (N) {
  N.buildLoco = function (THREE, D, opts = {}) {
    const shadows = opts.shadows !== false;
    const L = D.body.length_mm / 1000, Wd = D.body.width_mm / 1000;
    const R = D.wheel.radius_mm / 1000, WB = D.wheel.wheelbase_mm / 1000, TR = D.wheel.track_mm / 1000;
    const loco = new THREE.Group();
    const mat = (c, r = 0.55) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
    const red = mat(0xd8452f), blue = mat(0x2f6fc8), yellow = mat(0xf2c14e), dark = mat(0x2a2d36, 0.8), cream = mat(0xf4ecd8);
    function add(geo, m, x, y, z, rot) { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); if (rot) o.rotation.set(...rot); o.castShadow = shadows; o.receiveShadow = shadows; loco.add(o); return o; }
    const chassisH = 0.024, floorGap = 0.012;
    add(new THREE.BoxGeometry(L - 0.012, chassisH, Wd - 0.012), blue, 0, floorGap + chassisH / 2 + 0.004, 0);
    const boilerR = 0.026;
    add(new THREE.CylinderGeometry(boilerR, boilerR, 0.064, 28), red, 0.018, floorGap + chassisH + boilerR, 0, [0, 0, Math.PI / 2]);
    add(new THREE.SphereGeometry(boilerR * 0.98, 24, 16, 0, Math.PI), red, 0.05, floorGap + chassisH + boilerR, 0, [0, Math.PI / 2, 0]);
    add(new THREE.BoxGeometry(0.044, 0.054, Wd - 0.016), yellow, -0.036, floorGap + chassisH + 0.027, 0);
    add(new THREE.BoxGeometry(0.056, 0.008, Wd - 0.004), blue, -0.036, floorGap + chassisH + 0.058, 0);
    add(new THREE.CylinderGeometry(0.009, 0.011, 0.026, 18), dark, 0.034, floorGap + chassisH + 2 * boilerR + 0.01, 0);
    add(new THREE.CylinderGeometry(0.014, 0.009, 0.008, 18), dark, 0.034, floorGap + chassisH + 2 * boilerR + 0.025, 0);
    add(new THREE.SphereGeometry(0.011, 16, 10), yellow, 0.002, floorGap + chassisH + 2 * boilerR + 0.004, 0);
    for (const s of [-1, 1]) {
      add(new THREE.CylinderGeometry(0.008, 0.008, 0.008, 16), dark, s * (L / 2 - 0.003), floorGap + 0.018, 0.022, [0, 0, Math.PI / 2]);
      add(new THREE.CylinderGeometry(0.008, 0.008, 0.008, 16), dark, s * (L / 2 - 0.003), floorGap + 0.018, -0.022, [0, 0, Math.PI / 2]);
      add(new THREE.BoxGeometry(0.018, 0.016, 0.003), cream, -0.036, floorGap + chassisH + 0.032, s * (Wd / 2 - 0.007));
    }
    const wheels = [];
    // the driven axle is the rear one, under the cab (design: axle_driven_x = -33 mm); its hubs are the yellow ones
    for (const [ax, driven] of [[WB / 2, false], [-WB / 2, true]]) {
      for (const s of [-1, 1]) {
        const w = new THREE.Group();
        const tyre = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.012, 32), mat(0x2a2d36, 0.95)); tyre.rotation.x = Math.PI / 2; tyre.castShadow = shadows;
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.62, R * 0.62, 0.0135, 24), driven ? yellow : cream); hub.rotation.x = Math.PI / 2;
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(R * 1.1, 0.004, 0.014), dark); spoke.position.z = 0;
        w.add(tyre, hub, spoke);
        w.position.set(ax, R, s * TR / 2);
        loco.add(w);
        wheels.push({ g: w, driven, angle: 0 });
      }
    }
    return { group: loco, wheels, R };
  };
  // Turn one wheel of the drawing by dt seconds. The driven wheels follow the motor, on the floor or off it (lifted,
  // they spin until the controller notices and stops the motor). The free wheels roll with the ground while the loco
  // stands on something; in the air nothing turns them, and they run down in about half a second.
  // w: { driven, angle, speed }; pl: { wheelSpeed, v } (m/s); R: the wheel's radius.
  N.wheelSpin = function (w, pl, onFloor, dt, R) {
    if (w.driven) w.speed = pl.wheelSpeed;
    else if (onFloor) w.speed = pl.v;
    else w.speed = (w.speed || 0) * Math.exp(-dt / 0.15);
    w.angle -= w.speed / R * dt;
    return w.angle;
  };
})(typeof module !== 'undefined' ? (module.exports = require('../core/ns.js')) : (globalThis.NUDGY = globalThis.NUDGY || {}));
