// The network that drives the loco, laid out as something to draw: its inputs, its memory units and its output, the
// wires between them with their weights, and the values on them right now. No THREE and no DOM.
//
// Only the firmware's kind of network is drawn: one GRU layer (the shipped one as int8 or float, or a one-layer GRU
// loaded from the Workbench). build() says so in words for anything else.
(function (N) {
  const NAMES = ['speed', 'current', 'set-point'];
  const REC_SHOWN = 36;          // of the unit-to-unit wires, the strongest this many are drawn

  // ctrl: the simulation's controller (null while the teacher drives).
  // Returns { ok: false, why } or { ok: true, I, H, names, wires, live() }:
  //   wires: [{ kind: 'in' | 'rec' | 'out', from, to, w, mag }]  from/to index into the nodes in this order:
  //          the I inputs, then the H units, then the output. mag is |w| scaled to 0..1 within its kind.
  //   live(): { h: [H] unit values -1..1, z: [H] update gates 0..1, r: [H] reset gates 0..1 }
  function build(ctrl) {
    if (!ctrl) return { ok: false, why: 'The teacher is driving: it has no network to show.' };
    let I, H, Wn, Wz, Wr, Un, Wo, live;
    if (ctrl.net && ctrl.net.m) {
      // the int8 network: weights back to numbers, values out of Q12
      const net = ctrl.net, m = net.m, Q = 4096;
      const mat = (M) => Array.from({ length: M.rows }, (_, i) => Array.from({ length: M.cols }, (_, j) => M.q[i * M.cols + j] / (1 << M.s[i])));
      const vec = (a) => Array.from(a, (v) => v / Q);
      I = m.nIn; H = m.nH; Wn = mat(m.Wn); Wz = mat(m.Wz); Wr = mat(m.Wr); Un = mat(m.Un); Wo = mat(m.Wo)[0];
      net.traceOn = true;
      live = () => ({ h: vec(net.h), z: vec(net.trace.z), r: vec(net.trace.r) });
    } else if (N.GRU && ctrl.gru instanceof N.GRU) {
      const g = ctrl.gru, p = g.params, o = g.off;
      I = g.nIn; H = g.nH;
      const rows = (off, r, c) => Array.from({ length: r }, (_, i) => Array.from({ length: c }, (_, j) => p[off + i * c + j]));
      Wn = rows(o.Wn, H, I); Wz = rows(o.Wz, H, I); Wr = rows(o.Wr, H, I); Un = rows(o.Un, H, H); Wo = Array.from(p.subarray(o.Wo, o.Wo + H));
      g.traceOn = true;
      const zero = new Array(H).fill(0);
      live = () => ({ h: Array.from(ctrl.h), z: g.trace ? Array.from(g.trace.z) : zero, r: g.trace ? Array.from(g.trace.r) : zero });
    } else return { ok: false, why: 'This kind of network is not drawn yet: only one-layer GRUs are.' };

    const wires = [];
    // input -> unit: the sign of the weight into the unit's new value, the size over all three of its gates
    for (let i = 0; i < H; i++) for (let j = 0; j < I; j++) wires.push({ kind: 'in', from: j, to: I + i, w: Wn[i][j], mag: (Math.abs(Wn[i][j]) + Math.abs(Wz[i][j]) + Math.abs(Wr[i][j])) / 3 });
    // unit -> unit (memory feeding memory): only the strongest, or it is a ball of wool
    const rec = [];
    for (let i = 0; i < H; i++) for (let j = 0; j < H; j++) if (i !== j) rec.push({ kind: 'rec', from: I + j, to: I + i, w: Un[i][j], mag: Math.abs(Un[i][j]) });
    rec.sort((a, b) => b.mag - a.mag);
    wires.push(...rec.slice(0, REC_SHOWN));
    for (let i = 0; i < H; i++) wires.push({ kind: 'out', from: I + i, to: I + H, w: Wo[i], mag: Math.abs(Wo[i]) });
    for (const kind of ['in', 'rec', 'out']) {
      const mx = Math.max(1e-9, ...wires.filter((q) => q.kind === kind).map((q) => q.mag));
      for (const q of wires) if (q.kind === kind) q.mag /= mx;
    }
    return { ok: true, I, H, names: NAMES.slice(0, I), wires, live };
  }

  // What a watcher knows of the nodes (a PC page whose copy of the simulation is only put where the state packets say, never stepped): one value
  // per node, in the order of build(). The memory units: the hidden state, which the packets carry. The output: the duty the motor was given (the
  // network's output after the supervisor). The inputs: null, they are not in the packets.
  function watched(g, sim) {
    if (!g || !g.ok) return [];
    return new Array(g.I).fill(null).concat(g.live().h, [sim.loop.dutyQ / 4096]);
  }

  N.mr = N.mr || {};
  N.mr.netgraph = { build, watched, NAMES, REC_SHOWN };
})(typeof module !== 'undefined' ? (module.exports = require('../core/ns.js')) : (globalThis.NUDGY = globalThis.NUDGY || {}));
