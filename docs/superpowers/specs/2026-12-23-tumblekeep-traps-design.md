# Tumblekeep: traps with a button, and how to choose one

**Status** (2026-12-24): built are the button, all three traps (*Swallowed*, *the falling road*, *the chisel*) and the tunnels where a trap is chosen. Tested in Node and looked at in a browser, not on a headset. (M) is what Marek asked for on 2026-12-23; the rest is Claude's proposal.

It replaces the pressure stone that raises a wall (built on 2026-12-23, never committed): "Nobody likes to get stuck".

## What a trap is

- You **buy** it (M: dear: about 150 gold; since 2027-01-01 the mouth is 75) and it stays for the whole match (M). A new match starts without it.
- It goes on **the other player's road**, in one of the marked places: three a road, two where a third makes no sense (M).
- It comes with a **button** (M). A boulder that rolls over the button sets the trap off on itself; so does any fingertip that presses it, and any loose block pushed onto it (M, headset run 5). **The button is there to be avoided** (M).
- The buyer sets the button by hand, **anywhere within 30 cm of the trap, along the road and side to side** (M). Proposal: always before the trap, since a button behind it could never catch the boulder that pressed it.
- **Nobody is ever held still** (M). You get past, save it, or lose the boulder and roll the next one.
- Any boulder sets it off, also the buyer's own if it comes that way. Everybody sees the same trap in the same state (Rule 1): the host runs it.

### Can you get past the button?

The road is 8 cm wide, the boulder 3 cm. It touches the road in one point under its middle, and its middle can be at most 2.5 cm from the middle of the road. The button is a round stone, 5.3 cm across: two thirds of the road (M, headset run 8; built 2026-12-31). It lies anywhere across the road (M). Only the middle of a boulder presses it. One that rides a wall may press it: the older rule, that it just gets past, is dropped (M, run 8).

It is never in the hand and nothing the physics knows: pinched, it slides along the road under the hand, from its trap to 30 cm before it, wherever the hand goes (M, headset run 6).

There is **one kind of button** (M, 2026-12-23: "the person that is placing the button can choose where the button will be placed", how far from the trap and left, middle or right). A bar with an opening and a sliding button were Claude's idea, and Marek does not want them.

Checks to build in: with the button in the middle of the road a boulder that rides a wall gets past it; two buttons on one road are at least 10 cm apart; none on a start pad, a jump, a crossing or behind the barrier.

## The principles

Every trap and every button, now and later, follows these (Claude's proposal, 2026-12-23, after Marek asked for principles before the work was split).

1. **Fair.** There is always a way past the button, and a way to survive the trap once it is pressed. Nobody is ever held still.
2. **Seen first.** From the road you can tell which trap it is, where its button is and how far it reaches, before you get there.
3. **One rhythm.** Press (a clack), a short warning (about half a second; 0.25 s for the mouth, which is further on), the trap acts, and it gets ready again by itself.
4. **One language.** It is made of the road's own stone. Only its light has a colour: that of the side that set it. Flat when it waits, it moves only when set off.
5. **One handling.** 150 gold (the mouth 75), lifted off the stand, set in a ringed place, its button slid to a spot within 30 cm. It stays for the match.
6. **Shared.** The host runs it, everybody sees the same state (Rule 1). Any boulder sets it off.
7. **Keeps its distance.** Traps, buttons and what they reach never overlap on a road.

### How the code is split

Everything is in `apps/tumblekeep/traps/`. `base.js` describes, at its head, the few functions each kind has; the game asks only those and never which kind it is.

| File | What |
|---|---|
| `base.js` | The list of kinds; where a button may lie; the shape of a set trap |
| `mouth.js`, `road.js`, `chisel.js` | One trap each: its state, what it does on the host, its shape, its sounds |
| `buttons.js` | The button |
| `testkit.js`, `*.test.js` | A match with pretend hands for the tests; one test file for each |

## The three traps

### Falling road (2)

1. The button is pressed. Half a second later the road starts to drop out **behind** the boulder, column by column, and the hole runs after it.
2. It runs from the button to 15 cm past the trap's place, so a button further away makes a longer chase. It starts slower than a rolling boulder and ends a little faster: you must push the stick forward, and then take the next bend too fast.
3. Caught: the boulder falls and is lost, as in the hole of a fallen bridge now.
4. After 5 s the columns grind back up, the first one first.

**How:** the road is cut into steps of 3 cm there. A step's floor, walls and columns sink together (they are basalt columns, so it looks natural). The hole itself exists already: the fork's fallen bridges (`hole`, `gone`, the floor boxes taken out of the course). New: the steps, their timing, and drawing those columns as moving pieces instead of a part of the still land.

**As built** (2026-12-24, tested, not on a headset): steps of about 3.5 cm. The wait before the first one falls is about half of the whole chase, so shorter than half a second where the button lies close. The hole reaches the end about when a boulder that nobody pushes would. Measured in 78 cases (every place, map and button distance, a boulder at its own rolling speed): whoever pushes as the button goes down gets away in 77; whoever pushes 0.4 s later in 46, but always when the chase lasts 0.65 s or more; whoever does nothing is caught in 59. A boulder that already comes 10% faster is caught in only 7. After a short chase the push gains 1 cm or less, so no timing can tell that player from one who does nothing: a button close to the trap has to be seen and pushed for early.
Since 2027-01-01 that time is counted from the rim of the button, where a boulder presses it (the bigger button of run 7 was pressed 9 mm earlier, and the hole ran ahead). The ways out of the mouth keep clear of the road before each place, so that its button always has a spot.

### Swallowed (3)

1. The button is pressed. The giant's mouth opens in the middle of the road, at the trap's place: lips 1 cm high, a hole nearly as wide as the road: 3 mm are left at each wall (M, headset run 5; built 2026-12-27). It stays open for 3 s.
2. Past it: round its button, over it fast enough to jump, or wait until it shuts. A slow boulder no longer gets by along a wall.
3. Swallowed: a gulp, and the boulder's light is seen going up inside the rock for 1.5 s. Then it is spat out **30 to 40 cm further up the road**, rolling, in its player's control at once.
4. A mouth swallows the same boulder only once, so nobody goes round in circles.

**As built:** the road's floor stays whole for the physics; the host takes a boulder whose middle passes within 1.8 cm of the mouth's along the road, anywhere across it, slower than 0.8 of a clean run's speed, out of the physics, moves it back up the road just under the floor, and puts it in again. No new state: it is still that side's rolling boulder, only `belly` keeps it out of everything a rolling one does.
It opens 0.25 s after the button. After a swallow it shuts at once, and that boulder no longer presses that button. The way out is 15 to 40 cm further up, 30 where there is room (the S and the crossing on small tables have less). A loose block over the open mouth is eaten. The button lies on the trap until somebody takes it off; Rule 1 lets that be anybody's hand.

### The chisel (5)

1. A stone frame stands over the road, a chisel hanging in it. The button wakes it: it draws itself up and waits for a boulder (6 s, then it sleeps again), works out when that will be under it, and falls so that they meet (M, headset run 5; built 2026-12-27). It is pulled up again at once, so it never blocks the road.
   Eight loose blocks thrown at it, by anybody, break it *(M, 2027-01-01: since it costs 150)*: its `hp` is in the shared state, each throw shows, it works until the last one, and then its place is free (`referee.js` thrownSteps, the same for the ramp and the swinging trunk). The mouth and the falling road lie flat in the road and cannot be broken.
2. Past it: a sudden change of speed as it falls, luck (15% of its falls come too early or too late), or waiting before it until it sleeps. It falls 0.35 s; when the boulder is near already, or only just round a bend, 0.12 s. Measured at every place with several speeds and ways to steer: it hits 81 to 84%, on the double spiral 72%.
3. Hit: the boulder splits into **three small ones** (2 cm across). One stick steers all three. Each has a third of the health and does a third of the damage at the gate.
4. The next boulder is made when the last of the three is gone.

**How:** this is the big one. The game counts on one boulder a side in some 59 places (45 in `referee.js`). Proposal: the first of the three stays "the" boulder everywhere; the other two are extra bodies that get the same push and wear, and when the first is lost the next takes its place. So most of the code stays as it is. Room: the frame is 5 cm high, so it does not fit where another road runs close above (some places on the fork and the spiral). There the place does not take a chisel, and shows it in the hand.

**As built** (2026-12-23, tested, not on a headset): it hits a boulder whose middle is within 1.5 cm of the blade when it lands. The first of the three stays "the" boulder and the next takes its place when it is lost; gold, dew, bridges, millstone, ear and the other traps treat each of the three on its own. A small one wears a fixed block a third as much. The frame is not solid. In the crossing's second place it does not fit on 1.1 x 0.55, 1.2 x 0.6, 1.4 x 1.0 and 1.5 x 1.5 m tables, where the other road's pier is in the way; every road keeps at least one place, and where none is left it is not sold.

## Choosing one: five ways

There will be more traps. Every way below is made of stone, stands on your own ledge beside the shelf, is worked by hand, shows the price, and is seen moving by everybody. Pictures: `apps/tumblekeep/art/concept/selectors.py`.

### 1. The tunnels (Marek's idea)

![Two mossy tunnels with a stand between them](../../../apps/tumblekeep/art/selector-1.jpg)

Traps ride out of one tunnel, up onto the stand, and into the other (M). Flick it: it spins on with the speed of your hand and snaps to a trap (M). Lift the trap off the stand to buy it.

**As built** (2026-12-23): `models/tunnels.glb`, `carousel.js`, `selector.js`, `selector-draw.js`. The model had a ring at the foot of the stand to choose the kind of button; there is only one kind, so Marek had it taken off (2026-12-23). He likes the rest as it is: do not change its shape. Since headset run 6 (M; built 2026-12-30) the stones of each arch are one body, and the tunnels stand on the same surface as the hand, the stick and the blocks, equally high, in one look and one model. Beside it, at the free end of the ledge, a small slate says in two short sentences what the thing on the stand does (M, headset run 5; built 2026-12-27: `logic.js` words, `stand.js`).

### 2. The turning column

![A stone column with two rings of carved signs, a trap on top](../../../apps/tumblekeep/art/selector-2.jpg)

Two rings with carved signs, turned like a lock: the upper one the trap, the lower one the button. What stands on top is what you get.

### 3. The mixing bowl

![A stone bowl between two groups of carved pebbles](../../../apps/tumblekeep/art/selector-3.jpg)

Every trap and every button is a pebble with a sign. Drop one of each into the bowl, and the finished trap rises out of the water.

### 4. The opening hill

![A mossy hill lifted up, with three round floors of traps under it](../../../apps/tumblekeep/art/selector-4.jpg)

A mossy hill you pull up by its top. Round floors with everything on them come up out of the ground; each floor turns. Push it down and it is a hill again.

### 5. The giant's hand

![A giant's stone hand holding out a trap](../../../apps/tumblekeep/art/selector-5.jpg)

A giant's hand holds one trap out to you. Swipe over it: it closes, and opens with the next.

| | Sees at once | Also picks the button | With 15 traps | Room |
|---|---|---|---|---|
| 1 Tunnels | 3 | needs a ring round the stand | good: a harder flick goes further | wide |
| 2 Column | 1, and signs | yes | signs get small | least |
| 3 Bowl | all, as signs | yes | needs a second tray of pebbles | wide |
| 4 Hill | all | a floor of its own | best | high |
| 5 Hand | 1 | buttons lie beside it | slow: one by one | middle |

**Chosen: 1, the tunnels** (M). They hide where things come from and go to, so new traps cost no room, and a flick feels good. There is only one button, so nothing on them chooses one.

## Order of work

Each step is tested and looked at in the browser. The headset comes once there is more to try (Marek, 2026-12-23).

1. **The button:** the round one, set by hand within 30 cm on the other side's road, with the outline of where it may go. The wall and its slab go; buying, carrying, paying back and the marked places stay as they are now.
2. **Swallowed:** the smallest trap, and it proves the whole chain.
3. **The selector** Marek chooses, with that one trap and the shelf's blocks.
4. **Falling road** and **the chisel**: at the same time, each in its own files.
5. **Put together:** all of them on the selector, looked at together, then the headset.

## Open points

- Selector 1, the tunnels, is chosen (M, 2026-12-23).
- How many traps a side may have: proposal, one in each place, so two or three on a road.
- Whether the button may be moved again after it is set: proposal, no.
- The prices, times and lengths above are first guesses, to be changed on the headset.
