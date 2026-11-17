# Lookout (MUMR app)

The Lookout bird feeder, life-size, in a real room: the product simulator's own core runs on the PC host, the host's birds fly in through a
window (or a gate) and land on the perches, the scales weigh them and the readout rail shows what the product knows. Design:
`Project4/docs/mumr/DESIGN.md` (the build book); feature list: `Project4/docs/superpowers/specs/2026-11-16-lookout-mr-speclist.md`.
Rule 1 holds: pages draw, the host simulates.

**Built so far: phases 1 and 2** (skeleton; host, flock and the birds). Not built: the console, the phone, props, light, weather, sound.

```bash
node tools/run.js lookout --http          # tabs: /?name=A&frame=0,0,0   /?name=B&frame=1,0.5,40   and the PC view: /view.html
node --test "apps/lookout/*.test.js"      # net, flight, flock and the product core's own tests (core.test.js, about a minute)
node apps/lookout/tools/sync-core.js      # copy Project4's simulator/core/ (and its test) into core/ (never edit core/ here)
node apps/lookout/tools/make-branch-tips.js   # branch.js from look/props3d.js waitingBranch (only if that asset changes)
node apps/lookout/tools/save-server.js    # dev: PNGs POSTed to :8791/save/<name>.png land in review/ (window.view.shot('name') in the PC view)
```

Dev knobs for the host (environment): `LOOKOUT_SPEED` (sim seconds per second, 1), `LOOKOUT_START` (hour of day, 7.4), `LOOKOUT_FF` (sim minutes to run before
anybody arrives), `LOOKOUT_PERCHES` (then run on until this many perches are taken: something to see at once), `LOOKOUT_SEED`.
PC view: `?shot=hero|feeder|birds|branch`, `?delay=ms`. Headset page: `?cam=1` keeps the engine's own desktop camera.

| File | What |
|---|---|
| `mumr.json` | host `host.js`; token `flock` (type 41) held by the host; type 40 `props` reserved for phase 5 |
| `host.js` | the host module: `L.World` at 10 Hz on the wall clock, F, the garden, the flock out at 20/2 Hz, the Document things it owns |
| `flock.js` | the core's birds, hawk, squirrel, cat as packet birds in the common frame (plain, tested) |
| `net.js` | packet 41: pack, unpack, blend (yaw and phase wrap), the page's `Stream` (plain, tested) |
| `flight.js` | house frame <-> common frame `F`, the garden injection into `L.GARDEN`, wall and head avoidance (plain, tested) |
| `doc.js` | settings and the Document kinds: `feeder`, `branch`, `clock`, `asnap`, `wstate` |
| `branch.js` | the waiting branch's 16 tips (made by `tools/make-branch-tips.js`; the page checks them against real three.js) |
| `draw/world3d.js` | ONE drawing module for the headset page and the PC view: house, branch, rail, birds, animals, light |
| `draw/feeder3d.js` | the house, ported from `Project4/simulator/view/scene.js buildHouse` (r128) to three r170 |
| `draw/birds.js` | instanced birds (`look/birds3d.js` parts), animation from state and clock |
| `draw/labels.js`, `draw/light.js`, `draw/animals.js` | the perch readout rail, the scene light, squirrel/cat/hawk |
| `look/` | the design package's assets (colours, fonts, materials, birds, tags, props, console face, phone live tab) |
| `core/`, `core.test.js` | the product simulator's core, copied by `tools/sync-core.js` |
| `fonts/` | Inter, Bricolage Grotesque, IBM Plex Mono (OFL), `fonts.js` loads them |

Frames: the core works in the house frame (pole at the origin, front +Z). `flight.js F` is built from the Document's `feeder` pose `{ x, y, yaw }`
(common frame; `yaw` = the heading of the feeder's front). Everything the host sends is common frame; everything the core is told goes through `F`.
