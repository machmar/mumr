// Tumblekeep's drawing (THREE, in the engine's common-frame group): the tables that can be picked, the virtual table, the course, the sticks
// and trays, the boulders building up and rolling, the bricks, a wall being carried. Plain shapes for Milestone 1. It draws only what the
// shared state and the host's packet say (Rule 1): nothing is simulated here.
//   inside `common`, common (x, y, z) is THREE (x, z, -y), a quaternion [qx, qy, qz, qw] is THREE (qx, qz, -qy, qw)
const T = window.TUMBLE, A = window.APP;

export function createDraw({ THREE, parent }) {
  const root = new THREE.Group(); root.name = 'tumblekeep'; parent.add(root);
  const v3 = (p) => new THREE.Vector3(p[0], p[2], -p[1]);
  const setQ = (o, q) => o.quaternion.set(q[0], q[2], -q[1], q[3]);
  const mat = (colour, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: colour, roughness: 0.7, metalness: 0 }, o));
  const SIDE = A.SIDES.map((s) => s.colour);
  const M = { lane: mat(0xb9b2a5), rail: mat(0x6f6a62), wood: mat(0x8a6a48), stick: mat(0x333333), side: SIDE.map((c) => mat(c)), brick: SIDE.map((c) => mat(new THREE.Color(c).lerp(new THREE.Color(0xffffff), 0.35))),
    ghost: mat(0x3ccf6e, { transparent: true, opacity: 0.5 }), refused: mat(0xe04040, { transparent: true, opacity: 0.5 }), stone: SIDE.map((c) => mat(new THREE.Color(0x9a948a).lerp(new THREE.Color(c), 0.25), { roughness: 0.9 })) };
  const BOX = new THREE.BoxGeometry(1, 1, 1), BALL = new THREE.SphereGeometry(1, 24, 16), ROD = new THREE.CylinderGeometry(0.004, 0.004, 1, 8);
  // a box of size [x, y, z] (floor-plan axes) as a THREE mesh: THREE's x, y, z scale are its x, z, y
  const box = (size, m) => { const o = new THREE.Mesh(BOX, m); o.scale.set(size[0], size[2], size[1]); return o; };

  // ---- the tables (Setup): an outline on each top, white if it can be picked, red if too small; the pointed one brighter
  const tableG = new THREE.Group(); root.add(tableG);
  let tablesKey = null;
  function drawTables(list, pointed, show) {
    tableG.visible = show;
    if (!show) return;
    const key = JSON.stringify(list.map((t) => [t.id, t.ok]));
    if (key !== tablesKey) {
      tablesKey = key; tableG.clear();
      for (const t of list) {
        const c = Math.cos(t.ang), s = Math.sin(t.ang), pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => v3([t.cx + i * t.hx * c - j * t.hy * s, t.cy + i * t.hx * s + j * t.hy * c, t.z + 0.004]));
        const line = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: t.ok ? 0xffffff : 0xff4040, transparent: true, opacity: 0.35 }));
        line.userData.id = t.id; tableG.add(line);
      }
    }
    for (const l of tableG.children) l.material.opacity = l.userData.id === pointed ? 1 : 0.35;
  }

  // ---- the virtual table: a top and four legs
  const virt = new THREE.Group(); root.add(virt);
  let virtKey = null;
  function drawVirtual(t) {
    virt.visible = !!(t && t.virtual);
    if (!virt.visible) return;
    const key = JSON.stringify(t);
    if (key === virtKey) return;
    virtKey = key; virt.clear();
    const g = new THREE.Group(), top = box([2 * t.hx, 2 * t.hy, 0.04], M.wood); top.position.set(0, t.z - 0.02, 0); g.add(top);
    for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const leg = box([0.05, 0.05, t.z - 0.04], M.wood); leg.position.set(i * (t.hx - 0.06), (t.z - 0.04) / 2, -j * (t.hy - 0.06)); g.add(leg); }
    g.position.set(t.cx, 0, -t.cy); g.rotation.y = t.ang; virt.add(g);
  }

  // ---- the course: its fixtures, a support under each lane's top end, the gates in the colour of the side they belong to, the trays
  const courseG = new THREE.Group(); root.add(courseG);
  const sticks = [0, 1].map((k) => { const g = new THREE.Group(), rod = new THREE.Mesh(ROD, M.stick), knob = new THREE.Mesh(BALL, M.side[k]), base = new THREE.Mesh(BALL, M.stick); knob.scale.setScalar(0.012); base.scale.set(0.02, 0.006, 0.02); g.add(rod, knob, base); root.add(g); return { g, rod, knob, base }; });
  let courseKey = null;
  function drawCourse(c) {
    const key = c ? JSON.stringify(c.table) : null;
    courseG.visible = !!c; for (const st of sticks) st.g.visible = !!c;
    if (key === courseKey) return;
    courseKey = key; courseG.clear();
    if (!c) return;
    c.fixtures.forEach((f, i) => { const o = box(f.size, i >= 5 ? M.side[i - 5] : i === 4 ? M.rail : i % 2 ? M.rail : M.lane); o.position.copy(v3(f.p)); setQ(o, f.q); courseG.add(o); });
    for (const k of [0, 1]) {
      const l = c.lanes[k], top = T.toCommon(c, [l.from[0], l.v, 0]), post = box([0.03, T.C.LANE_W * 0.6, T.C.RISE], M.rail);
      post.position.copy(v3([top[0], top[1], top[2] + T.C.RISE / 2 - 0.006])); post.rotation.y = c.table.ang; courseG.add(post);
      const tray = box([0.07, 0.07, 0.01], M.wood), tp = c.trays[k]; tray.position.copy(v3([tp[0], tp[1], tp[2] + 0.005])); tray.rotation.y = c.table.ang; courseG.add(tray);
      const sample = box([0.06, 0.02, 0.025], M.brick[k]); sample.position.copy(v3([tp[0], tp[1], tp[2] + T.TRAY.H])); sample.rotation.y = c.table.ang + Math.PI / 2; courseG.add(sample);
    }
  }
  // a stick: the rod from its base to the knob, which leans the way it is tilted (forward along its lane, sideways to the lane's right)
  function drawSticks(c, tilts) {
    if (!c) return;
    for (const k of [0, 1]) {
      const a = c.table.ang + (k ? Math.PI : 0), f = [Math.cos(a), Math.sin(a)], r = [Math.sin(a), -Math.cos(a)], t = (tilts && tilts[k]) || [0, 0], b = c.sticks[k];
      const lean = 0.03, kp = [b[0] + (f[0] * t[0] + r[0] * t[1]) * lean, b[1] + (f[1] * t[0] + r[1] * t[1]) * lean, b[2] + T.STICK.H];
      const st = sticks[k], p0 = v3(b), p1 = v3(kp), mid = p0.clone().add(p1).multiplyScalar(0.5), d = p1.clone().sub(p0);
      st.base.position.copy(p0); st.knob.position.copy(p1);
      st.rod.position.copy(mid); st.rod.scale.set(1, d.length(), 1); st.rod.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    }
  }

  // ---- the bodies from the host's packet: boulders, bricks, carried walls; and a boulder building up on its pad
  const bodies = new Map();
  const building = [0, 1].map((k) => { const o = new THREE.Mesh(BALL, M.stone[k]); o.visible = false; root.add(o); return o; });
  function meshFor(it) {
    let o = bodies.get(it.i);
    if (o && (o.userData.kind !== it.kind || o.userData.side !== it.side)) { root.remove(o); o = null; }
    if (!o) {
      if (it.kind === 0) { o = new THREE.Mesh(BALL, M.stone[it.side]); o.scale.setScalar(T.BALL.r); }
      else if (it.kind === 1) o = box(T.BRICK.size, M.brick[it.side]);
      else { o = new THREE.Group(); const w = box([3 * T.BRICK.size[0], T.BRICK.size[1], 2 * T.BRICK.size[2]], it.kind === 2 ? M.ghost : M.refused); w.position.y = T.BRICK.size[2]; o.add(w); }      // (a carried wall: p is where its foot is)
      o.userData.kind = it.kind; o.userData.side = it.side; bodies.set(it.i, o); root.add(o);
    }
    return o;
  }
  function drawBodies(c, snap, state) {
    const seen = new Set();
    for (const it of (snap && snap.items) || []) { const o = meshFor(it); o.position.copy(v3(it.p)); setQ(o, it.q); seen.add(it.i); }
    for (const [i, o] of bodies) if (!seen.has(i)) { root.remove(o); bodies.delete(i); }
    for (const k of [0, 1]) {
      const b = building[k], on = !!(c && state && state.phase === 'match' && snap && snap.boulders[k] === 0);
      b.visible = on;
      if (on) { b.position.copy(v3(T.padAt(c, k, T.BALL.r))); b.scale.setScalar(T.BALL.r * (0.3 + 0.7 * snap.build[k])); }
    }
  }

  function update({ state, course, snap, tables, pointed }) {
    drawTables(tables || [], pointed, !!state && state.phase === 'setup');
    drawVirtual(state && state.table);
    drawCourse(course);
    drawSticks(course, snap && snap.sticks);
    drawBodies(course, snap, state);
  }
  return { root, update };
}
