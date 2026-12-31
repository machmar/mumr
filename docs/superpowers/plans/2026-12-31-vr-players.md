# VR players Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A player whose headset cannot see the room (a Rift S, in Microsoft Edge on the desktop) plays any MUMR app with the others, sees simple figures for the people and simple boxes for the room, and lines up without seeing the floor.

**Architecture:** `createApp` enters `immersive-vr` when there is no `immersive-ar`. One fact, `blind` (the session's blend mode is opaque), turns on the stand-ins. What to show and when to warn is a plain module with Node tests (`blind.js`); drawing it is one THREE module (`xr/standins3d.js`). The line-up gets a second way to take a spot: a controller stood on the cross and leaned round (`pivot.js`), saved against the Guardian area.

**Tech Stack:** Plain JS (IIFE files shared by Node and the page), THREE 0.170 on the page, WebXR, `node --test`. No new dependency.

**Spec:** `docs/superpowers/specs/2026-12-31-vr-players-design.md`

## Global Constraints

- Rule 1 (CLAUDE.md): figures come from everybody's presence, boxes from `S.doc.room`, both through the common frame. Never from this page's own scan while connected.
- No change to the server, the packets or the Document. No list of headset names: only `session.environmentBlendMode === 'opaque'`.
- A mixed-reality player's view, menus and fingertip line-up stay exactly as they are.
- Numbers, all named constants: warn at 0.5 m, body shapes 0.06 m fatter, player lost after 500 ms (`presence.FRESH`), spots at least 0.15 m apart (`align.DEF.minDist`).
- An app gets all this with no code of its own.
- Plain and gray, no faces. LF line endings. Run `node` from PowerShell.
- Commit author `machmar`. Tests before this work: everything passes except "a pile of 30 dropped cubes" in `physics.test.js`, a frame-time check that is too tight for the laptop.
- Work on a branch from `main`. `origin/tumblekeep` also touches the `enterXR` call and signature and both FILES lists: keep both sides when they meet (Task 8).

## Review Focus

1. **A friend's page closes completely** (headset off, browser asleep), not only a Wi-Fi stall: the hub reports them gone, and today everything about them is deleted. The figure must stay. Test in Task 2.
2. **The VR player's hip against a table while the eyes are far above it:** the warning must measure from the whole upright body, not from the eyes. Test in Task 2.
3. **The controller is turned on the spot but never leaned, or leaned only one way:** the cross cannot be worked out from that, so nothing may be taken. Test in Task 5.
4. **Guardian was drawn again since the last visit:** the saved line-up would put every figure in the wrong place, so it must be refused. Test in Task 6.
5. **The headset is lined up again while a friend is lost:** the gray figure must move with the new line-up, not stay in the old coordinates. Test in Task 2.

---

## File Structure

| File | Job |
|---|---|
| `engine/client/blind.js` (create) | plain logic: which session to ask for, solid boxes, distances, warnings, the message |
| `engine/client/pivot.js` (create) | plain logic: the point a leaned controller stands on |
| `engine/client/bodyproxy.js` (moved from `webcam/`) | body shapes, now for everybody |
| `engine/client/presence.js` (modify) | `known()`: also the people who went quiet |
| `engine/client/align.js`, `lineup.js`, `hands.js` (modify) | taking a spot with a leaned controller |
| `engine/client/sysmenu.js` (modify) | the wrist menu on a controller |
| `engine/client/xr/standins3d.js` (create) | draws room, people, warnings, message |
| `engine/client/xr/session.js`, `input.js`, `app.js` (modify) | entering, the Guardian space, the wiring |
| `engine/client/index.js`, `all.js`, `webcam/index.js`, `webcam/all.js` (modify) | FILES lists |
| `apps/jenga/tower.js`, `apps/lookout/app.js` (modify) | controllers |
| `docs/GUIDE.md`, `docs/ARCHITECTURE.md` (modify) | how to use and test it |

Tests go in `engine/test/blind.test.js`, `pivot.test.js`, and the existing test files named below.

---

### Task 1: Enter VR

**Files:** Create `engine/client/blind.js`, `engine/test/blind.test.js`. Modify `engine/client/index.js`, `all.js` (add `'blind'` after `'room'`), `xr/session.js`, `xr/app.js` (lines 303-317).

**Interfaces, produces:**
- `M.blind.mode({ ar, vr, forced }) -> 'immersive-ar' | 'immersive-vr' | null`
- `enterXR({ ..., mode = 'immersive-ar' })`; `xr.mode`; `xr.blind` (boolean)
- in `app.js`: `const blind = () => (xr ? xr.blind : QS.get('vr') === '1')`, also as `app.blind()`

- [ ] **Step 1: Failing test**

```js
test('which session a page asks for', () => {
  const m = M.blind.mode;
  assert.equal(m({ ar: true, vr: true }), 'immersive-ar');
  assert.equal(m({ ar: false, vr: true }), 'immersive-vr');
  assert.equal(m({ ar: true, vr: true, forced: true }), 'immersive-vr');
  assert.equal(m({ ar: true, vr: false, forced: true }), 'immersive-ar');
  assert.equal(m({ ar: false, vr: false }), null);
});
```

- [ ] **Step 2:** `node --test engine/test/blind.test.js`. Expected: FAIL, `M.blind` undefined.
- [ ] **Step 3: Implement `mode`**, and in `enterXR` pass `mode` to `requestSession` and to the error text. For `immersive-vr`, add `'bounded-floor'` to the optional features of the first two tries. Set `xr.blind = session.environmentBlendMode === 'opaque'` and log it in the life log.
- [ ] **Step 4: The button.** Ask `isSessionSupported` for both modes (a rejection counts as no); `forced` is `?vr=1`. Text: `Enter mixed reality` or `Enter VR`. With neither: hidden, note as today. Failure text: `Could not start VR: ...` for VR. In `Exit`'s message, `Not in mixed reality` becomes `Not in the headset`.
- [ ] **Step 5:** `handMask.update()` runs only when `xr && !xr.blind`; hide the hand mask otherwise.
- [ ] **Step 6:** Run the test (PASS), then `node tools/run.js cube --http` and open `http://localhost:8766/`: the page loads with no console error and the desktop rehearsal works.
- [ ] **Step 7: Commit** `VR players: Enter VR where there is no mixed reality`

---

### Task 2: What a player who cannot see needs to know

**Files:** Move `engine/client/webcam/bodyproxy.js` to `engine/client/bodyproxy.js` (`git mv`; its last line then requires `./ns.js`). Modify all four FILES lists (`'bodyproxy'` after `'room'`, before `'blind'`; out of the webcam lists), `presence.js`, `blind.js`. Tests: `blind.test.js`, `bodyproxy.test.js`.

**Interfaces, produces:**
- `bodyproxy.build / buildInto`: new option `handGrow` (metres on fingers and palm; default `grow`, so the webcam page does not change)
- `presence.known(nowMs) -> [{ slot, live, age (ms), head, sources }]`, own coordinates
- `blind.solids(room) -> boxes` like `room.boxes`, but a `'top'` box reaches down to `z0 = 0`
- `blind.warn(head, hands, solids, people, at = WARN) -> { solids: Set<index>, people: Set<slot> }`; `hands`: `[[x, y, z]]`; `people`: `[{ slot, items }]`, items from `bodyproxy.build`
- `blind.notice({ connected, lined, hasRoom, unplaced }) -> { text, block } | null`; `unplaced`: slots
- constants `WARN = 0.5`, `GROW = 0.06`, `CLEAR = 0.5`

**Decisions:**
- `Presence` keeps each player's last packet in the **common frame** next to the converted one. It stays when the hub reports the peer gone or this page loses the server. `known()` converts it with the line-up of now. `players` and `others()` keep their behaviour: simulations must not get old hands.
- Nobody is ever dropped by time. A lost figure goes when the same slot is live again, or when a live player's head comes within `CLEAR` of it on the floor (that place is then known).
- `known()` skips the host. PC tabs are left out in Task 3, by `info.xr === false`.
- The player's body is an upright line from the floor to the head. Against a box: the flat distance to its outline when the box overlaps that height, otherwise the 3D distance from the head. Against a figure: the smallest flat distance from that line to an item, minus the item's radius. Hands: 3D distances.
- Messages, first match wins:

| When | Text | Block |
|---|---|---|
| not connected | `No connection: people and room may have moved. Stand still.` | yes |
| not lined up | `Stand still: you are not lined up` | yes |
| no room | `No room scan: you cannot see the walls. A friend: Room setup, then Upload room` | no |
| someone unplaced | `Player 2 is here but not placed` (several: `Players 2 and 3 are here but not placed`) | no |

- [ ] **Step 1: Failing tests** in `blind.test.js`, two pretend headsets on `hubfake.js`:

```js
test('a friend who goes quiet stays where they were', ...)
  // A sees B at [1, 0]. 400 ms later: live true. 600 ms: known() still has slot 1, live false, same head; others() is empty.
test('a friend whose page closes stays too', ...)           // after the 'peer' off event: the same, live false
test('a lost friend follows a new line-up', ...)            // A's space.set to a frame 1 m along x: the lost head moves 1 m
test('a lost figure goes when its place is known', ...)     // slot 2 live 0.4 m from it: gone. 0.6 m: still there
test('the hip against a table', () => {
  const s = M.blind.solids(ROOM);                           // a table top at 0.72 m, edge at x = 1
  assert.equal(M.blind.warn([0.7, 0.3, 0, 1.65, 0], [], s, []).solids.size, 1);
  assert.equal(M.blind.warn([0.4, 0.3, 0, 1.65, 0], [], s, []).solids.size, 0);
});
test('a hand near a wall and near a person', ...)           // 0.49 m warns, 0.51 m does not, for each
test('the message: the worst thing first', ...)             // the four rows of the table, exact text and block, and null
```

  In `bodyproxy.test.js`: `build(head, [hand], { grow: 0.06, handGrow: 0 })` gives the chest `CHEST_R + 0.06` and a finger `HAND_R`.
- [ ] **Step 2:** `node --test engine/test/blind.test.js engine/test/bodyproxy.test.js`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement** to the signatures and decisions above.
- [ ] **Step 4:** The same command: PASS. Then `node --test engine/test/`: nothing new fails (`webcampage.test.js` covers the moved file).
- [ ] **Step 5: Commit** `VR players: who is where, what is near, what to say`

---

### Task 3: Draw the room, the people and the warnings

**Files:** Create `engine/client/xr/standins3d.js`. Modify `xr/app.js`.

**Interfaces:**
- Consumes: Task 1 `blind()`, Task 2 `known`, `solids`, `warn`, `notice`, `bodyproxy.buildInto`
- Produces: `createStandins({ THREE, scene, world, colours }) -> { update({ on, room, people, warn, notice, head, floorY }), blocked }`; `people`: `[{ slot, live, items }]`

**Decisions:**
- **Room** (rebuilt only when the room object changes): floor, ceiling at `room.ceilingHeight`, `solids` as boxes, doors and windows as lines. All opaque, `MeshBasicMaterial` with a fixed shade per face, because apps switch the engine's lights off. Grays: floor 0x3a3d42, walls 0x6b6f76, furniture and tops 0x8a8e95, table skirt 0x55585e, ceiling 0x2c2e32.
- **Backdrop:** render order -110 with normal depth. Then a full-screen triangle at -109 (`colorWrite: false`, `depthFunc: AlwaysDepth`, vertex `gl_Position = vec4(p.xy, 1.0, 1.0)`) puts the depth back to far. Everything from -102 on then behaves as over the camera picture.
- **People:** two `InstancedMesh`es (spheres, open cylinders) as in `peoplecut.js`, solid, normal depth, player's colour shaded by the normal's height. Lost: 0x8a8a8a with a label `not tracked` over the head. `grow: GROW`, `handGrow: 0`, so a hand is shown its real size.
- **Warnings:** box edges and figure outlines (rings at head, chest and floor), 0xffb020, `depthTest: false`, render order 1000.
- **Message:** a panel 0.9 m wide, 1.2 m ahead, 10 cm under the eyes, following the head; `depthTest: false`, order 1001.
- **Block:** the app's things are not drawn. `createApp` notes what `o.setup` added to `scene` and `world`; when blocked it hides those and `common` just around `renderer.render`, then puts each `visible` back. Controllers, menus and line-up marks stay.
- In `onFrame`, after `o.draw`. `room` is `S.doc.room.data` in own coordinates while connected, `room.local()` otherwise. `people` leaves out slots whose last menu packet says `info.xr === false`; the page remembers that per slot, because `menus` forgets a peer that left (else a closed PC tab turns into a gray person). `unplaced`: `S.peers` that are not the host and not `S.lined(slot)`.
- `?vr=1` on the desktop shows the same view from the desktop camera.

- [ ] **Step 1:** Write `standins3d.js` and wire it.
- [ ] **Step 2: Look at it.** `node tools/run.js cube --http`; tab A `/?name=A&frame=0,0,0&room=demo&vr=1`, tab B `/?name=B&frame=1,0.5,40&room=demo`. Tab B is a PC tab, so for this check add `&people=all` to A, which keeps PC tabs in. Check with screenshots: gray walls and table, the cube drawn in front of the table and never swallowed by it, B as a coloured figure.
- [ ] **Step 3: Check each safety row.** Close tab B: the figure turns gray and says `not tracked`. Open A without `frame`: only the message, no cube. Stop the server: the connection message within 2 s. Open A without `room` on a fresh server: the room message, cube still there.
- [ ] **Step 4:** Open Lookout and Jenga with `&vr=1`: the dimmed room gets darker, the figures do not.
- [ ] **Step 5:** `node --test engine/test/`: nothing new fails. **Commit** `VR players: the room, the people and the warnings drawn`

---

### Task 4: The wrist menu on a controller

**Files:** Modify `sysmenu.js`, `xr/input.js` (add `q: [o.x, o.y, o.z, o.w]` to a controller's entry in `hands`), `xr/app.js:675`. Test: `engine/test/controller.test.js`.

**Interfaces, produces:** `SysMenu.placeCtrl(head, grip, floorY) -> pose | null`; `grip` is `[x, y, z]` in XR space.

**Decisions:** The card floats 0.12 m above the grip and faces the eyes. It shows while the grip is within 0.7 m of the eyes and at most 30 degrees from where the head looks; it hides past 40 degrees. The folding rule (`_hidden`) is the same as for a hand. The tracked left hand wins when there is one. The left controller's own ray must not press it: `rayPanel` skips a panel whose `ignore` is that hand's id. It works in mixed reality too.

- [ ] **Step 1: Failing tests:** looked at from 0.4 m, a pose comes back 0.12 m above the grip whose normal points at the eyes (within 1 degree); at 35 degrees, still shown if it was, not shown if it was not; at 41 degrees, null; at 0.71 m, null; an open home menu folds after `HIDDEN` ms out of view.
- [ ] **Step 2:** `node --test engine/test/controller.test.js`. Expected: FAIL.
- [ ] **Step 3:** Implement. **Step 4:** Same command: PASS.
- [ ] **Step 5: Commit** `The wrist menu opens on a left controller`

---

### Task 5: Line up with a leaned controller

**Files:** Create `engine/client/pivot.js`, `engine/test/pivot.test.js`. Modify FILES (`'pivot'` after `'align'`), `hands.js`, `align.js`, `lineup.js`, `xr/app.js:421`. Test also: `engine/test/align.test.js`.

**Interfaces, produces:**
- `new M.pivot.Pivot(cfg)`: `add(t (s), p, q)`, `solve() -> { c: [x, y, z], rms, spread, secs } | null`, `clear()`
- `M.hands.stands(sources) -> [{ id, p, q, pinch }]`: controllers only; `p` is the `palm` point
- `Aligner.update(dt, tips, stands = [])`, `LineUp.update(now, dt, tips, stands = [])`. Results are the ones there are (`took1`, `took2`, `check`, `tooClose`) plus `'slipped'`

**The sum:** for every sample, `R_i t + p_i = c`, with `t` (the handle's end seen from the grip) and `c` (the cross) unknown. Least squares: subtracting the means gives `(sum dR_i^T dR_i) t = -sum dR_i^T dp_i` with `dR_i = R_i - mean R`, `dp_i = p_i - mean p`; then `c = mean(p) + mean(R) t`. `rms` is the root mean square of `|R_i t + p_i - c|`. `spread` is the smaller standard deviation, over the two flat directions, of the unit vector along `R_i t`. A singular matrix gives `null`.

**Decisions:** Samples of the last 6 s, at most 30 a second. A spot is taken when `secs >= 4`, `spread >= 0.10` (a circle leaned about 8 degrees), `rms <= 0.004` m, `|t|` from 0.02 to 0.25 m, `|c.z| < DEF.floor` and the trigger is not pulled. With enough time and spread but `rms > 0.004`: `'slipped'`, start again. After a spot is taken, that controller must lift 0.10 m before it can take another. Progress is the smaller of `secs / 4` and `spread / 0.10`. A controller's tip no longer takes a spot by resting (it is a point in the air); it still pulls the knobs. When a controller is what the player holds, the notes say `stand the controller on spot 1 and lean it round in a circle`, `keep leaning: 60 %` and `It slipped: stand it on the cross again`.

- [ ] **Step 1: Failing tests** in `pivot.test.js`, with a made-up controller (`t = [0.01, -0.02, -0.11]`, cross at `[1.2, 0.4, 0.0]`, 30 samples a second, noise from a fixed-seed generator):

```js
test('leaned 20 degrees round: the cross to 2 mm', ...)          // 1 mm and 0.5 degrees of noise, 5 s
test('without noise: exact', ...)                                 // error < 1e-6, rms < 1e-6
test('only turned on the spot, or leaned one way: nothing', ...)  // null, or spread < 0.10
test('the end slid 3 cm half way: the leftover error says so', ...)  // rms > 0.004
```

  In `align.test.js`: two leaned spots 1.5 m apart give a frame with `dist` within 5 mm; a controller waved in the air at 1 m takes nothing; a slide returns `'slipped'` and takes nothing; a controller tip resting 10 s takes nothing; a fingertip still takes a spot as before; spot 2 is not taken until the controller was lifted.
- [ ] **Step 2:** `node --test engine/test/pivot.test.js engine/test/align.test.js`. Expected: FAIL.
- [ ] **Step 3:** Implement. **Step 4:** Same command: PASS. Older tests that rest a controller's tip on a spot are changed to lean it; no fingertip test is changed.
- [ ] **Step 5: Commit** `Line-up: stand a controller on the cross and lean it round`

---

### Task 6: Keep the line-up until Guardian is drawn again

**Files:** Modify `xr/session.js`, `blind.js`, `xr/app.js`. Tests: `blind.test.js`.

**Interfaces, produces:** `blind.areaId(points) -> string | null` (from `boundsGeometry`, rounded to 1 cm; null under 3 points); `blind.areaIO({ space, pose, store, now, visible, life }) -> io` in the shape `anchor.js` `Keeper` takes, where `space()` returns `{ id } | null`.

**Decisions:** Used when `xr.blind` and persistent anchors are missing. `supported` is a getter: false until the `bounded-floor` space has arrived and has an outline (the Keeper asks again every frame). `stored()` returns the kept id only if it equals the present one; otherwise the Keeper makes a "new anchor" and the saved line-up is dropped. `pose` is the bounded space in `refSpace`. Storage key: the app's anchor key plus `.area`. After a restore, the message is `Line-up restored: a friend checks that your controllers sit on the real ones`.

- [ ] **Step 1: Failing tests** with a real `Keeper` and `LineUp`: same outline in a second session with another origin, both spots come back in the same real place (1 mm); a changed outline, not lined up and nothing kept; an outline that arrives after 50 frames still restores; no outline, `supported` stays false and nothing throws.
- [ ] **Step 2:** `node --test engine/test/blind.test.js`. Expected: FAIL. **Step 3:** Implement. **Step 4:** PASS.
- [ ] **Step 5: Commit** `VR players: the line-up kept against the Guardian area`

---

### Task 7: Jenga with controllers (Lookout left out: Marek, 2026-12-31)

**Files:** Modify `apps/jenga/tower.js:27`, `apps/lookout/app.js:89-103`. Test: `apps/jenga/tower.test.js`.

- [ ] **Step 1: Failing test** in `tower.test.js`: a controller source (`ctrl: true`, `q`) holds a block clear of the tower and turns 90 degrees about the vertical; the block turns 90 degrees (within 3). A tracked hand gives the same result as before.
- [ ] **Step 2:** `node --test apps/jenga/tower.test.js`. Expected: FAIL.
- [ ] **Step 3:** `handQ` returns `src.q` when there are no joints and `q` has four finite numbers. The joints path does not change.
- [ ] **Step 4:** Lookout: a source with `ctrl` uses its `index` point where `thumb` is missing, its `q` as `quat`, and as `yaw` the direction of `q` turned `[0, 1, 0]`. Nothing changes for hands.
- [ ] **Step 5:** Jenga test PASS. Lookout with `&ctrl=1&room=demo`: Shift picks a thing up, it follows, letting go drops it.
- [ ] **Step 6: Commit** `Jenga and Lookout: controllers turn blocks and pick things up`

---

### Task 8: Guide, all tests, and the runs on headsets

**Files:** Modify `docs/GUIDE.md` (sections 4 and 6), `docs/ARCHITECTURE.md` (file table, `bodyproxy` path).

- [ ] **Step 1: Guide.** The Rift S: Meta Horizon Link running and the active OpenXR runtime, **Microsoft Edge, not Chrome**, the same `https://<PC>:8443/` address, Enter VR. `?vr=1` forces VR on a Quest and shows the view on the desktop. For a new app: play it once with `?ctrl=1`, and never need a finger joint for something the game cannot do without.
- [ ] **Step 2:** `node --test` and the Python tests. Expected: only the known frame-time test may fail.
- [ ] **Step 3: Commit** `VR players: guide`

Marek does these, in this order. Remarks go into a notes file, nothing is built during a run.

- [ ] **Run 1, Rift S alone, 5 minutes:** the cube app in Edge. Both controllers show and move; the wrist menu opens on the left one; Exit works. Note what the page does while looking at the real room.
- [ ] **Run 2, Quest with `?vr=1`, controllers:** fingertip line-up in mixed reality first, note where the check mark is. Then the leaned controller on the same crosses. Pass: the check mark is within 2 cm.
- [ ] **Run 3, Rift S and one Quest:** line up, and the Quest player checks that the drawn controllers sit on the real ones, near the crosses and at the far end of the room. Pass: 5 cm at the far end. Leave VR and come back: is it still lined up?
- [ ] **Run 4, the same two:** walk slowly towards each other, hand out. Pass: the hands meet where the figure shows it. The Quest player takes the headset off: the figure turns gray and stays.
- [ ] **Run 5, all four:** bring `tumblekeep` and this branch together (both sides kept in `xr/app.js`, `xr/session.js`, `index.js`, `all.js`), then one short game.

**Nobody plays with the Rift S player before Runs 3 and 4 pass.** Clear floor, Guardian on.

## Calls made here that the design left open

- With no line-up or no server, the game is hidden, not only covered by a message.
- A lost friend's figure never disappears by time, only when that place is known again. Somebody who went home leaves a gray figure until the page is reloaded.
- Hands of figures are real size; only bodies are 6 cm fatter.
- The new branch starts from `main`, and Tumblekeep joins at Run 5.
