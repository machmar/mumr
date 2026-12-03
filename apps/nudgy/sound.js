// Short synthesised clicks (Project2 mr/app.js sfx, unchanged): nothing to download, and they play in the headset. The context starts on
// the first press of a real button (browsers do not let a page make sound before that).
export const sfx = (() => {
  let ctx = null;
  const tone = (f0, f1, dur, vol, type = 'sine', delay = 0) => {
    if (!ctx) return;
    const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + dur + 0.02);
  };
  return {
    unlock() { try { ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === 'suspended') ctx.resume(); } catch (e) { ctx = null; } },
    click() { tone(1900, 900, 0.045, 0.25, 'triangle'); },
    on() { tone(700, 700, 0.06, 0.2); tone(1050, 1050, 0.09, 0.2, 'sine', 0.06); },
    off() { tone(1050, 1050, 0.06, 0.2); tone(700, 700, 0.09, 0.2, 'sine', 0.06); },
    grab() { tone(420, 520, 0.05, 0.22, 'sine'); },
    drop() { tone(520, 300, 0.07, 0.18, 'sine'); },
    // a ball's bounce: a soft thud, louder, brighter and a little higher the harder it hits, quieter the farther away, from the side it is on.
    // v: m/s into what it hit; kind: floor | wall | box | loco | ball | hand; pan: -1 left .. 1 right; dist: metres from the head
    bounce(v, kind = 'floor', pan = 0, dist = 1) {
      if (!ctx) return;
      const k = Math.min(1, Math.max(0, (v - 0.25) / 5)), vol = (0.025 + 0.11 * Math.pow(k, 0.7)) / (1 + 0.6 * Math.max(0, dist - 0.5));
      const base = { floor: 120, wall: 150, box: 175, loco: 260, ball: 190, hand: 140 }[kind] || 150, f0 = base * (1 + 0.25 * k) * (0.94 + 0.12 * Math.random());
      const t = ctx.currentTime, dur = 0.07 + 0.08 * k, out = ctx.createGain(), p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      out.gain.value = vol; if (p) { p.pan.value = Math.max(-1, Math.min(1, pan)); out.connect(p).connect(ctx.destination); } else out.connect(ctx.destination);
      // the body of it: a sine that drops in pitch as it dies away
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f0 * 0.6, t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(1, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.02);
      // the slap of the skin: a few ms of noise through a low-pass that opens with the speed
      const n = Math.ceil(ctx.sampleRate * 0.03), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
      const src = ctx.createBufferSource(), lp = ctx.createBiquadFilter(), ng = ctx.createGain();
      src.buffer = buf; lp.type = 'lowpass'; lp.frequency.value = 500 + 2200 * k; ng.gain.value = 0.25 + 0.35 * k;
      src.connect(lp).connect(ng).connect(out); src.start(t);
    },
  };
})();
