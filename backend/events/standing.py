"""Where an invitation stands for its host: one stage, from new to after the party, and the days that the host's
standing counts. The page holds the words and the next step of each stage (`frontend/src/standing.ts`); the counts are
the host's totals (`hosting.view`). No column holds any of it: it is worked out from the event and the moment."""

import datetime
from dataclasses import dataclass
from enum import StrEnum

from . import invites, phase, zones
from .models import Event

# The last days before the party: the strip counts them down.
SOON = 7


class Stage(StrEnum):
    # Where the host stands. Not the event's time (`phase.Phase`): two of these take in more than one span of it.
    # The guest link stays locked: a name or the dates are still to be set (`invites.share_hold`).
    UNFINISHED = "unfinished"
    # The party's day, and while it is under way (the arc's `today` and `under_way`).
    PARTY_DAY = "party_day"
    # After the party, also after its last day (the arc's `after` and `over`).
    AFTER_PARTY = "after_party"
    # Up to and on the reply-by day.
    REPLYING = "replying"
    # The last week before the party, after the reply-by day.
    SOON = "soon"
    # After the reply-by day, more than a week before the party. A guest can still reply: replies were due, not closed.
    PAST_REPLY_BY = "past_reply_by"


@dataclass(frozen=True)
class Standing:
    stage: Stage
    # What the host is still to set, in `invites.missing`'s words; only while unfinished.
    missing: tuple[str, ...]
    # Whole days to the reply-by day, in the event's zone; None once it has passed, and after the party.
    reply_by_in: int | None
    # Whole days to the party's day; None once it has started.
    starts_in: int | None


def of(event: Event, now: datetime.datetime) -> Standing:
    """The first stage whose rule holds, in the order of `Stage`."""
    arc = phase.phase(event, now)
    today = now.astimezone(zones.of(event.time_zone)).date()
    before = arc is phase.Phase.BEFORE
    reply_by_in = (event.reply_by - today).days if before and event.reply_by >= today else None
    starts_in = (event.starts_at.astimezone(zones.of(event.time_zone)).date() - today).days if arc in (phase.Phase.BEFORE, phase.Phase.TODAY) else None
    missing = invites.missing(event)
    if missing:
        found = Stage.UNFINISHED
    elif arc in (phase.Phase.TODAY, phase.Phase.UNDER_WAY):
        found = Stage.PARTY_DAY
    elif not before:
        found = Stage.AFTER_PARTY
    elif reply_by_in is not None:
        found = Stage.REPLYING
    elif starts_in is not None and starts_in <= SOON:
        found = Stage.SOON
    else:
        found = Stage.PAST_REPLY_BY
    return Standing(found, missing, reply_by_in, starts_in)
