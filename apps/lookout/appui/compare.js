// Dev harness (not shipped): the simulator's app (left, the real ui.js in an iframe) and the MR canvas (right) on ONE world and ONE snapshot, side by side at 360 x 780. See PARITY.md.
// A tap or a click on either side applies to both; the world steps with the buttons (or runs live).
import { loadFonts } from '../fonts.js';
import { createView } from './view.js';
import { press as pressOf, wikiUrl } from './press.js';
import { LW, LH, VIEW_H } from './layout.js';

const L = globalThis.Lookout, $ = (s) => document.querySelector(s), ref = $('#ref'), cv = $('#cv'), g = cv.getContext('2d');
await loadFonts('../fonts/');
const q = new URLSearchParams(location.search), world = new L.World({ scenario: q.get('scn') || 'winter', seed: Number(q.get('seed')) || 20270113, startHour: Number(q.get('hour')) || 7.4 });
const view = createView(L);
const st = { dark: matchMedia('(prefers-color-scheme: dark)').matches, tab: 'live', scroll: 0, lang: 'en', filter: 'all', fscroll: 0, cleared: 0, undo: null, seen: null, bird: null, fat: null, fan: null, status: null, press: {}, img: null, boxes: null, camQ: 1, stale: false };
let snap = null, img = null, pend = null, confirmedAt = 0, lastPush = 0, dirty = true, drawnAt = 0, last = { boxes: [], height: 0 }, mirroring = false;

function fakeImg(s) {                                                    // a flat "camera picture" with boxes where the detections are (the real one is the 3D scene's render)
  const c = Object.assign(document.createElement('canvas'), { width: 320, height: 240 }), cx = c.getContext('2d');
  const gr = cx.createLinearGradient(0, 0, 0, 240); gr.addColorStop(0, '#9fb7c9'); gr.addColorStop(1, '#5d7a4f'); cx.fillStyle = gr; cx.fillRect(0, 0, 320, 240);
  cx.fillStyle = '#6b4f33'; cx.fillRect(0, 150, 320, 10);
  const fr = world.app.lastFrame, boxes = [];
  if (fr && world.t - fr.t < 2) fr.det.forEach((d) => boxes.push({ x: 0.75 - (typeof d.slot === 'number' ? d.slot : 4) * 0.15, y: 0.55, s: 0.14, sp: d.sp, conf: d.conf }));
  return { url: c.toDataURL('image/jpeg', 0.7), boxes, t: world.t, q: s.device && s.device.camQ !== null && s.device.camQ !== undefined ? s.device.camQ : 1 };
}
function push() {
  snap = Object.assign(world.appSnapshot(), { worldId: 'cmp' }); img = fakeImg(snap);
  if (st.seen === null) st.seen = Math.max(0, (snap.notes[0] ? snap.notes[0].id : 0) - 2);
  const im = new Image(); im.onload = () => { st.img = im; dirty = true; }; im.src = img.url; st.boxes = img.boxes; st.camQ = img.q;
  ref.contentWindow.postMessage({ type: 'snap', snap, img: world.app.online ? img : null }, '*');
  dirty = true; return snap;
}
// the host's side of a command (host.js phoneCmd/watchPhone): sending -> confirmed once the feeder has moved on, cleared 2.2 s later; no answer after 8 s
const LABEL = { limit80: (c) => `battery care ${c.on ? 'on' : 'off'}`, fan: (c) => `fan ${c.v === -1 ? 'auto' : c.v ? 'on' : 'off'}`, cleaned: () => 'tray cleaned', tare: (c) => `perch ${c.ch} zeroed` };
window.addEventListener('message', (e) => {
  if (e.source !== ref.contentWindow || !e.data || e.data.type !== 'cmd') return;
  const c = e.data.cmd; world.act('phonecmd', c);
  pend = { cmd: c, label: LABEL[c.type](c), tSim: world.t, at: performance.now() }; st.status = { state: 'sending', label: pend.label }; dirty = true;
});
function watch(now) {
  if (pend) {
    const d = (snap && snap.device) || {}, since = now - pend.at; let done = world.t > pend.tSim + 0.5;
    if (pend.cmd.type === 'limit80') done = done && !!d.limit80 === !!pend.cmd.on;
    if (done && since >= 600) { st.status = { state: 'confirmed', label: pend.label }; pend = null; confirmedAt = now; dirty = true; }
    else if (since > 8000) { st.status = { state: 'noanswer', label: pend.label }; pend = null; confirmedAt = now; dirty = true; }
  } else if (st.status && now - confirmedAt > (st.status.state === 'noanswer' ? 6000 : 2200)) { st.status = null; dirty = true; }
}

// ---- state changes from either side
function apply(id) {                                                    // a press on the canvas side's state (the same function the page uses)
  const r = pressOf(id, st, snap); Object.assign(st, r.patch);
  if (r.lang) st.lang = r.lang;
  if (id.startsWith('lang:') || id === 'feed:clear' || id === 'feed:undo') view.tapped(id, performance.now());
  dirty = true; return r;
}
const SEL = (id) => { const [k, v, w] = id.split(':'); return k === 'tab' ? `nav [data-t=${v}]` : id === 'feed:clear' ? '#clearBtn' : k === 'filter' ? `#filters [data-f=${v}]` : id === 'feed:undo' ? '#undoClear' : k === 'lang' ? `[data-lang=${v}]` : id === 'cmd:limit80:on' ? '#bcOn' : id === 'cmd:limit80:off' ? '#bcOff' : v === 'fan' ? `[data-fan="${w}"]` : v === 'tare' ? `[data-tare="${w}"]` : id === 'cmd:cleaned' ? '#cleaned' : k === 'fat' ? `[data-fs="${v}"]` : id === 'sheet:close' ? '.sheet [data-close]' : k === 'sp' ? `[data-sp="${v}"]` : null; };
function mirrorToRef(id) { const d = ref.contentDocument, s = SEL(id), el = s && d.querySelector(s); if (el) { mirroring = true; el.click(); mirroring = false; } }
function idOf(el) {                                                     // the box id of a DOM element in the reference
  const b = el.closest('nav button, #clearBtn, #filters button, #undoClear, [data-lang], #bcOn, #bcOff, [data-fan], [data-tare], #cleaned, [data-fs], [data-close], [data-sp]'); if (!b) return null;
  if (b.matches('nav button')) return `tab:${b.dataset.t}`; if (b.id === 'clearBtn') return 'feed:clear'; if (b.matches('#filters button')) return `filter:${b.dataset.f}`; if (b.id === 'undoClear') return 'feed:undo';
  if (b.dataset.lang) return `lang:${b.dataset.lang}`; if (b.id === 'bcOn') return 'cmd:limit80:on'; if (b.id === 'bcOff') return 'cmd:limit80:off'; if (b.dataset.fan !== undefined) return `cmd:fan:${b.dataset.fan}`;
  if (b.dataset.tare) return `cmd:tare:${b.dataset.tare}`; if (b.id === 'cleaned') return 'cmd:cleaned'; if (b.dataset.fs) return `fat:${b.dataset.fs}`; if (b.hasAttribute('data-close')) return 'sheet:close'; if (b.dataset.sp) return `sp:${b.dataset.sp}`;
  return null;
}
function initRef() {
  if (ref._inited) return; ref._inited = true;
  const d = ref.contentDocument, st0 = d.createElement('style'), f = (fam, file, w) => `@font-face{font-family:"${fam}";font-weight:${w};src:url(${location.origin}/fonts/${file}) format("woff2");font-display:block}`;
  st0.textContent = ['400', '500', '600', '700'].map((w) => f('Inter', `inter-latin-${w}-normal.woff2`, w)).join('') + ['600', '700'].map((w) => f('Bricolage Grotesque', 'bricolage-grotesque-latin-700-normal.woff2', w)).join('') + 'main{scrollbar-width:none}main::-webkit-scrollbar{display:none}';
  d.head.appendChild(st0);
  d.addEventListener('click', (e) => { if (mirroring) return; const id = idOf(e.target); if (id) apply(id); }, true);
  d.querySelector('main').addEventListener('scroll', (e) => { if (!mirroring) { st.scroll = e.target.scrollTop; dirty = true; } });
  ref.contentWindow.postMessage({ type: 'lang', lang: st.lang }, '*');
  world.advance(1200, 1e9); push();
}
ref.addEventListener('load', initRef);
if (ref.contentDocument && ref.contentDocument.readyState === 'complete' && ref.contentDocument.querySelector('main')) initRef();
$('#lang').onchange = (e) => { st.lang = e.target.value; ref.contentWindow.postMessage({ type: 'lang', lang: st.lang }, '*'); dirty = true; };

// ---- the canvas side: taps and the wheel
const at = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * LW, (e.clientY - r.top) / r.height * LH]; };
const find = (x, y) => { for (let i = last.boxes.length - 1; i >= 0; i--) { const b = last.boxes[i]; if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b; } return null; };
let down = null;
cv.addEventListener('pointerdown', (e) => { const [x, y] = at(e), b = find(x, y); down = b; st.press = b ? { [b.id]: 1 } : {}; dirty = true; });
cv.addEventListener('pointerup', (e) => {
  const [x, y] = at(e), b = find(x, y); st.press = {}; dirty = true;
  if (b && down && b.id === down.id && b.id !== 'sheet:panel') {
    if (b.id === 'sheet:wiki') { window.open(wikiUrl(L, st.bird, st.lang), '_blank', 'noopener'); return; }
    const r = apply(b.id);
    if (r.lang) { ref.contentWindow.postMessage({ type: 'lang', lang: st.lang }, '*'); $('#lang').value = st.lang; }
    mirrorToRef(b.id);
  }
  down = null;
});
cv.addEventListener('wheel', (e) => {
  e.preventDefault(); st.scroll = Math.max(0, Math.min(Math.max(0, last.height - VIEW_H), st.scroll + e.deltaY));
  mirroring = true; ref.contentDocument.querySelector('main').scrollTop = st.scroll; mirroring = false; dirty = true;
}, { passive: false });

// ---- controls
const run = $('#run'), stateSel = $('#state');
$('#diff').onchange = (e) => $('#cols').classList.toggle('diff', e.target.checked);
document.querySelectorAll('[data-step]').forEach((b) => (b.onclick = () => { world.advance(+b.dataset.step, 1e9); push(); }));
stateSel.onchange = () => {
  const v = stateSel.value;
  world.act('unplug', false); world.app.online = true;
  if (v === 'offline') world.app.online = false;
  if (v === 'unplugged') world.act('unplug', true);
  if (v === 'dark') { const di = Math.floor(world.t / 86400); world.advance(Math.max(60, di * 86400 + 23.5 * 3600 - world.t), 1e9); }
  if (v === 'empty') world.act('refill', 0);
  push();
};
$('#shot').onclick = async () => { const blob = await new Promise((ok) => cv.toBlob(ok)); await fetch(`/save/${q.get('name') || 'compare'}-mr.png`, { method: 'POST', body: blob }); };
window.cmp = { world, view, st, push, ref, cv, get snap() { return snap; }, get last() { return last; },
  step(sec) { world.advance(sec, 1e9); return push(); }, tab(t) { apply(`tab:${t}`); mirrorToRef(`tab:${t}`); }, press(id) { apply(id); mirrorToRef(id); },
  dump(sels) { const d = ref.contentDocument, out = {}; for (const s of sels) out[s] = [...d.querySelectorAll(s)].slice(0, 12).map((e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map((v) => Math.round(v * 10) / 10).join(','); }); return out; },
  refScroll(y) { mirroring = true; ref.contentDocument.querySelector('main').scrollTop = y; mirroring = false; st.scroll = y; dirty = true; } };

// ---- the loop: 4 Hz at rest, at once after a change, 30 Hz while something moves
let lastWorld = performance.now();
function frame(now) {
  const dt = now - lastWorld; lastWorld = now;
  if (run.checked && dt < 500) { world.advance(dt / 1000 * 60, 8); if (now - lastPush > 1000) { lastPush = now; push(); } }
  watch(now);
  if (!snap) return;
  if (!(dirty ? now - drawnAt >= 16 : now - drawnAt >= (view.animating() ? 33 : 250))) return;
  drawnAt = now; dirty = false;
  last = view.draw(g, snap, st, now);
  const m = ref.contentDocument && ref.contentDocument.querySelector('main');
  $('#info').textContent = `content ${last.height.toFixed(1)} px · scroll ${st.scroll.toFixed(0)} · ref scrollHeight ${m ? m.scrollHeight : '-'}`;
}
const loop = (now) => { frame(now); requestAnimationFrame(loop); };
requestAnimationFrame(loop);
setInterval(() => frame(performance.now()), 50);       // (a hidden page gets no animation frames)
window.cmp.redraw = () => { dirty = true; drawnAt = -1e9; frame(performance.now()); };
