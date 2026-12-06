"""Check that no real secret is in the private notes. They are printed into each agent session.

    uv run tools/check_note_secrets.py

It takes the real values from the local settings files (`publish_demo.secret_values`), and searches
`memory-bank/notes/`, `facts/`, `branches/`, and `proposals/`. It prints a secret's name and the file, and never the value.
GitHub has no notes and no settings files, so there it passes.
"""

from __future__ import annotations

import sys
from pathlib import Path

# When this file is run as a script, the repo root is not on sys.path yet.
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from tools.publish_demo import Stop, secret_values

ROOT = Path(__file__).resolve().parent.parent
SEARCHED = ("memory-bank/notes", "memory-bank/facts", "memory-bank/branches", "memory-bank/proposals")


def found(root: Path) -> list[str]:
    """One line for each secret in each file of the notes. Each line has a name and a file, never a value."""
    secrets = secret_values(root)
    lines = []
    for folder in SEARCHED:
        for path in sorted((root / folder).rglob("*")):
            if path.is_file():
                held = path.read_bytes()
                lines += [f"{path.relative_to(root).as_posix()} holds the value of {where}. Take it out." for value, where in secrets.items() if value.encode() in held]
    return lines


def main() -> int:
    try:
        lines = found(ROOT)
    except Stop as stop:
        lines = [str(stop)]
    print("\n".join(lines) or "secrets in the notes: none")
    return 1 if lines else 0


if __name__ == "__main__":
    sys.exit(main())
