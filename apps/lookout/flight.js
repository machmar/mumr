// House frame <-> common frame, the garden the core is given, and the bending of flight paths round walls and heads (DESIGN.md 9.3).
// No THREE and no DOM. Everything the core says is in ITS frame ("house frame": the pole at the origin, X to the viewer's right, Y up, the open
// front towards +Z, metres); everything in the room is in the COMMON frame (x, y on the floor, z up). `F` turns one into the other:
//   common heading of the feeder's front = pose.yaw (a direction (cos yaw, sin yaw)), the feeder stands on the floor at (pose.x, pose.y).
//   forward = Z, left = X, up = Y: so house (X, Y, Z) -> common (x + Z cos - X sin, y + Z sin + X cos, Y).
//   A bird's heading in the core (yaw 0 = facing +Z) becomes the common heading pose.yaw + yaw.
// Never put anything in the room with the core's numbers directly, and never hand the core a room number: always through F.
(function (K) {
  const TAU = Math.PI * 2;
  const wrap = (a) => { a %= TAU; return a < 0 ? a + TAU : a; };

  function makeF(pose) {
    const p = { x: +pose.x || 0, y: +pose.y || 0, yaw: +pose.yaw || 0 }, c = Math.cos(p.yaw), s = Math.sin(p.yaw);
    return {
      pose: p,
      toCommon: (h, out = [0, 0, 0]) => { const X = h[0], Y = h[1], Z = h[2]; out[0] = p.x + Z * c - X * s; out[1] = p.y + Z * s + X * c; out[2] = Y; return out; },
      toHouse: (w, out = [0, 0, 0]) => { const dx = w[0] - p.x, dy = w[1] - p.y; out[0] = -dx * s + dy * c; out[1] = w[2]; out[2] = dx * c + dy * s; return out; },
      heading: (coreYaw) => wrap(p.yaw + coreYaw),
      coreYaw: (heading) => wrap(heading - p.yaw),
    };
  }

  // ---- the waiting branch (props3d.js waitingBranch, DESIGN.md 4.3)
  // The branch is a THREE group in the common group: position (x, 0, -y), rotation.y = yaw. Its tips are points in the group's own frame
  // (x, y up, z): branch.js has the 16 of waitingBranch(seed 11).
  function branchTips(pose, local, out = []) {
    const c = Math.cos(pose.yaw || 0), s = Math.sin(pose.yaw || 0);
    for (let i = 0; i < local.length; i++) {
      const [lx, ly, lz] = local[i];
      const X = lx * c + lz * s + pose.x, Z = -lx * s + lz * c - pose.y;          // THREE world (X, ly, Z)
      const o = out[i] || (out[i] = [0, 0, 0]);
      o[0] = X; o[1] = -Z; o[2] = ly;                                              // common (x, y, z up)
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
    for (let i = 0; i < n; i++) { const a = pose.yaw + i * TAU / n; out.push([pose.x + 0.17 * Math.cos(a), pose.y + 0.17 * Math.sin(a), 0.5 + 0.07 * (i % 3)]); }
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
    return { tree: { base: h([o.branch.x, o.branch.y, 0]), branches: tips }, exits: exitsFor(win).map(h), bush: { base: h([o.branch.x, o.branch.y, 0]), branches: bushPoints(o.branch).map(h) } };
  }
  // write it into the core's L.GARDEN IN PLACE (the arrays are the core's and its birds look them up by value or identity: a bird already on its way
  // keeps its own copy of where it is going). Add L.setGarden to Project4's core and this goes away (open item).
  function inject(L, g) {
    const G = L.GARDEN, put = (dst, src) => { dst.splice(0, dst.length, ...src.map((v) => v.slice())); };
    put(G.TREE.branches, g.tree.branches); for (let i = 0; i < 3; i++) G.TREE.base[i] = g.tree.base[i];
    put(G.EXITS, g.exits);
    put(G.BUSH.branches, g.bush.branches); for (let i = 0; i < 3; i++) G.BUSH.base[i] = g.bush.base[i];
    return G;
  }

  // ---- walls and heads
  // A room box is { cx, cy, hx, hy, z0, z1, ang, kind } (room.js boxes). pushOut moves a point out of any box grown by `margin` (the nearest way out,
  // along the box's own axes) and out of a sphere of `headR` round each head [x, y, z]. Pure: returns the new point in `out`.
  function pushOut(p, boxes, heads, opts = {}, out = [0, 0, 0]) {
    const mw = opts.margin ?? 0.25, mo = opts.marginOther ?? 0.12, hr = opts.headR ?? 0.6;
    let x = p[0], y = p[1], z = p[2];
    for (const b of boxes || []) {
      const m = b.kind === 'wall' ? mw : mo, c = Math.cos(b.ang || 0), s = Math.sin(b.ang || 0);
      const dx = x - b.cx, dy = y - b.cy, u = dx * c + dy * s, v = -dx * s + dy * c;       // the point in the box's frame
      const ex = b.hx + m, ey = b.hy + m, z0 = b.z0 - m, z1 = b.z1 + m;
      if (Math.abs(u) >= ex || Math.abs(v) >= ey || z <= z0 || z >= z1) continue;          // outside the grown box
      const du = ex - Math.abs(u), dv = ey - Math.abs(v), dz = Math.min(z - z0, z1 - z);
      if (du <= dv && du <= dz) { const nu = (u >= 0 ? 1 : -1) * ex; x = b.cx + nu * c - v * s; y = b.cy + nu * s + v * c; }
      else if (dv <= dz) { const nv = (v >= 0 ? 1 : -1) * ey; x = b.cx + u * c - nv * s; y = b.cy + u * s + nv * c; }
      else z = z - z0 < z1 - z ? z0 : z1;
    }
    for (const h of heads || []) {
      const dx = x - h[0], dy = y - h[1], dz = z - h[2], d = Math.hypot(dx, dy, dz);
      if (d >= hr) continue;
      if (d < 1e-6) { x += hr; continue; }
      const k = hr / d; x = h[0] + dx * k; y = h[1] + dy * k; z = h[2] + dz * k;
    }
    out[0] = x; out[1] = y; out[2] = z;
    return out;
  }
  // A path (a list of points) bent out of walls and heads, then re-smoothed with a 3-point average (twice) so that the bend has no corners; the first
  // and last points stay where they are.
  function bendPath(points, boxes, heads, opts = {}) {
    const q = points.map((p) => pushOut(p, boxes, heads, opts));
    for (let pass = 0; pass < (opts.smooth ?? 2); pass++) {
      const r = q.map((p) => p.slice());
      for (let i = 1; i < q.length - 1; i++) for (let k = 0; k < 3; k++) r[i][k] = (q[i - 1][k] + q[i][k] + q[i + 1][k]) / 3;
      for (let i = 0; i < q.length; i++) q[i] = r[i];
    }
    if (q.length) { q[0] = points[0].slice(); q[q.length - 1] = points[points.length - 1].slice(); }
    return q;
  }
  // The same for a bird, one step at a time: it keeps an OFFSET (what the push moved it by) that follows the wanted push at `rate` of the way a
  // step, so the bend is smooth and has no memory of the path. `weight` 0..1 fades the offset out as a bird comes in to land. Allocation-free.
  class Avoider {
    constructor(opts = {}) { this.opts = opts; this.rate = opts.rate ?? 1; this.off = new Map(); this._p = [0, 0, 0]; this._q = [0, 0, 0]; this.seen = new Set(); }
    // p: the bird's wanted point in the common frame (modified in place and returned)
    bend(id, p, boxes, heads, weight = 1) {
      let o = this.off.get(id);
      if (!o) this.off.set(id, o = [0, 0, 0]);
      this.seen.add(id);
      const q = pushOut(p, boxes, heads, this.opts, this._q);
      for (let k = 0; k < 3; k++) o[k] += ((q[k] - p[k]) - o[k]) * this.rate;
      for (let k = 0; k < 3; k++) p[k] += o[k] * weight;
      return p;
    }
    free(id) { this.off.delete(id); }
    // call after a step: forget the birds that were not bent in it
    sweep() { for (const id of [...this.off.keys()]) if (!this.seen.has(id)) this.off.delete(id); this.seen.clear(); }
  }

  Object.assign(K, { makeF, branchTips, defaultBranch, bushPoints, exitsFor, defaultWindow, garden, inject, pushOut, bendPath, Avoider, BRANCH_BEHIND_LEFT });
})(typeof module !== 'undefined' ? module.exports : (globalThis.LK = globalThis.LK || {}));
