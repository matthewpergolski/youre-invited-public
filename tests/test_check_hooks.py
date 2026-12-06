"""The hooks check: git must run each hook in .githooks/, by itself or through a hook of the clone that calls it."""

import contextlib
import io
import os
import re
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from tools import check, check_hooks

# This clone's real pre-push: the memory tool's block, then a wrapper that calls the repo's hook.
WRAPPER = """#!/bin/sh
# >>> cairnkit >>>
/some/python -m cairnkit hook pre-push </dev/null >/dev/null 2>&1 || true
# <<< cairnkit <<<
# Personal wrapper: run the repo's shared hook (.githooks) first, then anything below.
_in="$(mktemp)"; cat > "$_in"
_top="$(git rev-parse --show-toplevel 2>/dev/null)"
if [ -n "$_top" ] && [ -x "$_top/.githooks/$(basename "$0")" ]; then
  "$_top/.githooks/$(basename "$0")" "$@" < "$_in" || { _rc=$?; rm -f "$_in"; exit $_rc; }
fi
rm -f "$_in"
"""
# The memory tool's own hook, with no call to the repo's hook. A comment that names the folder calls nothing.
MEMORY_ONLY = """#!/bin/sh
# Not a call: see .githooks/pre-push
/some/python -m cairnkit hook pre-push </dev/null >/dev/null 2>&1 || true
"""
# Each of these names the hook, or nearly calls it, and none of them runs it.
NEVER_RUNS = {
    "the call is commented out": """#!/bin/sh
_top="$(git rev-parse --show-toplevel 2>/dev/null)"
if [ -n "$_top" ] && [ -x "$_top/.githooks/$(basename "$0")" ]; then
  # "$_top/.githooks/$(basename "$0")" "$@"
  :
fi
""",
    "it only prints the name": "#!/bin/sh\necho see .githooks/pre-push\n",
    "it ends before the call": "#!/bin/sh\nexit 0\n.githooks/pre-push\n",
    "the name is in a note after a command": "#!/bin/sh\ntrue # .githooks/pre-push\n",
    "it calls another hook": "#!/bin/sh\n.githooks/pre-commit\n",
    "the call is behind a false test": "#!/bin/sh\nif false; then .githooks/pre-push; fi\n",
}


class CheckHooksTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve()
        subprocess.run(["git", "init", "-q", str(self.root)], check=True)
        (self.root / ".githooks").mkdir()
        self.hook = self.root / ".githooks" / "pre-push"
        self.hook.write_text("#!/bin/sh\n")
        self.hook.chmod(0o755)

    def git_hook(self, text):
        hook = self.root / ".git" / "hooks" / "pre-push"
        hook.write_text(text)
        hook.chmod(0o755)
        return hook

    def set_hooks_path(self, value):
        subprocess.run(["git", "-C", str(self.root), "config", "core.hooksPath", value], check=True)

    def test_a_clone_where_git_runs_the_hooks_folder_passes(self):
        self.set_hooks_path(".githooks")
        self.assertEqual(check_hooks.hooks(self.root), [])

    def test_a_clone_whose_own_hook_calls_the_repos_hook_passes(self):
        self.git_hook(WRAPPER)
        self.assertEqual(check_hooks.hooks(self.root), [])
        # As this clone has it: the setting names .git/hooks by its full path.
        self.set_hooks_path(str(self.root / ".git" / "hooks"))
        self.assertEqual(check_hooks.hooks(self.root), [])

    def test_a_clone_that_does_not_run_the_hook_is_a_problem(self):
        problems = check_hooks.hooks(self.root)
        self.assertEqual(len(problems), 1)
        self.assertIn("Git does not run .githooks/pre-push", problems[0])
        self.git_hook(MEMORY_ONLY)
        self.assertEqual(len(check_hooks.hooks(self.root)), 1)

    def test_an_own_hook_that_git_cannot_run_is_a_problem(self):
        self.git_hook(WRAPPER).chmod(0o644)
        self.assertEqual(len(check_hooks.hooks(self.root)), 1)

    def test_the_words_never_ask_for_the_setting_that_would_turn_the_memory_hooks_off(self):
        self.git_hook(MEMORY_ONLY)
        self.assertNotIn("core.hooksPath", " ".join(check_hooks.hooks(self.root)))

    def test_a_repo_hook_that_git_cannot_run_is_a_problem(self):
        # Git passes over a hook that cannot be run, with only a warning: that is a hook that is off.
        self.set_hooks_path(".githooks")
        self.hook.chmod(0o644)
        self.assertEqual(check_hooks.hooks(self.root), ["git cannot run .githooks/pre-push, so it passes over it. Run: chmod +x .githooks/pre-push"])

    def test_a_missing_push_hook_is_a_problem(self):
        self.hook.unlink()
        self.assertEqual(check_hooks.hooks(self.root), [".githooks/pre-push is missing, so a push runs no check. Restore it from git."])

    def test_the_wrapper_really_runs_the_repos_hook_when_git_runs_it(self):
        marker = self.root / "ran"
        self.hook.write_text(f'#!/bin/sh\ntouch "{marker}"\n')
        wrapper = self.git_hook(WRAPPER)
        subprocess.run([str(wrapper), "origin", "url"], cwd=self.root, stdin=subprocess.DEVNULL, check=True)
        self.assertTrue(marker.exists())
        self.assertEqual(check_hooks.hooks(self.root), [])

    def test_a_hook_that_never_runs_the_repos_hook_is_off(self):
        for why, body in NEVER_RUNS.items():
            with self.subTest(why):
                self.git_hook(body)
                self.assertEqual(len(check_hooks.hooks(self.root)), 1, why)

    def test_a_hook_that_ignores_a_failure_of_the_repos_hook_is_off(self):
        self.git_hook('#!/bin/sh\n.githooks/pre-push "$@" || true\n')
        self.assertEqual(len(check_hooks.hooks(self.root)), 1)

    def test_a_plain_call_that_passes_the_failure_on_is_on(self):
        self.git_hook('#!/bin/sh\n.githooks/pre-push "$@" || exit $?\n')
        self.assertEqual(check_hooks.hooks(self.root), [])

    def test_the_wrapper_in_the_readme_turns_the_hook_on(self):
        readme = (Path(check_hooks.__file__).parent.parent / "README.md").read_text(encoding="utf-8")
        block = next(block for block in re.findall(r"```sh\n(.*?)```", readme, re.DOTALL) if "_top" in block)
        self.git_hook(f"#!/bin/sh\n{block}")
        self.assertEqual(check_hooks.hooks(self.root), [])

    def test_the_check_reads_the_throwaway_repo_when_it_runs_inside_a_git_hook(self):
        self.git_hook(WRAPPER)
        with mock.patch.dict(os.environ, {"GIT_DIR": str(self.root / ".git")}):
            self.assertEqual(check_hooks.hooks(self.root), [])

    def test_the_clones_hook_cannot_reach_the_real_memory(self):
        seen = self.root / "seen"
        self.git_hook(f'#!/bin/sh\necho "${{MEMORY_DIR-unset}}" > "{seen}"\n.githooks/pre-push "$@" || exit $?\n')
        with mock.patch.dict(os.environ, {"MEMORY_DIR": "/the/real/memory"}):
            self.assertEqual(check_hooks.hooks(self.root), [])
        self.assertEqual(seen.read_text().strip(), "unset")

    def test_a_file_that_is_not_a_hook_does_not_stop_a_push(self):
        self.set_hooks_path(".githooks")
        for name in (".DS_Store", "pre-push.sample", "pre-push~", "notes.txt"):
            (self.root / ".githooks" / name).write_text("not a hook\n")
        self.assertEqual(check_hooks.hooks(self.root), [])

    def test_a_folder_that_is_not_a_git_repo_is_a_problem(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder).resolve()
            (root / ".githooks").mkdir()
            (root / ".githooks" / "pre-push").write_text("#!/bin/sh\n")
            (root / ".githooks" / "pre-push").chmod(0o755)
            self.assertEqual(len(check_hooks.hooks(root)), 1)

    def command(self, env):
        said = io.StringIO()
        with mock.patch.dict(os.environ, env), mock.patch.object(check_hooks, "ROOT", self.root), contextlib.redirect_stdout(said):
            return check_hooks.main(), said.getvalue()

    def test_the_command_fails_on_a_problem_and_only_github_is_excused(self):
        code, said = self.command({"GITHUB_ACTIONS": "", "CI": "true"})
        self.assertEqual(code, 1)
        self.assertIn("Git does not run", said)
        self.assertEqual(self.command({"GITHUB_ACTIONS": "true"}), (0, "git hooks: not checked on GitHub\n"))

    def test_the_single_check_list_runs_it(self):
        steps = {name: command for name, command, _ in check.root_steps()}
        self.assertEqual(steps["root: git hooks"], ["uv", "run", "tools/check_hooks.py"])


if __name__ == "__main__":
    unittest.main()
