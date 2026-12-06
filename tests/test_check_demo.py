"""The demo check: a warning on a pull request, a stop at a release."""

from __future__ import annotations

import contextlib
import io
import json
import os
import re
import shutil
import stat
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from tools import check_demo as tool

ROOT = Path(__file__).resolve().parent.parent
VIDEO = "https://github.com/owner/repo/releases/download/demos/pr-106-phone.mp4"
THEME = "frontend/src/themes/halloween/theme.ts"
ID = "0f1e2d3c-4b5a-6978-8a9b-0c1d2e3f4a5b"
ATTACHMENT = f"https://github.com/user-attachments/assets/{ID}"
OLDER_ATTACHMENT = f"https://github.com/owner/repo/assets/1234567/{ID}"
RULE = {"tools/check_demo.py": "x\n"}
# What a pull request's body holds is untrusted, so the stand-in answers only the call that the real tool makes.
STAND_IN_GH = f"""#!{sys.executable}
import json, pathlib, sys
here = pathlib.Path(__file__).parent
args = sys.argv[1:]
with (here / "asked.log").open("a") as log:
    log.write(" ".join(args) + "\\n")
known = json.loads((here / "pull_requests.json").read_text())
if len(args) != 5 or args[:2] != ["pr", "view"] or args[3] != "--json" or args[2] not in known:
    sys.exit("no such pull request")
print(json.dumps({{field: known[args[2]][field] for field in args[4].split(",")}}))
"""


class Repo:
    def __init__(self, folder: str):
        self.root = Path(folder)
        self.git("init", "-q", "-b", "main")
        self.commit("base", {"README.md": "one\n"})

    def git(self, *args: str) -> str:
        env = {**os.environ, "GIT_AUTHOR_NAME": "A", "GIT_AUTHOR_EMAIL": "a@example.com", "GIT_COMMITTER_NAME": "A", "GIT_COMMITTER_EMAIL": "a@example.com"}
        return subprocess.run(["git", "-C", str(self.root), *args], capture_output=True, text=True, check=True, env=env).stdout.strip()

    def commit(self, subject: str, files: dict[str, str]) -> None:
        for name, text in files.items():
            path = self.root / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(text, encoding="utf-8")
        self.git("add", "-A")
        self.git("commit", "-q", "-m", subject)


def commit_a_path_that_is_not_utf8(repo: Repo, subject: str = "Odd (#7)") -> None:
    # Through the index, because some file systems refuse such a name.
    blob = repo.git("rev-parse", "HEAD:README.md")
    repo.git("update-index", "--add", "--cacheinfo", f"100644,{blob},{os.fsdecode(b'backend/odd-\xff.py')}")
    repo.git("commit", "-q", "-m", subject)


class Case(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.repo = Repo(folder.name)
        self.scratch = tempfile.TemporaryDirectory()
        self.addCleanup(self.scratch.cleanup)
        self.repo.git("branch", "before")
        # The checks job runs these tests with a real summary file, which they must not write to.
        environment = mock.patch.dict(os.environ)
        environment.start()
        self.addCleanup(environment.stop)
        os.environ.pop("GITHUB_STEP_SUMMARY", None)
        # Never the real recordings of this machine.
        os.environ["BROWSER_DEMO_HOME"] = self.scratch.name


class PullRequestTest(Case):
    def check(self, body: str, *files: str) -> tuple[int, str]:
        if files:
            self.repo.commit("work", dict.fromkeys(files, "x\n"))
        said = io.StringIO()
        body_file = Path(self.scratch.name) / "body.md"
        body_file.write_bytes(body.encode("utf-8"))
        with contextlib.redirect_stdout(said):
            code = tool.main(["--root", str(self.repo.root), "--base", "before", "--pr-body-file", str(body_file)])
        return code, said.getvalue()

    def assert_warns(self, body: str, *files: str) -> None:
        code, said = self.check(body, *files)
        self.assertEqual(code, 0, "A warning does not fail the job")
        self.assertIn("::warning", said)

    def assert_quiet(self, body: str, *files: str) -> None:
        code, said = self.check(body, *files)
        self.assertEqual(code, 0)
        self.assertNotIn("::warning", said)

    def test_the_warning_says_that_it_does_not_stop_the_merge_and_what_a_release_does(self):
        code, said = self.check("Some words.\n", "backend/events/api.py")
        self.assertEqual(code, 0)
        self.assertIn("does not stop the merge", said)
        self.assertIn("A release stops on it", said)

    def recording(self, name: str, commit: str = "a" * 40) -> None:
        folder = Path(self.scratch.name) / "recordings" / name
        folder.mkdir(parents=True)
        files = {"phone.mp4": "1" * 64, "desktop.mp4": "2" * 64}
        (folder / "recording.json").write_text(json.dumps({"commit": commit, "files": files}), encoding="utf-8")

    def test_a_recording_that_was_never_attached_is_listed_and_stops_nothing(self):
        self.recording("pr-7-menu")
        self.recording("pr-8")
        self.recording("pr-9", "b" * 40)
        self.recording("pr-10")
        self.recording("pr-12")
        (Path(self.scratch.name) / "recordings" / "pr-11").mkdir()  # a failed recording leaves an empty folder

        def answers(args):
            if args[0] == "api" and "releases/tags/demos" in args[1]:
                assets = {"pr-8-phone.mp4": "1" * 64, "pr-8-desktop.mp4": "2" * 64, "pr-9-phone.mp4": "1" * 64, "pr-12-phone.mp4": "9" * 64, "pr-12-desktop.mp4": "2" * 64}
                return 0, json.dumps([{"name": name, "state": "uploaded", "digest": f"sha256:{value}"} for name, value in assets.items()])
            if args[0] == "api":
                return 0, "e" * 40 + "\n"
            facts = {
                "7": {"state": "OPEN", "headRefOid": "a" * 40, "mergeCommit": None},
                "9": {"state": "MERGED", "headRefOid": "c" * 40, "mergeCommit": {"oid": "d" * 40}},
                "10": {"state": "CLOSED", "headRefOid": "a" * 40, "mergeCommit": None},
                "8": {"state": "OPEN", "headRefOid": "a" * 40, "mergeCommit": None},
                "12": {"state": "OPEN", "headRefOid": "a" * 40, "mergeCommit": None},
            }
            return 0, json.dumps(facts[args[2]])

        with mock.patch.object(tool, "gh", answers):
            said = io.StringIO()
            with contextlib.redirect_stdout(said):
                self.assertEqual(tool.main(["--never-attached"]), 0)
        lines = said.getvalue()
        self.assertIn("#7 (menu): open, recorded at its own commit. Attach it: uv run tools/demo.py publish 7 menu", lines)
        self.assertIn("#8: the release holds these files, and publish did not finish", lines, "a failed attach leaves local files")
        self.assertRegex(lines, r"#12: open, recorded at its own commit", "the names match and one digest does not: a newer recording")
        self.assertNotIn("#12: the release holds", lines)
        self.assertIn("Record it again: uv run tools/demo.py 9", lines, "one size is not enough, and its commit is not the pull request's")
        self.assertIn("#10: closed", lines)
        self.assertNotIn("#11", lines)
        self.assertIn("stops no merge", lines)

    def test_the_list_and_publish_agree_on_which_commit_a_merged_pull_request_takes(self):
        merged = {"state": "MERGED", "headRefOid": "h" * 40, "mergeCommit": {"oid": "m" * 40}}

        def answers(args):
            return (0, "d" * 40 + "\n") if args[0] == "api" else (0, json.dumps(merged))

        for commit in ("h" * 40, "m" * 40, "d" * 40):
            self.assertIn("Attach it", tool.what_to_do("9", None, commit, answers), commit)
        self.assertIn("Record it again", tool.what_to_do("9", None, "e" * 40, answers))
        merged["mergeCommit"] = None
        said = tool.what_to_do("9", None, "h" * 40, answers)
        self.assertIn("shows no merge commit", said)
        self.assertNotIn("Record it again", said, "a recording that may be fine waits for GitHub, and is not made again")

    def test_a_reminder_that_cannot_ask_github_does_not_fail_the_check(self):
        self.recording("pr-7")
        said = io.StringIO()
        with contextlib.redirect_stdout(said):
            tool.report_never_attached(lambda _args: (1, "no network"))
        self.assertIn("could not be made", said.getvalue())

    def test_a_site_change_with_no_link_warns(self):
        self.assert_warns("Some words.\n", "backend/events/api.py")

    def test_a_site_change_with_the_video_link_passes(self):
        self.assert_quiet(f"### End to end\n- Phone: {VIDEO}\n", "backend/events/api.py")

    def test_a_site_change_with_a_reason_passes(self):
        self.assert_quiet("Words.\nDemo: none, because it only renames a setting.\nMore.\n", "backend/events/api.py")

    def test_an_empty_reason_warns(self):
        self.repo.commit("work", {"backend/events/api.py": "x\n"})
        for line in ("Demo: none, because", "Demo: none, because\r\n", "Demo: none, because ...", "Demo: none, because <reason>", "Demo: none"):
            with self.subTest(line):
                self.assert_warns(f"Words.\n{line}\n")

    def test_a_reason_from_a_body_with_windows_line_ends_passes(self):
        self.assert_quiet("Words.\r\nDemo: none, because it only renames a setting.\r\nMore.\r\n", "backend/events/api.py")

    def test_a_link_that_is_not_a_published_video_warns(self):
        self.repo.commit("work", {"backend/events/api.py": "x\n"})
        for link in ("https://github.com/owner/repo/pull/106", "https://example.com/demo.mp4", "https://github.com/owner/repo/releases/download/demos/notes.txt"):
            with self.subTest(link):
                self.assert_warns(f"See {link}\n")

    def test_a_video_uploaded_on_the_pull_request_page_passes(self):
        self.repo.commit("work", {"backend/events/api.py": "x\n"})
        for link in (ATTACHMENT, OLDER_ATTACHMENT):
            for body in (f"{link}\n", f"- Phone: {link}\n", f"[Phone]({link})\n", f"<{link}>\n", f'<video src="{link}"></video>\n', f"See {link}.\n", f"Phone: {link}"):
                with self.subTest(body):
                    self.assert_quiet(body)

    def test_a_release_video_passes_in_each_way_of_writing_it(self):
        self.repo.commit("work", {"backend/events/api.py": "x\n"})
        for body in (f"{VIDEO}\n", f"[Phone]({VIDEO})\n", f"See {VIDEO}.\n"):
            with self.subTest(body):
                self.assert_quiet(body)

    def test_an_address_on_another_host_or_a_lookalike_host_warns(self):
        self.repo.commit("work", {"backend/events/api.py": "x\n"})
        for link in (
            f"https://github.com.example.com/user-attachments/assets/{ID}",
            f"https://notgithub.com/user-attachments/assets/{ID}",
            f"https://example.com/github.com/user-attachments/assets/{ID}",
            f"https://github.com@example.com/user-attachments/assets/{ID}",
            f"https://github.example.com/owner/repo/assets/1234567/{ID}",
            f"https://example.com/{ATTACHMENT}",
            f"https://example.com/?video={ATTACHMENT}",
            f"https://example.com/?video={OLDER_ATTACHMENT}",
            f"https://example.com/?video={VIDEO}",
            f"http://github.com/user-attachments/assets/{ID}",
        ):
            with self.subTest(link):
                self.assert_warns(f"See {link}\n")

    def test_a_github_address_that_is_not_an_attachment_warns(self):
        self.repo.commit("work", {"backend/events/api.py": "x\n"})
        for link in (
            "https://github.com/user-attachments/assets/not-an-id",
            f"https://github.com/user-attachments/files/{ID}",
            f"https://github.com/owner/repo/assets/{ID}",
            f"https://github.com/owner/repo/assets/abc/{ID}",
            f"https://github.com/owner/repo/blob/main/assets/1234567/{ID}",
            f"{ATTACHMENT}-more",
            f"{ATTACHMENT}/more",
            f"{ATTACHMENT}.example.com",
            f"{OLDER_ATTACHMENT}/more",
            f"{VIDEO}.txt",
        ):
            with self.subTest(link):
                self.assert_warns(f"See {link}\n")

    def test_what_a_comment_holds_does_not_count(self):
        self.repo.commit("work", {"backend/events/api.py": "x\n"})
        self.assert_warns(f"<!-- {VIDEO} -->\n")
        self.assert_warns("<!--\nDemo: none, because it only renames a setting.\n-->\n")
        self.assert_warns("<!--\nDemo: none, because the comment never closes.\n")
        self.assert_warns(f"<!-- {ATTACHMENT} -->\n")

    def test_the_link_between_the_markers_that_publish_writes_counts(self):
        self.assert_quiet(f"<!-- demo recordings -->\n- Phone: {VIDEO}\n<!-- /demo recordings -->\n", "backend/events/api.py")

    def test_a_change_of_only_tests_docs_or_tools_needs_nothing(self):
        files = ("tests/test_x.py", "docs/x.md", "tools/x.py", ".github/workflows/x.yml", "backend/tests/test_x.py", "frontend/e2e/x.spec.ts", "frontend/e2e/x.demo.ts", "frontend/src/components/X.test.tsx", "frontend/src/when.test.ts", "frontend/src/components/X.stories.tsx", "frontend/.storybook/main.ts", "frontend/simulator/x.swift", "frontend/biome.json", "frontend/playwright.config.ts", "backend/.gitignore", "frontend/.gitignore")
        self.assert_quiet("", *files)

    def test_each_part_of_the_site_counts(self):
        for path in (THEME, "frontend/src/styles.css", "frontend/package.json", "frontend/vite.config.ts", "backend/events/private/map/x.png", "backend/pyproject.toml", "backend/vercel.json", "backend/somewhere-new/x.py", "frontend/src/testing.ts", "frontend/src/café.ts"):
            with self.subTest(path):
                self.assert_warns("", path)
                self.repo.git("reset", "-q", "--hard", "before")

    def test_a_file_moved_out_of_the_site_counts(self):
        self.repo.commit("work", {"backend/events/x.py": "several lines\nof the same\ntext\n", "tests/keep.py": "x\n"})
        self.repo.git("branch", "-f", "before")
        self.repo.git("mv", "backend/events/x.py", "tests/x.py")
        self.repo.git("commit", "-q", "-m", "move")
        self.assert_warns("")

    def test_only_this_pull_requests_changes_count_when_the_base_moved_on(self):
        self.repo.git("checkout", "-q", "-b", "work")
        self.repo.commit("docs", {"docs/x.md": "x\n"})
        self.repo.git("checkout", "-q", "before")
        self.repo.commit("site, on the base", {"backend/events/x.py": "x\n"})
        self.repo.git("checkout", "-q", "work")
        self.assert_quiet("")

    def test_what_a_code_fence_holds_does_not_count(self):
        self.repo.commit("work", {"backend/events/api.py": "x\n"})
        reason = "Demo: none, because it only renames a setting."
        for body in (
            f"```\n{VIDEO}\n```\n",
            f"```text\n{reason}\n```\n",
            f"~~~\n{reason}\n~~~\n",
            f"```\n{VIDEO}\n",
            f"````\n```\n{VIDEO}\n```\n````\n",
        ):
            with self.subTest(body):
                self.assert_warns(body)

    def test_what_comes_after_a_code_fence_counts(self):
        self.repo.commit("work", {"backend/events/api.py": "x\n"})
        reason = "Demo: none, because it only renames a setting."
        for body in (
            f"```mermaid\nflowchart LR\n```\n{VIDEO}\n",
            f"```\n<!--\n```\n{reason}\n",
            f"```inline``` and {VIDEO}\n",
        ):
            with self.subTest(body):
                self.assert_quiet(body)

    def test_the_warning_reaches_the_summary_of_the_run_and_the_body_does_not(self):
        summary = Path(self.scratch.name) / "summary.md"
        summary.write_text("earlier step\n", encoding="utf-8")
        os.environ["GITHUB_STEP_SUMMARY"] = str(summary)
        self.assert_warns("SOMETHING\n", "backend/events/api.py")
        written = summary.read_text(encoding="utf-8")
        self.assertIn("earlier step", written)
        self.assertIn("names no demo", written)
        self.assertNotIn("SOMETHING", written)

    def test_a_named_demo_writes_nothing_to_the_summary(self):
        summary = Path(self.scratch.name) / "summary.md"
        os.environ["GITHUB_STEP_SUMMARY"] = str(summary)
        self.assert_quiet(f"{VIDEO}\n", "backend/events/api.py")
        self.assertFalse(summary.exists())

    def test_a_pull_request_compares_with_dev_when_it_names_no_base(self):
        self.repo.git("update-ref", "refs/remotes/origin/dev", "before")
        self.repo.commit("work", {"backend/events/api.py": "x\n"})
        body = Path(self.scratch.name) / "body.md"
        body.write_text("", encoding="utf-8")
        said = io.StringIO()
        with contextlib.redirect_stdout(said):
            code = tool.main(["--root", str(self.repo.root), "--pr-body-file", str(body)])
        self.assertEqual(code, 0)
        self.assertIn("::warning", said.getvalue())

    def test_a_path_that_is_not_utf8_warns_and_does_not_fail_the_job(self):
        commit_a_path_that_is_not_utf8(self.repo)
        self.assert_warns("")
        self.assert_quiet(f"{VIDEO}\n")

    def test_a_body_that_is_not_utf8_warns_and_does_not_fail_the_job(self):
        self.repo.commit("work", {"backend/events/api.py": "x\n"})
        body = Path(self.scratch.name) / "body.md"
        body.write_bytes(b"\xff\n")
        said = io.StringIO()
        with contextlib.redirect_stdout(said):
            code = tool.main(["--root", str(self.repo.root), "--base", "before", "--pr-body-file", str(body)])
        self.assertEqual(code, 0)
        self.assertIn("::warning", said.getvalue())

    def test_a_path_is_not_read_as_a_command_of_the_runner(self):
        _, said = self.check("", "backend/x\n::error::y.py")
        self.assertNotIn("\n::error", said)

    def test_the_body_is_never_printed(self):
        _, said = self.check("::error::SOMETHING\n", "backend/events/api.py")
        self.assertNotIn("SOMETHING", said)


class ReleaseCase(Case):
    def check(self, bodies: dict[str, str | None] | None = None, base: str = "before", merged_as: dict[str, str | None] | None = None) -> tuple[int, str, list[str]]:
        asked: list[str] = []

        def run(args: list[str]) -> tuple[int, str]:
            number = args[2]
            asked.append(number)
            body = (bodies or {}).get(number)
            if body is None:
                return 1, "not found"
            squash = self.repo.git("log", "--first-parent", "-1", "--format=%H", "--fixed-strings", "--grep", f"(#{number})")
            oid = (merged_as or {}).get(number, squash)
            return 0, json.dumps({"body": body, "mergeCommit": {"oid": oid} if oid else None})

        said = io.StringIO()
        with contextlib.redirect_stdout(said):
            code = tool.check_release(self.repo.root, base, "HEAD", run=run)
        return code, said.getvalue(), asked


class ReleaseTest(ReleaseCase):
    def setUp(self):
        super().setUp()
        self.repo.commit("The rule", RULE)
        self.repo.git("branch", "-f", "before")

    def test_a_site_change_with_no_demo_stops_and_names_the_pull_request(self):
        self.repo.commit("A theme (#7)", {THEME: "x\n"})
        code, said, _ = self.check({"7": "Some words.\n"})
        self.assertEqual(code, 1)
        self.assertIn("#7 A theme", said)

    def test_it_passes_when_each_one_names_its_demo(self):
        self.repo.commit("One (#7)", {THEME: "x\n"})
        self.repo.commit("Two (#8)", {"backend/events/x.py": "x\n"})
        code, _, asked = self.check({"7": f"- Phone: {VIDEO}\n", "8": "Demo: none, because it only renames a setting.\n"})
        self.assertEqual(code, 0)
        self.assertEqual(asked, ["7", "8"])

    def test_one_missing_among_many_stops(self):
        self.repo.commit("One (#7)", {THEME: "x\n"})
        self.repo.commit("Two (#8)", {"backend/events/x.py": "x\n"})
        code, said, _ = self.check({"7": VIDEO, "8": "Demo: none, because\n"})
        self.assertEqual(code, 1)
        self.assertIn("#8", said)
        self.assertNotIn("#7", said)

    def test_a_pull_request_of_only_tests_is_not_asked_about(self):
        self.repo.commit("Tests (#9)", {"backend/tests/test_x.py": "x\n", "docs/x.md": "x\n"})
        code, _, asked = self.check()
        self.assertEqual(code, 0)
        self.assertEqual(asked, [])

    def test_a_site_commit_with_no_pull_request_stops(self):
        self.repo.commit("A commit straight on the branch", {"backend/events/x.py": "x\n"})
        code, said, _ = self.check()
        self.assertEqual(code, 1)
        self.assertIn("no pull request", said)

    def test_the_version_commit_of_a_release_passes(self):
        self.repo.commit("Release v0.5.0", {"pyproject.toml": "x\n", "uv.lock": "x\n", "backend/pyproject.toml": "x\n", "backend/uv.lock": "x\n"})
        self.assertEqual(self.check()[0], 0)

    def test_a_version_commit_that_changes_anything_else_stops(self):
        for other in ("backend/events/x.py", "frontend/src/App.tsx", "tools/x.py"):
            with self.subTest(other):
                self.repo.commit("Release v0.5.0", {"backend/pyproject.toml": other, other: "x\n"})
                self.assertEqual(self.check()[0], 1)
                self.repo.git("reset", "-q", "--hard", "before")

    def test_a_code_fence_in_a_body_with_windows_line_ends(self):
        # Only a body from GitHub keeps these line ends: reading a body file turns them into plain ones.
        self.repo.commit("One (#7)", {THEME: "x\n"})
        reason = "Demo: none, because it only renames a setting."
        self.assertEqual(self.check({"7": f"```\r\ncode\r\n```\r\n{reason}\r\n"})[0], 0)
        self.assertEqual(self.check({"7": f"```\r\n{reason}\r\n```\r\n"})[0], 1)

    def test_a_straight_commit_cannot_borrow_another_pull_requests_demo(self):
        self.repo.commit("Pushed straight (#7)", {"backend/events/x.py": "x\n"})
        for merged_as in ("0" * 40, None):
            with self.subTest(merged_as):
                code, said, _ = self.check({"7": f"- Phone: {VIDEO}\n"}, merged_as={"7": merged_as})
                self.assertEqual(code, 1)
                self.assertIn("did not merge as this commit", said)

    def test_a_number_that_is_not_at_the_end_of_the_subject_is_not_a_pull_request(self):
        self.repo.commit("Follows up (#7) by hand", {"backend/events/x.py": "x\n"})
        code, said, asked = self.check({"7": VIDEO})
        self.assertEqual(code, 1)
        self.assertEqual(asked, [])
        self.assertIn("no pull request", said)

    def test_an_answer_of_gh_that_cannot_be_read_is_a_failure_and_not_a_pass(self):
        self.repo.commit("One (#7)", {THEME: "x\n"})
        for answer in ("not json", "[]", "{}", '{"body": "", "mergeCommit": "x"}'):
            with self.subTest(answer), contextlib.redirect_stdout(io.StringIO()), self.assertRaises(RuntimeError):
                tool.check_release(self.repo.root, "before", "HEAD", run=lambda _, said=answer: (0, said))

    def test_a_subject_that_only_starts_like_a_version_commit_stops(self):
        self.repo.commit("Release v0.5.0 and a change", {"backend/events/x.py": "x\n"})
        self.assertEqual(self.check()[0], 1)

    def test_a_video_uploaded_on_the_pull_request_page_passes(self):
        self.repo.commit("One (#7)", {THEME: "x\n"})
        self.repo.commit("Two (#8)", {"backend/events/x.py": "x\n"})
        self.assertEqual(self.check({"7": f"- Phone: {ATTACHMENT}\n", "8": f"- Phone: {OLDER_ATTACHMENT}\n"})[0], 0)

    def test_it_cannot_pass_when_github_cannot_answer(self):
        self.repo.commit("One (#7)", {THEME: "x\n"})
        with self.assertRaises(RuntimeError):
            self.check({})


class ReleaseCommandTest(Case):
    """The whole command: main(), the real gh() wrapper, and a stand-in `gh` on PATH."""

    def setUp(self):
        super().setUp()
        self.repo.commit("The rule", RULE)
        self.repo.git("branch", "-f", "before")
        self.tools = Path(self.scratch.name) / "tools"
        self.tools.mkdir()
        self.pull_requests: dict[str, dict] = {}
        stand_in = self.tools / "gh"
        stand_in.write_text(STAND_IN_GH, encoding="utf-8")
        stand_in.chmod(stand_in.stat().st_mode | stat.S_IEXEC)
        os.environ["PATH"] = f"{self.tools}{os.pathsep}{os.environ['PATH']}"

    def merge(self, number: str, subject: str, files: dict[str, str], body: str) -> None:
        self.repo.commit(subject, files)
        self.pull_requests[number] = {"title": subject, "body": body, "mergeCommit": {"oid": self.repo.git("rev-parse", "HEAD")}}

    def release(self) -> tuple[int, str, str]:
        (self.tools / "pull_requests.json").write_text(json.dumps(self.pull_requests), encoding="utf-8")
        said, errors = io.StringIO(), io.StringIO()
        with contextlib.redirect_stdout(said), contextlib.redirect_stderr(errors):
            code = tool.main(["--root", str(self.repo.root), "--release", "--base", "before", "--head", "HEAD"])
        return code, said.getvalue(), errors.getvalue()

    def asked(self) -> list[str]:
        return [line.split()[2] for line in (self.tools / "asked.log").read_text(encoding="utf-8").splitlines()]

    def test_a_missing_demo_stops_with_exit_1(self):
        self.merge("7", "A theme (#7)", {THEME: "x\n"}, "Some words.\n")
        code, said, _ = self.release()
        self.assertEqual(code, 1)
        self.assertIn("STOP", said)
        self.assertIn("#7 A theme", said)

    def test_a_named_demo_in_the_body_that_gh_returns_passes(self):
        self.merge("7", "A theme (#7)", {THEME: "x\n"}, f"- Phone: {VIDEO}\n")
        code, said, _ = self.release()
        self.assertEqual(code, 0)
        self.assertIn("ok", said)
        self.assertEqual(self.asked(), ["7"])

    def test_a_failure_of_gh_is_exit_2_and_names_what_gh_said(self):
        self.repo.commit("A theme (#7)", {THEME: "x\n"})
        code, said, errors = self.release()
        self.assertEqual(code, 2)
        self.assertIn("no such pull request", errors)
        self.assertNotIn("each change to the site", said)

    def test_a_missing_gh_is_exit_2_and_not_a_traceback(self):
        self.repo.commit("A theme (#7)", {THEME: "x\n"})
        (self.tools / "gh").unlink()
        only_git = Path(self.scratch.name) / "only-git"
        only_git.mkdir()
        (only_git / "git").symlink_to(shutil.which("git"))
        os.environ["PATH"] = str(only_git)
        code, _, errors = self.release()
        self.assertEqual(code, 2)
        self.assertIn("FAIL", errors)

    def test_it_checks_the_commits_of_the_branch_and_not_those_a_merge_brought_in(self):
        self.repo.git("checkout", "-q", "-b", "side")
        self.repo.commit("Side work (#9)", {"backend/events/side.py": "x\n"})
        self.repo.git("checkout", "-q", "main")
        self.repo.git("merge", "-q", "--no-ff", "-m", "Merge side (#10)", "side")
        self.pull_requests["10"] = {"title": "Merge side", "body": VIDEO, "mergeCommit": {"oid": self.repo.git("rev-parse", "HEAD")}}
        code, _, _ = self.release()
        self.assertEqual(code, 0)
        self.assertEqual(self.asked(), ["10"])

    def test_a_path_that_is_not_utf8_is_exit_2(self):
        commit_a_path_that_is_not_utf8(self.repo)
        code, _, errors = self.release()
        self.assertEqual(code, 2)
        self.assertIn("not UTF-8", errors)


class StartLineTest(ReleaseCase):
    def old_work(self) -> None:
        self.repo.commit("Old (#1)", {"backend/events/old.py": "x\n"})
        self.repo.commit("Old, straight on the branch", {"frontend/src/old.ts": "x\n"})

    def test_a_range_that_starts_before_the_rule_skips_what_came_before_it(self):
        self.old_work()
        self.repo.commit("The rule (#5)", RULE)
        code, said, asked = self.check()
        self.assertEqual(code, 0)
        self.assertEqual(asked, [])
        self.assertIn(self.repo.git("rev-parse", "--short=12", "HEAD"), said, "The output names the start line")

    def test_a_site_change_after_the_rule_stops_and_old_work_is_not_named(self):
        self.old_work()
        self.repo.commit("The rule (#5)", RULE)
        self.repo.commit("New (#7)", {THEME: "x\n"})
        code, said, asked = self.check({"7": "Some words.\n"})
        self.assertEqual(code, 1)
        self.assertEqual(asked, ["7"])
        self.assertIn("#7 New", said)
        self.assertNotIn("Old", said)

    def test_a_site_commit_with_no_pull_request_after_the_rule_stops(self):
        self.repo.commit("The rule (#5)", RULE)
        self.repo.commit("New, straight on the branch", {THEME: "x\n"})
        self.assertEqual(self.check()[0], 1)

    def test_the_commit_of_the_rule_is_not_checked(self):
        self.repo.commit("The rule (#5)", {**RULE, THEME: "x\n"})
        code, _, asked = self.check()
        self.assertEqual(code, 0)
        self.assertEqual(asked, [])

    def test_a_range_that_starts_after_the_rule_keeps_its_own_start(self):
        self.repo.commit("The rule (#5)", RULE)
        self.repo.commit("Released (#7)", {THEME: "x\n"})
        self.repo.git("branch", "released")
        self.repo.commit("New (#8)", {"backend/events/x.py": "x\n"})
        code, _, asked = self.check({"8": VIDEO}, base="released")
        self.assertEqual(code, 0)
        self.assertEqual(asked, ["8"])

    def test_moving_the_file_or_adding_it_again_does_not_move_the_start(self):
        self.repo.commit("The rule (#5)", RULE)
        self.repo.commit("New (#7)", {THEME: "x\n"})
        self.repo.git("mv", "tools/check_demo.py", "tools/demo_rule.py")
        self.repo.git("commit", "-q", "-m", "Move the rule")
        self.repo.commit("Add it again", RULE)
        code, _, asked = self.check({"7": "Some words.\n"})
        self.assertEqual(code, 1)
        self.assertEqual(asked, ["7"])

    def test_a_merge_that_brings_the_rule_in_is_the_start(self):
        self.repo.git("checkout", "-q", "-b", "side")
        self.repo.commit("The rule on a side branch", RULE)
        self.repo.git("checkout", "-q", "main")
        self.repo.commit("Old (#1)", {"backend/events/old.py": "x\n"})
        self.repo.git("merge", "-q", "--no-ff", "-m", "Merge the rule", "side")
        code, _, asked = self.check()
        self.assertEqual(code, 0)
        self.assertEqual(asked, [])

    def test_a_history_with_no_start_line_is_a_failure_and_not_a_pass(self):
        self.repo.commit("Old (#1)", {"backend/events/old.py": "x\n"})
        with self.assertRaises(RuntimeError):
            self.check({"1": VIDEO})

    def test_a_shallow_clone_is_a_failure_and_not_a_pass(self):
        self.repo.commit("The rule (#5)", RULE)
        self.repo.commit("New (#7)", {THEME: "x\n"})
        shallow = Path(self.scratch.name) / "shallow"
        self.repo.git("clone", "-q", "--depth", "1", self.repo.root.as_uri(), str(shallow))
        with contextlib.redirect_stdout(io.StringIO()), self.assertRaises(RuntimeError):
            tool.check_release(shallow, "HEAD", "HEAD", run=lambda _: (0, ""))


class CommandTest(Case):
    def test_it_needs_one_mode(self):
        with contextlib.redirect_stderr(io.StringIO()), self.assertRaises(SystemExit):
            tool.main(["--root", str(self.repo.root)])

    def test_a_ref_that_does_not_exist_is_a_failure_and_not_a_pass(self):
        body = Path(self.scratch.name) / "body.md"
        body.write_text("", encoding="utf-8")
        with contextlib.redirect_stderr(io.StringIO()):
            self.assertEqual(tool.main(["--root", str(self.repo.root), "--base", "nothing", "--pr-body-file", str(body)]), 2)

    def test_a_release_needs_a_base_and_cannot_also_read_one_body(self):
        body = Path(self.scratch.name) / "body.md"
        body.write_text("", encoding="utf-8")
        for args in (["--release"], ["--release", "--head", "HEAD"], ["--release", "--base", "before", "--pr-body-file", str(body)]):
            with self.subTest(args), contextlib.redirect_stderr(io.StringIO()), self.assertRaises(SystemExit) as stopped:
                tool.main(["--root", str(self.repo.root), *args])
            self.assertEqual(stopped.exception.code, 2)


class WorkflowTest(unittest.TestCase):
    """The repo has no YAML reader, so these match whole lines inside the job's own block."""

    def setUp(self):
        self.text = (ROOT / ".github" / "workflows" / "checks.yml").read_text(encoding="utf-8")
        self.step = self.step_named("A demo, or the reason for none")

    def step_named(self, name):
        return re.search(rf"^      - name: {re.escape(name)}\n(.*?)(?=^      [-#]|\Z)", self.text, re.MULTILINE | re.DOTALL)[1]

    def test_the_body_reaches_the_check_only_through_a_file(self):
        self.assertIn('uv run tools/check_demo.py --base "$BASE_SHA" --head "$HEAD_SHA" --pr-body-file /tmp/pr-body.md', self.step)
        read = {field for expression in re.findall(r"\$\{\{(.*?)\}\}", self.text) for field in re.findall(r"github\.event\.pull_request\.[\w.]+", expression)}
        # Only fields that are not free text. `draft` is a bool; the ready guard may read it inside `${{ }}`.
        allowed = {"github.event.pull_request.base.sha", "github.event.pull_request.head.sha", "github.event.pull_request.number", "github.event.pull_request.draft"}
        self.assertLessEqual(read, allowed)
        self.assertIn("github.event.pull_request.head.sha", read)
        self.assertNotIn("pull_request_target", self.text)

    def test_the_job_can_only_read(self):
        self.assertEqual(re.findall(r"^ *permissions:.*\n(?:(?:  )+\S.*\n)*", self.text, re.MULTILINE), ["permissions:\n  contents: read\n"])
        self.assertRegex(self.text, r"(?m)^ {10}persist-credentials: false$")

    def test_the_step_runs_only_on_a_pull_request(self):
        self.assertIn("steps.body.outcome == 'success'", self.step)
        self.assertIn("github.event_name == 'pull_request'", self.step_named("The PR body"))


if __name__ == "__main__":
    unittest.main()
