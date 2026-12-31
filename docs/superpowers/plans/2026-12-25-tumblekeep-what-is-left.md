# Tumblekeep: what is left (side plan, 2026-12-25)

*(M)* = needs Marek's word or his eyes. Each building job goes to its own side chat.

Done and out of this plan: the commit of everything, the small fixes, the Shooters setting and four nuggets a lane, the five missing map
features (all pushed, last as 943a072), and headset run 5 on 2026-12-25 (ticks: `2026-12-25-tumblekeep-run5-checklist.md`).

## 1. Build what the run 5 notes decided (built 2026-12-27; run 6 checks it: `2026-12-30-tumblekeep-run6-checklist.md`)

- **Gone through with Marek 2026-12-25:** every note in `2026-12-25-tumblekeep-run5-notes.md` has its decision under it ("Decided (M)").
- The biggest: the stutter (61 to 63 pictures of 72 already on the setup screen), fixed blocks far too fragile and thrown ones lost on a
  path, the boulder wearing far too slowly and its lights as two solid lines, the stuck rule (3 to 5 minutes), moss over the real hand and
  bending with the fingers, the trap changes (wider mouth, bigger buttons, a chisel that hits, buttons pressed by fingers and loose blocks,
  owls gone from the row with Shooters off, a ramp five blocks break), the S arm twisting backwards, the switchbacks belly 10 cm, the fork's
  bridge and pillars, harder gate hits.
- Then build what he chooses, one side chat per job.

## 2. Drawing cost and commit

- Count the drawing cost of each map with everything in it against 50,000 triangles and 15 draw calls. Known: the high course on the biggest
  table is up to 53,000; the double spiral with its trees about 51,900 on a 2.4 x 1.0 m table; the switchbacks at exactly 15 draw calls.
- Commit and push. *(M)*

## 3. Sound design *(M, 2026-12-25)*

Marek in run 5: the sounds need a complete rework (the snore, the belly's gasp and sigh, the ending, and the rest).
- Make a list of every sound effect in the game: what makes it, when it plays, how it should feel (in the "Sleeping giants" style).
- Make a preview of each one he can listen to.
- He gives feedback; remake and listen again, back and forth until he is happy with every one.
- Then put the approved sounds into the game.

## 4. Before the evening with friends *(M, 2026-12-30)*

Marek: these must work before the evening with friends.
- **The mixed reality setup working**: the webcam's mixed view of the players and the game. (Page built 2026-12-31, `webcam.html`; still to do: try it with a real webcam and a headset.)
- **The display working.**
- **A game control page on the PC**, so he can click a menu button for a player instead of telling them which one to press. On it:
  - the game's menus, clickable from the PC;
  - table positioning and table selection;
  - the display;
  - the settings.
  - Rule 1: what is clicked there changes the shared game for everybody, the same as pressing it in a headset.

## 5. Then: an evening with friends (milestone 3)

- A headset run of what was built from the notes, with what run 5 did not reach: two headsets side by side, controllers, the low course,
  "Map features" off, a big table (up to 3 x 1.5 m).
- The webcam page.
- A short how-to on the shared board.
- A last look that everything, the PC view too, is in the "Sleeping giants" style.
- Decide while playing with friends: the screecher's stone damage (25 for now, run 6).
- Merge the branch `tumblekeep` into main, or open a pull request. *(M)*

## Later ideas *(M)*

- Seesaw slab and bare ridge (on the list of fifteen map features, no map has them yet).
- The name: "Tumblekeep" is a working title and will be changed later.

## Decisions that stand *(M, 2026-12-25)*

- Allowed exceptions to "through nothing" (the tests let them pass): on the double spiral a finger brushes one of the hand's own rim stones by
  0.9 mm on the smallest table; on the fork the slight dip on the index finger where it meets the plaza; on the crossing the arm brushes a
  column by up to 4.5 mm at the grass and the two hands touch by 2.2 mm at the greatest height (smallest table), and it brushes a column by
  1.4 mm (2.4 x 0.8 m table, greatest height).
- Left as they are: about 1 in 20 loose blocks can stop a boulder nobody steers; loose blocks fall at normal speed beside the slow boulder;
  on the crossing's smallest table and lowest course a very slow boulder hugging the wall can stop dead ("Leave it": the `referee.test.js`
  test "map features off: even the slowest boulder..." fails because of it).
- Claude's calls from step 2 of the design, all approved: a fixed block let go slowly within 8 cm is put down at its outline; money back only
  until the first let-go; no fixed block on gold; gold keeps clear of the open spots and the crossing's gap; an overgrown hand drops what it
  holds, not paid back.
