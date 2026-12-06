"""The event as a calendar entry: a file for Apple and Outlook, and a link for Google. Neither holds an address. The entry
of a household that is coming also says what it brings and how many come."""

import datetime
from urllib.parse import urlencode

from . import questions
from .models import Event, Reply


def address(event: Event) -> str:
    """Where a page gets the file of the invitation it shows. A browser holds one guest cookie, and one host selection,
    for all its tabs: an address without the invitation would get whichever one that cookie names now."""
    return f"/api/calendar/{event.pk}/calendar.ics"


# An entry lasts three hours. An event has a start and no end of its own.
LENGTH = datetime.timedelta(hours=3)
STAMP = "%Y%m%dT%H%M%SZ"


def _span(event: Event) -> tuple[str, str]:
    start = event.starts_at.astimezone(datetime.UTC)
    return start.strftime(STAMP), (start + LENGTH).strftime(STAMP)


def _place(event: Event) -> str:
    return event.place_line.rstrip(".")


def about(event: Event, reply: Reply | None) -> str:
    """ "You're bringing: Salad, Rolls · 3 coming": the menu's labels and the number, for a household that is coming.
    Never the names, the note for the cook, or the household's own words for "Other" (the reminder picture's rule). A
    question the event does not ask (`questions.held`) says nothing. Empty when there is nothing to say: a No has no
    dish and no number."""
    if reply is None:
        return ""
    dishes = [dish.label for dish in reply.dishes.all()] if questions.held(event, "dishes") is None else []
    number = f"{reply.headcount} coming" if reply.headcount and questions.held(event, "headcount") is None else ""
    return " · ".join(part for part in ("You're bringing: " + ", ".join(dishes) if dishes else "", number) if part)


def _text(value: str) -> str:
    """A value as the file's format wants it: its own marks escaped, and no line break of the writer's."""
    for mark in ("\\", ";", ","):
        value = value.replace(mark, "\\" + mark)
    return " ".join(value.split())


def _folded(line: str) -> list[str]:
    """A line of the file has at most 75 bytes. A longer one goes on, on lines that start with a space."""
    parts, now = [], ""
    for ch in line:
        if len((now + ch).encode()) > 75:
            parts.append(now)
            now = " "
        now += ch
    return [*parts, now]


def file(event: Event, reply: Reply | None = None) -> str:
    start, end = _span(event)
    said = about(event, reply)
    lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//Invitations//EN",
        "BEGIN:VEVENT",
        f"UID:event-{event.pk}@invitations",
        f"DTSTAMP:{start}",
        f"DTSTART:{start}",
        f"DTEND:{end}",
        f"SUMMARY:{_text(event.name)}",
        f"LOCATION:{_text(_place(event))}",
        *([f"DESCRIPTION:{_text(said)}"] if said else []),
        # One alarm, the day before: the phone's own clock says it, so it is right whenever it comes.
        "BEGIN:VALARM",
        "ACTION:DISPLAY",
        f"DESCRIPTION:{_text(event.name)}",
        "TRIGGER:-P1D",
        "END:VALARM",
        "END:VEVENT",
        "END:VCALENDAR",
    ]
    return "".join(part + "\r\n" for line in lines for part in _folded(line))


def google(event: Event, reply: Reply | None = None) -> str:
    start, end = _span(event)
    said = about(event, reply)
    asked = {"action": "TEMPLATE", "text": event.name, "dates": f"{start}/{end}", "location": _place(event)}
    return "https://calendar.google.com/calendar/render?" + urlencode({**asked, **({"details": said} if said else {})})
