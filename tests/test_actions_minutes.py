"""This month's Actions minutes for this repo: how a job is counted, and how the jobs add up."""

import contextlib
import datetime
import io
import subprocess
import unittest
from unittest import mock

from tools import actions_minutes as tool


class ActionsMinutesTest(unittest.TestCase):
    def test_a_job_counts_as_whole_minutes_rounded_up(self):
        self.assertEqual(tool.billed("2026-10-06T21:34:42Z", "2026-10-06T21:35:16Z"), 1)  # 34 seconds
        self.assertEqual(tool.billed("2026-10-06T21:00:00Z", "2026-10-06T21:01:00Z"), 1)  # one minute exactly
        self.assertEqual(tool.billed("2026-10-06T21:00:00Z", "2026-10-06T21:01:01Z"), 2)  # one second over

    def test_a_job_that_did_not_run_or_has_not_ended_counts_nothing(self):
        self.assertEqual(tool.billed("", ""), 0)
        self.assertEqual(tool.billed("2026-10-06T21:00:00Z", ""), 0)
        self.assertEqual(tool.billed("2026-10-06T21:00:00Z", "2026-10-06T21:00:00Z"), 0)

    def test_the_jobs_add_up_by_workflow(self):
        jobs = [
            ("checks", "2026-10-06T21:00:00Z", "2026-10-06T21:00:40Z"),
            ("checks", "2026-10-06T22:00:00Z", "2026-10-06T22:02:10Z"),
            ("new stack", "2026-10-06T22:00:00Z", "2026-10-06T22:04:00Z"),
            ("new stack", "", ""),
        ]
        self.assertEqual(tool.by_workflow(jobs), {"checks": 4, "new stack": 4})

    def test_a_job_counts_in_the_month_it_started_and_a_running_job_counts_its_time_so_far(self):
        asked = []

        def ask(*args):
            asked.append(args[2])
            if "/jobs" not in args[2]:
                return ["1\tchecks", "2\tchecks", "3\tnew stack"]
            return {
                "/runs/1/": ["2026-09-30T23:50:00Z\t2026-09-30T23:59:00Z"],  # all of it in September
                "/runs/2/": ["2026-10-01T00:00:05Z\t2026-10-01T00:00:50Z", "2026-10-02T08:00:00Z\t2026-10-02T08:01:30Z"],  # two attempts
                "/runs/3/": ["2026-10-06T21:00:00Z\t", "\t"],  # one still runs, one has not started
            }[next(key for key in ("/runs/1/", "/runs/2/", "/runs/3/") if key in args[2])]

        jobs = tool.jobs_of_the_month("owner/repo", "2026-10-01", "2026-10-06T21:02:30Z", ask=ask)
        self.assertEqual(tool.by_workflow(jobs), {"checks": 3, "new stack": 3})
        self.assertIn("created=>=2026-09-30", asked[0])  # a run made on the last day can start its jobs in the new month
        self.assertTrue(all("filter=all" in path for path in asked[1:]))

    def test_the_month_starts_on_its_first_day(self):
        self.assertEqual(tool.month_start(datetime.date(2026, 10, 6)), "2026-10-01")

    def test_the_pace_is_the_minutes_a_day_so_far(self):
        start = datetime.datetime(2026, 11, 1, tzinfo=datetime.UTC)
        self.assertEqual(tool.pace(2160, start, start + datetime.timedelta(days=9)), 240)
        self.assertEqual(tool.pace(0, start, start), 0)

    def test_the_free_minutes_run_out_on_the_day_the_pace_reaches_them(self):
        start = datetime.datetime(2026, 11, 1, tzinfo=datetime.UTC)
        ten_days_in = start + datetime.timedelta(days=10)
        self.assertEqual(tool.run_out(1000, start, ten_days_in), datetime.date(2026, 11, 21))  # 100 a day
        self.assertEqual(tool.run_out(2160, start, start + datetime.timedelta(days=9)), datetime.date(2026, 11, 9))  # already out
        self.assertIsNone(tool.run_out(600, start, ten_days_in))  # 60 a day lasts past November 30
        self.assertIsNone(tool.run_out(0, start, ten_days_in))

    def test_a_pace_that_lasts_the_month_names_no_day_in_a_later_year(self):
        november = datetime.datetime(2026, 11, 1, tzinfo=datetime.UTC)
        self.assertIsNone(tool.run_out(47, november, november + datetime.timedelta(days=9)))  # it would be 2027-11-18
        december = datetime.datetime(2026, 12, 1, tzinfo=datetime.UTC)
        self.assertIsNone(tool.run_out(9, december, december + datetime.timedelta(days=5)))  # it would be 2029-12-16
        self.assertEqual(tool.run_out(1000, december, december + datetime.timedelta(days=10)), datetime.date(2026, 12, 21))

    def test_the_watch_warns_at_three_quarters_of_the_free_minutes(self):
        self.assertFalse(tool.too_many(1499))
        self.assertTrue(tool.too_many(1500))
        self.assertTrue(tool.too_many(2160))

    def test_the_outlook_names_the_pace_and_the_day(self):
        start = datetime.datetime(2026, 11, 1, tzinfo=datetime.UTC)
        text = tool.outlook(2160, start, start + datetime.timedelta(days=9))
        self.assertIn("240 minutes a day", text)
        self.assertIn("2026-11-09", text)
        self.assertIn("last the month", tool.outlook(600, start, start + datetime.timedelta(days=10)))

    def test_a_failed_gh_call_is_tried_again_and_its_output_is_read_once(self):
        tries = [
            subprocess.CompletedProcess([], 1, "partial page\n", "network error"),
            subprocess.CompletedProcess([], 1, "partial page\n", "network error"),
            subprocess.CompletedProcess([], 0, "1\tchecks\n2\tchecks\n", ""),
        ]
        with mock.patch.object(tool.subprocess, "run", side_effect=tries) as run, mock.patch.object(tool.time, "sleep") as sleep:
            self.assertEqual(tool.gh("api", "/runs"), ["1\tchecks", "2\tchecks"])
        self.assertEqual(run.call_count, 3)
        self.assertEqual(sleep.call_count, 2)

    def test_a_gh_call_that_always_fails_exits_2_after_three_tries_without_a_last_wait(self):
        failed = subprocess.CompletedProcess([], 1, "", "HTTP 502")
        errors = io.StringIO()
        with (
            mock.patch.object(tool.subprocess, "run", return_value=failed) as run,
            mock.patch.object(tool.time, "sleep") as sleep,
            contextlib.redirect_stderr(errors),
            self.assertRaises(SystemExit) as stopped,
        ):
            tool.main()
        self.assertEqual(stopped.exception.code, 2)  # 1 means too many minutes
        self.assertEqual(run.call_count, 3)
        self.assertEqual(sleep.call_count, 2)
        self.assertIn("HTTP 502", errors.getvalue())

    def test_the_report_says_it_is_this_repo_only(self):
        text = tool.report("owner/repo", "October 2026", {"checks": 87, "new stack": 13})
        self.assertIn("owner/repo, October 2026", text)
        self.assertIn("checks", text)
        self.assertIn("100 of the 2,000 free minutes", text)
        self.assertIn("This repo only.", text)


if __name__ == "__main__":
    unittest.main()
