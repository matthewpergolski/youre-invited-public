"""The merge attribution gate: what it prints, and when it blocks a publish."""

from __future__ import annotations

import contextlib
import io
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from tools import check_merge_attribution as tool
from tools import workflow_file


def git(root: Path, *args: str, env: dict | None = None) -> str:
    full_env = {
        **os.environ,
        "GIT_AUTHOR_NAME": "Human Author",
        "GIT_AUTHOR_EMAIL": "human@example.com",
        "GIT_COMMITTER_NAME": "Human Author",
        "GIT_COMMITTER_EMAIL": "human@example.com",
        **(env or {}),
    }
    done = subprocess.run(
        ["git", "-C", str(root), *args],
        capture_output=True,
        text=True,
        check=True,
        env=full_env,
    )
    return done.stdout.strip()


def init_repo() -> Path:
    folder = Path(tempfile.mkdtemp())
    git(folder, "init", "-q")
    git(folder, "checkout", "-q", "-b", "main")
    (folder / "README.md").write_text("one\n", encoding="utf-8")
    git(folder, "add", "README.md")
    git(folder, "commit", "-q", "-m", "base")
    return folder


class DenyListTest(unittest.TestCase):
    def test_an_empty_deny_list_file_keeps_the_documented_defaults(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "deny.txt"
            path.write_text("# comment only\n\n", encoding="utf-8")
            patterns = tool.load_deny_list(path)
        self.assertEqual(patterns, tool.DEFAULT_DENY)
        self.assertTrue(any("cursoragent@" in p for p in patterns))

    def test_file_patterns_replace_the_defaults_when_present(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "deny.txt"
            path.write_text("# keep\n(?i)only-this\n", encoding="utf-8")
            self.assertEqual(tool.load_deny_list(path), ["(?i)only-this"])

    def test_missing_deny_list_file_uses_defaults(self):
        self.assertEqual(tool.load_deny_list(Path("/no/such/deny.txt")), tool.DEFAULT_DENY)


class MatchTest(unittest.TestCase):
    def test_a_cursor_coauthor_trailer_is_denied(self):
        hit = tool.first_deny_hit(
            "Co-Authored-By: Cursor Agent <cursoragent@cursor.com>",
            tool.DEFAULT_DENY,
        )
        self.assertIsNotNone(hit)

    def test_a_human_author_line_is_allowed(self):
        self.assertIsNone(
            tool.first_deny_hit(
                "Matthew L. Pergolski <160999621+matthewpergolski@users.noreply.github.com>",
                tool.DEFAULT_DENY,
            )
        )

    def test_github_squash_committer_is_allowed(self):
        # Squash merge stamps GitHub as committer; that must not block a clean publish.
        self.assertIsNone(tool.first_deny_hit("GitHub <noreply@github.com>", tool.DEFAULT_DENY))

    def test_a_bot_author_is_denied(self):
        self.assertIsNotNone(tool.first_deny_hit("dependabot[bot] <49699333+dependabot[bot]@users.noreply.github.com>", tool.DEFAULT_DENY))


class InspectTest(unittest.TestCase):
    def test_it_lists_author_committer_and_trailers_for_each_commit(self):
        root = init_repo()
        (root / "a.txt").write_text("a\n", encoding="utf-8")
        git(root, "add", "a.txt")
        git(
            root,
            "commit",
            "-q",
            "-m",
            "feat: add a\n\nCo-Authored-By: Helper <helper@example.com>\n",
            env={
                "GIT_AUTHOR_NAME": "Ann",
                "GIT_AUTHOR_EMAIL": "ann@example.com",
                "GIT_COMMITTER_NAME": "Bob",
                "GIT_COMMITTER_EMAIL": "bob@example.com",
            },
        )
        base = git(root, "rev-parse", "HEAD~1")
        head = git(root, "rev-parse", "HEAD")
        reports = tool.inspect_range(root, base, head)
        self.assertEqual(len(reports), 1)
        report = reports[0]
        self.assertEqual(report.author, "Ann <ann@example.com>")
        self.assertEqual(report.committer, "Bob <bob@example.com>")
        self.assertIn("Co-Authored-By: Helper <helper@example.com>", report.trailers)

    def test_a_clean_range_passes(self):
        root = init_repo()
        (root / "b.txt").write_text("b\n", encoding="utf-8")
        git(root, "add", "b.txt")
        git(root, "commit", "-q", "-m", "feat: add b")
        code, said = self._run(root, "HEAD~1", "HEAD")
        self.assertEqual(code, 0)
        self.assertIn("author:", said)
        self.assertIn("committer:", said)
        self.assertIn("ok", said.lower())

    def test_a_denied_trailer_fails_the_check(self):
        root = init_repo()
        (root / "c.txt").write_text("c\n", encoding="utf-8")
        git(root, "add", "c.txt")
        git(
            root,
            "commit",
            "-q",
            "-m",
            "feat: add c\n\nCo-Authored-By: Cursor Agent <cursoragent@cursor.com>\n",
        )
        code, said = self._run(root, "HEAD~1", "HEAD")
        self.assertEqual(code, 1)
        self.assertIn("denied", said.lower())
        self.assertIn("Co-Authored-By: Cursor Agent", said)

    def test_a_denied_committer_fails_the_check(self):
        root = init_repo()
        (root / "d.txt").write_text("d\n", encoding="utf-8")
        git(root, "add", "d.txt")
        git(
            root,
            "commit",
            "-q",
            "-m",
            "feat: add d",
            env={
                "GIT_COMMITTER_NAME": "Cursor Agent",
                "GIT_COMMITTER_EMAIL": "cursoragent@cursor.com",
            },
        )
        code, said = self._run(root, "HEAD~1", "HEAD")
        self.assertEqual(code, 1)
        self.assertIn("committer", said.lower())

    def _run(self, root: Path, base: str, head: str) -> tuple[int, str]:
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            code = tool.check_range(root, base, head, tool.DEFAULT_DENY)
        return code, out.getvalue()


class MainArgTest(unittest.TestCase):
    def test_help_mentions_base_and_deny_list(self):
        out = io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):
            try:
                tool.main(["--help"])
            except SystemExit as stop:
                self.assertEqual(stop.code, 0)
        text = out.getvalue()
        self.assertIn("--base", text)
        self.assertIn("--deny-list", text)
        self.assertIn("--pr-body-file", text)


class WorkflowTriggerTest(unittest.TestCase):
    """Proof the CI gate re-runs when the PR body is edited (Codex Y1 Medium)."""

    def test_checks_workflow_lists_edited_among_pull_request_types(self):
        # Bare `on.pull_request` only fires opened / synchronize / reopened.
        # Without `edited`, a Cursor footer can return after a green run and CI stays green.
        path = Path(__file__).resolve().parent.parent / ".github" / "workflows" / "checks.yml"
        types = set(workflow_file.as_list((workflow_file.read(path.read_text(encoding="utf-8"))["on"].get("pull_request") or {}).get("types")))
        self.assertTrue(types, "checks.yml must set pull_request.types explicitly so `edited` is in scope")
        for needed in ("opened", "synchronize", "reopened", "edited"):
            self.assertIn(needed, types, f"pull_request.types must include {needed!r}")


GOOD_PR_BODY = """## TL;DR

What a person gets.

## Why

The goal, in the asker's words.

## How it works

```mermaid
flowchart LR
    A[Before] --> B[After]
```

Notice the gate.

## Summary

- One change.

## Subjective calls

None.

## Files changed

| File | What changed |
|---|---|
| `tools/x.py` | Gate |

## How to test

### Unit tests

`uv run python -m unittest` — OK.

### Smoke and integration

not needed, because no border crossed.

### End to end

not needed, because no UI.

## Review

Not reviewed yet.

## Not verified, and what needs a yes

None.
"""


class TemplateTest(unittest.TestCase):
    def test_the_template_requires_these_headings_in_this_order(self):
        # The template is the one list. This pin makes a change to the gate a visible two-file diff.
        self.assertEqual(
            tool.required_pr_headings(),
            (
                "## TL;DR",
                "## Why",
                "## How it works",
                "## Summary",
                "## Subjective calls",
                "## Files changed",
                "## How to test",
                "## Review",
                "## Not verified, and what needs a yes",
            ),
        )

    def test_a_heading_in_a_fence_or_a_comment_is_not_a_section(self):
        text = (
            "<!--\n## In a comment\n-->\n## TL;DR\n````\n```\n## In a fence\n```\n````\n"
            "```\n```text\n## Still in a fence\n```\n  ## Why  \r\n### Unit tests\n"
        )
        self.assertEqual(tool.section_headings(text), ("## TL;DR", "## Why"))


class NoTemplateTest(unittest.TestCase):
    """A checkout without the template: commit mode still runs, and body mode fails in one line."""

    def setUp(self):
        self.copy = Path(tempfile.mkdtemp())
        (self.copy / "tools").mkdir()
        source = Path(tool.__file__).read_text(encoding="utf-8")
        (self.copy / "tools" / "check_merge_attribution.py").write_text(source, encoding="utf-8")
        self.repo = init_repo()
        (self.repo / "e.txt").write_text("e\n", encoding="utf-8")
        git(self.repo, "add", "e.txt")
        git(self.repo, "commit", "-q", "-m", "feat: add e")

    def run_copy(self, *args: str) -> subprocess.CompletedProcess:
        return subprocess.run(
            [sys.executable, str(self.copy / "tools" / "check_merge_attribution.py"), "--root", str(self.repo), "--base", "HEAD~1", *args],
            capture_output=True,
            text=True,
            check=False,
        )

    def test_commit_mode_does_not_need_the_template(self):
        done = self.run_copy()
        self.assertEqual(done.returncode, 0, done.stderr)
        self.assertIn("attribution clear", done.stdout)

    def test_body_mode_names_the_missing_template_in_one_line(self):
        body = self.copy / "body.md"
        body.write_text(GOOD_PR_BODY, encoding="utf-8")
        done = self.run_copy("--pr-body-file", str(body))
        self.assertEqual(done.returncode, 2, done.stderr)
        lines = done.stderr.strip().splitlines()
        self.assertEqual(len(lines), 1, done.stderr)
        self.assertTrue(lines[0].startswith("FAIL  "), lines)
        self.assertIn("could not read the PR template", lines[0])
        self.assertIn("pull_request_template.md", lines[0])


class PrBodyTest(unittest.TestCase):
    def problems(self, body: str) -> list[str]:
        return tool.pr_body_problems(body)

    def test_a_complete_template_body_has_no_problems(self):
        self.assertEqual(self.problems(GOOD_PR_BODY), [])

    def test_missing_files_changed_names_the_heading_and_the_template(self):
        body = GOOD_PR_BODY.replace("## Files changed\n", "## Files\n")
        found = self.problems(body)
        self.assertTrue(any("## Files changed" in line for line in found), found)
        self.assertTrue(any("pull_request_template.md" in line for line in found), found)

    def test_a_body_without_each_newer_heading_names_it(self):
        for heading in ("## Why", "## Subjective calls", "## Not verified, and what needs a yes"):
            with self.subTest(heading=heading):
                body = GOOD_PR_BODY.replace(f"{heading}\n", "")
                self.assertNotIn(heading, body)
                found = self.problems(body)
                self.assertTrue(any(f"missing '{heading}'" in line for line in found), found)

    def test_why_below_how_it_works_is_out_of_order(self):
        body = GOOD_PR_BODY.replace("## Why\n\nThe goal, in the asker's words.\n\n", "")
        body = body.replace("## Summary\n", "## Why\n\nThe goal.\n\n## Summary\n")
        found = self.problems(body)
        self.assertTrue(any("order" in line.lower() for line in found), found)

    def test_a_heading_in_a_code_fence_does_not_count(self):
        body = GOOD_PR_BODY.replace("## Why\n\nThe goal, in the asker's words.\n\n", "```text\n## Why\n```\n\n")
        body += "\n## Why\n\nThe goal, last.\n"
        found = self.problems(body)
        self.assertTrue(any("order" in line.lower() for line in found), found)

    def test_a_heading_in_an_html_comment_does_not_count(self):
        body = GOOD_PR_BODY.replace("## Why\n", "<!--\n## Why\n-->\n")
        found = self.problems(body)
        self.assertTrue(any("missing '## Why'" in line for line in found), found)

    def test_a_heading_twice_is_rejected(self):
        body = GOOD_PR_BODY + "\n## Why\n\nThe goal, again.\n"
        found = self.problems(body)
        self.assertTrue(any("'## Why'" in line and "2 times" in line for line in found), found)

    def test_headings_out_of_order_are_rejected(self):
        body = GOOD_PR_BODY.replace("## Summary\n", "## Summary_PLACEHOLDER\n")
        body = body.replace("## Files changed\n", "## Summary\n")
        body = body.replace("## Summary_PLACEHOLDER\n", "## Files changed\n")
        found = self.problems(body)
        self.assertTrue(any("order" in line.lower() or "## Summary" in line for line in found), found)

    def test_missing_mermaid_fence_names_the_fix(self):
        body = GOOD_PR_BODY.replace("```mermaid\n", "```\n")
        found = self.problems(body)
        self.assertTrue(any("mermaid" in line.lower() for line in found), found)

    def test_cursor_footer_marker_is_denied(self):
        body = GOOD_PR_BODY + "\n<!-- CURSOR_AGENT_PR_BODY_BEGIN -->\n"
        found = self.problems(body)
        self.assertTrue(any("CURSOR_AGENT_PR_BODY" in line for line in found), found)

    def test_open_in_cursor_footer_is_denied(self):
        body = GOOD_PR_BODY + "\n<a>Open in Cursor</a>\n"
        found = self.problems(body)
        self.assertTrue(any("Open in Cursor" in line for line in found), found)

    def test_generated_with_is_denied(self):
        body = GOOD_PR_BODY + "\nGenerated with Claude\n"
        found = self.problems(body)
        self.assertTrue(any("Generated with" in line for line in found), found)

    def test_a_model_id_is_denied(self):
        body = GOOD_PR_BODY.replace("Not reviewed yet.", "Reviewed with gpt-5.6-sol.")
        found = self.problems(body)
        self.assertTrue(any("model" in line.lower() or "gpt-5.6-sol" in line for line in found), found)

    def test_check_pr_body_returns_nonzero_and_prints_the_fix(self):
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            code = tool.check_pr_body("## TL;DR\n\nNope.\n")
        self.assertEqual(code, 1)
        said = out.getvalue()
        self.assertIn("## How it works", said)
        self.assertIn("pull_request_template.md", said)


if __name__ == "__main__":
    unittest.main()
