// The instrument dock (DESIGN.md 17): the simulator's view/panels.js (Scales, Sound, Bay & power, Seed, Truth vs app, World log) drawn UNCHANGED, fed from the page's RemoteWorld as view/main.js does,
// in a hidden iframe built from the simulator's own index.html (its style and its #dock markup, copied by tools/sync-core.js to sim/index.html), rasterised onto a board's texture
// (still.js) at most twice a second. Which tab is shown is the Document's `dtab` (the board's tab buttons are the dock's own, pressed with the engine's board).
// shortcut: no scrolling inside a pane (the log and the table show their newest rows), when the board needs it: a shared scroll event as phone.js has.
import { loadFontCss, createStill } from './still.js';
import { heavy } from './heavy.js';

const W = 900, H = 560, SCALE = 1.5, TABS = ['scales', 'sound', 'bay', 'seed', 'valid', 'log'];
export function createInstruments({ L, sim, life = () => {} }) {
  const canvas = Object.assign(document.createElement('canvas'), { width: W * SCALE, height: H * SCALE });
  const A = { canvas, lay: { w: W, h: H, buttons: [] }, drawn: 0, TABS };
  let doc = null, still = null, building = false, busy = false, at = -1e9;
  async function build() {
    building = true;
    try {
      const [html, fontCss] = await Promise.all([fetch('sim/index.html').then((r) => r.text()), loadFontCss()]);
      const css = /<style>([\s\S]*?)<\/style>/.exec(html)[1], dock = /<section id="dock">[\s\S]*?<\/section>/.exec(html)[0].replace('<section id="dock">', '<section id="dock" style="position:absolute;inset:0">');
      for (const m of css.matchAll(/(--[a-z0-9-]+):\s*([^;]+);/g)) document.documentElement.style.setProperty(m[1], m[2].trim());       // (panels.js reads the colours from the page's root)
      const frame = document.createElement('iframe'); frame.setAttribute('aria-hidden', 'true'); frame.tabIndex = -1;
      frame.style.cssText = `position:fixed;left:-10000px;top:0;width:${W}px;height:${H}px;border:0;pointer-events:none`;
      document.body.appendChild(frame);
      const win = frame.contentWindow; doc = win.document;
      doc.open(); doc.write(`<!doctype html><html><head><style>${css}</style><style>${fontCss}</style></head><body style="width:${W}px;height:${H}px;overflow:hidden">${dock}</body></html>`); doc.close();
      still = createStill({ win, doc, W, H, canvas, fontCss });
    } catch (e) { life(`lookout instruments: could not start: ${e.message}`); }
  }
  async function draw(d) {
    busy = true;
    try {
      const tab = TABS.includes(d.dtab) ? d.dtab : 'scales', w = sim.world, $ = (id) => doc.getElementById(id);
      for (const t of TABS) $('p-' + t).classList.toggle('on', t === tab);
      for (const b of doc.querySelectorAll('.tabs button')) b.classList.toggle('on', b.dataset.p === tab);
      const truth = !!(d.game || {}).truth;
      if (tab === 'scales') L.drawScales($('cScales'), $('sScales'), w); else if (tab === 'sound') L.drawSound($('cSound'), $('sSound'), w, truth);
      else if (tab === 'bay') L.drawBay($('cBay'), $('sBay'), w); else if (tab === 'seed') L.drawSeed($('cSeed'), $('sSeed'), w);
      else if (tab === 'valid') L.drawValid($('vValid'), w); else L.drawLog($('vLog'), w);
      await still.draw((d.game || {}).lang || 'en');
      A.lay = { w: W, h: H, buttons: [...doc.querySelectorAll('.tabs button')].map((b) => { const r = b.getBoundingClientRect(); return { id: `d:${b.dataset.p}`, x: r.left, y: r.top, w: r.width, h: r.height }; }) };
      A.drawn++;
    } catch (e) { life(`lookout instruments: ${e.message}`); }
    busy = false;
  }
  A.update = (d, perfMs) => {
    if (!doc) { if (!building && sim.world) build(); return; }
    if (!busy && sim.world && perfMs - at >= 2000 && heavy.ok(perfMs)) { at = perfMs; heavy.mark(perfMs); draw(d); }      // (its traces move slowly: every 2 s)
  };
  return A;
}
