// What grows, falls and breaks (THREE): the boulders with their failing lights and cracks (marble.js), the gold that falls from the sky, the moss on overgrown hands, and the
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

  // ---- a boulder: the stone, and over it one mesh of what does not take the light: the ten sections, then the cracks, the worse ones last
  const stoneG = lump(new THREE.SphereGeometry(1, 28, 18), 0.006, [col(0x807e79), col(0xa9a498)]), stoneM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), litM = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const GLOW = SIDES.map((s) => col(s.glow)), OUT = col(0x1c1a18), CRACK = col(0x26221e);
  function boulder(side, n) {
    const M = T.marble(n), p = [], c = [], idx = [], ends = [], runs = [];
    const point = (v, r, k) => { p.push(v[0] * r, v[2] * r, -v[1] * r); c.push(k.r, k.g, k.b); };
    for (const s of M.sections) {
      const lat = (s.band ? -1 : 1) * T.BAND_LAT, steps = Math.max(2, Math.ceil((s.to - s.from) / 0.14)), first = p.length / 3;
      for (let i = 0; i <= steps; i++) { const u = s.from + ((s.to - s.from) * i) / steps, w = i === 0 || i === steps ? 0.055 : 0.08; for (const e of [-w, w]) point([Math.cos(lat + e) * Math.cos(u), Math.cos(lat + e) * Math.sin(u), Math.sin(lat + e)], 1.016, GLOW[side]); }
      for (let i = 0; i < steps; i++) { const k = first + 2 * i; idx.push(k, k + 1, k + 3, k, k + 3, k + 2); }
      runs.push([first, p.length / 3]);
    }
    ends.push(idx.length);
    M.cracks.forEach((l, level) => {
      for (const way of l.paths) {
        const first = p.length / 3, N = way.length - 1;
        way.forEach((q, i) => { const a = way[Math.max(0, i - 1)], b = way[Math.min(N, i + 1)], d = b.map((v, k) => v - a[k]), x = [q[1] * d[2] - q[2] * d[1], q[2] * d[0] - q[0] * d[2], q[0] * d[1] - q[1] * d[0]], len = Math.hypot(...x) || 1, w = l.width * (i === N ? 0.05 : 1 - (0.6 * i) / N) / 2; for (const e of [-w, w]) point(q.map((v, k) => v + (x[k] / len) * e), 1.02 + 0.003 * level, CRACK); });
        for (let i = 0; i < N; i++) { const k = first + 2 * i; idx.push(k, k + 1, k + 3, k, k + 3, k + 2); }
      }
      ends.push(idx.length);
    });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(idx);
    const o = new THREE.Group(), lit = new THREE.Mesh(g, litM); o.add(new THREE.Mesh(stoneG, stoneM), lit);
    const now_ = M.sections.map(() => ({ on: true, t0: -1e9, was: -1 })); let level = -1;
    // hp: its health; glow: 0..1, while it is made. A section that goes out flickers, comes back for a moment, flickers again and is dead
    o.userData.show = (hp, now, glow = 1) => {
      const a = g.attributes.color; let did = false;
      M.sections.forEach((s, i) => {
        const x = now_[i], on = hp > s.dies; if (on !== x.on) { x.on = on; x.t0 = level < 0 ? -1e9 : now; }
        const t = now - x.t0, f = on ? glow : t > 1500 ? 0 : t < 350 ? (Math.sin(t / 19) > 0 ? 0.9 : 0.1) : t < 700 ? 0.85 : t < 1300 ? (Math.sin(t / 27) * Math.sin(t / 11) > 0.1 ? 0.6 * (1 - (t - 700) / 600) + 0.15 : 0) : 0;
        if (Math.abs(f - x.was) < 0.01) return; x.was = f; did = true; tint.copy(OUT).lerp(GLOW[side], f); for (let k = runs[i][0]; k < runs[i][1]; k++) a.setXYZ(k, tint.r, tint.g, tint.b);
      });
      if (did) a.needsUpdate = true;
      const l = T.crackLevel(hp), broke = level >= 0 && l > level; if (l !== level) { level = l; g.setDrawRange(0, ends[l]); }
      return broke ? l : 0;
    };
    // while the hand draws its bands: lit(band, angle) says what is drawn already (giant-hand.js)
    o.userData.draw = (lit) => {
      const a = g.attributes.color; let did = false; now_.forEach((x) => { x.was = -1; }); if (level !== 0) { level = 0; g.setDrawRange(0, ends[0]); }
      M.sections.forEach((s, i) => { const n = (runs[i][1] - runs[i][0]) / 2; for (let j = 0; j < n; j++) { const k = runs[i][0] + 2 * j, t = lit(s.band, s.from + ((s.to - s.from) * j) / (n - 1)) ? GLOW[side] : OUT; if (Math.abs(a.getX(k) - t.r) + Math.abs(a.getZ(k) - t.b) > 0.01) { did = true; for (const e of [0, 1]) a.setXYZ(k + e, t.r, t.g, t.b); } } });
      if (did) a.needsUpdate = true;
    };
    o.userData.n = n; o.userData.dispose = () => g.dispose();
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
    shards.count = i; if (i) { shards.instanceMatrix.needsUpdate = true; shards.instanceColor.needsUpdate = true; }
  }

  // ---- gold from the sky (state.nuggets): a glint on the spot, then a nugget comes down with a thin streak behind it, a puff of dust, and it lies there and glows
  const goldG = lump(new THREE.IcosahedronGeometry(1, 1), 0.3, [col(0xffc21a), col(0xffe27a)]), goldM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.2, emissive: 0xffa000, emissiveIntensity: 0.45 });
  const shine = () => new THREE.MeshBasicMaterial({ color: 0xffd84a, transparent: true, opacity: 0.8, depthWrite: false });
  const inst = (g, m) => { const o = new THREE.InstancedMesh(g, m, 4); o.frustumCulled = false; o.count = 0; root.add(o); return o; };
  const tail = new THREE.CylinderGeometry(1, 0.1, 1, 6, 1, true); tail.translate(0, 0.5, 0); tail.scale(0.35, 1, 0.35);
  const nuggets = inst(goldG, goldM), streaks = inst(tail, shine()), glints = inst(new THREE.OctahedronGeometry(1, 0), shine()), lying = new Map();
  function drawGold(state, now) {
    const list = (state && state.nuggets) || [], FALL = T.T.SKY.FALL * 1000; let a = 0, b = 0, g = 0;
    for (const n of list.slice(0, 4)) {
      let x = lying.get(n.n); if (!x) lying.set(n.n, x = { t0: now, down: n.down });
      if (n.down && !x.down) { x.down = true; fly('dust', n.p, n.n, 0, now); }
      const r = T.T.SKY.R[n.sum], t = now - x.t0, turn = rnd(n.n, 1) * 6.283, at = v3([n.p[0], n.p[1], n.p[2] + 0.75 * r]);
      if (!n.down && t < FALL) { const s = 0.004 + 0.003 * Math.sin(t / 90), k = Math.min(1, t / 300); glints.setMatrixAt(g++, m4.compose(at, rot.setFromAxisAngle(UP, now / 700), size.set(s * k * 0.7, s * k * 2.6, s * k * 0.7))); }
      if (!n.down && t < FALL - 900) continue;
      // (it comes from high up and a little from the side, the same side on every page)
      const f = n.down ? 0 : Math.max(0, (FALL - t) / 900), way = new THREE.Vector3(0.35 * Math.cos(turn), 1.5, 0.35 * Math.sin(turn));
      at.addScaledVector(way, f); nuggets.setMatrixAt(a++, m4.compose(at, rot.setFromEuler(euler.set(turn + 9 * f, turn, 5 * f)), size.set(r * 1.1, r * 0.85, r)));
      if (f > 0) streaks.setMatrixAt(b++, m4.compose(at, rot.setFromUnitVectors(UP, way.clone().normalize()), size.set(r, 0.35 * Math.min(1, (1 - f) * 3), r)));
    }
    for (const k of lying.keys()) if (!list.some((n) => n.n === k)) lying.delete(k);
    [[nuggets, a], [streaks, b], [glints, g]].forEach(([o, k]) => { o.count = k; o.visible = k > 0; if (k) o.instanceMatrix.needsUpdate = true; });
  }

  // ---- moss on overgrown hands (state.numb: { [hand id]: { shape } }): clumps along the bones as they were when it caught the hand, carried along by the wrist. It runs over the
  // hand from the palm; when it is over, it cracks and falls off. hands: [{ id, p, q }] the wrists now (referee.js wristOf)
  const HANDS = 4, EACH = 74, moss = new THREE.InstancedMesh(lump(new THREE.IcosahedronGeometry(1, 1), 0.28, [col(0x243a14), col(0x4a6f2c)]), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), HANDS * EACH); moss.frustumCulled = false; moss.count = 0; root.add(moss);
  const grown = new Map();
  // where the clumps sit on a hand of 25 joints (the wrist, four of the thumb, five of each finger): [the place, its radius]
  function clumps(shape) {
    if (shape.length < 25) return Array.from({ length: 16 }, (_, i) => [shape[0].map((v, k) => v + 0.05 * (rnd(3, i, k) - 0.5)), 0.022]);      // (a controller)
    const out = [], along = (a, b, n, r0, r1) => { for (let i = 0; i < n; i++) { const f = (i + 0.5) / n; out.push([a.map((v, k) => v + (b[k] - v) * f + 0.004 * (rnd(out.length, i, k) - 0.5)), r0 + (r1 - r0) * f]); } };
    for (const [first, len] of [[1, 4], [5, 5], [10, 5], [15, 5], [20, 5]]) { along(shape[0], shape[first], 2, 0.02, 0.017); for (let j = first; j < first + len - 1; j++) along(shape[j], shape[j + 1], len === 5 && j === first ? 4 : 3, j === first ? 0.015 : 0.0105, j === first ? 0.011 : 0.009); }
    return out.slice(0, EACH);
  }
  function drawMoss(state, hands, now) {
    const numb = (state && state.numb) || {}; let i = 0;
    for (const [id, x] of grown) if (!numb[id]) { grown.delete(id); if (x.at) for (const k of [0, 1, 2]) fly('moss', x.at[k], x.n + k, 0, now); }
    for (const [id, m] of Object.entries(numb).slice(0, HANDS)) {
      let x = grown.get(id); if (!x) grown.set(id, x = { t0: now, list: clumps(m.shape), n: Math.round(m.until * 10) });
      const h = (hands || []).find((y) => y.id === id); if (!h) { x.at = null; continue; }
      const q = q3(h.q), at = v3(h.p), t = (now - x.t0) / 1000, mid = x.list[Math.floor(x.list.length / 5)][0], pts = [];
      x.list.forEach(([p, r], k) => {
        const f = Math.max(0, Math.min(1, (t - 5 * Math.hypot(p[0] - mid[0], p[1] - mid[1], p[2] - mid[2])) / 0.25)), w = v3(p).applyQuaternion(q).add(at), s = r * f * (0.85 + 0.35 * rnd(k, 5)); if (!f) return;
        if (k % Math.ceil(x.list.length / 3) === 1) pts.push([w.x, -w.z, w.y]);
        moss.setMatrixAt(i++, m4.compose(w, rot.setFromEuler(euler.set(6 * rnd(k, 1), 6 * rnd(k, 2), 6 * rnd(k, 3))), size.set(s, s * 0.85, s)));
      });
      if (pts.length === 3) x.at = pts;
    }
    moss.count = i; moss.visible = i > 0; if (i) moss.instanceMatrix.needsUpdate = true;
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
  const WISPS = 130, spot = document.createElement('canvas'); spot.width = spot.height = 64; { const g = spot.getContext('2d'), f = g.createRadialGradient(32, 32, 0, 32, 32, 32); f.addColorStop(0, 'rgba(255,255,255,1)'); f.addColorStop(0.5, 'rgba(255,255,255,0.45)'); f.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = f; g.fillRect(0, 0, 64, 64); }
  const mistG = new THREE.BufferGeometry(), mist = new THREE.Points(mistG, new THREE.PointsMaterial({ size: 0.1, map: new THREE.CanvasTexture(spot), vertexColors: true, transparent: true, depthWrite: false })); mist.frustumCulled = false; mist.visible = false; mist.renderOrder = 3; root.add(mist);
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
  return { boulder, lumps, fly, update(state, hands, now, course) { drawFeatures(state, course, now); drawGold(state, now); drawMoss(state, hands, now); drawFlying(now); } };
}
