"""Give a site of the new stack (backend/) its four settings, in its Vercel project.

    uv run tools/site_settings.py --project <vercel project> --name NEXT --site https://<the site> [--team <team>]
                                  [--file <another checkout>/.env.sites.local] [--host-code-only | --daily-call-only]

What it does, in order:
1. Reads the site's database address from .env.sites.local: the line <NAME>_DATABASE_URL.
2. Checks the database: it answers, and its tables are current (manage.py migrate --check).
3. Makes a key that signs the cookie, and INVITE_CODE. A later run keeps INVITE_CODE: it reads it from the line
   <NAME>_LINK. Since migration 0012, INVITE_CODE opens no link by itself. It finds the invitation that 0012 gave
   that code, which the browsers of the app before belong to. It makes the host link's code the same way, and that
   code does open the host link; --new-host-code makes a new one and the old host link stops.
4. Saves DATABASE_URL, SECRET_KEY, INVITE_CODE, and HOST_CODE to the project's production settings, as sensitive.
5. Writes two lines to .env.sites.local. <NAME>_HOST_LINK is the host link. <NAME>_LINK is the site's address with
   INVITE_CODE: it opens an invitation only while that invitation keeps the code. The Links panel in host mode
   gives each invitation's guest link. That file is the only copy. From then on only the file's owner can read it.

--host-code-only gives a site that has its other settings the host code alone. The key that signs the cookie
stays, so no browser is signed out, and the guest link stays as it is.

--daily-call-only gives such a site the secret of its daily call alone (CRON_SECRET): the host sends it once a
day to /api/keepalive, which keeps the database awake. It is a new random value; no link and no cookie changes.

No value is printed, put on a command line, or left in another file. A setting takes effect in the
site's next deployment. A new key signs every browser out: a guest opens the link again.
It needs the Vercel command-line tool, signed in. It writes secrets: the developer runs it, not an agent.

A guest link is not this tool's to close. Since migration 0012 each invitation's guest link opens by that
invitation's own code, in the database, and INVITE_CODE only finds the row the site had before. To close a guest
link, run `manage.py new_guest_code` in backend/ with the site's DATABASE_URL; --new-code stops and says so.
"""

from __future__ import annotations

import argparse
import os
import secrets
import subprocess
import sys
import tempfile
from contextlib import contextmanager
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITES = ROOT / ".env.sites.local"
NAMES = ("DATABASE_URL", "SECRET_KEY", "INVITE_CODE", "HOST_CODE")
# A link's kind: the end of its line in the sites file, the name of its code in the address, its setting, and its word.
GUEST = ("LINK", "k", "INVITE_CODE", "guest")
HOST = ("HOST_LINK", "host", "HOST_CODE", "host")


class Stop(Exception):
    """A step failed. The message says which one; nothing after it runs."""


def read(file: Path, name: str) -> str | None:
    """One value from the sites file, or None. A value may hold an equals sign."""
    if not file.is_file():
        return None
    for line in file.read_text(encoding="utf-8").splitlines():
        key, found, value = line.partition("=")
        if found and key.strip() == name:
            return value.strip() or None
    return None


def link(site: str, code: str, kind: tuple = GUEST) -> str:
    return f"{site.rstrip('/')}/?{kind[1]}={code}"


def guest_code(file: Path, name: str, site: str, *, new: bool, kind: tuple = GUEST) -> str:
    """The code this site's link already has, when the file holds a link of this kind for this address. Otherwise a new one."""
    before = read(file, f"{name}_{kind[0]}") or ""
    start = link(site, "", kind)
    if not new and before.startswith(start) and len(before) > len(start):
        return before[len(start) :]
    return secrets.token_urlsafe(16)


def host_code(file: Path, name: str, site: str, *, new: bool) -> str:
    """The same for the host link."""
    return guest_code(file, name, site, new=new, kind=HOST)


def new_key() -> str:
    return secrets.token_urlsafe(48)


def write_link(file: Path, name: str, site: str, code: str, kind: tuple = GUEST) -> None:
    """Put a link in the sites file, in place of the line it had. Every other line is kept."""
    line = f"{name}_{kind[0]}={link(site, code, kind)}"
    lines = file.read_text(encoding="utf-8").splitlines() if file.is_file() else []
    kept = [old for old in lines if old.partition("=")[0].strip() != f"{name}_{kind[0]}"]
    if len(kept) == len(lines):
        kept.append(f"# The {kind[3]} link of {site.rstrip('/')}. Its code is the site's setting {kind[2]}.")
    kept.append(line)
    # The link opens the invitation: only the owner of the file may read it, from its first byte.
    with os.fdopen(os.open(file, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w", encoding="utf-8") as out:
        out.write("\n".join(kept) + "\n")
    file.chmod(0o600)


def vercel(args: list, cwd: str, text: str | None = None) -> int:
    """Run the Vercel tool. A value goes in on standard input, never as an argument."""
    try:
        return subprocess.run(["vercel", *args], cwd=cwd, input=text, capture_output=True, text=True, check=False).returncode
    except FileNotFoundError:
        raise Stop("The Vercel command-line tool is not installed. See https://vercel.com/docs/cli") from None


@contextmanager
def linked(project: str, team: str | None):
    """A scratch folder linked to one Vercel project. It is removed after."""
    with tempfile.TemporaryDirectory() as folder:
        if vercel(["link", "--yes", "--project", project, *(["--team", team] if team else [])], cwd=folder):
            raise Stop(f"{project}: the Vercel tool could not open this project. Check the name" + (" and the team." if team else ", or name the team with --team."))
        yield folder


def check_database(address: str) -> None:
    """The database answers, and every migration is applied. Changes nothing."""
    done = subprocess.run(
        ["uv", "run", "python", "manage.py", "migrate", "--check"],
        cwd=ROOT / "backend",
        env={**os.environ, "DATABASE_URL": address},
        capture_output=True,
        text=True,
        check=False,
    )
    if done.returncode:
        raise Stop("The database did not pass: it does not answer at this address, or its tables are not current (cd backend, then uv run python manage.py migrate, with DATABASE_URL set). Nothing was saved.")


DAILY_CALL = "CRON_SECRET"
NEW_CODE = (
    "a new INVITE_CODE closes no guest link: each invitation has its own code, in the database. "
    "To close one, in backend/ with the site's DATABASE_URL: uv run python manage.py new_guest_code [--event <id>]. "
    "Copy the new link from the Links panel in host mode. Nothing was saved."
)


def wanted(host_code_only: bool, daily_call_only: bool = False) -> tuple:
    """The settings one run saves. With only the host code asked for, the key that signs the cookie is not made new.
    With only the daily call's secret asked for, nothing a guest or the host uses changes."""
    if daily_call_only:
        return (DAILY_CALL,)
    return ("HOST_CODE",) if host_code_only else NAMES


def main() -> int:
    parser = argparse.ArgumentParser(description="Give a site of the new stack its four settings.")
    parser.add_argument("--project", required=True, help="the Vercel project")
    parser.add_argument("--team", help="the Vercel team that holds it")
    parser.add_argument("--name", required=True, help="the site's name in .env.sites.local, such as NEXT")
    parser.add_argument("--site", required=True, help="the site's address, such as https://example.vercel.app")
    parser.add_argument("--new-code", action="store_true", help="stops: a guest link closes with manage.py new_guest_code, not here")
    parser.add_argument("--new-host-code", action="store_true", help="make a new host code; the old host link stops working")
    parser.add_argument("--host-code-only", action="store_true", help="save the host code alone: the site's other settings stay, and no browser is signed out")
    parser.add_argument("--daily-call-only", action="store_true", help="save the secret of the daily call alone (CRON_SECRET): no link and no cookie changes")
    parser.add_argument("--file", type=Path, default=SITES, help="the sites file, when it is in another checkout (a worktree has none)")
    asked = parser.parse_args()
    name = asked.name.upper()
    sites = asked.file
    try:
        if not asked.site.startswith("https://"):
            raise Stop("--site is the site's full address and starts with https://")
        if asked.daily_call_only:
            if asked.host_code_only or asked.new_code or asked.new_host_code:
                raise Stop("--daily-call-only goes alone: it saves one secret and changes no link.")
            values = {DAILY_CALL: new_key()}
        elif asked.new_code:
            raise Stop(NEW_CODE)
        else:
            address = read(sites, f"{name}_DATABASE_URL")
            if not address:
                raise Stop(f"{sites} has no line {name}_DATABASE_URL. Nothing was saved.")
            check_database(address)
            print("The database answers, and its tables are current.")
            code = guest_code(sites, name, asked.site, new=False)
            hosts = host_code(sites, name, asked.site, new=asked.new_host_code)
            values = {"DATABASE_URL": address, "SECRET_KEY": new_key(), "INVITE_CODE": code, "HOST_CODE": hosts}
        with linked(asked.project, asked.team) as folder:
            for setting in wanted(asked.host_code_only, asked.daily_call_only):
                value = values[setting]
                if vercel(["env", "add", setting, "production", "--sensitive", "--yes", "--force"], cwd=folder, text=value):
                    raise Stop(f"{asked.project}: {setting} was not saved. The settings before it were; the ones after it were not. Run this again.")
                print(f"{asked.project}: {setting} set")
        if not asked.daily_call_only:
            if not asked.host_code_only:
                write_link(sites, name, asked.site, code)
                print(f"The guest link is in {sites}, on the line {name}_LINK.")
            write_link(sites, name, asked.site, hosts, HOST)
            print(f"The host link is in {sites}, on the line {name}_HOST_LINK.")
        print("The settings take effect in the site's next deployment.")
    except Stop as stop:
        print(f"Stopped: {stop}")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
