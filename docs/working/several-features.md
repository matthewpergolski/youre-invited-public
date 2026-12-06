# Several features at once

One worktree per feature, and one pull request per feature into the working branch. `CLAUDE.md` holds the rules that must never break; this file holds the rest.

## The queue
The queue is in `memory-bank/notes/status.md`, under "Open features": one line per open feature, with its worktree, its state, the files it changes, and what it waits on. Every checkout shares that one file.

## Where a worktree lives
In `.worktrees/<slug>`, inside the main checkout. Git ignores that folder, so the main checkout's linters, unit tests, and push check do not read it. A plain `grep -r` from the main checkout does: give it a folder to search.

## What may run side by side
- Write specs side by side. Before the lead starts two builders, it lists the files each will touch. Two features that share a file build one after the other: the second starts from the working branch after the first merges, so it needs no merge-in round (`.claude/skills/implement-feature/SKILL.md`, step 5).
- Build side by side up to the cap on agents and as far as the load gate allows: work with no browser runs beside them, and a browser run or a recording waits its turn (`docs/working/skills.md`, under `implement-feature`: the cap and the gate).
- A build may run in an agent of its own (the type in `docs/working/skills.md`, under `implement-feature`). The lead agent holds the queue, reads each result, and does every merge.
- `.claude/skills/implement-feature/FLOW.md` draws one feature's whole path.
- Each worktree runs its checks on ports and databases of its own, with no setting: `backend/config/checkout.py` makes the names from the checkout's path, a port and a database for each browser worker. The count of workers is `WORKERS` in that file; `BROWSER_WORKERS=1` to `8` sets it for one run.

## Merging
- The working branch stays releasable. A feature merges only after its full check pass, its review, and the checks on its pull request.
- A pull request's full check pass is `uv run tools/check.py` and the browser run its lane needs. The full browser run on every engine and size is the batch run: after a batch of merges, and before each release (`.claude/skills/implement-feature/SKILL.md`, step 6).
- A pull request opens as a draft (`gh pr create --draft`). A draft starts no job on GitHub, so pushes and description edits during the build use no Actions minutes. After the independent review passes, the lead marks it ready (`gh pr ready <number>`). That runs the checks at the head. A new commit after that runs them again.
- The lead merges only a pull request that is ready and whose checks ran, and passed, at its head. A draft never counts as green: its jobs are skipped, a skipped job reports success, and a skipped row does not fail `gh pr checks`. `uv run tools/check_merge_ready.py <number> --head <the full SHA that the last review or fresh check passed>` fails on a draft, on a head that moved, and on a job the pull request needs that did not pass at the head: `checks`, and the stack jobs when it changes their files. Run it just before `gh pr merge`, with the merge-attribution check on the final body (`--pr-body-file`).
- A pull request is merged as one commit (a squash). Its description has one form, in `.github/pull_request_template.md`: every heading there, in its order (`tools/check_merge_attribution.py` checks them).
- After each merge, every other open worktree takes the working branch in before more work there.
- After a merge, `uv run tools/hand_back.py <slug> --changed "..."` writes the line of where the feature landed into its spec, if it has one, removes the worktree, and deletes the branch. It checks first and has a `--dry-run`.
