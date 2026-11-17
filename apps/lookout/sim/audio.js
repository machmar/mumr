/* Lookout simulator: synthesised garden sound. Each call is played from its strokes (the same ones the spectrogram
   draws): a tone sweep for narrow strokes, band-passed noise for broad ones; panned and faded by the bird's position
   relative to the camera. Wind and rain are filtered noise. Only at 1x and 10x (faster would be a buzz). */
(function (g) {
  const L = g.Lookout;
  L.Sound = class {
    constructor() { this.ctx = null; this.on = false; }
    start() {
      if (!this.ctx) {
        const A = window.AudioContext || window.webkitAudioContext; if (!A) return false;
        this.ctx = new A();
        this.master = this.ctx.createGain(); this.master.gain.value = 0.7; this.master.connect(this.ctx.destination);
        const n = this.ctx.sampleRate * 2, buf = this.ctx.createBuffer(1, n, this.ctx.sampleRate), d = buf.getChannelData(0);
        for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
        this.noise = buf;
        const mk = (type, f, q) => { const s = this.ctx.createBufferSource(); s.buffer = buf; s.loop = true; const fl = this.ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const gn = this.ctx.createGain(); gn.gain.value = 0; s.connect(fl).connect(gn).connect(this.master); s.start(); return gn; };
        this.wind = mk('lowpass', 420, 0.7); this.rain = mk('bandpass', 4200, 0.4);
      }
      this.ctx.resume(); this.on = true; return true;
    }
    stop() { this.on = false; if (this.ctx) this.ctx.suspend(); }
    ambience(w) {
      if (!this.on) return;
      const t = this.ctx.currentTime;
      this.wind.gain.setTargetAtTime(Math.min(0.5, 0.012 * w.wind * w.wind), t, 0.5);
      this.rain.gain.setTargetAtTime(w.precip === 'rain' ? 0.18 * w.intensity : 0, t, 0.5);
    }
    play(call, cam) {
      if (!this.on || !this.ctx) return;
      const ctx = this.ctx, now = ctx.currentTime + 0.02;
      const dx = call.pos[0] - cam.position.x, dy = call.pos[1] - cam.position.y, dz = call.pos[2] - cam.position.z;
      const dist = Math.max(0.5, Math.hypot(dx, dy, dz));
      // pan: angle between the camera's right vector and the source
      const right = { x: Math.cos(cam.rotation.y), z: -Math.sin(cam.rotation.y) };
      const pan = L.clamp((dx * right.x + dz * right.z) / dist, -1, 1);
      const out = ctx.createGain(); out.gain.value = L.clamp(1.4 / dist, 0.02, 0.9) * call.level;
      const p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      if (p) { p.pan.value = pan; out.connect(p).connect(this.master); } else out.connect(this.master);
      for (const s of call.strokes) {
        const t0 = now + s[0], d = Math.max(0.02, s[1]), lvl = (s[5] ?? 1) * 0.35;
        const env = ctx.createGain(); env.gain.setValueAtTime(0, t0); env.gain.linearRampToValueAtTime(lvl, t0 + Math.min(0.012, d / 4)); env.gain.setValueAtTime(lvl, t0 + d * 0.7); env.gain.linearRampToValueAtTime(0, t0 + d);
        env.connect(out);
        if (s[4] < 1200) {
          const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(s[2], t0); o.frequency.linearRampToValueAtTime(s[3], t0 + d);
          o.connect(env); o.start(t0); o.stop(t0 + d + 0.02);
        } else {
          const src = ctx.createBufferSource(); src.buffer = this.noise;
          const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.setValueAtTime(s[2], t0); bp.frequency.linearRampToValueAtTime(s[3], t0 + d); bp.Q.value = Math.max(0.6, ((s[2] + s[3]) / 2) / s[4]);
          src.connect(bp).connect(env); src.start(t0, Math.random()); src.stop(t0 + d + 0.02);
        }
      }
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
