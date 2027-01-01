// One hand has one controller model, however often the browser changes its mind about which controller it is while the models still load
// (three controllers on top of each other on the headset, 2026-12-31).
const test = require('node:test');
const assert = require('node:assert');
const { registerHooks } = require('node:module');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

// three.js's factory as it is: the model comes later, and 'disconnected' removes only the last one that came
const FACTORY = `export class XRControllerModelFactory { createControllerModel(c) {
  const m = new c.constructor(); let scene = null;
  c.addEventListener('connected', (e) => setTimeout(() => { scene = new c.constructor(); scene.name = e.data.profiles[0]; m.add(scene); }, 5));
  c.addEventListener('disconnected', () => { if (scene) m.remove(scene); scene = null; });
  return m; } }`;
registerHooks({ resolve: (s, ctx, next) => (s.startsWith('three/addons/') ? { url: `data:text/javascript,${encodeURIComponent(FACTORY)}`, shortCircuit: true } : next(s, ctx)) });

class Group {
  constructor() { this.children = []; this.parent = null; this.on = {}; this.position = { set() {} }; this.quaternion = { set() {} }; }
  add(o) { o.parent = this; this.children.push(o); }
  remove(o) { this.children = this.children.filter((q) => q !== o); }
  removeFromParent() { if (this.parent) this.parent.remove(this); }
  addEventListener(t, f) { (this.on[t] = this.on[t] || []).push(f); }
  dispatchEvent(e) { for (const f of this.on[e.type] || []) f(e); }
}
const names = (o) => (o.name ? [o.name] : []).concat(...o.children.map(names));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test('one controller model per hand, on the holder\'s own page and on the others\'', async () => {
  globalThis.window = { MUMR: require('../client/index.js') };
  const { createControllers } = await import(pathToFileURL(path.join(__dirname, '../client/xr/controllers3d.js')).href);
  const grips = [new Group(), new Group()], world = new Group();
  const ctl = createControllers({ THREE: { Group }, renderer: { xr: { getControllerGrip: (i) => grips[i] } }, scene: new Group(), world });
  const on = (p) => grips[0].dispatchEvent({ type: 'connected', data: { profiles: [p] } }), off = () => grips[0].dispatchEvent({ type: 'disconnected', data: {} });
  on('generic'); off(); on('oculus-touch'); off(); on('right-one');
  await wait(30); assert.deepStrictEqual(names(grips[0]), ['right-one']);
  off(); assert.deepStrictEqual(names(grips[0]), []);
  on('right-one'); off(); await wait(30); assert.deepStrictEqual(names(grips[0]), [], 'put away while it loads');

  // three.js shows the grip in every frame that the browser gives it a place: the page hides one that nobody can see (input.js)
  const src = { profiles: ['right-one'] };
  grips[0].dispatchEvent({ type: 'connected', data: src });
  for (const g of grips) g.visible = true;
  ctl.update([], new Set([src])); assert.deepStrictEqual(grips.map((g) => g.visible), [false, true]);
  grips[0].visible = true; ctl.update([], new Set()); assert.strictEqual(grips[0].visible, true);

  const source = { id: 'right', ctrl: true, q: [0, 0, 0, 1], points: [{ name: 'palm', x: 0, y: 0, z: 1 }] };
  for (const profile of [null, 'oculus-touch', 'right-one,oculus-touch']) ctl.update([{ key: '1:right', slot: 1, source, profile }]);
  await wait(30); assert.deepStrictEqual(names(world), ['right-one']);
  ctl.update([]); assert.deepStrictEqual(names(world), []);
});
