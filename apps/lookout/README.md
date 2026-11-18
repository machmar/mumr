# Lookout (MUMR app)

The Lookout bird feeder, life-size, in a real room. It runs **the product simulator's own code** (DESIGN.md section 17): Project4's `simulator/host.js` is the world, its `core/` mirrors
on every page (`L.RemoteWorld`), its `scene.js` draws the house, the animals and the weather, its `app.html` + `appui/ui.js` are the phone, its `audio.js` is the sound. This app adds only what a
room needs: the line-up, the common frame, hands, the console, the garden (where the waiting tree and the window's exits are) and the props. Design: `Project4/docs/mumr/DESIGN.md`.
Rule 1 holds: pages draw, the simulator's host simulates.

```bash
node tools/run.js lookout --http          # (runs start.py: the engine's server plus the simulator's gallery) tabs: /?name=A&frame=0,0,0   /?name=B&frame=1,0.5,40   and the PC view: /view.html
node --test "apps/lookout/*.test.js"      # the host with a stand-in simulator, ctl, ops, flight, touch, and the product core's own tests (core.test.js, about a minute)
node apps/lookout/tools/sync-core.js      # copy Project4's simulator core/, view/scene.js, view/audio.js, app.html, appui/ui.js and the core test here (never edit those copies)
node apps/lookout/tools/make-branch-tips.js   # branch.js from look/props3d.js waitingBranch (only if that asset changes)
node apps/lookout/tools/save-server.js    # dev: PNGs POSTed to :8791/save/<name>.png land in review/ (window.view.shot('name') in the PC view)
```

Needs `Project4/simulator/` next to the repo (`LOOKOUT_SIM` names its host.js if it is elsewhere). The world is saved in `state/` (gitignored). Dev knobs (environment): `LOOKOUT_SPEED`
(sim seconds per second at the start), `LOOKOUT_JUMP` (dawn, morning, noon, dusk). PC view: `?shot=hero|feeder|birds|branch`.

| Where | What |
|---|---|
| `mumr.json`, `host.js` | the host spawns the simulator's host.js (`LOOKOUT_STATE`, `LOOKOUT_GARDEN`) and relays its `f`, `d`, `snap`, `settings` and the init reply unchanged as keyed Document things; `session.request('lookout:simhost', op)` is the one door for ops (checked, then written to the simulator's stdin); it keeps the poses (feeder, branch, console, phone) |
| `doc.js` | the Document kinds: `simfull simf simd simsnap simset` (relayed), `simhost`, `feeder branch console ctl bigphone ptap pstore camimg table layout prop fitat` |
| `layout.js` | where everything stands (feeder, branch, console, phone, instruments, props table), and the fit into the scanned room the host does once per room (tested: `layout.test.js`) |
| `props.js` | the four props (seed bag, brush, cloth, baffle): grips, spots on the table and their plates' text, the gesture rules; the rest of the world's events are console buttons (tested: `props.test.js`) |
| `sim.js` | the page's L.RemoteWorld from those things (as `view/main.js`), and the THREE r170 shim that loads the simulator's `scene.js` unchanged (`L.SceneParts`) |
| `draw/world3d.js` | ONE module for the headset page and the PC view: one `THREE.Group` at the feeder's pose holds `scene.js`'s house, squirrel, cat, hawk, precipitation, x-ray; the instanced birds, rail, truth tags and camera are its children |
| `draw/birds.js` | instanced birds (Quest), fed from `RemoteWorld.renderState().birds` |
| `draw/camshot.js` | the phone camera's picture: the simulator's own `L.Scene.prototype.snapshot`, from one page, once a second |
| `sim.html`, `simpage.js` | the desktop simulator's own page (its markup and style from `sim/index.html`) with the PC view behind it instead of its 3D garden: every header button, the World panel, the action buttons, the phone column (the real app) and the dock work, each as the op the simulator's own page sends. Open `/sim.html` (Project4's `start-mumr.bat desktop` does) |
| `phone.js`, `draw/phone3d.js` | the phone: the simulator's app in a hidden 360 x 780 iframe on every page, rasterised at 540 x 1170 (SVG foreignObject: the headset's longest task) at <= 2 Hz, 4 Hz after a touch, and only while it is in sight (the instrument board and the console face too: `inView` in app.js); a tap or a drag on the glass (6 mm in front to 40 mm behind it) is a shared `ptap` event replayed into every iframe; `phone3d.js` is the body, the pose and the board |
| `ops.js`, `ctl.js`, `draw/console3d.js`, `look/console-face.js` | the console: each button is the op the World panel sends (the speed is pressed and the knob turns to it; the time jumps are four buttons); the face is worked out from the RemoteWorld |
| `start.py` | the start script (tools/run.js uses it): the engine's `serve` with the gallery routes (`api/photos`, `api/photo`, also under `/appui/ref/`) answered by Project4's `simulator/serve.py` imported as a module (its `save_photo`, `photo_index` and handler branches; STATE = `state/`); photos are rendered by the page that makes the camera picture, with the simulator's own `L.Scene.prototype.photo` (`draw/camshot.js`) |
| `sound3d.js` | `sim/audio.js` unchanged, each call through an HRTF panner at the bird's room position |
| `flight.js`, `branch.js` | house frame <-> common frame, and the garden (branch tips, window exits, bush) given to the simulator |
| `core/`, `sim/`, `appui/ref/`, `core.test.js` | the simulator's files, copied by `tools/sync-core.js` |
| `look/`, `fonts/` | the design package's assets (colours, materials, birds, tags, props, console face), fonts (OFL) |

Not built yet: the room's light (DESIGN.md 13). Known limits: birds follow the core's paths (no wall avoidance); props have no physics (carried upright, put back on their spot when let go); photos are taken only while a page is open and drawing, and at 60x most requests are 20 sim seconds old before a page sees them (as in the simulator); the camera picture is made by the page whose picture came in last, and another page takes over when it is 2.5 s late (a hidden tab); a page sends none before it knows the server's clock. The feeder, the waiting branch, the phone, the console, the instrument board and the props table move by a pinch on their body (not the glass) or a fist anywhere on them (the engine's grab.js fist; a fist also picks up a prop): they follow the hand over the floor and up (their pose's `z`, 0 to 2 m), and turn about the vertical as much as the hand turns (the line across its knuckles); they stay upright (a tipped feeder would tip the simulator's birds). A held prop follows the hand's whole turn (`q`, from the wrist and the knuckles), and its grips and working end go with it (props.js `at`); let go, it goes back upright to its spot. The props go with their table. When a headset uploads the room, its page says where its person stands and looks (`fitat`), and the host builds the set round them, at every upload (the same room again too): they stand on the viewing spot, the feeder ahead of where they look, and each thing goes to the nearest free place to its own place in the set, on the floor they stand on, clear of walls, furniture, them and the other things, with no wall or tall furniture between them and it (layout.js `fit(room, R, at)`, about 20 ms). Lifted things keep their feet on the floor: the tables' legs, the board's stand and the feeder's pole grow down to it (the console's shadow stays on it); the branch's vase goes up with it. The desktop rehearsal does the same with the mouse (Shift: a pinch, Ctrl: a fist). A headset that is not lined up uses its own frame for its hands (alone, that is the frame the world is drawn in); the room scan goes to the server, and the set is fitted into it, only after a line-up (the engine's rule).
