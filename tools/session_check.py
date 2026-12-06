"""What a session must hear at its start. It prints nothing when all is well, because each line costs every session.

    uv run tools/session_check.py

It warns when the push check is off, when a secret is in the notes, or when an open worktree is not in the queue in
`status.md`. It always ends with success: a warning must never stop a session.
"""

from __future__ import annotations

import re
import sys
from pathlib import Path

# When this file is run as a script, the repo root is not on sys.path yet.
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from tools import check_hooks, check_note_secrets, hand_back

ROOT = Path(__file__).resolve().parent.parent
STATUS = "memory-bank/notes/status.md"
QUEUE = re.compile(r"^## Open features.*?(?=^## |\Z)", re.MULTILINE | re.DOTALL)


def worktrees_not_queued(root: Path) -> list[str]:
    """Each open worktree that the queue does not name. With no status note or no queue heading, there is no queue to compare."""
    status = root / STATUS
    if not status.is_file():
        return []
    queue = QUEUE.search(status.read_text(encoding="utf-8", errors="replace"))
    if not queue:
        return []
    return [f'The open worktree `{path.name}` is not in the queue. Add its line under "Open features" in {STATUS}.' for path, _ in hand_back.checkouts(root)[1:] if path.name not in queue.group()]


def problems(root: Path) -> list[str]:
    return check_hooks.hooks(root) + check_note_secrets.found(root) + worktrees_not_queued(root)


def main() -> int:
    try:
        lines = problems(ROOT)
    except Exception as error:  # noqa: BLE001
        # The name only: the text of an error can quote a line of a settings file.
        lines = [f"The session check did not finish ({type(error).__name__}). Run: uv run tools/session_check.py"]
    if lines:
        print("\n".join(lines))
    return 0


if __name__ == "__main__":
    sys.exit(main())
