"""A pull request that changes the site names its demo: a link to the video, or the line `Demo: none, because ...`.

    uv run tools/check_demo.py --base origin/dev --pr-body-file <body.md>         one pull request: warns, and passes
    uv run tools/check_demo.py --release --base origin/main --head origin/dev     what a release carries: stops
    uv run tools/check_demo.py --never-attached                                   recordings here whose publish is not finished

The first two also list those recordings, by digest, and the list stops nothing: it is the reminder that a video waits to go up.
The rule starts at the commit that first added this file. A release does not check that commit or what came before it.

A body is untrusted text. This tool only matches it. It never prints it and never runs it.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

# The site is what a guest or a host can meet: the two folders that build and run it. A new folder in them counts
# until it is named here, so a mistake asks for one line and does not miss a change.
SITE = ("backend/", "frontend/")
NOT_THE_SITE = re.compile(
    r"backend/tests/|frontend/(e2e|simulator|\.storybook)/"
    r"|frontend/src/.*\.(test|stories)\.tsx?$"
    r"|(backend|frontend)/\.gitignore$|frontend/(biome\.json|playwright\.config\.ts)$"
)

# A fixed path, and not this file's own name: if this file moves, the commit that first added it stays the same.
RULE_FILE = "tools/check_demo.py"

ATTACHMENT_ID = r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}"
# The address `tools/demo.py publish` writes, or the two forms of a file uploaded on GitHub's pull request page.
# Both ends are guarded against a pasted mistake: a real address after a `/` or a `=` of another site's address, or
# with more on its end, does not count. After a `(` or a quote it counts: this check catches forgetting, not lying.
VIDEO = re.compile(
    r"""(?<![^\s(<"'\[])https://github\.com/(?:"""
    r"[\w.-]+/[\w.-]+/releases/download/[^\s/]+/[^\s/]+\.mp4"
    rf"|user-attachments/assets/{ATTACHMENT_ID}"
    rf"|[\w.-]+/[\w.-]+/assets/\d+/{ATTACHMENT_ID}"
    r""")(?=[.,;:!?]?(?:[\s)>"'\]]|$))"""
)
NO_DEMO = re.compile(r"^Demo: none, because\b(.*)$", re.MULTILINE)
COMMENT = re.compile(r"<!--.*?(?:-->|\Z)", re.DOTALL)
# A backtick fence's first line holds no other backtick: "```x``` words" is inline code. An unclosed fence runs to the end.
FENCE = re.compile(r"^ {0,3}(?P<mark>`{3,}(?=[^`\n]*$)|~{3,})[^\n]*$.*?(?:^ {0,3}(?P=mark)[`~]*[ \t\r]*$|\Z)", re.MULTILINE | re.DOTALL)
PULL_REQUEST = re.compile(r"\(#(\d+)\)$")
# Step 4 of the release skill: it writes the version number, and it has no pull request.
VERSION_COMMIT = re.compile(r"Release v\d+\.\d+\.\d+")
VERSION_FILES = {"pyproject.toml", "uv.lock", "backend/pyproject.toml", "backend/uv.lock"}

# The two sizes and two voices that tools/demo.py records, and the folder and the file it writes last.
SIZES = ("phone", "desktop")
VOICES = ("", "-say")
MANIFEST = "recording.json"
WORKING_BRANCH = "dev"
RECORDING_FOLDER = re.compile(r"pr-(\d+)(?:-([\w-]+))?")

ASK = "Add a link to its video (from tools/demo.py publish, which also makes it play on the page, or uploaded on the pull request's page), or the line `Demo: none, because <reason>`."


def git(root: Path, *args: str, errors: str = "strict") -> str:
    done = subprocess.run(["git", "-C", str(root), *args], capture_output=True, encoding="utf-8", errors=errors, check=False)
    if done.returncode:
        raise RuntimeError(done.stderr.strip() or f"git {' '.join(args)} failed")
    return done.stdout


def gh(args: list[str]) -> tuple[int, str]:
    done = subprocess.run(["gh", *args], cwd=ROOT, capture_output=True, text=True, check=False)
    return done.returncode, done.stdout if done.returncode == 0 else done.stderr.strip()


def changed_files(root: Path, older: str, newer: str, errors: str = "strict") -> list[str]:
    # No rename detection: a file moved out of the site is a change to the site. -z: git quotes an unusual path without it.
    return git(root, "diff", "--name-only", "--no-renames", "-z", older, newer, errors=errors).split("\0")[:-1]


def site_files(root: Path, older: str, newer: str, errors: str = "strict") -> list[str]:
    return [path for path in changed_files(root, older, newer, errors) if path.startswith(SITE) and not NOT_THE_SITE.match(path)]


def has_demo(body: str) -> bool:
    # A comment does not show on the page, and the template's comments may quote the line. What a fence holds is an
    # example. Fences go first, because a `<!--` inside one opens no comment.
    shown = COMMENT.sub("", FENCE.sub("", body))
    if VIDEO.search(shown):
        return True
    # Two words is the least that says why. It turns away `...`, `<reason>`, and an empty line. A person judges the rest.
    return any(len(re.findall(r"[^\W\d_]{2,}", line[1])) >= 2 for line in NO_DEMO.finditer(shown))


def recordings_home() -> Path:
    return Path(os.environ.get("BROWSER_DEMO_HOME") or Path.home() / ".browser-demo") / "recordings"


def commit_problem(number: str | int, facts: dict, commit: str, run) -> str | None:
    """The one rule for what a demo may show: at recording, at publishing, and in the list. Returns why this commit may not."""
    if facts["state"] == "CLOSED":
        return f"Pull request {number} is closed, so it takes no demo."
    if facts["state"] == "OPEN":
        if commit == facts["headRefOid"]:
            return None
        return f"Commit {commit[:9]} is not the head of pull request {number}, which is {facts['headRefOid'][:9]}. Check out the head, and record again."
    if not facts["mergeCommit"]:
        return f"GitHub shows pull request {number} as merged, and shows no merge commit, so this commit cannot be checked. Try again later."
    merged, final_head = facts["mergeCommit"]["oid"], facts["headRefOid"]
    if commit in (merged, final_head):
        return None
    code, branch_head = run(["api", f"repos/{{owner}}/{{repo}}/git/ref/heads/{WORKING_BRANCH}", "--jq", ".object.sha"])
    if not code and commit == branch_head.strip():
        return None
    return f"Commit {commit[:9]} is neither the merge commit of pull request {number} ({merged[:9]}), nor its final head ({final_head[:9]}), nor the head of {WORKING_BRANCH} today. Check out one of them, and record again."


def what_to_do(number: str, story: str | None, commit: str, run) -> str:
    code, answer = run(["pr", "view", number, "--json", "state,headRefOid,mergeCommit"])
    if code:
        return f"GitHub does not show this pull request: {answer}"
    facts = json.loads(answer)
    name = f" {story}" if story else ""
    if facts["state"] == "CLOSED":
        return "closed, so it takes no demo"
    state = facts["state"].lower()
    problem = commit_problem(number, facts, commit, run)
    if problem is None:
        return f"{state}, recorded at its own commit. Attach it: uv run tools/demo.py publish {number}{name}"
    if facts["state"] == "MERGED" and not facts["mergeCommit"]:
        return f"{state}, recorded at {commit[:9]}. {problem}"
    return f"{state}, recorded at {commit[:9]}. {problem} Record it again: uv run tools/demo.py {number}{name}"


def release_digests(run) -> dict[str, str]:
    code, answer = run(["api", "repos/{owner}/{repo}/releases/tags/demos", "--jq", ".assets"])
    if code:
        raise RuntimeError(f"GitHub does not show the demos release: {answer}")
    return {asset["name"]: asset.get("digest") for asset in json.loads(answer) if asset.get("state") == "uploaded"}


def never_attached(run) -> list[str]:
    """One line for each finished recording on this machine. A publish that finishes removes its folder, so each one here waits for something.

    Its digests say which: another recording than the release holds, or the same one, with a publish that stopped after the release. In CI there is none, and GitHub is not asked."""
    folders = sorted(path for path in recordings_home().glob("pr-*") if (path / MANIFEST).is_file() and RECORDING_FOLDER.fullmatch(path.name))
    if not folders:
        return []
    held = release_digests(run)
    lines = []
    for folder in folders:
        found = RECORDING_FOLDER.fullmatch(folder.name)
        recording = json.loads((folder / MANIFEST).read_text(encoding="utf-8"))
        whole = bool(recording["files"]) and all(held.get(f"{folder.name}-{name}") == f"sha256:{value}" for name, value in recording["files"].items())
        unfinished = "the release holds these files, and publish did not finish. It is " if whole else ""
        lines.append(f"#{found[1]}{f' ({found[2]})' if found[2] else ''}: {unfinished}{what_to_do(found[1], found[2], recording['commit'], run)}")
    return lines


def report_never_attached(run) -> None:
    """A reminder inside another check: it stops nothing, so a failure to ask is one line too."""
    try:
        lines = never_attached(run)
    except (RuntimeError, OSError, ValueError, KeyError) as error:
        print(f"      The list of recordings that were never attached could not be made: {error}")
        return
    if lines:
        print(f"note  {len(lines)} recording(s) on this machine wait: never attached, or publish did not finish. This stops no merge and no release.")
        for line in lines:
            print(f"      {line}")


def check_pull_request(root: Path, base: str, head: str, body: str, run=gh) -> int:
    # Here a path that is not UTF-8 is a path like any other, because this mode must not fail the job.
    changed = site_files(root, git(root, "merge-base", base, head).strip(), head, errors="surrogateescape")
    if not changed:
        print("ok    this pull request does not change the site, so it needs no demo")
    elif has_demo(body):
        print(f"ok    this pull request changes the site ({len(changed)} files) and names its demo")
    else:
        warning = f"This pull request changes the site and names no demo. This warning does not stop the merge. A release stops on it later. {ASK}"
        print(f"::warning title=No demo::{warning}")
        # A job with a warning is still green, and nobody opens its annotations. The summary shows on the run's page.
        if summary := os.environ.get("GITHUB_STEP_SUMMARY"):
            with open(summary, "a", encoding="utf-8") as file:
                file.write(f"### No demo\n\n{warning}\n")
        for path in changed[:5]:
            print(f"      site file: {path!r}")
    report_never_attached(run)
    return 0


def start_line(root: Path, head: str) -> str:
    # A shallow clone shows its oldest commit as the one that added every file, so the line would be in the wrong place.
    if git(root, "rev-parse", "--is-shallow-repository").strip() == "true":
        raise RuntimeError("This clone is shallow, so it cannot show where the rule starts. Run `git fetch --unshallow`.")
    added = git(root, "log", "--first-parent", "--reverse", "--format=%H", head, "--", RULE_FILE).split()
    if not added:
        raise RuntimeError(f"No commit in {head} adds {RULE_FILE}, so the history does not show where the rule starts.")
    return added[0]


def merged_pull_request(number: str, run) -> tuple[str | None, str]:
    """The commit that a pull request merged as (None when it has not merged), and its body."""
    code, answer = run(["pr", "view", number, "--json", "body,mergeCommit"])
    if code:
        raise RuntimeError(f"GitHub does not show pull request #{number}: {answer}")
    try:
        shown = json.loads(answer)
        return (shown["mergeCommit"] or {}).get("oid"), shown["body"] or ""
    except (ValueError, KeyError, TypeError, AttributeError) as error:
        raise RuntimeError(f"gh gave an answer about pull request #{number} that this check cannot read.") from error


def check_release(root: Path, base: str, head: str, run=gh) -> int:
    stops = []
    start = start_line(root, head)
    print(f"      the rule starts after {start[:12]}: this check skips that commit and what came before it")
    commits = git(root, "log", "--first-parent", "--reverse", "--format=%H %s", f"{base}..{head}", f"^{start}").splitlines()
    for commit, subject in (line.split(" ", 1) for line in commits):
        if not site_files(root, f"{commit}^", commit):
            continue
        if VERSION_COMMIT.fullmatch(subject) and VERSION_FILES.issuperset(changed_files(root, f"{commit}^", commit)):
            continue
        number = PULL_REQUEST.search(subject)
        if not number:
            stops.append(f"{commit[:12]} {subject}: it changes the site and has no pull request to name a demo.")
            continue
        merged, body = merged_pull_request(number[1], run)
        if merged != commit:
            stops.append(f"{commit[:12]} {subject}: it changes the site, and #{number[1]} did not merge as this commit, so it has no pull request to name a demo.")
        elif not has_demo(body):
            stops.append(f"#{number[1]} {subject}: it changes the site and names no demo.")
    report_never_attached(run)
    if not stops:
        print(f"ok    each change to the site in {base}..{head} names its demo")
        return 0
    print(f"STOP  {len(stops)} of what this release carries:")
    for stop in stops:
        print(f"      {stop}")
    print(f"\nA pull request's body can change after its merge. {ASK}")
    print("A commit with no pull request cannot carry either one: the developer decides what to do with it.")
    return 1


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="A change to the site names its demo: a warning on a pull request, a stop at a release.")
    parser.add_argument("--base", help="the branch or commit to compare with (one pull request: origin/dev by default; --release needs it)")
    parser.add_argument("--head", default="HEAD", help="the branch or commit to check (default: HEAD)")
    parser.add_argument("--pr-body-file", type=Path, help="the pull request's body, as a file; one pull request needs it")
    parser.add_argument("--release", action="store_true", help="check each pull request in base..head after the rule's start, through GitHub, and stop on a missing demo")
    parser.add_argument("--never-attached", action="store_true", help="list the recordings on this machine whose publish is not finished, and what to do for each; it stops nothing")
    parser.add_argument("--root", type=Path, default=ROOT, help=argparse.SUPPRESS)
    asked = parser.parse_args(argv)
    if [asked.release, asked.pr_body_file is not None, asked.never_attached].count(True) != 1:
        parser.error("name one of --release, --pr-body-file, and --never-attached")
    if asked.release and asked.base is None:
        parser.error("--release needs --base: with no range there is nothing to check, and that would read as a pass")
    try:
        if asked.never_attached:
            lines = never_attached(gh)
            print(f"note  {len(lines)} recording(s) on this machine wait: never attached, or publish did not finish. This stops no merge and no release." if lines else "ok    no recording on this machine waits to be attached")
            for line in lines:
                print(f"      {line}")
            return 0
        if asked.release:
            return check_release(asked.root, asked.base, asked.head)
        return check_pull_request(asked.root, asked.base or "origin/dev", asked.head, asked.pr_body_file.read_text(encoding="utf-8", errors="replace"))
    except UnicodeError:
        print("FAIL  git shows a path or a subject that is not UTF-8, so this check cannot read it.", file=sys.stderr)
        return 2
    except (RuntimeError, OSError, ValueError, KeyError) as error:
        print(f"FAIL  {error}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
