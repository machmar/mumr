// Draws a map's land (land.js) with THREE: loads the kit once (models/kit.glb, made in Blender by models/build.py) and the giants of the map in use
// (models/<map>.glb), and joins the strips, the columns, the ground and every piece that stands still into one mesh, the two giants into one
// instanced mesh (into a plain one on a map whose halves are mirrored), their arms where a map has them into one more, what shines into one mesh a side, and the gates' doors and eyes apart. So a whole
// map is eight or nine draw calls, and the two sticks, which move, two more for both.
// When a giant falls (wake.js draws that), it, its pines and its life are left out here: they lie at the ends of their lists, so that takes no draw call.
//   const kit = await loadKit(THREE);  kit.giants(map, ready) -> are this map's giants here? If not they are fetched now, and ready() is called when they are
//   kit.stone(points): a mesh of the kit's stone from a list as land.js makes them (the hands' posts on a map without giants)
//   kit.land(landscape(...)) -> Group (its map's giants must be here; dispose() it; open(side, f): that gate's doors, 0 shut to 1 swung open; turn(side, f): its stone screw, mill(f): its millstone, belly(side, f): its giant's belly and the road on it, 0 asleep to 1 up, tree(side, balls): the light of the boulders in its hollow tree, bridge(side, n, lies): its crumbling bridge after n boulders, lies: where each of its stones is ({ p, q }, null: in the road), traps(traps, wide): the shared state's traps, with their buttons where those lie, and how far a piece (land.js `traps`) is open (0 to 1), loose(what, side): a 'trap' or a 'button' for a hand or a tray, on a map that has them;
//     for a giant's ending: whole(side, yes): is that giant there; dark(side, from, reach): its side's lines are out up to `reach` m from there; ruin(pines, still): the pines that fall and the bare ground, with their bones; parts: the giant and its eyelids as in the .glb, asleep: the same as they are seen, its own arm with it; skin, stone, reach);  kit.sticks() -> Group with both sides' sticks, set(side, m4): where that one's foot is and how it leans
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const GLOW = window.APP.SIDES.map((s) => s.glow);

export async function loadKit(THREE) {
  const parts = async (file) => { const { scene } = await new GLTFLoader().loadAsync(new URL(`models/${file}.glb`, import.meta.url).href), out = {}; scene.updateMatrixWorld(true); scene.traverse((o) => { if (o.isMesh) out[o.name] = o; }); return out; };
  const part = await parts('kit');
  const stone = part.gate.material.clone(); stone.vertexColors = true; stone.map.anisotropy = 4;
  const glow = GLOW.map((c) => { const m = part.eye.material.clone(); m.color.set(c); m.vertexColors = true; return m; });

  const list = () => ({ p: [], n: [], t: [], c: [], i: [] });
  const UP = new THREE.Vector3(0, 1, 0), at = (x, y, z, yaw, s, flip) => new THREE.Matrix4().compose(new THREE.Vector3(x, z, -y), new THREE.Quaternion().setFromAxisAngle(UP, yaw), new THREE.Vector3(flip ? -s : s, s, s));
  // the land's own points: (x, y, z) up is z becomes THREE (x, z, -y)
  function own(o, L) { for (let k = 0; k < L.p.length; k += 3) o.p.push(L.p[k], L.p[k + 2], -L.p[k + 1]); for (let k = 0; k < (L.n || []).length; k += 3) o.n.push(L.n[k], L.n[k + 2], -L.n[k + 1]); for (const k of ['t', 'c', 'i']) for (const v of L[k] || []) o[k].push(v); return o; }
  const v = new THREE.Vector3();
  function add(o, mesh, m) {
    const a = mesh.geometry.attributes, k = o.p.length / 3, full = m.clone().multiply(mesh.matrixWorld);
    for (let j = 0; j < a.position.count; j++) {
      v.fromBufferAttribute(a.position, j).applyMatrix4(full); o.p.push(v.x, v.y, v.z);
      v.fromBufferAttribute(a.normal, j).transformDirection(full); o.n.push(v.x, v.y, v.z);
      if (a.uv) o.t.push(a.uv.getX(j), a.uv.getY(j));
      if (a.color) o.c.push(a.color.getX(j), a.color.getY(j), a.color.getZ(j)); else o.c.push(1, 1, 1);
    }
    const I = mesh.geometry.index.array, turn = full.determinant() < 0; for (let j = 0; j < I.length; j += 3) o.i.push(I[j] + k, I[j + (turn ? 2 : 1)] + k, I[j + (turn ? 1 : 2)] + k);      // (in a mirror a triangle's corners go round the other way)
  }
  function geometry(o, shines) {
    const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute('position', f(o.p, 3)); g.setAttribute('color', f(o.c, 3)); g.setIndex(o.i);
    if (!shines) { g.setAttribute('normal', f(o.n, 3)); g.setAttribute('uv', f(o.t, 2)); }
    g.computeBoundingSphere(); return g;
  }
  // each map's giants once they are here: { part, skin, giant (its geometry), flat(name): a piece as land.js wants it, z up }. Only the map in use keeps its pictures on the graphics card
  const maps = new Map(); let shown = null;
  function giants(map, ready) {
    if (map !== shown) { const old = maps.get(shown); if (old && old.skin) for (const m of [old.skin, ...(old.hand ? [old.hand.mesh.material] : []), ...(old.belly ? [old.belly.skin] : []), ...(old.logs ? [old.logs.short.material] : [])]) for (const t of [m.map, m.normalMap, m.emissiveMap]) if (t) t.dispose(); shown = map; }
    if (!maps.has(map)) {
      maps.set(map, {});
      const under = window.TUMBLE.mapById(map).belly ? parts('belly') : null, trees = window.TUMBLE.mapById(map).trees ? parts('log') : null;      // (the belly under its road; its hollow trees)
      const moves = window.TUMBLE.handMoves(map), file = moves && parts(`giant_hand_${map}`).catch((e) => console.error(`tumblekeep: the hand of ${map}'s giants did not load, their boulders grow by themselves`, e));
      Promise.all([parts(map), file, under, trees]).then(([p, q, belly, logs]) => {
        const skins = list(); for (const n of ['giant', 'eyelids']) add(skins, p[n], new THREE.Matrix4());
        const giant = geometry(skins); giant.deleteAttribute('color');
        // (the arm that makes the boulders is drawn by giant-hand-draw.js, at rest too: its triangles are left out of the giant here)
        const hand = q && q.arm && { mesh: q.arm, data: q.arm.userData, arm: window.TUMBLE.makeArm(q.arm.userData), moves }; if (hand && hand.data.cut.length) { const gone = new Set(hand.data.cut); giant.setIndex(skins.i.filter((_, i) => !gone.has(Math.floor(i / 3)))); }
        const flatOf = ({ geometry: g }) => { const a = g.attributes, up = (b) => { const o = []; for (let j = 0; j < b.count; j++) o.push(b.getX(j), -b.getZ(j), b.getY(j)); return o; }; return { p: up(a.position), n: up(a.normal), t: [...a.uv.array], i: [...g.index.array] }; }, flat = (n) => flatOf(p[n]);
        // (what falls to stones is the giant as it is seen asleep, with that arm: ending.js)
        const asleep = { giant: flat('giant'), eyelids: flat('eyelids') }; if (hand && hand.data.part === 'giant') { const { skinIndex: B, skinWeight: w } = q.arm.geometry.attributes, names = q.arm.skeleton.bones.map((b) => b.name); asleep.giant = window.TUMBLE.wholeGiant(asleep.giant, hand.data, { ...flatOf(q.arm), by: Array.from({ length: B.count }, (_, k) => [0, 1, 2, 3].map((j) => [names[B.getComponent(k, j)], w.getComponent(k, j)])) }); }
        Object.assign(maps.get(map), { part: p, skin: p.giant.material, giant, hand, flat, asleep, logs, belly: belly && { skin: belly.belly.material, shape: flatOf(belly.belly) } }); ready();
      }, (e) => console.error(`tumblekeep: the giants of ${map} did not load, plain boxes instead`, e));
    }
    return !!maps.get(map).skin;
  }
  // the sticks: both sides' stone in one mesh, their shining tips in another
  function sticks() {
    const g = new THREE.Group(), of = (name, shines, look) => { const o = list(); add(o, part[name], new THREE.Matrix4()); const m = new THREE.InstancedMesh(geometry(o, shines), look, 2); g.add(m); return m; }, white = glow[0].clone(); white.color.set(0xffffff);
    const all = [of('stick', false, stone), of('stick_tip', true, white)]; GLOW.forEach((c, k) => all[1].setColorAt(k, new THREE.Color(c)));
    g.set = (k, m4) => { for (const m of all) { m.setMatrixAt(k, m4); m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); } }; return g;
  }

  function land(L) {
    const { part: mine, skin, giant, hand, flat, asleep, belly, logs } = maps.get(L.map), all = Object.assign({}, part, mine), T_ = window.TUMBLE;
    const plans = hand && [0, 1].map((k) => T_.planHand(hand.arm, hand.moves, L, L.course, k)), rides = plans ? plans.flatMap((h) => hand.data.pines.map((p) => T_.fromHand(h, p.slice(0, 3).map((x, i) => 10 * x + h.o[i])))) : [], onArm = (q) => q.part === 'pine' && rides.some((p) => Math.hypot(p[0] - q.x, p[1] - q.y, p[2] - q.z) < 0.004);      // (the pines that ride on those arms are drawn with them)
    const g = new THREE.Group(), still = own(list(), L.stone), shine = L.glow.map((x) => own(list(), x));
    const doors = { door_left: [], door_right: [] }, eyes = [], apart = (o, some) => { const n = o.i.length; for (const q of some) add(o, all[q.part], at(q.x, q.y, q.z, q.yaw, q.s, q.flip)); return o.i.splice(n); }, stands = L.place.filter((q) => q.gate === undefined && !onArm(q));
    for (const q of L.place) if (q.gate !== undefined) { if (q.part === 'eye') eyes[q.gate] = q; else doors[q.part][q.gate] = q; }
    // (what goes with a giant is kept at the ends: side 0's pines, all that stays, side 1's pines; the life last)
    for (const q of stands) if (q.on === undefined && q.part !== 'life') add(q.glow === undefined ? still : shine[q.glow], all[q.part], at(q.x, q.y, q.z, q.yaw, q.s, q.flip));
    // (the pines on a belly, as one with it: which points are whose)
    const riders = L.bellies.flatMap((q, k) => q.pines.map((p) => { const from = still.p.length / 3; add(still, all.pine, at(p.x, p.y, p.z, p.yaw, p.s)); return { q, p, from, to: still.p.length / 3 }; }));
    const wood = [0, 1].map((k) => apart(still, stands.filter((q) => q.on === k))), life = [0, 1].map((k) => apart(shine[k], stands.filter((q) => q.part === 'life' && q.glow === k))); still.i = wood[0].concat(still.i, wood[1]); shine.forEach((o, k) => { o.i = o.i.concat(life[k]); });
    const lying = L.giants.filter((q) => q.part === 'giant'), where = (q) => at(q.x, q.y, 0, q.yaw, q.s, q.flip); let both;
    if (lying.some((q) => q.flip)) { const o = list(); for (const q of lying) add(o, { geometry: giant, matrixWorld: new THREE.Matrix4() }, where(q)); const j = geometry(o); j.deleteAttribute('color'); both = new THREE.Mesh(j, skin); }      // (instances cannot be mirrored)
    else { both = new THREE.InstancedMesh(giant, skin, 2); lying.forEach((q, k) => both.setMatrixAt(k, where(q))); both.computeBoundingSphere(); }
    const set = window.TUMBLE.limbs(Object.assign({}, L, { giants: L.giants.filter((q) => !q.turns && !(plans && q.part !== 'giant' && q.part === hand.moves.part && !hand.moves.left)) }), (n) => (plans && n === hand.moves.part && hand.moves.left ? hand.moves.left(flat(n)) : flat(n))), limbs = [];
    if (set.i.length) { const o = geometry(own(list(), Object.assign(set, { c: [] }))); o.deleteAttribute('color'); limbs.push(new THREE.Mesh(o, skin)); }
    const one = (part, shines) => { const o = list(); add(o, part, new THREE.Matrix4()); return geometry(o, shines); };
    const leaves = Object.keys(doors).map((n) => new THREE.InstancedMesh(one(part[n]), stone, 2)), lit = eyes.map((q, k) => { const m = new THREE.Mesh(one(part.eye, true), glow[k]); m.applyMatrix4(at(q.x, q.y, q.z, q.yaw, 1)); return m; });
    // the doors swing open, away from whoever broke them, against the walls of the track behind
    g.open = (k, f) => { leaves.forEach((m, i) => { const q = Object.values(doors)[i][k]; m.setMatrixAt(k, at(q.x, q.y, q.z, q.yaw + (i ? -1 : 1) * 1.27 * f, 1)); m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); }); lit[k].visible = f === 0; };
    for (const k of [0, 1]) g.open(k, 0);
    // the stone screws (screw.js): both in one mesh, their shining rims in another; turn(side, how far)
    const W = L.screws || [], screws = [];
    if (W.length) {
      const s = window.TUMBLE.screwShape(W[0]), a = new THREE.InstancedMesh(geometry(own(list(), s.stone)), stone, 2), b = new THREE.InstancedMesh(geometry(own(list(), s.rim), true), new THREE.MeshBasicMaterial(), 2); screws.push(a, b); GLOW.forEach((c, k) => b.setColorAt(k, new THREE.Color(c)));
      g.turn = (k, f) => { for (const m of screws) { m.setMatrixAt(k, at(W[k].x, W[k].y, W[k].z0, W[k].yaw + f, 1)); m.instanceMatrix.needsUpdate = true; } };
      for (const k of [0, 1]) g.turn(k, 0); for (const m of screws) m.computeBoundingSphere();
    }
    // the millstone: the round in the plaza's floor, turned by mill(how far)
    const M_ = L.giants.find((q) => q.turns), mill = M_ && new THREE.Mesh(one(mine.round), skin);
    if (mill) { mill.geometry.deleteAttribute('color'); mill.matrixAutoUpdate = false; g.mill = (f) => { mill.matrix.copy(at(M_.x, M_.y, M_.z, M_.yaw + f, M_.s)); mill.matrixWorldNeedsUpdate = true; }; g.mill(0); limbs.push(mill); }
    const loose = [];
    // the giants' bellies, and the road, the light and the pines on them: each point goes up as far as its side's belly is up now (`rise`: how far on a whole breath, less than 0 for side 1; the rest: how its normal changes)
    const up = { value: new THREE.Vector2() }, rising = (m, shades) => { m.onBeforeCompile = (s) => { risen(s); if (shades) s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal += rise.yzw * (rise.x < 0.0 ? up.y : up.x);'); }; return m; };
    const risen = (s) => { s.uniforms.up = up; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 rise;\nuniform vec2 up;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y += abs(rise.x) * (rise.x < 0.0 ? up.y : up.x);'); };
    const turned = (r) => { for (let i = 0; i < r.length; i += 4) { const y = r[i + 2]; r[i + 2] = r[i + 3]; r[i + 3] = -y; } return new THREE.Float32BufferAttribute(r, 4); }, lifted = (g_, l) => { if (!belly || !L.bellies.length) return g_; const r = new Float32Array((g_.attributes.position.count) * 4); r.set(T_.riseOf(L, l.p, l.n && l.n.length ? l.n : null)); for (const { q, p, from, to } of l === L.stone ? riders : []) { const [z] = T_.risen(q, [p.x, p.y], [0, 0, 1], p.z); for (let i = from; i < to; i++) r[4 * i] = z; } g_.setAttribute('rise', turned(r)); return g_; };
    const bellies = belly && L.bellies.length ? T_.bellies(L, belly.shape) : null; if (bellies) { const o = geometry(own(list(), { ...bellies, c: [] })); o.deleteAttribute('color'); o.setAttribute('rise', turned(new Float32Array(bellies.rise))); limbs.push(new THREE.Mesh(o, rising(belly.skin.clone(), true))); }
    g.belly = (k, f) => { up.value.setComponent(k, f); };
    // the hollow trees (log.js), a mesh each: tree(side, balls): the boulders in its trunk, [x, y, z, how bright] each (at most 3), shine through its knot holes and on its wood from within, in that side's colour
    const lights = [0, 1].map(() => ({ value: [0, 1, 2].map(() => new THREE.Vector4()) })), trees = !logs ? [] : (L.course.trees || []).flatMap((t, k) => {
      if (!t) return []; const o = list(); for (const [n, s, d] of T_.treeParts(t)) { const p = T_.treePoint(t, s, d, 0); add(o, logs[n], new THREE.Matrix4().makeBasis(new THREE.Vector3(t.dir[0], t.grade, -t.dir[1]), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-t.left[0], 0, t.left[1])).setPosition(p[0], p[2] - L.course.table.z, -p[1])); }
      const m = logs.short.material.clone(); m.emissive.set(GLOW[k]); m.onBeforeCompile = (s) => {
        s.uniforms.balls = lights[k]; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWood;\nvarying vec3 vOut;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWood = position;\nvOut = normal;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 balls[3];\nvarying vec3 vWood;\nvarying vec3 vOut;').replace('#include <emissivemap_fragment>', 'float lit = 0.0;\nfor (int i = 0; i < 3; i++) { vec3 to = balls[i].xyz - vWood; float far = length(to); lit += balls[i].w * (texture2D(emissiveMap, vEmissiveMapUv).r * smoothstep(0.11, 0.045, far) + 0.35 * smoothstep(0.06, 0.015, far) * max(0.0, dot(normalize(vOut), to / max(far, 0.001)))); }\ntotalEmissiveRadiance *= min(lit, 1.0);');
      };
      const j = geometry(o); j.deleteAttribute('color'); return [new THREE.Mesh(j, m)];
    });
    g.tree = (k, balls) => lights[k].value.forEach((v, i) => { const b = balls[i]; if (b) v.set(b[0], b[2], -b[1], b[3]); else v.set(0, 0, 0, 0); });
    // each side's lines go dark from its giant outwards when it dies
    const out = [0, 1].map(() => ({ from: { value: new THREE.Vector3() }, reach: { value: 0 } })), runes = shine.map((x, k) => {
      const m = glow[k].clone(); m.onBeforeCompile = (s) => {
        if (bellies) risen(s); s.uniforms.outFrom = out[k].from; s.uniforms.outReach = out[k].reach; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOut;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOut = position;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 outFrom;\nuniform float outReach;\nvarying vec3 vOut;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.03), smoothstep(0.0, 0.05, outReach - distance(vOut, outFrom)));');
      };
      return new THREE.Mesh(lifted(geometry(x, true), L.glow[k]), m);
    }), earth = new THREE.Mesh(lifted(geometry(still), L.stone), bellies ? rising(stone.clone(), true) : stone), shown_ = [true, true];
    // the crumbling bridges: each side's pieces in one mesh, their lines of light in another; a piece's points are moved here
    const B = L.bridges.map((b, k) => ['stone', 'glow'].map((n) => {
      const o = list(), from = [], shines = n === 'glow'; b.forEach((s) => { from.push(o.p.length / 3); const at0 = o.p.length / 3; own(o, Object.assign({}, s[n], { i: s[n].i.map((x) => x + at0) })); }); from.push(o.p.length / 3);
      const m = new THREE.Mesh(geometry(o, shines), shines ? runes[k].material : stone); m.frustumCulled = false; loose.push(m);      // (its stones may be carried anywhere)
      return { m, from, p: m.geometry.attributes.position.array.slice(), n: m.geometry.attributes.normal && m.geometry.attributes.normal.array.slice() };
    })), was = [];
    if (B.length) g.bridge = (k, n, lies) => {
      const T = window.TUMBLE, id = JSON.stringify([n, lies.map((x) => x && [...x.p, ...x.q].map((v) => Math.round(v * 1e4)))]); if (was[k] === id) return; was[k] = id; const v = new THREE.Vector3(), q = new THREE.Quaternion();
      L.bridges[k].forEach((s, j) => { const f = T.bridgePose(L.bridges[k], j, n, lies[j]); q.set(f.q[0], f.q[2], -f.q[1], f.q[3]); for (const { m, from, p, n: N } of B[k]) { const A = m.geometry.attributes; for (let i = from[j]; i < from[j + 1]; i++) { v.fromArray(p, 3 * i); v.x -= s.c[0]; v.y -= s.c[2]; v.z += s.c[1]; v.multiplyScalar(f.s).applyQuaternion(q); A.position.setXYZ(i, v.x + f.p[0], v.y + f.p[2], v.z - f.p[1]); if (N) { v.fromArray(N, 3 * i).applyQuaternion(q); A.normal.setXYZ(i, v.x, v.y, v.z); } } } });
      for (const { m } of B[k]) { m.geometry.attributes.position.needsUpdate = true; if (m.geometry.attributes.normal) m.geometry.attributes.normal.needsUpdate = true; }
    };
    // the traps that are set, with their buttons, and the rings of the places that are free (traps/): all their stone in one mesh, their light in one for each side. Made anew when one is set or its button is taken or laid; their parts are moved here
    const bits = {}, X = L.rings.length ? [stone, runes[0].material, runes[1].material].map((look, j) => { const m = new THREE.Mesh(geometry(list(), j > 0), look); m.frustumCulled = false; loose.push(m); return m; }) : []; let set_ = null, parts = [], posed = '';
    if (X.length) {
      const T = window.TUMBLE, cuts = [[earth, wood[0].length], ...runes.map((m) => [m, 0])], whole_ = cuts.map(([m]) => m.geometry.index.array.slice()), vals = new Map(); let hid = false, at = 0;
      g.loose = (what, n, k) => { const id = `${what} ${n} ${k}`; bits[id] ||= (() => { const x = (what === 'trap' ? T.trapOf({ kind: T.TRAPS[n] }) : T.buttonOf({ button: T.BUTTONS[n] })).loose(T.tools); return [new THREE.Mesh(geometry(own(list(), x.stone)), stone), new THREE.Mesh(geometry(own(list(), x.glow), true), glow[k])]; })(); const o = new THREE.Group(); o.add(...bits[id].map((m) => m.clone())); return o; };
      const build = (traps) => {
        const shapes = traps.map((x) => T.trapShape(T.tools, L, x, x.held)), lists = [list(), list(), list()], hides = shapes.flatMap((s) => s.hide); parts = [];
        const put = (x, n, s, j, k) => { const o = lists[k], from = o.p.length / 3, i0 = o.i.length; own(o, { ...s, i: s.i.map((i) => i + from) }); return { k, from: 3 * from, i: o.i.slice(i0), shut: o.p.slice(3 * from) }; };
        shapes.forEach((s, n) => s.parts.forEach((q) => { const x = traps[n]; parts.push({ n, x, by: q.by, j: q.j, of: [['stone', 0], ['glow', 1 + x.side], ['edge', 2 - x.side], ['land', 0]].filter(([w]) => q[w]).map(([w, k]) => Object.assign(put(x, n, q[w], q.j, k), { open: q.to ? own(list(), { p: q.to[w].p }).p : null })) }); }));
        for (const r of L.rings) if (!traps.some((x) => x.side === r.side && x.i === r.i)) parts.push({ of: [put(null, 0, r.glow, 0, 1 + r.side)] });
        X.forEach((m, j) => { m.geometry.dispose(); m.geometry = geometry(lists[j], j > 0); });
        // (what a trap has cut out of the still land is not drawn there)
        if (hides.length || hid) cuts.forEach(([m, off], j) => { const I = m.geometry.index; I.array.set(whole_[j]); for (const h of hides) for (const i of (j ? h.glow[j - 1] : h.stone) || []) I.array.fill(0, off + i, off + i + 3); I.needsUpdate = true; }); hid = hides.length > 0;
      };
      // traps: the state's; live: { its number: { p, q } }
      g.traps = (traps, now, live = {}) => {
        const id = JSON.stringify(traps.map((x) => [x.side, x.i, x.kind, x.button, x.at, x.off, x.held])), ms = Math.max(0, now - at); at = now; if (id !== set_) { build(traps); set_ = id; posed = ''; }
        const v = traps.map((x) => { const key = `${x.side} ${x.i} ${x.kind}`, was = vals.get(key) || {}, o = {}; for (const by of [T.trapOf(x), T.buttonOf(x)]) for (const [name, to] of Object.entries(by.want(x))) { const a = was[name] || 0, s = ms / (by.glide[name] || 250); o[name] = to > a ? Math.min(to, a + s) : Math.max(to, a - s); } vals.set(key, o); return o; });
        const key = JSON.stringify([v, live]); if (key === posed) return; posed = key; const n = [0, 0, 0], P = new THREE.Vector3(), q = new THREE.Quaternion(), c = new THREE.Vector3();
        for (const a of parts) {
          const s = a.x ? a.by.pose(v[a.n], a.j, traps[a.n], live[a.n]) : {}; if (!s) continue; if (s.q) { q.set(s.q[0], s.q[2], -s.q[1], s.q[3]); c.set(s.about[0], s.about[2], -s.about[1]); } const d = s.p || [0, 0, 0], f = s.f || 0;
          for (const { k, from, i, shut, open } of a.of) {
            // (edge: what it has of the light on that road's own walls, in the colour of the side whose road it is; land: what it has of the still land's stone)
            const G_ = X[k].geometry; G_.index.array.set(i, n[k]); n[k] += i.length;
            for (let j = 0; j < shut.length; j += 3) { P.set(...[0, 1, 2].map((m) => (open ? shut[j + m] + (open[j + m] - shut[j + m]) * f : shut[j + m]))); if (s.q) P.sub(c).applyQuaternion(q).add(c); G_.attributes.position.setXYZ((from + j) / 3, P.x + d[0], P.y + d[2], P.z - d[1]); }
          }
        }
        X.forEach((m, k) => { m.visible = n[k] > 0; m.geometry.setDrawRange(0, n[k]); m.geometry.index.needsUpdate = m.geometry.attributes.position.needsUpdate = true; });
      }; g.traps([], 0);
    }
    g.dark = (k, from, reach) => { if (from) out[k].from.value.copy(from); out[k].reach.value = reach; }; g.reach = 2 * Math.hypot(L.course.table.hx, L.course.table.hy) + 0.1;
    g.whole = (k, yes) => {
      shown_[k] = yes; const [a, b] = shown_, n0 = a ? 0 : wood[0].length; earth.geometry.setDrawRange(n0, still.i.length - n0 - (b ? 0 : wood[1].length)); runes[k].geometry.setDrawRange(0, shine[k].i.length - (yes ? 0 : life[k].length));
      if (both.isInstancedMesh) { lying.forEach((q, j) => both.setMatrixAt(j, shown_[q.side] ? where(q) : new THREE.Matrix4().makeScale(0, 0, 0))); both.instanceMatrix.needsUpdate = true; } else { const h = giant.index.count; both.geometry.setDrawRange(a ? 0 : h, (a && b ? 2 : a || b ? 1 : 0) * h); }
    };
    g.ruin = (pines, still_) => { const o = own(list(), L.bare), b = o.p.map(() => 0).slice(0, o.p.length / 3).fill(still_); for (const q of pines) { add(o, all.pine, at(q.x, q.y, q.z, q.yaw, q.s, q.flip)); while (b.length < o.p.length / 3) b.push(q.bone); } const j = new Uint16Array(4 * b.length); b.forEach((x, i) => { j[4 * i] = x; }); return { geometry: geometry(o), bones: j }; };
    g.live = { both, lying, lit, leaves, doors: Object.values(doors), runes, eyes, life: shine.map((o, k) => o.i.length - life[k].length), L, limbs: set.p, here: shown_ };      // (what breathes, beats and looks about: giants-draw.js)
    // (the columns that move for a hand out of the rock, both sides' in one list; `lift`: which set of which side each point belongs to: 16 a side)
    const stones = plans && hand.moves.stones && list(), lift = []; if (stones) plans.forEach((h, k) => { for (const q of hand.moves.stones(h.x_)) { const o = T_.pillars([q]), n = stones.p.length / 3; own(stones, { ...o, i: o.i.map((i) => i + n) }); while (lift.length < stones.p.length / 3) lift.push(16 * k + q.set); } });
    const moved = stones && stones.i.length && geometry(stones); if (moved) moved.setAttribute('lift', new THREE.Float32BufferAttribute(lift, 1));
    Object.assign(g, { hands: plans && { plans, mesh: hand.mesh, data: hand.data, stones: moved }, skin, stone, parts: { giant: flat('giant'), eyelids: flat('eyelids') }, asleep });
    g.add(...loose, ...screws, earth, both, ...limbs, ...trees, ...runes, ...leaves, ...lit);
    g.userData.triangles = g.children.reduce((a, m) => a + (m.geometry.index.count / 3) * (m.isInstancedMesh ? 2 : 1), 0);
    g.dispose = () => { for (const m of Object.values(bits).flat()) m.geometry.dispose(); for (const m of g.children) { if (m.isInstancedMesh) m.dispose(); if (m.geometry !== giant) m.geometry.dispose(); } for (const m of [...runes, ...trees]) m.material.dispose(); if (bellies) for (const m of [earth, ...limbs]) if (m.material !== skin) m.material.dispose(); };
    return g;
  }
  return { giants, land, stone: (L) => new THREE.Mesh(geometry(own(list(), L)), stone), sticks };
}
