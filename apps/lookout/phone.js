// The 15" phone's screen is the simulator's OWN phone app (DESIGN.md 17): Project4's app.html + appui/ui.js, copied unchanged by tools/sync-core.js into appui/ref/, run in embed mode in a
// hidden 360 x 780 same-origin iframe on EVERY page, fed the snapshots the host relays (as the simulator's view/main.js feeds its phone frame), its commands going to the simulator as
// { op: 'act', kind: 'phonecmd' } (as serve.py does). The iframe's document is rasterised onto the phone's screen texture (an SVG foreignObject image, at most 4 Hz and after a touch).
// What a finger does is a shared Document event, `ptap` { n, kind: tap | scroll, x, y, dy, by }, that every page replays into its own iframe (elementFromPoint + click, or scrollTop),
// so every page shows the same screen. Only the page whose player touched forwards the command the app then sends (`by`). ui.js is not edited: the iframe's document is written by this
// module with a <base>, a ?embed query (history.replaceState), a localStorage that is the Document's `pstore` (language, the cleared notes) and the bundled fonts inlined.
//   its fetches (api/photos for the bird sheet's gallery) are answered 404 by the server and the app takes that quietly: the gallery stays empty (the simulator's server keeps those photos).
import { loadFontCss, createStill } from './still.js';
import { heavy } from './heavy.js';

const W = 360, H = 780, SCALE = 1.5;                  // (a 15" phone 1 m away is about 200 headset pixels wide: 540 px is plenty, and a quarter less to raster and upload than 720)
export function createPhoneApp({ L, K, sim, request, emit, me, serverNow, getDoc, life = () => {}, visible = false, mount = null }) {
  const canvas = Object.assign(document.createElement('canvas'), { width: W * SCALE, height: H * SCALE }), g = canvas.getContext('2d');
  g.fillStyle = '#10201a'; g.fillRect(0, 0, canvas.width, canvas.height);
  const A = { canvas, lay: { w: W, h: H, buttons: [] }, drawn: 0, ready: false, stats: { rasters: 0, ms: 0, worst: 0, scanMs: 0, bytes: 0, errors: 0, taps: 0, scrolls: 0, last: 0 } };
  let frame = null, win = null, doc = null, building = false, fontCss = '', still = null;
  let lastSnap = null, lastImg = null, lastLang = null, lastSeq = 0, born = -1, rasterAt = -1e9, dirty = true, hot = 0, busy = false, fwdUntil = 0, nEmit = 0;
  const targets = new Map();                                   // button id -> [x, y] in the app's px (where a tap on it goes)

  // the Document's pstore as the iframe's localStorage (what the app keeps: language, the cleared notes). Reads at once, writes go to everybody.
  window.__lkStore = {
    get: (k) => { const v = (getDoc().pstore || {})[k]; return v === undefined ? null : v; },
    set: (k, v) => { const cur = getDoc().pstore || {}; if (cur[k] !== String(v) && emit) emit({ k: 'pstore', kv: Object.assign({}, cur, { [k]: String(v) }) }); },
  };
  const SHIM = `<script>(function(){var P=parent.__lkStore;history.replaceState(null,'','?embed=1');var s={getItem:function(k){return P.get(k)},setItem:function(k,v){P.set(k,v)},removeItem:function(){},clear:function(){},key:function(){return null},length:0};try{Object.defineProperty(window,'localStorage',{value:s,configurable:true})}catch(e){}})()<\/script>`;

  async function build() {
    building = true;
    try {
      fontCss = await loadFontCss();
      const html = await (await fetch('appui/ref/app.html')).text();
      frame = document.createElement('iframe'); frame.setAttribute('aria-hidden', 'true'); frame.tabIndex = -1;
      frame.style.cssText = visible ? 'position:fixed;inset:0;width:100%;height:100%;border:0' : `position:fixed;left:-10000px;top:0;width:${W}px;height:${H}px;border:0;pointer-events:none`;
      if (visible && mount) { frame.style.cssText = 'width:100%;height:100%;border:0'; mount.appendChild(frame); } else document.body.appendChild(frame);
      win = frame.contentWindow; doc = win.document;
      const base = new URL('appui/ref/', location.href).href;
      doc.open(); doc.write(html.replace('<head>', `<head><base href="${base}"><style id="lk-fonts">${fontCss}</style>${SHIM}`)); doc.close();
      if (!visible) still = createStill({ win, doc, W, H, canvas, fontCss, onImg: () => { dirty = true; } });
      life(`lookout phone: the simulator's app is loading in a hidden ${W} x ${H} iframe (${(fontCss.length / 1024).toFixed(0)} KB of fonts inlined)`);
    } catch (e) { life(`lookout phone: could not start the app: ${e.message}`); }
  }
  addEventListener('message', (e) => {
    if (!frame || e.source !== win) return;
    const m = e.data || {};
    if (m.type === 'ready') { A.ready = true; lastSnap = null; lastLang = null; dirty = true; }
    if (m.type === 'cmd' && (visible || performance.now() < fwdUntil)) request({ op: 'act', kind: 'phonecmd', arg: m.cmd, from: 'embedded' });
  });

  // ---- what to draw: the host's snapshot (1 Hz) and the camera's picture, as the simulator's main page posts them to its phone frame
  function feed(d, perfMs) {
    if (!A.ready || !sim.world) return;
    const ms = d.simsnap, ci = d.camimg, lang = (d.game || {}).lang || 'en';
    if (lang !== lastLang) { lastLang = lang; win.postMessage({ type: 'lang', lang }, '*'); dirty = true; hot = perfMs + 400; }
    if (ms && (ms !== lastSnap || ci !== lastImg)) {
      lastSnap = ms; lastImg = ci;
      win.postMessage({ type: 'snap', snap: ms.snap, img: sim.world.app.online && ci ? ci.img : null }, '*'); dirty = true;
    }
  }
  // ---- a touch, replayed
  const scrollable = (el) => el.scrollHeight > el.clientHeight + 1 && /(auto|scroll)/.test(win.getComputedStyle(el).overflowY);
  function replay(t, perfMs) {
    const mine = me() !== null && t.by === me();
    if (t.kind === 'tap') {
      const el = doc.elementFromPoint(t.x, t.y);
      if (mine) fwdUntil = perfMs + 500;
      if (el) el.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true, view: win, clientX: t.x, clientY: t.y }));   // (an svg icon has no click())
      A.stats.taps++;
    } else {
      let el = doc.elementFromPoint(t.x, t.y);
      while (el && el !== doc.documentElement && !scrollable(el)) el = el.parentElement;
      if (el && el !== doc.documentElement) el.scrollTop += t.dy;
      A.stats.scrolls++;
    }
    dirty = true; hot = perfMs + 700;
  }
  // a tap or a scroll of this page's player: the event goes to everybody (this page replays it with the rest)
  // (this page replays its own touch at once, not when the server sends it back, and leaves that copy out: the finger's page answers without the round trip)
  const doneHere = new Set();
  const send = (e) => { if (!emit) return; emit(e); doneHere.add(e.n); if (doneHere.size > 64) doneHere.delete(doneHere.values().next().value); try { replay(e, performance.now()); } catch (err) { life(`lookout phone: a touch failed: ${err.message}`); } };
  A.tap = (x, y) => send({ k: 'ptap', n: ++nEmit, kind: 'tap', x, y, dy: 0, at: serverNow(), by: me() });
  A.press = (id) => { const t = targets.get(id); if (t) A.tap(t[0], t[1]); };
  A.scroll = (x, y, dy) => send({ k: 'ptap', n: ++nEmit, kind: 'scroll', x, y, dy, at: serverNow(), by: me() });

  // ---- the buttons the engine presses: every clickable element of the app that is on the screen and not covered (cursor-agnostic: a handler set by the app, or a button or a link)
  const TAGS = new Set(['BUTTON', 'A', 'SELECT', 'INPUT', 'SUMMARY', 'LABEL']);
  function scan() {
    const t0 = performance.now(), out = [], tg = new Map(), body = doc.body;
    if (!body) return;
    const all = body.querySelectorAll('*');
    for (let i = 0; i < all.length && out.length < 140; i++) {
      const el = all[i];
      if (!(TAGS.has(el.tagName) || typeof el.onclick === 'function')) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 6 || r.height < 6 || r.right < 0 || r.bottom < 0 || r.left > W || r.top > H) continue;
      const cx = Math.max(1, Math.min(W - 1, r.left + r.width / 2)), cy = Math.max(1, Math.min(H - 1, r.top + r.height / 2)), hit = doc.elementFromPoint(cx, cy);
      if (!hit || !(hit === el || el.contains(hit))) continue;                       // (hidden, scrolled out, or under a sheet)
      const id = `e:${out.length}`;
      out.push({ id, x: Math.max(0, r.left), y: Math.max(0, r.top), w: Math.min(W, r.right) - Math.max(0, r.left), h: Math.min(H, r.bottom) - Math.max(0, r.top) }); tg.set(id, [cx, cy]);
    }
    targets.clear(); for (const [k, v] of tg) targets.set(k, v);
    A.lay = { w: W, h: H, buttons: out };
    A.stats.scanMs = performance.now() - t0;
  }

  async function raster(perfMs) {
    busy = true; rasterAt = perfMs; const t0 = performance.now();
    try {
      scan();
      A.stats.bytes = await still.draw(lastLang || 'en');
      A.drawn++;
      const ms = performance.now() - t0; A.stats.rasters++; A.stats.ms += ms; A.stats.worst = Math.max(A.stats.worst, ms); A.stats.last = ms;
    } catch (e) { A.stats.errors++; if (A.stats.errors < 4) life(`lookout phone: rasterising failed: ${e.message}`); }
    busy = false;
  }

  // doc: the Document; serverMs: the server's time; perfMs: this page's clock. Every frame.
  A.update = (d, serverMs, perfMs) => {
    if (!frame) { if (!building && d.simsnap && sim.world) build(); return; }
    if (!doc.body || !win.document.getElementById('title')) return;                           // (still loading)
    if (born < 0) born = perfMs;
    feed(d, perfMs);
    if (visible) return;
    for (const t of d.ptaps || []) {
      if (t.seq <= lastSeq) continue;
      lastSeq = t.seq;
      if (t.by !== null && t.by === me() && doneHere.has(t.n)) continue;                          // (replayed when it was made)
      if (perfMs - born < 1500 && serverMs - t.at > 5000) continue;                          // (a touch that was there before this page came is not replayed)
      try { replay(t, perfMs); } catch (e) { life(`lookout phone: a touch failed: ${e.message}`); }
    }
    if (!A.paused && !busy && (dirty || perfMs < hot) && perfMs - rasterAt >= (perfMs < hot ? 250 : 1000) && (perfMs < hot || heavy.ok(perfMs))) { dirty = false; heavy.mark(perfMs); raster(perfMs); }      // (1 Hz is the app's own pace: its snapshot and the camera)
  };
  return A;
}
