"""The scan of the private notes: a real value in a note is caught, the output never holds the value, and a place with no notes or no settings passes."""

import contextlib
import io
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from tools import check_note_secrets as tool

SECRET = "sesame-open-1234"


class CheckNoteSecretsTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.top = Path(tmp.name).resolve()
        self.root = self.top / "repo"
        self.root.mkdir()
        subprocess.run(["git", "init", "-q", str(self.root)], check=True)
        (self.root / ".gitignore").write_text(".env*\nmemory-bank\n")
        self.memory = self.top / "repo.memory"
        (self.memory / "notes").mkdir(parents=True)
        (self.memory / "facts").mkdir()
        (self.root / "memory-bank").symlink_to(self.memory, target_is_directory=True)

    def run_it(self, root=None):
        said = io.StringIO()
        with mock.patch.object(tool, "ROOT", root or self.root), contextlib.redirect_stdout(said):
            return tool.main(), said.getvalue()

    def test_a_secret_in_a_note_is_caught_with_its_name_and_never_its_value(self):
        (self.root / ".env.local").write_text(f"INVITE_CODE={SECRET}\n")
        (self.memory / "notes" / "status.md").write_text(f"The guest link is https://x.example/?k={SECRET}\n")
        code, said = self.run_it()
        self.assertEqual(code, 1)
        self.assertIn("memory-bank/notes/status.md holds the value of INVITE_CODE (.env.local)", said)
        self.assertNotIn(SECRET, said)

    def test_a_secret_in_a_fact_or_a_deep_note_is_caught(self):
        (self.root / ".env.sites.local").write_text(f"DEV_DATABASE_URL=postgresql://u:{SECRET}@h/db\n")
        (self.memory / "facts" / "dev.jsonl").write_text(f'{{"text": "{SECRET}"}}\n')
        (self.memory / "notes" / "howto").mkdir()
        (self.memory / "notes" / "howto" / "a.md").write_text(SECRET)
        code, said = self.run_it()
        self.assertEqual(code, 1)
        self.assertIn("memory-bank/facts/dev.jsonl", said)
        self.assertIn("memory-bank/notes/howto/a.md", said)
        self.assertNotIn(SECRET, said)

    def test_a_secret_in_a_branch_note_or_a_proposal_is_caught(self):
        # `memory load` prints the branch notes into a session.
        (self.root / ".env.local").write_text(f"INVITE_CODE={SECRET}\n")
        for folder, name in (("branches", "dev.md"), ("proposals", "one.md")):
            (self.memory / folder).mkdir()
            (self.memory / folder / name).write_text(SECRET)
        code, said = self.run_it()
        self.assertEqual(code, 1)
        self.assertIn("memory-bank/branches/dev.md holds the value of INVITE_CODE", said)
        self.assertIn("memory-bank/proposals/one.md holds the value of INVITE_CODE", said)
        self.assertNotIn(SECRET, said)

    def test_from_a_worktree_it_uses_the_main_checkouts_settings(self):
        git = ["git", "-C", str(self.root), "-c", "user.name=t", "-c", "user.email=t@example.com"]
        subprocess.run([*git, "add", ".gitignore"], check=True)
        subprocess.run([*git, "commit", "-q", "-m", "one"], check=True)
        tree = self.top / "tree"
        subprocess.run([*git, "worktree", "add", "-q", str(tree), "-b", "feature"], check=True)
        (tree / "memory-bank").symlink_to(self.memory, target_is_directory=True)
        (self.root / ".env.sites.local").write_text(f"DEV_LINK=https://x.example/?k={SECRET}\n")
        (self.memory / "notes" / "status.md").write_text(SECRET)
        code, said = self.run_it(tree)
        self.assertEqual(code, 1)
        self.assertIn("DEV_LINK (.env.sites.local)", said)
        self.assertNotIn(SECRET, said)

    def test_clean_notes_pass(self):
        (self.root / ".env.local").write_text(f"INVITE_CODE={SECRET}\n")
        (self.memory / "notes" / "status.md").write_text("The guest link is in .env.sites.local.\n")
        self.assertEqual(self.run_it(), (0, "secrets in the notes: none\n"))

    def test_with_no_settings_files_it_passes(self):
        (self.memory / "notes" / "status.md").write_text("Any words.\n")
        self.assertEqual(self.run_it(), (0, "secrets in the notes: none\n"))

    def test_with_no_memory_it_passes(self):
        (self.root / "memory-bank").unlink()
        (self.root / ".env.local").write_text(f"INVITE_CODE={SECRET}\n")
        self.assertEqual(self.run_it(), (0, "secrets in the notes: none\n"))


if __name__ == "__main__":
    unittest.main()
