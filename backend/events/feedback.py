"""A short note from a guest or the host: saved, emailed when mail is set up, and listed under Links."""

import datetime

from django.db import transaction

from . import mail, mail_limits, replies, version, words, zones
from .models import Event, Feedback

MAX_BODY = 1000
MAX_BROWSER = 120
# How many notes the host's Links list shows. Older ones stay in the table for a database read.
MAX_LIST = 100
PANELS = frozenset({"event", "links", "replies", "menu", "questions", ""})
SIZES = frozenset({"phone", "computer"})
# The email names the host of one invitation apart from the admin. The saved note does not: both are "host mode" in Links.
OF_ONE = "the host of one invitation"


class Refused(Exception):
    """A note is not taken. The words are for the person who sent it."""

    def __init__(self, words: str):
        super().__init__(words)
        self.words = words


def who_label(*, from_host: bool, household: str) -> str:
    """Who the note is from, in words for the Links list and the email subject."""
    if from_host:
        return "host mode"
    if household:
        return household
    return "a guest"


def _subject(event: Event, *, from_host: bool, household: str, of_one: bool = False) -> str:
    about = f" about {mail.one_line(event.name)}" if event.name.strip() else ""
    if of_one:
        return f"Feedback from {OF_ONE}{about}"
    if from_host:
        return f"Feedback from host mode{about}"
    if household:
        return f"Feedback from {words.called(event, mail.one_line(household))}{about}"
    return f"Feedback from a guest{about}"


def _when(moment: datetime.datetime, zone: datetime.tzinfo) -> str:
    """A readable time where the event is, for the Links list and the email body."""
    local = moment.astimezone(zone)
    hour = local.strftime("%I").lstrip("0") or "12"
    return f"{local.strftime('%b')} {local.day}, {local.year}, {hour}:{local.strftime('%M')} {local.strftime('%p').lower()}"


def for_row(note: Feedback, zone: datetime.tzinfo) -> dict:
    """One note as the host's Links list and a successful send show it."""
    return {
        "when": _when(note.created_at, zone),
        "who": who_label(from_host=note.from_host, household=note.household),
        "body": note.body,
        "version": note.version,
        "panel": note.panel or "none",
        "size": note.size,
        "browser": note.browser,
    }


def listed(event: Event) -> list[dict]:
    """The newest notes for the host, capped. Newest first."""
    zone = zones.of(event.time_zone)
    notes = event.feedback.order_by("-created_at", "-id")[:MAX_LIST]
    return [for_row(note, zone) for note in notes]


def _panel(value: str | None, *, from_host: bool) -> str:
    text = (value or "").strip()
    if not from_host:
        return ""
    if text in ("", "none"):
        return ""
    if text not in PANELS:
        return ""
    return text


def _size(value: str | None) -> str:
    text = (value or "").strip()
    if text not in SIZES:
        raise Refused("Please reload the page, then try again.")
    return text


def save(event: Event, sent: dict, *, from_host: bool, household: str) -> Feedback:
    """Keep one note. Refuse empty or over-long text. Who and version come from the server, not the body."""
    # Trim ends only: keep newlines and internal spaces so a multiline box and Links' pre-wrap match what was typed.
    body = str(sent.get("text") or "").strip()
    if not body:
        raise Refused("Please write something.")
    if len(body) > MAX_BODY:
        raise Refused(f"A note can have at most {MAX_BODY} characters.")
    # A forged "who" or household in the body is ignored: the caller names them from cookies.
    note = Feedback(
        event=event,
        body=body,
        from_host=from_host,
        household=household if not from_host else "",
        version=version.line()[:40],
        panel=_panel(sent.get("panel"), from_host=from_host),
        size=_size(sent.get("size")),
        browser=mail.one_line(sent.get("browser"))[:MAX_BROWSER],
    )
    note.save()
    return note


def household_for(request, event: Event) -> str:
    """The family's name when this browser has a reply cookie for this event; else empty."""
    import access

    reply = replies.own(event, access.household(request, event.pk))
    return reply.household if reply else ""


def email_for(event: Event, note: Feedback, *, of_one: bool = False) -> tuple[str, str] | None:
    """The email about one note, or None when none should go (no mail, or a Zztest check name). `of_one`: the note is
    from the host of one invitation, and not from the admin."""
    if not mail.ready():
        return None
    if note.household and mail.is_a_check(note.household):
        return None
    zone = zones.of(event.time_zone)
    who = OF_ONE if of_one else who_label(from_host=note.from_host, household=note.household)
    subject = _subject(event, from_host=note.from_host, household=note.household, of_one=of_one)
    lines = [
        note.body,
        "",
        f"Invitation: {mail.one_line(event.name) or 'no name yet'}",
        f"Who: {who}",
        f"Version: {note.version}",
        f"Panel: {note.panel or 'none'}",
        f"Size: {note.size}",
        f"Browser: {note.browser or '(none)'}",
        f"When: {_when(note.created_at, zone)}",
    ]
    return subject, "\n".join(lines) + "\n"


def tell(event: Event, told: tuple[str, str] | None) -> None:
    """Send the feedback email when there is one and no limit is full: the hour and the day it shares with reply
    mail, and the day of feedback emails."""
    if told is None:
        return
    counted = mail_limits.count(event, mail_limits.Kind.FEEDBACK)
    if isinstance(counted, mail_limits.Full):
        return
    subject, text = told
    mail.send_within(subject, text + "".join(f"\n{line}\n" for line in counted.lines))


def take(request, event: Event, sent: dict) -> dict:
    """Save a note from this request, try the email, and return the row the UI needs. The person always sees
    success when the save worked; mail failure is only logged."""
    from . import invitation

    host = invitation.host_of(request)
    with transaction.atomic():
        Event.objects.select_for_update().get(pk=event.pk)
        note = save(event, sent, from_host=host is not None, household="" if host else household_for(request, event))
    tell(event, email_for(event, note, of_one=isinstance(host, invitation.HostOfOne)))
    return for_row(note, zones.of(event.time_zone))
