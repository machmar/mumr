# Nudgy on MUMR Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Nudgy's mixed-reality game runs as `apps/nudgy` on MUMR's `createApp`, with the engine doing everything that is not the game.

**Architecture:** Project2's simulator core and trained networks are copied in by a sync script and never edited here. Nudgy's own game
modules (simulation, balls, marks, room-to-obstacles, graphs, network viewer, snapshots) move into `apps/nudgy/mr/` under their existing
`window.NUDGY.mr` namespace. The page is a `createApp` call: two Bodies (`sim` for the loco and balls, `holo` for the network viewer),
Document kinds for marks, the loaded network, the shared panel's pose and the scope, and one board (the shared Nudgy panel, drawn by the
app). One drawing module serves the headset page, the PC view and the webcam page.

**Tech Stack:** plain browser scripts and ES modules, THREE r170 (CDN import map, as the other apps), Node `node:test`, Python 3 server
(`engine/server/serve.py`).

**Spec:** `docs/superpowers/specs/2026-12-03-nudgy-on-mumr-design.md` (read it first; section 5 is the file map, section 6 the decisions).

## Global Constraints

- Branch `nudgy` (from `main` at `f699d55`). Commit author must be `machmar` (`git config user.name`); every commit message ends with
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Nothing is pushed.
- LF line endings (`.gitattributes`). Nudgy's sources are CRLF: files copied in are normalised to LF.
- `apps/nudgy/core/`, `apps/nudgy/view/loco_model.js` and `apps/nudgy/networks/` are copies made by `apps/nudgy/tools/sync-core.js` from
  Project2 (`C:\Users\marec\Documents\SchoolShit\Semestr9\KTE\Project2\simulator`, or the path given as its first argument). Never edit them here.
- Rule 1 (ARCHITECTURE.md): one loco, one set of balls, one viewer, one shared panel; everything a player sees, every player sees in the
  same place, and the PC view shows it. No engine part is copied into the app (no private link, line-up, menu system, hub).
- The loco's behaviour is unchanged: `sim.js`, `things.js`, `room.js`, `capture.js` keep Nudgy's logic; their moved tests must pass unchanged
  apart from require paths.
- Keys (spec 6.1): game `ctrl battery floor tablesSolid showObstacles netView hasNet netName balls feet`; player `mode rugType`.
- Panel buttons (spec 6.1), in this order: `ctrl` Controller, `battery` Battery, `floor` Floor, `mode` Mode, `rugType` Rug type, `reset`
  Loco here, `showObstacles` Obstacles, `tablesSolid` Tables, `netView` Network, `ball` Ball, `feet` Feet.
- The PC view shows the world and the shared panel only, no wrist menus; it only watches (spec 6.2).
- Packets: `sim` = type 1, `holo` = type 3 (`mumr.json` `owned`), engine header (6 bytes) in front of Nudgy's bodies.
- Tests: `node --test` from the repo root (engine) and `node --test "apps/nudgy/*.test.js"`; Python `py -3 -m unittest discover -s engine/server/tests -p "test_*.py"`.
  Node: `C:\Program Files\nodejs\node.exe` if `node` is not on the PATH.

## Review Focus

1. A player who joins mid-game must see the loco where it is (not reset), the same balls, the marks, the loaded network and the panel where
   it stands. Tests: Task 4 (`joiner gets marks, net and board`), Task 7 (`joiner takes the holder's keyframe`).
2. The player holding the loco leaves while touching it: the other player's page carries on from the last state, no jump to the origin.
   Test: Task 7 (`holder leaves: the other carries on from the last packet`).
3. A player's own key (Mode, Rug type) pressed on the shared panel changes the presser's state only, while a game key changes it for all.
   Test: Task 3 (`own key acts for the presser, game key for all`).
4. No room on the server and no scan (alone, desktop without `?room=demo`): the loco runs on a bare floor, nothing throws.
   Test: Task 6 (`no room gives no planes`).
5. No panel pose in the Document yet (first player still loading, or the PC view alone): the panel is drawn at its default place, not at
   NaN or the origin under the floor. Test: Task 4 (`boardPose falls back to the default`).

---

### Task 1: The app folder, the sync script and the server

**Files:**
- Create: `apps/nudgy/mumr.json`, `apps/nudgy/index.html`, `apps/nudgy/start.py`, `apps/nudgy/tools/sync-core.js`,
  `apps/nudgy/tools/sync-core.test.js`, `apps/nudgy/README.md`, `apps/nudgy/.gitignore` (nothing yet; keep the file for later state)
- Create (by running the script): `apps/nudgy/core/*.js`, `apps/nudgy/view/loco_model.js`, `apps/nudgy/networks/*.json`, and the
  core's own tests: each of `gru int8 loop nets plant teacher loco_model` `.test.js` from Project2 `simulator/test/` into
  `apps/nudgy/test/core/`, require paths rewritten from `../core/` to `../../core/` and `../view/` to `../../view/`
- Modify: `APPS.md` (one line: `- **nudgy**: Nudgy. \`node tools/run.js nudgy\``)

**Interfaces:**
- Produces: `sync(src: string = SRC, app: string = APP) -> string[]` (the core file names copied), exported from `sync-core.js`, as
  `apps/lookout/tools/sync-core.js` does; `mumr.json` = `{"title": "Nudgy", "index": "index.html", "bodies": ["sim", "holo"], "owned": {"1": "sim", "3": "holo"}, "max_peers": 4}`;
  `start.py` adds `GET /networks.json` -> JSON list of the file names in `apps/nudgy/networks/` (`["name.json", ...]`, sorted), otherwise
  `serve.main([APP] + sys.argv[1:])` as `apps/lookout/start.py`.

- [ ] **Step 1: Write the failing test** `sync copies core, the loco model and the networks, and removes stale core files`: make a temp
  `src` with `core/a.js`, `view/loco_model.js`, `networks/n1.json`, `test/plant.test.js` (containing `require('../core/index.js')`); make a
  temp `app` with a stale `core/old.js`; call `sync(src, app)`; assert `core/a.js`, `view/loco_model.js`, `networks/n1.json` exist with the
  same bytes (CRLF turned to LF), `core/old.js` is gone, `test/core/plant.test.js` contains `require('../../core/index.js')`, and the return
  value is `['a.js']`.
- [ ] **Step 2: Run it** `node --test apps/nudgy/tools/sync-core.test.js`. Expected: FAIL (no module).
- [ ] **Step 3: Implement `sync`** in `apps/nudgy/tools/sync-core.js` (copy and LF-normalise; default `SRC` is Project2's `simulator/`).
- [ ] **Step 4: Run it.** Expected: PASS. Then run `node apps/nudgy/tools/sync-core.js` once for real; expect `synced 18 core files`.
- [ ] **Step 5:** Write `mumr.json`, `start.py`, `index.html` (import map as `apps/_template/index.html`; `<script src="/mumr/all.js">`, then
  `core/ns.js`'s browser equivalent: the core files in the order Project2's `simulator/mr.html` lists them, `view/loco_model.js`, then the
  app's plain scripts as later tasks add them, then `<script type="module" src="app.js">`), and a placeholder `app.js` that calls
  `createApp` with `menu: false` and draws nothing.
- [ ] **Step 6: Run** `node apps/nudgy/test/core/*.test.js` via `node --test "apps/nudgy/test/core/*.test.js"`. Expected: PASS (the core's
  own tests, unchanged). Then `node tools/run.js nudgy 8770 --http --no-browser`, fetch `http://localhost:8770/networks.json`: a JSON list.
- [ ] **Step 7: Commit** `apps/nudgy`, `APPS.md`: "Nudgy: the app folder, the core synced from Project2, the start script".

### Task 2: Move Nudgy's game modules

**Files:**
- Create (copied from Project2 `simulator/mr/`, LF, otherwise unchanged): `apps/nudgy/mr/hands.js`, `room.js`, `marks.js`, `stats.js`,
  `things.js`, `sim.js`, `graphs.js`, `netgraph.js`, `holo.js`, `capture.js`, `replica.js`, `textures.js`, `markdraw.js`, `wire.js`
  (Nudgy's: only its `packState/unpackState/packHolo/unpackHolo` and `BALL` are used from here on; leave the file whole)
- Create: `apps/nudgy/mr/index.js` (Node entry: `require('../core/index.js')`, then the files above in Project2's `mr/index.js` order,
  `module.exports = require('../core/ns.js')`)
- Create (copied tests, require paths changed to `../mr/index.js`): `apps/nudgy/test/mr_hands.test.js`, `mr_room.test.js`,
  `mr_marks.test.js`, `mr_things.test.js`, `mr_sim.test.js`, `mr_graphs.test.js`, `mr_holo.test.js`, `mr_capture.test.js`,
  `mr_replica.test.js`, `mr_feet.test.js`, `mr_net.test.js`
- Modify: `apps/nudgy/index.html` (these scripts, before `app.js`, in Project2's `mr.html` order)

**Interfaces:**
- Produces: `window.NUDGY.mr.{hands, room, marks, stats, things, Sim, graphs, netgraph, holo, capture, Replica, textures, wire}` exactly
  as in Project2 (later tasks call `new N.mr.Sim()`, `sim.advance(dtReal, sources)`, `sim.placeLoco(x, y, th, onTop)`,
  `sim.setController(kind, net)`, `sim.setBattery(key)`, `sim.setFloor(name)`, `sim.room` (a `N.mr.room.Room`), `sim.things`,
  `N.mr.capture.fast(sim, frame) / setFast(sim, f, frame) / full(sim, frame) / setFull(sim, key, frame)`).

- [ ] **Step 1:** Copy the files and the tests; run `node --test "apps/nudgy/test/mr_*.test.js"`. Expected: PASS. A test that needs an
  engine-replaced module (it requires `session.js`, `link.js`, `align.js`) is a sign it belongs to Task 4/7/8: move it to the
  "rewritten" list in the README and leave it out here.
- [ ] **Step 2: Commit**: "Nudgy: the game modules and their tests, moved from Project2".

### Task 3: The settings and the shared panel's layout and drawing

**Files:**
- Create: `apps/nudgy/logic.js` (plain script: `window.NUDGY_APP` in the browser, `module.exports` in Node, as `apps/_template/logic.js`)
- Create: `apps/nudgy/board.js` (plain script, `NUDGY_APP.board`; drawing from Project2 `mr/panel.js` `draw`, `button`, `fit`, `rr`, `COL`,
  `stateText` without the line-up fields, the follow, line-up and graphs buttons)
- Test: `apps/nudgy/logic.test.js`

**Interfaces:**
- Produces: `GAME = { ctrl: 'int8', battery: 'fresh', floor: 'wood', tablesSolid: false, showObstacles: true, netView: false, hasNet: false,
  netName: '', balls: 0, feet: 'kick' }`; `PLAYER = { mode: 'play', rugType: 'rug' }`; `CYCLES` as Project2 `panel.js` minus `wrist`;
  `ACTIONS = ['reset', 'ball']`; `press(id: string, st: object) -> object | null` (cycles and toggles; `ctrl` skips `loaded` unless
  `st.hasNet`; null for actions and unknown ids); `OWN = ['mode', 'rugType']`.
  `board.layout(game: object, own: object, info: { scope, status, pressed, hover }) -> { w: 1024, h: 640, title, scope, status, buttons: [{ id, label, value, active, x, y, w, h }] }` (the 11 buttons of Global Constraints, 7 per row as Project2);
  `board.hit(lay, u, v) -> id | 'title' | null`; `board.draw(ctx, lay, look: { pressed, hover, scope, status })`.

- [ ] **Step 1: Write the failing tests**: `press cycles and toggles as Nudgy did` (`press('battery', {battery:'fresh'}).battery === 'mid'`;
  `press('ctrl', {ctrl:'teacher', hasNet:false}).ctrl === 'int8'`; `press('tablesSolid', {tablesSolid:false}).tablesSolid === true`;
  `press('reset', {}) === null`); `the panel has the eleven buttons in order` (ids deep-equal the Global Constraints list); `hit finds a
  button and the title` (u, v at the centre of `ball` -> `'ball'`; v = 0.02 -> `'title'`; u = 1.2 -> null);
  `own key acts for the presser, game key for all`: two `M.session.Session`s on `engine/test/hubfake.js` `Hub` with
  `{ game: GAME, player: PLAYER, actions: ACTIONS, press }`; A does `S.press(null, 'mode')` and `S.press(null, 'battery')`, flush;
  B sees `stateOf(A.me).mode === 'box'`, its own `mode === 'play'`, and `game('battery') === 'mid'`.
- [ ] **Step 2: Run** `node --test apps/nudgy/logic.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement** `logic.js` and `board.js`.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit**: "Nudgy: settings and the shared panel's layout".

### Task 4: The Document kinds and carrying the panel

**Files:**
- Create: `apps/nudgy/doc.js` (plain script, `NUDGY_APP.KINDS`, `NUDGY_APP.boardPose`, `NUDGY_APP.Carry`)
- Test: `apps/nudgy/doc.test.js`

**Interfaces:**
- Produces: `KINDS` for `Session` (`kinds:` option): `mark+` (`keep: { key: 'mark:' + id }`, data `{ id, box }` or `{ id, rug }` in the
  common frame, as Project2 `shared.js` emits), `mark-` (`drop: true`), `mark~` (`{ id, type }`, a rug's type), `net` (`key: 'net'`,
  `{ name }`: a file in `networks/` that every page fetches itself, as Project2 `useNetwork` does), `board` (`key: 'board'`, `{ x, y, h, yaw }` common frame), `scope` (`key: 'scope'`, `{ pts: number[][], status }`,
  Task 10). `apply` writes `S.doc.marks` (Map), `S.doc.net`, `S.doc.board`, `S.doc.scope` and calls `S.notify(kind)`.
  `boardPose(doc, firstHead: [x, y, yaw] | null) -> { x, y, h, yaw, pitch: 0 }`: `doc.board` if valid numbers, else 0.8 m ahead of
  `firstHead` at h 1.25, facing it, else `{ x: 0.8, y: 0, h: 1.25, yaw: Math.PI, pitch: 0 }`.
  `new Carry()`; `carry.update(grips: [{ id, kind, start, end, at: [x, y, z], yaw }], pose, onBoard: (at) => 'title' | 'body' | null, now: ms) -> { pose, send: bool } | null`:
  a pinch that starts on the title bar or a fist that starts anywhere on the panel moves it with the hand (offset kept, turned as much as the
  hand turns, as `apps/lookout/app.js` `carry`), `send` true at most every 100 ms and on release; null when no hand holds it.

- [ ] **Step 1: Write the failing tests**: `marks: add, change a rug's type, remove, for both`; `joiner gets marks, net and board` (A emits
  a mark, a net and a board pose; C connects after `hub.flush()`; C's doc has all three); `boardPose falls back to the default`
  (`boardPose({}, null)` deep-equals the default; `boardPose({ board: { x: NaN } }, [0, 0, 0])` is 0.8 m ahead of the origin);
  `carry follows a fist and sends ten times a second` (a fist that starts on the body, moved 0.3 m over 1 s in 60 steps: the pose moves
  0.3 m, `send` true about 10 times and on release; a pinch that starts on the body, not the title: null).
- [ ] **Step 2: Run** `node --test apps/nudgy/doc.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement** `doc.js`.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit**: "Nudgy: marks, the loaded network, the panel's pose as Document kinds; carrying the panel".

### Task 5: Hands for the simulation

**Files:**
- Create: `apps/nudgy/sources.js` (plain script, `NUDGY_APP.sources`)
- Test: `apps/nudgy/sources.test.js`

**Interfaces:**
- Consumes: the engine's hand sources (`app.everyone`: `{ id, points: [{ name, x, y, z }], joints, slot? }`, floor plan of this page) and
  feet sources (`app.feet`), Project2 `share.js` `withPlat`.
- Produces: `sources.forSim(everyone, feet, game) -> source[]` in Nudgy's `sim.advance` format: every hand with `plat` from
  `N.mr.hands.palmPlatform` (what `withPlat` did for the other players, now for all), feet included only when `game.feet === 'kick'`
  (marked `foot: true`).

- [ ] **Step 1: Write the failing test** `every hand gets its palm platform, feet only when they kick`: a flat-hand source with 25 joints
  (take the joints from Project2 `test/mr_share.test.js`'s flat hand) gets `plat` with `|plat.z - joints palm height| < 0.01`; with
  `feet: 'show'` no `foot` source is returned, with `'kick'` two.
- [ ] **Step 2: Run** `node --test apps/nudgy/sources.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement** `forSim`.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit**: "Nudgy: everybody's hands and feet for the simulation".

### Task 6: The engine's room as Nudgy's planes

**Files:**
- Create: `apps/nudgy/roomplanes.js` (plain script, `NUDGY_APP.roomPlanes`)
- Test: `apps/nudgy/roomplanes.test.js`

**Interfaces:**
- Consumes: `app.room.local()` -> `{ planes: [{ l, v, p: [[x, y, h], ...] }] } | null` (engine `room.js`), `M.room.fromXR` (engine).
- Produces: `roomPlanes(local) -> xrPlane[]` (`{ matrix: number[16], polygon: [{ x, z }], orientation: 'horizontal' | 'vertical', label }`,
  XR frame with the floor at y 0) for `sim.room.setPlanes(planes, { floorY: 0 })`. Horizontal: identity rotation at height h, polygon
  `{ x: px, z: -py }`. Vertical: X along the plane's bottom edge (the two lowest points), Y the horizontal normal, Z = X × Y; polygon in
  that basis. Labels passed through. Meshes are not part of the server's room: Nudgy's mesh obstacles are dropped (spec Rule 1); say so in
  the README.

- [ ] **Step 1: Write the failing tests**: `Nudgy's fixture room survives the round trip` (Project2 `mr/app.js` `fixturePlanes()` copied
  into the test; through `M.room.fromXR` then `roomPlanes`; `new N.mr.room.Room().setPlanes(...)` for both; the obstacles' `cx cy hx hy hz ang`
  agree within 1 mm and 0.01 rad, the same count); `no room gives no planes` (`roomPlanes(null)` deep-equals `[]`, and a `Sim` with them
  advances 100 steps without throwing).
- [ ] **Step 2: Run** `node --test apps/nudgy/roomplanes.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement** `roomPlanes`.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit**: "Nudgy: the server's room as the loco's obstacles".

### Task 7: The loco and the balls as a Body

**Files:**
- Create: `apps/nudgy/loco.js` (plain script, `NUDGY_APP.loco`: the `sim` packet registration and the Body adapter)
- Test: `apps/nudgy/loco.test.js` (rewritten from Project2 `test/mr_share.test.js` and `mr_replica.test.js`)

**Interfaces:**
- Consumes: `N.mr.capture`, `N.mr.Replica`, Nudgy `wire.packState/unpackState` (bodies without their 6-byte header), engine
  `M.wire.register`, `M.body.Body`, `align.Space` (`space.toCommon`, `space.fromCommon`, `space.ok`).
- Produces: `loco.register()` (once: `M.wire.register({ type: 1, name: 'sim', token: 'sim', pack, unpack, blend })`);
  `loco.adapter(sim, replica, space) -> adapter` with `reach(hands)` / `touching(hands)` (Project2 `share.js` rules: a hand within reach of
  the loco or a ball), `pack()` (`capture.fast(sim, space)`), `apply(data, info)` (into the replica, `info.first` snaps), `settle(mine)`,
  `do(what, args, from)` for `place` `{ x, y, th }` (common frame), `ball` `{ x, y, z }`, `eraseBall` `{ x, y }`, `clearBalls`, `keyframe()`
  (`capture.full`), `takeKeyframe(d)` (`capture.setFull`), `moving()`.

- [ ] **Step 1: Write the failing tests** (two pretend headsets on `hubfake.js`, each with its own `Sim`, `Replica`, `Body`, `Space` from
  `?frame=` style frames `[0,0,0]` and `[1,0.5,40]`): `a hand that reaches takes the token`; `the other page's loco follows the holder's
  within 2 mm after 60 frames`; `joiner takes the holder's keyframe` (C joins at frame 200: C's loco and its network's hidden state equal
  A's within 1e-4); `holder leaves: the other carries on from the last packet` (A holds, sends, leaves; B gets the token from the server
  and its loco is within 5 mm of A's last packet, not at the origin); `a ball dropped by B appears for A` (`ask('ball', ...)`).
- [ ] **Step 2: Run** `node --test apps/nudgy/loco.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement** `loco.js`.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit**: "Nudgy: the loco and the balls as an engine Body (token sim, packet 1)".

### Task 8: The network viewer as a Body

**Files:**
- Create: `apps/nudgy/viewer.js` (plain script, `NUDGY_APP.viewer`)
- Test: `apps/nudgy/viewer.test.js` (rewritten from Project2 `test/mr_holoshare.test.js`)

**Interfaces:**
- Consumes: `N.mr.holo` (Project2 `holo.js`: the viewer's anchor, nodes, pushes), Nudgy `wire.packHolo/unpackHolo`, `M.body.Body`.
- Produces: `viewer.register()` (type 3, name `holo`, token `holo`); `viewer.adapter(holo, space) -> adapter` (Project2 `holoshare.js`
  rules: a hand in a node or on the viewer's bar reaches; pack/apply in the common frame).

- [ ] **Step 1: Write the failing tests**: `a hand in a node takes the viewer`; `the other page sees the pushed node within 2 mm`;
  `a joiner sees the viewer where it stands`.
- [ ] **Step 2: Run** `node --test apps/nudgy/viewer.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement** `viewer.js`.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit**: "Nudgy: the network viewer as an engine Body (token holo, packet 3)".

### Task 9: One drawing module

**Files:**
- Create: `apps/nudgy/draw.js` (ES module; THREE handed in)

**Interfaces:**
- Consumes: `N.buildLoco(THREE, N.design, opts)` (`view/loco_model.js`), `markdraw.js` `createMarkDrawing`, `textures.js`, `netgraph.js`,
  `holo.js`, `board.js`.
- Produces: `createWorld({ THREE, parent }) -> { loco, setLoco(plant), setBalls(list: [x, y, z, qx, qy, qz, qw, under][]), setMarks(marks: Map),
  setObstacles(room, show: bool), setViewer(state | null), board: { mesh, draw(lay, look), pose(p) } }`, everything in the floor-plan frame
  of `parent` (sim `(x, y, z)` at THREE `(x, z, -y)`), the code moved from Project2 `mr/app.js` sections "scene" (loco, blob, balls,
  overlays, marks) and "the network viewer", and `view.js`'s equivalents where they differ (use the headset's).

- [ ] **Step 1:** Move the drawing code; no test (THREE). Checked in Task 11's two-tab run and Task 12's PC view.
- [ ] **Step 2: Commit**: "Nudgy: one drawing module for the headset, the PC view and the webcam page".

### Task 10: The headset page

**Files:**
- Modify: `apps/nudgy/app.js` (replace the placeholder)
- Create: `apps/nudgy/sound.js` (ES module: Project2 `mr/app.js` `sfx`, unchanged)

**Interfaces:**
- Consumes: everything above; `createApp` options as documented at the top of `engine/client/xr/app.js`.
- Produces: `window.__nudgy = Object.assign(app, { sim, loco: app.bodies[0], viewer: app.bodies[1] })`.

The `createApp` call: `anchorKey: 'mumr.nudgy.anchor'`; `session: { game: GAME, player: PLAYER, actions: ACTIONS, press, kinds: KINDS }`;
`menu: false`; `feet` from `game('feet')` (if `createApp` takes it only at start, add `app.feet` as a settable mode in
`engine/client/xr/app.js` with an engine test in `engine/test/xrlogic.test.js`: `feet mode can change while the page runs`);
`bodies: ({ space }) => [loco Body (policy 'touch'), viewer Body]`; `boards: [{ id: 'nudgy', w: 0.48, panel: false, pose: () => boardPose(...),
lay: () => board.layout(game, own of the toucher or me, info), press }]` where `press(id)` does `S.press(null, id)` for keys and actions
(own keys act for the presser: the press happens on the presser's page); `step`: `sim.room.setPlanes(roomPlanes(app.room.local()))`
when the room changes, marks into `sim.room.setMarks`, `sim.advance(dt, sources.forSim(app.everyone, app.feet, game))`; game keys
applied to the sim (`setController`, `setBattery`, `setFloor`); `onAction`: `reset` -> `loco ask('place', 0.6 m ahead of the menu owner)`,
`ball` -> drop (Project2 `ballSpot`), take all away at 3; marking modes (box, rug, erase) with the engine's pinch on the floor and the
pointing ray (Project2 `marks.Marker`, emitting `mark+`/`mark-`/`mark~`); `ghostColour` from Project2 `GHOST_COL` (touch, hold, point);
the holder emits `scope` 4 times a second (`stats.js` samples, last 10 s) and every page draws the panel's scope from `S.doc.scope`;
`draw`: `draw.js` setters, the panel texture redrawn 4 times a second and at once on a press; carrying the panel with `Carry` and this
page's own grips (`app.gestures` whose source has no `slot`), emitting `board`; sounds from `sound.js`; `status`.
The loaded network: the page (before mixed reality) lists `/networks.json` as buttons, as Project2 `loadNetworks()` (added to the standard
page `createApp` makes, as `apps/lookout/app.js` adds its links to the header); a click emits `net { name }` and `setGame('ctrl', 'loaded')`,
`hasNet`, `netName`; every page, on the `net` notify, fetches `networks/<name>` and calls `sim.setController('loaded', net)` (Project2
`useNetwork`). A page that joins later fetches it from `S.doc.net` on `synced`.

- [ ] **Step 1:** Write the page.
- [ ] **Step 2: Rehearse with two tabs**: `node tools/run.js nudgy --http`, tabs `/?name=A&frame=0,0,0&room=demo` and
  `/?name=B&frame=1,0.5,40&room=demo`. Check in the browser pane, each in both tabs: the loco drives and stops; the mouse pushes it
  (fingertip) and Shift-drag carries it; Loco here; Ball x3 then take away; Mode box marks a box, rug marks a rug, erase removes both; Rug
  type changes it; Controller, Battery, Floor, Tables, Obstacles, Feet change for both; Network shows the viewer in both; Ctrl-drag on the
  panel moves it in both; the scope moves in both; a network clicked on A's page drives the loco in both and Controller shows its name; a
  third tab opened afterwards gets the same network, marks, balls and panel place. Read `apps/nudgy/mumr-server.log` for errors.
- [ ] **Step 3: Commit**: "Nudgy: the headset page on createApp".

### Task 11: The PC view and the webcam page

**Files:**
- Create: `apps/nudgy/view.html`, `apps/nudgy/view.js` (as `apps/cube/view.html/view.js`: `WorldFeed`, the engine's other players,
  room, feet, camera marks; Nudgy's world through `draw.js` from the `sim` and `holo` streams and the Document; the shared panel; no wrist
  menus), `apps/nudgy/webcam.html` (as `apps/cube/webcam.html`, loading `view.js`)

- [ ] **Step 1:** Write the pages.
- [ ] **Step 2: Check** with the two tabs of Task 10 running: `/view.html` shows the loco, balls, marks, obstacles, the viewer and the
  panel where the tabs have them, moving with them; no wrist menus; `/webcam.html?people=debug` draws the same world. Screenshot both.
- [ ] **Step 3: Commit**: "Nudgy: the PC view and the webcam page".

### Task 12: Docs and the full test run

**Files:**
- Modify: `apps/nudgy/README.md` (how to run, the file table, what was dropped and why: PC remote, follow/pin, split graphs, wrist graphs,
  panel hidden, ghost switch, mesh obstacles, experiments left in Project2; the sync rule), `docs/PLAN.md` (phase 7 row: built, date,
  waiting for the two-headset run; section 4 untested row for Nudgy on headsets), `README.md` (apps list; test counts from the run below)

- [ ] **Step 1: Run** `node --test` (engine), `node --test "apps/nudgy/*.test.js" "apps/nudgy/test/**/*.test.js"`, the Python tests.
  Expected: all PASS; write the counts into README.md.
- [ ] **Step 2: Commit**: "Nudgy on MUMR: docs and test counts".

### Task 13: The two-headset run (Marek)

- [ ] **Step 1:** Start `node tools/run.js nudgy` (https, 8443) before Marek puts a headset on; confirm the log is being written.
- [ ] **Step 2:** Marek runs both headsets through the list of Task 10 Step 2 plus: line up, room upload, take-off/put-on, a drop and
  rejoin, the webcam page with a real camera, the PC view. Read the log with him (live-debug).
- [ ] **Step 3:** Record the results in `docs/PLAN.md` section 4 and fix what fails (each fix its own commit with a test where it is logic).
- [ ] **Step 4:** Ask Marek what happens to Project2's own MR page.

### Task 14 (optional, after Task 13): The host holds the loco

**Files:**
- Create: `apps/nudgy/host.js` (as `apps/cube/host.js`: a `Sim` and the `sim` Body with `policy: 'host'`), `apps/nudgy/host.test.js`
- Modify: `apps/nudgy/mumr.json` (`"host": "host.js"`)

- [ ] **Step 1: Write the failing test** `the host keeps the loco running with nobody here, and a hand takes it back` (engine
  `engine/test/host.test.js` style).
- [ ] **Step 2–4:** Implement, run, pass. Then a headset check that the touching player feels no lag; drop the task if they do.
- [ ] **Step 5: Commit**: "Nudgy: the host holds the loco while nobody touches it".
