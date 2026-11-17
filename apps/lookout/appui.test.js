// The phone app's plain logic (appui/model.js, press.js, camboxes.js) and a smoke test of the drawing (appui/canvas.js on a recording context): node --test "apps/lookout/*.test.js"
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const imp = (f) => import(pathToFileURL(path.join(__dirname, f)).href);
const L = require('./core/index.js');
const Cb = require('./camboxes.js');

test('wrapWords: greedy at spaces, a word longer than the line stays whole', async () => {
  const M = await imp('appui/model.js'), w = (t) => t.length * 10;
  assert.deepStrictEqual(M.wrapWords(w, 'aa bb cc dd', 50), ['aa bb', 'cc dd']);
  assert.deepStrictEqual(M.wrapWords(w, 'abcdefghij kl', 50), ['abcdefghij', 'kl']);
  assert.deepStrictEqual(M.wrapWords(w, 'one', 100), ['one']);
});

test('flexShrink: items shrink in proportion to their own width and stop at their minimum', async () => {
  const M = await imp('appui/model.js');
  assert.deepStrictEqual(M.flexShrink([100, 100], [10, 10], 300, 8), [100, 100], 'it fits: nothing changes');
  const a = M.flexShrink([150, 150], [10, 10], 208, 8); assert.ok(Math.abs(a[0] - 100) < 1e-9 && Math.abs(a[1] - 100) < 1e-9);
  const b = M.flexShrink([300, 100], [10, 90], 200, 0); assert.ok(Math.abs(b[0] + b[1] - 200) < 1e-9 && b[1] >= 90 - 1e-9, 'the small one stops at its minimum, the other takes the rest');
  assert.deepStrictEqual(M.flexShrink([100, 100], [90, 90], 100, 0), [90, 90], 'cannot go below the minimums');
});

test('the Feed: visible notes, counts, the groups of a day, the badge, the day labels', async () => {
  const M = await imp('appui/model.js'), DAY = 86400;
  const notes = [{ id: 9, t: 2 * DAY + 100, level: 'food' }, { id: 8, t: 2 * DAY + 50, level: 'info' }, { id: 7, t: DAY + 5, level: 'alarm' }, { id: 6, t: 3, level: 'sound' }];
  const s = { notes, t: 2 * DAY + 200, date: '2027-01-10' };
  assert.strictEqual(M.visibleNotes(s, 7).length, 2, 'notes up to the cleared id are gone');
  assert.strictEqual(M.countOf(notes, 'device'), 1, 'the Device filter counts device and info');
  assert.strictEqual(M.countOf(notes, 'all'), 4);
  assert.deepStrictEqual(M.groupNotes(notes).map((g) => g.notes.length), [2, 1, 1]);
  assert.strictEqual(M.dayLabel(s, 2 * DAY + 1), 'Today'); assert.strictEqual(M.dayLabel(s, DAY + 1), 'Yesterday'); assert.match(M.dayLabel(s, 3), /Sat|Fri|Sun/);
  assert.strictEqual(M.badgeCount(s, 6, 0, 'live'), '3'); assert.strictEqual(M.badgeCount(s, 6, 0, 'feed'), '', 'none while the Feed is open');
  assert.strictEqual(M.badgeCount(s, 9, 0, 'live'), '', 'nothing new'); assert.strictEqual(M.badgeCount(s, 6, 8, 'live'), '1', 'cleared notes are not counted');
  const many = { notes: Array.from({ length: 12 }, (_, i) => ({ id: 20 - i, t: 1, level: 'info' })) }; assert.strictEqual(M.badgeCount(many, 0, 0, 'live'), '9+');
});

test('histBins: needs 5 weighings; counts into 14 bins from 0.8 to 1.25 of the typical mass', async () => {
  const M = await imp('appui/model.js');
  assert.strictEqual(M.histBins({ masses: [1, 2], typical: 10 }), null);
  const b = M.histBins({ masses: [8, 10, 10, 10, 12.5, 99], typical: 10 }); assert.strictEqual(b.length, 14); assert.strictEqual(b.reduce((a, c) => a + c, 0), 4, 'the one outside is not counted, 12.5 is the top edge and falls out too');
});

test('names in the other language, also inside sentences the app wrote', async () => {
  const M = await imp('appui/model.js'), cz = M.namer(L, 'cz'), en = M.namer(L, 'en');
  assert.strictEqual(en.name('greattit'), 'Great tit'); assert.strictEqual(cz.name('greattit'), 'Sýkora koňadra'); assert.strictEqual(cz.other('greattit'), 'Great tit');
  assert.strictEqual(cz.tr('A Great tit and a great tit'), 'A Sýkora koňadra and a sýkora koňadra'); assert.strictEqual(en.tr('A Great tit'), 'A Great tit');
  assert.strictEqual(en.name('squirrel'), 'Squirrel');
});

test('the snack: text and colour of each state, and the button of each command label', async () => {
  const M = await imp('appui/model.js');
  assert.strictEqual(M.snackOf(null), null);
  assert.deepStrictEqual(M.snackOf({ state: 'sending', label: 'fan on' }), { text: 'Sending to the feeder: fan on…', ok: false });
  assert.deepStrictEqual(M.snackOf({ state: 'confirmed', label: 'fan on' }), { text: 'Feeder confirmed: fan on', ok: true });
  assert.deepStrictEqual(M.snackOf({ state: 'noanswer', label: 'fan on' }), { text: 'No answer from the feeder: fan on', ok: false });
  assert.deepStrictEqual(['battery care on', 'fan auto', 'fan off', 'tray cleaned', 'perch 3 zeroed', 'nope'].map(M.buttonOfLabel), ['cmd:limit80:on', 'cmd:fan:-1', 'cmd:fan:0', 'cmd:cleaned', 'cmd:tare:3', null]);
});

test('easing: CSS curves start at 0 and end at 1 and ease out; Fades move over 200 ms', async () => {
  const M = await imp('appui/model.js');
  assert.strictEqual(M.ease(0), 0); assert.strictEqual(M.ease(1), 1); assert.ok(M.ease(0.5) > 0.7 && M.ease(0.5) < 0.85); assert.ok(M.easeApp(0.2) > 0.4);
  const f = new M.Fades(200); assert.strictEqual(f.at('a', 0, 0), 0); f.at('a', 1, 100); assert.ok(f.at('a', 1, 200) > 0 && f.at('a', 1, 200) < 1); assert.strictEqual(f.at('a', 1, 400), 1); assert.ok(f.settled(1000));
});

test('Notes: a note new to a list pops over 300 ms; one that stays does not; a language change pops them all again', async () => {
  const M = await imp('appui/model.js'), n = new M.Notes();
  n.sync('live', [1, 2], 'en', 0); assert.ok(n.pop('live', 1, 0) < 0.01); assert.strictEqual(n.pop('live', 1, 400), 1); assert.ok(n.animating(100)); assert.ok(!n.animating(400));
  n.sync('live', [3, 1, 2], 'en', 1000); assert.strictEqual(n.pop('live', 1, 1000), 1, 'in place: untouched'); assert.ok(n.pop('live', 3, 1000) < 0.01, 'the new one pops');
  n.sync('live', [3, 1, 2], 'cz', 2000); assert.ok(n.pop('live', 1, 2000) < 0.01, 'a new language redraws the list');
  n.sync('live', [3], 'cz', 3000); n.sync('live', [3, 1], 'cz', 4000); assert.ok(n.pop('live', 1, 4000) < 0.01, 'a note that left and came back pops again');
  assert.strictEqual(n.pop('feed', 77, 0), 1, 'a list that was never synced shows everything');
});

test('Singing: a heard bird gets a row that opens, stays 15 s, then folds; a bird heard again moves up; at most six', async () => {
  const M = await imp('appui/model.js'), s = new M.Singing();
  const snap = (t, sounds) => ({ t, sounds });
  s.sync(snap(100, [{ sp: 'a', t: 99, type: 'song' }]), 0); assert.strictEqual(s.order.length, 1); assert.ok(s.height(s.order[0], 0) < 1, 'it opens'); assert.strictEqual(s.height(s.order[0], 400), 36);
  assert.ok(s.emptyText() === 'Nobody singing right now.', 'something has sung: the empty text changes');
  s.sync(snap(103, [{ sp: 'a', t: 99, type: 'song' }, { sp: 'b', t: 102, type: 'call' }]), 1000); assert.deepStrictEqual(s.order.map((r) => r.sp), ['b', 'a'], 'the newest is on top');
  s.flow(1000); assert.strictEqual(s.order[1].flow, 0, 'the new row opens from nothing, so the old one is pushed down as it grows'); s.flow(1400); assert.strictEqual(s.order[1].flow, 36);
  s.sync(snap(106, [{ sp: 'a', t: 105, type: 'song' }, { sp: 'b', t: 102, type: 'call' }]), 2000); assert.deepStrictEqual(s.order.map((r) => r.sp), ['a', 'b'], 'heard again: it moves up');
  s.flow(2000); assert.ok(Math.abs(s.offset(s.order[0], 2000) - 36) < 1e-6, 'and slides from where it was'); assert.strictEqual(s.offset(s.order[0], 2400), 0, 'to arrive 320 ms later');
  s.sync(snap(130, [{ sp: 'a', t: 105, type: 'song' }, { sp: 'b', t: 102, type: 'call' }]), 5000); assert.ok(s.order.every((r) => r.out), 'older than 15 s and past the minimum on screen: both fold');
  s.prune(5000 + 400); assert.strictEqual(s.order.length, 0); assert.strictEqual(s.emptyText(), 'Nobody singing right now.');
  s.sync(snap(131, [{ sp: 'a', t: 130, type: 'song' }]), 6000); assert.strictEqual(s.order.length, 1, 'heard again: a new row');
  const t7 = snap(200, ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((sp, i) => ({ sp, t: 199 - i * 0.1, type: 'song' }))); const s2 = new M.Singing(); s2.sync(t7, 0);
  assert.strictEqual(s2.order.filter((r) => !r.out).length, 6, 'six rows at most'); assert.strictEqual(new M.Singing().emptyText(), 'Listening…');
  const m = new M.Singing(); m.sync(snap(10, [{ sp: 'x', t: 9, type: 'song' }]), 0); m.sync(snap(40, [{ sp: 'x', t: 9, type: 'song' }]), 1000); assert.ok(!m.order[0].out, 'a row is on screen for at least 2.5 s, whatever the speed');
});

test('press: what a tap does, as the app does it', async () => {
  const { press, wikiUrl } = await imp('appui/press.js');
  const snap = { notes: [{ id: 9 }, { id: 8 }] }, st = { cleared: 0, undo: null, bird: 'bluetit' };
  assert.deepStrictEqual(press('tab:feed', st, snap).patch, { tab: 'feed', scroll: 0, fscroll: 0, seen: 9 }, 'opening the Feed marks everything seen');
  assert.deepStrictEqual(press('tab:birds', st, snap).patch, { tab: 'birds', scroll: 0, fscroll: 0 });
  assert.deepStrictEqual(press('filter:alarm', st, snap).patch, { filter: 'alarm', scroll: 0 });
  assert.deepStrictEqual(press('feed:clear', st, snap).patch, { undo: 0, cleared: 9 }, 'Clear keeps what it replaced, for Undo');
  assert.deepStrictEqual(press('feed:clear', { cleared: 9 }, snap).patch, {}, 'nothing to clear');
  assert.deepStrictEqual(press('feed:undo', { cleared: 9, undo: 4 }, snap).patch, { cleared: 4, undo: null });
  assert.deepStrictEqual(press('sp:greattit', st, snap).patch, { bird: 'greattit' }); assert.deepStrictEqual(press('sheet:close', st, snap).patch, { bird: null }); assert.strictEqual(press('sheet:wiki', st, snap).wiki, 'bluetit');
  assert.deepStrictEqual(press('cmd:fan:-1', st, snap), { patch: { fan: '-1' }, cmd: { type: 'fan', v: -1 } });
  assert.deepStrictEqual(press('cmd:limit80:off', st, snap).cmd, { type: 'limit80', on: false }); assert.deepStrictEqual(press('cmd:tare:2', st, snap).cmd, { type: 'tare', ch: 2 }); assert.deepStrictEqual(press('cmd:cleaned', st, snap).cmd, { type: 'cleaned' });
  assert.strictEqual(press('lang:cz', st, snap).lang, 'cz'); assert.deepStrictEqual(press('fat:greattit', st, snap).patch, { fat: 'greattit' });
  assert.match(wikiUrl(L, 'greattit', 'en'), /^https:\/\/en\.wikipedia\.org\/wiki\//); assert.match(wikiUrl(L, 'greattit', 'cz'), /^https:\/\/cs\.wikipedia\.org\/wiki\//);
});

test('layout: the header and the tab bar are the simulator app\'s own heights', async () => {
  const Ly = await imp('appui/layout.js');
  assert.ok(Math.abs(Ly.TOP - 86.94) < 0.01 && Math.abs(Ly.TAB_H - 54.91) < 0.01 && Math.abs(Ly.VIEW_H - 638.15) < 0.01);
});

test('camboxes: a bird in front of the lens is in the middle of the picture; behind it, out', () => {
  const cam = Cb.camera(L), p = [cam.eye[0] + cam.f[0] * 0.2, cam.eye[1] + cam.f[1] * 0.2, cam.eye[2] + cam.f[2] * 0.2], c = Cb.project(cam, p);
  assert.ok(Math.abs(c.x - 0.5) < 1e-6 && Math.abs(c.y - 0.5) < 1e-6 && c.in && Math.abs(c.dist - 0.2) < 1e-6);
  assert.ok(!Cb.project(cam, [cam.eye[0] - cam.f[0], cam.eye[1] - cam.f[1], cam.eye[2] - cam.f[2]]).in);
  const right = Cb.project(cam, [p[0] + cam.r[0] * 0.05, p[1] + cam.r[1] * 0.05, p[2] + cam.r[2] * 0.05]); assert.ok(right.x > 0.5 && Math.abs(right.y - 0.5) < 1e-6, 'to the right of the axis is right in the picture');
});

// a recording context: every method does nothing, text measures 6 px a character
function fakeCtx() {
  const calls = { text: 0 }, store = { canvas: { width: 1080 } };
  const grad = { addColorStop() {} };
  return new Proxy(store, {
    get(t, k) {
      if (k === 'calls') return calls;
      if (k === 'measureText') return (s) => ({ width: String(s).length * 6, fontBoundingBoxAscent: 10, fontBoundingBoxDescent: 3 });
      if (k === 'createLinearGradient') return () => grad;
      if (k in t) return t[k];
      if (k === 'fillText') return () => { calls.text++; };
      return () => {};
    },
    set(t, k, v) { t[k] = v; return true; },
  });
}

test('canvas: every tab draws a real snapshot without throwing; the tab bar is always a button; the Birds tab has the Bird talk card', async () => {
  globalThis.Path2D = globalThis.Path2D || class { };
  const V = await imp('appui/view.js'), w = new L.World({ scenario: 'winter', seed: 20270113, startHour: 7.4 });
  w.advance(5400, 1e9); const snap = Object.assign(w.appSnapshot(), { worldId: 't' });
  const g = fakeCtx(), view = V.createView(L), sizes = {};
  for (const tab of ['live', 'feed', 'birds', 'insights', 'device']) {
    const out = view.draw(g, snap, { tab, scroll: 0, lang: 'en', filter: 'all', fscroll: 0, cleared: 0, undo: null, seen: 0, bird: null, fat: null, fan: null, status: null, press: {}, img: null, boxes: null, camQ: 1 }, 1000);
    sizes[tab] = out.height; assert.ok(out.boxes.filter((b) => b.id.startsWith('tab:')).length === 5, `${tab}: five tab boxes`);
    assert.ok(out.height > 600, `${tab}: content`);
  }
  assert.ok(g.calls.text > 100, 'text was drawn');
  // a bird open: the sheet takes the touches (a scrim that closes, a panel that does not, the close box and the link)
  const open = view.draw(g, snap, { tab: 'live', scroll: 0, lang: 'cz', bird: 'greattit', filter: 'all', press: {}, cleared: 0, seen: 0 }, 2000), later = view.draw(g, snap, { tab: 'live', scroll: 0, lang: 'cz', bird: 'greattit', filter: 'all', press: {}, cleared: 0, seen: 0 }, 2500);
  assert.ok(open.anim, 'the sheet is sliding up'); assert.deepStrictEqual(later.boxes.map((b) => b.id).slice(0, 2), ['sheet:close', 'sheet:panel']); assert.ok(later.boxes.some((b) => b.id === 'sheet:wiki'));
  // the snack and the sent ring
  view.draw(g, snap, { tab: 'device', scroll: 0, lang: 'en', status: { state: 'sending', label: 'fan on' }, filter: 'all', press: {}, cleared: 0, seen: 0 }, 3000);
  assert.strictEqual(view.ctx.busy, 'cmd:fan:1'); assert.ok(view.ctx.sent['cmd:fan:1'] === 3000);
});
