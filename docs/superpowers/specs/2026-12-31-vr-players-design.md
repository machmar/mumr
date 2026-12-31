# VR players: a headset that cannot see the room plays along (write-up)

Status: 2026-12-31, planned in docs/superpowers/plans/2026-12-31-vr-players.md. Nothing is built. Marek tried the browser on the Rift S the same day:
**it enters VR in Microsoft Edge; in Chrome the headset stayed black.** So Edge is that player's browser.

## The short answer

**Yes, it looks possible, as a web page, with no app to install besides Meta's own PC software.** The Rift S player opens the same address in
Microsoft Edge on the desktop, presses **Enter VR**, and is player 4 in the same game.

- The engine already has most of the parts: controllers as full players, everybody's head and hands sent 45 times a second, body shapes worked
  out from them (made for the webcam page), and the room scan as boxes (made for shadows and the webcam page).
- An app gets it for free, because it goes into `createApp`. Two apps need small fixes for controllers (section 6).
- Three things are missing and matter: drawing the room and the people, a wrist menu that opens without a tracked hand, and **lining up when
  you cannot see the crosses on the floor**. The last one is the hard part.
- The browser question is answered: Edge starts VR on the Rift S (section 1).

## Why, and what counts as done

Three friends have mixed-reality headsets, the fourth has a Rift S on Marek's desktop. All four want to play one game in one real room.

Done means: the Rift S player stands in the room with the others, sees the game where the others see it, sees simple figures where the people are and
simple boxes where the walls and furniture are, and plays with controllers. Nobody has to write anything for it in a new app.

**It fails, even if it runs,** if the Rift S player walks into somebody because a figure was missing or in the wrong place.

**Not part of this:** playing from another house, walking with the stick, avatars with faces, hand tracking on the Rift S, a flat-screen player.

## 1. Can a Rift S do it? (what I checked)

| Question | Answer | From |
|---|---|---|
| Does Chrome run VR pages on Windows headsets? | Yes, on by default, if the headset's software has one certain extension (`XR_EXT_win32_appcontainer_compatible`) | [Chromium's VR readme](https://chromium.googlesource.com/chromium/src/+/main/device/vr/README.md) |
| Does Meta's PC software have that extension? | Yes, in the Khronos list (version 1.205). It also has the floor-level space our engine asks for | [Khronos inventory](https://github.com/KhronosGroup/OpenXR-Inventory/blob/main/runtimes/meta_pc.json) |
| Does Chrome know the Rift S? | Yes, by name, with its own controller model (`oculus-touch-v2`). Our controller drawing can load that model | [Chromium source](https://github.com/chromium/chromium/blob/main/device/vr/openxr/openxr_interaction_profiles.cc) |
| Does Meta still list the Rift S? | Yes: GTX 1050 Ti or RX 470 or better, a DisplayPort output, a USB 3 port, Windows 10 or later | [Meta's PC requirements](https://www.meta.com/help/quest/140991407990979/) |
| Does it get mixed reality, hands, room scan or saved anchors? | No. The list has none of them. It is VR with controllers only | the same Khronos list |

Those are documents. **What happened on the real thing** (2026-12-31, Marek's desktop, told over a voice call, not measured):

- Chrome: the samples page says VR is supported, Enter VR shows a loading screen and then only black, twice. Unknown Sources was on and Meta
  was the active OpenXR runtime. Why it stays black is not known.
- Edge: a room-scale sample enters VR and looks right.
- Not tried yet: whether both controllers show up (step 2 below), and the look at the real room (step 3).
- The Rift S picture flickers with coloured dots, maybe a bad cable. That is outside our software, but it can spoil the play.

**The test** (the Rift S on the desktop, Meta Horizon Link running and set as the active OpenXR runtime in its settings):

1. In Edge on the desktop (done, works), open <https://immersive-web.github.io/webxr-samples/immersive-vr-session.html> and press Enter VR.
2. Then <https://immersive-web.github.io/webxr-samples/input-profiles.html>: both controllers should show up and move.
3. While in VR, look at the real room through the headset (double-press the Oculus button, if that is still how it opens). Note whether the
   page's picture keeps running and whether the controllers still move in it. This decides how nice lining up can be.

If Edge ever stops working: try SteamVR as the OpenXR runtime (its list has the extension too). If that fails too, the only way left
is a native program that speaks our network protocol. That would be a second engine to keep up to date, and I would not start it: borrowing
or buying a used Quest would be the better answer.

The laptop this was written on has only Intel graphics and no Meta runtime, so none of this could be tried here.

## 2. What the VR player sees

```
      MIXED REALITY PLAYER                         VR PLAYER (Rift S)

   real wall, seen by camera                  plain grey wall (a box from the scan)
   real sofa                                  plain box, as big as the sofa
   real friend                                a figure in the friend's colour: head, body, arms, hands
   the game (virtual)          same place     the game (virtual)
   own real hands              same place     own controllers
```

**Rule 1 holds.** The figures and boxes are nothing new in the world. They are the real people and the real room, in their real places, worked out
from shared data (everybody's presence, the server's room) in the common frame. They are drawn only for whoever cannot see the real
thing. What the VR player holds or touches is shared as ever; the others see their controllers drawn as today, and their real body.

**The room is drawn like a pretend camera picture:** first of all, behind everything virtual, without hiding any of it.

- The game's darkening of the room and its lights on the walls then work with no change, as they do over the webcam picture.
- A scan that is 1 cm off cannot swallow a flat card or a map lying on a real table.
- Walls and furniture are matte and grey, a table also gets a faint skirt down to the floor (the scan knows only its top, but your hip hits the
  side), doors and windows are outlines.

**The people are solid things in the world.** A friend in front of the hologram hides it. They stay bright when a game darkens the room.

**Warnings are drawn over everything.** When the VR player's head or a controller comes near a wall, furniture or a person, its outline shows on top
of the game, however much the game covers it. I would start at 50 cm and tune it by trying.

## 3. Safety: when a figure would lie

A person in VR trusts what they see, so each of these needs an answer in the first version, not later:

| What happens | Today | Must be |
|---|---|---|
| A friend's Wi-Fi stalls, or they take the headset off | They vanish after half a second (`presence.js` `FRESH`) but still stand there | The figure stays where it was last seen, turns grey and says "not tracked" until they are back |
| A friend has not lined up yet | They are not drawn at all | The VR player reads "Player 2 is here but not placed" |
| The VR player has not lined up | No room and no people can be drawn: nobody knows where they are | A big "Stand still: you are not lined up", and no game |
| The desktop loses the server | Everything freezes in place | The view says so at once, in the middle of it |
| No room scan on the server | Nothing | A warning, and the instruction for a friend: Room setup, then Upload |
| Somebody without a headset, a pet, a bag, a chair moved after the scan | Not known to anybody | **Cannot be solved by us.** Clear the floor, scan the room again after moving furniture, no spectators in the play area |

Two more limits to know:

- **Guardian stays on.** Draw it around the really free floor. It is made by Meta's software, so it works even if our page hangs.
- **Figures are late and guessed.** Only the head and hands are measured; chest, arms and legs are guessed from them. My estimate is about
  50 ms of delay, 5 to 10 cm for somebody walking. So figures are drawn 6 cm fatter all round (the margin the webcam page's figures already know).
- The Rift S has a cable. The others can see it and trip over it; the VR player cannot see it at all.

## 4. Lining up without seeing the floor (the hard part)

Everybody else rests a fingertip on two printed crosses. The Rift S player sees neither the crosses nor their fingers, and two things in the
engine do not fit a controller here:

- The controller's "tip" is a point in the air 6 cm in front of the grip (`input.js`), not a spot on the plastic. Resting the controller on a
  cross puts the line-up off by centimetres.
- The saved line-up hangs on a persistent anchor, and a Rift S gives us none. Today it would be lost each time VR is left.

### Ways to do it

| Way | Good | Bad |
|---|---|---|
| **A. Stand the controller on the cross and lean it round (my pick)** | Exact, no guess about the controller's shape, works with every controller, uses the crosses we have | A friend has to put it on the cross (or the player peeks) |
| B. A friend touches the VR player's controller with their hand in a few places, and the engine matches the two | No crosses | Hand tracking is off by about a centimetre and jitters; more code; worse result |
| C. The VR player pushes the world into place with the stick until a friend says "stop" | Almost no code | Slow, and never exact. Useful only as a fine adjustment |

**A in detail.** The player wears the headset and looks down at the controller. A friend stands it on the end of its handle on cross 1 and leans it
round in a slow circle for a few seconds, then the same on cross 2. The end stays put while the rest moves, so exactly one point fits all the
measurements, and that point is the cross. I simulated it with 1 mm and 0.5 degrees of random error: leaning 20 degrees finds the cross to
under 1 mm, 5 degrees to about 3 mm. Real tracking also has steady errors, so expect worse than that; how much is what the first try shows.
The leftover error tells the engine whether the end slipped, and then it asks to do it again.

**The check is free.** The engine already draws every player's controllers for everybody. After the line-up a friend in mixed reality looks at the
Rift S controller: the drawn one must sit on the real one. If it does not, the VR player's figures are off by the same amount, so nobody plays until
it does. Do it again at the far end of the room, because a small turn grows with distance: 1 cm wrong at crosses 1.5 m apart can be 5 cm at 3 m.

**Keeping it.** Chrome gives a second space tied to the Guardian play area (`bounded-floor`). Used in place of the anchor, it should bring the
line-up back next time, until Guardian is drawn again. To be tested. If it does not hold, the line-up is done once per session.

## 5. What changes in the engine

`createApp` finds out by itself: a browser with mixed reality gets **Enter mixed reality** as now, one with only VR gets **Enter VR**. After that one
fact decides everything: can this player see the room? The browser says so (`session.environmentBlendMode === 'opaque'` means no), so there is no list of
headsets, and any other PC headset works the same way.

| Piece | Now | Change | Size |
|---|---|---|---|
| Entering (`xr/session.js`, `xr/app.js`) | asks for `immersive-ar` only | falls back to `immersive-vr`, asks for `bounded-floor` too; the button's words; `?vr=1` forces VR on a Quest | small |
| The room (`room.js` `boxes` is there) | outlines only while lining up | new `xr/standins3d.js`: draws the boxes, floor and ceiling as the backdrop | medium |
| The people (`webcam/bodyproxy.js` is there) | invisible shapes that cut holes in the webcam picture | the same file draws them solid, in the player's colour; `bodyproxy.js` moves up to `engine/client` | medium |
| Missing people, warnings (section 3) | nothing | in the same file, with tests for each row of the table | medium |
| The wrist menu (`sysmenu.js`) | **opens only on a tracked hand**, so with controllers there is no Line up and no Exit | opens on the left controller too, turned towards the face; pressed with the right one | small |
| Line-up (`align.js`, `lineup.js`) | a resting fingertip | the leaned controller as a second way to take a spot; `bounded-floor` in place of the anchor | medium, the riskiest |
| Hand cutouts (`handmask.js`) | a hole for the real hand | off when the room is not visible | tiny |
| Server, packets, host | | **nothing**: 3 + 1 is the 4 players the hub already takes | none |

The wrist menu fix also helps a mixed-reality player who holds two controllers.

The desktop is also a good place for the server: the Rift S page then does not use Wi-Fi at all.

## 6. The apps

A controller is a hand to the engine: trigger = pinch, squeeze = fist, finger off the trigger = pointing. From reading the code:

| App | With controllers only |
|---|---|
| cube, template, lab | Everything except carrying on a flat hand |
| Tumblekeep (on its branch) | Reads as if it works: picking the table, buttons, blocks and gestures all handle a controller. To be played |
| Jenga | Pulls and places blocks, but a block does not turn with the controller (`tower.js` `handQ` reads finger joints only). Small fix: use the engine's `handQuat`, which knows controllers |
| Lookout | **Cannot pick anything up**: `app.js` `hands()` skips every hand without a thumb. Small fix |
| Nudgy | The loco and balls work; the board does not turn with the controller, nothing rides on a flat hand |

New apps get a line in `docs/GUIDE.md`: play it once with `?ctrl=1`, and never need a finger joint for something the game cannot do without.

## 7. In which order

1. **The test in section 1.** Done: Edge works.
2. **Room, people, Enter VR.** Tried on a Quest with `?vr=1`: the same VR mode, but the crosses and your friends are a headset-lift away. A desktop
   tab with `?vr=1&room=demo` shows the look first.
3. **Section 3's safety rows and the wrist menu on a controller.** Tried on the Quest with controllers only.
4. **The leaned-controller line-up.** First on the Quest, where a fingertip line-up of the same crosses gives a true answer to compare with, then on
   the Rift S.
5. **Two people:** one Quest, one Rift S, walking slowly towards each other with a hand out. The hand should meet the hand where the figure shows it.
6. **Four people,** one short game of Tumblekeep, then the fixes for Jenga and Lookout.

Steps 2 and 3 are useful whatever happens with the Rift S: every headset without a camera view gets them.

Tumblekeep's branch has its own small changes in `xr/app.js`, `xr/session.js` and `room.js`. Merge it first, or build this on top of it.

## 8. What could still go wrong

| Risk | How likely, as I see it | Then |
|---|---|---|
| Edge stops starting VR on the Rift S | Low: it worked on 2026-12-31 (Chrome did not) | SteamVR, else another headset |
| The Rift S's own picture keeps flickering | Unknown, maybe the cable | Another cable or port, else another headset |
| Meta ends the Rift S's PC support | Unknown; it is an old headset, I found no date | Nothing we can do; the feature stays for other headsets |
| The two headsets disagree by more than a few centimetres across the room | Middle: two different tracking systems were never compared here | Crosses further apart, the knobs, play near the crosses |
| The line-up is lost at every exit | Middle | Once per session, about a minute |
| The figures feel late | Middle | Carry the body on along its speed, as the hands already are |

## My calls (say if you want one different)

- The fourth player is **in the same room**, not somewhere else.
- Web page, not an app: it is the same code for everybody, and an app would have to use the same Meta software anyway.
- Plain figures in the player's colour with no faces, plain grey boxes.
- No walking with the stick: it would move the world away from the real room, and then every box lies.
