// A browser run that is killed hard (SIGKILL, a crash) leaves its servers up on its checkout's ports, and the next run
// there stops with "already used". A new run stops them first. It stops a listener on one of those ports only when the
// listener is a Python process, runs in this checkout's backend folder, and no run holds it any more: the shell and
// uv above it lead to pid 1, not to a live Playwright. It reads each process by its pid and its name, never by its
// command line, which can hold a key.
//   node e2e/stale-servers.mjs <port> ...   stops this checkout's stale servers on those ports (tools/check.py)
import { execFileSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { basename } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

// What Playwright's server command runs in: /bin/sh, then uv, then Python.
const WRAPPERS = new Set(["sh", "bash", "dash", "uv"]);
const STOP_WITHIN_MS = 5_000;

const asked = (command, args) => {
  try {
    return execFileSync(command, args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  } catch {
    return "";
  }
};
const field = (out, key) => out.split("\n").find((line) => line.startsWith(key))?.slice(1);
const listenerOn = (port) => Number(field(asked("lsof", ["-nP", `-iTCP:${port}`, "-sTCP:LISTEN", "-Fp"]), "p")) || undefined;
const nameOf = (pid) => basename(asked("ps", ["-o", "comm=", "-p", String(pid)]).trim());
const parentOf = (pid) => Number(asked("ps", ["-o", "ppid=", "-p", String(pid)]).trim()) || undefined;
const folderOf = (pid) => field(asked("lsof", ["-a", "-p", String(pid), "-d", "cwd", "-Fn"]), "n");
const pause = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

function leftBehind(pid, backend) {
  if (!/^python/i.test(nameOf(pid)) || folderOf(pid) !== backend) return false;
  let above = parentOf(pid);
  while (above && above !== 1 && WRAPPERS.has(nameOf(above))) above = parentOf(above);
  return above === 1;
}

function stop(pid, port) {
  for (const signal of ["SIGTERM", "SIGKILL"]) {
    try {
      process.kill(pid, signal);
    } catch {
      return;
    }
    for (let waited = 0; waited < STOP_WITHIN_MS && listenerOn(port) === pid; waited += 100) pause(100);
    if (listenerOn(port) !== pid) return;
  }
}

export function clearStaleServers({ ports, backend = fileURLToPath(new URL("../../backend", import.meta.url)), say = console.log }) {
  const ours = realpathSync(backend);
  for (const port of ports) {
    const pid = listenerOn(port);
    if (!pid || !leftBehind(pid, ours)) continue;
    say(`A server left by a browser run that did not end well held port ${port} (pid ${pid}). This run stops it.`);
    stop(pid, port);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  clearStaleServers({ ports: process.argv.slice(2).map(Number) });
}
