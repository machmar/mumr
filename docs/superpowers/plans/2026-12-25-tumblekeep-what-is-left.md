# Tumblekeep: what is left (side plan, 2026-12-25)

Written as if the giant's hand is done on all five maps. *(M)* = needs Marek's word or his eyes. Each job goes to its own side chat.
Rearranged on 2026-12-25 *(M)*: everything that still has to be built comes before the next headset run.

## 1. Commit (done)

- **Done 2026-12-25:** everything committed and pushed as 736a1b8 on `tumblekeep`, after blanking his user name out of six Blender files and a privacy check.
- Dropped *(M)*: a check of everything together in the browser ("I'll do it when I'm in"), and cleaning up the desktop PC ("nah that's ok").
- **Done 2026-12-25:** README, STYLE.md and the design document brought in line with what is built (the hand on all five maps, all three traps, step 4, the allowed touches).

## 2. Small fixes the chats left open

Marek's answers, 2026-12-25.

To fix (all three done 2026-12-25, not tried on a headset):
- [x] The S: when the giant falls to stones at the end, the stones still had the old thumb, on the wrong side. They are now cut from the giant as it lies there, its own arm and hand with it. *(M: "okay fair")*
- [x] Fork: the owl pedestal beside the plaza stood 11 to 24 mm inside the giant's thumb (both sides). It now stands at the plaza's inner edge, between the two plazas, more than 10 cm from the hand in all its movement. A test checks every map's pedestals against the giants' hands.
- [x] Fork: the plaza's flat corners beside the millstone could still hold a boulder nobody steers. Each is now a gentle slope of stone, highest at the wall (2 to 8 mm), so a boulder there rolls back onto the millstone or the road; blocks can still stand on it. *(M, 2026-12-25: "a good solution", no pictures needed first, built with best judgement.)*

Found on the way:
- [x] Crossing: each side's third owl pedestal had the giant's arm through it. Taken away, so this map has two a side. *(M, 2026-12-25: "just remove them")*
- [x] Crossing: the giant's hand was only right on a table standing straight in the middle of the room; anywhere else it steered round roads that were not there. Fixed (`giant-hand-crossing.js`), and a test moves every map's table.
- Crossing, smallest table, lowest course: a very slow boulder hugging the wall can stop dead, under the other road's wall where they cross (about 0.69 along) or on a seam between two floor pieces (0.06, 0.56). Older than these fixes; `referee.test.js` ("map features off: even the slowest boulder...") passed by luck and now fails. *(M, 2026-12-25: "Leave it")*

Allowed exceptions *(M: "make an exception")*: the tests and the rule "through nothing" let these pass.
- Double spiral: a finger brushes one of the hand's own rim stones by 0.9 mm on the smallest table.
- Fork: the slight dip on the index finger where it meets the plaza.
- Crossing *(M: "yes")*: the arm brushes a column by up to 4.5 mm at the grass and the two hands touch by 2.2 mm at the greatest height (smallest table), and it brushes a column by 1.4 mm (2.4 x 0.8 m table, greatest height).

Left as they are *(M)*:
- About 1 in 20 loose blocks can stop a boulder nobody steers: ignored.
- Loose blocks fall at normal speed beside the slow boulder: known, and fine.

## 3. The "Shooters" setting, and 4 nuggets (done 2026-12-25, not tried on a headset)

- [x] Shooters, in the game settings: off means no owl to buy (the stand's lights are out when one comes round, and lifting it says why) and no pedestal takes one. It may change during a match; owls already standing stay.
- [x] Gold: up to 4 nuggets on a lane at once, in place of 2 *(M)*.

## 4. The map features never built

They change roads Marek approved and that are modelled in Blender, so for each: pictures first, his OK, then build. One chat per map, side by side. *(M)*
- [x] The S: valley, banked bends (done 2026-12-25, not tried on a headset; how it works: the design doc, "Built so far").
- [x] Switchbacks: big drop, breathing belly (done 2026-12-25, not tried on a headset; how it works: the design doc, "Built so far").
- [x] Double spiral: hollow log: three trees, one drawn for each side when the map is picked *(M)* (done 2026-12-25, not tried on a headset; how it works: the design doc, "Built so far").

## 5. Headset run 5 *(M)*

Swapped with the step after it *(M, 2026-12-25)*. Before he goes in: restart the headset server, only while he is away. No separate check in the browser *(M)*: each chat runs its own tests, and Marek checks the rest in the headset.

Everything since 2026-12-23 at once:
- Gold from the sky, moss hands, the boulder's failing light and cracks.
- The block faces, traps and the tunnel carousel, trunk, moss bed, ramp, owls.
- The living giants and the giant's hand on all five maps, and the new map features.
- Picture rate with all of it.
- Sounds nobody has heard yet: the giant's heartbeat, the owls.
- To tune there: the ramp's health cost, the owls' numbers, prices.
- Also: two headsets side by side see the same thing.

## 6. After the headset run: drawing cost and commit

- Count the drawing cost of each map with everything in it against 50,000 triangles and 15 draw calls. The high course on the biggest table is already at up to 53,000.
- Commit and push. *(M)*

## 7. Sound design *(M, 2026-12-25)*

- Make a list of every sound effect in the game: what makes it, when it plays, how it should feel (in the "Sleeping giants" style).
- Make a preview of each one he can listen to.
- He gives feedback; remake and listen again, back and forth until he is happy with every one.
- Then put the approved sounds into the game.

## 8. Then: an evening with friends (milestone 3)

- Fix and tune what run 5 shows.
- The webcam page.
- A short how-to on the shared board.
- A last look that everything, the PC view too, is in the "Sleeping giants" style.
- Merge the branch `tumblekeep` into main, or open a pull request. *(M)*

## Later ideas *(M)*

- Seesaw slab and bare ridge (on the list of fifteen map features, no map has them yet).
- The name: "Tumblekeep" is a working title and will be changed later.

## Claude's calls from step 2 of the design: checked *(M, 2026-12-25)*

All approved as built ("this is good"), with one change, made in step 3:
- **Gold:** a lane may hold up to **4** nuggets at once (was 2) before it loses its turn. *(M: "bump it to 4 nuggets")* Update the design document too.
- Kept: a fixed block let go slowly within 8 cm is put down at its outline; money back only until the first let-go; no fixed block on gold; gold keeps clear of the open spots and the crossing's gap; an overgrown hand drops what it holds, not paid back.
- "Left as they are" in step 2 stands *(M: "decisions stand")*.
