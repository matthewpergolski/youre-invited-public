"""Everything that differs between one machine and another, read from the environment in one place.

This is also the one place in the code that knows which host the site runs on (the build's settings for the
host are in pyproject.toml, under [tool.vercel]). Another host is a change to those two places alone;
`tests/test_shape.py` fails if another file of code names the host.
"""

import re
from email.utils import parseaddr
from urllib.parse import parse_qsl, unquote, urlparse

from django.core.exceptions import ImproperlyConfigured

# On a developer's machine: a local Postgres, reached as the machine's own user, with no password.
LOCAL_DATABASE = "postgresql:///invitations"
LOCAL_KEY = "for-this-machine-only-and-never-for-a-site-that-guests-open"
THIS_MACHINE = {"", "localhost", "127.0.0.1", "::1"}
# The shortest INVITE_CODE or HOST_CODE a site starts with: the code on a link is all that keeps a stranger out.
# The codes `events.invites` makes are longer.
MIN_CODE_LENGTH = 16


def site_name(environ, hosted: bool) -> str:
    if not hosted:
        return "local"
    branch = " ".join((environ.get("VERCEL_GIT_COMMIT_REF") or "").split())[:30]
    return "" if branch == "main" else (branch or "site")


# Umami counts visits. Its script's address: https, with a plain path and no query. The site's id in Umami:
# letters, digits, dashes. Both end up in a guest's page, so a value of another form counts as none.
_COUNTING_SCRIPT = re.compile(r"https://[A-Za-z0-9.-]+(:[0-9]{1,5})?(/[A-Za-z0-9._~%/-]*)?")
_COUNTING_SITE = re.compile(r"[A-Za-z0-9-]{1,64}")
_NUMBERS = re.compile(r"https://[^\s\"'<>\\`]+")


def counting(environ) -> dict | None:
    """Where a guest's page sends its counts: Umami's script and this site's id there. None unless both are set
    and safe: such a site loads no script and counts nothing."""
    script = (environ.get("UMAMI_SCRIPT_URL") or "").strip()
    website = (environ.get("UMAMI_WEBSITE_ID") or "").strip()
    if _COUNTING_SCRIPT.fullmatch(script) and _COUNTING_SITE.fullmatch(website):
        return {"script": script, "website": website}
    return None


def numbers(environ) -> str | None:
    """Where the host looks at the counts (optional): an https address. Anything else counts as none."""
    address = (environ.get("UMAMI_DASHBOARD_URL") or "").strip()
    return address if _NUMBERS.fullmatch(address) else None


def other_links(environ) -> dict | None:
    """The other site's guest link and host link, for the host to copy (optional). None unless both are set and
    are https addresses. A site cannot work them out: it does not know the other site's codes."""
    guest = (environ.get("OTHER_GUEST_LINK") or "").strip()
    host = (environ.get("OTHER_HOST_LINK") or "").strip()
    return {"guest": guest, "host": host} if _NUMBERS.fullmatch(guest) and _NUMBERS.fullmatch(host) else None


MAIL_NAMES = ("HOST", "PORT", "USER", "PASSWORD", "FROM", "TO")  # each is a setting, SMTP_<name>


def mail_account(environ) -> dict | None:
    """The host's mail account, from the SMTP_* settings. None when the site has none, or when one of them cannot
    be used: such a site sends no email, and says so in host mode. It still starts."""
    found = {name: str(environ.get(f"SMTP_{name}") or "").strip() for name in MAIL_NAMES}
    # A line break inside a setting could start a mail header of its own.
    if any("\r" in value or "\n" in value for value in found.values()):
        return None
    sender = found["FROM"] or found["USER"]
    to = found["TO"] or sender
    port = found["PORT"] or "587"
    if not found["HOST"] or "@" not in parseaddr(sender)[1] or "@" not in parseaddr(to)[1]:
        return None
    if not (port.isascii() and port.isdigit() and len(port) <= 5 and 0 < int(port) < 65536):
        return None
    return {"host": found["HOST"], "port": int(port), "user": found["USER"], "password": found["PASSWORD"], "from": sender, "to": to}


# The daily job's cleanup (`events/cleanup.py`): the first value of each is its default.
CLEANUP_MODES = ("watch", "on")
FORGET_DETAILS = ("after-90-days", "when-full")


def cleanup(environ) -> dict:
    """The settings of the daily job's cleanup, each with its default, so none needs setting. A value of a form it does
    not know stops nothing: it counts as the default, its name goes in `wrong`, and that day the job changes nothing."""
    wrong = []

    def one_of(name: str, allowed: tuple[str, ...]) -> str:
        value = (environ.get(name) or "").strip().lower() or allowed[0]
        if value not in allowed:
            wrong.append(name)
            return allowed[0]
        return value

    def whole(name: str, default: int, highest: int | None = None) -> int:
        value = (environ.get(name) or "").strip()
        if not value:
            return default
        if not (value.isascii() and value.isdigit() and 0 < int(value) <= (highest or int(value))):
            wrong.append(name)
            return default
        return int(value)

    mode = one_of("CLEANUP", CLEANUP_MODES)
    forget = one_of("FORGET_DETAILS", FORGET_DETAILS)
    at_percent = whole("CLEANUP_AT_PERCENT", 75, 99)
    limit_mb = whole("DATABASE_LIMIT_MB", 500)
    ids = [part.strip() for part in (environ.get("CLEANUP_KEEP") or "").split(",") if part.strip()]
    keep = frozenset(int(part) for part in ids if part.isascii() and part.isdigit())
    if len(keep) != len(set(ids)):
        wrong.append("CLEANUP_KEEP")
        keep = frozenset()
    return {"mode": mode, "forget": forget, "at_percent": at_percent, "limit_mb": limit_mb, "keep": keep, "wrong": tuple(wrong)}


def is_this_machine(name: str) -> bool:
    """A value that starts with `/` is a folder of this machine's sockets. Postgres splits a value at each comma, so a list can still name a server."""
    return name in THIS_MACHINE or (name.startswith("/") and "," not in name)


def servers_elsewhere(environ) -> list[str]:
    """What a developer's command would reach that is not this machine, in Postgres's own order: what the address
    gives comes first, and a PG* setting fills what it leaves out. A service's file and a conninfo option can name any
    host. A conninfo option is named by its kind only: its value can hold a password."""
    database = read(environ, local=True)["DATABASES"]["default"]
    options = database["OPTIONS"]
    host = database["HOST"] or options.get("host") or environ.get("PGHOST") or ""
    address = options.get("hostaddr") or environ.get("PGHOSTADDR") or ""
    service = options.get("service") or environ.get("PGSERVICE")
    return [name for name in (host, address) if not is_this_machine(name)] + ([f"the service {service}"] if service else []) + (["a conninfo option"] if "conninfo" in options else [])


def site_url(environ) -> str:
    """`https://<host>/` from Vercel's VERCEL_PROJECT_PRODUCTION_URL, or "" when it is not a plain host name."""
    host = (environ.get("VERCEL_PROJECT_PRODUCTION_URL") or "").strip().lower()
    return f"https://{host}/" if re.fullmatch(r"[a-z0-9-]+(\.[a-z0-9-]+)+", host) else ""


def read(environ, *, local: bool) -> dict:
    """The settings that come from outside.

    `local` is true only when a developer's command started the app (manage.py). Any other start is a site:
    there, a missing secret stops the app. It never falls back to what a developer's machine uses.
    """
    hosted = not local

    def setting(name: str) -> str:
        value = (environ.get(name) or "").strip()
        if hosted and not value:
            raise ImproperlyConfigured(f"{name} is not set. The site does not start without it.")
        return value

    def code(name: str, value: str) -> str:
        if hosted and value and len(value) < MIN_CODE_LENGTH:
            raise ImproperlyConfigured(f"{name} is too short to keep a stranger out: give the site a code of {MIN_CODE_LENGTH} characters or more.")
        return value

    key = setting("SECRET_KEY") or LOCAL_KEY
    if hosted and (len(key) < 40 or key == LOCAL_KEY):
        raise ImproperlyConfigured("SECRET_KEY signs the cookie: give the site its own, of 40 characters or more.")

    address = urlparse(setting("DATABASE_URL") or LOCAL_DATABASE)
    database = {
        "ENGINE": "django.db.backends.postgresql",
        "NAME": address.path.lstrip("/"),
        "USER": unquote(address.username or ""),
        "PASSWORD": unquote(address.password or ""),
        "HOST": address.hostname or "",
        "PORT": address.port or "",
        # A function opens a connection for a request and may share a pool with others: keep nothing between requests.
        "CONN_MAX_AGE": 0,
        "DISABLE_SERVER_SIDE_CURSORS": True,
        "OPTIONS": {"prepare_threshold": None, **dict(parse_qsl(address.query))},
    }

    if local:
        from . import checkout

        # Django's own name for a test database is one name for every worktree on this machine.
        database["TEST"] = {"NAME": checkout.names()["test_database"]}

    hosts = [".vercel.app"] if hosted else ["127.0.0.1", "localhost", "testserver"]
    hosts += [host.strip() for host in (environ.get("ALLOWED_HOSTS") or "").split(",") if host.strip()]

    return {
        # A recording's server asks for no debug page: one would show paths and settings in a video.
        "DEBUG": not hosted and not (environ.get("NO_DEBUG_PAGES") or "").strip(),
        "SECRET_KEY": key,
        "INVITE_CODE": code("INVITE_CODE", setting("INVITE_CODE")),
        # The code on the end of the host link. A site without it starts, and has no host mode.
        "HOST_CODE": code("HOST_CODE", (environ.get("HOST_CODE") or "").strip()),
        # The key that the app before this one signed its cookies with, on a site that moved from it. A browser
        # that app knew is then still known. Without it no such cookie counts.
        "OLD_COOKIE_KEY": (environ.get("COOKIE_SECRET") or "").strip(),
        # The commit the host built this site from, for the host's eyes. None on a developer's machine.
        "COMMIT": (environ.get("VERCEL_GIT_COMMIT_SHA") or "").strip().lower()[:7],
        # The site's own address, for a picture in an email: Vercel gives every deployment its project's production
        # host. Empty on a developer's machine, where the request's own address is used.
        "SITE_URL": site_url(environ),
        # Which site this is, for the subject of an email: the branch the host built it from. Empty on prod
        # (the branch `main`): only a site that is not prod names itself. "local" on a developer's machine.
        "SITE": site_name(environ, hosted),
        "MAIL": mail_account(environ),
        # A folder that takes the place of the mail server, on a developer's machine only: for the browser tests.
        "MAIL_STAND_IN": (environ.get("MAIL_STAND_IN") or "").strip() if local else "",
        # Plain squares in place of NASA's and the USGS's map tiles, on a developer's machine only: for the browser tests.
        "MAP_STAND_IN": local and (environ.get("MAP_STAND_IN") or "").strip() == "1",
        # Counting visits (optional), and the link to the counts for the host (optional).
        "COUNTING": counting(environ),
        "NUMBERS": numbers(environ),
        "OTHER_LINKS": other_links(environ),
        # What the host's daily call sends, to keep the database awake. Without it that address refuses everyone.
        "DAILY_CALL_SECRET": (environ.get("CRON_SECRET") or "").strip(),
        # What the daily call cleans up after an event, and when (`events/cleanup.py`). Only the developer sets these.
        "CLEANUP": cleanup(environ),
        "DATABASES": {"default": database},
        "ALLOWED_HOSTS": hosts,
        "COOKIE_SECURE": hosted,
        # The host ends the encrypted connection and passes the request on; this header says it was encrypted.
        "SECURE_PROXY_SSL_HEADER": ("HTTP_X_FORWARDED_PROTO", "https") if hosted else None,
    }
