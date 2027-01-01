// A hand an app has covered (createApp's coverHand: moss over a hand in Tumblekeep): the hand cutout and the ghost fingers give way there, joint by joint, and come back
const test = require('node:test');
const assert = require('node:assert');
const { registerHooks } = require('node:module');

// (THREE comes from the web and is not here: the hand model's factory is a stand-in, and of THREE itself only what is looked at is real)
registerHooks({ resolve: (s, c, next) => (s.startsWith('three/addons/') ? { url: 'data:text/javascript,export class XRHandModelFactory { createHandModel(space) { return space.model; } }', shortCircuit: true } : next(s, c)) });
const nothing = new Proxy(function () {}, { get: (o, k) => (k === Symbol.toPrimitive ? () => 1 : k === Symbol.iterator ? undefined : nothing), set: () => true, apply: () => nothing, construct: () => nothing });
class Material { constructor(o) { Object.assign(this, o); this.color = nothing; } }
class Mesh { constructor(g, m) { this.geometry = g; this.material = m; } }
const THREE = new Proxy({ MeshBasicMaterial: Material, Mesh }, { get: (o, k) => o[k] || nothing });
const FINGERS = ['thumb', 'index-finger', 'middle-finger', 'ring-finger', 'pinky-finger'];
const JOINTS = ['wrist', ...FINGERS.flatMap((f) => ['metacarpal', ...(f === 'thumb' ? [] : ['phalanx-proximal', 'phalanx-intermediate']), ...(f === 'thumb' ? ['phalanx-proximal'] : []), 'phalanx-distal', 'tip'].map((b) => `${f}-${b}`))];

async function maskOf() {
  const { createHandMask } = await import('../client/xr/handmask.js');
  const bones = JOINTS.slice().reverse().map((name) => ({ name }));           // (the model may list its bones in any order)
  const spaces = [0, 1].map(() => {
    const mesh = { isSkinnedMesh: true, skeleton: { bones }, geometry: { attributes: {} } }, on = {};
    return { visible: true, on, mesh, model: { traverse: (f) => f(mesh) }, add() {}, addEventListener: (n, f) => { on[n] = f; } };
  });
  const mask = createHandMask({ THREE, renderer: { xr: { getHand: (i) => spaces[i] } }, scene: { add() {} } });
  // (which hand is which is only known once they are tracked: here the right one comes first)
  const srcs = ['right', 'left'].map((handedness) => ({ hand: {}, handedness }));
  spaces.forEach((s, i) => s.on.connected({ data: srcs[i] }));
  // what the graphics chip is told for the hand that space i draws: how far each joint of it is covered
  const told = (i) => { const sh = { uniforms: {}, vertexShader: '#include <begin_vertex>', fragmentShader: '#include <clipping_planes_fragment>' }; spaces[i].mesh.material.onBeforeCompile(sh); return JOINTS.map((n) => sh.uniforms.uCover.value[bones.findIndex((b) => b.name === n)]); };
  return { mask, told, spaces, srcs };
}

test('the cutout of a covered hand gives way joint by joint; the other hand keeps its own, and it comes back when nothing covers it any more', async () => {
  const { mask, told } = await maskOf(), half = JOINTS.map((_, i) => i / 24), none = JOINTS.map(() => 0);
  assert.strictEqual(JOINTS.length, 25);
  mask.update(); assert.deepStrictEqual(told(0), none); assert.deepStrictEqual(told(1), none);
  mask.update(new Map([['right', half]])); assert.deepStrictEqual(told(0), half); assert.deepStrictEqual(told(1), none);
  mask.update(new Map([['left', half]])); assert.deepStrictEqual(told(0), none); assert.deepStrictEqual(told(1), half);
  mask.update(new Map()); assert.deepStrictEqual(told(1), none);
});

test('a hand nobody can see (input.js) leaves no hole in the picture', async () => {
  const { mask, spaces, srcs } = await maskOf();
  mask.update(null, true, new Set([srcs[1]])); assert.deepStrictEqual(spaces.map((s) => s.model.visible), [true, false]);
  mask.update(null, true, new Set()); assert.deepStrictEqual(spaces.map((s) => s.model.visible), [true, true]);
});

test('the same while the room\'s dim draws the hands: each hand its own material, with its own cover', async () => {
  const { mask, told, spaces } = await maskOf(), all = JOINTS.map(() => 1), none = JOINTS.map(() => 0);
  const dimmed = [0, 1].map((i) => { const m = new Material({}); m.onBeforeCompile = (sh) => mask.patch(i)(sh); return m; });
  mask.cover(dimmed); mask.update(new Map([['left', all]]));
  assert.strictEqual(spaces[1].mesh.material, dimmed[1]); assert.deepStrictEqual(told(1), all); assert.deepStrictEqual(told(0), none);
  mask.cover(null); mask.update(new Map([['left', all]])); assert.notStrictEqual(spaces[1].mesh.material, dimmed[1]); assert.deepStrictEqual(told(1), all);
});

test('the ghost fingers of a covered hand fade with it, and are gone when it is covered all over', async () => {
  const { makeGhost } = await import('../client/xr/ghost.js');
  const Ghost = makeGhost(THREE), g = new Ghost(0.4), jp = new Float32Array(75), jr = new Float32Array(25), see = (cover) => { g.update(jp, jr, 0, cover); return g.mesh.visible ? +g.mesh.material.opacity.toFixed(3) : 0; };
  assert.strictEqual(see(), 0.4); assert.strictEqual(see(Array(25).fill(0.5)), 0.2); assert.strictEqual(see(Array(25).fill(1)), 0); assert.strictEqual(see(), 0.4);
});
