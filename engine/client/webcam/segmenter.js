// The people in the webcam's picture, for the people cutout's ML mode (peoplecut.js): MediaPipe's Pose Landmarker (issue #6, 2026-12-14; it replaced the
// selfie segmenter, which gives one mask for everybody and is made for faces under 2 m: people 3 or 4 m away were lost in its 256 px input). For each
// person it finds (up to MAX_PEOPLE) it gives 33 landmarks and a mask; peoplematch.js pairs them with the tracked players, so that each player's stand-in is
// trimmed by THAT person's outline only. The masks go into two small textures: `texture` the confidence that a person is there (smoothed over frames: a
// moving average, as Google Meet's and gregblur's pipelines do, so the edge does not flicker or tear; blended between pixels), `owners` which person (1 + their
// index in `poses`, 0 nobody). Loaded only when the ML mode is first chosen, from jsDelivr (the library, pinned) and Google's model store (the model, pinned): the page needs
// the internet for it. When it cannot be had, `failed` says why and the page draws the crude cutout instead.
//
//   const seg = createSegmenter({ THREE, video })
//   seg.run(nowMs)     once a frame, just before drawing: detects in the frame if it is a new one; slow (more than SLOW_MS): every other frame, the last kept
//   seg.ready / seg.failed / seg.texture, seg.owners (THREE.DataTexture, R8, MASK_W wide, row 0 the picture's top) / seg.poses ([{ head, hands, box }]: peoplematch.poseOf,
//   index i is G = i + 1 in the texture) / seg.ms (the last detection) / seg.threshold
import * as THREE_NS from 'three';

const VERSION = '0.10.14';                                                  // @mediapipe/tasks-vision, a release, pinned
const LIB = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}`;
const MODEL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task';
export const MAX_PEOPLE = 4;
const SLOW_MS = 16;                                                         // a detection longer than this: every other frame
const MASK_W = 480;                                                         // the mask texture's width (its height keeps the picture's shape)
const KEEP = 0.4;                                                           // how much of the last frame's confidence stays (the moving average)
const OWN = 0.2;                                                            // a pixel belongs to the most confident person above this

export function createSegmenter({ THREE = THREE_NS, video }) {
  const S = { ready: false, failed: null, texture: null, owners: null, ms: 0, threshold: 0.5, runs: 0, poses: [] };
  let det = null, lastT = -1, busy = false, odd = false, data = null, own = null, conf = null, W = 0, H = 0, lastTs = 0;

  (async () => {
    try {
      const vision = await import(`${LIB}/vision_bundle.mjs`);
      const files = await vision.FilesetResolver.forVisionTasks(`${LIB}/wasm`);
      const make = (delegate) => vision.PoseLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: MODEL, delegate }, runningMode: 'VIDEO', numPoses: MAX_PEOPLE,
        outputSegmentationMasks: true, minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5 });
      try { det = await make('GPU'); } catch (e) { det = await make('CPU'); }
      S.ready = true;
    } catch (e) { S.failed = (e && e.message ? e.message : String(e)).slice(0, 120); }
  })();

  function sized(vw, vh) {
    const w = Math.min(MASK_W, vw), h = Math.max(1, Math.round(w * vh / vw));
    if (w === W && h === H && S.texture) return;
    W = w; H = h; data = new Uint8Array(w * h); own = new Uint8Array(w * h); conf = new Float32Array(w * h);
    if (S.texture) { S.texture.dispose(); S.owners.dispose(); }
    // (the confidence blended between its pixels, so that the cut runs smoothly between them; whose it is never blended: an index)
    S.texture = new THREE.DataTexture(data, w, h, THREE.RedFormat, THREE.UnsignedByteType); S.texture.minFilter = THREE.LinearFilter; S.texture.magFilter = THREE.LinearFilter;
    S.owners = new THREE.DataTexture(own, w, h, THREE.RedFormat, THREE.UnsignedByteType); S.owners.minFilter = THREE.NearestFilter; S.owners.magFilter = THREE.NearestFilter;
    S.texture.needsUpdate = true; S.owners.needsUpdate = true;
  }
  // every person's mask into the texture: the most confident person owns a pixel; the confidence is smoothed over frames
  function copyIn(masks) {
    const fs = masks.map((m) => ({ f: m.getAsFloat32Array(), w: m.width, h: m.height }));
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let best = 0, who = 0;
      for (let k = 0; k < fs.length; k++) { const q = fs[k], v = q.f[Math.min(q.h - 1, Math.floor(y * q.h / H)) * q.w + Math.min(q.w - 1, Math.floor(x * q.w / W))]; if (v > best) { best = v; who = k + 1; } }
      const i = y * W + x, c = conf[i] = conf[i] * KEEP + best * (1 - KEEP);
      data[i] = c * 255;
      if (best > OWN) own[i] = who; else if (c < OWN) own[i] = 0;                         // (fading out: it stays whose it was)
    }
  }

  function run(now) {
    if (!S.ready || S.failed || busy || !video || video.readyState < 2 || !video.videoWidth) return;
    if (video.currentTime === lastT) return;                               // (the same frame as last time)
    if (S.ms > SLOW_MS && (odd = !odd)) return;                             // (slow: every other frame, the last kept)
    lastT = video.currentTime; busy = true;
    sized(video.videoWidth, video.videoHeight);
    const ts = Math.max(lastTs + 1, Math.round(now)); lastTs = ts;          // (the timestamps must grow)
    const t0 = performance.now();
    try {
      det.detectForVideo(video, ts, (res) => {
        S.poses = (res.landmarks || []).map((lm) => window.MUMR.peoplematch.poseOf(lm));
        copyIn(res.segmentationMasks || []);
        S.texture.needsUpdate = true; S.owners.needsUpdate = true; S.runs++;
      });
    } catch (e) { S.failed = (e && e.message ? e.message : String(e)).slice(0, 120); }
    S.ms = performance.now() - t0; busy = false;
  }

  return Object.assign(S, { run, close() { if (det) det.close(); if (S.texture) S.texture.dispose(); } });
}
