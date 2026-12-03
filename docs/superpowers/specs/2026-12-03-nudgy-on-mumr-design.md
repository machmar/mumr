# Nudgy on MUMR: design (PLAN phase 7)

Date: 2026-12-03. Status: draft, waiting for Marek's approval.

## 1. Intent

Nudgy's mixed-reality page (Project2 `simulator/mr.html` + `simulator/mr/`, last changed 2026-10-22) carries its own copy of what became
MUMR's engine. Since then the engine gained about fifty commits that Nudgy does not have (the list Marek saw on 2026-12-03: holder timeout,
hello with the document, quick presses, rejoin, logging, pointing, fist, room picker, room model, hand wall, host, wrist fold, the webcam
recorder, sound mixer, people cutout, hand-placed camera). Marek chose to move Nudgy onto MUMR instead of porting those one by one, so that
Nudgy gets all of them now and whatever MUMR gains later, and there is one engine, not two copies drifting apart.

## 2. Goals, non-goals, anti-goals

Goals
- `apps/nudgy` in the MUMR repo, built on `createApp` (as cube, lab, jenga and lookout are), runs Nudgy's game: the loco and its
  controllers, the balls, the marks, the room as obstacles, the network viewer, the graphs, the settings and buttons, the sounds.
- Every engine feature `createApp` gives an app works in Nudgy: line-up, wrist menu, everybody's menus, presence, ghost fingers, hand
  cutouts, feet, fist and pinch grips, pointing, room upload and picker, room model, hand wall (if switched on), anchor keeping, rejoin,
  the desktop rehearsal, the always-on log, build-stamp reload.
- The PC view (`apps/nudgy/view.html`) and the webcam page (`apps/nudgy/webcam.html`, the engine's page) show the whole Nudgy world.
- Rule 1 holds everywhere (ARCHITECTURE.md): one loco, one set of balls, one viewer, everybody's menus, everything seen from the PC.

Non-goals
- No change to the loco's behaviour: the simulator core, the networks, the supervisor, the physics of the loco and the balls stay
  bit-for-bit Nudgy's. `core/` is copied, never edited in MUMR.
- Nudgy's experiments (WebRTC probe, relay bench, `nvcost.py`, `tune.py`, the calibration rehearsal) do not move. They stay in Project2.
- No new game features beyond what the engine brings.

Anti-goals (a failure even if it runs)
- Something one headset sees or touches that the other does not.
- The loco feels laggier or jerkier to the player touching it than in Nudgy today.
- Project2's working MR page breaks before the new one has passed a two-headset run.
- A second copy of an engine part inside `apps/nudgy` (a private line-up, a private menu system, a private link).

## 3. Constraints

- MUMR is LF (`.gitattributes`), Project2 is CRLF. The sync script copies bytes; git normalises them on commit.
- The engine serves `/mumr/` from `engine/client`; an app is a folder with `mumr.json`, `index.html`, `app.js` (HOWTO-NEW-APP.md).
- The engine's hub has no game knowledge: Nudgy's kinds describe their own keeping (`keep`, `own`, `scope`) and its packets are
  registered with `wire.register`.
- THREE r170 module build, as the engine's other apps. Nudgy's `view/loco_model.js` already takes THREE as an argument.
- Two Quest headsets (Quest 3, Quest Pro) and the PC. Both headsets must stay above Nudgy's current frame rate.
- Nudgy's Node tests (50 files) and Python tests are the record of its behaviour; the ones for Nudgy's own logic move with it.

## 4. Approaches (picked on 2026-12-03)

| | Approach | Trade-off |
|---|---|---|
| **A (picked)** | Rebuild the page on `createApp`; Nudgy's game parts become app modules, engine parts are dropped | Gets every engine feature; the most work (2 700 lines of `app.js` become a few hundred plus modules); Nudgy's own controls take MUMR's form (wrist menu, line-up menu, menu look) |
| B | Keep `app.js`, swap only the lower layers (link, wire, session, hub, align, worldfeed) | Faster, UI unchanged, but pointing, fist, room model, hand wall, wrist fold, rejoin and the host never arrive (they are in `createApp`) |
| C | B first, then A | Safer steps, more total work (B's layer is thrown away) |

Where it lives (picked on 2026-12-03): `apps/nudgy` in MUMR, as Lookout is to Project4. `apps/nudgy/tools/sync-core.js` copies Project2's
`simulator/core/*.js` and `simulator/view/loco_model.js` into `apps/nudgy/core/` and `apps/nudgy/view/`. The repo is public, so Nudgy's
core and trained weights become public with it (Marek knew this when he picked it).

## 5. Where each part of Nudgy goes

Nudgy file (Project2 `simulator/mr/`) -> what replaces it or where it moves. "Engine" = dropped, the engine's does it.

| Nudgy | Becomes |
|---|---|
| `link.js`, `ws.py`, `wire.js` (framing), `align.js`, `session.js`, `hub.py`, `worldfeed.js`, `menus.js`, `serverlog.py`, `events.py`, `observe.py` | Engine (`link`, `wire`, `align.Space`, `session.Session`, `hub.py`, `WorldFeed`, `menus`, `serverlog.py` + `life.js`) |
| `serve_https.py` | `apps/nudgy/start.py`: the engine's `serve` with `GET /networks.json` (the list of trained networks the "loaded" controller offers). `/relay/*` and `/probe/log` are dropped (see 6.2) |
| `hands.js` (fingertip sources, palm platform `withPlat`), `follow.js`, `players3d.js`, `cammark.js`, ghost fingers, hand mask, feet in `app.js` | Engine (`hands`, `grab`, `follow`, `players3d`, `cammark3d`, `ghost`, `handmask`, `feet3d`); Nudgy's ghost colours (idle, touch, hold, point) through `ghostColour` |
| `capture.js` (room setup, once per session), plane and mesh reading in `app.js` | Engine (`room.js`, `sysmenu` Room row, picker) |
| line-up fields, Create/Delete/Lock, spot 3, camera row, room-supply row (`panel.js` while `aligning`) | Engine (`lineup.js`, `sysmenu.js`, camera menu); Nudgy's panel loses its line-up mode |
| `cams.js`, `camknobs.js`, webcam pages (`mixedView.html/js`, `webcam*.js`, `lens*.js`, `calmode.js`, `markers.js`, `boardcapture.js`, `fovcapture.js`, `latency.js`, `screencodes.js`, `occluders.js`, `overlaylens.js`, `mixedshow.js`, `camadjust.js`) | Engine (`cams`, `camknobs`, `engine/client/webcam/*`); `apps/nudgy/webcam.html` as cube's and jenga's, drawing with Nudgy's drawing module |
| `sim.js`, `things.js` (balls), `marks.js`, `stats.js`, `textures.js`, `markdraw.js`, `graphs.js`, `netgraph.js`, `holo.js` | App modules in `apps/nudgy/` (moved, LF, otherwise unchanged where they have no engine dependency) |
| `room.js` (Nudgy's: planes -> obstacles, surfaces, doors, tables solid or drive-under, rugs as floor patches) | App module `apps/nudgy/obstacles.js`: the same derivation, fed from the engine's room (`app.room.local()`, the server's room in this page's floor plan) plus the marks |
| `share.js` + `replica.js` (loco and balls, token `sim`, packet `S` = 1) | A `Body` on token `sim` with Nudgy's packet registered as type 1; `Replica`'s smoothing kept as an app module |
| `holoshare.js` (network viewer, token `holo`, packet `H` = 3) | A `Body` on token `holo`, packet 3 (gains the engine's 4-byte clock) |
| `shared.js` (marks and room events), `session.js` kinds `mark+ mark- mark~ net game player` | Document kinds in `apps/nudgy/doc.js`: `mark+`/`mark-`/`mark~` keyed `mark:<id>`, `net` (the loaded network) keyed `net`; settings through the engine's `game`/`player` |
| `panel.js` (`DEFAULT_STATE`, `GAME_KEYS`, `PLAYER_KEYS`, `CYCLES`, `apply`, `describe`) | `apps/nudgy/logic.js`: the keys and cycles (6.1) as `session.game` / `session.player` / `press`; `apps/nudgy/board.js`: the shared panel's layout and drawing (Nudgy's look, scope, status, buttons), one board for everybody (6.1) |
| `remote.js`, the relay section and PC remote in `app.js`, `view.html`, `view.js` | `apps/nudgy/view.html` on the engine's `WorldFeed` (as cube's and lookout's), drawing with the shared drawing module |
| sounds (`sfx` in `app.js`) | `apps/nudgy/sound.js`, unchanged |
| desktop preview with fixture rooms (`?rooms`) | Engine desktop rehearsal (`?name=A&frame=...`, `?room=demo`) |
| `tools/fakeplayer.js` | Engine `tools/standin.js` |
| `rtcprobe.html`, `tools/relaybench.py`, `tools/rtcpeer.py`, `nvcost.py`, `tune.py`, `tools/calrehearsal.js`, `depmap.py` | Stay in Project2 (experiments and the old map), not moved |

Shared drawing: the loco, balls, marks, obstacles, viewer and graphs are drawn by one module, `apps/nudgy/draw.js`, imported by the
headset page, the PC view and the webcam page (NOTES item 13: drawing code must not drift between them).

## 6. Decisions inside the design

### 6.1 The menus: the wrist menu and one shared Nudgy panel (Marek, 2026-12-03)
Marek: "split the menu, mumr has moved most of the functions to the wrist menu so keep them on there, then make a floating panel in the
same style as it was in the nudgy demo, one global for everyone is enough."
- **The engine's wrist menu** keeps what it does in every MUMR app: line up (spots, check spot, room upload, cameras and the camera
  menu), room setup, exit. Nudgy's own copies of these go (its panel's line-up mode, its Line up and Room setup buttons, its Exit).
- **One floating Nudgy panel for everybody**, in the Nudgy demo's look (dark card, the live scope of the three network inputs and the
  output, the status block, the buttons; Nudgy's `panel.js` drawing). It is a `createApp` **board** (`boards: [{ id: 'nudgy', panel: false
  }]`): one thing in the room, posed in the common frame from the Document (`board` kind), drawn by the app the same for every player,
  pressed by anybody's fingertip (`app.boardTouches`). Anyone moves it with a pinch on its title bar or a fist (grab.js), as Lookout's
  console. No player has a menu of their own (`menu: false`).
- Its buttons: Controller, Battery, Floor, Mode, Rug type, Loco here, Obstacles, Tables, Network, Ball, Feet. A button that is a player's
  own (Mode, Rug type: what that player's hands do) acts for the player who pressed it, and the panel shows the presser's value while the
  fingertip is there (my call).
- Dropped because one shared panel replaces them: Follows you / Pinned here (it stays where it was put), Expand / split graphs, the wrist
  graphs card (`wrist`, `wristMode`), Panel hidden, Ghost fingers (the engine draws them).
- Rule 1 makes two of Nudgy's player keys game keys: Obstacles shown/hidden and Feet (off / show / kick) are one setting for everybody.
  Keys after the move: game `ctrl battery floor tablesSolid showObstacles netView hasNet netName balls feet`; player `mode rugType`.
- Engine work: none for the panel (boards with `panel: false` exist). `createApp`'s `feet` is fixed at start; if it cannot change while the
  page runs, add a setter (`app.feet.mode = ...`).

### 6.2 The PC view (Marek, 2026-12-03: "pc view only shows the global shared menu")
The PC view draws the world and the shared Nudgy panel, not the players' wrist menus. It only watches: Nudgy's PC remote (`/relay/*`:
pressing a headset's buttons, switching feet, panel hidden and foveation from the PC) goes, with no replacement.

### 6.3 Who simulates the loco
Today the headset whose player touched the loco last runs the simulation (token `sim`, touch policy). Phase 1 keeps exactly that. A
later, separate phase adds the engine's host (`host.js`, a Node process on the PC, as cube's) holding `sim` while nobody touches it, so the
loco keeps running when both headsets are off, and a hand takes the token back at once as now. The core already runs in Node
(`worker.js`, the tests). This phase is dropped if the touching player feels any lag from it.

### 6.4 The room as obstacles
The engine's room is one scan for everybody (the server's). Nudgy derives its obstacles from planes and meshes; `obstacles.js` does the
same from the engine's room data, so the loco crashes into and rides on the same things for every player. "Tables: solid / drive under" and
"Obstacles: shown / hidden" stay Nudgy's buttons.

### 6.5 Packets and tokens
`mumr.json`: `{"title": "Nudgy", "index": "index.html", "bodies": ["sim", "holo"], "owned": {"1": "sim", "3": "holo"}, "max_peers": 4}`.
`S` (1) is byte-identical to the engine header already (its clock is in bytes 2-5); `H` (3) gains the clock. `M` is the engine's.

## 7. Phases

Each phase ends runnable with two desktop tabs (`?name=A&frame=0,0,0`, `?name=B&frame=1,0.5,40`) and its Node tests green.

1. **Skeleton.** `apps/nudgy` from the template; `tools/sync-core.js`; `mumr.json`; `start.py` with `/networks.json`; the loco drawn on
   the floor; the shared Nudgy panel (board) with its buttons working for everybody, movable by pinch and fist.
2. **Loco and balls.** The `sim` Body (packet 1, Replica smoothing), `sim.js` and `things.js` driven by everybody's hands and feet,
   Loco here, the leash, balls (drop, add, take away), sounds. Tests: two pretend headsets hand the loco over and see one ball.
3. **Room and marks.** `obstacles.js` from the engine room, marks as Document kinds, the play / box / rug / erase modes with the pinch and
   the pointing ray, rug types, tables solid.
4. **Network viewer.** The `holo` Body, `holo.js` + `netgraph.js` drawing, the loaded network (`net` kind, `/networks.json`).
5. **The panel's live scope and status** (Nudgy's graphs on the shared panel, fed from whoever runs the loco).
6. **PC view and webcam page** (`view.html`, `webcam.html` on the shared drawing module; the PC shows the shared panel only, 6.2).
7. **Two-headset run** with the server log running first: loco, balls, marks, room, settings, menus, viewer, cameras, take-off/put-on,
   and the engine features of section 2. Then Marek decides what happens to Project2's own MR page.
8. **Host** (6.3), separate, optional.

## 8. Testing

- Node tests for the app's logic with two pretend headsets (`engine/test/hubfake.js`): settings, kinds, the `sim` and `holo` Bodies
  handed over, a joiner getting the loco, the balls and the marks, a leaver leaving nothing half there.
- Nudgy's own logic tests move with their modules (sim, things, marks, room derivation, graphs, netgraph, holo, panel layout).
- The engine's tests stay green (`node --test`, Python `server/tests`).
- Two tabs plus `view.html` for every phase; `tools/standin.js` as a stand-in player.
- One two-headset session at the end (phase 7), with the reports saying how each player sees and touches each thing.

## 9. Calls made without Marek (check these)

- `lookout` was fast-forwarded into `main` (Marek's word, 2026-12-03) and the work is on branch `nudgy` from `main` (`f699d55`). Nothing
  pushed until Marek says so.
- The panel's first place: 0.8 m in front of the first player in, at chest height, facing them; Loco here puts the loco in front of the
  presser as before.
- The host (6.3) is a separate last phase, so phases 1-7 change nothing about who simulates.
- The experiments in section 5's last row stay in Project2.

## 10. Changes after approval (2026-12-03, while building)

- Mode and Rug type on the shared panel show **every player's** value ("P1 play · P2 mark a box"), the same on every page (rule 1), not
  the presser's value while the fingertip is there (the engine's board touches do not say whose finger it is).
- The panel's banner is a kept `say` event, its status is the loco holder's (the `scope` event): every page and the PC show the same panel.
- Marking aims at the floor under the pinching fingers (Project2 aimed with a ray from the hand).
- No `mark~` kind: a rug's new type is its whole `mark+` again (the server keeps the newest event per key).
- **Open:** the outline of a mark being drawn (the preview) is seen only by the player drawing it, as in Project2; everybody sees the mark
  once it is finished. Sharing it needs a streamed event of its own (a later change).

## 11. Left to the builder

- Module boundaries inside `apps/nudgy` beyond the table in section 5.
- Whether `Replica` becomes an engine helper (only if a second app needs it).
- How Nudgy's 50 test files split into moved, rewritten and dropped (dropped only when the engine's tests cover the same thing).
- Exact menu row arrangement of the 14 buttons in `menus.grid`.
