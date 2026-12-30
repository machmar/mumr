# Tumblekeep: notes from headset run 6 (2026-12-30)

Marek's remarks during the run, as he said them. Nothing here is built yet.

## Picture rate

1. It feels a bit smoother than before, but not that smooth. (The log has the numbers for the five steps.)

## The trap carousel and the controls

1. **The carousel is more detailed than it needs to be.** The roads leading up are a baked texture, so they are fine. But the separate rocks
   round the mouths of the caves don't need to be separate rocks: they can be a single body.
2. **The controls are much less detailed than the carousel.** That means the flick hand, the joystick, the two pedestals for the stones and
   the whole surface they stand on. Bring them in line with the carousel: he likes the carousel's look, with the trees and the edge made
   of separate stones, so give the controls that look too.
3. **One surface.** The carousel sits a bit lower than the controls. Bring it up and make one shared surface, perhaps by extending the
   controls' surface so the carousel stands on it too.

## Buttons

1. **Moving the button is super buggy.** It can now be picked up, and that is wrong. The way it moved before was good: go back to that.
2. **It must be a circle, not an oval.** A round stone, as before (still 3/4 of the road wide).

3. **It must not be a physical thing held in the hand.** It only slides along the track, as before. It can go anywhere across the road and
   anywhere along it up to 30 cm in front of its trap. Check that the 30 cm limit is still there (the code still has `TRAP.far: 0.3` in
   `course.js`; check it is 30 cm on every table size).
## Switchbacks

1. **A boulder gets over the risen belly far too easily.** It goes over right away, much quicker than the 1 to 2 s meant, at any speed.
   The rise makes little difference to steering with the joystick. Look into why (the host's help over the hill, the belly's shape, its
   physics properties).

