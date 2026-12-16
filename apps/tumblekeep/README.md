# Tumblekeep (working title)

A boulder siege on a table for 1 to 4 players, an original game: two sides, two equal lanes on one of five maps, each side's boulder
rolling at the other side's gate while that side builds blocks in its way. No turns. Design: `docs/superpowers/specs/2026-12-16-tumblekeep-design.md`
(the maps: `2026-12-16-tumblekeep-maps.png` there). Plans: `docs/superpowers/plans/2026-12-16-tumblekeep-m1.md`, `...-m2.md`.

**Milestone 2** is what is here: the five maps on winding paths, the map picker, fixed and loose blocks that cost gold, boulder health,
gate damage and winning, numb hands, a display for each side and a general board, the ready ring, the steering arrow and sounds. Not yet:
the ramp, swinging log and crossbow pieces, the PC view and the webcam page, the finished look.

## Run it

- Headsets: `node tools/run.js tumblekeep` (the server starts the host, which needs `jolt-physics`: `npm install`).
- Two browser tabs: `node tools/run.js tumblekeep --http`, then `/?name=A&frame=0,0,0&room=demo` and `/?name=B&frame=1,0.5,40&room=demo&ctrl=1`.
  The demo room's table is too small (0.8 x 0.6 m), so press **Virtual table** on the general board.
- The host's log: `apps/tumblekeep/mumr-server.log` (`tumblekeep:` lines: the map, the table, start, launches, blocks, why a boulder broke,
  gate damage, numb hands).

## How it plays

1. **Setup**, on the general board beside the table: **Map** picks the map (the S, the crossing, switchbacks, the double spiral, the fork).
   Point at a real table big enough (at least 1.0 x 0.5 m, outlined white) and pinch, or press **Virtual table** (pressed again: the table
   moves to in front of you; a pinch on its edge drags it).
2. **Start**, standing at your end: the end you are nearer is your side (orange or blue). Your side's display stands at your corner: gold,
   your gate's health, your boulder, the prices, the players.
3. Your boulder builds up for 20 s on its pad; a ring glows round it when it is ready. **Push your stick forward** (on the shelf at your
   end) to launch it. While it rolls, tilt the stick to push it; an arrow on the boulder shows the push. Holding one way builds it up.
4. **Blocks**, from the two trays on your shelf, on the lane coming at you (it snaps; it shows green where it may go, red where not):
   - **Fixed** (25 gold): stands fast; a hand cannot move it; boulder hits and grinding wear it away.
   - **Loose** (10 gold): slides; a hand can push it. Off the table it is gone; lying on the table it can be picked up and put back for free.
   Gold comes in every second, and for gate hits and blocks worn away.
5. A boulder is heavy: a hand only nudges it, and a hand that touches the other side's boulder goes numb for 3 s (frost on it): it can
   take nothing. Hard knocks wear the boulder; a worn boulder hits a gate softer.
6. A gate hit does damage by the boulder's speed and health. The first side to break the other's gate wins; **Again** starts a new match.

## What to try on the headset

Every map at least once; how long a roll takes (the S about 3 s, the fork's short route about 1 s); whether walls of fixed blocks wear away
at a good pace; loose blocks pushed and knocked off; the fork's plaza and crossing; the thumbstick's direction; numb hands; the sounds.
Starting values to tune are constants at the top of `course.js` (sizes, rise), `rules.js` (gold, costs, damage) and `referee.js` (wear,
hand push, launch).

## Files

`maps.js` the maps; `course.js` a map fitted to a table; `rules.js` the rules; `referee.js` the host's game on Jolt; `net.js` the packet;
`logic.js` the shared state and the boards; `host.js` the host module; `app.js`, `draw.js`, `sound.js` the page.
