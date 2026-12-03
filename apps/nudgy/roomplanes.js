// The server's room (engine room.js: { planes: [{ l, v, p: [[x, y, h], ...] }] }, corners on the floor plan, h above the floor) as the
// XR planes Nudgy's Room takes (Project2 room.js setPlanes: { matrix (column-major, local Y = the plane's normal), polygon [{ x, z }],
// orientation, label }, XR frame, the floor at y 0). So the loco crashes into and rides on the same room for every player (spec 6.4).
// The server's room has planes only: Nudgy's mesh obstacles (one headset's own mesh) are not part of it. No THREE and no DOM.
(function (A) {
  const toXr = (c) => [c[0], c[2], -c[1]];            // floor plan (x, y, h) -> XR (X, Y up, Z towards you)
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const mat = (X, Y, Z, T) => [X[0], X[1], X[2], 0, Y[0], Y[1], Y[2], 0, Z[0], Z[1], Z[2], 0, T[0], T[1], T[2], 1];

  // the room's middle (XR), so that a wall's normal faces into the room as a headset reports it: the floors' corners, else every corner
  function middle(planes) {
    const pick = planes.filter((q) => q.l === 'floor');
    const pts = (pick.length ? pick : planes).flatMap((q) => q.p);
    if (!pts.length) return [0, 0, 0];
    const s = pts.reduce((a, c) => [a[0] + c[0], a[1] + c[1]], [0, 0]);
    return toXr([s[0] / pts.length, s[1] / pts.length, 0]);
  }

  function roomPlanes(local) {
    const planes = (local && Array.isArray(local.planes) ? local.planes : []).filter((q) => Array.isArray(q.p) && q.p.length >= 3);
    const C = middle(planes), out = [];
    for (const q of planes) {
      const P = q.p.map(toXr);
      if (!q.v) {
        // its own axes: X along its longest edge, Y up, Z = X x Y (Nudgy fits a box square to these: XR's axes would turn every top
        // to the headset's angle and grow it to its corners, Marek's run 2026-12-03)
        const h = q.p.reduce((a, c) => a + c[2], 0) / q.p.length;
        let best = 0, d = [1, 0];
        for (let i = 0; i < P.length; i++) {
          const b = P[(i + 1) % P.length], dx = b[0] - P[i][0], dz = b[2] - P[i][2], l = Math.hypot(dx, dz);
          if (l > best) { best = l; d = [dx / l, dz / l]; }
        }
        const X = [d[0], 0, d[1]], Z = [-d[1], 0, d[0]], T = [P.reduce((a, p) => a + p[0], 0) / P.length, h, P.reduce((a, p) => a + p[2], 0) / P.length];
        out.push({ matrix: mat(X, [0, 1, 0], Z, T), polygon: P.map((p) => { const r = sub(p, T); return { x: dot(r, X), z: dot(r, Z) }; }), orientation: 'horizontal', label: q.l });
        continue;
      }
      // upright: X along the plane (its two corners farthest apart on the floor), Y its normal on the floor, Z = X x Y (up)
      let best = 0, d = [1, 0];
      for (let i = 0; i < P.length; i++) for (let k = i + 1; k < P.length; k++) {
        const dx = P[k][0] - P[i][0], dz = P[k][2] - P[i][2], l = Math.hypot(dx, dz);
        if (l > best) { best = l; d = [dx / l, dz / l]; }
      }
      if (!(best > 1e-6)) continue;
      let X = [d[0], 0, d[1]], Y = [d[1], 0, -d[0]];
      const T = P[0];
      if (dot(sub(C, T), Y) < 0) { X = X.map((v) => -v); Y = Y.map((v) => -v); }     // (both flipped: Z stays up)
      const Z = [0, 1, 0];
      out.push({ matrix: mat(X, Y, Z, T), polygon: P.map((p) => { const r = sub(p, T); return { x: dot(r, X), z: dot(r, Z) }; }), orientation: 'vertical', label: q.l });
    }
    return out;
  }

  A.roomPlanes = roomPlanes;
  if (typeof module !== 'undefined') module.exports = { roomPlanes };
})(typeof module !== 'undefined' ? {} : (globalThis.NUDGY_APP = globalThis.NUDGY_APP || {}));
