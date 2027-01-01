# MUMR architecture

MUMR (multi-user mixed reality) is the shared-world part of Nudgy's mixed-reality app, made into an engine. Two to four people in one room
wear headsets (Quest 3, Quest Pro: a WebXR `immersive-ar` page in the browser, nothing installed); a PC on the same network serves the
pages and runs the hub; any number of PC pages may watch.

## Rule 1: everything is shared and physical

**Every thing in the world is one thing for everybody, at all times, in every app and every mode (also tests, experiments and demos):**

- If one player sees it, every player sees it, in the same real place, turned the same way.
- If one player can touch, push, grab or move it, every player can, with their own hands.
- Any hand (any player's) that is shown somewhere is shown in the same place on every headset.
- Nothing is simulated or kept on one page only. A thing that moves is a **Body** (a token, its state sent by the holder); a thing
  that is placed is in the **Document**; geometry that ties the two together (a room model, a window on a wall) is worked out in the
  **common frame** from shared data, never from a page's own floor plan or own scan.

There are no exceptions "for a quick test". A thing that is not shared yet is a bug, not a mode. (Marek, 2026-10-26, after the lab's
pile was simulated per page and the room model was worked out in each page's own frame.) The only per-player things are what a person
carries on their body and the others still see: their menu, their wrist card, their hands.

## 1. Three kinds of shared thing

Every shared thing is one of these. An app is these three plus its own drawing and simulation.

| Kind | What it is | Examples (Nudgy) | How it travels | Module |
|---|---|---|---|---|
| **Document** | State that must be the same for everyone, in the same order | settings, each player's settings, marks, the room, who is lined up, check marks, the loaded network, real cameras, the room's dim | JSON events over the WebSocket; the hub numbers them, sends each to everyone (the sender too) and keeps the newest of each thing | `session.js`, `hub.py` |
| **Body** | A thing that moves under physics or hands | the loco and the balls, the network hologram | every page simulates it with **everybody's** hands; the holder of its token sends the state (binary, latest wins, 45/s while moving); a hand that reaches for it takes the token at once | `body.js` |
| **Presence** | A stream only its owner writes | head and hands (45/s), where the menus float (10/s) | one binary type each; no token | `presence.js`, `wire.js` |

Inside the Document, an **owned thing** belongs to the connection that made it (a camera that a webcam page aligned): only the owner
changes it, others may only *ask*, and it goes when the owner goes.

## 2. One frame for everyone

Each headset has its own floor frame (origin and heading wherever it started). A **line-up** makes a common frame: the player rests a
fingertip on two printed crosses on the floor for 10 s each (`align.js` `Aligner`); the common origin is cross 1 and its x axis points at
cross 2, for every player, so nobody needs anybody else's numbers. A third cross checks it. Heights are above the **common** floor (the
plane where the fingertips rested; a Quest 3 reads it 6-7 cm above its own floor, a Quest Pro about 3 cm).

**Everything sent is in the common frame; everything received is turned into the page's own.** One object does it: `align.Space`
(`toCommon`, `fromCommon`, `xrToCommon`, `commonToXr`, `quatToCommon` ...). A line-up is kept against a persistent anchor so it
survives a reload, and is put back from the anchor after the headset was taken off (the reset events' transforms are not to be trusted:
NOTES 1, 2026-10-22).

## 3. The pieces

```
  headset page (WebXR)                                 PC                                   PC page (viewer)
 ┌──────────────────────────┐   WebSocket /ws   ┌────────────────────────────┐   /ws    ┌──────────────────────┐
 │ app: drawing, simulation │ ─── events ─────► │ serve.py                   │ ───────► │ WorldFeed            │
 │ Session  (document)      │ ◄── numbered ──── │  hub.py: slots, the kept   │          │  = Session (viewer)  │
 │ Body x n (touch/owner)   │ ─── motion ─────► │  document, tokens, newest  │ ───────► │  + streams by        │
 │ Presence                 │ ◄── others' ───── │  packets, Outbox per conn. │          │    server time       │
 │ Space, Aligner (align)   │                   │  serverlog.py (always on)  │ ◄─ /log ─│ life.js              │
 │ link.js, life.js ────────┼── POST /log ────► │  static: app + /mumr/      │          └──────────────────────┘
 └──────────────────────────┘                   └────────────────────────────┘
```

| File | What it does | Depends on |
|---|---|---|
| `engine/server/ws.py` | WebSocket frames (RFC 6455), standard library | - |
| `engine/server/hub.py` | roles (player 0-3, viewer 100+), version check, numbered events, the kept document (`key/drop/clear/scope/own/gone`), `ask`, tokens (`bodies` and tokens made by a claim; busy, release, silence), motion with the slot byte written by the hub and owned types checked, newest packets for newcomers, `Outbox` | - |
| `engine/server/serverlog.py` | the always-on log: pages fetched, sockets (why they ended), tokens, the pages' life lines | - |
| `engine/server/serve.py` | https with a self-signed certificate (`~/.mumr/cert`), the app's folder (files also in parts, `Range: bytes=`, so that a media element can seek) and `/mumr/`, `/ws`, `/log`, `/info`, build stamp, the app's routes, `mumr.json` | hub, ws, serverlog |
| `engine/client/util.js` | `num`, `wrap`, `clone`, `Emitter` | - |
| `engine/client/link.js` | the WebSocket: join, reconnect with back-off, watchdog (4 s, ignoring a paused page), ping and round trip, the server's clock, close codes | - |
| `engine/client/align.js` | frames, `Space`, `Aligner` (the line-up with knobs, locks, save/load against an anchor, `rebase`), `Resets` | - |
| `engine/client/pivot.js` | the point a controller stands on while it is leaned round (a line-up without seeing the crosses) | - |
| `engine/client/bodyproxy.js` | a player's body as spheres and capsules, from the head and hands: the webcam page's people cutout, a VR player's figures | - |
| `engine/client/blind.js` | a player who cannot see the room (VR): which session to ask for, what is too near, the message, the line-up kept against the Guardian area; drawn by `xr/standins3d.js` | room |
| `engine/client/wire.js` | the packet registry, the common header, presence (`P`), JSON types (`M`), `Guard` | - |
| `engine/client/session.js` | the Document: kinds, built-in settings/players/frame/check/do, press routing, owned things and `request`, tokens, keyframes, pending own changes | util, link (handed in) |
| `engine/client/presence.js` | head and hands out (common frame) and in (own frame), everybody's hands for the simulation | session, wire, align |
| `engine/client/body.js` | a Body: claim on reach, busy while touching, send at a rate (slow when still), take only the holder's, `ask`/`do`, keyframes; policies `touch` and `owner` | session, wire |
| `engine/client/worldfeed.js` | a viewer: the document (a Session) plus every stream by server time, interpolated | session, wire, link |
| `engine/client/life.js` | the page's life log: numbered lines to `/log` at once (keepalive), resent, last lines in sessionStorage; `picsLine`: the headset's picture rate and what a picture costs, every 5 s; `steady`: an error in one picture does not stop the next ones | - |
| `engine/client/hands.js` | a hand's 25 joints as a source on the floor plan, the pinch (select event, or tips < 22 mm, let go at 35 mm), fingertips for the line-up; a **controller** as a source with the hand's own id (`controller`: tip, grip, turn `q`, buttons `pad`; `PROFILE_KIND`: which controller each player holds), 2026-12-14 | - |
| `engine/client/follow.js` | where this player's menu floats: it stays while you are near and follows you on a lead when you walk away | - |
| `engine/client/menus.js` | menu layouts (`grid`), the hit test, panel axes, `Poke` (a fingertip arms a button from above, presses it at 1 cm, holds it until it is back up; `shape`: how far down it is), `Menus` (everyone's panel poses and info through `M`) | session, wire, align |
| `engine/client/anchor.js` | `Keeper`: the persistent anchor, reset events, settle, found again by its handle (the 10-22 fix) | util, align |
| `engine/client/lineup.js` | `LineUp`: Aligner + keeper + session + saving, its buttons (`lineUp`, `p1create` ...), rows and info for the menu, marks to draw | align, session, anchor |
| `engine/client/cams.js` | the real cameras of the room: `clean` / `event` (a `cam+` event), `toOwn` (into a headset's floor plan), `aimPoint`, `lookAt`; the session's built-in kinds `cam+` / `cam-` keep them as **owned things** (hub `own`: the connection that aligned a camera owns it, a headset only `ask`s it to move: `session.moveCamera`, `resetCamera`) | align |
| `engine/client/calscreen.js` | another screen for the webcam calibration (a phone for a laptop's own webcam): the Document's `cscr` / `ccal` checks, the flash schedule on the server's clock (section 6c) | - |
| `engine/client/camknobs.js` | the three knobs a headset hangs in front of each real camera while lining up (pinch: the camera moves a twentieth as far as the hand, keeping its aim point) | cams |
| `engine/client/webcam/*.js` | the webcam page (section 6c): geometry (`webcam`), printed-marker detector (`markers`, `fovcapture`), per-camera profiles (`webcamcal`), lens (`lens`, `lensfit`, `overlaylens`, `lenspass`), screen tests (`screencodes`, `boardcapture`, `latency`, `calmode`), what to show and what hides what (`mixedshow`, `occluders`, and people: `bodyproxy`, `peoplecut`, `segmenter`), moving a camera by hand (`camadjust`, and one placed by hand: `handcam`), the DOM (`webcamview`, `page`), the page itself (`mixed`, `start`) | everything plain, THREE for the lens pass and the occluders |
| `engine/client/dim.js` | the room's dim: how dark and grey the real room is drawn (passthrough and webcam pictures), a fade on the server's clock, the same for everybody; drawn by `xr/dim3d.js` (a layer after the hand cutouts, before the virtual world). **Relight**: the app's lights light the real room (`app.relight`): the room scan's surfaces draw the layer themselves, lifted and warmed round each light (`reach`, `relit`), each pixel once (the nearest surface draws, so a table top and the floor behind it never dim it twice), less where the room's solid things (`room.js boxes`: walls, table tops, furniture) stand in the light's way, with soft edges (`block`, `seen`); the plain layer covers the rest | util (session's kind `dim`) |
| `engine/client/room.js` | the room: a headset's planes on its floor plan, the server's room in the common frame (uploaded once by the first headset when the server has none, or by the Upload button); `kind` (table, solid, wall ...), `support`, `ceiling` and `pushOut` for an app's physics; the room's real ceiling lights (`lights`: the scan's lamps and the ones players marked, the document's `rlight`; `LightMarker`: marking them with a pinch at the ceiling) | session, align |
| `engine/client/props.js` | **props** (2026-12-14): shared boxes on the physics that any hand or controller pushes, holds (turned with it), throws, carries on a flat hand, steers in the room model; one Body per set, in the common frame; the host runs the same specs (`hostSetup`); createApp's `props` wires, draws (`xr/props3d.js`) and puts them in the room model | physics, grab, body, wire |
| `engine/client/settings.js` | `make({ game, player })`: the Session's settings and `press` from one table (toggles, cycles, choices, steps) | - |
| `engine/client/grab.js` | the gestures of a hand, for any app: a pinch and a fist (grips), pointing (a ray, and what it hits: `pointAt`), a flat hand as a platform (palm up or down), from anybody's hand sources | hands, room |
| `engine/client/model.js` | the room model: a small copy of the room to move things in (scale, the way between the room and the model, its handles, this page's hands at every open model) | grab, util |
| `engine/client/sysmenu.js` | the engine's own menu on the inside of the left wrist (folded: a 2 x 2 cm logo button; open: a card of six places, Home / Line up / Spot / Exit asks again, under a fold arrow; docs/WRIST-MENU-SPEC.md), shared like every menu (panel `wrist`, state in the menus' info.sys) | lineup, menus, follow |
| `engine/client/clicks.js` | the menu's two clicks (press, release), made on the fly with Web Audio and played from the button's place | - |
| `engine/client/host.js` | the host process (Node): the app's own simulation on the PC, holding what nobody touches | everything plain |
| `engine/client/all.js` | the browser's one-tag loader for all of the above | - |
| `engine/client/xr/*.js` | ES modules, THREE handed in: `session.js` (enter MR, resets, the `shared` probe, the anchor's XR calls), `input.js` (hands and controllers from the frame), `ghost.js` (ghost fingers), `players3d.js` (the others' hands, heads and feet, line-up marks and knobs), `panel3d.js` (a menu panel drawn from a grid), `room3d.js` (the room's outlines), `feet3d.js` (shoes), `handmask.js` (the hand cutouts; `app.coverHand` switches one off joint by joint while the app draws something over that hand), `handwall.js` (the hand window on a wall), `pointer3d.js` (pointing rays), `roommodel3d.js` (the room model), `cammark3d.js` (the real cameras, one drawing for headsets and PC pages), `dim3d.js` (the room's dim, headsets and webcam pages; its **covers**: a real hand or person dims and lights itself from where it is, so the walls' relight and its hard shadow edges are never painted over it: issue #5), `controllers3d.js` (every controller drawn as its own model, from the XR grips or from presence), `props3d.js` (the props' meshes), `app.js` (createApp) | the plain files |

## 4. The packets

Every binary packet: `u8 type, u8 sender slot (written by the hub), u32 sender clock (ms)`, then the body. Built in: `P` (2, presence:
head + up to 8 sources, a hand as 25 joints in mm; byte for byte Nudgy's; a controller adds its turn and buttons: wire.js flags 32 and 64), `M` (4, JSON). An app registers its own with
`wire.register({ type, name, pack, unpack, blend, token })`; a type that belongs to a token is named in the server's `owned` so that only
the holder is heard. Every receiver drops a packet older than the newest from the same sender (`Guard`).

The cube's packet (16, pps/cube/cube.js) is 56 bytes: x, y, z, the orientation as a quaternion, the velocity, the spin, flags (14 float32, the common frame); lend slerps the orientation.

### 4a. Physics (engine/client/physics.js, 2026-10-26)

Rigid boxes with a position, a quaternion, a velocity and a spin; M.physics.World steps them in fixed substeps (1/240 s, at most 5 mm of movement per substep, so a throw at 10 m/s cannot pass a table or a wall). A body touches the room by its corners against the floor, levels, walls and blocks (
oom.js: tables and solid objects) and by the blocks' edges (sampled every 3 cm) against its faces. Sequential impulses give restitution (0.45, hard plastic) and Coulomb friction (0.45 static, 0.4 kinetic); mass is density (1050) times volume; a little angular damping and rolling resistance let it come to rest on a face; a body sleeps after 0.5 s of calm. Hands are kinematic: spheres (handSpheres) and a plate for a flat hand (plate), with the speed they had in the last frame (clamped to 4 m/s). World.hold is a motor towards a pose (a pinch or fist hold: it turns with the hand), 
elease keeps the speed and spin (a throw). Boxes touch each other: the axis of least overlap among the six face axes, the facing face of the other box clipped to the reference face, up to eight contacts; impulses are warm-started from the last substep, 12 rounds (30 when boxes touch boxes, fewer for a big heap), and a body that a moving one is about to hit wakes up. `World({ budgetMs })` stops stepping when a frame has used that much time and the world runs slow for that frame (`lagged`). `registerPacket({ type, name, token })` makes the 56-byte body packet (the cube is 16, the lab's boxes 17-21). Only the holder of a body's token simulates it; the others draw its packets (the network state wins). The design is docs/superpowers/specs/2026-10-26-physics-design.md.

**Jolt (2026-10-26, Marek: "go with Jolt").** On the PC host the same `World` interface runs on Jolt Physics (`engine/client/physics-jolt.js`, `M.physics.JoltWorld`; the `jolt-physics` npm package, MIT, the C++ engine built to WebAssembly; the repo's first dependency, host only: headsets never load it). `await M.physics.jolt.load()` once, then `new M.physics.JoltWorld({ gravity, room, sleepAfter, sleepV })` has `add, remove, setRoom, wake, setHands, hold, release, step` like the built-in one, and bodies stay the plain `makeBox` objects (a caller that writes `p, q, v, w, asleep` between steps is seen; Jolt's state is copied back in place after each step). The room is static bodies (floor, thick walls, convex hulls of tables and solid objects), rebuilt only when its numbers change; hands are kinematic bodies moved at most 4 m/s; `hold` is the same velocity motor with gravity off while held. Jolt has one friction number per body (the kinetic one is used) and no rolling resistance; its sleeping replaces the built-in `calm` timer. A lab pile of 50 cubes: 0.3 ms a frame on Jolt, 3.1 ms built-in (Node, same scenario, worst frame 6 ms against 40 ms). Used by the lab host (`apps/lab/host.js`) and the cube host (`apps/cube/host.js`: `new Cube(cfg, M.physics.JoltWorld)`), with the built-in as the fallback when the package is missing; the headset pages still build the built-in `World` (they only draw what a host sends, or simulate when there is no host). Hands move at their own smoothed speed (presence.js), not at the speed of the jumps of their position, and do not bounce a cube; the lab's cube count has no limit (`JoltWorld` makes a bigger system when the bodies come near its capacity). Every world holds a few MB of the WebAssembly's memory: `destroy()` frees it. Host modules' `setup` may be async. A hold may have a **force** (`hold(b, target, { force: N, speed })`, 2026-10-27, apps/jenga): the body stays dynamic and a force of at most N newtons, applied inside every substep, pulls it to the target. The velocity motor sets a velocity before the step and the solver's friction cancels it in the same step when the body carries a load, so a block under a tower did not move; a force-limited grip pulls it out, takes its share of the load like its neighbours (a kinematic grip is infinitely stiff and carries all of it: the tower above came out with it) and gives when it is jammed. The world takes Jolt's solver knobs as options (`velocitySteps`, `positionSteps`, `speculative`, `baumgarte`, `minBounceV`); a tower of 54 pine blocks stands still and sleeps on 20 + 6 steps at 1/240 s, with `slop`, `sleepV` and `maxMove` scaled to the block size. Tests: `engine/test/physics-jolt.test.js`.

Measured in Nudgy (2026-10-15): head and two full hands 325 B at 45/s, the loco's state 268 B at 45/s; about 130 kbit/s a headset. Round
trip through the PC about 12 ms; the problem is not the median but stalls on Wi-Fi (TCP waits for a lost packet).

## 5. The document's events

An event is `{ k, ...the app's fields, key?, drop?, clear?, scope?, own?, gone? }`. The kind (registered with the Session) says what it
does (`apply`) and how it is kept (`keep`, which adds the hub's fields before it is sent). The hub never reads the app's fields. Rules:

- An event with a key **says all of the thing** (send the whole mark again to change it). The hub keeps the newest per key, in order.
- `scope: 'slot'` things go when their player leaves; everything else stays (the room stays when its supplier leaves: Nudgy 2026-10-21).
- `own: true` makes it the sender connection's; `gone` is what everyone is told when that connection goes.
- A newcomer gets the kept events in `hello.doc` and applies them in order: the server's world is the world. The first player into an
  empty server publishes its own (`first`).
- Alone (no link), `emit` applies at once: the same code path.

## 6. Who simulates (tokens)

`bodies` (in `mumr.json`) always have a holder while anyone is here: the earliest player, then whoever reaches. Other tokens are made by
their first claim and fall to nobody when the holder leaves. A holder that says nothing for 2.5 s while someone else is alive loses its
tokens (a page that is not in front ticks once a second). `busy` (a hand is on it) blocks claims; the toucher never waits for the network:
it simulates locally with everybody's hands from the frame it touches, and the holder's state corrects small differences afterwards.

## 6a. The host

An app may have a host (`mumr.json` `"host": "host.js"`): the server starts `node engine/client/host.js` with the app's host module and starts
it again when it ends. The host joins in slot 15 with role `host`: not a player (not counted, no hands, no menu, marked `host` in hello and
`peer`), lined up by being the common frame. It runs the app's own plain simulation with everybody's hands. Bodies go to it first: when
their holder releases them (a body at rest that nobody of that page touches is released after 0.6 s), leaves or goes silent. A touch
still takes a body from it at once. So the world goes on, and stays where it was left, when every headset has gone.

## 6b. Coming back after a drop

A player's hello carries a `key`. When its connection goes (a Wi-Fi stall: the page gives up after 4 s; a reload), the hub keeps its
place for 10 s: the slot, its settings, line-up and owned things stay and the others are not told it left; only its tokens go to others
at once. The link rejoins with `{ resume: { slot, key } }` and gets the same slot back (`hello.resumed`), also while the hub still holds
the old connection (that one is closed). A page that closes on purpose sends `bye` and is gone at once.

## 6c. The webcam page (engine/client/webcam/, ported from Nudgy 2026-10-26)

A PC page that draws the shared world over the live picture of a webcam, so that someone without a headset can watch (and record) what the players do
in the real room. It is a **watcher** (a WorldFeed, the viewer role) on top of an app's PC view: `<script type="module" src="/mumr/webcam/start.js">`
after the view's own script (apps/cube/webcam.html), which waits for `window.view` and builds the panels itself (`page.js`).

- **What the view hands over** (`window.view`): `feed`, `scene`, `camera`, `renderer`, `orbit` (the controls: `update()` is called once a frame just
  before drawing, and the page replaces it), `setDelay(ms)`, `camMarks` (xr/cammark3d.js), and `parts`, the objects of each switch of the Show menu
  (mixedshow.js: hands, head, floor, grid, marks, cameras, walls, boxes, menus; a part the view does not give is greyed out).
- **Placing the camera:** the player clicks the line-up's three floor spots in the picture (a zoomed box, arrow keys), or presses **Find points**: the
  printed sheets 1 to 3 are one big marker each (2026-12-15; tools/make_align_sheets.py, markers.js `SPOT_CODES`, `findSpots`) with a white circle
  20 mm across and a black dot 5 mm across at its centre, and the page puts each spot where its marker's diagonals cross, averaged over 8 frames.
  The headsets' line-up does not change: a fingertip on the dot, by hand. The spots are known numbers in
  the common frame (spot 1 at the origin, spot 2 on the x axis `dist` away, the check mark: `spotsFromDoc`). A Levenberg-Marquardt solve gives the
  camera's place and aim; the field of view comes from the printed sheet 4 (four markers the page finds by itself and shoots when the sheet is still) or
  is typed or assumed (70 degrees).
- **The camera is an object of the shared world** (rule 1): the page announces it as an owned `cam+` (an id of its own for each page load), every
  headset draws it small where it really is, every PC view too, and while a player lines up three knobs hang in front of it: a headset's pinch becomes
  `session.moveCamera`, which reaches only the owner (the page), which moves the camera keeping its aim point (camadjust.js) and announces it again.
- **Placed by hand** (2026-10-31, for close-ups where the spots are not all in the picture): the page's **Place by hand** puts a camera into the room
  (`cam+` with `hand: true`); a headset that lines up sees a fourth, white knob on the camera itself that moves it one to one (camknobs.js), carries it to
  the real camera, and the page's **Aim** click on one spot it sees turns it (handcam.js: the ray through that pixel passes through the spot, no roll),
  or **Find points** does it from the printed sheet it sees in the most frames (2026-12-15).
- **The camera menu** (the wrist menu's Line up > Cameras, sysmenu.js): which camera the knobs hang at (Camera 1 of 2: a press takes the next),
  **Place in front of me** (at arm's length, a little under the eyes: a camera put behind a wall is reached again), **Rough move** (its body taken
  and carried one to one, like any other thing) and **Reset position**, for that camera only.
- **The overlay is bent, the picture is not:** a camera profile (field of view, lens `a1 a2`, latency) is made in the calibration mode (sheet 4; the
  laptop's screen shown to the camera for the lens and the latency). With a lens the world is rendered with a wider frustum into a target and warped by the
  lens on the way to the screen (lenspass.js); the world is drawn `latency` ms in the past so that hands and picture agree.
- **A camera that cannot see its own screen** (a laptop's built-in webcam; 2026-12-14): the calibration's first page has "Marks and flashes on: another
  screen". A phone, a tablet or another computer opens `/mumr/webcam/calscreen.html`, which says it is there and how big it is (the Document's `cscr`, owned
  by that page); the webcam page tells it what to show (`ccal`, owned by the webcam page: the corner marks, the board laid out for that screen's size, or the
  flashes). The flashes follow a schedule on the server's clock, so the webcam page knows when each flip happened on the other screen without being told
  (calscreen.js `colourAt`). The other screen plays each flash on ONE clock guess taken when the flash starts, the quickest recent ping's (link.js
  `clockBest`: wrong by at most half its round trip), not the link's running average, which moves with every ping and moved the flips with it (2026-12-15:
  irregular flashes, a latency that changed from run to run). It says that round trip ('cscr' `rtt`), and the result says how well the clock is known. With another screen, **Field of view** is measured from that screen's board too, not sheet 4
  (calmode.js `choose('fov', { board: true })`: the board step, whose fit gives the angle from the views at an angle, and the lens with it; a phone's pixels
  are square, so the board's shape is known and its size does not matter): one step, Field of view and distortion. The angle is fitted from every snapshot at
  once (lensfit.js `focal`: one focal length, the lens and each snapshot's pose against every marker corner, in the picture's own pixels, by
  Levenberg-Marquardt), with its own spread; it is taken only when that is under a degree (calmode.js `MAX_SIGMA`), else more tilted views are asked for
  (2026-12-14: each snapshot's own angle, then their median, gave anything from 63 to 72 degrees for one webcam). While it measures, the webcam page
  shows the camera's picture mirrored (on at first: the player holds the phone up to the laptop), the markers the detector sees (green) and where the
  board should be for the next snapshot (a dashed outline, boardcapture.js `target`: a nominal camera, a guide only); the outline and the line saying
  what is wanted stay until that snapshot is taken. The latency flashes the whole screen, starting white with the corner marks for 2 s (auto exposure settles
  on the bright screen), and each camera frame is timed by its `presentationTime` (a busy page does not delay that). One flip is off by tens of ms either
  way (the camera's frame phase, the screen's own frames, auto exposure: 82 to 157 ms already at capture for a laptop webcam and a phone, 2026-12-15),
  so a run is 30 flips of 0.6 to 0.9 s and says how far its median may be off (latency.js `seMs`, robust; over 8 ms it says so). Measured live: 12 flips
  gave 127 to 152 ms over four runs, 30 flips 137, 141 and 143 (each give or take 3 to 4). Each run's flips, levels and frame times go to the server's log. Rehearsed: the same latency within the rehearsal's noise as this
  page's own screen, and the lens fitted to within 0.01 of the painted one.
- **The real room hides the world** (occluders.js): a depth-only box for each wall, table top and solid object of the server's room (`room.js boxes`, the same boxes that throw the shadows of the app's lights).
  The room's things only: people are the next bullet's.
- **Real people hide the world** (2026-10-31, remade 2026-12-14 for issue #6; the Show menu's People cutout: None / Crude / ML cutout): every player whose headset is in mixed reality (the menus' `info.xr`; a PC tab or a headset on a table is nobody) gets a body-sized stand-in (bodyproxy.js: a head sphere, a chest and legs to the floor, arms from shoulders worked out from the heading, the fingers along the 25 joints), built from the presence stream at the world's time (DELAY ms in the past, so that it sits on the person as the picture shows them) and drawn depth-only before the room's dim (peoplecut.js: spheres, open cylinders and quads, three instanced draws; while the dim covers people they are its covers: dim3d.js). **Crude** stops there. **ML cutout**: MediaPipe's pose landmarker (segmenter.js, loaded on first use from jsDelivr and Google's model store) finds up to four people in the picture, each with 33 landmarks and a mask; peoplematch.js pairs them with the players by their projected eyes and wrists, measured in metres at each player's distance. Each player's stand-in, and a quad facing the camera just in front of their eyes (the fill: legs, a seated or bent body), are kept only where THAT person's mask is; the confidence is a moving average over frames (no flicker) blended between its pixels (a smooth edge). A player the detector does not see gets nothing; a person no headset knows is left alone (no depth for them). No mask yet, or none to be had: crude, and the info line says why. Only what this page draws (Rule 1): it reads the presence it already gets and sends nothing. `?people=debug` draws the stand-ins as wireframes.
- **Picture size** (2027-01-01): the page asks the camera for 1920 x 1080 and takes what it gives (1280 x 720 until then). The markers are looked for at 1280 wide
  (markers.js `readSize`: the detector's window and the steadiness limits are pixels) and given back in the picture's own pixels. Field of view and lens do not
  depend on the size (an angle, and parts of the picture's diagonal), but a camera may cut out another part of its chip or be slower at another size. So every
  number keeps the size it was measured in (webcamcal.js `at`), what was measured at the camera's other size of the same shape is taken over, and the panel says
  MEASURED IN A 1280 x 720 PICTURE until it is measured again. The clicks are not taken over.
- **The recorder** (recorder.js; the numbers and decisions in recplan.js): the canvas at the camera's size, 0.36 bits a pixel (22.4 Mbit/s, 10 GB an hour, at
  1920 x 1080 and 30 a second), HEVC where the browser has it, else H.264, on the graphics chip where it can. The file grows on the disk in the browser's private
  storage (recfile.js; recwriter.js is its worker, whose writes are there even if the tab dies), as an .mp4 in fragments of about two seconds. At the end the browser copies
  it to Downloads; the kept one is listed on the panel with Save and Delete, and so is one that a page that died left behind. Every ten seconds it looks whether 1 GB is still
  free, by making an empty file that long for a moment (no browser tells the real free space); if not it stops with the file whole and says so. When fewer than 80 % of
  the pictures are recorded for ten seconds the canvas is drawn with 720 lines from there on and the panel says so; the file, the camera and the calibration stay as they are.
  A page must not reload itself while `window.mixed.rec.busy`.
  Measured 2027-01-01 on the PC that also runs the game (i5-1135G7, on mains power, 30 a second asked, a match, a made-up moving camera): Edge, 10 minutes at 1920 x 1080: 29.95 pictures
  a second, 22.4 Mbit/s, 1.7 GB, the page at 60 a second and no bigger in memory at the end. Firefox, where taking a picture from the canvas stops the page for about 30 ms:
  23 to 25 a second at 1920 x 1080, and 720 lines when the PC has other work. On battery the processor runs at half its speed, and Edge too falls back to 720 lines.
  So record with Edge, and on mains power.
- Everything that is only this browser's business (clicks, profiles, the Show menu, which panels are rolled up) is kept in `localStorage` under
  `mumr.webcam.*` (Nudgy's `nudgy.mr.webcam.*` are read once when the new key is empty) and changes nothing in the world, except the camera it announces.

## 7. Invariants

1. Everything in the world is shared: every player sees it and can interact with it; every PC viewer sees it.
2. Send in the common frame through `Space`; never a headset's own coordinates; never trust the slot byte.
3. Interaction is physical and literal: a touch is a touch, no gesture guessing.
4. A newcomer gets the current state; a leaver leaves nothing half there.
5. Alone, the same code path.
6. A page of another build is refused (and reloads itself): a headset running an old page explains most "half of it works" reports.
7. Logging runs all the time and does not depend on the frame loop.
8. Test with two pretend headsets in Node (`engine/test/hubfake.js`), then two tabs, then two headsets with the server log running first.
