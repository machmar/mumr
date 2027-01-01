# Tumblekeep's look: Sleeping giants

**Marek chose this on 2026-12-19 as the default for everything in Tumblekeep.** Anything new that a player sees or hears (a map, a piece, a
board, an effect, a sound, the PC view, the webcam page) is designed from this page. If it needs something this page does not cover, design
it to fit, show Marek a picture, and add it here once he agrees.

He chose the theme from the pictures below. The details on this page were written by Claude to match them: follow them by default, and change
them when Marek says so.

It covers Tumblekeep only. The engine's shared menus (the wrist menu, the wrist card) keep their own plain design, and other apps have theirs.

**The idea in one line:** two huge stone giants have slept so long that forests grow on them, and the boulders roll along the cliffs between them.

| The whole map | The giant | The gate |
|---|---|---|
| ![The S map between two sleeping giants](art/whole-map.jpg) | ![A giant's face with a moss beard](art/giant.jpg) | ![The stone gate with its eye](art/gate.jpg) |

These are concept pictures of the S map, made from its real paths and heights. They show the look, not finished models. The scene that made
them is `art/concept/giants.py`; its materials and shapes are a good starting point for the real models.

## What the gates protect

(Marek, 2026-12-19.) **Each side guards the life of its own giant.** The giant sleeps with its life, a glowing stone in its side's colour,
inside its head, and its ear is the way in. The gate closes the way to the ear.

| From behind the gate to the ear | Inside the head |
|---|---|
| ![A boulder on the short track behind a broken gate, rolling at the giant's ear](art/ear.jpg) | ![The head cut open: the ear, the hollow and the glowing stone](art/inside.jpg) |

1. The gate stands where `course.js` puts it. Behind it a **short track** curves to the giant's **ear**, which lies off to the side.
2. While the gate holds, the life's glow shows in the ear and through the eye on the gate. It beats like a slow heart, faster as the gate weakens.
3. When the gate breaks, the doors fall, and the boulder that broke them goes on **in its player's control**. They may roll into the ear, or wait.
4. When a boulder goes into the ear it hits the life stone, and the stone shatters. Light bursts from the giant's eyes, mouth and ears, all of that side's runes go dark one after another from the gate
   outward, and the giant cracks and settles into a plain hill of rocks. That is the end of the match. **Again** puts it back together.

So the match is won in the ear, not at the gate (Marek, 2026-12-20). The rules are in the design doc, "Gameplay, revised 2026-12-20".
The ending (4) is built since 2026-12-23 (`ending.js`, `wake.js`; seven seconds; not seen on a headset yet): the life breaks, the eyes open and burn, glowing cracks run from the ear over the whole giant, its lines go dark, and it falls into
a hill of rocks about half as high (5 to 8 cm at its top), its pines among them. The stones are cut from the giant as it lies there, on the S with its own arm and hand; the hands on the other maps stay standing. While a giant lies broken the map has more triangles than the limit above: 65,000 (fork) to 118,000 (S), with the boards and all. **Again** runs it backwards, five times as fast.
The glow and the heartbeat before that (2) are built since 2026-12-24 (`giants.js`, `giants-draw.js`; not seen on a headset yet). The gore stays out of it: a giant is stone and light, nothing else.

**Room behind the gates** on the 1.4 x 0.7 m table: about 15 cm to the table's edge on the S and the crossing, 22 cm (but narrow) on the
switchbacks, 28 cm (narrow) on the fork, and only 9 cm deep and 6 cm wide on the spiral as it is today (about 30 x 15 cm once it is turned inside out). Where the track has no room to curve, it runs straight
into the ear, and the ear may be all of the giant that shows there. Both sides always get the same.

## Five rules

1. **Make it feel huge.** The player is a god looking down on a world, not someone with a board game. Put something tiny (a pine, a step, a
   bird) next to something big. No toys, no plastic, no game-board edges.
2. **It is old, and asleep.** Worn edges, moss on what faces up, nothing freshly cut. Things move slowly until the game wakes them.
3. **Play comes first.** Lanes, blocks, boulders and gates must be readable at a glance from above at arm's length. Scenery is darker and
   greener than the lanes, and never hides a lane.
4. **Only the sides glow.** Orange and blue light belongs to the two sides and always means "this is theirs". Nothing else glows orange or blue. Two other
   lights exist, both small: gold is gold, and a ward shimmers pale white. (A block that may not stand somewhere is still shown red in the hand.)
5. **What looks solid is where the physics is.** Rolling surfaces, walls and gates match `course.js` exactly (Rule 1 of the engine).

## Colours

| What | Colour | Second tone | Surface |
|---|---|---|---|
| Giants' stone | `#95938b` | `#73736e` | matt, rough 0.9, fine bumps |
| Lane slabs (the lightest large surface) | `#bcb5a6` | `#a19b91` | matt, rough 0.85 |
| Walls, gates, fixed blocks | `#9b9790` | `#807e79` | matt, rough 0.9 |
| Basalt columns | `#595b5d` | `#73716e` | rough 0.75 |
| Moss on top faces | `#3c5d24` | `#537e34` | fully matt |
| Beard and hanging moss | `#3f5927` | | fully matt |
| Ground | `#385521` | | fully matt |
| Pines | `#244529` | | fully matt |
| Bone (loose pieces) | `#e1d7bf` | | rough 0.6 |
| Orange side | `#d9822b` | glow `#ff6500` | the glow is emissive |
| Blue side | `#2b8cd9` | glow `#006fff` | the glow is emissive |

The side colours come from `SIDES` in `logic.js`; change them there only. Keep the glow dim enough to stay orange and blue: too bright and it
turns white. Never tell the sides apart by colour alone: give each its own runes as well.

## How each thing looks

| Thing | Look |
|---|---|
| **Lane** | Worn slabs, two across, with thin gaps and no lips a boulder could seem to catch on |
| **Lane walls** | Rough kerb stones with **one unbroken line** of the side's colour along the top, and a rune on every third stone. |
| **What carries the lanes** | Basalt columns, six-sided, at uneven heights, mossy on top. Bridges are natural stone arches |
| **Plaza** | A round of fitted slabs with a worn ring of runes, in plain stone because both sides use it |
| **Gate** | Two stone doors under a heavy lintel, with a round eye in the **defender's** colour, lit by the giant's life behind it. It has stone lids: half shut while all is calm, wide open when a boulder comes near, squeezed shut by a hit (built 2026-12-24, not seen by Marek on a headset yet). Damage cracks the stone, and the light comes through the cracks. The seven dots in its lintel, front and back, are its health: they go out one by one like broken lights |
| **Track behind the gate** | The lane's slabs, narrower, with low kerbs; it ends level with the ear's floor |
| **Ear** | Big and clearly an ear: rolled rim, lobe, a round hole about 5 cm wide for the 3 cm boulder, a glow deep inside |
| **Life stone** | A rough crystal in the side's colour in a hollow of the head, the brightest thing on that side. It beats, faster the weaker the gate (built 2026-12-24) |
| **Boulder** | A carved stone marble with two solid glowing lines round it in its side's colour. As it wears they crack apart at jagged, uneven places; the dark spreads from each crack, so the pieces shrink and go out like broken lights: flicker, back for a moment, dead. What still shines is what is left of its health. Cracks in the stone grow and chips fall (`art/boulder-lines.jpg`; the lines since 2026-12-25, after headset run 5, before that ten sections; `marble.js`, `nature.js`; about 600 triangles for both lines, no draw call more) |
| **Making the boulder** | The sleeping giant makes it itself. Its own hand lets go of its body, scoops rubble and moss off its belly, rolls the lump between thumb and fingers like clay, draws one band and then the other with its glowing fingertip, holds the boulder over its mouth and blows the dust off with a breath you can see (soft white puffs that part round it; the S), throws the boulder over its head onto the start pad and goes back to sleep. The viewer must always see the ball, so the thumb's side of the hand faces up and out. It is a right arm and bends like one: elbow, forearm and wrist only as far and in the way a real one can (Marek, headset run 5: a half-turned arm "looks backwards"; `elbow` in `giant-hand.js`). At rest the giant looks exactly as before; the skin where the hand always lies is bare stone. The hands that flick (behind the pad and on the shelf) only cock their finger. Pictures: `art/making-strip.jpg`, `art/making-close.jpg` (the S, built 2026-12-24, arm and breath since 2026-12-27, those not seen by Marek on a headset yet). **On the switchbacks** the giant's other hand comes up out of the rock behind the start (Marek of its pictures: "This is perfect, implement"): the columns there sink, the hand rises through the gap and takes rubble from beside the pad, the columns come back as high as its arm leaves room and slim pillars stand up round it, from the ground, it makes the boulder over the start, sets it down on the pad and sinks, and the rock closes; then nothing shows that it was there (`art/switchbacks-hand.jpg`, built 2026-12-25, not on a headset yet). **On the fork** the giants' joined hands carry the plaza: before a hand lets go, a stone pillar rises under its giant's half of the plaza and sinks again once the hand holds it again, so the plaza stands while both boulders are made; and four slimmer ones rise one after another at its front edge, right where the fingers held it (2026-12-27); the hand works before the plaza and throws over the road (built 2026-12-25). **On the crossing** the hand lies loose in the middle of the table, slides into the one free shaft between the roads under the grass, stands up in it, works over the walls and throws from there; its fingers never come over a road (built 2026-12-25). **On the double spiral** a giant's other hand sleeps under a round, mossy patch of cracked rock beside each screw, a small rune of its side glowing on it (Marek of its pictures: "This is perfect, implement"): the rock splits, the hand comes up and scoops rubble, the broken stones stand round its wrist while it kneads and draws, it lets the boulder roll down the screw's lowest step to where the ride begins, sinks, and the rock is whole again. A gate in the wall beside the giant's arm lets one look in from the long side (`art/spiral-hand.jpg`, built 2026-12-25, not on a headset yet) |
| **The flick** | A small stone copy of that hand beside the stick, and the big one behind the boulder. Both reach in from the side, thumb up, hinged on a stone post right beside the track (no arm), the index finger's tip glowing in its side's colour. Pull that finger back: both swing back on their hinge like a spring, with a glowing band to your fingers; let go, and they whip forward (built 2026-12-23, `art/hand-whole.jpg`, `art/hand-in-game.jpg`). The small one stands on a stone pillar on a stepped foot (`art/stand.jpg`, 2026-12-30) |
| **Swinging trunk** | A mossy tree trunk on two root ropes in a stone frame that stands on the road's walls, runes in its side's colour. Worn, it breaks in steps (`art/trunk-worn.jpg`, 2027-01-01, drawn in code from the same model, `blocks-draw.js`): dark cracks in bark and stone, bites out of the beam, pieces of bark gone, then one rope torn and the trunk hanging crooked. Broken by a boulder, stumps and splinters stay; by a thrown block, stones that lie there for a moment. It is bought at the tunnels, where it comes round with the traps, as small as they are (built 2026-12-24, `models/extras.glb`, `art/trunk-in-game.jpg`, not seen by Marek yet) |
| **Moss bed** | A thick, soft mat of moss across the lane, torn open to the road where boulders passed. At the tunnels and in a hand, a small roll (built 2026-12-24, `models/extras.glb`, `art/moss-in-game.jpg`, not seen by Marek yet) |
| **Ramp** | A slab of the road, lifted by a sleeping giant's fist: four mossy fingers bent over its free edge, two arrows of light in its side's colour cut into the slab. When a boulder rolls up it the fist shoves: the fingers are drawn out of the road and the slab goes up with them, with stone dust; dust again where the boulder comes down (Marek's pick of three looks, `art/ramp-1.jpg`; built 2026-12-24, `models/ramp.glb`, `art/ramp-in-game.jpg`). Each thrown block breaks it more: cracks from one spot to the edges, then pieces gone and the road seen through it, the arrows of light broken with it; the fifth leaves only stones that lie there for a moment (`art/ramp-worn.jpg`, 2026-12-27, not seen by Marek in the game yet) |
| **Gold from the sky** | A small glowing nugget with a trail of golden smoke, a few centimetres wide, that curls and spreads for a second or two after it (since 2026-12-27, `gold.js`; before that a thin streak), a soft chime and a puff of dust; a bigger one is worth more (built 2026-12-23) |
| **Ward** | Two small standing stones on the road's walls, and from between them a long box of thin, pale shimmer, with fine bright edges and a ceiling, over the gate and on to the ear, in one piece: exactly as big as the space no block may enter. Slow bands of light rise through it. A block that touches it bursts into flying pieces with a pale flash |
| **Dew pool** | A small, still puddle against the lane's wall, dark green at its rim and pale and bright in the middle, with slow rings of light. A splash of pale drops when a boulder takes its light (built 2026-12-23, not seen by Marek yet) |
| **Millstone** | The round of runes in the fork's big plaza itself, turning slowly in its floor, plain stone (both sides use it), with a low grinding (built 2026-12-23, not seen by Marek yet). The plaza's corners beside it rise a few millimetres to the wall, in the same rings of slabs, without an edge or a mark (2026-12-25) |
| **Crumbling bridge** | A stretch of the road's own slabs and wall blocks over open ground. Each boulder opens the joints and lets them sink a little; then it drops in four jagged stones, the lighter keystone last, slowly and one after another, that lie on the grass until somebody sets them back, in any order but not the keystone first (built 2026-12-23) |
| **Where a trap is chosen** | `art/tunnels-whole.jpg`, `models/tunnels.glb`: two mossy hills with a tunnel in each, a stepped stand between them, a road from one to the other, on the shelf's grass (below: one surface). Each arch is one body; its joints are painted (Marek, headset run 6). The light round the arches and the stand is its side's, and goes out while it cannot buy what is on the stand; each piece in the row that it cannot buy is dark, stone and light. Marek likes its shape as it is (2026-12-23): do not change it. At the ledge's free end lies a small slate, like the side displays, with a name and two short sentences in large pale letters (`art/selector-words.jpg`, 2026-12-27). |
| **Trap: the mouth** | A stone mouth across nearly the whole road, in the light of the side that set it. Shut, two flat lips; open, they rise round a black throat. The hole a boulder comes out of is the same, a little smaller, and only there for that moment. An empty place is a broken ring of light. The button is a round flagstone, two thirds as wide as the road, a little proud of it, with a ring and a dot of light; it sinks when pressed. A swallowed boulder shows as a glow travelling under the slabs. On its ledge the trap lies on a round stone, a little open, its light out while its side cannot pay (built 2026-12-23, not seen by Marek on a headset yet) |
| **Trap: the falling road** | Pieces of the road itself, about 3.5 cm long, floor and kerbs together: they sink 5 cm and leave a real hole with dark ends. While it waits, only a thin line in the light of the side that set it where it begins and where it ends, and short ticks at its joints (built 2026-12-24, not seen by Marek on a headset yet) |
| **Trap: the chisel** | A stone frame over the road, its posts outside the kerbs, a broad chisel hanging in it with a thin line of light along its edge, and a line of light on the road where it lands. Awake, it hangs a little higher and waits. Each thrown block breaks it more (`art/chisel-worn.jpg`, 2027-01-01): dark cracks through the blade, the beam and the posts, pieces of the edge and its light gone, a rope torn and the blade askew; the eighth leaves only stones for a moment. The three small boulders are the side's own boulder, smaller (built 2026-12-23, not seen by Marek on a headset yet) |
| **Snore** | Soft white mist: thin, drawn off the lane into the sleeping giant's mouth, then thick, out of the mouth and over the lane (built 2026-12-23, not seen by Marek yet) |
| **Shooter** | Two carved stone owls (Marek's picks of three looks, `art/owl-2.jpg`, `art/owl-3.jpg`). **The sleeper**: round, moss on its head, half asleep, the light in its eyes low; it breathes in, swells and brightens, then blows. Hit, it loses an ear and a wing, then an eye. **The screecher**: thin, wings up, wide awake. Each stands on a short basalt column beside the road, a mossy cap with a ring of light in its side's colour; the column is always there, dim while it is empty (built 2026-12-24, `models/owl.glb`, `art/owl-in-game.jpg`, not seen by Marek on a headset yet) |
| **Fixed block** | `art/block-5.jpg`, `models/blocks.glb` (Marek's choice, 2026-12-24): a mossy stone with a sleeping face on both sides, the light under its lids in its owner's colour. As it is worn its eyes open and light shines out of its cracks |
| **Loose block** | A small pale cube with the same sleeping face. It never cracks and never breaks |
| **Ruins** | The block falls into nine pieces that lie there for a moment and go; its foot stays, a low jagged edge with a few bits round it, so that one sees where it stood. No glow left |
| **Shelf** | `art/stand.jpg`, `models/tunnels.glb`: one grassy surface at the end of the table for the hand, the stick, the stones and the tunnels, all in one look (Marek, headset run 6, 2026-12-30): an edge of separate stones, small pines, a few basalt columns, a path of flagstones along the front. One height, one edge, no seam |
| **Stick** | A small standing stone on a stone ball in a round, stepped socket; three claws hold a light in the side's colour at its tip |
| **Trays** | Two low, stepped, twelve-sided pedestals with a line of the side's light round the top; the stone lies on it |
| **Numb hand** | A glove of moss: it runs over the hand from the palm, hides it and bends with every finger; after 10 s it falls off, the fingertips first (`art/moss-hand.jpg`; `moss.js`, drawn in `nature.js`; about 9,100 triangles and one draw call for a hand, only while it is overgrown; built 2026-12-27, not seen by Marek on a headset yet) |
| **Boards and side displays** | A dark slate slab with light, plain, large text. Carving only on the frame. Legible before pretty. Built 2026-12-23 after a mock-up Marek approved (`stand.js`; not seen on a headset yet): a giant's arm out of the floor holds the general slab, each side's leans on basalt columns. Light stones are for pressing, dark slate only tells; a pressed stone sinks in, one that cannot be pressed lies flat under moss. A step is a stone with a sign cut into it (an arrow, a turn, more, less), with its number on the slate beside it (`art/tables-page.jpg`, 2027-01-01, not seen by Marek on a headset yet). Pictures before words: the map as its roads, a gate with its seven lights, a boulder in its own ring of light, cracked where its upper line is |
| **Gold** | Old gold coins, `#ffd84a`; prices in red, as today |
| **Scenery** | Giants, pines, grass tufts, small standing stones. Nobody else lives here: no houses, no people |

**The flicking hand, as built** (Marek saw it on its new pillar, 2026-12-30): the giants' stone, worn pale at its edges, with specks and lichen, an open hand, thumb up, moss only on its wrist and the back of its hand, a crease at each joint, light running back into the stone from the glowing tip in a few cracks.
It bends down over the wall of the road from a round stone hinge. Its post is a basalt column of the map, whole ones on top of each other down to the table; where a road runs under it, a few columns hang from under the start's own
road like a broken cliff, bare stone below, 4.5 cm or more over the road beneath. It never goes through anything (`hand.test.js`): that is why it swings past the boulder only 60% as far as it is pulled back.

Not built yet, and only proposals until Marek sees them: the map features still missing from the design doc (the hollow log), and the PC and webcam views with morning mist in place of a plain background.

## The giants on each map

Each giant belongs to the side whose gate is nearest its head: that gate guards its ear. The bodies lie wherever the lanes leave room. Both sides get the same amount of giant in the same place, using the map's own symmetry.

| Map | Where the giants are (built on all five; only the S has been approved) |
|---|---|
| The S | One in each empty corner, face up, its head by its own gate, a hand resting on its belly |
| The crossing | Built, not seen by Marek yet: heads at the two ends behind the gates, face up, only head and chest out of the ground; one arm of each reaches to the middle, and is the arch that carries its road over the other one |
| Switchbacks | Built, not seen by Marek yet: one inside each hook, asleep in the ground up to its head, chest and shoulders, the ear in line with the gate; one hand of each comes up beside the hook and holds its round arch from below. Its belly (2026-12-25, `models/belly.py`) is a long mossy hill of its own beside the hook, bare stone at the sides, ribs at one end, pines on it, no navel; the road lies in it and bends up with it, about 10 cm on a 1.4 m table, and so do its pines and the owl's pedestal on it (its column grows out of the moss). The big drop before it: a wall of basalt columns under the broken road, tall kerb stones with the side's light on top. Not seen by Marek in the game yet |
| The double spiral | Built, not seen by Marek yet: a mountain 60 cm high with the starts on top; a head lies face up in a cave at its foot behind each gate, chest and shoulders go into the slope, and one forearm holds up the lowest road; a turning stone screw (Marek's idea) carries each new boulder up from the mountain's foot. On each side's second long road lies a hollow tree (2026-12-25, below) |
| The fork | Built, not seen by Marek yet: one behind each corner gate, face up, the ear where the track ends; an arm of each comes out of the grass in the middle, and the plaza rests on their two open hands |

### Giants that carry a road (the crossing, 2026-12-22, not seen by Marek yet)

| The crossing, a render | In the game, on every table size, beside the S |
|---|---|
| ![The crossing with a giant's head at each end and two broken arches](art/crossing-whole.jpg) | ![The crossing in the game](art/crossing-in-game.jpg) |

- **Only what the lanes leave room for shows:** head, chest, shoulder, arm and hand. The rest sleeps under the grass. The two hands lie in the middle of the table, their fingers towards each other.
- **A natural stone arch is an arm that broke.** It rises out of the ground, its grooves run the way of the arch, and it ends in flat broken faces with short mossy teeth beside the road. The broken faces are exactly
  the walls the physics has under the gap's two ends, so what a boulder hits is what one sees. The rails run on over the gap.
- **Whatever hangs over a lane leaves room for a 3 cm boulder**, also on the lowest course.
- Giants may be bigger on a bigger table (`grow` in `maps.js`; never stretched, and never bigger than the S's). What carries a road is not: it fits the road.

### Broken basalt, a hand that holds, and groves (the switchbacks, 2026-12-23, not seen by Marek yet)

| The switchbacks, renders: the whole map, a giant, a hand | In the game, on several table sizes, beside the S |
|---|---|
| ![The switchbacks with a giant's head inside each hook](art/switchbacks-whole.jpg) | ![The switchbacks in the game](art/switchbacks-in-game.jpg) |

- **A high road stands on basalt that is worn through.** The columns under it stay up at both ends and hang between them, shorter and shorter towards the middle, so an arch opens that nobody built. One sees through the map under every
  high road. A column that hangs always hangs from the road or from its neighbours, never from nothing.
- **A hand holds the round arch:** the arm comes out of the ground, the fingers lie up the outer wall, the thumb inside. Nothing of it reaches over the wall's top, where the boulder rolls.
- **Groves stand under the arches** (Marek, 2026-12-23: "more trees under the arches"): small pines, each lower than the stone over it, none inside a column, thinner on the way to a gate.
- **The ear counts more than the pose.** The track ends at the table's level, so the ear stands there, and the head turns with it: face up and a little towards the gate, not flat on its side.

### One floor, a round of runes, and hands that carry (the fork, 2026-12-23, not seen by Marek yet)

| The fork, a render | In the game, on several table sizes, beside the S |
|---|---|
| ![The fork with a giant in two corners and a plaza on two hands](art/fork-whole.jpg) | ![The fork in the game](art/fork-in-game.jpg) |

- **Where roads meet they are one floor:** slabs are cut to fit each other, none lies on top of another. An edge a boulder rolls over is round, and two roads that come together lie in one slope before they touch (Marek, 2026-12-23).
- **Walls leave no hole** (Marek, 2026-12-23): every road's wall runs on to the next wall, the plaza's or the other road's, and ends there.
- **A plaza is rings of slabs round a worn round of runes.** Plain stone, no side's colour; level, so blocks can stand on it.
- **Two hands carry the plaza from below,** fingertips almost touching in the middle. Nothing of them comes through the floor.
- **A map whose halves are mirrored has mirrored giants,** ear and boxes too.

### A mountain with a stone screw (the double spiral, 2026-12-23, not seen by Marek yet)

| The double spiral, a render | In the game, on several table sizes, beside the S |
|---|---|
| ![The double spiral, a basalt mountain with a stone screw in it](art/spiral-whole.jpg) | ![The double spiral in the game](art/spiral-in-game.jpg) |

- **Big because it is steep, and because one looks into it.** Basalt walls go straight up from road to road. Round each screw the mountain is hollow, so one sees through it from side to side, with small pines at the bottom, and into the place where the giant's hidden hand makes the boulder.
- **The stone screw is a machine as old as the hill:** worn stone steps round a thin core beside one slender column, the edge lit in its side's colour. It turns only while it carries a boulder, and only as far as that boulder has gone up.
- **A square corner stays square.** Outside, the wall bends round it in one line without a slit. Inside, one slanting stone cuts off the tip, a little higher than the walls it joins, so a boulder is turned and not stopped.
- **Over a sleeping face the rock ends like a brow:** its columns hang, and none stands in front of the face.

**The hollow trees** *(M, 2026-12-25: all three, drawn from pictures made for him; not seen by him on a headset)*. `models/log.py` makes them (`models/log.glb`), `log.js` says where they lie.

![The three hollow trees in the game, and a boulder's glow inside one](art/spiral-log.jpg)

- **A fallen tree far older than the road:** a trunk as wide as the road with its walls, brown bark in long furrows, moss on top, two small pines on it, pale torn wood at every open end.
- **It hides one thing and shows another.** The trunk's knot holes shine in the boulder's own colour as it goes by. From where the way parts nothing shines any more, and the arrow over a steered boulder is gone too: from outside nobody can tell which end it will take. The open ends are black a hand's breadth in.
- One limb of each tree goes through the mountain: the basalt columns stand under it and hang over it, as if they had grown round it.

## Movement

Slow and heavy. The giants breathe (about one breath in 6 s, under 2 mm at table size, and never moving a lane; only the switchbacks' belly does, when its giant is woken), and their eyelids twitch at
hard hits. The gate's eye follows the nearest boulder, so far that its ring goes a little over the rim of its window, and squeezes shut when hit. The life stone beats. A side's giant opens its eyes once, when it dies. Anything that
moves is worked out from the shared game state and shared time, so everybody sees the same thing at once.

Built 2026-12-24 (`giants.js`, `giants-draw.js`): the breath (on the crossing in step with the snore), the gate's eye and the beating life. Not built: the
giants' own eyelids twitching at hard hits.

## Sound

Wind, birds far away, deep slow stone rumbles, a giant's breathing. Hits are stone on stone with a low thud under them. A hard gate hit gets a
grumble. The life's heartbeat is a low thump, heard only when the gate is weak (at 40% of its health or less; built 2026-12-24). The end is a crack, a long breath out, and settling rock. No metal clangs and no electronic beeps. Coins may ring. Sounds are made in `sound.js`, like the ones there now.

## Limits: light models, detail in the textures

(Marek, 2026-12-20.) Everything has to run on a standalone headset, next to a camera view of the room. So **keep the geometry plain and put the
detail in textures**. Geometry is for what changes the outline from above or at the edge of the table; everything else is painted or baked.

| In the geometry | In the textures |
|---|---|
| The giant's big forms: head, nose, ear, hands, chest | Wrinkles, cracks, bumps, the gaps between strands of beard |
| Lane surfaces and walls as plain strips | Slab joints, worn edges, chips, carved runes |
| Column tops and the front faces that show | Stone grain, moss, the dark gaps between columns |
| A few pines of some 30 triangles, instanced | Grass, gravel, small plants (no grass blades as geometry) |

Starting limits for a whole map, scenery included (guesses until measured on a headset):

- **50,000 triangles and 15 draw calls.** (A high course on the longest table may have 53,000. The traps that players set come on top: 700 each with its button, 1,200 a falling road; and the tunnels where they are chosen, with the traps in sight, 3,000 a side and three draw calls for both; and the double spiral's two hollow trees, 2,200 and two draw calls. Claude's allowance, 2026-12-23, not measured on a headset.) Most of the triangles go to the two giants, which are one mesh drawn twice.
- **Two materials at most for the still parts**, each with a 2048 x 2048 colour texture, with soft contact shadows baked in, and a 1024 x 1024
  normal map (it looks the same as 2048 and takes a quarter of the memory: the headset unpacks every texture in full). Folds and places where things touch (a hand on the chest, under the brows, joints between stones) are darker, but
  soft and never black, and on a face only lightly: a first try with near-black folds was too much (Marek, 2026-12-20; `art/s-shade.jpg`). Share the stone, moss and slab textures between the maps. No 4K textures.
- **No lights of its own and no see-through layers.** Glow is an emissive colour or texture. Bake no sunlight or cast shadows from a direction:
  the table can be turned and stands in a real room.
- **Delete what nobody can see:** undersides, hidden column sides, whatever is inside the hills.
- **Separate, named parts for what moves or changes:** gate doors, eye, life stone, eyelids, each side's glowing lines. Everything else is joined.
- All the model files and textures one map needs stay under about 8 MB.

**It fits every table.** The page builds the lanes, walls, columns and ground for the table in use, with repeating textures; giants, gates
and trees are whole pieces that are placed but never stretched. How it works: the design doc, "Later: the maps modelled in Blender".

How to get there: make a detailed version, bake its detail onto a light one, and ship only the light one. The concept scene is far too heavy to
ship (its two giants alone are about 480,000 quads), but it is a good source to bake from.

- **Scenery is solid:** the host gets it as plain boxes made from the same models (`models/solid.js`, `solids()` in `land.js`).

## References

Local copies are in `art/refs/`, with `board.jpg` showing the main ones beside the concept. Git ignores that folder, because the repo is
public and the pictures belong to other people. On another computer, use the links. Take ideas from them; do not copy them into the game.

| Picture | What to take from it |
|---|---|
| `mud-maid.jpg`, `mud-maid-snow.jpg`: [Mud Maid](https://mymodernmet.com/wp/wp-content/uploads/2020/06/mudmaid-lost-gardens-heligian-1.jpg), Lost Gardens of Heligan | The sleeping pose, and plants as clothes and hair |
| `apennine-colossus.jpg`: [Apennine Colossus](https://sb.ecobnb.net/app/uploads/sites/3/2016/06/demidoff-870x490.jpg), Tuscany | A body that is half mountain, a beard like dripping rock |
| `moss-lady.jpg`: [Moss Lady](https://www.vmcdn.ca/f/files/glaciermedia/import/lmp-all/785906-VKA-Moss09667.jpg;w=1200;h=892;mode=crop), Victoria | Only a face and a hand above ground is enough |
| `giants-causeway.jpg`, `giants-causeway-tops.jpg`: [Giant's Causeway](https://commons.wikimedia.org/wiki/Category:Giant%27s_Causeway) | The columns, and their uneven stepped tops |
| `shadow-of-the-colossus.jpg`: [Shadow of the Colossus](https://static0.thegamerimages.com/wordpress/wp-content/uploads/2022/04/SOTC-Valus-Quadratus-Gaius-Phaedra(2).jpg?w=1600&h=900&fit=crop) | Weight and size; buildings as part of a body |
| `childs-fantasy.jpg`: ["Child's Fantasy"](https://images3.alphacoders.com/128/thumb-1920-1282192.jpg) | A friendly giant, and clear shapes and colours |
| `rune-stone.jpg`, `rune-glow.jpg`: [carved stone](https://static.vecteezy.com/system/resources/thumbnails/077/159/003/small/ancient-stone-with-carvings-in-mystical-forest-symbol-of-history-and-mystery-photo.jpeg), [glowing rune](https://i.redd.it/81a16sj3c5x31.jpg) | Runes cut into worn stone, and light coming out of the cut |

## Making something new

1. Look at the three pictures above and the references that fit.
2. Say in one line what it is in the giants' world ("a ramp is a slab with a giant's fist under it").
3. Build it with the colours and surfaces above. Use a side's glow only if it belongs to that side.
4. Check it from above at arm's length on the darkest and the lightest part of a map, in a real room: can you tell what it is and whose it is?
5. Show Marek a picture next to `art/whole-map.jpg`. When he agrees, add it to the table above.
