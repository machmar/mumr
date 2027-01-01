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
- A finished look and sound. Milestone 1 uses plain shapes. The look was decided on 2026-12-19: "Sleeping giants",
  `apps/tumblekeep/STYLE.md`.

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

> Partly replaced on 2026-12-20: see "Gameplay, revised 2026-12-20" below. Where the two differ, the newer one counts.

### Phases

1. **Setup.** The table is picked (below). Players join a side. A side is the end of the table you stand nearer when the match starts, and
   the side's colour shows on your wrist card and your hands' outline for everyone.
2. **Match.** Building, rolling and steering all run at once until one gate breaks.
3. **Over.** The winner is shown on the shared board. "Again" resets the course (same table, same sides).

### Picking the table

*(Changed 2027-01-01, M: real tables kept being picked by accident. All of this now happens only on the general board's **Tables page**, in Setup, and the host refuses it anywhere else. There the virtual table
also gets its size, 3 x 1.5 m at most and never less than the map needs, with two fists or with stones. How it works: `apps/tumblekeep/README.md`, "How it plays".)*

- In Setup, every real table top in `S.doc.room` that is big enough glows faintly in the room (drawn in `app.common`). A table too small
  for the shortest course glows red and cannot be picked.
- Anyone points at a table and pinches (or pulls the trigger) to pick it. The choice goes into the Document, so everyone sees the same
  table light up.
- **Virtual table:** a button on the shared board puts a plain wooden table in front of whoever pressed it. Its pose lives in the
  Document. Anyone can move it with a fist inside it, on the Tables page. Its top is added to the room as the app's own slab (room.js supports `thick` for an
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
  gate, fewer if a fast, whole boulder gets through: one flicked from 50 to 60 cm that meets nothing takes about 70 of its 100 *(M, 2026-12-25)*, one that only rolls 24 to 39.
- The first side to break the other's gate wins (as built today). Planned: behind the gate is the sleeping giant's ear, and inside its head the stone that
  is its life. The side that rolls a boulder into the ear wins (`apps/tumblekeep/STYLE.md`, "What the gates protect").

## Gameplay, revised 2026-12-20

**This section wins over anything older in this document.** It is design only: none of it is built unless it says so. *(M)* marks what Marek
decided; the rest are Claude's proposals to fill the gaps, for Marek to check. All numbers are starting values.

### A round

1. **Build up, 40 s** *(M; was 20 s)*. The giant makes the boulder (below), and you place blocks.
2. **Launch:** one hand on the stick, and the other pulls back the giant's finger and lets go: the boulder is flicked off the pad.
3. **Roll:** at least 30 s with three or four stops on the way *(M)*; a clear lane stays fast. Steer, pick up gold, choose a route.
4. **The gate.** A boulder that does not break it is used up, and the next one starts building. About three good hits break a gate.
5. **The gate falls, and the roll goes on** *(M)*. The boulder that broke it is still whole and fully in its player's control, on the track
   to the giant's ear. The player may go in at once, wait, or tease.
6. **The match is won when a boulder goes into the ear**, not when the gate breaks.

After a gate has fallen:
- It stays open. If that boulder is lost, the next one can roll straight through.
- The flat track behind the gate is warded (below): no blocks there. The "stuck" timer does not run there, so waiting is allowed.
- Waiting has its own price: the other side keeps rolling at you. If both gates are open, the first boulder in an ear wins.

### The boulder is made by the giant's hand

*(M, 2026-12-20: "I love this"; 2026-12-24: it must be the sleeping giant's own hand.)* The side's giant lifts its own hand off its body and **rolls the boulder between finger and thumb, like a ball of clay**. How far it is
can be read from across the table:

| Time | What you see |
|---|---|
| 0 to 8 s | The hand scoops up rubble and moss: a rough lump |
| 8 to 28 s | It rolls and presses; chips fall, and the lump gets rounder and bigger |
| 28 to 38 s | A fingertip draws the bands, and they light up patch by patch |
| 38 to 40 s | The hand lifts the boulder to the giant's mouth, a breath you can see blows the dust off *(the S; M, 2026-12-25)*, and the hand throws the boulder in an arc onto the pad. The hand that flicks cocks its finger behind it: ready, with the ring as now. The giant's hand goes back to sleep |

The boulder then waits, as long as the player likes.

**Built** 2026-12-24 on the S (`giant-hand.js`, `giant-hand-s.js`, `giant-hand-draw.js`), 2026-12-25 on the fork and the crossing; on all five maps since 2026-12-25, not tried on a headset yet. The times are shares of the build-up time, so they fit every setting. Everything follows from how far the
host says each boulder is, so every page shows the same pose. The boulder lands 0.3 s before it is ready, and lies exactly where the host's real one then appears. If the match ends meanwhile, the loser's
hand goes back first and only then does the giant fall to stones, made from the giant as it lies there: on the S its own arm and hand fall with it, on the other maps the hands are not part of the giant and stay standing. An earlier version, where the hand that flicks rolled a heap on the pad, is out:
Marek did not like it.

**On the fork** (built 2026-12-25) the giants' joined hands carry the big plaza. Before a hand lets go, a stone pillar rises out of the ground under its giant's half of the plaza, and it sinks again once the hand holds it again; each giant has its own, so the plaza stands when both boulders are made at once. *(M, headset run 5)* At the plaza's front edge, right where its fingers held it, four slimmer pillars rise one after another as the hand clears each place, and sink again just before it comes back (built 2026-12-27; one draw call and 128 triangles for both sides). The hand draws back past the plaza's outer edge (the owls' pedestals stand at the inner one, between the two plazas, clear of both hands), scoops rubble out of the moss at its wrist, works before the plaza, where no road is, and throws over the road onto its pad (`giant-hand-fork.js`).

**On the crossing** (built 2026-12-25) each giant's hand lies loose in the middle of the table, its forearm half under its giant's own road. Between the two roads there is one free shaft, at another place on each table: the arm slides into it under the grass, stands up in it, works over the walls and throws from there, and its fingers never come over a road (`giant-hand-crossing.js`). *(M, 2026-12-25)* It may pass through its own giant's broken arm and the low road it sleeps under.

**Allowed small touches** *(M, 2026-12-25: "make an exception")*: on the double spiral a finger brushes one of the hand's own rim stones by 0.9 mm on the smallest table; on the fork the index finger has a slight dip where it meets the plaza; on the crossing the arm brushes a column by up to 4.5 mm at the grass and the two hands touch by 2.2 mm (smallest table, greatest height), and a column by 1.4 mm (2.4 x 0.8 m, greatest height).

**On the switchbacks** (built 2026-12-25; M of the pictures: "This is perfect, implement") the visible hand holds the road, so the giant's **other hand comes up out of the rock** behind the start. Shares of the same
time: the columns behind the pad sink into the table (to 0.045) and the hand rises (0.04 to 0.09), it takes rubble from beside the pad (0.11 to 0.15) while the columns come back as high as the arm leaves room and slim pillars rise from the ground round its forearm, makes the boulder over the start, and 0.5 s before the
boulder is ready lets it fall the last 4.6 cm onto the pad. Then the hand sinks within 3 s, and the rock is shut again after 4. One set of places, measured from the pad, serves every table and height
(`giant-hand-switchbacks.js`). The arm goes down under the table, so it has no end that shows; on the smallest table (1.2 x 0.6 m) it leans at most 1.4 mm over the edge. It touches nothing over the table at any depth (least room 0.2 mm, beside a column on a low 1.4 x 1 m course).

**On the double spiral** (built 2026-12-25; M of the pictures: "This is perfect, implement") the visible hand holds the road too, so the giant's **other hand sleeps under the rock beside its screw**. It has the first
half of the build-up time (`SCREW.MADE`), the ride up has the rest. The rock splits at once, the hand scoops rubble, kneads and draws with the broken stones round its wrist, and 1.3 s before its half is over it lets the
boulder go: a hop onto the screw's lowest step, a roll down it, and it lies exactly where the ride begins. The hand sinks within 2 s and the rock is whole again. How far round the screw the hand lies follows the table's
shape (`screwHand` in `screw.js`), so that it misses roads, posts and the sleeping giant on every table; no column or pine stands there, and the wall has a gate on its side. One of the screw's two columns is gone, to make room.

### The flick

*(M: the player starts the roll, with the other hand, while the first keeps the stick. He approved this way of doing it.)* Beside the stick on your shelf stands a **small stone hand, a copy of
the giant's**. Its finger is the trigger:

1. While the boulder is being made, both hands that flick are at rest: the giant's own hand shows how far it is.
2. Ready: both hands cock their finger. **Pinch the small finger, pull it back, let go.** The big finger follows yours live, and flicks when you do.
3. **How far you pull is how hard it flicks:** from a soft nudge to a strong start. Because the boulder gathers speed so slowly, a full pull is a real
   head start, but it also arrives faster at the first bend or block.
4. Put the finger back gently without letting go, and nothing happens.

- Why a small copy on the shelf: the pad may be up to half a metre high and far from the stick, and the two hands have to work at once.
- With controllers: hold the trigger on the small finger, pull, let go. The thumbstick of the other one steers.
- With only one free hand: flick first, then take the stick. The boulder starts slowly enough.
- Anyone can pull anyone's finger, like the sticks (Rule 1). At the far end of the table that is a cheeky trick, and allowed.
- The stick alone no longer launches.

### A boulder that feels heavy

*(M)* **It builds up momentum much more slowly, and holds much more of it.** It takes long to get going and long to stop, so a crash means something. A clear track
may still be fast. **With three or four stops on the way, a roll takes at least 30 s.**

Being four times denser (as built) did not do this: on a slope a heavy and a light ball roll equally fast. What does it:

- The boulder is pulled down the slope about **16 times more weakly** than a normal ball, while it keeps its full mass. So every second of rolling is worth more,
  and every stop costs a long time to make up for.
- It has almost no rolling resistance: what it has, it keeps. On the level it rolls on and on, and a short rise does not stop it once it is moving.
- A crash is counted from its momentum. It ploughs loose blocks along in front of it, and a fixed block takes about 4 s to grind through from a standstill.
- The stick is just as slow: it has to be stronger than the steepest climb, but it builds up over seconds. You steer ahead of time, like a ship.
- The weaker pull also counts in the air, so it falls and jumps slowly, as truly huge things seem to. (To be tried: normal loose blocks fall at normal speed beside it.)
- Low rumble, dust, pebbles jumping. The table and the view do not shake.

Worked out on paper for a 1.4 x 0.7 m table, with the new heights below (four full stops, each with 4 s of grinding):

| Map | Clear track | With four stops | Top speed |
|---|---|---|---|
| S | 6 s | 30 s | 41 cm/s |
| Crossing | 6 s | 30 s | 41 cm/s |
| Switchbacks | 8 s | 33 s | 51 cm/s |
| Spiral | 10 s | 39 s | 66 cm/s |
| Fork, short route | 6 s | 28 s | 36 cm/s |

- Gate damage is set again for these speeds: still about three good hits.
- The "stuck" rule (a boulder that does not move is taken away) waits **3 minutes** *(M, 2026-12-25; was 15 s: it took one out of the S's valley)*, and never counts while the player rocks it.

### The boulder's health is its light

*(M.)* **Two solid lines of light** run round the boulder, and as it wears they **crack apart and go dark** *(M, 2026-12-25; until then they were cut into ten sections)*. Each line cracks at five uneven places,
one after another, and from each crack the dark runs both ways, so the pieces shrink and go out. What goes dark flickers, comes back for a moment, flickers again and dies. Every boulder cracks differently.
The share that still shines is the share of health left, so you can tell roughly, not count it. The ring on the side displays is the boulder's own upper line.
A knock above 0.3 of a clear roll's speed takes health, a full one 42 of 100 *(M, 2026-12-25: three times as fast as before, to be tuned on the headset)*, a small boulder (the chisel) a third of that. (The pattern comes from the boulder's number, so everybody sees the same.) At 70%, 40% and 15% the cracks get longer and wider and small chips break off. A worn boulder hits
the gate softer, as now.

### Hands

- **Your own boulder:** a hand nudges it a little, as now.
- **Theirs:** nothing happens if it just rolls past or brushes fingers or the back of the hand *(M)*. Only the **palm** counts, held on it for
  about 0.2 s: that is on purpose. For a controller, its front counts as the palm.
  A block in the hand counts too: held against their rolling boulder for the same 0.2 s, the hand is overgrown and drops it *(M, 2027-01-01)*. What lasts shorter, as lifting a block away from under it, does nothing.
- **Then the hand is overgrown** *(M)*: moss runs over it from the palm and bends with the fingers like a glove *(M, 2026-12-25; before, the fingers stayed
  stuck in the shape they had)*. Where it has grown it hides the real hand. The hand can take or push nothing. After **10 s** *(M; was 3 s)* the moss cracks and falls off. Everybody sees the same. (It replaces the frost.)

### Gold falls from the sky

*(M: no more gold for gate hits or for wearing blocks away.)* Gold lands on the tracks like small **meteorites**, and a boulder picks it up by rolling over it.

- **Two or three a minute** for the whole table, at uneven moments. Each lane gets the same number, taken in turns at random.
- **Noticeable, not a nuisance:** a faint glint on the spot 2 s before, a trail of golden smoke that hangs there for a second or two *(M, 2026-12-25: was a thin streak)*, one soft chime, a puff of dust.
- It lies there until a boulder takes it: at most four on a lane *(M, 2026-12-25: was two)*. It never lands on a block, on ruins, or where a boulder is about to pass.
- It lands left or right of the middle, so fetching it means steering.
- Only boulders take gold; hands cannot. **Either side's boulder** can take any of it, where the lanes meet or after a fall into the other lane.
- **The sum differs every time, and whoever is behind is luckier.** The size of the nugget shows how much it is:

| Sum | Chance when level | Chance when far behind | Chance when far ahead |
|---|---|---|---|
| 10 (small) | 50% | 20% | 70% |
| 20 (medium) | 35% | 35% | 25% |
| 40 (large) | 15% | 45% | 5% |

"Far behind" is a gate with at least 50 health less than the other; in between, the chances slide. A lane's luck is that of the side that rolls on it.

- You see where their gold lies, so you can put a block in front of it.
- **The slow trickle stays** *(M)*: 0.4 a second, 24 a minute, so a side that cannot reach its gold can still buy a block a minute.

### Blocks

- **Every block is a real thing from the moment you grab it** *(M)*, the fixed kind too: it has weight, bumps into things, and can be thrown. The gold is spent at the grab.
- **Throwing one onto the track works**, if you dare *(M)*. A fixed block takes root where it lands on a lane, straightens up and stands.
- **A fixed block that misses the track crumbles, and its gold comes back** *(M, 2026-12-25; until then the gold was gone)*. So does one that lands where none may stand. One that comes to rest on the road's wall or leaning on it has landed on the road, and stands there.
- Proposal: putting a block back into its tray pays it back, so a wrong grab costs nothing.
- **A loose block that misses just lies there** *(M)*, and anyone can pick it up and put it anywhere, at any time, also during a roll. (One that falls off the table is gone, as now.)
- **Both kinds may go on either lane** *(M; built)*, also the one your own boulder rolls on. You only hurt yourself, and that is fine.
- **Ruins** *(M; built)*: a fixed block that is worn away leaves ruins, and no fixed block can ever stand on that spot again in this match. A loose one can lie there.

### Wards: places where nothing can be put

**Built (M, 2026-12-23), and it wins over the list below:** the wards have the shapes and places of the red boxes from before (before each gate, and from behind it to the ear); none is added and none removed.
New are the look, two small standing stones with a pale shimmer between them in place of the red light, and that the box goes on over the gate in one piece. A box on the start pads was tried and taken out again.

*(M: "like a laser box".)* In this world they are **wards**: two to four small standing stones with a thin, pale shimmer between them. A block that touches
the shimmer **bursts at the edge**, whether carried or thrown, and its gold is gone. Boulders and empty hands pass through. The light is white, because orange
and blue belong to the sides. Where they stand:

- **On the uphill side of every valley** *(M)*: whoever is climbing out has only the stick, and one block there would end the roll for good. The downhill side and the bottom stay open.
- **In front of each gate, at a fair distance** *(M)*: the last 20 cm of the lane (proposal), so a boulder that got through everything gets a clean run at the gate. On a lane shorter
  than 1 m it is the last fifth. (Today it is the last tenth, without anything to show it.)
- Behind the gates, on the track to the ear.
- At the pads, the kicks and their landings, and round dew pools (proposals).

Not too many: at least half of every lane must stay open for building.

### The shooter, on pedestals

*(M.)* The shooter (a carved stone owl that spits pebbles) stands only on **pedestals: two or three fixed places beside each lane**, the same for both sides.

**As built** *(M, 2026-12-24: two owls out of three looks, and these places)*: three pedestals a side on every map, beside the roads as they are; on the crossing two *(M, 2026-12-25: "just remove them")*, because the giant's arm went through the third. **No side route and no sling**: Marek had approved all the roads by then, so the owl changes none.
Thrown blocks do the sling's work.

| Owl, 60 gold | Shoots | The way past | Against it |
|---|---|---|---|
| **Sleeper** | Wakes for a boulder, breathes in 0.8 s, blows five pebbles across the road, 6 health each, rests 4 s | Race past or brake: only one or two hit | Three hits with a thrown block break it |
| **Screecher** | One big stone every 3 s: 25 health *(M, headset run 5: 15 was too little; to be tuned)* and a shove against the wall | Brake: it aims when it breathes in, and the stone is slow | Never breaks; a thrown block silences it for 5 s |

The pebbles are real bodies the host moves, at most 24 at once, gone after about 2 s. The setting "Shooters" switches them off (built 2026-12-25).

The first plan, for the record:

- You buy it (proposal: 60 gold) and set it on a free pedestal beside the lane coming at you.
- It shoots a passing boulder about every 1.5 s. One whole pass costs the boulder about a quarter of its health.
- **Each pedestal has a side route**: a short spur leading off the track to a sling. A player can steer the boulder into it, and the sling hurls it at the
  owl. The boulder is always lost.
- **The owl loses as much health as the boulder had.** A whole boulder destroys it; a damaged one leaves it cracked and shooting more slowly.
- Proposal: while a pedestal is empty a stone flap closes its spur, so nobody rolls in by accident.

### More things to buy

| Piece | Price | What it does |
|---|---|---|
| **Swinging trunk** *(M)* | 80 *(M; 40 until 2027-01-01)* | A tree trunk on two ropes between posts on both sides of the lane, swinging across it like a pendulum. Pass at the right moment, or it knocks you into the wall. Put it across any free stretch of lane; it stays put, wears with each crash, and leaves ruins. Five thrown loose blocks bring it down as well *(M, 2027-01-01)*, as the ramp: a fifth of it each, faster than 0.8 m/s, whoever throws; that leaves no ruins |
| **Moss bed** *(M)* | 15 *(M)* | A soft mat as wide as the lane, about 8 cm long, that brakes a boulder. Against something this slow to speed up, that hurts. Each pass tears some of it away; after three it is gone |
| **Ramp** *(M)* | 30 | A slab across the road with a giant's fist under it *(M, 2026-12-24: picked from three looks)*. Until 2027-01-01 it led every boulder through the air to a free place 21 to 30 cm further on; that felt scripted. *(M, 2027-01-01)* Now it is a real kicker: on top of the speed it came with (less than half of it along the road, all of it across) a boulder gets a fixed kick ahead and up, and across the road the more, the further it rode beside the middle; then only the physics moves it, pulled down as a hard-flicked one. Ridden straight at a fair speed it hops 5 to 20 cm ahead on the same road; ridden badly it is over the wall, and falls for real. Coming down costs a fifth of its health (to be tuned on a headset); it is kicked spinning backwards, so that it goes on no faster than it came. A ramp may only lie where a straight hop lands on the road at 0.3, 0.5 and 0.7 of full speed. Five thrown loose blocks break it, and each one shows *(M, headset run 5; built 2026-12-27)*. A plain wedge did nothing: the heavy boulder only hopped over it, unharmed |
| **Shooter** *(M)* | 60 | The two owls above, only on pedestals |

### Game settings

*(M: a new section in the menu. "Next boulder" was his idea; the other 13 are Claude's, and he approved the list on 2026-12-20.)* A **Game settings** button on the general
board, beside the map and the table, opens them as a page of their own. They are one for the whole table: anyone can change them, everybody sees the same (Rule 1), and they
stay for the next match. The defaults are in bold.

| Group | Setting | Choices | What it changes | Built in step |
|---|---|---|---|---|
| Pace | Next boulder *(M)* | **After the roll** / Right after the flick | When the giant's hand starts on your next boulder | 1 |
| | Build-up time | 20 s / 30 s / **40 s** / 60 s | How long the hand needs for a boulder | 1 |
| | Boulder weight | Light / **Heavy** / Colossal | How slowly it gathers speed: pulled 4, 16 or 32 times more weakly than a normal ball. The stick's strength goes with it | 1 |
| | Gate strength | Short match (2 good hits) / **Normal (3)** / Long (5) | How much a gate takes | 1 |
| Gold | Starting gold | 30 / **60** / 120 | What each side begins with | 2 |
| | Slow trickle | Off / **Normal** / Double | 0, 0.4 or 0.8 gold a second | 2 |
| | Meteorites | Off / Few / **Normal** / Gold rain | 0, 1, 2 to 3 or 6 a minute | 2 |
| | Help for whoever is behind | Off / **On** | Off: the chances of a large nugget are always those of a level match | 2 |
| Rules | Mossy hand | Off / 5 s / **10 s** | How long the hand stays overgrown. Off: the palm may touch their boulder, and still only nudges it | 2 |
| | Shooters | Off / **On** | Off: the owls are left out of the row on the stand *(M, headset run 5)* and no pedestal takes one. Built 2026-12-25, the row 2026-12-27 | 4 |
| | Map features | Off / **On** | Off: plain lanes. Valleys and drops become an even slope, kicks become bridges, the millstone stands still | 3 |
| | Head start | **None** / Orange / Blue | That side's gate is half as strong again | 1 |
| Table | Course height | Low (half) / **Normal** / High (1.5 times; headset run 4) | Low: for sitting or small players, rolls take about 1.4 times as long. High: a sight; the crossing has no kicker there and a harder jump | 1 |
| | Sounds | Quiet / **Normal** / Loud | The game's loudness on every headset | 1 |

**Back to normal**, at the bottom, resets all of them. Once something is changed, the general board shows how many settings are not at their default, also during a match.

When a change counts:
- **Only before a match:** course height, map features, starting gold, head start. During a match they are shown greyed out.
- **During a match too,** from each side's next boulder: next boulder, build-up time, boulder weight.
- **At once:** the rest. A gate keeps the share of its strength it had. Switching shooters off leaves the owls already standing.

"Next boulder: right after the flick":
- The build-up runs while you are still rolling, so after a 30 s roll you wait about 10 s instead of 40.
- A side still rolls only one boulder at a time. If the next one is ready early, it waits in the hand and its finger does not move until the last one is gone.

Things to watch:
- "Far behind" for the gold is measured as a share of the gate's full strength, so it stays fair with every gate strength and with a head start.
- With a low course the lanes of the crossing are only about 5 cm apart where they cross. The boulder fits, a hand hardly does; nothing can be placed there anyway.
- Every mix cannot be tested. The defaults are what the game is balanced for, and the others are for fun.

Left out on purpose: block prices (easy to break the balance), the stick's strength on its own (it has to match the weight), and a switch for each map feature (too many buttons).

### Fifteen map features

*(M, 2026-12-20: approved, with two changes: the moss bed and the swinging trunk are things you buy, not parts of a map.)* Both lanes of a map always get the same ones, in the
same places.

| | Feature | What it does to play |
|---|---|---|
| 1 | **Valley** *(M)* | The lane dips and climbs. Come in too slowly and you sit at the bottom, rocking out with the stick |
| 2 | **Kick** *(M)* | A small ramp over a gap. Too slow, and you drop into the lane below |
| 3 | **Big drop** | A third of the height in one fall. Jumped off badly, a boulder falls off the road *(M, 2027-01-01)*. Landing crooked wakes the giant (feature 4), and costs no health *(M, 2026-12-25)* |
| 4 | **Breathing belly** | The lane runs over the giant's belly. Asleep it is nearly flat; a crooked landing after the big drop wakes the giant, and the belly shoots up into a hill in front of the boulder *(M, 2026-12-25; it was to rise and sink by itself, which felt random)* |
| 5 | **Snore** | Every few seconds the giant breathes out across the lane and pushes boulders and loose blocks sideways. You hear it coming |
| 6 | **Banked bend** | Fast boulders ride high on the outside; slow ones stay inside, where the defender builds |
| 7 | **Moss bed** (bought) | Soft ground that brakes; see above |
| 8 | **Dew pool** | A glowing puddle off the best line. Rolling through gives about a fifth of its light back, once per boulder |
| 9 | **Bare ridge** | A stretch without walls: the shortest way, and you can fall off |
| 10 | **Millstone** | A round slab turning slowly where lanes meet. It carries boulders round, so nobody stops there, and you choose when to leave. **You can build on it** *(M)*: the blocks ride round with it, so a wall is sometimes in the way and sometimes not |
| 11 | **Swinging trunk** (bought) | A matter of timing; see above |
| 12 | **Crumbling bridge** | A short cut that cracks with each pass and is gone after the third, until somebody sets its stones back by hand |
| 13 | **Seesaw slab** | Tips under the boulder. Blocks on it change which way it leans |
| 14 | **Hollow log** | A tunnel nobody can build in. The defender sees only a glow moving through, and must guess which of two ends it takes |
| 15 | **Pressure stone** (became the bought traps, see below) | Roll over it and a flap opens or closes on the *other* lane: spend a moment helping your own defence |

**Built so far** (2026-12-23, tested in Node and looked at in a browser, not yet on a headset): the kick (2, before), the **snore**, the **dew pool**, the **millstone**, the **crumbling bridge**, the first **trap** and the setting.
They lie on the roads Marek approved and change none of them. The numbers are starting values.
- **Snore**, on the crossing: each giant breathes across the last 16 cm of open lane before its own gate's ward, so it helps to guard that gate. The two take turns, one breath every
  5 s: 1.6 s in (a rattle, and mist drawn off the lane into the mouth, which shows where it will blow), 1.8 s out. It pushes sideways with 0.55 of the boulder's own pull; the stick has 0.75, so it can be held.
  Loose blocks slide to the far wall.
- **Dew pool**, on the double spiral: one on each lane, 40% of the way down, against the inner wall; a boulder in the middle just misses it. 20 health (a fifth of its light), once per boulder; a whole one leaves it.
  No fixed block within 2 cm of it, and no gold falls there.
- **Millstone**, on the fork: the round of runes in the big plaza, as large as it was; the plaza and the roads are unchanged. Its rim goes 6 cm a second (one turn in about 9 s on a 1.4 m table), always the
  same way round. It drags along only a boulder slower than twice that: both roads cross on the same side of its middle, so a stone that also dragged at rolling ones braked Orange and not Blue. Blocks (standing,
  loose, and what is left of broken ones) ride round and turn with it; a standing one is drawn in so that it is wholly on the stone or wholly beside it. No gold comes down there. The plaza's corners beside it, which no road crosses, rise gently to the wall (12 cm a metre, so 2 to 8 mm high, by the size of the table; `addBanks` in `course.js`): a boulder nobody steers rolls back out of them, a loose block stays where it is put (2026-12-25).
- **Crumbling bridge**, on the fork: 15 cm of each short road (as much of it as there is room for on the smallest table, about 10; M, 2026-12-23: it was 10 and should be bigger), between the plaza and the barrier before the gate, where the road already ran over an open arch. Every boulder that has rolled over it cracks it, whoever's
  it is; the third brings it down. A boulder that rocks to and fro on it counts once, one that breaks on it not at all. Blocks may stand on it and go down with it. Then the short road is shut: whatever
  the flick, a boulder falls through and is lost, and the player has to turn onto the long road (simulated: possible after a pull of up to 16 cm; a very hard flick shoots past the turn). No gold falls there.
- **Mending it by hand** *(M, 2026-12-23: the first of five ideas)*: it falls as four jagged pieces of road (M: "keystone", of three breaks drawn for him, four pieces at most), real bodies that every player can take, hide, throw or set back. Each has its own place, shown by an outline while
  it is held. Let go within 5 cm of it, or held still within 1.5 cm, it clicks in, however it was turned; not onto a boulder. They go in in any order, only the keystone, lighter than the rest, cannot be the first *(M, headset run 5)*. One missing stone is still a hole, and nothing helps a boulder over it: one that is fast enough jumps it (M). With all four the bridge stands again as if one boulder had
  rolled over it, so it carries two more. A stone that touches a barrier before a gate is back under its bridge, so that it cannot be destroyed; one thrown off the table stays where it lies.
- **Traps**, bought, on every map *(M, 2026-12-23)*: each goes on the other side's road and has a button that must be avoided. Built: the button, all three traps (the mouth that swallows, the falling road, the chisel) and the tunnels where one is chosen. The whole design, with the numbers and what is still to come: `2026-12-23-tumblekeep-traps-design.md`. They replaced a bought pressure stone that raised a wall in the other road (M: nobody likes to get stuck).
- **Big drop and breathing belly**, on the switchbacks *(M, 2026-12-25: the cliff and "the road lies on the belly", of the pictures drawn for him; no navel; the trigger is the first of five ideas)*. Right after the first bend the road breaks off over a wall of basalt and falls
  a third of the course's height; eight kerb stones a side, the tallest first, line the landing. *(M, 2027-01-01: you should be able to jump off it badly)* A light pull downwards lands on the road whatever goes over the edge no faster than 1.4 times a whole road's speed and no more than about 11 degrees crooked; also one that nobody steers, on every table and course height. Any other one gets no help: it falls at the pull a hard-flicked boulder has, past or over the stones, off the table or onto the other road, which leads to its own gate; a slow crooked one can still land between the stones. Under a low edge the stones are low as well (the first a fifth of the fall higher than the walls, at most 3.6 cm), so that they do not catch everything. Land straight and the giant sleeps on. Touch the stones and it wakes with a gasp: in 0.6 s
  its belly lifts the road ahead into a hill as high as 40% of the belly's length *(M, headset run 5: twice as high as before)*: about 10 cm on a 1.4 m table, half on a low course. It stays up 15 s (Game settings, "Belly stays up": 5 to 30 s; another crooked landing starts the time anew; a boulder that rolls back from the hill between the stones does not) and sinks in 3 s with a sigh.
  The hill is the whole price: no knock between the edge and the last tall stone costs health. On the risen belly, and in the air until a boulder that jumped off it touches something, only the physics moves it *(M, headset run 7: no faked physics)*: it has its usual light pull on the road and 0.3 of real gravity in the air, as a hard-flicked one *(M, headset run 8: it must get heavy)*, nothing adds to or takes from its speed, no wall gives it speed back, and nothing holds it to the road. A fast one jumps off the top, a slow one goes up as far as its speed carries it, rolls back and rocks at the foot until the belly sinks. The stick works as it does everywhere. One that flies off is lost only where it comes down; it may land on the road again. Each side's lane lies on its own giant's belly, and whoever lands there crooked wakes it. The host moves road and belly as bodies, so
  blocks and boulders on it ride up. One of each side's pedestals stands on the other side's belly: it rides up and down with the road, with its owl *(M, headset run 5)*. No trap, gold or fixed block goes at the drop or on the belly; on the smallest table the middle trap spits a boulder out above the cliff, up to 50 cm back. Between trap places the falling road can be as short as 7 cm there.
  On a low course the road is gentler down to the belly and 2.5 times as steep behind it, so that it stays above the giant's back. All in `belly.js`.
- **Valley and banked bends**, on the S *(M, 2026-12-25: the deep valley and two banked bends, of the pictures drawn for him)*. Seen from above the road keeps its line. It comes down steeper than before to the middle of the table, lies lowest there, and climbs
  4 cm (on a 1.4 m table) over the middle bends before it goes down to the gate. The two outer bends, the first and the last, lean inwards by up to 42 cm a metre, round the road's middle line: a fast boulder goes round high on the outside, a slow one low on the inside.
  A boulder nobody steers gets to the gate on every table, about a tenth slower than on the plain road. One that stops at the bottom stays there until its player pushes it out with the stick. Nothing a player buys goes on the climb (the outline is red there: "Not on the way
  up out of a valley"), and the screecher throws no stone there (knocked back each time, a slow boulder would never get out); gold does fall there, and a loose block can still be thrown onto it. What lies right across the road (trunk, moss bed, ramp) does not go where a bend leans. The traps' places are at 0.30, 0.46 and 0.81 of the lane, off the climb.
  In `maps.js` (`valley`, `banks`) and `course.js` (`valleyRoad`).
- **Hollow log**, on the double spiral *(M, 2026-12-25: "build all three, the map picks randomly for each side at map selection", of the pictures drawn for him)*. A huge fallen tree lies over each side's second long road, between its first trap and its second. Inside the trunk the way
  parts round a wedge, and the player steers left or right. The other side sees the boulder's glow behind the trunk's knot holes; from the wedge on it sees nothing, not even the steering arrow, and must guess which end it comes out of. There are three trees: **short** (one way stays on the road, the other
  makes a small bow through the rock, the ends 6 cm apart), **long** (the way through the rock comes out past the dew pool, so whoever takes it misses the pool) and **left or right** (one limb out over the edge, one through the rock).
  Whenever the map is picked the host draws one for each side by itself, in the shared state (`trees`), so all see the same two; they stay until the map is picked again. A boulder nobody steers gets through on every one; one that meets the wedge dead in the middle can balance there for up to 5 s, and one
  blasted into it at full speed can break. No trap, gold, owl or block goes in a tree or right at its ends, but for a fixed block: that may stand right in front of an end *(M, 2026-12-25)*, and one let go a little too near is moved out of the wood. A boulder plugged in that way rams it from inside until it breaks. It does not go on the piece of road between the two limbs of the third tree, where no boulder comes; and an owl does not see into one. The falling road in the first place ends before the tree, so its hole is only about 3 cm longer than its place.
  In `log.js`.
- **Off** also makes the S and the switchbacks one even slope again, as they were, and the crossing's gaps plain bridges, with room for a boulder below.



### A character for each map

| Map | Features | What it is about |
|---|---|---|
| **The S** | Valley, banked bends | The map to learn on: speed and a clean line |
| **The crossing** | Kicks, snore | Nerve: be fast enough, or fall |
| **Switchbacks** | Big drop, breathing belly | A clean landing, or a hill |
| **The double spiral** | Half a metre high; dew pool, hollow log | A long siege: keeping the boulder alive |
| **The fork** | Millstone plaza, crumbling bridge, traps | Choosing a route, and a fight in the middle |

**The crossing's kicks** *(M)*. The lanes cross twice, and at each one is about 10 cm above the other (with the new height, on a 1.4 x 0.7 m table); which one is on top swaps. The upper lane has a
small kick over a short gap:

1. Fast enough: you fly over and go on.
2. Too slow: you drop into the **other side's lane**, which runs down to your own gate.
3. The way back: hold the stick and **roll uphill along their lane to the other crossing**. There it is their lane that is on top, so you drop through the gap
   back into yours.
4. If you roll down to your own gate instead, the boulder breaks there and does 0.3 of its damage to your own gate *(M, 2026-12-22)*; no gold for it, and it never takes the last of the gate (a proposal).

**Built and approved on the headset** *(M, 2026-12-22: "The path is good", "The jump feels good now")*: an 8 cm gap behind a small kick; a boulder slower than 0.66 u (a pull of about 11 cm) drops,
a faster one lands just behind the gap whatever its speed. The crossing's shape is ready to be modelled.

*(M confirmed this reading.)* The gaps are warded, and the landing must be safe at every speed.

**The fork's plaza is too big, and boulders stop on it** *(M)*. It is 36 x 19 cm on a 1.4 x 0.7 m table, and flat. Proposal: about half as long
(18 to 20 cm), a steeper run up to it, and the millstone in the middle so that nothing can come to rest. It stays the shared space where both sides can build, also on the millstone *(M)*, and collide.

### How high

*(M: "maybe even almost 50 cm, is it too much?")* For the long map it is right, for the short ones too much. What matters is how steep it gets. *(M agreed, 2026-12-20.)*

| Map (1.4 x 0.7 m table) | Lane | Slope at 50 cm | Rise |
|---|---|---|---|
| S | 1.26 m | 40%, a slide | 19 cm |
| Crossing | 1.30 m | 38% | 20 cm |
| Switchbacks | 2.29 m (since 2026-12-22) | 22% | 34 cm |
| **Spiral** | 3.44 m | **15%** | **50 cm**, since 2026-12-22 **60 cm** (17%) *(M: "so that it really feels like a huge mountain")* |
| Fork, short route | 0.98 m | 51% | 15 cm |

**Rule: 15% of the lane's length, at most 50 cm.** (Today it is 15 cm on every map, 4% to 22% steep.) All maps then feel equally steep, and loose blocks stay where they are put.
The fork's side route is longer, so it is flatter.

**The spiral is turned inside out for this** *(M agreed)*. Today the lanes start high on the outside and end in the middle: with 50 cm that is a deep pit, and nobody sees their own gate.
Started **in the middle and ending at the table's ends**, it becomes a mountain with two roads winding down. Both lanes stay equal. It also solves the giants there: behind each gate
there is then a strip about 30 x 15 cm for the giant's head and ear, instead of 6 x 9 cm.

- On a 74 cm table the top is at 1.24 m: chest height when standing, eye height when sitting. The virtual table can be lowered to 50 cm.
- The far side of the mountain is hidden from each player. That is part of the siege, but the gate and the pad must be visible from both ends.
- Where one lane passes over another, at least 8 cm must be free for hands and blocks.

### Where this could go wrong

- **Waiting.** 40 s of building up and a 30 s roll make a round over a minute, and three good hits a match of some 5 to 8 minutes. There must be enough to do while
  waiting. If it drags, there is a setting for it: "Next boulder" under Game settings.
- **Slow must not feel sluggish.** The stick answers late by design, so it has to show at once that it heard you: the arrow, the sound, the stone leaning.
- **Features and length fight for the same table.** Two or three features a map is the most that fits; the smallest tables may get fewer.
- **Physics has to follow:** valleys, kicks and moving parts mean the course is no longer only still boxes. Moving parts run on the host, from shared time (Rule 1).
- **The Blender kit** builds lanes as plain strips. Features need their own pieces, so settle the maps before modelling the other four.

### The order to build it in

**Step 1 is built (2026-12-20)**, tested in Node and played with one pretend hand in a browser, not yet on a headset. What came out differently from the paper:
- **Times**, with a simulated player who steers well: the S 7 s clear and 29 s with four fixed blocks, the crossing 6 and 31, switchbacks 6 and 39, the spiral 15 and 56.
  On the fork such a player finds a way round: 13 s. To get there a fixed block holds for 6 to 7 s instead of 4.
- **Weight** changes the boulder's mass and not its push: light, heavy and colossal all lean on things equally hard, but speed up 4, 16 and 32 times more slowly than a normal ball.
- **Crashes are counted against the course's own top speed**, and a gate hit against a clean run on that map, so three good hits are three good hits on every map, height and weight.
- **While it goes up off the surface** (after hitting a wall) the boulder is pulled normally: pulled weakly it nearly climbed over the walls. To look at again with the kicks.
- **The spiral is turned inside out already**: with 50 cm it would have been a pit. It still needs its features and its look.
- **The fork** got a new last stretch: both routes join before the gate, because the side route came back where the track to the ear has to be. A boulder that is not steered
  could come to rest on its plaza. (The millstone is there since 2026-12-23: nothing rests on it; and since 2026-12-25 the plaza's corners beside it slope, so nothing rests there either.)
- The four maps without giants have a plain ring for an ear. The gate's doors swing open; the giant's end (STYLE.md) is built since 2026-12-23 (`ending.js`, `wake.js`).
- A loose block let go on the way to an ear is gone at once (the first ward, still without its shimmer).

Each step ends with a headset run. **The settings come with the things they control**, not all at once, so every one works from the day it appears.

1. **How a roll feels.** The slow, heavy boulder with the flick; 40 s; the new heights; no forced ending; the smaller plaza. The **Game settings page with its first seven**:
   next boulder, build-up time, boulder weight, gate strength, head start, course height, sounds. They are here first because they let Marek try other values in the headset
   without a change to the code.
2. **Gold and hands.** Gold from the sky; blocks real from the grab; palm only, with moss; the boulder's failing light and cracks. Settings: starting gold, slow trickle,
   meteorites, help for whoever is behind, mossy hand.
   **Built 2026-12-23**, tested in Node and looked at in a browser, not yet on a headset. Claude's calls, for Marek to check:
   - A fixed block let go slowly within 8 cm over a free spot is put down where its outline is; higher or faster, it falls and takes root where it lands.
   - "Paid back in its tray" counts for both kinds, but only until the block has been let go for the first time, so nobody sells used ones. One whose hand is only lost from the
     headset's sight is put down where its outline is, or paid back.
   - No fixed block may stand on gold. A lane that already has two nuggets loses its turn. Gold keeps clear of the open spots and the crossing's gap.
   - A hand that is overgrown drops what it holds. A fixed block that then comes down badly gives its gold back, as any other (since 2026-12-25); a loose one is not paid back.
3. **The maps.** Valley and kicks, the spiral turned inside out, then the rest of the features map by map, and wards. Setting: map features.
   Only after this does Blender do the look of the other four maps.
   **The barrier box before a gate goes on over the gate** *(M, 2026-12-22; built 2026-12-23)*: before, it stopped at the gate and started again right behind it. Now it is one box from the lane to the
   ear, the gate inside it, with no split.
   **Clean walls in the spiral's corners** *(M)*: the walls' boxes run into each other there; the real walls run round them cleanly, in the look and in the physics. The corners themselves stay
   square *(M, 2026-12-22: "I like them like this more. It makes more sense for this map")*. (Built 2026-12-23: `squareWalls` in `course.js`.) The switchbacks have no tight corners any more.
4. **More to build with.** Moss bed and swinging trunk (built 2026-12-24, not tried on a headset yet; *(M, 2026-12-24)* they come round with the traps on the stand between the tunnels, not from trays); the ramp (built 2026-12-24, not tried on a headset yet); the two owls on their pedestals (built 2026-12-24, not tried on a headset yet); the hand that makes the boulder (built 2026-12-25 on all five maps, not tried on a headset yet). Setting: shooters (built 2026-12-25, not tried on a headset yet).
   **The hand and its post are remade in Blender earlier, together with the maps** (`plans/2026-12-22-tumblekeep-four-maps.md`; the post is part of each map) *(M, 2026-12-22: he likes where the hands stand, not the hand and its post)*: one model for the big hand and the small one, with textures like
   the giants', a post or hinge that fits the place, and at no moment of its movement going through the track, its walls or the columns. It replaces `hand.js`'s simple shapes. (Built 2026-12-23.)

Then Milestone 3. What is left, in order: `plans/2026-12-25-tumblekeep-what-is-left.md`.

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
   **Still open in this milestone:** the gameplay as revised on 2026-12-20, in the four steps of "The order to build it in". It replaces the other three pieces named here.
3. **For an evening with friends.** The webcam page, the maps modelled in Blender (see "Later: the maps modelled in Blender"), the look
   ("Sleeping giants", `apps/tumblekeep/STYLE.md`), and a short how-to on the shared board.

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
  board's map picker and Start move onto the general display. (Since 2026-12-23 they stand on something: `stand.js`, STYLE.md.)

### The maps (decided 2026-12-16)

![The five maps](2026-12-16-tumblekeep-maps.png)

**The rule for every map: both lanes have the same length and the same difficulty.** Blue's lane is orange's lane turned half a turn
about the table's middle, or mirrored, so the two are the same shape. The picture is drawn in `2026-12-16-tumblekeep-maps.svg`.

1. **The S:** two equal S-curves side by side, corner to corner.
2. **The crossing:** the lanes cross twice with jumps. Where one is high the other is low, and further on the heights have swapped.
3. **Switchbacks:** two hooks, each lying inside the other. Each lane starts on its player's right, crosses to their left, runs away from them along the edge, turns in one big arch and comes back to a gate in
   the middle *(M, 2026-12-22, approved on the headset: "The layout looks good")*. Smallest table 1.2 x 0.6 m. A pull of 50 cm or more flies off at the first corner.
   **All five shapes are settled now and ready to be modelled** (the S is).
4. **The double spiral:** both lanes wind inward side by side and end at gates near the middle. (From 2026-12-20, planned: the other way round, starting high in the
   middle and winding down to gates at the table's ends. The picture still shows the old direction.) (It replaces the ring, whose outer lap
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

Lifting a loose block on a flat palm came with the third headset run (below).

### The third headset run (2026-12-22): Marek's notes

He played alone on the S, on a virtual table. *(All of it is his; what was done about it stands behind it.)*

- **Moving the table is horrible:** it lags, and a pinch at its edge takes it by accident. Only a **fist inside the table** should move it; with a second fist it should also turn, between the
  two hands. No turn buttons on the board. (Built: `tabledrag.js`. Since 2027-01-01 there are turn stones too, on the Tables page, which he asked for.)
- **He could not tell which colour he was** (issue 8). He played the orange end for a whole match while the game had him as blue.
- **Blocks go through the scenery.** (Built: giants, columns, trees and stones are solid.)
- **A hole in the columns at the start of each track.** (Fixed.)
- **The place where no block may be** needs a clear, see-through boundary, and a block that crosses it explodes; it just disappeared. Then: a box with a ceiling, the walls much
  fainter, the bright edges good. (Built, red; he likes it.)
- **The flick** should be springy and much more animated, and pulling further must always do something. Pulled 70 cm back it should be about ten times as strong: **still down the
  ramp**, but so fast that when it hits something it can bounce up and may fly off. (Built: up to 12 cm as before, then it grows to ten times at 70 cm. A first version that shot the
  ball into the air was wrong.)
- **The hands that flick come from the side**, not from below, and hinge on something right beside the track, without an arm. (Built: on a stone post. He likes where they stand; the hand and the post themselves have to be remade: see step 4.)
- **Blocks break from impact**, not from how long the boulder touches them: a stuck boulder has to be pulled back with the stick and hit again. **Above some speed a block breaks at
  the first hit.** (Built, and changed after headset run 5 *(M, 2026-12-25)*, counted in `u`, the speed of a clear roll down the whole course: from 3 u on, a flick of about 52 cm, the boulder breaks it and ploughs on with half its
  speed; from 2.2 u, about 42 cm, it breaks it and bounces back with a third; slower it takes at most 45 of the block's 100 health a hit. `referee.js` WEAR.)
- **The stick was not responsive at all**, and the boulder just felt slow. (Built: full push within 0.4 s, 0.75 of the boulder's own pull.)
- **Boulder weights:** what is pulled 8 times more weakly feels light to him; heavy should be heavier, colossal a bit more than the first heavy (16). A colossal one should move blocks
  a lot, a heavy one not that much. (Built: 7, 14 and 22 times weaker, and the mass grows faster than that.)
- **No friction at all on the walls**: a clear track should give a super fast boulder. (Built; the walls also turn it without taking speed.)
- **His hand froze** when he moved a block the boulder was stuck on. (Built: only a palm held on their boulder for 0.2 s.)
- **Loose blocks** felt too heavy, wedged on a corner, could hardly be picked up, and later stood at weird angles. He wants to lift them on an open palm from below, through the track.
  (Built; he says they feel correct now, and the palm works. About 1 in 20 can still stop a boulder that nobody steers.)
- **The gate's health** belongs in the gate: the coloured dots it has already count down. No bar and no lamps over it. (Built.)
- **Fixed blocks may stand closer together**: half a block's thickness apart. (Built: 8 mm.)
- He asked whether the hand that makes the boulder still comes. Yes: step 4 (built 2026-12-25, the giant's own hand).
- **The picture is smooth on his Quest Pro** ("I'd say perfect, not laggy at all") with the S in its full look: about 41,000 triangles, two 2048 colour and two 1024 normal textures.
  So the other maps may have the same detail, and STYLE.md's limits hold.
- **A ready boulder also rolls off when the stick is pushed far enough**; the flick stays. (Built: past 60%; not by a stick still held from the last roll, nor while somebody pulls the finger.)
- **The fork, another design** *(M, shown with his hands over the table; "that's perfect")*: each gate stands in the corner of the table at the end of the player it belongs to. The
  short road runs to it from the plaza in one straight diagonal and hits it head-on. The long road comes down on the inside and meets the short one right in front of the gate, so it
  only skims it. (Built. Only the speed into a gate counts, so a skim does about 20 to 30 damage and a clean straight hit about 50, 70 from a hard flick. Before, the long road came in sideways and sent
  his boulder up the other lane.)
  **Approved by Marek the same evening** after a whole match on it ("the map is fully approved"). This is the shape to model in Blender; `maps.js` has the numbers:
  - The start points straight at the gate: start, plaza and gate are one straight line, so a boulder crosses the plaza at full speed without steering.
  - The start ramp is a triangle: one sloping floor whose left wall leads into the long road and whose right wall leads straight to the gate. The player chooses by steering. A gentle
    roll gets into the long road easily, a pull of 30 cm or more hardly ever does.
  - The long road comes further in at the ends of the table and passes a little under the start.
  - The big hand hinges on the right where a road runs under its left (blue's here), so that its post stands on the table.
  - It needs a table of 1.2 x 0.6 m (before: 1 x 0.5 m).
  - **To model smooth** *(M)*: the transitions from the start ramp to the plaza and to the long road, and from the plaza to its ramps down. They have hard edges until then.
- **A boulder hit too hard may bounce off the floor** *(M)*, also where it catches on a seam between two floor pieces; that is not to be fixed. (Built: until its first hit a hard
  flicked boulder follows the road over an edge, so it does not fly off the plaza over the gate.)
- **A boulder may roll anywhere on the course**, also into the other side's lane; it just disappeared there. (Built. At its own gate it breaks and does 0.3 of its damage to it, 2026-12-22.)
- **It climbed too easily.** (A bug: walls also gave back what the slope took. Fixed.)
- **The double spiral: 10 cm higher**, 60 cm, so that it feels like a huge mountain. (Built.)
- **The double spiral, an idea for its design** *(M)*: a **spiral conveyor**, something like a turning stone screw, carries the boulder up the mountain to its start when it has been made,
  instead of it being flicked up there. Open: whether the player still flicks it off at the top (Claude's proposal: yes, so that the start plays the same on every map).
  (Built 2026-12-23, not seen by Marek yet, with the flick at the top. The boulder is made at the screw's foot for the first 30% (since 2026-12-25, with the giant's hand: 50%) of its 40 s, rides up until 92%, and is pushed onto its start; it takes no longer than on
  other maps. The host sends the boulder's place, and the screw is drawn turned as far as that place says. The big hand bends back while the boulder arrives.)

The numbers of "A boulder that feels heavy", "The flick" and "Wards" further up are replaced by these. His wish of 30 s for a roll with three or four stops now depends on how well the
player rams: a simulated one needs about 20 to 25 s on the S.

### To do: how the blocks look, crack and break (Marek, 2026-12-23)

Today both blocks are plain coloured boxes. Marek wants their finished look, with realistic crumbling. When a block is destroyed, not only debris is left: mainly
the broken edge of its base stays at the bottom, so that one sees where it stood.

When we get to it, show him **five looks of each block**, the fixed one and the loose one, and for each look:
- how it looks while it cracks,
- what is left of it when it is destroyed.

**The five looks** (2026-12-24, Claude's proposals; **Marek chose 5, the sleeping face**; made by `apps/tumblekeep/art/concept/blocks.py`). In all of them the light is the owner's colour, shines out of the cracks while the block is worn, and is out when it is destroyed; the fixed block is dark and rooted, the loose one pale.

1. **Standing stone** (`art/block-1.jpg`): one rough stone with carved runes. Left: a jagged edge of its foot.
2. **Fitted wall** (`art/block-2.jpg`): stones stacked without mortar, light in the joints; they fall out one by one. Left: the bottom row.
3. **Basalt columns** (`art/block-3.jpg`): a row of six-sided columns, light between them; they snap one by one. Left: a row of stumps.
4. **Giant's teeth** (`art/block-4.jpg`): three molars in a gum of stone; the loose one is a pulled tooth. Left: broken, hollow roots.
5. **Sleeping face** (`art/block-5.jpg`): a wide stone face with closed eyes that open when it is hit. Left: its chin.

**Built** 2026-12-24: `models/blocks.py`, `blocks-draw.js`, `blocks.test.js`; three states (whole, cracked below full, badly cracked below half), the pieces and the foot. Not tried on a headset. **Movable blocks do not break, and will not** (M, 2026-12-24): they have the face, but no cracks and no debris. The base that stays of a fixed one must be so low that a boulder still rolls over it as it does over the ruins now.

### Later: the maps modelled in Blender

(Started 2026-12-19. The look is "Sleeping giants", the default for everything in the game: `apps/tumblekeep/STYLE.md`.)

**Every table size gets the full look** (Marek, 2026-12-20). A finished model of a whole map would fit one table only: the paths stretch with
the table, but lane width, walls and rise do not. So Blender makes a **kit**, and the page puts each map together on the table in use:

| Built by the page for each table | Made in Blender, placed whole, never stretched |
|---|---|
| Lane floors and walls with the side's line, plazas, the track from the gate to the ear: strips along the paths of `fitCourse()` | The giant (with ear, hollow head, eyelids), the life stone |
| The basalt columns under the lanes: six-sided, only the sides that show, their height set by the lanes above them | The gate (frame, doors, eye); each side's stand: the shelf with the hand's pillar, the stick, the trays (pedestals since 2026-12-30) and the trap tunnels, one model and one surface (`models/tunnels.glb`) *(M, headset run 6)* |
| The ground, cut to the table | Pines and standing stones |

- The textures for both halves of this table come from Blender. Those for strips and ground repeat along their length, at a fixed size in centimetres.
- **The physics stays as it is:** the boxes of `course.js`. The strips use the same paths, widths and rail gaps.
- **Where things stand:** the gate, shelf, stick and trays as `fitCourse()` says. The giant is tied to the **corner of the table** nearest its gate,
  and the track grows to reach its ear. Checked on the S with nine tables from 1.4 x 0.7 to 2.4 x 1.0 and 1.5 x 1.5 m: tied to the
  corner the giant stays clear of the lanes, tied to the gate it ends up inside them on wide tables.
- **Each map's giant is sized for the smallest table that map allows** (`minTable` in `maps.js`): 1.4 x 0.7 m for the S, 1.0 x 0.5 m for the
  switchbacks, 1.2 x 0.6 m for the fork. It is shaped to clear the lanes there, not cut off by them: on a bigger table a cut would show.
- Every page must build the same thing from the shared table (Rule 1): no plain `Math.random()`, only numbers worked out from the position.
- Blue's half is orange's by the map's own symmetry, as in `course.js`.
- **Built for the S (2026-12-20)**, in `land.js`, `model.js` and `models/`. Everything that stands still is joined into one mesh, so a map is 4 draw
  calls: 41,400 triangles on 1.4 x 0.7 m, 48,200 on 2.4 x 1.0 m, 52,500 on 3.0 x 1.2 m. Not tried on a headset yet. Still to do for the others:
  the giants' places (`GIANTS` in `land.js`), plazas, side routes and a mirrored giant for the fork, tight corners on the spiral and switchbacks.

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
