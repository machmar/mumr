// The birds (DESIGN.md 8, 17): one InstancedMesh per (species, part) built from look/birds3d.js birdParts, one material for all (the Quest needs instancing; the simulator's own
// per-bird meshes would be a draw call per part). Each bird writes its parts' matrices every frame (root x body x part); the birds are the simulator's own: the RemoteWorld's
// renderState().birds, in the house frame, so `parent` is the feeder's group and nothing is mapped. How a bird moves (flap bursts, landing, head snaps, pecks) is worked out
// here from the simulator's state (fly, wait, feed) and the page's clock: the position, the heading and the state are the simulator's (Rule 1), the flourishes are cosmetic and
// a function of (bird id, time).
// THREE is handed in. Nothing is made after createBirds(): no allocation per frame (scratch objects, a pool of per-bird records).
import { birdParts, birdMaterial } from '../look/birds3d.js';
import { ease } from '../look/look.js';

const ST = { away: 0, fly: 1, land: 2, perch: 3, peck: 4, hop: 5, wait: 6, flee: 7, hand: 8 };
const STATE_OF = { fly: ST.fly, wait: ST.wait, feed: ST.peck };                             // the simulator's three states; a bird that has just landed is drawn landing (below)
const FLAP_HZ = { blackbird: 8, dove: 6, sparrow: 13, robin: 13, nuthatch: 13 };          // the others: 14 (DESIGN.md 8.2: never above 18)
const DIMORPHIC = new Set(['sparrow', 'chaffinch']);                                        // the species whose male and female are different geometry (vertex colours)
const LOD_M = 3;                                                                            // beyond this: no legs, eyes or beak, wings folded
const PART_NAMES = ['body', 'head', 'tail', 'beak', 'eye', 'leg', 'wing'];
const PER = { body: 1, head: 1, tail: 1, beak: 1, eye: 2, leg: 2, wing: 2 };               // instances of each part per bird

// a deterministic number in [0, 1) from two numbers: the same on every page
const hash = (a, b) => { const f = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return f - Math.floor(f); };
const smooth = (x) => { const t = x < 0 ? 0 : x > 1 ? 1 : x; return t * t * (3 - 2 * t); };
// the head turns in snaps: 80 ms to a new angle, then holds for `period` (0.4 to 1.5 s, the bird's own)
function snap(id, t, scale, range) {
  const P = (0.4 + 1.1 * hash(id, 99)) * scale, x = t / P + hash(id, 7), e = Math.floor(x), u = (x - e) * P;
  const a = (hash(id, e) * 2 - 1) * range, b = (hash(id, e - 1) * 2 - 1) * range;
  return b + (a - b) * smooth(u / 0.08);
}
// a burst of 3-5 wing beats, then 0.15 s with the wings closed (a small bird's bounding flight): the wing angle for a bird at time t
function flap(id, t, hz, glide) {
  const nb = 3 + Math.floor(hash(id, 3) * 3), burst = nb / hz, cyc = glide ? burst + 0.15 : burst, tau = (t + id * 0.37) % cyc;
  return tau < burst ? 0.25 + 1.15 * Math.sin(Math.PI * 2 * hz * tau) : 0.05;
}

export function createBirds({ THREE, L, parent, capacity = 24, material = birdMaterial(THREE) }) {
  const group = new THREE.Group(); group.name = 'birds'; parent.add(group);
  const eu = new THREE.Euler(), qa = new THREE.Quaternion(), va = new THREE.Vector3(), sa = new THREE.Vector3(1, 1, 1);
  const R = new THREE.Matrix4(), B = new THREE.Matrix4(), T1 = new THREE.Matrix4(), T2 = new THREE.Matrix4(), BL = new THREE.Matrix4(), HM = new THREE.Matrix4(), WP = new THREE.Matrix4();
  const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
  const compose = (m, px, py, pz, rx, ry, rz, sx = 1, sy = sx, sz = sx) => { eu.set(rx, ry, rz, 'XYZ'); qa.setFromEuler(eu); return m.compose(va.set(px, py, pz), qa, sa.set(sx, sy, sz)); };

  // ---- the sets: made once, at start, for every species (and both sexes where they differ)
  const sets = [];
  L.SPECIES.forEach((sp, idx) => {
    for (const male of DIMORPHIC.has(sp.id) ? [true, false] : [true]) {
      const P = birdParts(THREE, sp, male), fat = P.pr.fat, mesh = {};
      for (const k of PART_NAMES) {
        const m = new THREE.InstancedMesh(P[k], material, capacity * PER[k]); m.count = 0; m.visible = false; m.frustumCulled = false;
        m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.name = `${sp.id}${male ? '' : '-f'}:${k}`; group.add(m); mesh[k] = m;
      }
      const wl = [-1, 1].map((sx) => compose(new THREE.Matrix4(), 0, 0, 0, -0.26, 0, -sx * 0.1));                                  // the wing in its pivot
      sets.push({ sp, idx, male, s: sp.len / 14, P, mesh, n: 0, hz: FLAP_HZ[sp.id] || 14,
        headAt: [0, 0.034 + P.bh * 0.82, 0.024], tailAt: [0, 0.031, -0.028], pivAt: [-0.0155 * fat, 0.046, 0.012],
        eyeL: [-1, 1].map((sx) => compose(new THREE.Matrix4(), sx * P.hr * 0.72, P.hr * 0.18, P.hr * 0.55, 0, 0, 0)),
        legL: [-1, 1].map((sx) => compose(new THREE.Matrix4(), sx * 0.006, 0, 0.006, 0, 0, 0)), wingL: wl });
    }
  });
  const bySp = new Map(); for (const s of sets) { const k = s.sp.id; if (!bySp.has(k)) bySp.set(k, []); bySp.get(k).push(s); }
  const setOf = (spId, male) => { const l = bySp.get(spId); return l ? (l.length === 1 || l[0].male === male ? l[0] : l[1]) : null; };

  // ---- per-bird records (when its state began): a pool, grown only when a bird is seen for the first time
  const recs = new Map(), pool = [], active = []; let frameNo = 0;
  const PARTS = Object.keys(PER);
  const A = { dy: 0, pitch: 0, hy: 0, hp: 0, wing: 0, tailLift: 0, tailFan: 1, legs: true };      // the pose worked out for one bird (reused)

  function pose(b, set, t, rec, far) {
    const id = b.id, st = b.state, since = t - rec.since;
    A.dy = 0; A.pitch = 0; A.hy = 0; A.hp = 0; A.wing = 0.05; A.tailLift = 0; A.tailFan = 1; A.legs = true;
    if (st === ST.fly || st === ST.flee) {
      A.legs = false; A.pitch = -0.17; A.dy = -0.03 * set.s; A.tailLift = 0.1;
      if (!far) A.wing = flap(id, t, set.hz * (st === ST.flee ? 1.3 : 1), st === ST.fly);
    } else if (st === ST.land) {
      // the last 0.3 s of the flight and 0.3 s of settling: wings spread and up, tail fanned, body pitched back 20 degrees, then an outBack settle
      const u = Math.min(1, since / 0.6), fold = smooth((u - 0.5) / 0.5);
      A.pitch = -0.35 * (1 - fold); A.tailFan = 1 + 0.8 * (1 - fold); A.tailLift = 0.3 * (1 - fold);
      A.wing = far ? 0.05 : (1.2 + 0.15 * Math.sin(t * 60)) * (1 - fold) + 0.05;
      A.dy = since > 0.3 ? 0.02 * (1 - ease.outBack(Math.min(1, (since - 0.3) / 0.3))) : 0;
      A.hy = snap(id, t, 1, 0.5);
    } else if (st === ST.peck || st === ST.hand) {
      // bursts of 2-4 pecks at 4 Hz (body pitched 35 degrees, head down), then a look round
      const cyc = 1.6 + hash(id, 5) * 0.8, k = Math.floor((t + id) / cyc), tau = (t + id) - k * cyc, n = 2 + Math.floor(hash(id, k) * 3), dur = n / 4;
      const p = tau < dur ? 0.5 - 0.5 * Math.cos(Math.PI * 2 * 4 * tau) : 0;
      A.pitch = 0.61 * p; A.hp = 0.5 * p; A.hy = tau < dur ? 0 : snap(id, t, 1, 0.9);
    } else {                                                          // perched, or waiting on the branch: head snaps, a tail flick every 2-4 s
      const waiting = st === ST.wait;
      A.hy = snap(id, t, waiting ? 1.7 : 1, waiting ? 1.1 : 0.8);
      const per = 2 + 2 * hash(id, 11), ph = (t + id * 0.7) % per;
      A.tailLift = ph < 0.25 ? Math.sin(Math.PI * ph / 0.25) * 0.35 : 0;
    }
  }

  function write(set, b, t, rec, far) {
    pose(b, set, t, rec, far);
    const n = set.n, m = set.mesh;
    compose(R, b.pos[0], b.pos[1], b.pos[2], 0, b.yaw, 0);                          // (the house frame: the core's yaw 0 faces +Z, three's rotation.y turns +Z the same way)
    compose(BL, 0, A.dy, 0, A.pitch, 0, 0, set.s);
    B.multiplyMatrices(R, BL);
    m.body.setMatrixAt(n, B);
    compose(T1, set.headAt[0], set.headAt[1], set.headAt[2], A.hp, A.hy, 0); HM.multiplyMatrices(B, T1);
    m.head.setMatrixAt(n, HM);
    compose(T1, set.tailAt[0], set.tailAt[1], set.tailAt[2], -0.22 - A.tailLift, 0, 0, A.tailFan, 1, 1); T2.multiplyMatrices(B, T1);
    m.tail.setMatrixAt(n, T2);
    for (let i = 0; i < 2; i++) {
      const sgn = i ? -1 : 1;                                          // wings[0] (the left, x < 0) turns by +a, the right by -a
      compose(T1, i ? -set.pivAt[0] : set.pivAt[0], set.pivAt[1], set.pivAt[2], 0, 0, sgn * A.wing); WP.multiplyMatrices(B, T1); T2.multiplyMatrices(WP, set.wingL[i]);
      m.wing.setMatrixAt(n * 2 + i, T2);
    }
    if (far) { m.beak.setMatrixAt(n, ZERO); m.eye.setMatrixAt(n * 2, ZERO); m.eye.setMatrixAt(n * 2 + 1, ZERO); }          // (a far bird: no beak or eyes, a matrix with no size)
    else {
      m.beak.setMatrixAt(n, HM);
      for (let i = 0; i < 2; i++) { T2.multiplyMatrices(HM, set.eyeL[i]); m.eye.setMatrixAt(n * 2 + i, T2); }
      if (A.legs) { for (let i = 0; i < 2; i++) { T2.multiplyMatrices(B, set.legL[i]); m.leg.setMatrixAt(set.nl + i, T2); } set.nl += 2; }       // (legs are packed: a bird in flight has none)
    }
    set.n++;
  }

  // birds: the RemoteWorld's renderState().birds ({ id, sp (id), male, pos [x, y, z], yaw, state: fly | wait | feed }); t: seconds on a steady clock (the server's);
  // cam: the camera's place in this group's frame, THREE [x, y, z] (for the LOD)
  const bd = { id: 0, state: 0, pos: null, yaw: 0 };
  function update(birds, t, cam) {
    frameNo++;
    for (const s of sets) { s.n = 0; s.nl = 0; }
    for (let i = 0; i < birds.length; i++) {
      const b = birds[i];
      if (b.state === 'away') continue;
      const set = setOf(b.sp, b.male);
      if (!set || set.n >= capacity) continue;
      let rec = recs.get(b.id);
      if (!rec) { rec = pool.pop() || { id: 0, state: -1, since: 0, seen: 0, land: 0 }; rec.id = b.id; rec.state = -1; rec.land = 0; recs.set(b.id, rec); active.push(rec); }
      let st = STATE_OF[b.state] ?? ST.perch;
      if (rec.state === ST.fly && st === ST.peck) rec.land = t + 0.6;                    // it has just landed: wings spread, tail fanned, then it settles
      if (st === ST.peck && t < rec.land) st = ST.land;
      if (rec.state !== st) { rec.state = st; rec.since = t; }
      rec.seen = frameNo;
      bd.id = b.id; bd.state = st; bd.pos = b.pos; bd.yaw = b.yaw;
      const far = cam ? Math.hypot(b.pos[0] - cam[0], b.pos[1] - cam[1], b.pos[2] - cam[2]) > LOD_M : false;
      write(set, bd, t, rec, far);
    }
    for (let i = active.length - 1; i >= 0; i--) if (active[i].seen !== frameNo) { recs.delete(active[i].id); pool.push(active[i]); active[i] = active[active.length - 1]; active.pop(); }
    for (const s of sets) {
      const m = s.mesh, n = s.n;
      m.body.count = m.head.count = m.tail.count = m.beak.count = n; m.wing.count = m.eye.count = n * 2; m.leg.count = s.nl;
      for (let i = 0; i < PARTS.length; i++) { const k = m[PARTS[i]]; k.visible = n > 0 && k.count > 0; if (k.visible) k.instanceMatrix.needsUpdate = true; }
    }
  }
  const info = () => { let birds = 0, draws = 0; for (const s of sets) { birds += s.n; for (const k of PART_NAMES) if (s.mesh[k].visible) draws++; } return { birds, draws, sets: sets.length }; };
  return { group, update, info, material, sets };
}
export { ST };
