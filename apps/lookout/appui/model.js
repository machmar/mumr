// The phone app's plain logic, shared by the drawing (canvas.js), the page (draw/phone3d.js) and the tests: what the simulator's app (appui/ui.js) does in the DOM, without the DOM.
//   No THREE, no DOM, no canvas. Everything that depends on time takes `now` (wall ms).
//   tr, fmtT, dayLabel, visibleNotes, groupNotes, histBins, badgeCount, wrapWords, flexShrink, ease, Singing, Notes, Fades, snackOf
export const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
export const fmtT = (t) => { const s = ((t % 86400) + 86400) % 86400; return `${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}`; };
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
// CSS cubic-bezier(x1, y1, x2, y2) as a function of time 0..1 (the keywords: ease .25 .1 .25 1; the app's own .2 .8 .2 1)
export function bezier(x1, y1, x2, y2) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx, cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  return (x) => {
    if (x <= 0) return 0; if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 8; i++) { const e = ((ax * t + bx) * t + cx) * t - x; if (Math.abs(e) < 1e-5) break; const d = (3 * ax * t + 2 * bx) * t + cx; if (Math.abs(d) < 1e-6) break; t -= e / d; }
    t = clamp(t, 0, 1);
    return ((ay * t + by) * t + cy) * t;
  };
}
export const ease = bezier(0.25, 0.1, 0.25, 1), easeApp = bezier(0.2, 0.8, 0.2, 1);

/* a species' name (the app's name(), other()) and the translation of bird names inside sentences the app wrote */
export function namer(L, lang) {
  const SP = (id) => L.SPECIES_BY_ID[id] || { en: id === 'squirrel' ? 'Squirrel' : id, cz: id === 'squirrel' ? 'veverka' : id, la: '' };
  const ALL = [...L.SPECIES, ...L.HEARD_ONLY].sort((a, b) => b.en.length - a.en.length);
  const tr = (text) => {
    if (lang !== 'cz' || !text) return text;
    let s = text;
    for (const sp of ALL) s = s.split(sp.en).join(cap(sp.cz)).split(sp.en.toLowerCase()).join(sp.cz);
    return s;
  };
  return { SP, tr, name: (id) => (lang === 'cz' ? cap(SP(id).cz) : SP(id).en), other: (id) => (lang === 'cz' ? SP(id).en : cap(SP(id).cz)) };
}

export function dayLabel(snap, t) {
  const d = Math.floor(t / 86400), today = Math.floor(snap.t / 86400);
  if (d === today) return 'Today'; if (d === today - 1) return 'Yesterday';
  const dt = new Date(Date.parse(snap.date + 'T00:00:00Z') - (today - d) * 86400000);
  return dt.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'UTC' });
}
export const LEVELS = { all: null, food: ['food'], alarm: ['alarm'], sound: ['sound'], device: ['device', 'info'] };
export const FILTERS = [['all', 'All'], ['food', 'Food'], ['alarm', 'Alarms'], ['sound', 'Sounds'], ['device', 'Device']];
export const visibleNotes = (s, cleared) => s.notes.filter((n) => !(cleared && n.id <= cleared));
export const countOf = (all, f) => { const lv = LEVELS[f]; return lv ? all.filter((n) => lv.includes(n.level)).length : all.length; };
export function groupNotes(list, limit = 60) {
  const groups = [];
  for (const n of list.slice(0, limit)) { const d = Math.floor(n.t / 86400); let g = groups[groups.length - 1]; if (!g || g.d !== d) groups.push((g = { d, notes: [] })); g.notes.push(n); }
  return groups;
}
// the Feed tab's badge: the notes newer than the last one seen, not counting the cleared ones; '9+' above nine; '' when none or when the Feed is the open tab
export function badgeCount(s, seen, cleared, tab) {
  if (tab === 'feed') return '';
  const n0 = s.notes[0] ? s.notes[0].id : 0;
  if (!(n0 > seen)) return '';
  const k = visibleNotes(s, cleared).filter((n) => n.id > seen).length;
  return k ? (k > 9 ? '9+' : String(k)) : '';
}
// the mass histogram of a species row (the app's hist())
export function histBins(x, n = 14) {
  if (!x.masses || x.masses.length < 5) return null;
  const lo = x.typical * 0.8, hi = x.typical * 1.25, bins = new Array(n).fill(0);
  for (const m of x.masses) { const k = Math.floor((m - lo) / (hi - lo) * n); if (k >= 0 && k < n) bins[k]++; }
  return bins;
}

/* CSS text wrapping: greedy, at spaces; `measure(text)` -> width. Words longer than the line are left whole (overflow), as the browser does. */
export function wrapWords(measure, text, maxW) {
  const out = []; let line = '';
  for (const w of String(text).split(' ')) {
    const t = line ? `${line} ${w}` : w;
    if (line && measure(t) > maxW) { out.push(line); line = w; } else line = t;
  }
  out.push(line);
  return out;
}
/* A flex row whose items do not fit: each shrinks in proportion to its own width (flex-shrink 1) but not below its min-content width. widths/mins in px, W the container, gap between items. */
export function flexShrink(widths, mins, W, gap = 0) {
  const w = widths.slice(), frozen = w.map(() => false);
  const room = W - gap * (w.length - 1);
  for (let it = 0; it < w.length; it++) {
    const used = w.reduce((a, b) => a + b, 0);
    if (used <= room + 1e-6) break;
    const free = used - room; let basis = 0; w.forEach((x, i) => { if (!frozen[i]) basis += widths[i]; });
    if (basis <= 0) break;
    let again = false;
    w.forEach((x, i) => { if (frozen[i]) return; const nx = x - free * (widths[i] / basis); if (nx < mins[i]) { w[i] = mins[i]; frozen[i] = true; again = true; } else w[i] = nx; });
    if (!again) break;
  }
  return w;
}

/* The command snack: its text and whether it is the green kind. status: { state: 'sending' | 'confirmed' | 'noanswer', label } (the host's pstatus). */
export function snackOf(status) {
  if (!status || !status.state) return null;
  const l = status.label || '';
  if (status.state === 'confirmed') return { text: `Feeder confirmed: ${l}`, ok: true };
  if (status.state === 'noanswer') return { text: `No answer from the feeder: ${l}`, ok: false };
  return { text: `Sending to the feeder: ${l}…`, ok: false };
}
// the button a command label belongs to (the host's LABEL table), so that the page can show "sent" and "busy" on it
export function buttonOfLabel(label) {
  let m;
  if (label === 'battery care on') return 'cmd:limit80:on'; if (label === 'battery care off') return 'cmd:limit80:off';
  if (label === 'fan auto') return 'cmd:fan:-1'; if (label === 'fan on') return 'cmd:fan:1'; if (label === 'fan off') return 'cmd:fan:0';
  if (label === 'tray cleaned') return 'cmd:cleaned';
  if ((m = /^perch (\d) zeroed$/.exec(label || ''))) return `cmd:tare:${m[1]}`;
  return null;
}

/* Values that ease towards a target over `ms` (a CSS transition on background-color and the like). */
export class Fades {
  constructor(ms = 200) { this.ms = ms; this.m = new Map(); }
  // the value (0..1) of `id` now, heading for `target`
  at(id, target, now) {
    let f = this.m.get(id);
    if (!f) { f = { v: target, from: target, to: target, at: now }; this.m.set(id, f); return target; }
    if (f.to !== target) { f.from = this.value(f, now); f.to = target; f.at = now; }
    return this.value(f, now);
  }
  value(f, now) { const u = clamp((now - f.at) / this.ms, 0, 1); return f.from + (f.to - f.from) * ease(u); }
  get busy() { return this._busy; }
  settled(now) { for (const f of this.m.values()) if (now - f.at < this.ms && f.from !== f.to) return false; return true; }
}

/* A list of notes kept in step with the snapshot as the app's syncNotes does: a note that is new to the list (or comes back to it) pops in over 300 ms. */
export class Notes {
  constructor() { this.born = new Map(); }
  // ids: the notes the list `key` shows now; a language change empties the list first (the app's el._lang). Call it whenever the list is drawn (the app syncs only the tab that is open).
  sync(key, ids, lang, now) {
    let m = this.born.get(key);
    if (!m || m.lang !== lang) { m = new Map(); m.lang = lang; this.born.set(key, m); }
    const keep = new Set(ids);
    for (const id of ids) if (!m.has(id)) m.set(id, now);
    for (const id of m.keys()) if (!keep.has(id)) m.delete(id);
  }
  // 0..1 of the pop (1 when finished or unknown)
  pop(key, id, now) { const m = this.born.get(key), b = m && m.get(id); return b === undefined ? 1 : ease(clamp((now - b) / 300, 0, 1)); }
  animating(now) { for (const m of this.born.values()) for (const b of m.values()) if (now - b < 300) return true; return false; }
}

/* "Singing now": the app's syncSinging without the DOM. One row per species, the latest heard on top; a row stays SING_HOLD sim seconds after the bird's last detection
   (and at least SING_MIN_MS on screen), then folds away; a bird heard again moves up; rows slide (FLIP) when they change places, open when added (320 ms), fold in 300 ms. */
export const SING_HOLD = 15, SING_MIN_MS = 2500, SING_MAX = 6, ROW_H = 36, SLIDE_MS = 320, IN_MS = 320, OUT_MS = 300;
export class Singing {
  constructor() { this.rows = new Map(); this.order = []; this.ever = false; this.snapT = null; }     // order: the DOM order of the rows (live ones and folding ones)
  // the row's height now: opening, full, or folding
  height(r, now) {
    if (r.out) return ROW_H * (1 - ease(clamp((now - r.outAt) / OUT_MS, 0, 1)));
    if (now - r.inAt < IN_MS) return ROW_H * easeIn(clamp((now - r.inAt) / IN_MS, 0, 1));
    return ROW_H;
  }
  alpha(r, now) { if (r.out) return 1 - ease(clamp((now - r.outAt) / OUT_MS, 0, 1)); return now - r.inAt < IN_MS ? easeIn(clamp((now - r.inAt) / IN_MS, 0, 1)) : 1; }
  // the flow top of each row now (cumulative heights), written into r.flow
  flow(now) { let y = 0; for (const r of this.order) { r.flow = y; y += this.height(r, now); } return y; }
  // sync with a snapshot: `s.sounds` ([{ sp, t, type }]), `s.t`
  sync(s, now) {
    this.snapT = s.t;
    const latest = new Map();
    for (const x of s.sounds) if (!latest.has(x.sp) || x.t > latest.get(x.sp).t) latest.set(x.sp, x);
    const rows = this.rows;
    for (const [sp, x] of latest) {
      const age = s.t - x.t;
      let r = rows.get(sp);
      if (age > SING_HOLD && !(r && r.t === x.t && now - r.wall < SING_MIN_MS)) continue;
      if (!r) { r = { sp, t: -1, wall: 0, type: x.type, age, out: false, outAt: 0, foldT: 0, inAt: now, off: 0, offAt: 0, flow: 0, gone: false }; rows.set(sp, r); }
      if (r.t !== x.t) { r.t = x.t; r.wall = now; }
      r.type = x.type; r.age = age;
    }
    const fold = (sp, r) => { r.out = true; r.foldT = r.t; r.outAt = now; };
    for (const [sp, r] of rows) {
      const x = latest.get(sp), fresh = x && (s.t - x.t <= SING_HOLD || now - r.wall < SING_MIN_MS);
      if (!fresh && !r.out) fold(sp, r);
      else if (fresh && r.out && r.t > r.foldT) { r.out = false; }
    }
    const live = [...rows.values()].filter((r) => !r.out).sort((a, b) => b.t - a.t);
    for (const r of live.slice(SING_MAX)) fold(r.sp, r);
    const want = live.slice(0, SING_MAX);
    // FLIP: where each row is drawn now, then the new order, then each slides from the old place
    const before = new Map(); this.flow(now); for (const r of this.order) before.set(r, r.flow + this.offset(r, now));
    this.order = this.order.filter((r) => rows.get(r.sp) === r && !r.gone);
    for (const r of want) if (!this.order.includes(r)) this.order.push(r);
    want.forEach((r, i) => {                                         // folding rows stay where they are; the live ones are put in order around them
      const cur = this.order.filter((c) => !c.out);
      if (cur[i] !== r) { this.order.splice(this.order.indexOf(r), 1); const ref = cur[i]; this.order.splice(ref ? this.order.indexOf(ref) : this.order.length, 0, r); }
    });
    this.flow(now);
    for (const r of this.order) { const b = before.get(r); if (b === undefined) continue; const dy = b - r.flow; if (Math.abs(dy) >= 1) { r.off = dy; r.offAt = now; } }
    if (want.length) this.ever = true;
  }
  offset(r, now) { return r.off * (1 - easeApp(clamp((now - r.offAt) / SLIDE_MS, 0, 1))); }
  // drop the rows that have finished folding (call each draw)
  prune(now) {
    for (const r of this.order) if (r.out && now - r.outAt >= OUT_MS + 20) { r.gone = true; if (this.rows.get(r.sp) === r) this.rows.delete(r.sp); }
    if (this.order.some((r) => r.gone)) this.order = this.order.filter((r) => !r.gone);
  }
  empty() { return !this.order.length; }
  emptyText() { return this.ever || this.rows.size ? 'Nobody singing right now.' : 'Listening…'; }
  animating(now) { for (const r of this.order) if (r.out || now - r.inAt < IN_MS || now - r.offAt < SLIDE_MS) return true; return false; }
}
const easeIn = bezier(0.25, 0.1, 0.25, 1);                              // (the "ease" keyframes of singIn)

// everything the drawing keeps between frames (one per page): the singing rows, the pop of new notes, the eased colours, the talk bar, the camera badge text
export const createModel = () => ({ notes: new Notes(), sing: new Singing(), fades: new Fades(200), bar: {}, camAge: 'LIVE' });
