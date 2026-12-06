"""The decision records checker: each malformed record is found, too many records are found, and good ones pass."""

import contextlib
import importlib.util
import io
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest import mock

HERE = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location("check_records", HERE / "tools" / "check_records.py")
check_records = importlib.util.module_from_spec(spec)
spec.loader.exec_module(check_records)


class CheckRecordsTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve() / "repo"
        self.root.mkdir()
        subprocess.run(["git", "init", "-q"], cwd=self.root, check=True)

    def record(self, name, status="Status: Accepted (2026-10-04)", body="## Context\n\n## Decision\n\n## Consequences\n"):
        folder = self.root / "docs" / "decisions"
        folder.mkdir(parents=True, exist_ok=True)
        (folder / name).write_text(f"# A record\n\n{status}\n\n{body}")

    def problems(self):
        return check_records.records(self.root)

    def test_good_decision_records_pass(self):
        self.record("0001-secret-link.md", status="Status: Superseded by 0002")
        self.record("0002-host-login.md")
        self.record("0003-events.md", status="Status: Proposed")
        self.assertEqual(self.problems(), [])

    def test_a_record_with_a_bad_name_status_or_part(self):
        self.record("secret link.md", status="Status: Accepted (the developer)", body="## Context\n\n## Decision\n")
        found = self.problems()
        self.assertEqual(len(found), 3)
        self.assertIn("name it NNNN-short-title.md", found[0])
        self.assertIn("it needs one line", found[1])
        self.assertIn("it has no ## Consequences", found[2])

    def test_a_record_superseded_by_one_that_does_not_exist(self):
        self.record("0001-secret-link.md", status="Status: Superseded by 0009")
        self.assertEqual(self.problems(), ["docs/decisions/0001-secret-link.md: it is superseded by 0009, and no record has that number."])

    def test_a_long_record(self):
        self.record("0001-secret-link.md", body="## Context\n\n## Decision\n\n## Consequences\n" + "- more\n" * 40)
        self.assertIn("the limit is 40", self.problems()[0])

    def file(self, path, tracked=True):
        (self.root / path).parent.mkdir(parents=True, exist_ok=True)
        (self.root / path).write_text("")
        if tracked:
            subprocess.run(["git", "add", path], cwd=self.root, check=True)

    def named(self, *paths):
        self.record("0001-dishes.md", body="## Context\n\n## Decision\n- " + " ".join(f"`{path}`" for path in paths) + "\n\n## Consequences\n")
        return self.problems()

    def test_a_record_that_names_a_file_that_is_gone(self):
        self.file("backend/events/menu.py")
        self.record("0001-dishes.md", body="## Context\n\n## Decision\n- `backend/events/menu.py` and `backend/events/nothing.py`, line `backend/events/gone.py:12`.\n\n## Consequences\n")
        self.assertEqual(
            self.problems(),
            [
                "docs/decisions/0001-dishes.md: it names `backend/events/nothing.py`, and no such file exists. Write the file's path from the repo's root, or supersede the record.",
                "docs/decisions/0001-dishes.md: it names `backend/events/gone.py`, and no such file exists. Write the file's path from the repo's root, or supersede the record.",
            ],
        )

    def test_a_path_from_inside_a_folder_is_not_a_path_from_the_root(self):
        self.file("backend/manage.py")
        self.record("0001-stack.md", body="## Context\n\n## Decision\n- (`manage.py`)\n\n## Consequences\n")
        self.assertEqual(len(self.problems()), 1)
        self.assertIn("it names `manage.py`, and no such file exists", self.problems()[0])

    def test_a_file_git_does_not_track_is_not_there(self):
        # On a developer's machine an untracked file exists; on GitHub's checkout it does not.
        self.file("backend/events/draft.py", tracked=False)
        self.assertEqual(len(self.named("backend/events/draft.py")), 1)

    def test_a_path_in_another_case_is_not_the_file(self):
        # macOS finds `Backend/Events/Menu.py`; Linux, where the checks on GitHub run, does not.
        self.file("backend/events/menu.py")
        self.assertIn("it names `Backend/Events/Menu.py`, and no such file exists", self.named("Backend/Events/Menu.py")[0])

    def test_a_path_that_leaves_the_root_is_not_a_file_of_the_repo(self):
        (self.root.parent / "notes.md").write_text("")
        self.assertIn("it names `../notes.md`, and no such file exists", self.named("../notes.md")[0])

    def test_a_path_that_comes_back_to_the_file_is_not_its_exact_path(self):
        self.file("backend/manage.py")
        found = self.named("backend/../backend/manage.py", "./backend/manage.py")
        self.assertEqual(len(found), 2)
        self.assertIn("it names `backend/../backend/manage.py`, and no such file exists", found[0])
        self.assertIn("it names `./backend/manage.py`, and no such file exists", found[1])

    def test_a_folder_named_like_a_file_is_not_a_file(self):
        self.file("backend/events.py/models.py")
        self.assertIn("it names `backend/events.py`, and no such file exists", self.named("backend/events.py")[0])

    def test_a_gone_file_named_twice_is_one_line(self):
        self.assertEqual(len(self.named("backend/events/gone.py", "backend/events/gone.py:3")), 1)

    def test_a_web_address_is_not_a_file_of_the_repo(self):
        self.assertEqual(self.named("/static/app.js", "~/.supabase/config.toml"), [])

    def test_a_path_the_rule_does_not_read_is_said_not_passed_over(self):
        self.file("backend/events/menu.py")
        self.record(
            "0001-dishes.md",
            body="## Context\n\n## Decision\n- [the menu](backend/events/menu.py), [a page](https://example.com/a.md), `backend/events/menu.py#L4`, `backend/`, `backend/events/`, `originals/house.jpg`, `backend/events/menu.py:12`, `Event.host_code`, `/?k=<INVITE_CODE>`.\n\n## Consequences\n",
        )
        self.assertEqual(self.problems(), [])
        self.assertEqual(
            check_records.unchecked(self.root),
            [
                "docs/decisions/0001-dishes.md: the link to backend/events/menu.py is not checked. Name a file as its path from the repo's root, in backticks.",
                "docs/decisions/0001-dishes.md: `backend/events/menu.py#L4` is not checked. Name a line as `path:12`, not `path#L12`.",
                "docs/decisions/0001-dishes.md: `originals/house.jpg` is not checked: the check reads only these file endings: py, ts, tsx, js, mjs, sql, json, css, md, toml, yml, yaml, html, sh, txt.",
            ],
        )

    def test_a_record_that_names_a_gone_folder_fails(self):
        # As a gone file does: a note is printed only when the check fails, so a folder that is gone must fail.
        self.file("backend/access/cookie.py")
        gone = ["invite/", "Backend/Access/", "./backend/", "backend/../backend/", "backend/acc/"]
        self.assertEqual(
            self.named("backend/", "backend/access/", *gone),
            [f"docs/decisions/0001-dishes.md: it names the folder `{word}`, and git tracks no file under it. Write the folder's path from the repo's root, or supersede the record." for word in gone],
        )

    def test_a_record_that_supersedes_itself_is_refused(self):
        # Else the record would skip its own path check.
        self.record("0001-dishes.md", status="Status: Superseded by 0001", body="## Context\n\n## Decision\n- `backend/events/gone.py`\n\n## Consequences\n")
        self.assertEqual(self.problems(), ["docs/decisions/0001-dishes.md: it is superseded by itself. Name the record that replaces it."])

    def test_a_record_with_two_status_lines_is_refused(self):
        self.record("0001-dishes.md", status="Status: Superseded by 0002\nStatus: Accepted (2026-10-04)", body="## Context\n\n## Decision\n- `backend/events/gone.py`\n\n## Consequences\n")
        self.record("0002-rows.md")
        self.assertEqual(self.problems(), ["docs/decisions/0001-dishes.md: it has more than one Status line. Keep one."])

    def test_a_superseded_record_may_name_a_file_that_is_gone(self):
        self.record("0001-dishes.md", status="Status: Superseded by 0002", body="## Context\n\n## Decision\n- `supabase/schema.sql`, `invite/`\n\n## Consequences\n")
        self.record("0002-rows.md")
        self.assertEqual(self.problems(), [])

    def test_a_path_from_the_disk_or_home_is_said_not_passed_over(self):
        self.record("0001-dishes.md", body="## Context\n\n## Decision\n- `/backend/gone.py`, `~/backend/gone.py:3`, `/?k=<INVITE_CODE>`, `/api/keepalive`.\n\n## Consequences\n")
        self.assertEqual(self.problems(), [])
        self.assertEqual(
            check_records.unchecked(self.root),
            [
                "docs/decisions/0001-dishes.md: `/backend/gone.py` is not checked: a path that starts with / or ~/ is not read. Name a file of the repo by its path from the repo's root.",
                "docs/decisions/0001-dishes.md: `~/backend/gone.py:3` is not checked: a path that starts with / or ~/ is not read. Name a file of the repo by its path from the repo's root.",
            ],
        )

    def test_a_file_in_a_form_the_rule_does_not_read_is_told_its_form(self):
        # Each ending here is one the rule reads, so the note must not blame the ending.
        forms = ["backend/gone.py:L12", "backend/gone.py:12:3", "frontend/src/[id].tsx", "frontend/a+b.ts", "frontend/@x/gone.ts"]
        self.record("0001-dishes.md", body="## Context\n\n## Decision\n- " + " ".join(f"`{form}`" for form in forms) + "\n\n## Consequences\n")
        self.assertEqual(
            check_records.unchecked(self.root),
            [f"docs/decisions/0001-dishes.md: `{form}` is not checked: the rule does not read this form. Write `path` or `path:12`." for form in forms],
        )

    def test_words_that_are_not_file_paths_are_not_checked(self):
        self.record("0001-link.md", body="## Context\n\n## Decision\n- `/?k=<INVITE_CODE>`, `Event.host_code`, `[tool.vercel]`, `select_for_update`.\n\n## Consequences\n")
        self.assertEqual(self.problems(), [])

    def test_too_many_records(self):
        for number in range(1, 14):
            self.record(f"{number:04d}-a-choice.md")
        self.assertEqual(self.problems(), ["docs/decisions/: 13 records, the limit is 12. Is each one architecture, and costly to reverse?"])

    def test_the_command_checks_this_repos_records(self):
        # As the checks on GitHub run it: on this repo's own tracked records.
        with contextlib.redirect_stdout(io.StringIO()) as out:
            code = check_records.main()
        self.assertEqual((code, out.getvalue().splitlines()[-1]), (0, "decision records: ok"))
        with mock.patch.object(check_records, "records", lambda root: ["docs/decisions/0009-x.md: name it NNNN-short-title.md."]), contextlib.redirect_stdout(io.StringIO()) as bad:
            self.assertEqual(check_records.main(), 1)
        self.assertIn("decision records: 1 to fix", bad.getvalue())

    def test_the_command_prints_each_note(self):
        note = "docs/decisions/0001-x.md: `invite/` names a folder, and git tracks no file under it."
        with mock.patch.object(check_records, "unchecked", lambda root: [note]), mock.patch.object(check_records, "records", lambda root: []), contextlib.redirect_stdout(io.StringIO()) as out:
            self.assertEqual(check_records.main(), 0)
        self.assertEqual(out.getvalue().splitlines(), [f"note  {note}", "decision records: ok"])


if __name__ == "__main__":
    unittest.main()
