"""The command that records a pull request's demo and attaches it, run as a person runs it.

Stand-ins on the PATH take the place of GitHub's command, the browser, and the build. No network: each stand-in
writes what it was asked to a log.
"""

import hashlib
import json
import os
import re
import shutil
import signal
import stat
import subprocess
import sys
import tempfile
import time
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
HEAD = "a" * 40
OTHER_COMMIT = "b" * 40
BODY = "## How to test\n\n### End to end\nThe browser tests passed.\n\n## Review\nNone.\n"
SETUP = "node .claude/skills/browser-demo/scripts/voice-setup.mjs"
PLAYER = r"https://github\.com/user-attachments/assets/[0-9a-f-]{36}"

# `pr edit --attach` follows gh 2.103's source (pkg/cmd/pr/edit/edit.go): it reads the body, uploads, and writes the
# whole body with the bare address as a paragraph at its end. Its output never holds the address.
GH = f"""#!{sys.executable}
import hashlib, json, os, sys, time
from pathlib import Path
here = Path(os.environ["STAND_IN"])
args = sys.argv[1:]
with (here / "log").open("a") as log:
    log.write("gh " + " ".join(args) + "\\n")
def swap(moment):
    # Another worktree's `record` writes to the same folder, which is outside every checkout.
    if os.environ.get("SWAP_ON") == moment:
        Path(os.environ["SWAP_FILE"]).write_text("another worktree's film")
pair = " ".join(args[:2])
if pair == "pr view":
    if "--jq" in args:
        if os.environ.get("NO_PR"):
            sys.exit(1)
        if os.environ.get("BODY_READ_FAILS_AFTER_ATTACH") and (here / "attached").exists() and not (here / "read_failed").exists():
            (here / "read_failed").touch()
            sys.exit(1)
        print((here / "body").read_text(), end="")
    else:
        swap("pr view")
        print((here / "facts").read_text(), end="")
elif pair == "pr edit":
    if os.environ.get("EDIT_FAILS"):
        sys.exit(1)
    attached = [Path(args[i + 1]) for i, arg in enumerate(args) if arg == "--attach"]
    file = Path(args[args.index("--body-file") + 1]) if "--body-file" in args else None
    if file and os.environ.get("BODY_WRITES_FAIL_AFTER"):
        count = here / "body_writes"
        done = int(count.read_text()) if count.exists() else 0
        count.write_text(str(done + 1))
        if done >= int(os.environ["BODY_WRITES_FAIL_AFTER"]):
            print("HTTP 502 on the body", file=sys.stderr)
            sys.exit(1)
    if attached and os.environ.get("GH_TOO_OLD"):
        print("unknown flag: --attach", file=sys.stderr)
        sys.exit(1)
    if attached and (os.environ.get("ATTACH_FAILS") or any(os.environ.get("ATTACH_FAILS_ON", "?") in path.name for path in attached)):
        print("the file is too large", file=sys.stderr)
        sys.exit(1)
    if attached and os.environ.get("ATTACH_HANGS"):
        (here / "started").touch()
        time.sleep(30)
    if attached and os.environ.get("BODY_MOVES_BEFORE_GH_READS"):
        with (here / "body").open("a") as body:
            body.write(os.environ["BODY_MOVES_BEFORE_GH_READS"] + "\\n")
    text = file.read_text() if file else (here / "body").read_text()
    for path in attached:
        uploads = here / "page_uploads"
        number = len(uploads.read_text().splitlines()) if uploads.exists() else 0
        with uploads.open("a") as log:
            log.write(path.name + " " + hashlib.sha256(path.read_bytes()).hexdigest() + "\\n")
        if os.environ.get("ATTACH_LOSES"):
            print("HTTP 502 after the upload", file=sys.stderr)
            sys.exit(1)
        address = f"https://github.com/user-attachments/assets/{{number:08x}}-0000-4000-8000-000000000000"
        text = text.rstrip("\\n") + "\\n\\n" + address + "\\n"
    (here / "body").write_text(text)
    if attached:
        (here / "attached").touch()
    if attached and os.environ.get("ATTACH_HANGS_AFTER_WRITE"):
        (here / "started").touch()
        time.sleep(30)
    if attached and os.environ.get("BODY_MOVES_AFTER_GH_WRITES"):
        with (here / "body").open("a") as body:
            body.write(os.environ["BODY_MOVES_AFTER_GH_WRITES"] + "\\n")
elif pair == "release view":
    print((here / "assets").read_text() if "assets" in " ".join(args) else "https://github.com/someone/repo/releases/tag/demos")
elif pair == "release upload":
    if os.environ.get("UPLOAD_FAILS"):
        sys.exit(1)
    if os.environ.get("BODY_MOVES"):
        with (here / "body").open("a") as body:
            body.write(os.environ["BODY_MOVES"] + "\\n")
    swap("release upload")
    uploaded = here / "uploaded"
    shown = json.loads(uploaded.read_text()) if uploaded.exists() else {{}}
    for name in args[3:-1]:
        held = Path(name).read_bytes() + (b"damaged" if os.environ.get("UPLOAD_DAMAGED") else b"")
        shown[Path(name).name] = {{"name": Path(name).name, "state": "uploaded", "digest": "sha256:" + hashlib.sha256(held).hexdigest()}}
    uploaded.write_text(json.dumps(shown))
elif pair == "release delete-asset":
    if os.environ.get("DELETE_FAILS"):
        sys.exit(1)
    kept = [name for name in (here / "assets").read_text().split() if name != args[3]]
    (here / "assets").write_text("\\n".join(kept))
elif args[:2] == ["api", "repos/{{owner}}/{{repo}}/git/ref/heads/dev"]:
    print((here / "dev_head").read_text())
elif args[0] == "api" and "/releases/tags/" in args[1]:
    uploaded = here / "uploaded"
    print(json.dumps(list(json.loads(uploaded.read_text()).values())) if uploaded.exists() else "[]")
"""
# The checkout is whatever the test says; everything else goes to the real git, which publish_demo asks for settings files.
GIT = """#!/bin/sh
case "$*" in
  *"status --porcelain"*) cat "$STAND_IN/dirty" ;;
  *"rev-parse HEAD"*) echo "%s" ;;
  *) exec "%s" "$@" ;;
esac
"""
BUNX = """#!/bin/sh
echo "bunx $* run=$DEMO_RUN voice=$DEMO_VOICE" >> "$STAND_IN/log"
[ -n "$BROWSER_FAILS" ] && { echo "the story failed"; head -c 9000 /dev/zero | tr '\\0' 'x' >&2; exit 1; }
if [ "$DEMO_RUN" = record ]; then
  if [ -n "$BROWSER_HANGS" ]; then
    echo half > "$DEMO_OUT/phone.mp4"
    mkdir "$DEMO_OUT/leftover"
    : > "$STAND_IN/started"
    sleep 30
  fi
  suffix=""
  [ "$DEMO_VOICE" = say ] && suffix="-say"
  echo a recording > "$DEMO_OUT/phone$suffix.mp4"
  echo a recording > "$DEMO_OUT/desktop$suffix.mp4"
  [ -n "$PHONE_IS_A_LINK" ] && rm "$DEMO_OUT/phone$suffix.mp4" && ln -s "$DEMO_OUT/desktop$suffix.mp4" "$DEMO_OUT/phone$suffix.mp4"
fi
exit 0
"""
NODE = """#!/bin/sh
echo "node $*" >> "$STAND_IN/log"
[ -z "$VOICE_MISSING" ]
"""
FFPROBE = """#!/bin/sh
printf '%s\\n' video
[ -n "$NO_SOUND" ] || printf '%s\\n' audio
"""


class DemoToolTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.tmp = Path(tmp.name)
        self.bin = self.tmp / "bin"
        self.bin.mkdir()
        scripts = {"gh": GH, "git": GIT % (HEAD, shutil.which("git")), "bunx": BUNX, "bun": "#!/bin/sh\n", "node": NODE, "ffprobe": FFPROBE}
        for name, text in scripts.items():
            path = self.bin / name
            path.write_text(text)
            path.chmod(path.stat().st_mode | stat.S_IEXEC)
        self.say("dirty", "")
        self.say("dev_head", OTHER_COMMIT)
        self.say("assets", "")
        self.say("log", "")
        self.say("body", BODY)
        self.facts({"state": "OPEN", "headRefOid": HEAD, "mergeCommit": None, "files": [{"path": "frontend/e2e/feedback.demo.ts"}, {"path": "frontend/src/App.tsx"}]})
        self.home = self.tmp / "home"
        self.folder = self.home / "recordings" / "pr-7"

    def say(self, name, text):
        (self.tmp / name).write_text(text)

    def facts(self, facts):
        self.say("facts", json.dumps(facts))

    def log(self):
        return (self.tmp / "log").read_text()

    def body(self):
        return (self.tmp / "body").read_text()

    def run_tool(self, *args, **env):
        settings = {**os.environ, "PATH": f"{self.bin}{os.pathsep}{os.environ['PATH']}", "STAND_IN": str(self.tmp), "BROWSER_DEMO_HOME": str(self.home), **env}
        return subprocess.run([sys.executable, str(ROOT / "tools" / "demo.py"), *args], capture_output=True, text=True, env=settings, check=False)

    def recorded(self, *args, **env):
        """Record through the tool, as a person does."""
        done = self.run_tool("7", *args, **env)
        self.assertEqual(done.returncode, 0, done.stdout)
        self.assertIn(f"uv run tools/demo.py publish {' '.join(['7', *[arg for arg in args if not arg.startswith('--')]])}", done.stdout)

    def merged(self, merge_commit):
        self.facts({"state": "MERGED", "headRefOid": "c" * 40, "mergeCommit": {"oid": merge_commit}, "files": [{"path": "frontend/e2e/feedback.demo.ts"}]})

    def assert_nothing_sent(self, done, reason):
        self.assertEqual(done.returncode, 1, done.stdout)
        self.assertIn(reason, done.stdout)
        self.assertIn("Nothing was sent", done.stdout)
        self.assertNotIn("release upload", self.log())
        self.assertNotIn("pr edit", self.log())

    def test_recording_prints_two_local_files_and_sends_nothing(self):
        done = self.run_tool("7")
        self.assertEqual(done.returncode, 0, done.stdout)
        for size in ("phone", "desktop"):
            self.assertIn(str(self.folder / f"{size}.mp4"), done.stdout)
            self.assertTrue((self.folder / f"{size}.mp4").is_file())
        self.assertNotIn("release", self.log())
        self.assertNotIn("pr edit", self.log())

    def test_the_recording_is_outside_the_repo_and_follows_a_rehearsal_at_chatterbox(self):
        self.run_tool("7")
        runs = [line for line in self.log().splitlines() if line.startswith("bunx")]
        self.assertEqual(len(runs), 2)
        self.assertIn("run=rehearse voice=chatterbox", runs[0])
        self.assertIn("run=record voice=chatterbox", runs[1])
        for size in ("phone", "desktop"):
            self.assertIn(f"--project=chrome-{size}", runs[1])
        self.assertIn("e2e/feedback.demo.ts", runs[1])

    def test_a_missing_voice_stops_before_anything_runs_and_names_the_setup_command(self):
        done = self.run_tool("7", VOICE_MISSING="1")
        self.assertEqual(done.returncode, 1)
        self.assertIn(SETUP, done.stdout)
        self.assertIn("node .claude/skills/browser-demo/scripts/voice-setup.mjs --need=chatterbox", self.log())
        self.assertNotIn("bunx", self.log())
        self.assertFalse(self.folder.exists())

    @unittest.skipUnless(shutil.which("node"), "Node is not installed")
    def test_the_real_voice_question_says_no_with_no_voice_installed(self):
        done = subprocess.run(["node", ".claude/skills/browser-demo/scripts/voice-setup.mjs", "--need=chatterbox"], cwd=ROOT, env={**os.environ, "BROWSER_DEMO_HOME": str(self.home)}, capture_output=True, text=True, check=False)
        self.assertEqual(done.returncode, 1, done.stdout)

    def test_the_mac_voice_is_asked_for_by_name_and_shows_in_the_file_names(self):
        done = self.run_tool("7", "--voice=say")
        self.assertEqual(done.returncode, 0, done.stdout)
        self.assertIn("run=record voice=say", self.log())
        self.assertIn(str(self.folder / "phone-say.mp4"), done.stdout)
        self.assertIn("--need=say", self.log())

    def test_a_video_without_sound_stops_the_run_and_leaves_no_file(self):
        done = self.run_tool("7", NO_SOUND="1")
        self.assertEqual(done.returncode, 1)
        self.assertIn("not a video with sound", done.stdout)
        self.assertEqual(list(self.folder.iterdir()), [])

    def test_a_failed_story_leaves_no_file(self):
        done = self.run_tool("7", BROWSER_FAILS="1")
        self.assertEqual(done.returncode, 1)
        self.assertIn("the story failed", done.stdout)
        self.assertEqual(list(self.folder.iterdir()), [])

    def test_a_failed_story_shows_its_reason_above_the_long_server_log(self):
        done = self.run_tool("7", BROWSER_FAILS="1")
        self.assertIn("the story failed", done.stdout)

    def test_a_new_recording_replaces_the_files_of_an_earlier_voice(self):
        self.recorded("--voice=say")
        self.recorded()
        self.assertEqual(sorted(file.name for file in self.folder.iterdir()), ["desktop.mp4", "phone.mp4", "recording.json"])

    def test_ctrl_c_during_a_recording_leaves_no_file(self):
        settings = {**os.environ, "PATH": f"{self.bin}{os.pathsep}{os.environ['PATH']}", "STAND_IN": str(self.tmp), "BROWSER_DEMO_HOME": str(self.home), "BROWSER_HANGS": "1"}
        run = subprocess.Popen([sys.executable, str(ROOT / "tools" / "demo.py"), "7"], stdout=subprocess.PIPE, text=True, env=settings)
        self.addCleanup(run.stdout.close)
        began = time.monotonic()
        while not (self.tmp / "started").exists():
            self.assertLess(time.monotonic() - began, 20, "the recording did not start")
            time.sleep(0.05)
        run.send_signal(signal.SIGINT)
        self.assertEqual(run.wait(timeout=20), 130)
        self.assertEqual(list(self.folder.iterdir()), [])

    def test_a_story_must_be_clear(self):
        self.facts({"state": "OPEN", "headRefOid": HEAD, "mergeCommit": None, "files": [{"path": "frontend/src/App.tsx"}]})
        done = self.run_tool("7")
        self.assertEqual(done.returncode, 1)
        self.assertIn("changes no story", done.stdout)
        self.assertEqual(self.run_tool("7", "feedback").returncode, 0)
        self.assertEqual(self.run_tool("7", "no-such-story").returncode, 1)
        self.facts({"state": "OPEN", "headRefOid": HEAD, "mergeCommit": None, "files": [{"path": "frontend/e2e/one.demo.ts"}, {"path": "frontend/e2e/two.demo.ts"}]})
        done = self.run_tool("7")
        self.assertIn("changes 2 stories", done.stdout)

    def test_a_recording_shows_the_pull_requests_own_code(self):
        self.say("dirty", " M frontend/src/App.tsx\n")
        self.assertIn("not committed", self.run_tool("7").stdout)
        self.say("dirty", "")
        self.facts({"state": "OPEN", "headRefOid": OTHER_COMMIT, "mergeCommit": None, "files": [{"path": "frontend/e2e/feedback.demo.ts"}]})
        self.assertIn("not the head", self.run_tool("7").stdout)
        self.assertNotIn("bunx", self.log())

    def test_a_merged_pull_request_is_recorded_at_its_merge_commit_or_the_head_of_dev(self):
        self.merged(HEAD)
        self.assertEqual(self.run_tool("7").returncode, 0)
        self.merged("d" * 40)
        self.say("dev_head", HEAD)
        self.assertEqual(self.run_tool("7").returncode, 0)
        self.say("dev_head", OTHER_COMMIT)
        self.assertIn("neither the merge commit", self.run_tool("7").stdout)

    def test_a_closed_pull_request_takes_no_recording(self):
        self.facts({"state": "CLOSED", "headRefOid": HEAD, "mergeCommit": None, "files": [{"path": "frontend/e2e/feedback.demo.ts"}]})
        self.assertIn("is closed", self.run_tool("7").stdout)
        self.assertNotIn("bunx", self.log())

    def test_publish_attaches_both_adds_the_addresses_and_removes_the_files(self):
        self.recorded()
        done = self.run_tool("publish", "7")
        self.assertEqual(done.returncode, 0, done.stdout)
        self.assertIn("gh release upload demos", self.log())
        base = "https://github.com/someone/repo/releases/download/demos"
        for size, name in (("Phone", "phone"), ("Desktop", "desktop")):
            self.assertIn(f"- {size}: {base}/pr-7-{name}.mp4", self.body())
            self.assertIn(f"{base}/pr-7-{name}.mp4", done.stdout)
        self.assertLess(self.body().index("### End to end"), self.body().index("Demo recordings"))
        self.assertLess(self.body().index("Demo recordings"), self.body().index("The browser tests passed"))
        self.assertFalse(self.folder.exists())

    def test_publish_refuses_a_file_changed_after_the_recording(self):
        self.recorded()
        (self.folder / "phone.mp4").write_text("another film")
        self.assert_nothing_sent(self.run_tool("publish", "7"), "phone.mp4 changed")
        (self.folder / "phone.mp4").unlink()
        self.assert_nothing_sent(self.run_tool("publish", "7"), "phone.mp4 changed")

    def test_publish_refuses_what_no_finished_recording_made(self):
        self.folder.mkdir(parents=True)
        for name in ("phone.mp4", "desktop.mp4"):
            (self.folder / name).write_text("a recording")
        self.assert_nothing_sent(self.run_tool("publish", "7"), "no finished recording")

    def test_publish_refuses_a_head_that_moved(self):
        self.recorded()
        self.facts({"state": "OPEN", "headRefOid": OTHER_COMMIT, "mergeCommit": None, "files": []})
        self.assert_nothing_sent(self.run_tool("publish", "7"), "not the head")

    def test_publish_refuses_a_closed_pull_request(self):
        self.recorded()
        self.facts({"state": "CLOSED", "headRefOid": HEAD, "mergeCommit": None, "files": []})
        self.assert_nothing_sent(self.run_tool("publish", "7"), "is closed")

    def test_publish_on_a_merged_pull_request_takes_its_merge_commit_or_the_head_of_dev(self):
        self.recorded()
        self.merged("d" * 40)
        self.say("dev_head", OTHER_COMMIT)
        self.assert_nothing_sent(self.run_tool("publish", "7"), "neither the merge commit")
        self.say("dev_head", HEAD)
        self.assertEqual(self.run_tool("publish", "7").returncode, 0)
        self.recorded_on_merged(HEAD)
        self.say("dev_head", OTHER_COMMIT)
        self.assertEqual(self.run_tool("publish", "7").returncode, 0)

    def recorded_on_merged(self, merge_commit):
        self.merged(merge_commit)
        self.recorded()

    def test_publishing_twice_keeps_one_block_of_addresses_and_deletes_the_other_voice_from_the_release(self):
        self.recorded("--voice=say")
        self.run_tool("publish", "7")
        self.assertIn("the Mac's own `say`", self.body())
        self.assertIn("pr-7-phone-say.mp4", self.body())
        self.say("assets", "pr-7-phone-say.mp4\npr-7-desktop-say.mp4\npr-7-phone.mp4\npr-77-phone-say.mp4\n")
        self.recorded()
        self.run_tool("publish", "7")
        self.assertEqual(self.body().count("Demo recordings"), 1)
        self.assertNotIn("say", self.body())
        self.assertIn("pr-7-phone.mp4", self.body())
        for gone in ("pr-7-phone-say.mp4", "pr-7-desktop-say.mp4"):
            self.assertIn(f"gh release delete-asset demos {gone} --yes", self.log())
        self.assertNotIn("delete-asset demos pr-7-phone.mp4", self.log())
        self.assertNotIn("pr-77", self.log())

    def test_two_stories_of_one_pull_request_keep_their_files_and_their_addresses(self):
        self.facts({"state": "OPEN", "headRefOid": HEAD, "mergeCommit": None, "files": [{"path": "frontend/e2e/feedback.demo.ts"}, {"path": "frontend/e2e/menu.demo.ts"}]})
        feedback = self.home / "recordings" / "pr-7-feedback"
        menu = self.home / "recordings" / "pr-7-menu"
        done = self.run_tool("7", "feedback")
        self.assertIn(str(feedback / "phone.mp4"), done.stdout)
        self.assertIn("publish 7 feedback", done.stdout)
        self.recorded("menu")
        self.assertTrue((feedback / "phone.mp4").is_file(), "recording the second story cleared the first")

        self.assert_nothing_sent(self.run_tool("publish", "7"), "no finished recording")
        self.assertEqual(self.run_tool("publish", "7", "feedback").returncode, 0)
        self.assertFalse(feedback.exists())
        self.assertTrue((menu / "phone.mp4").is_file(), "publishing one story removed the other")
        self.say("assets", "pr-7-feedback-phone.mp4\npr-7-feedback-desktop.mp4\npr-7-menu-phone-say.mp4\n")
        self.assertEqual(self.run_tool("publish", "7", "menu").returncode, 0)

        base = "https://github.com/someone/repo/releases/download/demos"
        for story in ("feedback", "menu"):
            self.assertEqual(self.body().count(f"Demo recordings of {story}."), 1)
            self.assertIn(f"- Phone: {base}/pr-7-{story}-phone.mp4", self.body())
            self.assertIn(f"- Desktop: {base}/pr-7-{story}-desktop.mp4", self.body())
        self.assertIn("gh release delete-asset demos pr-7-menu-phone-say.mp4 --yes", self.log())
        self.assertNotIn("delete-asset demos pr-7-feedback", self.log())

        self.recorded("feedback")
        self.assertEqual(self.run_tool("publish", "7", "feedback").returncode, 0)
        self.assertEqual(self.body().count("Demo recordings of feedback."), 1)
        self.assertEqual(self.body().count("Demo recordings of menu."), 1)

    def test_a_story_with_a_size_in_its_name_keeps_the_right_size_on_each_address(self):
        code = "import demo; print(demo.with_links('### End to end\\n', ['x/pr-7-phone-book-desktop.mp4'], None, 'phone-book'))"
        done = subprocess.run([sys.executable, "-c", code], cwd=ROOT / "tools", capture_output=True, text=True, check=True)
        self.assertIn("- Desktop: x/pr-7-phone-book-desktop.mp4", done.stdout)

    def test_the_heading_must_match_exactly(self):
        self.say("body", "### End to end tests\nOther words.\n\n### End to end\nThe run.\n")
        self.recorded()
        self.run_tool("publish", "7")
        self.assertIn("### End to end tests\nOther words.", self.body())
        self.assertIn("### End to end\n<!-- demo recordings -->", self.body())

    def test_a_body_with_only_a_longer_heading_is_refused(self):
        self.say("body", "### End to end tests\nOther words.\n")
        self.recorded()
        self.assert_nothing_sent(self.run_tool("publish", "7"), "no heading")

    def test_publish_takes_away_the_line_that_says_it_waits(self):
        self.say("body", "### End to end\nRecorded; waits on the developer's yes.\nThe run.\n")
        self.recorded()
        self.run_tool("publish", "7")
        self.assertNotIn("waits on", self.body())
        self.assertIn("The run.", self.body())

    def test_publish_keeps_what_someone_wrote_during_the_upload(self):
        self.recorded()
        done = self.run_tool("publish", "7", BODY_MOVES="A late line from the developer.")
        self.assertEqual(done.returncode, 0, done.stdout)
        self.assertIn("A late line from the developer.", self.body())
        self.assertIn("Demo recordings", self.body())

    def test_leftovers_in_the_folder_do_not_stop_publish_and_are_not_sent(self):
        self.recorded()
        (self.folder / ".DS_Store").write_text("Finder's")
        (self.folder / "demo.mjs").write_text("a script")
        (self.folder / "extra.mp4").write_text("another film")
        (self.folder / "a-folder").mkdir()
        done = self.run_tool("publish", "7")
        self.assertEqual(done.returncode, 0, done.stdout + done.stderr)
        self.assertNotIn("Traceback", done.stderr)
        self.assertIn("Demo recordings", self.body())
        self.assertNotIn("extra.mp4", done.stdout)
        self.assertFalse(self.folder.exists())

    def test_a_failed_edit_prints_the_links_keeps_the_files_and_the_same_command_finishes(self):
        self.recorded()
        done = self.run_tool("publish", "7", EDIT_FAILS="1")
        self.assertEqual(done.returncode, 1)
        self.assertNotIn("Traceback", done.stderr)
        self.assertIn("releases/download/demos/pr-7-phone.mp4", done.stdout)
        self.assertIn("Run the same command again", done.stdout)
        self.assertTrue((self.folder / "phone.mp4").is_file())
        self.assertEqual(self.run_tool("publish", "7").returncode, 0)
        self.assertIn("Demo recordings", self.body())
        self.assertFalse(self.folder.exists())

    def test_publish_sends_nothing_when_the_addresses_would_have_no_place(self):
        self.recorded()
        self.say("body", "A body with no headings.")
        done = self.run_tool("publish", "7")
        self.assert_nothing_sent(done, "End to end")
        self.assertTrue((self.folder / "phone.mp4").is_file())

    def test_publish_goes_through_the_checks_of_the_publish_tool(self):
        # publish_demo refuses a link: it would attach what it points at.
        self.recorded(PHONE_IS_A_LINK="1")
        done = self.run_tool("publish", "7")
        self.assertEqual(done.returncode, 1)
        self.assertNotIn("release upload", self.log())
        self.assertNotIn("pr edit", self.log())
        self.assertTrue((self.folder / "desktop.mp4").is_file())

    def test_a_failed_upload_keeps_the_files_and_leaves_the_pull_request_alone(self):
        self.recorded()
        done = self.run_tool("publish", "7", UPLOAD_FAILS="1")
        self.assertEqual(done.returncode, 1)
        self.assertTrue((self.folder / "phone.mp4").is_file())
        self.assertNotIn("pr edit", self.log())
        self.assertEqual(self.body(), BODY)

    def test_each_video_plays_on_the_page_alone_in_its_paragraph_and_keeps_its_address(self):
        self.recorded()
        done = self.run_tool("publish", "7")
        self.assertEqual(done.returncode, 0, done.stdout)
        self.assertRegex(self.log(), r"pr edit 7 --attach \S+/pr-7-desktop\.mp4\n")
        self.assertRegex(self.log(), r"pr edit 7 --attach \S+/pr-7-phone\.mp4\n")
        players = re.findall(r"\n\n(https://github\.com/user-attachments/assets/[0-9a-f-]{36})\n\n", self.body())
        self.assertEqual(len(set(players)), 2)
        self.assertLess(self.body().index("**Phone**"), self.body().index("**Desktop**"))
        self.assertNotIn("](./", self.body())
        self.assertIn("- Phone: https://github.com/someone/repo/releases/download/demos/pr-7-phone.mp4", self.body())
        self.assertFalse(self.folder.exists())
        self.assertEqual(tool_check_on(self.body()), True)

    def test_no_player_sends_only_the_copy_that_can_be_deleted(self):
        self.recorded()
        done = self.run_tool("publish", "7", "--no-player")
        self.assertEqual(done.returncode, 0, done.stdout)
        self.assertNotIn("--attach", self.log())
        self.assertNotIn("user-attachments", self.body())
        self.assertIn("A click downloads the video.", self.body())
        self.assertFalse(self.folder.exists())

    def test_when_the_page_upload_fails_the_addresses_stay_and_so_do_the_local_files(self):
        self.recorded()
        done = self.run_tool("publish", "7", ATTACH_FAILS="1")
        self.assertEqual(done.returncode, 1, done.stdout)
        self.assertIn("the file is too large", done.stdout)
        self.assertIn("- Phone: https://github.com/someone/repo/releases/download/demos/pr-7-phone.mp4", self.body())
        self.assertNotIn("![]", self.body())
        self.assertIn("A click downloads the video.", self.body())
        self.assertTrue((self.folder / "phone.mp4").is_file())
        self.assertEqual(self.run_tool("publish", "7").returncode, 0)
        self.assertIn("user-attachments", self.body())
        self.assertFalse(self.folder.exists())

    def test_a_copy_that_github_does_not_show_whole_keeps_the_files_and_leaves_the_pull_request_alone(self):
        self.recorded()
        done = self.run_tool("publish", "7", UPLOAD_DAMAGED="1")
        self.assertEqual(done.returncode, 1, done.stdout)
        self.assertIn("whole on the release", done.stdout)
        self.assertNotIn("pr edit", self.log())
        self.assertTrue((self.folder / "phone.mp4").is_file())

    def test_a_merged_pull_request_takes_a_video_recorded_at_its_final_head(self):
        self.recorded()
        self.facts({"state": "MERGED", "headRefOid": HEAD, "mergeCommit": {"oid": "d" * 40}, "files": []})
        self.say("dev_head", OTHER_COMMIT)
        done = self.run_tool("publish", "7")
        self.assertEqual(done.returncode, 0, done.stdout)
        self.assertIn("user-attachments", self.body())

    def test_a_merged_pull_request_refuses_an_earlier_commit_of_its_branch(self):
        self.recorded()
        self.facts({"state": "MERGED", "headRefOid": "c" * 40, "mergeCommit": {"oid": "d" * 40}, "files": []})
        self.say("dev_head", OTHER_COMMIT)
        self.assert_nothing_sent(self.run_tool("publish", "7"), "nor its final head")

    def test_remove_takes_a_video_off_github_and_says_what_it_cannot_delete(self):
        self.recorded()
        self.run_tool("publish", "7")
        address = re.search(r"https://github\.com/user-attachments/assets/[0-9a-f-]{36}", self.body())[0]
        self.say("assets", "pr-7-phone.mp4\npr-7-desktop.mp4\npr-77-phone.mp4\n")
        done = self.run_tool("remove", "7")
        self.assertEqual(done.returncode, 0, done.stdout)
        self.assertEqual((self.tmp / "assets").read_text().split(), ["pr-77-phone.mp4"])
        self.assertNotIn("Demo recordings", self.body())
        self.assertNotIn("user-attachments", self.body())
        self.assertIn("The browser tests passed.", self.body())
        self.assertIn(f"NOT removed: {address}", done.stdout)
        self.assertIn("uv run tools/demo.py 7", done.stdout)

    def test_remove_of_one_story_leaves_the_other(self):
        self.recorded("feedback")
        self.recorded("menu")
        self.run_tool("publish", "7", "feedback")
        self.run_tool("publish", "7", "menu")
        self.say("assets", "pr-7-feedback-phone.mp4\npr-7-menu-phone.mp4\n")
        self.assertEqual(self.run_tool("remove", "7", "menu").returncode, 0)
        self.assertEqual((self.tmp / "assets").read_text().split(), ["pr-7-feedback-phone.mp4"])
        self.assertIn("Demo recordings of feedback.", self.body())
        self.assertNotIn("Demo recordings of menu.", self.body())

    def test_remove_with_nothing_on_github_keeps_a_local_recording_and_names_the_stories(self):
        self.recorded()
        self.assertEqual(self.run_tool("remove", "7").returncode, 1)
        self.assertTrue((self.folder / "phone.mp4").is_file())
        self.assertNotIn("delete-asset", self.log())
        self.assertNotIn("pr edit", self.log())
        self.say("body", BODY + "<!-- demo recordings menu -->\nx\n<!-- /demo recordings menu -->\n")
        done = self.run_tool("remove", "7")
        self.assertEqual(done.returncode, 1)
        self.assertIn("It has these stories: menu.", done.stdout)
        self.assertIn("Nothing was removed", done.stdout)

    def test_remove_that_fails_can_run_again(self):
        self.recorded()
        self.run_tool("publish", "7")
        self.say("assets", "pr-7-phone.mp4\n")
        self.assertEqual(self.run_tool("remove", "7", DELETE_FAILS="1").returncode, 1)
        self.assertIn("Demo recordings", self.body())
        self.assertEqual(self.run_tool("remove", "7", EDIT_FAILS="1").returncode, 1)
        self.assertEqual(self.run_tool("remove", "7").returncode, 0)
        self.assertNotIn("Demo recordings", self.body())

    def test_a_recording_is_listed_until_it_is_attached(self):
        def listed():
            settings = {**os.environ, "PATH": f"{self.bin}{os.pathsep}{os.environ['PATH']}", "STAND_IN": str(self.tmp), "BROWSER_DEMO_HOME": str(self.home)}
            done = subprocess.run([sys.executable, str(ROOT / "tools" / "check_demo.py"), "--never-attached"], capture_output=True, text=True, env=settings, check=False)
            self.assertEqual(done.returncode, 0, done.stdout + done.stderr)
            return done.stdout

        self.recorded()
        self.assertIn("#7: open, recorded at its own commit. Attach it: uv run tools/demo.py publish 7", listed())
        self.assertEqual(self.run_tool("publish", "7", ATTACH_FAILS="1").returncode, 1)
        self.assertIn("publish did not finish", listed(), "the local files are leftovers of a failed attach")
        self.assertEqual(self.run_tool("publish", "7").returncode, 0)
        self.assertIn("no recording on this machine waits", listed())

    def digests(self):
        return json.loads((self.folder / "recording.json").read_text())["files"]

    def page_uploads(self):
        file = self.tmp / "page_uploads"
        return [line.split() for line in file.read_text().splitlines()] if file.exists() else []

    def release_digests(self):
        return {name: asset["digest"].removeprefix("sha256:") for name, asset in json.loads((self.tmp / "uploaded").read_text()).items()}

    def assert_sent_what_was_recorded(self, recorded):
        self.assertEqual(self.release_digests(), {f"pr-7-{name}": value for name, value in recorded.items()})
        self.assertEqual(dict(self.page_uploads()), {f"pr-7-{name}": value for name, value in recorded.items()})

    def recorded_again(self, film):
        """A new recording in the folder, as another run of `record` leaves it."""
        files = {}
        self.folder.mkdir(parents=True, exist_ok=True)
        for name in ("phone.mp4", "desktop.mp4"):
            (self.folder / name).write_text(film + name)
            files[name] = hashlib.sha256((film + name).encode()).hexdigest()
        (self.folder / "recording.json").write_text(json.dumps({"commit": HEAD, "files": files}))

    def test_both_uploads_send_the_recorded_bytes_when_the_folder_changes_during_the_release_upload(self):
        self.recorded()
        recorded = self.digests()
        done = self.run_tool("publish", "7", SWAP_ON="release upload", SWAP_FILE=str(self.folder / "phone.mp4"))
        self.assertEqual(done.returncode, 0, done.stdout)
        self.assert_sent_what_was_recorded(recorded)

    def test_both_uploads_send_the_recorded_bytes_when_the_folder_changes_before_any_upload(self):
        self.recorded()
        recorded = self.digests()
        done = self.run_tool("publish", "7", SWAP_ON="pr view", SWAP_FILE=str(self.folder / "phone.mp4"))
        self.assertEqual(done.returncode, 0, done.stdout)
        self.assert_sent_what_was_recorded(recorded)

    def test_publish_keeps_a_folder_that_changed_while_it_ran(self):
        self.recorded()
        done = self.run_tool("publish", "7", SWAP_ON="release upload", SWAP_FILE=str(self.folder / "phone.mp4"))
        self.assertEqual(done.returncode, 0, done.stdout)
        self.assertEqual((self.folder / "phone.mp4").read_text(), "another worktree's film")
        self.assertIn(f"Kept on this machine: {self.folder}", done.stdout)

    def assert_splits_the_two_claims(self, said):
        self.assertIn("bytes", said)
        self.assertIn("GitHub Support", said)
        self.assertIn("may be able to delete a revision", said)
        self.assertIn("not checked", said)
        self.assertNotIn("edit history until GitHub Support", said)

    def test_remove_tells_the_plain_truth_about_an_upload(self):
        self.recorded()
        self.run_tool("publish", "7")
        done = self.run_tool("remove", "7")
        self.assertNotIn("No page shows it", done.stdout)
        self.assert_splits_the_two_claims(done.stdout)
        self.assertIn("cannot catch an upload whose address gh never returned", done.stdout)

    def test_publish_tells_the_plain_truth_about_an_upload(self):
        self.recorded()
        done = self.run_tool("publish", "7")
        self.assert_splits_the_two_claims(done.stdout)
        self.assertIn(str(self.home / "demo-uploads.jsonl"), done.stdout)

    def test_remove_names_the_uploads_of_an_earlier_publish(self):
        self.recorded()
        self.run_tool("publish", "7")
        first = set(re.findall(PLAYER, self.body()))
        self.recorded_again("a second film ")
        self.assertEqual(self.run_tool("publish", "7").returncode, 0)
        second = set(re.findall(PLAYER, self.body()))
        self.assertFalse(first & second)
        done = self.run_tool("remove", "7")
        for address in first | second:
            self.assertIn(f"NOT removed: {address}", done.stdout)

    def test_a_partial_attach_keeps_what_arrived_and_a_retry_does_not_upload_it_again(self):
        self.recorded()
        done = self.run_tool("publish", "7", ATTACH_FAILS_ON="pr-7-phone")
        self.assertEqual(done.returncode, 1, done.stdout)
        self.assertIn("may have uploaded", done.stdout)
        self.assertIn("cannot catch an upload whose address gh never returned", done.stdout)
        arrived = re.findall(PLAYER, self.body())
        self.assertEqual(len(arrived), 1, "the address that arrived stays on the page")
        self.assertIn(arrived[0], done.stdout)
        self.assertIn(arrived[0], (self.home / "demo-uploads.jsonl").read_text())
        self.assertTrue((self.folder / "phone.mp4").is_file())

        done = self.run_tool("publish", "7")
        self.assertEqual(done.returncode, 0, done.stdout)
        self.assertEqual(sorted(name for name, _ in self.page_uploads()), ["pr-7-desktop.mp4", "pr-7-phone.mp4"])
        self.assertEqual(len(set(re.findall(PLAYER, self.body()))), 2)
        self.assertEqual(len(re.findall(PLAYER, self.body())), 2, "no address is on the page twice")

    def test_an_upload_whose_address_never_came_back_is_named_as_a_limit(self):
        self.recorded()
        done = self.run_tool("publish", "7", ATTACH_LOSES="1")
        self.assertEqual(done.returncode, 1, done.stdout)
        self.assertIn("may have uploaded", done.stdout)
        self.assertIn("cannot catch an upload whose address gh never returned", done.stdout)
        self.assertTrue((self.folder / "phone.mp4").is_file())
        self.assertIn("A click downloads the video.", self.body())

    def test_a_failed_move_into_the_block_keeps_the_addresses_and_a_retry_does_not_upload_again(self):
        self.recorded()
        done = self.run_tool("publish", "7", BODY_WRITES_FAIL_AFTER="1")
        self.assertEqual(done.returncode, 1, done.stdout)
        uploaded = len(self.page_uploads())
        self.assertEqual(uploaded, 2)
        for address in re.findall(PLAYER, self.body()):
            self.assertIn(address, done.stdout)
            self.assertIn(address, (self.home / "demo-uploads.jsonl").read_text())
        self.assertEqual(self.run_tool("publish", "7").returncode, 0)
        self.assertEqual(len(self.page_uploads()), uploaded)
        block = re.search(r"<!-- demo recordings -->.*<!-- /demo recordings -->", self.body(), re.DOTALL)[0]
        self.assertEqual(len(set(re.findall(PLAYER, block))), 2)
        self.assertEqual(len(re.findall(PLAYER, self.body())), 2)

    def test_the_addresses_print_before_a_local_delete_that_cannot_finish(self):
        self.recorded()
        self.run_tool("publish", "7", ATTACH_FAILS_ON="pr-7-phone")
        arrived = re.findall(PLAYER, self.body())[0]
        parent = self.folder.parent
        parent.chmod(0o500)
        self.addCleanup(parent.chmod, 0o700)
        done = self.run_tool("remove", "7")
        self.assertIn(f"NOT removed: {arrived}", done.stdout)
        self.assertIn("Remove this folder by hand", done.stdout)

    def test_remove_deletes_the_folder_that_was_published(self):
        self.recorded()
        self.run_tool("publish", "7", ATTACH_FAILS="1")
        self.assertTrue(self.folder.exists())
        done = self.run_tool("remove", "7")
        self.assertEqual(done.returncode, 0, done.stdout)
        self.assertFalse(self.folder.exists())

    def test_remove_keeps_a_newer_recording_that_was_never_published(self):
        self.recorded()
        self.run_tool("publish", "7")
        self.recorded_again("a newer film ")
        done = self.run_tool("remove", "7")
        self.assertEqual(done.returncode, 0, done.stdout)
        self.assertEqual((self.folder / "phone.mp4").read_text(), "a newer film phone.mp4")
        self.assertIn(f"Kept on this machine: {self.folder}", done.stdout)
        self.assertIn("not the ones that were published", done.stdout)

    def test_a_gh_too_old_for_attach_exits_with_a_failure_and_keeps_the_safe_state(self):
        self.recorded()
        done = self.run_tool("publish", "7", GH_TOO_OLD="1")
        self.assertEqual(done.returncode, 1, done.stdout)
        self.assertIn("2.99", done.stdout)
        self.assertIn("- Phone: https://github.com/someone/repo/releases/download/demos/pr-7-phone.mp4", self.body())
        self.assertTrue((self.folder / "phone.mp4").is_file())

    def test_a_body_edit_made_around_the_page_upload_stays(self):
        self.recorded()
        done = self.run_tool("publish", "7", BODY_MOVES_BEFORE_GH_READS="A line before gh reads.", BODY_MOVES_AFTER_GH_WRITES="A line after gh writes.")
        self.assertEqual(done.returncode, 0, done.stdout)
        self.assertIn("A line before gh reads.", self.body())
        self.assertIn("A line after gh writes.", self.body())
        self.assertEqual(len(set(re.findall(PLAYER, self.body()))), 2)
        for line in self.log().splitlines():
            if "--attach" in line:
                self.assertNotIn("--body-file", line)

    def test_attached_addresses_move_into_the_block_and_leave_the_foot_of_the_body(self):
        self.recorded()
        self.run_tool("publish", "7")
        self.assertTrue(self.body().rstrip().endswith("None."), self.body())

    def test_a_merged_pull_request_with_no_merge_commit_is_a_plain_stop(self):
        self.recorded()
        self.facts({"state": "MERGED", "headRefOid": HEAD, "mergeCommit": None, "files": []})
        done = self.run_tool("publish", "7")
        self.assert_nothing_sent(done, "shows no merge commit")
        self.assertNotIn("Traceback", done.stderr)

    def test_a_retry_prints_every_address_before_it_deletes_the_local_files(self):
        self.recorded()
        first = self.run_tool("publish", "7", ATTACH_FAILS_ON="pr-7-phone")
        arrived = re.findall(PLAYER, first.stdout)
        self.assertEqual(len(arrived), 1)
        done = self.run_tool("publish", "7")
        self.assertEqual(done.returncode, 0, done.stdout)
        shown = re.findall(PLAYER, done.stdout)
        self.assertEqual(len(set(shown)), 2, done.stdout)
        self.assertIn(arrived[0], shown)
        self.assertLess(done.stdout.rindex(shown[-1]), done.stdout.index("Removed from this machine"))

    def test_remove_says_an_upload_stays_also_when_it_knows_no_address(self):
        self.recorded()
        self.run_tool("publish", "7", ATTACH_LOSES="1")
        done = self.run_tool("remove", "7")
        self.assertEqual(done.returncode, 0, done.stdout)
        self.assertNotIn("NOT removed", done.stdout)
        self.assertIn("edit history", done.stdout)
        self.assertIn("GitHub Support", done.stdout)
        self.assertIn("cannot catch an upload whose address gh never returned", done.stdout)

    def ctrl_c_publish(self, **env):
        settings = {**os.environ, "PATH": f"{self.bin}{os.pathsep}{os.environ['PATH']}", "STAND_IN": str(self.tmp), "BROWSER_DEMO_HOME": str(self.home), **env}
        run = subprocess.Popen([sys.executable, str(ROOT / "tools" / "demo.py"), "publish", "7"], stdout=subprocess.PIPE, text=True, env=settings)
        self.addCleanup(run.stdout.close)
        began = time.monotonic()
        while not (self.tmp / "started").exists():
            self.assertLess(time.monotonic() - began, 20, "the upload did not start")
            time.sleep(0.05)
        run.send_signal(signal.SIGINT)
        said, _ = run.communicate(timeout=20)
        self.assertEqual(run.returncode, 1, said)
        self.assertIn("may have uploaded", said)
        return said

    def test_ctrl_c_during_the_page_upload_says_it_may_have_uploaded(self):
        self.recorded()
        self.ctrl_c_publish(ATTACH_HANGS="1")
        self.assertTrue((self.folder / "phone.mp4").is_file())

    def stranded_address(self, **env):
        """A first publish stops with one upload in the body and not in the log."""
        done = self.run_tool("publish", "7", **env)
        self.assertEqual(done.returncode, 1, done.stdout)
        self.assertIn("may have uploaded", done.stdout)
        found = re.findall(PLAYER, self.body())
        self.assertEqual(len(found), 1)
        self.assertNotIn(found[0], done.stdout)
        self.assertNotIn(found[0], (self.home / "demo-uploads.jsonl").read_text())
        return found[0]

    def assert_retry_used(self, stranded):
        done = self.run_tool("publish", "7")
        self.assertEqual(done.returncode, 0, done.stdout)
        self.assertIn(f"Adopted an upload for the page: {stranded}", done.stdout)
        self.assertEqual(sorted(name for name, _ in self.page_uploads()), ["pr-7-desktop.mp4", "pr-7-phone.mp4"])
        block = re.search(r"<!-- demo recordings -->.*<!-- /demo recordings -->", self.body(), re.DOTALL)[0]
        self.assertIn(stranded, block)
        self.assertEqual(len(re.findall(PLAYER, self.body())), 2)

    def test_a_retry_uses_an_upload_whose_body_read_failed(self):
        self.recorded()
        self.assert_retry_used(self.stranded_address(BODY_READ_FAILS_AFTER_ATTACH="1"))

    def test_a_retry_uses_an_upload_when_ctrl_c_lands_after_gh_writes_the_body(self):
        self.recorded()
        self.ctrl_c_publish(ATTACH_HANGS_AFTER_WRITE="1")
        found = re.findall(PLAYER, self.body())
        self.assertEqual(len(found), 1)
        self.assert_retry_used(found[0])

    def test_remove_takes_off_an_upload_that_the_log_missed_and_says_it_stays(self):
        self.recorded()
        stranded = self.stranded_address(BODY_READ_FAILS_AFTER_ATTACH="1")
        done = self.run_tool("remove", "7")
        self.assertEqual(done.returncode, 0, done.stdout)
        self.assertIn(f"Adopted an upload for the page: {stranded}", done.stdout)
        self.assertIn(f"NOT removed: {stranded}", done.stdout)
        self.assertNotIn(stranded, self.body())

    def test_an_address_in_the_body_before_the_attach_is_not_adopted(self):
        pasted = "https://github.com/user-attachments/assets/ffffffff-0000-4000-8000-000000000000"
        self.say("body", BODY + f"\nAnother video: {pasted}\n")
        self.recorded()
        self.run_tool("publish", "7", BODY_READ_FAILS_AFTER_ATTACH="1")
        done = self.run_tool("remove", "7")
        self.assertEqual(done.returncode, 0, done.stdout)
        self.assertNotIn(f"Adopted an upload for the page: {pasted}", done.stdout)
        self.assertIn(pasted, self.body())

    def test_an_address_pasted_after_the_adoption_is_not_adopted(self):
        pasted = "https://github.com/user-attachments/assets/ffffffff-0000-4000-8000-000000000000"
        self.recorded()
        self.assert_retry_used(self.stranded_address(BODY_READ_FAILS_AFTER_ATTACH="1"))
        self.say("body", self.body() + f"\nAnother video: {pasted}\n")
        done = self.run_tool("remove", "7")
        self.assertNotIn(f"Adopted an upload for the page: {pasted}", done.stdout)
        self.assertIn(pasted, self.body())

    def test_a_retry_does_not_adopt_the_players_of_another_story(self):
        self.facts({"state": "OPEN", "headRefOid": HEAD, "mergeCommit": None, "files": [{"path": "frontend/e2e/feedback.demo.ts"}, {"path": "frontend/e2e/menu.demo.ts"}]})
        self.recorded("feedback")
        self.recorded("menu")
        self.assertEqual(self.run_tool("publish", "7", "feedback", BODY_READ_FAILS_AFTER_ATTACH="1").returncode, 1)
        self.assertEqual(self.run_tool("publish", "7", "menu").returncode, 0)
        menu = re.search(r"<!-- demo recordings menu -->.*<!-- /demo recordings menu -->", self.body(), re.DOTALL)[0]
        done = self.run_tool("publish", "7", "feedback")
        self.assertEqual(done.returncode, 0, done.stdout)
        self.assertEqual(len(re.findall(r"Adopted an upload", done.stdout)), 1, done.stdout)
        self.assertIn(menu, self.body())
        self.assertEqual(len(self.page_uploads()), 4)

    def test_an_address_that_someone_pasted_during_the_upload_stays_in_the_body(self):
        pasted = "https://github.com/user-attachments/assets/ffffffff-0000-4000-8000-000000000000"
        self.recorded()
        done = self.run_tool("publish", "7", BODY_MOVES_BEFORE_GH_READS=f"Another video: {pasted}")
        self.assertEqual(done.returncode, 1, done.stdout)
        self.assertIn("may have uploaded", done.stdout)
        self.assertIn(pasted, self.body())
        self.assertIn(pasted, done.stdout)

    def test_publish_removes_the_waiting_line_and_the_demo_check_still_passes(self):
        for line in ("Recorded; waits on the developer's yes.", "Demo recorded; waits on the developer's yes.", "recorded; waits on the developer's yes"):
            self.say("body", f"### End to end\n{line}\nThe run.\n")
            self.recorded()
            self.assertEqual(self.run_tool("publish", "7").returncode, 0)
            self.assertNotIn("waits on", self.body(), line)
            self.assertIn("The run.", self.body())
            self.assertTrue(tool_check_on(self.body()))

    def test_publish_keeps_every_other_mention_of_the_wait(self):
        waiting = "Recorded; waits on the developer's yes."
        kept = (
            f"Before the section. {waiting}",
            "A person's note: it waits for the developer's watch, and more words.",
            "The recording waits for the developer's watch.",
            f"Recorded at b415ab1. {waiting}",
            "| 7 | the sentence \"It waits for the developer's watch\" goes | Fixed. |",
        )
        fence = f"```\n{waiting}\n```"
        tilde = f"~~~~\n```\n{waiting}\n~~~~"
        body = f"## TL;DR\n{waiting}\n{kept[0]}\n\n### End to end\n{waiting}\n{kept[1]}\n{kept[2]}\n{kept[3]}\n{fence}\n{tilde}\n\n## Review\n{kept[4]}\n{waiting}\n"
        self.say("body", body)
        self.recorded()
        self.assertEqual(self.run_tool("publish", "7").returncode, 0)
        for line in kept:
            self.assertIn(line, self.body())
        self.assertIn(fence, self.body())
        self.assertIn(tilde, self.body())
        self.assertEqual(self.body().count(f"\n{waiting}\n"), 4, "one each in the first section, the two fences, and the review")

    def test_publish_removes_the_waiting_line_under_a_smaller_heading_and_with_windows_line_ends(self):
        self.say("body", "### End to end\r\n#### Phone\r\nRecorded; waits on the developer's yes.\r\nThe run.\r\n")
        self.recorded()
        self.assertEqual(self.run_tool("publish", "7").returncode, 0)
        self.assertNotIn("waits on", self.body())
        self.assertIn("The run.", self.body())

    def test_a_story_name_that_records_also_publishes(self):
        self.folder = self.home / "recordings" / "pr-7-Menu_Two"
        self.recorded_again("a film ")
        done = self.run_tool("publish", "7", "Menu_Two")
        self.assertEqual(done.returncode, 0, done.stdout)
        self.assertIn("pr-7-Menu_Two-phone.mp4", self.body())

    def test_a_story_name_outside_the_rule_does_not_record(self):
        done = self.run_tool("7", "../e2e/feedback")
        self.assertEqual(done.returncode, 1, done.stdout)
        self.assertIn("Name the story", done.stdout)
        self.assertNotIn("bunx", self.log())


def tool_check_on(body: str) -> bool:
    """What the demo check says of this body: the two tools must agree on what a demo is."""
    code = "import sys; from tools import check_demo; print(check_demo.has_demo(sys.stdin.read()))"
    done = subprocess.run([sys.executable, "-c", code], cwd=ROOT, input=body, capture_output=True, text=True, check=True)
    return done.stdout.strip() == "True"


if __name__ == "__main__":
    unittest.main()
