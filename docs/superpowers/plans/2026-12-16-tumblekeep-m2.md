# Tumblekeep Milestone 2 (the whole game) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Steps are test first.

**Goal:** the game as decided after the first headset run: maps on winding paths, a map picker, fixed and loose blocks that cost gold,
boulder health, gate damage and winning, numb hands, a display for each side and a general one, the ready ring, the steering arrow and
sounds. It stops where it needs a headset.

**Spec:** `docs/superpowers/specs/2026-12-16-tumblekeep-design.md` (sections "After the first headset run" and "The maps").

## Global constraints

- Rule 1: everything shared; the host simulates; pages draw; geometry from shared data in the common frame.
- Both lanes of every map are the same length and shape: blue's lane is orange's turned half a turn (`rot`) or mirrored end for end (`mirror`).
- Smaller pieces to fit longer courses: lane 0.08 m, rail 0.01 x 0.025 m, boulder radius 0.015 m (starting values).
- Original content only.

## Decisions taken here (Claude's, from the spec's open points)

- The crossing's jumps are **bridges**: the high lane's floor continues over the low lane (a real gap drops a slow boulder about 6 cm onto
  the other lane's rails). Revisit on the headset.
- The ramp, swinging log and crossbow tower wait: the two kinds of block replace the single wall first, and the pieces come after the
  headset says how blocks feel.
- Sticks, trays and each side's display stand on a small shelf just beyond each end of the table, so they never sit on a lane, whatever
  the map.
- A boulder pressed against a fixed block grinds it (damage while touching); the stuck rule stays for everything else.
- Virtual table: the button says "Move it here" once a table exists; a drag sends its last move on release.

## Tasks

1. **Course paths and maps** (`course.js`, `maps.js`): a map is orange's lane as a path in the 190 x 115 picture frame (a main route and,
   for the fork, a side route that joins it), with heights, plus plazas and open spots (level crossings: no rails). `fitCourse(table, mapId)`
   scales it to the table, makes blue by symmetry, samples curves, and returns lanes, fixtures (tagged `floor`, `rail`, `gate`, `plaza`),
   gates, sticks, trays. `locate(course, k, p)` -> `{ s (0..1 along the lane), d (off the centre line), dir (common, level), z (surface),
   onFloor }`. Tests: every map fits a 1.4 x 0.7 table, both lanes' lengths equal within 1%, locate round trips, padAt on the lane, a fixture
   list with no non-finite numbers, the fork's side route joins its main route.
2. **Rules** (`rules.js`): gold (start, income per second, rewards), costs (fixed 25, loose 10), boulder health (impacts), gate health and
   damage by speed and boulder health, winning, numb hands, the map in the state. `placeBlock(course, side, kind, at, yaw, rolling)` on the
   path. Tests for each.
3. **Referee** (`referee.js`): maps, paths, fixed blocks as static fixtures that wear and vanish, loose blocks as bodies (pushable, gone
   when they fall off the table, picked up again when they lie on the table), grinding, boulder health, gate damage, win, numb hands, two
   trays per side, gold paid on placing. Tests on Jolt.
4. **Packet and boards** (`net.js`, `logic.js`): block health and kind in the packet; the general board (map picker, table, Start, Again,
   score) and one board per side (gold, gate health, boulder, blocks, players).
5. **Page** (`app.js`, `draw.js`, `sound.js`): draw paths, blocks by wear, the ready ring, the steering arrow, the shelves, numb frost; the
   three boards; synthesized sounds (roll, hit, gate, place, crack, ready); map picker; "Move it here"; the drag's last move.
6. **Rehearsal and review**: two tabs on every map; a fresh review of the branch; fixes; README, then stop for the headset.
