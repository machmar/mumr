// Works out the 16 tips of the waiting branch (look/props3d.js waitingBranch, seed 11) WITHOUT three.js, so that the host (Node) can know where birds
// wait, and writes branch.js. The branch is built with a tiny stand-in for THREE (only Vector3 is real: that is all the tips depend on).
//   node apps/lookout/tools/make-branch-tips.js
// The page checks at start that the real THREE gives the same tips (app.js, life line "branch tips").
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { pathToFileURL } = require('node:url');

class V3 {
  constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
  clone() { return new V3(this.x, this.y, this.z); }
  set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
  copy(v) { return this.set(v.x, v.y, v.z); }
  add(v) { this.x += v.x; this.y += v.y; this.z += v.z; return this; }
  addScaledVector(v, s) { this.x += v.x * s; this.y += v.y * s; this.z += v.z * s; return this; }
  lerp(v, t) { this.x += (v.x - this.x) * t; this.y += (v.y - this.y) * t; this.z += (v.z - this.z) * t; return this; }
  length() { return Math.hypot(this.x, this.y, this.z); }
  normalize() { const l = this.length() || 1; this.x /= l; this.y /= l; this.z /= l; return this; }
}
const stub = (name) => class { constructor() { this.children = []; this.position = new V3(); this.rotation = new V3(); this.scale = new V3(1, 1, 1); this.quaternion = { setFromUnitVectors() { return this; } }; this.userData = {}; this.name = name; }
  add(...o) { this.children.push(...o); return this; } traverse(f) { f(this); this.children.forEach((c) => c.traverse && c.traverse(f)); } };
const THREE = new Proxy({ Vector3: V3, Vector2: class { constructor(x, y) { this.x = x; this.y = y; } }, Group: stub('Group'), Mesh: stub('Mesh') }, { get: (t, k) => (k in t ? t[k] : stub(String(k))) });

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lk-branch-'));
  fs.writeFileSync(path.join(dir, 'package.json'), '{"type":"module"}');
  for (const f of ['look.js', 'console-face.js', 'props3d.js']) fs.copyFileSync(path.join(__dirname, '..', 'look', f), path.join(dir, f));
  const P3 = await import(pathToFileURL(path.join(dir, 'props3d.js')).href);
  const tips = P3.waitingBranch(THREE, new Proxy({}, { get: () => ({}) })).userData.perches.map((v) => [+v.x.toFixed(4), +v.y.toFixed(4), +v.z.toFixed(4)]);
  fs.rmSync(dir, { recursive: true, force: true });
  const src = `// The 16 tips of the waiting branch in its own frame (x, y up, z), metres: look/props3d.js waitingBranch(seed 11).
// Made by tools/make-branch-tips.js (do not edit by hand). The page checks them against the real THREE at start.
(function (K) {
  K.BRANCH = { seed: 11, size: [0.3, 1.7, 0.3], tips: ${JSON.stringify(tips)} };
})(typeof module !== 'undefined' ? module.exports : (globalThis.LK = globalThis.LK || {}));
`;
  fs.writeFileSync(path.join(__dirname, '..', 'branch.js'), src);
  console.log(`branch.js: ${tips.length} tips, highest ${Math.max(...tips.map((t) => t[1])).toFixed(2)} m`);
})();
