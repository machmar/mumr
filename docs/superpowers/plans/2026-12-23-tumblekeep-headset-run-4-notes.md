# Tumblekeep, fourth headset run (2026-12-23): Marek's notes

Spoken while he plays. Notes only: nothing is changed until he says so.

1. **Switchbacks: performance issues.** The map is a bit too heavy; it stutters.
2. **Double spiral: the same stutters.**
3. **Fork: a tiny bit glitchy too.** Better than those two, but not perfect; should also be optimized a bit.
4. **The S: runs the best, still a bit twitchy.** He was okay with it yesterday and may just be more sensitive today. The other maps are a bit worse.
   **To check:** is there a reason why the maps are twitchier than before?
5. **When it happens:** looking up and down is fine. When he walks and looks at the whole map, the table is not quite stable: it twitches a tiny bit.
6. **Crossing (the map with the jump): holes where the road breaks off for the jump.** Where you see the side of the track there, it has a hole in it: on both sides of the jump, in both lanes.
7. **Crossing: blocks should go anywhere that is not a red zone.** Now they can't be placed around the jump and under it, which feels weird.
8. **Every map: make the zone that destroys blocks about half as tall,** only a tiny bit higher than the gate. Now you pick up a block, graze the zone's edge while moving your hand to place it, and the block is destroyed.
9. **Crossing: a block can accidentally be thrown inside the pillars.** His guess: through the holes in the sides of the track around the jump (note 6).
10. **Crossing: "otherwise it feels good."**
17. **Crossing, a design wish: remove the guardrails where the jump is:** the low rails at the side where the road breaks off, so its edges are open (he confirmed this).

Switchbacks (he went on to this map after the crossing):

11. **"It looks good to me. I don't see any issues."** (Apart from the stutter, note 1.)

Double spiral:

12. **You can't see the other player's gate,** only your own. So make the no-place zone longer: a bit past the corner, up to where you can still see it from your place.
13. **The giant's hand puts the new boulder at the bottom of the stone screw** (the carrying spiral); it does not flick it up to the start as on the other maps. The screw carries it up from there.
14. **"Otherwise the map feels fine. I don't think anything needs to be changed."** (Apart from the stutter, note 2.)

Fork:

16. **"It feels good. The shape is good. The layout is good."** Nothing more to say about it. (Apart from the tiny glitch, note 3.)

Settings:

15. **Game settings, "Course height": add a third choice, "high",** taller than "normal" (now: normal and low).


## Measured on the headset (Quest Pro, 1.4 x 0.7 m table, Marek walking round it, 4 s each)

It asks for 90 pictures a second (it can do 72, 80 or 90; 2880 x 1584, foveation full). Pictures a second it reached:

| Map | as it is (start, end) | no map drawn | all hands hidden (his own too) | plain gray stone | no normal maps |
|---|---|---|---|---|---|
| S | 84, 79 | 83 | 86 | 80 | 84 |
| Crossing | 79, 78 | 82 | 81 | 82 | 79 |
| Switchbacks | 79, 79 | 83 | 83 | 81 | 79 |
| Fork | 77, 78 | 82 | 81 | 81 | 78 |
| Double spiral | 75, 75 | 83 | 79 | 78 | 75 |

- **90 is never reached, not even without a map:** pictures come late unevenly. Looking up and down hides that, walking does not (note 5).
- **The first guess (too much hidden stone painted) was wrong:** painting only what is in front (a depth pass first) made it slower, a cheaper stone material changed nothing.
- The page's own work is 3.6 to 5.1 ms of the 11.1 ms a picture has at 90.
- **What it most likely was** (found in the code, not proven on the headset yet): the three boards were redrawn and sent to the graphics chip ten times a
  second, also when nothing on them had changed. That fits the 8 or so late pictures a second in every way it was measured, also with no map.
- Changing the map freezes the headset for 0.15 to 0.48 s; that is okay for Marek, leave it.

## What was done (2026-12-23, tested on the PC; for the headset see below)

| Note | Done |
|---|---|
| 1 to 5, stutter | The boards are only redrawn when something on them changes. The game asks for 72 pictures a second, which it can keep, in place of 90. Every 5 s the log has `xr: N pictures/s of HZ, M late`. The maps were not made lighter: they cost only some 1.2 ms a picture. If the log still shows late ones, that is next |
| 6 and 9, holes and blocks in the pillars | Walls close the sides under both ends of the jump, and the inside is solid down to the lower lane, where a boulder still has room |
| 7, blocks round the jump | They go everywhere on the crossing but in the red zones and in the gap itself. Under the jump they go on the lower lane |
| 8, the zone | 5.5 cm high in place of 9; the gate is 5 cm |
| 12, the spiral's no-place zone | It goes round the last corner: 22 cm past it on a 1.4 m table, 39 cm on a 2.4 m one |
| 13, the hand on the spiral | Not done: part of the hand that makes the boulder (a later step) |
| 15, a high course | "high" is 1.5 times normal, on every map. A steered boulder reaches the gate on all five |
| 17, guardrails at the jump | Gone where the road breaks off |

**The high course is less exact than the others.** Some limits in the tests are wider for it: on a 2.4 x 1.0 m table a map has up to 53,000 triangles (limit 50,000)
and 130 still boxes to spare for blocks, hands and the room (200). A wall can be drawn up to 3 mm from where it is solid, and 9 mm in one sharp bend of the fork on a 1.5 x 1.5 m table.
The spiral is then 0.9 m high on a 1.4 m table.

## Tried on the headset (2026-12-23, 14:03 to 14:07)

- **Picture rate:** mostly 67 to 71 of 72 a second, a few dips to 61, with 0 to 10 late ones every 5 s (before: some 31 every 4 s).
- **"High" on the crossing: the kickers got bigger too.** Some things should not grow with the map; they should stay the same size.
  Then, after trying that: a bit smaller on "high" and a bit larger on "low". Then even smaller on "high", and the jump there harder,
  twice; and in the end: no kicker there at all.
  Done: on "high" the road just ends at the gap, on "low" the kicker is a fifth higher than on normal. On "high" a boulder needs 1.15 of the course's top speed to
  clear the jump (0.66 on the others): a pull of some 26 cm on a 1.4 m table, 30 on a 2.4 m one; normal takes some 12. The way back over the other lane works there too.
- **Known bug, left for now (Marek):** on the crossing a loose block can still get into the pillars at the jump if it hits the edge. The holes there are closed. Cause not looked for yet.

## The displays (Marek, 2026-12-23; built the same day in `stand.js`, not tried on a headset yet)

- **The wrist menu stays plain.**
- **The displays should make sense where they are:** now they float. They should stand on something, ideally a stylized stand.
- **The main screen should be stylized too:** its background, its corners.
- **How far to go: like Jenga's.** Not its Japanese style, but that kind of stylization, in this game's own look. There the board is a thing of the
  game's world, not a panel of buttons: a walnut stand like a small gate, a paper panel lit from behind for what is going on, wooden plaques on cords as
  the buttons, and the score as a hanging scroll on a stand like the board's (`apps/jenga/README.md`, "One menu for everybody"; `apps/jenga/stand.js`;
  the engine only gets the presses: `boards: [{ panel: false }]`).
- **What STYLE.md already says:** a dark slate slab with light, plain, large text, carving only on the frame, legible before pretty.
