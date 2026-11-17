/* The world outside the browser (2026-11-17).
   The world runs in host.js (Node, started by serve.py). It is saved to disk, and pages only show it.
     L.persist      save a whole World to JSON and load it back (classes, shared objects, the random generator's state)
     L.Frames       on the host: what is sent to the pages (frames at 10 Hz, the dock at 2 Hz, everything at start)
     L.RemoteWorld  in the page: looks like a World to the scene and the dock, filled from those messages
   Plain script, no DOM. It loads in Node and in the page, like the rest of core/. */
(function (g) {
  const L = (g.Lookout = g.Lookout || {});

  /* ---------------- persist ---------------- */
  // Classes are found by their name on the namespace (L.World, L.Bird, ...). The constant data (L.DATA, the species,
  // the scenarios, the garden) is never written: an object from it is saved as its path, so on loading the world
  // points at the same constant objects again (code compares species and branches by identity).
  const STATIC_ROOTS = ['DATA', 'SCENARIOS', 'SPECIES', 'HEARD_ONLY', 'GARDEN', 'POP_PRESETS', 'SPECIES_BY_ID', 'POPULATION'];
  function classIndex() {
    const byProto = new Map(), byName = {};
    for (const k of Object.keys(L)) {
      const v = L[k];
      if (typeof v === 'function' && v.prototype && /^[A-Z]/.test(k) && Object.getOwnPropertyNames(v.prototype).length > 1) { byProto.set(v.prototype, k); byName[k] = v; }
    }
    return { byProto, byName };
  }
  function staticIndex() {
    const m = new Map(), seen = new Set();
    const walk = (o, p) => {
      if (!o || typeof o !== 'object' || seen.has(o)) return;
      seen.add(o); m.set(o, p);
      for (const k of Object.keys(o)) walk(o[k], p + '\u0001' + k);
    };
    for (const k of STATIC_ROOTS) walk(L[k], k);
    return m;
  }
  const resolveStatic = (path) => path.split('\u0001').reduce((o, k) => o[k], L);

  L.persist = {
    FORMAT: 1,
    /* -> a JSON string. Functions other than the random generator are dropped (there are none in a World). */
    save(root, meta = {}) {
      const { byProto } = classIndex(), st = staticIndex();
      const ids = new Map(), nodes = [];
      const enc = (v) => {
        if (v === null) return null;
        switch (typeof v) {
          case 'number': return Number.isFinite(v) ? v : { $n: String(v) };
          case 'string': case 'boolean': return v;
          case 'undefined': return { $u: 1 };
          case 'function': return v.getState ? ref(v) : { $u: 1 };
          default: return st.has(v) ? { $s: st.get(v) } : ref(v);
        }
      };
      const ref = (o) => {
        if (ids.has(o)) return { $r: ids.get(o) };
        const id = nodes.length; ids.set(o, id); nodes.push(null);
        nodes[id] = build(o);
        return { $r: id };
      };
      const build = (o) => {
        if (typeof o === 'function') return { k: 'rng', s: o.getState() };
        if (Array.isArray(o)) return { k: 'a', v: o.map(enc) };
        if (o instanceof Map) return { k: 'm', v: [...o].map(([a, b]) => [enc(a), enc(b)]) };
        if (o instanceof Set) return { k: 'S', v: [...o].map(enc) };
        if (o instanceof Date) return { k: 'd', v: o.getTime() };
        const proto = Object.getPrototypeOf(o);
        let c = null;
        if (proto !== Object.prototype && proto !== null) { c = byProto.get(proto); if (!c) throw new Error('persist: an object of an unnamed class (' + (o.constructor && o.constructor.name) + ')'); }
        const v = {};
        for (const key of Object.keys(o)) { const x = o[key]; if (x === undefined || (typeof x === 'function' && !x.getState)) continue; v[key] = enc(x); }
        return c ? { k: 'o', c, v } : { k: 'o', v };
      };
      const rootRef = enc(root);
      return JSON.stringify({ format: L.persist.FORMAT, meta, root: rootRef, nodes });
    },
    load(json) {
      const data = typeof json === 'string' ? JSON.parse(json) : json;
      if (data.format !== L.persist.FORMAT) throw new Error('persist: unknown format ' + data.format);
      const { byName } = classIndex();
      // first every object, empty, so references in any order can be resolved; then their contents
      const objs = data.nodes.map((n) => {
        switch (n.k) {
          case 'rng': { const r = L.rng(1); r.setState(n.s); return r; }
          case 'a': return [];
          case 'm': return new Map();
          case 'S': return new Set();
          case 'd': return new Date(n.v);
          default: {
            if (n.c && !byName[n.c]) throw new Error('persist: no class ' + n.c);
            return n.c ? Object.create(byName[n.c].prototype) : {};
          }
        }
      });
      const dec = (x) => {
        if (x === null || typeof x !== 'object') return x;
        if ('$r' in x) return objs[x.$r];
        if ('$s' in x) return resolveStatic(x.$s);
        if ('$n' in x) return Number(x.$n);
        if ('$u' in x) return undefined;
        throw new Error('persist: bad value');
      };
      data.nodes.forEach((n, i) => {
        const o = objs[i];
        if (n.k === 'a') for (const x of n.v) o.push(dec(x));
        else if (n.k === 'm') for (const [a, b] of n.v) o.set(dec(a), dec(b));
        else if (n.k === 'S') for (const x of n.v) o.add(dec(x));
        else if (n.k === 'o') for (const key of Object.keys(n.v)) o[key] = dec(n.v[key]);
      });
      return { root: dec(data.root), meta: data.meta || {} };
    },
    /* A save from older code: keep its history, and give it what the newer code added. Every field that a fresh world
       has and the old one lacks (at the same place, in objects of the same class) is copied from the fresh world.
       Then the known changes of shape are fixed. The caller runs the world for a second to see that it works. */
    upgrade(old, fresh) {
      const seen = new Set();
      const fill = (o, f) => {
        if (!o || !f || typeof o !== 'object' || typeof f !== 'object' || seen.has(o) || Array.isArray(o) || o instanceof Map || o instanceof Set) return;
        if (Object.getPrototypeOf(o) !== Object.getPrototypeOf(f)) return;
        seen.add(o);
        for (const k of Object.keys(f)) { if (!(k in o)) o[k] = f[k]; else fill(o[k], f[k]); }
      };
      fill(old, fresh);
      const a = old.app;
      // 2026-11-17: bird talk became data (call -> what followed) instead of English sentences; mobbing keeps the species
      if (a) { a.convo = (a.convo || []).filter((c) => c && (c.call !== undefined || c.then)); a.mobbing = (a.mobbing || []).filter((m) => m && typeof m === 'object'); }
      return old;
    },
  };

  /* ---------------- what the host sends ---------------- */
  const r2 = (x) => Math.round(x * 100) / 100, r3 = (x) => Math.round(x * 1000) / 1000;
  L.Frames = class {
    constructor() { this.sentCalls = new WeakSet(); this.scalesT = -Infinity; this.climT = -Infinity; }
    reset() { this.sentCalls = new WeakSet(); this.scalesT = -Infinity; this.climT = -Infinity; }
    /* 10 Hz: what moves. Only what is new since the last frame of the scales and the sound. */
    // peek: build it without moving the stream on (for a page that opens: the stream is shared by all pages)
    frame(world, extra = {}, peek = false) {
      const rs = world.renderState();
      rs.birds = rs.birds.map((b) => ({ ...b, pos: b.pos.map(r3), yaw: r3(b.yaw), pitch: r3(b.pitch || 0), wing: r3(b.wing || 0), mass: r2(b.mass) }));
      const l = world.nature.loads(world.t);
      const scales = peek ? [] : world.hist.scales.filter((r) => r[0] > this.scalesT).slice(-600).map((r) => r.map(r3));
      if (scales.length) this.scalesT = scales[scales.length - 1][0];
      const calls = peek ? [] : world.hist.spect.filter((c) => !this.sentCalls.has(c));
      for (const c of calls) this.sentCalls.add(c);
      const n = world.nature;
      return {
        type: 'f', t: world.t, w: world.weather(), rs, loads: { tray: l.tray, perch: l.perch }, bay: world.bay.status(),
        scales, calls, lastFrame: world.app.lastFrame || null, photoReq: world.app.photoReq.slice(0, 5),
        slots: n.slots.map((b) => (b ? { pos: b.pos.map(r3), sp: b.sp.id, id: b.id } : null)),
        squirrel: n.squirrel ? { pos: n.squirrel.pos, state: n.squirrel.state } : null,
        ...extra,
      };
    }
    /* 2 Hz: what the dock's side panels, the truth-vs-app tab and the world log read */
    dock(world, peek = false) {
      const n = world.nature, a = world.app, t = world.t;
      const climate = peek ? [] : world.hist.climate.filter((r) => r[0] > this.climT);
      if (climate.length) this.climT = climate[climate.length - 1][0];
      const tv = n.truthVisits.slice(-14);
      const since = Math.min(t - 130, tv.length ? tv[0].t0 - 5 : Infinity);
      const traySeed = a.tray.seed();
      return {
        type: 'd', t, climate,
        nature: {
          seed: n.seed, capacity: n.capacity, dirt: n.dirt, window: n.window, snowTray: n.snowTray, seedWater: n.seedWater, spilled: n.spilled, eaten: n.eaten,
          baffle: n.baffle, popCount: n.birds.length, popScale: n.popScale, rateScale: n.rateScale, eventScale: n.eventScale,
          events: n.events.slice(-60).concat(n.events.slice(0, -60).filter((e) => e.kind === 'hawk')).sort((x, y) => x.t - y.t),
          truthVisits: tv,
        },
        app: {
          online: a.online, rateEwma: a.rateEwma, sounds: a.sounds.slice(0, 8), traySeed, forecast: a.forecast(t, traySeed),
          notes: a.notes.slice(0, 3).concat(a.notes.slice(3).filter((x) => x.title === 'Alarm')),
          perch: a.perch.map((p) => ({ occ: p.occupied(), t0: p.t0 })),
          visits: a.visits.filter((v) => v.t1 > since).slice(0, 200),
        },
        mic: { source: world.mic.source, noise: world.mic.noiseDb(world.weather()) },
        camQ: world.cam.quality(world.weather(), n), metrics: world.metricSummary(),
        flags: { unplug: !!world.bay.unplugged, powercut: !!world.bay.powerCut, baffle: !!n.baffle },
      };
    }
    /* once, when a page opens: everything it keeps a history of */
    full(world, extra = {}) {
      const f = this.frame(world, extra, true);
      f.scales = world.hist.scales.map((r) => r.map(r3));
      f.calls = world.hist.spect.slice();
      const d = this.dock(world, true);
      d.climate = world.hist.climate.slice();
      return { frame: f, dock: d, snap: world.appSnapshot() };
    }
  };

  /* ---------------- in the page ---------------- */
  // A stand-in for L.World that the scene and the dock read without knowing the difference. Motion is shown one frame
  // late and interpolated between the last two frames, so birds glide although frames come only 10 times a second.
  L.RemoteWorld = class {
    constructor(init, scnKey) {
      this.scnKey = scnKey; this.dt = 0.1; this.remote = true;
      this.wx = new L.Weather(L.SCENARIOS[scnKey], L.DATA.site, L.rng(1));   // only for dates, sunrise and night shading
      this.hist = { scales: [], climate: [], spect: [] };
      this.prev = null; this.cur = null; this.curAt = 0; this.gap = 100;
      this.snap = init.snap;
      this.onFrame(init.frame); this.onDock(init.dock);
    }
    onFrame(f) {
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (this.cur) { this.gap = L.clamp(now - this.curAt, 40, 400); this.prev = this.cur; }
      this.cur = f; this.curAt = now; this.t = f.t;
      // the first frames after the full load overlap it: keep only what is newer
      const hs = this.hist.scales, lastS = hs.length ? hs[hs.length - 1][0] : -Infinity;
      for (const r of f.scales) if (r[0] > lastS) hs.push(r);
      if (hs.length > 1200) hs.splice(0, hs.length - 1200);
      const have = new Set(this.hist.spect.map((c) => c.t + c.sp));
      const fresh = f.calls.filter((c) => !have.has(c.t + c.sp));
      for (const c of fresh) this.hist.spect.push(c);
      this.hist.spect = this.hist.spect.filter((c) => f.t - c.t < 40);
      f.calls = fresh;
      this.bayS = f.bay; this.w = f.w; this.loadsNow = f.loads;
      this.app = this.app || {};
      this.app.lastFrame = f.lastFrame;
      this.nature = this.nature || {};
      this.nature.slots = f.slots; this.nature.squirrel = f.squirrel;
      return f.calls;
    }
    onDock(d) {
      const hc = this.hist.climate, lastC = hc.length ? hc[hc.length - 1][0] : -Infinity;
      for (const r of d.climate) if (r[0] > lastC) hc.push(r);
      if (this.hist.climate.length > 60 * 24 * 3) this.hist.climate.splice(0, this.hist.climate.length - 60 * 24 * 3);
      const keep = { slots: this.nature && this.nature.slots, squirrel: this.nature && this.nature.squirrel };
      const self = this;
      this.nature = { ...d.nature, ...keep, birds: { length: d.nature.popCount }, loads: () => self.loadsNow };
      const lf = this.app && this.app.lastFrame;
      const fc = d.app.forecast, ts = d.app.traySeed;
      this.app = { ...d.app, lastFrame: lf, tray: { seed: () => ts }, forecast: () => fc, perch: d.app.perch.map((p) => ({ t0: p.t0, occupied: () => p.occ })) };
      this.mic = { source: d.mic.source, noiseDb: () => d.mic.noise };
      this.cam = { quality: () => d.camQ };
      this.metrics = d.metrics; this.flags = d.flags;
    }
    weather() { return this.w; }
    get bay() { const s = this.bayS; return { status: () => s }; }
    metricSummary() { return this.metrics; }
    appSnapshot() { return this.snap; }
    /* the latest motion, interpolated: called every animation frame */
    renderState() {
      const c = this.cur, p = this.prev;
      if (!p) return c.rs;
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const a = L.clamp((now - this.curAt) / this.gap, 0, 1);
      if (c.t - p.t > 5 || c.t < p.t) return c.rs;              // a jump or fast-forward: no gliding across it
      const pb = new Map(p.rs.birds.map((b) => [b.id, b]));
      const lerpA = (x, y) => { let d = y - x; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return x + d * a; };
      const mix = (o, n) => (o && n ? { ...n, pos: n.pos.map((v, i) => o.pos[i] + (v - o.pos[i]) * a), yaw: lerpA(o.yaw, n.yaw) } : n);
      const rs = { ...c.rs, t: p.t + (c.t - p.t) * a, birds: c.rs.birds.map((b) => mix(pb.get(b.id), b)) };
      rs.squirrel = mix(p.rs.squirrel, c.rs.squirrel); rs.cat = mix(p.rs.cat, c.rs.cat); rs.hawk = mix(p.rs.hawk, c.rs.hawk);
      return rs;
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
