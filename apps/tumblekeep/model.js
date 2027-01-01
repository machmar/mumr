// Draws a map's land (land.js) with THREE: loads the kit once (models/kit.glb, made in Blender by models/build.py) and the giants of the map in use
// (models/<map>.glb), and joins the strips, the columns, the ground and every piece that stands still into one mesh, the two giants into one
// instanced mesh (into a plain one on a map whose halves are mirrored), their arms where a map has them into one more. What shines, and the gates' doors and eyes, are in the mesh of the land too: its shader (bright())
// knows each point's part. So the S is three draw calls with its giants' hands, one more for the traps' places.
// When a giant falls (wake.js draws that), it, its pines and its life are left out here.
//   const kit = await loadKit(THREE);  kit.giants(map, ready) -> are this map's giants here? If not they are fetched now, and ready() is called when they are
//   kit.stone(points): a mesh of the kit's stone from a list as land.js makes them (the hands' posts on a map without giants)
//   kit.land(landscape(...)) -> Group (its map's giants must be here; dispose() it; open(side, f): that gate's doors, 0 shut to 1 swung open; turn(side, f): its stone screw, mill(f): its millstone, belly(side, f): its giant's belly and the road on it, 0 asleep to 1 up, tree(side, balls): the light of the boulders in its hollow tree, bridge(side, n, lies): its crumbling bridge after n boulders, lies: where each of its stones is ({ p, q }, null: in the road), traps(traps, wide): the shared state's traps, with their buttons where those lie, and how far a piece (land.js `traps`) is open (0 to 1), loose(what, side): a 'trap' or a 'button' for a hand or a tray, on a map that has them;
//     for a giant's ending: whole(side, yes): is that giant there; dark(side, from, reach): its side's lines are out up to `reach` m from there; ruin(pines, still): the pines that fall and the bare ground, with their bones; parts: the giant and its eyelids as in the .glb, asleep: the same as they are seen, its own arm with it; skin, stone, reach)
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { lidded } from './giants-draw.js';

const GLOW = window.APP.SIDES.map((s) => s.glow);

export async function loadKit(THREE) {
  const parts = async (file) => { const { scene } = await new GLTFLoader().loadAsync(new URL(`models/${file}.glb`, import.meta.url).href), out = {}; scene.updateMatrixWorld(true); scene.traverse((o) => { if (o.isMesh) out[o.name] = o; }); return out; };
  const part = await parts('kit');
  const stone = part.gate.material.clone(); stone.vertexColors = true; stone.map.anisotropy = 4;
  const glow = GLOW.map((c) => { const m = part.eye.material.clone(); m.color.set(c); m.vertexColors = true; return m; });

  const list = () => ({ p: [], n: [], t: [], c: [], i: [], part: [] });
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
  // what shines, joined to stone. what: 1 a line of its side's, 3 its life, 5 its gate's eye, + the side (`part`, bright())
  const GLOWS = GLOW.map((c) => new THREE.Color(c));
  function lit(o, L, k, what = 1) { const from = o.p.length / 3, n = L.p.length / 3, c = GLOWS[k]; for (const x of L.p) o.p.push(x); for (const i of L.i) o.i.push(i + from); for (let j = 0; j < n; j++) { o.n.push(0, 1, 0); o.t.push(0, 0); o.c.push(L.c[3 * j] * c.r, L.c[3 * j + 1] * c.g, L.c[3 * j + 2] * c.b); } o.part.push([from, from + n, what + k]); return from; }
  // the stone of a land with all that shines on it and its gates' doors, one material: a point's part.x says what it is: 0 stone, 1 to 6 as in lit(), -1 or -2: an eyelid's or a door's of that side (its part.yzw: giants-draw.js lidded())
  function bright(risen) {
    const v3 = () => new THREE.Vector3(), u = { beat: { value: [1, 1] }, eye: { value: [0, 1].map(() => new THREE.Vector4(0, 0, 0, 1)) }, open: { value: [0.42, 0.42] }, outFrom: { value: [v3(), v3()] }, outReach: { value: [0, 0] } }, m = stone.clone();
    m.customProgramCacheKey = () => `land ${!!risen}`; m.onBeforeCompile = (s) => {
      if (risen) risen(s); Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 part;\nuniform float beat[2];\nuniform vec4 eye[2];\nuniform float open[2];\nvarying float vPart;\nvarying vec3 vOut;')
        .replace('#include <color_vertex>', '#include <color_vertex>\nif (part.x > 2.5) vColor *= beat[int(mod(part.x - 0.5, 2.0))];')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
vPart = part.x; vOut = position;
if (part.x < -0.5) { float open_ = open[int(-part.x - 0.5)]; transformed.y += part.z * part.y * (part.w > 0.0 ? mix(-0.2, 1.0, open_) - 1.0 : 1.0 - mix(0.2, 1.0, min(1.0, 1.6 * open_))); }
if (part.x > 4.5) { vec4 look = eye[int(part.x - 4.5)]; transformed = look.w > 0.5 ? transformed + look.xyz : vec3(0.0); }`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 outFrom[2];\nuniform float outReach[2];\nvarying float vPart;\nvarying vec3 vOut;')
        .replace('#include <opaque_fragment>', `if (vPart > 0.5) { int side_ = int(mod(vPart - 0.5, 2.0)); outgoingLight = vPart > 4.5 ? vColor : mix(vColor, vec3(0.03), smoothstep(0.0, 0.05, outReach[side_] - distance(vOut, outFrom[side_]))); }
#include <opaque_fragment>`);
    };
    return { m, u };
  }
  function geometry(o, shines) {
    const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute('position', f(o.p, 3)); g.setAttribute('color', f(o.c, 3)); g.setIndex(o.i);
    if (!shines) { g.setAttribute('normal', f(o.n, 3)); g.setAttribute('uv', f(o.t, 2)); }
    if (o.part.length) { const a = new Float32Array((4 * o.p.length) / 3); for (const [from, to, what, lid] of o.part) for (let j = from; j < to; j++) { a[4 * j] = what; if (lid) a.set(lid.subarray(3 * (j - from), 3 * (j - from) + 3), 4 * j + 1); } g.setAttribute('part', new THREE.BufferAttribute(a, 4)); }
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
    const wood = [0, 1].map((k) => apart(still, stands.filter((q) => q.on === k))), lines = shine.map((o) => o.p.length / 3), life = [0, 1].map((k) => apart(shine[k], stands.filter((q) => q.part === 'life' && q.glow === k))); still.i = wood[0].concat(still.i, wood[1]);
    // what shines goes behind the stone, each side's life last, then the eyes and the doors. ends: which corners go with a side's giant; from: where each side's lines begin (their points, their corners)
    const ends = [[[0, wood[0].length]], [[still.i.length - wood[1].length, still.i.length]]], from = shine.map((o, k) => { const at = { i: still.i.length }; o.i = o.i.concat(life[k]); at.p = lit(still, o, k); still.part.push([at.p + lines[k], at.p + o.p.length / 3, 3 + k]); ends[k].push([still.i.length - life[k].length, still.i.length]); return at; });
    eyes.forEach((q, k) => { const o = list(); add(o, part.eye, at(q.x, q.y, q.z, q.yaw, 1)); lit(still, o, k, 5); });
    const one = (part, shines) => { const o = list(); add(o, part, new THREE.Matrix4()); return geometry(o, shines); };
    const leaves = Object.entries(doors).flatMap(([n, two], j) => { const geo = lidded(THREE, one(part[n]), eyes[0], two[0], j ? -1 : 1), way = j ? -1 : 1; return two.map((q, k) => { const a = still.p.length / 3; add(still, { geometry: geo, matrixWorld: new THREE.Matrix4() }, at(q.x, q.y, q.z, q.yaw, 1)); still.part.push([a, still.p.length / 3, -1 - k, geo.attributes.lid.array]); return { q, k, way, geo, from: a }; }); });
    const lying = L.giants.filter((q) => q.part === 'giant'), where = (q) => at(q.x, q.y, 0, q.yaw, q.s, q.flip); let both;
    if (lying.some((q) => q.flip)) { const o = list(); for (const q of lying) add(o, { geometry: giant, matrixWorld: new THREE.Matrix4() }, where(q)); const j = geometry(o); j.deleteAttribute('color'); both = new THREE.Mesh(j, skin); }      // (instances cannot be mirrored)
    else { both = new THREE.InstancedMesh(giant, skin, 2); lying.forEach((q, k) => both.setMatrixAt(k, where(q))); both.computeBoundingSphere(); }
    const set = window.TUMBLE.limbs(Object.assign({}, L, { giants: L.giants.filter((q) => !q.turns && !(plans && q.part !== 'giant' && q.part === hand.moves.part && !hand.moves.left)) }), (n) => (plans && n === hand.moves.part && hand.moves.left ? hand.moves.left(flat(n)) : flat(n))), limbs = [];
    if (set.i.length) { const o = geometry(own(list(), Object.assign(set, { c: [] }))); o.deleteAttribute('color'); limbs.push(new THREE.Mesh(o, skin)); }
    // the doors swing open, away from whoever broke them, against the walls of the track behind: their points are moved here, and only those sent to the graphics card
    g.open = (k, f) => {
      u.eye.value[k].w = f === 0 ? 1 : 0; const { position: P, normal: N } = earth.geometry.attributes;
      for (const d of leaves) if (d.k === k) { const m = at(d.q.x, d.q.y, d.q.z, d.q.yaw + d.way * 1.27 * f, 1), G = d.geo.attributes, n = G.position.count; for (let j = 0; j < n; j++) { v.fromBufferAttribute(G.position, j).applyMatrix4(m); P.setXYZ(d.from + j, v.x, v.y, v.z); v.fromBufferAttribute(G.normal, j).transformDirection(m); N.setXYZ(d.from + j, v.x, v.y, v.z); } for (const a of [P, N]) { a.addUpdateRange(3 * d.from, 3 * n); a.needsUpdate = true; } }
    };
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
    const up = { value: new THREE.Vector2() }, shaded = (s) => { s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal += rise.yzw * (rise.x < 0.0 ? up.y : up.x);'); };
    const risen = (s) => { s.uniforms.up = up; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 rise;\nuniform vec2 up;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y += abs(rise.x) * (rise.x < 0.0 ? up.y : up.x);'); };
    const turned = (r) => { for (let i = 0; i < r.length; i += 4) { const y = r[i + 2]; r[i + 2] = r[i + 3]; r[i + 3] = -y; } return new THREE.Float32BufferAttribute(r, 4); }, lifted = (g_) => { if (!belly || !L.bellies.length) return g_; const r = new Float32Array((g_.attributes.position.count) * 4); r.set(T_.riseOf(L, L.stone.p, L.stone.n)); L.glow.forEach((l, k) => r.set(T_.riseOf(L, l.p, null), 4 * from[k].p)); for (const { q, p, from, to } of riders) { const [z] = T_.risen(q, [p.x, p.y], [0, 0, 1], p.z); for (let i = from; i < to; i++) r[4 * i] = z; } g_.setAttribute('rise', turned(r)); return g_; };
    const bellies = belly && L.bellies.length ? T_.bellies(L, belly.shape) : null; if (bellies) { const o = geometry(own(list(), { ...bellies, c: [] })); o.deleteAttribute('color'); o.setAttribute('rise', turned(new Float32Array(bellies.rise))); const m = belly.skin.clone(); m.onBeforeCompile = (s) => { risen(s); shaded(s); }; limbs.push(new THREE.Mesh(o, m)); }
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
    const { m: look, u } = bright(bellies && ((s) => { risen(s); shaded(s); })), earth = new THREE.Mesh(lifted(geometry(still)), look), shown_ = [true, true];
    // (what has this material and lies on no belly: without these numbers the graphics card takes (0, 0, 0, 1), and its light would turn with the belly)
    const stays = (g_) => (bellies ? g_.setAttribute('rise', new THREE.BufferAttribute(new Float32Array(4 * g_.attributes.position.count), 4)) : g_);
    // what is drawn of the land: not what a trap has cut out of it, nor what went with a giant
    const whole_ = earth.geometry.index.array.slice(); let cut = [];
    const redraw = () => { const I = earth.geometry.index; I.array.set(whole_); for (const [a, b] of cut) I.array.fill(0, a, b); for (const k of [0, 1]) if (!shown_[k]) for (const [a, b] of ends[k]) I.array.fill(0, a, b); I.needsUpdate = true; };
    // the crumbling bridges: both sides' pieces with their lines of light in one mesh; a piece's points are moved here
    const B = L.bridges.length && (() => {
      const o = list(), spans = L.bridges.flatMap((b, k) => b.flatMap((s, j) => ['stone', 'glow'].map((n) => { const a = o.p.length / 3; if (n === 'glow') lit(o, own(list(), s[n]), k); else own(o, { ...s[n], i: s[n].i.map((x) => x + a) }); return { k, j, from: a, to: o.p.length / 3 }; })));
      const m = new THREE.Mesh(stays(geometry(o)), look), A = m.geometry.attributes; m.frustumCulled = false; loose.push(m); return { A, spans, p: A.position.array.slice(), n: A.normal.array.slice() };      // (its stones may be carried anywhere)
    })(), was = [];
    if (B) g.bridge = (k, n, lies) => {
      const T = window.TUMBLE, id = JSON.stringify([n, lies.map((x) => x && [...x.p, ...x.q].map((v) => Math.round(v * 1e4)))]); if (was[k] === id) return; was[k] = id; const v = new THREE.Vector3(), q = new THREE.Quaternion(), { A } = B;
      L.bridges[k].forEach((s, j) => { const f = T.bridgePose(L.bridges[k], j, n, lies[j]); q.set(f.q[0], f.q[2], -f.q[1], f.q[3]); for (const x of B.spans) if (x.k === k && x.j === j) for (let i = x.from; i < x.to; i++) { v.fromArray(B.p, 3 * i); v.x -= s.c[0]; v.y -= s.c[2]; v.z += s.c[1]; v.multiplyScalar(f.s).applyQuaternion(q); A.position.setXYZ(i, v.x + f.p[0], v.y + f.p[2], v.z - f.p[1]); v.fromArray(B.n, 3 * i).applyQuaternion(q); A.normal.setXYZ(i, v.x, v.y, v.z); } });
      A.position.needsUpdate = A.normal.needsUpdate = true;
    };
    // the traps that are set, with their buttons, and the rings of the places that are free (traps/): all their stone and their light in one mesh. Made anew when one is set or its button is taken or laid; their parts are moved here
    const bits = {}, X = L.rings.length ? new THREE.Mesh(geometry(list()), look) : null; let set_ = null, parts = [], posed = '';
    if (X) {
      X.frustumCulled = false; loose.push(X);
      const T = window.TUMBLE, vals = new Map(); let at = 0;
      g.loose = (what, n, k) => { const id = `${what} ${n} ${k}`; bits[id] ||= (() => { const x = (what === 'trap' ? T.trapOf({ kind: T.TRAPS[n] }) : T.buttonOf({ button: T.BUTTONS[n] })).loose(T.tools); return [new THREE.Mesh(geometry(own(list(), x.stone)), stone), new THREE.Mesh(geometry(own(list(), x.glow), true), glow[k])]; })(); const o = new THREE.Group(); o.add(...bits[id].map((m) => m.clone())); return o; };
      const build = (traps) => {
        const shapes = traps.map((x) => T.trapShape(T.tools, L, x, x.held)), o = list(), hides = shapes.flatMap((s) => s.hide); parts = [];
        const put = (s, k) => { const from = o.p.length / 3, i0 = o.i.length; if (k) lit(o, own(list(), s), k - 1); else own(o, { ...s, i: s.i.map((i) => i + from) }); return { from: 3 * from, i: o.i.slice(i0), shut: o.p.slice(3 * from) }; };
        shapes.forEach((s, n) => s.parts.forEach((q) => { const x = traps[n]; parts.push({ n, x, by: q.by, j: q.j, of: [['stone', 0], ['glow', 1 + x.side], ['edge', 2 - x.side], ['land', 0]].filter(([w]) => q[w]).map(([w, k]) => Object.assign(put(q[w], k), { open: q.to ? own(list(), { p: q.to[w].p }).p : null })) }); }));
        for (const r of L.rings) if (!traps.some((x) => x.side === r.side && x.i === r.i)) parts.push({ of: [put(r.glow, 1 + r.side)] });
        X.geometry.dispose(); X.geometry = stays(geometry(o));
        // (what a trap has cut out of the still land is not drawn there)
const had = cut.length; cut = hides.flatMap((h) => [h.stone, ...h.glow].flatMap((l, j) => (l || []).map((i) => { const a = i + (j ? from[j - 1].i : wood[0].length); return [a, a + 3]; }))); if (had || cut.length) redraw();
      };
      // traps: the state's; live: { its number: { p, q } }
      g.traps = (traps, now, live = {}) => {
        const id = JSON.stringify(traps.map((x) => [x.side, x.i, x.kind, x.button, x.at, x.off, x.held, x.hp])), ms = Math.max(0, now - at); at = now; if (id !== set_) { build(traps); set_ = id; posed = ''; }
        const v = traps.map((x) => { const key = `${x.side} ${x.i} ${x.kind}`, was = vals.get(key) || {}, o = {}; for (const by of [T.trapOf(x), T.buttonOf(x)]) for (const [name, to] of Object.entries(by.want(x))) { const a = was[name] || 0, s = ms / (by.glide[name] || 250); o[name] = to > a ? Math.min(to, a + s) : Math.max(to, a - s); } vals.set(key, o); return o; });
        const key = JSON.stringify([v, live]); if (key === posed) return; posed = key; let n = 0; const G_ = X.geometry, P = new THREE.Vector3(), q = new THREE.Quaternion(), c = new THREE.Vector3();
        for (const a of parts) {
          const s = a.x ? a.by.pose(v[a.n], a.j, traps[a.n], live[a.n]) : {}; if (!s) continue; if (s.q) { q.set(s.q[0], s.q[2], -s.q[1], s.q[3]); c.set(s.about[0], s.about[2], -s.about[1]); } const d = s.p || [0, 0, 0], f = s.f || 0;
          for (const { from, i, shut, open } of a.of) {
            // (edge: what it has of the light on that road's own walls, in the colour of the side whose road it is; land: what it has of the still land's stone)
            G_.index.array.set(i, n); n += i.length;
            for (let j = 0; j < shut.length; j += 3) { P.set(...[0, 1, 2].map((m) => (open ? shut[j + m] + (open[j + m] - shut[j + m]) * f : shut[j + m]))); if (s.q) P.sub(c).applyQuaternion(q).add(c); G_.attributes.position.setXYZ((from + j) / 3, P.x + d[0], P.y + d[2], P.z - d[1]); }
          }
        }
        X.visible = n > 0; G_.setDrawRange(0, n); G_.index.needsUpdate = G_.attributes.position.needsUpdate = true;
      }; g.traps([], 0);
    }
    g.dark = (k, from, reach) => { if (from) u.outFrom.value[k].copy(from); u.outReach.value[k] = reach; }; g.reach = 2 * Math.hypot(L.course.table.hx, L.course.table.hy) + 0.1;
    g.whole = (k, yes) => {
      shown_[k] = yes; const [a, b] = shown_; redraw();
      if (both.isInstancedMesh) { lying.forEach((q, j) => both.setMatrixAt(j, shown_[q.side] ? where(q) : new THREE.Matrix4().makeScale(0, 0, 0))); both.instanceMatrix.needsUpdate = true; } else { const h = giant.index.count; both.geometry.setDrawRange(a ? 0 : h, (a && b ? 2 : a || b ? 1 : 0) * h); }
    };
    g.ruin = (pines, still_) => { const o = own(list(), L.bare), b = o.p.map(() => 0).slice(0, o.p.length / 3).fill(still_); for (const q of pines) { add(o, all.pine, at(q.x, q.y, q.z, q.yaw, q.s, q.flip)); while (b.length < o.p.length / 3) b.push(q.bone); } const j = new Uint16Array(4 * b.length); b.forEach((x, i) => { j[4 * i] = x; }); return { geometry: geometry(o), bones: j }; };
    g.live = { both, lying, eyes, shines: u, L, limbs: set.p, here: shown_ };      // (what breathes, beats and looks about: giants-draw.js)
    // (the columns that move for a hand out of the rock, both sides' in one list; `lift`: which set of which side each point belongs to: 16 a side)
    const stones = plans && hand.moves.stones && list(), lift = []; if (stones) plans.forEach((h, k) => { for (const q of hand.moves.stones(h.x_)) { const o = T_.pillars([q]), n = stones.p.length / 3; own(stones, { ...o, i: o.i.map((i) => i + n) }); while (lift.length < stones.p.length / 3) lift.push(16 * k + q.set); } });
    const moved = stones && stones.i.length && geometry(stones); if (moved) moved.setAttribute('lift', new THREE.Float32BufferAttribute(lift, 1));
    Object.assign(g, { hands: plans && { plans, mesh: hand.mesh, data: hand.data, stones: moved }, skin, stone, parts: { giant: flat('giant'), eyelids: flat('eyelids') }, asleep });
    g.add(...loose, ...screws, earth, both, ...limbs, ...trees);
    g.userData.triangles = g.children.reduce((a, m) => a + (m.geometry.index.count / 3) * (m.isInstancedMesh ? 2 : 1), 0);
    g.dispose = () => { for (const m of Object.values(bits).flat()) m.geometry.dispose(); for (const m of g.children) { if (m.isInstancedMesh) m.dispose(); if (m.geometry !== giant) m.geometry.dispose(); } for (const m of [earth, ...trees]) m.material.dispose(); if (bellies) for (const m of limbs) if (m.material !== skin) m.material.dispose(); };
    return g;
  }
  return { giants, land, stone: (L) => new THREE.Mesh(geometry(own(list(), L)), stone) };
}
