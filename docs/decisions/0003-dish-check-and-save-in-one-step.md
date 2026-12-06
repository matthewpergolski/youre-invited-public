# 0003. The dish check and the save are one database step

Status: Superseded by 0007
Decided: 2026-10-03

## Context
A dish belongs to the first family that picks it, unless the menu says several may bring it. The server checked the dish, then saved the reply in a second request. Two families that replied at the same instant could both get the dish. A menu change and a reply could cross in the same way.

## Decision
- Two SQL functions do the writes: `save_rsvp` and `save_menu`, in `supabase/schema.sql`. Each one checks and writes in one transaction.
- Both take the same advisory lock, so one write in a schema finishes before the next one starts.
- `save_rsvp` checks the reply against the stored menu and the other replies. When a dish is taken or gone, it says which one and saves nothing.
- The server checks first as well (`invite/menu.py`), to give a clear message. The database has the last word.
- The local store, used when no database is set, does the same under one lock.

## Consequences
- The dish rules are written twice: in Python and in SQL. Change both, then run `tests/database_rules.py`.
- That test needs the real database (schema `invites_test`). It is not part of `uv run python -m unittest`.
- Its same-instant checks can pass by luck. A sure test needs a way to hold the lock, and that is not built.
- Every write in a schema waits its turn. At this size nobody sees the wait.
- A later design should keep each rule in one place.
