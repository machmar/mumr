// The webcam page's recorder: the view's canvas (the camera's picture and the world drawn over it; the panels are HTML over the canvas and are not in it) into
// an HEVC .mp4 (H.264 where this browser has no HEVC encoder), at the camera's own resolution whatever the size of the window, at the frame rate chosen.
// While it records, the renderer draws W x H pixels (the camera's picture) at a pixel ratio of 1, and the view's own resizes wait until it stops.
// A frame is taken right after the scene is drawn (renderer.render, the outermost wrapper: after the lens pass), at most `fps` a second, stamped with its
// time slot, so a slow page gives a file with gaps that still plays at the real speed. Encoded with WebCodecs, put in an .mp4 by mediabunny (several audio
// tracks: mp4-muxer has one); written straight to the file chosen in the save dialog (or, where there is none, kept in memory and downloaded at the end).
// The sound is the mixer's (mixer.js): its tracks, AAC, timed from the start of the recording as the frames are.
//
//   const rec = createRecorder({ renderer, scene, getSize, audio })   getSize: () => [W, H] of the camera's picture, or null when no camera runs; audio: the mixer
//   await rec.start(fps)   rec.stop()   rec.on   rec.text (what it is doing, for the panel)
import * as THREE from 'three';
import { avccFromKeyframe } from './avcc.js';

const MUXER = 'https://cdn.jsdelivr.net/npm/mediabunny@1.65.2/+esm';
const HEVC = ['hvc1.1.6.L153.B0', 'hvc1.1.6.L150.B0', 'hvc1.1.6.L123.B0', 'hvc1.1.6.L120.B0'];      // (Main profile; the level is only a ceiling)
const AVC = ['avc1.640033', 'avc1.640028'];

export function createRecorder({ renderer, scene, getSize, audio = null }) {
  const render = renderer.render.bind(renderer), setSize = renderer.setSize.bind(renderer), setPixelRatio = renderer.setPixelRatio.bind(renderer);
  let R = null, text = '';
  const held = { size: null, ratio: null };                   // what the view asked for while recording: given back at the end

  async function pickCodec(w, h, fps) {
    for (const [list, kind, name] of [[HEVC, 'hevc', 'HEVC'], [AVC, 'avc', 'H.264']]) {
      for (const codec of list) {
        const config = { codec, width: w, height: h, framerate: fps, bitrate: Math.round(w * h * fps * 0.12), alpha: 'discard', latencyMode: 'quality' };
        if (kind === 'avc') config.avc = { format: 'avc' };
        try { if ((await VideoEncoder.isConfigSupported(config)).supported) return { config, kind, name }; } catch (e) { /* not this one */ }
      }
    }
    return null;
  }

  async function start(fps) {
    if (R) return;
    const size = getSize();
    if (!size) { text = 'Start the camera first.'; return; }
    if (typeof VideoEncoder === 'undefined') { text = 'This browser cannot encode video (no WebCodecs).'; return; }
    const w = size[0] & ~1, h = size[1] & ~1;
    const pick = await pickCodec(w, h, fps);
    if (!pick) { text = `No HEVC or H.264 encoder for ${w} x ${h} at ${fps} fps.`; return; }
    const name = `webcam-${new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-')}.mp4`;
    // the file first (the save dialog needs the click that started this), then the muxer
    let file = null;
    if (window.showSaveFilePicker) {
      try { file = await (await window.showSaveFilePicker({ suggestedName: name, types: [{ description: 'MP4 video', accept: { 'video/mp4': ['.mp4'] } }] })).createWritable(); }
      catch (e) { if (e.name === 'AbortError') { text = ''; return; } file = null; }
    }
    let MB;
    try { MB = await import(MUXER); } catch (e) { if (file) await file.abort(); text = `Could not load the muxer (${e.message}).`; return; }
    const target = file ? new MB.StreamTarget(file, { chunked: true }) : new MB.BufferTarget();
    const out = new MB.Output({ format: new MB.Mp4OutputFormat({ fastStart: file ? false : 'in-memory' }), target });
    const vs = new MB.EncodedVideoPacketSource(pick.kind);
    out.addVideoTrack(vs, { frameRate: fps });
    const r = { fps, w, h, name, file, target, out, kind: pick.name, t0: 0, slot: -1, frames: 0, dropped: 0, error: null, sound: 0 };
    const fail = (e) => { if (!r.error) { r.error = e.message; stop(); } };
    try {
      const tracks = audio ? await audio.begin() : [];
      const codec = (await MB.canEncodeAudio('aac', { numberOfChannels: 2, sampleRate: 48000, bitrate: 192000 })) ? 'aac' : 'opus';
      for (const t of tracks) { const s = new MB.MediaStreamAudioTrackSource(t.track, { codec, bitrate: 192000 }); s.errorPromise.catch(fail); out.addAudioTrack(s, { name: t.name }); }
      r.sound = tracks.length;
      await out.start();
    } catch (e) {
      if (audio) audio.end();
      try { await out.cancel(); } catch (e2) { /* never started */ }
      text = `Could not start recording (${e.message}).`; return;
    }
    r.t0 = performance.now();                                  // (the audio's time 0 is the output's start too: the two agree)
    r.enc = new VideoEncoder({ output: (chunk, meta) => { vs.add(MB.EncodedPacket.fromEncodedChunk(chunk), pick.kind === 'avc' ? fixAvcc(chunk, meta) : meta).catch(fail); }, error: fail });
    r.enc.configure(pick.config);
    R = r;
    // the camera's own resolution, whatever the window: the view's resizes are held until the end
    held.ratio = renderer.getPixelRatio(); const s = new THREE.Vector2(); renderer.getSize(s); held.size = [s.x, s.y];
    setPixelRatio(1); setSize(w, h, false);
    text = `Recording ${w} x ${h}, ${fps} fps, ${r.kind}${sound(r)}...`;
  }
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
    const slot = Math.round((performance.now() - r.t0) * r.fps / 1000);
    if (slot <= r.slot) return;
    if (r.enc.encodeQueueSize > 6) { r.dropped++; return; }    // (the encoder is behind: this frame is left out rather than the page slowing down)
    r.slot = slot;
    const frame = new VideoFrame(renderer.domElement, { timestamp: Math.round(slot * 1e6 / r.fps), duration: Math.round(1e6 / r.fps) });
    r.enc.encode(frame, { keyFrame: r.frames % (r.fps * 2) === 0 });
    frame.close();
    r.frames++;
    text = `Recording ${r.w} x ${r.h}, ${r.fps} fps, ${r.kind}${sound(r)}: ${fmt(slot / r.fps)}${r.dropped ? `, ${r.dropped} frames left out` : ''}`;
  }

  async function stop() {
    const r = R;
    if (!r) return;
    R = null;
    setPixelRatio(held.ratio); setSize(held.size[0], held.size[1], false);
    window.dispatchEvent(new Event('resize'));                 // (the view sizes its camera again)
    text = 'Saving...';
    try {
      if (r.enc.state !== 'closed') { await r.enc.flush(); r.enc.close(); }
      await r.out.finalize();                                  // (it closes the file itself)
      if (audio) audio.end();
      if (!r.file) {
        const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([r.target.buffer], { type: 'video/mp4' })); a.download = r.name; a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      }
      text = r.error ? `Stopped: ${r.error}. Saved what was recorded.` : `Saved ${r.file ? '' : `${r.name} `}(${fmt(Math.max(0, r.slot) / r.fps)}, ${r.kind}).`;
    } catch (e) {
      text = `Could not save: ${r.error || e.message}`;
      if (audio) audio.end();
      try { await r.out.cancel(); } catch (e2) { /* gone */ }
    }
  }

  // the encoder's avcC swapped for one built from the keyframe's SPS/PPS (see avcc.js); kept as it is when the keyframe has none
  function fixAvcc(chunk, meta) {
    if (!meta?.decoderConfig || chunk.type !== 'key') return meta;
    const b = new Uint8Array(chunk.byteLength); chunk.copyTo(b);
    const description = avccFromKeyframe(b);
    return description ? { ...meta, decoderConfig: { ...meta.decoderConfig, description } } : meta;
  }

  const fmt = (sec) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
  return { start, stop, get on() { return !!R; }, get text() { return text; } };
}
