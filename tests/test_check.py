"""tools/check.py is the single check list: callers only invoke it, and root covers the old CI steps."""

from __future__ import annotations

import contextlib
import io
import json
import re
import unittest
from pathlib import Path
from unittest import mock

from tools import check as tool
from tools import push_check, workflow_file

ROOT = Path(__file__).resolve().parent.parent


class SingleCheckListTest(unittest.TestCase):
    def test_root_lists_lint_tests_pinned_biome_and_decision_records(self):
        names = [name for name, _, _ in tool.root_steps()]
        self.assertEqual(
            names,
            [
                "root: Python lint",
                "root: browser-test packages as locked",
                "root: lint browser tests",
                "root: Mermaid diagrams parse",
                "root: unit tests",
                "root: decision records",
                "root: git hooks",
                "root: secrets in the notes",
            ],
        )
        by_name = {name: (command, where) for name, command, where in tool.root_steps()}
        self.assertEqual(by_name["root: Python lint"][0], ["uv", "run", "ruff", "check", "."])
        self.assertEqual(by_name["root: unit tests"][0], ["uv", "run", "python", "-m", "unittest"])
        self.assertEqual(
            by_name["root: decision records"][0],
            ["uv", "run", "tools/check_records.py"],
        )
        install_cmd, install_where = by_name["root: browser-test packages as locked"]
        self.assertEqual(install_cmd, ["npm", "ci"])
        self.assertEqual(install_where, ROOT / "tests" / "browser")
        lint_cmd, lint_where = by_name["root: lint browser tests"]
        self.assertEqual(lint_where, ROOT / "tests" / "browser")
        self.assertEqual(lint_cmd[0], str(ROOT / "tests" / "browser" / "node_modules" / ".bin" / "biome"))
        self.assertEqual(lint_cmd[1], "lint")
        self.assertIn("chrome.mjs", lint_cmd)
        joined = " ".join(lint_cmd)
        self.assertNotIn("npx --yes", joined)
        self.assertNotRegex(joined, r"@biomejs/biome(?!/)")

    def test_default_parts_include_root_then_the_stack(self):
        self.assertEqual(tool.default_parts(), ["root", "backend", "frontend"])

    def test_push_check_only_calls_check_py(self):
        found = push_check.checks(ROOT)
        self.assertEqual(found, [("the checks", ["uv", "run", "tools/check.py"])])

    def test_checks_workflow_only_calls_check_py_root(self):
        text = (ROOT / ".github" / "workflows" / "checks.yml").read_text(encoding="utf-8")
        self.assertIn("uv run tools/check.py root", text)
        self.assertNotIn("uv run ruff check .", text)
        self.assertNotIn("uv run python -m unittest", text)
        self.assertNotIn("check_records", text)
        self.assertNotIn("npx --yes @biomejs/biome", text)
        self.assertNotRegex(text, r"npx\s+--yes\s+@biomejs/biome(?!@)")

    def test_the_pr_body_check_parses_its_diagrams_on_each_edit(self):
        text = (ROOT / ".github" / "workflows" / "checks.yml").read_text(encoding="utf-8")
        self.assertIn("edited", pull_request_types(text))
        for name in ("Merge attribution", "The PR body's Mermaid diagrams parse"):
            self.assertNotIn("edited", workflow_step(text, name)["if"], name)
        self.assertIn("node tests/browser/mermaid.mjs /tmp/pr-body.md", workflow_step(text, "The PR body's Mermaid diagrams parse")["run"])

    def test_an_edit_of_the_pr_body_runs_only_the_body_checks_under_its_own_name(self):
        # A green edit run named `checks` would stand in for a red `checks` run of the same commit.
        text = (ROOT / ".github" / "workflows" / "checks.yml").read_text(encoding="utf-8")
        self.assertEqual(text.count("\n    runs-on:"), 1, "one job: GitHub bills each job as at least a minute")
        self.assertIn("    name: ${{ github.event.action == 'edited' && 'description' || 'checks' }}\n", text)
        for name in ("The checks", "A demo, or the reason for none"):
            self.assertIn("github.event.action != 'edited'", workflow_step(text, name)["if"], name)

    def test_biome_is_pinned_in_the_browser_test_package(self):
        package = json.loads((ROOT / "tests" / "browser" / "package.json").read_text(encoding="utf-8"))
        version = package.get("devDependencies", {}).get("@biomejs/biome") or package.get("dependencies", {}).get(
            "@biomejs/biome"
        )
        self.assertEqual(version, "2.5.15")
        lock = (ROOT / "tests" / "browser" / "package-lock.json").read_text(encoding="utf-8")
        self.assertRegex(lock, r'"node_modules/@biomejs/biome"\s*:\s*\{[^}]*"version": "2\.5\.15"')

    def test_tools_and_workflows_do_not_fetch_unpinned_biome(self):
        paths = [
            ROOT / "tools" / "check.py",
            ROOT / "tools" / "push_check.py",
            ROOT / ".github" / "workflows" / "checks.yml",
            ROOT / ".github" / "workflows" / "stack-checks.yml",
        ]
        bad = re.compile(r"npx\s+--yes\s+@biomejs/biome(?!@)")
        for path in paths:
            text = path.read_text(encoding="utf-8")
            self.assertIsNone(bad.search(text), f"unpinned biome fetch still in {path.relative_to(ROOT)}")


WORKFLOWS = ("checks.yml", "stack-checks.yml")
CODE_EVENTS = ("opened", "synchronize", "reopened", "ready_for_review")
BOTH_SIDES = {"backend": "true", "frontend": "true"}


class CiWhenReadyTest(unittest.TestCase):
    """A draft pull request starts no billed job; marking it ready starts the checks (the developer's yes, 2026-11-09).

    These tests read each workflow with `tools/workflow_file.py` and work out its `if`, `name`, and concurrency
    expressions for each event, so a change of spelling with the same meaning passes, and a change of meaning fails."""

    def test_no_job_runs_on_a_draft_pull_request(self):
        for name in WORKFLOWS:
            flow = workflow(name)
            for action in ("opened", "synchronize", "reopened", "edited"):
                with self.subTest(workflow=name, action=action):
                    self.assertEqual(jobs_that_run(flow, event(flow, action, draft=True), BOTH_SIDES), set())

    def test_marking_a_pull_request_ready_starts_its_checks(self):
        self.assertEqual(set(pull_request_types(read("checks.yml"))), {"opened", "synchronize", "reopened", "edited", "ready_for_review"})
        # A description edit starts no stack job: those check code, and an edit changes none.
        self.assertEqual(set(pull_request_types(read("stack-checks.yml"))), set(CODE_EVENTS))
        checks, stack = workflow("checks.yml"), workflow("stack-checks.yml")
        for action in CODE_EVENTS:
            with self.subTest(action=action):
                self.assertEqual(jobs_that_run(checks, event(checks, action), BOTH_SIDES), {"checks"})
                self.assertEqual(workflow_file.fill(checks["jobs"]["checks"]["name"], event(checks, action)), "checks")
                self.assertEqual(jobs_that_run(stack, event(stack, action), BOTH_SIDES), {"changed", "backend", "frontend"})
        for side, other in (("backend", "frontend"), ("frontend", "backend")):
            self.assertEqual(jobs_that_run(stack, event(stack, "ready_for_review"), {side: "true", other: "false"}), {"changed", side})
        self.assertEqual(stack["on"]["pull_request"]["paths"], stack["on"]["push"]["paths"], "a stack job still runs only when its files changed")

    def test_a_push_to_dev_or_main_runs_as_before(self):
        paths = ["backend/**", "frontend/**", "tools/check.py", "tools/site_settings.py", "tests/test_site_settings.py", ".github/workflows/stack-checks.yml"]
        for name, jobs in (("checks.yml", {"checks"}), ("stack-checks.yml", {"changed", "backend", "frontend"})):
            flow = workflow(name)
            with self.subTest(workflow=name):
                self.assertEqual(set(workflow_file.as_list(flow["on"]["push"]["branches"])), {"dev", "main"})
                self.assertEqual(jobs_that_run(flow, event(flow, None), BOTH_SIDES), jobs)
        self.assertNotIn("paths", workflow("checks.yml")["on"]["push"])
        self.assertEqual(workflow("stack-checks.yml")["on"]["push"]["paths"], paths)

    def test_an_edit_runs_only_the_description_steps(self):
        flow = workflow("checks.yml")
        on_an_edit = {"The PR body", "Merge attribution", "The PR body's Mermaid diagrams parse", "Install"}
        named = {step["name"] for step in flow["jobs"]["checks"]["steps"] if "name" in step}
        self.assertLess(on_an_edit, named)
        for action, expected, job in (("edited", on_an_edit, "description"), ("ready_for_review", named, "checks")):
            with self.subTest(action=action):
                context = {**event(flow, action), "steps": {"install": {"outcome": "success"}, "body": {"outcome": "success"}}}
                ran = {step["name"] for step in flow["jobs"]["checks"]["steps"] if "name" in step and workflow_file.job_runs(step.get("if"), context)}
                self.assertEqual(ran, expected)
                self.assertEqual(workflow_file.fill(flow["jobs"]["checks"]["name"], context), job)

    def test_an_edit_never_cancels_a_run_of_a_commit_and_nothing_cancels_a_push(self):
        for name in WORKFLOWS:
            flow = workflow(name)
            concurrency = flow["concurrency"]

            def group(context, concurrency=concurrency):
                return workflow_file.fill(concurrency["group"], context)

            heard = pull_request_types(read(name))
            code = {group(event(flow, action)) for action in CODE_EVENTS}
            with self.subTest(workflow=name):
                self.assertEqual(len(code), 1, "a newer commit, a reopen, and the ready run share one group, so the newest wins")
                self.assertNotEqual(group(event(flow, "synchronize", number=8)), group(event(flow, "synchronize")), "each pull request has its own group")
                if "edited" in heard:
                    self.assertNotIn(group(event(flow, "edited")), code, "an edit must not cancel the run of a commit")
                pushes = {group(event(flow, None, run_id=run)) for run in (1, 2)}
                self.assertEqual(len(pushes), 2, "each push run has a group of its own")
                self.assertFalse(pushes & code)
                self.assertTrue(workflow_file.truthy(workflow_file.fill(concurrency["cancel-in-progress"], event(flow, "synchronize"))))
                self.assertFalse(workflow_file.truthy(workflow_file.fill(concurrency["cancel-in-progress"], event(flow, None))))

    def test_no_workflow_runs_on_pull_request_target(self):
        # pull_request_target runs with the base branch's secrets and write token, on any fork's pull request.
        for name in WORKFLOWS:
            with self.subTest(workflow=name):
                self.assertNotIn("pull_request_target", workflow_file.as_list(workflow(name)["on"]))


def read(name: str) -> str:
    return (ROOT / ".github" / "workflows" / name).read_text(encoding="utf-8")


def workflow(name: str) -> dict:
    return workflow_file.read(read(name))


def event(flow: dict, action: str | None, draft: bool = False, number: int = 7, run_id: int = 1) -> dict:
    """The `github` context of a pull request event with this action, or of a push when the action is None."""
    github = {"workflow": flow["name"], "event_name": "push" if action is None else "pull_request", "run_id": run_id, "event": {}}
    if action is not None:
        github["event"] = {"action": action, "pull_request": {"number": number, "draft": draft}}
    return {"github": github}


def jobs_that_run(flow: dict, context: dict, outputs: dict[str, str]) -> set[str]:
    """Walk the jobs in the order of `needs`. A job that runs is taken to pass, each of its steps with an `id` giving these
    outputs, and the job's own `outputs` worked out from them; a skipped job has none."""
    results: dict[str, dict] = {}
    waiting = dict(flow["jobs"])
    while waiting:
        ready = {job: spec for job, spec in waiting.items() if all(need in results for need in workflow_file.as_list(spec.get("needs")))}
        if not ready:
            raise AssertionError(f"jobs that need a job that is not there: {sorted(waiting)}")
        for job, spec in ready.items():
            needs = {need: results[need] for need in workflow_file.as_list(spec.get("needs"))}
            runs = workflow_file.job_runs(spec.get("if"), {**context, "needs": needs})
            steps = {step["id"]: {"outputs": outputs} for step in spec.get("steps", []) if "id" in step}
            given = {key: workflow_file.fill(value, {**context, "steps": steps}) for key, value in (spec.get("outputs") or {}).items()}
            results[job] = {"result": "success", "outputs": given} if runs else {"result": "skipped", "outputs": {}}
            del waiting[job]
    return {job for job, done in results.items() if done["result"] == "success"}


def pull_request_types(text: str) -> list[str]:
    on = workflow_file.read(text)["on"]
    return workflow_file.as_list((on.get("pull_request") or {}).get("types")) if isinstance(on, dict) else []


def workflow_step(text: str, name: str) -> dict[str, str]:
    """The `if:` and `run:` of the step with this name ("" when it has none)."""
    steps = [step for job in workflow_file.read(text)["jobs"].values() for step in job.get("steps", []) if step.get("name") == name]
    return {key: steps[0].get(key) or "" for key in ("if", "run")}


class AffectedBrowserRunTest(unittest.TestCase):
    def test_without_affected_the_browser_run_is_the_full_suite(self):
        self.assertEqual(tool.browser_commands(None), [["bunx", "playwright", "test"]])

    def test_with_affected_it_runs_what_the_picker_picks_for_the_changes_since_the_base(self):
        changes = ["frontend/src/themes/new-job/art.tsx"]
        with mock.patch.object(tool.affected_specs, "changed_files", return_value=changes) as changed, contextlib.redirect_stdout(io.StringIO()) as said:
            commands = tool.browser_commands("some-base")
        changed.assert_called_once_with("some-base", None)
        self.assertEqual(commands, tool.affected_specs.pick(changes).commands())
        self.assertEqual(len(commands), 2)
        self.assertIn("frontend/src/themes/new-job/art.tsx", said.getvalue())


class FailedStepOutputTest(unittest.TestCase):
    def test_a_failed_browser_run_still_names_its_failed_tests_under_a_long_server_log(self):
        summary = "  1 failed\n    [safari-phone] › e2e/narrate.ts:252:3 › a host sets the food\n  612 passed (46.4m)"
        server_log = '[WebServer] "GET /api/invite HTTP/1.1" 200 2558\n' * 400
        done = mock.Mock(returncode=1, stdout=f"Running 613 tests using 6 workers\n{summary}\n", stderr=server_log)
        with mock.patch.object(tool.subprocess, "run", return_value=done), contextlib.redirect_stdout(io.StringIO()) as said, self.assertRaises(SystemExit):
            tool.run("browser: the invitation", ["bunx", "playwright", "test"], tool.FRONTEND)
        self.assertTrue(said.getvalue().rstrip().endswith(summary))
        self.assertIn('[WebServer] "GET /api/invite', said.getvalue())


if __name__ == "__main__":
    unittest.main()
