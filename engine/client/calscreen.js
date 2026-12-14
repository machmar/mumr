// CALIBRATION SCREENS (2026-12-14): a laptop's own webcam cannot be pointed at the laptop's own screen, which the webcam page's calibration shows its
// markers and flashes on. So any other screen can show them: a phone, a tablet or another computer opens /mumr/webcam/calscreen.html, which says it is
// there ('cscr' in the Document: its id and size) and shows what the calibrating webcam page asks of it ('ccal': aim (the four corner marks), board (the
// marker board, laid out for that screen's size), flash (black and white by a schedule on the SERVER's clock, so that the webcam page knows when each
// flip happened without being told) or idle). No THREE and no DOM; session.js keeps the two kinds with these checks.
//
//   cleanScreen(e) -> { id, w, h, dpr, name, at, rtt } | null (rtt: the round trip of the ping its flashes' clock came from, ms, or null)
//            cleanCommand(e) -> { id, screen, step, flash: { t0, sched } | null } | null
//   pick(screens)  -> the screen to use: the one that said it was there last, or null
//   sets(flash)    -> the server time at which each entry of the schedule is set (entry 0 at t0)
//   colourAt(flash, t) -> 'black' | 'white': what the screen shows at server time t (the first entry's colour before t0, the last colour after the end)
//   initialAt(flash, t) -> true while the first entry (the start, which shows the corner marks too) is on, and before it
(function (M) {
  const ID = /^[A-Za-z0-9_-]{1,40}$/, STEPS = ['idle', 'aim', 'board', 'flash'], MAX_SCHED = 40;
  const fin = (v) => typeof v === 'number' && Number.isFinite(v);
  function cleanScreen(e) {
    if (!e || !ID.test(e.id) || !fin(e.w) || !fin(e.h) || e.w < 100 || e.h < 100 || e.w > 10000 || e.h > 10000) return null;
    return { id: e.id, w: Math.round(e.w), h: Math.round(e.h), dpr: fin(e.dpr) && e.dpr > 0.25 && e.dpr < 10 ? e.dpr : 1, name: typeof e.name === 'string' ? e.name.slice(0, 40) : 'screen', at: fin(e.at) ? e.at : 0, rtt: fin(e.rtt) && e.rtt >= 0 && e.rtt < 10000 ? e.rtt : null };
  }
  function cleanFlash(f) {
    if (!f || !fin(f.t0) || !Array.isArray(f.sched) || !f.sched.length || f.sched.length > MAX_SCHED) return null;
    const sched = f.sched.map((s) => (s && (s.colour === 'black' || s.colour === 'white') && fin(s.hold) && s.hold >= 30 && s.hold <= 5000 ? { colour: s.colour, hold: s.hold } : null));
    return sched.every(Boolean) ? { t0: f.t0, sched } : null;
  }
  function cleanCommand(e) {
    if (!e || !ID.test(e.id) || !ID.test(e.screen) || !STEPS.includes(e.step)) return null;
    const flash = e.step === 'flash' ? cleanFlash(e.flash) : null;
    if (e.step === 'flash' && !flash) return null;
    return { id: e.id, screen: e.screen, step: e.step, flash };
  }
  const pick = (screens) => Object.values(screens || {}).sort((a, b) => b.at - a.at)[0] || null;
  function sets(flash) { const out = []; let t = flash.t0; for (const s of flash.sched) { out.push(t); t += s.hold; } return out; }
  function colourAt(flash, t) {
    if (!flash) return 'black';
    if (!(t >= flash.t0)) return flash.sched[0].colour;
    const at = sets(flash);
    let k = 0; while (k + 1 < at.length && t >= at[k + 1]) k++;
    return flash.sched[k].colour;
  }
  const initialAt = (flash, t) => !!flash && !(t >= flash.t0 + flash.sched[0].hold);
  M.calscreen = { cleanScreen, cleanCommand, pick, sets, colourAt, initialAt, STEPS };
})(typeof module !== 'undefined' ? (module.exports = require('./ns.js')) : (globalThis.MUMR = globalThis.MUMR || {}));
