// Tumblekeep's drawing (THREE, in the engine's common-frame group): the tables that can be picked, the virtual table, the course (the land of
// the sleeping giants, land.js and model.js; on a map that has none yet, and until the kit is loaded, its floors, rails, plazas and gates as
// instanced boxes), each side's stand (selector-draw.js) with its stick and the stones on its pedestals, the boulders (building up, ready with a ring,
// rolling with the steering arrow), the fixed blocks by wear, the loose blocks, a fixed block in a hand or in the air (red where it may not stand).
// The gold, the moss on hands, the boulders themselves and flying pieces: nature.js. The displays with their stands: stand.js. A giant that falls: wake.js. It draws only what the shared state and the host's packet say (Rule 1).
//   inside `common`, common (x, y, z) is THREE (x, z, -y), a quaternion [qx, qy, qz, qw] is THREE (qx, qz, -qy, qw)
import { loadKit } from './model.js';
import { createHands } from './hand.js';
import { createNature } from './nature.js';
import { createStands } from './stand.js';
import { createWake } from './wake.js';
import { createGiants } from './giants-draw.js';
import { createGiantHands } from './giant-hand-draw.js';
import { createSelector } from './selector-draw.js';
import { createBlocks, createPair } from './blocks-draw.js';
import { createOwls } from './owl-draw.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const T = window.TUMBLE, A = window.APP;

export function createDraw({ THREE, parent }) {
  const root = new THREE.Group(); root.name = 'tumblekeep'; parent.add(root);
  const v3 = (p) => new THREE.Vector3(p[0], p[2], -p[1]);
  const q3 = (q) => new THREE.Quaternion(q[0], q[2], -q[1], q[3]);
  const setQ = (o, q) => o.quaternion.copy(q3(q));
  const mat = (colour, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: colour, roughness: 0.75, metalness: 0 }, o));
  const SIDE = A.SIDES.map((s) => s.colour);
  const M = { floor: mat(0xc9c2b4), rail: mat(0x6f6a62), plaza: mat(0xf0dfb8), wood: mat(0x8a6a48), stick: mat(0x333333), side: SIDE.map((c) => mat(c)),
    mark: new THREE.LineBasicMaterial({ color: 0x3ccf6e }) };
  const BOX = new THREE.BoxGeometry(1, 1, 1), BALL = new THREE.SphereGeometry(1, 24, 16), ROD = new THREE.CylinderGeometry(0.004, 0.004, 1, 8);
  const box = (size, m) => { const o = new THREE.Mesh(BOX, m); o.scale.set(size[0], size[2], size[1]); return o; };
  const place = (o, p, q) => { o.position.copy(v3(p)); if (q) setQ(o, q); return o; };

  // ---- the tables, only while the Tables page is open: a band round each real top, white if it can be picked, red if too small, brighter when anybody points at it; and round the virtual one, at the size it has in somebody's fists
  const tableG = new THREE.Group(), BAND = 0.014, bandOf = (c) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.35 }), edge = new THREE.Mesh(new THREE.BufferGeometry(), bandOf(0xffffff)); parent.add(tableG); root.add(edge);
  const band = (hx, hy) => mergeGeometries([[2 * hx, BAND, 0, hy + BAND / 2], [2 * hx, BAND, 0, -hy - BAND / 2], [BAND, 2 * hy, hx + BAND / 2, 0], [BAND, 2 * hy, -hx - BAND / 2, 0]].map(([l, w, x, y]) => new THREE.BoxGeometry(l, 0.006, w).translate(x, 0.004, -y)));
  let tablesKey = null;
  function drawTables(list, pointed, show) {
    tableG.visible = show;
    if (!show) return;
    const key = JSON.stringify(list.map((t) => [t.id, t.ok]));
    if (key !== tablesKey) {
      tablesKey = key; for (const l of tableG.children) { l.geometry.dispose(); l.material.dispose(); } tableG.clear();
      for (const t of list) {
        const line = new THREE.Mesh(band(t.hx, t.hy), bandOf(t.ok ? 0xffffff : 0xff4040));
        line.position.copy(v3([t.cx, t.cy, t.z])); line.rotation.y = t.ang; line.userData.id = t.id; tableG.add(line);
      }
    }
    for (const l of tableG.children) l.material.opacity = pointed && pointed.has(l.userData.id) ? 1 : 0.35;
  }

  // ---- the virtual table: a top and four legs, one mesh
  const virt = new THREE.Mesh(new THREE.BufferGeometry(), M.wood); root.add(virt);
  let virtKey = null;
  function drawVirtual(t, open, held) {
    virt.visible = !!(t && t.virtual); edge.visible = virt.visible && open; edge.material.opacity = held ? 1 : 0.35; edge.material.depthTest = !held;      // (held: seen through the land, which keeps its old size till then)
    if (!virt.visible) return;
    const key = JSON.stringify(t);
    if (key === virtKey) return;
    virtKey = key; virt.geometry.dispose();
    const parts = [new THREE.BoxGeometry(2 * t.hx, 0.04, 2 * t.hy).translate(0, t.z - 0.02, 0)];
    for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) parts.push(new THREE.BoxGeometry(0.05, t.z - 0.04, 0.05).translate(i * (t.hx - 0.06), (t.z - 0.04) / 2, -j * (t.hy - 0.06)));
    virt.geometry = mergeGeometries(parts); virt.position.set(t.cx, 0, -t.cy); virt.rotation.y = t.ang;
    edge.geometry.dispose(); edge.geometry = band(t.hx, t.hy); edge.position.set(t.cx, t.z, -t.cy); edge.rotation.y = t.ang;
  }

  // ---- the course: its land, or one instanced mesh a kind of fixture (a few hundred boxes) and the shelves; the trays' blocks
  const courseG = new THREE.Group(); root.add(courseG);
  const sticks = [0, 1].map((k) => { const g = new THREE.Group(), rod = new THREE.Mesh(ROD, M.stick), knob = new THREE.Mesh(BALL, M.side[k]), base = new THREE.Mesh(BALL, M.stick); knob.scale.setScalar(0.012); base.scale.set(0.02, 0.006, 0.02); g.add(rod, knob, base); root.add(g); return { g, rod, knob, base }; });
  const KINDS_ = ['fixed', 'loose'];
  const hands3d = createHands(THREE), stands = createStands(THREE), owls = createOwls(THREE, root), blocks = owls.with(createBlocks(THREE, root)), selector = createSelector(THREE, blocks), trays = KINDS_.map((n) => ({ kind: n, at: [null, null], pair: createPair(THREE, (k) => blocks.make(n, k)) })); root.add(hands3d.group, stands.group, selector.group); parent.add(stands.still);
  const gateBox = [null, null], fell = [null, null];                        // a plain map's gates; when each gate fell (this page's clock), null: it stands
  let courseKey = null, kit = null, land = null, landKey = null;
  loadKit(THREE).then((k) => { kit = k; stands.kit(k); courseKey = null; }, (e) => console.error('tumblekeep: the kit did not load, plain boxes instead', e));
  // the land fits a table's size, once its map's giants are here: it is built anew for another size or map, and only put in its place when the table is moved or turned
  function drawLand(c) {
    const key = c && kit && T.giantHome(c, 0) && kit.giants(c.map, () => { courseKey = null; }) ? JSON.stringify([c.table.hx, c.table.hy, c.map, c.height, c.features, c.drawn]) : null;
    if (key !== landKey) {
      landKey = key; if (land) { wake.land(null); giants.land(null); giantHands.land(null); root.remove(land); land.dispose(); land = null; }
      const L = key && T.landscape(c.table, c.map, c.height, c.features, c.drawn);
      if (L) { land = kit.land(L); root.add(land); giants.land(land); giantHands.land(land); wake.land(land, c); }
    }
    if (land) { land.position.copy(v3([c.table.cx, c.table.cy, c.table.z])); land.rotation.y = c.table.ang; }
    return !!land;
  }
  function drawCourse(c) {
    const key = c ? JSON.stringify([c.table, c.map, c.height, c.features, c.drawn]) : null;
    courseG.visible = !!c; for (const st of sticks) st.g.visible = !!c && !selector.ready();      // (plain ones until the stands are loaded)
    if (key === courseKey) return;
    courseKey = key; courseG.clear(); gateBox[0] = gateBox[1] = null;
    const landed = drawLand(c);
    if (!c) return;
    const groups = {};
    if (!landed) for (const f of c.fixtures) { if (f.kind === 'shelf' || f.kind === 'stop' || f.bank) continue; const g = f.kind === 'gate' ? `gate${f.side}` : f.kind; (groups[g] = groups[g] || []).push(f); }     // (selector-draw.js draws the shelves; where the stop is, a hand stands)
    if (!landed) { if (kit) courseG.add(kit.stone(T.postStone(c))); else groups.post = T.postSolids(c); }
    const m4 = new THREE.Matrix4(), sc = new THREE.Vector3();
    for (const [g, list] of Object.entries(groups)) {
      const m = g === 'floor' || g === 'trackfloor' ? M.floor : g === 'rail' || g === 'rim' || g === 'kerb' || g === 'post' ? M.rail : g === 'plaza' ? M.plaza : M.side[+g.slice(4)];
      const inst = new THREE.InstancedMesh(BOX, m, list.length);
      list.forEach((f, i) => { sc.set(f.size[0], f.size[2], f.size[1]); m4.compose(v3(f.p), q3(f.q), sc); inst.setMatrixAt(i, m4); });
      inst.instanceMatrix.needsUpdate = true; courseG.add(inst);
      if (g.startsWith('gate')) gateBox[+g.slice(4)] = inst;
    }
    // (a map without giants yet: each track ends at a plain ring in its side's colour, the ear)
    if (!landed) for (const k of [0, 1]) { const P = c.tracks[k].P, e = P[P.length - 1], b = P[P.length - 2], ear = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.007, 8, 24), M.side[k]); place(ear, [e[0], e[1], e[2] + 0.02]); ear.rotation.y = Math.atan2(e[1] - b[1], e[0] - b[0]) + Math.PI / 2; courseG.add(ear); }
    for (const t of trays) { t.at = c.shelves.map((sh, k) => { const p = c.trays[k][t.kind]; return new THREE.Matrix4().makeRotationY(sh.yaw).setPosition(v3([p[0], p[1], p[2] + T.C.STEP + T.BLOCK[t.kind][2] / 2])); }); courseG.add(t.pair.mesh); }
  }
  // how much of each gate is left: the seven dots it has in its lintel (the kit's `marks`; the same on its back, for the player behind it) go out one by
  // one like broken lights; the last one still lit is dimmer the less there is left
  const LAMPS = 7, lampM = new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true }), OUT = new THREE.Color(0x1c1a18), GLOW = A.SIDES.map((x) => new THREE.Color(x.glow));
  let lamps = null, lampKey = null; const shown = [0, 1].map(() => ({ left: 1, from: 1, t0: -1e9 }));
  function drawLamps(c, state, now) {
    const key = c ? JSON.stringify([c.table, c.map, c.height, c.features]) : null;
    if (key !== lampKey) {
      lampKey = key; if (lamps) { root.remove(lamps); lamps.geometry.dispose(); lamps = null; }
      if (c) {
        const p = [], idx = [], w = 0.0036, h = 0.0048, X = T.C.GATE_T / 2 + 0.0008, Z = T.C.GATE_H / 2;
        for (const k of [0, 1]) {
          const f = c.fixtures.find((x) => x.kind === 'gate' && x.side === k), q = q3(f.q), at = v3(f.p), pt = (x, y, z) => { const v = new THREE.Vector3(x, z, -y).applyQuaternion(q).add(at); p.push(v.x, v.y, v.z); };
          for (let i = 0; i < LAMPS; i++) {
            const y = (i - (LAMPS - 1) / 2) * 0.011, z = 0.045 - Z;
            for (const face of [-X, X].map((x) => [[x, y - w / 2, z], [x, y, z + h / 2], [x, y + w / 2, z], [x, y, z - h / 2]])) { const n = p.length / 3; for (const v of face) pt(...v); idx.push(n, n + 1, n + 2, n, n + 2, n + 3); }
          }
        }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(p.length), 3)); g.setIndex(idx);
        lampM.side = THREE.DoubleSide; lamps = new THREE.Mesh(g, lampM); root.add(lamps);
      }
    }
    if (!lamps) return;
    const a = lamps.geometry.attributes.color, col = new THREE.Color();
    for (const k of [0, 1]) {
      const left = state && state.phase !== 'setup' ? Math.max(0, Math.min(1, state.gates[k] / 100)) : 1, s = shown[k];
      if (left !== s.left) { s.from = s.left; s.left = left; s.t0 = now; }
      const t = (now - s.t0) / 900, dying = t < 1 && s.from > left;
      for (let i = 0; i < LAMPS; i++) {
        const full = Math.max(0, Math.min(1, left * LAMPS - i)), was = Math.max(0, Math.min(1, s.from * LAMPS - i)), blink = Math.sin(now / 23 + i * 2.7) * Math.sin(now / 57 + i) > 0.1 * i % 0.3;
        const on = full > 0.02 ? 0.35 + 0.65 * full : dying && was > 0.02 && blink ? 1 - t : 0;
        col.copy(OUT).lerp(GLOW[k], on);
        for (let n = 0; n < 8; n++) a.setXYZ((k * LAMPS + i) * 8 + n, col.r, col.g, col.b);
      }
    }
    a.needsUpdate = true;
  }
  // the crumbling bridges as the boulders left them (state.bridges); a fallen one's stones, cracked, where the host sends them, or in the road again (state.laid)
  function drawBridges(state, snap, c) {
    if (!land || !land.bridge || !c) return;
    const a = -c.table.ang / 2, back = [0, 0, Math.sin(a), Math.cos(a)];
    for (const k of [0, 1]) {
      const n = !state || state.phase === 'setup' ? 0 : state.bridges[k], down = n >= T.T.BRIDGE;
      land.bridge(k, down ? T.T.MENDED : n, T.BREAK.map((_, i) => { const it = down && !((state.laid[k] >> i) & 1) && snap && snap.items.find((x) => x.kind === 8 && x.side === k && x.val === i); return it ? { p: T.fromCommon(c, it.p), q: T.mul(back, it.q) } : null; }));
    }
  }
  // the giants' bellies under the switchbacks' roads, as far up as the host says (belly.js): the page's own course too, so a hand finds the road where one sees it
  function drawBellies(snap, c) {
    if (!c || !c.bellies.length) return;
    for (const k of [0, 1]) { const it = snap && snap.items.find((x) => x.kind === T.KIND.belly && x.side === k), up = it ? it.p[0] : 0; if (c.bellies[k].up !== up) T.setBelly(c, k, up); if (land && land.belly) land.belly(k, up); }
  }
  // the light of the boulders in the hollow trees (log.js): through the knot holes of the trunk, and none any more from where the way parts
  function drawTrees(snap, c) {
    if (!c || !c.drawn || !land) return;
    for (const k of [0, 1]) land.tree(k, ((snap && snap.items) || []).filter((x) => isBall(x) && T.treeGlow(c, k, x.p) > 0).map((x) => [...T.fromCommon(c, x.p), T.treeGlow(c, k, x.p)]));
  }
  // side k's trap, or its button, by itself: on its tray, or in a hand
  const looseOf = (what, n, k) => (what === 'trap' && selector.mini(T.TRAPS[n], k)) || (land && land.loose ? land.loose(what, n, k) : box(T.BLOCK[what], M.side[k]));
  // the traps that are set (state.traps): traps/, model.js. And the light of a boulder that is on its way through the rock, seen through the road over it
  const isBall = (x) => (x.kind === 0 && x.i < 2) || x.kind === 12, sunk = [0, 1, 0, 1, 0, 1].map((k) => { const o = new THREE.Mesh(new THREE.CircleGeometry(0.013, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: A.SIDES[k].glow, transparent: true, opacity: 0.6, depthWrite: false })); o.visible = false; root.add(o); return o; });
  let stood = [];
  function drawTraps(state, snap, c, now) {
    const on = !!c && !!state && state.phase !== 'setup', traps = on ? state.traps : [], items = (snap && snap.items) || [];
    // (a trap that thrown blocks have broken falls into pieces, as a ramp does)
    if (on && state.phase === 'match') { for (const x of stood) if (x.hp < 100 && !traps.some((y) => y.side === x.side && y.i === x.i)) { const s = c.traps[1 - x.side] && c.traps[1 - x.side][x.i], o = new THREE.Object3D(); if (s) { o.userData.block = { kind: 'trap' }; blocks.fall(place(o, s.p, s.q), null, now); } } stood = traps.map(({ side, i, hp }) => ({ side, i, hp })); } else stood = [];
    for (let k = 0; k < 6; k++) {
      const b = traps.length && items.filter((x) => isBall(x) && x.side === k % 2)[k >> 1], s = b && [0, 1].map((j) => Object.assign(T.locate(c, j, b.p), { lane: j })).sort((x, y) => x.d - y.d)[0]; sunk[k].visible = !!s && b.p[2] < s.z;
      if (sunk[k].visible) { place(sunk[k], [b.p[0], b.p[1], s.z + 0.001], T.spotOn(c, s.lane, s.at).q); sunk[k].material.opacity = 0.45 + 0.2 * Math.sin(now / 90); }
    }
    if (land && land.traps) land.traps(traps.map((x, n) => (items.some((y) => y.kind === 10 && y.val === n) ? { ...x, held: true } : x)), now, Object.fromEntries(items.filter((x) => x.kind === 11).map((x) => [x.val, { p: T.fromCommon(c, x.p), q: T.mul([0, 0, -Math.sin(c.table.ang / 2), Math.cos(c.table.ang / 2)], x.q) }])));
  }
  // a gate that has fallen: its doors swing open (a plain map's gate is simply gone). One that was down already when this page came is open at once
  function drawGates(state, now) {
    for (const k of [0, 1]) {
      const down = !!state && state.phase !== 'setup' && state.gates[k] <= 0;
      if (!down) fell[k] = null; else if (fell[k] === null) fell[k] = drawGates.seen ? now : -1e9;
      if (gateBox[k]) gateBox[k].visible = !down;
      const f = down ? Math.min(1, (now - fell[k]) / 700) : 0;
      if (land && land.userData[`open${k}`] !== f) { land.userData[`open${k}`] = f; land.open(k, f * f * (3 - 2 * f)); }
    }
    if (state) drawGates.seen = true;
  }
  // a tray's block is greyed out while its side cannot pay for it
  function drawTrays(state, snap, c) {
    // the row of traps: each piece is dark while its side cannot buy it (no gold, or no place left for it)
    const items = (snap && snap.items) || [], on = !!(state && c && c.traps.length);
    selector.update(c, [0, 1].map((k) => { const x = items.find((y) => y.kind === T.KIND.spin && y.side === k); return x ? x.p[0] : 0; }), [0, 1].map((k) => T.ROW.map((_, i) => on && T.cannotBuy(state, c, items, k, i))), T.rowOf(state && state.set), snap && snap.sticks);
    for (const t of trays) { t.pair.look(); t.pair.set(t.at, [0, 1].map((k) => !!(state && state.gold && state.gold[k] < T.T.COST[t.kind]))); }
  }
  function drawSticks(c, tilts) {
    if (!c || selector.ready()) return;
    for (const k of [0, 1]) {
      const a = c.table.ang + (k ? Math.PI : 0), f = [Math.cos(a), Math.sin(a)], r = [Math.sin(a), -Math.cos(a)], t = (tilts && tilts[k]) || [0, 0], b = c.sticks[k];
      const lean = T.STICK.LEAN, kp = [b[0] + (f[0] * t[0] + r[0] * t[1]) * lean, b[1] + (f[1] * t[0] + r[1] * t[1]) * lean, b[2] + T.STICK.H];
      const st = sticks[k], p0 = v3(b), p1 = v3(kp), mid = p0.clone().add(p1).multiplyScalar(0.5), d = p1.clone().sub(p0);
      st.base.position.copy(p0); st.knob.position.copy(p1);
      st.rod.position.copy(mid); st.rod.scale.set(1, d.length(), 1); st.rod.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    }
  }

  // ---- the bodies from the host's packet, a boulder building up on its pad, the ready ring, the steering arrow
  const bodies = new Map();
  const nature = createNature(THREE, root), building = [null, null];
  const made = [0, 0]; let lastMade = 0;
  const wake = createWake(THREE, root, nature.fly);
  const giants = createGiants(THREE), giantHands = createGiantHands(THREE, nature);
  // side k's boulder that rolls or waits (next: the one made meanwhile), by its number in the shared state
  const numberOf = (state, k, next) => { const b = state && state.boulders && state.boulders[k], n = state && state.next && state.next[k]; return ((next && b && b.state === 'rolling' ? n : b) || {}).n || 1 + k; };
  const madeOf = (o, k, n) => { if (o && o.userData.n === n) return o; if (o) { root.remove(o); o.userData.dispose(); } const g = nature.boulder(k, n); g.scale.setScalar(T.BALL.r); root.add(g); return g; };
  // the rings round what is ready and the steering arrows: both sides' in one mesh a kind, the colour of each its own
  const both = (geo, look = mat(0xffffff)) => { const o = new THREE.InstancedMesh(geo, look, 2); o.frustumCulled = false; for (const k of [0, 1]) o.setColorAt(k, new THREE.Color(SIDE[k])); root.add(o); return o; }, GONE = new THREE.Matrix4().makeScale(0, 0, 0), at4 = new THREE.Matrix4(), one3 = new THREE.Vector3(1, 1, 1);
  const ringM = mat(0xffffff, { emissive: 0xffffff, emissiveIntensity: 0.6 }); ringM.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vColor;'); };
  const rings = both(new THREE.TorusGeometry(0.026, 0.003, 8, 32).rotateX(Math.PI / 2), ringM), shafts = both(new THREE.CylinderGeometry(0.003, 0.003, 1, 8)), heads = both(new THREE.ConeGeometry(0.009, 0.018, 12));
  const setBoth = (o, k, m) => { o.setMatrixAt(k, m || GONE); o.userData[k] = !!m; o.visible = !!(o.userData[0] || o.userData[1]); if (o.visible) o.instanceMatrix.needsUpdate = true; };
  const FORM = [2, 3, 5, 6], formOf = (it) => (FORM.includes(it.kind) ? it.val : 0), ROOTED = { 4: 'fixed', 14: 'moss', 15: 'trunk', 18: 'ramp' };           // (a carried block's shape, or a ruin's: net.js FORMS; and what has taken root)
  function meshFor(it, state, c, now) {
    let o = bodies.get(it.i);
    if (it.kind === 0) { const m = madeOf(o, it.side, numberOf(state, it.side, it.i > 60000)); if (m !== o) { Object.assign(m.userData, { kind: 0, side: it.side, form: 0 }); bodies.set(it.i, m); } return m; }
    if (it.kind === 12) { const m = madeOf(o, it.side, numberOf(state, it.side) + 1000 * (1 + ((it.i - 60030) >> 1))); m.scale.setScalar(T.SPLIT.r); if (m !== o) { Object.assign(m.userData, { kind: 12, side: it.side, form: 0 }); bodies.set(it.i, m); } return m; }      // (one of a split one's three: a pattern of its own)
    if (o && (o.userData.kind !== it.kind || o.userData.side !== it.side || o.userData.form !== formOf(it))) { root.remove(o); o = null; }
    if (!o) {
      if (ROOTED[it.kind]) o = blocks.make(ROOTED[it.kind], it.side);
      else if (it.kind === 1) o = blocks.make('loose', it.side);
      else if (it.kind === 5) o = blocks.make(it.val === 3 ? 'ruin' : 'foot', it.side);                       // (the ruins of a fixed block: its foot, and rubble round it)
      else if (it.kind === 9 || it.kind === 10) o = it.kind === 9 ? looseOf('trap', it.val & 15, it.side) : looseOf('button', T.BUTTONS.indexOf((state.traps[it.val] || {}).button || 'round'), it.side);
      else if (it.kind === 6 && [6, 7, 12].includes(it.val)) { const r = it.val === 12 ? 0.0215 : it.val === 6 ? T.C.TRAP.r + 0.002 : T.C.TRAP.button; o = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([...Array(32).keys()].map((i) => new THREE.Vector3(r * Math.cos(i * Math.PI / 16), 0.004, r * Math.sin(i * Math.PI / 16)))), M.mark); }
      else if (it.kind === 6) { const h = it.val > 1 && it.val < 6 && c && T.bridgeStone(c, it.side, it.val - 2), b = T.BLOCK[{ 8: 'moss', 9: 'trunk', 10: 'ramp' }[it.val] || 'fixed'];      // (the snap outline: a block's box, or the shape of a bridge's stone)
        if (h) o = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(h.edge.flatMap((E) => E.flatMap((p, i) => [p, E[(i + 1) % E.length]])).concat(h.edge[0].flatMap((p, i) => [p, h.edge[1][i]])).map(([x, y, z]) => new THREE.Vector3(x, z, -y))), M.mark);
        else { o = new THREE.LineSegments(new THREE.EdgesGeometry(BOX), M.mark); o.scale.set(b[0], b[2], b[1]); }
      }
      else { o = blocks.make(T.FORMS[it.val], it.side, true); if (it.kind === 3) blocks.look(o, 'refused'); }                                          // (a fixed block in a hand or in the air)
      Object.assign(o.userData, { kind: it.kind, side: it.side, form: formOf(it), val: -1 });
      bodies.set(it.i, o); root.add(o);
    }
    if (ROOTED[it.kind] && blocks.wear(o, it.val) && it.kind !== 14) nature.fly(it.kind === 15 ? 'splinter' : 'chip', it.p, it.i + it.val, it.side, now);      // (worse cracks: chips break off)
    return o;
  }
  function drawBodies(c, snap, state, now) {
    const seen = new Set();
    for (const it of (snap && snap.items) || []) {
      if (it.kind === 8 || it.kind === T.KIND.owl || it.kind === T.KIND.pebble || it.kind === T.KIND.live || it.kind === T.KIND.spin || it.kind === T.KIND.swing || it.kind === T.KIND.punch || it.kind === T.KIND.belly) continue;      // (a bridge's stone: drawBridges; what of a trap moves: drawTraps; a row of traps: drawTrays; a trunk's swing, a ramp's punch: with the trunk, the ramp)
      if (it.kind === 7) { if (land && land.mill) land.mill(2 * Math.atan2(it.q[2], it.q[3])); continue; }
      const o = place(meshFor(it, state, c, now), it.p, it.q); seen.add(it.i);
      if (it.kind === 15 || it.kind === 18) { const s = snap.items.find((x) => (x.kind === T.KIND.swing || x.kind === T.KIND.punch) && x.i === T.swingOf(it.i)); if (s) blocks.swing(o, s.p[0]); }
      if (it.kind === 0 || it.kind === 12) { const l = o.userData.show((it.val / 127) * 100, now); if (l) nature.fly('chip', it.p, o.userData.n * 10 + l, it.side, now); }      // (chips break off when its cracks grow)
    }
    for (const [i, o] of bodies) if (!seen.has(i)) {
      // a fixed block that has just left its ruins there: it falls into pieces, away from the boulder that broke it
      const at = (o.userData.kind === 4 || o.userData.kind === 15) && snap && snap.items.find((x) => x.kind === 5 && v3(x.p).distanceTo(o.position) < 0.003);
      if (at) { const by = snap.items.filter(isBall).map((x) => v3(x.p)).sort((a, b) => a.distanceTo(o.position) - b.distanceTo(o.position))[0]; if (o.userData.kind === 4) blocks.fall(o, by && by.distanceTo(o.position) < 0.12 ? by : null, now); for (const n of o.userData.kind === 4 ? [1, 2] : [1, 2, 3, 4]) nature.fly(['dust', 'chip', 'splinter', 'splinter'][n - 1], at.p, i * 3 + n, 0, now); }
      const last = !at && state && state.phase === 'match' && o.userData.block && { [T.KIND.ramp]: 'slab_4', [T.KIND.trunk]: 'trunk_4' }[o.userData.kind]; if (last && o.userData.block.stage === last) { blocks.fall(o, null, now); if (last === 'trunk_4') for (const n of [1, 2, 3]) nature.fly('splinter', [o.position.x, -o.position.z, o.position.y + 0.02], i * 3 + n, 0, now); }      // (the fifth thrown block broke this ramp, or this trunk)
      root.remove(o); if (o.userData.dispose) o.userData.dispose(); bodies.delete(i); }
    for (const k of [0, 1]) {
      const playing = !!(c && state && state.phase === 'match' && snap), b = building[k] = madeOf(building[k], k, numberOf(state, k, true));
      // how far it is made, evenly: the host's number comes in steps of 1/255
      const secs = (((state && state.next && state.next[k]) || (state && state.boulders && state.boulders[k])) || {}).build || 40; made[k] = T.smoothMade(made[k], playing ? snap.build[k] : 0, (now - lastMade) / 1000, secs);
      b.visible = playing && (snap.boulders[k] === 0 || (snap.boulders[k] === 2 && snap.build[k] > 0.05));      // (the next one, while the last still rolls: a setting)
      const screw = playing && T.screwOf(c, k), ride = screw && T.screwRide(c, k, snap.build[k], T.BALL.r), up = screw && snap.items.find((x) => x.i === 60021 + k);      // (made at a screw's foot; once it is up there the host sends where it is)
      if (up || (ride && ride.up)) b.visible = false;
      // the giant's own hand makes it (giant-hand.js): a lump of rubble first, then the boulder, in its fingers and in the air until it lies on the pad. (On a map without such a hand it
      // grows by itself, on its pad or at its screw's foot, and its bands light up last.)
      const share = screw ? T.SCREW.MADE : 1, done = Math.min(1, made[k] / share), g = giantHands.side(k, c, playing, secs * share, done, now), lump = nature.lumps[k], hold = g && g.ball; lump.visible = !!hold && b.visible && g.m.rough > 0.001; if (g && !hold && done < 1) b.visible = false;
      if (b.visible) {
        const o = lump.visible ? lump : b, size = g ? (hold ? g.m.size : 1) : ride ? ride.size : 0.3 + 0.7 * made[k], at = hold || ride || { p: T.padAt(c, k, T.BALL.r) }; b.visible = o === b; place(o, at.p, hold ? at.q : [0, 0, 0, 1]); o.scale.setScalar(T.BALL.r * size); if (o === lump) o.morphTargetInfluences[0] = 1 - g.m.rough;
        else if (hold && !g.m.land) b.userData.draw(g.m.lit); else b.userData.show(100, now, g ? 1 : Math.max(0, Math.min(1, (made[k] - 0.55) / 0.4)));
      }
      if (land && land.turn) land.turn(k, up ? T.screwTurn(screw, up.p[2] - T.BALL.r) : 0);
      const boulder = snap && snap.items.find((x) => isBall(x) && x.side === k);      // (of three: the first)
      const ready = playing && snap.boulders[k] === 1 && !!boulder; setBoth(rings, k, ready && at4.makeScale(...[0, 0, 0].fill(1 + 0.15 * Math.sin(now / 180))).setPosition(v3([boulder.p[0], boulder.p[1], boulder.p[2] - T.BALL.r + 0.002])));
      // the steering arrow: on top of a rolling boulder, the way its stick pushes it (forward along its lane, sideways to the lane's right)
      const tilt = (snap && snap.sticks[k]) || [0, 0], m = Math.hypot(tilt[0], tilt[1]);
      const steered = playing && snap.boulders[k] === 2 && !!boulder && m > 0.15 && !T.inTree(c, k, boulder.p);      // (in the hollow tree it would show which way the boulder goes)
      if (!steered) { setBoth(shafts, k, null); setBoth(heads, k, null); } else {
        const a = c.table.ang + (k ? Math.PI : 0), f = [Math.cos(a), Math.sin(a)], r = [Math.sin(a), -Math.cos(a)], L = 0.02 + 0.04 * Math.min(1, m);
        const w = [f[0] * tilt[0] + r[0] * tilt[1], f[1] * tilt[0] + r[1] * tilt[1]];          // (the stick's own directions, as the host pushes)
        const base = [boulder.p[0], boulder.p[1], boulder.p[2] + (boulder.kind ? T.SPLIT.r : T.BALL.r) + 0.012], dir = new THREE.Vector3(w[0], 0, -w[1]).normalize();
        const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir), along = (l) => v3(base).addScaledVector(dir, l);
        setBoth(shafts, k, at4.compose(along(L / 2), turn, new THREE.Vector3(1, L, 1))); setBoth(heads, k, at4.compose(along(L + 0.009), turn, one3));
      }
    }
    lastMade = now;
  }
  // ---- money popping up: '-25' out of the tray a block was taken from, '+20' where a boulder picked up gold, a refund over the side's shelf (state.events, numbered;
  // only events newer than the first state this page saw, so a page that joins does not get a burst)
  const pops = [];
  let seenEvn = null;
  function popText(text, colour) {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 96;
    const g = cv.getContext('2d'); g.font = 'bold 64px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 8; g.strokeStyle = 'rgba(0,0,0,0.6)'; g.strokeText(text, 128, 48); g.fillStyle = colour; g.fillText(text, 128, 48);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthTest: false }));
    sp.scale.set(0.09, 0.034, 1); root.add(sp); return sp;
  }
  function drawPops(state, c, now) {
    const evs = (state && state.events) || [], top = evs.length ? evs[evs.length - 1].n : 0;
    if (seenEvn === null || !c) seenEvn = top;
    for (const e of evs) if (e.n > seenEvn && c) {
      const at = e.p || (e.amount < 0 && (c.trays[e.side][e.what] || c.trays[e.side].trap)) || c.shelves[e.side].p;
      const sp = popText(`${e.amount > 0 ? '+' : ''}${e.amount}`, e.amount < 0 ? '#ff7a6b' : '#ffd84a');
      pops.push({ sp, from: [at[0], at[1], at[2] + 0.05], t0: now });
    }
    seenEvn = Math.max(seenEvn, top);
    for (let i = pops.length - 1; i >= 0; i--) {
      const p = pops[i], f = (now - p.t0) / 1500;
      if (f >= 1) { root.remove(p.sp); p.sp.material.map.dispose(); p.sp.material.dispose(); pops.splice(i, 1); continue; }
      place(p.sp, [p.from[0], p.from[1], p.from[2] + 0.12 * f]); p.sp.material.opacity = 1 - f * f;
    }
  }

  // ---- the wards no block may cross: a long box round the last stretch before each gate, over the gate, and round the way to the ear: a thin, pale shimmer between small standing
  // stones (land.js), with fine bright edges. It is exactly as big as the space where a block bursts (course.js inWard)
  // (one colour all over, so which side of it is drawn first does not show: one draw call, not a back and a front)
  const wardM = new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true, transparent: true, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false });
  const drift = { value: 0 };                                                                    // (slow bands of light that rise through it)
  wardM.onBeforeCompile = (s) => {
    s.uniforms.drift = drift; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float drift;\nvarying vec3 vAt;')
      .replace('#include <color_fragment>', '#include <color_fragment>\nfloat along = vAt.x + vAt.z, wave = sin(vAt.y * 190.0 - drift * 1.1 + 2.2 * sin(along * 26.0 + drift * 0.35)) * sin(along * 61.0 - drift * 0.5);\nif (vColor.a < 0.5) diffuseColor.a *= 0.75 + 0.9 * smoothstep(0.1, 0.9, wave);');
  };
  let ward = null, wardKey = null;
  function drawWards(c, now) {
    const key = c ? JSON.stringify([c.table, c.map, c.height, c.features]) : null;
    if (key !== wardKey) {
      wardKey = key; if (ward) { root.remove(ward); ward.geometry.dispose(); ward = null; }
      if (c) {
        const p = [], col = [], idx = [], H = T.C.WARD.h, PALE = [0.88, 0.94, 0.92];
        const quad = (a, b, z0, z1, f0, f1) => { const k = p.length / 3; for (const [q, z, f] of [[a, z0, f0], [b, z0, f0], [b, z1, f1], [a, z1, f1]]) { p.push(q[0], q[2] + z, -q[1]); col.push(...PALE, f); } idx.push(k, k + 1, k + 2, k, k + 2, k + 3); };
        const line = (a, b, z) => quad(a, b, z - 0.0008, z + 0.0008, 0.95, 0.95), lid = (a, b, d, e) => { const k = p.length / 3; for (const q of [a, b, d, e]) { p.push(q[0], q[2] + H, -q[1]); col.push(...PALE, 0.07); } idx.push(k, k + 1, k + 2, k, k + 2, k + 3); };
        // from the top of a wall (z0 over the floor) up to the ceiling
        const side = (a, b, z0) => { quad(a, b, z0, H, 0.3, 0.1); line(a, b, H); line(a, b, z0 + 0.001); };
        for (const k of [0, 1]) {
          const l = c.lanes[1 - k], from = l.length - c.wards[k], cuts = [from, ...l.cumMain.filter((x) => x > from + 0.004)], P = cuts.map((x) => T.along(l.main, l.cumMain, x)).concat([c.tracks[k].P[0]]), W = T.way(P), y = T.C.LANE_W / 2 + T.C.RAIL_T / 2;
          for (let i = 0; i < P.length - 1; i++) { const q = (n, s) => W.at(W.cum[n], s * y, 0); for (const s of [1, -1]) side(q(i, s), q(i + 1, s), T.C.RAIL_H); lid(q(i, 1), q(i + 1, 1), q(i + 1, -1), q(i, -1)); }
          side(W.at(0, y, 0), W.at(0, -y, 0), 0.001);                                             // (across the lane, where it begins; it goes on over the gate, to where the way to the ear begins)
          const V = T.trackWay(c.tracks[k].P), e = (T.C.TRACK.half + T.C.TRACK.wall) / 2;
          for (let i = 0; i < V.P.length - 1; i++) { const q = (n, s) => V.at(V.cum[n], s * e, 0); for (const s of [1, -1]) side(q(i, s), q(i + 1, s), T.C.TRACK.top); lid(q(i, 1), q(i + 1, 1), q(i + 1, -1), q(i, -1)); }
        }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setIndex(idx);
        ward = new THREE.Mesh(g, wardM); ward.renderOrder = 2; root.add(ward);
      }
    }
    drift.value = (now / 1000) % 1e4;
  }
  // a block that burst on one, or a fixed one that missed the course: its pieces fly
  let seenBurst = null;
  function drawBursts(state, now) {
    const list = (state && state.bursts) || [], top = list.length ? list[list.length - 1].n : 0;
    if (seenBurst === null) seenBurst = state ? (state.evn || 0) : null;
    for (const b of list) if (seenBurst !== null && b.n > seenBurst) nature.fly(b.kind, b.p, b.n, b.side, now);
    if (seenBurst !== null) seenBurst = Math.max(seenBurst, top);
  }
  // held: where somebody's fists have the virtual table now, and how big, or where its stones have moved it ({ cx, cy, ang, hx, hy, z }), or null: all of it moves as one, and only the plain table and the band round it get the size at once; the course is laid on it when it is let go. The general board stays where it is (stands.still)
  function hold(t, held) {
    const on = !!(t && held), a = on ? held.ang - t.ang : 0, c = Math.cos(a), s = Math.sin(a);
    root.rotation.y = a;
    if (on) root.position.set(held.cx - (t.cx * c - t.cy * s), held.z - t.z, -(held.cy - (t.cx * s + t.cy * c))); else root.position.set(0, 0, 0);
  }
  function update({ state, course, snap, tables, pointed, now, clock, hands, held, note, touches }) {
    const open = !!state && state.phase === 'setup' && state.page === 'tables', seen = A.shown(state, held), was = state && state.table;
    hold(state && state.table, held);
    drawPops(state, course, now || 0);
    drawTables(tables || [], pointed, open);
    drawVirtual(was && Object.assign({}, was, { hx: seen.table.hx, hy: seen.table.hy }), open, held);
    drawCourse(course);
    drawGates(state, now || 0); drawBridges(state, snap, course); drawBellies(snap, course); drawTrees(snap, course); drawTraps(state, snap, course, now || 0);
    drawWards(course, now || 0);
    drawLamps(course, state, now || 0);
    drawBursts(state, now || 0);
    wake.update(state, now || 0);
    giants.update(state, snap, course, now || 0, clock === undefined ? now || 0 : clock);
    hands3d.update(course, snap && snap.pulls, snap && snap.boulders, now || 0, snap && made);
    drawTrays(state, snap, course);
    drawSticks(course, snap && snap.sticks);
    drawBodies(course, snap, state, now || 0); blocks.update(now || 0); owls.update(state, snap, course, kit, now || 0, nature.fly);
    nature.update(state, hands, now || 0, course, clock);
    stands.update({ state: seen, course, note, touches, build: snap && snap.build, now: now || 0 });
  }
  return { root, update, land: () => land };
}
