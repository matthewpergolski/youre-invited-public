"""The check before a push. The git hook `.githooks/pre-push` runs this.

It checks what is pushed. So it stops the push when the folder holds a change that is not committed or
a file that git does not track, or when the commit that is pushed is not the one checked out: in each
case the checks would see other files than the push carries. (A file that git ignores is not counted:
local settings and data stay where they are.) Then it runs `tools/check.py` (the single check list) and
stops at the first failure. Switch the hook on once for each clone: README.md, under "Test it", says how.

When `tools/check.py` already passed in this checkout on the files the push carries, the push does not run it again.
Each run of `tools/check.py` removes the pass first (`forget_pass`). It writes a new one (`record_pass`) only when it ran
every check that the push runs, and the checkout's `stamp` was the same at the start and the end: nothing that is not
committed, the same tree, and no tracked file written in between. The pass names the commit's tree, so it counts for
an amend that keeps the files, and for no other files. PUSH_CHECK_FULL=1 runs the checks in spite of a pass.
"""

from __future__ import annotations

import json
import os
import subprocess
import sys
from collections.abc import Callable
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ZERO = "0" * 40
FULL_RUN = "PUSH_CHECK_FULL"
PASS_FILE = "check-pass.json"


def checks(root: Path) -> list[tuple[str, list[str]]]:
    """Each check, with its command, in the order they run. Only `tools/check.py`."""
    _ = root  # callers pass the repo; the command is the same list everywhere
    return [("the checks", ["uv", "run", "tools/check.py"])]


def decide(lines: str, *, head: str, dirty: list[str], commit_of: Callable[[str], str | None], passed: dict | None = None) -> tuple[str, str]:
    """What to do with this push: ("run", ""), ("skip", why), ("reuse", why), or ("stop", why).

    `lines` is what git gives the hook: for each ref, "<local ref> <local id> <remote ref> <remote id>".
    `commit_of` gives the commit that an id points at (a tag has an id of its own).
    `passed` is the pass of `tools/check.py` on the files of `head`, if one is kept (see `kept_pass`).
    """
    sent = [line.split() for line in lines.splitlines() if line.strip()]
    sent = [(parts[0], parts[1]) for parts in sent if len(parts) >= 2 and parts[1] != ZERO]
    if not sent:
        return "skip", "Nothing to check: this push sends no commit (a delete, or nothing new)."
    if dirty:
        shown = ", ".join(dirty[:3]) + (f", and {len(dirty) - 3} more" if len(dirty) > 3 else "")
        return "stop", f"These files are not in a commit ({shown}): a change that is not committed, or a file that git does not track. The checks would see them, and the push does not carry them. Commit them, ignore them, or put them aside, then push again."
    for ref, identity in sent:
        if commit_of(identity) != head:
            return "stop", f"{ref} is not the commit that is checked out. The checks run on the files in this folder, so they would check other code than the push carries. Check out what you push, then push again."
    if passed:
        when = datetime.fromisoformat(passed["passed_at"]).strftime("%Y-%m-%d %H:%M")
        return "reuse", f"Not run again: `{passed['run']}` passed on these exact files at {when}. To run the checks anyway: {FULL_RUN}=1 git push"
    return "run", ""


def git(*args: str, root: Path = ROOT) -> str:
    done = subprocess.run(["git", "-C", str(root), *args], capture_output=True, text=True, check=False)
    return done.stdout.strip() if done.returncode == 0 else ""


def not_committed(root: Path = ROOT) -> list[str]:
    """The files here that the commit does not hold as they are: a change that is not committed (staged or not),
    and a file that git does not track. A file that git ignores is not counted."""
    changed = git("diff", "--name-only", "HEAD", root=root).splitlines()
    untracked = git("ls-files", "--others", "--exclude-standard", root=root).splitlines()
    return sorted({line for line in changed + untracked if line})


def pass_file(root: Path) -> Path | None:
    """Where this checkout keeps its pass: in its own git folder (a worktree's is .git/worktrees/<name>), never committed."""
    folder = git("rev-parse", "--absolute-git-dir", root=root)
    return Path(folder) / PASS_FILE if folder else None


def stamp(root: Path) -> tuple[str, tuple[int, ...]] | None:
    """What the checks see here: the tree of the commit that is checked out, and the change time (ctime) of each tracked file.
    None when the checkout holds something that is not committed. An edit put back, or a switch to other files and back,
    keeps the tree but changes the change time, also when a tool puts the old modification time back."""
    tree = None if not_committed(root) else git("rev-parse", "HEAD^{tree}", root=root)
    if not tree:
        return None
    try:
        return tree, tuple(os.lstat(root / name).st_ctime_ns for name in git("ls-files", "-z", root=root).split("\0") if name)
    except OSError:
        return None


def forget_pass(root: Path) -> None:
    """Remove this checkout's pass: a run that starts may fail on the same files."""
    if path := pass_file(root):
        path.unlink(missing_ok=True)


def record_pass(root: Path, run: str) -> None:
    """Keep a pass of `run` on the files of the commit that is checked out. The caller makes sure every check passed on committed files."""
    tree, path = git("rev-parse", "HEAD^{tree}", root=root), pass_file(root)
    if not tree or not path:
        return
    written = path.with_name(f"{PASS_FILE}.{os.getpid()}")
    written.write_text(json.dumps({"tree": tree, "passed_at": datetime.now().astimezone().isoformat(timespec="seconds"), "run": run}), encoding="utf-8")
    written.replace(path)


def kept_pass(root: Path, tree: str) -> dict | None:
    """The pass kept for exactly these files (`tree`), or None. A record that cannot be read counts as none."""
    path = pass_file(root)
    try:
        kept = json.loads(path.read_text(encoding="utf-8")) if path else None
        datetime.fromisoformat(kept["passed_at"])
        return kept if kept["tree"] == tree and isinstance(kept["run"], str) else None
    except (OSError, ValueError, TypeError, KeyError):
        return None


def run(commands: list[tuple[str, list[str]]], root: Path) -> int:
    """Run each check in `root`, and stop at the first that fails. 0 when every one passed."""
    # Git hands a hook its own settings in the environment. The checks start git themselves, in other folders.
    env = {name: value for name, value in os.environ.items() if not name.startswith("GIT_")}
    for name, command in commands:
        try:
            done = subprocess.run(command, cwd=root, env=env, capture_output=True, text=True, check=False)
            failed, output = done.returncode != 0, done.stdout + done.stderr
        except OSError as error:
            failed, output = True, f"The command could not be started: {error}"
        if failed:
            print(f"FAIL  {name}\n      {' '.join(command)}\n")
            print(output.strip()[-4000:])
            print(f"\nThe push was stopped: {name} failed. Nothing was pushed.")
            return 1
        print(f"ok    {name}")
    return 0


def main() -> int:
    tree = git("rev-parse", "HEAD^{tree}", root=ROOT)
    action, why = decide(
        sys.stdin.read(),
        head=git("rev-parse", "HEAD", root=ROOT),
        dirty=not_committed(ROOT),
        commit_of=lambda identity: git("rev-parse", "--verify", "--quiet", f"{identity}^{{commit}}", root=ROOT) or None,
        passed=None if os.environ.get(FULL_RUN) or not tree else kept_pass(ROOT, tree),
    )
    if action in ("skip", "reuse"):
        print(why)
        return 0
    if action == "stop":
        print(f"The push was stopped. {why}")
        return 1
    return run(checks(ROOT), ROOT)


if __name__ == "__main__":
    sys.exit(main())
