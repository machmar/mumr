// What a tap on the phone's screen does, as the simulator app's own handlers do it (appui/ui.js), without a DOM. ONE function for the page (app.js) and the compare page.
//   press(id, st, snap) -> { patch, cmd, lang, wiki }   id: the box id canvas.js made (tab:x, filter:x, feed:clear, feed:undo, sp:x, sheet:close, sheet:wiki, lang:xx, cmd:..., fat:x);
//   st: the phone's shared state { tab, filter, cleared, undo, seen, bird, fat, fan, scroll }; patch: the fields it changes; cmd: what to ask the host (world.act('phonecmd')); lang: set the bird-name language
import { visibleNotes } from './model.js';
export function press(id, st, snap) {
  const [k, v, w] = String(id).split(':'), out = { patch: {} };
  const notes = snap && snap.notes ? snap.notes : [];
  if (k === 'tab') { out.patch = { tab: v, scroll: 0, fscroll: 0 }; if (v === 'feed' && notes.length) out.patch.seen = notes[0].id; if (v === 'feed' && !notes.length) out.patch.seen = 0; }
  else if (k === 'filter') out.patch = { filter: v, scroll: 0 };
  else if (k === 'feed' && v === 'clear') { if (snap && visibleNotes(snap, st.cleared).length) out.patch = { undo: st.cleared || 0, cleared: notes[0].id }; }
  else if (k === 'feed' && v === 'undo') out.patch = { cleared: st.undo || 0, undo: null };
  else if (k === 'sp') out.patch = { bird: v };
  else if (k === 'sheet' && v === 'close') out.patch = { bird: null };
  else if (k === 'sheet' && v === 'wiki') out.wiki = st.bird;
  else if (k === 'lang') out.lang = v;
  else if (k === 'fat') out.patch = { fat: v };
  else if (k === 'cmd') {
    if (v === 'limit80') out.cmd = { type: 'limit80', on: w === 'on' };
    else if (v === 'fan') { out.cmd = { type: 'fan', v: Number(w) }; out.patch = { fan: w }; }
    else if (v === 'tare') out.cmd = { type: 'tare', ch: Number(w) };
    else if (v === 'cleaned') out.cmd = { type: 'cleaned' };
  }
  return out;
}
// the bird's Wikipedia page (the app's wikiUrl)
export function wikiUrl(L, id, lang) {
  const w = L.WIKI && L.WIKI[id], cz = lang === 'cz', sp = L.SPECIES_BY_ID[id] || { la: id };
  const title = w ? w[cz ? 1 : 0] : sp.la;
  return `https://${cz ? 'cs' : 'en'}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`;
}
