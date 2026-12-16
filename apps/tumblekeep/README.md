# Tumblekeep (working title)

A boulder siege on a table for 1 to 4 players: two sides, two lanes running downhill in opposite directions, each side's boulder rolling
at the other side's gate while that side builds walls in its way. No turns. An original game (design:
`docs/superpowers/specs/2026-12-16-tumblekeep-design.md`).

**Milestone 1, the feel test**, is what is here: the table, the course, one boulder per side, the sticks, and the wall. No gold, no other
pieces, no boulder health or gate damage yet: gate hits are only counted.

## Run it

- Headsets: `node tools/run.js tumblekeep` (the server starts the host, which needs `jolt-physics`: `npm install`).
- Two browser tabs: `node tools/run.js tumblekeep --http`, then `/?name=A&frame=0,0,0&room=demo` and `/?name=B&frame=1,0.5,40&room=demo&ctrl=1`.
  The demo room's table is too small (0.8 x 0.6 m), so press **Virtual table** on the board.
- The host's log: `apps/tumblekeep/mumr-server.log` (`tumblekeep:` lines: the table, start, launches, walls, why a boulder broke).

## How it plays

1. **Setup.** Tables big enough (at least 1.0 x 0.49 m) glow white, too small ones red. Point at a white one and pinch (or pull the
   trigger) to pick it. Or press **Virtual table**: a 1.4 x 0.7 m table appears in front of you, and a pinch on its edge drags it.
2. **Start.** Stand at your end of the table first: the end you are nearer is your side (orange or blue).
3. Your boulder builds up on its pad for 20 s. **Push your stick forward** to launch it. While it rolls, tilt the stick to push it: the
   push builds up while you hold one direction, so holding it back rocks a stuck boulder free. A controller's thumbstick tilts your side's
   stick.
4. **Walls:** pinch the brick on your tray, carry it, and let go over the lane coming at you (not on the start pad or the strip before the
   gate, and not right in front of a rolling boulder). It snaps to a 2 cm grid and turns of 45 degrees. 8 walls a side.
5. A boulder breaks at the gate (a hit for its side), when it leaves the course, or after 6 s stuck. A new one starts building.

## What to try on the headset

Picking a real table and the virtual one; how fast a boulder rolls (in the rehearsal it reached the gate in about half a second, which
may be too quick); launching and steering by hand and by controller; backing a stuck boulder out; placing walls; grabbing the other side's
stick. The starting values to tune are constants at the top of `course.js`, `rules.js` and `referee.js`.

## Files

`course.js` the course fitted to a table; `rules.js` phases, boulders, where a wall may go, the stick's push; `referee.js` the host's game
on Jolt; `net.js` the packet; `logic.js` the shared state and the board; `host.js` the host module; `app.js`, `draw.js` the page.
