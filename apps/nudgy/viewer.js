// The network viewer as an engine Body (body.js), token 'holo', packet 3 (spec 5, 6.5). Project2's holoshare.js rules: the headset whose
// hand reaches for a node, the bar or the reset node takes it and keeps it while a hand is on it; the holder moves the nodes with ALL
// players' hands and sends where everything is, in the common frame; the others draw what it sent (incoming()). The viewer's own
// positions are this page's XR space (holo.js), the Space turns them into the common frame (it knows this headset's floor). No THREE, no DOM.
//   register()                 once: packet 3 'holo' on the engine's wire (its body: Project2's H packet after its 2-byte head)
//   adapter(holo, space)       the Body adapter, plus incoming(nowMs): the holder's picture in this page's XR space, or null when stale
(function (A) {
  const M = typeof module !== 'undefined' ? require('../../engine/client/index.js') : globalThis.MUMR;
  const N = typeof module !== 'undefined' ? require('./mr/index.js') : globalThis.NUDGY;
  const HEAD = 2, REACH = 0.06, TOUCH = 0.02, FRESH = 1500;
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

  function register() {
    if (M.wire.spec('holo')) return;
    M.wire.register({
      type: 3, name: 'holo', token: 'holo',
      pack: (h) => N.mr.wire.packHolo(h).subarray(HEAD),
      unpack: (d) => {
        const whole = new Uint8Array(HEAD + d.byteLength);
        whole[0] = N.mr.wire.T.H;
        whole.set(new Uint8Array(d.buffer, d.byteOffset, d.byteLength), HEAD);
        return N.mr.wire.unpackHolo(whole);
      },
    });
  }

  // holo: the Holo, or a function that gives the one there is now (it is built again when the controller changes; null: no viewer)
  function adapter(holoNow, space) {
    let inc = null;
    const H = typeof holoNow === 'function' ? holoNow : () => holoNow;
    let holo = H();
    // the points a hand reaches for, on this page's floor plan: every node, the bar and the reset node
    const targets = () => {
      const C = holo.cfg, pts = holo.nodes.map((n) => n.p).concat([holo.toWorld([0, C.drop, 0]), holo.toWorld([C.side, C.drop, 0])]);
      return pts.map((p) => [p[0], -p[2], p[1] - space.floorY]);
    };
    const near = (hands, r) => {
      const pts = targets(), hit = (x, y, z) => pts.some((q) => Math.hypot(x - q[0], y - q[1], z - q[2]) <= r);
      for (const s of hands || []) {
        for (const p of s.points || []) if (hit(p.x, p.y, p.z)) return true;
        for (const j of s.joints || []) if (hit(j[0], j[1], j[2])) return true;
      }
      return false;
    };
    const fy = () => (space.frame ? space.frame.yaw : 0);
    const pack = () => {
      const a = holo.anchor, pushed = [];
      holo.wires.forEach((w, k) => {
        const P = holo.nodes[w.a].p, Q = holo.nodes[w.b].p;
        if (Math.hypot(w.m[0] - (P[0] + Q[0]) / 2, w.m[1] - (P[1] + Q[1]) / 2, w.m[2] - (P[2] + Q[2]) / 2) > 0.004) pushed.push([k].concat(space.xrToCommon(w.m)));
      });
      return { anchor: space.xrToCommon([a.x, a.y, a.z]).concat([wrap(a.yaw - fy())]), touched: -1, nodes: holo.nodes.map((n) => space.xrToCommon(n.p)), pushed };
    };
    const apply = (p, info) => {
      if (!space.ok || !p || p.nodes.length !== holo.nodes.length) return false;
      const a = space.commonToXr(p.anchor.slice(0, 3));
      inc = { at: info.now, anchor: { x: a[0], y: a[1], z: a[2], yaw: wrap(p.anchor[3] + fy()) }, touched: p.touched,
        nodes: p.nodes.map((c) => space.commonToXr(c)), pushed: p.pushed.map((q) => [q[0]].concat(space.commonToXr(q.slice(1)))) };
      return true;
    };
    const now = () => (holo = H());
    // a joiner's keyframe can come before this page is lined up: it waits until the common frame means something here
    let early = null;
    const late = () => { if (early && space.ok && now()) { apply(early, { now: performanceNow() }); early = null; } };
    return {
      reach: (hands) => (late(), !!now() && near(hands, REACH)),
      touching: (hands) => !!now() && near(hands, TOUCH),
      pack: () => (now(), pack()),
      apply: (p, info) => !!now() && apply(p, info),
      settle: () => { inc = null; },          // (the one that sends now sends its own picture)
      keyframe: () => (now() && space.ok ? pack() : undefined),
      takeKeyframe: (d) => { if (space.ok && now()) return apply(d, { now: performanceNow() }); early = d; return false; },
      moving: () => !!now(),                  // (no viewer: nothing to send; Body's slowEvery 0 keeps it quiet)
      do: () => false,
      incoming: (nowMs) => (inc && nowMs - inc.at < FRESH ? inc : null),
    };
  }
  // the joiner's keyframe has no packet clock: it is stamped with this page's clock when it comes (as a packet would be)
  const performanceNow = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

  // the Body's options for it: 30 packets a second while there is a viewer, none while there is not (slowEvery 0: a body that is not
  // moving, here one that is not there, is not sent at all)
  const BODY = { every: 33, slowEvery: 0 };
  A.viewer = { register, adapter, FRESH, BODY };
  if (typeof module !== 'undefined') module.exports = A.viewer;
})(typeof module !== 'undefined' ? {} : (globalThis.NUDGY_APP = globalThis.NUDGY_APP || {}));
