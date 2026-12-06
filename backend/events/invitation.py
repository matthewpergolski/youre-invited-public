"""Whether an invitation is open for a request, and which event that request may see."""

import datetime
import hmac
from dataclasses import dataclass

from django.utils import timezone

import access

from . import invites
from .models import Event

LOCKED = "This invitation opens from its link."
# A link whose code opens no invitation now: deleted, given a new code, or cut short (`pages.page`).
OPENS_NOTHING = (
    "This link does not open an invitation now. It may be closed, or part of the link may be missing. "
    "Open the link from the host's message again, or ask the host for yours."
)


def now() -> datetime.datetime:
    """The moment it is. The tests set this, so that none depends on the hour it is run at."""
    return timezone.now()


@dataclass(frozen=True)
class Admin:
    """The site's own host link: every invitation, the list of them, and new ones."""


@dataclass(frozen=True)
class HostOfOne:
    """One invitation's host link: host mode of that invitation, and of no other."""

    event: Event


def host_of(request) -> Admin | HostOfOne | None:
    """Who hosts in this browser, or None. A browser that holds both links' cookies is the admin. The cookie of one
    invitation's host link admits its holder only while that invitation keeps the code it was made with."""
    if access.who(request) is access.Who.ADMIN:
        return Admin()
    row = _host_row(request)
    return HostOfOne(row) if row is not None and not row.is_hidden else None


def _host_row(request) -> Event | None:
    """The row whose code the cookie of one invitation's host link fits now, hidden or not."""
    proof = access.host_proof(request)
    if proof is None:
        return None
    row = Event.objects.filter(pk=proof.pk).first()
    return row if row is not None and proof.fits(row.pk, row.host_code) else None


def hosts_event(request, host: Admin | HostOfOne | None = None):
    """The invitation this host request is running, or None: the admin's choice from the list, or the one invitation."""
    host = host or host_of(request)
    if isinstance(host, HostOfOne):
        return host.event
    return invites.selected_event(request) if isinstance(host, Admin) else None


@dataclass(frozen=True)
class Shell:
    """The invitation may be shown. The event's guest code is set: a proof already required it, or the browser is the host."""

    event: Event
    # Who hosts in this browser, or None for a guest. The admin of the app before is the admin.
    host: Admin | HostOfOne | None
    migrated: bool

    @property
    def for_host(self) -> bool:
        return self.host is not None


@dataclass(frozen=True)
class Over:
    """A known guest of a closed event."""

    event: Event


@dataclass(frozen=True)
class Hidden:
    """A link or a cookie of an invitation the admin hid. The page names it, says it is no longer open, and sets no
    cookie."""

    event: Event


@dataclass(frozen=True)
class Locked:
    """A stranger. The page must not take an event name from this."""


@dataclass(frozen=True)
class HostList:
    """The host, and no invitation is selected."""


@dataclass(frozen=True)
class EnterHost:
    """The host link, and the site has at least one invitation. The page redirects and sets the host cookie."""


@dataclass(frozen=True)
class EnterHostOfOne:
    """One invitation's host link. The page answers with that invitation's card, as for a guest's link, and sets the
    cookie of its host."""

    event: Event


@dataclass(frozen=True)
class EnterGuest:
    """The guest link of this event, and the event is still open. The page answers with the card, sets the guest
    cookie, and a script sends a person on."""

    event: Event


def _could_be_a_code(code: str | None) -> bool:
    """A code from a link can hold anything; a code the site made never holds a control character. The database
    refuses a NUL, so such a code is unknown before it is looked up."""
    return bool(code) and code.isprintable()


def by_guest_code(code: str | None) -> Event | None:
    """The row whose guest code is this code. None when the code is missing, empty, or unknown.

    One indexed lookup, then a constant-time compare, so a collation cannot widen a match. This does not read
    the site setting, and it does not consider the last day.
    """
    if not _could_be_a_code(code):
        return None
    event = Event.objects.filter(guest_code=code).first()
    if event is None or not event.guest_code:
        return None
    if not hmac.compare_digest(event.guest_code.encode(), code.encode()):
        return None
    if not invites.ready_to_share(event):
        return None
    return event


def by_host_code(code: str | None) -> Event | None:
    """The row whose own host code is this code, as `by_guest_code` finds a guest's. Neither its dates nor its last day
    count: its host sets the one and still reads the replies after the other."""
    if not _could_be_a_code(code):
        return None
    event = Event.objects.filter(host_code=code).first()
    if event is None or not event.host_code or not hmac.compare_digest(event.host_code.encode(), code.encode()):
        return None
    return event


def link_outcome(host: str | None, code: str | None) -> EnterHost | EnterHostOfOne | EnterGuest | Over | Hidden | Locked:
    """What a link does. A link with both codes, or with a code that is not one, is locked and sets no cookie."""
    if host is not None and code is None and access.opens_host(host):
        # Also on a site with no row: the admin starts the first invitation there, and a delete of the last one must
        # never lock the admin out.
        return EnterHost()
    if host is not None and code is None:
        event = by_host_code(host)
        if event is None:
            return Locked()
        return Hidden(event) if event.is_hidden else EnterHostOfOne(event)
    if host is not None or code is None:
        return Locked()
    event = by_guest_code(code)
    if event is None:
        return Locked()
    if event.is_hidden:
        return Hidden(event)
    if not event.still_on(now()):
        return Over(event)
    return EnterGuest(event)


def showing(request) -> Shell | HostList | Over | Hidden | Locked:
    """What GET / shows once the query string has no code."""
    return _shown(request, legacy=True)


def event_for(request) -> Event | None:
    """The event a route may show: the shell, and not a cookie of the app before.

    A closed guest event is None, so an API route stays locked. The page is what says that the event is over.
    The same row `showing` would render for a cookie of this app. Not a second lookup of a different row.
    """
    shown = _shown(request, legacy=False)
    return shown.event if isinstance(shown, Shell) else None


def _shown(request, *, legacy: bool) -> Shell | HostList | Over | Hidden | Locked:
    row, host = _admit(request, legacy=legacy)
    if row is None:
        if host is not None:
            return HostList()
        hidden = next((row for row in (_host_row(request), _guest_proof_row(request, legacy=legacy)) if row is not None and row.is_hidden), None)
        return Hidden(hidden) if hidden else Locked()
    if row.still_on(now()) or host is not None:
        return Shell(row, host, holds_the_site_code(row))
    return Over(row)


@dataclass(frozen=True)
class Listed:
    """One tile of this browser's Your invitations. `hosted`: its host entry fits the row's host code now."""

    event: Event
    hosted: bool


def _fits(entry: access.Entry, row: Event) -> bool:
    """A guest entry fits the row's guest code now, and a host entry its host code."""
    return entry.fits(row.pk, row.host_code if isinstance(entry, access.HostProof) else row.guest_code)


def listed(request) -> list[Listed]:
    """This browser's Your invitations: one tile for each row its cookie names, newest first, each only while an entry
    fits the row's code of that kind now. A deleted row, one whose codes were replaced, or a hidden one drops out with no
    word why: the cookie keeps a hidden one's entry, so that it comes back with the invitation. The admin's browser holds
    every invitation in the admin's own list, and has none of these."""
    if isinstance(host_of(request), Admin):
        return []
    entries = access.opened(request)
    rows = Event.objects.shown().in_bulk({entry.pk for entry in entries})
    fitting = [entry for entry in entries if entry.pk in rows and _fits(entry, rows[entry.pk])]
    hosted = {entry.pk for entry in fitting if isinstance(entry, access.HostProof)}
    return [Listed(rows[pk], pk in hosted) for pk in dict.fromkeys(entry.pk for entry in fitting)]


def put_away(host: Admin | HostOfOne | None, entries: list[access.Entry]) -> list[access.Entry]:
    """The list with the host entry of this host mode of one invitation on it, so that a host mode that ends here is
    put away, and not lost. The admin's host mode is no entry."""
    if not isinstance(host, HostOfOne):
        return entries
    return access.on_the_list(entries, access.host_entry(host.event.pk, host.event.host_code))


def guest_row(request, *, legacy: bool = True) -> Event | None:
    """The row this browser's guest cookie opens, over or not, also while host mode is on. None when it opens none, and
    when the row is hidden.

    A guest proof loads that primary key, or the row the site setting names when the cookie has no id. The row is kept
    only when the proof fits it. A miss is nobody: no other row is tried. With `legacy`, a guest cookie of the app
    before names that same setting's row. Without it, those cookies admit nobody."""
    row = _guest_proof_row(request, legacy=legacy)
    return row if row is not None and not row.is_hidden else None


def guest_entry(request) -> access.GuestProof | None:
    """The entry on Your invitations of the row this browser's guest cookie opens, in any of its forms, over or hidden
    too. None when it opens none. A cookie from before that list holds no id, or is the app before's: the entry names
    the row it opens, by that row's code as it is now."""
    row = _guest_proof_row(request, legacy=True)
    return access.guest_entry(row.pk, row.guest_code) if row is not None else None


def _guest_proof_row(request, *, legacy: bool) -> Event | None:
    proof = access.guest_proof(request)
    if proof is not None:
        row = by_guest_code(access.bootstrap_code()) if proof.pk is None else Event.objects.filter(pk=proof.pk).first()
        return row if row is not None and proof.fits(row.pk, row.guest_code) else None
    if legacy and access.was(request) is access.Who.GUEST:
        return by_guest_code(access.bootstrap_code())
    return None


def holds_the_site_code(row: Event) -> bool:
    """Whether the row's guest code is the site setting's: then a browser of the app before belongs to this row."""
    code = access.bootstrap_code()
    return bool(code) and bool(row.guest_code) and hmac.compare_digest(row.guest_code.encode(), code.encode())


def _admit(request, *, legacy: bool) -> tuple[Event | None, Admin | HostOfOne | None]:
    """The row a cookie names, before the last day, and who hosts in this browser.

    The admin, and with `legacy` the host of the app before, gets the selected invitation, which may be none
    (the list). The host of one invitation gets that invitation. Anyone else gets the row of the guest cookie
    (`guest_row`).
    """
    host = host_of(request)
    if isinstance(host, HostOfOne):
        return host.event, host
    if host is not None or (legacy and access.was(request) is access.Who.ADMIN):
        return invites.selected_event(request), Admin()
    return guest_row(request, legacy=legacy), None
