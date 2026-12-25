# Tumblekeep: what is left (side plan, 2026-12-25)

Written as if the giant's hand is done on all five maps. *(M)* = needs Marek's word or his eyes. Each job goes to its own side chat.
Rearranged on 2026-12-25 *(M)*: everything that still has to be built comes before the next headset run.

## 1. Check everything together, then commit (a safe point to build on)

- Run the whole test suite.
- Play every map in the browser: both sides, a few table sizes and heights, a whole match with pretend hands.
- Bring README, STYLE.md and the design document in line with what is built. Remove the last traces of the rejected hand that made a heap on the pad.
- Remove the Windows folder path (it contains his user name) from `extras.blend`, `ramp.blend` and `kit.blend`.
- Privacy check of the whole change: no IP addresses, user names or tokens. `art/refs/` stays out of git.
- Commit in a few pieces and push. *(M: only on his word.)*
- Desktop PC: delete the 21 finished chat folders *(M: waiting for his yes)*. Make `desk.py` stop copying `models/tmp` (about 1 GB) on every run.

## 2. Small fixes the chats left open

Marek's answers, 2026-12-25. Nothing is built until he says so.

To fix:
- The S: when the giant falls to stones at the end, the stones still have the old thumb, on the wrong side. Remake them from the new giant. *(M: "okay fair")*
- Fork: the owl pedestal beside the plaza stands 11 to 24 mm inside the giant's thumb (both sides). Move it clear of the hand, its movement included, with a clear shot at the road (a task card is waiting).
- Fork: the plaza's flat corners beside the millstone can still hold a boulder nobody steers. Fill each corner with a gentle slope of stone, highest at the wall, so a boulder there rolls back onto the millstone or the road; blocks can still stand on it. *(M, 2026-12-25: "a good solution", no pictures needed first, built with best judgement.)*

Allowed exceptions *(M: "make an exception")*: the tests and the rule "through nothing" let these pass.
- Double spiral: a finger brushes one of the hand's own rim stones by 0.9 mm on the smallest table.
- Fork: the slight dip on the index finger where it meets the plaza.

Left as they are *(M)*:
- About 1 in 20 loose blocks can stop a boulder nobody steers: ignored.
- Loose blocks fall at normal speed beside the slow boulder: known, and fine.

## 3. The "Shooters" setting

- Off means no owl to buy and the pedestals closed. The last missing setting.

## 4. The map features never built

They change roads Marek approved and that are modelled in Blender, so for each: pictures first, his OK, then build. One chat per map, side by side. *(M)*
- The S: valley, banked bends.
- Switchbacks: big drop, breathing belly.
- Double spiral: hollow log.
- Seesaw slab and bare ridge are on the list of fifteen, but no map has them: give them a map or drop them. *(M)*

## 5. Check everything together again

- Whole test suite, every map in the browser, as in 1.
- Count the drawing cost of each map with everything in it against 50,000 triangles and 15 draw calls. The high course on the biggest table is already at up to 53,000.
- Commit and push. *(M)*
- Restart the headset server, only while Marek is away.

## 6. Headset run 5 *(M)*

Everything since 2026-12-23 at once:
- Gold from the sky, moss hands, the boulder's failing light and cracks.
- The block faces, traps and the tunnel carousel, trunk, moss bed, ramp, owls.
- The living giants and the giant's hand on all five maps, and the new map features.
- Picture rate with all of it.
- Sounds nobody has heard yet: the giant's heartbeat, the owls.
- To tune there: the ramp's health cost, the owls' numbers, prices.
- Also: two headsets side by side see the same thing.

## 7. After the headset: an evening with friends (milestone 3)

- Fix and tune what run 5 shows.
- The webcam page.
- A short how-to on the shared board.
- A last look that everything, the PC view too, is in the "Sleeping giants" style.
- Merge the branch `tumblekeep` into main, or open a pull request. *(M)*

## Calls still waiting for Marek

- "Tumblekeep" is still a working title.
- Claude's calls from step 2 of the design (a fixed block put down within 8 cm, money back only until the first let-go, and so on), listed in the design document.
