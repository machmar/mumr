# Tumblekeep: notes from headset run 5 (2026-12-25)

Marek's remarks while testing, written down as he said them (by voice, so a word may be misheard). **Nothing here is built yet**: we go through
them together after the run, and only what he says yes to gets made.

## Everywhere

(The first note, about seeing under the floor, is scrapped: the floor works, the headset was wrongly calibrated.)

## Switchbacks

1. **The belly's waking is easy to miss.** "I haven't seen him gasp, to be honest. But I also wasn't looking. So I guess it's not that
   apparent."
   - From the log: at 21:02:53 a boulder did land crooked and the belly rose. So it works, but nothing drew his eye to it: the gasp and the
     rising hill should be easier to notice.
   - The gasp is only a sound (the giant itself does not move). Marek: "Leave that for the redesign": the sound design step.
   - **Decided (M):** left for the sound design.
2. **The belly should rise twice as high.** "Make the belly actually rise. You said it's 5 centimetres. Make it rise 10 centimetres."
   - Meaning: the hill after a crooked landing about 10 cm high on a 1.4 m table instead of about 5 (today 20% of the belly's length;
     half that on a low course). The 15 s it stays up are good.
   - **Decided (M):** yes, 10 cm.
   - **Built 2026-12-27:** 10 cm on a 1.4 m table, half that on a low course. A boulder nobody steers still gets over it, in 1 to 2 s; the host helps it up, unless the stick is pulled back. Not on a headset yet.
3. **The owl pedestal on the belly should rise with it.** "When the belly rises, the place where the owl stands needs to move with the
   belly."
   - Meaning: an owl pedestal that stands on or beside the belly stays where it is while the belly lifts; it (and an owl on it) should ride
     up and down with the belly.
   - **Decided (M):** yes.
   - **Built 2026-12-27:** each side has one pedestal on the other side's belly; it, its owl and what lies on it ride up and down with the road, for everybody. Not on a headset yet.

## Fork

1. **More pillars where the hands held the plaza.** The pillar does rise and sink, "but there should be more in front, where they were
   holding it. As they clear that part, a few pillars should rise right there, so they take over the task of holding it up."
   - Meaning: when a hand lets go of the plaza, a few pillars rise right where its fingers held it (at the front), not only the one under
     its half, so you can see the plaza being held up where the hand was.
   - **Decided (M):** yes.
   - **Built 2026-12-27:** four slim pillars a side at the front edge, each where the fingers held it, rise one after another as the hand clears them. One draw call and 128 triangles more. Not on a headset yet.
2. **Loose blocks are glitchy on the turning runes.** "It works to a point. A block or a boulder that gets stuck on there is carried along.
   But the movable blocks are super glitchy on there."
   - Meaning: stopped boulders and fixed blocks ride round fine; loose blocks on the turning round jitter or jump instead of riding smoothly.
   - **Decided (M):** yes, fix it.
   - **Built 2026-12-27:** they lost their hold on the thin floor where other stone lies close under it (so on other maps too), and the wall's corners threw them; both are mended. Not on a headset yet.
3. **The bridge cracks even when a boulder takes the long road.** "It does fall on the third, but it also takes damage when someone takes the
   long road."
   - Meaning: only a boulder that actually rolls over the bridge should crack it; one that goes the long way round should leave it alone. (A
     fault: the crack is counted for a boulder that never crossed it.)
   - **Decided (M):** yes, fix it.
   - **Built 2026-12-27:** only a boulder that rolled over the bridge cracks it. Not on a headset yet.
4. **The bridge's stones in any order, only not the keystone first.** "The bridge should be built up in any order, other than the middle
   piece, the keystone, being placed in first."
   - Meaning: today the keystone must go in last. Instead the stones may go back in any order; the only one refused is the keystone as the
     very first. "It can be placed second, at any point": from the second stone on, the keystone may go in whenever.
   - **Decided (M):** yes.
   - **Built 2026-12-27:** as decided. Not on a headset yet.

## The giant's hand

1. **The S: no blowing.** "The blowing doesn't happen. He brings it to his face, and just dust falls on his face, but there's no blowing."
   - Meaning: at the end of making the boulder the hand lifts it to the giant's face and dust falls, but nothing shows the giant blowing
     the dust off (no puff of breath sending it away). The rest of the making looks pretty good.
   - **Decided (M):** yes, a visible puff of breath.
   - **Built 2026-12-27:** soft white puffs leave the giant's mouth for 0.9 s, part round the boulder and carry its dust up and away; no more falling flecks there (`apps/tumblekeep/art/making-close.jpg`). Only on the S:
     on the other maps no hand holds the boulder over the giant's mouth, so their dust is as before. Not on a headset yet.
2. **The S: the arm twists the wrong way.** It does feel like the giant's own hand, but: "When it's making the ball it's in the correct
   rotation. But I think it is backwards: since the beginning it just bends and twists in the wrong way. The final movement after he throws it
   and puts his hand down is good, bending and turned the correct way. But the movements before, he's twisting his hand in the other
   direction than is natural." (He expects this one to be a bit more complicated.) Checked again: "No, he doesn't do a full rotation. But for
   many of the things, like when he's making the ball, when he's blowing on it and when he's throwing it, I think if the arm was rotated
   180 degrees around, it would make more sense. Just take a look at it. It looks backwards."
   - Meaning: while making the boulder, blowing and throwing, the arm looks turned half round about its own length (180 degrees), so it bends
     backwards to how a real arm would. Only the last move, putting the hand back down, looks natural. To look at after the run.
   - **Decided (M):** yes, turn the arm half round so it bends naturally while making, blowing and throwing.
   - **Built 2026-12-27:** the upper arm lay 80 to 90 degrees off while making and 120 to 140 degrees off while throwing. Now the elbow bends the way its skin says from the first move to the throw, and forearm and wrist
     stay within what a real right arm can do (a test measures it on every table size). The hand stands more upright while it kneads; the last move keeps the turn it had. Not on a headset yet.

## Blocks

1. **A fixed block breaks way too easily.** (20:48, the S) "I don't know what happened now, but the block broke way too easily."
   - From the log: at 20:47:51 blue broke a fixed block at the first hit, and at 20:48:02 orange did too; each boulder then went on to the
     gate. That is today's rule (a boulder at full speed breaks the first fixed block in one hit), so it's the rule that feels too weak, not a fault.
   - Then: "The debris is good. But they are way too fragile." (How the broken block looks is fine; only how easily it breaks is wrong.)
   - And: "They break way too early. I don't think that's correct." Where it comes from: his note from the third run (design doc: "above
     some speed a block breaks at the first hit") was built with that speed set to a clear roll down the whole course (`referee.js`,
     `WEAR.BREAK: 1`). Since nearly every boulder rolls the whole way, nearly every one breaks a block at the first hit. The speed was
     meant to be higher.
   - How it should be: "When you're going really full speed (what I was going wasn't full speed at all), when you're going really fast
     and you hit the rock, you break it, but you bounce off it." So only a really fast boulder breaks a fixed block at the first hit, and
     even then it bounces back off it instead of ploughing on (today it keeps half its speed and goes on).
   - The faces "look good when broken". Judging them whole is hard while they break so soon.
   - **Decided (M):** three speeds. Really fast: it breaks the block at the first hit and ploughs on, slowed down. A bit slower (still really
     fast): it breaks the block at the first hit and bounces back off it. Anything slower: it wears the block over several hits, as
     blocks should break (no first-hit break). The two top speeds are much higher than today's "a clear roll down the whole course".
   - **Built 2026-12-25:** in the speed of a clear roll down the whole course (u): from 3 u (a flick of about 52 cm that arrives without a stop) it breaks the block and ploughs on at half speed; from 2.2 u (about 42 cm) it breaks it and
     bounces back; slower, a hit takes at most 45 of the block's 100, so at least three hits. Starting values, to be tuned on the headset (`referee.js` WEAR).
2. **A fixed block dropped badly gives the money back.** "Change the rules: if you drop a permanent block badly, it should just give you back
   the money."
   - Meaning: today a fixed block that comes down where none may stand, or misses the course, crumbles and its 25 gold is gone. Instead it
     should crumble (or vanish) and the gold go back to its owner.
   - **Decided (M):** yes.
   - **Built 2026-12-25:** it still crumbles, and its 25 gold comes back. (One that touches a barrier before a gate still bursts there and its gold is gone, as before.)
3. **A thrown fixed block takes root where it lands.** "If a permanent block is thrown, it shouldn't just be taken as a bad placement. It
   should just freeze where it landed. If it lands on a path, then wherever it lands it should just be built there, if it's legal to build
   there."
   - Meaning: a thrown fixed block that comes down on a lane where blocks may stand roots right there, as if placed. (The rules already say
     this, so in the game a throw seems to count as a bad placement instead: to look into.) Where it may not stand, note 2 above: its gold back.
   - From the log: at 21:07:40, 21:07:43 and 21:07:46 three fixed blocks in a row were judged "missed the course" (on the double spiral, by the hollow tree). If they
     came down on a path, the check that they landed on the course is wrong.
   - Marek: "Those three fixed blocks I threw all landed pretty much on a path, but they just got destroyed instead of being placed where
     they landed." So it is a fault: blocks that land on a path are judged as missing the course.
   - **Decided (M):** yes: find and fix why they count as a miss.
   - **Built 2026-12-25:** the landing check was right; most likely the blocks were refused (told from the log's times and places, not proven for those three). The hollow tree's no-build zone reached well past its wood, a fifth to nearly half of the test throws near a tree came down in it, and the log called that "missed
     the course" too. The zone now ends at the wood (note 4), a block that comes to rest leaning on the road's wall counts as landed, and the board and the log say why one may not stand. Still refused: the piece of road between
     the two limbs of the "left or right" tree, where no boulder comes.
4. **Fixed blocks right in front of the hollow tree.** "Permanent block placed near the log: you should be able to place it right in front of
   the log, like at its outlet."
   - Meaning: on the double spiral no block may stand in a tree or right at its ends today. Marek wants a fixed block to be allowed right in
     front of the tree's ends, where a boulder comes out.
   - **Decided (M):** yes.
   - **Built 2026-12-25:** 8 mm from the wood at every end; one let go a little too near is moved out in front. A boulder shut in by one can ram its way out (tried at five of the six ends, 9 to 39 s; at the sixth, on the "left or right" tree, it came out at the other end).

## Gold

1. **Bigger trails as it falls.** "Gold is good altogether. The trails could be a bit bigger as they fall. I barely notice them. They can be
   thicker and more visible, and stay for a bit longer, about 2 or 3 times longer. Also, I'd imagine them to be like smoke. Not just a line."
   - Meaning: the streak a nugget leaves while it comes down: thicker, easier to see, lasting 2 to 3 times as long, and looking like a trail
     of smoke. Everything else about gold is good (four on a lane is fine, it's worth steering for).
   - **Decided (M):** yes, on all maps.
   - **Built 2026-12-27:** golden smoke (`gold.js`): a few centimetres wide, it curls and spreads, and is gone about 1.7 s after the nugget passed (the whole trail is there two to three times as long as the fall). On every map, no draw call more. Not on a headset yet.

## Moss hands

1. **The moss hides behind the real hand.** The moss does grow and the hand can't take anything, but: "This will need an engine change. When
   it grows over, the cutout needs to turn off. And ideally somehow dynamically."
   - Meaning: the engine keeps your real hand in front of everything (a cutout in the picture where the hand is), so the moss only shows where
     it is thicker than the hand. While a hand is overgrown, that hand's cutout should switch off, so the moss is seen covering it. An
     engine change (the hand cutout, per hand, switched off by the app). "Dynamically": ideally not all at once but as the moss spreads,
     the cutout giving way where the moss covers the hand and coming back as it wears off.
   - **Decided (M):** yes (engine change).
   - **Built 2026-12-27:** each part of the hand's cutout goes off once the moss there is about as thick as the hand, and comes back as it wears off. The coloured
     ghost fingers of that hand fade with it, on every headset. For any app: `app.coverHand` (`docs/GUIDE.md`). Not tried on a headset yet.
2. **The moss doesn't bend with the fingers.** "The moss doesn't bend with my fingers. It should move with my hand."
   - Meaning: the moss is one stiff shape; it should follow each finger as it bends, like a glove of moss on the tracked hand. (Today it is built on purpose to keep the shape the fingers had when it grew, turning only
     with the wrist: a test in `referee.test.js` says so.)
   - **Decided (M):** yes, it bends with the fingers like a glove.
   - **Built 2026-12-27:** the moss is worked out from the tracked joints every frame, the same on every page (`moss.js`). It runs from the palm to the fingertips in about
     0.9 s, and wears off from the fingertips back in the last 0.9 s (to tune on the headset). A controller gets a ball of moss. Not tried on a headset yet.

## Gates

1. **A very fast hit should take most of a gate.** "Review the maximum damage you can do to a gate. If you launch the ball over the straight
   road at a really high speed, with no stop, pulling back about 50 to 60 cm, and it reaches the gate at that speed, it should take about
   70% of the gate's health at once."
   - Meaning: the hardest hits should do far more than now. In the server log, gate hits top out at about 50 of a gate's 100 (most are 20
     to 40). A flick of 50 to 60 cm that arrives at full speed should take about 70.
   - **Decided (M):** yes, about 70; weaker hits scaled down from that.
   - **Built 2026-12-27:** a whole boulder at 3 u (a flick of about 50 cm that meets nothing) takes 70; one that rolls down by itself takes 24 to 39, as before, so about three still break a gate. A full knock on the way takes
     42 of the boulder's health, and then the same flick takes about 41. One hit never takes a whole gate.
2. **The gate's eye could follow more clearly.** It does follow the boulder: "I see that. But I think it could be a bit more pronounced."
   - Meaning: the eye's turning after the nearest boulder should be bigger or clearer, so it catches the eye.
   - **Decided (M):** the eye moves about twice as far; it is fine if the glowing ring round it goes partly outside its window.
   - **Built 2026-12-27:** twice as far (3.8 mm), and twice as quick, so it keeps up. Not on a headset yet.

## The boulder's wear

1. **The boulder wears far too slowly.** (20:53, the S, after placing blocks to knock it against) "It doesn't break nearly fast enough. Needs
   to be much faster. Like the breaking needs to be much faster." (heard as "braking": he means the boulder breaking down) "I can't even really test the breaking": it wears so slowly that the lights,
   cracks and chips could not be judged in this run.
   - Meaning: hard knocks (into blocks, walls) should take the boulder's health, its band lights and cracks, much sooner than now.
   - **Decided (M):** about three times as fast to start with, tuned on the headset.
   - **Built 2026-12-25:** three times as fast: a full knock takes 42 of 100 health (was 14), so three finish a boulder. The three small ones of a split boulder wear as before.
2. **The lights should be two solid lines, not bands.** "I said that I didn't want the lights to be in separate bands that turn off one after
   another. I wanted it to be two solid lines that kind of crack apart and just turn off."
   - Meaning: the boulder's glow is two unbroken lines around it. As it wears they crack apart and go dark, instead of ten sections going out
     one by one. (He had said so before; what was built is the sections.)
   - **Decided (M):** yes.
   - **Built 2026-12-25:** two solid lines that crack at jagged places; the dark spreads from the cracks until nothing shines (`apps/tumblekeep/art/boulder-lines.jpg`). The ring on the side displays cracks the same way.
3. **The boulder just disappeared, with most lights on and no cracks.** (20:54) "I guess it died, but it had most of the lights still on and
   no cracks."
   - From the log: at 20:54:05 the orange boulder was taken away as **stuck**, at 46% of its lane, 3 cm off it. It did not wear out: the
     game removes a boulder that stops for too long. On the S, 46% of the lane is about where the new valley is, where a slow boulder is
     meant to sit until it is pushed out with the stick, so the stuck rule may be taking boulders out of the valley.
   - It was in the valley. Marek: "The stuck rule isn't really needed. The boulder can be stuck for as long as it wants to. Put that limit at
     about 5 minutes. Or 3 minutes." So a stopped boulder is taken away only after 3 to 5 minutes.
   - **Decided (M):** 3 minutes.
   - **Built 2026-12-25:** 3 minutes, on every map.

## The trap carousel

1. **Say what each one does.** "When you're scrolling through the obstacles in the carousel, there should be a bit of text somewhere near it
   that says simply, in about two sentences, what it does."
   - Meaning: next to the carousel, a short text for whatever is on the stand (trap, trunk, moss bed, ramp, owl): what it does, in two plain
     sentences, changing as the row turns.
   - **Decided (M):** yes.
   - **Built 2026-12-27:** a small slate at the free end of the ledge, one a side, with a name and two short sentences; it changes as the row turns, for everybody (`apps/tumblekeep/art/selector-words.jpg`). Not on a headset yet.
2. **The trap's button pressed by a finger or a loose block too.** "The push button that you push by rolling on it should also be
   pressable by a finger, and by a not-fixed block."
   - Meaning: today only a boulder rolling over the button sets the trap off. A fingertip pressing it, or a loose block pushed onto it, should
     set it off too.
   - **Decided (M):** yes.
   - **Built 2026-12-27:** any fingertip and any loose block presses it, whoever's. A hand that holds something or is overgrown does not. Not on a headset yet.
3. **The mouth as wide as the road.** "Make the mouth trap as wide as the track, with just tiny slivers on the side."
   - Meaning: the swallowing mouth should open across nearly the whole width of the road, leaving only a thin strip along each wall to
     sneak past (today a boulder gets by along a wall more easily).
   - **Decided (M):** yes.
   - **Built 2026-12-27:** a strip of 3 mm is left at each wall, too thin for a slow boulder to sneak along: past it one goes round the button, over it fast, or waits until it shuts. Not on a headset yet.
4. **Bigger buttons.** "Make the buttons bigger. Right now they cover half the track. Make them cover three fourths of the track."
   - Meaning: a trap's button should be about 3/4 of the road's width instead of about half, so it is harder to steer round (there must
     still be a way past it).
   - **Decided (M):** yes.
   - **Built 2026-12-27:** a flat oval stone, 6 of the road's 8 cm wide. It always lies against one wall, and the other side is free; in a bend that is always the outer side, because along the inner one no boulder got past. Not on a headset yet.
5. **The chisel is far too easy to avoid.** "The chisel is way too easy to avoid."
   - Meaning: it lands 0.6 s after the button and is pulled up at once, and boulders get past it too easily. It should hit far more often
     (how: wider, longer down, or timed better; to work out after the run).
   - **Decided (M):** the button wakes the chisel; it then waits for the boulder to come close and times its fall to hit it: it works out
     when the boulder will be under
     it and comes down then. It hits about 80% of the time (a sudden change of speed, or luck, gets past it).
   - **Built 2026-12-27:** as decided. It falls in 0.35 s (0.12 s if the boulder is already near or just round a bend) and sleeps again after 6 s without one. Over every map, place and several speeds it hit 81 to 84%, on the double spiral, with its sharp corners, 72%. Not on a headset yet.
6. **The ramp can be broken: five thrown blocks.** The ramp stays for the whole match today. "If the ramp is hit with five thrown blocks
   (loose blocks), it breaks." (He first said three, then five.)
   - Meaning: like the sleeper owl, the ramp gets a way to fight it: five hits with thrown loose blocks break it.
   - "And it should be showing, right from the first stone": each hit visibly damages the ramp, starting with the first (cracks, chips),
     so you can see it is getting weaker.
   - **Decided (M):** yes, five thrown loose blocks. The first already marks it, and each one after breaks it more, step by step.
   - **Built 2026-12-27:** as decided (`apps/tumblekeep/art/ramp-worn.jpg`). Anybody's block counts, faster than 0.8 m/s (dropped from about 3 cm or more). Broken, nothing stays and its place is free. Not on a headset yet.

## Owls

1. **The screecher does too little damage.** "It's okay. The one that throws one ball doesn't do enough damage, I think."
   - Meaning: the screecher's big stone (15 health and a shove now) should hurt more. The sleeper is okay. (Its aim is okay: he said so after asking.)
   - **Decided (M):** 25 instead of 15, tuned on the headset.
   - **Built 2026-12-27:** 25 to start with. Not on a headset yet.
2. **Shooters off: the owls leave the carousel.** "If shooters are disabled, they don't even show up in the carousel. Right now they are
   still there, but they're black, and I don't really like that. They should just not show up in the carousel at all."
   - Meaning: with Shooters off, the two owls are taken out of the row entirely (the row is shorter), instead of riding round dark.
   - **Decided (M):** yes.
   - **Built 2026-12-27:** they are out of the row; if one stood on the stand, the ramp takes its place. Not on a headset yet.

## Picture rate

1. **There is a stutter.** (20:35, just after going into the game.) The headset logs its picture rate every 5 s (`xr: N pictures/s of 72`
   in the server log). Still on the setup screen, no match yet: about 71 of 72 at 20:30, then 58 to 68 from 20:31 on (once 37 at 20:31:11),
   and 61 to 63 at 20:35 to 20:36, with a few late pictures each time.
   - Marek: "All the maps started the same, and it seems like a performance issue, really." The stutter is on every map, from the start:
     the headset can't draw fast enough, not one map's or one moment's fault.
   - **Decided (M):** first measure on the headset what takes the time (drawing, or the game's own work), then fix the biggest cost first.
   - Built 2026-12-27, the measuring only: the `xr: N pictures/s` line now also says what a picture costs (the page's work, the game's part in it, the draw
     call, the slowest one) and how many draws and triangles both eyes take. The headset's browser cannot time the graphics chip, so that part is what is left over.
   - Found so far (not fixed): the rate went from 72 to 62 in the seconds the virtual table was put there, and stayed there on every map, in and out of a match.
     On the PC a map with everything round it takes 55 to 62 draws an eye and 54,000 to 70,000 triangles (setup screen), against 9 draws without the game.
     Only 12 to 18 of the draws are the land; the rest are small things (carousel 8, displays 5, virtual table 5, tray blocks 4, sticks 4). The page works out
     both boulders' patterns anew every frame for the side displays, and the barrier's shimmer is drawn twice.
   - Measured on the headset 2026-12-27 (2 minutes, the S; page + draw call = our own work a picture, draws and triangles of both eyes):

     | | Pictures/s | Page | Draw call | Draws | Triangles |
     |---|---|---|---|---|---|
     | No table | 71 to 72 | 1.5 ms | 1.7 ms | 12 to 18 | 14,000 to 23,000 |
     | Table, normal distance | 64 to 66 | 1.9 to 2.3 ms | 4.8 to 5.1 ms | 99 to 106 | 155,000 |
     | Leaning in | 65 to 66 | 1.9 ms | 4.7 to 4.8 ms | 92 to 96 | 149,000 to 153,000 |
     | Back to it | 71 | 1.7 ms | 2.8 to 2.9 ms | 38 | 55,000 |
     | Match | 65 to 68 | 1.6 to 2.0 ms | 4.3 to 4.8 ms | 99 to 110 | 155,000 |

     Leaning in costs nothing more, so it is not the filling of the picture. Handing over the draws is the biggest part of our own work and follows their number.
     Draws and triangles went up and down together here, so this run alone does not part them; in run 4 some 75,000 triangles more cost only about 0.5 ms.
     First to fix, when Marek says so: fewer draws. (The host had no hands and no line-up in this run, so it is not quite like run 5, which had 61.)
   - Built 2026-12-27: the small things are joined on each page from the same shared data (Rule 1), nothing looks different. The virtual table is one mesh (was 5), all
     five displays one with a bone each (5), both sides' tray blocks one a kind (4 to 2), both sides' trunk, moss bed, owl and ramp on the stands one a kind (up to 6),
     the ledges with the traps on them (2 to 1), the sticks (4 to 2); the barrier's shimmer is drawn once; empty meshes not at all. Seen from over the table in a match, an eye, the game
     only: S 45 to 28, crossing 46 to 29, switchbacks 48 to 31, spiral 50 to 33, fork 52 to 35. The draw call takes about 28% less time on the PC.
     Not joined: the map itself, and the blocks that players place (one draw or more each). Not tried on a headset.
   - Marek, same run: no boulder was made in the match. Not to be looked into now. The host's log has the match from 18:04:43 and both boulders "ready" by 18:05:27.
     Seen in passing: the headset was not lined up in that run (no "tumble from host" line), and a page that is not lined up takes no moving things from the host
     (`engine/client/body.js`, `sharing()`), so it could not show them. Nothing on the headset says so. Not fixed.
