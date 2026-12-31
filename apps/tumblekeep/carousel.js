// The trap tunnels (STYLE.md, art/selector-1.jpg): how the row of traps spins, and where each one is on its way out of one tunnel, over the stand and into the other. The host steps it, every
// page draws the same from the two numbers (Rule 1). The shapes: models/tunnels.py (tunnels.glb), which reads WAY from here, so the traps ride on the rail. No THREE, no DOM.
// Metres in the ledge's own frame: the middle of its top, x from the player to the map, y to the player's left, z up.
//   carouselStep(p, v, dt, n) -> { p, v }: n traps, turned by p (0 to n: trap p is on the stand; forward: the next comes from the left) at v slots a second, dt seconds later, let go. At rest p is whole and v 0.
//   carouselPose(i, p, n) -> { p, q, size, hidden }: trap i then. hidden: inside a hill (1 or 2 traps go round faster, so that they too are out of sight where they change sides)
//   CAROUSEL: SLOT: metres a hand drags for one trap; WAY: the rail; LEN: how long it is from the stand to the arch
(function (T) {
  const node = typeof module !== 'undefined', K = node ? require('./course.js') : T, Q = (node ? require('../../engine/client/index.js') : globalThis.MUMR).physics.quat;
  // stand: the middle of its top. bend, mouth: from the stand the way curves (a Bezier curve) to the left arch's middle plane, then straight on; the right side is its mirror. drop: where it leaves the stand's
  // height and where it has the tunnel's, along it. high, open: the opening's middle over the rail and its radius. arch: half an arch stone's depth. dark: how far behind the arch it is black. (Keep it JSON: tunnels.py reads it.)
  const WAY = { "stand": [-0.0136, 0, 0.022], "bend": [-0.0136, 0.0234], "mouth": [0.0118, 0.0484, 0.008], "drop": [0.017, 0.048], "high": 0.012, "open": 0.0184, "arch": 0.0055, "dark": 0.0077 };
  const SLOT = 0.0493, HIDE = 1.44, EASE = 5.5, SMALL = 0.25;                   // HIDE: slots from the stand (a little less than the 1.5 where three traps change sides); EASE: how hard it is braked (1/s); SMALL: how much smaller a trap is in the arch
  const N = 64, ON = [[WAY.stand[0], WAY.stand[1], 0]];                      // the curve as points, with the length up to each
  for (let i = 1; i <= N; i++) { const t = i / N, u = 1 - t, q = [0, 1].map((j) => u * u * WAY.stand[j] + 2 * u * t * WAY.bend[j] + t * t * WAY.mouth[j]), l = ON[i - 1]; ON.push([...q, l[2] + Math.hypot(q[0] - l[0], q[1] - l[1])]); }
  const LEN = ON[N][2], YAW = Math.atan2(WAY.mouth[1] - WAY.bend[1], WAY.mouth[0] - WAY.bend[0]);

  function carouselStep(p, v, dt, n) {
    // a spring without a swing towards the trap where friction alone would leave it. p + v / EASE only ever comes nearer to that trap, so it stays the same one until the end
    const to = Math.round(p + v / EASE), x = p - to, u = v + EASE * x, e = Math.exp(-EASE * dt), y = (x + u * dt) * e, w = (v - EASE * u * dt) * e, rest = Math.abs(y) < 0.003 && Math.abs(w) < 0.05;
    return { p: ((((rest ? to : to + y) % n) + n) % n) % n, v: rest ? 0 : w };
  }
  /** the way's point d metres from the stand on the left side, and the way it goes there */
  function along(d) {
    const i = Math.min(N - 1, Math.max(0, ON.findIndex((q) => q[2] > d) - 1)), k = d >= LEN ? N - 1 : i, a = ON[k], b = ON[k + 1], f = (d - a[2]) / (b[2] - a[2]), s = Math.min(1, Math.max(0, (d - WAY.drop[0]) / (WAY.drop[1] - WAY.drop[0]))), h = WAY.stand[2] - WAY.mouth[2];
    const l = b[2] - a[2]; return { p: [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, WAY.stand[2] - h * s * s * (3 - 2 * s)], dir: [(b[0] - a[0]) / l, (b[1] - a[1]) / l], fall: Math.atan((h * 6 * s * (1 - s)) / (WAY.drop[1] - WAY.drop[0])) };
  }
  function carouselPose(i, p, n) {
    let o = i - p; o -= n * Math.round(o / n); o *= n < 3 ? 3 / n : 1; const s = Math.abs(o), m = o < 0 ? -1 : 1, hidden = s > HIDE; if (!s) return { p: [...WAY.stand], q: [0, 0, 0, 1], size: 1, hidden };
    const w = along(s * SLOT), t = Math.min(1, s), q = K.mul(Q.fromAxisAngle([w.dir[1] * m, -w.dir[0], 0], -w.fall), Q.fromAxisAngle([0, 0, 1], m * YAW * t * t * (3 - 2 * t)));
    return { p: [w.p[0], w.p[1] * m, w.p[2]], q, size: 1 - SMALL * s * s, hidden };
  }

  Object.assign(T, { CAROUSEL: { WAY, SLOT, LEN }, carouselStep, carouselPose });
})(typeof module !== 'undefined' ? module.exports : (globalThis.TUMBLE = globalThis.TUMBLE || {}));
