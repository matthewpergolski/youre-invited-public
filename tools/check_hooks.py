"""Check that this clone runs the git hooks in .githooks/. A clone must switch them on once, or they do nothing.

    uv run tools/check_hooks.py

Git may run a hook in .githooks/ by itself, or through a hook of its own that calls it. Both count. README.md,
under "Test it", says how to switch them on. GitHub's clones have no hooks, so there the check passes.
"""

import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
HOOKS = ".githooks"
REQUIRED = ("pre-push",)
GIT_RUNS = frozenset(
    ["applypatch-msg", "pre-applypatch", "post-applypatch", "pre-commit", "pre-merge-commit", "prepare-commit-msg", "commit-msg", "post-commit", "pre-rebase", "post-checkout", "post-merge", "pre-push", "pre-auto-gc", "post-rewrite"]
)
STAND_IN_FAILS = 3
# Not the all-zero commit of a new worktree: on that, the memory tool's block would link this throwaway repo to a memory.
HOOK_ARGS = ("1" * 40, "2" * 40, "1")
SECONDS = 15


def calls_the_hook(path: Path, name: str) -> bool:
    """Run the clone's hook in a throwaway repo, where .githooks/<name> is a stand-in that leaves a marker and fails.

    Reading the hook's text cannot tell `if false; then .githooks/pre-push; fi` from a real call. The hook counts only
    when the marker appears and the failure comes back, because a call that ignores the failure cannot stop a push.
    A hook that names this clone's folder by its full path does not count: use the form in the README.
    """
    if not path.is_file() or not os.access(path, os.X_OK):
        return False
    # A hook runs with GIT_DIR set, and tools/check.py runs inside the pre-push hook. Git must see the throwaway repo.
    # MEMORY_DIR would point the memory tool's block in the hook at the real memory.
    env = {key: value for key, value in os.environ.items() if not key.startswith("GIT_") and key != "MEMORY_DIR"}
    with tempfile.TemporaryDirectory() as folder:
        repo = Path(folder).resolve()
        subprocess.run(["git", "init", "-q", str(repo)], env=env, capture_output=True, check=True)
        marker = repo / "marker"
        (repo / HOOKS).mkdir()
        stand_in = repo / HOOKS / name
        stand_in.write_text(f'#!/bin/sh\ntouch "{marker}"\nexit {STAND_IN_FAILS}\n')
        stand_in.chmod(0o755)
        copy = repo / ".git" / "hooks" / name
        shutil.copy2(path, copy)
        try:
            done = subprocess.run([str(copy), *HOOK_ARGS], cwd=repo, env=env, stdin=subprocess.DEVNULL, capture_output=True, timeout=SECONDS, check=False)
        except (OSError, subprocess.TimeoutExpired):
            return False
        return marker.exists() and done.returncode == STAND_IN_FAILS


def hooks(root: Path) -> list[str]:
    problems = [f"{HOOKS}/{name} is missing, so a push runs no check. Restore it from git." for name in REQUIRED if not (root / HOOKS / name).is_file()]
    for path in sorted(path for path in (root / HOOKS).glob("*") if path.is_file() and path.name in GIT_RUNS):
        if not os.access(path, os.X_OK):
            problems.append(f"git cannot run {HOOKS}/{path.name}, so it passes over it. Run: chmod +x {HOOKS}/{path.name}")
            continue
        done = subprocess.run(["git", "-C", str(root), "rev-parse", "--git-path", f"hooks/{path.name}"], capture_output=True, text=True, check=False)
        runs = root / done.stdout.strip()
        if done.returncode or not (runs.resolve() == path.resolve() or calls_the_hook(runs, path.name)):
            problems.append(f'Git does not run {HOOKS}/{path.name} in this clone: {runs} does not call it. README.md, under "Test it", says how to switch it on.')
    return problems


def main() -> int:
    if os.environ.get("GITHUB_ACTIONS") == "true":
        print("git hooks: not checked on GitHub")
        return 0
    problems = hooks(ROOT)
    print("\n".join(problems) or "git hooks: on")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
