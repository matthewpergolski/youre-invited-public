"""frontend/e2e/stale-servers.mjs: a new browser run stops the servers that a crashed run of its own checkout left."""

from __future__ import annotations

import json
import os
import shutil
import signal
import socket
import subprocess
import sys
import tempfile
import time
import unittest
from pathlib import Path
from unittest import mock

from backend.config import checkout
from tools import check

ROOT = Path(__file__).resolve().parent.parent
MODULE = ROOT / "frontend" / "e2e" / "stale-servers.mjs"
NODE = shutil.which("node")
UV = shutil.which("uv")
LISTEN = "import socket, time; s = socket.socket(); s.bind(('127.0.0.1', {port})); s.listen(); print('up', flush=True); time.sleep(120)"


def free_port() -> int:
    with socket.socket() as probe:
        probe.bind(("127.0.0.1", 0))
        return probe.getsockname()[1]


def listening(port: int) -> bool:
    with socket.socket() as probe:
        return probe.connect_ex(("127.0.0.1", port)) == 0


@unittest.skipUnless(NODE and UV and shutil.which("lsof"), "needs Node, uv, and lsof")
class StaleServersTest(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp()).resolve()
        self.addCleanup(shutil.rmtree, self.tmp, ignore_errors=True)
        self.backend = self.tmp / "checkout" / "backend"
        self.backend.mkdir(parents=True)
        (self.tmp / "other" / "backend").mkdir(parents=True)

    def wait_up(self, port: int) -> None:
        deadline = time.monotonic() + 10
        while not listening(port):
            self.assertLess(time.monotonic(), deadline, f"nothing listens on {port}")
            time.sleep(0.05)

    def stop_later(self, pid: int) -> None:
        def stop():
            try:
                os.kill(pid, signal.SIGKILL)
            except ProcessLookupError:
                pass

        self.addCleanup(stop)

    def left_behind(self, where: Path, program: list[str]) -> None:
        """A server whose run is gone, in the shape a killed Playwright run leaves: the program under a shell that does
        not exec it, and that shell's parent, which started it, has ended, so the shell's parent is now pid 1."""
        subprocess.run(["/bin/sh", "-c", f'cd "{where}" || exit 1; /bin/sh -c "\\"\\$@\\"; :" sh "$@" </dev/null >/dev/null 2>&1 &', "sh", *program], check=True)

    def listener(self, port: int) -> int:
        self.wait_up(port)
        found = subprocess.run(["lsof", "-nP", f"-iTCP:{port}", "-sTCP:LISTEN", "-t"], capture_output=True, text=True, check=True)
        pid = int(found.stdout.split()[0])
        self.stop_later(pid)
        return pid

    def above(self, pid: int) -> list[str]:
        """The names of the processes above this one, up to pid 1 or to the first that is not a shell or uv."""
        names = []
        while True:
            pid = int(subprocess.run(["ps", "-o", "ppid=", "-p", str(pid)], capture_output=True, text=True, check=True).stdout)
            name = Path(subprocess.run(["ps", "-o", "comm=", "-p", str(pid)], capture_output=True, text=True, check=True).stdout.strip()).name
            names.append("pid 1" if pid == 1 else name)
            if pid == 1 or name not in {"sh", "uv"}:
                return names

    def python_server(self, where: Path, port: int) -> int:
        """Python under uv under sh, as Playwright's server command runs it."""
        self.left_behind(where, [UV, "run", "--no-project", sys.executable, "-c", LISTEN.format(port=port)])
        pid = self.listener(port)
        self.assertEqual(self.above(pid), ["uv", "sh", "pid 1"], "the server has the shape a killed run leaves")
        return pid

    def server_of_a_live_run(self, port: int) -> subprocess.Popen:
        """A server that a run still holds: Python under uv under sh, under a live Node process, as Playwright is."""
        script = f"""
        const {{ spawn }} = require("node:child_process");
        const program = [{json.dumps(UV)}, "run", "--no-project", {json.dumps(sys.executable)}, "-c", {json.dumps(LISTEN.format(port=port))}];
        spawn("/bin/sh", ["-c", '"$@"; :', "sh", ...program], {{ cwd: {json.dumps(str(self.backend))}, stdio: "ignore" }});
        setInterval(() => {{}}, 1000);
        """
        run = subprocess.Popen([NODE, "-e", script])
        self.addCleanup(run.wait)
        self.addCleanup(run.kill)
        pid = self.listener(port)
        self.assertEqual(self.above(pid), ["uv", "sh", "node"], "the server has the shape of a live run's")
        return run

    def clear(self, ports: list[int]) -> str:
        script = f"""
        import {{ clearStaleServers }} from {json.dumps(MODULE.as_uri())};
        clearStaleServers({{ ports: {json.dumps(ports)}, backend: {json.dumps(str(self.backend))} }});
        """
        done = subprocess.run([NODE, "--input-type=module", "-e", script], capture_output=True, text=True, timeout=60, check=False)
        self.assertEqual(done.returncode, 0, done.stdout + done.stderr)
        return done.stdout

    def test_a_server_left_by_a_run_of_this_checkout_is_stopped_and_named(self):
        port = free_port()
        pid = self.python_server(self.backend, port)
        said = self.clear([port])
        self.assertFalse(listening(port), "the port is free for the new run")
        self.assertIn(f"pid {pid}", said)
        self.assertIn(str(port), said)

    def test_a_server_a_live_run_still_holds_is_left_alone(self):
        port = free_port()
        self.server_of_a_live_run(port)
        said = self.clear([port])
        self.assertTrue(listening(port))
        self.assertEqual(said, "")

    def test_a_server_left_by_another_checkouts_run_is_left_alone(self):
        port = free_port()
        self.python_server(self.tmp / "other" / "backend", port)
        self.clear([port])
        self.assertTrue(listening(port))

    def test_a_program_that_is_not_python_is_left_alone_on_this_checkouts_port(self):
        port = free_port()
        self.left_behind(self.backend, [NODE, "-e", f"require('node:net').createServer().listen({port}, '127.0.0.1')"])
        self.listener(port)
        self.clear([port])
        self.assertTrue(listening(port))

    def test_a_port_with_no_server_and_a_port_off_the_list_are_left_alone(self):
        idle, off_the_list = free_port(), free_port()
        self.python_server(self.backend, off_the_list)
        self.assertEqual(self.clear([idle]), "")
        self.assertTrue(listening(off_the_list))

    def test_the_check_command_stops_a_stale_server_of_this_checkout_before_it_checks_the_ports(self):
        # A free port stands in for the checkout's one worker: a browser run of this checkout may hold the real ports.
        port = free_port()
        pid = self.python_server(ROOT / "backend", port)
        workers = [{**checkout.names()["workers"][0], "port": port}]
        with mock.patch.dict(check.NAMES, {"workers": workers}), mock.patch.dict("os.environ", {checkout.WORKERS_SETTING: "1"}), mock.patch("sys.stdout") as said:
            check.browser_port_is_free()
        self.assertFalse(listening(port))
        self.assertIn(f"pid {pid}", "".join(call.args[0] for call in said.write.call_args_list))


if __name__ == "__main__":
    unittest.main()
