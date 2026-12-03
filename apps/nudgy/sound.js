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
  };
})();
