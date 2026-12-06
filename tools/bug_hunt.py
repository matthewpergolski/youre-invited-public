"""A bug hunt's book-keeping: the plan, the rounds, the stop rule, and the list of finds. The `bug-hunt` skill runs it.

    uv run tools/bug_hunt.py start [--hours 2]        in the hunt's worktree: build the site, start the list
    uv run tools/bug_hunt.py plan                     what to try, and what each round has tried
    uv run tools/bug_hunt.py sweep [--safari]         the page-wide checks on every visitor, theme, and look: its leads
    uv run tools/bug_hunt.py confirm <slug> --project chrome-phone --what "..." --steps "..."
                                                      run e2e/hunt/<slug>.spec.ts 3 times; keep it only if it fails 3 times
    uv run tools/bug_hunt.py drop <slug> --why "..."  a lead that is not a find: on purpose, or not a bug
    uv run tools/bug_hunt.py round --tried use-two-tabs,input-emoji
                                                      end a round; say whether the hunt goes on or stops
    uv run tools/bug_hunt.py end                      write what the hunt cost

The list is `memory-bank/notes/bugs/<name>.md` (the name is the day, `--name` to change it, `--notes` for another
folder). The tool writes it from `<name>/hunt.json` while the hunt runs; after `end`, the list is the developer's to mark.
A find is a test that failed 3 times in 3 runs. `confirm` commits that test, and only that test, on the hunt's branch
(`hunt/...`). A find's picture is the one the test took when it failed, and it is not taken when the privacy guard of
the recordings saw something on the screen (e2e/hunt/kit.ts).
"""

from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FRONTEND = ROOT / "frontend"
HUNTS = FRONTEND / "e2e" / "hunt"
NOTES = ROOT / "memory-bank" / "notes" / "bugs"
ON_PURPOSE = "on-purpose.md"
QUIET_ROUNDS = 3
RUNS = 3
SLUG = re.compile(r"[a-z0-9]+(?:-[a-z0-9]+)*")
PROJECTS = ("chrome-phone", "chrome-desktop", "safari-phone", "safari-desktop")

# What a hunt tries. A round names the ones it tried; the next round starts with the ones no round has tried.
PLAN = {
    "sweep": "the page-wide checks on each visitor, theme, and look (`sweep`), in both engines",
    "input-long-short": "odd input: a very long and a one-letter name, household, and note",
    "input-emoji-accents": "odd input: emoji, accents, and letters of other alphabets",
    "input-blank-lines": "odd input: blank lines, only spaces, and spaces around the words",
    "input-pasted": "odd input: pasted text with tabs, line breaks, and markup",
    "input-twice": "odd input: one name typed twice, and two households with one name",
    "use-double-tap": "odd use: a double tap on each button that sends something",
    "use-back-reload": "odd use: Back, and reload, in the middle of an edit",
    "use-two-tabs": "odd use: two tabs of one visitor, and a change in one of them",
    "use-slow-answer": "odd use: every answer late (`slowAnswers`), and one held (`holdAnswer`) while the person goes on",
    "use-failed-answer": "odd use: an answer that fails, and no network (`failAnswers`)",
    "use-old-tab": "odd use: an old tab after a change from another visitor",
    "use-keyboard": "odd use: the keyboard alone, from the first control to the last",
    "use-320": "odd use: 320 px wide",
}


class Stop(Exception):
    pass


def now() -> datetime:
    return datetime.now().astimezone().replace(microsecond=0)


def verdict(statuses: list[str]) -> str:
    """kept: it failed every run. flaky: it failed some. passes: it failed none."""
    failed = sum(status in ("failed", "timedOut") for status in statuses)
    if len(statuses) != RUNS:
        raise Stop(f"The test ran {len(statuses)} times, not {RUNS}. A find's file holds one test.")
    return "kept" if failed == RUNS else "flaky" if failed else "passes"


def statuses(report: dict) -> list[str]:
    found: list[str] = []

    def walk(suite: dict) -> None:
        for spec in suite.get("specs", []):
            for test in spec.get("tests", []):
                found.extend(result["status"] for result in test.get("results", []))
        for inner in suite.get("suites", []):
            walk(inner)

    for suite in report.get("suites", []):
        walk(suite)
    return found


def next_step(state: dict, at: datetime) -> str:
    """What the hunt does after a round: go on, or stop, and why."""
    rounds = state["rounds"]
    started = datetime.fromisoformat(state["started"])
    if (at - started).total_seconds() >= state["hours"] * 3600:
        return f"stop: the time is up ({state['hours']:g} hours)"
    if len(rounds) >= QUIET_ROUNDS and not any(one["new"] for one in rounds[-QUIET_ROUNDS:]):
        return f"stop: {QUIET_ROUNDS} rounds in a row found nothing new"
    untried = [key for key in PLAN if not any(key in one["tried"] for one in rounds)]
    return f"go on: round {len(rounds) + 1}" + (f", starting with {', '.join(untried)}" if untried else ", trying each item again in other visitors, sizes, and engines")


def clock(stamp: str) -> str:
    return datetime.fromisoformat(stamp).strftime("%H:%M")


def render(state: dict) -> str:
    started = datetime.fromisoformat(state["started"])
    ended = datetime.fromisoformat(state["ended"]) if state.get("ended") else None
    lines = [
        f"# Bug hunt {state['name']}",
        "",
        f"What was hunted: commit `{state['commit']}`, on this Mac, in the local preview with made-up invitations. The finds' tests are on the branch `{state['branch']}`, which is never merged as it is.",
        "",
        (
            f"Cost: {round((ended - started).total_seconds() / 60)} minutes of agent time, {started:%H:%M} to {ended:%H:%M}, {len(state['rounds'])} rounds, {len(state['finds'])} finds. Why it stopped: {state['why']}."
            if ended
            else f"Running since {started:%H:%M}, limit {state['hours']:g} hours. {len(state['rounds'])} rounds so far."
        ),
        "",
        f"Mark each find **fix**, **on purpose**, or **later**. Nothing is fixed before that. A find marked on purpose goes to `{ON_PURPOSE}`, so the next hunt skips it.",
        "",
        "## Finds, newest first",
        "",
    ]
    if not state["finds"]:
        lines.append("None.")
    for find in reversed(state["finds"]):
        picture = f"Picture: `{find['picture']}`." if find.get("picture") else find.get("no_picture", "No picture.")
        lines.append(
            f"- **{find['slug']}** ({find['project']}): {find['what']} Steps: {find['steps']} Test: `frontend/e2e/hunt/{find['slug']}.spec.ts`, failed {RUNS} of {RUNS}. {picture} Mark: "
        )
    lines += ["", "## Rounds", ""]
    if not state["rounds"]:
        lines.append("None yet.")
    for number, one in enumerate(state["rounds"], 1):
        tried = ", ".join(one["tried"]) or "nothing named"
        lines.append(f"- Round {number}, {clock(one['from'])} to {clock(one['to'])}: tried {tried}. New finds: {one['new']}.")
    lines += ["", "## Leads not kept", ""]
    if not state["dropped"]:
        lines.append("None.")
    for lead in state["dropped"]:
        lines.append(f"- **{lead['slug']}**: {lead['why']}")
    return "\n".join(lines) + "\n"


class Hunt:
    def __init__(self, name: str, notes: Path):
        self.name, self.notes = name, notes
        self.folder = notes / name
        self.file = self.folder / "hunt.json"
        self.list = notes / f"{name}.md"

    def load(self) -> dict:
        if not self.file.exists():
            raise Stop(f"No hunt named {self.name} in {self.notes}. Start one: uv run tools/bug_hunt.py start")
        return json.loads(self.file.read_text(encoding="utf-8"))

    def save(self, state: dict) -> None:
        self.folder.mkdir(parents=True, exist_ok=True)
        self.file.write_text(json.dumps(state, indent=2) + "\n", encoding="utf-8")
        self.list.write_text(render(state), encoding="utf-8")


def git(*args: str) -> str:
    return subprocess.run(["git", *args], cwd=ROOT, capture_output=True, text=True, check=True).stdout.strip()


def hunt_branch() -> str:
    branch = git("branch", "--show-current")
    if not branch.startswith("hunt/"):
        raise Stop(f"This checkout is on {branch or 'no branch'}. A hunt runs in its own worktree, on a branch hunt/<name>.")
    return branch


def start(hunt: Hunt, hours: float) -> None:
    branch = hunt_branch()
    if hunt.file.exists():
        raise Stop(f"The hunt {hunt.name} is already started: {hunt.list}")
    built = subprocess.run(["bun", "run", "build"], cwd=FRONTEND, capture_output=True, text=True, check=False)
    if built.returncode:
        raise Stop("The site's build failed: cd frontend && bun run build")
    state = {"name": hunt.name, "commit": git("rev-parse", "--short", "HEAD"), "branch": branch, "started": now().isoformat(), "hours": hours, "rounds": [], "finds": [], "dropped": []}
    hunt.save(state)
    print(f"Started {hunt.name} on {branch} at {state['commit']}. The list: {hunt.list}")
    kept = hunt.notes / ON_PURPOSE
    print(f"Before you keep a find, read what is on purpose: {kept}" if kept.exists() else f"No list of what is on purpose yet ({kept}).")


def run_three_times(spec: Path, project: str) -> tuple[list[str], Path]:
    with tempfile.TemporaryDirectory() as scratch:
        report = Path(scratch) / "report.json"
        env = {**os.environ, "PLAYWRIGHT_JSON_OUTPUT_NAME": str(report), "SAFARI": "1" if project.startswith("safari") else ""}
        command = ["bunx", "playwright", "test", str(spec.relative_to(FRONTEND)), f"--project={project}", f"--repeat-each={RUNS}", "--retries=0", "--reporter=json"]
        subprocess.run(command, cwd=FRONTEND, env=env, capture_output=True, text=True, check=False)
        if not report.exists():
            raise Stop(f"Playwright wrote no report. Run it by hand: cd frontend && {' '.join(command[:4])} --project={project}")
        return statuses(json.loads(report.read_text(encoding="utf-8"))), FRONTEND / "test-results"


def confirm(hunt: Hunt, slug: str, project: str, what: str, steps: str) -> None:
    # A find's test is committed, so only on the hunt's own branch: never on dev, main or a feature.
    hunt_branch()
    state = hunt.load()
    if not SLUG.fullmatch(slug):
        raise Stop(f"A slug is plain words with dashes: {slug!r}")
    if any(find["slug"] == slug for find in state["finds"]):
        raise Stop(f"{slug} is already a find.")
    spec = HUNTS / f"{slug}.spec.ts"
    if not spec.exists():
        raise Stop(f"No test {spec.relative_to(ROOT)}. Write the find's test first: it shows the fault, and fails.")
    runs, results = run_three_times(spec, project)
    seen = verdict(runs)
    if seen != "kept":
        failed = sum(status in ("failed", "timedOut") for status in runs)
        print(f"Not kept: {slug} failed {failed} of {RUNS} runs on {project}. " + ("Flaky: make it fail every time, or drop it." if failed else "It passes: it shows no fault."))
        return
    # Playwright empties test-results at the start of each run, and this run ran only this one test, so a picture
    # found here is this find's even when its folder is named after the test's title, not its slug.
    pictures = sorted(results.glob(f"**/*{slug}*/find.png")) or sorted(results.glob("**/find.png"))
    refused = sorted(results.glob(f"**/*{slug}*/no-picture.txt")) or sorted(results.glob("**/no-picture.txt"))
    find = {"slug": slug, "project": project, "what": what.strip(), "steps": steps.strip(), "at": now().isoformat()}
    if pictures:
        hunt.folder.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(pictures[0], hunt.folder / f"{slug}.png")
        find["picture"] = f"{hunt.name}/{slug}.png"
    else:
        find["no_picture"] = refused[0].read_text(encoding="utf-8").strip() if refused else "No picture: the test took none."
    git("add", "--", str(spec.relative_to(ROOT)))
    git("commit", "--quiet", "-m", f"Hunt find: {slug}", "--", str(spec.relative_to(ROOT)))
    state["finds"].append(find)
    hunt.save(state)
    print(f"Kept: {slug} failed {RUNS} of {RUNS} runs on {project}. Committed its test. The list: {hunt.list}")


def drop(hunt: Hunt, slug: str, why: str) -> None:
    state = hunt.load()
    state["dropped"].append({"slug": slug, "why": why.strip(), "at": now().isoformat()})
    hunt.save(state)
    print(f"Dropped: {slug}.")


def end_round(hunt: Hunt, tried: list[str]) -> None:
    state = hunt.load()
    unknown = [key for key in tried if key not in PLAN]
    if unknown:
        raise Stop(f"Not in the plan: {', '.join(unknown)}. The plan: uv run tools/bug_hunt.py plan")
    at = now()
    began = state["rounds"][-1]["to"] if state["rounds"] else state["started"]
    new = sum(find["at"] > began for find in state["finds"])
    state["rounds"].append({"from": began, "to": at.isoformat(), "tried": tried, "new": new})
    hunt.save(state)
    print(f"Round {len(state['rounds'])}: {new} new finds. Next: {next_step(state, at)}.")


def end(hunt: Hunt) -> None:
    state = hunt.load()
    at = now()
    step = next_step(state, at)
    state["why"] = step.removeprefix("stop: ") if step.startswith("stop: ") else "stopped by hand, before the stop rule"
    state["ended"] = at.isoformat()
    hunt.save(state)
    print(render(state).split("\n## Finds")[0].strip())
    print(f"\nThe list, for the developer to mark: {hunt.list}")


def plan(hunt: Hunt) -> None:
    state = hunt.load() if hunt.file.exists() else {"rounds": []}
    for key, what in PLAN.items():
        rounds = [str(number) for number, one in enumerate(state["rounds"], 1) if key in one["tried"]]
        print(f"{key:20} {'round ' + ', '.join(rounds) if rounds else 'not tried':12} {what}")
    print("\nEach item: for each visitor (guest, admin, host of one invitation), at phone and desktop size, in both engines.")


def sweep(safari: bool) -> None:
    env = {**os.environ, "HUNT": "1", "SAFARI": "1" if safari else ""}
    command = ["bunx", "playwright", "test", "e2e/hunt/sweep.hunt.ts", "--reporter=line", "--retries=0"]
    print(f"cd frontend && HUNT=1{' SAFARI=1' if safari else ''} {' '.join(command)}", flush=True)
    sys.exit(subprocess.run(command, cwd=FRONTEND, env=env, check=False).returncode)


def main() -> None:
    parser = argparse.ArgumentParser(description="A bug hunt's plan, rounds, stop rule, and list of finds.")
    parser.add_argument("--name", default=now().strftime("%Y-%m-%d"), help="the hunt's name; today's date by default")
    parser.add_argument("--notes", type=Path, default=NOTES, help="the folder of the lists")
    commands = parser.add_subparsers(dest="command", required=True)
    begin = commands.add_parser("start")
    begin.add_argument("--hours", type=float, default=2.0)
    commands.add_parser("plan")
    swept = commands.add_parser("sweep")
    swept.add_argument("--safari", action="store_true")
    check = commands.add_parser("confirm")
    check.add_argument("slug")
    check.add_argument("--project", required=True, choices=PROJECTS)
    check.add_argument("--what", required=True, help="what a person meets, in one sentence")
    check.add_argument("--steps", required=True, help="the steps that show it, in one or two sentences")
    leave = commands.add_parser("drop")
    leave.add_argument("slug")
    leave.add_argument("--why", required=True)
    turn = commands.add_parser("round")
    turn.add_argument("--tried", default="", help="the plan's items this round tried, with commas")
    commands.add_parser("end")
    asked = parser.parse_args()
    hunt = Hunt(asked.name, asked.notes)
    try:
        if asked.command == "start":
            start(hunt, asked.hours)
        elif asked.command == "plan":
            plan(hunt)
        elif asked.command == "sweep":
            sweep(asked.safari)
        elif asked.command == "confirm":
            confirm(hunt, asked.slug, asked.project, asked.what, asked.steps)
        elif asked.command == "drop":
            drop(hunt, asked.slug, asked.why)
        elif asked.command == "round":
            end_round(hunt, [key.strip() for key in asked.tried.split(",") if key.strip()])
        else:
            end(hunt)
    except Stop as stop:
        print(stop, file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
