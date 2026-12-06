---
name: implement-feature
description: Take one feature from idea to deployed and verified, in an isolated git worktree, with an agreed spec, an independent code review, and a stop before prod. Use this whenever the user wants to build, add, or implement a feature or a non-trivial change in this repo ("let's add X", "build the settings page", "implement the daily job", "/implement-feature ..."), even if they do not name the skill. Not for one-line fixes, copy changes, or questions.
---

# Implement a feature

A feature goes through the same steps every time, so that nothing is built before it is agreed, nothing merges before a reader who did not write it has checked it, and prod never changes by surprise. Each step names the least it needs; a step that does more costs the developer hours.

[`FLOW.md`](FLOW.md) draws the path as one diagram. When you change a step here, change the diagram in the same commit.

Project facts are in `CLAUDE.local.md`, `memory-bank/notes/howto.md`, and the project's `docs/working/skills.md`, under `implement-feature`: who sees a release, the agent type, the cap on agents, the load gate, the picked and batch browser runs, what gets a recording, the gate and hand-back commands, and the lessons for a kind of feature. A fact you need that is not there: ask, then write the answer there.

## Who does what

- **The developer** approves the spec (step 4), says yes to each ask-first item (step 10), watches the recording on the pull request and can say no to it (step 7), and gives the go for prod (step 11). Nothing else waits for them. Their standing yes (2026-10-31; again 2026-11-11, "push the PRs / merge once their independent reviews come back clean"): the lead merges into the working branch, and applies the working branch's migrations, when the review is clean, and explains afterward. Prod needs their word each time.
- **The lead** is the agent the developer talks to. It does steps 1 to 4, briefs each agent, reads the builder's work as an advisor, triages, merges, checks the working branch's site, and hands back. It holds the queue.
- **The builder** does steps 5 to 7 in the worktree. The lead may build a feature itself.
- **The reviewer** is a fresh subagent that did not write the code and did not brief the builder (step 8).

## Running agents

The lead keeps these rules for every agent it starts: a builder, a reviewer, a fix round, a fresh check, a consult (an agent that the lead starts to investigate and recommend, with no build).

- **Fresh per round.** Each round goes to a new agent, of the agent type the project's facts name, with a brief that stands alone: [`BRIEF.md`](BRIEF.md) for a builder or a fix round, step 8 for a reviewer, step 9 for a fresh check. Resume an old agent only for a state that lives in it alone (a process it still runs), or for a **small fix round** (one or two files, a few lines), which may go back to the builder's agent by a message, also after it was stopped (the developer, 2026-11-12). The fresh check after it is still a new agent.
- **Rules in every brief.** Each brief, a reviewer's and a fresh check's too, carries the "Rules" section of [`BRIEF.md`](BRIEF.md), with the project's brief rules pasted in.
- **Stop at hand-back.** Stop an agent (TaskStop) as soon as you have read its hand-back, and stop an agent that a fresh one replaces. A finished agent can run on and spend tokens (a reviewer ran on for 2 hours, 2026-11-12). A message wakes it, and it answers from its old view: tell the developer to ask the lead, not the agent (2026-11-02). Two agents never push to one branch.
- **Cap and load gate.** Run agents side by side where you can (the developer, 2026-11-12), up to the cap on agents that the project's facts name: builders, reviewers, fix rounds, fresh checks, and consults together (the developer, 2026-11-23). Heavy runs (a browser run, a recording) go one at a time. More agents than they can serve only wait, raise the load, slow every run, and make timing tests fail at random. Work with no browser run (docs, tools-only changes) is outside the cap, and runs while the load gate allows. Before a heavy run, an agent waits until the gate that the project's facts name opens. A run that starts before it opens fails timing tests, and a review takes hours.
- **Own scratch folder.** Each agent writes only in `<scratch>/<slug>-<round>/`. Agents that shared one folder overwrote each other's files.
- **Results on the pull request.** Post each review, fresh check, and verdict as a comment on the pull request. A restart of the machine empties the scratch folder.
- **A quiet agent.** After about an hour with no change to its pull request or worktree, look: the pull request's `updatedAt`, `git status` in the worktree, `ps -axo pid,etime,comm`. Nudge it once. If it stays quiet, stop it and give the round to a fresh agent.
- **A dead agent** (an API or billing error): its commits stay. Check the worktree, give the round to a fresh agent, and tell the developer to check billing.

## 0. Is this a feature at all?

A change is **small** when it touches one or two files and changes no rule of behavior, no schema, no secret, and nothing about security: a layout tweak, a wording change, a typo.

A small change takes the **small-change path**: no spec and no builder. Say so. Make the change on a branch, run the one check that covers it and the browser run its lane needs, open a draft pull request (step 7), and get a fresh reviewer's "merge" about its last commit (steps 8 and 9). Then step 10, a look at the working branch's site, and stop.

Everything else takes the full path. When in doubt, take the full path.

### The lane

Each change also gets a lane, by what its diff changes. The lead names the lane in the pull request's **Review** section; the reviewer may move a change to a heavier lane. Steps 6 to 8 do what the lane says.

| Lane | The diff changes | Review (step 8) | Recording (step 7) | Browser run before the merge (step 6) |
|---|---|---|---|---|
| **Short** | only tests, docs, or comments | a fresh reviewer reads the touched tests or docs. A test: it runs mutants against it and runs it. A doc: it reads the text against its purpose and each rule it changes | none | only the touched tests |
| **Full** | what a user sees or does | step 8 | for the kinds of change the project's facts name | the picked run |
| **Guarded** | access, a cookie, a code or a link, or mail | step 8 and the security review | as Full | the picked run |

The developer picked "Yes, all three" (2026-11-12). They turned down the option that kept the full browser run for a Short change, knowing that a merge without one broke a browser test (2026-11-02). Why: the review of a 44-line change to tests took 2 hours 15 minutes, because it ran every browser suite again.

## 1. Read before anything else

Read what `CLAUDE.md` names before a non-trivial change, and `CLAUDE.local.md`. Run the memory check that `CLAUDE.md` names, and fix what it reports.

Stop and say so if the working tree is dirty, or if `git log` shows that a claim in `status.md` is no longer true.

## 2. Make a worktree

Add the feature's queue line in `status.md`, marked draft, when you start the spec. Make the worktree after the spec's yes (step 4), when no open feature changes the same files (step 5). Name its slug after the spec (spec `2026-11-07-mail-daily-limits.md`, worktree `.worktrees/mail-daily-limits`): the hand-back command finds the spec by that name.

```sh
git worktree add .worktrees/<slug> -b feature/<slug> <working-branch>
```

Then do what `CLAUDE.local.md` lists under "A worktree needs". Every checkout links `memory-bank` to one shared memory; do not copy notes into the worktree. Update the queue line: approved, with its worktree. Do all later work inside the worktree.

## 3. Agree the spec

Talk it through with the developer until you both mean the same thing. Do not write code yet. When the design has many open branches, run the `grill-with-docs` skill first; its settled answers go into the spec.

Write the spec to `memory-bank/notes/specs/<date>-<slug>.md`. The queue line names that file and says draft or approved. The spec holds:

- **Goal.** One or two sentences, in the developer's words.
- **Behavior.** What a person sees or what the system does, as a short list, with the unhappy paths.
- **Out of scope.** What this feature will not do.
- **How we verify.** The exact commands, and what the developer will look at. Say what cannot be verified.
- **Ask-first items.** A new dependency, a schema change, a secret, a CI or deploy change: each needs its own yes. A choice about how the system is built comes with a proposed decision record (`CLAUDE.md`, "Decision records").
- **Risks.** What could break that is not this feature.

## 4. Get approval

Show the spec and wait for an explicit yes. A reply that only answers a question is not approval. A go for unattended work covers the build, not the spec: a spec the developer has not read is not approved (the developer, 2026-10-09: "even in the goal mindset, we should still have specs"). Write the date and the developer's words of approval at the top of the spec.

When the developer asks for more while the work runs, add it to the spec under its own heading, with the date and whether it was approved. Do not rewrite what was agreed.

## 5. Implement

Before you start a builder, list the files each open feature will touch, in its queue line. Two features that share a file build one after the other: the second worktree starts from the working branch after the first merges, so it needs no merge-in round. A shared list that each feature adds a line to counts as the same file: the second merge conflicts there.

Build what the spec says and nothing more, test first (the `tdd` skill). Use the words of `GLOSSARY.md`, when it exists. If the work shows the spec was wrong, stop and go back to step 3.

A builder gets [`BRIEF.md`](BRIEF.md), each slot filled. Add the lessons that the project's facts name for this kind of feature.

## 6. Verify

Run the spec's commands in the worktree. Write each run's output to a log in the agent's scratch folder, named with the commit it ran at. For a UI change, look at it in a real browser at phone and desktop size, and offer the developer a visible run.

- **The picked run** (Full and Guarded lanes): the browser tests that cover what the diff touches, plus the project's smoke set, picked as the project's facts say. It is needed at a commit that holds the final code before the merge: a pull request merged with no browser run broke a browser test on the working branch (2026-11-02).
- **Each merge-in of the working branch**, before the hand-back or after a review: the agent that merges it in runs the picked run again at the new head, logs it, and pushes. Merge in before the hand-back when the working branch moved since the build started: the review then reads the code that will merge.
- **The batch run** is the full browser run, on every engine and size the project has. The lead runs it under the load gate at the working branch's head after a batch of merges (when no pull request waits to merge, and at the latest at the end of its session), and the release skill runs it again at the release commit. The lead writes its commit and result in `status.md`. A failure there is a finding, fixed as a change of its own before the next release. The developer's go (2026-11-12: "ok let's make these optimizations.  how?") moved it here from each pull request.

Report what ran and what it showed, failures included, and what you could not run. Do not move on with a failing check.

## 7. Open a pull request

Push the feature branch and open a draft pull request into the working branch (`gh pr create --draft --base <working-branch> --body-file <scratch>/pr.md --assignee @me`). A draft starts no job on GitHub; the lead marks it ready after the review (step 10). Fill the form of `.github/pull_request_template.md`: every heading in order, each as its guiding comment says, the comments taken out. **Review** says "Not reviewed yet" until step 8. Parse the diagram of **How it works** with the project's diagram check before you open the pull request and after each edit of the body.

A pull request whose lane asks for one (step 0) gets a narrated recording, phone and desktop, made with the `demo` skill ("Record it"). The video stays on GitHub, with no Claude artifact page. Attach it as soon as the automatic privacy checks pass; the developer watches it on the pull request, and on a no, remove it with the project's command and record again (the developer, 2026-11-01). A builder that cannot record says so, and the lead records it.

Give the developer the link at once, and do not wait for them. Keep the description true as the work goes on: the developer reads it in place of the diff.

### When a builder did the build: the lead's read

- Measure the diff against the spec, item by item. Look for what was built that the spec did not ask for.
- Run one quick check yourself; leave heavy runs to the load gate.
- Look at the page in a browser when the feature has one.
- Write what to change and why. Make a small fix yourself, or give a fix round to a fresh agent. Record it in the pull request.

## 8. Independent review

The developer's rule (2026-10-31): a merge needs an independent review at the final commit, or a fresh check of everything since the last one. A green CI and the lead's own reading do not count.

Start a fresh agent with no memory of this session. It changes no file; a mutant it puts back. Give it the spec, the lane, the diff range (`git diff <working-branch>...HEAD`), the builder's report, and the logs; not your conclusion. It looks for: correctness, security, behavior that differs from the spec, and tests that would still pass if the behavior broke.

**Logs, not a second run.** In the Full and Guarded lanes, the reviewer reads the builder's logs at the head in place of a second picked run (the developer's yes, 2026-11-12). It runs again only what it doubts, and what the guards below ask, and its review names the log it relied on for each area. Four guards:

- A log counts only when it is the lane's run at the exact commit under review. For an area whose log is missing, failed, or from an older commit, it runs that suite itself, under the load gate. A missing log of a merge-in's run (step 6) is a medium finding.
- It runs one real check in each area itself (unit, browser, the visible result), and mutants of its own against the tests the diff adds: it breaks the behavior on a line the test reaches, sees the test fail, and puts the code back. In the browser, it runs both of these:
  - a targeted run of the specs that cover the diff, on each engine that the picked run left out, also when it has no findings;
  - the specs its findings touch.
- It reads every line of the diff.
- Step 6's picked run at the final code is still required; a picked run that the reviewer logs itself at the head meets it.

A Short change gets the review its lane names (step 0). Each reviewer ranks findings high, medium, or low, with file and line, keeps confirmed problems apart from suspicions, and ends with a verdict: "merge" or "fix first". Low findings alone mean "merge".

The **security review** of the Guarded lane: the reviewer also tries to get in without the link, and reads the change with the user-level `security-audit` skill in guidance mode.

Post the findings on the pull request as they came (`gh pr comment <number> --body-file <file>`), with no attribution footer.

## 9. Triage and fix

Answer each finding in writing: **fixed**; **accepted** or **rejected**, with the reason; or **later**: a low finding that a user would not notice gets a fact, with the pull request's number: `memory add "Review low, not fixed (roadmap): #<number> ..." --basis seen`. A finding outside the diff goes there too (a low) or to its own spec (anything more); never into this pull request, and it does not change the verdict. Put each finding and its answer in the pull request's **Review** section.

- A "merge" verdict whose lows no user would notice starts no fix round: answer each "later". A low that a user would notice is fixed, as below.
- Otherwise a fresh agent does the fixes (or the builder's agent, for a small fix round: "Running agents"), from [`BRIEF.md`](BRIEF.md) with the findings and their answers. It runs step 6 again at its last commit, the picked run included (Full and Guarded lanes), and logs each run.
- Each fix round gets its own fresh check, before the merge. It reads the round's diff (`git diff <checked commit>..HEAD`, from the commit that the last review or fresh check read), confirms each finding's answer, runs the checks that cover the changed files, and reads the round's logs by step 8's **logs, not a second run**: the round's log must show step 6's picked run at the head. A scoped check took 15 minutes; a full re-run took over 2 hours (2026-11-12).
- The loop ends on a "merge" verdict about the last commit.

## 10. Land on the working branch

When the verdict is "merge", mark the pull request ready (`gh pr ready <number>`). Wait until its checks pass for its last commit: just after a push, GitHub still shows the run of the commit before. When `status.md` says the CI workflows are off, the local stand-in run that it names takes their place. A check that fails on GitHub and passes here is a finding: fix the cause.

If the working branch moved after the review, a fresh agent merges it in, from [`BRIEF.md`](BRIEF.md), under step 6's rule. Then a step 9 fresh check reads the merge's own changes (`git show --remerge-diff <merge commit>`) and where the two features meet, and passes the new head.

Then, in order:

1. Each ask-first item in the spec has the developer's own yes. If one does not, wait.
2. Apply any schema change to the working branch's database.
3. Run the gates that the project's facts name, just before the merge: the ready check with the full commit that the last review or fresh check passed, the merge-attribution check on the final body, and the demo check (tell the developer its result; a warning does not stop the merge).
4. Merge as one squash commit, pinned to the commit that the last review or fresh check passed:

```sh
gh pr merge <number> --squash --match-head-commit <full SHA> --subject "<title> (#<number>)" --body-file <scratch>/merge.md
```

The body is the pull request's Summary and its verify line. No AI or bot Co-Authored-By trailers; `docs/working/merge-attribution.md` has the details.

Pull the merge into the main checkout. Every other open worktree takes the working branch in. When this feature meets one that merged after its spec was written, name each meeting, say what must hold there, and have a test added before the second one merges. Wait for the deployment, then check the working branch's site as `CLAUDE.local.md` describes.

## 11. Stop before prod

Report to the developer (the end of this file says how), and offer the `demo` skill. Do the hand-back (step 12) now. Release to prod only on an explicit go, with the `release` skill.

## 12. Hand back

Run `memory add "..." --kind decision` for each new decision. In `memory-bank/notes/`: rewrite `status.md`, and add each new trap to its subject in `howto/` (a new subject gets a line in `howto.md`). Update `README.md` if a fact in it changed. Run `memory check --strict`; it must pass before the worktree goes.

The spec stays in `memory-bank/notes/specs/`, with a line at its top: where it landed (the commit) and what changed after approval. From then on it is frozen.

Then run the project's hand-back command in the main checkout, `--dry-run` first: it makes the checks of the block below, the ignored files included, then writes the landed line and removes the worktree and the branch. When it writes no landed line (a slug that differs from the spec's name), write it by hand. When it refuses because the local branch is ahead of the merged head (a merge-in that was not pushed), prove nothing is lost (`git diff <local head> <squash commit>` is empty) before you reset the branch to the merged head. A prototype whose pull request closed unmerged is removed by hand, with every database that the hand-back command drops (`databases()` in `backend/config/checkout.py`). Without such a command:

```sh
gh pr view <number> --json state,headRefOid   # MERGED, and the commit that was merged
git rev-parse feature/<slug>                   # the same commit
git ls-remote origin feature/<slug>            # gone, or the same commit
git -C .worktrees/<slug> status --ignored      # keep each ignored file you need; cmp each .env file with the main checkout's
git worktree remove .worktrees/<slug>
git branch -D feature/<slug>
git fetch --prune
```

## What to tell the developer at the end

Short, in this order:

1. What changed, as a person sees it, with the link to the pull request.
2. Verification: each command and its result. What was not verified.
3. Review: each finding and its answer.
4. Where it is live, what waits on them, and a short list of what to check on the working branch's site: they check it themselves (2026-10-31).

