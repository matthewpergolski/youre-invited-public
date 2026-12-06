"""The mechanical part of a feature's hand-back, after its pull request merged. Run it in the main checkout:

    uv run tools/hand_back.py <slug> --changed "<what changed after approval, or nothing>"

The branch is the one the worktree `.worktrees/<slug>` has checked out, by any name; with no such worktree, `feature/<slug>`.
It checks first, and changes nothing unless every check passes: the branch's pull request is merged;
the local branch still points at the commit that merged; the remote branch is gone or points there too; the
worktree holds nothing that is not committed; no ignored file in it would be lost; the notes can be read and hold no
more than one spec for the feature, `<date>-<slug>.md`. It never takes `dev` or `main`, and the pull request must have
merged into `dev`. The slug must be one clean name.
Then it copies a file named `.env*`, or in a `.env*` or `originals/` folder, that differs from the main checkout's to
`.worktrees/.kept/<slug>/`, writes the line of where the feature landed into the spec if there is one, removes the
worktree, drops the worktree's test databases on this machine's Postgres (the browser run's template, each worker's,
and the backend's), removes the browser run's two starting-point SQL files from the temp folder, and deletes the branch. It does not keep a file named `.env*` inside `node_modules` or `.venv`: those folders
are made again, and they hold package files.
`--dry-run` shows the checks and the steps, and does none of them.

Every checkout links `memory-bank` to one shared memory, so the spec is already in `memory-bank/notes/specs/`:
nothing is copied. The status note, the facts for the memory, and a new trap for the how-to are judgement. They stay with the lead.
"""

from __future__ import annotations

import argparse
import datetime
import json
import os
import re
import runpy
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
checkout = runpy.run_path(str(ROOT / "backend" / "config" / "checkout.py"))
BANK = "memory-bank/notes"  # `memory-bank` is a link to the memory outside the repo; the notes are in its `notes/`
WORKING_BRANCH = "dev"
NEVER_REMOVED = ("dev", "main")
# A build makes these again, or they hold nothing to lose (`memory-bank` is only a link): no one needs to hear of them, unless the file is a kept one.
NOT_LISTED = frozenset({"node_modules", ".venv", "__pycache__", ".ruff_cache", "web_build", "storybook-static", "test-results", "memory-bank", ".DS_Store"})
# Made again from a package list, and they hold package files: a file named `.env*` in one is not a setting of ours.
PACKAGE_FOLDERS = frozenset({"node_modules", ".venv"})
RECORDINGS = (".mp4", ".webm")
KEPT = ".worktrees/.kept"  # inside the folder git already ignores
# `CLAUDE.local.md`, under "A worktree needs": this file, with only these lines, holds throwaway values.
SETUP_FILE = "backend/.env.local"
SETUP_LINE = re.compile(r"(?:export\s+)?(?:INVITE_CODE|HOST_CODE)=[\w.~-]+", re.ASCII)
STILL_YOURS = "Still yours: rewrite `status.md` (the queue line goes), `memory add` each event and decision that git does not hold, add a new trap to the how-to, and run `memory check --strict`."


# The checks, in the order they are reported.
CHECKS = (
    f"The pull request is merged into `{WORKING_BRANCH}`, and the branch has no other that is open.",
    "The local branch points at the commit of the pull request.",
    "The remote branch is gone, or points at that commit.",
    "The worktree holds nothing that is not committed.",
    "No ignored file in the worktree would be lost.",
    "The notes hold no more than one spec for the feature.",
)


class Refused(Exception):
    """The hand-back stopped. `problems` says why, and what was done before it stopped, if anything was."""

    def __init__(self, problems: list[str]):
        super().__init__("\n".join(problems))
        self.problems = problems


def git(root: Path, *args: str) -> str | None:
    """What git prints, or None when git refuses."""
    done = subprocess.run(["git", "-C", str(root), *args], capture_output=True, text=True, check=False)
    return done.stdout.strip() if done.returncode == 0 else None


def checkouts(root: Path) -> list[tuple[Path, str]]:
    """Each checkout of this repo with its branch, the main one first."""
    found = []
    for block in (git(root, "worktree", "list", "--porcelain") or "").split("\n\n"):
        fields = dict(line.split(" ", 1) for line in block.splitlines() if " " in line)
        if "worktree" in fields:
            found.append((Path(fields["worktree"]), fields.get("branch", "").removeprefix("refs/heads/")))
    return found


def main_checkout(root: Path) -> Path:
    return checkouts(root)[0][0]


def worktree_of(root: Path, branch: str) -> Path | None:
    """The worktree that has `branch` checked out, wherever it is. The main checkout is not one."""
    return next((path for path, name in checkouts(root)[1:] if name == branch), None)


def branch_of(main: Path, slug: str) -> str:
    """The branch of the worktree `.worktrees/<slug>`, whatever its name. Without that worktree, `feature/<slug>`."""
    return next((name for path, name in checkouts(main)[1:] if name and path == main / ".worktrees" / slug), f"feature/{slug}")


def pull_request(root: Path, branch: str) -> dict | None:
    """The branch's pull request, as GitHub gives it, with the numbers of its pull requests that are still open."""
    done = subprocess.run(["gh", "pr", "view", branch, "--json", "number,state,headRefOid,mergeCommit,baseRefName"], cwd=root, capture_output=True, text=True, check=False)
    if done.returncode != 0:
        return None
    still = subprocess.run(["gh", "pr", "list", "--head", branch, "--state", "open", "--json", "number"], cwd=root, capture_output=True, text=True, check=False)
    if still.returncode != 0:
        raise Refused([f"GitHub did not answer, so it is not known whether `{branch}` has an open pull request. Nothing was changed."])
    return {**json.loads(done.stdout), "open": [found["number"] for found in json.loads(still.stdout)]}


def remote_commit(root: Path, branch: str) -> str | None:
    """The commit the remote branch points at, or None when the remote has no such branch.

    A remote that does not answer is not a branch that is gone: that stops the hand-back."""
    done = subprocess.run(["git", "-C", str(root), "ls-remote", "origin", f"refs/heads/{branch}"], capture_output=True, text=True, check=False)
    if done.returncode != 0:
        raise Refused([f"The remote did not answer, so it is not known where the remote branch `{branch}` points. Nothing was changed. Git said: {done.stderr.strip()[-300:]}"])
    return done.stdout.split()[0] if done.stdout.strip() else None


def specs_of(main: Path, slug: str) -> list[Path]:
    """The feature's specs in the shared notes: `<date>-<slug>.md`. The specs of other features sit beside them.

    A folder that cannot be read is not a folder with no spec: that stops the hand-back."""
    name = re.compile(rf"\d{{4}}-\d{{2}}-\d{{2}}-{re.escape(slug)}\.md")
    folder = main / BANK / "specs"
    try:
        return sorted(folder / found for found in os.listdir(folder) if name.fullmatch(found))
    except OSError as error:
        raise Refused([f"`{BANK}/specs/` cannot be read ({type(error).__name__}), so it is not known whether `{slug}` has a spec. Nothing was changed."]) from None


def ignored_files(tree: Path) -> list[str]:
    """The ignored files that `git worktree remove` would delete without a word, without those a build makes again."""
    listed = git(tree, "ls-files", "-z", "--others", "--ignored", "--exclude-standard")
    if listed is None:
        raise Refused([f"Git could not list the ignored files in `{tree}`, so it is not known what would be lost. Nothing was changed."])
    ignores_case = ignores_case_in(tree)
    return [name for name in listed.split("\0") if name and (Path(name).suffix.lower() in RECORDINGS or is_kept_kind(name, ignores_case) or in_data(name, ignores_case) or not NOT_LISTED & set(Path(name).parts))]


def only_setup_lines(held: bytes) -> bool:
    """Each line that is not blank sets a name that the worktree setup makes to one plain token. Nothing here prints a value."""
    lines = [line.strip() for line in held.decode(errors="replace").splitlines()]
    return all(SETUP_LINE.fullmatch(line) for line in lines if line)


def ignores_case_in(tree: Path) -> bool:
    return git(tree, "config", "--bool", "core.ignorecase") == "true"


def parts_of(name: str, ignores_case: bool) -> tuple[str, ...]:
    """The path's parts, as git compares them: where the repo ignores case, `.gitignore`'s `data/` also ignores `Data/`."""
    return Path(name.casefold() if ignores_case else name).parts


def is_kept_kind(name: str, ignores_case: bool) -> bool:
    """A file named `.env*`, or in a `.env*` or `originals/` folder: it is copied to safety, not a reason to stop.

    The one exception is a file named `.env*` inside `node_modules` or `.venv`: those folders are made again, and they hold package files."""
    parts = parts_of(name, ignores_case)
    if parts[-1].startswith(".env") and PACKAGE_FOLDERS & set(parts[:-1]):
        return False
    return "originals" in parts or any(part.startswith(".env") for part in parts)


def in_data(name: str, ignores_case: bool) -> bool:
    """A file in a `data/` folder: it stops the removal. A package's own `data/` folder is made again with the package."""
    parts = parts_of(name, ignores_case)
    return "data" in parts and not PACKAGE_FOLDERS & set(parts)


def sort_ignored(main: Path, tree: Path, names: list[str]) -> tuple[list[str], list[str]]:
    """Why each of these ignored files stops the removal, and which of them to keep first.

    A file of that kind that the main checkout also holds, the same, can go. So can the worktree setup's own file, when it holds only the setup's lines."""
    stops, kept = [], []
    ignores_case = ignores_case_in(tree)
    for name in names:
        path = Path(name)
        if path.suffix.lower() in RECORDINGS:
            stops.append(f"{name} (a recording)")
        elif in_data(name, ignores_case):
            stops.append(f"{name} (in data/)")
        elif is_kept_kind(name, ignores_case):
            copy = main / name
            try:
                held = (tree / name).read_bytes()
                same = copy.is_file() and copy.read_bytes() == held
            except OSError:
                stops.append(f"{name} (a broken link, or a file that cannot be read)")
                continue
            if not same and not (name == SETUP_FILE and only_setup_lines(held)):
                kept.append(name)
    return stops, kept


def keep_blocked(main: Path, tree: Path, slug: str, name: str) -> str | None:
    """Why this file cannot be kept, or None. A link would redirect the write, and an earlier kept file with other bytes is the only copy of those bytes."""
    target = main / KEPT / slug / name
    for folder in reversed(target.parents):
        if folder.is_relative_to(main / ".worktrees") and folder.is_symlink():
            return f"{name} cannot be kept: `{folder.relative_to(main)}` is a link, not a folder. The worktree stays. Replace the link with a folder, then run this again."
    try:
        if target.exists() and target.read_bytes() != (tree / name).read_bytes():
            return f"{name} cannot be kept: `{KEPT}/{slug}/{name}` already holds other bytes. The worktree stays. Move that earlier copy, then run this again."
    except OSError as error:
        # The name of the error only: its text can quote more than a path.
        return f"{name} cannot be kept: `{KEPT}/{slug}/{name}` cannot be read ({type(error).__name__}). The worktree stays. Move it, then run this again."
    return None


def keep(main: Path, tree: Path, slug: str, names: list[str]) -> None:
    """Copy each file to `.worktrees/.kept/<slug>/`, private to this user. Any failure stops the hand-back, so a file not kept is not removed."""
    top = main / KEPT
    try:
        for name in names:
            # Again here, right before the first write: the checks ran a moment ago, and a chmod would follow a link.
            if blocked := keep_blocked(main, tree, slug, name):
                raise Refused([blocked])
            top.parent.mkdir(exist_ok=True)
            target = top / slug / name
            for folder in reversed(target.parents):
                if folder.is_relative_to(top):
                    folder.mkdir(exist_ok=True)
                    folder.chmod(0o700)
            held = (tree / name).read_bytes()
            # A temporary file is private from its first byte, and a failed write leaves no part of a file at the target.
            handle, temporary = tempfile.mkstemp(dir=target.parent)
            try:
                with os.fdopen(handle, "wb") as written:
                    written.write(held)
                os.replace(temporary, target)
            finally:
                Path(temporary).unlink(missing_ok=True)
    except OSError as error:
        # The name of the error only: its text can quote more than a path.
        raise Refused([f"{name} could not be kept in `{KEPT}/{slug}/` ({type(error).__name__}). Nothing was removed. Move the file by hand, then run this again."]) from None


def drop_databases(databases: list[str]) -> list[str]:
    """Drop what a removed worktree's tests left, and return the ones that stay. Only this machine's Postgres: nothing in the environment may name another.
    The worktree is gone by now, so a failure only says so: a database left behind takes some disk and nothing else."""
    stayed = []
    here = {name: value for name, value in os.environ.items() if not name.startswith("PG")}
    for database in databases:
        try:
            done = subprocess.run(["dropdb", "--no-password", "--if-exists", database], env=here, capture_output=True, check=False)
        except OSError:
            done = None
        if not done or done.returncode:
            print(f"The database `{database}` was not dropped. It takes some disk and nothing else. To remove it: dropdb {database}")
            stayed.append(database)
    return stayed


def remove_starting_points(paths: list[str]) -> list[str]:
    """Remove the two SQL files a removed worktree's browser runs wrote, and return the ones that stay."""
    stayed = []
    for path in paths:
        try:
            Path(path).unlink(missing_ok=True)
        except OSError as error:
            print(f"The file `{path}` was not removed ({type(error).__name__}). It takes some disk and nothing else.")
            stayed.append(path)
    return stayed


def checked(main: Path, tree: Path, slug: str, branch: str, pr: dict, remote: str | None) -> list[str]:
    """What is wrong for each check, in the order of CHECKS. An empty text is a check that passed."""
    found = [""] * len(CHECKS)
    if pr["state"] != "MERGED":
        found[0] = f"Pull request #{pr['number']} is {pr['state'].lower()}, not merged."
    elif pr["baseRefName"] != WORKING_BRANCH:
        found[0] = f"Pull request #{pr['number']} merged into `{pr['baseRefName']}`, not `{WORKING_BRANCH}`."
    elif pr.get("open"):
        # The same branch can have a second pull request, into another branch. The branch must stay for it.
        found[0] = f"Pull request #{pr['number']} is merged, but `{branch}` has another that is open: #{', #'.join(str(number) for number in pr['open'])}."
    merged, local = pr["headRefOid"], git(tree, "rev-parse", "HEAD") or ""
    if local != merged:
        found[1] = f"`{branch}` points at {local[:7]}, and the pull request holds {merged[:7]}. The branch holds work that is not on `{pr['baseRefName']}`."
    if remote and remote != merged:
        found[2] = f"The remote branch `{branch}` points at {remote[:7]}, not at the commit of the pull request, {merged[:7]}."
    changed = (git(tree, "diff", "--name-only", "HEAD") or "").splitlines()
    untracked = (git(tree, "ls-files", "--others", "--exclude-standard") or "").splitlines()
    dirty = sorted({name for name in changed + untracked if name})
    if dirty:
        found[3] = f"The worktree holds files that are not in a commit: {', '.join(dirty)}."
    stops, kept = sort_ignored(main, tree, ignored_files(tree))
    lost = [f"Git ignores these files, so removing the worktree would delete them with no warning: {', '.join(stops)}. Keep or delete each one by hand, then run this again."] if stops else []
    found[4] = " ".join(lost + [blocked for name in kept if (blocked := keep_blocked(main, tree, slug, name))])
    specs = specs_of(main, slug)
    if len(specs) > 1:
        found[5] = f"The notes hold {len(specs)} specs for `{slug}` in `{BANK}/specs/`. One feature has one spec."
    return found


def problems(main: Path, tree: Path | None, slug: str, branch: str, pr: dict | None, remote: str | None) -> list[str]:
    """Each reason not to hand back. Empty when the worktree and the branch can go."""
    if branch in NEVER_REMOVED:
        return [f"`{branch}` is never removed by a hand-back."]
    if tree is None:
        return [f"No worktree has `{branch}` checked out."]
    if pr is None:
        return [f"No pull request is found for `{branch}`."]
    return [problem for problem in checked(main, tree, slug, branch, pr, remote) if problem]


def landed(spec: str, pr: dict, changed: str, today: str) -> str:
    """The spec as it is kept: a line under its title says where it landed and what changed after approval."""
    line = f"**Landed {today}** on `{pr['baseRefName']}`: `{pr['mergeCommit']['oid'][:7]}` (pull request #{pr['number']}). Changed after approval: {changed.rstrip('.')}. This file is frozen from here.\n"
    title, _, rest = spec.partition("\n")
    return f"{title}\n\n{line}{rest}" if title.startswith("# ") else f"{line}\n{spec}"


def hand_back(main: Path, tree: Path | None, slug: str, branch: str, pr: dict | None, remote: str | None, *, changed: str, today: str, dry_run: bool = False) -> list[str]:
    """Check, then write where the feature landed into its spec if it has one, remove the worktree, and delete the branch. Returns the steps, done or to do."""
    found = problems(main, tree, slug, branch, pr, remote)
    if found:
        raise Refused(found)
    spec = next(iter(specs_of(main, slug)), None)
    _, kept = sort_ignored(main, tree, ignored_files(tree))
    names = checkout["names"](tree)
    databases = checkout["databases"](names)
    drop = f"Drop the worktree's test databases: {', '.join(f'`{name}`' for name in databases)}."
    starting_points = list(names["starting_points"].values())
    remove = f"Remove the browser run's starting points: {', '.join(f'`{path}`' for path in starting_points)}."
    steps = [
        *[f"Keep `{name}` in `{KEPT}/{slug}/{name}`." for name in kept],
        f"Write the line of where the feature landed into `{BANK}/specs/{spec.name}`." if spec else f"The notes hold no spec for `{slug}`, so no line of where it landed is written.",
        f"Remove the worktree `{tree}`.",
        drop,
        remove,
        f"Delete the local branch `{branch}`" + (", and the remote one." if remote else "."),
        "Forget the remote branches that are gone (`git fetch --prune`).",
    ]
    if dry_run:
        return steps
    agreed = written = ""
    if spec:
        agreed = spec.read_text(encoding="utf-8")
        written = landed(agreed, pr, changed, today)
        # The spec is shared: read it again just before the write, so an edit made since the first read is never lost.
        if spec.read_text(encoding="utf-8") != agreed:
            raise Refused([f"`{spec.name}` changed while the hand-back ran. Nothing was written or removed. Read the spec, then run the hand-back again."])
    keep(main, tree, slug, kept)
    if spec:
        spec.write_text(written, encoding="utf-8")
    filed = "The spec has its line of where it landed. " if spec else f"The notes hold no spec for `{slug}`. "
    if git(main, "worktree", "remove", str(tree)) is None:
        # The worktree is still there, so the feature has not landed yet. The spec is shared: take the line out
        # only when the file still holds what was written here.
        if not spec or spec.read_text(encoding="utf-8") == written:
            if spec:
                spec.write_text(agreed, encoding="utf-8")
            raise Refused([f"Git refused to remove the worktree `{tree}`. Nothing was removed. Try `git worktree remove` there to see why."])
        raise Refused([f"Git refused to remove the worktree `{tree}`. Nothing was removed, but `{spec.name}` has changed since its landed line was written, so it was left as it is: check it. Try `git worktree remove` there to see why."])
    if stayed := drop_databases(databases):
        steps[steps.index(drop)] = f"Test databases that were not dropped: {', '.join(f'`{name}`' for name in stayed)}."
    if stayed := remove_starting_points(starting_points):
        steps[steps.index(remove)] = f"Starting points that were not removed: {', '.join(f'`{path}`' for path in stayed)}."
    if git(main, "branch", "-D", branch) is None:
        raise Refused([f"{filed}The worktree is removed, but git refused to delete the local branch `{branch}`. The remote branch was not touched."])
    # Delete the remote branch only while it still points at the commit that was checked: a push since then stays.
    if remote and git(main, "push", f"--force-with-lease=refs/heads/{branch}:{remote}", "origin", f":refs/heads/{branch}") is None:
        raise Refused([f"{filed}The worktree and the local branch are gone. The remote branch `{branch}` was not deleted: it moved after the check, or the remote refused. Look at it before you delete it."])
    git(main, "fetch", "--prune")  # only tidies the list of remote branches; nothing depends on it
    return steps


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="The mechanical part of a feature's hand-back, after its pull request merged.")
    parser.add_argument("slug", help="the feature's name: its worktree is .worktrees/<slug>")
    parser.add_argument("--changed", required=True, help='what changed after the spec was approved, in a sentence, or "nothing"')
    parser.add_argument("--dry-run", action="store_true", help="show the checks and the steps; change nothing")
    args = parser.parse_args(argv)
    if not args.slug.strip(".") or Path(args.slug).name != args.slug:
        print(f"`{args.slug}` is not one clean name. Give the name of the folder in `.worktrees/`.")
        return 2

    home = main_checkout(ROOT)
    branch = branch_of(home, args.slug)
    tree = worktree_of(home, branch)
    if tree and Path.cwd().resolve().is_relative_to(tree):
        print("Run this in the main checkout: it removes the worktree you are in.")
        return 2
    try:
        pr, remote = pull_request(home, branch), remote_commit(home, branch)
        if tree and pr:
            found = checked(home, tree, args.slug, branch, pr, remote)
            for check, problem in zip(CHECKS, found, strict=True):
                print(f"{'FAIL' if problem else 'ok  '}  {check}")
            if not any(found):
                names = ignored_files(tree)
                _, kept = sort_ignored(home, tree, names)
                if going := [name for name in names if name not in kept]:
                    print(f"Ignored files that go with the worktree: {', '.join(going)}")
        steps = hand_back(home, tree, args.slug, branch, pr, remote, changed=args.changed, today=datetime.datetime.now().astimezone().date().isoformat(), dry_run=args.dry_run)
    except Refused as stopped:
        print("The hand-back was stopped:")
        for problem in stopped.problems:
            print(f"- {problem}")
        return 1
    print("These steps would run:" if args.dry_run else "Done:")
    for step in steps:
        print(f"- {step}")
    print(STILL_YOURS)
    return 0


if __name__ == "__main__":
    sys.exit(main())
