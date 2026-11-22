// The H.264 decoder config (avcC) built from the SPS and PPS in a keyframe. Some browsers' encoders (not Chrome's) hand back a broken avcC
// (each NAL header byte twice, the reserved bits missing), so players reject the file; the keyframe's own SPS/PPS are right.
//   avccFromKeyframe(bytes)   bytes: a keyframe in 'avc' format (4-byte lengths); the avcC, or null when it has no SPS and PPS
export function avccFromKeyframe(b) {
  let sps = null, pps = null;
  for (let i = 0; i + 4 <= b.length;) {
    const n = ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
    if (i + 4 + n > b.length) return null;                     // (not 4-byte lengths after all)
    const nal = b.subarray(i + 4, i + 4 + n), type = nal[0] & 31;
    if (type === 7 && !sps) sps = nal; else if (type === 8 && !pps) pps = nal;
    i += 4 + n;
  }
  if (!sps || !pps || sps.length < 4) return null;
  const high = sps[1] === 100 ? [0xfd, 0xf8, 0xf8, 0] : [];  // (High profile is always 4:2:0, 8 bits: the avcC's extension says so, as Chrome's does)
  return new Uint8Array([1, sps[1], sps[2], sps[3], 0xff, 0xe1, sps.length >> 8, sps.length & 255, ...sps, 1, pps.length >> 8, pps.length & 255, ...pps, ...high]);
}
