// Draws the giants' own hands that make the boulders (giant-hand.js says what happens when; models/giant_hand_<map>.glb has the arm). Both sides' arms are one skinned mesh: one draw call. They are
// what lies there at rest too: model.js leaves the arms out of the giants themselves, so nothing shows twice.
//   const h = createGiantHands(THREE, nature);  h.land(land or null)  (after giants-draw.js's land(), whenever another one is built)
//   h.side(k, course, playing, secs, made, now) -> null: no giant's hand here, or { m: the moment (giant-hand.js handAt), ball: where the boulder is in its hand or in the air: { p, q }, or null }
const T = window.TUMBLE, GLOW = window.APP.SIDES.map((s) => s.glow), FADE = 700;      // (FADE: ms from one pose to another when the making is broken off)

export function createGiantHands(THREE, nature) {
  let land = null, on = null; const sides = [{}, {}], v = new THREE.Vector3(), q4 = new THREE.Quaternion(), m4 = new THREE.Matrix4(), NONE = new THREE.Matrix4().makeScale(0, 0, 0), STILL = { q: [0, 0, 0, 1], p: [0, 0, 0] };
  const { quat: Q } = window.MUMR.physics, mul = (A, B) => ({ q: Q.mul(A.q, B.q), p: Q.rotate(A.q, B.p).map((x, i) => x + A.p[i]) }), inverse = (A) => { const q = Q.conj(A.q); return { q, p: Q.rotate(q, A.p).map((x) => -x) }; };
  const ease = (x) => { const f = Math.max(0, Math.min(1, x)); return f * f * (3 - 2 * f); };

  // a turn and a move in the arm's own units (10 cm, z up) as a matrix for the .glb's points (metres round the part's origin, y up)
  const matrix = (A, o) => { const p = Q.rotate(A.q, o).map((x, i) => (x + A.p[i] - o[i]) / 10); return new THREE.Matrix4().compose(v.set(p[0], p[2], -p[1]), q4.set(A.q[0], A.q[2], -A.q[1], A.q[3]), new THREE.Vector3(1, 1, 1)); };

  function setLand(l) {
    if (on) { on.mesh.skeleton.dispose(); on.mesh.material.dispose(); land.remove(on.mesh); on.mesh.geometry.dispose(); if (on.rock) { land.remove(on.rock); on.rock.geometry.dispose(); on.rock.material.dispose(); } on = null; nature.breaths[0] = nature.breaths[1] = []; } land = l; if (!l || !l.hands) return;
    const { plans, mesh: from, data: d } = l.hands, A = from.geometry.attributes, I = from.geometry.index.array, names = from.skeleton.bones.map((b) => b.name), n = A.position.count, o = d.origin, at = plans.map((h) => new THREE.Matrix4().compose(v.set(h.x, h.z, -h.y).clone(), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), h.yaw), new THREE.Vector3(h.flip ? -h.s : h.s, h.s, h.s)));
    const back = names.map((b) => { const m = d.bind[b]; return inverse(m ? { q: m.slice(0, 4), p: m.slice(4) } : STILL); }), N = { position: [], normal: [], uv: [], skinIndex: [], skinWeight: [], swell: [], tip: [] }, index = [];
    // the glowing end of the index finger; and how far each point goes along with the giant's breath, as the nearest point of the giant does (giants-draw.js)
    const last = d.fingers[0].at(-1), end = mul({ q: d.bind[last].slice(0, 4), p: d.bind[last].slice(4) }, { q: [0, 0, 0, 1], p: d.bones.find((b) => b[0] === last)[3] }).p, r = d.radii[last][1], live = d.part === 'giant' && l.live.breath, ground = plans[0].moves.ground, high = plans[0].x_.ground, tips = [], swell = [];
    const unit = Array.from({ length: n }, (_, i) => [A.position.getX(i) * 10 + o[0], -A.position.getZ(i) * 10 + o[1], A.position.getY(i) * 10 + o[2]]), G = live && l.parts.giant.p, bones = Array.from({ length: n }, (_, i) => [0, 1, 2, 3].map((j) => [A.skinIndex.getComponent(i, j), A.skinWeight.getComponent(i, j)]));
    const lies = T.asleep(d, unit, bones.map((q) => q.map(([b, w]) => [names[b], w])), ground ? high : undefined);
    // (a rune, on a bone `rune0` or `rune1`, always shines in its side's colour: `tip` 2; and what is on a bone `hole` is always dark: `tip` -2)
    // (what lies in the shade of the ground or of the hand while it sleeps: `tip` less than 0)
    unit.forEach((p, i) => {
      const first = names[bones[i][0][0]], shine = first !== 'still' && bones[i].some(([b, w]) => names[b] === last && w > 0.5) ? 1 - ease((Math.hypot(...p.map((x, j) => x - end[j])) - r) / (0.35 * r)) : 0;
      tips.push(first.startsWith('rune') ? 2 : first === 'hole' ? -2 : shine || -lies.dark[i]); if (!live) return swell.push([0, 0, 0]);
      const rest = lies.p[i].map((x, j) => (x - o[j]) / 10); let best = 1e9, k = 0; for (let j = 0; j < G.length; j += 3) { const x = G[j] - rest[0], y = G[j + 1] - rest[1], z = G[j + 2] - rest[2], e = x * x + y * y + z * z; if (e < best) { best = e; k = j; } } swell.push([l.live.S[k], l.live.S[k + 1], l.live.S[k + 2]]);
    });
    plans.forEach((h, k) => {
      for (let i = 0; i < n; i++) { N.position.push(A.position.getX(i), A.position.getY(i), A.position.getZ(i)); N.normal.push(A.normal.getX(i), A.normal.getY(i), A.normal.getZ(i)); N.uv.push(A.uv.getX(i), A.uv.getY(i)); for (const [b, w] of bones[i]) { N.skinIndex.push(b + k * names.length); N.skinWeight.push(w); } const s = swell[i]; v.set(s[0], s[2], -s[1]).transformDirection(at[k]).multiplyScalar(Math.hypot(...s) * h.s); N.swell.push(v.x, v.y, v.z, k + (names[bones[i][0][0]] === 'still' ? 2 : 0)); N.tip.push(tips[i]); }
      for (let i = 0; i < I.length; i += 3) index.push(I[i] + k * n, I[i + (h.flip ? 2 : 1)] + k * n, I[i + (h.flip ? 1 : 2)] + k * n);      // (in a mirror a triangle's corners go round the other way)
    });
    const g = new THREE.BufferGeometry(); g.setIndex(index); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(N.skinIndex, 4)); for (const [a, size] of [['position', 3], ['normal', 3], ['uv', 2], ['skinWeight', 4], ['swell', 4], ['tip', 1]]) g.setAttribute(a, new THREE.Float32BufferAttribute(N[a], size));
    const u = { breath: live || { value: [0, 0] }, rest: { value: [1, 1] }, shine: { value: GLOW.map(() => new THREE.Color(0)) }, rune: { value: GLOW.map((c) => new THREE.Color(c)) } }, look = from.material.clone(); look.customProgramCacheKey = () => 'giants: hands';
    // (vHigh: over the table top, in the land's own frame; what goes deeper is not drawn: on a real table it would be seen under it)
    look.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 swell;\nattribute float tip;\nuniform float breath[2];\nuniform float rest[2];\nuniform vec3 shine[2];\nuniform vec3 rune[2];\nvarying vec3 vTip;\nvarying float vShade;\nvarying float vHigh;')
        .replace('#include <skinning_vertex>', '#include <skinning_vertex>\nvHigh = transformed.y;\nint side_ = int(mod(swell.w + 0.5, 2.0));\ntransformed += swell.xyz * breath[side_] * (swell.w > 1.5 ? 1.0 : rest[side_]);\nvTip = tip > 1.5 ? rune[side_] : max(tip, 0.0) * shine[side_];\nvShade = tip < -1.5 ? 0.3 : 1.0 + min(tip, 0.0) * rest[side_];');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTip;\nvarying float vShade;\nvarying float vHigh;').replace('#include <color_fragment>', '#include <color_fragment>\nif (vHigh < -0.003) discard;\ndiffuseColor.rgb *= vShade;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vTip;');
    };
    // (the bones stand in the land's own frame and are set by hand: nothing else moves them)
    const joints = plans.flatMap(() => names.map(() => { const b = new THREE.Bone(); b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; return b; })), mesh = new THREE.SkinnedMesh(g, look); mesh.bindMode = 'detached'; mesh.bind(new THREE.Skeleton(joints, joints.map(() => new THREE.Matrix4())), new THREE.Matrix4()); mesh.frustumCulled = false; mesh.name = 'giants\' hands';
    on = { mesh, names, back, at, u, plans, o, falls: d.part === 'giant' }; land.add(mesh); land.userData.triangles += index.length / 3; rocks(l); land.handAway = (k) => !!sides[k].away; for (const k of [0, 1]) { sides[k] = {}; put(k, T.poseHand(plans[k], T.handAt(plans[k], null, 40)).bones); }
  }
  // the columns that move for a hand out of the rock (giant-hand.js `stones`, `lifts`): one mesh for both sides, each set of them moved up and down by its own number
  function rocks(l) {
    if (!l.hands.stones) return; const lifts = { value: new Float32Array(32) }, look = l.stone.clone(); look.customProgramCacheKey = () => 'giants: rocks';
    look.onBeforeCompile = (s) => {
      s.uniforms.lifts = lifts; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float lift;\nuniform float lifts[32];\nvarying float vHigh;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y += lifts[int(lift + 0.5)];\nvHigh = transformed.y;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vHigh;').replace('#include <color_fragment>', '#include <color_fragment>\nif (vHigh < -0.003) discard;');
    };
    on.rock = new THREE.Mesh(l.hands.stones, look); on.rock.name = 'giants\' rocks'; on.rock.frustumCulled = false; on.lifts = lifts.value; land.add(on.rock); land.userData.triangles += l.hands.stones.index.count / 3;
  }
  // (an arm that is part of the giant itself falls with it, in wake.js's stones; one that holds a road or lies apart stays, as the giant's other pieces do)
  function put(k, bones) { const { mesh, names, back, at, o } = on; names.forEach((n, i) => { const b = mesh.skeleton.bones[k * names.length + i]; if (on.falls && !land.live.here[k]) b.matrixWorld.copy(NONE); else b.matrixWorld.multiplyMatrices(at[k], matrix(mul(bones[n] || STILL, back[i]), o)); }); }

  function side(k, c, playing, secs, made, now) {
    if (!on) return null; const h = on.plans[k], s = sides[k]; if (c) T.aimHand(h, c);
    // how far it is: while the boulder is made the host says so; then its way home, from the moment this page saw it ready
    let t = null; if (playing && made > 0 && made < 1) { t = made * secs; s.secs = secs; s.done = null; } else if (playing && made >= 1 && s.t !== null && s.t !== undefined) { if (s.done === null) s.done = now; t = s.secs + (now - s.done) / 1000; if (t > s.secs + h.moves.back) t = null; }
    // (at rest nothing of it changes: it is worked out once)
    const here = !!land.live.here[k]; if (t !== null || s.fade) s.still = null; else if (s.still && s.still.c === c && s.still.here === here) return s.still.now;
    const m = T.handAt(h, t, t === null ? secs : s.secs), was = s.t === undefined ? t : s.t, broken = t === null ? was !== null && !(was > s.secs + h.moves.back - 0.3) : was === null ? t > 0.6 : Math.abs(t - was) > 0.6; if (broken && s.P) s.fade = { from: s.P, lifts: s.lifts, t0: now };
    if (on.lifts) s.lifts = h.moves.lifts(m, h.x_).slice();
    if (s.fade) { const f = (now - s.fade.t0) / FADE; if (f >= 1) s.fade = null; else { m.P = T.mixHand(s.fade.from, m.P, ease(f)); if (on.lifts) s.lifts = s.lifts.map((v, i) => s.fade.lifts[i] + (v - s.fade.lifts[i]) * ease(f)); } }
    if (on.lifts) on.lifts.set(s.lifts, 16 * k);
    s.away = !m.rest || !!s.fade; s.P = m.P; s.t = t; const o = T.poseHand(h, m); put(k, o.bones); on.u.rest.value[k] = 1 - (s.fade ? 1 : m.away); on.u.shine.value[k].set(GLOW[k]).multiplyScalar(1.1 * m.tip);
    // what flies off: rubble where it digs, chips where it kneads, dust where it blows (where there is a mouth its breath carries that off) and where the boulder comes down
    nature.breaths[k] = T.breath(h, m, o);
    const e = { dig: m.near > 0.1, more: m.near > 0.5, blow: m.blow > 0, land: m.land && t !== null, stroke: m.stroke }, b = s.seen; s.seen = e;
    if (b && o.ball) { const p = o.ball.p, n = 100 * k; if ((e.dig && !b.dig) || (e.more && !b.more)) nature.fly('rubble', p, n + (e.more ? 41 : 40), k, now); if (e.more && !b.more) nature.fly('chip', p, n + 42, k, now); if (e.stroke !== b.stroke && m.rough > 0.05 && m.near >= 1) nature.fly('chip', p, n + e.stroke, k, now); if (e.blow && !b.blow && !h.moves.mouth) nature.fly('dust', p, n + 43, k, now); if (e.land && !b.land) nature.fly('dust', p, n + 44, k, now); }
    const now_ = { m, ball: o.ball }; if (t === null && was === null && !s.fade) s.still = { c, here, now: now_ }; return now_;
  }
  return { land: setLand, side };
}
