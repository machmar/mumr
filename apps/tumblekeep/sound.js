// Tumblekeep's sounds, made on the spot with Web Audio (no files): each boulder rumbles with its speed, the millstone grinds, and the game's moments are read off
// the shared state and the host's packet on every page alike: a launch whoosh, a knock thump, a gate boom, a block's click and crack, a
// ready chime, a gate falling, a giant's end. A setting makes the game quieter or louder for everybody. A page may make no sound before a tap or a click (or entering the headset): start() is called then.
const T_ = window.TUMBLE.T.SNORE, TRAPS = window.TUMBLE.trapFx();
export function createSound() {
  let ctx = null, master = null, noise = null;
  const rolls = [], ends = [], last = { hits: 0, phase: null, states: [null, null], blocks: new Map(), balls: new Map() };
  function start() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ctx = null; return; }
    master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    for (let k = 0; k < 3; k++) {                                                    // (the third is the millstone's grinding)
      const src = ctx.createBufferSource(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
      src.buffer = noise; src.loop = true; lp.type = 'lowpass'; lp.frequency.value = 180; g.gain.value = 0;
      src.connect(lp); lp.connect(g); g.connect(master); src.start();
      rolls.push({ g, lp });
    }
  }
  const now = () => ctx.currentTime;
  function tone(freq, dur, vol, type = 'sine', slide = 0) {
    if (!ctx) return;
    const o = ctx.createOscillator(), g = ctx.createGain(), t = now();
    o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
  }
  function hiss(dur, vol, from, to, type = 'bandpass') {
    if (!ctx) return;
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t = now();
    s.buffer = noise; f.type = type; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(master); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  // noise that swells and fades over dur s, with a rattle of so many beats a second (0: none)
  function snore(dur, vol, from, to, rattle) {
    if (!ctx) return;
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t = now();
    s.buffer = noise; f.type = 'lowpass'; f.Q.value = 3; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.35); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); let out = g;
    if (rattle) { const o = ctx.createOscillator(), d = ctx.createGain(); out = ctx.createGain(); out.gain.value = 0.55; d.gain.value = 0.45; o.type = 'sawtooth'; o.frequency.value = rattle; o.connect(d); d.connect(out.gain); g.connect(out); o.start(t); o.stop(t + dur); }
    out.connect(master); s.start(t, Math.random() * (1.9 - dur > 0 ? 1.9 - dur : 0)); s.stop(t + dur + 0.05);
  }
  const fx = {
    launch: () => hiss(0.5, 0.25, 300, 2400),
    blast: () => { tone(48, 1.1, 0.9, 'sine', 0.5); hiss(0.9, 0.7, 3000, 150, 'lowpass'); hiss(1.6, 0.25, 500, 3500); },
    knock: (v) => tone(90, 0.22, Math.min(0.6, 0.2 + v * 0.3), 'sine', 0.5),
    gate: () => { tone(55, 0.9, 0.7, 'sine', 0.4); hiss(0.6, 0.4, 900, 120, 'lowpass'); },
    place: () => tone(660, 0.06, 0.2, 'square', 0.7),
    crack: () => hiss(0.12, 0.3, 2500, 1200),
    crumble: () => { hiss(0.35, 0.35, 1800, 300); tone(140, 0.2, 0.25, 'triangle', 0.5); },
    ready: () => { tone(880, 0.25, 0.15); setTimeout(() => tone(1320, 0.35, 0.12), 120); },
    fall: () => { tone(40, 1.6, 0.8, 'sine', 0.5); hiss(1.4, 0.5, 1400, 90, 'lowpass'); setTimeout(() => hiss(0.8, 0.35, 700, 80, 'lowpass'), 450); },
    burst: () => { hiss(0.3, 0.55, 4200, 500, 'highpass'); tone(190, 0.28, 0.5, 'sawtooth', 0.25); hiss(0.5, 0.3, 900, 200); },
    // the crumbling bridge: stone splits; then its slabs go down one after another
    split: () => { hiss(0.14, 0.45, 2600, 700); tone(105, 0.22, 0.35, 'triangle', 0.5); setTimeout(() => hiss(0.25, 0.2, 1500, 300), 130); },
    collapse: () => { fx.split(); tone(48, 1.1, 0.6, 'sine', 0.6); [250, 340, 420, 530, 640].forEach((ms, i) => setTimeout(() => { hiss(0.28, 0.42 - 0.05 * i, 1000 - 90 * i, 120, 'lowpass'); tone(88 - 6 * i, 0.2, 0.35, 'sine', 0.5); }, ms)); },
    laid: () => { tone(120, 0.18, 0.5, 'triangle', 0.6); hiss(0.1, 0.35, 1600, 400); setTimeout(() => hiss(0.3, 0.12, 700, 150, 'lowpass'), 80); },      // (a stone is back in the road)
    // a trap's button goes down with a clack, and stone grinds (the traps' own sounds: traps/)
    press: () => { tone(150, 0.16, 0.5, 'triangle', 0.5); hiss(0.08, 0.3, 1400, 400); setTimeout(() => { hiss(0.3, 0.3, 380, 210, 'lowpass'); tone(52, 0.3, 0.25, 'triangle', 1.3); }, 60); },
    // the trunk: hit, broken, and its ropes creaking softly each time it turns
    thud: () => { tone(88, 0.3, 0.7, 'sine', 0.5); tone(210, 0.09, 0.4, 'triangle', 0.5); hiss(0.1, 0.35, 1500, 300, 'lowpass'); }, snap: () => { hiss(0.14, 0.6, 3200, 700, 'highpass'); tone(150, 0.2, 0.5, 'triangle', 0.4); setTimeout(() => { hiss(0.4, 0.35, 1200, 200, 'lowpass'); tone(64, 0.35, 0.5, 'sine', 0.5); }, 90); },
    // the ramp: its slab is shoved up, stone on stone, and a boulder comes down hard
    punch: () => { tone(74, 0.26, 0.7, 'sine', 1.7); hiss(0.2, 0.45, 500, 1900, 'lowpass'); }, slam: () => { tone(58, 0.42, 0.85, 'sine', 0.5); hiss(0.25, 0.5, 1500, 200, 'lowpass'); setTimeout(() => hiss(0.3, 0.16, 1700, 400), 90); },
    creak: () => { tone(172, 0.22, 0.035, 'sawtooth', 1.25); },
    // the owls: the sleeper's long breath in and its blow, the screecher's cry, a pebble that breaks on a boulder
    breath: () => snore(0.8, 0.3, 260, 1500, 0), blow: () => { hiss(0.42, 0.4, 2100, 420); tone(150, 0.3, 0.14, 'triangle', 0.6); }, caw: () => tone(330, 0.45, 0.05, 'sawtooth', 1.7),
    screech: () => { tone(1250, 0.38, 0.12, 'sawtooth', 0.5); tone(1330, 0.34, 0.08, 'square', 0.46); hiss(0.3, 0.22, 3600, 1300); }, tick: (big) => { tone(big ? 130 : 420, big ? 0.2 : 0.07, big ? 0.5 : 0.22, 'triangle', 0.5); hiss(big ? 0.14 : 0.05, big ? 0.35 : 0.2, 2600, 900); },
    chime: () => { tone(1568, 0.9, 0.09); setTimeout(() => tone(2349, 1.1, 0.05), 90); hiss(0.25, 0.08, 900, 300); },      // (gold came down)
    dew: () => [0, 90, 170, 300].forEach((ms, i) => setTimeout(() => { tone(700 + 260 * i, 0.16, 0.12, 'sine', 1.9); if (i === 3) tone(2093, 0.9, 0.05); }, ms)),      // (drops, and the light comes back)
    // a sleeping giant breathes: a rattling breath in, then a long one out
    snoreIn: () => snore(T_.IN, 0.34, 130, 420, 21), snoreOut: () => { snore(T_.OUT, 0.42, 700, 160, 0); tone(64, T_.OUT, 0.16, 'triangle', 0.7); },
    // the switchbacks' giant is woken by a crooked landing: a gasp, and its belly comes up under the road; later one long breath out as it sinks
    gasp: () => { snore(0.55, 0.55, 300, 2300, 0); tone(70, 0.6, 0.4, 'triangle', 1.6); setTimeout(() => hiss(0.5, 0.3, 700, 160, 'lowpass'), 300); }, sigh: () => { snore(2.8, 0.4, 800, 150, 0); tone(66, 2.6, 0.14, 'triangle', 0.7); },
    moss: () => { hiss(0.7, 0.16, 500, 1500, 'bandpass'); tone(110, 0.5, 0.12, 'triangle', 0.6); },
    // a giant dies (ending.js END: the same moments): its life breaks, one long breath out, it cracks all over, falls and settles
    end: () => { const at = (s, f) => ends.push(setTimeout(f, s * 1000)); hiss(0.18, 0.6, 5200, 900, 'highpass'); tone(2093, 0.5, 0.1, 'triangle', 0.4); tone(62, 1.2, 0.8, 'sine', 0.5);
      at(0.6, () => { hiss(3.2, 0.5, 420, 90, 'lowpass'); hiss(2.8, 0.12, 900, 300); tone(58, 3, 0.35, 'triangle', 0.55); });
      [1.3, 1.75, 2.1, 2.5, 2.75, 3.1, 3.35, 3.6].forEach((s, i) => at(s, () => { hiss(0.1 + 0.03 * i, 0.25 + 0.03 * i, 2600 - 180 * i, 700); tone(120 - 6 * i, 0.16, 0.25, 'triangle', 0.5); }));
      at(4, () => { tone(36, 2.6, 0.9, 'sine', 0.6); hiss(2.8, 0.7, 1100, 80, 'lowpass'); }); [4.5, 4.8, 5.1, 5.35, 5.7, 6.1, 6.5].forEach((s, i) => at(s, () => { hiss(0.3, 0.42 - 0.05 * i, 900 - 60 * i, 110, 'lowpass'); tone(85 - 4 * i, 0.2, 0.32 - 0.04 * i, 'sine', 0.5); })); },
    heart: () => { tone(58, 0.2, 0.32, 'sine', 0.55); setTimeout(() => tone(50, 0.26, 0.2, 'sine', 0.55), 200); },      // (a giant's life, when its gate is weak: giants.js)
    pay: () => { tone(1320, 0.08, 0.18, 'square', 0.9); setTimeout(() => tone(880, 0.14, 0.16, 'square', 0.8), 70); },
    gain: () => { tone(988, 0.08, 0.16, 'triangle'); setTimeout(() => tone(1480, 0.18, 0.16, 'triangle'), 80); },
  };
  // every frame: state = doc.tumble, snap = the host's bodies now, dt in seconds, clock = the server's (ms)
  function update(state, snap, dt, clock) {
    if (!ctx || !state) return;
    const loud = 0.5 * ((state.set && state.set.sounds) || 1);
    if (loud !== last.loud) { last.loud = loud; master.gain.setTargetAtTime(loud, now(), 0.05); }
    const evs = state.events || [], top = evs.length ? evs[evs.length - 1].n : 0;
    if (last.evn === undefined) last.evn = state.evn || top;                           // (a page that starts its sound mid-match plays nothing old)
    for (const e of evs) if (e.n > last.evn) (e.amount < 0 ? fx.pay : fx.gain)();
    const br = state.bursts || [], bt = br.length ? br[br.length - 1].n : 0;
    for (const b of br) if (b.n > last.evn) (b.kind === 'crumble' ? fx.crumble : b.kind === 'dew' ? fx.dew : b.kind === 'moss' ? fx.moss : b.kind === 'crack' ? fx.split : b.kind === 'collapse' ? fx.collapse : b.kind === 'laid' ? fx.laid : b.kind === 'press' ? fx.press : b.kind === 'punch' ? fx.punch : b.kind === 'slam' ? fx.slam : TRAPS[b.kind] && TRAPS[b.kind].sound ? () => TRAPS[b.kind].sound({ tone, hiss }) : fx.burst)();
    last.evn = Math.max(last.evn, top, bt);
    const sn = state.snore ? `${state.snore.n} ${state.snore.what}` : ''; if (last.sn !== undefined && sn !== last.sn && sn) (state.snore.what === 'in' ? fx.snoreIn : fx.snoreOut)(); last.sn = sn;
    const gold = (state.nuggets || []).filter((n) => n.down).map((n) => n.n), numb = Object.keys(state.numb || {}).length;
    if (last.gold && gold.some((n) => !last.gold.includes(n))) fx.chime();
    if (last.numb !== undefined && numb !== last.numb) fx.moss();                          // (it grows over a hand, or falls off)
    last.gold = gold; last.numb = numb;
    const beat = window.TUMBLE.thump(state, clock); if (beat !== null && last.beat !== undefined && beat !== last.beat) fx.heart(); last.beat = beat;
    const hits = (state.hits || [0, 0]).reduce((a, b) => a + b, 0);
    if (hits > last.hits) fx.gate();
    last.hits = hits;
    const down = state.phase === 'setup' ? 0 : (state.gates || []).filter((g) => g <= 0).length;
    if (last.down !== undefined && down > last.down) fx.fall();
    last.down = down;
    if (state.phase !== last.phase) { ends.splice(0).forEach(clearTimeout); if (last.phase && state.phase === 'over') fx.end(); }
    last.phase = state.phase;
    if (rolls[2]) { const on = state.phase === 'match' && snap && snap.items.some((x) => x.kind === 7); rolls[2].lp.frequency.value = 130; rolls[2].g.gain.setTargetAtTime(on ? 0.09 : 0, now(), 0.6); }
    const balls_ = new Map();
    for (let k = 0; k < 2; k++) {
      const st = snap ? snap.boulders[k] : null;
      if ((last.states[k] === 0 || last.states[k] === 2) && st === 1) fx.ready();
      if (last.states[k] === 1 && st === 2) ((last.pull || [0, 0])[k] > 0.35 ? fx.blast : fx.launch)();
      if (snap && st === 1 && snap.pulls[k] > 0) { last.pull = last.pull || [0, 0]; last.pull[k] = snap.pulls[k]; }
      last.states[k] = st;
      // the boulder that rolls, or the three small ones of a split one: each knocks by itself, the fastest is heard rolling, a small one a little higher
      const r = rolls[k], balls = ((snap && snap.items) || []).filter((x) => x.side === k && ((x.kind === 0 && x.i < 2) || x.kind === 12)); let v = 0;
      for (const b of balls) {
        const was = last.balls.get(b.i), u = was && dt > 0 ? Math.hypot(...b.p.map((x, i) => x - was.p[i])) / dt : 0; v = Math.max(v, u); balls_.set(b.i, { p: b.p.slice(), v: u });
        if (was && st === 2 && was.v - u > 0.1) fx.knock((b.kind ? 1.5 : 3) * (was.v - u));                       // (slow, but heavy)
      }
      if (r) { r.g.gain.setTargetAtTime(balls.length && st === 2 ? Math.min(0.5, v * 1.4) : 0, now(), 0.05); r.lp.frequency.setTargetAtTime((balls.length && balls[0].kind ? 150 : 90) + v * 600, now(), 0.05); }
    }
    last.balls = balls_;
    const acts = Object.fromEntries((state.owls || []).map((o) => [`${o.side} ${o.i}`, o])); for (const [k, o] of Object.entries(acts)) if (last.acts && last.acts[k] && last.acts[k] !== o.act) { if (o.act === 'in') (o.kind === 'sleeper' ? fx.breath : fx.caw)(); if (o.act === 'out') (o.kind === 'sleeper' ? fx.blow : fx.screech)(); }
    last.acts = Object.fromEntries(Object.entries(acts).map(([k, o]) => [k, o.act]));
    const items = (snap && snap.items) || [], pebbles = new Map(items.filter((x) => x.kind === 20).map((x) => [x.i, x])); for (const [i, x] of last.pebbles || []) if (!pebbles.has(i) && items.some((b) => window.TUMBLE.onBall(x, b))) fx.tick(x.val); last.pebbles = pebbles;
    const blocks = new Map();
    for (const it of (snap && snap.items) || []) if ([1, 4, 14, 15, 18].includes(it.kind)) blocks.set(it.i, it);
    for (const [i, it] of blocks) { const was = last.blocks.get(i); if (!was) (it.kind === 14 ? fx.moss : fx.place)(); else if (it.kind === 4 && was.val - it.val >= 8) fx.crack(); else if (it.kind === 15 && was.val > it.val) fx.thud(); }
    for (const [i, was] of last.blocks) if (!blocks.has(i) && (was.kind === 4 || was.kind === 15)) (was.kind === 4 ? fx.crumble : fx.snap)();
    const bellies = [0, 1].map((k) => { const x = items.find((b) => b.kind === window.TUMBLE.KIND.belly && b.side === k); return x ? x.val : -1; }); if (last.bellies) bellies.forEach((b, k) => { if (b === 1 && last.bellies[k] !== 1) fx.gasp(); if (b === 0 && last.bellies[k] === 1) fx.sigh(); }); last.bellies = bellies;
    const swings = new Map(((snap && snap.items) || []).filter((x) => x.kind === 16).map((x) => { const w = (last.swings && last.swings.get(x.i)) || { a: x.p[0], way: 0 }, way = Math.sign(x.p[0] - w.a) || w.way; if (w.way && way !== w.way) fx.creak(); return [x.i, { a: x.p[0], way }]; })); last.swings = swings;
    last.blocks = new Map([...blocks].map(([i, it]) => [i, { kind: it.kind, val: it.val }]));
  }
  return { start, update, fx, get on() { return !!ctx; } };
}
