// ?hands=off: hand tracking is asked for in no attempt at a session, so a headset that also guesses hands gives its controllers.
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

test('with hands off no attempt at a session asks for hand tracking; without it the first and the last do', async () => {
  const { enterXR } = await import(pathToFileURL(path.join(__dirname, '../client/xr/session.js')).href);
  const asked = [], was = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { xr: { requestSession: async (m, init) => { asked.push(init.optionalFeatures); throw new Error('no'); } } } });
  try {
    await assert.rejects(enterXR({ renderer: {}, hands: false }));
    assert.equal(asked.length, 3); assert.ok(asked.every((f) => !f.includes('hand-tracking')));
    asked.length = 0; await assert.rejects(enterXR({ renderer: {} }));
    assert.ok(asked[0].includes('hand-tracking') && asked[2].includes('hand-tracking'));
  } finally { if (was) Object.defineProperty(globalThis, 'navigator', was); else delete globalThis.navigator; }
});

test('a session that cannot be drawn into is ended, or the browser refuses every later Enter (only one may be open)', async () => {
  const { enterXR } = await import(pathToFileURL(path.join(__dirname, '../client/xr/session.js')).href);
  let ended = 0;
  const was = Object.getOwnPropertyDescriptor(globalThis, 'navigator'), session = { renderState: {}, end: async () => { ended++; } };
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { xr: { requestSession: async () => session } } });
  try {
    await assert.rejects(enterXR({ renderer: { xr: { setReferenceSpaceType() {}, setSession: async () => { throw new Error('no layer'); } } } }), /no layer/);
    assert.equal(ended, 1);
  } finally { if (was) Object.defineProperty(globalThis, 'navigator', was); else delete globalThis.navigator; }
});
