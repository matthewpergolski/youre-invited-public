"""Load the mail settings for the email to the host into Vercel projects.

    uv run tools/mail_settings.py --project <name> [--project <name>] [--team <team>]
    uv run tools/mail_settings.py --project <name> --from <another project>

It asks for your mail service, your address there, and an app password, and tries them
first: it signs in to the mail server and sends nothing. Then it saves them to each project
and starts a new deployment, because a setting takes effect only in a new one.

The password is never an argument, never printed, and never left in a file. It needs the
Vercel command-line tool, signed in. How to get an app password: backend/events/private/email-setup.html
(the host's help page, linked from the locked switch).
"""

from __future__ import annotations

import argparse
import getpass
import json
import subprocess
import sys
import tempfile
from contextlib import contextmanager
from pathlib import Path

# When this file is run as a script, the repo root is not on sys.path yet.
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from tools import smtp_try as mail

# The mail services the help page gives steps for, with the name of each one's server.
SERVICES = (("iCloud Mail", "smtp.mail.me.com"), ("Gmail", "smtp.gmail.com"))
NAMES = mail.NAMES


class Stop(Exception):
    """A step failed. The message says which one; nothing after it runs."""


def vercel(args: list, cwd: str | None = None, text: str | None = None) -> tuple[int, str]:
    """Run the Vercel tool. A value goes in on standard input, never as an argument."""
    try:
        done = subprocess.run(["vercel", *args], cwd=cwd, input=text, capture_output=True, text=True, check=False)
    except FileNotFoundError:
        raise Stop("The Vercel command-line tool is not installed. See https://vercel.com/docs/cli") from None
    return done.returncode, done.stdout


@contextmanager
def linked(project: str, team: str | None):
    """A scratch folder linked to one Vercel project. It is removed after, with anything put in it."""
    with tempfile.TemporaryDirectory() as folder:
        code, _ = vercel(["link", "--yes", "--project", project, *(["--team", team] if team else [])], cwd=folder)
        if code:
            raise Stop(f"{project}: the Vercel tool could not open this project. Check the name" + (" and the team." if team else ", or name the team with --team."))
        yield folder


def ask() -> dict:
    """The mail account, from the person at the keyboard. The password does not show."""
    print("Your mail service:")
    for number, (name, _) in enumerate(SERVICES, 1):
        print(f"  {number}. {name}")
    print(f"  {len(SERVICES) + 1}. Another one")
    choice = input("Which one? [1]: ").strip() or "1"
    values = {}
    if choice.isdigit() and 1 <= int(choice) <= len(SERVICES):
        values["SMTP_HOST"] = SERVICES[int(choice) - 1][1]
    else:
        values["SMTP_HOST"] = input("The mail server's name (its \"SMTP server\"): ").strip()
        values["SMTP_PORT"] = input("Its port [587]: ").strip()
    values["SMTP_USER"] = input("Your address there: ").strip()
    values["SMTP_PASSWORD"] = getpass.getpass("The app password (it does not show as you type): ").strip()
    values["SMTP_TO"] = input("Where the emails go [your address]: ").strip()
    return {name: value for name, value in values.items() if value}


def copy_from(project: str, team: str | None) -> dict:
    """The mail settings another Vercel project has. Its values pass through one file in a scratch folder."""
    with linked(project, team) as folder:
        code, _ = vercel(["env", "pull", ".env.mail", "--environment=production", "--yes"], cwd=folder)
        pulled = Path(folder) / ".env.mail"
        if code or not pulled.is_file():
            raise Stop(f"{project}: its settings could not be read.")
        values = {}
        for line in pulled.read_text(encoding="utf-8").splitlines():
            name, sep, value = line.partition("=")
            name, value = name.strip().removeprefix("export ").strip(), value.strip()
            if not sep or name not in NAMES:
                continue
            if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
                value = value[1:-1]
            # A quote or a backslash may be an escape, and this is not a full reader of such files.
            # A value read wrong would be saved wrong, so it is refused.
            if '"' in value or "\\" in value:
                raise Stop(f"{project}: {name} holds a quote or a backslash, which this copy cannot read safely. Run the command without --from and type the settings in. Nothing was saved.")
            if value:
                values[name] = value
    if "SMTP_HOST" not in values:
        raise Stop(f"{project}: it has no mail settings that can be read. (Vercel does not give back a setting marked Sensitive.)")
    return values


def check(values: dict) -> None:
    """Sign in to the mail server with these values. Sends nothing."""
    if not values.get("SMTP_USER") or not values.get("SMTP_PASSWORD"):
        # With no password there is no sign-in to try, and a "yes" from the server would mean nothing.
        raise Stop("An address and an app password are both needed. Nothing was saved.")
    found = mail.account(values)
    if not found:
        raise Stop("These values do not make a mail account. Check the server's name, the port, and the addresses. Nothing was saved.")
    try:
        mail.deliver(found, None)
    except (OSError, ValueError) as err:
        raise Stop(f"{mail.reason(err)} Nothing was saved.") from None


def save(values: dict, project: str, team: str | None) -> None:
    """Make the project's mail settings exactly these: each one given is set, each one not given is removed."""
    with linked(project, team) as folder:
        code, listed = vercel(["env", "ls", "production", "--format", "json"], cwd=folder)
        try:
            there = {row["key"] for row in json.loads(listed)["envs"]}
        except (ValueError, KeyError, TypeError):
            code = 1
        if code:
            raise Stop(f"{project}: its settings could not be listed. Nothing was changed there.")
        # First the ones to remove: an old value left in place would belong to another mail account,
        # and an old SMTP_TO would send the emails to an old address.
        removed = []
        for name in NAMES:
            if name not in values and name in there:
                if vercel(["env", "rm", name, "production", "--yes"], cwd=folder)[0]:
                    before = f" Removed before it: {', '.join(removed)}." if removed else ""
                    raise Stop(f"{project}: the old {name} was not removed.{before} No setting was added there. Remove it in Vercel, then run this again.")
                removed.append(name)
                print(f"{project}: old {name} removed")
        for name in NAMES:
            if name in values:
                code, _ = vercel(["env", "add", name, "production", "--yes", "--force"], cwd=folder, text=values[name])
                if code:
                    raise Stop(f"{project}: {name} was not saved. The settings before it were; the ones after it were not.")
                print(f"{project}: {name} set")


def redeploy(project: str, team: str | None) -> None:
    """Start the project's newest production deployment again, so it reads the new settings."""
    scope = ["--scope", team] if team else []
    code, listed = vercel(["ls", project, "--environment", "production", "--status", "READY", "--format", "json", *scope])
    try:
        rows = json.loads(listed)["deployments"]
    except (ValueError, KeyError, TypeError):
        rows = []
    # Only a deployment that is this project's, is its production one, and is ready. Never a preview.
    ready = [row for row in rows if isinstance(row, dict) and row.get("name") == project and row.get("target") == "production" and row.get("state") == "READY" and row.get("url")]
    if code or not ready:
        raise Stop(f"{project}: the settings are saved, but no production deployment was found to start again. Deploy the project to use them.")
    latest = max(ready, key=lambda row: row.get("createdAt") or 0)
    code, _ = vercel(["redeploy", f"https://{latest['url']}", *scope])
    if code:
        raise Stop(f"{project}: the settings are saved, but the new deployment did not start. Redeploy the project to use them.")
    print(f"{project}: a new deployment has the settings")


def main(argv: list | None = None) -> int:
    parser = argparse.ArgumentParser(description="Load the mail settings for the email to the host into Vercel projects.")
    parser.add_argument("--project", action="append", required=True, help="a Vercel project to load the settings into; name it once for each site")
    parser.add_argument("--team", help="the Vercel team the projects belong to")
    parser.add_argument("--from", dest="source", metavar="PROJECT", help="copy the settings from this Vercel project, and ask nothing")
    parser.add_argument("--no-redeploy", action="store_true", help="save only; the settings take effect at the next deployment")
    args = parser.parse_args(argv)
    try:
        if vercel(["whoami"])[0]:
            raise Stop("The Vercel tool is not signed in. Run: vercel login")
        values = copy_from(args.source, args.team) if args.source else ask()
        check(values)
        print("The mail server took the sign-in.")
        # Every project is saved before any is started again: sites that share a mail account
        # do not end up on two different ones when a later save fails.
        saved = []
        for project in args.project:
            try:
                save(values, project, args.team)
            except Stop as stop:
                held = f" Saved and not started again: {', '.join(saved)}." if saved else ""
                raise Stop(f"{stop}{held}") from None
            saved.append(project)
        if not args.no_redeploy:
            for project in args.project:
                redeploy(project, args.team)
    except Stop as stop:
        print(f"Stopped. {stop}")
        return 1
    print("Done. Reload the invitation in host mode, open Replies, and turn on the switch.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
