// Draws each side's stand (models/tunnels.glb, made in Blender by models/tunnels.py): one ledge with the controls, which are the small hand's foot, the stick and the pedestals for the stones, and beside them where
// a side chooses its traps (selector.js): the two tunnels, and the traps on their way out of one
// tunnel, over the stand and into the other (carousel.js), from the turn that the host sends (Rule 1); with them the trunk and the moss bed (rules.js ROW; blocks-draw.js makes them). THREE is handed in.
//   const sel = createSelector(THREE, blocks);  sel.group;  sel.ready() -> is it loaded
//   sel.update(course, turns: [side 0's, 1's], dear: [side 0's: for each of the ROW, can it not buy one now, ...], row: what comes round (rules.js rowOf), tilts: [how far that side's stick is pushed: [forward, right], -1 to 1, ...]);  sel.mini(id, side) -> the small trap by itself, for a hand, about its own middle (null: there is none)
// Draw calls: the stone, the lights and the prices: three for both sides together, and one more for each kind of trunk, moss bed, owl or ramp that is out of the tunnels.
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createPair } from './blocks-draw.js';

const T = window.TUMBLE, GLOW = window.APP.SIDES.map((s) => s.glow), DIM = 0.12, DARK = 0x777777;      // (what cannot be paid for: how bright its light still is; its stone, as the blocks': blocks-draw.js)
const SLATE = { p: [-0.0563, 0, 0.0036], size: [0.036, 0.0095], lean: (13 * Math.PI) / 180 };      // where the price goes (its middle; across, up)

export function createSelector(THREE, blocks) {
  const group = new THREE.Group(), colours = GLOW.map((c) => new THREE.Color(c)), V = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1); group.visible = false;
  let whole = true, leans = [], part = null, key = null, moving = null, light = null, prices = null, looks = null, rows = [], goods = null, shown = '';
  new GLTFLoader().loadAsync(new URL('models/tunnels.glb', import.meta.url).href).then(({ scene }) => { const all = {}; scene.updateMatrixWorld(true); scene.traverse((o) => { if (o.isMesh) all[o.name] = o; }); looks = { stone: Object.assign(all.tunnels.material, { vertexColors: true }), light: new THREE.MeshBasicMaterial({ vertexColors: true }) }; looks.stone.map.anisotropy = 4; part = all; },
    (e) => console.error('tumblekeep: the tunnels did not load', e));

  // joins parts: [{ mesh, m (Matrix4), side }] into one geometry. lit: with the side's colour instead of a picture -> it, with where each part begins
  function join(list, lit) {
    const g = new THREE.BufferGeometry(), a = { position: [], normal: [], uv: [], color: [] }, I = [], at = [];
    for (const { mesh, m, side } of list) {
      const full = m.clone().multiply(mesh.matrixWorld), G = mesh.geometry, P = G.attributes, k = a.position.length / 3, i0 = I.length;
      for (let j = 0; j < P.position.count; j++) {
        V.fromBufferAttribute(P.position, j).applyMatrix4(full); a.position.push(V.x, V.y, V.z);
        if (lit) { const c = colours[side]; a.color.push(...['r', 'g', 'b'].map((n, i) => c[n] * (P.color ? P.color.getComponent(j, i) : 1))); } else { a.color.push(1, 1, 1); V.fromBufferAttribute(P.normal, j).transformDirection(full); a.normal.push(V.x, V.y, V.z); a.uv.push(P.uv.getX(j), P.uv.getY(j)); }
      }
      for (const i of G.index.array) I.push(k + i); at.push({ v: k, n: P.position.count, i: I.slice(i0) });
    }
    for (const [n, w] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]]) if (a[n].length) g.setAttribute(n, new THREE.Float32BufferAttribute(a[n], w)); g.setIndex(I); return { g, at };
  }
  const mesh = (g, look) => { const m = new THREE.Mesh(g, look); m.frustumCulled = false; group.add(m); return m; };
  const pose = ({ p, q, size }) => new THREE.Matrix4().compose(new THREE.Vector3(p[0], p[2], -p[1]), new THREE.Quaternion(q[0], q[2], -q[1], q[3]), new THREE.Vector3(size, size, size));

  // everything in the table's frame, so that a table that is moved takes it along
  function build(c) {
    for (const m of [moving, light, prices]) if (m) m.geometry.dispose(); group.clear(); shown = ''; leans = []; prices = null;
    const at = (p, k) => { const [u, v, z] = T.fromCommon(c, p); return new THREE.Matrix4().compose(new THREE.Vector3(u, z, -v), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), k ? Math.PI : 0), ONE); }, on = c.tunnels.length > 0, homes = c.shelves.map((s, k) => at(s.p, k).multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.16 + T.C.TUNNELS.wide / 2)));      // (the ledge's own frame is the tunnels')
    // the ledges with all that stands still, the sticks, which lean() writes, and the traps in both rows, each as it is by itself; update() puts them in their places. Without traps a last row of stones closes the ledge
    const I = new THREE.Matrix4(), ids = on ? T.TRAPS.filter((id) => part[`mini_${id}`]) : [], both = (mesh, own) => homes.map((m, side) => ({ mesh, m: own ? I : m, side, own })), stone = [...both(on ? part.tunnels : part.end), ...both(part.controls), ...both(part.stick, true)], stand = stone.length, lights = [...(on ? both(part.glow) : []), ...both(part.controls_glow), ...both(part.stick_glow, true)].map((x, i) => ({ ...x, still: !on || i > 1 })), fixed = lights.length; rows = [];
    homes.forEach((home, side) => ids.forEach((id) => { const row = { side, home, i: T.TRAPS.indexOf(id), stone: stone.length, light: null }; stone.push({ mesh: part[`mini_${id}`], m: I, side, i: row.i }); if (part[`mini_${id}_glow`]) { row.light = lights.length; lights.push({ mesh: part[`mini_${id}_glow`], m: I, side, i: row.i }); } rows.push(row); }));
    goods ||= T.ROW.flatMap((id, i) => (T.goods(i) === 'trap' ? [] : [{ i, pair: createPair(THREE, (side) => blocks.make(id, side, true)), up: new THREE.Matrix4().makeTranslation(0, T.HELD[id][2] / 2, 0) }])); for (const r of on ? goods : []) { r.homes = homes; group.add(r.pair.mesh); }
    const s = join(stone), l = join(lights, true); moving = mesh(s.g, looks.stone); light = mesh(l.g, looks.light);
    moving.userData = { at: s.at, fixed: stand, p: s.g.attributes.position.array.slice(), n: s.g.attributes.normal.array.slice(), c: s.g.attributes.color.array.slice(), of: stone.map((x) => (x.i === undefined ? null : x)) }; light.userData = { at: l.at, p: l.g.attributes.position.array.slice(), c: l.g.attributes.color.array.slice(), fixed, of: lights.map((x) => (x.still ? null : x)) };      // (of: whose, and which of the ROW; the tunnels' own lights go with what is on the stand; null: never dark)
    moving.userData.rods = c.sticks.map((p, side) => ({ home: at(p, side), parts: [[moving, moving.userData, s.at[stand - 2 + side]], [light, light.userData, l.at[fixed - 2 + side]]] })); whole = true; s.g.attributes.position.onUpload(() => { whole = false; });
    if (on) prices = mesh(slates(homes), looks.price ||= new THREE.MeshBasicMaterial({ map: priceTag(), transparent: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  }
  function slates(homes) {
    const g = new THREE.BufferGeometry(), P = [], [w, h] = SLATE.size;
    for (const home of homes) for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { V.set(SLATE.p[0] + (b * h * Math.cos(SLATE.lean)) / 2, SLATE.p[2] + (b * h * Math.sin(SLATE.lean)) / 2, (a * w) / 2).applyMatrix4(home); P.push(V.x, V.y, V.z); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1].flatMap(() => [0, 0, 1, 0, 1, 1, 0, 1]), 2)); g.setIndex([0, 4].flatMap((k) => [k, k + 1, k + 2, k, k + 2, k + 3])); return g;
  }
  function priceTag() {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 68 * T.ROW.length; const g = cv.getContext('2d'), t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    T.ROW.forEach((_, i) => { g.setTransform(1, 0, 0, 1, 0, 68 * i);                  // (one under the other; update() shows the one of what stands there)
    g.fillStyle = '#ffd84a'; g.beginPath(); g.arc(70, 34, 22, 0, 7); g.fill(); g.strokeStyle = '#a8801a'; g.lineWidth = 4; g.beginPath(); g.arc(70, 34, 15, 0, 7); g.stroke(); g.fillStyle = '#ffd84a'; g.font = '800 52px Georgia, serif'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(String(T.T.COST[T.goods(i)]), 104, 37); }); return t;
  }

  // the sticks, as far as they are pushed: only their own points are written and sent again (all of them, while a whole new picture has not been sent yet: whole)
  function lean(tilts) {
    moving.userData.rods.forEach(({ home, parts }, k) => {
      const t = (tilts && tilts[k]) || [0, 0]; if (leans[k] && leans[k][0] === t[0] && leans[k][1] === t[1]) return; leans[k] = [t[0], t[1]];
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), V.set(t[0] * T.STICK.LEAN, T.STICK.H, t[1] * T.STICK.LEAN).normalize()), m = home.clone().multiply(new THREE.Matrix4().makeRotationFromQuaternion(q)), m3 = new THREE.Matrix3().setFromMatrix4(m);
      for (const [mesh_, from, { v, n }] of parts) for (const [name, own] of [['position', from.p], ['normal', from.n]]) {
        if (!own) continue; const a = mesh_.geometry.attributes[name]; for (let j = v; j < v + n; j++) { V.fromArray(own, 3 * j); if (name === 'normal') V.applyMatrix3(m3); else V.applyMatrix4(m); a.setXYZ(j, V.x, V.y, V.z); }
        if (!whole) a.addUpdateRange(3 * v, 3 * n); a.needsUpdate = true;
      }
    });
  }
  function update(c, turns, dear, row, tilts) {
    group.visible = !!(part && c); if (!group.visible) return;
    const on = c.tunnels.length > 0, k = JSON.stringify([c.table.hx, c.table.hy, T.ROW, on]); if (k !== key) { key = k; build(c); }
    group.position.set(c.table.cx, c.table.z, -c.table.cy); group.rotation.y = c.table.ang; lean(tilts);
    for (const r of goods) r.pair.look(); const now = JSON.stringify([turns, dear, row]); if (now === shown) return; shown = now;
    const S = moving.userData, L = light.userData, n = [0, 0], N = row.length, posed = (r) => { const i = row.indexOf(r.i); return i < 0 ? { hidden: true } : T.carouselPose(i, turn(r.side), N); }, turn = (side) => ((turns[side] % N) + N) % N, m3 = new THREE.Matrix3(), stands = (side) => row[Math.round(turn(side)) % N];
    const put = (mesh_, from, { v, n: many, i }, m, o) => { const G = mesh_.geometry; if (m) for (let j = v; j < v + many; j++) { V.fromArray(from.p, 3 * j).applyMatrix4(m); G.attributes.position.setXYZ(j, V.x, V.y, V.z); if (from.n) { V.fromArray(from.n, 3 * j).applyMatrix3(m3).normalize(); G.attributes.normal.setXYZ(j, V.x, V.y, V.z); } } G.index.array.set(i, n[o]); n[o] += i.length; };
    for (let j = 0; j < S.fixed; j++) put(moving, S, S.at[j], null, 0); for (let j = 0; j < L.fixed; j++) put(light, L, L.at[j], null, 1);
    for (const r of rows) { const w = posed(r); if (w.hidden) continue; const m = r.home.clone().multiply(pose(w)); m3.setFromMatrix4(m); put(moving, S, S.at[r.stone], m, 0); if (r.light !== null) put(light, L, L.at[r.light], m, 1); }
    if (on) for (const r of goods) r.pair.set(r.homes.map((home, side) => { const w = posed({ i: r.i, side }); return w.hidden ? null : home.clone().multiply(pose(w)).multiply(r.up); }), dear.map((d) => d[r.i]));
    if (on) { const uv = prices.geometry.attributes.uv; for (const side of [0, 1]) { const i = stands(side); [i + 1, i + 1, i, i].forEach((y, j) => uv.setY(4 * side + j, 1 - y / T.ROW.length)); } uv.needsUpdate = true; }
    for (const [mesh_, from, dim] of [[moving, S, new THREE.Color(DARK).r], [light, L, DIM]]) from.at.forEach(({ v, n: many }, j) => { const o = from.of[j]; if (!o) return; const f = dear[o.side][o.i ?? stands(o.side)] ? dim : 1; for (let q = 3 * v; q < 3 * (v + many); q++) mesh_.geometry.attributes.color.array[q] = from.c[q] * f; });
    for (const [mesh_, count] of [[moving, n[0]], [light, n[1]]]) { const G = mesh_.geometry; G.setDrawRange(0, count); G.index.needsUpdate = true; for (const a of Object.values(G.attributes)) { a.clearUpdateRanges(); a.needsUpdate = true; } } whole = true;
  }
  const minis = {};
  function mini(id, side) {
    if (!part || !part[`mini_${id}`]) return null;
    const made = minis[`${id} ${side}`] ||= (() => { const o = new THREE.Matrix4().makeTranslation(0, -0.01, 0), a = [new THREE.Mesh(join([{ mesh: part[`mini_${id}`], m: o, side }]).g, looks.stone)]; if (part[`mini_${id}_glow`]) a.push(new THREE.Mesh(join([{ mesh: part[`mini_${id}_glow`], m: o, side }], true).g, looks.light)); return a; })();
    const g = new THREE.Group(); g.add(...made.map((m) => m.clone())); return g;
  }
  return { group, update, mini, ready: () => !!part };
}
