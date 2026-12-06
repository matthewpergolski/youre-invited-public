"""frontend/e2e/run-lock.mjs: one browser run at a time on this computer, across every checkout."""

from __future__ import annotations

import json
import os
import shutil
import signal
import subprocess
import sys
import tempfile
import time
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LOCK_MODULE = ROOT / "frontend" / "e2e" / "run-lock.mjs"
NODE = shutil.which("node")
PLAYWRIGHT = ROOT / "frontend" / "node_modules" / "@playwright" / "test" / "cli.js"

# A run takes its turn, says when it has it, holds it, says when it gives it back, and gives it back.
RUN = """
import { takeTurn } from %s;
const giveBack = await takeTurn(%s);
console.log("got " + Date.now());
await new Promise((done) => setTimeout(done, %d));
console.log("gave " + Date.now());
giveBack();
"""


def lock_file(home: Path) -> Path:
    caches = home / "Library" / "Caches" if sys.platform == "darwin" else home / ".cache"
    return caches / "youre-invited" / "browser-run.lock"


@unittest.skipUnless(NODE, "needs Node")
class RunLockTest(unittest.TestCase):
    def setUp(self):
        self.home = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.home, ignore_errors=True)

    def env(self, **extra: str) -> dict:
        env = {key: value for key, value in os.environ.items() if key not in {"CI", "BROWSER_RUN_LOCK", "XDG_CACHE_HOME"}}
        return {**env, "HOME": str(self.home), **extra}

    def start(self, hold_ms: int, options: dict | None = None, **extra: str) -> subprocess.Popen:
        return self.node(RUN % (json.dumps(LOCK_MODULE.as_uri()), json.dumps(options or {}), hold_ms), **extra)

    def node(self, script: str, **extra: str) -> subprocess.Popen:
        script = script.replace("LOCK_MODULE", json.dumps(LOCK_MODULE.as_uri()))
        return subprocess.Popen([NODE, "--input-type=module", "-e", script], env=self.env(**extra), stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)

    def finish(self, run: subprocess.Popen, within: float = 20, code: int = 0) -> str:
        try:
            out, _ = run.communicate(timeout=within)
        except subprocess.TimeoutExpired:
            run.kill()
            out, _ = run.communicate()
            self.fail(f"the run did not finish within {within} s. It said:\n{out}")
        self.assertEqual(run.returncode, code, out)
        return out

    def stamp(self, out: str, word: str) -> int:
        return next(int(line.split()[1]) for line in out.splitlines() if line.startswith(word + " "))

    def hold_lock_as(self, pid: int, started: str | None = "Thu Nov 12 20:00:00 2026") -> Path:
        lock = lock_file(self.home)
        lock.parent.mkdir(parents=True, exist_ok=True)
        record = {"pid": pid, "started": started, "since": "2026-11-12T20:00:00.000Z", "checkout": "/some/other/checkout/frontend", "run": "test"}
        lock.write_text(json.dumps({key: value for key, value in record.items() if value is not None}))
        return lock

    def dead_pid(self) -> int:
        return int(subprocess.run([NODE, "-e", "console.log(process.pid)"], capture_output=True, text=True, check=True).stdout)

    def wait_for_lock(self) -> Path:
        lock = lock_file(self.home)
        deadline = time.monotonic() + 10
        while not lock.exists() and time.monotonic() < deadline:
            time.sleep(0.05)
        self.assertTrue(lock.exists(), "a run took the turn")
        return lock

    def test_two_runs_at_once_take_turns_and_the_second_says_who_it_waits_for(self):
        first = self.start(3000)
        lock = self.wait_for_lock()
        second = self.start(0)
        first_out, second_out = self.finish(first), self.finish(second)
        self.assertGreaterEqual(self.stamp(second_out, "got"), self.stamp(first_out, "gave"), "the second run starts only after the first gives the turn back")
        self.assertIn(f"pid {first.pid}", second_out, "the second run names the run it waits for")
        self.assertFalse(lock.exists(), "the last run gives the turn back")

    def waiting(self, hold_ms: int, options: dict | None = None) -> subprocess.Popen:
        """A run that starts now, and returns once it says that it waits."""
        run = self.start(hold_ms, options)
        line = run.stdout.readline()
        self.assertIn("This run waits", line)
        return run

    def test_runs_take_the_turn_in_the_order_they_came_and_a_run_that_just_gave_it_back_goes_last(self):
        # The holder gives the turn back and asks for it again at once: it came last, so three runs that waited go first.
        holder = self.node("""
        import { takeTurn } from LOCK_MODULE;
        const giveBack = await takeTurn();
        console.log("holding");
        await new Promise((done) => process.stdin.once("data", done));
        giveBack();
        const again = await takeTurn({ say: () => {} });
        console.log("got " + Date.now());
        again();
        process.exit(0);
        """)
        self.assertEqual(holder.stdout.readline().strip(), "holding")
        first, second, third = (self.waiting(300) for _ in range(3))
        holder.stdin.write("go\n")
        holder.stdin.flush()
        got = [self.stamp(self.finish(run, within=40), "got") for run in (first, second, third, holder)]
        self.assertEqual(got, sorted(got), "first, second, third, then the run that came back")

    def test_a_run_that_died_while_it_waited_does_not_hold_up_the_line(self):
        holder = self.start(2000)
        self.wait_for_lock()
        gone = self.waiting(0)
        gone.kill()
        gone.communicate()
        later = self.waiting(0)
        self.finish(holder)
        self.assertIn("got", self.finish(later, within=15))

    def test_a_stopped_run_at_the_head_of_the_line_does_not_hold_up_the_runs_behind_it(self):
        # Ctrl-Z or a debugger stops a waiting run: it is alive, but it no longer looks for its turn.
        holder = self.start(3000)
        self.wait_for_lock()
        stopped = self.waiting(0)
        self.addCleanup(stopped.communicate)
        self.addCleanup(stopped.kill)
        os.kill(stopped.pid, signal.SIGSTOP)
        later = self.waiting(0, {"staleMs": 5000})
        self.finish(holder)
        out = self.finish(later, within=20)
        self.assertIn(f"waits behind pid {stopped.pid}", out, "with no holder, the run names the run it waits behind")
        self.assertIn("got", out)

    def test_a_live_run_that_waits_longer_than_the_stale_limit_keeps_its_place(self):
        holder = self.start(9000)
        self.wait_for_lock()
        first = self.waiting(0)
        second = self.waiting(0, {"staleMs": 4000})
        self.finish(holder)
        got = [self.stamp(self.finish(run, within=30), "got") for run in (first, second)]
        self.assertLess(got[0], got[1], "the first run, which kept looking for its turn, goes first")

    def test_a_ticket_goes_stale_well_after_a_live_run_last_looked_and_within_a_minute(self):
        out = self.finish(self.node("import { LOOK_EVERY_MS, STALE_MS } from LOCK_MODULE; console.log(LOOK_EVERY_MS, STALE_MS);"))
        look, stale = map(int, out.split())
        self.assertGreaterEqual(stale, 10 * look)
        self.assertLessEqual(stale, 60_000)

    def test_a_run_that_cannot_read_its_own_start_time_still_takes_a_free_turn(self):
        tools = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, tools, ignore_errors=True)
        (tools / "ps").write_text("#!/bin/sh\nexit 1\n")
        (tools / "ps").chmod(0o755)
        out = self.finish(self.start(0, PATH=f"{tools}{os.pathsep}{os.environ['PATH']}"), within=10)
        self.assertIn("got", out)

    def test_a_half_written_ticket_left_by_a_crash_is_removed_and_one_being_written_is_left(self):
        line = Path(f"{lock_file(self.home)}.line")
        line.mkdir(parents=True)
        old, new = line / "000001763000000-1.json.draft", line / "000001763000001-2.json.draft"
        for draft in (old, new):
            draft.write_text("{")
        long_ago = time.time() - 120
        os.utime(old, (long_ago, long_ago))
        self.assertIn("got", self.finish(self.start(0), within=10))
        self.assertFalse(old.exists(), "the crash's leftover is gone")
        self.assertTrue(new.exists(), "a ticket another run writes now is left alone")

    def test_a_turn_left_by_a_run_that_died_is_taken_over(self):
        # The second record has no start time: an earlier version of the lock wrote none.
        for started in ("Thu Nov 12 20:00:00 2026", None):
            with self.subTest(started=started):
                lock = self.hold_lock_as(self.dead_pid(), started)
                out = self.finish(self.start(0), within=15)
                self.assertIn("got", out)
                self.assertFalse(lock.exists())

    def test_while_another_run_takes_over_a_dead_turn_this_one_waits_and_a_guard_left_by_a_crash_goes(self):
        lock = self.hold_lock_as(self.dead_pid())
        guard = Path(f"{lock}.taking-over")
        guard.write_text("1")
        run = self.start(0)
        time.sleep(4)
        self.assertIsNone(run.poll(), "the run waits while the other run's take-over goes on")
        self.assertTrue(lock.exists(), "the dead turn is left to the other run")
        # The other run died in its take-over: its guard grows old, and this run takes the turn.
        old = time.time() - 60
        os.utime(guard, (old, old))
        self.assertIn("got", self.finish(run, within=15))
        self.assertFalse(guard.exists())

    def test_a_lock_or_a_ticket_that_cannot_be_read_does_not_stop_the_runs(self):
        # A crash or a full disk can leave the file empty or cut short: it names no process, so no process holds it.
        lock = lock_file(self.home)
        line = Path(f"{lock}.line")
        line.mkdir(parents=True)
        for text in ("", '{"pid": 12'):
            with self.subTest(text=text):
                lock.write_text(text)
                ticket = line / "000001763000000-1.json"
                ticket.write_text(text)
                said = subprocess.run([NODE, str(LOCK_MODULE)], env=self.env(), capture_output=True, text=True, timeout=10, check=False)
                self.assertEqual(said.returncode, 0, "node e2e/run-lock.mjs says who holds the turn: " + said.stderr)
                self.assertIn("got", self.finish(self.start(0), within=15))
                self.assertFalse(lock.exists())
                self.assertFalse(ticket.exists())

    def test_a_stopped_run_that_holds_the_turn_loses_it_once_its_cap_and_grace_are_long_past(self):
        # Ctrl-Z, SIGSTOP, or a hang: the holder is alive, but its cap cannot fire, so it would hold the turn for good.
        # The graces are longer than the 2 s between two looks of a waiting run, so a bound without them shows.
        holder = self.start(60_000, {"capMs": 1000, "graceMs": 2500})
        self.addCleanup(holder.communicate)
        self.addCleanup(holder.kill)
        took = self.stamp(holder.stdout.readline(), "got")
        os.kill(holder.pid, signal.SIGSTOP)
        out = self.finish(self.start(0), within=15)
        self.assertIn(f"pid {holder.pid}", out, "the run names the stopped run whose turn it takes")
        self.assertGreaterEqual(self.stamp(out, "got") - took, 1000 + 2 * 2500, "not before the holder's cap and two graces")

    def test_a_run_that_waited_longer_than_two_graces_keeps_its_whole_cap_once_it_takes_the_turn(self):
        # The time a run would have ended by counts from when it takes the turn. Counted from when it began to wait, a run
        # that waited long would be past that time while it is alive, and the run behind it would go at the same time.
        holder = self.start(5000)
        self.wait_for_lock()
        waited = self.node("""
        import { takeTurn } from LOCK_MODULE;
        process.on("SIGINT", () => { console.log("stopped " + Date.now()); process.exit(130); });
        console.log("asked " + Date.now());
        await takeTurn({ capMs: 3000, graceMs: 1000 });
        console.log("got " + Date.now());
        await new Promise((done) => setTimeout(done, 20_000));
        """)
        asked = self.stamp(waited.stdout.readline(), "asked")
        self.assertIn("This run waits", waited.stdout.readline())
        behind = self.waiting(0)
        self.finish(holder)
        waited_out = self.finish(waited, within=30, code=130)
        behind_out = self.finish(behind, within=30)
        got, stopped = self.stamp(waited_out, "got"), self.stamp(waited_out, "stopped")
        # Counted from the wait, the end time would come the wait less the two graces before the run ends. That time must be
        # longer than the 2 s between two looks of the run behind it, so that the run behind it looks in that time.
        self.assertGreater(got - asked, 2 * 1000 + 2000, "the run waited longer than its two graces and one look of the run behind it")
        self.assertGreaterEqual(stopped - got, 2900, "its own cap ends it, a full cap after it took the turn")
        self.assertNotIn("past the time", behind_out, "the run behind it never judges it stopped or hung")
        self.assertGreaterEqual(self.stamp(behind_out, "got"), stopped, "the run behind it goes only after it ends")

    def test_a_turn_held_by_a_record_with_no_end_time_is_taken_over_a_cap_and_two_graces_after_it_was_taken(self):
        # An earlier version of the lock wrote no end time. Its holder here is alive (this test's own process) and never
        # gives the turn back. Its `since` is long ago: that is when it began to wait, not when it took the turn.
        started = subprocess.run(["ps", "-o", "lstart=", "-p", str(os.getpid())], env={**os.environ, "LC_ALL": "C", "TZ": "UTC"}, capture_output=True, text=True, check=True).stdout.strip()
        lock = self.hold_lock_as(os.getpid(), started)
        took = lock.stat().st_mtime * 1000
        out = self.finish(self.start(0, {"capMs": 1000, "graceMs": 2500}), within=20)
        self.assertIn("past the time it would have ended by", out)
        self.assertGreaterEqual(self.stamp(out, "got") - took, 1000 + 2 * 2500, "not before a cap and two graces after the holder took the turn")

    def test_a_turn_held_by_a_record_with_no_end_time_that_was_taken_long_ago_is_taken_over_at_the_first_look(self):
        # The bound counts from when the holder took the turn, which is its lock file's time, not from when this run
        # first sees the record.
        started = subprocess.run(["ps", "-o", "lstart=", "-p", str(os.getpid())], env={**os.environ, "LC_ALL": "C", "TZ": "UTC"}, capture_output=True, text=True, check=True).stdout.strip()
        lock = self.hold_lock_as(os.getpid(), started)
        long_ago = time.time() - 7
        os.utime(lock, (long_ago, long_ago))
        asked = time.time() * 1000
        out = self.finish(self.start(0, {"capMs": 1000, "graceMs": 2500}), within=20)
        self.assertIn("past the time it would have ended by", out)
        self.assertLess(self.stamp(out, "got") - asked, 4000, "at its first look, for a cap and two graces have passed since the holder took the turn")

    def test_a_turn_held_by_a_live_run_is_not_taken_over(self):
        holder = self.start(60_000)
        self.addCleanup(holder.communicate)
        self.addCleanup(holder.kill)
        lock = self.wait_for_lock()
        run = self.start(0)
        time.sleep(5)
        self.assertIsNone(run.poll(), "the run still waits")
        run.kill()
        run.communicate()
        self.assertEqual(json.loads(lock.read_text())["pid"], holder.pid)

    def test_a_turn_whose_pid_a_new_process_now_has_is_taken_over(self):
        # After a crash or a reboot, the dead holder's pid can belong to another process: here, this test's own.
        lock = self.hold_lock_as(os.getpid())
        out = self.finish(self.start(0), within=15)
        self.assertIn("got", out)
        self.assertFalse(lock.exists())

    def test_playwrights_global_setup_takes_the_turn_and_returns_what_gives_it_back(self):
        script = """
        import { existsSync } from "node:fs";
        import globalSetup, { LOCK } from LOCK_MODULE;
        const teardown = await globalSetup();
        console.log("held " + existsSync(LOCK));
        await teardown();
        console.log("after teardown " + existsSync(LOCK));
        """
        out = self.finish(self.node(script))
        self.assertIn("held true", out)
        self.assertIn("after teardown false", out)

    def test_a_run_gives_back_only_its_own_turn(self):
        # Another run took the turn over from this one (it judged this one dead): this run's end leaves that turn alone.
        script = """
        import { readFileSync, writeFileSync } from "node:fs";
        import { LOCK, takeTurn } from LOCK_MODULE;
        const giveBack = await takeTurn();
        writeFileSync(LOCK, JSON.stringify({ pid: 1, started: "then", since: "2026-11-12T20:00:00.000Z", checkout: "/other", run: "test" }));
        giveBack();
        console.log("holder " + JSON.parse(readFileSync(LOCK, "utf8")).pid);
        """
        self.assertIn("holder 1", self.finish(self.node(script)))

    def test_a_take_over_leaves_a_turn_that_a_live_run_took_after_the_dead_one(self):
        # Two runs saw the same dead holder; the other one took over first and holds the turn now. This run's take-over
        # comes a moment later, and must not remove that turn. Only takeOver can be timed to land in that moment.
        script = """
        import { readFileSync } from "node:fs";
        import { LOCK, takeOver, takeTurn } from LOCK_MODULE;
        await takeTurn();
        takeOver({ pid: 2 ** 22 + 1, started: "then", since: "2026-11-12T20:00:00.000Z" });
        console.log("holder " + JSON.parse(readFileSync(LOCK, "utf8")).pid + " me " + process.pid);
        """
        out = self.finish(self.node(script))
        holder, me = out.split("holder ")[1].split(" me ")
        self.assertEqual(holder.strip(), me.strip(), out)

    def test_a_run_that_ends_without_giving_the_turn_back_leaves_it_free(self):
        # Playwright skips its teardown when its own time limit ends a run; the turn must not outlive the process.
        out = self.finish(self.node("import { takeTurn } from LOCK_MODULE; await takeTurn(); console.log('got'); process.exit(0);"))
        self.assertIn("got", out)
        self.assertFalse(lock_file(self.home).exists())

    def test_a_run_that_holds_the_turn_past_its_cap_is_stopped_and_the_turn_is_free(self):
        script = """
        import { takeTurn } from LOCK_MODULE;
        process.on("SIGINT", () => { console.log("stopped " + Date.now()); process.exit(130); });
        await takeTurn({ capMs: 1000 });
        console.log("got " + Date.now());
        await new Promise((done) => setTimeout(done, 20_000));
        console.log("not stopped");
        """
        out = self.finish(self.node(script), within=10, code=130)
        held = self.stamp(out, "stopped") - self.stamp(out, "got")
        self.assertTrue(900 <= held < 5000, out)
        self.assertNotIn("not stopped", out)
        self.assertIn("the most one run may", out)
        self.assertFalse(lock_file(self.home).exists())

    def test_a_run_that_does_not_stop_when_asked_is_ended_and_the_turn_is_free(self):
        script = """
        import { takeTurn } from LOCK_MODULE;
        process.on("SIGINT", () => console.log("asked to stop " + Date.now()));
        await takeTurn({ capMs: 500, graceMs: 1000 });
        await new Promise((done) => setTimeout(done, 20_000));
        """
        run = self.node(script)
        out = self.finish(run, within=10, code=1)
        self.assertIn("asked to stop", out)
        self.assertFalse(lock_file(self.home).exists())

    def test_a_turn_is_capped_at_ninety_minutes(self):
        out = self.finish(self.node("import { CAP_MS, GRACE_MS } from LOCK_MODULE; console.log(CAP_MS, GRACE_MS);"))
        cap, grace = map(int, out.split())
        self.assertEqual(cap, 90 * 60_000)
        self.assertLessEqual(grace, 5 * 60_000)

    def test_a_waiting_run_says_how_many_workers_the_holder_has(self):
        holder = self.node("import globalSetup from LOCK_MODULE; await globalSetup({ workers: 6 }); console.log('got'); await new Promise((done) => setTimeout(done, 60_000));")
        self.addCleanup(holder.communicate)
        self.addCleanup(holder.kill)
        self.wait_for_lock()
        self.assertEqual(json.loads(lock_file(self.home).read_text())["workers"], 6)
        waiting = self.start(0)
        time.sleep(3)
        waiting.kill()
        out, _ = waiting.communicate()
        self.assertIn("with 6 workers", out)

    @unittest.skipUnless(PLAYWRIGHT.exists(), "needs the frontend's packages (cd frontend && bun install)")
    def test_a_playwright_run_that_reaches_the_cap_ends_with_the_turn_free(self):
        # A real run whose one test never ends: the cap stops it through Playwright's own interrupt, and the teardown
        # and the exit both find the turn already given back or give it back.
        work = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, work, ignore_errors=True)
        (work / "node_modules").symlink_to(ROOT / "frontend" / "node_modules", target_is_directory=True)
        (work / "setup.mjs").write_text(f"import {{ takeTurn }} from {json.dumps(LOCK_MODULE.as_uri())};\nexport default () => takeTurn({{ capMs: 3000 }});\n")
        (work / "playwright.config.mjs").write_text('export default { testDir: ".", testMatch: "*.spec.mjs", globalSetup: "./setup.mjs", reporter: "line", workers: 2 };\n')
        (work / "hangs.spec.mjs").write_text('import { test } from "@playwright/test";\ntest("never ends", async () => { test.setTimeout(0); await new Promise(() => {}); });\n')
        started = time.monotonic()
        run = subprocess.Popen([NODE, str(PLAYWRIGHT), "test", "-c", str(work / "playwright.config.mjs")], cwd=work, env=self.env(), stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
        try:
            out, _ = run.communicate(timeout=60)
        except subprocess.TimeoutExpired:
            run.kill()
            out, _ = run.communicate()
            self.fail(f"the capped run did not end within 60 s. It said:\n{out}")
        self.assertNotEqual(run.returncode, 0, out)
        self.assertIn("the most one run may", out)
        self.assertLess(time.monotonic() - started, 45, out)
        self.assertFalse(lock_file(self.home).exists(), out)

    def test_ci_and_the_off_switch_skip_the_lock(self):
        lock = self.hold_lock_as(os.getpid())
        for switch in ({"CI": "true"}, {"BROWSER_RUN_LOCK": "off"}):
            with self.subTest(switch=switch):
                out = self.finish(self.start(0, **switch), within=10)
                self.assertIn("got", out)
                self.assertEqual(json.loads(lock.read_text())["pid"], os.getpid(), "the held lock is left alone")


if __name__ == "__main__":
    unittest.main()
