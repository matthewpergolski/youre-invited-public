# 0004. The menu is data, not code

Status: Superseded by 0007
Decided: 2026-10-03

## Context
The dishes were a list in the code. The host wanted to rename, add, remove, and reorder them, to say which ones several families may bring, and to pick his own, all with no deploy.

## Decision
- The menu is one row in the `settings` table, key `menu`: an ordered list of dishes. A dish has a `key`, a `label`, and two flags, `shared` and `host`.
- A reply stores dish keys, not labels, so a rename keeps every reply.
- Until a menu is saved, `DEFAULT` in `invite/menu.py` applies.
- "Other" is always the last dish. The code adds it; it is not stored.
- A stored menu is read one way everywhere (`invite/menu.py`): a flag that is not exactly `true` is false, and a menu that is not a list of dishes is ignored.
- The host edits the menu in host mode. The save goes through `save_menu` (record 0003).

## Consequences
- Dev and prod have different menus. A test must not expect prod's dishes, and a check on prod must not change them.
- A dish that a family holds cannot be removed. A dish that two families hold cannot become a one-family dish. The host sees the reason.
- The limit is 20 dishes besides "Other".
- The `settings` table is the home for other things the host switches on or off.
