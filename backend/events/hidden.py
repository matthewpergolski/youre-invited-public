"""Hide an invitation, bring it back, and delete a hidden one for good (GLOSSARY.md, Hidden). The admin's alone.

A hide closes the invitation to everyone but the admin (`Event.is_hidden`), and loses nothing. A delete is the second
step, from Hidden only. No copy, no delete: the copy of the replies and the picture goes to the admin's email first,
as the cleanup's copy does (`cleanup.py`), and a refusal or a copy that did not go changes nothing.
"""

import enum
from dataclasses import dataclass

from django.db import transaction
from django.db.models import Count, Exists, OuterRef

from . import cleanup, invitation, mail, mail_limits, words, zones
from .models import Event, EventPicture, Feedback, Reply

# What a delete of an unnamed invitation is confirmed by: the name its tile shows.
UNNAMED = "New invitation"


class Refusal(enum.Enum):
    """Why a delete did not happen: the kind, for the log, and the words, for the admin."""

    GONE = ("not in the list", "That invitation is not in the list.")
    NOT_HIDDEN = ("not hidden", "Hide it first. Then delete it from Hidden.")
    KEPT = ("kept", "This site keeps that invitation. It cannot be deleted.")
    NAME = ("name", "The name you typed does not match. Nothing was deleted.")
    NO_MAIL = ("no mail account", "This site cannot send email, so it cannot send you a copy first. Nothing was deleted.")
    DAY_FULL = ("the day's mail is full", "The site sent all its emails for today. Try again tomorrow. Nothing was deleted.")
    NOT_SENT = ("the copy did not go", "The copy did not go. Nothing was deleted. Try again later.")

    def __init__(self, kind: str, words: str):
        self.kind = kind
        self.words = words


@dataclass(frozen=True)
class Deleted:
    copy: bool


class _Undone(Exception):
    """`sent`: the parts of the copy that went before one did not."""

    def __init__(self, refusal: Refusal, sent: int = 0):
        self.refusal = refusal
        self.sent = sent


def hide(pk: int) -> bool:
    """Hide it, from now. A second hide keeps the first moment. False: no such invitation."""
    Event.objects.filter(pk=pk, hidden_at__isnull=True).update(hidden_at=invitation.now())
    return Event.objects.filter(pk=pk).exists()


def show(pk: int) -> bool:
    """Bring it back. Its codes never changed, so each link and cookie opens it again. False: no such invitation."""
    return bool(Event.objects.filter(pk=pk).update(hidden_at=None))


def confirms(typed: str, event: Event) -> bool:
    """The typed text matches the name, with no regard to case or outer spaces (frontend: `confirms`)."""
    return typed.strip().casefold() == (event.name.strip() or UNNAMED).casefold()


def rows() -> list[dict]:
    """The hidden invitations, the last one hidden first, each with what a delete would take."""
    rules = cleanup.rules()
    counted = Event.objects.hidden().annotate(
        replied=Count("replies", distinct=True),
        notes=Count("feedback", distinct=True),
        has_picture=Exists(EventPicture.objects.filter(event=OuterRef("pk"))),
    )
    return [
        {
            "id": event.pk,
            "name": event.name,
            "day": words.when_line(event.starts_at, event.time_zone),
            "theme": event.theme,
            # The day in the event's zone, as the day line beside it, not in the site's (UTC).
            "hidden_on": event.hidden_at.astimezone(zones.of(event.time_zone)).date(),
            "replied": event.replied,
            "feedback": event.notes,
            "picture": event.has_picture,
            "has_copy": bool(event.replied or event.notes or event.has_picture),
            "kept": rules.keeps(event.pk),
        }
        for event in counted.order_by("-hidden_at", "-id")
    ]


def delete(pk: int, typed: str) -> Deleted | Refusal:
    """Delete a hidden invitation and every row of it, in one transaction: lock the row, check it, send the copy, then
    delete. The cascade takes its dishes, questions, replies and their answers, invited list, feedback, picture, and
    cleanup notices. The site's mail row stays locked while the copy goes: a delete is rare, and a copy that did not go
    must leave even the count as it was."""
    try:
        with transaction.atomic():
            event = Event.objects.select_for_update().filter(pk=pk).first()
            refusal = _refusal(event, typed)
            if refusal:
                return refusal
            copies = _copies(event)
            if copies:
                _send(event, copies)
            event.delete()
            return Deleted(copy=bool(copies))
    except _Undone as undone:
        if undone.sent:
            # The rollback took their count with it, but they went.
            mail_limits.count(None, mail_limits.Kind.COPY, emails=undone.sent, went=True)
        return undone.refusal


def _refusal(event: Event | None, typed: str) -> Refusal | None:
    if event is None:
        return Refusal.GONE
    if not event.is_hidden:
        return Refusal.NOT_HIDDEN
    if cleanup.rules().keeps(event.pk):
        return Refusal.KEPT
    if not confirms(typed, event):
        return Refusal.NAME
    return None


def _copies(event: Event) -> list[mail.Attachment]:
    """The copy: the replies and feedback notes as a spreadsheet file, and the host's own picture. Empty: nothing to keep."""
    details = Reply.objects.filter(event=event).exists() or Feedback.objects.filter(event=event).exists()
    picture = EventPicture.objects.filter(event=event).exists()
    return [*([cleanup.details_copy(event.pk)] if details else []), *([cleanup.picture_copy(event.pk)] if picture else [])]


def _send(event: Event, copies: list[mail.Attachment]) -> None:
    """Send the copy to the admin, or undo the whole delete."""
    if not mail.ready():
        raise _Undone(Refusal.NO_MAIL)
    parts = cleanup.in_parts(copies)
    if isinstance(mail_limits.count(None, mail_limits.Kind.COPY, emails=len(parts)), mail_limits.Full):
        raise _Undone(Refusal.DAY_FULL)
    name = event.name.strip() or UNNAMED
    lines = [f"You asked to delete {name} for good. Here is its copy: the replies and feedback notes as a spreadsheet file, and its picture. The site deletes it once this email goes."]
    for number, part in enumerate(parts, 1):
        of = f", part {number} of {len(parts)}" if len(parts) > 1 else ""
        holds = f"This email holds: {', '.join(copy.name for copy in part)}."
        if mail.send(f"The copy of {name}, before its delete{of}", "\n\n".join([*lines, holds]) + "\n", attachments=tuple(part)):
            raise _Undone(Refusal.NOT_SENT, sent=number - 1)
