"""The bug hunt's rules, as its tool holds them: a find fails 3 runs of 3, and a hunt stops after 3 quiet rounds or at
its time limit."""

import contextlib
import io
import json
import tempfile
import unittest
from datetime import datetime, timedelta
from pathlib import Path

from tools import bug_hunt as tool

START = datetime.fromisoformat("2026-11-03T18:00:00-06:00")


def a_hunt(**more) -> dict:
    return {"name": "2026-11-03", "commit": "abc1234", "branch": "hunt/2026-11-03", "started": START.isoformat(), "hours": 2.0, "rounds": [], "finds": [], "dropped": [], **more}


def a_round(new: int, tried=("sweep",), minutes=10) -> dict:
    return {"from": START.isoformat(), "to": (START + timedelta(minutes=minutes)).isoformat(), "tried": list(tried), "new": new}


class FindTest(unittest.TestCase):
    def test_a_find_is_kept_only_when_it_fails_every_run(self):
        self.assertEqual(tool.verdict(["failed", "failed", "timedOut"]), "kept")
        self.assertEqual(tool.verdict(["failed", "passed", "failed"]), "flaky")
        self.assertEqual(tool.verdict(["passed", "passed", "passed"]), "passes")

    def test_a_file_with_more_than_one_test_is_refused(self):
        with self.assertRaises(tool.Stop):
            tool.verdict(["failed"] * 6)

    def test_a_find_is_kept_only_on_a_hunt_branch(self):
        # A checkout on any other branch keeps nothing: confirm stops before it runs or commits.
        real = tool.git
        tool.git = lambda *args: "dev"
        try:
            with tempfile.TemporaryDirectory() as folder, self.assertRaises(tool.Stop) as stopped:
                tool.confirm(tool.Hunt("2026-11-03", Path(folder)), "late-answer", "chrome-phone", "what", "steps")
            self.assertIn("hunt/<name>", str(stopped.exception))
        finally:
            tool.git = real

    def test_the_runs_are_read_from_playwrights_report(self):
        report = {"suites": [{"specs": [], "suites": [{"specs": [{"tests": [{"results": [{"status": "failed"}, {"status": "failed"}]}, {"results": [{"status": "passed"}]}]}]}]}]}
        self.assertEqual(tool.statuses(report), ["failed", "failed", "passed"])


class StopRuleTest(unittest.TestCase):
    def test_three_quiet_rounds_in_a_row_stop_the_hunt(self):
        self.assertTrue(tool.next_step(a_hunt(rounds=[a_round(2), a_round(0), a_round(0), a_round(0)]), START).startswith("stop: 3 rounds"))

    def test_a_round_with_a_find_starts_the_count_again(self):
        self.assertTrue(tool.next_step(a_hunt(rounds=[a_round(0), a_round(0), a_round(1), a_round(0)]), START).startswith("go on: round 5"))

    def test_the_time_limit_stops_the_hunt(self):
        self.assertEqual(tool.next_step(a_hunt(hours=0.75), START + timedelta(minutes=45)), "stop: the time is up (0.75 hours)")
        self.assertTrue(tool.next_step(a_hunt(hours=0.75), START + timedelta(minutes=44)).startswith("go on"))

    def test_the_next_round_starts_with_what_no_round_tried(self):
        step = tool.next_step(a_hunt(rounds=[a_round(1, tried=tool.PLAN.keys() - {"use-two-tabs"})]), START)
        self.assertEqual(step, "go on: round 2, starting with use-two-tabs")


class ListTest(unittest.TestCase):
    def test_the_list_holds_each_find_newest_first_with_its_test_and_a_place_to_mark_it(self):
        older = {"slug": "old-one", "project": "chrome-phone", "what": "A.", "steps": "B.", "at": START.isoformat(), "picture": "2026-11-03/old-one.png"}
        newer = {"slug": "new-one", "project": "safari-desktop", "what": "C.", "steps": "D.", "at": START.isoformat(), "no_picture": "No picture: the screen showed the Links panel."}
        text = tool.render(a_hunt(finds=[older, newer], rounds=[a_round(2)]))
        self.assertLess(text.index("**new-one**"), text.index("**old-one**"))
        self.assertIn("Test: `frontend/e2e/hunt/old-one.spec.ts`, failed 3 of 3. Picture: `2026-11-03/old-one.png`. Mark: \n", text)
        self.assertIn("failed 3 of 3. No picture: the screen showed the Links panel.", text)
        self.assertIn("- Round 1, 18:00 to 18:10: tried sweep. New finds: 2.", text)
        self.assertIn("Mark each find **fix**, **on purpose**, or **later**.", text)

    def test_an_ended_hunt_says_what_it_cost_and_why_it_stopped(self):
        text = tool.render(a_hunt(ended=(START + timedelta(minutes=42)).isoformat(), why="the time is up (0.75 hours)", rounds=[a_round(0)]))
        self.assertIn("Cost: 42 minutes of agent time, 18:00 to 18:42, 1 rounds, 0 finds. Why it stopped: the time is up (0.75 hours).", text)

    def test_a_round_counts_the_finds_kept_since_the_last_one(self):
        with tempfile.TemporaryDirectory() as scratch:
            hunt = tool.Hunt("2026-11-03", Path(scratch))
            kept = {"slug": "a", "project": "chrome-phone", "what": "A.", "steps": "B.", "at": (START + timedelta(minutes=5)).isoformat()}
            hunt.save(a_hunt(rounds=[a_round(0, minutes=1)], finds=[kept]))
            with contextlib.redirect_stdout(io.StringIO()):
                tool.end_round(hunt, ["use-320"])
            state = json.loads(hunt.file.read_text())
            self.assertEqual([one["new"] for one in state["rounds"]], [0, 1])
            self.assertTrue(hunt.list.read_text().startswith("# Bug hunt 2026-11-03"))
            with self.assertRaises(tool.Stop):
                tool.end_round(hunt, ["not-a-plan-item"])


if __name__ == "__main__":
    unittest.main()
