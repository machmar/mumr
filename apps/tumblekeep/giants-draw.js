// Draws the sleeping giants alive (giants.js has the numbers): their chests and heads swell a little with each breath, the life in their heads and the light in their ears beat, and the eyes in the gates open,
// look at the nearest boulder and are squeezed shut by a hit. It has no mesh of its own: it only bends what the land (model.js)
// draws already, in the vertex shaders, and puts eyelids on the gates' doors: 120 triangles a gate, no draw call.
//   const g = createGiants(THREE);  g.land(land or null)  (whenever another one is built, like wake.js);  g.update(state, snap, course, now, clock)    now: this page's ms, clock: the server's
// A giant that falls is wake.js's: from that moment its breath and its light here are out.
const T = window.TUMBLE;

export function createGiants(THREE) {
  let live = null, own = [], snore = { key: null, t0: 0 }, was = 0;
  const v = new THREE.Vector3(), breath = { value: [0, 0] }, open = { value: [0.42, 0.42] }, gates = [0, 1].map(() => ({ left: null, hit: -1e9, light: { value: 1 }, look: { value: new THREE.Vector2() } }));
  const bend = (m, key, u, vertex, fragment = []) => {      // (what the material's shaders did before stays)
    const before = m.onBeforeCompile; m.customProgramCacheKey = () => key; own.push(m);
    m.onBeforeCompile = (s, r) => { before.call(m, s, r); Object.assign(s.uniforms, u); for (const [a, b] of vertex) s.vertexShader = s.vertexShader.replace(a, `${a}\n${b}`); for (const [a, b] of fragment) s.fragmentShader = s.fragmentShader.replace(a, `${a}\n${b}`); };
    return m;
  };

  function setLand(land) {
    for (const m of own) m.dispose(); own = []; live = land && land.live; if (!live) return;
    const { both, lying, lit, leaves, doors, eyes, runes, life, L, limbs } = live, { giant, eyelids } = land.parts, S = T.swell(L, giant, eyelids, limbs), n = S.length / 3, one = both.isInstancedMesh, a = new Float32Array((one ? 1 : 2) * n * 4);
    // (x, y, z) up is z becomes THREE (x, z, -y); mirrored giants are one mesh, each already where it lies: the fourth number says whose point it is
    (one ? [null] : lying).forEach((q, k) => { const m = q && new THREE.Matrix4().compose(v.set(0, 0, 0), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), q.yaw), new THREE.Vector3(q.flip ? -q.s : q.s, q.s, q.s)); for (let i = 0; i < n; i++) { v.set(S[3 * i], S[3 * i + 2], -S[3 * i + 1]); if (m) v.applyMatrix4(m); a.set([v.x, v.y, v.z, q ? q.side : 0], 4 * (k * n + i)); } });
    Object.assign(live, { breath, S });                                                                   // (for the giants' own hands, which lie on them: giant-hand-draw.js)
    const g = both.geometry, old = g.attributes.swell; if (old && old.array.length === a.length) { old.array.set(a); old.needsUpdate = true; } else g.setAttribute('swell', new THREE.BufferAttribute(a, 4));      // (a map's giant is one shape for all its tables)
    both.material = bend(land.skin.clone(), 'giants: breath', { breath }, [['#include <common>', 'attribute vec4 swell;\nuniform float breath[2];'], ['#include <begin_vertex>', `transformed += swell.xyz * breath[${one ? 'gl_InstanceID' : 'int(swell.w + 0.5)'}];`]]);
    runes.forEach((o, k) => {
      // the life's own points are marked in their colour (2 more than any other's), so that only they beat
      const I = o.geometry.index.array, C = o.geometry.attributes.color, mine = new Set(I.subarray(life[k])); for (const i of mine) C.setXYZ(i, C.getX(i) + 2, C.getY(i) + 2, C.getZ(i) + 2);
      bend(o.material, 'giants: life', { beat: gates[k].light }, [['#include <common>', 'uniform float beat;'], ['#include <color_vertex>', 'if (vColor.r > 1.5) vColor = (vColor - 2.0) * beat;']]);
      const { light, look } = gates[k]; lit[k].material = bend(lit[k].material.clone(), 'giants: eye', { beat: light, look }, [['#include <common>', 'uniform vec2 look;'], ['#include <begin_vertex>', 'transformed.yz += look;']], [['#include <common>', 'uniform float beat;'], ['#include <color_fragment>', 'diffuseColor.rgb *= beat;']]);
    });
    // the eyelids: stone, half on each door (so they swing open with it), between the socket's rim and the line where they meet the light
    const stone = bend(land.stone.clone(), 'giants: lids', { open }, [['#include <common>', 'attribute vec3 lid;\nuniform float open[2];'], ['#include <begin_vertex>', `float open_ = open[gl_InstanceID]; transformed.y += lid.y * lid.x * (lid.z > 0.0 ? mix(-0.2, 1.0, open_) - 1.0 : 1.0 - mix(0.2, 1.0, min(1.0, 1.6 * open_)));`]]);
    leaves.forEach((o, j) => { lidded(o.geometry, eyes[0], doors[j][0], j ? -1 : 1); o.material = stone; });
  }
  // way: which side of the eye's middle this door is on. lid: (how high the socket is there, 0 at its rim to 1 at the lid's edge, 1 the upper one, -1 the lower)
  const ACROSS = 5, ROWS = [0, 0.08, 0.5, 1], R = 0.0156, BESIDE = 0.0185;
  function lidded(g, eye, door, way) {
    const c = Math.cos(eye.yaw), s = Math.sin(eye.yaw), d = [eye.x - door.x, eye.y - door.y], at = [d[0] * c + d[1] * s, d[1] * c - d[0] * s, eye.z - door.z], A = g.attributes, n0 = A.position.count, N = { position: [], normal: [], uv: [], color: [], lid: [] }, idx = [...g.index.array];
    // (its picture: the door's own front, BESIDE the dark socket that is painted on it)
    let f = null; for (let i = 0; i < idx.length && !f; i += 3) if (A.normal.getX(idx[i]) < -0.9) f = idx.slice(i, i + 3); const P = f.map((i) => [A.position.getZ(i), A.position.getY(i), A.uv.getX(i), A.uv.getY(i)]), e = [1, 2].map((i) => P[i].map((x, j) => x - P[0][j])), det = e[0][0] * e[1][1] - e[0][1] * e[1][0];
    const uv = (z, y) => { const a = z - P[0][0], b = y - P[0][1], u = (a * e[1][1] - b * e[1][0]) / det, w = (b * e[0][0] - a * e[0][1]) / det; return [2, 3].map((j) => P[0][j] + u * e[0][j] + w * e[1][j]); };
    for (const up of [1, -1]) for (let i = 0; i <= ACROSS; i++) {
      const a = Math.sin((i / ACROSS) * (Math.PI / 2)), h = Math.sqrt(Math.max(0, 1 - a * a)) * R, y = at[2] + up * h, z = -(at[1] + way * a * R);
      ROWS.forEach((t) => { v.set(-1, 0.75 * up * (1 - 1.3 * t) + 0.1, -0.45 * way * a).normalize(); N.position.push(at[0] + (t ? -0.0004 - 0.0004 * Math.sin(Math.PI * Math.min(1, t)) : 0.0009), y, z); N.normal.push(v.x, v.y, v.z); N.uv.push(...uv(z - way * BESIDE, y - up * t * h)); const q = t ? 1 : 0.6; N.color.push(q, q, q); N.lid.push(h, t, up); });
    }
    const row = ROWS.length, half = (ACROSS + 1) * row; for (const k of [0, 1]) for (let i = 0; i < ACROSS; i++) for (let j = 0; j < row - 1; j++) { const p = n0 + k * half + i * row + j, q = p + row, turn = (k ? -1 : 1) * way < 0; for (const t of [[p, p + 1, q + 1], [p, q + 1, q]]) idx.push(...(turn ? t : t.reverse())); }
    N.lid = [...new Array(3 * n0).fill(0), ...N.lid]; for (const [n, x] of Object.entries(N)) { const size = n === 'uv' ? 2 : 3; g.setAttribute(n, new THREE.Float32BufferAttribute(n === 'lid' ? x : [...A[n].array, ...x], size)); } g.setIndex(idx);
  }

  function update(state, snap, course, now, clock) {
    if (!live) return;
    const dt = Math.min(0.1, Math.max(0, now - was) / 1000), to = (a, b, speed) => a + Math.max(-speed * dt, Math.min(speed * dt, b - a)); was = now;
    // shortcut: a page that comes in the middle of a snore starts that one breath anew, as the mist does (nature.js), until the state says when a breath began
    const key = state && state.snore ? `${state.snore.n} ${state.snore.what}` : ''; if (key !== snore.key) snore = { key, t0: now };
    gates.forEach((g, k) => {
      breath.value[k] = to(breath.value[k], live.here[k] ? T.breathAt(state, k, clock, (now - snore.t0) / 1000) : 0, 1.5);      // (no jump when a match begins, or when a giant is whole again)
      const left = state && state.phase === 'match' ? state.gates[k] : null; if (left !== null && g.left !== null && left < g.left) g.hit = now; g.left = left;
      g.light.value = T.heart(state, k, clock).light; open.value[k] = to(open.value[k], left !== null && left <= 0 ? 0 : T.eyeOpen(course ? T.danger(course, snap, k) : 0, (now - g.hit) / 1000), 7);
      // where it looks: at the nearest boulder that rolls, or down the road
      const q = live.eyes[k], ball = course && T.nearestBall(snap, T.toCommon(course, [q.x, q.y, q.z])); let y = -0.4, z = 0;
      if (ball) { const p = T.fromCommon(course, ball), d = [p[0] - q.x, p[1] - q.y, p[2] - q.z], l = Math.hypot(...d) || 1; y = d[2] / l; z = -(d[1] * Math.cos(q.yaw) - d[0] * Math.sin(q.yaw)) / l; }
      g.look.value.set(to(g.look.value.x, 0.0019 * y, 0.012), to(g.look.value.y, 0.0019 * z, 0.012));
    });
  }
  return { land: setLand, update };
}
