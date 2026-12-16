# MUMR tumblekeep

The smallest MUMR app, on `createApp`: a shared count, each player's colour, a "hello" action, a menu, and one block that every player can
push, pick up (hand or controller) and throw. `node tools/new-app.js MyApp` makes a copy of this folder with the name filled in.

| File | What it is |
|---|---|
| `mumr.json` | what the server needs: the title, the page, the `bodies` (the props' token), `owned` (its packet type) and `host` (this app's host is `logic.js` itself) |
| `index.html` | the page: the import map for THREE, `/mumr/all.js`, `logic.js`, `app.js`. `createApp` makes the rest of the page |
| `logic.js` | the settings (one table: `M.settings.make`), the props (`PROPS`), the menu. No THREE, no DOM; the PC host runs it too |
| `app.js` | `createApp` with the above; what is drawn (`setup`, `draw`), simulated (`step`) and the app's own actions (`onAction`) |
| `app.test.js` | the logic with two pretend headsets (`engine/test/hubfake.js`) |

Run it: `node tools/run.js <name> --http`, then two tabs: `/?name=A&frame=0,0,0` and `/?name=B&frame=1,0.5,40` (add `&ctrl=1` for a
pretend controller). For headsets leave out `--http`. Test it: `node --test "apps/<name>/*.test.js"`.

Next: [docs/GUIDE.md](../../docs/GUIDE.md) says what to use for what (more props, a board everybody presses, your own drawing in `app.common`,
a PC view: `new-app --viewer`).
