# Tumblekeep: notes from headset run 6 (2026-12-30)

Marek's remarks during the run, as he said them. Nothing here is built yet.

## Picture rate

1. It feels a bit smoother than before, but not that smooth. (The log has the numbers for the five steps.)

   **What run 6 measured** (the host's headset; pictures a second and ms a picture; draws and triangles are for both eyes together):

   | | pictures/s | page | of it the game | draw call | rest | draws | triangles |
   |---|---|---|---|---|---|---|---|
   | 27 Dec, no table in view | 71.5 | 1.5 | 0.3 | 1.7 | 10.8 | 16 | 20k |
   | 27 Dec, a match | 67.0 | 1.7 | 0.8 | 4.5 | 8.7 | 106 | 154k |
   | 30 Dec, no table in view | 71.5 | 1.8 | 0.4 | 2.1 | 10.1 | 22 | 23k |
   | 30 Dec, a match on the S | 63.8 | 2.2 | 1.0 | 4.3 | 9.1 | 74 | 139k |
   | 30 Dec, the long run on the S | 63.3 | 2.4 | 1.2 | 4.4 | 9.0 | 77 | 141k |
   | 30 Dec, over all the maps | 61.6 | 2.7 | 1.4 | 4.7 | 8.9 | 84 | 133k |

   - About 30 draws fewer than on 27 December, but the rate did not go up: our own page took longer and so did the rest. (That run had no
     hands and no line-up on the host, so the two are not quite alike.)
   - With the table in view a picture takes our own work (page and draw call) plus about 9 ms that stays the same whatever we do; the page
     cannot see what is in those 9 ms. For a steady 72 our own work has to come down from about 7 ms to about 5.
   - 140k triangles is both eyes. One eye sees about 70k: the S itself about 48,000 (the two giants 30,000 of them), so the map is inside its
     50,000; the rest is the carousel, the flick hands, the displays and the boulders.
   - Placed blocks were not the next cut: the host's log had 0 to 3 of them on the table. The map was: 13 draws an eye on the S, always there.

   **Built 2026-12-30:** the next cut, with nothing that looks different (`model.js`, `giants-draw.js`, `nature.js`, `draw.js`,
   `giant-hand-draw.js`, `stand.js`):
   - The land's stone, both sides' lines, the life, the gate eyes and the doors with their lids are one mesh; so are a boulder with its lines
     and cracks, the traps' pieces, and the bridges of both sides. The two sides' aiming rings and arrows are drawn together. An eye has 7 to
     10 draws fewer while waiting and 12 to 17 fewer in a match (the S 42 to 28, the fork 50 to 33).
   - A giant's hand at rest is worked out once, not for every picture, and what the displays say ten times a second (their stones still move in
     every picture). On the PC that halves the game's own work for a picture.
   - Old and new were compared pixel by pixel on all five maps, from waiting to a fallen giant, and while the hands make a boulder: at most 17
     of 720,000 pixels differ visibly.
   - Expected: about 1 ms less of the 7 in a match, so perhaps 66 to 68 pictures a second. **Not tried on a headset, and not a steady 72 yet.**
   - Next, if it is still not smooth: find out what the 9 ms are (a run at a lower resolution would tell whether it is the graphics chip).

## The trap carousel and the controls

1. **The carousel is more detailed than it needs to be.** The roads leading up are a baked texture, so they are fine. But the separate rocks
   round the mouths of the caves don't need to be separate rocks: they can be a single body.
2. **The controls are much less detailed than the carousel.** That means the flick hand, the joystick, the two pedestals for the stones and
   the whole surface they stand on. Bring them in line with the carousel: he likes the carousel's look, with the trees and the edge made
   of separate stones, so give the controls that look too.
3. **One surface.** The carousel sits a bit lower than the controls. Bring it up and make one shared surface, perhaps by extending the
   controls' surface so the carousel stands on it too.

   **Built 2026-12-30** (Marek saw ten pictures first: "Perfect, implement"; `art/stand.jpg`):
   - **1:** the stones of each cave mouth are one body, from one foot over the top to the other. The joints between them are in the picture on
     it now. The hills, the stand and the roads kept their shape. The carousel's model is about 100 triangles lighter.
   - **2:** hand, stick and stones stand in the carousel's look: an edge of separate stones, pines set down on the ground, basalt columns, a
     path of flagstones. The hand stands on a stone pillar on a stepped foot. The stick stands on a stone ball in a round socket, its light in
     three claws. The two stones lie on stepped pedestals, 1 cm high, with a line of the side's light.
   - **3:** one surface at the table's height, with one edge round it. The carousel came up by 4 mm. With the traps switched off it is shorter
     and has its own right end.
   - Hand, stick, stones and traps are where they were, seen from above, for both players; the two stones lie 1 cm higher and the traps
     4 mm higher. The pedestals are solid, so a stone put down rests on them. The stick now leans by at most 3 cm
     at its tip, so it stays in its socket; how far it is pushed counts as before.
   - Both sides' stands are one mesh. An eye has two draws fewer on every map (S 21 to 19, crossing 22 to 20, switchbacks 24 to 22, spiral 28
     to 26, fork 25 to 23; with the features off 14 as before) and about 1,600 to 1,800 triangles more (S 69,132 to 70,732).
   - Not tried on a headset.

## Buttons

1. **Moving the button is super buggy.** It can now be picked up, and that is wrong. The way it moved before was good: go back to that.
2. **It must be a circle, not an oval.** A round stone, as before (still 3/4 of the road wide).

3. **It must not be a physical thing held in the hand.** It only slides along the track, as before. It can go anywhere across the road and
   anywhere along it up to 30 cm in front of its trap. Check that the 30 cm limit is still there (the code still has `TRAP.far: 0.3` in
   `course.js`; check it is 30 cm on every table size).
   - **Why it was buggy:** the button was a physical block in the hand, also before run 5. Since run 5 it was wider, bumped into things and jumped from wall to wall.
   - **Built 2026-12-30:** a round stone (its size: below). Pinched, it slides along its road under the hand and never leaves it; nothing pushes it and it pushes nothing. It lies where it is let go, anywhere
     across the road, from 6 to 30 cm before its trap. 30 cm is 30 cm of road on every map and table size. It still does not lie where another trap's place or way out is, nor on a jump, a dew pool or the like: the outline shows
     the nearest free spot. Fingertips and loose blocks press it as before. Not on a headset yet.
   - **Its size** (Marek, the same day: "Make it small enough so that when riding the wall it'll get past."): 2.8 cm, a little smaller than a boulder, instead of three quarters of the road. Even in the middle of the road a boulder
     that rides a wall gets past without touching it: tested on all five maps, three table sizes and three course heights. Only round the inner wall of a sharp bend (spiral, switchbacks, fork) nobody can hold a boulder, with any button.

## Switchbacks

1. **A boulder gets over the risen belly far too easily.** It goes over right away, much quicker than the 1 to 2 s meant, at any speed.
   The rise makes little difference to steering with the joystick. Look into why (the host's help over the hill, the belly's shape, its
   physics properties).
   - **Why:** the hill itself was right (as high as it is drawn, at the same time). But a boulder that touched a wall got back the speed the hill took (meant for bends), and after a crooked landing it nearly always
     touches one. And boulders are pulled down so lightly that the stick was about as strong as the steepest part of the hill.
   - **Built 2026-12-30:** up the risen belly no wall gives speed back, and a boulder is pulled down with its whole weight. Fast or slow, along the wall, pushed with the stick or not, it takes 1 to 2 s, on low, normal and high
     courses. The stick pulled back still rolls it back. The hill itself costs no health. Not on a headset yet.

