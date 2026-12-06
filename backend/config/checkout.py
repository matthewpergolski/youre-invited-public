"""The names one checkout runs its tests under, so that a run in one worktree cannot touch another's.

Every reader takes them from here: backend/config/env.py and tools/hand_back.py and tools/check.py by import, and
frontend/playwright.config.ts by running this file, which prints them as JSON, with the count of workers. Only the
Python standard library: the Playwright config runs it outside any project.

A browser run has workers that run tests side by side. Each worker has a server on a port of its own, on a database of
its own: a copy of the run's template, which the run makes new (frontend/e2e/starting-points.sh).
"""

import hashlib
import json
import os
import sys
import tempfile
from pathlib import Path

# Above the ports people pick by hand, and below the ones an operating system gives out by itself.
FIRST_PORT = 20000
PORTS = 12000
# The most workers one browser run can have. A checkout has one port for each, in a block that is its alone.
SLOTS = 8
# The count of workers when nothing sets one. Measured on 2026-11-14, 155 chrome-phone tests: 1 worker took 430 s,
# 4 took 112 s, 6 took 75 to 85 s.
WORKERS = 6
WORKERS_SETTING = "BROWSER_WORKERS"


def names(checkout: Path | None = None) -> dict:
    path = Path(checkout).resolve() if checkout else Path(__file__).resolve().parents[2]
    tag = hashlib.sha256(str(path).encode()).hexdigest()[:8]
    first = FIRST_PORT + int(tag, 16) % (PORTS // SLOTS) * SLOTS
    template = f"invitations_e2e_{tag}_tpl"
    return {
        "template": template,
        # The two places a test starts from, written once per run from the template (frontend/e2e/starting-points.sh).
        "starting_points": {kind: str(Path(tempfile.gettempdir()) / f"{template}-{kind}.sql") for kind in ("fresh", "story")},
        "workers": [{"port": first + slot, "database": f"invitations_e2e_{tag}_w{slot}"} for slot in range(SLOTS)],
        "test_database": f"test_invitations_{tag}",
    }


def databases(found: dict) -> list[str]:
    """Every database the checkout's tests can leave on this machine. The one without `_tpl` is the single database
    that a browser run had before runs had workers (2026-11-14)."""
    return [found["template"], *(slot["database"] for slot in found["workers"]), found["template"].removesuffix("_tpl"), found["test_database"]]


def worker_count(environ=os.environ) -> int:
    asked = (environ.get(WORKERS_SETTING) or "").strip()
    if not asked:
        return WORKERS
    if not asked.isdigit() or not 1 <= int(asked) <= SLOTS:
        raise ValueError(f"{WORKERS_SETTING}={asked} is not a count of workers this checkout has room for. Give 1 to {SLOTS}, or nothing for {WORKERS}.")
    return int(asked)


if __name__ == "__main__":
    try:
        count = worker_count()
    except ValueError as wrong:
        sys.exit(str(wrong))
    print(json.dumps({**names(*map(Path, sys.argv[1:2])), "count": count}))
