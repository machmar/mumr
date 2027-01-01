// The webcam page's recorder from Record to the end (webcam/recorder.js), with a pretended encoder, muxer and browser: what it does and says when something
// goes wrong, and the list of kept recordings (webcam/recfile.js).
const test = require('node:test'), assert = require('node:assert');
const { registerHooks } = require('node:module');

const log = [];                                                 // what was done to the file, in order
const env = globalThis.recEnv = { log, flush: null, finalize: null, persist: async () => true };
const js = (s) => ({ url: `data:text/javascript,${encodeURIComponent(s)}`, shortCircuit: true });
const THREE = 'export class Vector2 { constructor() { this.x = 800; this.y = 600; } }';
const MUXER = `const E = globalThis.recEnv;
  export class Output { addVideoTrack() {} async start() {} async finalize() { if (E.finalize) throw new Error(E.finalize); E.log.push('finalize'); } async cancel() {} }
  export class Mp4OutputFormat {} export class AppendOnlyStreamTarget {} export class EncodedVideoPacketSource { async add() {} }
  export const EncodedPacket = { fromEncodedChunk: (c) => c }; export const canEncodeAudio = async () => true;`;
const FILE = `const E = globalThis.recEnv;
  export const open = async () => ({ size: 5e6, room: async () => true, write: async () => {}, length: async () => { E.log.push('length'); }, close: async () => { E.log.push('close'); } });
  export const save = async () => { E.log.push('save'); }; export const remove = async () => {};`;
registerHooks({ resolve: (s, c, next) => (s === 'three' ? js(THREE) : s.startsWith('https:') ? js(MUXER) : s === './recfile.js' ? js(FILE) : next(s, c)) });

const put = (name, value) => Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
put('window', { addEventListener() {}, dispatchEvent() {} });
put('navigator', { storage: { persist: () => env.persist() } });
put('VideoFrame', class { close() {} });
put('VideoEncoder', class {
  static async isConfigSupported() { return { supported: true }; }
  constructor(o) { this.o = o; this.state = 'unconfigured'; this.encodeQueueSize = 0; }
  configure() { this.state = 'configured'; }
  encode() { this.o.output({ byteLength: 10, type: 'delta' }); }
  async flush() { if (env.flush) throw new Error(env.flush); }
  close() { this.state = 'closed'; }
});

async function record(set = {}) {
  Object.assign(env, { flush: null, finalize: null, persist: async () => true }, set); log.length = 0;
  const { createRecorder } = await import('../client/webcam/recorder.js');
  const scene = {}, renderer = { domElement: {}, render() {}, setSize() {}, setPixelRatio() {}, getPixelRatio: () => 1, getSize() {}, getRenderTarget: () => null };
  const rec = createRecorder({ renderer, scene, getSize: () => [1920, 1080] });
  await rec.start(30);
  assert.ok(rec.on, rec.text);
  await new Promise((ok) => setTimeout(ok, 60)); renderer.render(scene);
  const during = rec.text;
  await rec.stop();
  assert.ok(!rec.on && !rec.busy);
  return { during, text: rec.text };
}

test('a recording that goes well: ended, closed, saved, and nothing said about a missing end or about keeping it', async () => {
  const { during, text } = await record();
  assert.deepStrictEqual([...log], ['finalize', 'length', 'close', 'save']);
  assert.doesNotMatch(during + text, /missing|Stopped|did not promise/);
});

test('the encoder fails in its last flush: the file is ended all the same, and the panel says that the end may be missing', async () => {
  const { text } = await record({ flush: 'the chip went away' });
  assert.deepStrictEqual([...log], ['finalize', 'length', 'close', 'save']);
  assert.match(text, /^Stopped: the chip went away\. The end may be missing\. Saving /);
});

test('the muxer cannot end the file: it is closed and saved all the same, and the panel says that the end may be missing', async () => {
  const { text } = await record({ finalize: 'no more pieces' });
  assert.deepStrictEqual([...log], ['length', 'close', 'save']);
  assert.match(text, /no more pieces\. The end may be missing\./);
});

test('the browser does not promise to keep the recordings: said while it records and at the end', async () => {
  for (const persist of [async () => false, async () => { throw new Error('no'); }]) {
    const { during, text } = await record({ persist });
    assert.match(during, /did not promise to keep/); assert.match(text, /did not promise to keep/);
  }
});

// the browser's private storage: folders of files, of which some are held by a page that records
const storage = (files, held = []) => {
  const all = new Map(Object.entries(files));
  const dir = { async* values() { for (const [name, size] of [...all]) yield { kind: 'file', name, getFile: async () => ({ size }) }; },
    async removeEntry(name) { if (held.includes(name)) throw new Error('in use'); all.delete(name); } };
  put('navigator', { storage: { getDirectory: async () => ({ getDirectoryHandle: async () => dir }) } });
  return all;
};

test('the list: the empty file that a page that died left from its look at the disk is no recording, and is deleted; one in use stays', async () => {
  const all = storage({ 'b.mp4': 7, 'a.mp4': 5, 'a.mp4.room': 1e9, 'b.mp4.room': 0 }, ['b.mp4.room']);
  const { list } = await import('../client/webcam/recfile.js?real');
  assert.deepStrictEqual(await list(), [{ name: 'a.mp4', size: 5 }, { name: 'b.mp4', size: 7 }]);
  assert.deepStrictEqual([...all.keys()], ['b.mp4', 'a.mp4', 'b.mp4.room']);
});
