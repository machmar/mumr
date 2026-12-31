// A panel sends its picture to the graphics chip only when something on it changed: three boards sent ten times a second cost the headset a frame each time (Tumblekeep, headset run 4)
const test = require('node:test');
const assert = require('node:assert');

test('a panel is drawn again only when its layout or its look changed', async () => {
  const { makePanels } = await import('../client/xr/panel3d.js');
  // (THREE comes from the web and is not here: anything of it does nothing, but for the texture that counts how often it is sent)
  const nothing = new Proxy(function () {}, { get: (o, k) => (k === Symbol.toPrimitive ? () => 1 : k === Symbol.iterator ? undefined : nothing), set: () => true, apply: () => nothing, construct: () => nothing });
  const THREE = new Proxy({ CanvasTexture: class { constructor() { this.version = 0; } set needsUpdate(v) { this.version++; } dispose() {} } }, { get: (o, k) => o[k] || nothing });
  const ctx = new Proxy({}, { get: (o, k) => (k in o ? o[k] : k === 'measureText' ? (s) => ({ width: String(s).length * 10 }) : () => {}), set: (o, k, v) => { o[k] = v; return true; } }), had = globalThis.document;
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };
  try {
    const { Panel } = makePanels(THREE, null), lay = (v, h = 200) => ({ w: 300, h, title: 'T', buttons: [{ id: 'a', label: 'A', value: v, x: 10, y: 60, w: 100, h: 60 }] });
    const p = new Panel(0.3, lay('1')), sent = (f) => { const t = p.tex, v = p.tex.version; f(); return p.tex !== t || p.tex.version > v; };
    assert.ok(sent(() => p.draw(lay('1'))), 'the first time');
    assert.ok(!sent(() => { p.draw(lay('1')); p.draw(lay('1')); }), 'the same again');
    assert.ok(sent(() => p.draw(lay('2'))), 'another value');
    assert.ok(sent(() => p.draw(lay('2'), { note: 'hello' })), 'a note'); assert.ok(sent(() => p.draw(lay('2'))), 'and gone');
    assert.ok(sent(() => p.touch([{ button: 'a', top: 0, push: 0, held: true }])), 'a pressed button turns black'); assert.ok(sent(() => p.touch([])), 'and back');
    p.draw(lay('2', 260)); assert.ok(p.tex.version > 0, 'another size: a new picture, drawn');
  } finally { globalThis.document = had; }
});
