// The recorder's sound mixer: a pop-up from the Sound button by Record. Two strips: the game (what the app plays, heard from the camera's place: gametap.js)
// and the room's microphone, each with a fader, a meter and an on switch; and where they go: one track (mixed) or two tracks (game, mic) in the .mp4.
// Both are put back by the world's delay at the start of a recording (the webcam's latency: the picture is that late, and so are the drawn world and its sounds).
// The settings are this browser's.
//
//   const mix = createMixer({ button, LS, getDelay })   button: the Sound button (the pop-up opens under it); getDelay: () => ms
//   await mix.begin()  -> [{ name, track }] (the audio tracks to record, MediaStreamTracks)      mix.end()      mix.recording (true between them)
import { gameStreams, onGameStream } from './gametap.js';

const KEY = 'mumr.webcam.mix';
const CSS = `
  #wcMix { margin: 0; padding: 10px 12px; border: 1px solid var(--line); border-radius: 8px; background: rgba(20, 22, 28, 0.96); color: var(--ink); font: 13px/1.4 system-ui, sans-serif; box-shadow: 0 6px 24px rgba(0, 0, 0, 0.5); }
  #wcMix .strips { display: flex; gap: 14px; }
  #wcMix .strip { display: grid; grid-template-columns: 10px 28px; grid-template-rows: 150px auto auto; gap: 6px 6px; justify-items: center; }
  #wcMix .meter { width: 10px; height: 150px; background: #0b0c10; border: 1px solid var(--line); border-radius: 3px; position: relative; overflow: hidden; }
  #wcMix .meter i { position: absolute; left: 0; right: 0; bottom: 0; height: 0; background: var(--ink); }
  #wcMix .meter i.hot { background: #d0453c; }
  #wcMix input[type=range] { writing-mode: vertical-lr; direction: rtl; width: 28px; height: 150px; margin: 0; accent-color: var(--ink); }
  #wcMix .val { grid-column: 1 / 3; font-size: 11px; color: var(--dim); font-variant-numeric: tabular-nums; }
  #wcMix button { font: inherit; padding: 3px 10px; border: 1px solid var(--line); border-radius: 8px; background: #1e222c; color: var(--dim); cursor: pointer; }
  #wcMix button.on { background: var(--ink); color: #14161c; }
  #wcMix button:disabled { opacity: 0.5; cursor: default; }
  #wcMix .strip button { grid-column: 1 / 3; min-width: 58px; }
  #wcMix .tracks { display: flex; gap: 4px; margin-top: 10px; }
  #wcMix .note { margin: 8px 0 0; max-width: 220px; font-size: 11px; color: var(--dim); }
`;

export function createMixer({ button, LS, getDelay }) {
  const set = Object.assign({ game: 1, mic: 1, gameOn: true, micOn: false, tracks: 1 }, LS.get(KEY, null));
  const save = () => LS.set(KEY, set);
  const style = document.createElement('style'); style.textContent = CSS; document.head.appendChild(style);
  const el = document.createElement('div'); el.id = 'wcMix'; el.popover = 'auto';
  const strip = (id, label) => `<div class="strip" data-ch="${id}"><div class="meter"><i></i></div><input type="range" min="0" max="200" step="1"><div class="val"></div><button class="sw">${label}</button></div>`;
  el.innerHTML = `<div class="strips">${strip('game', 'Game')}${strip('mic', 'Mic')}</div>
    <div class="tracks"><button data-t="1" title="The game and the mic mixed into one audio track">One track</button><button data-t="2" title="The game and the mic as two audio tracks, to mix later">Two tracks</button></div><p class="note"></p>`;
  document.body.appendChild(el);
  button.popoverTargetElement = el;
  el.addEventListener('toggle', (e) => {
    if (e.newState !== 'open') return;
    const b = button.getBoundingClientRect();
    el.style.position = 'fixed'; el.style.inset = 'auto'; el.style.top = `${b.bottom + 6}px`; el.style.left = `${Math.max(8, Math.min(b.left, innerWidth - el.offsetWidth - 8))}px`;
    ensure(); draw();
  });
  const $ = (s) => el.querySelector(s), note = $('.note');

  // ---- the graph (made on the first open or recording: a page may make no sound before a click)
  let ctx = null, micStream = null, micSrc = null, dests = [];
  const ch = {};
  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    ctx = new AudioContext({ sampleRate: 48000 });
    for (const id of ['game', 'mic']) {
      const gain = ctx.createGain(), meter = ctx.createAnalyser(), delay = ctx.createDelay(2);
      meter.fftSize = 1024; gain.connect(meter); meter.connect(delay);
      ch[id] = { gain, meter, delay, buf: new Float32Array(meter.fftSize), peak: 0 };
    }
    const addGame = (s) => ctx.createMediaStreamSource(s).connect(ch.game.gain);
    gameStreams().forEach(addGame); onGameStream(addGame);
    levels();
    if (set.micOn) openMic();
  }
  function levels() { if (ctx) { ch.game.gain.gain.value = set.gameOn ? set.game : 0; ch.mic.gain.gain.value = set.micOn ? set.mic : 0; } }
  async function openMic() {
    if (micStream) return;
    try {
      micStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });     // (the room as it sounds)
      micSrc = ctx.createMediaStreamSource(micStream); micSrc.connect(ch.mic.gain); say('');
    } catch (e) { set.micOn = false; save(); say(`No microphone: ${e.message}`); }
    draw();
  }
  function closeMic() { if (micSrc) micSrc.disconnect(); if (micStream) micStream.getTracks().forEach((t) => t.stop()); micStream = micSrc = null; }
  let said = '';
  const say = (t) => { said = t; draw(); };

  // ---- the controls
  for (const id of ['game', 'mic']) {
    const s = el.querySelector(`[data-ch=${id}]`), range = s.querySelector('input'), sw = s.querySelector('.sw');
    range.value = String(Math.round(set[id] * 100));
    range.addEventListener('input', () => { set[id] = +range.value / 100; save(); levels(); draw(); });
    sw.addEventListener('click', () => {
      set[`${id}On`] = !set[`${id}On`]; save(); levels();
      if (id === 'mic') { if (set.micOn) { ensure(); openMic(); } else closeMic(); }
      draw();
    });
  }
  for (const b of el.querySelectorAll('.tracks button')) b.addEventListener('click', () => { set.tracks = +b.dataset.t; save(); draw(); });

  function draw() {
    for (const id of ['game', 'mic']) {
      const s = el.querySelector(`[data-ch=${id}]`);
      s.querySelector('.val').textContent = `${Math.round(set[id] * 100)}%`;
      s.querySelector('.sw').classList.toggle('on', set[`${id}On`]);
      s.querySelector('.sw').disabled = mix.recording;                  // (the tracks are fixed for a recording; the faders still move)
    }
    for (const b of el.querySelectorAll('.tracks button')) { b.classList.toggle('on', +b.dataset.t === set.tracks); b.disabled = mix.recording; }
    const nGame = gameStreams().length;
    note.textContent = said || [
      !set.gameOn && !set.micOn ? 'No sound will be recorded.' : '',
      set.gameOn ? (nGame ? 'Game: heard from the camera\'s place.' : 'Game: no sound from the app yet (click in the page to start it).') : '',
      `Recorded ${getDelay()} ms late, as the picture is.`,
    ].filter(Boolean).join(' ');
    button.textContent = `Sound: ${[set.gameOn && 'game', set.micOn && 'mic'].filter(Boolean).join(' + ') || 'off'}${set.gameOn && set.micOn ? (set.tracks === 2 ? ', 2 tracks' : ', 1 track') : ''}`;
  }

  // ---- the meters, while the pop-up is open: the peak of the last frame's samples, after the fader, falling back slowly
  (function meters() {
    requestAnimationFrame(meters);
    if (!ctx || !el.matches(':popover-open')) return;
    for (const id of ['game', 'mic']) {
      const c = ch[id]; c.meter.getFloatTimeDomainData(c.buf);
      let p = 0; for (const v of c.buf) p = Math.max(p, Math.abs(v));
      c.peak = Math.max(p, c.peak * 0.92);
      const db = 20 * Math.log10(c.peak + 1e-6), bar = el.querySelector(`[data-ch=${id}] .meter i`);
      bar.style.height = `${Math.max(0, Math.min(100, (db + 60) / 60 * 100))}%`; bar.classList.toggle('hot', c.peak >= 0.99);
    }
  })();

  const mix = {
    recording: false,
    async begin() {
      ensure(); await ctx.resume();
      if (set.micOn) await openMic();
      const ms = getDelay();
      for (const id of ['game', 'mic']) ch[id].delay.delayTime.value = Math.min(2, Math.max(0, ms / 1000));
      const want = [];
      if (set.gameOn && set.micOn && set.tracks === 1) want.push(['Game + room mic', ['game', 'mic']]);
      else { if (set.gameOn) want.push(['Game', ['game']]); if (set.micOn) want.push(['Room mic', ['mic']]); }
      dests = want.map(([name, ids]) => { const d = ctx.createMediaStreamDestination(); for (const id of ids) ch[id].delay.connect(d); return { name, d }; });
      mix.recording = true; draw();
      return dests.map(({ name, d }) => ({ name, track: d.stream.getAudioTracks()[0] }));
    },
    end() {
      for (const { d } of dests) { for (const id of ['game', 'mic']) { try { ch[id].delay.disconnect(d); } catch (e) { /* not connected */ } } d.stream.getTracks().forEach((t) => t.stop()); }
      dests = []; mix.recording = false; draw();
    },
  };
  draw();
  return mix;
}
