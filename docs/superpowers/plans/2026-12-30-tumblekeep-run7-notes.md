# Tumblekeep: notes from headset run 7 (2026-12-30)

Marek's remarks during the run, as he wrote them in the checklist. Nothing here is built yet.
He ran it alone. Everything else in the checklist was fine: the picture rate, the new stand, the button's handling, and one match on each map.

## Picture rate

Fine: "Performance is good and it looks the same." The log said 68 to 70 pictures/s while playing (run 6: 59 to 60), with the draw call at about 3.1 ms (was 4.7), 40 to 54 draws (was 78), and 71k to 157k triangles.

## The trap button

1. Too small. In his words: "this sucks man, make it as big so that it can be barely snuck pas if its placed exactly in the middle. This is extremely small, dumbass, be ashamed."
2. On "Button in the middle of the road: a boulder riding along a wall gets past it": "you suck man, understand properly, as I wrote before."
   What he means: make the button as big as possible, so that a boulder riding a wall only just gets past it when it lies in the middle. A boulder presses it when the boulder's middle comes over it. The road is 8 cm wide and the boulder 3 cm, so a wall rider's middle is about 2.5 cm from the road's middle. That allows a button about 4.5 cm across, not 2.8 cm.

   **Built 2026-12-31:** the button is 5.3 cm across, two thirds of the road (Marek in run 8; it was 4 cm on 2026-12-30, 2.8 cm before). A boulder that rides a wall may press it now.
   - It still lies fully on the road, so its middle goes to 1.3 cm off the road's.
   - Open: the first trap place has no room for this button on the S at 1.4 x 0.7 m and the crossing at 1.1 x 0.55 m, at course heights 0.5 and 1. (On the S at height 0.5 that was already so with 4 cm.)

## Switchbacks belly

1. In his words: "You're faking the physics, why. Why is it so stuck to the road. I'd imagine a really quick boulder to jump up or something. Make it proper dumbass."
   None of the four belly checks were ticked.
   - **What was fake:** the creep that pushed every boulder over; the full weight on the way up (14 times a boulder's usual pull); the same full weight whenever a boulder came off the road, also on the way
     down; the drop's landing pull, which still reached the foot of the hill, up to three times full weight; a hard-flicked boulder being held to the road; and walls giving back speed on the way down.
     Together they kept even the fastest boulder within 1.5 cm of the road.
   - **Built 2026-12-30:** all of that is gone on the risen belly, and in the air until the boulder touches something. Only the physics moves it, on its usual light pull; the stick works as everywhere.
     A fast boulder jumps off the top. A slow one goes up as far as its speed carries it, rolls back, rocks at the foot, and goes on when the belly sinks. The hill itself still costs no health.
     Three things had to go with it: a boulder in the air is lost only where it comes down, not as soon as it is beside the road; rolling back between the landing stones does not wake the giant again;
     and a boulder let go with the stick no longer falls asleep on the slope.
   - **Measured** (100 shots, five course sizes, flicks of 4 to 32 cm, half of them with the stick held forward, belly up): 22 reached the gate, 72 were lost, 6 were still on the course after 30 s. 33 flew off the table, on average
     about 85 cm past its edge, at most 2.1 m. Half of them jumped 20 cm or higher, at most 59 cm. The same 100 shots over a sleeping belly: all 100 reached the gate.
   - **Decided by Marek, 2026-12-30: "Keep it floaty"; changed in run 8 to fall faster ("It is supposed to get heavy"), and built.** With "floaty" a boulder was pulled down 14 times more lightly than a real one, in the air too, so it floats far. What is built now: with 0.3 of real gravity while it is in the air
     (what a blasted boulder has already), the same 100 shots: 81 reached the gate, 13 were lost, 2 flew off the table, and jumps went up to 18 cm. Not on a headset yet.
