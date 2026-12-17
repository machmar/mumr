# Tumblekeep: a boulder siege on a table (design)

Working title. An original game with its own name, pieces and look. It uses a common game idea: you fortify your side while the other
side's boulder is already rolling at you. Nothing is taken from any existing game's content (names, art, characters, levels, music, piece
lists).

## Why

Marek wants a game that is fun to play with friends in the same room: competitive, quick, loud. The marble-run idea was a good demo but
felt finicky. So this game's building has to be quick and forgiving, and the fun is in the race between building and smashing.

## Goals

- 2 to 4 players at one table, two sides. With 4, two players share a side (one boulder, one purse).
- No turns: both sides build defences and roll boulders at the same time.
- You steer your rolling boulder with a joystick: a gentle push that corrects its line, or rocks it free when it is stuck.
- You build obstacles in the lane your opponent's boulder comes down.
- It plays on a real table the engine knows, or on a virtual table the game brings.
- First to break the other side's gate wins. Then everything resets for the next match.

## Non-goals (for now)

- Bots or a single-player campaign. One player alone can practise: their boulder rolls at an empty side.
- Several maps or courses. There is one course, fitted to the table.
- A finished look and sound. Milestone 1 uses plain shapes. The look is decided later, with Marek.

## Anti-goals (a failure even if it works)

- Anything per page (Rule 1). Every boulder, piece, joystick, tray, table and score is shared and physical.
- Finicky building: pieces that fall over, need exact aim, or cost more time to place than they are worth.
- A boulder anyone can pick up and carry, or stop dead with a hand for free.
- Copying an existing game's content.

## Constraints

- Rule 1 (CLAUDE.md, docs/ARCHITECTURE.md). The host simulates. The pages draw what it sends. Placed things and choices live in the
  Document. Geometry is worked out in the common frame from `S.doc.room`.
- Hands and controllers both work (docs/GUIDE.md section 4). A controller is never drawn as a hand.
- Apps stay small, and the engine does the work. If a general piece is missing (for example a "pick a table" helper), it goes into the
  engine, not the app.
- Headset frame time: the host runs the physics, and the pages only draw.

## Approaches considered

| | How | For | Against |
|---|---|---|---|
| A | Everything is engine props (hosted, Jolt), like the lab's pile | Smallest app, quickest first playable | Props are boxes only. A round boulder, a hinged log and a shooting tower each need engine changes. Generic grabbing lets anyone carry a boulder away |
| **B (picked)** | The game's own referee on the PC host, like Jenga: one Jolt world with both lanes, boulders, pieces and everybody's hands. It applies the rules and sends the bodies. The pages draw | Full control over how the boulder rolls and how the joystick feels. Spheres, hinges, rules. Jenga proves pinch and place on Jolt with hands works | More code than A |
| C | Pieces are props while carried, then become Document entries that the host simulates | Carrying for free | Two lives per piece, kept in step by hand. Saves less than it looks |

Marek picked B (2026-12-16). Why: a boulder game lives or dies on how the boulder rolls and the joystick feels, and B gives full control there.

## The game

### Phases

1. **Setup.** The table is picked (below). Players join a side. A side is the end of the table you stand nearer when the match starts, and
   the side's colour shows on your wrist card and your hands' outline for everyone.
2. **Match.** Building, rolling and steering all run at once until one gate breaks.
3. **Over.** The winner is shown on the shared board. "Again" resets the course (same table, same sides).

### Picking the table

- In Setup, every real table top in `S.doc.room` that is big enough glows faintly in the room (drawn in `app.common`). A table too small
  for the shortest course glows red and cannot be picked.
- Anyone points at a table and pinches (or pulls the trigger) to pick it. The choice goes into the Document, so everyone sees the same
  table light up.
- **Virtual table:** a button on the shared board puts a plain wooden table in front of whoever pressed it. Its pose lives in the
  Document. Anyone can drag it by its edge in Setup. Its top is added to the room as the app's own slab (room.js supports `thick` for an
  app's slab), so the physics and the hands treat it like a real table. It is also the fallback when there is no room scan or no table
  big enough.
- The table is locked during a match.
- The host fits the course to the table (below) and keeps the result in the Document, like Jenga's `place.arr`. Every page, the PC view
  and the host's physics use that one result.

### The course

- A flat table needs a slope. There are **two lanes side by side**, each a raised ramp over the table that runs downhill from one side's
  start to the other side's gate. Lane A runs from side A's start down to side B's gate. Lane B runs the other way.
- Course length follows the table's long side minus margins, clamped to a minimum and maximum (starting values 0.8 m and 1.6 m). The two
  lanes together take most of the table's width (starting value about 0.2 m per lane plus a low rail between them).
- Each lane starts about 0.15 m above the table top and ends at table height in front of the gate (starting values).
- Each lane has a low rail on both sides, so a boulder only leaves the lane on purpose (thrown by a ramp) or when it is going very fast.
  A boulder that leaves the lane is lost, and a new one starts building.
- Each lane has three zones, from start to gate: the **start pad** (the boulder builds up there, nobody can build), the **build zone**
  (the defender builds here, about the middle 70%), and the **gate apron** (a strip in front of the gate where nobody can build).

### The boulder

- One boulder per side. It **builds up for about 20 seconds** on its start pad: visibly growing or assembling, so everyone can see when
  it will be ready.
- **Launch:** once it is ready, push your joystick forward and it rolls off the pad.
- The boulder is a sphere (starting value 4 to 5 cm across) with **health**. Hitting pieces costs health according to how hard it hits.
  Crossbow bolts chip it. Its look shows the damage (cracks, chips).
- **Hands:** everyone can touch it (Rule 1), but it is too heavy to pick up and is only shoved. The referee caps how much a hand can push
  it per second. A hand that touches the **other** side's boulder goes numb for about 3 seconds: it cannot pinch, so it cannot build or
  steer, and it shows a frost tint everyone sees. Touching your own boulder costs nothing.
- When it reaches the gate, or loses all its health, or leaves the lane, it breaks, and a new one starts building on the pad.

### The joystick

- One joystick per side: a small stick standing next to the start pad, at that side's end of the table. It is a shared, physical thing:
  pinch its knob and tilt it. Anyone can grab anyone's stick. That is allowed, and part of the fun.
- A controller's thumbstick tilts that player's own side's stick. The stick visibly tilts for everyone, the same as with a hand.
- Tilting it pushes **that side's rolling boulder** sideways or back (forward launches it when it is ready). Everyone sees an arrow on the
  boulder showing the push.
- The push is gentle: a steady force, like tilting the lane under the boulder. It is capped (starting value about 0.3 g sideways), so it
  can correct the boulder's line but cannot stop it dead. **Holding one direction builds it up** from about 30% to 100% over about
  1.5 s. A quick flick is gentle, and holding it back long enough rocks a stuck boulder free.

### Gold and pieces

- Each side has a purse: it starts with some gold, earns a little every second, and earns more for damage its boulder does (pieces
  wrecked, gate hits).
- Each side has a **tray** at its end of the table (a shared, physical shelf) holding one of each piece it can afford. Pieces it cannot
  afford are greyed out for everyone.
- **Placing:** pinch a piece from your tray, carry it, and let go over the build zone of the lane coming at you. The gold is paid when
  it lands. The piece snaps to the lane surface, to a grid (about 2 cm) and to turns of 45 degrees, so it always stands. It shows green
  where it can go and red where it cannot. Let go on red, and it goes back to the tray for free.
- You cannot place within a short distance (starting value 15 cm) ahead of a boulder that is rolling, so nobody drops a wall straight
  onto it.
- Pieces (starting set, each original to this game):
  - **Wall:** a short stack of bricks across part of the lane. Cheap. The bricks are separate bodies, so a fast boulder bursts through and
    scatters them, and a slow one stops.
  - **Ramp:** an angled wedge that throws the boulder sideways or up. It can kick it over the rail if placed well.
  - **Swinging log:** a hinged log over the lane that swings across it. Hits the boulder hard.
  - **Crossbow tower:** stands on the lane edge and shoots a bolt at a boulder in range every second or so. Each bolt chips health.
    The tower itself can be knocked over.

### The gate and winning

- Each side has a gate at the bottom of the lane coming at it.
- A boulder hitting the gate does damage according to its speed and its remaining health. Starting values: about three good hits break a
  gate, fewer if a fast, whole boulder gets through.
- The first side to break the other's gate wins.

## How it is built (approach B)

- `apps/tumblekeep/` made with `node tools/new-app.js Tumblekeep`, a PC host module, and later the PC view and the webcam page.
- **The host's referee** (like apps/jenga `referee.js`) runs one Jolt world: the table top and the lanes (static), the boulders
  (spheres), the pieces (bricks, wedges, hinged log, towers, bolts), the joysticks (a pivoting knob) and everybody's hands (kinematic
  spheres, as the engine's physics does). It applies the rules every tick and sends the bodies in one packet (one Body token, like
  Jenga's `jenga` token).
- **The Document** holds: the phase, the table choice (a real table's plane, or the virtual table's pose), the fitted course, the sides
  and who is on them, the purses, the gates' health, the score. Placing a piece is a request to the host (`body.ask`). The host decides
  if it fits and pays for it.
- **The pages** draw everything in `app.common` from the packet and the Document. The shared board (`boards`) has Virtual table, Start,
  Again, and the score. Players do not need a personal menu beyond the wrist menu the engine already gives.
- **Pure logic in plain files**, tested in Node: fitting the course to a table, the rules (gold, damage, phases, the no-build zones),
  the joystick force curve.
- **Engine first:** if a part is useful to other apps (listing table tops big enough for a footprint, a virtual table as an app slab,
  pointing to pick a table), it goes into the engine with its own test, and the game uses it.

## Milestones

1. **Feel test.** Pick a real or virtual table. One course with both lanes. One boulder per side that builds up and respawns. The
   joysticks. The wall piece, with snapping and the green/red check. Gate hits are only counted, with no gold yet. Rehearsed in two
   browser tabs, then Marek tries it on a headset. Then we tune the boulder, the joystick and the placing before going further.
2. **The whole game.** Gold (a cost per block), the tray, the two kinds of block and the other three pieces (see "After the first headset
   run" below), boulder health, numb hands, gate damage, winning, Again. The ready indicator and the steering arrow on the boulder, and
   sound effects (moved up from Milestone 3). Courses as paths, about 4 times longer, with a map picker (the S and the crossing first).
   Each side's display (stats, money) and the general display (map picker, Start, scores). Sides with up to four players.
3. **For an evening with friends.** The webcam page, the maps modelled in Blender (see "Later: the maps modelled in Blender"), the look
   (decided with Marek then), and a short how-to on the shared board.

## Testing

- Node: the course fitted to tables of several sizes and shapes (and refused when too small), the rules, the joystick curve, and a game
  with two pretend headsets (engine/test/hubfake.js): pick a table, place a wall, launch, steer, hit the gate.
- Two browser tabs with `&room=demo`: the table glow and pick, the virtual table, placing, launching and steering with a pretend hand and
  a pretend controller.
- Headsets: Milestone 1 is not done until Marek has played it on one.

## Calls made while writing this (Claude's, for Marek to check)

- The name Tumblekeep is a working title.
- Forward on the joystick while the boulder rolls pushes it forward, with the same cap as sideways.
- Numb hands are enforced by the host: the referee ignores that hand's pinches. Pages only draw the frost.
- If the room is uploaded again during a match, the host keeps the table whose top is nearest the old one. If none is left, the match
  pauses and goes back to Setup.
- Launching is by the joystick rather than a separate lever or a hand push, so there is one less thing to reach for.

## Left to the builder

- Every "starting value" above: tune it in play.
- How the boulder builds up visually, the exact piece shapes, and the colours of the two sides (plain shapes in Milestone 1).
- How the referee caps a hand's push on a boulder in Jolt, and how bolts aim.
- Packet layout, file split, and how much of Jenga's referee and net code can be reused or moved into the engine.

## After the first headset run (2026-12-16)

Two Quests, a virtual table, one match of about six minutes: 18 launches, 16 walls, 10 gate hits (orange 8, blue 2), 5 boulders broken
as stuck, 3 lost off the course, no errors in the log. Marek: "the game has a huge potential".

### Marek's notes (decided)

- **Blocks have a lifespan, worn down by boulder hits, never by time.** Two kinds:
  - **Fixed blocks:** attached to the ramp. They wear down and fall apart with each boulder hit. A hand cannot move or break them; only
    a boulder can.
  - **Loose blocks:** just placed. They slide, a hand can push them, and they can be pushed off.
- **A block that falls off the table disappears.** One that falls off the ramp onto the table can be picked up and put back on the ramp.
- **Each block costs something**, so nobody can spam them (the gold of Milestone 2).
- **Sound effects.**
- **An indicator that the boulder is ready.**
- **A steering arrow on top of the boulder**, pointing the way the stick is pushed.

### Marek's notes, part 2: maps, menus and displays (decided)

- **The ramp's size is about right, but the course is too short.** It should be about **4 times longer on the same table**. To fit, the
  course winds across the table instead of running straight, and it can be built smaller (narrower lanes, a smaller boulder) where needed.
- **A map picker** with several maps of different sizes and shapes, on the same menu as picking the table and Start. Two shapes he named:
  - **The S:** both lanes snake across the table side by side in an S, each running downhill the opposite way.
  - **The crossing:** the lanes cross in the middle twice, with jumps. Where one lane is high and the other low, the high one jumps over
    the low one. Further on the heights have swapped, and the other lane jumps over.
- **A menu altogether**, mainly for scores and stats.
- **Each side of the table has its own display**, showing that side's stats and money.
- **A general display at the side of the table** as well.

What this means for the build (Claude's notes):
- A course becomes a **path** per lane (a line of points with heights) instead of one straight ramp. The fixtures are short segments along
  it, `along()` measures distance along the path, and placing, the zones and steering work in the path's own direction at that point.
  A map is a path pair drawn in a unit square and fitted to the picked table, so every map works on any table that is big enough.
- **Jumps need speed, while "slow the course" wants less.** They are tuned together: a steady roll on the long flat parts and a short
  steep drop before each jump. A jump also needs a rule for a boulder that misses its landing (lost, like going over the rail).
- **Displays:** each side's display stands at its end of the table and the general one at the side, shared like the board (Rule 1). The
  board's map picker and Start move onto the general display.

### The maps (decided 2026-12-16)

![The five maps](2026-12-16-tumblekeep-maps.png)

**The rule for every map: both lanes have the same length and the same difficulty.** Blue's lane is orange's lane turned half a turn
about the table's middle, or mirrored, so the two are the same shape. The picture is drawn in `2026-12-16-tumblekeep-maps.svg`.

1. **The S:** two equal S-curves side by side, corner to corner.
2. **The crossing:** the lanes cross twice with jumps. Where one is high the other is low, and further on the heights have swapped.
3. **Switchbacks:** two hooks, each lying inside the other. Each lane runs along an edge, turns, and ends at a gate in the middle.
4. **The double spiral:** both lanes wind inward side by side and end at gates near the middle. (It replaces the ring, whose outer lap
   was longer than the inner one.)
5. **The fork:** each lane has a short route and a side route.
   - The short routes run straight across and meet in a **plaza**: a wide flat area in the middle where many blocks can be placed. It is
     a level crossing, so boulders can collide there.
   - Each side route goes round the outside of the other side's start. It is **flat at first, then a straight ramp at 45 degrees
     straight into the gate**. Both routes drop the same height, so a boulder on the side route arrives at nearly the speed of one that
     went straight.
   - The two side routes cross once, at the top, where both are flat: a level crossing, the same for both sides.

### The second headset run (2026-12-17): Marek's notes and what was done

Done in code (tests in apps/tumblekeep/*.test.js):
- **Ruins:** a fixed block worn away leaves ruins; no fixed block can be placed on them again (a loose one can).
- **A heavy boulder** ("a god's view of the world, not a tabletop game"): about four times denser, a hand only nudges it, the stick's push
  is gentler.
- **Loose blocks are in the hand at once** when taken from a tray, and can be thrown. **Any loose block can be picked up with a pinch**,
  anywhere and at any time, also while a boulder rolls. A frozen (numb) hand moves nothing.
- **Blocks go anywhere on the course**, either lane, never overlapping another block.
- **Paying at pick-up:** a coin sound, and the price pops out of the tray in red ('-25'); gains pop up in yellow ('+30').
- **Money:** a slow trickle on its own (0.4 a second), bigger bumps for gate hits (30) and blocks worn away (12).
- **The virtual table** can be raised, lowered and turned from the board (and dragged, as before).
- **End** (during and after a match) goes back to Setup with the same table, to change the map or the table.
- **The stick steers in its own directions** (away from its player, and to their right), no longer turning with the lane.
- Fixed earlier the same day: boulders lost at the fork's split and before its plaza (rails left out over thin air), blocks worn away in
  one hit, a PC view (`/view.html`).

Not yet: lifting a loose block on a flat palm (a pinch does it for now).

### Later: the maps modelled in Blender

Model all five maps in Blender, as the look of the courses (tracks, rails, plazas, ramps, supports, the shelves), exported as glTF and loaded
by the pages in place of the plain boxes. The physics keeps using the course's boxes (course.js), so the models must follow the same paths
and heights: export the paths from `maps.js` and `course.js` (a script that writes each map's centre lines and heights for Blender) and build
the models on them. One model per map, fitted to the table the same way as the course (scaled to the table's length and width).

### Claude's suggestions from the log (for Marek to confirm)

- **The course is too fast.** A boulder reached the gate 1.9 s after launch on a clear lane, and about 1 s once the walls were gone:
  too quick to steer or react. Slow it (less rise, rolling resistance, or a top speed) so a roll takes several seconds.
- **The fixed limit of 8 walls broke the match.** Once blue had used all 8 and orange's boulders had knocked them loose, blue could not
  defend: orange scored 6 hits in a row, each about 1 s after launch. A cost per block that refills (gold) fixes this; loose bricks lying
  in the lane should also stop counting as a defence.
- **Stuck is common:** 5 of 18 boulders. Holding the stick back did not free them from walls. With fixed blocks that wear down, a boulder
  pressed against one should keep damaging it (grinding through) instead of breaking as stuck; the stuck timer then only matters where
  nothing can be worn down. A stronger backing push is worth trying too.
- **3 boulders went over the rail**, two of blue's in a row on orange's lane, probably knocked by loose bricks. Higher rails, or removing
  bricks that leave the lane, would help.
- **Dragging the virtual table:** its moves reached the host in bursts (35 in under half a second). Send one when the hand stops and one
  on release, and let the host take only the newest.
- **Pressing Virtual table again** jumped the table to in front of whoever pressed it. Once a table exists, the button should say "Move it
  here", or ask first.
- **Marek asked for the webcam page during the run.** Consider moving the PC view and webcam page from Milestone 3 into Milestone 2.
- The six minor points from the code review still stand (README and the Milestone 1 session's final message).
