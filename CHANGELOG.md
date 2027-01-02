# Changelog

The versions of the MUMR engine, newest first. What changed in the apps of this repository stands under **Apps**.

While the version starts with 0, the middle number goes up for a breaking change or a big feature, the last number for fixes and small additions.
What had not been tried on a headset at a version is in that version's `docs/PLAN.md`, section 4.
Versions before 0.10.0 were named afterwards, on 2027-01-02: their `package.json` says 0.1.0.

## Unreleased

## 0.10.0 - 2027-01-02 - Tumblekeep

### Added
- Physics: round bodies, a body's own gravity, boxes with cut-off edges, convex shapes and friction for each still piece.
- Room: finding the real tables in the scan and pointing at one.
- A shared stream for what the PC host simulates (`stream.js`), taken over from Jenga.
- `createApp` can ask the headset for a frame rate.
- Webcam recorder: 1080p at about three times the bits, written to the disk while it records. A page that dies leaves a file that plays.
- This changelog, and a release for every version.

### Changed
- An app's still pieces are one body per friction, so a big course no longer makes the physics run out of memory.
- A shared board is redrawn only when something on it changed.
- Webcam calibration works at 1920 x 1080.

### Fixed
- A hand or controller that nobody can see is left out, instead of being drawn on a stretched-out arm.
- One controller model per hand; several could lie on top of each other.
- One error in a frame no longer freezes the picture.
- A VR player sees a friend who kneels or sits on the floor, and a friend who is only half lined up again is not shown in the wrong place.
- The hands of a player who is lining up touch nothing, on every page.

### Apps
- **Tumblekeep** (new): a boulder siege on a real or virtual table for 1 to 4 players, with five maps, blocks, traps, living stone giants, hands and controllers, a PC view and a webcam page.
- Jenga: the PC view no longer reloads while it is being recorded.

### Known issues
- Tumblekeep: on the crossing's smallest table with a low course, the slowest boulder can stop on the bridge. Its test fails.
- The 30-cube pile test measures speed, and can fail on a slow or busy PC.

## 0.9.0 - 2026-12-31 - VR players

### Added
- Headsets without mixed reality can join with **Enter VR**: they see the scanned room, the other people, and warnings about what is near.
- Safety rules for a player who cannot see the real room: they touch nothing of the game until their line-up is sure, and for 5 seconds after.
- Line-up with a controller: stand it on the cross and lean it round.
- The line-up is kept against the headset's play area when lasting anchors are not granted.
- `?hands=off`: controllers only.

### Changed
- The wrist menu opens on a left controller too.
- The room stays when the server goes away.
- Page errors go to the server log.

### Apps
- Jenga: blocks are aimed at, turned and let go with controllers, which the PC view and the webcam page draw.

## 0.8.0 - 2026-12-15 - Controllers and props

### Added
- Controllers next to hands: the trigger pinches, the squeeze is a fist, and a pointing controller presses buttons from a distance. Everybody sees the exact controller model.
- Props: shared boxes that anyone can push, hold, throw and carry, made with a few lines in an app.
- App settings from one table, and helpers for the common frame.
- `docs/GUIDE.md`: what to use for what.
- Webcam: calibrating a laptop's own webcam with a phone as the screen, and `node tools/run.js webcam` for the calibration alone.
- Line-up sheets with a big marker each, so **Find points** places the webcam by itself. It needs the new sheets printed; lining up a headset works with the old ones.

### Changed
- Webcam people cutout remade: each person is cut out on their own and matched to their player.

### Fixed
- The light on the real walls no longer shows through people and hands in front of them.

### Apps
- The cube, the template's block and the lab's pile are props now.

### Not tried yet at this version
- Real controllers, and the light over people on a headset or a webcam.

## 0.7.1 - 2026-12-04 - Nudgy

### Added
- An app can change how feet are shown while it runs.

### Fixed
- A page that is not lined up no longer keeps an object away from the players who are.

### Apps
- **Nudgy** (new on MUMR): the toy loco and its trained networks, with balls, marks and one shared panel, a PC view and a webcam page.

## 0.7.0 - 2026-11-22 - Recorder sound

### Added
- Webcam recorder: the game's sound and the room's microphone, from a mixer, on one track or two.

### Fixed
- Webcam recorder: the H.264 setup data is rebuilt from the first key frame.

### Apps
- **Lookout** (new): a life-size bird feeder with birds that react to people, a console, a big phone that runs the simulator's own app, and real phones that can join.

## 0.6.0 - 2026-10-31 - Light

### Added
- The game can darken and mute the real room, for everybody at once.
- The game's lights light the real walls, floor and furniture, with soft shadows.
- The room's real ceiling lights, found in the scan or marked by hand.
- Boards that an app draws itself, still pressed and shared by the engine.
- Webcam: real people hide the world behind them, a video recorder, and placing the camera by hand from a headset.
- Wrist menu: a camera menu.
- The server sends files in parts, so long music tracks can be played from any place.

### Changed
- Physics: softer hands and steadier holds when a hand's tracking jumps.
- The line-up's check mark shows only while lining up.

### Apps
- Jenga: a steadier tower, a dice tower, a room garden and paper shades, furniture that fits the real room, music in step for everybody, a how-to with a ghost demo, and a webcam page.

## 0.5.0 - 2026-10-27 - Webcam and Jenga

### Added
- The webcam page: the shared world drawn over a webcam's picture, with calibration for the field of view, the lens and the delay. Every headset sees where the camera is and can move it.
- Shared boards: a menu that is one thing in the room for everybody.
- Physics: holds with a limited force, and the solver's settings for an app.

### Apps
- **Jenga** (new): a shared tower in three sizes, a die, automatic scoring, a replay when the tower falls, and your own soundtrack.

### Not tried yet at this version
- The webcam page with a real webcam, and Jenga on a headset.

## 0.4.0 - 2026-10-26 - Physics

### Breaking
- Run `npm install` once: the PC host now uses Jolt Physics, the first dependency. Without it, the slower built-in physics is used.
- The cube's packets also carry its turn and spin.

### Added
- Physics: things fall, bounce, slide, tumble, stack and come to rest, and can be held, thrown and carried on a flat hand.
- Jolt Physics on the PC host, for big piles.
- An app can let the PC host simulate a thing all the time.
- **Rule 1:** everything in the world is shared and physical, in every app and every mode.

### Changed
- The room model and the text windows are in the same place for everybody.
- A hand's speed comes from its own headset's clock, so a late packet no longer makes it look still and then fast.

### Apps
- Lab: one shared pile with any number of cubes.

## 0.3.0 - 2026-10-26 - Apps and the wrist menu

### Breaking
- The engine's client, server and tests moved into `engine/`, and `examples/` became `apps/`.
- The counter example is gone; `apps/_template` takes its place.

### Added
- `node tools/new-app.js` makes a new app from the template, and `node tools/run.js` starts an app by name.
- `createApp` makes the standard page when an app has none.
- Text windows that hang on a wall and can be moved.

### Changed
- The wrist menu is rebuilt to its design: fixed places, buttons that really move, and click sounds.

### Fixed
- A room scan that only shifts by a centimetre or so is no longer taken as a new one.

### Apps
- **Lab** (new): experiments with a pile, a stack and the line-up's drift.

### Not tried yet at this version
- The new wrist menu on a headset.

## 0.2.0 - 2026-10-23 - Room and hands

### Added
- `createApp`: sets up everything that every app's page repeated.
- One scan of the real room, kept by the server and shared by everybody, with a picker when the scan holds several rooms.
- Hand gestures for every app: pinch, fist, pointing and a flat hand.
- Real hands hide the virtual things behind them.
- The room model: a small copy of the room in which things can be moved, with your hand shown full size in the real room.
- The hand wall: a window that shows every hand and its gesture.

### Changed
- Held things follow the hand on a spring, and do not pass through walls or furniture.
- The drawn legs are gone; an app can show feet as shoes instead.

## 0.1.0 - 2026-10-22 - First shared world

The first version, with the core taken from Nudgy. Run on two headsets.

### Added
- A server that keeps the shared world, and a client core with things that are kept, things that move and the players' hands and heads.
- Line-up: two touched floor spots give everybody the same frame. It is kept in an anchor.
- Menus that every player sees and can press, and a wrist menu.
- A PC host that holds the things nobody touches.
- A PC view of the whole world.
- A player who drops out comes back to the same place within 10 seconds.
- A server log that is always on.
- The MIT licence.

### Apps
- **Cube** (new): one cube to push and hold together.
- Counter (new): the smallest example, without a headset.
