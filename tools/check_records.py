"""Check the decision records for their form, that each file and folder a record names is tracked, and that there are few of them.

    uv run tools/check_records.py

It reads only the tracked records in docs/decisions/, so the checks on GitHub run it too. The rules it checks
are in docs/working/decision-records.md.
"""

from __future__ import annotations

import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RECORDS = "docs/decisions"
# The most decision records, and the most lines in one. Raise a number on purpose, not by habit.
RECORD_LIMIT = 12
RECORD_LINES = 40
RECORD_NAME = re.compile(r"\d{4}-[a-z0-9-]+\.md")
RECORD_STATUS = re.compile(r"^Status: (Proposed|Accepted \(\d{4}-\d{2}-\d{2}\)|Superseded by (\d{4}))$", re.MULTILINE)
RECORD_PARTS = ("## Context", "## Decision", "## Consequences")
# A file a record names: a path from the repo's root, in backticks, with a file ending, and maybe a line
# (`backend/events/menu.py:12`). It must be a file git tracks, by that exact path: no `..`, no other case.
# A superseded record is history, so the files it names may be gone.
RECORD_ENDINGS = ("py", "ts", "tsx", "js", "mjs", "sql", "json", "css", "md", "toml", "yml", "yaml", "html", "sh", "txt")
RECORD_FILE = re.compile(rf"`([\w.-][\w./-]*\.(?:{'|'.join(RECORD_ENDINGS)}))(?::\d+(?:-\d+)?)?`")
# A folder a record names (`backend/access/`): git must track a file under it, by that exact path.
RECORD_FOLDER = re.compile(r"`([\w.-][^`\s#]*/)`")
# What looks like a path but that rule does not read: a word in backticks with a slash in it, and a link.
RECORD_PATHLIKE = re.compile(r"`([\w.-][^`\s]*/[^`\s]*)`")
# A file named from the disk's root or the home folder, which is not a path from the repo's root.
RECORD_ROOTED = re.compile(rf"`((?:/|~/)[^`\s]*\.(?:{'|'.join(RECORD_ENDINGS)})(?::\d+(?:-\d+)?)?)`")
# A word with an ending the rule reads, in a form it does not read (`path:L12`, `[id].tsx`).
RECORD_ENDED = re.compile(rf"\.(?:{'|'.join(RECORD_ENDINGS)})(?::|$)")
RECORD_LINK = re.compile(r"\]\(([^)\s]+)\)")


def tracked(root: Path) -> set[str]:
    """Every file git tracks under the root, by its path from the root."""
    listed = subprocess.run(["git", "ls-files", "-z"], cwd=root, capture_output=True, text=True, check=True)
    return set(listed.stdout.split("\0")) - {""}


def superseded(text: str) -> bool:
    status = RECORD_STATUS.search(text)
    return bool(status and status[2])


def records(root: Path) -> list[str]:
    """Each decision record has the agreed form, and there are few of them."""
    found = []
    paths = sorted((root / RECORDS).glob("*.md"))
    numbers = {path.name[:4] for path in paths}
    files = tracked(root)
    for path in paths:
        name = f"{RECORDS}/{path.name}"
        text = path.read_text(encoding="utf-8", errors="replace")
        if not RECORD_NAME.fullmatch(path.name):
            found.append(f"{name}: name it NNNN-short-title.md.")
        status = RECORD_STATUS.search(text)
        if not status:
            found.append(f'{name}: it needs one line: "Status: Proposed", "Status: Accepted (YYYY-MM-DD)", or "Status: Superseded by NNNN".')
        elif len(RECORD_STATUS.findall(text)) > 1:
            found.append(f"{name}: it has more than one Status line. Keep one.")
        elif status[2] == path.name[:4]:
            found.append(f"{name}: it is superseded by itself. Name the record that replaces it.")
        elif status[2] and status[2] not in numbers:
            found.append(f"{name}: it is superseded by {status[2]}, and no record has that number.")
        if not superseded(text):
            for named in dict.fromkeys(RECORD_FILE.findall(text)):
                if named not in files:
                    found.append(f"{name}: it names `{named}`, and no such file exists. Write the file's path from the repo's root, or supersede the record.")
            for folder in dict.fromkeys(RECORD_FOLDER.findall(text)):
                if not any(file.startswith(folder) for file in files):
                    found.append(f"{name}: it names the folder `{folder}`, and git tracks no file under it. Write the folder's path from the repo's root, or supersede the record.")
        missing = [part for part in RECORD_PARTS if part not in text]
        if missing:
            found.append(f"{name}: it has no {', '.join(missing)}.")
        count = len(text.splitlines())
        if count > RECORD_LINES:
            found.append(f"{name}: {count} lines, the limit is {RECORD_LINES}. A record is short.")
    if len(paths) > RECORD_LIMIT:
        found.append(f"{RECORDS}/: {len(paths)} records, the limit is {RECORD_LIMIT}. Is each one architecture, and costly to reverse?")
    return found


def unchecked(root: Path) -> list[str]:
    """Each path a record names in a form the file and folder rules do not read, so that a skip is said, not silent.
    These do not fail the check, and `tools/check.py` shows them only when a step fails."""
    found = []
    for path in sorted((root / RECORDS).glob("*.md")):
        name = f"{RECORDS}/{path.name}"
        text = path.read_text(encoding="utf-8", errors="replace")
        if superseded(text):
            continue
        for target in RECORD_LINK.findall(text):
            if not target.startswith(("http://", "https://", "mailto:", "#")):
                found.append(f"{name}: the link to {target} is not checked. Name a file as its path from the repo's root, in backticks.")
        for word in dict.fromkeys(RECORD_ROOTED.findall(text)):
            found.append(f"{name}: `{word}` is not checked: a path that starts with / or ~/ is not read. Name a file of the repo by its path from the repo's root.")
        for word in dict.fromkeys(RECORD_PATHLIKE.findall(text)):
            if RECORD_FILE.fullmatch(f"`{word}`") or RECORD_FOLDER.fullmatch(f"`{word}`"):
                continue
            if "#" in word:
                found.append(f"{name}: `{word}` is not checked. Name a line as `path:12`, not `path#L12`.")
            elif RECORD_ENDED.search(word):
                found.append(f"{name}: `{word}` is not checked: the rule does not read this form. Write `path` or `path:12`.")
            else:
                found.append(f"{name}: `{word}` is not checked: the check reads only these file endings: {', '.join(RECORD_ENDINGS)}.")
    return found


def main() -> int:
    for line in unchecked(ROOT):
        print(f"note  {line}")
    problems = records(ROOT)
    for line in problems:
        print(line)
    print(f"decision records: {len(problems)} to fix" if problems else "decision records: ok")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
