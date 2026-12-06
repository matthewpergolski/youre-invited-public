"""Is a pull request ready to merge? It is open, not a draft, and the jobs it needs ran and passed at its head.

The lead runs it just before `gh pr merge`, beside `check_merge_attribution.py --pr-body-file`:

    uv run tools/check_merge_ready.py <number> --head <full sha the reviewer passed>

A draft starts no billed job: each job is skipped, a skipped job reports success, and a skipped row does
not fail `gh pr checks`. This check reads the latest run of each job at the head (a run not yet started
counts as the latest) and fails when:
- the pull request is merged, closed, or a draft, or its head is not `--head`;
- `checks` did not pass;
- the pull request changes a file in the `paths` of `stack-checks.yml` and `stack checks / changed` did not
  pass, or a side (`backend`, `frontend`) whose files changed did not pass. The paths and each side's rule are
  read from that workflow file in this checkout, so they cannot drift. With more files than `gh` lists, every
  side counts as changed;
- any other row failed, was cancelled, or has not ended. Only `description` (an edit made while it was a draft)
  and a stack side whose files did not change may be skipped.
With no stack path changed, no stack row is needed. Exit 0: ready. Exit 1: not ready, with each reason.
Exit 2: `gh` failed.
"""

from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
from collections.abc import Callable
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
# When this file is run as a script, the repo root is not on sys.path yet.
sys.path.insert(0, str(ROOT))
from tools import workflow_file

STACK_FILE = ROOT / ".github" / "workflows" / "stack-checks.yml"
FIELDS = "isDraft,state,headRefOid,statusCheckRollup,files,changedFiles"
MAY_SKIP = {"description", "backend", "frontend"}


def stack_rule(text: str) -> tuple[str, list[str], dict[str, str]]:
    """The stack workflow's name, its pull request `paths`, and the rule its `changed` job uses for each side."""
    flow = workflow_file.read(text)
    which = next(step for step in flow["jobs"]["changed"]["steps"] if step.get("id") == "which")
    sides = dict(re.findall(r"^\s*side (\w+) '([^']*)'\s*$", which["run"], re.MULTILINE))
    outputs = set(flow["jobs"]["changed"]["outputs"])
    if set(sides) != outputs:
        raise ValueError(f"stack-checks.yml: the `changed` job gives {sorted(outputs)}, but this check reads a `side <name> '<rule>'` line for {sorted(sides)}")
    return flow["name"], workflow_file.as_list(flow["on"]["pull_request"]["paths"]), sides


def path_filter(pattern: str) -> re.Pattern:
    """A `paths` entry as GitHub reads it: `**` crosses folders, `**/` also matches no folder, and `*` does not cross one."""
    if pattern.startswith("!") or pattern.endswith("/") or re.search(r"[?+\[]", pattern):
        raise ValueError(f"stack-checks.yml: the path {pattern!r} uses a pattern this check does not read")
    parts = re.split(r"(\*\*/|\*\*|\*)", pattern)
    return re.compile("".join({"**/": "(?:.*/)?", "**": ".*", "*": "[^/]*"}.get(part, re.escape(part)) for part in parts) + r"\Z")


def stack_jobs(pr: dict, rule: tuple[str, list[str], dict[str, str]]) -> list[tuple[str, str]]:
    """The stack jobs that must pass: none when no stack path changed; else `changed`, and each side whose files changed."""
    workflow, paths, sides = rule
    files = [one["path"] for one in pr["files"]]
    cut_short = pr["changedFiles"] > len(files)
    if not cut_short and not any(path_filter(path).match(name) for path in paths for name in files):
        return []
    changed = [side for side, pattern in sides.items() if cut_short or any(re.search(pattern, name) for name in files)]
    return [(workflow, job) for job in ("changed", *changed)]


def latest(rows: list[dict]) -> dict[tuple[str, str], dict]:
    """The latest run of each job, by (workflow, job). The rollup keeps every earlier run of the head too.
    A run with no start time yet sorts last: it is newer than every run that started."""
    found: dict[tuple[str, str], dict] = {}
    for one in sorted(rows, key=lambda r: r.get("startedAt") or "9999"):
        found[(one.get("workflowName") or "", one.get("name") or one.get("context") or "")] = one
    return found


def result(row: dict) -> str | None:
    status = row.get("status")
    return status if status not in (None, "", "COMPLETED") else row.get("conclusion") or row.get("state")


def problems(pr: dict, head: str | None = None, rule: tuple[str, list[str], dict[str, str]] | None = None) -> list[str]:
    """Each reason the pull request is not ready to merge; none when it is."""
    said = []
    if pr["state"] != "OPEN":
        said.append(f"it is {pr['state'].lower()}, not open")
    if pr["isDraft"]:
        said.append("it is a draft")
    if head and head != pr["headRefOid"]:
        said.append(f"its head is {pr['headRefOid']}, not {head}")
    jobs = latest(pr["statusCheckRollup"])
    if not any(name == "checks" and result(one) == "SUCCESS" for (_, name), one in jobs.items()):
        said.append("`checks` did not pass at the head")
    needed = stack_jobs(pr, rule or stack_rule(STACK_FILE.read_text(encoding="utf-8")))
    said += [f"{workflow} / {name} did not pass at the head" for workflow, name in needed if (workflow, name) not in jobs]
    for (workflow, name), one in sorted(jobs.items()):
        found = result(one)
        if found == "SUCCESS" or (found == "SKIPPED" and name in MAY_SKIP and (workflow, name) not in needed):
            continue
        said.append(f"{workflow} / {name}: {found}")
    return said


def gh(*args: str) -> str:
    done = subprocess.run(["gh", *args], capture_output=True, text=True, check=False)
    if done.returncode:
        print(f"gh {' '.join(args)} failed:\n{done.stderr.strip()}", file=sys.stderr)
        raise SystemExit(2)
    return done.stdout


def main(argv: list[str] | None = None, ask: Callable[..., str] = gh) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("number")
    parser.add_argument("--head", required=True, help="the full commit the reviewer passed")
    args = parser.parse_args(argv)
    pr = json.loads(ask("pr", "view", args.number, "--json", FIELDS))
    found = problems(pr, args.head)
    if not found:
        print(f"Ready to merge: #{args.number} at {pr['headRefOid']}.")
        return 0
    print(f"Not ready to merge: #{args.number} at {pr['headRefOid']}.")
    for reason in found:
        print(f"  - {reason}")
    if pr["isDraft"] and pr["state"] == "OPEN":
        print(f"After its review passes, mark it ready (gh pr ready {args.number}), and wait for its checks at the head.")
    return 1


if __name__ == "__main__":
    sys.exit(main())
