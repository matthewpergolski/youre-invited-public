"""The setups each browser spec runs in: a data-flow spec only in those DATA_TEST_SETUPS names, every other spec in each
setup of the run's engines. Playwright itself says which tests a run would have (`--list`)."""

from __future__ import annotations

import os
import re
import shutil
import subprocess
import unittest
from pathlib import Path
from unittest import mock

from backend.config import checkout
from tools import check

ROOT = Path(__file__).resolve().parent.parent
FRONTEND = ROOT / "frontend"
PLAYWRIGHT = FRONTEND / "node_modules" / "@playwright" / "test" / "cli.js"
NODE = shutil.which("node")
DATA = "email.spec.ts"
LAYOUT = "look.spec.ts"
FOUR = {"chrome-phone", "chrome-desktop", "safari-phone", "safari-desktop"}
LISTED = re.compile(r"^\s*\[([a-z-]+)\] › ([\w.-]+):\d+:\d+ › ")


@unittest.skipUnless(NODE and PLAYWRIGHT.exists(), "needs Node and the frontend's packages (cd frontend && bun install)")
class DataTestSetupsTest(unittest.TestCase):
    def setups(self, **settings: str) -> dict[str, set[str]]:
        """Each spec of the two, with the setups a run with these settings would run it in."""
        env = {key: value for key, value in os.environ.items() if key not in {"SAFARI", "DATA_TEST_SETUPS", "TEST_PARALLEL_INDEX"}}
        done = subprocess.run(
            [NODE, str(PLAYWRIGHT), "test", "--list", f"e2e/{DATA}", f"e2e/{LAYOUT}"], cwd=FRONTEND, env={**env, **settings}, capture_output=True, text=True, check=False
        )
        self.assertEqual(done.returncode, 0, done.stdout + done.stderr)
        found: dict[str, set[str]] = {DATA: set(), LAYOUT: set()}
        for line in done.stdout.splitlines():
            if listed := LISTED.match(line):
                found[listed[2]].add(listed[1])
        return found

    def test_with_nothing_set_a_data_spec_runs_in_safari_phone_only_and_a_layout_spec_in_chromes_two_setups(self):
        self.assertEqual(self.setups(), {DATA: {"safari-phone"}, LAYOUT: {"chrome-phone", "chrome-desktop"}})

    def test_with_safaris_engine_a_layout_spec_runs_in_all_four_and_a_data_spec_still_in_safari_phone_only(self):
        self.assertEqual(self.setups(SAFARI="1"), {DATA: {"safari-phone"}, LAYOUT: FOUR})

    def test_all_puts_the_data_specs_back_in_every_setup_of_the_run(self):
        self.assertEqual(self.setups(SAFARI="1", DATA_TEST_SETUPS="all"), {DATA: FOUR, LAYOUT: FOUR})
        self.assertEqual(self.setups(DATA_TEST_SETUPS="all"), {DATA: {"chrome-phone", "chrome-desktop"}, LAYOUT: {"chrome-phone", "chrome-desktop"}})

    def test_a_list_of_setups_runs_the_data_specs_in_exactly_those(self):
        self.assertEqual(
            self.setups(DATA_TEST_SETUPS="chrome-desktop, safari-desktop"), {DATA: {"chrome-desktop", "safari-desktop"}, LAYOUT: {"chrome-phone", "chrome-desktop"}}
        )

    def test_a_setup_that_does_not_exist_stops_the_run_and_names_the_ones_that_do(self):
        env = {key: value for key, value in os.environ.items() if key not in {"SAFARI", "TEST_PARALLEL_INDEX"}}
        done = subprocess.run([NODE, str(PLAYWRIGHT), "test", "--list", f"e2e/{DATA}"], cwd=FRONTEND, env={**env, "DATA_TEST_SETUPS": "iphone"}, capture_output=True, text=True, check=False)
        self.assertNotEqual(done.returncode, 0)
        self.assertIn("DATA_TEST_SETUPS=iphone", done.stdout + done.stderr)
        self.assertIn("safari-phone", done.stdout + done.stderr)


class TheBatchRunTest(unittest.TestCase):
    def env_of_the_run(self, safari: bool) -> dict:
        ran = []
        with (
            mock.patch.object(check, "run", lambda what, command, where, env=None: ran.append(env or {})),
            mock.patch.object(check, "port_in_use", return_value=False),
            mock.patch.object(check, "clear_stale_servers"),
            mock.patch.dict("os.environ", {checkout.WORKERS_SETTING: "", "DATA_TEST_SETUPS": "safari-phone"}),
            mock.patch("sys.stdout"),
        ):
            check.browser(safari)
        return ran[-1]

    def test_the_batch_run_runs_every_spec_in_all_four_setups_whatever_the_setting_says(self):
        self.assertEqual(self.env_of_the_run(safari=True), {"SAFARI": "1", "DATA_TEST_SETUPS": "all"})

    def test_a_run_without_safari_keeps_the_setting(self):
        self.assertNotIn("DATA_TEST_SETUPS", self.env_of_the_run(safari=False))


if __name__ == "__main__":
    unittest.main()
