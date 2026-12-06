"""The address of the host of one invitation, for the email about a reply, and its confirm by the person who reads it.

A host link can leak. So an address typed in host mode gets one confirm email and nothing else, until the person who
reads that address confirms it. The confirm code is random and works once, for 24 hours. The database keeps only its
hash. It opens the confirm page, and nothing else. No address and no code goes into a log line of the site's or an error.
The code is in the confirm link's address, so the hosting service's request log holds it, as it holds every link's code
(decision record 0001).

Confirm emails have a limit of their own for each invitation, apart from the hour of reply emails: a leaked host link
can then mail a stranger only so often, and never holds back a reply email. They count in the day limits
(`mail_limits`), as every email does.
"""

import datetime
import hashlib
import hmac
import re
import secrets
import sys
from dataclasses import dataclass
from urllib.parse import urljoin

from django.db import transaction

from . import hosting, invitation, mail, mail_limits
from .models import Event

LASTS = datetime.timedelta(hours=24)
NOT_AN_ADDRESS = "Please type one email address, such as name@example.com."
USED = "This link was used already."
EXPIRED = "This link has expired. The host can send a new one from host mode."
UNKNOWN = "This link does not work."
CONFIRM_AN_HOUR = "A confirm email went out recently. Try again in an hour."
CONFIRM_A_DAY = "A confirm email went out recently. Try again tomorrow."
AN_HOUR = datetime.timedelta(hours=1)
A_DAY = datetime.timedelta(days=1)
# The limit on confirm emails for one invitation: the most in a time, the words of a refusal, and its kind for the log.
# The day comes first: a day that is full stays full after the hour.
CONFIRM_LIMITS = ((3, A_DAY, CONFIRM_A_DAY, "three a day"), (1, AN_HOUR, CONFIRM_AN_HOUR, "one an hour"))
# An address as people type one: no space, no angle bracket, no line break, one @, and a dot in its domain.
_ADDRESS = re.compile(r"[^\s@<>()\[\],;:\"\\]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+")
# A code as `_new_code` makes one: the second it was made, a dash, and 43 letters of `token_urlsafe`.
_CODE = re.compile(r"([0-9]{1,12})-[A-Za-z0-9_-]{43}")


@dataclass(frozen=True)
class NoAddress:
    pass


@dataclass(frozen=True)
class Waiting:
    """The address gets nothing but its confirm email. `expired`: that email's link no longer works."""

    address: str
    expired: bool


@dataclass(frozen=True)
class Confirmed:
    address: str


def state(row: Event, now: datetime.datetime) -> NoAddress | Waiting | Confirmed:
    if not row.reply_to:
        return NoAddress()
    if row.reply_to_confirmed:
        return Confirmed(row.reply_to)
    return Waiting(row.reply_to, now - _made(row.reply_to_code) >= LASTS)


def view(event: Event) -> dict:
    """What host mode shows: whether the site can send, the state, and the address with most of it hidden."""
    now = state(event, invitation.now())
    kind = {NoAddress: "none", Waiting: "waiting", Confirmed: "confirmed"}[type(now)]
    return {"ready": mail.ready(), "state": kind, "to": "" if isinstance(now, NoAddress) else mail.hidden(now.address), "expired": isinstance(now, Waiting) and now.expired}


def confirmed_address(row: Event) -> str | None:
    """Where this invitation's reply emails go besides the admin's, or None."""
    now = state(row, invitation.now())
    return now.address if isinstance(now, Confirmed) else None


def _new_code(now: datetime.datetime) -> str:
    return f"{int(now.timestamp())}-{secrets.token_urlsafe(32)}"


def _kept(code: str) -> str | None:
    """What the database keeps of a code: the second it was made, and its hash. None for what is no code."""
    found = _CODE.fullmatch(code or "")
    return found and f"{found.group(1)}:{hashlib.sha256(code.encode()).hexdigest()}"


def _made(kept: str | None) -> datetime.datetime:
    second = (kept or "0").partition(":")[0]
    return datetime.datetime.fromtimestamp(int(second) if second.isdigit() else 0, datetime.UTC)


def _same(one: str, two: str) -> bool:
    return one.casefold() == two.casefold()


def _tell_no_longer(event: Event, address: str) -> None:
    """One line to an address that replies no longer come to. It goes only to an address its owner confirmed, once for
    each change or stop, and a change needs a confirm email: so the confirm limit bounds it. It counts in the days, but
    no full hour or day holds it back (`mail_limits.NEVER_HELD`): a flood cannot hide a change from the address's owner."""
    mail_limits.count(event, mail_limits.Kind.NO_LONGER)
    subject, text = mail.no_longer_email(event.name)
    mail.send_within(subject, text, to=address)


def ask(event: Event, typed: str, site: str) -> None:
    """The host saves an address: one confirm email goes there. A change from a confirmed address tells that one in a
    line. The confirmed address again changes nothing. Refused, with nothing saved, when the email did not go."""
    if not mail.ready():
        raise hosting.Refused(mail.NOT_SET_UP)
    address = (typed or "").strip()
    if len(address) > 254 or not _ADDRESS.fullmatch(address):
        raise hosting.Refused(NOT_AN_ADDRESS)
    now = invitation.now()
    was = state(Event.objects.get(pk=event.pk), now)
    if isinstance(was, Confirmed) and _same(was.address, address):
        return
    _count_a_confirm_email(event, now)
    counted = mail_limits.count(event, mail_limits.Kind.CONFIRM)
    if isinstance(counted, mail_limits.Full):
        _give_back(event, now)
        raise hosting.Refused(counted.limit.full)
    code = _new_code(now)
    subject, text, html = mail.confirm_email(event.name, urljoin(site, f"/email/confirm?code={code}"), theme=event.theme, site=site)
    why = mail.send(subject, text, html, to=address)
    if why:
        # Only an email that surely did not go gives its place back: one that may have gone still counts.
        if why in (mail.NOT_SET_UP, *mail.NOT_SENT):
            _give_back(event, now)
        raise hosting.Refused(why)
    with transaction.atomic():
        was = state(Event.objects.select_for_update().get(pk=event.pk), now)
        Event.objects.filter(pk=event.pk).update(reply_to=address, reply_to_confirmed=None, reply_to_code=_kept(code))
    if isinstance(was, Confirmed) and not _same(was.address, address):
        _tell_no_longer(event, was.address)


def _second(moment: datetime.datetime) -> datetime.datetime:
    return datetime.datetime.fromtimestamp(int(moment.timestamp()), datetime.UTC)


def _asked(kept: str | None) -> list[datetime.datetime]:
    """The moments that `reply_to_asked` keeps. A word that is no second is left out."""
    return [
        datetime.datetime.fromtimestamp(int(word), datetime.UTC)
        for word in (kept or "").split()
        if word.isascii() and word.isdigit() and len(word) <= 11
    ]


def _kept_asked(moments: list[datetime.datetime]) -> str | None:
    return " ".join(str(int(moment.timestamp())) for moment in moments) or None


def _count_a_confirm_email(event: Event, now: datetime.datetime) -> None:
    """Count one confirm email for the invitation, under its lock, or refuse it: one went within the hour, or three
    within the day. It keeps the moments of the day only."""
    with transaction.atomic():
        row = Event.objects.select_for_update().get(pk=event.pk)
        asked = [moment for moment in _asked(row.reply_to_asked) if now - moment < A_DAY]
        for most, within, words, kind in CONFIRM_LIMITS:
            if sum(now - moment < within for moment in asked) >= most:
                sys.stderr.write(f"host email: confirm email held back: {kind}, for invitation {event.pk}\n")
                raise hosting.Refused(words)
        Event.objects.filter(pk=event.pk).update(reply_to_asked=_kept_asked([*asked, now]))


def _give_back(event: Event, now: datetime.datetime) -> None:
    """A confirm email that did not go is not counted: the host may try again at once."""
    with transaction.atomic():
        row = Event.objects.select_for_update().get(pk=event.pk)
        Event.objects.filter(pk=event.pk).update(reply_to_asked=_kept_asked([moment for moment in _asked(row.reply_to_asked) if moment != _second(now)]))


def clear(event: Event) -> None:
    """The host or the admin takes the address away. A confirmed one is told in a line."""
    with transaction.atomic():
        was = state(Event.objects.select_for_update().get(pk=event.pk), invitation.now())
        Event.objects.filter(pk=event.pk).update(reply_to=None, reply_to_confirmed=None, reply_to_code=None)
    if isinstance(was, Confirmed):
        _tell_no_longer(event, was.address)


# What the confirm page shows, for a code.
@dataclass(frozen=True)
class Unknown:
    pass


@dataclass(frozen=True)
class Asking:
    """A fresh code: the page asks, and a look at it confirms nothing."""

    event: Event
    to: str


@dataclass(frozen=True)
class Done:
    event: Event


@dataclass(frozen=True)
class Used:
    event: Event


@dataclass(frozen=True)
class Expired:
    event: Event


@dataclass(frozen=True)
class Stopped:
    event: Event


Outcome = Unknown | Asking | Done | Used | Expired | Stopped


def _holder(code: str | None, *, lock: bool) -> Event | None:
    """The invitation whose current code this is. One indexed lookup, then a constant-time compare."""
    kept = _kept(code or "")
    rows = Event.objects.select_for_update() if lock else Event.objects
    row = rows.filter(reply_to_code=kept).first() if kept else None
    if row is None or not hmac.compare_digest(row.reply_to_code.encode(), kept.encode()):
        sys.stderr.write("host email: confirm refused: no such code\n")
        return None
    return row


def _now_of(row: Event) -> Outcome:
    now = state(row, invitation.now())
    if isinstance(now, Confirmed):
        sys.stderr.write("host email: confirm refused: used\n")
        return Used(row)
    if now.expired:
        sys.stderr.write("host email: confirm refused: expired\n")
        return Expired(row)
    return Asking(row, mail.hidden(now.address))


def look(code: str | None) -> Outcome:
    row = _holder(code, lock=False)
    return Unknown() if row is None else _now_of(row)


def confirm(code: str | None) -> Outcome:
    with transaction.atomic():
        row = _holder(code, lock=True)
        if row is None:
            return Unknown()
        found = _now_of(row)
        if not isinstance(found, Asking):
            return found
        Event.objects.filter(pk=row.pk).update(reply_to_confirmed=invitation.now())
    sys.stderr.write(f"host email: confirmed for invitation {row.pk}\n")
    return Done(row)


def stop(code: str | None) -> Outcome:
    """"No, this was not me": the address goes, confirmed or not, and its code with it."""
    with transaction.atomic():
        row = _holder(code, lock=True)
        if row is None:
            return Unknown()
        Event.objects.filter(pk=row.pk).update(reply_to=None, reply_to_confirmed=None, reply_to_code=None)
    sys.stderr.write(f"host email: stopped by its owner for invitation {row.pk}\n")
    return Stopped(row)
