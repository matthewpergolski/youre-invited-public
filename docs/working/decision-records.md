# Decision records

`docs/decisions/` is tracked. It holds the few decisions that shape the code, one short file each (an ADR). The memory holds the many small ones as facts (`memory add "..." --kind decision`), and points at a record instead of repeating it. `CLAUDE.md` holds the rules that must never break; this file holds the form and the rest.

## When to write one
- Write a record only when both are true: the choice is costly to reverse, and a person who clones the repo would undo it without the reason.
- Architecture only: how the system is built. How we work goes in `CLAUDE.md`. What the product must do, wording, and taste go in `CLAUDE.local.md` or a decision fact in the memory.

## Its life
- A record arrives in the diff of the feature that needs it, with `Status: Proposed`. Only the developer accepts one, after reading its text: `Status: Accepted (YYYY-MM-DD)`. An agent never writes that line on its own.
- Do not change the decision in an accepted record. Write a new record, and mark the old one `Status: Superseded by NNNN`. Correct a fact in it (a file name) when the code changes.
- A record superseded within a month was written too early.

## Its form
- File: `NNNN-short-title.md`, with `## Context`, `## Decision`, and `## Consequences`. 40 lines at most.
- Name a file by its path from the repo's root, in backticks, and a line as `path:12`. `uv run tools/check_records.py` checks the form, checks that each file a record names is a file git tracks, by that exact path, and that git tracks a file under each folder it names (a superseded record is not checked), and stops at 12 records. Raise that number on purpose, not by habit. The checks on GitHub run it. It prints a note, and does not fail, for a path it does not read: a link, a `#L` anchor, a path that starts with `/` or `~/`, another form, or another file ending. `tools/check.py` shows those notes only when a step fails. A record that supersedes itself, or has two Status lines, fails.

## Reading them
Read the records before you change how the system is built.
