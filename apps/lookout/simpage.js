// The desktop simulator's page (sim.html): the simulator's own markup and style (sim/index.html, copied by tools/sync-core.js) with its controls kept, and the MUMR PC view (view.js) behind it in
// place of the 3D garden. This glue maps the page's own ids and data attributes to what the MR app has: the RemoteWorld mirror (view.sim) for the header and the dock (view/panels.js, unchanged,
// on live canvases), ops.js and the host's one door for every button (the World panel's ops), phone.js (visible) for the phone column, /lan.json for the QR card. It joins as a PLAYER (a viewer cannot
// ask the host) and draws no hands.
// shortcut: that player counts as a person to the other pages (the engine has no 'not a person' flag): they may show it as a player without a line-up; when it matters, a role for pages that only look and ask.
// shortcut: the camera inset is dropped (the phone camera picture is the Phone camera view and the phone's Live tab); the truth labels are the PC view's 3D tags.
import { createPhoneApp } from './phone.js';
import { createSound } from './sound3d.js';
import * as THREE from 'three';

const M = window.MUMR, K = window.LK, L = window.Lookout;
const html = await (await fetch('sim/index.html')).text();
const style = document.createElement('style'); style.textContent = /<style>([\s\S]*?)<\/style>/.exec(html)[1]; document.head.appendChild(style);
const body = /<body>([\s\S]*?)<script/.exec(html)[1].replace('<canvas id="gl"></canvas><canvas id="ov"></canvas>', '').replace(/<div id="loading">[\s\S]*?<\/div>/, '').replace(/<iframe id="phone"[^>]*><\/iframe>/, '').replace(/<button class="btn on" id="tPip"[^>]*>[^<]*<\/button>/, '');
document.getElementById('ui').innerHTML = body;
const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
await new Promise((ok) => { const t = setInterval(() => { if (window.view && window.view.sim) { clearInterval(t); ok(); } }, 100); });
const V = window.view, sim = V.sim, feedDoc = () => V.feed.session.doc;

// ---- a player's session, for asking the host (the same as phone-page.js)
const info = await fetch('/info').then((r) => r.json()).catch(() => ({ build: 0 }));
const link = M.link.connect(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`, { build: info.build, name: 'Simulator page' });
const S = new M.session.Session(link, { game: K.GAME, player: K.PLAYER, actions: K.ACTIONS, press: K.press, kinds: K.KINDS });
link.onBin = () => {};
const op = (o) => S.request('lookout:simhost', o);
const act = (kind, arg) => op({ op: 'act', kind, arg });
const sound = createSound(L, THREE);
const toast = (cls, head, text) => { const t = document.createElement('div'); t.className = `toast glass ${cls}`; t.innerHTML = `<b>${head}</b>${text}`; const box = $('#toasts'); box.prepend(t); while (box.children.length > 4) box.lastChild.remove(); setTimeout(() => t.remove(), 6500); };

// ---- the phone column: the real app, its own tab and scroll
const phoneApp = createPhoneApp({ L, K, sim, visible: true, mount: $('.bezel'), request: op, emit: () => {}, me: () => null, serverNow: () => S.serverNow(), getDoc: feedDoc });

// ---- controls (each is the op the simulator's own page sends)
const scn = $('#scenario');
for (const [k, s] of Object.entries(L.SCENARIOS)) { const o = document.createElement('option'); o.value = k; o.textContent = s.name; scn.appendChild(o); }
scn.onchange = () => op({ op: 'scenario', key: scn.value });
$$('#speed button').forEach((b) => (b.onclick = () => op({ op: 'speed', s: +b.dataset.s })));
document.addEventListener('keydown', (e) => { if (e.code === 'Space' && e.target === document.body) { e.preventDefault(); op({ op: 'speed', s: sim.speed ? 0 : 1 }); } });
$('#jump').onchange = (e) => { const v = e.target.value; e.target.value = ''; if (v) op({ op: 'jump', v }); };
const wp = $('#worldPanel');
$('#worldBtn').onclick = () => { const on = !wp.classList.contains('on'); wp.classList.toggle('on', on); $('#worldBtn').classList.toggle('on', on); $('#worldBtn').setAttribute('aria-expanded', on); };
$('#phoneBtn').onclick = () => { const c = $('#linkCard'); c.scrollIntoView({ behavior: 'smooth' }); c.animate([{ boxShadow: '0 0 0 3px var(--tit)' }, { boxShadow: '0 0 0 0 transparent' }], { duration: 1200 }); };
$('#presets').innerHTML = L.POP_PRESETS.map((p) => `<button data-p="${p.id}">${p.name}</button>`).join('');
$$('#presets button').forEach((b) => (b.onclick = () => op({ op: 'preset', id: b.dataset.p })));
let sliding = 0;
$('#rPop').oninput = (e) => { sliding = performance.now(); act('population', +e.target.value); };
$('#rRate').oninput = (e) => { sliding = performance.now(); act('rate', +e.target.value); };
$$('#evSeg button').forEach((b) => (b.onclick = () => act('events', +b.dataset.e)));
$$('#langSeg button').forEach((b) => (b.onclick = () => { op({ op: 'set', lang: b.dataset.l }); S.setGame('lang', b.dataset.l); }));
$('#resetBtn').onclick = () => { if (confirm(`Start a new ${sim.scenarioName} world? This scenario's history is set aside (kept as an .old.json file).`)) op({ op: 'reset' }); };
const toggle = (id, fn) => { const b = $(id); b.onclick = () => { const on = !b.classList.contains('on'); b.classList.toggle('on', on); fn(on, b); }; };
toggle('#tXray', (on) => S.setGame('xray', on));
toggle('#tTruth', (on) => S.setGame('truth', on)); $('#tTruth').classList.toggle('on', !!S.game('truth'));
toggle('#tSound', (on, b) => { if (on && sound.start()) b.textContent = 'Sound on'; else { sound.stop(); b.textContent = 'Sound off'; b.classList.remove('on'); } });
const FLAGS = { baffle: '#baffleBtn', unplug: '#unplugBtn', powercut: '#cutBtn' };
const SAY = { refill: 'You fill the hopper', clean: 'You scrub the tray', wipe: 'You wipe the camera window', hawk: 'A sparrowhawk is coming', cat: 'A cat walks into the garden', squirrel: 'A squirrel heads for the pole', shoo: 'You clap your hands', rain: 'A rain shower', snow: 'Snow starts' };
$$('.actions [data-a]').forEach((b) => (b.onclick = () => {
  const a = b.dataset.a; b.classList.remove('sent'); void b.offsetWidth; b.classList.add('sent');
  if (a in FLAGS) { const on = !sim.flags[a === 'unplug' ? 'unplug' : a]; act(a, on); toast('truth', 'You', `${b.textContent}: ${on ? 'on' : 'off'}`); return; }
  act(a); toast('truth', 'You', SAY[a] || a);
}));
// the views: the PC view's camera, from the simulator's own presets (house frame, through the feeder's group)
const PRESETS = { garden: [[3.2, 2.4, 4.6], [0, 1.3, 0]], close: [[0.32, 1.66, 0.62], [0, L.POLE_H + 0.1, -0.02]], tree: [[-1.2, 2.6, 2.4], [-1.6, 2.0, -0.6]] };
const setView = (v) => {
  $$('#views button').forEach((x) => x.classList.toggle('on', x.dataset.v === v));
  const f = V.lookout.feeder, cam = V.camera; f.updateMatrixWorld(true);
  if (v === 'phone') { const c = V.lookout.camshot.cam, p = c.getWorldPosition(new THREE.Vector3()), d = c.getWorldDirection(new THREE.Vector3()); cam.position.copy(p); V.orbit.target.copy(p).addScaledVector(d, 0.6); cam.fov = 62; }
  else { const [a, t] = PRESETS[v]; cam.position.copy(f.localToWorld(new THREE.Vector3(...a))); V.orbit.target.copy(f.localToWorld(new THREE.Vector3(...t))); cam.fov = 46; }
  cam.updateProjectionMatrix(); V.orbit.update();
};
$$('#views button').forEach((b) => (b.onclick = () => setView(b.dataset.v)));
setTimeout(() => setView('close'), 800);
// the dock
let pane = 'scales';
const setPane = (p) => { pane = p; $$('.tabs button').forEach((x) => x.classList.toggle('on', x.dataset.p === p)); $$('.pane').forEach((x) => x.classList.toggle('on', x.id === 'p-' + p)); };
$$('.tabs button').forEach((b) => (b.onclick = () => setPane(b.dataset.p)));
const drawDock = () => {
  const w = sim.world, truth = !!(feedDoc().game || {}).truth;
  if (pane === 'scales') L.drawScales($('#cScales'), $('#sScales'), w); if (pane === 'sound') L.drawSound($('#cSound'), $('#sSound'), w, truth);
  if (pane === 'bay') L.drawBay($('#cBay'), $('#sBay'), w); if (pane === 'seed') L.drawSeed($('#cSeed'), $('#sSeed'), w);
  if (pane === 'valid') L.drawValid($('#vValid'), w); if (pane === 'log') L.drawLog($('#vLog'), w);
};
// the QR card
fetch('/lan.json').then((r) => r.json()).then((j) => {
  const url = `${location.protocol}//${j.ips[0]}:${location.port}/phone.html`;
  $('#lanUrl').textContent = url; $('#linkText').textContent = `Scan with a phone on the same Wi-Fi${location.protocol === 'http:' ? ' (plain http serves this PC only: start without desktop mode for phones)' : ''}. It shows the same app, live.`;
  const q = $('#qr'); q.textContent = ''; if (window.QRCode) new QRCode(q, { text: url, width: 100, height: 100, colorDark: '#0f1714', colorLight: '#ffffff', correctLevel: QRCode.CorrectLevel.M }); else q.textContent = url;
}).catch(() => {});

// ---- the loop: a timer, so that a hidden page goes on (only the 3D drawing stops), as the simulator's own page does
const wxIcon = (w) => (w.precip === 'snow' ? '❄' : w.precip === 'rain' ? '☂' : w.sunElev < -2 ? '☾' : w.cloud > 0.6 ? '☁' : '☀');
let lastNote = 0, lastFeed = 0, lastEv = 0, dockAt = 0, first = true;
const evText = { hawk: 'A sparrowhawk sweeps past the feeder', cat: 'A cat sits down under the feeder', squirrel: 'A squirrel is going for the feeder', 'squirrel-left': 'The squirrel leaves', 'squirrel-baffled': 'The baffle stopped the squirrel', flock: 'A sparrow flock arrives' };
setInterval(() => {
  const w = sim.world; if (!w || !w.cur) return;
  const doc = feedDoc(), now = performance.now(), wx = w.weather(), d = w.wx.dateOf(w.t), s = ((w.t % 86400) + 86400) % 86400, st = sim.settings || {};
  sound.listen(V.camera); sound.frame(sim, V.lookout.feeder, wx, w.t);
  phoneApp.update(doc, S.serverNow(), now);
  $('#clock').textContent = `${L.fmtT(w.t)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  $('#date').textContent = `Day ${Math.floor(w.t / 86400) + 1} · ${d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}`;
  $('#wx').textContent = `${wxIcon(wx)} ${wx.temp.toFixed(1)} °C · wind ${wx.wind.toFixed(1)} m/s${wx.precip ? ' · ' + wx.precip : ''}`;
  $('#sunchip').textContent = `sunrise ${L.fmtT(wx.rise * 3600)} · sunset ${L.fmtT(wx.set * 3600)} · tonight ${wx.tminNext} °C`;
  const b = w.bay.status();
  $('#phoneState').textContent = b.phoneOn ? `phone in the bay · ${b.soc.toFixed(0)} %${b.charging ? ' charging' : ''} · bay ${b.bay.toFixed(1)} °C` : 'phone in the bay is off (battery empty)';
  $$('#speed button').forEach((x) => x.classList.toggle('on', +x.dataset.s === sim.speed));
  if (scn.value !== sim.scenario) scn.value = sim.scenario;
  $$('#presets button').forEach((x) => x.classList.toggle('on', x.dataset.p === st.preset));
  if (now - sliding > 800) { $('#rPop').value = st.pop ?? 1; $('#rRate').value = st.rate ?? 1; }
  $('#vPop').textContent = `${w.nature.birds.length} birds`; $('#vRate').textContent = `×${(+$('#rRate').value).toFixed(2)}`;
  $$('#evSeg button').forEach((x) => x.classList.toggle('on', +x.dataset.e === st.events));
  $$('#langSeg button').forEach((x) => x.classList.toggle('on', x.dataset.l === ((doc.game || {}).lang || st.lang)));
  for (const [k, id] of Object.entries(FLAGS)) $(id).classList.toggle('hot', !!sim.flags[k]);
  $('#worldWhere').textContent = 'It runs in the simulator host of the MUMR server, also when no page is open, and is saved there every 30 s.';
  $('#dockNote').textContent = sim.ff ? `Fast-forward… ${L.fmtT(w.t)}` : '';
  // toasts: what really happened, and what the phone says
  const quiet = sim.speed > 600, n = w.app.notes && w.app.notes[0];
  for (const e of w.nature.events) if (e.t > lastEv) { if (!first && evText[e.kind] && !quiet) toast('truth', 'In the garden', evText[e.kind]); lastEv = e.t; }
  if (n && n.id !== lastNote) { if (lastNote && !quiet) toast(n.level, 'Phone · ' + n.title, n.text.length > 120 ? n.text.slice(0, 117) + '…' : n.text); lastNote = n.id; }
  first = false;
  if (now - dockAt > 220) { dockAt = now; try { drawDock(); } catch (e) { /* a panel that cannot draw yet */ } }
}, 200);
window.simpage = { op, S, phoneApp, setView, setPane };
