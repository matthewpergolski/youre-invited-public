"""tools/browser_gate.py: a browser run starts only after 60 seconds whose mean CPU idle is at least 30%."""

import subprocess
import unittest
from unittest import mock

from tools import browser_gate as gate

TOP = """Processes: 512 total, 3 running, 509 sleeping, 2804 threads
Load Avg: 7.68, 5.41, 7.09
CPU usage: 3.10% user, 2.40% sys, 94.50% idle
Processes: 512 total, 3 running, 509 sleeping, 2804 threads
Load Avg: 7.70, 5.42, 7.09
CPU usage: 61.20% user, 21.30% sys, 17.50% idle
"""


class BrowserGateTest(unittest.TestCase):
    def run_gate(self, idles, minutes=30, seconds_each=5):
        # A stand-in sampler and a stand-in clock: each sample moves the clock on by the time `top` would take.
        taken, said = [], []

        def sample():
            taken.append(idles[len(taken)] if len(taken) < len(idles) else idles[-1])
            return taken[-1]

        opened = gate.wait(sample, said.append, minutes, clock=lambda: len(taken) * seconds_each)
        return opened, len(taken), said

    def test_a_free_computer_opens_after_one_full_minute_and_no_sooner(self):
        opened, taken, said = self.run_gate([90.0])
        self.assertTrue(opened)
        self.assertEqual(taken, 12)
        self.assertIn("open", said[-1])

    def test_one_free_moment_in_a_busy_minute_keeps_it_shut(self):
        opened, taken, _ = self.run_gate([5.0] * 11 + [100.0] + [5.0], minutes=2)
        self.assertFalse(opened)
        self.assertEqual(taken, 24)

    def test_it_opens_once_the_last_minute_averages_thirty(self):
        # 12 busy samples at 5%, then free ones at 50%: the window's mean first reaches 30% with 7 free samples in it.
        opened, taken, _ = self.run_gate([5.0] * 12 + [50.0])
        self.assertTrue(opened)
        self.assertEqual(taken, 19)

    def test_exactly_thirty_percent_opens_it(self):
        opened, _, _ = self.run_gate([30.0])
        self.assertTrue(opened)

    def test_a_busy_computer_gives_up_when_the_time_runs_out_and_says_so(self):
        opened, taken, said = self.run_gate([29.9], minutes=3)
        self.assertFalse(opened)
        self.assertEqual(taken, 36)
        self.assertIn("stayed shut for 3 minutes", said[-1])
        self.assertEqual(sum("Waiting" in line for line in said), 2)

    def test_the_time_limit_is_on_the_clock_when_each_sample_is_slow(self):
        # top takes about 6 s for a 5 s sample: 3 minutes is 30 such samples, not 36.
        opened, taken, _ = self.run_gate([1.0], minutes=3, seconds_each=6)
        self.assertFalse(opened)
        self.assertEqual(taken, 30)

    def test_a_short_limit_still_waits_one_full_minute_of_samples(self):
        opened, taken, _ = self.run_gate([1.0], minutes=0)
        self.assertFalse(opened)
        self.assertEqual(taken, 12)

    def test_the_idle_share_is_the_second_sample_of_top(self):
        with mock.patch.object(gate.subprocess, "run", return_value=subprocess.CompletedProcess([], 0, stdout=TOP)):
            self.assertEqual(gate.idle_now(), 17.5)

    def test_exit_codes_say_open_timed_out_or_unreadable(self):
        with mock.patch("builtins.print"):
            with mock.patch.object(gate, "idle_now", return_value=80.0):
                self.assertEqual(gate.main([]), 0)
            with mock.patch.object(gate, "idle_now", return_value=1.0):
                self.assertEqual(gate.main(["--minutes", "0"]), 1)
            with mock.patch.object(gate, "idle_now", side_effect=subprocess.CalledProcessError(1, "top")):
                self.assertEqual(gate.main([]), 2)


if __name__ == "__main__":
    unittest.main()
