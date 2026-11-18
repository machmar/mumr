// House frame <-> common frame and the garden the simulator's host is given (LOOKOUT_GARDEN, then { op: 'garden' }): the branch's tips and the window's exits in the house frame.
// No THREE and no DOM. Everything the core says is in ITS frame ("house frame": the pole at the origin, X to the viewer's right, Y up, the open
// front towards +Z, metres); everything in the room is in the COMMON frame (x, y on the floor, z up). `F` turns one into the other:
//   common heading of the feeder's front = pose.yaw (a direction (cos yaw, sin yaw)), the feeder stands on the floor at (pose.x, pose.y).
//   forward = Z, left = X, up = Y: so house (X, Y, Z) -> common (x + Z cos - X sin, y + Z sin + X cos, Y).
// The pages never map a bird: they draw the simulator's scene inside one group at the feeder's pose (that group is F). Only the garden goes through F.
(function (K) {
  const TAU = Math.PI * 2;

  function makeF(pose) {
    const p = { x: +pose.x || 0, y: +pose.y || 0, yaw: +pose.yaw || 0, z: +pose.z || 0 }, c = Math.cos(p.yaw), s = Math.sin(p.yaw);      // (z: lifted off the floor)
    return {
      pose: p,
      toCommon: (h, out = [0, 0, 0]) => { const X = h[0], Y = h[1], Z = h[2]; out[0] = p.x + Z * c - X * s; out[1] = p.y + Z * s + X * c; out[2] = Y + p.z; return out; },
      toHouse: (w, out = [0, 0, 0]) => { const dx = w[0] - p.x, dy = w[1] - p.y; out[0] = -dx * s + dy * c; out[1] = w[2] - p.z; out[2] = dx * c + dy * s; return out; },
    };
  }

  // ---- the waiting branch (props3d.js waitingBranch, DESIGN.md 4.3)
  // The branch is a THREE group in the common group: position (x, 0, -y), rotation.y = yaw. Its tips are points in the group's own frame
  // (x, y up, z): branch.js has the 16 of waitingBranch(seed 11).
  function branchTips(pose, local, out = []) {
    const c = Math.cos(pose.yaw || 0), s = Math.sin(pose.yaw || 0), z = pose.z || 0;
    for (let i = 0; i < local.length; i++) {
      const [lx, ly, lz] = local[i];
      const X = lx * c + lz * s + pose.x, Z = -lx * s + lz * c - pose.y;          // THREE world (X, ly, Z)
      const o = out[i] || (out[i] = [0, 0, 0]);
      o[0] = X; o[1] = -Z; o[2] = ly + z;                                            // common (x, y, z up)
    }
    out.length = local.length;
    return out;
  }
  // with no window marked (phase 2): 1.8 m behind and to the left of the feeder, as the look-dev page has it
  const BRANCH_BEHIND_LEFT = [-1.75, 0, -1.75];
  function defaultBranch(feeder) { const f = makeF(feeder), p = f.toCommon(BRANCH_BEHIND_LEFT); return { x: p[0], y: p[1], yaw: feeder.yaw }; }
  // the vase's mouth is at 0.45 m: six points round its rim where birds drop to pick up spilt seed (the core's BUSH)
  function bushPoints(pose, n = 6) {
    const out = [];
    for (let i = 0; i < n; i++) { const a = pose.yaw + i * TAU / n; out.push([pose.x + 0.17 * Math.cos(a), pose.y + 0.17 * Math.sin(a), (pose.z || 0) + 0.5 + 0.07 * (i % 3)]); }
    return out;
  }
  // five points 3 m outside the window (or the portal), spread +-40 degrees, round a little in height.
  // win: { x, y (the middle of the opening on the floor plan), nx, ny (the way out, a unit vector), h (the height of its middle) }
  const SPREAD = [-40, -20, 0, 20, 40], RISE = [0.1, 0.6, 0.0, 0.5, 0.2];
  function exitsFor(win, dist = 3) {
    const base = Math.atan2(win.ny, win.nx);
    return SPREAD.map((deg, i) => { const a = base + deg * Math.PI / 180; return [win.x + dist * Math.cos(a), win.y + dist * Math.sin(a), Math.max(0.8, (win.h || 1.5) + RISE[i])]; });
  }
  // no window marked and no scan: a gate 3 m behind the feeder (the side opposite to where it faces), so that birds come from behind it
  function defaultWindow(feeder) { const c = Math.cos(feeder.yaw), s = Math.sin(feeder.yaw); return { x: feeder.x - 3 * c, y: feeder.y - 3 * s, nx: -c, ny: -s, h: 1.6 }; }

  // the garden of the core in house coordinates, from shared things in the common frame:
  //   { feeder: {x, y, yaw}, branch: {x, y, yaw}, tips: the branch's tips in its own frame, win: window (or null for the default gate) }
  function garden(o) {
    const F = makeF(o.feeder), h = (p) => F.toHouse(p);
    const win = o.win || defaultWindow(o.feeder);
    const tips = branchTips(o.branch, o.tips).map(h);
    const base = h([o.branch.x, o.branch.y, o.branch.z || 0]);
    return { tree: { base, branches: tips }, exits: exitsFor(win).map(h), bush: { base, branches: bushPoints(o.branch).map(h) } };
  }
  Object.assign(K, { makeF, branchTips, defaultBranch, bushPoints, exitsFor, defaultWindow, garden, BRANCH_BEHIND_LEFT });
})(typeof module !== 'undefined' ? module.exports : (globalThis.LK = globalThis.LK || {}));
