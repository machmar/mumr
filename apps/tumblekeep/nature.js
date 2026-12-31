// What grows, falls and breaks (THREE): the boulders with their cracking lines of light (marble.js), the gold that falls from the sky, the moss on overgrown hands, and the
// pieces that fly off things. Everything comes from the shared state and the numbers in it, so every page draws the same (Rule 1). A point (x, y, z) up is z becomes THREE (x, z, -y).
const T = window.TUMBLE, SIDES = window.APP.SIDES;

export function createNature(THREE, root) {
  const v3 = (p) => new THREE.Vector3(p[0], p[2], -p[1]), q3 = (q) => new THREE.Quaternion(q[0], q[2], -q[1], q[3]), col = (c) => new THREE.Color(c);
  const m4 = new THREE.Matrix4(), rot = new THREE.Quaternion(), euler = new THREE.Euler(), size = new THREE.Vector3(), tint = new THREE.Color(), UP = new THREE.Vector3(0, 1, 0);
  const rnd = (n, i, j = 0) => { const x = Math.sin(n * 12.9898 + i * 78.233 + j * 37.719) * 43758.5453; return x - Math.floor(x); };
  // a ball with bumps, its colour a little uneven; one shape for all of its kind
  function lump(geo, bumps, tones) {
    const p = geo.attributes.position, c = [], v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i); const f = Math.sin(v.x * 5.1 + 1.3) * Math.sin(v.y * 4.3 + 0.4) * Math.sin(v.z * 4.7 + 2.1), g = Math.sin(v.x * 13 + v.y * 9) * Math.sin(v.z * 15 - v.y * 7);
      v.multiplyScalar(1 + bumps * (f + 0.4 * g)); p.setXYZ(i, v.x, v.y, v.z); tint.copy(tones[0]).lerp(tones[1], Math.max(0, Math.min(1, 0.5 + f + 0.35 * g))); c.push(tint.r, tint.g, tint.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); geo.computeVertexNormals(); return geo;
  }

  // ---- a boulder, one mesh: the stone, and over it what does not take the light: the two lines, then the cracks, the worse ones last. `dies`: -2 stone, -1 a crack, else a line. A line's shader compares each place's `dies` (marble.js) with what is left, so its cracks have sharp edges
  const stoneG = lump(new THREE.SphereGeometry(1, 28, 18), 0.006, [col(0x807e79), col(0xa9a498)]), stoneM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), ballM = stoneM.clone(); ballM.side = THREE.DoubleSide;
  const GLOW = SIDES.map((s) => col(s.glow)), OUT = col(0x1c1a18), CRACK = col(0x26221e);
  const cracking = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float dies;\nvarying float vDies;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvDies = dies;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float left, was, beat, glow;\nuniform vec3 dead;\nvarying float vDies;').replace('#include <color_fragment>', '#include <color_fragment>\nif (vDies > 0.0) diffuseColor.rgb = mix(dead, diffuseColor.rgb, vDies < left ? glow : vDies < was ? beat : 0.0);').replace('#include <opaque_fragment>', 'if (vDies > -1.5) outgoingLight = diffuseColor.rgb;\n#include <opaque_fragment>');
  };
  function boulder(side, n) {
    const M = T.marble(n), S = stoneG.attributes, N = S.position.count, p = [...S.position.array], nor = [...S.normal.array], c = [...S.color.array], dies = new Array(N).fill(-2), idx = [...stoneG.index.array], ends = [], N0 = M.lines[0].length, W0 = M.lines[0][0].dies.length, wears = { left: { value: 100 }, was: { value: 100 }, beat: { value: 0 }, glow: { value: 1 }, dead: { value: OUT } };
    const point = (v, r, k, d = -1) => { p.push(v[0] * r, v[2] * r, -v[1] * r); nor.push(0, 1, 0); c.push(k.r, k.g, k.b); dies.push(d); };
    M.lines.forEach((line, band) => {
      const lat = (band ? -1 : 1) * T.BAND_LAT, first = p.length / 3;
      line.forEach(({ u, dies: d }) => d.forEach((h, j) => { const e = 0.16 * (j / (W0 - 1) - 0.5); point([Math.cos(lat + e) * Math.cos(u), Math.cos(lat + e) * Math.sin(u), Math.sin(lat + e)], 1.016, GLOW[side], h); }));
      for (let i = 0; i < N0; i++) for (let e = 0; e < W0 - 1; e++) { const k = first + W0 * i + e, q = first + W0 * ((i + 1) % N0) + e; idx.push(k, k + 1, q + 1, k, q + 1, q); }
    });
    ends.push(idx.length);
    M.cracks.forEach((l, level) => {
      for (const way of l.paths) {
        const first = p.length / 3, N = way.length - 1;
        way.forEach((q, i) => { const a = way[Math.max(0, i - 1)], b = way[Math.min(N, i + 1)], d = b.map((v, k) => v - a[k]), x = [q[1] * d[2] - q[2] * d[1], q[2] * d[0] - q[0] * d[2], q[0] * d[1] - q[1] * d[0]], len = Math.hypot(...x) || 1, w = l.width * (i === N ? 0.05 : 1 - (0.6 * i) / N) / 2; for (const e of [-w, w]) point(q.map((v, k) => v + (x[k] / len) * e), 1.02 + 0.003 * level, CRACK); });
        for (let i = 0; i < N; i++) { const k = first + 2 * i; idx.push(k, k + 1, k + 3, k, k + 3, k + 2); }
      }
      ends.push(idx.length);
    });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setAttribute('dies', new THREE.Float32BufferAttribute(dies, 1)); g.setIndex(idx);
    const mat = ballM.clone(); mat.onBeforeCompile = (s) => { Object.assign(s.uniforms, wears); cracking(s); }; const o = new THREE.Mesh(g, mat);
    let level = -1, t0 = -1e9;
    // hp: its health; glow: 0..1, while it is made. What goes dark flickers, comes back for a moment, flickers again and is dead
    o.userData.show = (hp, now, glow = 1) => {
      const w = wears; if (level < 0 || hp > w.left.value) { w.was.value = hp; t0 = -1e9; } else if (hp < w.left.value) { if (now - t0 > 1300) w.was.value = w.left.value; t0 = now; }
      if (drawing) { drawing = false; paint(null); } w.left.value = hp; w.glow.value = glow; const t = now - t0;
      w.beat.value = t < 350 ? (Math.sin(t / 19) > 0 ? 0.9 : 0.1) : t < 700 ? 0.85 : t < 1300 ? (Math.sin(t / 27) * Math.sin(t / 11) > 0.1 ? 0.6 * (1 - (t - 700) / 600) + 0.15 : 0) : 0;
      const l = T.crackLevel(hp), broke = level >= 0 && l > level; if (l !== level) { level = l; g.setDrawRange(0, ends[l]); }
      return broke ? l : 0;
    };
    // while the hand draws its lines: lit(band, angle) says what is drawn already (giant-hand.js); paint(null): all of it
    const paint = (lit) => {
      const a = g.attributes.color; let did = false;
      M.lines.forEach((line, band) => line.forEach(({ u }, i) => { const k = N + W0 * (band * N0 + i), q = !lit || lit(band, u) ? GLOW[side] : OUT; if (Math.abs(a.getX(k) - q.r) + Math.abs(a.getZ(k) - q.b) > 0.01) { did = true; for (let e = 0; e < W0; e++) a.setXYZ(k + e, q.r, q.g, q.b); } }));
      if (did) a.needsUpdate = true;
    };
    let drawing = false;
    o.userData.draw = (lit) => { if (level !== 0) { level = 0; g.setDrawRange(0, ends[0]); } wears.left.value = wears.was.value = 100; wears.glow.value = 1; drawing = true; paint(lit); };
    o.userData.n = n; o.userData.dispose = () => { g.dispose(); mat.dispose(); };
    return o;
  }

  // ---- a boulder that is being made (giant-hand.js): a lump of rubble and moss, one a side, that gets rounder until it is one
  const lumpG = lump(new THREE.IcosahedronGeometry(1, 3), 0.2, [col(0x6d6b62), col(0xa09c90)]); {
    const p = lumpG.attributes.position, c = lumpG.attributes.color, round = new THREE.IcosahedronGeometry(1, 3).attributes.position; lumpG.morphAttributes.position = [round]; lumpG.morphAttributes.normal = [round];
    for (let i = 0; i < p.count; i++) if (Math.sin(p.getX(i) * 6 + 1) * Math.sin(p.getZ(i) * 5) + p.getY(i) * 0.5 > 0.62) c.setXYZ(i, 0.09, 0.17, 0.045);      // (moss)
  }
  const lumps = [0, 1].map(() => { const o = new THREE.Mesh(lumpG, stoneM); o.visible = false; root.add(o); return o; });

  // ---- pieces that fly: a burst block, a crumbled one, chips off a boulder, dust where gold lands, moss off a hand, a giant's life in splinters, rubble where it settles. Their ways come from the number n
  const KINDS = { burst: { count: 18, life: 900, v: 0.35, up: 0.6, s: 0.008 }, crumble: { count: 18, life: 900, v: 0.14, up: 0.3, s: 0.009, to: 0x6f6a62 }, chip: { count: 7, life: 800, v: 0.2, up: 0.45, s: 0.004, from: 0x9b9790 },
    dust: { count: 12, life: 700, v: 0.09, up: 0.16, s: 0.005, from: 0xbcb5a6 }, moss: { count: 22, life: 1000, v: 0.12, up: 0.12, s: 0.013, from: 0x537e34, to: 0x3c5d24, wide: 0.05 },
    life: { count: 26, life: 1300, v: 0.42, up: 0.75, s: 0.009, glow: true }, rubble: { count: 7, life: 900, v: 0.13, up: 0.3, s: 0.009, from: 0x95938b, to: 0x73736e, wide: 0.04 } };
  KINDS.splinter = { count: 20, life: 1000, v: 0.16, up: 0.4, s: 0.006, from: 0xb39468, to: 0x5a4530, wide: 0.03 };
  KINDS.dew = { count: 44, life: 800, v: 0.12, up: 0.42, s: 0.0026, from: 0xe6f6f1, wide: 0.012 };
  Object.assign(KINDS, { crack: { count: 16, life: 800, v: 0.1, up: 0.2, s: 0.004, from: 0x95938b, to: 0x73736e, wide: 0.08 }, laid: { count: 10, life: 700, v: 0.08, up: 0.1, s: 0.003, from: 0xbcb5a6, to: 0x73736e, wide: 0.08 }, press: { count: 12, life: 800, v: 0.07, up: 0.1, s: 0.003, from: 0xbcb5a6, to: 0x73736e, wide: 0.05 }, collapse: { count: 44, life: 1300, v: 0.14, up: 0.22, s: 0.008, from: 0xbcb5a6, to: 0x73736e, wide: 0.1 } });
  Object.assign(KINDS, { punch: { count: 14, life: 700, v: 0.16, up: 0.32, s: 0.004, from: 0xbcb5a6, to: 0x73736e, wide: 0.05 }, slam: { count: 20, life: 800, v: 0.2, up: 0.22, s: 0.004, from: 0xbcb5a6, to: 0x73736e, wide: 0.02 } });      // (a ramp's slab goes up; a boulder comes down)
  const MOST = 300, shards = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff }), MOST); shards.frustumCulled = false; shards.count = 0; root.add(shards);
  let flying = []; const pale = col(0xf2fbf7), to = new THREE.Color();
  for (const [n, x] of Object.entries(T.trapFx())) if (x.grains) KINDS[n] = x.grains;
  function fly(kind, p, n, side, now) { if (!KINDS[kind]) kind = 'burst'; flying.push({ k: KINDS[kind], kind, p, n, t0: now, from: col(KINDS[kind].glow ? SIDES[side].glow : KINDS[kind].from === undefined ? SIDES[side].colour : KINDS[kind].from) }); }
  function drawFlying(now) {
    flying = flying.filter((f) => now - f.t0 < f.k.life); let i = 0;
    for (const { k, kind, p, n, t0, from } of flying) for (let j = 0; j < k.count && i < MOST; j++) {
      const t = (now - t0) / 1000, a = rnd(n, j, 1) * 6.283, v = k.v * (0.4 + 0.6 * rnd(n, j, 2)), up = k.up * (0.5 + rnd(n, j, 3)), s = k.s * (0.5 + 0.7 * rnd(n, j, 4)) * Math.max(0, 1 - (now - t0) / k.life), w = (k.wide || 0) * (rnd(n, j, 7) - 0.3);
      m4.compose(v3([p[0] + Math.cos(a) * (v * t + w), p[1] + Math.sin(a) * (v * t + w), p[2] + up * t - 1.6 * t * t]), rot.setFromEuler(euler.set(t * 14 * rnd(n, j, 5), t * 14 * rnd(n, j, 6), 0)), size.set(s, s, s * 1.4));
      tint.copy(from); if (kind === 'burst') tint.lerp(pale, Math.max(0, 1 - t * 2.5)); else if (k.to) tint.lerp(to.set(k.to), rnd(n, j, 8)); shards.setMatrixAt(i, m4); shards.setColorAt(i++, tint);
    }
    shards.count = i; shards.visible = i > 0; if (i) { shards.instanceMatrix.needsUpdate = true; shards.instanceColor.needsUpdate = true; }
  }

  // a soft round spot, for what is mist or smoke
  const spot = document.createElement('canvas'); spot.width = spot.height = 64; { const g = spot.getContext('2d'), f = g.createRadialGradient(32, 32, 0, 32, 32, 32); f.addColorStop(0, 'rgba(255,255,255,1)'); f.addColorStop(0.5, 'rgba(255,255,255,0.45)'); f.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = f; g.fillRect(0, 0, 64, 64); }
  const soft = new THREE.CanvasTexture(spot);

  // ---- gold from the sky (state.nuggets): a glint on the spot, then a nugget comes down with a trail of golden smoke behind it (gold.js), a puff of dust, and it lies there and glows
  const goldG = lump(new THREE.IcosahedronGeometry(1, 1), 0.3, [col(0xffc21a), col(0xffe27a)]), goldM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.2, emissive: 0xffa000, emissiveIntensity: 0.45 });
  const shine = () => new THREE.MeshBasicMaterial({ color: 0xffd84a, transparent: true, opacity: 0.8, depthWrite: false });
  const GOLDS = 2 * T.T.SKY.MOST, inst = (g, m) => { const o = new THREE.InstancedMesh(g, m, GOLDS); o.frustumCulled = false; o.count = 0; root.add(o); return o; };
  // (soft round points like the giants' breath, each with a size of its own, in metres. The breath that blows a new boulder clean is in them too: giant-hand-draw.js hands it over in `breaths`)
  const breaths = [[], []];
  const smokeG = new THREE.BufferGeometry(), smokeM = new THREE.PointsMaterial({ size: 1, map: soft, vertexColors: true, transparent: true, depthWrite: false }), smoke = new THREE.Points(smokeG, smokeM), PUFFS = GOLDS * T.GOLD.PUFFS + 2 * T.BREATH.PUFFS, FRESH = col(0xffd23c), OLD = col(0xe6c98a), AIR = col(0xeef5f2), DUST = col(0xb5aa93); smoke.frustumCulled = false; smoke.renderOrder = 3; smoke.visible = false; root.add(smoke);
  for (const [n, k] of [['position', 3], ['color', 4], ['puff', 1]]) smokeG.setAttribute(n, new THREE.BufferAttribute(new Float32Array(k * PUFFS), k));
  smokeM.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float puff;').replace('gl_PointSize = size;', 'gl_PointSize = size * puff * projectionMatrix[1][1];'); };
  const nuggets = inst(goldG, goldM), glints = inst(new THREE.OctahedronGeometry(1, 0), shine()), lying = new Map();
  function drawGold(state, now) {
    const list = (state && state.nuggets) || [], WAIT = T.T.SKY.FALL * 1000 - T.GOLD.FALL; let a = 0, b = 0, g = 0;
    for (const n of list.slice(0, GOLDS)) {
      let x = lying.get(n.n); if (!x) lying.set(n.n, x = { t0: n.down ? -1e9 : now, down: n.down, p: n.p, r: T.T.SKY.R[n.sum] });
      if (n.down && !x.down) { x.down = true; fly('dust', n.p, n.n, 0, now); }
      const r = x.r, t = now - x.t0, turn = rnd(n.n, 1) * 6.283, at = v3([n.p[0], n.p[1], n.p[2] + 0.75 * r]);
      if (!n.down && t < WAIT + T.GOLD.FALL) { const s = 0.004 + 0.003 * Math.sin(t / 90), k = Math.min(1, t / 300); glints.setMatrixAt(g++, m4.compose(at, rot.setFromAxisAngle(UP, now / 700), size.set(s * k * 0.7, s * k * 2.6, s * k * 0.7))); }
      if (!n.down && t < WAIT) continue;
      const f = n.down ? 0 : Math.max(0, 1 - (t - WAIT) / T.GOLD.FALL); at.copy(v3(T.goldAt(n.n, [n.p[0], n.p[1], n.p[2] + 0.75 * r], (1 - f) * T.GOLD.FALL))); nuggets.setMatrixAt(a++, m4.compose(at, rot.setFromEuler(euler.set(turn + 9 * f, turn, 5 * f)), size.set(r * 1.1, r * 0.85, r)));
    }
    // (the smoke hangs on for a while, also where the nugget is taken at once)
    const P = smokeG.attributes, end = WAIT + T.GOLD.FALL + T.GOLD.LIFE, puff = ([x, y, z, r, thick], c) => { if (b >= PUFFS) return; P.position.setXYZ(b, x, z, -y); P.color.setXYZW(b, c.r, c.g, c.b, thick); P.puff.setX(b++, 2 * r); };
    for (const q of breaths.flat()) puff(q, q[5] ? DUST : AIR);
    for (const [k, x] of lying) {
      const t = now - x.t0; if (t >= end && !list.some((n) => n.n === k)) { lying.delete(k); continue; } if (t < WAIT || t >= end) continue;
      for (const q of T.goldSmoke(k, x.p, x.r, t - WAIT)) puff(q, tint.copy(OLD).lerp(FRESH, Math.min(1, 2 * q[4])));
    }
    smokeG.setDrawRange(0, b); smoke.visible = b > 0; if (b) for (const n of ['position', 'color', 'puff']) P[n].needsUpdate = true;
    [[nuggets, a], [glints, g]].forEach(([o, k]) => { o.count = k; o.visible = k > 0; if (k) o.instanceMatrix.needsUpdate = true; });
  }

  // ---- moss on overgrown hands (state.numb: { [hand id]: { from, secs } }): a glove of lumps on the hand as it is now (moss.js), spreading from the palm and wearing off from the
  // fingertips, by the shared clock (ms). hands: [{ id, and the joints, or a controller's points and turn }], common frame
  const HANDS = 4, EACH = T.MOSS.MOST, moss = new THREE.InstancedMesh(lump(new THREE.IcosahedronGeometry(1, 1), 0.1, [col(0x243a14), col(0x4a6f2c)]), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), HANDS * EACH); moss.frustumCulled = false; moss.count = 0; root.add(moss);
  const grown = new Map(), DROPS = [13, 3, 11], drop = (x, j, now) => { x.on.delete(j); if (x.at[j]) fly('moss', x.at[j], x.n + j, 0, now); };      // (where pieces of it fall off the hand: a finger, the thumb, the palm)
  function drawMoss(state, hands, now, clock) {
    const numb = (state && state.numb) || {}; let i = 0;
    for (const [id, x] of grown) if (!numb[id]) { grown.delete(id); for (const j of [...x.on]) drop(x, j, now); }
    for (const [id, m] of Object.entries(numb).slice(0, HANDS)) {
      const h = (hands || []).find((y) => y.id === id); let x = grown.get(id); if (!x) grown.set(id, x = { on: new Set(), at: {}, n: Math.round(m.from) % 9973 });
      if (!h) { x.on.clear(); continue; }
      const palm = h.joints && h.joints.length >= 25 ? null : (h.points.find((p) => p.name === 'palm') || h.points[0]);
      for (const j of DROPS) { const f = T.mossSize(m, clock, T.MOSS.WAY[j]); x.at[j] = palm ? [palm.x, palm.y, palm.z] : h.joints[j]; if (f > 0.9) x.on.add(j); else if (f < 0.5 && x.on.has(j)) drop(x, j, now); }
      for (const l of T.mossOn(h)) { const f = T.mossSize(m, clock, l.way); moss.setColorAt(i, tint.setScalar(l.tone)); moss.setMatrixAt(i++, m4.compose(v3(l.p), q3(l.q), size.set(l.s[0] * f, l.s[2] * f, l.s[1] * f))); }
    }
    moss.count = i; moss.visible = i > 0; if (i) moss.instanceMatrix.needsUpdate = moss.instanceColor.needsUpdate = true;
  }
  // ---- map features (course.js): dew pools and the giants' breath
  // a pool: clear, still water in a mossy hollow, dark at its rim and pale and bright in the middle; slow rings of light go out over it
  const drift = { value: 0 }, water = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  water.onBeforeCompile = (s) => {
    s.uniforms.drift = drift; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position.xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float drift;\nvarying vec2 vAt;').replace('#include <color_fragment>', `#include <color_fragment>
      float r = length(vAt), a = atan(vAt.y, vAt.x), e = r / (0.86 + 0.07 * sin(3.0 * a + 1.0) + 0.05 * sin(5.0 * a)), ring = smoothstep(0.75, 1.0, sin(9.0 * r - drift * 1.6)) * (1.0 - e), spark = smoothstep(0.93, 1.0, sin(vAt.x * 17.0 + drift * 0.9) * sin(vAt.y * 19.0 - drift * 0.7));
      vec3 deep = vec3(0.10, 0.17, 0.13), pale = vec3(0.80, 0.95, 0.90);
      diffuseColor.rgb = mix(mix(pale, deep, smoothstep(0.25, 1.0, e)), vec3(1.0), 0.6 * ring + 0.8 * spark); diffuseColor.a = 1.0 - smoothstep(0.94, 1.02, e);`);
  };
  const disc = new THREE.CircleGeometry(1, 32); disc.rotateX(-Math.PI / 2); const pools = [0, 1].map(() => { const o = new THREE.Mesh(disc, water); o.visible = false; o.renderOrder = 1; root.add(o); return o; });
  // a breath: soft mist. In: thin, from the lane into the mouth, so everybody sees where it will blow; out: thick, from the mouth over the lane and a little beyond
  const WISPS = 130;
  const mistG = new THREE.BufferGeometry(), mist = new THREE.Points(mistG, new THREE.PointsMaterial({ size: 0.1, map: soft, vertexColors: true, transparent: true, depthWrite: false })); mist.frustumCulled = false; mist.visible = false; mist.renderOrder = 3; root.add(mist);
  mistG.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * WISPS), 3)); mistG.setAttribute('color', new THREE.BufferAttribute(new Float32Array(4 * WISPS), 4));
  let blown = null;
  function drawFeatures(state, c, now) {
    drift.value = (now / 1000) % 1e4;
    pools.forEach((o, k) => { const d = c && c.dew[k]; o.visible = !!d; if (!d) return; const g = T.locate(c, d.lane, d.p).grade; o.position.copy(v3([d.p[0], d.p[1], d.p[2] + 0.0012])); o.quaternion.setFromUnitVectors(UP, new THREE.Vector3(-g * d.dir[0], 1, g * d.dir[1]).normalize()); o.scale.set(0.017, 1, 0.017); });
    const s = state && state.snore, S = s && c && c.snore[s.side]; mist.visible = !!S; if (!S) { blown = null; return; }
    const key = `${s.n} ${s.what}`; if (!blown || blown.key !== key) blown = { key, t0: now };
    const out = s.what === 'out', all = out ? T.T.SNORE.OUT : T.T.SNORE.IN, t = (now - blown.t0) / 1000, l = c.lanes[S.lane], P = mistG.attributes.position, C = mistG.attributes.color;
    for (let i = 0; i < WISPS; i++) {
      const life = out ? 0.75 : 0.9, at = rnd(s.n, i, 1) * (all - life), u = Math.max(0, Math.min(1, (t - at) / life)), w = rnd(s.n, i, 2), far = out ? 1.12 + 0.12 * rnd(s.n, i, 3) : 1, f = out ? 1 - (1 - u) ** 1.7 : 1 - u ** 1.8;
      const goal = T.along(l.main, l.cumMain, S.from + (S.to - S.from) * w), up = 0.012 + 0.03 * rnd(s.n, i, 4), q = S.mouth.map((v, j) => v + (goal[j] + (j === 2 ? up : 0) - v) * f * far), arc = 0.06 * Math.sin(Math.PI * Math.min(1, f));
      q[2] = Math.max(q[2], goal[2] + 0.008) + arc; P.setXYZ(i, q[0], q[2], -q[1]); C.setXYZW(i, 0.93, 0.96, 0.95, (out ? 0.55 : 0.22) * Math.sin(Math.PI * u));
    }
    P.needsUpdate = C.needsUpdate = true;
  }
  return { boulder, lumps, breaths, fly, update(state, hands, now, course, clock = now) { drawFeatures(state, course, now); drawGold(state, now); drawMoss(state, hands, now, clock); drawFlying(now); } };
}
