# Working on the traps

What each kind has to offer: the head of `base.js`. The principles: `docs/superpowers/specs/2026-12-23-tumblekeep-traps-design.md`. The look: `../STYLE.md`.

**Tests** (from `apps/tumblekeep`): `node --test traps/road.test.js`, one map only: `node --test --test-name-pattern=^fork: traps/road.test.js`. `testkit.js` has a match with pretend hands: `started(map)`, `setTrap`, `rollAt`, `steer`, `until`.
All kinds together, that their shapes are light and lie on the road: `node --test --test-name-pattern=the.traps land.test.js`.

**Pictures** without a headset: run `node tools/run.js tumblekeep 8778 --http --no-browser` from the repo's root, open `http://localhost:8778/index.html?frame=0,0,0&room=demo`, and in the page set up a state by hand and draw it through `window.__app.draw`.
