# Tumblekeep: the look of the other four maps

**Goal:** the crossing, the switchbacks, the fork and the double spiral get the look the S has, "Sleeping giants". One map after the other, each in a chat of its own; Marek sees all four **at once, at the end**.

**Read first:** `apps/tumblekeep/STYLE.md` with its pictures (it decides the look), `CLAUDE.md` (Rule 1), and in `docs/superpowers/specs/2026-12-16-tumblekeep-design.md` "Later: the maps modelled in Blender".
Then the code the S is made with: `apps/tumblekeep/land.js`, `model.js`, `models/build.py`, `models/solid-from-kit.js`, `land.test.js`.

## The order, and why

Easiest first, so that every map can use what the one before it built.

| # | Map | New for all maps | New for this map |
|---|---|---|---|
| 1 | **The crossing** | Each map has its own giants: one file a map beside the shared kit, loaded only for that map | Heads at both ends behind the gates; two natural stone arches made of the giants' arms that reach the middle, broken off where the jump is |
| 2 | **Switchbacks** | A giant in another pose, with little work | One giant on its side inside each hook, its ear in line with the gate; the big round arch carried by columns |
| 3 | **The fork** | Mirrored giants; side routes; plazas; the start ramp | Heads at the two ends, the plaza a round of fitted slabs with a worn ring of runes, resting on their joined hands. **Smooth** transitions *(M)*: start ramp to plaza and to the long road, plaza to its ramps down |
| 4 | **The double spiral** | Clean walls round tight corners | A mountain 60 cm high, starts on top, head and ear at its foot behind each gate, the bodies part of the slopes; the corners stay square *(M)*; the **turning stone screw** that carries each new boulder up *(M)* |

What the giants do on each map comes from the table in STYLE.md, "The giants on each map". Those are proposals; follow them. If one does not work, take the nearest thing that does and say so at the end.

## The hand that flicks, and its post *(M, 2026-12-22: "Shouldn't the hand, or at least the post for it be modelled into the map as well?")*

A step of its own, in a chat of its own, **right after the crossing and before the switchbacks**: every map needs it, the S too, and the maps after it are then built around it.

- **The post belongs to the map.** It grows out of the place it stands in: one of the map's own basalt columns beside the start, with a stone hinge on its top, in the kit's stone and moss. It is built to its height from whole
  pieces, never stretched (today `hand.js` stretches one six-sided stick). The small one stands on the shelf beside the stick. Where a map has something better at that place (a giant's knee, the slope of the
  mountain), that map's chat may use it instead. The big post is solid, like the rest of the scenery.
- **A post never goes through a road** *(M, 2026-12-22: the posts "have to be kinda re-thinked at some spots, as they were going through tracks if they went all the way down")*. It goes down to the table only where nothing is
  under it. Where a road is, there is no post to the ground: the hinge sits on a stone bracket that grows out of the start's own columns or wall, or on the mountain's slope, and leaves the road below free for a boulder and for hands.
  Never a post that ends in the air, which is what `hand.js` draws there today. Measured on 2026-12-22, from the post's edge to the outside of the nearest lower road's wall (minus: it goes through):

  | Map | Smallest table | 1.4 x 0.7 m | 2.4 x 1.0 m |
  |---|---|---|---|
  | S | 16 cm | 16 cm | 24 cm |
  | Crossing | 8 cm | 9 cm | 9 cm |
  | Switchbacks | 13 cm | 16 cm | 27 cm |
  | **Fork** | **-2 cm** | 0.3 cm: too tight for a column | 4 cm |
  | **Spiral** | **-5 cm** | **-3 cm** | 2 cm |

  The fork's other side is worse (-4 to -6 cm), and so is no way out. **The game's own check is wrong on the spiral:** `hingeOf` in `course.js` measures only to the corner points of a road, not to the stretches between them, so it
  says `clear` there and the post is drawn straight through the road. The hand's chat mends that first (a failing test on every map and table size, then the distance to the stretches); that is the one change to `course.js` it may make.
- **The hand is one model for all maps**, big and small: a giant's stone hand in the look of the giants' own hands, textured, with moss, thumb up, no arm, its wrist in the hinge. The index finger is a piece of its own that bends
  at its knuckle; its tip glows in the side's colour. It must read as an open hand, never as a fist with one finger up.
- **Where the hands stand, how large they are and how they swing stays as it is** *(M likes that)*: `c.hinges`, `c.flicks`, the two sizes, the spring and the band in `hand.js`. Only the shapes change. Both a left and a right one are needed (`side`).
- **The hands' share:** at most 6,000 triangles and 5 draw calls for all four hands and posts together, on top of the map's own (today's stand-in has 8 draw calls).
- **At no moment of its swing** (from the furthest pull to the furthest overshoot) may a hand go through the track, its walls, the columns or the scenery. A test checks that on every map and table size.
- The hand that makes the boulder comes later (step 4 of the design); make this one so that it can become that one.

Each map after that checks the place of both posts in its step 2: free, reachable, and looking as if it grew there. The crossing is checked again when the hand is in.

## Rules for every map

- **The shape is settled.** Marek approved every path on the headset. Do not change `maps.js` paths, `course.js` physics boxes, the rules or the referee; only add what the look needs (`giant` and the like). What looks solid is
  where the physics is. If the look cannot work without a change to a path, leave the path, and report it.
- **It must stay smooth on the headset:** at most 50,000 triangles and 15 draw calls a map on tables up to 2.4 x 1.0 m, the shared stone material and one giant material a map (2048 colour, 1024 normal), under 8 MB of files a map.
- **It fits every table** from the map's own smallest (`minTable`) up to 2.4 x 1.0 m and 1.5 x 1.5 m: nothing stretched, nothing in a lane or in the way to the ear, no post or hand going through scenery.
- **Same on every page:** no `Math.random()`. Things that move come from shared state and shared time.
- **The S stays as Marek approved it** ("Looks right"). If the shared kit is baked again, compare a picture of the S with `art/s-in-game.jpg` before going on.
- Tests as for the S, for every new map: `land.test.js` runs its checks on all maps that have giants. All Tumblekeep tests pass at the end.
- **Commit nothing and push nothing.** Say at the end which files changed.
- **Do not ask Marek anything, and do not show him unfinished maps.** Decide as he would (STYLE.md, his notes in the design doc), and list the choices he should know about at the end. Stop only for something that cannot be undone.
- **The game may be in use:** a server runs on port 8443 and restarts whenever a `.js` or `.html` file in the repo changes. Never stop it or start another there. Before saving one, look at the last `tumblekeep host:` line of
  `apps/tumblekeep/mumr-server.log`: if somebody is in a match (a line with `match` and `up to 1 hands` or more in the last five minutes), work on Blender things until they stop.
  A match nobody has touched for longer does not count. `.py`, `.blend`, `.glb` and `.md` files are always fine.

## Where the work runs

This PC is a slow laptop. **Marek does not want to wait for anything his desktop could do.** `apps/tumblekeep/models/desk.py` sends work there and brings results back; its head says how. Building, baking, rendering and
long simulations **never** run here.

Measured on 2026-12-22 with the S (this laptop: i5-1135G7, no graphics card; the desktop: Ryzen 7 3700X, RTX 3060 Ti, 48 GB):

| Work | This laptop | The desktop |
|---|---|---|
| Three shade bakes (lane, ground, giant) | 157 s | 15 to 17 s |
| Everything baked, 47 bakes | not timed | 111 s |
| Only a giant's colour, bumps and shade | not timed | about 18 s |
| `build()` | more than 100 s | 45 s (it was 167 s before a fix) |
| A picture of the whole map, 1600 x 1000 | not timed | 2 s |
| **All of it from nothing**: build, bake, finish, export, a picture | | **3 minutes** |
| Sending what changed | | 1 to 4 s |
| All 109 game tests | 6 s | 6 s (run them here) |

An example that does everything, for `desk.py blender tmp/full.py --file kit-full.blend --get tmp/whole.png`:

```python
import sys, subprocess; sys.path.insert(0, 'apps/tumblekeep/models')
import desk_blender as d, build as b
b.build(); d.bake(); b.finish(); b.export()                    # finish() and export() need build() in the same run
f = 'apps/tumblekeep/models/tmp/s.json'; subprocess.run(['node', 'apps/tumblekeep/models/assemble.js', f, 's'], check=True)
b.assemble(f)                                                  # the map from the new parts: without this a picture shows the old ones with the new textures, all patches
for n in ('high', 'low', 'glow', 'kit', 'map'): b.col(n).hide_viewport = b.col(n).hide_render = n != 'map'
d.picture('apps/tumblekeep/models/tmp/whole.png', (2, -13, 9), (0, 0, .5), scene=b.scene())      # Blender units: 1 = 10 cm
```

- `--get` brings back only what is named; `kit.glb`, `kit.js` and `kit-full.blend` stay over there until they are asked for. `py -3 desk.py ps` shows what runs, `stop` ends your own run (cutting the connection does not).
- A run of more than a minute goes in the background; go on with something else meanwhile.
- Slow Python in `build.py` is worth fixing: two such fixes saved three minutes a run.

- Use `--name <map>` so that your files there are your own. A script under `models/tmp/` is ignored by git.
- Bake only the parts that changed (`only=`), and look at a picture before the next bake. A check picture takes 2 s: take many.
- Independent jobs go at the same time (a bake there, code and tests here). Two bakes at once do not help: they share one graphics card.

**Marek wants to see the work.** Keep Blender 5.3 open on this PC in a normal, visible window (start it with `Start-Process`, not `--background`), showing the map being made, and put every new stage in it as soon as it is back
from the desktop: load the light parts and `b.assemble()` the map. Work that is done by hand goes on in that window through the Blender tools. Save the .blend after every stage: Blender has crashed with nothing saved. A
minimised Blender gives old screenshots.

**And on the desktop's own screen** *(M)*: after every stage also `py -3 desk.py show <file.blend> --name <map>`. A window is open there and takes each new file by itself. Never close that window.

**A usage limit can stop a chat at any moment** (Marek sleeps meanwhile and wants the work to go on by itself). After every stage write one line under "How far it is": what is finished, what is next, which files are half done.
Whoever carries on starts from what is on disk. Save tokens: read only what the step needs, look at few and small pictures, and let scripts measure instead of reading long output.

## Steps for each map

1. Read, then say in a few lines what the giants do here and which pieces are new.
2. Rough shapes in place, on the smallest and the largest table. Pictures from above, from the player's end and from the side. Fix what blocks a lane, the ear, a hand or the view.
3. The detailed version and the light one; bake; put it in the kit or the map's own file.
4. The page: `land.js`, `model.js`, the solid boxes. Tests.
5. Look at it in the running page (a preview of your own on another port, never 8443) on three table sizes: against the S side by side, from above at arm's length. Count triangles and draw calls.
6. Save two pictures: `apps/tumblekeep/art/<map>-whole.jpg` (a render) and `apps/tumblekeep/art/<map>-in-game.jpg` (the page). Add what is new to STYLE.md, marked "not seen by Marek yet".
7. Write a line for the map under "How far it is" below: what was made, the numbers, the choices to show him, what the next map can use.

**Done** means: the map stands in the game with its look on every table size, the numbers above hold, all tests pass, both pictures are saved.

## At the end

**Done 2026-12-23: the crossing on nearly square tables.** (Over the lower lane the walls end 3.2 cm above it now, as the arch is drawn; and a rolling boulder is kept awake: one that turned slowly on a slope fell asleep there. 48 rolls on eight table shapes all reach the gate.) It was: The walls under the gap (`addDrop` in `course.js`) reach into the lower road there (to 1.4 cm from its middle on 1.4 x 1.0 m, 0.1 cm on
1.5 x 1.5 m), so a boulder cannot pass. Mend it with a failing test on every table size, and see that the broken arches still match the walls. Tables near 2:1, the ones Marek played on, stay exactly as they are.

The main chat checks all four together: every test, the numbers, the S unchanged. Then Marek gets one page with all pictures and the list of choices, and plays them.

Not part of this: the hand that makes the boulder, the giant's ending, the map features not built yet (snore, big drop, breathing belly and the like), the barrier in one box over the gate.

## How far it is

- The S: done, approved 2026-12-20.
- **The crossing: done 2026-12-22, not seen by Marek yet, nothing committed.** Pictures: `apps/tumblekeep/art/crossing-whole.jpg` (render), `apps/tumblekeep/art/crossing-in-game.jpg` (the page, all table sizes, beside the S).
  - *Made:* a giant at each end behind its gate, head and chest out of the ground, ear where the track ends; one arm each is the broken arch that carries its road, its shoulder and hand on the ground at its feet, the two hands in the middle
    of the table. The broken faces are exactly the physics' walls under the gap.
  - *Numbers* (high course; the land's draw calls, and four more for the two sticks):

    | Table | Triangles | Draw calls |
    |---|---|---|
    | 1.1 x 0.55 m | 35,474 | 9 + 4 |
    | 1.4 x 0.7 m | 38,706 | 9 + 4 |
    | 1.5 x 1.5 m | 46,998 | 9 + 4 |
    | 2.4 x 1.0 m | 49,106 | 9 + 4 |

    Files the page loads: `kit.glb` 1.0 MB + `crossing.glb` 1.5 MB (the S: 1.0 + 1.7 MB). All 111 Tumblekeep tests pass. The S's land, solid boxes and course are the same to the last number, its models were only split off into `s.glb`.
  - *Choices to show Marek:* only head, chest, one arm and a hand of each giant show, the rest sleeps in the ground; heads and hands are up to 1.4 times bigger on bigger tables (as big as the S's), the arms are not, because they fit the
    road; on big tables there is open grass between chest and shoulder.
  - *Found, not changed:* (1) on tables far from 2:1 the roads cross at a slant, and the physics' walls under the gap reach into the lower road: to 1.4 cm from its middle on 1.4 x 1.0 m and to 0.1 cm on 1.5 x 1.5 m, so a boulder
    cannot pass there. It needs a change in `course.js` (`addDrop`). (2) The S had small holes in the ground at the foot of its columns: closed 2026-12-23 (see the end).
  - *Room for the hand and its post* (checked 2026-12-22 on every table size, high and low; the land did not need a change): both posts are on the left of their start and can go all the way down (`clear`). Blue's place is orange's,
    turned half round the middle of the table. In metres from the middle, orange's wrist on the high course: (-0.430, 0.181, 0.158) on 1.1 x 0.55 m, (-0.556, 0.220, 0.203) on 1.4 x 0.7 m, (-0.977, 0.297, 0.339) on 2.4 x 1.0 m,
    (-0.596, 0.426, 0.299) on 1.5 x 1.5 m.
    - Near it, from the wrist's middle: the other road 7 to 9 cm, the giant's head at least 8 cm on the smallest table, more on bigger ones, the shelf 12 cm or more, the gate 25 cm or more, the table's edge 9 cm or more. Pines and stones keep 4 cm from it, and their tops are 1.2 cm or more under the hand's lowest point.
    - It stands among the hill's own columns, but not on their grid: a column put there runs into two or three lower ones, and looks grown (tried with a plain one, on three tables). Its neighbours' tops are 1 to 19 cm under the start.
    - **For the hand's chat:** today's stand-in hangs 2 cm under the top of the road it swings over, so when it springs forward it goes through its own road by 2 cm, and through the columns at the open end by 1 cm, on the S just the same.
      The columns are all 1 cm or more under the road's top, so a hand that clears the road clears them too. `land.test.js` holds giants, pines, stones and columns to that on every map with giants.
  - *What the next map can use:* `GIANTS` in `models/build.py`: a function that shapes the giant out of `Clay` (blobs, rounded sticks, boxes, `hand()`, `head()`; a head can lie, turn, tilt and be mirrored), and one line of settings; then
    `giant` (and `grow`) in `maps.js`. `b.use('<map>')`, `build()`, `d.bake()`, `finish()`, `export()`, `solid-from-kit.js`: about 85 s on the desktop, and `b.CLOSE = False` makes it 20 s less for a quick look. More pieces than the
    one giant: `parts` there, placed in `landscape()`, joined by `limbs()`. `land.test.js` takes a new map by itself, on all its table sizes, high and low.
    Extra draw calls: a map without arms has 8, like the S. The switchbacks' round arch can be made the way of `arm_up` and `arm_down`.
- **The hand that flicks and its post: done 2026-12-23, not seen by Marek yet, not tried on a headset, nothing committed.** Pictures: `apps/tumblekeep/art/hand-whole.jpg` (renders), `apps/tumblekeep/art/hand-in-game.jpg` (the page, all five maps).
  - *Made:* one hand (`models/hand.py` -> `hand.glb`, 315 KB; source `hand.blend`), big and small, mirrored for the other side; `post.js`: where each stands, how it swings, its post; `hand.js` draws it. `hingeOf` in `course.js` measures to
    the stretches between the points. Posts are columns of the kit, drawn by `postStone()` in `land.js` on every map, solid on the host (the big ones).
  - *Numbers:* all four hands with posts and bands at most 5,332 triangles; 3 draw calls, 4 on a map without giants. 122 tests pass. Least room in the whole swing, every map, size and height: 0.4 mm (fork), 0.5 (spiral), 0.7 (the others).
  - *Choices to show him:* swinging past the boulder it goes 60% as far as it is pulled back (further, and it hits the road's wall); on the fork it stands higher and bends down more steeply (22 instead of 5 degrees), because the second
    road's wall is right beside its hinge, and its fingertip rests 1 mm higher; the plain bar at each start of the plain maps is no longer drawn (still solid), the hand stands there.
  - *For the next maps* (their posts work now; make them look grown there, without moving the hinge):
    - Switchbacks: a free column on every table, up to 50 cm tall. Set the start's columns round it.
    - Fork: a bracket on 1.2 x 0.6, 1.4 x 0.7, 1.4 x 1.0 and 1.5 x 1.5 m, a column on 2.4 x 1.0 m. The start's own columns can take the bracket's place where they reach the table; keep 4.5 cm free over the road below.
    - Spiral: a bracket on 1.2 x 0.6 and 1.4 x 0.7 m, there on the road's right side; a column on the others, up to 60 cm.
    - A map that gets its giants has its posts in `landscape()` by itself. `hand.test.js` checks the new scenery against the swing by itself: keep it lower than the start's floor within 10 cm of the hinge.
- **The switchbacks: done 2026-12-23, not seen by Marek yet, not tried on a headset, nothing committed.** Pictures: `apps/tumblekeep/art/switchbacks-whole.jpg` (renders), `apps/tumblekeep/art/switchbacks-in-game.jpg` (the page, several table
  sizes, beside the S).
  - *Made:* a giant inside each hook behind the gate, head, chest and shoulders out of the ground, its ear where the track ends; one arm comes up beside the hook and its hand holds the round arch. The high roads and the start stand on basalt
    columns worn through into arches, one sees through under them. Groves of small pines under the arches (Marek's wish that night). The big hand's post stands among the start's columns; its hinge did not move. No path and no box in `course.js` changed.
  - *Numbers* (high course; the land's draw calls, and four more for the two sticks):

    | Table | Triangles | Draw calls | Pines | Still boxes |
    |---|---|---|---|---|
    | 1.2 x 0.6 m | 30,018 | 9 + 4 | 62 | 531 |
    | 1.4 x 0.7 m | 33,780 | 9 + 4 | 90 | 720 |
    | 2.0 x 1.0 m | 43,624 | 9 + 4 | 168 | 1,092 |
    | 2.4 x 0.8 m | 46,644 | 9 + 4 | 202 | 1,236 |
    | 2.4 x 1.0 m | 48,442 | 9 + 4 | 232 | 1,284 |
    | 1.5 x 1.5 m | 47,980 | 9 + 4 | 232 | 1,124 |

    Files the page loads, on every table: `kit.glb` 1.0 MB + `switchbacks.glb` 1.3 MB (the hands' `hand.glb` 0.3 MB). All 125 tests pass; new ones: arches stay open and no column hangs from nothing, no pine in a column, and a boulder rolls the whole
    lane through the broken gate into the ear with the scenery solid, on 1.2 x 0.6 and 2.4 x 1.0 m. The S's and the crossing's land, the courses of all maps, `kit.glb`, `s.glb`, `crossing.glb` and `hand.glb` are the same to the last byte.
  - *A test's limit was raised:* a map may have 1,300 still boxes instead of 1,200, because of the groves on the two longest tables. Measured on this PC: a rebuild takes 10 ms instead of the crossing's 9, a plain step costs the same.
    Two rebuilds without a step between them stop Jolt with this many boxes ("Out of nodes"); the referee does one a step (`applyWorld`), and that holds with 200 boxes more. Keep it that way.
  - *Choices to show Marek:* (1) the face lies upwards, turned a little to the gate, not fully on its side: the ear has to be at the table's level; (2) only head, chest, shoulders, one arm and hand show; (3) the hand holds the round arch, fingers
    up the outer wall; (4) the start stands on a broken arch, not on a solid hill; (5) the ear is large for the head; (6) giants up to 1.8 times bigger on bigger tables; (7) where the road runs over the far side of the head, the head is cut to fit under it;
    (8) how thick the groves are (`groves` in `maps.js`, 0 to 1; now 0.6).
  - *What the fork can use, and the spiral:* in `maps.js`: `giant: 'gate'` (the giant stands behind its gate, wherever the table puts that), `arches` (columns worn through, from one point of the map's picture to another), `groves`, `hold` with the
    part `arm` (a hand that holds a road from below; the fork's plaza on joined hands). In `build.py`: `Head(roll, up, life)` for a head that lies otherwise, `fine` for smaller cubes. Hanging columns also do for brackets over a lower road.
    Still to make for the fork: the mirrored giant (its ear too: `giantHome` and `addEarTrack` in `course.js` turn side 1's, they do not mirror it), arches on side routes and plazas in `land.js` (`arches` reads a side's main lane only).
- **The fork: done** 2026-12-23, not tried on a headset, nothing committed. Pictures: `apps/tumblekeep/art/fork-whole.jpg` (a render), `apps/tumblekeep/art/fork-in-game.jpg` (the page, several table sizes, beside the S).
  - *Made:* a giant behind each corner gate, face up, its ear where the track ends; blue's is orange's in a mirror, ear and solid boxes too. An arm of each comes out of the grass in the middle, and the big plaza rests on their two open hands. Both
    plazas have a worn round of runes. Roads, ramps and plazas are one floor of slabs cut to fit. High parts stand on basalt worn through into arches, with small pines under them. The hinge of the big hand did not move.
  - *Changed in `course.js`:* round edges from the start ramp to the plaza and down from it (`ROUND`). **Asked for by Marek while it was made (2026-12-23):** no holes in the walls round the plazas (roads are cut exactly where a wall begins or ends:
    `splitWhere`; where the two sides' walls cross, each ends at the other), and a smooth merge before the gate (`joinGate`, `sideLean`: over the last 20 cm the long road leans into the short road's slope, so both are one slope from where they touch;
    before, there was a hole in the floor and a step). Paths and widths are as approved; heights changed only at the round edges and in that merge. Close to the gate a boulder counts as on the short road (`locate`), or one leaning on the gate was not seen as there.
  - *Numbers* (high course; the land's draw calls, and four more for the two sticks):

    | Table | Triangles | Draw calls | Pines | Still boxes: course + scenery + posts |
    |---|---|---|---|---|
    | 1.2 x 0.6 m | 27,615 | 9 + 4 | 50 | 722 + 313 + 10 |
    | 1.4 x 0.7 m | 31,138 | 9 + 4 | 68 | 769 + 396 + 10 |
    | 2.0 x 1.0 m | 42,912 | 9 + 4 | 168 | 858 + 736 + 2 |
    | 2.4 x 0.8 m | 44,530 | 9 + 4 | 190 | 860 + 796 + 2 |
    | 2.4 x 1.0 m | 47,627 | 9 + 4 | 210 | 912 + 894 + 2 |
    | 1.5 x 1.5 m | 43,427 | 9 + 4 | 196 | 856 + 694 + 4 |

    Files the page loads, on every table: `kit.glb` 1.0 MB + `fork.glb` 1.4 MB (the hands' `hand.glb` 0.3 MB). All 138 tests pass. New ones: no hole in the walls round the plazas, no hole and no step where the roads merge, what is drawn is the floor a
    boulder rolls on (to 2 mm), a gentle roll gets into the long road and a pull of 30 cm or more does not, a boulder rolls through the broken gate into the ear on 1.2 x 0.6 and 2.4 x 1.0 m. The land and courses of the other four maps are the same to the last number.
  - *224 simulated rolls, now against the approved course:* boulders lost 0 (were 5); stuck without steering or only pushed to the left 28 (were 26); steered along the long road 49 of 56 reach the gate (were 35).
  - *A trap for the next map:* **more than about 1,950 still boxes stop the physics** ("TempAllocator: Out of memory" when `physics-jolt.js` grows from 2,048 to 4,096). The fork has 1,808 on 2.4 x 1.0 m, and blocks and hands come on top. Count course + scenery + posts.
  - *Choices to show Marek:* (1) face up, not on its side; (2) the arms come out of the grass, far from the heads; (3) the smaller plaza has a round of runes too, but no hands; (4) giants up to 1.7 times bigger on bigger tables; (5) on the smallest table the way
    from the gate to the ear is only 3 cm; (6) under a low course on the smallest table there is no room for an arch under the plaza; (7) how thick the groves are (`groves`, now 0.45).
  - *What the spiral can use:* `giant: 'corner'` (behind its gate, pushed in from the table's edge); `flip` for mirrored pieces; `arches: [[from, to]]` over the table's length on a map with a start ramp, for every road and plaza over it; `pave()` for floors that meet;
    `splitWhere` against holes in walls; `closeTo` (fast nearest point). In `build.py`: `Head(mirror, turn)`, `fork_giant`, `rune_round`. `models/tmp/fk/all.js` runs every test in parallel on the desktop in 95 s: `py -3 desk.py node tmp/fk/all.js --name <map>`.
  - *Seen, not changed:* on the switchbacks two dark locks of hair hang in front of the light in the ear (on the fork the moss is cut away there).
- **The spiral: done** 2026-12-23, not seen by Marek yet, not tried on a headset, nothing committed. Pictures: `apps/tumblekeep/art/spiral-whole.jpg` (a render), `apps/tumblekeep/art/spiral-in-game.jpg` (the page, several table sizes, beside the S).
  - *Made:* a basalt mountain, 60 cm high, with both starts on top. A giant lies face up in a cave at its foot behind each gate, the ear in line with the gate, chest and shoulders in the slope; one forearm holds up the lowest road. Arches under that road
    with pines in them. The mountain is hollow round the two screws: one looks through it from side to side.
  - *The stone screw* (`screw.js`): the boulder grows at its foot for the first 30% of the time a boulder takes, rides up until 92%, and slides onto its start; it is ready after the same 40 s as on every map, and the player flicks it. The host puts the riding
    boulder into the packet (item 60021 + side, `referee.js` `riding`), and every page turns the screw as far as that boulder's height says. The big hand bends back while the boulder arrives. Watched once in a real match in the browser, from the foot to the start.
  - *Clean walls in the square corners* (`squareWalls` in `course.js`, only for maps with `square`): outside one box a stretch, cut to meet without a slit; inside one box a straight stretch and one slanting stone that takes 2 cm off the corner's tip. Paths, heights and
    widths are as they were. 256 simulated rolls: 252 reach the gate, as with the old walls; 2 lie still on the smallest table without steering, 2 hard flicks steered at full speed go over the outer wall.
  - *Numbers* (the hands and the two sticks not counted; draw calls + sticks; still boxes: course + scenery + posts):

    | Table | Triangles | Draw calls | Pines | Still boxes |
    |---|---|---|---|---|
    | 1.2 x 0.6 m | 29,602 | 11 + 4 | 44 | 288 + 396 + 10 |
    | 1.4 x 0.7 m | 35,142 | 11 + 4 | 78 | 288 + 506 + 10 |
    | 2.0 x 1.0 m | 46,074 | 11 + 4 | 136 | 288 + 1,060 + 2 |
    | 2.4 x 0.8 m | 44,612 | 11 + 4 | 102 | 288 + 731 + 10 |
    | 2.4 x 1.0 m | 49,264 | 11 + 4 | 140 | 288 + 1,202 + 2 |
    | 1.5 x 1.5 m | 47,818 | 11 + 4 | 166 | 288 + 1,137 + 2 |

    Files the page loads, on every table: `kit.glb` 1.0 MB + `spiral.glb` 1.3 MB (the hands' `hand.glb` 0.3 MB). All Tumblekeep tests pass. New ones: the square corners have no slit, the screw stands clear of everything, a boulder rides up without a jump and alike on
    every page, a boulder rolls the spiral with its giants solid and goes into the ear (1.2 x 0.6 and 2.4 x 1.0 m), and no map needs more than 1,840 still boxes. The courses and lands of the other four maps are the same to the last number.
  - *Known, left so:* near a corner's inner tip the physics' floor boxes overlap in steps, as before; the drawn floor goes smoothly between them, so on the smallest tables a boulder there can be up to 7 mm above the drawn floor (typically under 1 mm).
  - *Choices to show Marek:* (1) the screw turns only while it carries a boulder; (2) it stands in a hollow under each start, open to the player's end and the sides; (3) the giants show only head, chest and one forearm; (4) the slanting stone in the inner corners;
    (5) the arch under the lowest road is low, because that road is low; (6) thin groves (`groves` 0.5), because 2.4 x 1.0 m is close to the 50,000 triangles.
  - *Changed:* `course.js`, `maps.js`, `land.js`, `model.js`, `draw.js`, `hand.js`, `referee.js`, `index.html`, `view.html`, `models/build.py`, `models/assemble.js`, `models/giants.js`, `models/solid.js`, the tests of course, land and referee, `STYLE.md`, `README.md`, the design doc.
    New: `screw.js`, `screw.test.js`, `models/spiral.glb`, `models/spiral.blend`, the two pictures.
- **All four checked together 2026-12-23:** 150 tests pass; the same three views of all five maps, hands included, were rendered and look like one family. Page for Marek: `apps/tumblekeep/art/all-maps.html`. Not tried on a headset. The small holes in the S's ground are closed (Marek, 2026-12-23), and a few tiny ones on the other four maps with them: `land.js` leaves a square of ground out only where columns cover all of it, or a lane lies nearly on it. 151 tests.
