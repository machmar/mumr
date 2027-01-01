# Tumblekeep: cleaning up after New Year's Eve, and the two-player test (2027-01-01)

Status: **approved by Marek 2027-01-01, with the changes marked "(M, 2027-01-01)".** *(M)* = Marek's word needed. *(call)* = Claude's choice, say if you want it different.

## 1. Where things stand

What was played last night is the branch `claude/tumblekeep-vr-trial`. No other branch has all of it, and it is only on this PC.

| Where | What is in it | Pushed? |
|---|---|---|
| `claude/tumblekeep-vr-trial` | The game as played: VR players, controllers, webcam page, `?hands=off` | no |
| `origin/tumblekeep` | Controllers (PR 10, merged 2027-01-01). Lacks the run 5 to 8 documents, VR players and the webcam page | yes |
| local `tumblekeep` | Runs 5 to 8 documents; lacks PR 10 | 2 commits not pushed |
| `main` | The VR players work again, as separate commits, and Jenga with controllers | yes |
| main folder, **uncommitted** | Carousel pieces go dark one by one; run 9 checklist | no |
| worktree `webxr-controller-overlap`, **uncommitted** | Fix for three controller models stacked on one hand | no |
| worktree `camera-view`, **uncommitted** | The webcam page; already in the trial branch, nothing to rescue | no |

Dry runs of the merges:
- trial + `origin/tumblekeep`: clean. Both uncommitted fixes apply to the trial branch.
- trial + `main`: 10 conflicts in 6 files (`xr/app.js` 4, `xr/session.js` 2, `index.js`, `all.js`, `xr/handmask.js`, Jenga's `tower.test.js`), because the same work went in twice.

## 2. Your remarks: what the code and last night's log say

| Remark | Today | Change |
|---|---|---|
| A held block stops a boulder, no moss | Moss comes only from a palm on the other side's boulder for 0.2 s. It never happened in the match | A hand whose held block touches the other side's rolling boulder for 0.2 s is overgrown too, and drops the block |
| The ramp is pointless | It always throws 21 to 30 cm further along the same road, so it helps the boulder. 12 throws in the match | A real kicker, nothing scripted (M, 2027-01-01): no chosen landing spot. The slab kicks, and the physics does the rest. Hit straight at a fair speed, the boulder hops a little ahead and lands on the road. Hit crooked, near the edge, or too fast, it comes down off the road: on the other road or off the table, wherever it really falls |
| Switchbacks: a bad jump off the ledge | Every boulder is pulled to a spot 7.5 cm past the ledge, whatever its speed, between tall stones | Only a straight jump at a sensible speed is helped down. Too fast or crooked goes over the stones: off the table, or onto the road to your own gate. A normal roll must still land |
| Log at least 2x, mouth at most half | Swinging trunk 40; the mouth 150, one price for all three button traps | Trunk **80**, mouth **75**, the falling road and the chisel stay 150. Each trap gets its own price *(call: "log" is the swinging trunk)* |
| Thrown blocks break things (M, 2027-01-01) | Five thrown loose blocks break a ramp; the owls can be hit too. Nothing else | The swinging trunk breaks the same way, after five hits, each one showing. The chisel too, after eight, since it costs 150 *(call)*. Not the mouth and the falling road: they lie flat in the road, and the mouth eats blocks |
| A stretched-out hand shoots out of a person when their hand is not seen (M, 2027-01-01) | Not looked into yet | Chat 2 finds the cause, with a test that shows it first. A hand nobody can see is not drawn and touches nothing, on every page and in the webcam picture |
| Webcam compression | The recording is 1280 x 720, H.264, **3.3 Mbit/s**, 58 min, 1.5 GB. The bitrate is fixed in `recorder.js`; the camera is only asked for 720p | Ask the camera for 1080p and use about three times the bits per pixel: about 22 Mbit/s at 1080p, 10 GB an hour *(call)* |
| Real tables get selected by accident | During Setup, any pinch within 0.6 s of pointing at a table picks it | A Tables page, below |

**The Tables page** opens from the general board, next to Game settings, and is shared like it (Rule 1). On it:
- point and pinch to pick a real table;
- put a virtual table here;
- size, position and turn: with fists, and with stones on the page. One fist moves it, two turn it and pull it bigger or smaller;
- height: stones.

On every other page tables are not highlighted, and the host itself refuses any change to them.

## 3. The chats

Six chats, all Opus 5.6, at most four at once. This chat plans, checks each result and merges; it builds nothing big.

**Step 1, alone. Chat 1: one branch.**
Starts from the trial branch; brings in `origin/tumblekeep`, `main`, the two uncommitted fixes and the run documents. Done when everything in section 1 is in one branch, all tests have run, and Tumblekeep, Jenga and Cube open in normal and VR view. Nothing is deleted. The result goes to `tumblekeep`. *(M: push)*

**Step 2, four at the same time, each in its own worktree cut from that branch:**

| Chat | Job | Its files |
|---|---|---|
| 2. Engine check | Review and polish last night's engine work: VR players, line-up, controllers, `?hands=off`; the stretched-out hand | `engine/` except `webcam/`, `docs/GUIDE.md` |
| 3. Game rules | The failing trap tests first; then moss for held blocks, the ramp as a kicker, switchbacks ledge, prices, trunk and chisel broken by thrown blocks | `ramp.js`, `trunk.js`, `belly.js`, `rules.js` prices, `referee.js` boulders and hands, `traps/` |
| 4. Tables page | Section 2's page, and the host's refusal | `app.js`, `logic.js`, `stand.js`, `tabledrag.js`, `referee.js` requests only |
| 5. Webcam and controllers | Recording quality; review and polish of the webcam page, Tumblekeep's and Jenga's controller work | `engine/client/webcam/`, `apps/jenga/`, Tumblekeep's `view.js`, `webcam.html` |

**Step 3, alone. Chat 6: the last review.** A fresh chat that wrote none of it, after everything is merged.

## 4. How the review works

1. **Read every commit since 2026-12-31 16:00** (chats 2 and 5). Each commit gets one line in a list: fine, fixed, or a question for you. The same change on two branches is read once.
2. **What they look for:** Rule 1 (everything shared), things that only worked for the headset in the room that night, leftovers of quick fixes, missing tests, and the guide matching the code.
3. **A bug gets a test that fails first**, then the fix. Polish stays within last night's work.
4. **Chat 6 reads the whole difference** against the state before 16:00, and only reports. Its findings go back to the chat that wrote the code.
5. **I check before merging each chat:** the difference, the tests run again, and the game opened in the browser.
6. **Tests already failing:** last night's Camera view chat counted 10 on the branch, older than last night's work: 8 about traps and their buttons, the slowest boulder on the crossing (you left that one), and the speed limit of the 30-cube pile.
   Today's runs on the trial branch hit the same groups (engine: 470 of 471 pass, Python: all 49). The full run was stopped before its end, so chat 1 makes the complete list.
   The trap failures probably come from the bigger button of run 7: on the S one place has no free spot for its button. Chat 3 fixes them first.
7. **Also to look at:** the Steam Frame averaged 48 pictures a second in the match (lowest 26), the Quests 63 (lowest 39), all out of 72.

`tumblekeep` goes into `main` only after the two-player test passes. *(M)*

## 5. The two-player test

One session, about 45 minutes, two people, switchbacks map.
- **Player A, Quest:** sees the room, plays with **hands**.
- **Player B, Rift S in Edge:** cannot see the room, plays with **controllers**. *(call: this is "the non MR headset")*

The log shows the Rift S only in tries before 19:45, and not in the match: the third headset there, the Steam Frame, ran in mixed reality. So this is the first real game with somebody who cannot see the room.

**Before you put anything on (me):** I play the whole list through with two pretend headsets on the PC, one of them blind. The real test waits until that passes.

**Settings:** starting gold 120, trickle double. The webcam records from start to end. Your remarks go into a notes file; nothing is changed during the run. Each step below leaves a line in the log, which I read afterwards.

### Part 1: safe together (10 min). If a step fails, stop: no match.
- [ ] Clear floor, Guardian on, a third person or the wall end for the Rift S cable
- [ ] Both line up; B cannot touch the game until checked, and for 5 s after
- [ ] A looks at B's controllers: drawn on the real ones, within 5 cm, near the crosses and at the far end of the room
- [ ] They walk slowly towards each other, hands out: the hands meet where B sees A's figure, and B is warned
- [ ] B leaves VR and comes back: still lined up

### Part 2: tables (5 min)
- [ ] On the main page both point and pinch at a real table ten times: nothing happens
- [ ] Tables page: A picks the real table; B sees the same one picked
- [ ] B puts a virtual table, moves, turns and sizes it with fists, then with the stones; A sees it move
- [ ] Back on the main page: the virtual table cannot be grabbed

### Part 3: drills (15 min). Each is done once by A and once by B.
- [ ] Stop the other's boulder with a held block: the hand is overgrown, the block falls, both see it
- [ ] Stop your **own** boulder with a held block: no moss
- [ ] Ramp, three rolls: straight hops ahead and lands; crooked, and too fast, land off the road. It feels like a kicker, not a script
- [ ] Five thrown blocks break a swinging trunk, eight a chisel; the damage shows
- [ ] Ledge, three rolls: straight and normal lands; too fast, and crooked, go wrong
- [ ] Prices on the stand: trunk 80, mouth 75, falling road and chisel 150; what you can't pay for is dark
- [ ] Mouth: set it, slide its button, swallow a boulder
- [ ] One controller model on each of B's hands, also as A sees them
- [ ] Each hides a hand behind their back, then puts a controller down: no stretched-out hand appears, in the other headset or on the webcam

### Part 4: one full match (15 min)
- [ ] Normal settings, played to the end, no help from me
- [ ] Each player says one thing that felt unfair and one that felt good

**Passed when:** all of part 1 and 2, every drill for both players, the match finished without a reload, at least 60 pictures a second on average for each headset, and the recording looks clean when something moves fast.

## 6. Needs your word, later

Pushing `tumblekeep`, merging it into `main` after the test, and then deleting the old branches and worktrees.
