# Tumblekeep (working title)

A boulder siege on a table for 1 to 4 players, an original game: two sides, two equal lanes on one of five maps, each side's boulder
rolling at the other side's gate while that side builds blocks in its way. No turns. Design: `docs/superpowers/specs/2026-12-16-tumblekeep-design.md`
(the maps: `2026-12-16-tumblekeep-maps.png` there). Plans: `docs/superpowers/plans/2026-12-16-tumblekeep-m1.md`, `...-m2.md`.
**How everything looks and sounds: `STYLE.md` ("Sleeping giants")**, with pictures and references. Read it before adding anything visible.

**Milestone 2** is what is here: the five maps on winding paths, the map picker, fixed and loose blocks that cost gold, boulder health,
gate damage and winning, mossy hands, a display for each side and a general board, the ready ring, the steering arrow and sounds. **Step 1 of the
revised gameplay** (the design doc, "The order to build it in") is in too: the slow heavy boulder, the flick, courses that rise by 15%, the win in
the ear, and the Game settings page. Marek tried step 1 on a headset on 2026-12-22, all five maps, and it was changed as he played (his notes: the design doc,
"The third headset run"). **Step 2** (2026-12-23): gold from the sky, fixed blocks that are real things from the grab, mossy hands, and
boulders whose lights fail. **Step 3, begun** (2026-12-23): the first map features, the giants' snore on the crossing, the dew pools on the double spiral, and the millstone and the crumbling bridges on the fork; and the traps a player buys for the other side's road, on every map (the mouth that swallows, the falling road and the chisel, chosen at the tunnels). **Step 4** (2026-12-24 and 25): the blocks' sleeping faces, the living giants, the swinging trunk, the moss bed, the ramp, the stone owls on their pedestals, and the giant's own hand that makes the boulder on all five maps.
The switchbacks' big drop and the giant's belly, the double spiral's hollow trees, and the S's valley and banked bends, are built too (2026-12-25). What has been played on headsets and what has not: "What to try on the headset", below.
The webcam page is built too (2026-12-31; the match that night was recorded with it, 58 minutes). Not yet: the hollow log. What is left, in order: `docs/superpowers/plans/2026-12-25-tumblekeep-what-is-left.md`.

## Run it

- Headsets: `node tools/run.js tumblekeep` (the server starts the host, which needs `jolt-physics`: `npm install`).
- Two browser tabs: `node tools/run.js tumblekeep --http`, then `/?name=A&frame=0,0,0&room=demo` and `/?name=B&frame=1,0.5,40&room=demo&ctrl=1`.
  The demo room's table is too small (0.8 x 0.6 m), so press **Tables** on the general board, then **Virtual table**.
- Over a webcam's picture, on the PC the webcam is plugged into: `https://<PC>:8443/webcam.html` (the players and the game together, with a recorder;
  Start camera, then click the line-up's floor spots or press Find points: docs/ARCHITECTURE.md 6c). Click once in the page for the game's sound.
- The host's log: `apps/tumblekeep/mumr-server.log` (`tumblekeep:` lines: the map, the table, start, launches, blocks, why a boulder broke,
  gate damage, gold picked up, overgrown hands).

## How it plays

1. **Setup**, on the general board beside the table: **Next map** picks the map (the S, the crossing, switchbacks, the double spiral, the fork).
   **Tables** opens the page where the table is chosen (`art/tables-page.jpg`). It is the only place where tables can be changed, for everybody, and only in Setup:
   - Point at a real table that is big enough (outlined white; red: too small for this map) and pinch, or pull the trigger.
   - **Virtual table** puts one in front of you; pressed again, the same one moves there. Make a fist inside it to move it. A second fist turns it, and pulls it bigger or smaller.
   - The stones change it in steps: its length and width (10 cm), its height (5 cm, from 50 to 120), its place (5 cm) and its turn (15 degrees). Everybody sees a step at once; the course is laid when the stones have been
     left alone for a moment. It is never smaller than the map needs, and at most 3 x 1.5 m.
   - **Done** closes the page, and so does a match that starts. On every other page hands do nothing to tables, and the host refuses all of it (`referee.js`).
2. **Start**, standing at your end: the end you are nearer is your side (orange or blue). Your side's display stands at your corner: gold,
   your gate's health, your boulder, the prices, the players.
3. Your boulder builds up for 40 s on its pad; a ring glows round it when it is ready. **Push the stick** (on the shelf at your end) and it rolls off,
   or **flick it:** pinch the glowing fingertip of the small stone hand beside the stick, pull it back and let go. The big hand behind the boulder does
   the same. Up to 12 cm of pull is an ordinary start; at 70 cm it is ten times as strong, and a boulder that fast can bounce off the course. While
   it rolls, tilt the stick to push it; an arrow on the boulder shows the push. It may roll on any lane, also the other side's.
4. **Blocks**, from the two trays on your shelf, on either lane. Paid for when you take it; put back into its tray before you let go of it, it is paid back:
   - **Fixed** (25 gold): a real thing in the hand, that can be thrown. It takes root where it comes down on a lane (an outline shows where; red: not there), and crumbles where
     none may stand or when it misses the course; its gold then comes back. It stands fast, as close as 8 mm to the next one, also right in front of a hollow tree's ends. Only a hit breaks it, not leaning on it, and
     it takes at least three: pull the boulder back and ram it again. Only a very long flick breaks it at the first hit: from about 42 cm the boulder bounces back off it, from about 52 cm it ploughs on at half speed.
   - **Loose** (10 gold): slides. Take it with a pinch or a fist, or lift it on an open palm, also from below through the course.
   - The ward, a pale shimmer between two small standing stones, from before each gate, over it, to the ear: a block that touches it bursts, and its gold is gone.
   **Gold** comes in slowly by itself, and **falls from the sky** two or three times a minute: a glint on a lane for 2 s, then a nugget of 10, 20 or 40, a bit beside the lane's
   middle. Any boulder that rolls over it has it; hands cannot take it. The side whose gate is worse off gets bigger ones.
5. A hand only nudges a boulder. A **palm** held on the other side's boulder, or a hand that holds a block against it, is overgrown with moss for 10 s: it drops what it holds and can take nothing. Hard knocks wear the
   boulder, and three full ones finish it: its two lines of light crack apart and go dark, cracks grow and chips fly; a worn boulder hits a gate softer. One that lies still is taken away after three minutes.
   **Map features:** on the S the road dips into a valley and climbs out of it: too slow, and you sit at the bottom until you push yourself out with the stick. No block goes on the climb. Its first and last bend lean inwards:
   fast boulders ride high on the outside, slow ones stay inside. On the crossing the sleeping giants breathe in turn; the breath out pushes boulders and loose blocks sideways on the lane just before that giant's gate (you hear it breathe in
   first; hold against it with the stick). On the double spiral a dew pool lies against the inner wall of each lane: a worn boulder that rolls through gets about a fifth of its light back, once.
   On the switchbacks the road breaks off after the first bend and falls a third of the way down. Go over the edge fairly straight and not too fast, and you land on the road at its foot; crooked or far too fast you fly past the stones and fall for real, off the table or onto the road that leads to your own gate. Land straight and the giant sleeps on; bang into the tall stones and it wakes with a gasp: its belly shoots up under the road ahead,
   a steep hill, about 10 cm high on a 1.4 m table, for 15 s (Game settings: "Belly stays up"). The owl's pedestal on the belly goes up with it. Nothing helps or holds a boulder there but the physics: a fast one jumps off the top and comes down quickly, at the pull a hard-flicked one has, mostly on the course; a slow one rolls back and rocks at the foot until the belly sinks, or until it is pushed over with the stick. The hill itself costs no health.
   On the double spiral a huge hollow tree lies over each road. Inside, the way parts: steer left or right in the trunk. The other side sees the boulder's glow behind the trunk's knot holes, but not which end it takes,
   and nobody can build in there. There are three trees (short, long, left or right); each time the map is picked the game draws one for each side.
   On the fork the round of runes in the middle turns slowly (one turn in about 9 s): it carries off a boulder that has stopped there, leaves a rolling one alone, and the blocks you put on it ride round with it.
   The corners beside it slope up to the wall, so a boulder nobody steers rolls back out of them; a block stays there.
   Each short road there crosses a crumbling bridge just after the plaza: every boulder that rolls over cracks it, the third brings it down (with any block on it), and then only the long road leads to that gate.
   **It can be mended by hand:** it lies below as four broken stones of different shapes, which anybody can take, carry off or put back; each fits only its own gap. An outline shows where the one in your hand belongs; let go near it, or held still in it, it clicks in.
   They go back in any order, only the light keystone cannot be the first; with all four in, the bridge stands again, cracked: it carries two more boulders.
   An unfinished bridge is solid where its stones lie: a boulder that is fast enough jumps the hole, a slow one falls through. A stone that touches the barrier before a gate drops under its bridge again.
   **Traps** (the mouth 75 gold, the falling road and the chisel 150; on every map): at the right end of your shelf they ride out of one tunnel, over a stand and into the other. Pinch there and push sideways: the row goes with your hand and spins on when you flick it; it always stops with one on the stand. The slate beside it says what that one does. What your side cannot buy now is dark.
   Lift that one up and it is bought and in your hand. Set it in one of the ringed places on the *other* side's road (three; two on the crossing and the fork), one in each place. It stays for the rest of the match.
   Then pinch the button that lies on it and slide it along the road: up to 30 cm before the trap, and across the road. It never leaves the road; the outline shows where it will lie. Until then the trap does nothing. Once it is let go there it stays.
   A boulder that rolls over the button, whoever's it is, sets the trap off; so does a fingertip on it, or a loose block pushed onto it. The button is a round stone 5.3 cm across, two thirds of the road. Only a boulder's middle presses it, not its side; one that rides along a wall may press it too. **The mouth** opens for 3 s across nearly the whole road and swallows what rolls slowly over it; very fast one gets over it.
   A swallowed boulder goes back up through the rock (its light is seen through the road) and is spat out up to 40 cm further up (50 on the smallest switchbacks), rolling and unhurt. A trap takes the same boulder only once.
   **The falling road:** soon after the button the road drops away behind the boulder, stone by stone, and the hole runs after it to a little past the trap: push the stick forward and outrun it. The further away the button was laid, the longer the chase. After 5 s the road comes back up.
   **The chisel:** the button wakes it. It waits for a boulder, times its fall so that it hits, and is pulled up again at once; about one in five gets past, best with a sudden change of speed as it falls. Hit, a boulder splits into three small ones on one stick, each with a third of its health and of its damage; the next boulder is made when the last of them is gone. It needs a frame round the road, so on some tables it does not fit in the crossing's second place. Eight loose blocks thrown at it, by anybody, break it; each one shows, it works until the last, and then its place is free.
   **In the same row**, each at its own price, bought the same way, but without a button and for either road:
   - **Swinging trunk** (80 gold): a stone frame on the road's walls with a trunk swinging in it. Pass at the right moment, or it knocks the boulder into the wall. Each crash wears it; broken by one, it leaves ruins. Five loose blocks thrown at it, by anybody, bring it down too; each one shows, near the end it hangs crooked from one rope, and then its place is free.
   - **Moss bed** (15 gold): lies across the whole road and brakes every boulder. Each pass tears it; after three it is gone.
   - **Ramp** (30 gold): lies across the whole road, with a giant's fist under it: a kicker. It kicks a boulder ahead and up, and the rest is how you rode on: straight, near the middle and not too fast you hop 5 to 20 cm ahead on the same road; crooked, near the edge or far too fast you go over the wall, onto the other road or off the table. Coming down hard costs a fifth of its health, and it goes on slowly. In the air nobody can steer it. It goes only where a straight hop lands on the road. Five thrown loose blocks break it, and each one shows.
   - **Two stone owls** (60 gold each): they stand only on the pedestals beside the roads, three for each side (two on the crossing), and shoot at the other side's boulders. They stay for the match.
     **The sleeper** wakes when a boulder comes, breathes in and blows five pebbles across the road, 6 health each, then rests 4 s. Race past it or brake, and only one or two hit. Three hits with a thrown block break it.
     **The screecher** spits one big stone every 3 s: 25 health, and a shove against the wall. The stone is slow enough to dodge by braking. It never breaks; a thrown block silences it for 5 s.
   The trunk, the moss and the ramp do not go in a tight bend or where a bridge, a trap or a wall is in the way: the outline is red there, and let go there it is back on the stand and paid back.
   Let go anywhere else, a trap is back on its ledge and paid back, and a button is back on its trap (also when it is let go still on it). Neither goes where a fixed block stands.
6. A gate hit does damage by the boulder's speed into the gate and by its health; about three good hits break a gate (a hard, clean flick takes 70 of its 100), and the dots in its lintel show
   what is left. **Its doors swing open and the boulder that broke it rolls on**, on a short track to the giant's ear. It may wait there as long as it
   likes. The first boulder in an ear wins; **Again** starts a new match.
7. **Game settings**, on the general board: next boulder, build-up time, boulder weight, gate strength, head start, course height, starting gold, the trickle, meteorites, help for whoever is behind,
   mossy hands, map features, sounds. A light stone is a button; a mossy one cannot be pressed now. One for the whole table; each press goes on to the next choice. Head start, course height, map features and starting gold only before a match.

**With controllers** (hands and controllers mix freely, also in one match): the trigger is the pinch, the squeeze the fist, the controller's tip the fingertip. The thumbstick of either one tilts your own
side's stick, as long as no hand holds that stick. Lift the index finger off the trigger to point at a table, or to push loose blocks about; with it on the trigger the controller goes up to a block without knocking it away.

## What to try on the headset

Marek played it alone in runs 4 to 8, in run 7 a match on each map (his notes: `docs/superpowers/plans/2026-12-*-tumblekeep-*run*-notes.md`).

**Played by several people on 2026-12-31**, by the host's log: two whole matches, on the fork (11 minutes) and on the switchbacks (26 minutes), each won in the ear. Three headsets were in both, with hands seen on both
sides; one of them had been opened for controllers only (`?hands=off`). Both were on a virtual table. In them: gold picked up, fixed and loose blocks, the stick and the flick, the crumbling bridges and their stones, the belly, moss beds,
swinging trunks, ramps, both owls, and all three traps (the mouth only once). Real tables were picked during Setup, often by accident (Marek).

**Not tried on a headset yet:**
- What was built on 2027-01-01: the Tables page, the ramp as a real kicker, the switchbacks' edge that helps only a fairly straight boulder down, moss from a held block, the new prices, trunks and chisels that thrown blocks break,
  the new places of the traps' buttons, a hand that nobody sees being gone.
- A match on a real table.
- What that log does not show: whether the thumbstick's direction feels right, "Next boulder: right after the flick", a low course, and the moss on a real hand as it was made again after run 5
  (it bends with the fingers, and the hand's cutout gives way to it): no hand was overgrown in the two matches.

How fixed blocks feel in the hand, and whether gold is worth steering for, is for the players to say. Starting values to tune are constants at the top of `course.js` (sizes, rise, the ward), `rules.js`
(gold and meteorites, costs, damage, the settings) and `referee.js` (blocks, the boulder's weight, the flick).

## Files

`maps.js` the maps; `course.js` a map fitted to a table; `rules.js` the rules; `referee.js` the host's game on Jolt; `net.js` the packet;
`post.js` where the stone hands that flick stand, how they swing, and the posts or brackets that carry them; `giant-hand.js` how a sleeping giant's own hand makes a boulder and throws it onto the pad (poses over time, no drawing), `giant-hand-<map>.js` the movement on that map, `giant-hand-draw.js` how it is drawn (one mesh for both giants' arms; `models/giant_hand_<map>.glb`, made by `models/giant_hand.py` and `models/giant_hand_<map>.py`; the hand out of the rock on the switchbacks: `models/rock_hand_switchbacks.py`, which columns make way and the pillars round its forearm are in its `giant-hand-switchbacks.js`; the one beside the double spiral's screw: `models/rock_hand_spiral.py`, the rock over it and how the boulder rolls onto the screw are in `giant-hand-spiral.js`; its test for one map only: `MAP=s node --test giant-hand.test.js`); `blocks-draw.js` how the blocks look, crack and fall apart (`models/blocks.py` makes them); `belly.js` the switchbacks' big drop and the giant's belly: the road's shape there, what may be put on it, and the host's part (`models/belly.py` makes the belly); `log.js` the double spiral's hollow trees: the three of them, where they lie, their walls, what may not be put there, how much of a boulder's glow one sees (`models/log.py` makes them); `screw.js` the double spiral's stone screws: where they stand, where a boulder is on its way up, how far they have turned, where the hand that makes it lies; `owl.js` the stone owls: where the pedestals stand, when an owl shoots and at what, its pebbles; `owl-draw.js` how they look (`models/owl.py` makes them); `logic.js` the shared state and the boards; `host.js` the host module; `app.js`, `draw.js`, `hand.js` (the stone hands), `wake.js` (the giant's ending: its moments and how a giant breaks into rocks are worked out in `ending.js`, ahead of time, by `ending-worker.js`), `giants.js` and `giants-draw.js` (the sleeping giants' breath, the gate's eye, the beating life), `stand.js` (the displays: the slabs, their stones, the columns and the giant's arm), `nature.js` (the boulders, the falling gold, the moss, flying pieces; a boulder's pattern of lights and cracks: `marble.js`; how gold falls and the smoke behind it: `gold.js`; where the moss lies on an overgrown hand, and how much of the hand it hides: `moss.js`), `tabledrag.js` (the virtual table in somebody's
fists), `sound.js` the page.

The look of a map (the sleeping giants, on every map): `land.js` builds the lanes,
columns and ground for the table in use and says where each ready-made piece stands; `model.js` draws that with the kit, `models/kit.glb` and
`models/kit.js` (the stone parts every map uses), and the giants of the map in use, `models/<map>.glb`, loaded when that map is picked. `models/giants.js` has what the
code must know about each map's giants: where the ear is, their outline, their pines. All of it is made in Blender by `models/build.py` (its top says how, also
how to give the next map its giants; `models/kit.blend` and `models/<map>.blend` are the sources), from the concept's materials in `art/concept/`, on the faster computer (`models/desk.py`).
The arm that holds the general display is `models/arm.glb` (`models/arm.py`, `models/arm.blend`). The hand itself is `models/hand.glb`, one for all maps, made by `models/hand.py` (`models/hand.blend` is its source).
Each side's whole stand (the tunnels, and the shelf with the hand's pillar, the stick and the stones' pedestals) is `models/tunnels.glb`, made by `models/tunnels.py` (`models/tunnels.blend` is its source); `selector-draw.js` draws both
as one mesh and leans the sticks in it. Its places are `course.js`'s and `post.js`'s: move one there, and the model must move with it (`carousel.test.js`, `course.test.js` and `hand.test.js` check that). `art/stand.jpg`: how it looks in the game.
`models/solid.js` has the giants as plain boxes for the physics; run `models/solid-from-kit.js` after every export. `models/glb.js` reads a .glb for the scripts and the tests.
`models/assemble.js` writes a whole map for Blender to show. `art/s-in-game.jpg`, `art/crossing-in-game.jpg`, `art/switchbacks-in-game.jpg`, `art/fork-in-game.jpg`, `art/spiral-in-game.jpg`: the maps in the game on several tables;
`art/hand-in-game.jpg`: the hands on all five.
