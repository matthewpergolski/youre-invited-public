"""Attach the recordings of a demo to a release on GitHub, confirm them there, and remove them from this machine.

    uv run tools/publish_demo.py <release> <name> <file> [<file> ...]

A pull request's demo comes here through `tools/demo.py publish`, which keeps the local files until the pull request
shows the video. Call this tool yourself for a release's own demo, after the developer has watched it and said yes
(the `release` skill). The recorder (the `browser-demo` skill) already gives an `.mp4` that a plain player reads, so
this tool changes no file: it checks, attaches, confirms, and removes.

`<release>` is `demos` for a pull request's demo (one standing pre-release holds them all), or a release's own
tag, `v0.2.0`. `<name>` says what the demo is of: `pr-5-host-practice`.
Each file is attached as `<name>-<file's name>`. Release files are kept by GitHub outside the repo's history, and one
can be deleted on the release's page at any time. This tool scans and sends one private copy of each file. A file
leaves this machine only after GitHub's digest equals that copy's, and only if the file still equals the copy. The command prints the address of each file; put those in the pull request or the release notes.
"""

from __future__ import annotations

import hashlib
import json
import re
import shutil
import subprocess
import sys
import tempfile
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path
from urllib.parse import unquote_plus, urlsplit

ROOT = Path(__file__).resolve().parent.parent
DEMOS = "demos"
KINDS = (".mp4", ".mjs")  # a recording, or the script of a demo; nothing else is ever attached
NOTES = "A video for each demo of a feature. Not a version of the site. A file here can be deleted at any time."
# A database project ref (`PROD_SUPABASE_REF`) matches none of these on purpose: it is an identifier.
SECRET_NAME = re.compile(r"SECRET|KEY|CODE|PASSWORD|TOKEN")
SETTING_NAME = re.compile(r"[A-Za-z_][A-Za-z0-9_]*")
SHORTEST_SECRET = 8
# One rule for a demo's name and a story's name: a name that records also publishes.
NAME = r"[A-Za-z0-9_-]+"


class Stop(Exception):
    """A step failed. The message says which one."""


def checkouts(root: Path) -> list[Path]:
    """This checkout and the main one. A worktree does not have the main checkout's ignored files, such as the real links."""
    done = subprocess.run(["git", "-C", str(root), "rev-parse", "--path-format=absolute", "--git-common-dir"], capture_output=True, text=True, check=False)
    if done.returncode != 0:
        raise Stop(f"Git could not list the settings files in {root}, so no file can be checked for a secret. Nothing was sent.")
    return list(dict.fromkeys((root.resolve(), Path(done.stdout.strip()).parent)))


def settings_files(root: Path) -> list[Path]:
    """Every .env* file in the checkout, at any depth: tracked, untracked, and ignored. `.env.example` holds no secret.

    Git gives the list, so a folder it cannot list stops the upload: no file is then known to be free of a secret."""
    done = subprocess.run(["git", "-C", str(root), "ls-files", "-z", "--cached", "--others", ":(glob)**/.env*"], capture_output=True, text=True, check=False)
    if done.returncode != 0:
        raise Stop(f"Git could not list the settings files in {root}, so no file can be checked for a secret. Nothing was sent.")
    return sorted({root / name for name in done.stdout.split("\0") if name and Path(name).name != ".env.example"})


def setting(line: str) -> tuple[str, str] | None:
    """The name and the value on one line of a settings file, without quotes or a note after the value."""
    key, sep, value = line.partition("=")
    key, value = key.strip().removeprefix("export ").strip(), value.strip()
    if not sep or key.startswith("#"):
        return None
    if value[:1] in ("'", '"'):
        return key, value[1:].partition(value[0])[0]
    return key, re.sub(r"\s+#.*", "", value)


def secrets_in(key: str, value: str) -> set[str]:
    """What must not leave this machine in one setting: a link's password and query values, or a value with a secret's name."""
    in_link = set()
    if "://" in value or "?" in value:
        try:
            link = urlsplit(value)
        except ValueError:
            # The password inside cannot be picked out, so the whole value counts. The error can quote it, so it must not rise.
            return {value} if len(value) >= SHORTEST_SECRET else set()
        for part in (link.password or "", *(pair.partition("=")[2] for pair in link.query.split("&"))):
            in_link |= {part, unquote_plus(part)}
    in_link = {part for part in in_link if len(part) >= SHORTEST_SECRET}
    return in_link or ({value} if SECRET_NAME.search(key) and len(value) >= SHORTEST_SECRET else set())


def secret_values(root: Path) -> dict[str, str]:
    """Each secret in the local settings files of this checkout and the main one, with the name it has there.

    Left out on purpose: a value under SHORTEST_SECRET characters, which would match by chance, and a name in small letters."""
    found = {}
    for checkout in checkouts(root):
        for env in settings_files(checkout):
            if not env.is_file():
                continue
            for line in env.read_text(encoding="utf-8", errors="replace").splitlines():
                parsed = setting(line)
                if parsed:
                    # What is before the `=` of a line that is not `NAME=value` can itself hold a secret.
                    name = parsed[0] if SETTING_NAME.fullmatch(parsed[0]) else "a line"
                    found.update(dict.fromkeys(secrets_in(*parsed), f"{name} ({env.relative_to(checkout).as_posix()})"))
    return found


def gh(args: list[str]) -> tuple[int, str]:
    """Run GitHub's command in this repo. Returns its exit code and what it printed."""
    done = subprocess.run(["gh", *args], cwd=ROOT, capture_output=True, text=True, check=False)
    # On a failure the reason is in stderr: a partial `gh pr edit --attach` prints the pull request's address to stdout.
    return done.returncode, ((done.stderr or done.stdout) if done.returncode else (done.stdout or done.stderr)).strip()


def check_names(name: str, files: list[Path]) -> None:
    """Stop before anything is copied: a file that is not a recording or a script, or two files for one name."""
    odd = [path.name for path in files if path.suffix not in KINDS or path.name.startswith(".") or path.is_symlink()]
    if odd:
        raise Stop(f"Only a recording (.mp4) or a demo's script (.mjs) can be attached. Not: {', '.join(odd)}.")
    names = [f"{name}-{path.name}" for path in files]
    twice = sorted({one for one in names if names.count(one) > 1})
    if twice:
        raise Stop(f"Two files would be attached under one name: {', '.join(twice)}. Rename one. Nothing was sent.")


def check_secrets(files: list[Path], root: Path) -> None:
    """Stop when a file holds a secret. A guard against a mistake, not against intent: a code that a script builds from parts is not found."""
    secrets = secret_values(root)
    # Every file is read, a video too: a file is what it holds, not what its name ends with.
    for path in files:
        held = path.read_bytes()
        for value, where in secrets.items():
            if value.encode() in held:
                # Never print the secret: only its name and the file that holds it.
                raise Stop(f"{path.name} holds the value of {where}. Take it out. Nothing was sent.")


def confirm(release: str, files: list[Path], run) -> None:
    """Stop unless GitHub shows each file whole on the release, under its own name."""
    code, said = run(["api", f"repos/{{owner}}/{{repo}}/releases/tags/{release}", "--jq", ".assets"])
    try:
        shown = {asset["name"]: asset for asset in json.loads(said)} if not code else {}
    except (ValueError, TypeError, KeyError):
        shown = {}
    wrong = []
    for path in files:
        asset = shown.get(path.name, {})
        whole = f"sha256:{hashlib.sha256(path.read_bytes()).hexdigest()}"
        if asset.get("state") != "uploaded" or asset.get("digest") != whole:
            wrong.append(path.name)
    if wrong:
        raise Stop(f"GitHub does not show {', '.join(wrong)} whole on the release. Nothing was removed from this machine. Run the same command again.")


@contextmanager
def staged(name: str, files: list[Path], root: Path = ROOT, digests: dict[str, str] | None = None) -> Iterator[list[Path]]:
    """Private copies of the files, named `<name>-<file's name>`, checked and scanned. Send these and nothing else.

    The folder of a recording is outside every checkout, so another worktree can write to it at any time. With `digests`,
    each copy must be what the recording's manifest names."""
    if not re.fullmatch(NAME, name):
        raise Stop("Name the demo with letters, digits, dashes, and underscores: pr-5-host-practice.")
    if not files:
        raise Stop("Name at least one file.")
    if digests is None and (missing := [str(path) for path in files if not path.is_file()]):
        raise Stop(f"No such file: {', '.join(missing)}")
    check_names(name, files)
    with tempfile.TemporaryDirectory() as scratch:
        copies, changed = [], []
        for path in files:
            copy = Path(scratch) / f"{name}-{path.name}"
            try:
                # A link stays a link here, so that the check below sees it and not what it points at.
                shutil.copy2(path, copy, follow_symlinks=False)
            except OSError as error:
                if digests is None:
                    raise Stop(f"{path.name} could not be copied: {error.strerror}. Nothing was sent.") from error
                changed.append(path.name)
                continue
            if copy.is_symlink():
                raise Stop(f"Only a recording (.mp4) or a demo's script (.mjs) can be attached. Not: {path.name}.")
            if digests is not None and hashlib.sha256(copy.read_bytes()).hexdigest() != digests.get(path.name):
                changed.append(path.name)
            copies.append(copy)
        if changed:
            raise Stop(f"{', '.join(changed)} changed after the recording, so it is not what was recorded. Record again. Nothing was sent.")
        check_secrets(copies, root)
        yield copies


def upload(release: str, copies: list[Path], run=gh) -> list[str]:
    """Attach staged copies to the release under their own names, and confirm them. Returns the address of each."""
    code, found = run(["release", "view", release, "--json", "url", "--jq", ".url"])
    if code and release == DEMOS:
        # The one standing place for the demos of pull requests. A pre-release, so it is never "the latest release".
        code, found = run(["release", "create", DEMOS, "--prerelease", "--title", "Demo recordings", "--notes", NOTES])
        if code:
            raise Stop(f"The release for demo recordings could not be made: {found.splitlines()[-1] if found else 'no message'}")
        code, found = run(["release", "view", DEMOS, "--json", "url", "--jq", ".url"])
    if code or "/releases/tag/" not in found:
        raise Stop(f"There is no release {release} on GitHub. Make the release first.")
    base = found.strip().replace("/releases/tag/", "/releases/download/")
    # --clobber: a demo recorded again replaces its older file of the same name.
    code, said = run(["release", "upload", release, *[str(path) for path in copies], "--clobber"])
    if code:
        raise Stop(f"The files were not attached: {said.splitlines()[-1] if said else 'no message'} Nothing was removed from this machine.")
    confirm(release, copies, run)
    return [f"{base}/{path.name}" for path in copies]


def publish(release: str, name: str, files: list[Path], run=gh, root: Path = ROOT) -> list[str]:
    """Attach the files as `<name>-<file's name>`, then remove them: GitHub shows them whole, so nothing of them needs to stay here."""
    if not re.fullmatch(r"demos|v\d+\.\d+\.\d+", release):
        raise Stop("Name the release `demos`, or a version tag such as v0.2.0.")
    with staged(name, files, root) as copies:
        links = upload(release, copies, run)
        for path, copy in zip(files, copies, strict=True):
            if path.read_bytes() == copy.read_bytes():
                path.unlink()
            else:
                print(f"Kept on this machine: {path}. It changed during the upload, so GitHub does not hold these bytes.")
    return links


def main(argv: list[str] | None = None) -> int:
    args = sys.argv[1:] if argv is None else argv
    if len(args) < 3:
        print("Usage: uv run tools/publish_demo.py <release> <name> <file> [<file> ...]")
        return 2
    try:
        for link in publish(args[0], args[1], [Path(name) for name in args[2:]]):
            print(link)
    except Stop as stop:
        print(f"Stopped. {stop}")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
