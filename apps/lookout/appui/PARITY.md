# Phone parity: simulator app (`simulator/appui/ui.js`) -> MR canvas

Reference copy: `appui/ref/` (`node tools/sync-ref.js`). Compare page: `node tools/dev-static.js`, open `/appui/compare.html` (left the real app, right `canvas.js`, "overlay diff" shows the difference).
Verified = looked at side by side on the compare page (DPR 1.25, so edges differ by a device pixel), or by a node test (`appui.test.js`).

| ui.js handler / behaviour | MR equivalent | Verified |
|---|---|---|
| nav buttons (tab, scroll to top, Feed marks notes seen, badge 9+) | `tab:x` -> press.js -> `bigphone.tab/scroll/seen` | compare + test |
| header: date, clock, weather, sun, dot red when offline | `canvas.js header()` from the snapshot | compare |
| red banner (phone off, unplugged) | `bannerMsg()` | compare (offline) |
| `stale` banner (no news 8 s) | code path kept, never set in MR (the host streams) | not run |
| Live: camera + LIVE badge + boxes, tap a box opens the bird | `live()`, boxes from the host (`camboxes.js`, `asnap.boxes`) | compare (boxes drawn from fake data) |
| perches (right to left), tray text, seed gauge, three counts | `live()` | compare |
| Singing now: rows, hold 15 s / 2.5 s, FLIP slide, open/fold, empty texts | `model.js Singing` | test + compare |
| notes pop-in (300 ms), 3 on Live | `model.js Notes` | test + compare |
| Feed: filters (counts, clipped row scrolls sideways), Clear all, Undo clear, day groups, empty texts | `feed()`, `press.js`, `bigphone.filter/cleared/undo/fscroll`, drag or shift+wheel on the row | compare + test; sideways drag not tried in a headset |
| Birds: species rows (italic Latin, histogram), Bird talk (bar, legend, chains), Heard, Dawn chorus; taps open the bird | `birds()` | compare |
| bird sheet (slide, facts, photos text, Wikipedia link, close by scrim/x/Esc) | `sheet()`, `bigphone.bird`; link opens in the PC view only | compare; Esc not ported (no keyboard in a headset) |
| photo gallery + viewer, photo counts | NOT ported: MR keeps no photos, the sheet shows the app's empty text | differs |
| Insights: three charts, fattening species switch (flex-wrap as in the app) | `insights()`, `fat:x` | compare |
| Device: rows, Battery care On/Off, Bird names, Fan, Zero perch 1-4, I cleaned the tray | `device()`, `cmd:*` -> `phonecmd` at the host; `lang:*` -> shared game language | compare |
| fan pill lit only after a tap | `bigphone.fan` default null | compare |
| command snack (Sending / confirmed / no answer, wraps), "sent" ring, busy bar | host `pstatus` -> `view.js` | compare |
| language switch (names inside sentences too) | `model.js namer().tr` | test + compare |
| dark theme (follows the system) | `ctx.dark` from prefers-color-scheme | compare |
| pressed feedback (scale .94 / .97) | `press` map from the touches | not seen in a headset |
| sliding "new notification" banner of the first MR port | removed: the app has none | - |

Differences that remain: the app has a 34 px blank top (the sim's phone frame notch); fonts are the bundled Inter/Bricolage (Bricolage 600 is drawn with the 700 file); digits in tabular figures are drawn one by one.
