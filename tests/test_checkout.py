"""One rule names each checkout's test port and databases, and every reader takes the names from it."""

from __future__ import annotations

import contextlib
import io
import json
import os
import socket
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from backend.config import checkout
from tools import check, push_check

ROOT = Path(__file__).resolve().parent.parent
RULE = ROOT / "backend" / "config" / "checkout.py"
READERS = ("frontend", "tools", "backend", ".github", "docs/working", ".claude")


def tracked_text():
    for name in subprocess.run(["git", "ls-files", *READERS], cwd=ROOT, capture_output=True, text=True, check=True).stdout.splitlines():
        path = ROOT / name
        if path.is_file() and path != RULE and path.suffix in {".py", ".ts", ".tsx", ".md", ".yml", ".json", ".mjs"} and path.name != "bun.lock":
            yield name, path.read_text(encoding="utf-8", errors="replace")


class TheRuleTest(unittest.TestCase):
    def test_two_paths_get_different_names_and_one_path_keeps_its_own(self):
        one, other = checkout.names(Path("/work/.worktrees/a")), checkout.names(Path("/work/.worktrees/b"))
        self.assertTrue(set(checkout.databases(one)).isdisjoint(checkout.databases(other)))
        self.assertTrue({slot["port"] for slot in one["workers"]}.isdisjoint(slot["port"] for slot in other["workers"]))
        self.assertEqual(one, checkout.names(Path("/work/.worktrees/a")))

    def test_each_worker_has_a_port_and_a_database_of_its_own_and_the_template_is_none_of_them(self):
        found = checkout.names(Path("/work/.worktrees/a"))
        ports = [slot["port"] for slot in found["workers"]]
        databases = [slot["database"] for slot in found["workers"]]
        self.assertEqual(len(found["workers"]), checkout.SLOTS)
        self.assertEqual(ports, list(range(ports[0], ports[0] + checkout.SLOTS)))
        self.assertEqual(len(set(databases)), checkout.SLOTS)
        self.assertNotIn(found["template"], databases)
        self.assertTrue(found["template"].endswith("_tpl"))
        self.assertTrue(all(database.endswith(f"_w{number}") for number, database in enumerate(databases)))

    def test_two_checkouts_share_all_their_ports_or_none(self):
        # Ports of two checkouts that overlap in part would let one checkout's worker answer for another's.
        blocks = {tuple(slot["port"] for slot in checkout.names(Path(f"/work/{number}"))["workers"]) for number in range(400)}
        taken = [port for block in blocks for port in block]
        self.assertEqual(len(taken), len(set(taken)))

    def test_the_names_are_usable_ports_and_postgres_names(self):
        for number in range(200):
            found = checkout.names(Path(f"/work/{number}"))
            for slot in found["workers"]:
                self.assertTrue(1024 < slot["port"] < 32768, found)
            for database in checkout.databases(found):
                self.assertRegex(database, r"^[a-z0-9_]{1,63}$")
            self.assertEqual(len(set(checkout.databases(found))), len(checkout.databases(found)))

    def test_the_databases_of_a_checkout_are_the_template_each_workers_the_test_database_and_the_one_of_earlier_runs(self):
        found = checkout.names(Path("/work/a"))
        self.assertEqual(
            checkout.databases(found),
            [found["template"], *(slot["database"] for slot in found["workers"]), found["template"].removesuffix("_tpl"), found["test_database"]],
        )

    def test_the_file_prints_what_the_function_gives_with_the_worker_count(self):
        run = [sys.executable, str(RULE)]
        quiet = {key: value for key, value in os.environ.items() if key != checkout.WORKERS_SETTING}
        printed = json.loads(subprocess.run(run, capture_output=True, text=True, check=True, env=quiet).stdout)
        self.assertEqual(printed, {**checkout.names(ROOT), "count": checkout.WORKERS})
        printed = json.loads(subprocess.run([*run, "/work/a"], capture_output=True, text=True, check=True, env={**quiet, checkout.WORKERS_SETTING: "2"}).stdout)
        self.assertEqual(printed, {**checkout.names(Path("/work/a")), "count": 2})


    def test_a_path_through_a_link_gets_the_names_of_the_folder_it_links_to(self):
        with tempfile.TemporaryDirectory() as folder:
            link = Path(folder) / "through a link"
            link.symlink_to(ROOT, target_is_directory=True)
            self.assertEqual(checkout.names(link), checkout.names(ROOT))
            printed = subprocess.run([sys.executable, str(link / "backend" / "config" / "checkout.py")], capture_output=True, text=True, check=True).stdout
            self.assertEqual(json.loads(printed)["template"], checkout.names(ROOT)["template"])


class WorkerCountTest(unittest.TestCase):
    def test_no_setting_gives_the_measured_count_and_a_setting_gives_its_own(self):
        self.assertEqual(checkout.worker_count({}), checkout.WORKERS)
        self.assertEqual(checkout.worker_count({checkout.WORKERS_SETTING: ""}), checkout.WORKERS)
        self.assertEqual(checkout.worker_count({checkout.WORKERS_SETTING: "1"}), 1)
        self.assertEqual(checkout.worker_count({checkout.WORKERS_SETTING: str(checkout.SLOTS)}), checkout.SLOTS)
        self.assertTrue(4 <= checkout.WORKERS <= 6)

    def test_a_count_with_no_slot_for_it_stops_and_says_what_to_give(self):
        for asked in ("0", str(checkout.SLOTS + 1), "two", "-3", "2.5"):
            with self.subTest(asked=asked), self.assertRaises(ValueError) as said:
                checkout.worker_count({checkout.WORKERS_SETTING: asked})
            self.assertIn(f"{checkout.WORKERS_SETTING}=", str(said.exception))
            self.assertIn(f"1 to {checkout.SLOTS}", str(said.exception))

    def test_the_file_stops_on_such_a_count_and_says_why(self):
        done = subprocess.run([sys.executable, str(RULE)], capture_output=True, text=True, check=False, env={**os.environ, checkout.WORKERS_SETTING: "99"})
        self.assertNotEqual(done.returncode, 0)
        self.assertEqual(done.stdout, "")
        self.assertIn(f"1 to {checkout.SLOTS}", done.stderr)


class EveryReaderTest(unittest.TestCase):
    def test_no_tracked_file_fixes_a_port_or_a_database_of_its_own(self):
        for name, text in tracked_text():
            self.assertNotRegex(text, r"\b879[12]\b|invitations_e2e|invitations_demo", name)

    def test_no_tracked_file_tells_a_reader_to_set_or_pass_a_port(self):
        for name, text in tracked_text():
            self.assertNotRegex(text, r"(?i)\bport\b[^\n]*\.env\.local|\.env\.local[^\n]*\bport\b|\bpath and port\b", name)

    def test_the_playwright_config_takes_its_names_from_the_rule(self):
        text = (ROOT / "frontend" / "playwright.config.ts").read_text(encoding="utf-8")
        self.assertIn("../backend/config/checkout.py", text)
        self.assertRegex(text, r"const \{ port: PORT, database: DATABASE \} = names\.workers\[SLOT\]")
        self.assertIn("process.env.TEST_PARALLEL_INDEX", text)
        self.assertNotRegex(text, r"(?:PORT|DATABASE) = DEMO_RUN")
        self.assertIn("`${database}-mail`", text)
        self.assertIn("MAIL_FOLDER = mailFolder(DATABASE)", text)
        self.assertIn("MAIL_STAND_IN: mailFolder(database)", text)

    def test_the_browser_tests_take_the_database_only_from_the_config(self):
        for path in (ROOT / "frontend" / "e2e").glob("*.ts"):
            text = path.read_text(encoding="utf-8")
            self.assertNotRegex(text, r"const DATABASE\b|postgresql:///[a-z]", path.name)
        self.assertIn("DATABASE]", (ROOT / "frontend" / "e2e" / "fresh.ts").read_text(encoding="utf-8"))


class PortInUseTest(unittest.TestCase):
    def test_it_sees_a_real_listener_and_then_its_absence(self):
        with socket.socket() as listener:
            listener.bind(("127.0.0.1", 0))
            listener.listen()
            port = listener.getsockname()[1]
            self.assertTrue(check.port_in_use(port))
        self.assertFalse(check.port_in_use(port))


class CheckBeforeTheBrowserTest(unittest.TestCase):
    def run_browser(self, *, in_use, workers="6"):
        ran = []
        asked = []
        busy = in_use if callable(in_use) else lambda port: in_use
        with (
            mock.patch.object(check, "run", lambda what, command, where, env=None: ran.append(command)),
            mock.patch.object(check, "port_in_use", lambda port: asked.append(port) or busy(port)),
            mock.patch.object(check, "clear_stale_servers"),
            mock.patch.dict("os.environ", {checkout.WORKERS_SETTING: workers}),
            mock.patch("sys.stdout") as said,
        ):
            try:
                check.browser(False)
                stopped = False
            except SystemExit:
                stopped = True
        self.asked = asked
        return ran, stopped, "".join(call.args[0] for call in said.write.call_args_list)

    def test_a_port_in_use_stops_the_run_and_names_the_port_and_the_way_out(self):
        ran, stopped, said = self.run_browser(in_use=True)
        port = str(checkout.names()["workers"][0]["port"])
        self.assertTrue(stopped)
        self.assertEqual(ran, [])
        self.assertIn(f"lsof -nP -iTCP:{port} -sTCP:LISTEN", said)

    def test_a_later_workers_port_in_use_stops_the_run_and_names_that_port(self):
        port = checkout.names()["workers"][4]["port"]
        ran, stopped, said = self.run_browser(in_use=lambda asked: asked == port, workers="5")
        self.assertTrue(stopped)
        self.assertEqual(ran, [])
        self.assertIn(f"lsof -nP -iTCP:{port} -sTCP:LISTEN", said)

    def test_it_checks_the_port_of_each_worker_the_run_starts_and_no_other(self):
        ports = [slot["port"] for slot in checkout.names()["workers"]]
        for workers in ("1", "3", str(checkout.SLOTS)):
            with self.subTest(workers=workers):
                self.run_browser(in_use=False, workers=workers)
                self.assertEqual(sorted(set(self.asked)), ports[: int(workers)])

    def test_a_worker_count_with_no_slot_stops_before_any_run_and_says_what_to_give(self):
        ran, stopped, said = self.run_browser(in_use=False, workers="12")
        self.assertTrue(stopped)
        self.assertEqual(ran, [])
        self.assertIn(f"Give 1 to {checkout.SLOTS}", said)

    def test_a_free_port_runs_and_says_which_names_this_checkout_has(self):
        ran, stopped, said = self.run_browser(in_use=False, workers="3")
        workers = checkout.names()["workers"]
        self.assertFalse(stopped)
        self.assertEqual(len(ran), 2)
        self.assertIn("3 workers", said)
        self.assertIn(f"ports {workers[0]['port']} to {workers[2]['port']}", said)
        self.assertIn(workers[0]["database"], said)

    def run_main(self, *, in_use):
        # The push hook trusts this checkout's pass record: a stood-in run must neither write nor remove it.
        record = push_check.pass_file(check.ROOT)
        before = record.read_bytes() if record.exists() else None
        parts = []
        with (
            mock.patch("sys.argv", ["check.py", "--browser"]),
            mock.patch.object(check, "port_in_use", return_value=in_use),
            mock.patch.object(check, "clear_stale_servers"),
            mock.patch.dict("os.environ", {checkout.WORKERS_SETTING: ""}),
            mock.patch.object(check, "root", lambda: parts.append("root")),
            mock.patch.object(check, "backend", lambda: parts.append("backend")),
            mock.patch.object(check, "frontend", lambda: parts.append("frontend")),
            mock.patch.object(check, "browser", lambda safari, affected=None: parts.append("browser")),
            mock.patch.object(check, "push_check"),
            mock.patch("sys.stdout"),
        ):
            try:
                check.main()
            except SystemExit:
                parts.append("stopped")
        self.assertEqual(record.read_bytes() if record.exists() else None, before)
        return parts

    def test_a_port_in_use_stops_a_browser_run_before_the_other_checks(self):
        self.assertEqual(self.run_main(in_use=True), ["stopped"])
        self.assertEqual(self.run_main(in_use=False), ["root", "backend", "frontend", "browser"])


NO_PG_SETTINGS = {"PGHOST": "", "PGHOSTADDR": "", "PGSERVICE": ""}


class BackendTestsTest(unittest.TestCase):
    def run_backend(self, address):
        ran = []
        said = io.StringIO()
        with (
            mock.patch.dict("os.environ", {"DATABASE_URL": address, **NO_PG_SETTINGS}),
            mock.patch.object(check, "run", lambda what, command, where, env=None: ran.append(command)),
            mock.patch.object(check, "same"),
            contextlib.redirect_stdout(said),
        ):
            try:
                check.backend()
                stopped = False
            except SystemExit:
                stopped = True
        return ran, stopped, said.getvalue()

    def test_a_leftover_test_database_never_asks_a_question(self):
        ran, _, _ = self.run_backend("postgresql:///invitations")
        tests = next(command for command in ran if command[:5] == ["uv", "run", "python", "manage.py", "test"])
        self.assertIn("--noinput", tests)

    def test_a_server_elsewhere_stops_before_any_command_and_names_only_the_host(self):
        ran, stopped, said = self.run_backend("postgresql://someone:a-secret-word@db.example.invalid:6543/somedb")
        self.assertTrue(stopped)
        self.assertEqual(ran, [])
        self.assertIn("db.example.invalid", said)
        self.assertIn("Unset DATABASE_URL", said)
        for private in ("someone", "a-secret-word", "somedb", "6543", "postgresql://"):
            self.assertNotIn(private, said)

    def test_a_conninfo_option_stops_before_any_command_and_quotes_none_of_it(self):
        ran, stopped, said = self.run_backend("postgresql:///somedb?conninfo=host%3Ddb.example.invalid%20password%3Da-secret-word")
        self.assertTrue(stopped)
        self.assertEqual(ran, [])
        self.assertIn("a conninfo option", said)
        for private in ("a-secret-word", "db.example.invalid", "somedb"):
            self.assertNotIn(private, said)

    def test_a_list_of_a_socket_folder_and_a_server_stops_and_names_the_server(self):
        ran, stopped, said = self.run_backend("postgresql:///somedb?host=/tmp,db.example.invalid")
        self.assertTrue(stopped)
        self.assertEqual(ran, [])
        self.assertIn("db.example.invalid", said)

    def test_an_address_that_cannot_be_read_stops_and_quotes_none_of_it(self):
        ran, stopped, said = self.run_backend("postgresql://someone:a-secret-word@db.example.invalid:not-a-port/somedb")
        self.assertTrue(stopped)
        self.assertEqual(ran, [])
        self.assertIn("could not read", said)
        for private in ("someone", "a-secret-word", "db.example.invalid", "not-a-port"):
            self.assertNotIn(private, said)

    def test_this_machines_addresses_run_the_checks(self):
        for address in ("postgresql://postgres:postgres@localhost:5432/invitations", "postgresql://127.0.0.1/invitations", "postgresql://[::1]/invitations", "postgresql:///invitations", "postgresql:///invitations?host=/tmp"):
            ran, stopped, said = self.run_backend(address)
            self.assertFalse(stopped, said)
            self.assertTrue(ran, address)


if __name__ == "__main__":
    unittest.main()
