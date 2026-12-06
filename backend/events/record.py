"""The event's own record: its words and its dates, as the host changes them in the Event panel.

The rules of a change are here, and only here. A change names the fields it changes; the rest stay as they are
at that moment, so that a second tab with an older form does not put older words back. One fault refuses the
whole change.
"""

import datetime
import re
import sys

from django.db import transaction

from . import invitation, names, picture, townmap, towns, typed, words, zones
from .models import Event
from .theme_list import THEMES

# The longest each text may be. The database's own columns have the same lengths.
LONGEST = {"name": 120, "place_line": 200, "host_name": 120, "host_household": 60}
# What the form says when a text is missing.
MISSING = {
    "name": "Please type the event's name.",
    "place_line": "Please type where it is, in words for a guest.",
    "host_name": "Please type the host's name.",
    "host_household": "Please type the host's family name.",
}
# Under Friends and Just one person, the Event panel calls the family row "Your name at the table" (EventPanel `nameOf`).
MISSING_TABLE_NAME = "Please type your name at the table."


def _missing(field: str, gathering: str) -> str:
    """The words for a missing text, with the family row named as the panel names it for this gathering."""
    return MISSING_TABLE_NAME if field == "host_household" and gathering in (Event.FRIENDS, Event.ONE) else MISSING[field]


class Refused(Exception):
    """A change is not taken. The words are for the host, and `field` is the part of the form they are about."""

    def __init__(self, field: str, said: str):
        super().__init__(said)
        self.field = field
        self.words = said


def _zones(event: Event) -> list[dict]:
    """The zones a host picks from, by their everyday names. An event that has another zone keeps it, by its own name."""
    listed = [{"name": name, "says": says} for name, says in words.EVERYDAY.items()]
    return listed if event.time_zone in words.EVERYDAY else [*listed, {"name": event.time_zone, "says": event.time_zone}]


# The fields of the form, in its order. The day and the time are the event's own, in its zone.
FORM = ("name", "day", "time", "time_zone", "place_line", "town", "host_name", "host_household", "reply_by", "last_day", "theme", "meal", "gathering")


def _form(event: Event) -> dict:
    local = event.starts_at.astimezone(zones.of(event.time_zone))
    return {
        "name": event.name,
        "day": local.date().isoformat(),
        "time": f"{local:%H:%M}",
        "time_zone": event.time_zone,
        "place_line": event.place_line,
        "town": event.town,
        "host_name": event.host_name,
        "host_household": event.host_household,
        "reply_by": event.reply_by.isoformat(),
        "last_day": event.last_day.isoformat(),
        "theme": event.theme,
        "meal": event.meal,
        "gathering": event.gathering,
    }


def for_host(event: Event) -> dict:
    """The event as the form holds it, with the zones to pick from and the day and time as a guest reads them; the
    town by its name, whether guests' flight has its pictures, and the picture in use with its framing."""
    mark, framing = picture.shown(event)
    return {
        **_form(event),
        "zones": _zones(event),
        "when_line": words.when_line(event.starts_at, event.time_zone),
        "picture": mark,
        "framing": framing,
        "town_says": event.town_says,
        "map": "ready" if townmap.ready(event.town) else "missing",
    }


def _a_day(field: str, value: str, missing: str) -> datetime.date:
    """A day as the form's box gives it, "2031-10-03", and no other way to write one."""
    try:
        if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
            raise ValueError
        return datetime.date.fromisoformat(value)
    except ValueError:
        raise Refused(field, missing) from None


def _a_start(day: datetime.date, value: str, zone: datetime.tzinfo) -> datetime.datetime:
    """The moment the event starts: a time as the form's box gives it, "18:00", on that day in that zone."""
    found = re.fullmatch(r"(\d{2}):(\d{2})", value)
    if not found or int(found[1]) > 23 or int(found[2]) > 59:
        raise Refused("time", "Please pick the time.")
    start = datetime.datetime.combine(day, datetime.time(int(found[1]), int(found[2])), tzinfo=zone)
    # Where the clocks go forward, an hour of that day does not happen: the zone would move such a time on
    # without a word. (Where they go back, an hour happens twice: the first of the two is taken.)
    if start.astimezone(datetime.UTC).astimezone(zone).replace(tzinfo=None) != start.replace(tzinfo=None):
        raise Refused("time", "That time does not happen on that day: the clocks go forward over it. Please pick another time.")
    return start


def _followed(held: dict, form: dict, named: set) -> bool:
    """Whether this change moves the day, and the last day with it by as many days: the panel does that when
    the host leaves the Day box (the host, 2026-10-18), and the host is then at the day's box."""
    if not {"day", "last_day"} <= named:
        return False
    try:
        moved = [datetime.date.fromisoformat(form[field]) - datetime.date.fromisoformat(held[field]) for field in ("day", "last_day")]
    except ValueError:
        return False
    return moved[0] == moved[1] != datetime.timedelta(0)


def _checked(event: Event, form: dict, named: set, followed: bool = False, trial: bool = False) -> dict:
    """What the form would save, or the first fault in it. `named`: the fields that this change names;
    `followed`: the last day moved with the day (`_followed`); `trial`: a draft, which is sent one box at a time, so a
    box the host has not reached yet may still be empty. "Save changes" needs all of them.

    A box is saved by itself. When the host moves the day past another date, the fault is said at the day,
    with what to change first: the host is at that box, and the other date is as it was."""
    new = {}
    for field, most in LONGEST.items():
        new[field] = form[field]
        if (field in named or not trial) and (not new[field] or (field == "host_household" and not names.key(new[field]))):
            raise Refused(field, _missing(field, form["gathering"]))
        if len(new[field]) > most:
            raise Refused(field, f"That is too long: {most} characters at most.")

    day = _a_day("day", form["day"], "Please pick the day.")
    if form["time_zone"] not in {one["name"] for one in _zones(event)} or not zones.known(form["time_zone"]):
        raise Refused("time_zone", "Please pick one of the time zones.")
    zone = zones.of(form["time_zone"])
    new |= {"time_zone": form["time_zone"], "starts_at": _a_start(day, form["time"], zone)}

    new["reply_by"] = _a_day("reply_by", form["reply_by"], "Please pick a day to reply by.")
    if new["reply_by"] > day:
        if "day" in named and "reply_by" not in named:
            raise Refused("day", f"The day to reply by, {new['reply_by']:%B} {new['reply_by'].day}, is after this day. Change that day first.")
        raise Refused("reply_by", "The day to reply by is after the event. Please pick the event's day or an earlier one.")
    new["last_day"] = _a_day("last_day", form["last_day"], "Please pick the invitation's last day.")
    if new["last_day"] < day:
        if "day" in named and "last_day" not in named:
            raise Refused("day", f"The invitation's last day, {new['last_day']:%B} {new['last_day'].day}, is before this day. Change the last day first.")
        raise Refused("last_day", "The invitation's last day is before the event. Please pick the event's day or a later one.")
    # After its last day, in its own zone, an event is open to no one (`Event.still_on`).
    if new["last_day"] < invitation.now().astimezone(zone).date():
        if followed:
            raise Refused("day", "The last day would be past. Pick a later day, or change the last day first.")
        raise Refused("last_day", "That day is past: the link would open nothing, for you too. Please pick today or a later day.")
    if form["theme"] not in THEMES:
        raise Refused("theme", "Please pick one of the themes.")
    new["theme"] = form["theme"]
    if form["meal"] not in dict(Event.MEALS):
        raise Refused("meal", "Please pick one of the choices for the food.")
    new["meal"] = form["meal"]
    if form["gathering"] not in dict(Event.GATHERINGS):
        raise Refused("gathering", "Please pick one of the choices for who is invited.")
    new["gathering"] = form["gathering"]
    # A town is picked from the list, never typed: the form sends its number. The event's own town needs no list.
    if form["town"] != event.town:
        town = towns.find(form["town"])
        if town is None:
            raise Refused("town", "Please pick a town from the list.")
        new |= {"town": town.town, "town_says": town.says, "town_lat": town.lat, "town_lon": town.lon}
    return new


def change(event: Event, sent: dict) -> None:
    """Save the host's change: the fields that `sent` names, on the event as it is now. It takes the event's
    lock, as every change does, and checks under it, so that the form that is checked is the one that is saved.
    What happened leaves one line, with the names of the form's fields and never what was typed."""
    try:
        with transaction.atomic():
            now = Event.objects.select_for_update().get(pk=event.pk)
            held = _form(now)
            named = {field for field in FORM if sent.get(field) is not None}
            form = held | {field: typed.text(sent[field]) for field in named}
            new = _checked(now, form, named, _followed(held, form, named))
            # A day the host named is a date the host set, even when it is the day that was there.
            if "day" in named:
                new["dates_set"] = True
            # What this change changed, as the form names it: read here, under the lock, so that it is this
            # request's own. A new time is "time"; a new zone alone moves the moment and is "time_zone".
            changed = [field for field in FORM if form[field] != held[field]]
            for field, value in new.items():
                setattr(now, field, value)
            now.save(update_fields=list(new))
    except Refused as fault:
        sys.stderr.write(f"event: change refused: {fault.field}\n")
        raise
    # The caller's event as the database has it now (its moment in UTC, as every read gives it).
    event.refresh_from_db(fields=list(new))
    sys.stderr.write(f"event: changed: {', '.join(changed) or 'nothing'}\n")


def keep_dates(event: Event) -> None:
    """The host keeps the dates a new invitation started with. It takes the event's lock, as every change does. Dates
    that a guest could not use are refused, as a saved change's are."""
    with transaction.atomic():
        now = Event.objects.select_for_update().get(pk=event.pk)
        _checked(now, _form(now), set(), trial=True)
        now.dates_set = True
        now.save(update_fields=["dates_set"])


def tried(event: Event, earlier: dict, sent: dict) -> Event:
    """The event as it would be with the host's tried changes, not saved: `earlier`, the changes tried before,
    and `sent`, the new one. It is checked as a saved change is, and only the new change is named, so that a
    refusal is said at the box the host is at, in the same words. A trial saves nothing, so it takes no lock."""
    now = Event.objects.get(pk=event.pk)
    saved = _form(now)
    held = saved | {field: typed.text(earlier[field]) for field in FORM if earlier.get(field) is not None}
    named = {field for field in FORM if sent.get(field) is not None}
    form = held | {field: typed.text(sent[field]) for field in named}
    try:
        new = _checked(now, form, named, _followed(held, form, named), trial=True)
    except Refused as fault:
        sys.stderr.write(f"event: try refused: {fault.field}\n")
        raise
    for field, value in new.items():
        setattr(now, field, value)
    # Its moment in UTC, as every read of a saved event gives it.
    now.starts_at = now.starts_at.astimezone(datetime.UTC)
    # What differs from the event in use, as the form names it: names only, never what was typed.
    differs = [field for field in FORM if form[field] != saved[field]]
    sys.stderr.write(f"event: tried: {', '.join(differs) or 'nothing'}\n")
    return now


def use(event: Event, sent: dict, a_picture: bytes | None, built_in: bool = False, framing: dict | None = None) -> None:
    """ "Save changes": the draft's changes, and its picture with its framing when there is one, or the built-in
    picture, or a new framing of the picture in use, saved together or not at all. The picture is made first, with no lock held, since that takes time; a picture that
    is refused saves nothing. Then the change and the picture are saved in one transaction: a change that is
    refused against the event as it is now keeps the picture as it was."""
    kept = picture.made(a_picture) if a_picture is not None else None
    with transaction.atomic():
        change(event, sent)
        if kept is not None:
            picture.put(event, kept, framing)
        elif built_in:
            picture.remove(event)
        elif framing is not None:
            picture.reframe(event, framing)
