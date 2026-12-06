"""The hand-back after a merge: what it checks first, what it does, and that a worktree inside the repo stays out of the main checkout's checks."""

import contextlib
import io
import stat
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from backend.config import checkout
from tools import hand_back as tool
from tools import push_check

ROOT = Path(__file__).resolve().parent.parent
BRANCH = "feature/x"
MERGE = "c" * 40
NO_SPEC = "The notes hold no spec for `x`, so no line of where it landed is written."


class HandBackTest(unittest.TestCase):
    """A main checkout on `dev` with one worktree, `.worktrees/x`, whose pull request is merged."""

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.main = Path(tmp.name).resolve() / "repo"
        self.main.mkdir()
        self.link_bank(self.main)
        self.git("init", "-q", "-b", "dev")
        (self.main / ".gitignore").write_text(".worktrees/\nmemory-bank/\n.env*\n*.mp4\ndata/\noriginals/\nnode_modules/\n__pycache__/\nlocal-notes.txt\n")
        # `memory-bank/` ignores a folder, not a link: `memory init` adds the link's name to git's own exclude list.
        (self.main / ".git" / "info" / "exclude").write_text("memory-bank\n")
        (self.main / "app.py").write_text("print('one')\n")
        self.git("add", ".")
        self.git("commit", "-q", "-m", "one")
        self.specs = self.main / "memory-bank" / "notes" / "specs"
        (self.specs / "2026-10-01-older.md").write_text("# Spec: older\n\nLanded long ago.\n")

        self.tree = self.main / ".worktrees" / "x"
        self.git("worktree", "add", "-q", str(self.tree), "-b", BRANCH)
        self.link_bank(self.tree)
        (self.tree / "memory-bank" / "notes" / "specs" / "2026-10-06-x.md").write_text("# Spec: x\n\nApproved.\n")
        (self.tree / "feature.py").write_text("print('x')\n")
        self.git("add", "feature.py", root=self.tree)
        self.git("commit", "-q", "-m", "x", root=self.tree)
        self.head = self.git("rev-parse", "HEAD", root=self.tree)
        self.pr = {"number": 18, "state": "MERGED", "headRefOid": self.head, "mergeCommit": {"oid": MERGE}, "baseRefName": "dev"}
        patcher = mock.patch.object(tool, "drop_databases", return_value=[])
        self.dropped = patcher.start()
        self.addCleanup(patcher.stop)

    def test_the_worktrees_test_databases_go_with_it_the_template_and_each_workers_included(self):
        names = checkout.names(self.tree)
        every = [names["template"], *(slot["database"] for slot in names["workers"]), names["template"].removesuffix("_tpl"), names["test_database"]]
        self.dropped.assert_not_called()
        said = self.hand_back(dry_run=True)
        self.dropped.assert_not_called()
        self.assertIn(f"Drop the worktree's test databases: {', '.join(f'`{name}`' for name in every)}.", said)
        self.hand_back()
        self.dropped.assert_called_once_with(every)

    def test_after_a_failed_drop_the_steps_do_not_claim_the_drop(self):
        names = checkout.names(self.tree)
        self.dropped.return_value = [names["workers"][3]["database"]]
        steps = "\n".join(self.hand_back())
        self.assertNotIn("Drop the worktree's test databases", steps)
        self.assertIn(f"not dropped: `{names['workers'][3]['database']}`", steps)

    def test_the_runs_two_starting_point_files_in_the_temp_folder_go_with_it_and_no_other_file_there(self):
        temp = self.main.parent / "temp"
        temp.mkdir()
        with mock.patch.object(tempfile, "tempdir", str(temp)):
            template = checkout.names(self.tree)["template"]
            ours = [temp / f"{template}-fresh.sql", temp / f"{template}-story.sql"]
            other = temp / f"{checkout.names(self.main)['template']}-fresh.sql"
            for path in (*ours, other):
                path.write_text("-- rows\n")
            said = "\n".join(self.hand_back(dry_run=True))
            self.assertTrue(all(path.exists() for path in ours), "a dry run removes nothing")
            self.assertIn(f"`{ours[0]}`, `{ours[1]}`", said)
            self.hand_back()
        self.assertEqual([path.exists() for path in ours], [False, False])
        self.assertTrue(other.exists(), "another checkout's file stays")

    def test_a_hand_back_with_no_starting_point_files_left_still_passes(self):
        with mock.patch.object(tempfile, "tempdir", str(self.main.parent)):
            self.assertIn(f"Remove the worktree `{self.tree}`.", self.hand_back())

    def link_bank(self, checkout):
        """As `memory init` does: each checkout's `memory-bank` is a link to one folder outside the repo, with the notes in `notes/`."""
        outside = self.main.parent / "repo.memory"
        (outside / "notes" / "specs").mkdir(parents=True, exist_ok=True)
        (checkout / "memory-bank").symlink_to(outside, target_is_directory=True)

    def git(self, *args, root=None):
        done = subprocess.run(
            ["git", "-C", str(root or self.main), "-c", "user.name=t", "-c", "user.email=t@example.com", *args],
            capture_output=True, text=True, check=True,
        )
        return done.stdout.strip()

    def problems(self, pr="given", remote=None):
        return tool.problems(self.main, self.tree, "x", BRANCH, self.pr if pr == "given" else pr, remote)

    def hand_back(self, remote=None, **more):
        return tool.hand_back(self.main, self.tree, "x", BRANCH, self.pr, remote, changed="nothing", today="2026-10-06", **more)

    def origin(self):
        """A remote that holds the feature branch at the commit of the pull request."""
        bare = self.main.parent / "origin.git"
        subprocess.run(["git", "init", "-q", "--bare", str(bare)], check=True)
        self.git("remote", "add", "origin", str(bare))
        self.git("push", "-q", "origin", BRANCH)
        return bare

    def untouched(self):
        """Nothing was removed, and the spec has no line of where it landed."""
        return (self.tree / "feature.py").is_file() and bool(self.git("branch", "--list", BRANCH)) and (self.specs / "2026-10-06-x.md").read_text() == "# Spec: x\n\nApproved.\n"

    # --- the checks ---

    def test_a_merged_feature_with_its_spec_passes_every_check(self):
        self.assertEqual(self.problems(), [])

    def test_a_remote_branch_at_the_merged_commit_passes(self):
        self.assertEqual(self.problems(remote=self.head), [])

    def test_no_pull_request_is_a_problem(self):
        self.assertEqual(self.problems(pr=None), ["No pull request is found for `feature/x`."])

    def test_a_pull_request_that_is_not_merged_is_a_problem(self):
        self.pr["state"] = "OPEN"
        self.assertEqual(self.problems(), ["Pull request #18 is open, not merged."])

    def test_a_second_pull_request_of_the_branch_that_is_open_is_a_problem(self):
        self.pr["open"] = [19]
        self.assertEqual(self.problems(), ["Pull request #18 is merged, but `feature/x` has another that is open: #19."])

    def test_a_local_branch_that_moved_on_is_a_problem(self):
        (self.tree / "later.py").write_text("print('later')\n")
        self.git("add", "later.py", root=self.tree)
        self.git("commit", "-q", "-m", "later", root=self.tree)
        found = self.problems()
        self.assertEqual(len(found), 1)
        self.assertIn("holds work that is not on `dev`", found[0])

    def test_a_remote_branch_at_another_commit_is_a_problem(self):
        found = self.problems(remote="d" * 40)
        self.assertEqual(len(found), 1)
        self.assertIn("The remote branch `feature/x` points at ddddddd", found[0])

    def test_a_change_that_is_not_committed_is_a_problem(self):
        (self.tree / "feature.py").write_text("print('changed')\n")
        (self.tree / "new.py").write_text("print('new')\n")
        self.assertEqual(self.problems(), ["The worktree holds files that are not in a commit: feature.py, new.py."])

    def test_each_of_the_six_checks_has_a_result(self):
        self.assertEqual(tool.checked(self.main, self.tree, "x", BRANCH, self.pr, None), [""] * 6)
        self.assertEqual(len(tool.CHECKS), 6)
        (self.tree / "new.py").write_text("print('new')\n")
        self.assertEqual([bool(problem) for problem in tool.checked(self.main, self.tree, "x", BRANCH, self.pr, None)], [False, False, False, True, False, False])

    # --- the protected branches, and the base ---

    def test_a_protected_branch_is_refused_by_name(self):
        for branch in ("dev", "main"):
            self.assertEqual(tool.problems(self.main, self.tree, "x", branch, self.pr, None), [f"`{branch}` is never removed by a hand-back."])

    def test_a_pull_request_merged_into_another_branch_is_a_problem(self):
        self.pr["baseRefName"] = "feature/other"
        self.assertEqual(self.problems(), ["Pull request #18 merged into `feature/other`, not `dev`."])

    # --- ignored files ---

    def ignored(self, name, text="kept\n", root=None):
        path = (root or self.tree) / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text)
        return path

    def test_ignored_files_that_a_build_makes_again_are_not_listed(self):
        self.ignored("frontend/node_modules/a/.env.local")
        self.ignored("tools/__pycache__/a.pyc")
        self.assertEqual(tool.ignored_files(self.tree), [])
        self.assertEqual(self.problems(), [])

    def test_a_settings_file_inside_a_remade_package_folder_is_not_kept(self):
        self.git("config", "core.ignorecase", "true")
        for name in ("node_modules/.env", ".venv/.env.prod", "frontend/node_modules/a/.env.local", "NODE_MODULES/.ENV"):
            self.ignored(name, "made-up package file\n")
        self.hand_back()
        self.assertFalse((self.main / ".worktrees" / ".kept").exists())
        self.assertFalse(self.tree.exists())

    def test_a_file_of_the_kept_kind_is_kept_in_a_folder_a_build_makes_again(self):
        names = (".env.d/.venv/p", ".env.d/test-results/p", "originals/test-results/p.jpg", "originals/.DS_Store", "test-results/.env.local", "web_build/.env")
        for name in names:
            self.ignored(name, "made-up settings\n")
        self.hand_back()
        for name in names:
            self.assertEqual(self.kept(name).read_text(), "made-up settings\n")
        self.assertFalse(self.tree.exists())

    def test_a_kept_file_in_another_case_is_kept_when_the_repo_ignores_case(self):
        self.git("config", "core.ignorecase", "true")
        names = (".ENV.local", ".Env.d/prod", "backend/.ENV", "Originals/house.jpg")
        for name in names:
            self.ignored(name, "made-up settings\n")
        self.hand_back()
        for name in names:
            self.assertEqual(self.kept(name).read_text(), "made-up settings\n")
        self.assertFalse(self.tree.exists())

    def test_another_case_is_not_the_kept_kind_when_the_repo_minds_case(self):
        self.git("config", "core.ignorecase", "false")
        with (self.main / ".git" / "info" / "exclude").open("a") as exclude:
            exclude.write(".ENV.other\n")
        self.ignored(".ENV.other")
        self.assertNotIn("Keep `.ENV.other` in `.worktrees/.kept/x/.ENV.other`.", self.hand_back(dry_run=True))

    def test_a_recording_stops_the_hand_back_and_stays(self):
        kept = self.ignored("demo/phone.mp4")
        with self.assertRaises(tool.Refused) as stopped:
            self.hand_back()
        self.assertIn("demo/phone.mp4 (a recording)", stopped.exception.problems[0])
        self.assertTrue(kept.exists() and self.untouched())

    def test_a_recording_in_a_folder_a_build_makes_again_stops_the_hand_back(self):
        self.ignored("test-results/demo.mp4")
        self.assertIn("test-results/demo.mp4 (a recording)", self.problems()[0])

    def test_a_file_in_data_in_another_case_stops_the_hand_back_when_the_repo_ignores_case(self):
        self.git("config", "core.ignorecase", "true")
        kept = self.ignored("Data/guests.csv")
        with self.assertRaises(tool.Refused) as stopped:
            self.hand_back()
        self.assertIn("Data/guests.csv (in data/)", stopped.exception.problems[0])
        self.assertTrue(kept.exists() and self.untouched())

    def test_a_file_in_data_stops_the_hand_back_in_a_folder_a_build_makes_again(self):
        self.ignored("test-results/data/guests.csv")
        self.assertIn("test-results/data/guests.csv (in data/)", self.problems()[0])

    def test_a_packages_own_data_folder_goes_with_the_worktree(self):
        self.git("config", "core.ignorecase", "true")
        self.ignored("node_modules/a/data/table.json")
        self.ignored("frontend/node_modules/a/Data/table.json")
        self.hand_back()
        self.assertFalse(self.tree.exists())

    def test_a_file_in_data_stops_the_hand_back(self):
        self.ignored("data/guests.csv")
        self.assertIn("data/guests.csv (in data/)", self.problems()[0])

    def kept(self, name):
        return self.main / ".worktrees" / ".kept" / "x" / name

    def mode(self, path):
        return stat.S_IMODE(path.stat().st_mode)

    def test_a_differing_settings_file_is_kept_private_and_the_worktree_goes(self):
        self.origin()
        self.ignored("backend/.env.local", "DATABASE_URL=sesame-open\n")
        self.ignored("backend/.env.local", "DATABASE_URL=other-value\n", root=self.main)
        self.assertEqual(self.problems(), [])
        code, said = self.run_command()
        self.assertEqual(code, 0, said)
        kept = self.kept("backend/.env.local")
        self.assertEqual(kept.read_text(), "DATABASE_URL=sesame-open\n")
        self.assertEqual(self.mode(kept), 0o600)
        for folder in (kept.parent, self.kept(""), self.main / ".worktrees" / ".kept"):
            self.assertEqual(self.mode(folder), 0o700, folder)
        self.assertFalse(self.tree.exists())
        self.assertEqual(said.count(".worktrees/.kept/x/backend/.env.local"), 1)
        self.assertNotIn("sesame", said)
        self.assertNotIn("DATABASE_URL", said)

    def test_a_settings_file_with_any_other_line_is_kept(self):
        for text in ("INVITE_CODE=one\nDATABASE_URL=two\n", "INVITE_CODE=one\nnot a setting\n", "INVITE_CODE=one\n# DATABASE_URL=two\n", "COOKIE_SECRET=one\n", "CRON_SECRET=one\n", "DATABASE_URL=one\n"):
            with self.subTest(text):
                self.ignored("backend/.env.local", text)
                self.assertIn("Keep `backend/.env.local` in `.worktrees/.kept/x/backend/.env.local`.", self.hand_back(dry_run=True))

    def test_a_setup_name_with_a_value_that_is_not_one_plain_token_is_kept(self):
        for text in ("INVITE_CODE=a DATABASE_URL=postgres://u:p@h/d\n", "INVITE_CODE=postgres://u:p@h/d\n", "HOST_CODE=one two\n", "INVITE_CODE=\n", "INVITE_CODE=a/b\n", "INVITE_CODE=a:b\n", "INVITE_CODE=a@b\n", "INVITE_CODE=p\u00e4ss\n"):
            with self.subTest(text):
                self.ignored("backend/.env.local", text)
                self.assertIn("Keep `backend/.env.local` in `.worktrees/.kept/x/backend/.env.local`.", self.hand_back(dry_run=True))

    def test_only_the_file_of_the_worktree_setup_can_go_with_the_setup_names(self):
        for name in (".env.production", "backend/.env.production", ".env.local", "frontend/.env.local", "other/backend/.env.local"):
            with self.subTest(name):
                self.ignored(name, "INVITE_CODE=one\nHOST_CODE=two\n")
                self.assertIn(f"Keep `{name}` in `.worktrees/.kept/x/{name}`.", self.hand_back(dry_run=True))
                (self.tree / name).unlink()

    def test_a_setup_line_with_spaces_around_it_is_still_a_setup_line(self):
        self.ignored("backend/.env.local", "  INVITE_CODE=one  \n   \n")
        self.assertNotIn("Keep `backend/.env.local` in `.worktrees/.kept/x/backend/.env.local`.", self.hand_back(dry_run=True))

    def test_a_file_in_a_settings_folder_is_kept_and_the_worktree_goes(self):
        names = (".env.d/prod.txt", "backend/.envs/live")
        for name in names:
            self.ignored(name, "made-up settings\n")
        self.hand_back()
        for name in names:
            self.assertEqual(self.kept(name).read_text(), "made-up settings\n")
            self.assertEqual(self.mode(self.kept(name)), 0o600)
        self.assertFalse(self.tree.exists())

    def test_a_dry_run_says_what_it_would_keep_and_copies_nothing(self):
        self.origin()
        self.ignored(".env.local", "DATABASE_URL=sesame-open\n")
        code, said = self.run_command("--dry-run")
        self.assertEqual(code, 0, said)
        self.assertIn("Keep `.env.local` in `.worktrees/.kept/x/.env.local`.", said)
        self.assertNotIn("sesame", said)
        self.assertFalse((self.main / ".worktrees" / ".kept").exists())
        self.assertTrue(self.untouched())

    def test_a_dry_run_lists_a_kept_file_apart_from_the_files_that_go(self):
        self.origin()
        self.ignored(".env.prod", "DATABASE_URL=made-up\n")
        self.ignored("local-notes.txt")
        code, said = self.run_command("--dry-run")
        self.assertEqual(code, 0, said)
        self.assertIn("Ignored files that go with the worktree: local-notes.txt\n", said)
        self.assertIn("- Keep `.env.prod` in `.worktrees/.kept/x/.env.prod`.", said)

    def test_a_settings_file_the_same_as_the_main_checkouts_is_not_kept(self):
        self.origin()
        self.ignored(".env.local", "DATABASE_URL=one\n")
        self.ignored(".env.local", "DATABASE_URL=one\n", root=self.main)
        code, said = self.run_command()
        self.assertEqual(code, 0, said)
        self.assertFalse((self.main / ".worktrees" / ".kept").exists())

    def test_a_settings_file_from_the_worktree_setup_is_named_in_both_runs_and_not_kept(self):
        self.origin()
        self.ignored("backend/.env.local", "INVITE_CODE=throwaway-one\n\nexport HOST_CODE=throwaway-two\n")
        code, said = self.run_command("--dry-run")
        self.assertEqual(code, 0, said)
        self.assertIn("Ignored files that go with the worktree: backend/.env.local", said)
        self.assertNotIn("throwaway", said)
        code, said = self.run_command()
        self.assertEqual(code, 0, said)
        self.assertEqual(said.count("Ignored files that go with the worktree: backend/.env.local\n"), 1)
        self.assertNotIn("throwaway", said)
        self.assertFalse((self.main / ".worktrees" / ".kept").exists())
        self.assertFalse(self.tree.exists())

    def test_a_folder_that_exists_is_tightened_to_private(self):
        self.ignored("backend/.env.local", "DATABASE_URL=made-up\n")
        self.kept("backend").mkdir(parents=True)
        folders = (self.main / ".worktrees" / ".kept", self.kept(""), self.kept("backend"))
        for folder in folders:
            folder.chmod(0o755)
        self.hand_back()
        for folder in folders:
            self.assertEqual(self.mode(folder), 0o700, folder)

    def test_a_write_that_fails_leaves_no_temporary_file(self):
        self.ignored(".env.local", "DATABASE_URL=made-up\n")
        with mock.patch.object(tool.os, "replace", side_effect=PermissionError), self.assertRaises(tool.Refused):
            self.hand_back()
        self.assertEqual(list(self.kept("").iterdir()), [])
        self.assertTrue(self.untouched())

    def test_a_failed_copy_prints_the_type_of_the_error_and_not_its_text(self):
        self.origin()
        self.ignored(".env.local", "DATABASE_URL=made-up\n")
        with mock.patch.object(tool.os, "replace", side_effect=PermissionError("sesame-in-the-error")):
            code, said = self.run_command()
        self.assertEqual(code, 1)
        self.assertIn("(PermissionError)", said)
        self.assertNotIn("sesame", said)

    def test_a_link_in_the_kept_folders_refuses_and_writes_nothing_through_it(self):
        outside = self.main.parent / "outside"
        outside.mkdir()
        outside.chmod(0o755)
        self.ignored("backend/.env.prod", "DATABASE_URL=made-up\n")
        for link in (self.main / ".worktrees" / ".kept", self.kept(""), self.kept("backend")):
            with self.subTest(link.name):
                link.parent.mkdir(parents=True, exist_ok=True)
                link.symlink_to(outside, target_is_directory=True)
                for run in (self.hand_back, lambda: tool.keep(self.main, self.tree, "x", ["backend/.env.prod"])):
                    with self.assertRaises(tool.Refused) as stopped:
                        run()
                    self.assertIn(f"`{link.relative_to(self.main)}` is a link", stopped.exception.problems[0])
                self.assertEqual(list(outside.iterdir()), [])
                self.assertEqual(self.mode(outside), 0o755)
                self.assertTrue(self.untouched())
                link.unlink()

    def test_a_worktrees_folder_that_is_a_link_refuses(self):
        real = self.main / ".worktrees-real"
        (self.main / ".worktrees").rename(real)
        (self.main / ".worktrees").symlink_to(real, target_is_directory=True)
        self.ignored(".env.prod", "DATABASE_URL=made-up\n")
        with self.assertRaises(tool.Refused) as stopped:
            self.hand_back()
        self.assertIn("`.worktrees` is a link", stopped.exception.problems[0])
        self.assertFalse((real / ".kept").exists())
        self.assertTrue(self.untouched())

    def test_a_dry_run_says_a_real_run_would_refuse_on_an_earlier_kept_file(self):
        self.origin()
        self.ignored(".env.local", "DATABASE_URL=new\n")
        self.kept("").mkdir(parents=True)
        self.kept(".env.local").write_text("DATABASE_URL=earlier\n")
        code, said = self.run_command("--dry-run")
        self.assertEqual(code, 1)
        self.assertIn("FAIL  No ignored file in the worktree would be lost.", said)
        self.assertIn(".env.local cannot be kept", said)
        self.assertNotIn("These steps would run:", said)
        self.assertNotIn("DATABASE_URL", said)

    def test_a_dry_run_says_a_real_run_would_refuse_on_a_folder_at_the_kept_path(self):
        self.ignored(".env.local", "DATABASE_URL=new\n")
        self.kept(".env.local").mkdir(parents=True)
        with self.assertRaises(tool.Refused) as stopped:
            self.hand_back(dry_run=True)
        self.assertIn(".env.local cannot be kept", stopped.exception.problems[0])
        self.assertIn("(IsADirectoryError)", stopped.exception.problems[0])

    def test_a_copy_that_fails_keeps_the_worktree(self):
        self.origin()
        self.ignored(".env.local", "DATABASE_URL=sesame-open\n")
        (self.main / ".worktrees" / ".kept").write_text("a file in the way\n")
        code, said = self.run_command()
        self.assertEqual(code, 1)
        self.assertIn(".env.local could not be kept", said)
        self.assertNotIn("sesame", said)
        self.assertEqual((self.tree / ".env.local").read_text(), "DATABASE_URL=sesame-open\n")
        self.assertTrue(self.untouched())

    def test_an_earlier_kept_file_with_other_bytes_is_never_replaced(self):
        self.ignored(".env.local", "DATABASE_URL=new\n")
        self.kept("").mkdir(parents=True)
        self.kept(".env.local").write_text("DATABASE_URL=earlier\n")
        with self.assertRaises(tool.Refused) as stopped:
            self.hand_back()
        self.assertIn(".env.local cannot be kept", stopped.exception.problems[0])
        self.assertEqual(self.kept(".env.local").read_text(), "DATABASE_URL=earlier\n")
        self.assertTrue(self.untouched())
        with self.assertRaises(tool.Refused):
            tool.keep(self.main, self.tree, "x", [".env.local"])
        self.assertEqual(self.kept(".env.local").read_text(), "DATABASE_URL=earlier\n")

    def test_a_hand_back_run_again_after_a_keep_passes(self):
        self.ignored(".env.local", "DATABASE_URL=one\n")
        self.git("worktree", "lock", str(self.tree))
        with self.assertRaises(tool.Refused):
            self.hand_back()
        self.git("worktree", "unlock", str(self.tree))
        self.hand_back()
        self.assertEqual(self.kept(".env.local").read_text(), "DATABASE_URL=one\n")
        self.assertFalse(self.tree.exists())

    def test_a_broken_link_stops_the_hand_back_with_a_plain_message(self):
        self.origin()
        self.ignored(".env.local", "DATABASE_URL=one\n", root=self.main)
        (self.tree / ".env.local").symlink_to(self.main.parent / "no-such-file")
        (self.tree / "originals").mkdir()
        (self.tree / "originals" / "house.jpg").symlink_to(self.main.parent / "no-such-file")
        code, said = self.run_command("--dry-run")
        self.assertEqual(code, 1)
        self.assertIn(".env.local (a broken link, or a file that cannot be read)", said)
        self.assertIn("originals/house.jpg (a broken link, or a file that cannot be read)", said)
        self.assertTrue(self.untouched())

    def test_an_original_is_kept_unless_the_main_checkout_holds_the_same(self):
        self.ignored("originals/house.jpg", "a photo\n")
        self.assertEqual(self.problems(), [])
        self.assertIn("Keep `originals/house.jpg` in `.worktrees/.kept/x/originals/house.jpg`.", self.hand_back(dry_run=True))
        self.ignored("originals/house.jpg", "a photo\n", root=self.main)
        self.assertEqual(self.hand_back(dry_run=True)[0][:5], "Write")
        self.hand_back()
        self.assertFalse((self.main / ".worktrees" / ".kept").exists())

    def test_an_originals_folder_below_the_top_is_kept(self):
        self.ignored("backend/originals/house.jpg", "a photo\n")
        self.hand_back()
        self.assertEqual(self.kept("backend/originals/house.jpg").read_text(), "a photo\n")

    def test_a_dry_run_and_a_real_run_name_the_other_ignored_files_before_the_removal(self):
        self.origin()
        self.ignored("local-notes.txt")
        code, said = self.run_command("--dry-run")
        self.assertEqual(code, 0, said)
        self.assertIn("Ignored files that go with the worktree: local-notes.txt", said)
        self.assertTrue(self.untouched())
        code, said = self.run_command()
        self.assertEqual(code, 0, said)
        self.assertLess(said.index("local-notes.txt"), said.index("Done:"))
        self.assertFalse(self.tree.exists())

    def test_a_dry_run_says_what_stopped_it(self):
        self.origin()
        self.ignored("demo/phone.mp4")
        code, said = self.run_command("--dry-run")
        self.assertEqual(code, 1)
        self.assertIn("FAIL  No ignored file in the worktree would be lost.", said)
        self.assertIn("demo/phone.mp4 (a recording)", said)
        self.assertNotIn("go with the worktree", said)
        self.assertTrue(self.untouched())

    # --- the remote ---

    def test_the_remote_branch_is_read_from_the_remote(self):
        self.origin()
        self.assertEqual(tool.remote_commit(self.main, BRANCH), self.head)
        self.assertIsNone(tool.remote_commit(self.main, "feature/none"))

    def test_a_remote_that_does_not_answer_stops_the_hand_back(self):
        self.git("remote", "add", "origin", str(self.main.parent / "no-such-remote.git"))
        with self.assertRaises(tool.Refused) as stopped:
            tool.remote_commit(self.main, BRANCH)
        self.assertIn("The remote did not answer", stopped.exception.problems[0])

    def test_a_remote_branch_at_the_merged_commit_is_deleted(self):
        bare = self.origin()
        self.hand_back(remote=self.head)
        self.assertIsNone(tool.remote_commit(self.main, BRANCH))
        self.assertEqual(subprocess.run(["git", "-C", str(bare), "branch", "--list", BRANCH], capture_output=True, text=True, check=True).stdout, "")

    def test_a_remote_branch_that_moved_after_the_check_is_not_deleted(self):
        bare = self.origin()
        other = self.git("rev-parse", "dev")
        subprocess.run(["git", "-C", str(bare), "update-ref", f"refs/heads/{BRANCH}", other], check=True)  # a push from elsewhere, after the check
        with self.assertRaises(tool.Refused) as stopped:
            self.hand_back(remote=self.head)
        self.assertIn("was not deleted", stopped.exception.problems[0])
        self.assertEqual(tool.remote_commit(self.main, BRANCH), other)

    def test_the_specs_of_other_features_are_not_a_problem(self):
        (self.specs / "2026-10-06-y.md").write_text("# Spec: y\n")
        (self.specs / "2026-10-06-big-x.md").write_text("# Spec: big x\n")
        self.assertEqual(self.problems(), [])

    def test_two_specs_for_the_feature_are_a_problem(self):
        (self.specs / "2026-10-07-x.md").write_text("# Spec: x, again\n")
        self.assertEqual(self.problems(), ["The notes hold 2 specs for `x` in `memory-bank/notes/specs/`. One feature has one spec."])

    def test_no_spec_is_said_in_one_line_and_the_hand_back_goes_on(self):
        self.origin()
        (self.specs / "2026-10-06-x.md").unlink()
        code, said = self.run_command("--dry-run")
        self.assertEqual(code, 0, said)
        self.assertEqual(said.count(NO_SPEC), 1)
        self.assertTrue(self.tree.exists())
        code, said = self.run_command()
        self.assertEqual(code, 0, said)
        self.assertEqual(said.count(NO_SPEC), 1)
        self.assertFalse(self.tree.exists())
        self.assertEqual(self.git("branch", "--list", BRANCH), "")
        self.assertEqual([path.name for path in self.specs.iterdir()], ["2026-10-01-older.md"])

    def test_no_spec_does_not_pass_the_other_checks(self):
        (self.specs / "2026-10-06-x.md").unlink()
        (self.tree / "new.py").write_text("print('new')\n")
        with self.assertRaises(tool.Refused) as stopped:
            self.hand_back()
        self.assertEqual(stopped.exception.problems, ["The worktree holds files that are not in a commit: new.py."])
        self.assertTrue((self.tree / "feature.py").is_file())

    def test_no_spec_still_keeps_a_settings_file(self):
        (self.specs / "2026-10-06-x.md").unlink()
        self.ignored(".env.prod", "DATABASE_URL=made-up\n")
        self.hand_back()
        self.assertEqual(self.kept(".env.prod").read_text(), "DATABASE_URL=made-up\n")
        self.assertFalse(self.tree.exists())

    def test_no_spec_and_a_pull_request_that_is_not_merged_is_refused(self):
        (self.specs / "2026-10-06-x.md").unlink()
        self.pr["state"] = "OPEN"
        with self.assertRaises(tool.Refused) as stopped:
            self.hand_back()
        self.assertEqual(stopped.exception.problems, ["Pull request #18 is open, not merged."])
        self.assertTrue((self.tree / "feature.py").is_file())
        self.assertTrue(self.git("branch", "--list", BRANCH))

    def assert_unreadable_notes_stop_it(self):
        code, said = self.run_command()
        self.assertEqual(code, 1, said)
        self.assertIn("so it is not known whether `x` has a spec", said)
        self.assertNotIn(NO_SPEC, said)
        self.assertTrue((self.tree / "feature.py").is_file())
        self.assertTrue(self.git("branch", "--list", BRANCH))

    def test_notes_with_no_link_stop_the_hand_back(self):
        self.origin()
        (self.main / "memory-bank").unlink()
        self.assert_unreadable_notes_stop_it()

    def test_a_notes_folder_that_is_gone_stops_the_hand_back(self):
        self.origin()
        (self.specs / "2026-10-06-x.md").unlink()
        (self.specs / "2026-10-01-older.md").unlink()
        self.specs.rmdir()
        self.assert_unreadable_notes_stop_it()

    def test_a_notes_folder_that_cannot_be_read_stops_the_hand_back(self):
        self.origin()
        self.addCleanup(self.specs.chmod, 0o755)
        self.specs.chmod(0o000)
        self.assert_unreadable_notes_stop_it()

    def test_a_slug_that_is_not_one_clean_name_is_refused(self):
        self.origin()
        for slug in ("x/", "./x", "x/.", "..", ".", "", ".worktrees/x"):
            with self.subTest(slug):
                code, said = self.run_command(slug=slug)
                self.assertEqual(code, 2, said)
                self.assertIn("one clean name", said)
                self.assertTrue(self.untouched())

    def test_no_spec_and_a_worktree_that_git_will_not_remove_is_refused(self):
        (self.specs / "2026-10-06-x.md").unlink()
        self.git("worktree", "lock", str(self.tree))
        with self.assertRaises(tool.Refused) as stopped:
            self.hand_back()
        self.assertEqual(stopped.exception.problems, [f"Git refused to remove the worktree `{self.tree}`. Nothing was removed. Try `git worktree remove` there to see why."])

    def no_spec_with_a_refused_step(self, step):
        (self.specs / "2026-10-06-x.md").unlink()
        real = tool.git

        def git(root, *args):
            return None if args[0] == step else real(root, *args)

        with mock.patch.object(tool, "git", git), self.assertRaises(tool.Refused) as stopped:
            self.hand_back(remote=self.head)
        return stopped.exception.problems[0]

    def test_no_spec_and_a_refused_branch_delete_never_claims_a_line_was_written(self):
        said = self.no_spec_with_a_refused_step("branch")
        self.assertIn("git refused to delete the local branch", said)
        self.assertNotIn("The spec has its line", said)

    def test_no_spec_and_a_refused_remote_delete_never_claims_a_line_was_written(self):
        said = self.no_spec_with_a_refused_step("push")
        self.assertIn("was not deleted", said)
        self.assertNotIn("The spec has its line", said)

    def test_no_worktree_for_the_branch_is_a_problem(self):
        self.assertEqual(tool.problems(self.main, None, "gone", "feature/gone", self.pr, None), ["No worktree has `feature/gone` checked out."])

    def test_the_worktree_is_found_by_its_branch_wherever_it_is(self):
        beside = self.main.parent / "repo-beside"
        self.git("worktree", "add", "-q", str(beside), "-b", "feature/beside")
        self.assertEqual(tool.worktree_of(self.main, "feature/beside"), beside)
        self.assertEqual(tool.worktree_of(self.main, BRANCH), self.tree)
        self.assertIsNone(tool.worktree_of(self.main, "feature/none"))
        # Without a worktree at `.worktrees/<slug>`, the name stays `feature/<slug>`.
        self.assertEqual(tool.branch_of(self.main, "beside"), "feature/beside")
        self.assertEqual(tool.branch_of(self.main, "none"), "feature/none")
        self.assertEqual(tool.main_checkout(self.tree), self.main)

    # --- what it does ---

    def test_a_failed_check_changes_nothing(self):
        (self.tree / "new.py").write_text("print('new')\n")
        with self.assertRaises(tool.Refused) as stopped:
            self.hand_back()
        self.assertEqual(stopped.exception.problems, ["The worktree holds files that are not in a commit: new.py."])
        self.assertTrue(self.untouched())

    def test_a_dry_run_changes_nothing_and_says_what_it_would_do(self):
        steps = self.hand_back(dry_run=True)
        self.assertTrue(self.untouched())
        self.assertEqual(len(steps), 6)
        self.assertIn("2026-10-06-x.md", steps[0])

    def test_the_hand_back_files_the_spec_and_removes_the_worktree_and_the_branch(self):
        self.hand_back()
        filed = (self.specs / "2026-10-06-x.md").read_text()
        self.assertEqual(
            filed,
            "# Spec: x\n\n**Landed 2026-10-06** on `dev`: `ccccccc` (pull request #18). Changed after approval: nothing. This file is frozen from here.\n\nApproved.\n",
        )
        self.assertFalse(self.tree.exists())
        self.assertEqual(self.git("branch", "--list", BRANCH), "")
        self.assertEqual(tool.worktree_of(self.main, BRANCH), None)
        self.assertEqual((self.specs / "2026-10-01-older.md").read_text(), "# Spec: older\n\nLanded long ago.\n")

    def test_a_worktree_that_git_will_not_remove_leaves_the_spec_as_it_was(self):
        self.git("worktree", "lock", str(self.tree))
        with self.assertRaises(tool.Refused) as stopped:
            self.hand_back()
        self.assertIn("Git refused to remove the worktree", stopped.exception.problems[0])
        self.assertTrue(self.untouched())

    def test_a_spec_changed_after_it_was_read_is_not_written_and_nothing_is_removed(self):
        # The spec is shared: another session can write it between the read and the landed line.
        spec, real = self.specs / "2026-10-06-x.md", tool.landed

        def landed(*args):
            spec.write_text("# Spec: x\n\nApproved. A note from another session.\n")
            return real(*args)

        with mock.patch.object(tool, "landed", landed), self.assertRaises(tool.Refused) as stopped:
            self.hand_back()
        self.assertIn("changed while the hand-back ran", stopped.exception.problems[0])
        self.assertEqual(spec.read_text(), "# Spec: x\n\nApproved. A note from another session.\n")
        self.assertTrue((self.tree / "feature.py").is_file())
        self.assertTrue(self.git("branch", "--list", BRANCH))

    def test_a_spec_changed_while_the_removal_fails_keeps_that_change(self):
        # The spec is shared: another session can write it between the landed line and the rollback.
        spec, real = self.specs / "2026-10-06-x.md", tool.git

        def git(root, *args):
            if args[:2] == ("worktree", "remove"):
                spec.write_text("# Spec: x\n\nApproved. A note from another session.\n")
                return None
            return real(root, *args)

        with mock.patch.object(tool, "git", git), self.assertRaises(tool.Refused) as stopped:
            self.hand_back()
        self.assertEqual(spec.read_text(), "# Spec: x\n\nApproved. A note from another session.\n")
        self.assertIn("changed since", stopped.exception.problems[0])

    def run_command(self, *args, slug="x"):
        said = io.StringIO()
        with mock.patch.object(tool, "ROOT", self.main), mock.patch.object(tool, "pull_request", return_value=self.pr), contextlib.redirect_stdout(said):
            code = tool.main([slug, "--changed", "nothing", *args])
        return code, said.getvalue()

    def test_the_command_prints_the_result_of_each_check(self):
        self.origin()
        code, said = self.run_command("--dry-run")
        self.assertEqual((code, said.count("ok    ")), (0, 6))
        self.assertIn("These steps would run:", said)
        self.assertTrue(self.untouched())
        (self.tree / "new.py").write_text("print('new')\n")
        code, said = self.run_command()
        self.assertEqual((code, said.count("ok    ")), (1, 5))
        self.assertIn("FAIL  The worktree holds nothing that is not committed.", said)
        self.assertIn("- The worktree holds files that are not in a commit: new.py.", said)
        self.assertTrue(self.untouched())

    def test_the_command_hands_back_a_worktree_whose_branch_has_another_name(self):
        tree = self.main / ".worktrees" / "real"
        branch = "cursor/real-9c78"
        self.git("worktree", "add", "-q", str(tree), "-b", branch)
        spec = self.specs / "2026-10-06-real.md"
        spec.write_text("# Spec: real\n\nApproved.\n")
        pr = {**self.pr, "headRefOid": self.git("rev-parse", "HEAD", root=tree)}
        said = io.StringIO()
        with mock.patch.object(tool, "ROOT", self.main), mock.patch.object(tool, "pull_request", return_value=pr) as asked, contextlib.redirect_stdout(said):
            self.origin()
            code = tool.main(["real", "--changed", "nothing"])
        self.assertEqual(code, 0, said.getvalue())
        asked.assert_called_once_with(self.main, branch)
        self.assertFalse(tree.exists())
        self.assertEqual(self.git("branch", "--list", branch), "")
        self.assertIn("**Landed", spec.read_text())

    def test_the_command_wants_the_words_of_what_changed(self):
        with contextlib.redirect_stderr(io.StringIO()), self.assertRaises(SystemExit):
            tool.main(["x"])


class InsideTheRepoTest(unittest.TestCase):
    """A worktree in `.worktrees/` is out of the way of the main checkout's own checks."""

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.main = Path(tmp.name).resolve()
        git = ["git", "-C", str(self.main), "-c", "user.name=t", "-c", "user.email=t@example.com"]
        subprocess.run([*git, "init", "-q", "-b", "dev"], check=True)
        (self.main / ".gitignore").write_text((ROOT / ".gitignore").read_text())
        subprocess.run([*git, "add", "."], check=True)
        subprocess.run([*git, "commit", "-q", "-m", "one"], check=True)
        subprocess.run([*git, "worktree", "add", "-q", ".worktrees/x", "-b", "feature/x"], check=True)
        tests = self.main / ".worktrees" / "x" / "tests"
        tests.mkdir()
        (tests / "__init__.py").write_text("")
        (tests / "test_never.py").write_text("import os\nimport unittest\n\n\nclass T(unittest.TestCase):\n    def test_never(self):\n        self.fail()\n")

    def test_git_ignores_the_folder_by_the_tracked_rule(self):
        done = subprocess.run(["git", "-C", str(ROOT), "check-ignore", "-v", ".worktrees/x"], capture_output=True, text=True, check=False)
        self.assertTrue(done.stdout.startswith(".gitignore:"), done.stdout or "`.worktrees/` is not in .gitignore")

    def test_the_push_check_does_not_count_a_worktrees_files(self):
        self.assertEqual(push_check.not_committed(self.main), [])

    def test_the_python_linter_does_not_read_a_worktrees_files(self):
        done = subprocess.run([sys.executable, "-m", "ruff", "check", "."], cwd=self.main, capture_output=True, text=True, check=False)
        self.assertEqual(done.returncode, 0, done.stdout)

    def test_the_unit_tests_do_not_find_a_worktrees_tests(self):
        done = subprocess.run([sys.executable, "-m", "unittest"], cwd=self.main, capture_output=True, text=True, check=False)
        self.assertIn("Ran 0 tests", done.stderr)


class DropDatabasesTest(unittest.TestCase):
    """A stand-in `dropdb` on the PATH writes what it was given."""

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.tmp = Path(tmp.name)
        self.script = self.tmp / "dropdb"

    def drop(self, script):
        self.script.write_text(f"#!/bin/sh\n{script}\n")
        self.script.chmod(self.script.stat().st_mode | stat.S_IXUSR)
        settings = {"PATH": f"{self.tmp}:/usr/bin:/bin", "PGHOST": "db.example.test", "PGPORT": "6543", "PGSERVICE": "somewhere"}
        said = io.StringIO()
        with mock.patch.dict("os.environ", settings), contextlib.redirect_stdout(said):
            tool.drop_databases(["one", "two"])
        return said.getvalue()

    def test_it_drops_each_one_on_this_machine_only(self):
        log = self.tmp / "log"
        said = self.drop(f'echo "$* host=$PGHOST port=$PGPORT service=$PGSERVICE" >> {log}')
        self.assertEqual(log.read_text().splitlines(), ["--no-password --if-exists one host= port= service=", "--no-password --if-exists two host= port= service="])
        self.assertEqual(said, "")

    def test_a_refusal_says_what_stays_and_how_to_remove_it(self):
        said = self.drop("exit 1")
        self.assertIn("dropdb one", said)
        self.assertIn("dropdb two", said)

    def test_no_dropdb_on_the_machine_only_says_so(self):
        self.script.write_text("")
        settings = {"PATH": str(self.tmp / "empty")}
        said = io.StringIO()
        with mock.patch.dict("os.environ", settings), contextlib.redirect_stdout(said):
            tool.drop_databases(["one"])
        self.assertIn("dropdb one", said.getvalue())


if __name__ == "__main__":
    unittest.main()
