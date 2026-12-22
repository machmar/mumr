# Tumblekeep (working title)

A boulder siege on a table for 1 to 4 players, an original game: two sides, two equal lanes on one of five maps, each side's boulder
rolling at the other side's gate while that side builds blocks in its way. No turns. Design: `docs/superpowers/specs/2026-12-16-tumblekeep-design.md`
(the maps: `2026-12-16-tumblekeep-maps.png` there). Plans: `docs/superpowers/plans/2026-12-16-tumblekeep-m1.md`, `...-m2.md`.
**How everything looks and sounds: `STYLE.md` ("Sleeping giants")**, with pictures and references. Read it before adding anything visible.

**Milestone 2** is what is here: the five maps on winding paths, the map picker, fixed and loose blocks that cost gold, boulder health,
gate damage and winning, numb hands, a display for each side and a general board, the ready ring, the steering arrow and sounds. **Step 1 of the
revised gameplay** (the design doc, "The order to build it in") is in too: the slow heavy boulder, the flick, courses that rise by 15%, the win in
the ear, and the Game settings page. Marek tried step 1 on a headset on 2026-12-22, all five maps, and it was changed as he played (his notes: the design doc,
"The third headset run"). Not yet: steps 2 to 4 and the webcam page.

## Run it

- Headsets: `node tools/run.js tumblekeep` (the server starts the host, which needs `jolt-physics`: `npm install`).
- Two browser tabs: `node tools/run.js tumblekeep --http`, then `/?name=A&frame=0,0,0&room=demo` and `/?name=B&frame=1,0.5,40&room=demo&ctrl=1`.
  The demo room's table is too small (0.8 x 0.6 m), so press **Virtual table** on the general board.
- The host's log: `apps/tumblekeep/mumr-server.log` (`tumblekeep:` lines: the map, the table, start, launches, blocks, why a boulder broke,
  gate damage, numb hands).

## How it plays

1. **Setup**, on the general board beside the table: **Map** picks the map (the S, the crossing, switchbacks, the double spiral, the fork).
   Point at a real table big enough (at least 1.0 x 0.5 m, outlined white) and pinch, or press **Virtual table** (pressed again: the table
   moves to in front of you). Make a fist inside it to move it; with a second fist it turns too.
2. **Start**, standing at your end: the end you are nearer is your side (orange or blue). Your side's display stands at your corner: gold,
   your gate's health, your boulder, the prices, the players.
3. Your boulder builds up for 40 s on its pad; a ring glows round it when it is ready. **Push the stick** (on the shelf at your end) and it rolls off,
   or **flick it:** pinch the glowing fingertip of the small stone hand beside the stick, pull it back and let go. The big hand behind the boulder does
   the same. Up to 12 cm of pull is an ordinary start; at 70 cm it is ten times as strong, and a boulder that fast can bounce off the course. While
   it rolls, tilt the stick to push it; an arrow on the boulder shows the push. It may roll on any lane, also the other side's.
4. **Blocks**, from the two trays on your shelf, on either lane (they snap; green where one may go, red where not):
   - **Fixed** (25 gold): stands fast, as close as 8 mm to the next one. Only a hit breaks it, not leaning on it: at full speed the first one, else
     pull the boulder back and ram it again.
   - **Loose** (10 gold): slides. Take it with a pinch or a fist, or lift it on an open palm, also from below through the course.
   - The red box before each gate and on the way to the ear: a block that touches it bursts, and its gold is gone.
   Gold comes in every second, and for gate hits and blocks broken.
5. A hand only nudges a boulder. A **palm** held on the other side's boulder goes numb for 3 s (frost on it): it can take nothing. Hard knocks wear the
   boulder; a worn boulder hits a gate softer.
6. A gate hit does damage by the boulder's speed into the gate and by its health; about three good hits break a gate, and the dots in its lintel show
   what is left. **Its doors swing open and the boulder that broke it rolls on**, on a short track to the giant's ear. It may wait there as long as it
   likes. The first boulder in an ear wins; **Again** starts a new match.
7. **Game settings**, on the general board: next boulder, build-up time, boulder weight, gate strength, head start, course height, sounds. One for the
   whole table; each press goes on to the next choice. Head start and course height only before a match.

## What to try on the headset

Not tried yet: the fork as it is now (each gate faces its own player), two players at once, a real table, controllers (the thumbstick's direction), "Next
boulder: right after the flick", a low course. Starting values to tune are constants at the top of `course.js` (sizes, rise, the red box), `rules.js`
(gold, costs, damage, the settings) and `referee.js` (blocks, the boulder's weight, the flick).

## Files

`maps.js` the maps; `course.js` a map fitted to a table; `rules.js` the rules; `referee.js` the host's game on Jolt; `net.js` the packet;
`logic.js` the shared state and the boards; `host.js` the host module; `app.js`, `draw.js`, `hand.js` (the stone hands), `tabledrag.js` (the virtual table in somebody's
fists), `sound.js` the page.

The look of a map (the sleeping giants; only the S has them so far, the other maps are still drawn as plain boxes): `land.js` builds the lanes,
columns and ground for the table in use and says where each ready-made piece stands; `model.js` draws that with the kit, `models/kit.glb` and
`models/kit.js`. The kit is made in Blender by `models/build.py` (its top says how; `models/kit.blend` is the source), from the concept's
materials in `art/concept/`. `models/solid.js` has the giant as plain boxes for the physics; run
`models/solid-from-kit.js` after every export of the kit. `models/assemble.js` writes a whole map for Blender to show. `art/s-in-game.jpg`: the S in the game on two tables.
