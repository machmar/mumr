// The webcam page's recorder, the parts that need no browser: how many bits, which encoder first, when the picture is made smaller (webcam/recplan.js), and the
// file that is written while it records (webcam/recwriter.js, over a pretended disk).
const test = require('node:test'), assert = require('node:assert');
const plan = () => import('../client/webcam/recplan.js'), writer = () => import('../client/webcam/recwriter.js');

test('bits: three times what the first long recording had (3.3 Mbit/s at 1280 x 720, 30 fps), by the size of the picture', async () => {
  const { bitrate } = await plan();
  assert.ok(Math.abs(bitrate(1280, 720, 30) / 3 - 3.32e6) < 0.02e6);
  assert.ok(Math.abs(bitrate(1920, 1080, 30) - 22.4e6) < 0.1e6);
});

test('encoders: HEVC before H.264, and for each the graphics chip before whatever the browser would take', async () => {
  const { encoders } = await plan(), list = encoders(1920, 1080, 30);
  assert.deepStrictEqual([...new Set(list.map((e) => `${e.name} ${e.config.hardwareAcceleration}`))], ['HEVC prefer-hardware', 'HEVC no-preference', 'H.264 prefer-hardware', 'H.264 no-preference']);
  assert.ok(list.every((e) => e.config.bitrate > 22e6 && e.config.width === 1920));
  assert.ok(list.every((e) => (e.kind === 'avc') === !!e.config.avc));
});

test('smaller: a big picture is drawn at 720 lines in its own shape, with even sides; one of 720 lines or less stays', async () => {
  const { smaller } = await plan();
  assert.deepStrictEqual(smaller(1920, 1080), [1280, 720]);
  assert.deepStrictEqual(smaller(1440, 1080), [960, 720]);
  assert.deepStrictEqual(smaller(1918, 1080), [1278, 720]);
  assert.strictEqual(smaller(1280, 720), null);
});

// draws at `draw` pictures a second from t (ms) for `sec`, of which the recorder takes at most fps; -> [the answer of the last tick, the time]
const run = (pace, t, sec, draw, fps = 30) => { let hit = false, slot = -1; const end = t + sec * 1000; for (; t < end; t += 1000 / draw) { const s = Math.floor(t * fps / 1000), taken = s > slot; if (taken) slot = s; hit = pace.tick(t, taken) || hit; } return [hit, t]; };

test('pace: behind for ten seconds is too slow; a hitch, a hidden tab or a page that keeps up is not', async () => {
  const { Pace } = await plan();
  assert.strictEqual(run(new Pace(30), 0, 60, 60)[0], false, 'keeps up');
  assert.strictEqual(run(new Pace(30), 0, 60, 26)[0], false, 'nearly keeps up');
  assert.strictEqual(run(new Pace(30), 0, 9, 15)[0], false, 'not yet');
  assert.strictEqual(run(new Pace(30), 0, 12, 15)[0], true, 'half the pictures for ten seconds');
  const p = new Pace(30); let [hit, t] = run(p, 0, 11, 60); assert.ok(!hit);
  [hit, t] = run(p, t, 4, 8); assert.ok(!hit, 'a level loads');
  [hit, t] = run(p, t, 11, 60); assert.ok(!hit, 'and it goes on');
  [hit] = run(p, t + 60000, 11, 60); assert.ok(!hit, 'the tab was hidden for a minute: nothing was drawn, which is not being slow');
});

// a disk with `free` bytes: a file on it grows with what is written and with truncate, as a sync access handle does
const disk = (free, { short = false } = {}) => {
  const f = { bytes: [], closed: false, read(b, { at }) { const part = f.bytes.slice(at, at + b.length); b.set(part); return part.length; }, flush() {}, close() { f.closed = true; },
    truncate(n) { if (n - f.bytes.length > free) throw Object.assign(new Error('disk'), { name: 'QuotaExceededError' }); free -= n - f.bytes.length; while (f.bytes.length < n) f.bytes.push(0); f.bytes.length = n; },
    write(b, { at }) {
      const grow = Math.max(0, at + b.length - f.bytes.length);
      if (grow > free) { if (!short) throw Object.assign(new Error('disk'), { name: 'QuotaExceededError' }); const n = b.length - (grow - free); for (let i = 0; i < n; i++) f.bytes[at + i] = b[i]; free = 0; return n; }
      free -= grow; b.forEach((v, i) => { f.bytes[at + i] = v; }); return b.length;
    } };
  return f;
};

test('the file: written one piece after the other; asking for room is done with another file, so a page that dies then leaves the recording whole', async () => {
  const { Writer } = await writer(), d = disk(100), probe = disk(95), w = new Writer(d, probe), sizes = [];
  const grow = d.truncate; d.truncate = (n) => { sizes.push(n); grow(n); };
  w.write(Uint8Array.of(1, 2, 3));
  assert.strictEqual(w.room(50), true); assert.strictEqual(w.room(98), false);
  assert.deepStrictEqual(sizes, [], 'the recording was made longer'); assert.strictEqual(probe.bytes.length, 0, 'the room is given back');
  w.write(Uint8Array.of(4, 5));
  assert.deepStrictEqual(d.bytes, [1, 2, 3, 4, 5]); assert.strictEqual(w.size, 5);
  w.close(); assert.ok(d.closed && probe.closed);
});

test('a full disk: the piece that does not fit is taken back, what was there before stays, and nothing more is written', async () => {
  const { Writer } = await writer();
  for (const short of [false, true]) {
    const d = disk(4, { short }), w = new Writer(d, disk(9));
    w.write(Uint8Array.of(1, 2, 3));
    assert.throws(() => w.write(Uint8Array.of(4, 5, 6)), /disk is full/);
    assert.deepStrictEqual(d.bytes, [1, 2, 3]);
    assert.throws(() => w.write(Uint8Array.of(7)), /disk is full/, 'a hole in the middle would spoil the file');
    assert.deepStrictEqual(d.bytes, [1, 2, 3]);
  }
});

test('the length: written into the headers of a file in fragments, which has none (Windows shows no length without it)', async () => {
  const { Writer } = await writer();
  const u32 = (...v) => v.flatMap((x) => [x >>> 24, (x >>> 16) & 255, (x >>> 8) & 255, x & 255]), text = (t) => [...t].map((c) => c.charCodeAt(0));
  const box = (type, ...parts) => { const b = parts.flat(); return [...u32(b.length + 8), ...text(type), ...b]; };
  const file = (mvhd, tkhd, mdhd) => [...box('ftyp', u32(7, 7)), ...box('moov', box('mvhd', mvhd), box('trak', box('tkhd', tkhd), box('mdia', box('mdhd', mdhd), box('minf', u32(9)))), box('mvex', u32(5))), ...box('moof', u32(1, 2, 3))];
  // version 0: version and flags, made, changed, timescale, duration (tkhd: track id and a reserved number instead of the timescale)
  const d = disk(1000), w = new Writer(d), v0 = (sec) => file(u32(0, 1, 1, 1000, sec * 1000, 77), u32(3, 1, 1, 1, 0, sec * 1000, 77), u32(0, 1, 1, 30, sec * 30, 77));
  w.write(Uint8Array.from(v0(0).slice(0, 50))); w.length(1);
  assert.deepStrictEqual(d.bytes, v0(0).slice(0, 50), 'the headers are not all there yet: nothing is touched');
  w.write(Uint8Array.from(v0(0).slice(50))); w.length(12.5);
  assert.deepStrictEqual(d.bytes, v0(12.5)); assert.strictEqual(w.size, d.bytes.length);
  // version 1: 64-bit times and duration
  const V = 1 << 24, d1 = disk(1000), w1 = new Writer(d1), v1 = (sec) => file(u32(V, 0, 1, 0, 1, 1000, 0, sec * 1000, 77), u32(V, 0, 1, 0, 1, 1, 0, 0, sec * 1000, 77), u32(V, 0, 1, 0, 1, 30, 0, sec * 30, 77));
  w1.write(Uint8Array.from(v1(0))); w1.length(4000);
  assert.deepStrictEqual(d1.bytes, v1(4000));
});
