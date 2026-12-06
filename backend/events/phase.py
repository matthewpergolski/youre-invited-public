"""The event's time: where a moment falls in its arc, in the event's own zone. The one home of that rule: the host's
standing (`standing.py`) reads it, so that "today" has one meaning on every page."""

import datetime
from enum import StrEnum

from . import calendar, zones
from .models import Event


class Phase(StrEnum):
    # Until the start's day begins.
    BEFORE = "before"
    # The start's day, until the start.
    TODAY = "today"
    # The start, for as long as the calendar entry lasts (`calendar.LENGTH`).
    UNDER_WAY = "under_way"
    # Then, through the last day.
    AFTER = "after"
    # After the last day (GLOSSARY.md, Over; `Event.still_on`).
    OVER = "over"


def phase(event: Event, now: datetime.datetime) -> Phase:
    today = now.astimezone(zones.of(event.time_zone)).date()
    if today < event.starts_at.astimezone(zones.of(event.time_zone)).date():
        return Phase.BEFORE
    if now < event.starts_at:
        return Phase.TODAY
    if now < event.starts_at + calendar.LENGTH:
        return Phase.UNDER_WAY
    return Phase.AFTER if event.still_on(now) else Phase.OVER
