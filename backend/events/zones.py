"""An event's time zone, from its name."""

import datetime
from zoneinfo import ZoneInfo


def known(name: str) -> bool:
    try:
        ZoneInfo(name)
    except (KeyError, ValueError, OSError):  # no such zone; not a name at all; not a file that can be read
        return False
    return True


def of(name: str) -> datetime.tzinfo:
    """The zone with this name. A name that is no zone gives UTC: a row that arrived unchecked must not break the page."""
    return ZoneInfo(name) if known(name) else datetime.UTC
