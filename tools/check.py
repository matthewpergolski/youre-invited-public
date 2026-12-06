"""Every check, with one command. Callers (CI, the push hook) only run this file.

    uv run tools/check.py                 root, backend, and frontend (no browser)
    uv run tools/check.py root            the repo-root checks only (lint, diagrams, unit tests, records, git hooks)
    uv run tools/check.py backend         one part only (or: frontend)
    uv run tools/check.py --browser       then the browser tests too (Playwright, Chrome's engine; the data-flow specs in DATA_TEST_SETUPS)
    uv run tools/check.py --browser --safari   the batch run: every spec in all four setups, Chrome's and Safari's engines
    uv run tools/check.py --browser --affected only the browser specs the changes since origin/dev need, and a smoke set

It stops at the first check that fails and says which. GitHub's checks.yml runs `root`; stack-checks.yml
runs backend or frontend. The backend's checks need a Postgres on this machine: they refuse any other, because their
tests drop and make a test database. A browser run waits its turn while another one, from any checkout, runs on this
computer (frontend/e2e/run-lock.mjs).

Each run first removes the checkout's pass. A run of every part (with or without --browser) that passes, on a
checkout with nothing that is not committed and no tracked file written during the run, keeps a pass for the commit's
files in the checkout's git folder. The push hook then does not run the checks again on those files (tools/push_check.py).
"""

import argparse
import filecmp
import json
import os
import runpy
import socket
import subprocess
import sys
import tempfile
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
# When this file is run as a script, the repo root is not on sys.path yet.
sys.path.insert(0, str(ROOT))
from tools import affected_specs, push_check

BACKEND = ROOT / "backend"
FRONTEND = ROOT / "frontend"
BROWSER = ROOT / "tests" / "browser"
API = FRONTEND / "src" / "api"
CHECKOUT = runpy.run_path(str(BACKEND / "config" / "checkout.py"))
NAMES = CHECKOUT["names"]()
THEME_FILES = (FRONTEND / "src" / "themes" / "registry.generated.ts", FRONTEND / "src" / "themes" / "mascots.generated.ts", FRONTEND / "src" / "themes" / "colours.generated.css", BACKEND / "events" / "theme_list.py", BACKEND / "events" / "mail_colours.py")


def run(what: str, command: list[str], where: Path, env: dict | None = None) -> None:
    started = time.monotonic()
    done = subprocess.run(command, cwd=where, env={**os.environ, **(env or {})}, capture_output=True, text=True, check=False)
    took = f"{time.monotonic() - started:.1f}s"
    if done.returncode:
        place = "the repo's root" if where == ROOT else f"{where.relative_to(ROOT)}/"
        print(f"FAIL  {what}  ({took})\n      {' '.join(command)}   in {place}\n")
        # Each stream's own end, the output last: Playwright names the failed tests at the end of its output, and the
        # servers' request lines fill its errors.
        for said in (done.stderr, done.stdout):
            if said.strip():
                print(said.strip()[-6000:])
        sys.exit(1)
    print(f"ok    {what}  ({took})")


def same(what: str, made: Path, kept: Path, remake: str) -> None:
    if not filecmp.cmp(made, kept, shallow=False):
        print(f"FAIL  {what}\n      {kept.relative_to(ROOT)} is out of date. Make it again: {remake}")
        sys.exit(1)
    print(f"ok    {what}")


def default_parts() -> list[str]:
    return ["root", "backend", "frontend"]


def root_steps() -> list[tuple[str, list[str], Path]]:
    """Root checks: lint, pinned Biome on browser helpers, Mermaid diagrams, unit tests, decision records, git hooks."""
    scripts = sorted(path.name for path in BROWSER.glob("*.mjs"))
    biome = BROWSER / "node_modules" / ".bin" / "biome"
    return [
        ("root: Python lint", ["uv", "run", "ruff", "check", "."], ROOT),
        ("root: browser-test packages as locked", ["npm", "ci"], BROWSER),
        ("root: lint browser tests", [str(biome), "lint", *scripts], BROWSER),
        ("root: Mermaid diagrams parse", ["node", "mermaid.mjs", "--tracked"], BROWSER),
        ("root: unit tests", ["uv", "run", "python", "-m", "unittest"], ROOT),
        ("root: decision records", ["uv", "run", "tools/check_records.py"], ROOT),
        ("root: git hooks", ["uv", "run", "tools/check_hooks.py"], ROOT),
        ("root: secrets in the notes", ["uv", "run", "tools/check_note_secrets.py"], ROOT),
    ]


def root() -> None:
    for what, command, where in root_steps():
        run(what, command, where)


def only_this_machines_postgres() -> None:
    asked = subprocess.run(["uv", "run", "python", "-c", "import json, manage; print(json.dumps(manage.servers_elsewhere()))"], cwd=BACKEND, capture_output=True, text=True, check=False)
    # Its output stays unread on a failure: an error about the address can quote part of a password.
    if asked.returncode:
        print("FAIL  backend: could not read which database server the tests would use.\n      Check that DATABASE_URL, in the shell and in backend/.env.local, is a valid address. Check that `uv run` works in backend/.")
        sys.exit(1)
    if elsewhere := json.loads(asked.stdout):
        print(f"FAIL  backend: the tests would use {', '.join(elsewhere)}. They drop and make a test database on their server, so they run only on this machine's Postgres.\n      Unset DATABASE_URL and the PG settings that name it, in the shell and in backend/.env.local, or set them to localhost. Then try again.")
        sys.exit(1)


def backend() -> None:
    only_this_machines_postgres()
    run("backend: lint", ["uv", "run", "ruff", "check", "."], BACKEND)
    run("backend: every model change has its migration", ["uv", "run", "python", "manage.py", "makemigrations", "--check", "--dry-run"], BACKEND)
    run("backend: tests", ["uv", "run", "python", "manage.py", "test", "tests", "--noinput"], BACKEND)
    with tempfile.TemporaryDirectory() as scratch:
        described = Path(scratch) / "openapi.json"
        run("backend: describe the API", ["uv", "run", "python", "manage.py", "export_api", str(described)], BACKEND)
        same("backend: the API's description in the frontend is current", described, API / "openapi.json", "cd frontend && bun run api")
    run("tools: the settings tool's tests", ["uv", "run", "python", "-m", "unittest", "tests.test_site_settings"], ROOT)


def frontend() -> None:
    run("frontend: packages as locked", ["bun", "install", "--frozen-lockfile"], FRONTEND)
    with tempfile.TemporaryDirectory() as scratch:
        types = Path(scratch) / "schema.d.ts"
        run("frontend: make the types from the API's description", ["bunx", "openapi-typescript", "src/api/openapi.json", "-o", str(types)], FRONTEND)
        same("frontend: the generated types are current", types, API / "schema.d.ts", "cd frontend && bun run api")
    with tempfile.TemporaryDirectory() as scratch:
        run("frontend: make the theme files from the theme folders", ["bun", "run", "themes", "--out", scratch], FRONTEND)
        for kept in THEME_FILES:
            same(f"frontend: {kept.name} is current", Path(scratch) / kept.name, kept, "cd frontend && bun run themes")
    run("frontend: lint", ["bun", "run", "lint"], FRONTEND)
    run("frontend: types", ["bun", "run", "types"], FRONTEND)
    run("frontend: tests", ["bun", "test"], FRONTEND)
    run("frontend: every story builds", ["bun", "run", "build-storybook"], FRONTEND)
    run("frontend: the site's build", ["bun", "run", "build"], FRONTEND)


def port_in_use(port: int) -> bool:
    with socket.socket() as probe:
        return probe.connect_ex(("127.0.0.1", port)) == 0


def browser_workers() -> list[dict]:
    """The port and the database of each worker the browser run starts."""
    try:
        return NAMES["workers"][: CHECKOUT["worker_count"]()]
    except ValueError as wrong:
        print(f"FAIL  browser: {wrong}")
        sys.exit(1)


def clear_stale_servers() -> None:
    """A browser run of this checkout that was killed hard left its servers on these ports: stop them, as the run would."""
    ports = [str(slot["port"]) for slot in NAMES["workers"]]
    said = subprocess.run(["node", "e2e/stale-servers.mjs", *ports], cwd=FRONTEND, capture_output=True, text=True, check=False).stdout.strip()
    if said:
        print("\n".join(f"      browser: {line}" for line in said.splitlines()))


def browser_port_is_free() -> None:
    clear_stale_servers()
    for port in (slot["port"] for slot in browser_workers()):
        if port_in_use(port):
            print(f"FAIL  browser: port {port} is in use, and the browser tests of this checkout need it. Another run here, a server left from one, or another program holds it.\n      See what holds it: lsof -nP -iTCP:{port} -sTCP:LISTEN. If it is yours to stop, stop it. Then try again.")
            sys.exit(1)


def say_who_holds_the_turn() -> None:
    """The run's own output stays hidden until it ends, so a run that will wait says so here."""
    if os.environ.get("CI") or os.environ.get("BROWSER_RUN_LOCK") == "off":
        return
    holder = subprocess.run(["node", "e2e/run-lock.mjs"], cwd=FRONTEND, capture_output=True, text=True, check=False).stdout.strip()
    if holder:
        print(f"      browser: this run waits its turn. Another browser run on this computer holds it: {holder}")


def browser_commands(affected: str | None) -> list[list[str]]:
    if not affected:
        return [affected_specs.PLAYWRIGHT]
    picked = affected_specs.pick(affected_specs.changed_files(affected, None))
    print("\n".join(f"      {line}" for line in affected_specs.report(picked).splitlines()))
    return picked.commands()


def browser(safari: bool, affected: str | None = None) -> None:
    browser_port_is_free()
    workers = browser_workers()
    print(f"      browser: {len(workers)} workers, on this checkout's ports {workers[0]['port']} to {workers[-1]['port']} and databases {workers[0]['database']} to {workers[-1]['database']}")
    # The browser tests load the frontend's build from the backend, on a database of their own.
    run("frontend: the site's build, for the browser", ["bun", "run", "build"], FRONTEND)
    engines = "Chrome's and Safari's engines" if safari else "Chrome's engine, and the data-flow specs where DATA_TEST_SETUPS says (frontend/playwright.config.ts)"
    commands = browser_commands(affected)
    for number, command in enumerate(commands, 1):
        what = f"the specs the changes need, {number} of {len(commands)}" if affected else "the invitation"
        say_who_holds_the_turn()
        # The batch run, before a release, runs every spec in all four setups, whatever DATA_TEST_SETUPS says.
        run(f"browser: {what}, phone and desktop, {engines}", command, FRONTEND, {"SAFARI": "1", "DATA_TEST_SETUPS": "all"} if safari else {"SAFARI": ""})


def main() -> None:
    parser = argparse.ArgumentParser(description="Every check of the repo, in one command.")
    parser.add_argument("parts", nargs="*", choices=["root", "backend", "frontend"], help="one part only; root+stack when none is named")
    parser.add_argument("--browser", action="store_true", help="also run the browser tests")
    parser.add_argument("--safari", action="store_true", help="with --browser: Safari's engine as well")
    parser.add_argument("--affected", nargs="?", const="origin/dev", metavar="BASE", help="with --browser: only the specs the changes since BASE (origin/dev) need, and a smoke set")
    asked = parser.parse_args()
    if asked.safari and not asked.browser:
        parser.error("--safari goes with --browser")
    if asked.affected and not asked.browser:
        parser.error("--affected goes with --browser")
    parts = asked.parts or default_parts()
    push_check.forget_pass(ROOT)
    # The push hook runs every part: a pass of fewer parts must not stand in for it. Two root unit tests skip without
    # the frontend's packages, and the frontend part installs them only after the root part.
    playwright = ROOT / "frontend" / "node_modules" / "@playwright" / "test" / "cli.js"
    started = push_check.stamp(ROOT) if set(parts) == set(default_parts()) and playwright.exists() else None
    if asked.browser:
        browser_port_is_free()
    if "root" in parts:
        root()
    if "backend" in parts:
        backend()
    if "frontend" in parts:
        frontend()
    if asked.browser:
        browser(asked.safari, asked.affected)
    if started and push_check.stamp(ROOT) == started:
        push_check.record_pass(ROOT, " ".join(["tools/check.py", *sys.argv[1:]]))
    print("\nEvery check passed." + ("" if asked.browser else " The browser tests were not run: add --browser."))


if __name__ == "__main__":
    main()
