// The H.264 decoder config rebuilt from a keyframe (webcam/avcc.js): the SPS/PPS of a recording whose encoder gave a broken avcC.
const test = require('node:test'), assert = require('node:assert');
const hex = (s) => Uint8Array.from(s.split(' ').map((x) => parseInt(x, 16)));
const SPS = hex('67 64 00 1f ac 2c ac 05 00 5b a1 00 00 03 00 01 00 00 03 00 3c 0d a0 88 45 38'), PPS = hex('68 ce 3c 30');
const lp = (nal) => [0, 0, nal.length >> 8, nal.length & 255, ...nal];

test('avcC from a keyframe: SPS and PPS once each, lengths 26 and 4, reserved bits set', async () => {
  const { avccFromKeyframe } = await import('../client/webcam/avcc.js');
  const key = Uint8Array.from([...lp(hex('09 10')), ...lp(SPS), ...lp(PPS), ...lp(hex('65 88 84 00 33'))]);
  assert.deepStrictEqual([...avccFromKeyframe(key)], [...hex('01 64 00 1f ff e1 00 1a'), ...SPS, ...hex('01 00 04'), ...PPS, ...hex('fd f8 f8 00')]);
  assert.strictEqual(avccFromKeyframe(Uint8Array.from(lp(hex('65 88 84')))), null);       // (no SPS/PPS in band: the encoder's own is kept)
  assert.strictEqual(avccFromKeyframe(hex('00 00 00 01 67 64')), null);                    // (Annex B, not lengths)
});
