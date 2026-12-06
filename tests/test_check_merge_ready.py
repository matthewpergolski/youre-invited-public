"""A pull request is ready to merge only when it is open, not a draft, and its checks ran, and passed, at its head."""

import contextlib
import io
import json
import re
import unittest

from tools import check_merge_ready as tool

HEAD = "a" * 40
STACK = "stack checks"


def row(name, conclusion="SUCCESS", workflow="checks", started="2026-12-01T10:00:00Z", status="COMPLETED"):
    return {"__typename": "CheckRun", "name": name, "workflowName": workflow, "status": status, "conclusion": conclusion, "startedAt": started}


def pr(*rows, draft=False, head=HEAD, files=("docs/notes.md",), changed_files=None, state="OPEN"):
    return {
        "isDraft": draft,
        "state": state,
        "headRefOid": head,
        "statusCheckRollup": list(rows),
        "files": [{"path": path} for path in files],
        "changedFiles": len(files) if changed_files is None else changed_files,
    }


GREEN = pr(row("checks"), row("changed", workflow=STACK), row("backend", workflow=STACK), row("frontend", "SKIPPED", workflow=STACK), files=("backend/events/models.py",))


class MergeReadyTest(unittest.TestCase):
    def test_a_ready_pull_request_whose_checks_passed_at_its_head_is_ready(self):
        self.assertEqual(tool.problems(GREEN), [])

    def test_a_draft_is_not_ready_even_when_each_row_passes(self):
        self.assertTrue(tool.problems({**GREEN, "isDraft": True}))

    def test_a_draft_whose_jobs_were_all_skipped_is_not_ready(self):
        # A skipped row does not fail `gh pr checks`: a draft can look green there.
        skipped = pr(row("checks", "SKIPPED"), row("changed", "SKIPPED", workflow=STACK), draft=True)
        self.assertTrue(tool.problems(skipped))
        self.assertTrue(tool.problems({**skipped, "isDraft": False}), "skipped `checks` never counts as a pass")

    def test_with_no_checks_run_at_the_head_it_is_not_ready(self):
        self.assertTrue(tool.problems(pr()))
        self.assertTrue(tool.problems(pr(row("description"))), "an edit's run does not stand in for `checks`")

    def test_a_failed_cancelled_or_unfinished_row_is_not_ready(self):
        for bad in (row("checks", "FAILURE"), row("checks", "CANCELLED"), row("checks", None, status="IN_PROGRESS"), row("checks", "", status="IN_PROGRESS"), row("changed", "FAILURE", workflow=STACK)):
            with self.subTest(bad=bad):
                self.assertTrue(tool.problems(pr(row("checks", started="2026-12-01T09:00:00Z"), bad)))

    def test_only_a_job_that_a_ready_run_may_skip_can_be_skipped(self):
        self.assertTrue(tool.problems(pr(row("checks"), row("changed", "SKIPPED", workflow=STACK))))
        # An edit made while the PR was a draft leaves a skipped `description`; the ready run checked the body after it.
        self.assertEqual(tool.problems(pr(row("description", "SKIPPED", started="2026-12-01T09:00:00Z"), row("checks"))), [])

    def test_the_latest_run_of_each_job_counts(self):
        older_red = row("description", "FAILURE", started="2026-12-01T09:00:00Z")
        self.assertEqual(tool.problems(pr(older_red, row("checks"), row("description"))), [])
        self.assertTrue(tool.problems(pr(row("description", started="2026-12-01T09:00:00Z"), row("checks"), row("description", "FAILURE"))))

    def test_a_run_that_has_not_started_is_the_latest_and_is_not_ready(self):
        # A queued row has no start time yet. It must not hide behind an older finished run of the same job.
        queued = {"conclusion": "", "status": "QUEUED", "startedAt": None}
        for name in ("description", "checks"):
            with self.subTest(job=name):
                found = tool.problems(pr(row("checks", started="2026-12-01T09:00:00Z"), row(name, started="2026-12-01T10:05:00Z"), {**row(name), **queued}))
                self.assertIn(f"checks / {name}: QUEUED", found)

    def test_a_head_that_moved_from_the_reviewed_commit_is_not_ready(self):
        self.assertEqual(tool.problems(GREEN, head=HEAD), [])
        self.assertTrue(tool.problems(GREEN, head="b" * 40))

    def test_a_merged_or_closed_pull_request_is_not_ready(self):
        self.assertIn("it is merged, not open", tool.problems({**GREEN, "state": "MERGED"}))
        self.assertIn("it is closed, not open", tool.problems({**GREEN, "state": "CLOSED"}))

    def test_the_command_reads_the_pull_request_and_exits_by_the_verdict(self):
        asked = []

        def ask(*args):
            asked.append(args)
            return json.dumps(GREEN)

        with contextlib.redirect_stdout(io.StringIO()) as said:
            self.assertEqual(tool.main(["181", "--head", HEAD], ask=ask), 0)
        self.assertEqual(asked, [("pr", "view", "181", "--json", "isDraft,state,headRefOid,statusCheckRollup,files,changedFiles")])
        self.assertIn(HEAD, said.getvalue())
        with contextlib.redirect_stdout(io.StringIO()) as said:
            self.assertEqual(tool.main(["181", "--head", HEAD], ask=lambda *a: json.dumps({**GREEN, "isDraft": True})), 1)
        self.assertIn("gh pr ready 181", said.getvalue())

    def test_the_command_needs_the_reviewed_commit(self):
        # With no `--head`, a commit pushed after the review would merge unread.
        with contextlib.redirect_stderr(io.StringIO()), self.assertRaises(SystemExit):
            tool.main(["181"], ask=lambda *a: json.dumps(GREEN))


class StackChecksTest(unittest.TestCase):
    """The stack workflow runs only when the pull request changes one of its `paths`, and each side only when its files changed."""

    def test_a_change_to_a_stack_path_needs_a_passed_changed_row(self):
        for path in ("backend/events/models.py", "frontend/src/App.tsx", "tools/check.py", "tools/site_settings.py", "tests/test_site_settings.py", ".github/workflows/stack-checks.yml"):
            with self.subTest(path=path):
                self.assertIn(f"{STACK} / changed did not pass at the head", tool.problems(pr(row("checks"), files=(path,))))

    def test_a_side_that_changed_must_pass(self):
        cases = {
            "backend/events/models.py": {"backend"},
            "frontend/src/App.tsx": {"frontend"},
            "frontend/src/api/schema.ts": {"backend", "frontend"},
            "backend/events/theme_list.py": {"backend", "frontend"},
            "tools/check.py": {"backend", "frontend"},
        }
        for path, sides in cases.items():
            with self.subTest(path=path):
                skipped = pr(row("checks"), row("changed", workflow=STACK), row("backend", "SKIPPED", workflow=STACK), row("frontend", "SKIPPED", workflow=STACK), files=(path,))
                found = tool.problems(skipped)
                for side in ("backend", "frontend"):
                    self.assertEqual(f"{STACK} / {side}: SKIPPED" in found, side in sides, found)
                self.assertTrue(tool.problems(pr(row("checks"), row("changed", workflow=STACK), files=(path,))), "a side with no row did not pass")
                passed = pr(row("checks"), row("changed", workflow=STACK), *(row(side, workflow=STACK) for side in sides), files=(path,))
                self.assertEqual(tool.problems(passed), [])

    def test_with_no_stack_path_changed_no_stack_row_is_expected(self):
        self.assertEqual(tool.problems(pr(row("checks"), files=("docs/notes.md", "tools/check_merge_ready.py"))), [])

    def test_a_double_star_folder_matches_no_folder_too(self):
        # GitHub: `**/README.md` is "A README.md file anywhere in the repository", the root included.
        for path, files in (("**/README.md", ("README.md", "a/b/README.md")), ("docs/**/*.md", ("docs/a.md", "docs/x/a.md"))):
            for name in files:
                with self.subTest(path=path, name=name):
                    rule = (STACK, [path], {"backend": "^"})
                    self.assertIn(f"{STACK} / changed did not pass at the head", tool.problems(pr(row("checks"), files=(name,)), rule=rule))
        self.assertEqual(tool.problems(pr(row("checks"), files=("docs.md", "other/a.md")), rule=(STACK, ["docs/**/*.md"], {"backend": "^"})), [])

    def test_a_path_form_it_does_not_read_stops_the_check(self):
        for path in ("!backend/**", "backend/?.py", "backend/[ab]/**", "backend/"):
            with self.subTest(path=path), self.assertRaises(ValueError):
                tool.problems(pr(row("checks"), files=("backend/a.py",)), rule=(STACK, [path], {"backend": "^"}))

    def test_a_side_the_rule_does_not_read_stops_the_check(self):
        # A side whose rule is in double quotes, or in a variable, would never be required.
        text = tool.STACK_FILE.read_text(encoding="utf-8")
        quoted = re.sub(r"side frontend '([^']*)'", r'side frontend "\1"', text)
        self.assertNotEqual(quoted, text)
        self.assertEqual(set(tool.stack_rule(text)[2]), {"backend", "frontend"})
        with self.assertRaises(ValueError):
            tool.stack_rule(quoted)

    def test_a_cut_short_file_list_counts_as_both_sides_changed(self):
        # `gh` lists at most 100 files. With more, an unseen file may be a stack path.
        found = tool.problems(pr(row("checks"), files=tuple(f"docs/{n}.md" for n in range(100)), changed_files=150))
        for job in ("changed", "backend", "frontend"):
            self.assertIn(f"{STACK} / {job} did not pass at the head", found)


if __name__ == "__main__":
    unittest.main()
