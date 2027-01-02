# RULE 1 OF THIS ENGINE: EVERYTHING IS SHARED AND PHYSICAL, ALWAYS

**Every thing in the world is one thing for everybody, at all times, in every app and every mode, tests and experiments included.**

- If one player sees it, every player sees it, in the same real place, turned the same way.
- If one player can touch, push, grab or move it, every player can, with their own hands.
- Any hand shown anywhere (a ghost hand, a big "hand IRL" hand) is shown in the same place on every headset, whoever's hand it is.
- Nothing is simulated or kept on one page only. A moving thing is a **Body** (a token; the holder sends its state). A placed thing
  is in the **Document**. Geometry that ties them together (a room model, a window on a wall) is worked out in the **common frame**
  from shared data (the server's room), never from a page's own floor plan or own scan.
- No "local only for a quick test" mode. A thing that is not shared is a bug, not a feature.
- The only per-player things are what a person carries and the others still see: their menu, their wrist card, their hands.

Before building, changing or reviewing anything, check it against this rule. Full text: docs/ARCHITECTURE.md, "Rule 1".
(Marek, 2026-10-26, after the lab's pile ran per page and the room model was worked out in each page's own frame.)

---

Read first: `docs/GUIDE.md` (what to use for what, coordinates, hands and controllers, testing, pitfalls: enough to write an app), then as needed `docs/ARCHITECTURE.md`, `docs/PLAN.md`, `docs/HOWTO-NEW-APP.md`, `APPS.md`.

**Tumblekeep has a house style, "Sleeping giants".** Before designing, modelling or changing anything a player sees or hears in it (maps, pieces, boards, effects, sounds, the PC and webcam views), read `apps/tumblekeep/STYLE.md` and look at its pictures (`apps/tumblekeep/art/`, references in `art/refs/`), then build from them. (Marek, 2026-12-19.)

---

**The engine has versions: `CHANGELOG.md`, tags `vX.Y.Z`, and a GitHub release for each** (issue #11). In the same commit as a change that somebody using the engine or an app would notice, add a line under "Unreleased" in `CHANGELOG.md` (one line per bullet, never wrapped: a release page keeps line breaks). What a game changes goes under "Apps".

To release, when Marek asks for it:

1. Pick the number: while it starts with 0, the middle one goes up for a breaking change or a big feature, the last one for the rest.
2. In `CHANGELOG.md`, put `## X.Y.Z - YYYY-MM-DD - Name` under an empty `## Unreleased`; then `npm version X.Y.Z --no-git-tag-version` (`engine/test/version.test.js` checks that they agree).
3. Run the tests, commit, `git tag -a vX.Y.Z -m "MUMR X.Y.Z"`, push `main` and the tag.
4. `awk '/^## /{p=index($0,"## X.Y.Z ")==1;next} p' CHANGELOG.md > notes.md` (a scratch file), then `gh release create vX.Y.Z --verify-tag --title "X.Y.Z - Name" --notes-file notes.md`.

A released tag stays on its commit: never move one, and never rewrite `main`'s history.
