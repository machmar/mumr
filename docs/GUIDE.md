# MUMR programming guide: what to use when

For whoever writes the next app or changes the engine (a person or a Claude session). Read this instead of the whole engine. It says which
piece does which job, what shape its data has, and what trips people up. The why and the details are in
[ARCHITECTURE.md](ARCHITECTURE.md). The step-by-step wiring underneath `createApp` is in [HOWTO-NEW-APP.md](HOWTO-NEW-APP.md).

**Rule 1 comes before everything:** every thing in the world is one thing for everybody, in every mode. A moving thing is a **Body** (or a
**prop**, which is a Body the engine writes for you). A placed thing or a piece of state is in the **Document**. Geometry is worked out in the
**common frame** from shared data (the server's room, not this page's own scan). Nothing is "local only for a test". The only per-player
things are what a person carries: their menu, their wrist card, their hands or controllers.

## 1. The shape of an app

```
apps/my-app/
  mumr.json    title, page, "bodies" (tokens that always have a holder), "owned" (packet type -> token), "host" (the host module)
  index.html   import map for three, /mumr/all.js, logic.js, app.js            (copy apps/_template/index.html)
  logic.js     plain JS, no THREE, no DOM: settings, props, menu, kinds.       Node tests it; the PC host can run it as its host module
  app.js       createApp({...}): drawing, the app's own simulation, actions
  app.test.js  logic with two pretend headsets (engine/test/hubfake.js)
```

Start with `node tools/new-app.js MyApp`. It copies `apps/_template`, which already has a shared count, each player's colour, an action, a
menu, and a block that everybody can pick up. Then change it. Run it with `node tools/run.js my-app --http` (two tabs) or without `--http`
(headsets).

A file that both the page and Node load is an IIFE that ends with
`})(typeof module !== 'undefined' ? module.exports : (globalThis.MYAPP = {}));` and gets the engine from
`typeof module !== 'undefined' ? require('../../engine/client/index.js') : globalThis.MUMR`. Copy the template's `logic.js`.

## 2. I want ... -> use ...

| I want | Use | Where |
|---|---|---|
| a setting, and a button that changes it | `M.settings.make({ game: {...}, player: {...} })`: toggles, `cycle`, `choices`, `step`/`min`/`max`; the button id is the setting's name (and `name+` / `name-` for a step) | `engine/client/settings.js` |
| a button that does something at one headset | `actions: ['id']` in the session, then `onAction(id, from)` in createApp | session.js |
| a menu for each player (it floats, follows, has a handle) | `menu: (state, info) => M.menus.grid({ w: 1024, title, rows })` | menus.js `grid` |
| ONE menu for everybody, standing in the room | `boards: [{ id, w, pose(app) (common frame), lay(app), press(id, app) }]`, and `menu: false` if there is no other | createApp; apps/jenga, apps/nudgy |
| a text panel (numbers, help) | `windows: [{ id, w, lay(app) }]` (one per player, hung on a wall) | createApp; apps/lab |
| a thing anybody can push, pick up, throw, carry on a flat hand, move in the room model | **props**: `props: { name, type, items: [{ id, size, at, colour }] }` in createApp (and the same spec as the host's `props`) | `engine/client/props.js`; apps/cube, apps/_template |
| many of them, or a pile whose number follows a setting | the same, with `items: (args) => [...]`, `follow: (S) => args`, `hosted: true` | apps/lab `PILE` |
| a thing that moves by my own simulation (a robot, a ball game, a hologram) | a **Body**: `bodies: () => [{ token, type, adapter }]`, its packet `M.wire.register(...)` or `M.physics.registerPacket(...)` | body.js; apps/nudgy `loco.js` |
| a thing that is placed and stays (a mark, a score, a board's place, who is on turn) | a **Document kind**: `session.kinds: { 'mark+': { keep: (e) => ({ key }), apply(S, e) } }`, then `S.emit({ k: 'mark+', ... })` | session.js; apps/nudgy `doc.js` |
| ... that belongs to one player and goes when they leave | the kind's `keep` returns `scope: 'slot'` | |
| ... that only its maker may change | `own: true, gone: {...}`; others `S.request(key, m)`, the owner hears `S.on('ask')` | cams.js does it |
| the PC to run the world while nobody touches it | `mumr.json "host"`: a module with `{ session, props }` or `{ session, setup }` | `engine/client/host.js` |
| to draw something that is shared | put its mesh in **`app.common`** with common-frame coordinates (inside it, (x, y, z) is THREE (x, z, -y)) | createApp |
| to draw something of this page's (a hint that only this player sees is rarely right, see Rule 1) | `app.world` (this page's floor plan) | createApp |
| where this player is, in the shared world | `app.headCommon()` -> `{ x, y, z, yaw, pitch }`; `app.inFront(dist, up)` -> `[x, y, z]` | createApp |
| to turn a point or a hand into the common frame and back | `app.toCommon(p)`, `app.fromCommon(c)`, `app.yawToCommon(y)`, `app.sourceToCommon(s)` (identity before a line-up) | createApp |
| what the hands and controllers are doing | `app.gestures` (per hand: `kind` 'pinch' / 'fist' / null, `start`, `end`, `at`, `point` {from, dir}, `palm`, `gesture`, `ctrl`), `app.everyone` (the sources) | grab.js |
| what they point at | `app.pointing()` -> `[{ id, ctrl, from, at, hit }]` (props, then the room) | createApp |
| a tap in a controller | `app.buzz('right', 0.5, 30)` (nothing happens for a hand) | createApp |
| the room's walls, floor, tables | `S.doc.room.data` (the server's, common frame: use this for anything shared), `app.room.local()` (this page's plan), `M.room.support / pushOut / cast / walls / boxes` | room.js |
| the real room darker, the game's lights on its walls | `app.dim({ dark, mute, over, fade })` (from ONE page: the host or the holder), `app.relight([{ at, colour, range, power }])` every frame | dim.js, xr/dim3d.js |
| a hand hidden under something the app draws on it (moss, a glove) | `app.coverHand(id, amounts)` in every `draw` while it lasts: 25 numbers 0..1, one a joint. Over 0.5 your own hand's cutout is off there, and that hand's ghost fingers fade, anybody's. Work the numbers out from shared state, so every page says the same (Rule 1). No longer said: the hand is back | xr/app.js, xr/handmask.js |
| a log line that survives a crash | `app.life('...')`; read `apps/<app>/mumr-server.log` | life.js |
| a word on this player's screen | `app.say('...')` | createApp |
| a PC view of the world | `node tools/new-app.js X --viewer`, or apps/cube `view.js` (a WorldFeed); shared drawing code lives in ONE module that both pages import | worldfeed.js |
| the webcam page, with a recorder | the PC view plus `/mumr/webcam/start.js`; the view sets `window.view` (`calibrate: true` or `?calibrate`: straight into the calibration) and does not reload itself while `window.mixed.rec.busy` | ARCHITECTURE 6c |
| to calibrate a webcam (a laptop's own: a phone as the screen, for the field of view, the lens and the latency; no printed sheet needed) | `node tools/run.js webcam` | apps/webcam |

Things createApp already does, so an app does not write them: the renderer and scene, entering mixed reality, the hand cutouts, the
ghost fingers, controller models (yours and everybody's), the other players' hands and heads, the wrist menu (line up, room setup, exit),
lining up and the anchor, room upload and the room model, the fist that carries menus and windows, pressing menus with a fingertip or a
controller, the clicks, the desktop rehearsal, giving bodies up when nobody looks at the page, reloading on a new build, the status line and
the network log.

## 3. Coordinates (the part everybody gets wrong once)

- **Floor plan** (a page's own): `x`, `y` on the floor, `z` up, metres; `z` is above this headset's floor. A hand source, `app.head()`, and
  `app.room.local()` are in it.
- **Common frame**: the same axes, with spot 1 of the line-up as the origin and spot 2 on +x. Heights are above the common floor. Everything
  that is sent or kept in the Document is in it. Props are simulated in it.
- **THREE**: `(x, y, z)` floor plan is THREE `(x, z, -y)`. A quaternion `[qx, qy, qz, qw]` in floor-plan axes is THREE
  `(qx, qz, -qy, qw)`. Put things in `app.common` (common frame) or `app.world` (the floor plan); never place them in `scene` by hand.
- `app.head()` is `[x, y, heading, height, pitch]`; heading 0 is +x, counter-clockwise.
- XR space (`frame.getPose`) is Y up, -Z ahead. `M.align.Space` (`xrToCommon`, `commonToXr`) turns it. Write no conversion by hand.
- Before a line-up (`app.space.ok` false), the common frame is this page's own plan. Every `app.*Common` helper already handles that.

## 4. Hands and controllers

A **source** is `{ id, points: [{ name, x, y, z }], joints?: [[x, y, z] x 25], pinch, ... }`. Its id is 'left' or 'right' (another player's
is 'p1-left' etc. in `app.everyone`, with `slot`). Point names: index, thumb, middle, ring, pinky, palm; a controller has index, palm, ctrl.

A **controller** (hands.js `controller`) has the SAME id as the hand that holds it, so code that works with hands works with it. It is
never drawn as a hand: every page draws the model of that exact controller (`xr/controllers3d.js`, its WebXR profile in `doc.ctrlp`). It has
`ctrl: true`, `q` (its turn, floor-plan axes, forward is +y), `pad` (`t` trigger, `s` squeeze, `x` and `y` for the stick, `b` bits:
`M.hands.PAD`), `grip`, and `profile` (its WebXR profiles, best first, with commas; the log has them: `xr: controllers:`). What the engine makes of it:

| Hand | Controller |
|---|---|
| pinch (thumb + index) | trigger |
| fist | squeeze (grip button) |
| pointing (index out, others curled) | index finger lifted off the trigger: the ray comes out of the controller's tip, along it |
| fingertip poke on a button | the tip, or: point at a button from up to 1.2 m away and pull the trigger |
| flat hand (a platform) | none |
| held thing turns with the hand | held thing turns with the controller (`M.physics.handQuat` reads `q`) |

The engine draws the line of a pointing controller for everybody. An app that draws its own pointing rays (apps/cube does, with a sign)
passes `rays: false`. To tell hands and controllers apart, use `gesture.ctrl` or `source.ctrl`. Do not guess from the points.

**A hand nobody can see is not there** (`hands.js` `Seen`, asked in `xr/input.js`): a controller the browser only guesses for more than 2 s (put down, behind
a back), or a hand or controller more than 1.2 m from the eyes, is not sent, not drawn and touches nothing, on any page; the log says `left out`. While
lining up a controller may be anywhere, and every hand of that player rests (`rest`: drawn, touches nothing, on any page). So a source can go at any moment and come back: never keep the last one.

**A controller can line up** too, for a player who cannot see the crosses: a friend stands it on the end of its handle on cross 1 and leans it
round in a circle for about 4 s, lifts it, then the same on cross 2. The wrist menu floats over the left controller while you look at it.

### A player who cannot see the room (VR, e.g. a Rift S on a PC)

`createApp` does all of it: a browser with VR only gets **Enter VR**. If the session is opaque (`app.blind()`), the player gets the server's room
as gray boxes, the others as figures in their colours (gray and "not tracked" where somebody was last seen), white outlines within 50 cm, and a
message when something is wrong. Without a line-up or a server the game is not drawn. Everybody is drawn, however low their head
is, or named in the message. If the app throws in a frame, the people and the room are still drawn. A line-up
that came back from the last visit, or was carried through a reset, counts only after a friend looked and **Checked** was pressed on the wrist
menu (the browser tells the size of the Guardian area, not where it is). Until the line-up is right, and for 5 s after, this player's hands are drawn but
touch nothing of the game on any page or the host (`rest` on the source; `presence.hands()` leaves them out); the wrist menu works.
A friend whose line-up is half redone is gray and named too, and after a second of errors the message says that the game has stopped. An app has
nothing to add, but:

- Play it once with `&ctrl=1`: never need a finger joint for something the game cannot do without. (Lookout cannot be played with controllers yet.)
- What an app adds to `scene` or `world` in `setup` is hidden with the game. Add a group there, not single meshes later.

On the PC: Meta Horizon Link running and set as the active OpenXR runtime, then **Microsoft Edge, not Chrome** (Chrome stayed black on the
Rift S, 2026-12-31), the same `https://<PC>:8443/` address, Enter VR. Then line up, and a friend looks whether the drawn controllers sit on the
real ones. People without a headset, pets and moved chairs are not shown: clear the floor, keep Guardian on.

## 5. Props in detail

```js
const PROPS = { name: 'block', type: 16, items: [{ id: 'block', size: [0.1, 0.06, 0.06], at: [0.5, 0, 0.03], colour: 0x4ea1ff }] };
// mumr.json: "bodies": ["block"], "owned": { "16": "block" }
createApp({ ..., props: Object.assign({}, PROPS, { mesh: (item, THREE) => obj, paint: (obj, drawn, item, i, app) => {} }) });
app.propBody().ask('place', { id: 'block', at: app.inFront(0.5) });     // requests go to whoever simulates it
app.props.drawn(0)  // { x, y, z, q, yaw, held }  common frame
```

Options: `hosted: true` (the PC host simulates it all the time and pages show it 50 ms behind; otherwise whoever touches it simulates),
`cfg` (`props.js DEF`: grab distances, the spring, `flat` (flat-hand carry), `lite` (fewer hand spheres, for piles), `kick`),
`physics` / `jolt` (world options), `active(S)` (off in some modes), `follow(S) -> args` (lay out again when a setting changes),
`request(P, what, args)` (your own requests), `items(args)` (a layout; `reset` lays out again with args). After each step `P.events` lists
`grab` / `drop` / `throw` (good for sounds and the log). A prop set is one token, and its boxes collide with each other. If several things
must collide, put them in one set.

## 6. Testing

1. **Node first.** `node --test` runs everything (about 1400 tests; Tumblekeep's `giant-hand*` ones are slow, the engine's own take a minute: `node --test engine/test/*.test.js`). One file: `node --test engine/test/props.test.js`.
   Two pretend headsets: `const hub = new Hub({ bodies, owned }); const S = new M.session.Session(hub.link('A'), session); hub.flush();`
   (engine/test/hubfake.js). Python: `py -3 -m unittest discover -s engine/server/tests -p "test_*.py"`.
2. **Two browser tabs.** `node tools/run.js app --http`, then `/?name=A&frame=0,0,0` and `/?name=B&frame=1,0.5,40`. Add `&room=demo` for a
   room and `&ctrl=1` for a pretend controller. Left mouse on the floor is a fingertip: Shift makes it a pinch (or the trigger), Ctrl a fist
   (or squeeze), Alt makes the controller point. In the console, `__mumr.poke(x, y, pinch, fist, z)` moves the pretend hand and
   `__mumr.frame()` runs one frame (a tab in the background draws none). The preview configs are in `.claude/launch.json`.
   `&vr=1` shows what a VR player sees (add `&people=all`, or PC tabs are nobody); on a Quest `?vr=1` makes the button Enter VR.
   `?hands=off` on a headset: controllers only, hand tracking is not asked for (Steam Frame: it guesses fingers while the controllers are held).
3. **Headsets**, with the server and its log running first. Before blaming the code for a two-headset fault, check in the log that both
   headsets fetched the page after the last change.

The test of an app's logic lives next to it (`apps/x/*.test.js`). Engine tests are in `engine/test/`. `engine/test/cubeprop.js` gives the old
cube API on top of props, for the older room and model tests.

## 7. Pitfalls

- **Rule 1 again.** A thing simulated per page, a room model worked out from a page's own scan, a hint only you see: each of these has been a
  real bug. Compute shared geometry from `S.doc.room` in the common frame.
- A token that should always have a holder must be in `mumr.json "bodies"`, and its packet type in `"owned"`. Otherwise the server drops the
  holder's packets. Packet types 2 and 4 are the engine's. Apps run one at a time, so two apps may use the same type.
- An event with a `key` says **all** of the thing: send the whole mark again to change it.
- `app.dim` goes into the Document. Call it from one page (the host, or the holder), not from every page each frame.
- The repo uses LF line endings. In Windows PowerShell 5.1, `Set-Content -Encoding utf8` writes a BOM (bad in `mumr.json`) and
  `Get-Content` misreads UTF-8 (curly quotes). Use the editor, or `[IO.File]::WriteAllText(path, text, (New-Object Text.UTF8Encoding($false)))`.
  `R` is a PowerShell alias (Invoke-History), so do not name a helper function `R`.
- `node` is on the PowerShell PATH but not on the Git Bash PATH. Run the tests from PowerShell.
- `physics.test.js` "a pile of 30 ... settles" checks a frame-time budget and fails on a slow or busy PC. The "hitch near a table" test
  sometimes fails under the full parallel run and passes alone. Both measure time, not behaviour.
- A page of an older build is refused by the server and reloads itself. A headset running an old page explains most "half of it works" reports.
- A shared menu (`boards`) is pressed on the page of the player who pressed it. Its `press` must ask the shared world (`body.ask`,
  `S.emit`, `S.press`), not change local state.

## 8. Where things are

`engine/client/*.js` are plain scripts (Node and browser, on `window.MUMR`). `engine/client/xr/*.js` are ES modules that need THREE.
`engine/client/webcam/` is the webcam page. `engine/server/` holds the Python server and hub. The table of every file and what it does is
ARCHITECTURE.md section 3. Status and what is still untested on a headset: PLAN.md section 4.
