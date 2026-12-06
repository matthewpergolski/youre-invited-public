# CLAUDE.md

General rules, for any project. This project's own rules are in `CLAUDE.local.md`; read it next.

Chat instructions override both files. Generation is cheap. Leave the change checkable.

## Work
- State assumptions. If two readings exist, ask. Do not pick silently.
- Minimum code for the asked task. No speculative features.
- Touch only the task. No drive-by refactors. Match local style.
- Name the verify command before you edit. Run it. If you cannot, say so.
- If confused, stop and name the confusion.

## Review
Lowest format that makes the change obvious:
1. STE summary — small diff.
2. Diagram — structure, sequence, state, schema. Mermaid or one SVG. Real names on edges.
3. One HTML file — behavior a diff hides. No build, no framework.
4. Video — a feature with something to see: a narrated demo (`tools/demo.py`).
Artifacts are disposable. Do not commit a viewer.

## Explain
~80% ASD-STE100 for summaries, commits, PRs or MRs (and their descriptions), etc. Not for code or identifiers.
- One action per sentence. Active voice. Imperative for steps.
- Plain words, one meaning each. Same word for the same thing. `GLOSSARY.md`, when it exists, holds the project's own words: use them in code, tests, and notes, and add to it only through the `domain-modeling` skill's rules.
- Summary: what changed, why, verify command + result, what you left alone.

## Boundaries
- Always: read surrounding code; keep public API stable unless asked; test behavior changes.
- A test must check a behavior, not raise a number. No coverage target.
- Check a UI change in a real browser, at phone and desktop size.
- Before you build a screen or an endpoint: read `docs/working/accessibility-and-observability.md`.
- Before you merge: read `docs/working/merge-attribution.md` (squash; no AI trailers).
- Small change, small check. Full check pass after a batch and before a deploy.
- Ask first: new dependency, schema/migration, CI/auth/deploy, delete a file you did not add, secrets.
- Never: commit secrets; hand-edit generated files; force-push or skip hooks unless asked; invent a command or a test result.

## Tools
Python is managed with uv. Do not use pip. Do not edit `.venv/`.

## Memory bank
`memory-bank/` links to the project's memory, outside the repo. The `memory` command reads and writes it. Edit by hand only the prose notes, in `memory-bank/notes/`. If `memory instructions` and this file disagree, this file wins.
- At session start, a hook prints what `memory load` prints. Without it, run `memory load`. Read its output.
- The status file is `memory-bank/notes/status.md`, and no other. Read it, then `notes/brief.md`, before a non-trivial change. Check `git log` before you trust the status.
- Before you run tests or touch a site: its subject in the how-to (`notes/howto.md` is the index). Before you reverse something: `memory search --all "<words>"` (the decisions). When you plan: `memory search roadmap`. To learn what a feature was meant to do: its file in `specs/`.
- A fact a later session needs, that code, git, and docs do not hold: `memory add`, after `memory search`.
- Before you say a thing cannot be done, and when told it was done before: `memory search --all "<words>"`.
- The code and git win over every note. Correct the stale note or fact in the same step.
- Never write a secret there.
- At the end of a session that changed state: update the status file. Then run `memory check --strict`, and fix what it reports.
- Before you write a note: read `docs/working/memory.md`.

## Several features at once
One worktree per feature, and one pull request per feature into the working branch. The queue is in `memory-bank/notes/status.md`, under "Open features".
- The lead agent holds the queue, reads each result, and does every merge.
- The working branch stays releasable. A feature merges only after its full check pass, its review, and the checks on its pull request.
- Build features side by side while the machine's load allows; a browser run waits its turn.
- Before you open a second feature, start a builder agent, or merge while another worktree is open: read `docs/working/several-features.md`.

## Decision records
`docs/decisions/` is tracked. It holds the few decisions that shape the code, one short file each (an ADR).
- Write a record only when both are true: the choice is costly to reverse, and a person who clones the repo would undo it without the reason. Architecture only: how the system is built.
- A record arrives in the diff of the feature that needs it, with `Status: Proposed`. Only the developer accepts one, after reading its text. An agent never writes that line on its own.
- Do not change the decision in an accepted record. Write a new record that supersedes it.
- Read the records before you change how the system is built.
- Before you write a record or change one: read `docs/working/decision-records.md`. It has the form, the limits, and where a choice goes when it is not architecture.

Done = verify passed, diff matches the task, review artifact in the reply.
