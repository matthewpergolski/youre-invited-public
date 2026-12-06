"""The session-start warning: silent when all is well, one line for each problem, and it never fails the session."""

import contextlib
import io
import json
import os
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from tools import session_check as tool

HERE = Path(__file__).resolve().parent.parent
SECRET = "sesame-open-1234"


class SessionCheckTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.top = Path(tmp.name).resolve()
        self.root = self.top / "repo"
        self.root.mkdir()
        subprocess.run(["git", "init", "-q", str(self.root)], check=True)
        self.git("config", "core.hooksPath", ".githooks")
        (self.root / ".githooks").mkdir()
        hook = self.root / ".githooks" / "pre-push"
        hook.write_text("#!/bin/sh\n")
        hook.chmod(0o755)
        (self.root / ".gitignore").write_text(".env*\nmemory-bank\n.worktrees/\n")
        self.git("add", ".gitignore")
        self.git("commit", "-q", "-m", "one")
        notes = self.top / "repo.memory" / "notes"
        notes.mkdir(parents=True)
        (self.root / "memory-bank").symlink_to(notes.parent, target_is_directory=True)
        self.status = notes / "status.md"
        self.status.write_text("## Open features\n\nNone.\n")

    def git(self, *args):
        subprocess.run(["git", "-C", str(self.root), "-c", "user.name=t", "-c", "user.email=t@example.com", *args], check=True)

    def said(self):
        out = io.StringIO()
        with mock.patch.object(tool, "ROOT", self.root), contextlib.redirect_stdout(out):
            code = tool.main()
        self.assertEqual(code, 0)
        return out.getvalue()

    def test_it_prints_nothing_when_all_is_well(self):
        self.git("worktree", "add", "-q", ".worktrees/queued", "-b", "queued")
        self.status.write_text("## Open features\n\n- `.worktrees/queued`\n")
        self.assertEqual(self.said(), "")

    def test_it_warns_when_the_push_check_is_off(self):
        self.git("config", "--unset", "core.hooksPath")
        self.assertIn("Git does not run .githooks/pre-push", self.said())

    def test_it_warns_about_a_secret_with_its_name_and_never_its_value(self):
        (self.root / ".env.local").write_text(f"INVITE_CODE={SECRET}\n")
        self.status.write_text(SECRET)
        said = self.said()
        self.assertIn("INVITE_CODE (.env.local)", said)
        self.assertNotIn(SECRET, said)

    def test_it_warns_about_an_open_worktree_that_is_not_in_the_queue(self):
        self.git("worktree", "add", "-q", ".worktrees/forgotten", "-b", "forgotten")
        self.assertEqual(self.said(), 'The open worktree `forgotten` is not in the queue. Add its line under "Open features" in memory-bank/notes/status.md.\n')

    def test_a_name_outside_the_queue_does_not_count(self):
        self.git("worktree", "add", "-q", ".worktrees/forgotten", "-b", "forgotten")
        self.status.write_text("# Status\n\nforgotten, above.\n\n## Open features (the queue)\n\nNone.\n\n## State\n\nforgotten, below.\n")
        self.assertIn("The open worktree `forgotten` is not in the queue.", self.said())

    def test_the_queue_under_the_real_heading_counts(self):
        self.git("worktree", "add", "-q", ".worktrees/queued", "-b", "queued")
        self.status.write_text("## Open features (the queue)\n\n- `.worktrees/queued`\n\n## State\n\nAll well.\n")
        self.assertEqual(self.said(), "")

    def test_with_no_queue_heading_it_says_nothing(self):
        self.git("worktree", "add", "-q", ".worktrees/any", "-b", "any")
        self.status.write_text("# Status\n\nNo queue here.\n")
        self.assertEqual(self.said(), "")

    def test_with_no_status_note_there_is_no_queue_to_compare(self):
        self.git("worktree", "add", "-q", ".worktrees/any", "-b", "any")
        self.status.unlink()
        self.assertEqual(self.said(), "")

    def test_an_error_does_not_fail_the_session_and_does_not_print_its_text(self):
        with mock.patch.object(tool, "problems", side_effect=ValueError(SECRET)):
            said = self.said()
        self.assertIn("did not finish (ValueError)", said)
        self.assertNotIn(SECRET, said)

    def test_the_hook_in_the_settings_never_fails_and_says_nothing_on_a_broken_project(self):
        settings = json.loads((HERE / ".claude" / "settings.json").read_text(encoding="utf-8"))
        command = settings["hooks"]["SessionStart"][0]["hooks"][0]["command"]
        self.assertIn("tools/session_check.py", command)
        for folder in (self.root, self.top / "no-such-folder"):
            done = subprocess.run(["/bin/sh", "-c", command], env={**os.environ, "CLAUDE_PROJECT_DIR": str(folder)}, capture_output=True, text=True, check=False)
            self.assertEqual((done.returncode, done.stdout), (0, ""), folder)


if __name__ == "__main__":
    unittest.main()
