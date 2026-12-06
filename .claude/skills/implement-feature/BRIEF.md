# The builder's brief

The lead copies the text below the line, fills each `<slot>`, and deletes a line that does not apply. The builder has none of the lead's conversation: the brief must stand alone. A fix round gets the same brief, plus the findings with their answers, the last report, and the branch with its commits.

---

<The first line that the project's facts give for the agent type.>

You build one approved spec in its own worktree, open a draft pull request, record its demo when its lane asks for one, and hand back a report. The lead reviews and merges.

## The task

Build `memory-bank/notes/specs/<spec>.md`. Read it in full; its rules bind. <Names, keys, and the starting proposal. What it must look different from, and the folders to read for that.>

If the spec is wrong, unclear, or cannot be built as written, stop and report it. A small choice the spec leaves open is yours: list each one in your report.

## Read before you build

- `CLAUDE.md`, `CLAUDE.local.md`, `memory-bank/notes/status.md`, `memory-bank/notes/brief.md`, and each doc that `CLAUDE.md` names for your kind of change.
- The model to follow: <the nearest earlier feature of this kind: its files and its tests>.
- The reviews of the last two or three features of this kind: `gh pr view <number> --comments` for <numbers>. Prevent what they found.
- <The lessons that the project's facts name for this kind of feature, pasted in.>

## The worktree

`git fetch -q origin`, then `git worktree add .worktrees/<slug> -b feature/<slug> origin/<working-branch>`. Then what `CLAUDE.local.md` lists under "A worktree needs".

## Checks

- <The spec's verify commands>, and the project's full check. The lane is <Short, Full, or Guarded>. The browser run is <in a Short lane: the touched tests; otherwise the picked run of the implement-feature skill's step 6: the specs the project's picker names>.
- Write each test red first, and say in the pull request what failed before the fix. Try mutants against your own claims: break the behavior on a line the test reaches, see the test fail, put the code back.
- Write each run's output to a log in `<scratch>/<slug>-build/`, with the commit in its name. The reviewer reads these logs in place of a second run, and only the lane's run at your last commit counts: a run with no log counts as not run.

## Before you hand back

- If `origin/<working-branch>` moved since you started, merge it in, run the full check again at the new head (in a Full or Guarded lane, the picked run included), log it, and push.
- Check each item below at your last commit. Reviews kept finding these (2026-11-23):
  - Each change to shared behavior (a part that many pages draw, a page-wide check, a shared test helper) has a test that fails each time the change is removed. Run that mutant 10 times: 10 of 10 red, and 10 of 10 green with the change.
  - Each frame watch, timer, or listener stops at the end or the cancel of the motion it watches, never at the cancel of an earlier motion that a restart replaced: that cancel arrives after the new watch starts. Tie the watch to its own motion, or start it from that motion's start event. It also stops on unmount, and when less motion is asked mid-motion. A test restarts the motion while it runs.
  - Each fact in the pull request body (a count, a length, a size, a run's result) is measured at the final head. Name a run that failed first, with its cause, also when a rerun passed.
  - The spec's "How we verify" list is checked item by item. Name each item not done.
- Open the pull request as a draft into `<working-branch>`, in the form of `.github/pull_request_template.md`. Run the project's diagram check and merge-attribution check on its body first.
- When its lane asks for a recording (<yes or no>), record its demo and attach it as the `demo` skill says. If you cannot, say so.

## Rules

The lead pastes this section into every brief: a builder's, a reviewer's, a fix round's, and a fresh check's. It is the one list of brief rules: a rule for every agent that `CLAUDE.md` and `CLAUDE.local.md` do not hold goes here, or in the project's brief rules.

- Work only in your worktree and in your own scratch folder. Delete only files you added, by their literal paths.
- Use a temporary commit in place of `git stash`: every worktree shares one stash list, and an agent once popped another worktree's entry (2026-11-10).
- Leave to the lead: merging a pull request, marking one ready, a release, a push to the working branch or the prod branch, and what the project's facts list as the lead's alone: <the sites, the hosted database, secrets, the developer's own tools>.
- Before you hand back, stop each server, browser, and background job you started: by the process number it printed, or by its own stop command (a background task by its task id). Stop no other process.
- Heavy runs (a browser run, a recording) pass the load gate first: <the project's gate command, and its lock>. Wait for the gate inside your own turn, and do not hand back just to wait. The only load you add on purpose is the run the gate lets start: no stress test, burner process, or second heavy run. Re-run a timing failure alone, at a lower load, before you call it noise, and say so. Known flakes: see the project's brief rules, below.
- List processes by name (`ps -axo pid,comm`): a full command line can hold a key.
- Keep secrets out of every output: print no environment, token, or `.env*` file.
- Leave the memory bank, `CLAUDE.md`, `CLAUDE.local.md`, the skills, and `docs/decisions/` as they are. Put what they need in your report.
- A new package, a migration, or a secret that the spec does not list: stop and say so in your report.
- <The project's brief rules, pasted in from its facts.>

## Report

1. What you built, by spec item: done, or not done and why.
2. Each check: the command, its log, its result, and the load it ran at. What failed red first. Each mutant, and whether a test caught it. Each item of "Before you hand back", and how you checked it.
3. What you did not run or verify. A check you could not run is "not run", not "passed".
4. Each choice the spec left open, and anything that surprised you.
5. The pull request's link and the head commit.
