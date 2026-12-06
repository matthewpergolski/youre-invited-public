"""The event's date and time in the words a guest reads."""

import datetime

from . import zones

# The everyday name of a zone, where it has one here. Any other zone says its own short name ("CET").
EVERYDAY = {"America/New_York": "Eastern", "America/Chicago": "Central", "America/Denver": "Mountain", "America/Los_Angeles": "Pacific"}


def when_line(starts_at: datetime.datetime, time_zone: str) -> str:
    """ "Friday, October 3, 2031, at 6 pm Central": the start, in the event's own zone."""
    local = starts_at.astimezone(zones.of(time_zone))
    if (local.hour, local.minute) == (12, 0):
        clock = "noon"
    elif (local.hour, local.minute) == (0, 0):
        clock = "midnight"
    else:
        minutes = f":{local.minute:02d}" if local.minute else ""
        clock = f"{local.hour % 12 or 12}{minutes} {'am' if local.hour < 12 else 'pm'}"
    return f"{local:%A}, {local:%B} {local.day}, {local.year}, at {clock} {EVERYDAY.get(time_zone) or local.tzname()}"


def reply_line(reply_by: datetime.date) -> str:
    return f"Kindly reply by {reply_by:%B} {reply_by.day}."


def send_text(event) -> str:
    """The message the host sends to guests, in full sentences. The guest link goes after it.

    "You're invited to Harvest Supper at the Alder home in Maple Grove on Friday, October 3, 2031, at 6 pm
    Central. Kindly reply here by September 20:"
    """
    when = when_line(event.starts_at, event.time_zone)
    # "here": the link that follows it is where a guest replies, not a text back to the host.
    reply = f"Kindly reply here by {event.reply_by:%B} {event.reply_by.day}:"
    place = event.place_line.strip().rstrip(".")
    if place.lower().startswith(("at ", "in ", "on ")):
        # A place line such as "At the Alder home in Maple Grove." goes into the sentence.
        return f"You're invited to {event.name} {place[0].lower()}{place[1:]} on {when}. {reply}"
    # Any other words for the place would break that sentence: they keep a line of their own.
    return f"You're invited to {event.name} on {when}. {event.place_line} {reply}"


def called(event, household: str, *, start: bool = False) -> str:
    """A household as a guest's line names it, by whom the event is for (`Event.gathering`): "the Alder family" for
    families, and the name alone for friends or one person. `start`: the words begin a sentence."""
    if event.gathering != event.FAMILIES:
        return household
    return f"{'The' if start else 'the'} {household} family"
