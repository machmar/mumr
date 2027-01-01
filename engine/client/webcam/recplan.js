// The recorder's numbers and decisions (recorder.js), without a browser.
//
//   bitrate(w, h, fps)     bits a second: 22.4 Mbit/s (10 GB an hour) at 1920 x 1080, 30 fps
//   encoders(w, h, fps)    [{ config (VideoEncoder), kind, name }] in the order to try
//   smaller(w, h)          [w, h] to draw when the full size is too much (720 lines), or null
//   bytes(n)               '23 MB', '1.2 GB'
//   new Pace(fps).tick(now, taken)   every drawn picture: its time (ms) and whether it was recorded -> true when the recording has been behind for ten seconds
const BITS = 0.36;                 // a pixel of a picture (0.12 until 2027-01-01: blocky whenever people moved)
const HEVC = ['hvc1.1.6.L153.B0', 'hvc1.1.6.L150.B0', 'hvc1.1.6.L123.B0', 'hvc1.1.6.L120.B0'];      // (Main profile; the level is only a ceiling)
const AVC = ['avc1.640033', 'avc1.640028'];
const SPAN = 5000, ENOUGH = 0.8;   // ms; of the pictures asked for

export const bitrate = (w, h, fps) => Math.round(w * h * fps * BITS);

export function encoders(w, h, fps) {
  const list = [];
  for (const [codecs, kind, name] of [[HEVC, 'hevc', 'HEVC'], [AVC, 'avc', 'H.264']]) {
    for (const hardwareAcceleration of ['prefer-hardware', 'no-preference']) {       // (the processor is the game server's: the graphics chip first)
      for (const codec of codecs) {
        const config = { codec, width: w, height: h, framerate: fps, bitrate: bitrate(w, h, fps), alpha: 'discard', latencyMode: 'quality', hardwareAcceleration };
        if (kind === 'avc') config.avc = { format: 'avc' };
        list.push({ config, kind, name });
      }
    }
  }
  return list;
}

export const smaller = (w, h) => (h > 720 ? [Math.floor(w * 720 / h) & ~1, 720] : null);

export const bytes = (n) => (n < 1e9 ? `${Math.round(n / 1e6)} MB` : `${(n / 1e9).toFixed(1)} GB`);

// Counts the recorded pictures in spans of five seconds; two slow ones in a row are not a hitch (a level that loads).
export class Pace {
  constructor(fps) { this.fps = fps; this.last = null; this.slow = 0; }
  tick(now, taken) {
    if (this.last === null || now - this.last > 1000) { this.from = now; this.n = 0; }         // (nothing was drawn: the tab was hidden)
    this.last = now;
    if (taken) this.n++;
    const ms = now - this.from;
    if (ms < SPAN) return false;
    this.slow = this.n < ENOUGH * this.fps * ms / 1000 ? this.slow + 1 : 0;
    this.from = now; this.n = 0;
    return this.slow >= 2;
  }
}
