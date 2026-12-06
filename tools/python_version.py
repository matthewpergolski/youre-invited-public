"""Python version has one owner: `.python-version` at the repo root.

The other four places either match that pin or are derived from it:

1. `.python-version` (owner) — the pin uv and local tools read at the root
2. `backend/.python-version` — must match the owner (Vercel’s project root is `backend/`)
3. `pyproject.toml` `requires-python` — must be `>={owner}`
4. `backend/pyproject.toml` `requires-python` — must be `>={owner}`
5. `uv.lock` and `backend/uv.lock` `requires-python` — must match their pyproject
   (uv writes these when you lock; do not hand-edit)

Keep the floor at 3.14 until Vercel supports 3.15. Then change the owner file
first, mirror it, refresh both locks, and keep the lazy imports.
"""

from __future__ import annotations

import re
import tomllib
from pathlib import Path

OWNER_FILE = Path(".python-version")

_PIN = re.compile(r"^(\d+)\.(\d+)(?:\.\d+)?$")


def read_owner(root: Path) -> str:
    text = (root / OWNER_FILE).read_text(encoding="utf-8").strip()
    if not _PIN.fullmatch(text):
        raise ValueError(f"{OWNER_FILE} must be a Python X.Y or X.Y.Z pin, got {text!r}")
    return text


def requires_from_owner(owner: str) -> str:
    return f">={owner}"


def _requires_python(pyproject: Path) -> str:
    data = tomllib.loads(pyproject.read_text(encoding="utf-8"))
    return data["project"]["requires-python"]


def _lock_requires_python(lock: Path) -> str:
    for line in lock.read_text(encoding="utf-8").splitlines():
        if line.startswith("requires-python"):
            # uv.lock: requires-python = ">=3.14"
            _, _, value = line.partition("=")
            return value.strip().strip('"').strip("'")
    raise ValueError(f"{lock} has no requires-python line")


def problems(root: Path) -> list[str]:
    """Return one line per mismatch among the five places. Empty means agreement."""
    found: list[str] = []
    owner = read_owner(root)
    expected = requires_from_owner(owner)

    backend_pin = (root / "backend" / ".python-version").read_text(encoding="utf-8").strip()
    if backend_pin != owner:
        found.append(
            f"backend/.python-version is {backend_pin!r}; it must match the owner "
            f"{OWNER_FILE} ({owner!r})"
        )

    for rel in (Path("pyproject.toml"), Path("backend") / "pyproject.toml"):
        got = _requires_python(root / rel)
        if got != expected:
            found.append(
                f"{rel} requires-python is {got!r}; derived from the owner it must be {expected!r}"
            )

    for rel, project in (
        (Path("uv.lock"), Path("pyproject.toml")),
        (Path("backend") / "uv.lock", Path("backend") / "pyproject.toml"),
    ):
        lock_got = _lock_requires_python(root / rel)
        project_got = _requires_python(root / project)
        if lock_got != project_got:
            found.append(
                f"{rel} requires-python is {lock_got!r}; it must match {project} ({project_got!r})"
            )

    return found


def main() -> int:
    root = Path(__file__).resolve().parent.parent
    found = problems(root)
    if found:
        print(f"Python version places disagree (owner: {OWNER_FILE}):")
        for line in found:
            print(f"  - {line}")
        return 1
    print(f"ok  Python version places agree (owner {OWNER_FILE} = {read_owner(root)})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
