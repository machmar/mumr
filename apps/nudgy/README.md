# Nudgy (MUMR app)

Nudgy's mixed-reality game on MUMR: the loco (Project2's simulator core and its trained networks) in a real room, for up to four headsets.
Design: `docs/superpowers/specs/2026-12-03-nudgy-on-mumr-design.md`; plan: `docs/superpowers/plans/2026-12-03-nudgy-on-mumr.md`.
Rule 1 holds (ARCHITECTURE.md): one loco, one set of balls, one network viewer, one shared panel, for everybody and the PC view.

```bash
node tools/run.js nudgy --http                # (runs start.py) tabs: /?name=A&frame=0,0,0   /?name=B&frame=1,0.5,40
node apps/nudgy/tools/sync-core.js            # copy Project2's simulator/core, view/loco_model.js, networks/ and the core's tests here
node --test "apps/nudgy/test/core/*.test.js"  # the core's own tests
```

`core/`, `view/loco_model.js`, `networks/` and `test/core/` are copies made by `tools/sync-core.js`: never edit them here. Change
Project2's simulator, run its tests, then sync again.

| Where | What |
|---|---|
| `mumr.json` | tokens `sim` (the loco and the balls, packet 1) and `holo` (the network viewer, packet 3) |
| `start.py` | the engine's server plus `GET /networks.json` (the files in `networks/`) |
| `tools/sync-core.js` | the copy from Project2 (tested: `tools/sync-core.test.js`) |
