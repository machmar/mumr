// The stand where a side chooses its trap, a swinging trunk or a moss bed (rules.js ROW): they come out of one tunnel, stand on it and go into the other (carousel.js). The host's half: any hand pinches there and pushes sideways, and the row goes with it and spins on with the
// hand's speed; lifted up, the trap on the stand is bought and in that hand (referee.js take). Where it stands: course.js `tunnels`. How it looks: selector-draw.js, from the turn that every tick carries (net.js KIND.spin: p[0]).
//   cannotBuy(state, course, items: the packet's, side, i: which of the ROW) -> has that side not got the gold for it, or no place left: so every page draws it dark
//   new Selector(referee): hands(dt, gripOf, hands): once a tick; grab(grip) -> did it take hold; has(id): does this hand hold one of the two; items() for the packet
(function (T) {
  const need = (n) => (typeof module !== 'undefined' ? require(`./${n}.js`) : T);
  const { CAROUSEL, carouselStep } = need('carousel'), B = need('traps/base'), Ru = need('rules'), N = need('net'), { OWLS } = need('owl');
  const REACH = 0.045, LIFT = 0.025, SLOW = 1;                // how near a pinch has to be; how high a trap is lifted before it is off the stand, and how fast (slots a second) the row may still go then

  function cannotBuy(s, course, items, k, i) {
    const kind = Ru.goods(i), held = (what) => items.filter((x) => x.side === k && what(x)).length; if (s.gold[k] < Ru.T.COST[Ru.ROW[i]]) return true;
    if (kind === 'trap') return Ru.freePlaces(course, k, B.TRAPS[i], s.phase !== 'setup' ? s.traps : []).length <= held((x) => x.kind === N.KIND.trap);
    return !!OWLS[kind] && s.perches[k].length - s.owls.filter((o) => o.side === k).length <= held((x) => x.kind === N.KIND.ghost && OWLS[N.FORMS[x.val]]);
  }

  class Selector {
    constructor(ref) { this.ref = ref; this.many = Ru.ROW.length; this.rows = [0, 1].map(() => ({ p: 0, v: 0, hand: null, from: null, p0: 0 })); }      // (p: its turn, in places of the row as it is now (rules.js rowOf), never folded back to 0, so that the pages can go smoothly from one to the next)
    has(id) { return this.rows.some((w) => w.hand === id); }
    grab(g) {
      const k = this.ref.course.traps.length ? [0, 1].find((j) => this.rows[j].hand === null && Math.hypot(...this.ref.trayAt(j, 'trap').map((v, i) => v - g.at[i])) <= REACH) : undefined; if (k === undefined) return false;
      Object.assign(this.rows[k], { hand: g.id, from: g.at.slice(), p0: this.rows[k].p, v: 0 }); return true;
    }
    hands(dt, gripOf, hands) {
      const { ref } = this, row = Ru.rowOf(ref.rules.s.set), n = row.length, place = (i) => row.findIndex((x) => x >= i), on = ref.rules.s.phase === 'match' && ref.course && ref.course.traps.length;
      // (the Shooters setting changed: what is on the stand stays there; an owl that goes makes way for the next in the row)
      if (n !== this.many) { this.many = n; this.rows.forEach((w, k) => { const p = place(ref.rules.s.pick[k].trap); Object.assign(w, { p, v: 0, hand: null }); ref.rules.choose(k, row[p]); }); }
      this.rows.forEach((w, k) => {
        const g = on && w.hand !== null ? gripOf(w.hand) : null, pick = ref.rules.s.pick[k].trap, at = () => row[((Math.round(w.p) % n) + n) % n]; if (!g) w.hand = null;
        if (g) {
          const a = ref.course.shelves[k].yaw, d = g.at.map((v, i) => v - w.from[i]), right = d[0] * Math.sin(a) - d[1] * Math.cos(a), p = w.p0 + right / CAROUSEL.SLOT;
          w.v += ((p - w.p) / Math.max(dt, 1e-3) - w.v) * 0.5; w.p = p;
          if (d[2] > LIFT && (d[2] > Math.abs(right) || Math.abs(w.v) < SLOW)) { w.hand = null; w.v = 0; ref.rules.choose(k, at()); this.lift(k, g, hands); }
        } else if (w.v || Math.abs(w.p - Math.round(w.p)) > 1e-9) { const m = ((w.p % n) + n) % n, q = carouselStep(m, w.v, dt, n), d = q.p - m; w.p += d - n * Math.round(d / n); w.v = q.v; if (!w.v) w.p = Math.round(w.p); } else if (at() !== pick) { w.p = place(pick); return; }      // (a new match: the first one again)
        if (on) ref.rules.choose(k, at());
      });
    }
    lift(k, g, hands) {
      const { ref } = this, { rules } = ref, s = rules.s, id = Ru.ROW[s.pick[k].trap], kind = Ru.goods(s.pick[k].trap); if (kind === 'trap' && ref.freePlaces(k, B.TRAPS[s.pick[k].trap]).length <= ref.blocks.filter((b) => b.kind === 'trap' && b.side === k).length) { rules.say('No place is left for that trap on the other road'); return; }
      if (ref.owls.full(k, kind)) { rules.say('All your pedestals have an owl'); return; }
      if (!rules.pay(k, id)) { rules.say(`${['Orange', 'Blue'][k]} has not got the gold for a ${Ru.NAMES[id]} (${Ru.T.COST[id]})`); return; }
      ref.take(g, hands, kind, k, kind === 'trap' ? { n: s.pick[k].trap, knob: s.pick[k].button } : undefined);
    }
    items() { return this.ref.course && this.ref.course.traps.length ? this.rows.map((w, k) => ({ i: 60300 + k, kind: N.KIND.spin, side: k, val: 0, p: [w.p, 0, 0], q: [0, 0, 0, 1] })) : []; }
  }
  Object.assign(T, { Selector, cannotBuy });
})(typeof module !== 'undefined' ? module.exports : (globalThis.TUMBLE = globalThis.TUMBLE || {}));
