// The traps a player sets on the other side's road, and their buttons: what they all share. Every kind of trap and every kind of button is one file or one entry of its own here in traps/, with the
// same few functions; nothing outside asks which kind it is. The principles they all follow: docs/superpowers/specs/2026-12-23-tumblekeep-traps-design.md, "The principles".
// Pure (no THREE, no DOM): the host, every page and the tests share it.
//
// A trap that is set, in the shared state (rules.js `traps`):
//   x = { side (whose it is: it lies on the road of lane 1 - side), i (in which of its places, course.js traps), kind, button (ids of the entries here), at, off (where its button lies on that road,
//         course.js spotOn; at null: on the trap itself still), open (s: when the button went down, or null: it waits), ...what its kind and its button add (`state`) }
//
// trapKind({ ... }): one kind of trap. Everywhere c: the course, k: the lane it lies on, n: its number in rules.s.traps
//   id, name               name: as a player reads it
//   state                  the fields it adds to x, as they are when it waits
//   takes(c, k, x)         -> [[from, to], ...] (m along that road): what it needs of the road when its button lies at x.at. No other place, button or trap may be there
//   spots(c, k, x)         -> [{ p, r }]: rounds where no fixed block stands and no gold falls (its button's are added)
//   step(ref, x, n, k, { before, dt })      on the host, every tick, once its button is laid. x.open is when that went down. Changes x only with ref.rules.put(n, { fields }, p, burst); it is ready again when it puts open: null
//   hits, boxes(c, k, x)   (if any) so many blocks thrown at these boxes ({ p, q, size }) bring it down (referee.js thrownSteps); its state has an hp of 100
//   holds(ref, side, b, x, dt)              on the host: moves a boulder it has taken out of the physics (ref.rolling(side) is null while b.belly = { n, at, ... } is set). It ends in ref.free(side, b) or ref.breakBoulder(side, why)
// both a trap and a button:
//   want(x)                -> { name: 0 to 1 }: how far each of its movements should be; the pages glide there, glide[name] ms for the whole way (250)
//   pieces(t, L, k, x)     -> { parts: [{ stone, glow, edge, land, to: { stone, glow } }], hide: { stone, glow } }: its shape, made once when it is set or its button is laid. t: land.js `tools`; L: the landscape. In the table's frame; stone and
//                          glow are lists of points (t.list, t.quad); `to`: the same points, moved, where pose's f is 1. hide: places in L.stone.i and L.glow[side].i whose triangles are left out ({ stone: [], glow: [[], []] })
//                          edge (if any): light in the colour of the side whose road it is; land (if any): stone of the still land that goes back where `hide` took it out
//   pose(v, j, x, live)    -> null (part j is not there) or { f, p, q, about }: how far it is on its way to `to`, moved by p, turned by q about the point `about`. v: the movements now; live: where its `live` thing is (table frame), or undefined
//   loose(t)               -> { stone, glow }: how it lies in a hand and on its stand, about its own middle, z up
//   live(ref, x, n, k)     -> { p, q } (common frame) or null: something of it that moves all the time; the host sends that with every tick
//   fx                     { burst: { grains (nature.js KINDS), sound({ tone, hiss }) } }: the bursts it puts that are not known elsewhere
// buttonKind({ ... }): one kind of button
//   id, name, state, half (m: what it needs of the road to each side of `at`), across(off) -> off: the nearest to that it can lie across the road
//   spots(c, k, x); over(ref, side, before, x, n, k) -> did side's boulder set it off in this step; touched(ref, x, n, k, tips) -> does one of these fingertips, or a loose block, lie on it now (referee.js presses it when that begins)
(function (T) {
  const node = typeof module !== 'undefined', K = node ? require('../course.js') : T;
  const X = K.C.TRAP, traps = {}, buttons = {}, TRAPS = [], BUTTONS = [];      // (TRAPS, BUTTONS: the ids in the order they come round on the stand)
  const none = () => [], still = { state: {}, takes: none, spots: none, hits: 0, want: () => ({}), glide: {}, fx: {}, live: () => null };
  const trapKind = (o) => { traps[o.id] = Object.assign({}, still, o); TRAPS.push(o.id); }, buttonKind = (o) => { buttons[o.id] = Object.assign({}, still, o); BUTTONS.push(o.id); };
  const trapOf = (x) => traps[x.kind || 'mouth'], buttonOf = (x) => buttons[x.button || 'round'];
  const newTrap = (side, i, kind = 'mouth', button = 'round') => ({ side, i, kind, button, at: null, off: 0, open: null, ...traps[kind].state, ...buttons[button].state });

  const apart = ([a, b], [d, e], free = 0.002) => b + free <= d || e + free <= a;
  // where the button of trap x slides to on lane k for a hand at p (its height does not matter): -> { at, off } (spotOn), between its trap and X.far before it. at: where it is now; it goes downhill to the hand from there, at most SLIDE m in a tick, so it never jumps to another leg of the road, nor round a square corner
  const SLIDE = 0.016;
  function slideTo(c, k, x, p, at) {
    const here = c.traps[k][x.i].at; at = Math.max(X.button, here - X.far, Math.min(here, at));
    const from = Math.max(X.button, here - X.far, at - SLIDE), upTo = Math.min(here, at + SLIDE), B = buttonOf(x), far = (a) => { const s = K.spotOn(c, k, a).p; return Math.hypot(p[0] - s[0], p[1] - s[1]); };
    let d = far(at);
    for (let step = SLIDE; step > 0.0004;) { const to = [at - step, at + step].map((a) => Math.max(from, Math.min(upTo, a))).map((a) => ({ a, d: far(a) })).sort((a, b) => a.d - b.d)[0]; if (to.d < d - 1e-9) { at = to.a; d = to.d; } else step /= 2; }
    const s = K.spotOn(c, k, at); return { at, off: B.across((p[1] - s.p[1]) * s.dir[0] - (p[0] - s.p[0]) * s.dir[1]) };
  }
  // where the button of trap x ({ i, kind, button }) goes on lane k when it is let go at p: -> { at, off } (spotOn), the nearest free spot, or null (also when it still lies more on its trap than before it). others: the traps with a button on that road already
  function buttonAt(c, k, x, p, others = []) {
    const n = K.onRoad(c, k, p), B = buttonOf(x), here = c.traps[k][x.i].at; if (n.d > K.C.LANE_W / 2 + 0.03 || Math.abs(p[2] - n.z) > 0.08 || n.at > here - X.near / 2) return null;
    const places = c.traps[k].map((y) => [y.at, y.out.at].map((at) => [at - X.r, at + X.r])), taken = others.map((o) => trapOf(o).takes(c, k, o));
    const free = (at) => {
      if (at < here - X.far || at > here - X.near || !others.every((o) => Math.abs(o.at - at) >= X.apart) || !K.clearRoad(c, k, at, B.half)) return false;
      const own = [at - B.half, at + B.half], mine = trapOf(x).takes(c, k, { ...x, at });
      return places.flat().concat(taken.flat()).every((y) => apart(own, y)) && mine.every((m) => places.every((y, i) => i === x.i || y.every((z) => apart(m, z, 0))) && others.every((o) => apart(m, [o.at - buttonOf(o).half, o.at + buttonOf(o).half], 0)));
    };
    for (let j = 0; j < 13; j++) for (const s of [1, -1]) { const at = +(n.at + s * j * 0.004).toFixed(4); if (free(at)) return { at, off: +B.across(n.sd).toFixed(4) }; }
    return null;
  }
  const trapSpots = (c, list) => (list || []).flatMap((x) => { const k = 1 - x.side; return [...trapOf(x).spots(c, k, x), ...(x.at === null ? [] : buttonOf(x).spots(c, k, x))]; });

  // ---- ovals on a road, `long` m to each side along it and `wide` across, round the place s (spotOn). onOval: the point p from its middle in those half lengths (within 1: on it) and how high it is over the road; passes: did side's boulder roll over it in this step (a fast one is past it when that is over)
  const onOval = (s, p, long, wide) => { const d = p.map((v, i) => v - s.p[i]), a = d[0] * s.dir[0] + d[1] * s.dir[1], b = d[1] * s.dir[0] - d[0] * s.dir[1]; return [a / long, b / wide, d[2] - s.grade * a - (s.lean || 0) * b]; };
  function passes(ref, side, before, s, long, wide) {
    const b = ref.rolling(side), was = before[side] && before[side].at; if (!b || !was) return false; const [p, q] = [was, b.p].map((v) => onOval(s, v, long, wide)), e = q.map((v, i) => v - p[i]), f = Math.max(0, Math.min(1, -(p[0] * e[0] + p[1] * e[1]) / (e[0] * e[0] + e[1] * e[1] || 1)));
    return Math.hypot(p[0] + e[0] * f, p[1] + e[1] * f) < 1 && Math.abs(p[2] + e[2] * f - b.ball) < 0.02;
  }
  // rounds of that oval, for where no block stands (spots)
  const rounds = (c, k, s, long, wide) => [-1, 0, 1].map((e) => ({ p: K.spotOn(c, k, s.at, s.off + e * (wide - long)).p, r: long }));

  // ---- for the pages: all pieces of trap x. held: its button is in a hand -> { parts: [{ ...part, by (the trap or the button), j }], hide: [...] }
  function trapShape(t, L, x, held) {
    const k = 1 - x.side, parts = [], hide = []; for (const by of [trapOf(x), ...(held ? [] : [buttonOf(x)])]) { const s = by.pieces(t, L, k, x); s.parts.forEach((part, j) => parts.push({ ...part, by, j })); if (s.hide) hide.push(s.hide); } return { parts, hide };
  }

  Object.assign(T, { TRAPS, BUTTONS, trapKind, buttonKind, trapOf, buttonOf, newTrap, slideTo, buttonAt, trapSpots, trapShape, onOval, passes, rounds, trapFx: () => Object.assign({}, ...[...Object.values(traps), ...Object.values(buttons)].map((o) => o.fx)) });
  if (node) { require('./mouth.js'); require('./road.js'); require('./chisel.js'); require('./buttons.js'); }      // (index.html loads them in the same order)
})(typeof module !== 'undefined' ? module.exports : (globalThis.TUMBLE = globalThis.TUMBLE || {}));
