// A real phone's page (/phone.html, the link and QR on the PC view): the simulator's own phone app, full screen, fed the relayed snapshot and the camera picture like the 15" phone, with its
// own taps and scrolls (it is a person's own phone). Its commands go to the shared world as { op: 'act', kind: 'phonecmd' } through the host's one door. It joins as a player (a viewer cannot
// ask the host for anything) and sends nothing else.
// shortcut: it takes one of the server's player slots (mumr.json max_peers 8), and has no line-up or hands, when a viewer may ask the host too.
import { createSim } from './sim.js';
import { createPhoneApp } from './phone.js';

const M = window.MUMR, K = window.LK, L = window.Lookout;
const info = await fetch('/info').then((r) => r.json()).catch(() => ({ build: 0 }));
const life = M.life.make({ name: 'Real phone' });
const link = M.link.connect(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`, { build: info.build, name: 'Phone' });
const S = new M.session.Session(link, { game: K.GAME, player: K.PLAYER, actions: K.ACTIONS, press: K.press, kinds: K.KINDS });
link.onBin = () => {};
const sim = createSim(L);
const app = createPhoneApp({ L, K, sim, visible: true, request: (op) => S.request('lookout:simhost', op), emit: () => {}, me: () => null, serverNow: () => S.serverNow(), getDoc: () => S.doc, life });
setInterval(() => { S.tick && S.tick(performance.now()); sim.update(S.doc); app.update(S.doc, S.serverNow(), performance.now()); }, 200);
setInterval(async () => { try { const i = await (await fetch('/info')).json(); if (i.build && info.build && i.build !== info.build) location.reload(); } catch (e) { /* the server is away */ } }, 3000);
life('real phone page loaded');
