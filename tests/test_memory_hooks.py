"""The memory tool's git hooks in `.githooks/`: they run `memory` where it is installed, and do nothing where it is not."""

import subprocess
import tempfile
import unittest
from pathlib import Path

HOOKS = Path(__file__).resolve().parent.parent / ".githooks"
NEW_WORKTREE = "0" * 40  # git gives post-checkout an old HEAD of all zeros for `git worktree add`


class MemoryHooksTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.bin = Path(tmp.name)
        self.calls = self.bin / "calls"

    def fake_memory(self, code):
        """A `memory` command on PATH that writes down how it was called, and ends with `code`."""
        fake = self.bin / "memory"
        fake.write_text(f'#!/bin/sh\necho "$@" >> "{self.calls}"\nexit {code}\n')
        fake.chmod(0o755)

    def run_hook(self, name, *args):
        done = subprocess.run(["/bin/sh", str(HOOKS / name), *args], env={"PATH": str(self.bin)}, capture_output=True, text=True, check=False)
        return done.returncode, done.stdout + done.stderr

    def called(self):
        return self.calls.read_text().splitlines() if self.calls.exists() else []

    def test_the_hook_files_are_there_and_can_be_run(self):
        for name in ("pre-commit", "post-checkout"):
            hook = HOOKS / name
            self.assertTrue(hook.is_file(), name)
            self.assertTrue(hook.stat().st_mode & 0o111, f"{name} must be a file that can be run")

    def test_with_no_memory_tool_each_hook_passes_quietly(self):
        # A clone with no memory tool can still commit and add a worktree.
        self.assertEqual(self.run_hook("pre-commit"), (0, ""))
        self.assertEqual(self.run_hook("post-checkout", NEW_WORKTREE, "abc", "1"), (0, ""))

    def test_with_the_memory_tool_the_commit_waits_for_its_answer(self):
        self.fake_memory(1)
        self.assertEqual(self.run_hook("pre-commit")[0], 1)
        self.assertEqual(self.called(), ["hook pre-commit"])

    def test_post_checkout_links_only_a_new_worktree_and_never_fails(self):
        self.fake_memory(1)
        self.assertEqual(self.run_hook("post-checkout", "1" * 40, "abc", "1")[0], 0)
        self.assertEqual(self.called(), [])
        self.assertEqual(self.run_hook("post-checkout", NEW_WORKTREE, "abc", "1")[0], 0)
        self.assertEqual(self.called(), ["hook post-checkout"])


if __name__ == "__main__":
    unittest.main()
