"""This month's GitHub Actions minutes for this repo: uv run tools/actions_minutes.py

GitHub bills each job as whole minutes, rounded up, and a private repo on the free plan has 2,000 a month.
This adds up the jobs that started this month, by workflow; a job that still runs counts its time so far.
It needs only the login as it is. It reads the runs made since the day before the month began, so it misses
a job of an older run: one that was started again this month, or one that waited more than a day to start.
It counts this repo only: the account's own total is behind the scope `user`, which the login does not have.
It counts each minute once, as a Linux runner is billed; this repo uses no other kind.
It says the pace of the month so far and the day the free minutes run out at that pace. It exits 1 at 75% of them.
It exits 2 when a call to `gh` still fails after three tries, so a caller can tell a broken count from too many minutes.
"""

from __future__ import annotations

import datetime
import math
import subprocess
import sys
import time
from collections.abc import Callable

FREE = 2000
WATCH = 0.75


def billed(started: str, completed: str) -> int:
    """The minutes GitHub counts for one job: its time, rounded up to a whole minute. Nothing for a job that did not run or has not ended."""
    if not started or not completed:
        return 0
    seconds = (datetime.datetime.fromisoformat(completed) - datetime.datetime.fromisoformat(started)).total_seconds()
    return max(0, math.ceil(seconds / 60))


def by_workflow(jobs: list[tuple[str, str, str]]) -> dict[str, int]:
    """Minutes for each workflow, from (workflow, started, completed) for each job."""
    totals: dict[str, int] = {}
    for workflow, started, completed in jobs:
        totals[workflow] = totals.get(workflow, 0) + billed(started, completed)
    return totals


def month_start(today: datetime.date) -> str:
    return today.replace(day=1).isoformat()


def pace(used: int, start: datetime.datetime, now: datetime.datetime) -> float:
    """Minutes a day, over the month so far."""
    days = (now - start).total_seconds() / 86400
    return used / days if days > 0 else 0.0


def run_out(used: int, start: datetime.datetime, now: datetime.datetime) -> datetime.date | None:
    """The day the free minutes run out at this pace, which can be past; None when they last the month."""
    per_day = pace(used, start, now)
    if not per_day:
        return None
    day = (start + datetime.timedelta(days=FREE / per_day)).date()
    return day if (day.year, day.month) == (start.year, start.month) else None


def too_many(used: int) -> bool:
    return used >= FREE * WATCH


def outlook(used: int, start: datetime.datetime, now: datetime.datetime) -> str:
    day = run_out(used, start, now)
    when = f"the free minutes run out on {day.isoformat()}." if day else "the free minutes last the month."
    return f"Pace: {pace(used, start, now):,.0f} minutes a day. At this pace, {when}"


def report(repo: str, month: str, totals: dict[str, int]) -> str:
    width = max([len(name) for name in totals] + [5])
    rows = [f"  {name.ljust(width)}  {minutes:>5}" for name, minutes in sorted(totals.items())]
    total = sum(totals.values())
    return "\n".join(
        [f"Actions minutes for {repo}, {month}:", *rows, f"  {'total'.ljust(width)}  {total:>5}", f"{total:,} of the {FREE:,} free minutes of the month.", "This repo only. The account's total needs the scope `user` on the GitHub login."]
    )


def gh(*args: str) -> list[str]:
    # A month can hold hundreds of runs, one call each: a network error on one of them is likely, so try it again.
    for attempt in range(3):
        if attempt:
            time.sleep(2 * attempt)
        done = subprocess.run(["gh", *args], capture_output=True, text=True, check=False)
        if done.returncode == 0:
            return done.stdout.splitlines()
    print(f"gh {' '.join(args)} failed:\n{done.stderr.strip()}", file=sys.stderr)
    raise SystemExit(2)


def jobs_of_the_month(repo: str, since: str, now: str, ask: Callable[..., list[str]] = gh) -> list[tuple[str, str, str]]:
    """(workflow, started, ended) for each job that started on or after `since`. A job that still runs ends `now`."""
    # A run made late on the last day of a month can start its jobs in the next one: read from a day before.
    before = (datetime.date.fromisoformat(since) - datetime.timedelta(days=1)).isoformat()
    runs = ask("api", "--paginate", f"/repos/{repo}/actions/runs?per_page=100&created=>={before}", "-q", ".workflow_runs[] | [.id, .name] | @tsv")
    found = []
    for run in runs:
        run_id, workflow = run.split("\t", 1)
        # Every attempt of the run: a run that was started again is billed again.
        for job in ask("api", "--paginate", f"/repos/{repo}/actions/runs/{run_id}/jobs?per_page=100&filter=all", "-q", '.jobs[] | [.started_at // "", .completed_at // ""] | @tsv'):
            started, _, completed = job.partition("\t")
            if started[:10] >= since:
                found.append((workflow, started, completed or now))
    return found


def main() -> int:
    now = datetime.datetime.now(datetime.UTC)  # GitHub's month turns over in UTC
    start = datetime.datetime.combine(now.date().replace(day=1), datetime.time(), datetime.UTC)
    repo = gh("repo", "view", "--json", "nameWithOwner", "-q", ".nameWithOwner")[0]
    totals = by_workflow(jobs_of_the_month(repo, month_start(now.date()), now.strftime("%Y-%m-%dT%H:%M:%SZ")))
    used = sum(totals.values())
    print(report(repo, now.strftime("%B %Y"), totals))
    print(outlook(used, start, now))
    if too_many(used):
        print(f"Too many: {used:,} minutes is {used / FREE:.0%} of the {FREE:,}, at or over {WATCH:.0%}. Cut the CI's minutes, or wait for the month to turn.")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
