---
name: answer-saving
description: "Checks that paper-gym never loses an answer, by running the real saving code of the player in every order of events within a bound. Use before and after any change to how player/index.html stores, merges, retries or clears answers, or to PUT state in gym.py, and when someone reports a lost or outdated answer."
---

# Answer saving

**The promise.** An answer that you typed never disappears unless you replaced or cleared it yourself, and the paper shows your newest one.

**The harm.** You lose study work without a message. It happens with two tabs open, a stopped `gym.py`, or a tab closed at the wrong moment, so normal testing rarely shows it.

## Does my change need this?

Yes, if it touches any of these:

| File | Covered code |
|---|---|
| `player/index.html` | `touch`, `set`, `merge`, `adopt`, `norm`, `olds`, `stash`, `unstash`, `save`, `flush`, `earlier`, `put`, `load`, `route`, `home` |
| `player/index.html` | the `pagehide` and `hashchange` listeners, the 2-second poll, the `again` click, the `w` and `k` inputs |
| `gym.py` | the `("PUT", "state")` branch in `App.go` |

**Last confirmed in step with the code:** `31e8531f0152e529f0804dae9f89d62694f47882`

See what changed since then:

    git diff 31e8531f0152e529f0804dae9f89d62694f47882 -- player/index.html gym.py

If git does not know that commit, treat the check as out of step and follow "Update the check".

## Run it

You need Node 18 or later. There is nothing to install. Run from the repository root.

    node .claude/skills/answer-saving/check.mjs              # 40 seconds. Every change.
    node .claude/skills/answer-saving/check.mjs --deep       # 3 minutes. Before you merge.
    node .claude/skills/answer-saving/check.mjs --wide       # 20 minutes. After a change to `merge` or to the stamps.
    node .claude/skills/answer-saving/check.mjs --mutants    # 1 minute. After a change to check.mjs.
    python3 .claude/skills/answer-saving/server.py           # 1 second. After a change to PUT state in gym.py.

The times are from a machine with two cores. A pass prints `ok` for each scope and exits 0. `--wide` stops after 5 minutes per search and says how many steps it covered completely.

## What it does

`check.mjs` loads the script from `player/index.html` as it is. Only the drawing functions are switched off. It gives the script a stand-in for the page, the clock, `localStorage` and `gym.py`. Then it tries every order of these events: open a tab, type, clear, start a save, the save arrives, the reply arrives, a connection fails, go to "All papers" and back, close a tab, a tab dies.

After every order it lets the open tabs finish saving, opens the paper once more, and checks three rules:

- **NothingLost.** Every answer that you did not replace or clear is still there, as the answer or behind "Bring back my earlier answer".
- **NewestShown.** The answer on screen is the one you typed last.
- **SavingEnds.** Every tab finishes saving.

You replace an answer when you type while it is on screen. You clear everything that the tab shows, earlier answers included.

## Read a failure

A failure prints the shortest story that loses an answer, one event per line. First decide whether it is real:

1. Do the steps in a browser with `python3 gym.py up --no-agent` and two tabs. Or write them as a test in `tests/test_player.py`, which has `open`, `stop`, `start` and `saved` for this.
2. If the answer is lost there too, it is a **bug in the player or in gym.py**. Report the story. Fix the code only if you were asked to. Never relax a rule to get a pass.
3. If the browser keeps the answer, the **stand-in is wrong**. Compare `World` in `check.mjs` with the code that behaved differently, and correct `World`. If `save` in `World` is suspect, run `server.py`.

`expected exactly one ... in the player; update check.mjs` means that the covered code changed, not that an answer was lost. Go to "Update the check".

## Update the check

1. Read the diff from the sync commit. For each covered part that changed, decide whether the event list in `events` and `step` still holds. A new way to write or drop an answer needs a new event.
2. If a line in `MUTANTS` no longer matches, point it at the new code that guards the same thing. Do not delete it, unless that guard is gone on purpose.
3. If you add a guard, add a mutant that removes it.
4. If the code starts to measure stamps, or to use the save counter for more than "is it current", correct `fingerprint`. It treats situations as the same when they differ only in those.
5. Run `--mutants`, `server.py` and `--deep`. Every mutant must say `caught`.
6. Commit the code. Then set the sync commit above to that commit, but only if you confirmed steps 1 to 4 for it.

## What a pass does not cover

- More tabs, answers, clears or failures than the scope line says. `--wide` is not complete. On 2026-12-26 it covered every order of up to 10 steps for exercise answers.
- An answer that comes back. If `gym.py` saves but its reply is lost, text that you corrected or cleared right after can return. Nothing is lost, so no rule catches it. A new rule would need the player to know that its last save may have arrived.
- Two writes in the same millisecond, or a computer clock that jumps backwards. Both can make an older answer count as the newest.
- More than one exercise at a time, parked exercises, minutes spent, and a question that changes while you answer it. `tests/test_player.py` has cases for some of these.
- A full or disabled `localStorage`, a hand edit of `state/`, two `gym.py` processes, or a power cut while `gym.py` writes its file.
- A save that reaches `gym.py` after its tab was closed. The check assumes that it arrived before the close or never.
