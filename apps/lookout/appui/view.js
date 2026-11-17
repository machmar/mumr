// The phone screen's page-side state: what the drawing (canvas.js) needs besides the Document's fields, kept between frames: the animation state (appui/model.js), how far the snack and the bird sheet
// have come, the "sent" rings of the buttons, the singing rows' sync with each new snapshot. ONE module for the headset page, the PC view and the compare page.
//   const v = createView(L);   v.draw(g, snap, st, now) -> { boxes, height, anim };   v.tapped(id, now)   v.animating(now)
//   st: { dark, tab, scroll, lang, filter, fscroll, cleared, undo, seen, bird, fat, fan, status: { state, label } | null, press, img, boxes, camQ, stale }
import { drawPhone } from './canvas.js';
import * as M from './model.js';

export function createView(L) {
  const m = M.createModel(), sent = {}, ctx = { L, m, sent, press: {}, snackU: 0, sheetU: 0, busy: null, bird: null };
  let lastSnap = null, lastTab = null, snackAt = -1e9, snackWas = 0, snackTo = 0, sheetAt = -1e9, sheetWas = 0, sheetTo = 0, lastStatus = null, shownSnack = null, shownBird = null, anim = false;
  const u = (at, from, to, ms, now) => from + (to - from) * Math.min(1, Math.max(0, (now - at) / ms));
  function draw(g, snap, st, now) {
    Object.assign(ctx, st); ctx.now = now;
    // the snack: it comes up when a command is out (250 ms), goes when the host clears it; its text stays while it goes
    const sn = M.snackOf(st.status);
    if (sn) shownSnack = st.status;
    const want = sn ? 1 : 0;
    if (want !== snackTo) { snackWas = u(snackAt, snackWas, snackTo, 250, now); snackAt = now; snackTo = want; }
    ctx.snackU = u(snackAt, snackWas, snackTo, 250, now);
    ctx.status = sn ? st.status : ctx.snackU > 0.001 ? shownSnack : null;
    // the "sent" ring of the button a command belongs to, once, when the host says it is sending; busy while it is
    const key = st.status && st.status.state === 'sending' ? st.status.label : null;
    if (key && key !== lastStatus) { const id = M.buttonOfLabel(key); if (id) sent[id] = now; }
    lastStatus = key; ctx.busy = key ? M.buttonOfLabel(key) : null;
    // the bird sheet slides up over 320 ms
    if (st.bird) shownBird = st.bird;
    const wantS = st.bird ? 1 : 0;
    if (wantS !== sheetTo) { sheetWas = u(sheetAt, sheetWas, sheetTo, 320, now); sheetAt = now; sheetTo = wantS; }
    ctx.sheetU = u(sheetAt, sheetWas, sheetTo, 320, now);
    ctx.bird = st.bird || (ctx.sheetU > 0.001 ? shownBird : null);
    // the singing rows follow each new snapshot while the Live tab is open (the app syncs only what it shows) and at once when the tab opens
    if (st.tab === 'live' && (snap !== lastSnap || lastTab !== 'live')) m.sing.sync(snap, now);
    lastSnap = snap; lastTab = st.tab;
    const out = drawPhone(g, snap, ctx);
    anim = out.anim || ctx.snackU > 0.001 && ctx.snackU < 1 || ctx.sheetU > 0.001 && ctx.sheetU < 1 || !m.fades.settled(now);
    out.anim = anim;
    return out;
  }
  return { draw, ctx, m, tapped(id, now) { sent[id] = now; }, animating: () => anim };
}
