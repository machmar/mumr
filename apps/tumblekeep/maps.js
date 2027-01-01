// The maps: orange's lane drawn in the 190 x 115 frame of the maps picture (docs/superpowers/specs/2026-12-16-tumblekeep-maps.svg; x to the
// right, y down, side 0's end on the left). Blue's lane is made from it by symmetry (course.js): `rot` turns it half a turn about the middle,
// `mirror` flips it end for end, so both lanes always have the same length and shape. No THREE, no DOM.
//   A path: ['M', x, y, h?], ['L', x, y, h?], ['H', x, h?], ['V', y, h?], ['Q', cx, cy, x, y, h?], ['C', c1x, c1y, c2x, c2y, x, y, h?].
//   h: the height there as a fraction of the course's rise (1 at the start, 0 at the gate); points without one are interpolated by length.
//   round: the radius (frame units) the sharp corners of straight runs are rounded with. side: the fork's side route (it starts on the main
//   route and ends at the gate). plazas: flat open floors { x, y, w, h (frame units), z (height fraction) }. open: spots without rails, where
//   lanes meet on the level { x, y, r }. rise: its own [share of the lanes' length, most (m)] (course.js C.RISE).
//   jumps: where a lane crosses over the other it has a kick and a gap (course.js C.JUMP).
//   giant: the table's corner side 0's giant lies in (-1 or 1 along the table and across it; 0: the middle of that end), or 'gate': behind its gate, wherever that is, or 'corner': the same, kept off the table's edges; the other's is its twin.
//   grow: on a table bigger than the map's smallest its giants are bigger too, up to this many times (never stretched).
//   arches: where the columns under a lane are worn through: from one point of the picture on side 0's lane to another, or (two numbers, on a mirrored map) everything high from so far to so far from the table's middle. groves: how thick pines stand under them (0 to 1). hold: where its giant's hand carries it (the part 'arm', models/build.py).
//   ward: where on side 0's lane the barrier before the gate begins (else its last 20 cm: course.js WARD): on the spiral the mountain hides the other side's gate, so it reaches round the last corner.
//   trees: a hollow tree lies over each lane, one of three, drawn by the host for each side when the map is picked (log.js).
//   screw: a turning stone screw inside the mountain carries each new boulder up to its start (screw.js), and the mountain is hollow round it.
//   snore: its giants breathe out across the lane before their gates. dew: how far along each lane (a share of its length) a dew pool lies (both: course.js, map features).
//   mill: the round in the middle of its first plaza is a millstone that turns (course.js).
//   bridge: where on side 0's short road a crumbling bridge begins (course.js).
//   drop, belly: where on side 0's lane the road breaks off, and the middle of the stretch that lies on the giant's belly (belly.js); dropArches: its `arches` where it has them (the map features are on).
//   traps: about how far along a lane the places for the other side's traps are (shares of its length; on the fork, of its long road; course.js trapPlaces).
//   valley: how high the road is along each lane, [share of its length, share of the course's rise] (straight between them, round at each). banks: where it leans, higher on one side: [begins, is all there, begins to end, is over (shares of its length), how steep across (more than 0: the left side is higher)] (both: map features, course.js valleyRoad).
//   square: the lanes keep tight, square corners: their walls run round those cleanly (course.js squareWalls).
//   clean: how fast (u, rules.js) a boulder that is steered well and meets no block arrives at the gate (between a simulated roll with the stick and one without, 2026-12-22); cleanOff: the same with the map features off, where that is another road.
//   Every map has another last bend, and a clean run counts the same at every gate.
(function (T) {
  const MAPS = [
    { id: 's', label: 'The S', sym: 'rot', round: 10, traps: [0.3, 0.46, 0.81], clean: 1, cleanOff: 1.2, min: { l: 1.4, w: 0.7 }, giant: [-1, -1],
      valley: [[0, 1], [0.49, 0.17], [0.63, 0.49], [1, 0]], banks: [[0.17, 0.26, 0.32, 0.4, 0.42], [0.59, 0.69, 0.75, 0.845, -0.42]],      // (a dip in the middle of the table; the first and the last bend lean, their outside is higher)
      main: [['M', 15, 6], ['H', 55], ['C', 75, 6, 75, 40, 95, 40], ['C', 115, 40, 115, 78, 135, 78], ['H', 176]] },
    { id: 'crossing', label: 'The crossing', sym: 'rot', round: 10, traps: [0.54, 0.7], clean: 1, min: { l: 1.1, w: 0.55 }, jumps: true, snore: true, giant: [-1, 0], grow: 1.4,
      main: [['M', 15, 28], ['C', 55, 28, 55, 85, 95, 85], ['C', 135, 85, 135, 28, 175, 28]] },
    { id: 'switchbacks', label: 'Switchbacks', sym: 'rot', round: 12, traps: [0.3, 0.5, 0.78], clean: 1.3, min: { l: 1.2, w: 0.6 }, giant: 'gate', grow: 1.8, drop: [50, 10], belly: [116, 10],
      arches: [[11, 87, 11, 31], [50, 10, 84, 10], [97, 10, 131, 10], [146, 12, 146, 68]], dropArches: [[11, 87, 11, 31], [70, 10, 94, 10], [146, 12, 146, 68]], groves: 0.6, hold: [160, 40],
      main: [['M', 11, 100], ['V', 34], ['C', 11, 20.7, 21.7, 10, 35, 10], ['H', 136], ['C', 149.3, 10, 160, 23.4, 160, 40], ['C', 160, 56.6, 149.3, 70, 136, 70], ['H', 64]] },      // (across the table's end from the player's right, then away, one big arch and back to the player)
    { id: 'spiral', label: 'The double spiral', sym: 'rot', round: 6, traps: [0.26, 0.54, 0.78], clean: 0.8, min: { l: 1.2, w: 0.6 }, rise: [0.175, 0.6], dew: 0.4, square: true, giant: 'gate', grow: 1.5,
      screw: true, trees: true, ward: [150, 107], arches: [[80, 107, 112, 107]], groves: 0.5, hold: [41, 107],
      main: [['M', 58, 67], ['H', 152], ['V', 28], ['H', 23], ['V', 107], ['H', 182], ['V', 55]] },      // (a mountain: from the middle down to the table's ends)
    { id: 'fork', label: 'The fork', sym: 'mirror', round: 8, mill: true, bridge: [126, 83.1], traps: [0.64, 0.9], clean: 1.6, min: { l: 1.2, w: 0.6 }, giant: 'corner', grow: 1.7, arches: [[-23, 23], [29, 57]], groves: 0.45,
      main: [['M', 25, 34, 1], ['L', 70, 55.9, 0.5], ['L', 120, 80.2, 0.5], ['L', 173, 106, 0]],      // (one straight line from the start over the plaza to the gate)
      side: [['M', 25, 34, 1], ['L', 62, 34], ['L', 70, 32, 0.5], ['L', 95, 25.8, 0.5], ['L', 126, 8.5], ['H', 162], ['Q', 179, 8.5, 178, 24], ['C', 177, 38, 159.5, 44, 159, 61], ['C', 158.6, 74, 164.5, 83, 168, 93.5, 0.1], ['Q', 170.3, 101.5, 173, 106, 0]],
      plazas: [{ x: 95, y: 68.1, w: 50, h: 36, z: 0.5 }, { x: 95, y: 25.8, w: 50, h: 18, z: 0.5 }],
      open: [{ x: 95, y: 68.1, r: 34 }, { x: 95, y: 25.8, r: 26 }],
      ramp: [25, 70, 1, 0.5] },       // (one sloping floor from the start to both plazas: its left wall leads into the long road, its right wall straight to the gate)
  ];
  const byId = (id) => MAPS.find((m) => m.id === id) || MAPS[0];
  // the smallest table a map fits on with its lanes kept apart (lane and both rails)
  const minTable = (id) => byId(id).min || { l: 1.0, w: 0.5 };
  // the biggest virtual table, and the size one gets that is asked to be l x w m: whole centimetres, big enough for the map, never wider than long
  const MAX_TABLE = { l: 3, w: 1.5 }, HEIGHTS = [0.5, 1.2];      // (HEIGHTS: how low and how high its top can be)
  function tableSize(id, l, w) { const m = minTable(id), fit = (v, a, b) => Math.max(a, Math.min(b, Math.round(v * 100) / 100)); l = fit(l, m.l, MAX_TABLE.l); return { l, w: fit(w, m.w, Math.min(l, MAX_TABLE.w)) }; }

  // a path's points in frame units, each [x, y, h | undefined]; curves sampled every `step` frame units, sharp corners rounded
  function samplePath(cmds, round = 0, step = 3) {
    const out = [];
    let x = 0, y = 0;
    const push = (px, py, h) => out.push([px, py, h]);
    for (const c of cmds) {
      const t = c[0];
      if (t === 'M') { x = c[1]; y = c[2]; push(x, y, c[3]); }
      else if (t === 'L') { x = c[1]; y = c[2]; push(x, y, c[3]); }
      else if (t === 'H') { x = c[1]; push(x, y, c[2]); }
      else if (t === 'V') { y = c[1]; push(x, y, c[2]); }
      else if (t === 'Q' || t === 'C') {
        const P = t === 'Q' ? [[x, y], [c[1], c[2]], [c[3], c[4]]] : [[x, y], [c[1], c[2]], [c[3], c[4]], [c[5], c[6]]];
        const h = c[t === 'Q' ? 5 : 7], end = P[P.length - 1], n = Math.max(2, Math.ceil(Math.hypot(end[0] - x, end[1] - y) * 1.3 / step));
        for (let i = 1; i <= n; i++) {
          const s = i / n, u = 1 - s;
          const b = t === 'Q' ? [u * u * P[0][0] + 2 * u * s * P[1][0] + s * s * P[2][0], u * u * P[0][1] + 2 * u * s * P[1][1] + s * s * P[2][1]]
            : [u * u * u * P[0][0] + 3 * u * u * s * P[1][0] + 3 * u * s * s * P[2][0] + s * s * s * P[3][0], u * u * u * P[0][1] + 3 * u * u * s * P[1][1] + 3 * u * s * s * P[2][1] + s * s * s * P[3][1]];
          push(b[0], b[1], i === n ? h : undefined);
        }
        x = end[0]; y = end[1];
      }
    }
    return round > 0 ? roundCorners(out, round, step) : out;
  }
  // a sharp corner (more than 20 degrees) becomes a curve of radius about r, as a quadratic through the corner
  function roundCorners(pts, r, step) {
    const out = [pts[0]];
    for (let i = 1; i < pts.length - 1; i++) {
      const a = pts[i - 1], b = pts[i], c = pts[i + 1];
      const d1 = [b[0] - a[0], b[1] - a[1]], d2 = [c[0] - b[0], c[1] - b[1]], l1 = Math.hypot(...d1), l2 = Math.hypot(...d2);
      const turn = l1 && l2 ? Math.acos(Math.max(-1, Math.min(1, (d1[0] * d2[0] + d1[1] * d2[1]) / (l1 * l2)))) : 0;
      if (turn < 0.35 || l1 < 1e-6 || l2 < 1e-6) { out.push(b); continue; }
      const k = Math.min(r, l1 / 2, l2 / 2), p0 = [b[0] - (d1[0] / l1) * k, b[1] - (d1[1] / l1) * k], p2 = [b[0] + (d2[0] / l2) * k, b[1] + (d2[1] / l2) * k];
      const n = Math.max(3, Math.ceil((k * turn) / step) + 1);
      for (let j = 0; j <= n; j++) { const s = j / n, u = 1 - s; out.push([u * u * p0[0] + 2 * u * s * b[0] + s * s * p2[0], u * u * p0[1] + 2 * u * s * b[1] + s * s * p2[1], j === Math.floor(n / 2) ? b[2] : undefined]); }
    }
    out.push(pts[pts.length - 1]);
    return out;
  }

  Object.assign(T, { MAPS, mapById: byId, minTable, MAX_TABLE, HEIGHTS, tableSize, samplePath });
})(typeof module !== 'undefined' ? module.exports : (globalThis.TUMBLE = globalThis.TUMBLE || {}));
