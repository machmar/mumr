# Tumblekeep Milestone 1 (feel test) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A playable bare Tumblekeep on a real or virtual table: two lanes, one boulder per side that builds up and respawns, the joysticks, and the wall piece with snapping, so Marek can try the feel on a headset.

**Architecture:** The game's own referee on the PC host (like apps/jenga): one Jolt world holds the table, the lanes (static fixtures), both boulders (round bodies), the wall bricks and everybody's hands. It applies the rules and sends every moving thing in one packet. The Document holds the phase, the table choice, the fitted course, the sides and the gate-hit counts. The pages only draw, and send requests (`body.ask`).

**Tech Stack:** Plain JS (IIFE files shared by Node and the page), THREE on the page, `jolt-physics` on the host, `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-16-tumblekeep-design.md` (Milestone 1 only; gold, the tray's other pieces, boulder health, numb hands and gate damage are Milestone 2).

## Global Constraints

- Rule 1 (CLAUDE.md): every boulder, brick, joystick, table and count is shared. The host simulates, pages draw. Shared geometry is computed from `S.doc.room` in the common frame, never from `app.room.local()`.
- Hands and controllers both work. A controller's thumbstick tilts its player's side's stick. A controller is never drawn as a hand.
- General parts go into the engine with their own tests (round bodies, finding tables). Apps stay small.
- LF line endings. Run `node` from PowerShell (not on the Git Bash PATH).
- Starting values (tune in play, keep as named constants): course length 0.8 to 1.6 m, lane width 0.2 m, lane start 0.15 m above the table, boulder 4.5 cm across, build-up 20 s, joystick push capped at 0.3 g and building from 30% to 100% over 1.5 s, grid 2 cm, turns of 45 degrees, no placing within 15 cm ahead of a rolling boulder.
- Original content only: no names, art, pieces or levels from any existing game.

## Review Focus

1. **The room arrives or changes after the table is picked** (a headset uploads its scan mid-setup or mid-match): the host keeps the table whose top is nearest the old one. If there is none, it goes back to Setup and says so. Test in Task 6.
2. **The player who made the virtual table leaves**: the virtual table stays (it is the Document's, not theirs). Test in Task 4.
3. **A boulder stuck still on the lane with nobody steering**: after 6 s with speed under 2 cm/s it breaks and a new one starts building, so a match never hangs. Test in Task 6.
4. **Two hands pinch the same stick, or the same carried wall**: the first pinch keeps it until it lets go; the second does nothing. Test in Task 6.
5. **A wall let go over the other side's lane, off the table, or on the start pad or the apron**: it goes back to its tray, with nothing built. Test in Task 3 (the check) and Task 6 (the return).

---

## File Structure

| File | Job |
|---|---|
| `engine/client/physics.js` (modify) | `makeBall` |
| `engine/client/physics-jolt.js` (modify) | round bodies in `_create` |
| `engine/client/room.js` (modify) | `tables`, `tablePlane`, `rayTable` |
| `engine/client/stream.js` (create, moved from apps/jenga/net.js) | `M.stream.Stream`: host states with their time, interpolated |
| `apps/jenga/net.js` (modify) | uses `M.stream.Stream` |
| `apps/tumblekeep/course.js` | fit a course to a table: lanes, zones, fixtures, gates, sticks, trays; course frame <-> common frame |
| `apps/tumblekeep/rules.js` | phases, boulder cycle, sides, gate hits, wall placement check, joystick force |
| `apps/tumblekeep/net.js` | the packet (type from `new-app`), the page's adapter |
| `apps/tumblekeep/referee.js` | the host's game: Jolt world, hands, sticks, carried walls, boulders |
| `apps/tumblekeep/logic.js` | session: settings, Document kinds, the board's layout |
| `apps/tumblekeep/host.js` | wires the referee into the host |
| `apps/tumblekeep/app.js`, `draw.js`, `index.html`, `mumr.json` | the page: draw the table glow, the course, the bodies; pick a table; the board |
| `apps/tumblekeep/*.test.js` | next to each file |

---

### Task 1: Round bodies on Jolt

**Files:**
- Modify: `engine/client/physics.js` (beside `makeBox`, line 31; export on line 464)
- Modify: `engine/client/physics-jolt.js` (`_create`, line 180)
- Test: `engine/test/physics-jolt.test.js`, `engine/test/physics.test.js`

**Interfaces:**
- Produces: `M.physics.makeBall({ r, density = 1050, restitution = 0.3, friction = { s: 0.6, k: 0.5 }, angularDamping = 0.02, rollingResistance = 0.01, sleep = {}, p, q })` returns the same body shape as `makeBox`, plus `ball: r`, with `size: [2r, 2r, 2r]`, `mass = density * 4/3 * PI * r^3` and the inertia of a solid sphere (`0.4 * mass * r^2` on each axis).
- The built-in `World.add(b)` throws `Error('round bodies need Jolt')` for a body with `ball`.

- [ ] **Step 1: Write the failing tests**

```js
// physics-jolt.test.js
test('a ball rolls down a tilted fixture and keeps rolling on the flat', async () => {
  await M.physics.jolt.load();
  const w = new M.physics.JoltWorld({ floor: true });
  const tilt = M.physics.quat.fromAxisAngle([0, 1, 0], 0.15);           // a ramp falling towards +x
  w.setFixtures([{ size: [1, 0.3, 0.02], p: [0, 0, 0.1], q: tilt }]);
  const b = w.add(M.physics.makeBall({ r: 0.0225, density: 2500, p: [-0.4, 0, 0.2] }));
  for (let i = 0; i < 120; i++) w.step(1 / 60);
  assert.ok(b.p[0] > -0.2, `rolled down: x ${b.p[0]}`);
  assert.ok(Math.hypot(b.w[0], b.w[1], b.w[2]) > 1, 'it turns (rolls), not slides');
  w.destroy();
});
// physics.test.js
test('the built-in world refuses a round body', () => {
  assert.throws(() => new M.physics.World().add(M.physics.makeBall({ r: 0.02, p: [0, 0, 0.1] })), /round bodies need Jolt/);
});
```

- [ ] **Step 2: Run them to see them fail**

Run: `node --test engine/test/physics-jolt.test.js engine/test/physics.test.js`
Expected: FAIL, `makeBall is not a function`

- [ ] **Step 3: Implement `makeBall` in physics.js, the throw in `World.add`, and in `JoltWorld._create` use `this._ball(b.ball)` instead of `this._box(...)` when `b.ball` is set.** Keep `EOverrideMassProperties_CalculateInertia` and the mass override as for boxes.

- [ ] **Step 4: Run them to see them pass**

Run: `node --test engine/test/physics-jolt.test.js engine/test/physics.test.js`
Expected: PASS (the two frame-time tests named in GUIDE section 7 may fail on a busy PC; they are not this change)

- [ ] **Step 5: Commit** `git commit -m "Physics: round bodies on Jolt (makeBall)"`

---

### Task 2: Tables in the room

**Files:**
- Modify: `engine/client/room.js` (beside `boxes`, line 467; add to `M.room`)
- Test: `engine/test/room.test.js`

**Interfaces:**
- Produces:
  - `M.room.tables(room, min = { l: 0, w: 0 })` returns `[{ id, cx, cy, hx, hy, ang, z, ok }]`, one per `kind: 'top'` box of `boxes(room)`. `hx >= hy` (swap them and turn `ang` by PI/2 when needed), so `ang` is the long side's direction. `z` is the top's height (`z1`). `id` is `` `table:${Math.round(cx * 100)}:${Math.round(cy * 100)}` ``. `ok` is `2 * hx >= min.l && 2 * hy >= min.w`.
  - `M.room.tablePlane({ cx, cy, hx, hy, ang, z }, thick = 0.04)` returns `{ l: 'table', v: false, p: [[x, y, z] x 4], thick }` (the 4 corners).
  - `M.room.rayTable(tables, from, dir)` returns the nearest table whose top rectangle the ray from `from` along `dir` crosses (coming down onto it), or `null`.

- [ ] **Step 1: Write the failing tests**

```js
test('tables: a big top is ok, a small one is not; the long side gives the direction', () => {
  const room = { planes: [{ l: 'table', v: false, p: [[0, 0, 0.74], [0.6, 0, 0.74], [0.6, 1.2, 0.74], [0, 1.2, 0.74]] },
                          { l: 'desk', v: false, p: [[2, 0, 0.7], [2.5, 0, 0.7], [2.5, 0.4, 0.7], [2, 0.4, 0.7]] }] };
  const t = M.room.tables(room, { l: 1.0, w: 0.48 });
  assert.strictEqual(t.length, 2);
  const big = t.find((x) => x.ok);
  assert.ok(Math.abs(big.hx - 0.6) < 1e-6 && Math.abs(big.hy - 0.3) < 1e-6);
  assert.ok(Math.abs(Math.abs(Math.sin(big.ang)) - 1) < 1e-6, 'long side along y');
  assert.strictEqual(big.z, 0.74);
  assert.strictEqual(t.filter((x) => !x.ok).length, 1);
});
test('a table plane of our own is a table: tables() finds it and support() stands on it', () => {
  const pl = M.room.tablePlane({ cx: 1, cy: 2, hx: 0.6, hy: 0.3, ang: 0.3, z: 0.72 });
  const room = { planes: [pl] };
  const [t] = M.room.tables(room);
  assert.ok(Math.abs(t.cx - 1) < 1e-6 && Math.abs(t.hx - 0.6) < 1e-6);
  assert.ok(Math.abs(M.room.support(room, 1, 2, 2) - 0.72) < 1e-6);
});
test('rayTable: pointing down at a table finds it, pointing past it finds nothing', () => {
  const tabs = M.room.tables({ planes: [M.room.tablePlane({ cx: 1, cy: 0, hx: 0.6, hy: 0.3, ang: 0, z: 0.72 })] });
  assert.strictEqual(M.room.rayTable(tabs, [0, 0, 1.5], [0.7, 0, -0.7]).id, tabs[0].id);
  assert.strictEqual(M.room.rayTable(tabs, [0, 0, 1.5], [0, 1, 0]), null);
});
```

- [ ] **Step 2: Run them to see them fail** — `node --test engine/test/room.test.js`, expected FAIL (`tables is not a function`)
- [ ] **Step 3: Implement the three functions in room.js** on top of `boxes` and `fit`. `rayTable`: intersect the ray with the plane `z = table.z` (only for `dir[2] < 0`), turn the hit into the table's own axes, check `|u| <= hx && |v| <= hy`, keep the nearest.
- [ ] **Step 4: Run them to see them pass** — `node --test engine/test/room.test.js`, expected PASS
- [ ] **Step 5: Commit** `git commit -m "Room: tables(), tablePlane(), rayTable()"`

---

### Task 3: The app, the course and the rules (pure)

**Files:**
- Create with `node tools/new-app.js Tumblekeep`, which makes `apps/tumblekeep/` and adds its APPS.md line. Note the packet type it prints and use it for `TYPE` in Task 5.
- Create: `apps/tumblekeep/course.js`, `apps/tumblekeep/rules.js`
- Test: `apps/tumblekeep/course.test.js`, `apps/tumblekeep/rules.test.js`

**Interfaces:**
- Consumes: `M.room.tables` table objects `{ id, cx, cy, hx, hy, ang, z }` (Task 2).
- Produces (course.js, on `globalThis.TUMBLE`):
  - Constants `C = { LEN_MIN: 0.8, LEN_MAX: 1.6, END: 0.1, LANE_W: 0.2, RAIL_T: 0.015, RAIL_H: 0.03, RISE: 0.15, PAD: [0, 0.12], BUILD: [0.15, 0.85], APRON: [0.85, 1] }` and `MIN_TABLE = { l: LEN_MIN + 2 * END, w: 2 * LANE_W + 3 * RAIL_T + 0.04 }`.
  - `fitCourse(table)` returns `null` if the table is smaller than `MIN_TABLE`, else `{ table, len, lanes: [lane0, lane1], fixtures, gates, sticks, trays }`. The course frame is `u` along the table's long side (side 0's end at `u = -len / 2 - END`), `v` across, `z` up from the table top.
    - `lane k` = `{ side: k, v, from: [u, v, z], to: [u, v, z] }`. Lane 0 starts high at side 0's end and runs down to side 1's gate; lane 1 the other way. `from` is at `z = RISE`, `to` at `z = 0`. `v = (k ? 1 : -1) * (LANE_W + RAIL_T) / 2`.
    - `fixtures`: `[{ size, p, q }]` in the common frame: each lane's floor (a box tilted to the slope), three rails (outer, middle, outer) following the slopes, and both gates as solid walls across the lane bottoms.
    - `gates[k]`, `sticks[k]`, `trays[k]`: common-frame points for side k's gate (at the bottom of the lane coming at side k), its stick (beside lane k's start, on the table) and its tray (beside the stick).
  - `toCommon(course, [u, v, z])` and `fromCommon(course, [x, y, z])`, and `along(course, k, p)`: how far (0..1) common point `p` is down lane k.
- Produces (rules.js):
  - `T = { BUILD_S: 20, STUCK_S: 6, STUCK_V: 0.02, G_CAP: 0.3 * 9.81, RAMP: [0.3, 1.5], GRID: 0.02, TURN: Math.PI / 4, AHEAD: 0.15, WALLS_MAX: 8 }`
  - `class Rules` with `s = { phase: 'setup' | 'match' | 'over', table: null | { id } | { virtual: { cx, cy, hx, hy, ang, z } }, sides: { [slot]: 0 | 1 }, boulders: [b0, b1], hits: [0, 0], rev }`, where `b = { state: 'building' | 'ready' | 'rolling', since }`. Methods: `setTable(t)`, `start(slots, sideOf)`, `again()`, `tick(nowS)` (building to ready after `BUILD_S`), `launch(k, nowS)` (ready to rolling, true if it did), `broke(k, why, nowS)` (to building; `why === 'gate'` adds 1 to `hits[k]`, the attacking side's count), `view()`. `setTable` does nothing outside Setup (the table is locked during a match).
  - `sideOf(course, [x, y])`: 0 or 1, the end the point is nearer.
  - `placeWall(course, side, at, yaw, rolling)` returns `{ ok, p, yaw, why }`. It snaps `at` to the lane surface, to `GRID` and `yaw` to `TURN`, and refuses with a reason: `'lane'` (not on the lane coming at `side`, that is lane `1 - side`), `'zone'` (outside `BUILD`), `'ahead'` (within `AHEAD` ahead of a rolling boulder on that lane; `rolling` = that lane's boulder position or null).
  - `stickForce(tilt, heldS)` -> `[fu, fv]` acceleration (m/s^2) in the lane's own direction (forward, sideways). `tilt` is `[forward, sideways]` in -1..1. Length capped at `G_CAP`, scaled by the ramp: 30% at 0 s rising linearly to 100% at 1.5 s of holding the same direction.

- [ ] **Step 1: Write the failing tests**

```js
// course.test.js
test('a 1.4 x 0.7 table fits a course; a 0.9 x 0.4 one does not', () => {
  assert.strictEqual(T.fitCourse({ cx: 0, cy: 0, hx: 0.45, hy: 0.2, ang: 0, z: 0.74 }), null);
  const c = T.fitCourse({ cx: 2, cy: 1, hx: 0.7, hy: 0.35, ang: 0.5, z: 0.74 });
  assert.ok(c.len >= T.C.LEN_MIN && c.len <= T.C.LEN_MAX);
  assert.ok(Math.abs(c.len - (1.4 - 2 * T.C.END)) < 1e-6);
});
test('lane 0 runs down from side 0 to side 1, lane 1 the other way, both on the table', () => {
  const c = T.fitCourse({ cx: 0, cy: 0, hx: 0.8, hy: 0.35, ang: 0, z: 0.7 });
  const [a, b] = c.lanes;
  assert.ok(a.from[0] < a.to[0] && a.from[2] === T.C.RISE && a.to[2] === 0);
  assert.ok(b.from[0] > b.to[0]);
  const top = T.toCommon(c, a.from);
  assert.ok(Math.abs(top[2] - (0.7 + T.C.RISE)) < 1e-6);
  assert.ok(Math.abs(T.along(c, 0, T.toCommon(c, a.to)) - 1) < 1e-6);
});
test('a very long table is clamped to LEN_MAX', () => {
  assert.strictEqual(T.fitCourse({ cx: 0, cy: 0, hx: 1.5, hy: 0.4, ang: 0, z: 0.7 }).len, T.C.LEN_MAX);
});
// rules.test.js
test('a boulder builds for 20 s, launches once, breaks at the gate and counts a hit for its side', () => {
  const r = new R.Rules(); r.setTable({ id: 't' }); r.start([0, 1], () => 0);
  assert.strictEqual(r.launch(0, 5), false);
  r.tick(20.1); assert.strictEqual(r.s.boulders[0].state, 'ready');
  assert.strictEqual(r.launch(0, 21), true);
  r.broke(0, 'gate', 23);
  assert.deepStrictEqual(r.s.hits, [1, 0]);
  assert.strictEqual(r.s.boulders[0].state, 'building');
});
test('placeWall snaps and refuses the wrong lane, the zones and right ahead of a boulder', () => {
  const c = T.fitCourse({ cx: 0, cy: 0, hx: 0.8, hy: 0.35, ang: 0, z: 0.7 });
  const mid = T.toCommon(c, [0, c.lanes[1].v, 0.08]);
  const ok = R.placeWall(c, 0, [mid[0] + 0.007, mid[1], mid[2] + 0.05], 0.5, null);
  assert.ok(ok.ok); assert.ok(Math.abs(ok.yaw - Math.PI / 4) < 1e-9);
  assert.strictEqual(R.placeWall(c, 0, T.toCommon(c, [0, c.lanes[0].v, 0.08]), 0, null).why, 'lane');
  assert.strictEqual(R.placeWall(c, 0, T.toCommon(c, c.lanes[1].from), 0, null).why, 'zone');
  assert.strictEqual(R.placeWall(c, 0, mid, 0, [mid[0] + 0.1, mid[1], mid[2]]).why, 'ahead');
});
test('stickForce: gentle at first, full after 1.5 s, never over the cap', () => {
  const f0 = R.stickForce([0, 1], 0), f1 = R.stickForce([0, 1], 1.5), f2 = R.stickForce([1, 1], 9);
  assert.ok(Math.abs(Math.hypot(...f0) - 0.3 * R.T.G_CAP) < 1e-9);
  assert.ok(Math.abs(Math.hypot(...f1) - R.T.G_CAP) < 1e-9);
  assert.ok(Math.hypot(...f2) <= R.T.G_CAP + 1e-9);
});
test('sideOf: the nearer end', () => {
  const c = T.fitCourse({ cx: 0, cy: 0, hx: 0.8, hy: 0.35, ang: 0, z: 0.7 });
  assert.strictEqual(R.sideOf(c, [-1.2, 0]), 0); assert.strictEqual(R.sideOf(c, [1.2, 0.3]), 1);
});
```

(Lane 1 runs from side 1's end (+x on this table) down to side 0's gate (-x): it is the lane coming at side 0, so side 0 builds there. A boulder on lane 1 at `mid + 0.1` in x is 10 cm up-lane of the wall, so the wall would land within 15 cm ahead of it: `'ahead'`.)

- [ ] **Step 2: Run them to see them fail** — `node --test "apps/tumblekeep/*.test.js"`, expected FAIL (missing modules)
- [ ] **Step 3: Implement course.js and rules.js** as IIFEs that load the engine the way `apps/_template/logic.js` does. `broke(k, 'gate')` adds to `hits[k]`: hits count the attacker's gate hits.
- [ ] **Step 4: Run them to see them pass** — `node --test "apps/tumblekeep/*.test.js"`, expected PASS
- [ ] **Step 5: Commit** `git commit -m "Tumblekeep: the app, the course fitted to a table, the rules"`

---

### Task 4: Session and Document

**Files:**
- Modify: `apps/tumblekeep/logic.js` (replace the template's props and menu), `apps/tumblekeep/app.test.js`

**Interfaces:**
- Consumes: `Rules.view()` (Task 3).
- Produces: `session = { game, player, actions: [], press, kinds }` with one kind `tkstate` (key `'tumble:state'`, `apply` puts `e.s` in `sess.doc.tumble` and calls `sess.notify('tumble', e.s)`, as Jenga's `jstate`), and `board(view, info)` returning a `M.menus.grid` layout with buttons `virtual` ("Virtual table", Setup only), `start` (Setup with a table), `again` (Over or Match), and a line showing `hits`. No per-player menu (`menu: false`).

- [ ] **Step 1: Write the failing test**

```js
test('the state goes to every page, and a virtual table stays when its maker leaves', () => {
  const hub = new Hub(); const a = hub.link('A'), b = hub.link('B');
  const sa = new M.session.Session(a, A.session), sb = new M.session.Session(b, A.session); hub.flush();
  const s = { phase: 'setup', table: { virtual: { cx: 1, cy: 0, hx: 0.7, hy: 0.35, ang: 0, z: 0.74 } }, sides: {}, boulders: [], hits: [0, 0], rev: 1 };
  sa.emit({ k: 'tkstate', s }); hub.flush();
  assert.deepStrictEqual(sb.doc.tumble.table, s.table);
  a.close(); hub.flush();
  assert.deepStrictEqual(sb.doc.tumble.table, s.table);
  assert.ok(A.board(s, {}).buttons.some((x) => x.id === 'start'));
});
```

(Use whatever `hubfake.js` gives for a link that leaves. If it has no `close`, drop that player the way `engine/test/session.test.js` does.)

- [ ] **Step 2: Run it to see it fail** — `node --test apps/tumblekeep/app.test.js`
- [ ] **Step 3: Implement logic.js**: the kind, the board, `session` without props. `mumr.json`: `"bodies": ["tumble"]`, `"owned": { "<TYPE>": "tumble" }`, `"host": "host.js"`.
- [ ] **Step 4: Run it to see it pass** — `node --test apps/tumblekeep/app.test.js`
- [ ] **Step 5: Commit** `git commit -m "Tumblekeep: the shared state and the board"`

---

### Task 5: The packet, with the stream moved into the engine

**Files:**
- Create: `engine/client/stream.js` (Jenga's `Stream` class from `apps/jenga/net.js` lines 56-87, unchanged, as `M.stream.Stream`; add to `engine/client/index.js` and `all.js` the way other modules are)
- Modify: `apps/jenga/net.js` (`Stream` becomes `M.stream.Stream`; keep exporting `J.Stream` so nothing else in Jenga changes)
- Create: `apps/tumblekeep/net.js`, test `apps/tumblekeep/net.test.js`

**Interfaces:**
- Produces: `TYPE` (from Task 3), `TOKEN = 'tumble'`, `KIND = { boulder: 0, brick: 1, ghost: 2 }` (ghost: a wall being carried), `pack(o)` / `unpack(d)` / `blend(a, b, f)` for `o = { sticks: [[f, s], [f, s]], boulders: [state0, state1] (0 building, 1 ready, 2 rolling), build: [0..1, 0..1] (how far each boulder has built up), items: [{ i, kind, side, p, q }] }`, `register()`, `pageAdapter(stream)` (as Jenga's).
- Layout: `u8 n, i8 x 4 sticks (x 127), u8 x 2 boulder states, u8 x 2 build (x 255)`, then n x `(u16 i, u8 kind, u8 side, 3 x f32 p, 4 x i16 q)`.

- [ ] **Step 1: Write the failing test**

```js
test('pack and unpack round-trip; a short or lying packet is refused', () => {
  const o = { sticks: [[0.5, -1], [0, 0]], boulders: [2, 0], build: [1, 0.25], items: [{ i: 0, kind: 0, side: 0, p: [1, 2, 0.8], q: [0, 0, 0, 1] }, { i: 7, kind: 1, side: 1, p: [1.1, 2, 0.75], q: [0, 0, 0.7071, 0.7071] }] };
  const u = N.unpack(new DataView(N.pack(o).buffer));
  assert.strictEqual(u.items.length, 2); assert.strictEqual(u.items[1].i, 7);
  assert.ok(Math.abs(u.sticks[0][1] + 1) < 0.01 && Math.abs(u.build[1] - 0.25) < 0.01);
  assert.strictEqual(N.unpack(new DataView(new ArrayBuffer(3))), null);
});
```

- [ ] **Step 2: Run it to see it fail** — `node --test apps/tumblekeep/net.test.js`
- [ ] **Step 3: Move `Stream` into the engine, then write tumblekeep/net.js**
- [ ] **Step 4: Run the new test and Jenga's** — `node --test apps/tumblekeep/net.test.js "apps/jenga/*.test.js"`, expected PASS
- [ ] **Step 5: Commit** `git commit -m "Engine: the host-state stream (from Jenga); Tumblekeep: its packet"`

---

### Task 6: The referee (the host's game)

**Files:**
- Create: `apps/tumblekeep/referee.js`, `apps/tumblekeep/host.js`
- Test: `apps/tumblekeep/referee.test.js`

**Interfaces:**
- Consumes: Tasks 1 to 5.
- Produces: `class Referee({ Engine, session, room, life, now })` with `step(dt, nowMs, hands)`, `command(what, args)` (`'table' { id }`, `'virtual' { cx, cy, ang }` (put in front of whoever pressed, at 0.74 m high, 1.4 x 0.7 m), `'move' { cx, cy, ang }` (the virtual table, Setup only), `'start'`, `'again'`), `pack()` (Task 5's object), `moving()`. `host.js` is Jenga's host.js shape: load Jolt (if it will not load, log it and stay in Setup with the board saying "needs Jolt"), one `Body` with `policy: 'host'`, `token: 'tumble'`, its adapter calling the referee; `session.on('first' / 'synced')` publish or adopt as Jenga does.
- What `step` does, in order:
  1. The room: `realRoom()` plus `M.room.tablePlane(virtual)` if the table is virtual, into `world.setRoom`. A new room during Setup or Match: re-find the picked table as the `M.room.tables` entry nearest the old centre (within 0.3 m); none: back to Setup, `say('The table is gone: pick one again')`.
  2. The course (`fitCourse`) when the table changes: `world.setFixtures(course.fixtures)`, publish it in the state.
  3. Hands: `world.setHands(...)` as `tower.js` does. Pinches are found with `M.grab.Grips` as in `tower.js`. A pinch within 4 cm of a stick's knob holds that stick until it opens (the first pinch wins). The tilt is the hand's offset from the stick's pivot, in the lane's axes, divided by 6 cm and clamped to -1..1. A controller with `pad` on a side tilts that side's stick by `[pad.y, pad.x]` when no hand holds it. A pinch within 4 cm of a tray takes a carried wall (a `ghost` body held with `world.hold`). Letting go runs `placeWall`: ok makes 6 bricks (3 across, 2 high, each 0.06 x 0.03 x 0.03 m) at the snapped place, up to `WALLS_MAX` per side; refused puts the ghost back on the tray and says why.
  4. Boulders: `rules.tick`. A ready boulder sits on its pad (a `makeBall`, density 2500). Stick forward > 0.6 while ready launches it. While rolling, add `stickForce(tilt, heldS)` times the boulder's mass to it every step (turned from the lane's axes into the common frame). It breaks when it crosses its gate (`along > 0.98`, `why 'gate'`), falls below the table top (`'lost'`), or stays under `STUCK_V` for `STUCK_S` (`'stuck'`).
  5. The hand cap: after `world.step`, for each boulder that a hand sphere touched this step, cap its change in speed at 0.5 m/s per second.
  6. Publish when `rules.s.rev` changed, as Jenga's `publish`.
- Sides at `start`: each slot in `here()` (as Jenga's) goes to `sideOf(course, p)`, where `p` is the mean of that slot's hand points (hand ids `p<slot>-left/right`). A slot with no hand seen goes to the side with fewer players. A controller's thumbstick tilts the stick of its slot's side. One player alone is fine: the other side has nobody, and its boulder still builds and can be launched by anyone at its stick.

- [ ] **Step 1: Write the failing tests** (Jolt in Node, a pretend clock, pretend hands as in `apps/jenga/tower.test.js`)

```js
test('pick a table, start, a launched boulder rolls down its lane and counts a gate hit', async () => { /* command('table'), command('start'), step 20.5 s, tilt stick 0 forward with a pretend pinch at the knob, step until hits[0] === 1 within 8 s */ });
test('the stick steers: holding it sideways moves the boulder across the lane', async () => { /* compare v across the lane after 1 s with the stick at [0, 1] and at [0, 0] */ });
test('a stuck boulder breaks after 6 s', async () => { /* put a wall right across the lane below the pad, launch, step 8 s: state building, a new one is on its way */ });
test('a wall let go on the lane coming at you is built; on the other lane it goes back', async () => {});
test('two pinches on one stick: the first keeps it', async () => {});
test('the room changes under the picked table: nearest kept; gone: back to Setup', async () => {});
```

Each test body is the scenario in its comment. Use `assert` on `ref.rules.s` and on the boulder bodies' `p` and `v`.

- [ ] **Step 2: Run them to see them fail** — `node --test apps/tumblekeep/referee.test.js`
- [ ] **Step 3: Implement referee.js and host.js**
- [ ] **Step 4: Run them to see them pass** — `node --test apps/tumblekeep/referee.test.js`, then the whole suite `node --test` (expected: all pass apart from the two known frame-time tests)
- [ ] **Step 5: Commit** `git commit -m "Tumblekeep: the referee on the host"`

---

### Task 7: The page

**Files:**
- Create: `apps/tumblekeep/draw.js` (ES module, THREE: the course from the state, the bodies from the stream, the sticks tilted, the trays, the table glow), modify `apps/tumblekeep/app.js`, `apps/tumblekeep/index.html` (load `course.js`, `rules.js`, `net.js`, `logic.js`)

**Interfaces:**
- Consumes: `doc.tumble` (Task 4), `N.pageAdapter` and `M.stream.Stream` (Task 5), `M.room.tables`, `M.room.rayTable` (Task 2), `T.fitCourse` (Task 3).
- `createApp({ ..., menu: false, boards: [{ id: 'main', w: 0.5, pose: (app) => beside side 0's end of the table (or in front of the first player before a table is picked), lay: () => A.board(view, info), press }], bodies: () => [{ token: 'tumble', type: 'tumble', policy: 'host', slowEvery: 0, adapter: N.pageAdapter(stream) }] })`
- In Setup: every `M.room.tables(S.doc.room.data, T.MIN_TABLE)` top is drawn as a faint outline in `app.common` (white if `ok`, red if not); the pointed-at one (`rayTable` from each `app.gestures` point, turned into the common frame with `app.toCommon`) is brighter; a pinch (or trigger) while pointing at an ok table sends `hostBody().ask('table', { id })`. `virtual` sends `ask('virtual', { cx, cy, ang })` from `app.inFront(0.9)` and the head's yaw. A pinch at the virtual table's edge, dragged, sends `ask('move', ...)` at most 10 times a second.
- The board lists who is on which side, in the side's colour. (The side colour on the wrist card and the hands' outline is Milestone 2.)
- Drawing: the lanes, rails and gates from `fitCourse(state's table)` (the same function the host uses, from shared data); a boulder grows from 30% to full size with `build`; side colours: side 0 `0xd9822b`, side 1 `0x2b8cd9`, plain materials.

- [ ] **Step 1: Two-tab rehearsal** — `node tools/run.js tumblekeep --http`, tabs `/?name=A&frame=0,0,0&room=demo` and `/?name=B&frame=1,0.5,40&room=demo&ctrl=1`. Check with `read_page` / screenshots: the demo room's table glows in both; pick it in A, B sees it lit; Start; wait 20 s; A tilts its stick forward with `__mumr.poke(...)` at the knob with a pinch; the boulder rolls in both tabs; B (controller) steers its own once launched with the thumbstick; a wall carried from A's tray onto lane 1 is built in both tabs. The host log `apps/tumblekeep/mumr-server.log` shows the phases and no errors.
- [ ] **Step 2: Virtual table** — same tabs without `&room=demo`: press Virtual table in A, both tabs show it, drag it, pick and play as above.
- [ ] **Step 3: Write `apps/tumblekeep/README.md`** (how to run it, what Milestone 1 has, what to try on the headset) and update its APPS.md line to say what it is.
- [ ] **Step 4: Commit** `git commit -m "Tumblekeep: the page (table pick, virtual table, course, boulders, sticks, walls)"`

---

### Task 8: Hand over for the headset run

- [ ] Start the server (`node tools/run.js tumblekeep`) and check `apps/tumblekeep/mumr-server.log` shows the host up on Jolt before Marek puts a headset on.
- [ ] Tell Marek what to try: pick a real table, the virtual table, building up, launching, steering with a hand and with a controller, backing a stuck boulder out, placing walls, grabbing the other side's stick.
- [ ] After the run: write down the starting values that need changing; they are the input to Milestone 2's plan.
