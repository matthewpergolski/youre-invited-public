"""Record a pull request's demo, and attach it as soon as the automatic privacy checks pass.

    uv run tools/demo.py <pr> [<story>] [--voice=say]     record phone and desktop sizes; print the two local files
    uv run tools/demo.py publish <pr> [<story>] [--no-player]   attach them; they play on the pull request's page
    uv run tools/demo.py remove <pr> [<story>]            on the developer's no: take the video off GitHub

A story is `frontend/e2e/<story>.demo.ts`. With no name, it is the one story that the pull request changes.
A story recorded by name keeps its own folder, files on the release, and addresses in the pull request, so a pull
request with two stories can have both. Publish it by the same name.
Recording sends nothing to GitHub. `publish` goes through the checks of tools/publish_demo.py, and a recording that
fails one is not attached. The developer watches the video on the pull request. On a no, `remove`, and record again.

`publish` copies the files once, checks the copies against the recording's digests, scans them, and sends only them,
twice. The `demos` release holds a copy that can be deleted, and GitHub's digest of it shows that it arrived whole.
`gh pr edit --attach` makes the player on the page. GitHub gives no command that deletes that upload: it stays at its
address until GitHub Support deletes its bytes, and `remove` only takes it off the page. A person with write access may
be able to delete a revision of the body in the web page, which takes the address out of the edit history; this was
not checked. Before each upload, the local log (`demo-uploads.jsonl`) gets the file and the addresses in the body. The
next `publish` or `remove` adopts each new address in the body, and a retry uses it in place of a new upload.
`--no-player` sends only the release's copy. The local files go last, once GitHub shows the video, and only
when they are still what was published.

`publish` sends only what was recorded: it refuses a file that changed, and a commit the pull request has left behind.
An open pull request takes its head. A merged one takes its merge commit, its final head, or the head of `dev` today,
because a story can land after its feature. A closed one takes nothing.

The voice is Chatterbox. Without it, recording stops and names the setup command. `--voice=say` asks for the Mac's
own voice instead, and the file names and the pull request say so.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from datetime import UTC, datetime
from pathlib import Path

import publish_demo
from check_demo import commit_problem
from publish_demo import Stop

ROOT = Path(__file__).resolve().parent.parent
FRONTEND = ROOT / "frontend"
VOICE_TOOL = ".claude/skills/browser-demo/scripts/voice-setup.mjs"
SIZES = ("phone", "desktop")
STORY = re.compile(rf"frontend/e2e/({publish_demo.NAME})\.demo\.ts")
MANIFEST = "recording.json"
HEADING = re.compile(r"^### End to end[ \t\r]*$", re.MULTILINE)
PLAYER = re.compile(r"https://github\.com/user-attachments/assets/[0-9a-f-]{36}")
WAITING = re.compile(r"(?:demo )?recorded; waits on the developer's yes\.?", re.IGNORECASE)
SECTION_END = re.compile(r" {0,3}#{1,3}(?:\s|$)")
FENCE = re.compile(r" {0,3}(`{3,}|~{3,})")
UPLOAD_STAYS = "An upload for the page stays at its address until GitHub Support deletes its bytes. A person with write access may be able to delete a revision of the body in the web page, which takes the address out of the edit history; this was not checked."
LOG_LIMIT = "The log cannot catch an upload whose address gh never returned."


def demo_name(pr: int, story: str | None) -> str:
    return f"pr-{pr}-{story}" if story else f"pr-{pr}"


def home() -> Path:
    return Path(os.environ.get("BROWSER_DEMO_HOME") or Path.home() / ".browser-demo")


def recordings(pr: int, story: str | None = None) -> Path:
    """Outside every checkout: a recording never enters the repo, and a worktree with one cannot be handed back."""
    return home() / "recordings" / demo_name(pr, story)


def uploads_log() -> Path:
    """No list of uploads exists on GitHub, so this one is kept here, and outside a recording's folder, which is deleted."""
    return home() / "demo-uploads.jsonl"


def note(demo: str, **facts) -> None:
    uploads_log().parent.mkdir(parents=True, exist_ok=True)
    with uploads_log().open("a", encoding="utf-8") as log:
        log.write(json.dumps({"at": datetime.now(UTC).isoformat(timespec="seconds"), "demo": demo, **facts}) + "\n")


def noted(demo: str) -> list[dict]:
    """What the log holds for this demo: rows with an `address`, its `file`, and that file's `digest` (null when unknown), rows with the `published` digests, and for each attach a row with its `file`, `digest`, and the addresses `before` it, until a `settled` row."""
    try:
        text = uploads_log().read_text(encoding="utf-8")
    except FileNotFoundError:
        return []
    rows = []
    for line in text.splitlines():
        try:
            rows.append(json.loads(line))
        except ValueError:
            # A line that a crash cut short. The rest of the log still counts.
            continue
    return [row for row in rows if isinstance(row, dict) and row.get("demo") == demo]


def noted_addresses(demo: str) -> list[str]:
    return list(dict.fromkeys(row["address"] for row in noted(demo) if row.get("address")))


def note_addresses_in(demo: str, text: str) -> None:
    """Addresses in a block that is about to change: without this, nothing would hold them after the change."""
    known = set(noted_addresses(demo))
    for address in dict.fromkeys(PLAYER.findall(text)):
        if address not in known:
            note(demo, address=address, digest=None)


def adopt_uploads(demo: str, body: str, said: str = "Adopted an upload for the page", failed: bool = False) -> list[str]:
    """Log each address that the last attach left in the body, once. Only one new address, from an attach that did not fail, can be known as that attach's file."""
    marks = [row for row in noted(demo) if "before" in row or "settled" in row]
    if not marks or "before" not in marks[-1]:
        return []
    attach = marks[-1]
    # gh writes to the foot of the body. A block holds addresses that are already known, or another story's.
    outside = block_pattern(r"demo recordings[^>]*").sub("", body)
    new = sorted(set(PLAYER.findall(outside)) - set(attach["before"]))
    for address in new:
        print(f"{said}: {address}", flush=True)
        note(demo, address=address, file=attach["file"], digest=attach["digest"] if len(new) == 1 and not failed else None)
    note(demo, settled=True)
    return new


def shell(what: str, command: list[str], where: Path = ROOT, env: dict | None = None) -> str:
    done = subprocess.run(command, cwd=where, env={**os.environ, **(env or {})}, capture_output=True, text=True, check=False)
    if done.returncode:
        # The reason is in stdout. The server's log is in stderr, and it is long, so it goes first.
        raise Stop(f"{what} failed.\n{(done.stderr + done.stdout).strip()[-3000:]}")
    return done.stdout.strip()


def check_voice(voice: str) -> None:
    done = subprocess.run(["node", VOICE_TOOL, f"--need={voice}"], cwd=ROOT, capture_output=True, text=True, check=False)
    if done.returncode:
        setup = "Say is part of a Mac: this machine cannot use it." if voice == "say" else f"Set it up: node {VOICE_TOOL}"
        raise Stop(f"The voice {voice} is not ready, so nothing was recorded. {setup}")


def check_commit(pr: int, facts: dict, commit: str, run) -> None:
    if problem := commit_problem(pr, facts, commit, run):
        raise Stop(f"{problem} Nothing was sent.")


def check_checkout(pr: int, facts: dict, run) -> str:
    """A recording must show the pull request's own code. Returns the commit it shows."""
    if shell("git status", ["git", "-C", str(ROOT), "status", "--porcelain"]):
        raise Stop("This checkout holds changes that are not committed, so a recording would not show the pull request's code. Commit them, push, and run this again.")
    here = shell("git rev-parse", ["git", "-C", str(ROOT), "rev-parse", "HEAD"])
    check_commit(pr, facts, here, run)
    return here


def pick_story(facts: dict, named: str | None) -> str:
    if named:
        if not re.fullmatch(publish_demo.NAME, named):
            raise Stop("Name the story with letters, digits, dashes, and underscores.")
        if not (FRONTEND / "e2e" / f"{named}.demo.ts").is_file():
            raise Stop(f"There is no story frontend/e2e/{named}.demo.ts.")
        return named
    changed = sorted({match[1] for file in facts["files"] if (match := STORY.fullmatch(file["path"]))})
    if len(changed) != 1:
        found = f"changes {len(changed)} stories ({', '.join(changed)})" if changed else "changes no story"
        raise Stop(f"This pull request {found}. Name the one to record: uv run tools/demo.py <pr> <story>.")
    return changed[0]


def check_recording(file: Path) -> None:
    streams = shell("ffprobe", ["ffprobe", "-v", "error", "-show_entries", "stream=codec_type", "-of", "csv=p=0", str(file)]).split()
    if "audio" not in streams or "video" not in streams:
        raise Stop(f"{file} is not a video with sound. It holds: {', '.join(streams) or 'nothing'}.")


def clear(folder: Path) -> None:
    for old in folder.iterdir():
        if old.is_dir() and not old.is_symlink():
            shutil.rmtree(old)
        else:
            old.unlink()


def digest(file: Path) -> str:
    return hashlib.sha256(file.read_bytes()).hexdigest()


def record(pr: int, named: str | None, voice: str, run=publish_demo.gh) -> list[Path]:
    check_voice(voice)
    code, said = run(["pr", "view", str(pr), "--json", "state,headRefOid,mergeCommit,files"])
    if code:
        raise Stop(f"GitHub does not show pull request {pr}: {said}")
    facts = json.loads(said)
    story = pick_story(facts, named)
    commit = check_checkout(pr, facts, run)
    folder = recordings(pr, named)
    folder.mkdir(parents=True, exist_ok=True)
    clear(folder)

    test = ["bunx", "playwright", "test", f"e2e/{story}.demo.ts"]
    settings = {"SAFARI": "", "DEMO_VOICE": voice, "DEMO_OUT": str(folder)}
    print(f"Building the site, then rehearsing {story} with the voice {voice} ...", flush=True)
    shell("The site's build", ["bun", "run", "build"], FRONTEND)
    try:
        # The rehearsal makes each sound first, so that no wait for the voice is in the video.
        shell("The rehearsal", [*test, "--project=chrome-phone"], FRONTEND, {**settings, "DEMO_RUN": "rehearse"})
        print("Recording at phone and desktop sizes ...", flush=True)
        shell("The recording", [*test, *[f"--project=chrome-{size}" for size in SIZES]], FRONTEND, {**settings, "DEMO_RUN": "record"})
        made = [folder / (f"{size}-say.mp4" if voice == "say" else f"{size}.mp4") for size in SIZES]
        for file in made:
            check_recording(file)
    # Ctrl-C too: a half-written file must not stay.
    except BaseException:
        clear(folder)
        raise
    # Written last: with no such file, nothing here is a finished recording.
    recording = {"commit": commit, "files": {file.name: digest(file) for file in made}}
    (folder / MANIFEST).write_text(json.dumps(recording, indent=2), encoding="utf-8")
    return made


def block_pattern(tag: str) -> re.Pattern:
    return re.compile(rf"<!-- {tag} -->.*?<!-- /{tag} -->\n?", re.DOTALL)


def tag_of(story: str | None) -> str:
    return f"demo recordings {story}" if story else "demo recordings"


def size_of(link: str) -> str:
    # At the end of the name: a story can have a size in its name.
    return next(size for size in SIZES if re.search(rf"-{size}(-say)?\.mp4$", link))


def without_waiting(body: str) -> str:
    """The body without the old waiting line, which a publish ends. Only that whole line, in `### End to end`, outside a fence: all else is someone's text."""
    lines, inside, fence = [], False, ""
    for line in body.split("\n"):
        mark = FENCE.match(line)
        if fence:
            if mark and mark[1].startswith(fence) and line.strip() == mark[1]:
                fence = ""
        elif mark:
            fence = mark[1]
        elif SECTION_END.match(line):
            inside = bool(HEADING.fullmatch(line))
        elif inside and WAITING.fullmatch(line.strip()):
            continue
        lines.append(line)
    return "\n".join(lines)


def with_links(body: str, links: list[str], voice: str | None, story: str | None = None, players: dict[str, str] | None = None) -> str:
    """The body with this demo's block. `players` maps a release's address to its upload for the page: each one alone in its paragraph, which plays."""
    tag = tag_of(story)
    title = f"Demo recordings of {story}." if story else "Demo recordings."
    links = sorted(links, key=lambda link: SIZES.index(size_of(link)))
    lines = [f"<!-- {tag} -->", f"{title} A player here starts with its sound off until you turn it on. An address below downloads the file." if players else f"{title} A click downloads the video."]
    if voice:
        lines.append(f"Voice: {voice}.")
    if players:
        for link in links:
            if link in players:
                lines += ["", f"**{size_of(link).capitalize()}**", "", players[link]]
        lines.append("")
    lines += [f"- {size_of(link).capitalize()}: {link}" for link in links]
    block = "\n".join([*lines, f"<!-- /{tag} -->"]) + "\n"
    body = without_waiting(body)
    old = block_pattern(tag)
    if old.search(body):
        return old.sub(lambda _: block, body)
    return HEADING.sub(lambda heading: f"{heading[0]}\n{block}", body, count=1)


def publish_command(pr: int, story: str | None) -> str:
    return f"uv run tools/demo.py publish {pr}{f' {story}' if story else ''}"


def read_manifest(pr: int, story: str | None, folder: Path) -> dict:
    """The finished recording in the folder: the commit it shows, and the digest of each file."""
    try:
        recording = json.loads((folder / MANIFEST).read_text(encoding="utf-8"))
        recording["files"], recording["commit"]
    except (OSError, ValueError, KeyError, TypeError) as error:
        raise Stop(f"Pull request {pr} has no finished recording in {folder}. Record it first: uv run tools/demo.py {pr}{f' {story}' if story else ''}. Nothing was sent.") from error
    return recording


def asset_names(demo: str) -> set[str]:
    return {f"{demo}-{size}{voice}.mp4" for size in SIZES for voice in ("", "-say")}


def release_assets(run) -> set[str]:
    code, said = run(["release", "view", publish_demo.DEMOS, "--json", "assets", "--jq", ".assets[].name"])
    if code:
        raise Stop(f"The release's files could not be listed: {said}.")
    return set(said.split())


def remove_other_voice(demo: str, links: list[str], run) -> None:
    """A recording of this demo under the other voice's name, which a video replaced for privacy would leave behind."""
    just_sent = {link.rsplit("/", 1)[-1] for link in links}
    for name in sorted((asset_names(demo) & release_assets(run)) - just_sent):
        code, said = run(["release", "delete-asset", publish_demo.DEMOS, name, "--yes"])
        if code:
            raise Stop(f"The old recording {name} is still on the release: {said}.")


def read_body(pr: int, run) -> str:
    code, body = run(["pr", "view", str(pr), "--json", "body", "--jq", ".body"])
    if code:
        raise Stop(f"The body of pull request {pr} could not be read: {body}.")
    return body


def write_body(pr: int, text: str, run) -> tuple[int, str]:
    with tempfile.TemporaryDirectory() as scratch:
        file = Path(scratch) / "body.md"
        file.write_text(text, encoding="utf-8")
        return run(["pr", "edit", str(pr), "--body-file", str(file)])


def without_address(body: str, address: str) -> str:
    """The body with no trace of this upload. How `gh` writes it is its own affair, so each form it could take counts."""
    if address not in body:
        return body
    known = re.escape(address)
    return re.sub(rf"!\[[^\]\n]*\]\({known}\)|<(?:video|img)\b[^>\n]*{known}[^>\n]*>(?:\s*</video>)?|{known}", "", body).rstrip() + "\n"


def attach_one(pr: int, demo: str, copy: Path, run) -> tuple[str | None, str | None]:
    """Upload one file for the page with no body flag, as `gh`'s help says: the body stays, and the upload is added to its end.

    One file at a time, so the one new address is this file's, and an edit is at risk for one upload only: gh reads the
    body before its upload and writes all of it after, so an edit in between is lost there, and stays in the edit history.
    Returns the address, or why there is none."""
    before = set(PLAYER.findall(read_body(pr, run)))
    # Before the upload: a failed read or Ctrl-C after gh writes the body must leave a way to find the address.
    note(demo, file=copy.name, digest=digest(copy), before=sorted(before))
    code, said = run(["pr", "edit", str(pr), "--attach", str(copy)])
    new = adopt_uploads(demo, read_body(pr, run), "Uploaded for the page", failed=bool(code))
    if code:
        return None, said or "no message"
    if len(new) != 1:
        return None, f"GitHub shows {len(new)} new uploads in the body for one file"
    return new[0], None


def add_players(pr: int, story: str | None, links: list[str], voice: str | None, copies: list[Path], run) -> None:
    """Make the release's addresses play on the page. Stops with the reason when one does not, and each address that arrived stays in the block."""
    demo = demo_name(pr, story)
    arrived, why = {}, None
    for link, copy in zip(links, copies, strict=True):
        # A retry, or the same recording again: its upload stays at its address, so a second one would only add to them.
        whole = digest(copy)
        address = next((row["address"] for row in reversed(noted(demo)) if row.get("address") and row.get("file") == copy.name and row.get("digest") == whole), None)
        if address:
            print(f"Uploaded earlier for the page: {address}", flush=True)
        else:
            address, why = attach_one(pr, demo, copy, run)
        if not address:
            break
        arrived[link] = address
    # Read right before the write: someone may have changed the body during the upload. This window stays.
    body = read_body(pr, run)
    # Only an address known to be a file of this demo: with no digest, it can be one that a person pasted.
    for address in dict.fromkeys(row["address"] for row in noted(demo) if row.get("address") and row.get("digest")):
        body = without_address(body, address)
    code, wrote = write_body(pr, with_links(body, links, voice, story, players=arrived), run)
    if code:
        why = why or f"the addresses could not be moved into their block: {wrote}"
    found = block_pattern(tag_of(story)).search(read_body(pr, run))
    if not why and not all(address in (found[0] if found else "") for address in arrived.values()):
        why = "the block does not show each player"
    if why:
        raise Stop(f"{why}{' This needs gh 2.99 or later.' if 'unknown flag' in why else ''}")


def remove_local(folder: Path, published: list[dict]) -> None:
    """Delete the folder only while it holds what was published: another worktree's `record` writes here too."""
    if not folder.exists():
        return
    try:
        files = json.loads((folder / MANIFEST).read_text(encoding="utf-8"))["files"]
        same = files in published and all(digest(folder / name) == value for name, value in files.items())
    except (OSError, ValueError, KeyError, TypeError, AttributeError):
        same = False
    if not same:
        print(f"Kept on this machine: {folder}. Its files are not the ones that were published.")
        return
    shutil.rmtree(folder, ignore_errors=True)
    print(f"Remove this folder by hand: {folder}" if folder.exists() else f"Removed from this machine: {folder}")


def finish(pr: int, story: str | None, links: list[str], voice: str | None, copies: list[Path], folder: Path, published: dict, players: bool, run) -> None:
    """What follows the upload. The files go last, so that the same command can run again after a failure."""
    demo = demo_name(pr, story)
    # Read right before the write: someone may have changed the body during the upload.
    body = read_body(pr, run)
    if not HEADING.search(body):
        raise Stop("The pull request has no heading `### End to end` to hold the addresses.")
    found = block_pattern(tag_of(story)).search(body)
    note_addresses_in(demo, found[0] if found else "")
    code, said = write_body(pr, with_links(body, links, voice, story), run)
    if code:
        raise Stop(f"The pull request could not be changed: {said}.")
    if not all(link in read_body(pr, run) for link in links):
        raise Stop("The pull request does not show the addresses.")
    remove_other_voice(demo, links, run)
    if players:
        try:
            add_players(pr, story, links, voice, copies, run)
        # Ctrl-C too: gh may have finished the upload.
        except (Exception, KeyboardInterrupt) as error:
            raise Stop(f"The video is on the pull request as addresses, and it may not play on the page: {error}\nThis run may have uploaded a file for the page. Each address it saw is printed above and is in {uploads_log()}. The next `publish` or `remove` adopts a new address in the body. {LOG_LIMIT}\n{UPLOAD_STAYS}\nThe local files stay in {folder}. Use `remove` on a no.") from error
    print(f"GitHub shows the video. The developer watches it on the pull request.\n{UPLOAD_STAYS} The log of uploads: {uploads_log()}" if players else "GitHub shows the video. The developer watches it on the pull request.")
    remove_local(folder, [published])


def publish(pr: int, story: str | None, players: bool = True, run=publish_demo.gh) -> None:
    folder = recordings(pr, story)
    demo = demo_name(pr, story)
    recording = read_manifest(pr, story, folder)
    # Stage first: each check and each upload after this line reads these copies, whatever happens to the folder.
    with publish_demo.staged(demo, [folder / name for name in sorted(recording["files"])], digests=recording["files"]) as copies:
        code, said = run(["pr", "view", str(pr), "--json", "state,headRefOid,mergeCommit"])
        if code:
            raise Stop(f"GitHub does not show pull request {pr}: {said}. Nothing was sent.")
        check_commit(pr, json.loads(said), recording["commit"], run)
        code, body = run(["pr", "view", str(pr), "--json", "body", "--jq", ".body"])
        if code:
            raise Stop(f"GitHub does not show pull request {pr}: {body}. Nothing was sent.")
        if not HEADING.search(body):
            raise Stop(f"The body of pull request {pr} has no heading `### End to end`, so the addresses have no place. Restore the heading. Nothing was sent.")
        # An address with nowhere to go must not be the first thing to find out that the log cannot be written.
        note(demo, starting=True)
        adopt_uploads(demo, body)
        said_by_mac = any(name.endswith("-say.mp4") for name in recording["files"])
        links = publish_demo.upload(publish_demo.DEMOS, copies, run)
        for link in links:
            print(link, flush=True)
        note(demo, published=recording["files"])
        try:
            finish(pr, story, links, "the Mac's own `say`, not Chatterbox" if said_by_mac else None, copies, folder, recording["files"], players, run)
        except Exception as error:
            raise Stop(f"The recordings are attached, and the rest is not done. {error} Run the same command again to finish.") from error


def remove(pr: int, story: str | None, run=publish_demo.gh) -> None:
    """The developer's no: the release's copy, the block in the body, and a local copy that is what was published. It can run again after a failure."""
    demo = demo_name(pr, story)
    tag = tag_of(story)
    body = read_body(pr, run)
    adopt_uploads(demo, body)
    block = block_pattern(tag).search(body)
    note_addresses_in(demo, block[0] if block else "")
    addresses = noted_addresses(demo)
    # First, so that no failure below can lose them.
    for address in addresses:
        print(f"NOT removed: {address}. GitHub gives no command that deletes it. {UPLOAD_STAYS}", flush=True)
    on_release = sorted(asset_names(demo) & release_assets(run))
    outside_block = any(address in block_pattern(tag).sub("", body) for address in addresses)
    if not on_release and not block and not outside_block:
        others = re.findall(rf"<!-- demo recordings ({publish_demo.NAME}) -->", body)
        hint = f" It has these stories: {', '.join(others)}. Name one." if others else ""
        raise Stop(f"Pull request {pr} has no video under the name {demo}.{hint} Nothing was removed.")
    for name in on_release:
        code, said = run(["release", "delete-asset", publish_demo.DEMOS, name, "--yes"])
        if code:
            raise Stop(f"{name} is still on the release: {said}. Run the same command again.")
        print(f"Removed from the release: {name}")
    if block or outside_block:
        text = block_pattern(tag).sub("", read_body(pr, run))
        for address in addresses:
            text = without_address(text, address)
        code, said = write_body(pr, text, run)
        if code:
            raise Stop(f"The release's copy is gone, and the pull request could not be changed: {said}. Run the same command again.")
        print(f"Removed from the body of pull request {pr}: its addresses and its players.")
    remove_local(recordings(pr, story), [row["published"] for row in noted(demo) if row.get("published")])
    print(f"{UPLOAD_STAYS} The log of uploads: {uploads_log()}. {LOG_LIMIT}")
    print(f"Record it again: uv run tools/demo.py {pr}{f' {story}' if story else ''}")


def main(argv: list[str] | None = None) -> int:
    args = sys.argv[1:] if argv is None else argv
    try:
        if args[:1] == ["publish"]:
            parser = argparse.ArgumentParser(prog="demo.py publish", description="Attach a recorded demo, once it passes the privacy checks, and make it play on its pull request.")
            parser.add_argument("pr", type=int)
            parser.add_argument("story", nargs="?", help="the name the story was recorded under, if any")
            parser.add_argument("--no-player", action="store_true", help="send only the release's copy, which can be deleted: the video does not play on the page")
            asked = parser.parse_args(args[1:])
            publish(asked.pr, asked.story, players=not asked.no_player)
            return 0
        if args[:1] == ["remove"]:
            parser = argparse.ArgumentParser(prog="demo.py remove", description="On a no: take a demo off its pull request and off the release.")
            parser.add_argument("pr", type=int)
            parser.add_argument("story", nargs="?", help="the name the story was recorded under, if any")
            asked = parser.parse_args(args[1:])
            remove(asked.pr, asked.story)
            return 0
        parser = argparse.ArgumentParser(prog="demo.py", description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
        parser.add_argument("pr", type=int)
        parser.add_argument("story", nargs="?")
        parser.add_argument("--voice", choices=["chatterbox", "say"], default="chatterbox")
        asked = parser.parse_args(args)
        made = record(asked.pr, asked.story, asked.voice)
    except (Stop, OSError, ValueError) as stop:
        print(f"Stopped. {stop}")
        return 1
    except KeyboardInterrupt:
        print("Stopped by Ctrl-C.")
        return 130
    print("Recorded. Nothing was sent to GitHub yet. The files:")
    for file in made:
        print(f"  {file}")
    print(f"Attach them now: {publish_command(asked.pr, asked.story)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
