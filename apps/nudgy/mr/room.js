// Room model for the mixed-reality page: WebXR planes, the room mesh and hand-drawn marks -> the plant's obstacles
// (oriented boxes) and floor patches. No THREE and no DOM. plant.js is used as it is.
//
// Frames: XR (X right, Y up, Z towards the user at the session start) <-> sim (x, y on the floor, z up):
//   sim = (X, -Z, Y - floorY), the simulator's own mapping. Matrices are column-major, as XRRigidTransform.matrix.
(function (N) {
  const WALL_T = 0.10;             // m, thickness given to a wall plane, behind the plane
  const BODY_TOP = 0.09;           // m, anything that starts higher than this is above the loco (H = 86 mm)
  const MESH_BAND = [0.025, 0.09]; // m above the floor: the slice of the room mesh that can stop the loco.
                                   // The lower limit keeps floor noise out; lower things (door sills) are marked by hand.
  const CELL = 0.02;               // m, grid for the mesh slice
  const HASH = 0.25;               // m, broad-phase cell
  // Friction of the loco's shell against whatever it runs into: walls, furniture, marked boxes, the room mesh.
  // EST (ABS on a painted wall or on laminate). With 0.25 the loco slides along a wall it meets at up to about 30
  // degrees and stops at steeper ones; it was 0.4 to 0.5, which stalled it from about 25 degrees.
  const ROOM_MU = 0.25;
  // Pieces of wall that lie in one line (see alignWalls): how far off the line an end may be, the gap between two
  // pieces along it, and how far a lined-up piece is lengthened so that its end is behind its neighbour.
  const ALIGN = { off: 0.03, gap: 0.30, over: 0.05 };

  // Doorways. The headset (the Quest 3's room scan in particular) gives each room its own floor and walls, and a
  // doorway as a vertical plane of its own, labelled "door", lying in a wall. Such a plane is not an obstacle: it
  // is where the walls and the floor's fence are open, so the loco drives from one room into the next.
  const DOOR = {
    off: 0.40,      // m: a wall or fence piece this near a doorway's plane (and parallel to it) is cut open there
    par: 0.25,      // sine of the largest angle between the two that still counts as parallel (about 15 degrees)
    trim: 0.01,     // m: the opening is this much narrower than the plane on each side (the frame)
    depth: 0.25,    // m: how thick the wall is taken to be when only one side of the doorway is known
    pair: 0.60,     // m: two doorway planes whose middles are this near are the two sides of one doorway
    jamb: 0.02,     // m: half the thickness of the posts that close the wall's inside at both sides of the opening
    apron: 0.35,    // m: the floor counts as floor this far to both sides of the doorway (no floor outline covers the sill)
  };
  const isDoor = (plane) => /door|invisible/.test(String(plane.label || '').toLowerCase());

  const xrToSim = (p, floorY = 0) => [p[0], -p[2], p[1] - floorY];
  const simToXr = (p, floorY = 0) => [p[0], p[2] + floorY, -p[1]];
  const mulPoint = (m, x, y, z) => [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
  const label = (p) => String(p.label || '').toLowerCase();

  // XR height of the floor from the planes, or null when no plane is labelled as the floor.
  function floorHeight(planes) {
    let y = null;
    for (const p of planes || []) if (label(p) === 'floor') y = y === null ? p.matrix[13] : Math.min(y, p.matrix[13]);
    return y;
  }

  // Which side of a vertical plane the room is on: +1 the side its normal (nx, ny) points to, -1 the other.
  // (mx, my): a point of the plane. With floor outlines (opts.floors) it is the side that has floor under it; with
  // one room, or when that does not decide, the side opts.inside is on.
  function roomSide(mx, my, nx, ny, opts) {
    const fl = opts.floors;
    if (fl && fl.length) {
      const a = fl.some((f) => inPoly(f, mx + nx * 0.15, my + ny * 0.15)), b = fl.some((f) => inPoly(f, mx - nx * 0.15, my - ny * 0.15));
      if (a !== b) return a ? 1 : -1;
    }
    const ins = opts.inside || [0, 0];
    return ((ins[0] - mx) * nx + (ins[1] - my) * ny) >= 0 ? 1 : -1;
  }

  // A doorway from its plane, or null: { cx, cy (its middle on the floor), tx, ty (along it), nx, ny (its normal),
  // half (half its width), top }. A "door" plane that does not come down to the floor is not a way through.
  function planeToDoor(plane, opts = {}) {
    if (!isDoor(plane) || !plane.polygon || plane.polygon.length < 3) return null;
    const m = plane.matrix, floorY = opts.floorY || 0, n = [m[4], -m[6], m[5]], nl = Math.hypot(n[0], n[1]);
    if (nl < 1e-6 || Math.abs(n[2]) >= 0.7) return null;
    const nx = n[0] / nl, ny = n[1] / nl, tx = -ny, ty = nx, o = xrToSim([m[12], m[13], m[14]], floorY);
    let u0 = Infinity, u1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const q of plane.polygon) {
      const p = xrToSim(mulPoint(m, q.x, 0, q.z), floorY), u = (p[0] - o[0]) * tx + (p[1] - o[1]) * ty;
      u0 = Math.min(u0, u); u1 = Math.max(u1, u); z0 = Math.min(z0, p[2]); z1 = Math.max(z1, p[2]);
    }
    if (z0 > 0.30 || u1 - u0 < 0.3) return null;
    const uc = (u0 + u1) / 2;
    return { cx: o[0] + tx * uc, cy: o[1] + ty * uc, tx, ty, nx, ny, half: (u1 - u0) / 2, top: z1 };
  }

  // Cut the doorways out of walls and fence pieces. list: boxes (changed pieces are replaced by their parts).
  // Returns { boxes, cut }: cut = how many pieces were opened.
  function cutOpenings(list, doors) {
    let cut = 0;
    const out = [];
    for (const b of list) {
      if (b.nx === undefined || !doors.length) { out.push(b); continue; }
      const bx = Math.cos(b.ang || 0), by = Math.sin(b.ang || 0);
      let parts = [[-b.hx, b.hx]], hit = false;
      for (const d of doors) {
        if (Math.abs(bx * d.ty - by * d.tx) > DOOR.par) continue;                       // not along the same line
        const rx = d.cx - b.cx, ry = d.cy - b.cy, along = rx * bx + ry * by, off = -rx * by + ry * bx;
        if (Math.abs(off) > DOOR.off) continue;
        const a0 = along - d.half + DOOR.trim, a1 = along + d.half - DOOR.trim, next = [];
        for (const [p0, p1] of parts) {
          if (a1 <= p0 || a0 >= p1) { next.push([p0, p1]); continue; }
          hit = true;
          if (a0 - p0 > 0.02) next.push([p0, a0]);
          if (p1 - a1 > 0.02) next.push([a1, p1]);
        }
        parts = next;
      }
      if (!hit) { out.push(b); continue; }
      cut++;
      for (const [p0, p1] of parts) { const mid = (p0 + p1) / 2; out.push(Object.assign({}, b, { cx: b.cx + bx * mid, cy: b.cy + by * mid, hx: (p1 - p0) / 2 })); }
    }
    return { boxes: out, cut };
  }

  // The inside of each doorway: which way it leads and how deep the wall is there (from its other side's plane, when
  // the next room reported one), the two posts that close the wall's inside, and the strip of floor through it.
  // Returns { ways: [{ cx, cy, tx, ty, half, top, dx, dy (the way through, from its plane), depth }], jambs, sills }.
  function doorways(doors, opts = {}) {
    const ways = [], jambs = [], sills = [], used = new Set();
    doors.forEach((d, i) => {
      if (used.has(i)) return;
      // the way through leads away from the room this plane belongs to
      const sd = roomSide(d.cx, d.cy, d.nx, d.ny, opts);
      let dx = -sd * d.nx, dy = -sd * d.ny, depth = DOOR.depth;
      for (let j = i + 1; j < doors.length; j++) {
        const e = doors[j];
        if (used.has(j) || Math.hypot(e.cx - d.cx, e.cy - d.cy) > DOOR.pair || Math.abs(d.tx * e.ty - d.ty * e.tx) > DOOR.par) continue;
        const gap = (e.cx - d.cx) * d.nx + (e.cy - d.cy) * d.ny;                        // its other side: the wall is that thick
        used.add(j);
        if (Math.abs(gap) > 0.01) { depth = Math.abs(gap); dx = Math.sign(gap) * d.nx; dy = Math.sign(gap) * d.ny; }
        break;
      }
      ways.push({ cx: d.cx, cy: d.cy, tx: d.tx, ty: d.ty, half: d.half, top: d.top, dx, dy, depth });
      for (const sg of [-1, 1]) {
        const ex = d.cx + d.tx * sg * (d.half + DOOR.jamb), ey = d.cy + d.ty * sg * (d.half + DOOR.jamb);
        jambs.push({ cx: ex + dx * depth / 2, cy: ey + dy * depth / 2, hx: depth / 2 + 0.05, hy: DOOR.jamb, ang: Math.atan2(dy, dx), hz: d.top, k: 4000, c: 15, mu: ROOM_MU, kind: 'wall', label: 'door post' });
      }
      const f0 = -DOOR.apron, f1 = depth + DOOR.apron;
      sills.push([[-1, f0], [1, f0], [1, f1], [-1, f1]].map(([sg, f]) => [d.cx + d.tx * sg * d.half + dx * f, d.cy + d.ty * sg * d.half + dy * f]));
    });
    return { ways, jambs, sills };
  }

  // plane: { matrix, polygon: [{x, z}], orientation?: 'horizontal'|'vertical', label? }
  // opts:  { floorY, inside: [x, y] (a point inside the room, sim frame), floors: [[[x, y], ...]] (the rooms' floor
  //          outlines, when there are several rooms), tablesSolid }
  function planeToObstacle(plane, opts = {}) {
    const m = plane.matrix, floorY = opts.floorY || 0;
    if (!plane.polygon || plane.polygon.length < 3) return null;
    const n = [m[4], -m[6], m[5]];                       // the plane's normal (its +Y axis) in the sim frame
    const vertical = plane.orientation ? plane.orientation === 'vertical' : Math.abs(n[2]) < 0.7;
    const o = xrToSim([m[12], m[13], m[14]], floorY);
    const pts = plane.polygon.map((q) => xrToSim(mulPoint(m, q.x, 0, q.z), floorY));
    const lb = label(plane);
    if (vertical) {
      const nl = Math.hypot(n[0], n[1]);
      if (nl < 1e-6) return null;
      const nx = n[0] / nl, ny = n[1] / nl, tx = -ny, ty = nx;
      let u0 = Infinity, u1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (const p of pts) {
        const u = (p[0] - o[0]) * tx + (p[1] - o[1]) * ty;
        u0 = Math.min(u0, u); u1 = Math.max(u1, u); z0 = Math.min(z0, p[2]); z1 = Math.max(z1, p[2]);
      }
      if (z0 > BODY_TOP) return null;                    // a window, a picture: the loco passes under it
      if (isDoor(plane)) return null;                    // a doorway is an opening, not a wall (see cutOpenings)
      const uc = (u0 + u1) / 2;
      const side = -roomSide(o[0] + tx * uc, o[1] + ty * uc, nx, ny, opts);       // the box goes on the far side from its room
      return { cx: o[0] + tx * uc + side * nx * WALL_T / 2, cy: o[1] + ty * uc + side * ny * WALL_T / 2,
        hx: (u1 - u0) / 2, hy: WALL_T / 2, ang: Math.atan2(ty, tx), hz: z1, k: 4000, c: 15, mu: ROOM_MU, kind: 'wall', label: lb,
        nx: -side * nx, ny: -side * ny };          // nx, ny: the way out of the wall, into the room
    }
    const f = footprint(plane, floorY);
    if (!f) return null;
    if (lb === 'table' && !opts.tablesSolid) return null; // the loco drives under a table; its legs are marked by hand
    return Object.assign(f, { hz: f.z, k: 1500, c: 12, mu: ROOM_MU, kind: 'furniture' });
  }

  // The rectangle a horizontal furniture plane covers, and its height: { cx, cy, hx, hy, ang, z, label }.
  function footprint(plane, floorY) {
    const m = plane.matrix, lb = label(plane);
    if (lb === 'floor' || lb === 'ceiling' || lb === 'global mesh') return null;
    const z = m[13] - floorY;
    if (z < 0.02) return null;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const q of plane.polygon) { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); z0 = Math.min(z0, q.z); z1 = Math.max(z1, q.z); }
    const c = xrToSim(mulPoint(m, (x0 + x1) / 2, 0, (z0 + z1) / 2), floorY);
    return { cx: c[0], cy: c[1], hx: (x1 - x0) / 2, hy: (z1 - z0) / 2, ang: Math.atan2(-m[2], m[0]), z, label: lb };
  }
  // A top the loco can stand and drive on: every horizontal furniture plane, tables included.
  function planeToSurface(plane, opts = {}) {
    const m = plane.matrix, n = [m[4], -m[6], m[5]];
    const vertical = plane.orientation ? plane.orientation === 'vertical' : Math.abs(n[2]) < 0.7;
    return vertical || !plane.polygon || plane.polygon.length < 3 ? null : footprint(plane, opts.floorY || 0);
  }
  // The edge of the room: a low wall outside every edge of the floor polygon. The walls from Space Setup normally
  // stand there already; this keeps the loco in when they are missing (a doorway, a room that was not finished).
  function floorFence(plane, opts = {}) {
    const m = plane.matrix, floorY = opts.floorY || 0;
    const pts = (plane.polygon || []).map((q) => xrToSim(mulPoint(m, q.x, 0, q.z), floorY));
    if (pts.length < 3) return [];
    let cx = 0, cy = 0;
    for (const p of pts) { cx += p[0] / pts.length; cy += p[1] / pts.length; }
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 0.05) continue;
      const tx = (b[0] - a[0]) / len, ty = (b[1] - a[1]) / len, mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      const side = ((mx - cx) * -ty + (my - cy) * tx) >= 0 ? 1 : -1;       // away from the middle of the floor
      out.push({ cx: mx - ty * side * WALL_T / 2, cy: my + tx * side * WALL_T / 2, hx: len / 2 + WALL_T, hy: WALL_T / 2, ang: Math.atan2(ty, tx),
        hz: 1, k: 4000, c: 15, mu: ROOM_MU, kind: 'fence', nx: ty * side, ny: -tx * side });
    }
    return out;
  }
  // One real wall reaches the page as several pieces: a plane per stretch of wall, a door, a window frame, and the
  // edge of the floor as another. Each is a few millimetres and a fraction of a degree off the others, and a corner
  // of the loco sliding along one of them would catch on the end of the next: a 2 mm step is enough to stop it.
  // So pieces that lie in one line are put exactly in one line, the longest one's, and overlap a little at the ends.
  // list: wall and fence boxes (they have nx, ny: the way into the room); changed in place. Returns how many moved.
  function alignWalls(list) {
    const n = list.length, par = list.map((_, i) => i), find = (i) => (par[i] === i ? i : (par[i] = find(par[i])));
    const face = (o) => [o.cx + o.nx * o.hy, o.cy + o.ny * o.hy];
    const lies = (a, b) => {                              // is b in a's line, and next to it?
      if (a.nx * b.nx + a.ny * b.ny < 0.9) return false;                    // facing another way
      const fa = face(a), fb = face(b), tx = -a.ny, ty = a.nx, bx = -b.ny, by = b.nx;
      for (const sg of [-1, 1]) if (Math.abs((fb[0] + sg * bx * b.hx - fa[0]) * a.nx + (fb[1] + sg * by * b.hx - fa[1]) * a.ny) > ALIGN.off) return false;
      return Math.abs((fb[0] - fa[0]) * tx + (fb[1] - fa[1]) * ty) - a.hx - b.hx <= ALIGN.gap;
    };
    // (the longer piece's line is the one to go by: a short piece's direction is mostly noise)
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const a = list[i].hx >= list[j].hx ? list[i] : list[j], b = a === list[i] ? list[j] : list[i];
      if (lies(a, b)) par[find(i)] = find(j);
    }
    const groups = new Map();
    list.forEach((o, i) => { const r = find(i); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(o); });
    let moved = 0;
    for (const g of groups.values()) {
      if (g.length < 2) continue;
      const ref = g.reduce((a, b) => (b.hx > a.hx ? b : a)), fr = face(ref), tx = -ref.ny, ty = ref.nx;
      for (const m of g) {
        if (m !== ref) {
          const fm = face(m), u = (fm[0] - fr[0]) * tx + (fm[1] - fr[1]) * ty;
          m.nx = ref.nx; m.ny = ref.ny; m.ang = ref.ang;
          m.cx = fr[0] + tx * u - m.nx * m.hy; m.cy = fr[1] + ty * u - m.ny * m.hy;
          moved++;
        }
        m.hx += ALIGN.over;
      }
    }
    return moved;
  }
  const inRect = (s, x, y) => { const co = Math.cos(s.ang || 0), so = Math.sin(s.ang || 0), qx = co * (x - s.cx) + so * (y - s.cy), qy = -so * (x - s.cx) + co * (y - s.cy); return Math.abs(qx) <= s.hx && Math.abs(qy) <= s.hy; };

  // ---- room mesh (Quest 3): slice it at loco height into a 2 cm occupancy grid
  const key = (i, j) => i + ',' + j;
  function clipZ(poly, z, keepAbove) {
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      const ia = keepAbove ? a[2] >= z : a[2] <= z, ib = keepAbove ? b[2] >= z : b[2] <= z;
      if (ia) out.push(a);
      if (ia !== ib) { const f = (z - a[2]) / (b[2] - a[2]); out.push([a[0] + f * (b[0] - a[0]), a[1] + f * (b[1] - a[1]), z]); }
    }
    return out;
  }
  function inPoly(poly, x, y) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i], b = poly[j];
      if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
    }
    return inside;
  }
  function meshToCells(vertices, indices, matrix, floorY = 0, cells = new Set()) {
    const [lo, hi] = MESH_BAND;
    const v = (i) => xrToSim(mulPoint(matrix, vertices[3 * i], vertices[3 * i + 1], vertices[3 * i + 2]), floorY);
    for (let t = 0; t + 2 < indices.length; t += 3) {
      const a = v(indices[t]), b = v(indices[t + 1]), c = v(indices[t + 2]);
      if (Math.max(a[2], b[2], c[2]) < lo || Math.min(a[2], b[2], c[2]) > hi) continue;
      const poly = clipZ(clipZ([a, b, c], lo, true), hi, false);
      if (poly.length < 2) continue;
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (let i = 0; i < poly.length; i++) {
        const p = poly[i], q = poly[(i + 1) % poly.length];
        x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]);
        const n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / (CELL / 2)));   // the outline
        for (let s = 0; s <= n; s++) cells.add(key(Math.floor((p[0] + (q[0] - p[0]) * s / n) / CELL), Math.floor((p[1] + (q[1] - p[1]) * s / n) / CELL)));
      }
      if (poly.length >= 3) {                                                                     // and the inside
        for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++)
          for (let j = Math.floor(y0 / CELL); j <= Math.floor(y1 / CELL); j++)
            if (inPoly(poly, (i + 0.5) * CELL, (j + 0.5) * CELL)) cells.add(key(i, j));
      }
    }
    return cells;
  }
  // Occupied cells -> as few axis-aligned boxes as a greedy merge finds. They are as high as the slice, so they stop a
  // loco on the floor and not one that is carried over them or stands on a table.
  function cellsToObstacles(cells) {
    const list = [...cells].map((k) => k.split(',').map(Number)).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
    const done = new Set(), out = [];
    for (const [i, j] of list) {
      if (done.has(key(i, j))) continue;
      let w = 1, h = 1;
      while (cells.has(key(i + w, j)) && !done.has(key(i + w, j))) w++;
      for (;;) {
        let full = true;
        for (let a = 0; a < w && full; a++) full = cells.has(key(i + a, j + h)) && !done.has(key(i + a, j + h));
        if (!full) break;
        h++;
      }
      for (let a = 0; a < w; a++) for (let b = 0; b < h; b++) done.add(key(i + a, j + b));
      out.push({ cx: (i + w / 2) * CELL, cy: (j + h / 2) * CELL, hx: w * CELL / 2, hy: h * CELL / 2, ang: 0, hz: MESH_BAND[1], k: 3000, c: 15, mu: ROOM_MU, kind: 'mesh' });
    }
    return out;
  }

  class Room {
    constructor() { this._planes = []; this._opts = {}; this._mesh = null; this._boxes = []; this.patches = []; this._scan = null; this._rebuild(); }
    // Two players: the game has one room, and it may be the other headset's. scan(): what this headset found (walls,
    // fence, furniture or mesh, tops, floors, doorways), without the marks. setScan(s): use that one instead of our
    // own planes and mesh (null: our own again). The marks come on top either way.
    scan() { const o = this._own; return { fixed: o.fixed.slice(), surfaces: o.surfaces.slice(), floors: o.floors.map((f) => f.slice()), doors: o.doors.slice(), counts: Object.assign({}, o.counts) }; }
    setScan(scan) { this._scan = scan || null; this._rebuild(); }
    get foreign() { return !!this._scan; }
    setPlanes(planes, opts = {}) { this._planes = planes || []; this._opts = opts; this._rebuild(); }
    setMesh(cells) { this._mesh = cells && cells.size ? cellsToObstacles(cells) : null; this._rebuild(); }
    // boxes: oriented boxes. patches: rugs, each an outline { pts: [[x, y], ...], mu, crr } (a rectangle
    // { cx, cy, hx, hy, ang, mu, crr } is taken too and becomes its four corners).
    setMarks(boxes, patches) {
      this._boxes = boxes || [];
      for (const b of this._boxes) b.mu = ROOM_MU;       // one friction for everything in the room
      this.patches = (patches || []).map((p) => {
        const co = Math.cos(p.ang || 0), so = Math.sin(p.ang || 0);
        const pts = p.pts || [[p.hx, p.hy], [-p.hx, p.hy], [-p.hx, -p.hy], [p.hx, -p.hy]].map(([x, y]) => [p.cx + co * x - so * y, p.cy + so * x + co * y]);
        let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
        for (const q of pts) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }
        return { pts, mu: p.mu, crr: p.crr, kind: 'rug', type: p.type || 'rug', x0, x1, y0, y1 };
      });
      this._rebuild();
    }
    // The rug under the floor point (x, y), or null.
    rugAt(x, y) {
      for (const p of this.patches) if (x >= p.x0 && x <= p.x1 && y >= p.y0 && y <= p.y1 && inPoly(p.pts, x, y)) return p;
      return null;
    }
    _rebuild() {
      let walls = [], fence = [];
      const furniture = [];
      // floors: the outline of every room's floor, [[x, y], ...], and after them a strip through every doorway
      // (floor: the first one, for those who only know one room)
      this.surfaces = []; this.floors = [];
      for (const p of this._planes) if (label(p) === 'floor' && p.polygon && p.polygon.length >= 3) this.floors.push(p.polygon.map((q) => xrToSim(mulPoint(p.matrix, q.x, 0, q.z), this._opts.floorY || 0).slice(0, 2)));
      this.floor = this.floors[0] || null;
      const opts = Object.assign({}, this._opts, { floors: this.floors.slice() });
      const doors = [];
      for (const p of this._planes) {
        const d = planeToDoor(p, opts); if (d) doors.push(d);
        const o = planeToObstacle(p, opts); if (o) (o.kind === 'wall' ? walls : furniture).push(o);
        const sf = planeToSurface(p, opts); if (sf) this.surfaces.push(sf);
        if (label(p) === 'floor' && this._opts.fence !== false) fence.push(...floorFence(p, opts));
      }
      this.aligned = alignWalls(walls.concat(fence));
      // doorways: open the walls and the fences there, close the wall's inside with two posts, and let the floor run through
      const way = doorways(doors, opts), cw = cutOpenings(walls, doors), cf = cutOpenings(fence, doors);
      walls = cw.boxes.concat(way.jambs); fence = cf.boxes;
      this.doors = way.ways; this.opened = cw.cut + cf.cut;
      this.floors.push(...way.sills);
      // the mesh already contains the furniture as it really is (with the space under it), so it replaces the boxes
      const solid = this._mesh || furniture;
      this._own = { fixed: walls.concat(fence, solid), surfaces: this.surfaces, floors: this.floors, doors: this.doors,
        counts: { walls: walls.length, doors: this.doors.length, fence: fence.length, furniture: this._mesh ? 0 : furniture.length, mesh: this._mesh ? this._mesh.length : 0 } };
      const S = this._scan || this._own;
      this.surfaces = S.surfaces.slice(); this.floors = S.floors; this.floor = this.floors[0] || null; this.doors = S.doors;
      for (const b of this._boxes) this.surfaces.push({ cx: b.cx, cy: b.cy, hx: b.hx, hy: b.hy, ang: b.ang, z: b.hz, label: 'mark' });
      this.obstacles = S.fixed.concat(this._boxes);
      this.counts = Object.assign({ walls: 0, doors: 0, fence: 0, furniture: 0, mesh: 0 }, S.counts, { surfaces: this.surfaces.length, marks: this._boxes.length, rugs: this.patches.length });
      this._hash = new Map();
      this.obstacles.forEach((o, idx) => {
        const co = Math.abs(Math.cos(o.ang || 0)), so = Math.abs(Math.sin(o.ang || 0));
        const ex = co * o.hx + so * o.hy, ey = so * o.hx + co * o.hy;
        for (let i = Math.floor((o.cx - ex) / HASH); i <= Math.floor((o.cx + ex) / HASH); i++)
          for (let j = Math.floor((o.cy - ey) / HASH); j <= Math.floor((o.cy + ey) / HASH); j++) {
            const k = key(i, j); let b = this._hash.get(k); if (!b) this._hash.set(k, b = []); b.push(idx);
          }
      });
      this._stamp = new Int32Array(this.obstacles.length); this._tick = 0;
      this.version = (this.version || 0) + 1;
    }
    // What the loco stands on at (x, y) when its underside is at height z: the highest top under it (the floor = 0).
    // A top up to `step` above the underside still counts, so a loco resting on a surface stays on it.
    supportAt(x, y, z, step = 0.015) {
      let best = 0;
      for (const s of this.surfaces) if (s.z > best && s.z <= z + step && inRect(s, x, y)) best = s.z;
      return best;
    }
    // The obstacles that can touch a loco at (x, y): everything in the hash cells within r.
    near(x, y, r = 0.3) {
      const out = [], tick = ++this._tick;
      for (let i = Math.floor((x - r) / HASH); i <= Math.floor((x + r) / HASH); i++)
        for (let j = Math.floor((y - r) / HASH); j <= Math.floor((y + r) / HASH); j++) {
          const b = this._hash.get(key(i, j));
          if (b) for (const idx of b) if (this._stamp[idx] !== tick) { this._stamp[idx] = tick; out.push(this.obstacles[idx]); }
        }
      return out;
    }
  }

  N.mr = N.mr || {};
  N.mr.room = { WALL_T, BODY_TOP, MESH_BAND, CELL, HASH, ROOM_MU, ALIGN, DOOR, alignWalls, planeToDoor, cutOpenings, doorways, xrToSim, simToXr, floorHeight, planeToObstacle, planeToSurface, floorFence, meshToCells, cellsToObstacles, Room };
})(typeof module !== 'undefined' ? (module.exports = require('../core/ns.js')) : (globalThis.NUDGY = globalThis.NUDGY || {}));
