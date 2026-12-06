import datetime
import secrets
from collections.abc import Callable

from django.db import IntegrityError, transaction
from django.db.models import Count, Exists, OuterRef, Q, Subquery, Sum
from django.db.models.functions import Coalesce

import access

from . import hidden, menu, picture, words, zones
from .models import Dish, Event, EventPicture, InvitedHousehold, Question, Reply

# The look a new invitation gets when it starts from a group's menu. The dishes are `menu.starters`.
_FIRST_LOOK = {Dish.THANKSGIVING: "thanksgiving", Dish.CHRISTMAS: "christmas-santa"}

_AHEAD = datetime.timedelta(days=14)
_REPLY_BEFORE = datetime.timedelta(days=7)
_AT = datetime.time(18, 0)
_STARTING_ZONE = "America/Chicago"


def missing(event: Event) -> tuple[str, ...]:
    """What the host is still to set before the guest link opens: "name", "dates", both, or nothing."""
    return tuple(word for word, is_set in (("name", event.name.strip()), ("dates", event.dates_set)) if not is_set)


def share_hold(event: Event) -> str | None:
    """Why this invitation's guest link stays locked, in words for the host. None when it is ready to share."""
    unset = missing(event)
    return f"Set the {' and '.join(unset)} before you share this link." if unset else None


def ready_to_share(event: Event) -> bool:
    return share_hold(event) is None


OUT_OF_DATE = "This page is out of date. Nothing was saved. Please reload."
# Not "reload": the guest's cookie may name another invitation now, and a reload would show that one.
OLD_TAB_CALENDAR = "This tab is out of date. Open the link for this invitation again, then add it to your calendar."
GUEST_OUT_OF_DATE = "This page is out of date. Nothing was changed. Open the link you were sent, then try again."
# A hidden invitation cannot be opened in host mode, or copied, until it comes back.
HIDDEN_TO_HOST = "That invitation is hidden. Bring it back to open it."


def stale_words(tab_pk: int | None) -> str:
    """What a tab is told when it no longer holds the selected invitation, by the name of the one it was showing."""
    shown = Event.objects.filter(pk=tab_pk).first() if tab_pk else None
    if shown is None:
        return OUT_OF_DATE
    name = shown.name.strip()
    if shown.is_hidden:
        return f"{name or 'That invitation'} is hidden now. Nothing was saved. Tap Your invitations."
    return f"This tab was showing {name or 'a new invitation'}, but another tab opened a different invitation. Nothing was saved. Tap Your invitations and choose {name or 'it'} again."


def message(event: Event) -> dict:
    """The invitation as a message to send. The guest link goes after its words."""
    return {"subject": event.name, "text": words.send_text(event)}


def share_of(request, event: Event, now: datetime.datetime) -> dict | None:
    """What the host sends from this row of the list. None when the guest link is locked, has no code, or the invitation is over."""
    if not ready_to_share(event) or not event.still_on(now) or not event.guest_code:
        return None
    return {"link": access.links(request, event.guest_code)["guest"], "message": message(event)}


def _still_to_reply():
    """For each event of the query: how many households on its invited list have not replied (`hosting.view`'s `waiting`)."""
    replied = Reply.objects.filter(event=OuterRef("event"), household_key=OuterRef("household_key"))
    return InvitedHousehold.objects.filter(event=OuterRef("pk")).exclude(Exists(replied)).order_by().values("event").annotate(count=Count("pk")).values("count")


def rows(request, now: datetime.datetime) -> list[dict]:
    """Each invitation, with its replies counted as the host's totals count them (`hosting.view`): the households that
    replied, the people at the table (the households coming and the host's own), the households that are not coming,
    the households coming that gave no number of people, and the invited households still to reply. One query for
    every row."""
    found = []
    counted = Event.objects.shown().annotate(
        replied=Count("replies"),
        guests=Coalesce(Sum("replies__headcount", filter=Q(replies__coming=True)), 0),
        not_coming=Count("replies", filter=Q(replies__coming=False)),
        no_number=Count("replies", filter=Q(replies__coming=True, replies__headcount=0)),
        # A subquery, not a join: a second join would count each reply once for each invited household.
        still_to_reply=Coalesce(Subquery(_still_to_reply()), 0),
    )
    for event in counted.order_by("starts_at", "id"):
        found.append(
            {
                "id": event.pk,
                "name": event.name,
                "day": words.when_line(event.starts_at, event.time_zone),
                "theme": event.theme,
                "open": event.still_on(now),
                "ready": ready_to_share(event),
                "share": share_of(request, event, now),
                "replied": event.replied,
                # At the table, as Replies counts them: the guests coming and the host's own household.
                "people": event.guests + (event.host_headcount or 0),
                "not_coming": event.not_coming,
                "no_number": event.no_number,
                "still_to_reply": event.still_to_reply,
                "gathering": event.gathering,
            }
        )
    return found


def listing(request, now: datetime.datetime) -> dict:
    """What the list of invitations shows: each invitation, the hidden ones, and the menus a new one can start from."""
    return {"invitations": rows(request, now), "hidden": hidden.rows(), "suggestions": theme_starts()}


def selected_event(request) -> Event | None:
    """The invitation the admin chose from the list, or None."""
    if access.who(request) is not access.Who.ADMIN:
        return None
    pk = access.selected_event_pk(request)
    if pk is None:
        return None
    return Event.objects.shown().filter(pk=pk).first()


def placeholder_dates(now: datetime.datetime, zone_name: str) -> tuple[datetime.datetime, datetime.date, datetime.date]:
    zone = zones.of(zone_name)
    day = now.astimezone(zone).date() + _AHEAD
    starts = datetime.datetime.combine(day, _AT, tzinfo=zone)
    return starts, day - _REPLY_BEFORE, day


def mint_guest_code() -> str:
    return secrets.token_urlsafe(32)


def mint_host_code() -> str:
    return secrets.token_urlsafe(32)


def give_host_code(event: Event, *, new: bool) -> str:
    """The code of this invitation's own host link, made at its first share. `new` makes another one, and the old link,
    and every browser that came in by it, stop at once. A code another invitation holds is made again. The database's
    own error is not passed on: its detail quotes the code."""
    for _ in range(8):
        code = mint_host_code()
        rows = Event.objects.filter(pk=event.pk) if new else Event.objects.filter(pk=event.pk, host_code__isnull=True)
        try:
            with transaction.atomic():
                rows.update(host_code=code)
        except IntegrityError:
            if Event.objects.filter(host_code=code).exists():
                continue
            raise IntegrityError("The database refused a host code.") from None
        event.refresh_from_db(fields=["host_code"])
        return event.host_code
    raise IntegrityError("Every new host code was one another invitation holds.")


def _new_event(now: datetime.datetime, zone: str, fill: Callable[[Event], None], **fields) -> Event:
    """A new invitation with its own guest code, locked until the host sets its name and dates. Made whole or not at all."""
    starts, reply_by, last_day = placeholder_dates(now, zone)
    for _ in range(8):
        code = mint_guest_code()
        try:
            with transaction.atomic():
                event = Event.objects.create(name="", dates_set=False, starts_at=starts, time_zone=zone, reply_by=reply_by, last_day=last_day, guest_code=code, **fields)
                fill(event)
                return event
        except IntegrityError:
            if not Event.objects.filter(guest_code=code).exists():
                raise
    raise IntegrityError("Could not mint a guest code.")


def copy_from(source: Event, *, now: datetime.datetime) -> Event:
    def fill(event: Event) -> None:
        _match_saved_questions(source, event)
        _copy_dishes(source, event)
        _copy_picture(source, event)

    return _new_event(
        now,
        source.time_zone,
        fill,
        theme=source.theme,
        meal=source.meal,
        gathering=source.gathering,
        place_line=source.place_line,
        town=source.town,
        town_says=source.town_says,
        town_lat=source.town_lat,
        town_lon=source.town_lon,
        host_name=source.host_name,
        host_household=source.host_household,
        host_headcount=source.host_headcount,
        email_replies=source.email_replies,
    )


def theme_starts() -> list[dict]:
    """The menus a new invitation can start from, each with the dishes it suggests. A group with no dishes is not offered."""
    labels = dict(Dish.GROUPS)
    return [{"group": group, "label": labels[group], "theme": look, "dishes": [starter._asdict() for starter in menu.starters(group)]} for group, look in _FIRST_LOOK.items() if menu.starters(group)]


def offers(group: str) -> bool:
    return group in _FIRST_LOOK and bool(menu.starters(group))


def start_from_theme(group: str, keys: list[str], *, now: datetime.datetime) -> Event:
    """A new invitation with the dishes the host kept of a group's menu. `menu.Refused` makes no invitation."""
    return _new_event(now, _STARTING_ZONE, lambda event: menu.plant(event, group, keys), theme=_FIRST_LOOK[group])


def start_without_food(*, now: datetime.datetime) -> Event:
    """A new invitation with no food: no dishes, and the two food questions not asked."""
    return _new_event(now, _STARTING_ZONE, lambda event: None, meal=Event.NO_FOOD)


def _match_saved_questions(source: Event, dest: Event) -> None:
    have = {question.key: question for question in dest.questions.all()}
    extra = []
    for src in source.questions.all():
        found = have.get(src.key)
        if found is None:
            extra.append(
                Question(
                    event=dest,
                    key=src.key,
                    words=src.words,
                    kind=src.kind,
                    choices=src.choices,
                    asked=src.asked,
                    required=src.required,
                    place=src.place,
                )
            )
            continue
        found.words = src.words
        found.kind = src.kind
        found.choices = src.choices
        found.asked = src.asked
        found.required = src.required
        found.place = src.place
        found.save(update_fields=["words", "kind", "choices", "asked", "required", "place"])
    if extra:
        Question.objects.bulk_create(extra)


def _dish_names() -> list[str]:
    return ["key", "label", "shared", "host", "drawing", "place", "on_menu", "group"]


def _copy_dishes(source: Event, dest: Event) -> None:
    names = _dish_names()
    Dish.objects.bulk_create(Dish(event=dest, **{name: getattr(dish, name) for name in names}) for dish in source.dishes.all())


def _copy_picture(source: Event, dest: Event) -> None:
    try:
        own = source.own_picture
    except EventPicture.DoesNotExist:
        return
    framing = {column: getattr(own, column) for column in picture.FRAMING}
    EventPicture.objects.create(event=dest, picture=bytes(own.picture), mark=own.mark, width=own.width, height=own.height, **framing)
