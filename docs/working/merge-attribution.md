# Merge attribution gate

Check what a publish step writes into the public artifact — author, committer, and trailer lines — not only what you wrote yourself. The merge button's side effects were the blind spot: "Rebase and merge" quietly stamps you as committer, and agent tooling can add a Co-Authored-By line. That check is a script in the merge step and in CI, not a rules reminder.

## Command

```sh
uv run tools/check_merge_attribution.py --base origin/dev
# On a PR (CI always passes the body file from the event payload; the lead passes the final body):
uv run tools/check_merge_attribution.py --base origin/dev --pr-body-file /tmp/pr-body.md
# Just before the merge, with the full commit that the last review or fresh check passed:
uv run tools/check_merge_ready.py <number> --head <full SHA>
```

On a pull request, CI runs the same check as the `Merge attribution` step of the one job in `.github/workflows/checks.yml`. The workflow listens for `pull_request` types `opened`, `synchronize`, `reopened`, `edited`, and `ready_for_review`, so a body-only edit (including a footer re-injection after a green run) re-runs the gate. A draft pull request starts no job: the job's `if` skips it, so a push or an edit during the build uses no minutes. `ready_for_review` runs the full `checks` job when the lead marks the pull request ready, after its review. An edit changes no commit, so its run does only the body's steps (this gate and the Mermaid parse), and its job is named `description`, not `checks`: a green edit run must not stand in for a red `checks` run of the same commit.

No single required check can gate the merge, so do not mark one. `checks` alone lets a footer through: an edit after a green run turns `description` red, and `checks` stays green. `description` alone waits forever on a PR whose body was never edited, because only an edit reports it. The merge gate is three things. The pull request is ready, not a draft. Every row of `gh pr checks <n>` for the head commit passes: `checks`, and `description` when it is there. And the lead's own `check_merge_attribution.py --pr-body-file` run on the final body passes just before the merge.

A draft must never look green. Its jobs are skipped, GitHub reports a skipped job as success, and a skipped row does not fail `gh pr checks` (it still exits 0). `uv run tools/check_merge_ready.py <n> --head <the full SHA that the last review or fresh check passed>` checks the first two parts. It reads the latest run of each job at the head. A run that has not started yet counts as the latest. It fails:

- on a pull request that is merged, closed, or a draft, and on a head that is not `--head`;
- when `checks` did not pass;
- when the pull request changes a file in the `paths` of `stack-checks.yml`, and `stack checks / changed` did not pass, or a side (`backend`, `frontend`) whose files changed did not pass. A side's files are the ones that the `changed` job's rule for that side matches. The tool reads the paths and the rules from the workflow file in the checkout, so they cannot drift. When `gh` lists fewer files than the pull request changes (it lists at most 100), every side counts as changed;
- when any other row failed, was cancelled, or has not ended. Only `description` (an edit made while it was a draft) and a stack side whose files did not change may be skipped.

With no stack path changed, the stack workflow does not start, and the tool needs no stack row.

A body that failed on a commit run keeps `checks` red on that commit after an edit fixes it, because a re-run of that run reads the old body: push a new commit (an empty one is fine), and never read a green `description` as the commit's result.

Deny patterns live in `tools/merge-attribution-deny.txt`. An empty file (comments only) keeps the documented defaults in `tools/check_merge_attribution.py` (AI / Cursor / Codex / bot co-author patterns).

## PR body (same check family)

With `--pr-body-file`, the gate also fails when the description:

1. Lacks a `## ` heading of `.github/pull_request_template.md`, has one twice, or has them out of their order there. The check reads the headings from the template, so the template is the one list. A heading in a code fence or an HTML comment does not count, in the template or in the body. The check reads the headings only, not the text under them. Write "None." where a section has nothing to say.
2. Lacks a mermaid code fence (` ```mermaid `)
3. Contains `CURSOR_AGENT_PR_BODY`, `Open in Cursor`, `Generated with`, or a model id slug (e.g. `gpt-…`, `claude-…`)

The next step of the job then parses each Mermaid diagram of the body with Mermaid itself, in Chrome (`tests/browser/mermaid.mjs`). GitHub shows "Unable to render rich display" for a diagram that Mermaid cannot parse, for example a `;` inside a sequence message, or a participant named `Links`. Check a body before you push it: `node tests/browser/mermaid.mjs <body.md>`. `tools/check.py root` checks every tracked Markdown file the same way.

Error text names the fix (copy `.github/pull_request_template.md`, or scrub with `gh pr edit --body-file`). Gitignored `memory-bank/` / `CLAUDE.local.md` never reach cloud agents — this tracked check is the gate.

## Merge method

Prefer:

```sh
gh pr merge <number> --squash --subject "<title> (#<number>)" --body-file <scratch>/merge.md
```

Run the attribution check **before** that command, on the PR commits. Squash fold those commits into one; a denied trailer on a PR commit can still land in the squash message. Rebase-and-merge rewrites the committer on every replayed commit — avoid it. Squash sets the published committer to GitHub (`noreply@github.com`); that is allowed and not on the deny list.

## No AI attribution

- Do not leave Co-Authored-By (or Signed-off-by) lines for Cursor, Codex, Claude, Copilot, ChatGPT, or other bots.
- Do not commit as `Cursor Agent` / `cursoragent@…`.
- Scrub agent footers from the PR body with `gh pr edit --body-file` (ManagePullRequest can re-add Cursor footers).
