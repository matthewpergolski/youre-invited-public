# The memory

`memory-bank/` is a link to the project's memory, kept outside the repo. Git ignores the link, and every checkout links to the same memory, so notes do not move between worktrees. `CLAUDE.md` holds the rules that must never break. `memory instructions` prints how to write and change a fact. This file says where each kind of memory goes.

## The facts

The `memory` command writes the facts. Do not edit them by hand. Since 2026-11-12, the facts hold what the log, the decisions, and the roadmap's later and to-decide lists held.

| What | How to add it |
|---|---|
| A decision, with its reason | `memory add "..." --kind decision`. Add `--basis told` only for the developer's own words. |
| An event that git does not record (a release, a change to a database or a setting, data copied or removed) | `memory add "..." --kind event --basis seen` |
| A later idea, or a review low that is not fixed | `memory add "Roadmap, later: ..."`, or `memory add "Review low, not fixed (roadmap): #<number> ..."` |
| An open choice for the developer | `memory add "To decide, open, the developer's choice (roadmap): ..."` |

- `memory search WORDS` finds facts, then note lines. `memory search --all WORDS` also shows the facts that ended, with the reason. Search before you reverse something, and before you build again a thing that a fact names.
- **A decision ends in two cases.** A later decision overturns it: `memory add "..." --supersedes ID --reason "..."`. Or another kept place now holds it (a decision record, a rule file, a test, a frozen spec): open that place, read that it states the rule, then `memory change ID --status promoted --held-by <path> --reason "..."`. Code alone is not such a place.

## The notes

The prose notes are in `memory-bank/notes/`. They are the one part of the memory that is edited by hand.

| Note | Holds | How it changes |
|---|---|---|
| `status.md` | Where things stand now, and the queue of open features. `memory load` prints its first lines. | Rewrite it; do not append |
| `brief.md` | What the project is, and the decisions that do not change | Only when a fact in it changes |
| `howto.md`, `howto/` | An index, and one file for each subject: its commands and its traps | Only when a fact in it changes |
| `roadmap/` | Longer design notes on what may come next | As plans change |
| `specs/` | One file per feature, as it was agreed | Frozen when its feature lands |
| `runbooks/` | A longer page on one tool or procedure | When the procedure changes |

- A fact that is needed to do a thing again goes in the subject's how-to, or in a fact.
- Write what was seen, and where. Mark a conclusion as a guess.
- `memory check` does not read the notes. Whether a note is true is your job, and no tool checks a note's length.
- `tools/check_note_secrets.py` searches the notes and facts for the real values of the `.env*` files. `tools/check.py` runs it. `tools/session_check.py` runs it at session start, with the push check and the worktree queue, and speaks only about a problem.
