# Nudgy (MUMR app)

Nudgy's mixed-reality game on MUMR: the loco (Project2's simulator core and its trained networks) in a real room, for up to four headsets.
Design: `docs/superpowers/specs/2026-12-03-nudgy-on-mumr-design.md`; plan: `docs/superpowers/plans/2026-12-03-nudgy-on-mumr.md`.
Rule 1 holds (ARCHITECTURE.md): one loco, one set of balls, one network viewer, one shared panel, for everybody and the PC view.

```bash
node tools/run.js nudgy --http                # (runs start.py) two browser WINDOWS side by side: /?name=A&frame=0,0,0   /?name=B&frame=1,0.5,40   (&room=demo: a made-up room)
node tools/run.js nudgy                       # headsets: https://<PC>:8443/   PC view: /view.html   webcam: /webcam.html
node apps/nudgy/tools/sync-core.js            # copy Project2's simulator/core, view/loco_model.js, networks/ and the core's tests here
node --test "apps/nudgy/*.test.js" "apps/nudgy/test/**/*.test.js" "apps/nudgy/tools/*.test.js"
```

Two tabs in one browser window do not both run (a tab that is not in front gets no frames), and an iframe is the same player as its
page (the engine's rejoin keeps the player in sessionStorage): rehearse two players in two windows. `__mumr.poke(x, y, pinch, fist, z)`
moves the pretend hand from a script.

`core/`, `view/loco_model.js`, `networks/` and `test/core/` are copies made by `tools/sync-core.js`: never edit them here. Change
Project2's simulator, run its tests, then sync again. `mr/` is Nudgy's own game code, moved from Project2's `simulator/mr/` (edited here
from now on; `mr/engine.js` gives it the engine's `align`).

| Where | What |
|---|---|
| `mumr.json` | tokens `sim` (the loco and the balls, packet 1) and `holo` (the network viewer, packet 3) |
| `start.py` | the engine's server plus `GET /networks.json` (the files in `networks/`) |
| `logic.js` | the settings: game `ctrl battery floor tablesSolid showObstacles netView hasNet netName balls feet`, player `mode rugType`, what a press does |
| `board.js` | the ONE shared Nudgy panel: its layout (eleven buttons), its hit test, its drawing in the Nudgy demo's look (scope, status, buttons, the banner) |
| `doc.js` | the Document kinds `mark+ mark- net board scope`, where the panel stands, carrying it (a pinch on its title bar or a fist) |
| `sources.js` | everybody's hands (and feet, while Feet is 'kick') for the simulation, each flat hand with its platform |
| `roomplanes.js` | the server's room (engine room.js) as the XR planes Nudgy's Room makes its obstacles from |
| `loco.js` | the loco and the balls as an engine Body (Project2's share.js, replica.js, capture.js rules) |
| `viewer.js` | the network viewer as an engine Body (Project2's holoshare.js rules) |
| `draw.js`, `draw/viewer3d.js` | the drawing, one module for the headset page, the PC view and the webcam page |
| `app.js`, `sound.js` | the headset page on `createApp` (and the desktop rehearsal), the clicks |
| `view.html/js`, `webcam.html` | the PC view (the world and the shared panel only; it only watches) and the webcam page on it |
| `mr/` | Nudgy's game code: sim, things (balls), marks, room (planes to obstacles), stats, graphs, netgraph, holo, capture, replica, textures, markdraw, wire |
| `tools/sync-core.js` | the copy from Project2 (tested: `tools/sync-core.test.js`) |

What MUMR does instead of Project2's own code: the link, wire framing, session, hub, line-up (spots, check spot, the camera row), the room
(one scan for everybody, the room picker, uploads), the wrist menu (line up, room setup, exit), hands and gestures (pinch, fist, pointing),
ghost fingers, hand cutouts, feet, the anchor keeper, rejoin, the PC feed, the webcam page, the always-on log.

Left out on purpose (spec 6.1, 6.2): each player's own floating menu (one shared panel instead), its Follows you / Pinned here, the graphs
out of the panel and split, the wrist graphs card, Panel hidden and the Ghost fingers switch; the PC remote (`/relay/*`: the PC view only
watches); Nudgy's mesh obstacles (the server's room has planes only); Project2's experiments (WebRTC probe, relay bench, nvcost, tune).
Marking aims at the floor under the pinching fingers (Project2 aimed with a ray). Not on a headset yet (docs/PLAN.md section 4).

Open: the outline of a mark being drawn is seen only by the player drawing it (as in Project2); the finished mark is everybody's (spec 10).
