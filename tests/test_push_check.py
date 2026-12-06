"""The check before a push: when it runs, when it stops the push, and what it runs."""

import contextlib
import io
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from tools import check
from tools import push_check as tool

ZERO = "0" * 40
HEAD = "a" * 40
OTHER = "b" * 40


def pushed(*refs):
    """What git gives the hook: a line for each ref, as "<local ref> <local sha> <remote ref> <remote sha>"."""
    return "".join(f"{local} {sha} {remote} {ZERO}\n" for local, sha, remote in refs)


class DecideTest(unittest.TestCase):
    def decide(self, lines, dirty=(), commits=None):
        return tool.decide(lines, head=HEAD, dirty=list(dirty), commit_of=(commits or {}).get)

    def test_a_push_of_the_commit_that_is_checked_out_runs_the_checks(self):
        self.assertEqual(self.decide(pushed(("refs/heads/dev", HEAD, "refs/heads/dev")), commits={HEAD: HEAD}), ("run", ""))

    def test_a_push_that_only_deletes_a_branch_runs_nothing(self):
        action, why = self.decide(pushed(("(delete)", ZERO, "refs/heads/feature/old")))
        self.assertEqual(action, "skip")
        self.assertIn("delete", why)

    def test_a_push_with_nothing_to_send_runs_nothing(self):
        self.assertEqual(self.decide("")[0], "skip")

    def test_changes_that_are_not_committed_stop_the_push(self):
        action, why = self.decide(pushed(("refs/heads/dev", HEAD, "refs/heads/dev")), dirty=["backend/events/api.py", "README.md"], commits={HEAD: HEAD})
        self.assertEqual(action, "stop")
        self.assertIn("backend/events/api.py", why)
        self.assertIn("not committed", why)

    def test_a_push_of_another_commit_than_the_one_checked_out_stops(self):
        action, why = self.decide(pushed(("refs/heads/other", OTHER, "refs/heads/other")), commits={OTHER: OTHER})
        self.assertEqual(action, "stop")
        self.assertIn("refs/heads/other", why)
        self.assertIn("checked out", why)

    def test_a_tag_on_the_commit_that_is_checked_out_is_let_through_to_the_checks(self):
        # An annotated tag has an id of its own; what counts is the commit it points at.
        tag = "c" * 40
        self.assertEqual(self.decide(pushed(("refs/tags/v9.9.9", tag, "refs/tags/v9.9.9")), commits={tag: HEAD})[0], "run")

    def test_one_ref_to_delete_and_one_to_send_still_runs_the_checks(self):
        lines = pushed(("(delete)", ZERO, "refs/heads/gone"), ("refs/heads/dev", HEAD, "refs/heads/dev"))
        self.assertEqual(self.decide(lines, commits={HEAD: HEAD})[0], "run")


class NotCommittedTest(unittest.TestCase):
    def test_the_files_with_changes_that_are_not_committed_are_named_exactly(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)

            def git(*args):
                subprocess.run(["git", "-C", folder, "-c", "user.name=t", "-c", "user.email=t@example.com", *args], capture_output=True, check=True)

            git("init", "-q")
            (root / "README.md").write_text("one\n", encoding="utf-8")
            (root / "app.py").write_text("x = 1\n", encoding="utf-8")
            git("add", ".")
            git("commit", "-q", "-m", "first")
            self.assertEqual(tool.not_committed(root), [])
            (root / "README.md").write_text("two\n", encoding="utf-8")  # changed, not staged
            (root / "app.py").write_text("x = 2\n", encoding="utf-8")
            git("add", "app.py")  # changed and staged
            # A file that git does not track counts too: a stray linter setting or a scratch test changes what the checks see.
            (root / "ruff.toml").write_text("exclude = ['app.py']\n", encoding="utf-8")
            (root / ".gitignore").write_text("local.env\n", encoding="utf-8")
            (root / "local.env").write_text("ignored on purpose\n", encoding="utf-8")
            self.assertEqual(tool.not_committed(root), [".gitignore", "README.md", "app.py", "ruff.toml"])


class ChecksTest(unittest.TestCase):
    def test_the_checks_are_only_tools_check_py(self):
        with tempfile.TemporaryDirectory() as folder:
            self.assertEqual(tool.checks(Path(folder)), [("the checks", ["uv", "run", "tools/check.py"])])

    def test_the_hook_file_hands_over_to_the_tool_and_can_be_run(self):
        hook = Path(tool.__file__).resolve().parent.parent / ".githooks" / "pre-push"
        self.assertTrue(hook.is_file())
        self.assertTrue(hook.stat().st_mode & 0o111, "the hook must be a file that can be run")
        # The tool's answer must be the hook's answer: the tool is the last command, in place of the shell.
        self.assertEqual(hook.read_text(encoding="utf-8").strip().splitlines()[-1], "exec uv run tools/push_check.py")

    def test_the_hook_and_the_readme_name_the_variable_that_runs_the_checks_in_spite_of_a_pass(self):
        repo = Path(tool.__file__).resolve().parent.parent
        for name in (".githooks/pre-push", "README.md"):
            self.assertIn(f"{tool.FULL_RUN}=1 git push", (repo / name).read_text(encoding="utf-8"), name)


class RunTest(unittest.TestCase):
    """The part that stops a push, with stand-ins for the real checks."""

    def run_checks(self, commands, root):
        said = io.StringIO()
        with contextlib.redirect_stdout(said):
            code = tool.run(commands, root)
        return code, said.getvalue()

    def test_every_check_passes(self):
        with tempfile.TemporaryDirectory() as folder:
            code, said = self.run_checks([("first", ["sh", "-c", "exit 0"]), ("second", ["sh", "-c", "exit 0"])], Path(folder))
        self.assertEqual(code, 0)
        self.assertEqual(said.splitlines(), ["ok    first", "ok    second"])

    def test_a_failing_check_stops_the_push_and_the_ones_after_it_do_not_run(self):
        with tempfile.TemporaryDirectory() as folder:
            mark = Path(folder) / "ran"
            code, said = self.run_checks([("first", ["sh", "-c", "echo the reason; exit 3"]), ("second", ["sh", "-c", f"touch {mark}"])], Path(folder))
            self.assertFalse(mark.exists())
        self.assertEqual(code, 1)
        for words in ("FAIL  first", "sh -c echo the reason; exit 3", "the reason", "The push was stopped: first failed. Nothing was pushed."):
            self.assertIn(words, said)

    def test_a_check_whose_tool_is_missing_stops_the_push(self):
        with tempfile.TemporaryDirectory() as folder:
            code, said = self.run_checks([("first", ["no-such-tool-anywhere"])], Path(folder))
        self.assertEqual(code, 1)
        self.assertIn("The push was stopped: first failed", said)

    def test_the_checks_run_in_the_repo_and_without_the_settings_git_gives_a_hook(self):
        with tempfile.TemporaryDirectory() as folder, mock.patch.dict(os.environ, {"GIT_DIR": "/somewhere/else", "GIT_WORK_TREE": "/somewhere"}):
            root = Path(folder).resolve()
            code, said = self.run_checks([("where", ["sh", "-c", f'test "$(pwd -P)" = "{root}" && test -z "$GIT_DIR" && test -z "$GIT_WORK_TREE"'])], root)
        self.assertEqual((code, said), (0, "ok    where\n"))

    def test_github_runs_the_checks_on_a_push_to_every_branch_that_deploys(self):
        # Both sets of checks: the older ones, and the new stack's. A branch that deploys a site and is not named
        # here gets no check on GitHub when a push reaches it.
        workflows = Path(tool.__file__).resolve().parent.parent / ".github" / "workflows"
        for name in ("checks.yml", "stack-checks.yml"):
            self.assertIn("  push:\n    branches: [dev, main]\n", (workflows / name).read_text(encoding="utf-8"), name)


@contextlib.contextmanager
def committed_repo():
    """A throwaway repo with one commit and nothing that is not committed. Yields (root, git)."""
    with tempfile.TemporaryDirectory() as folder:
        root = Path(folder).resolve()

        def git(*args):
            done = subprocess.run(["git", "-C", str(root), "-c", "user.name=t", "-c", "user.email=t@example.com", *args], capture_output=True, text=True, check=True)
            return done.stdout.strip()

        git("init", "-q")
        (root / "app.py").write_text("x = 1\n", encoding="utf-8")
        git("add", ".")
        git("commit", "-q", "-m", "first")
        # The frontend's packages are in place, as after `bun install`; git ignores them.
        (root / ".git" / "info" / "exclude").write_text("node_modules/\n", encoding="utf-8")
        installed(root).parent.mkdir(parents=True)
        installed(root).write_text("", encoding="utf-8")
        yield root, git


def installed(root):
    """The file whose absence makes two root unit tests skip: the frontend's Playwright."""
    return root / "frontend" / "node_modules" / "@playwright" / "test" / "cli.js"


class PushTest(unittest.TestCase):
    """The whole hook in a throwaway repo, with a stand-in for the checks: when a pass on HEAD's files lets the push skip them."""

    def push(self, root, git, lines=None, env=None):
        head = git("rev-parse", "HEAD")
        lines = pushed(("refs/heads/dev", head, "refs/heads/dev")) if lines is None else lines
        said = io.StringIO()
        with (
            mock.patch.object(tool, "ROOT", root),
            mock.patch.object(tool, "run", return_value=0) as ran,
            mock.patch.object(tool.sys, "stdin", io.StringIO(lines)),
            mock.patch.dict(os.environ, {**{name: value for name, value in os.environ.items() if name != tool.FULL_RUN}, **(env or {})}, clear=True),
            contextlib.redirect_stdout(said),
        ):
            code = tool.main()
        return code, ran.called, said.getvalue()

    def test_a_pass_on_the_files_of_the_commit_that_is_pushed_skips_the_checks_and_says_when_it_passed(self):
        with committed_repo() as (root, git):
            tool.record_pass(root, "tools/check.py --browser")
            code, ran, said = self.push(root, git)
        self.assertEqual((code, ran), (0, False))
        self.assertEqual(len(said.strip().splitlines()), 1, said)
        self.assertRegex(said, r"passed .*\d{4}-\d{2}-\d{2} \d{2}:\d{2}")
        self.assertIn("tools/check.py --browser", said)
        self.assertIn(tool.FULL_RUN, said)

    def test_with_no_pass_the_checks_run(self):
        with committed_repo() as (root, git):
            code, ran, _ = self.push(root, git)
        self.assertEqual((code, ran), (0, True))

    def test_a_pass_on_other_files_does_not_count(self):
        with committed_repo() as (root, git):
            tool.record_pass(root, "tools/check.py")
            git("commit", "-q", "--amend", "-m", "same files, new message")
            self.assertEqual(self.push(root, git)[:2], (0, False), "an amend that keeps the files keeps the pass")
            (root / "app.py").write_text("x = 2\n", encoding="utf-8")
            git("commit", "-q", "-am", "other files")
            code, ran, _ = self.push(root, git)
        self.assertEqual((code, ran), (0, True))

    def test_a_change_that_is_not_committed_still_stops_the_push_with_a_pass(self):
        with committed_repo() as (root, git):
            tool.record_pass(root, "tools/check.py")
            (root / "app.py").write_text("x = 2\n", encoding="utf-8")
            code, ran, said = self.push(root, git)
        self.assertEqual((code, ran), (1, False))
        self.assertIn("not committed", said)

    def test_a_push_of_another_commit_than_head_still_stops_with_a_pass(self):
        with committed_repo() as (root, git):
            first = git("rev-parse", "HEAD")
            (root / "app.py").write_text("x = 2\n", encoding="utf-8")
            git("commit", "-q", "-am", "second")
            tool.record_pass(root, "tools/check.py")
            code, ran, said = self.push(root, git, lines=pushed(("refs/heads/old", first, "refs/heads/old")))
        self.assertEqual((code, ran), (1, False))
        self.assertIn("checked out", said)

    def test_a_delete_alone_sends_nothing_to_check_with_or_without_a_pass(self):
        with committed_repo() as (root, git):
            delete = pushed(("(delete)", ZERO, "refs/heads/gone"))
            self.assertEqual(self.push(root, git, lines=delete), (0, False, "Nothing to check: this push sends no commit (a delete, or nothing new).\n"))
            tool.record_pass(root, "tools/check.py")
            self.assertEqual(self.push(root, git, lines=delete), (0, False, "Nothing to check: this push sends no commit (a delete, or nothing new).\n"))

    def test_the_full_run_variable_runs_the_checks_in_spite_of_a_pass(self):
        with committed_repo() as (root, git):
            tool.record_pass(root, "tools/check.py")
            code, ran, _ = self.push(root, git, env={tool.FULL_RUN: "1"})
        self.assertEqual((code, ran), (0, True))

    def test_a_damaged_record_runs_the_checks(self):
        with committed_repo() as (root, git):
            (Path(git("rev-parse", "--absolute-git-dir")) / "check-pass.json").write_text("{not json", encoding="utf-8")
            code, ran, _ = self.push(root, git)
        self.assertEqual((code, ran), (0, True))

    def test_the_pass_of_a_worktree_is_kept_in_its_own_git_folder(self):
        with committed_repo() as (root, git):
            git("worktree", "add", "-q", ".worktrees/slug", "-b", "feature/slug")
            worktree = root / ".worktrees" / "slug"
            tool.record_pass(worktree, "tools/check.py")
            tree = git("rev-parse", "HEAD^{tree}")
            self.assertIsNotNone(tool.kept_pass(worktree, tree))
            self.assertIsNone(tool.kept_pass(root, tree), "the main checkout did not run the checks")
            git("worktree", "remove", "--force", str(worktree))


class CheckRecordsAPassTest(unittest.TestCase):
    """tools/check.py writes the record that the push reuses: only for every check the hook runs, passed on committed files."""

    def check(self, root, *args, during=None, fail=False):
        def part():
            if during:
                during()
            if fail:
                sys.exit(1)

        stand_ins = {name: mock.patch.object(check, name, side_effect=part if name == "frontend" else None) for name in ("root", "backend", "frontend", "browser", "browser_port_is_free")}
        with contextlib.ExitStack() as stack:
            for stand_in in stand_ins.values():
                stack.enter_context(stand_in)
            stack.enter_context(mock.patch.object(check, "ROOT", root))
            stack.enter_context(mock.patch.object(sys, "argv", ["check.py", *args]))
            stack.enter_context(contextlib.redirect_stdout(io.StringIO()))
            with contextlib.suppress(SystemExit):
                check.main()

    def passed(self, root, git):
        return tool.kept_pass(root, git("rev-parse", "HEAD^{tree}"))

    def test_every_check_passed_on_committed_files_writes_a_pass_for_their_tree(self):
        with committed_repo() as (root, git):
            self.check(root)
            self.assertEqual(self.passed(root, git)["run"], "tools/check.py")

    def test_a_browser_run_holds_the_plain_checks_and_counts(self):
        for args in (["--browser"], ["--browser", "--safari"], ["--browser", "--affected"], ["root", "backend", "frontend"]):
            with self.subTest(args=args), committed_repo() as (root, git):
                self.check(root, *args)
                self.assertIsNotNone(self.passed(root, git))

    def test_a_run_of_some_parts_writes_no_pass(self):
        for args in (["root"], ["backend"], ["frontend"], ["root", "backend"], ["backend", "frontend", "--browser"]):
            with self.subTest(args=args), committed_repo() as (root, git):
                self.check(root, *args)
                self.assertIsNone(self.passed(root, git))

    def test_a_failing_check_writes_no_pass(self):
        with committed_repo() as (root, git):
            self.check(root, fail=True)
            self.assertIsNone(self.passed(root, git))

    def test_a_change_that_is_not_committed_writes_no_pass(self):
        with committed_repo() as (root, git):
            (root / "app.py").write_text("x = 2\n", encoding="utf-8")
            self.check(root)
            self.assertIsNone(tool.kept_pass(root, git("rev-parse", "HEAD^{tree}")))
            (root / "app.py").write_text("x = 1\n", encoding="utf-8")
            (root / "scratch.py").write_text("y = 1\n", encoding="utf-8")
            self.check(root)
            self.assertIsNone(self.passed(root, git))

    def test_a_commit_during_the_run_writes_no_pass(self):
        with committed_repo() as (root, git):
            def commit():
                (root / "app.py").write_text("x = 2\n", encoding="utf-8")
                git("commit", "-q", "-am", "while the checks ran")

            before = git("rev-parse", "HEAD^{tree}")
            self.check(root, during=commit)
            self.assertIsNone(tool.kept_pass(root, before))
            self.assertIsNone(self.passed(root, git))

    def test_an_edit_put_back_during_the_run_writes_no_pass(self):
        # Some checks saw the edit, and the commit does not hold it: the tree is the same, but the files were not.
        with committed_repo() as (root, git):
            def edit_and_put_back():
                (root / "app.py").write_text("x = 2\n", encoding="utf-8")
                git("checkout", "--", "app.py")

            self.check(root, during=edit_and_put_back)
            self.assertIsNone(self.passed(root, git))

    def test_a_switch_to_other_files_and_back_during_the_run_writes_no_pass(self):
        with committed_repo() as (root, git):
            def switch_and_back():
                git("checkout", "-q", "-b", "other")
                (root / "app.py").write_text("x = 3\n", encoding="utf-8")
                git("commit", "-q", "-am", "other files")
                git("checkout", "-q", "-")

            self.check(root, during=switch_and_back)
            self.assertIsNone(self.passed(root, git))

    def test_a_later_run_on_the_same_files_that_fails_or_runs_some_parts_leaves_no_pass(self):
        for args, fail in (([], True), (["root"], False)):
            with self.subTest(args=args, fail=fail), committed_repo() as (root, git):
                self.check(root)
                self.assertIsNotNone(self.passed(root, git))
                self.check(root, *args, fail=fail)
                self.assertIsNone(self.passed(root, git))

    def test_a_run_that_starts_without_the_frontend_packages_writes_no_pass(self):
        # Two root unit tests skip without them, and the frontend part installs them only after the root part.
        with committed_repo() as (root, git):
            installed(root).unlink()
            self.check(root)
            self.assertIsNone(self.passed(root, git))


if __name__ == "__main__":
    unittest.main()
