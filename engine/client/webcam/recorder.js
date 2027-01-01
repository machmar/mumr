// The webcam page's recorder: the view's canvas (the camera's picture and the world drawn over it; the panels are HTML over the canvas and are not in it) into
// an HEVC .mp4 (H.264 where this browser has no HEVC encoder), at the camera's own resolution whatever the size of the window, at the frame rate chosen.
// While it records, the renderer draws W x H pixels (the camera's picture) at a pixel ratio of 1, and the view's own resizes wait until it stops.
// A frame is taken right after the scene is drawn (renderer.render, the outermost wrapper: after the lens pass), at most `fps` a second, stamped with its
// time slot, so a slow page gives a file with gaps that still plays at the real speed. When the page or the encoder cannot keep up for ten seconds (recplan.js),
// the picture is drawn with 720 lines from there on: the encoder makes it as big as before, so it stays one file, and the camera and its calibration are not touched.
// Encoded with WebCodecs, put in an .mp4 by mediabunny (several audio tracks: mp4-muxer has one), written to the browser's private storage on the disk as it
// comes (recfile.js): nothing long is in memory. The .mp4 is in fragments of two seconds, so a page or a browser that dies leaves a file that plays up to there;
// it is in the list of recordings on the next start. At the end the browser copies the file to Downloads; the one in the private storage stays until it is deleted.
// It stops by itself, with the file whole, while the disk still has a little room.
// The sound is the mixer's (mixer.js): its tracks, AAC, timed from the start of the recording as the frames are.
//
//   const rec = createRecorder({ renderer, scene, getSize, audio })   getSize: () => [W, H] of the camera's picture, or null when no camera runs; audio: the mixer
//   await rec.start(fps)   rec.stop()   rec.on   rec.busy (also while it starts and saves: do not leave the page)   rec.text (what it is doing, for the panel)
import * as THREE from 'three';
import { avccFromKeyframe } from './avcc.js';
import { encoders, smaller, bytes, Pace } from './recplan.js';
import { open, save, remove } from './recfile.js';

const MUXER = 'https://cdn.jsdelivr.net/npm/mediabunny@1.65.2/+esm';
const GB = 1e9, KEEP = GB, CHECK = 10000;      // bytes of the disk that are left free (the game's server writes there too); ms between two looks at it
const MAX_WAITING = 64e6;                      // bytes encoded and not on the disk yet: more than that and pictures are left out
const LOOSE = 'This browser did not promise to keep recordings: it may delete them when the disk gets full';

export function createRecorder({ renderer, scene, getSize, audio = null }) {
  const render = renderer.render.bind(renderer), setSize = renderer.setSize.bind(renderer), setPixelRatio = renderer.setPixelRatio.bind(renderer);
  let R = null, text = '', busy = false;
  window.addEventListener('beforeunload', (e) => { if (busy) e.preventDefault(); });       // (the browser asks before it closes the page)
  const held = { size: null, ratio: null };                   // what the view asked for while recording: given back at the end

  async function pickCodec(w, h, fps) {
    for (const e of encoders(w, h, fps)) {
      try { if ((await VideoEncoder.isConfigSupported(e.config)).supported) return e; } catch (x) { /* not this one */ }
    }
    return null;
  }

  async function start(fps) {
    if (busy) return;
    busy = true;
    if (!(await begin(fps))) busy = false;
  }
  async function begin(fps) {                                  // (-> true: it records, and stop() ends what is busy)
    const size = getSize();
    if (!size) { text = 'Start the camera first.'; return; }
    if (typeof VideoEncoder === 'undefined') { text = 'This browser cannot encode video (no WebCodecs).'; return; }
    text = 'Starting...';
    const w = size[0] & ~1, h = size[1] & ~1;
    const pick = await pickCodec(w, h, fps);
    if (!pick) { text = `No HEVC or H.264 encoder for ${w} x ${h} at ${fps} fps.`; return; }
    const name = `webcam-${new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-')}.mp4`;
    let file = null, out = null;
    const r = { fps, w, h, name, kind: pick.name, t0: 0, slot: -1, nextKey: 0, frames: 0, coded: 0, waiting: 0, adding: Promise.resolve(), dropped: 0, error: null, cut: false, loose: false, sound: 0, pace: new Pace(fps), note: '' };
    const fail = (e) => { if (r.ending || r.error) return; r.error = e.message; r.cut = true; stop(); };
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => false).then((yes) => { r.loose = !yes; });      // (Firefox asks once: without a yes a page gets 10 GB, and may lose them)
    try {
      try { file = await open(name); } catch (e) { throw new Error(`this browser keeps no files for this page (a private window?): ${e.message}`); }
      if (!(await file.room(2 * KEEP))) throw new Error(`less than ${2 * KEEP / GB} GB free on the disk`);
      const MB = await import(MUXER).catch((e) => { throw new Error(`the muxer did not load: ${e.message}`); });
      // (a piece that could not be written ends the recording; the muxer is not told, so that it still ends the file)
      const disk = new WritableStream({ write: (piece) => file.write(piece).catch(fail) });
      out = new MB.Output({ format: new MB.Mp4OutputFormat({ fastStart: 'fragmented' }), target: new MB.AppendOnlyStreamTarget(disk) });
      const vs = new MB.EncodedVideoPacketSource(pick.kind);
      out.addVideoTrack(vs, { frameRate: fps });
      const tracks = audio ? await audio.begin() : [];
      const codec = (await MB.canEncodeAudio('aac', { numberOfChannels: 2, sampleRate: 48000, bitrate: 192000 })) ? 'aac' : 'opus';
      for (const t of tracks) { const s = new MB.MediaStreamAudioTrackSource(t.track, { codec, bitrate: 192000 }); s.errorPromise.catch(fail); out.addAudioTrack(s, { name: t.name }); }
      r.sound = tracks.length; r.file = file; r.out = out;
      await out.start();
      r.t0 = performance.now();                                // (the audio's time 0 is the output's start too: the two agree)
      r.enc = new VideoEncoder({ output: (chunk, meta) => {
        r.coded++; r.waiting += chunk.byteLength;
        r.adding = vs.add(MB.EncodedPacket.fromEncodedChunk(chunk), pick.kind === 'avc' ? fixAvcc(chunk, meta) : meta).catch(fail).then(() => { r.waiting -= chunk.byteLength; });
      }, error: fail });
      r.enc.configure(pick.config);
    } catch (e) {
      if (audio) audio.end();
      if (out) await out.cancel().catch(() => {});
      if (file) { await file.close().catch(() => {}); await remove(name).catch(() => {}); }
      text = `Could not start recording: ${e.message}.`; return;
    }
    R = r;
    r.look = setInterval(() => look(r), CHECK);
    // the camera's own resolution, whatever the window: the view's resizes are held until the end
    held.ratio = renderer.getPixelRatio(); const s = new THREE.Vector2(); renderer.getSize(s); held.size = [s.x, s.y];
    setPixelRatio(1); setSize(w, h, false);
    tell(r);
    if (r.error) stop();                                       // (it went wrong before there was anything to stop)
    return true;
  }
  async function look(r) {                                     // is there still room on the disk to go on (and the length so far, for a page that dies)
    r.file.length(seconds(r)).catch(() => {});
    if (r.ending || r.error || (await r.file.room(KEEP).catch(() => true)) || r.ending || r.error) return;
    r.error = 'no room left: the disk is nearly full, or the browser gives this page no more of it'; stop();
  }
  const tell = (r) => {
    text = `Recording ${r.w} x ${r.h}, ${r.fps} fps, ${r.kind}${sound(r)}: ${fmt(seconds(r))}, ${bytes(r.file.size)}${r.dropped ? `, ${r.dropped} frames left out` : ''}${r.note ? `. ${r.note}` : ''}${r.loose ? `. ${LOOSE}` : ''}`;
  };
  const seconds = (r) => (r.slot + 1) / r.fps;
  const sound = (r) => (r.sound ? `, ${r.sound} audio ${r.sound === 1 ? 'track' : 'tracks'}` : ', no sound');

  // (the view sizes the canvas for the window: while recording, only remembered)
  renderer.setSize = function (w, h, css) { if (R) { held.size = [w, h]; return; } return setSize(w, h, css); };
  renderer.setPixelRatio = function (p) { if (R) { held.ratio = p; return; } return setPixelRatio(p); };

  renderer.render = function (s, c) {
    const out = render(s, c);
    if (R && s === scene && renderer.getRenderTarget() === null) grab(R);
    return out;
  };

  function grab(r) {
    if (r.error) return;
    const size = getSize();
    if (!size) { stop(); return; }                             // (the camera stopped)
    if (r.enc.state !== 'configured') return;
    const now = performance.now(), slot = Math.round((now - r.t0) * r.fps / 1000), due = slot > r.slot;
    const behind = r.enc.encodeQueueSize > 6 || r.waiting > MAX_WAITING;       // (the encoder or the disk: this frame is left out rather than the page slowing down)
    if (due && !behind) {
      r.dropped += slot - r.slot - 1; r.slot = slot;
      const frame = new VideoFrame(renderer.domElement, { timestamp: Math.round(slot * 1e6 / r.fps), duration: Math.round(1e6 / r.fps) });
      const keyFrame = slot >= r.nextKey; if (keyFrame) r.nextKey = slot + r.fps * 2;      // (each starts a fragment: what a crash can cost)
      r.enc.encode(frame, { keyFrame });
      frame.close();
      r.frames++;
    }
    if (r.pace.tick(now, due && !behind) && !r.note) {
      const s = smaller(r.w, r.h);
      if (s) { setSize(s[0], s[1], false); r.note = `Drawn at ${s[0]} x ${s[1]} since ${fmt(slot / r.fps)}: this PC could not keep up with ${r.w} x ${r.h}`; }
      else r.note = 'This PC cannot keep up: a lower frame rate would be smoother';
    }
    if (due) tell(r);
  }

  async function stop() {
    const r = R;
    if (!r) return;
    R = null; clearInterval(r.look);
    setPixelRatio(held.ratio); setSize(held.size[0], held.size[1], false);
    window.dispatchEvent(new Event('resize'));                 // (the view sizes its camera again)
    text = 'Saving...';
    try {
      if (r.enc.state !== 'closed') {
        await r.enc.flush();
        for (let n = 0; r.coded < r.frames && n < 40; n++) await new Promise((ok) => setTimeout(ok, 50));       // (Firefox hands the last pictures over after its flush)
      }
    } catch (e) {
      r.cut = true; if (!r.error) r.error = e.message;
    }
    if (r.enc.state !== 'closed') r.enc.close();
    try {                                                      // (also after an encoder that failed: what came out of it until then is still on its way into the file)
      await r.adding;
      r.ending = true;                                         // (a sound that comes now is too late, which is no error)
      await r.out.finalize();
    } catch (e) {
      r.cut = true; if (!r.error) r.error = e.message;         // (what is on the disk plays without its end too)
    }
    r.ending = true;
    if (audio) audio.end();
    const why = r.error ? `Stopped: ${r.error}. ${r.cut ? 'The end may be missing. ' : ''}` : '';
    try {
      // (asked only now: for a long file the answer takes seconds, in which the disk looks full to everybody)
      const copy = await r.file.room(r.file.size + KEEP).catch(() => false);
      await r.file.length(seconds(r)).catch(() => {});
      await r.file.close();
      const what = `${r.name} (${fmt(seconds(r))}, ${bytes(r.file.size)}, ${r.kind})`;
      if (!copy) text = `${why}${what} is kept in this browser: the disk may have no room for the copy to Downloads. Make some, then press Save.`;
      else { await save(r.name); text = `${why}Saving ${what} to Downloads. It also stays in this browser until you delete it here.`; }
    } catch (e) {
      text = `${why}${r.name} is kept in this browser; the copy to Downloads failed (${e.message}).`;
    }
    if (r.note) text += ` ${r.note}.`;
    if (r.loose) text += ` ${LOOSE}.`;
    busy = false;
  }

  // the encoder's avcC swapped for one built from the keyframe's SPS/PPS (see avcc.js); kept as it is when the keyframe has none
  function fixAvcc(chunk, meta) {
    if (!meta?.decoderConfig || chunk.type !== 'key') return meta;
    const b = new Uint8Array(chunk.byteLength); chunk.copyTo(b);
    const description = avccFromKeyframe(b);
    return description ? { ...meta, decoderConfig: { ...meta.decoderConfig, description } } : meta;
  }

  const fmt = (sec) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
  return { start, stop, get on() { return !!R; }, get busy() { return busy; }, get name() { return R ? R.name : null; }, get text() { return text; } };
}
