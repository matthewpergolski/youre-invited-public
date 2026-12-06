"""The typed routes the browser calls. The frontend's TypeScript types are generated from this file's description."""

import datetime
import json
import secrets
import sys
import time
from typing import Literal

from django.conf import settings
from django.db import transaction
from django.http import HttpResponse
from ninja import File, Form, NinjaAPI, Schema, UploadedFile
from ninja.errors import ValidationError
from pydantic import ConfigDict, Field, StrictBool, StrictInt
from pydantic import ValidationError as PydanticError

import access

from . import (
    calendar,
    cleanup,
    drawings,
    feedback,
    hidden,
    hosting,
    invitation,
    invited,
    invites,
    menu,
    picture,
    questions,
    record,
    reminder,
    replies,
    standing,
    sun,
    table,
    townmap,
    towns,
    version,
    words,
)

# Not by its own name: the route of the admin's switch is `host_email`.
from .host_email import ask as ask_for_address
from .host_email import clear as clear_address
from .models import Event


def nobody(request):
    """The rule of a route that names none, so that a forgotten `auth=` refuses. An open route says `auth=None`."""
    raise Locked


# The description is not served: `manage.py export_api` writes it for the frontend's build.
api = NinjaAPI(title="Invitations", version="1", docs_url=None, openapi_url=None, auth=nobody)


class Locked(Exception):
    """The request is not from a guest, or no invitation is open."""


class AtTheList(Exception):
    """The host, and no invitation is selected."""


class StaleTab(Exception):
    """A tab is not showing the invitation that this browser now holds. Nothing was saved."""

    def __init__(self, words: str, *, page_says_it: bool = False):
        super().__init__(words)
        self.words = words
        self.page_says_it = page_says_it


def site_address(request) -> str:
    """The site's address for a picture in an email: the site's own (settings.SITE_URL), not the request's Host,
    which a sender names. A developer's machine has none, and uses the request's."""
    return settings.SITE_URL or request.build_absolute_uri("/")

@api.exception_handler(StaleTab)
def stale_tab(request, error):
    # No table, menu, or stamp, as a refused reply has: those are of the other invitation, and would fit this tab's next try to it.
    return api.create_response(request, {"error": error.words} | ({"stale": True} if error.page_says_it else {}), status=409)


@api.exception_handler(Locked)
def locked(request, _error):
    return api.create_response(request, {"error": invitation.LOCKED}, status=403)


@api.exception_handler(AtTheList)
def at_the_list(request, _error):
    return HttpResponse(status=204)


@api.exception_handler(replies.Refused)
def refused(request, error):
    """Why a reply was not taken. When something changed under the guest, the page gets the table, the menu, and the
    questions as they are now. A refusal about one question names it, as `field`."""
    body = {"error": error.words} | ({"field": error.field} if error.field else {}) | ({"taken": error.taken} if error.taken else {})
    event = invitation.event_for(request)
    if error.status == 409 and event:
        mine = replies.own(event, access.household(request, event.pk))
        body |= {
            "table": table.of(event, mine and mine.household_key),
            "dishes": menu.for_guests(event),
            "questions": questions.for_guests(event),
            "stamp": questions.stamp(event),
        }
    return api.create_response(request, body, status=error.status)


@api.exception_handler(feedback.Refused)
def feedback_refused(request, error):
    return api.create_response(request, {"error": error.words}, status=400)


NOT_UNDERSTOOD = "The reply was not understood. Please reload the page, then try again."


@api.exception_handler(ValidationError)
def not_understood(request, _error):
    return api.create_response(request, {"error": NOT_UNDERSTOOD}, status=400)


def a_reply(request) -> None:
    """Refuse a body that is not a reply at all. Each box of a reply may be left out (the host can switch its
    question off), so a body with nothing to read would pass as a reply with every box empty."""
    try:
        sent = json.loads(request.body)
    except ValueError:
        sent = None
    if not isinstance(sent, dict):
        raise replies.Refused(NOT_UNDERSTOOD)


class TownOut(Schema):
    """The town the opening flight lands on: its name, and its centre point. A town, never a street or a house."""

    says: str
    lat: float
    lon: float
    # Whether its pictures come in the large size too: Decatur's do; a town fetched for the host has two sizes.
    large: bool


class FrameOut(Schema):
    """How the picture is framed on one screen (`picture.SCREENS`): where it sits across the room it has to move,
    from 0 to 1 each way, and how many times larger than the size that just fills the screen."""

    x: float
    y: float
    zoom: float


class FramingOut(Schema):
    phone: FrameOut
    computer: FrameOut


class EventOut(Schema):
    name: str
    when_line: str
    place_line: str
    reply_line: str
    # The day the reply line names, for the days left to reply that the page counts.
    reply_by: datetime.date
    starts_at: datetime.datetime
    time_zone: str
    # Which picture is behind the card: the page asks for `/api/photo` with this mark, so that a browser asks
    # again when the host changes the picture. Empty for the built-in one.
    picture: str
    # How that picture is framed on a phone and on a computer; the middle for the built-in one.
    framing: FramingOut
    # The invitation's look (`theme_list.THEMES`).
    theme: str
    # The food (`Event.MEALS`): what the table is called. "none": no food, and no dish on the table.
    meal: Literal["dinner", "lunch", "brunch", "snacks", "none"]
    # Whom the event is for (`Event.GATHERINGS`): the words a guest reads. "one": no question of how many or who.
    gathering: Literal["families", "friends", "one"]
    town: TownOut
    # Day or evening, from the sun at the town at the start (`sun.time_of_day`). A look may draw its corner by it.
    time_of_day: sun.TimeOfDay


class QuestionOut(Schema):
    key: str
    words: str
    # "built_in": the key says what the answer is. Otherwise the kind of answer to a host's own question.
    kind: str
    required: bool
    # What a guest picks from, for a multiple-choice question.
    choices: list[str]


class DishOut(Schema):
    key: str
    label: str
    shared: bool
    # Only the host brings it: it is shown in the list as taken, and a guest cannot pick it.
    host: bool


class BroughtOut(Schema):
    key: str
    label: str
    # The dish's picture, by its name: the page has a drawing for each.
    drawing: str


class SeatOut(Schema):
    """One household at the table, and what it brings."""

    household: str
    host: bool
    # The asking browser's own household: the page needs no rule of its own to tell.
    yours: bool
    # The household's place among every reply, oldest first: a seat with no dish shows the look's mark of this number.
    # None for the host's seat.
    number: int | None
    names: str | None
    dishes: list[BroughtOut]


class ReplyOut(Schema):
    household: str
    coming: bool
    headcount: int
    names: str | None
    dishes: list[str]
    other_detail: str | None
    food_note: str | None
    answers: dict[str, str]


class CalendarOut(Schema):
    file: str
    google: str


class CountingOut(Schema):
    """Where a guest's page sends its counts: the script's address, and this site's id in the counting tool."""

    script: str
    website: str


class InviteOut(Schema):
    # The invitation this answer shows, for the host's page alone: it compares this with its first `HostOut.id`.
    hosting: int | None
    # The invitation this answer shows, for a guest's page: it names this on each change. The guest's cookie has it too.
    invitation: int
    event: EventOut
    questions: list[QuestionOut]
    dishes: list[DishOut]
    table: list[SeatOut]
    calendar: CalendarOut
    # The mark of the questions above. The page sends it back with a reply (`questions.stamp`).
    stamp: str
    # This browser's own reply, when it has sent one.
    reply: ReplyOut | None
    # This browser is the host's. The host's data is not here: it has routes of its own.
    host: bool
    # Counting visits: nothing when the site has no counting, and nothing for the host, who is never counted.
    counting: CountingOut | None
    # How many invitations this browser's Your invitations holds, this one among them. 0 for the admin.
    opened: int


class ErrorOut(Schema):
    error: str


class TakenOut(Schema):
    """A last name that has a reply already: the page asks whether this is that household."""

    household: str
    # Who is coming, as the table shows every guest; none when the household is not at the table.
    names: str | None
    # The host's name, as the form says it.
    host: str
    # The reply's key, for the host alone: "View their reply".
    key: str | None


class RefusedOut(Schema):
    error: str
    # The question the words are about, by its key: the form goes back to it.
    field: str | None = None
    table: list[SeatOut] | None = None
    dishes: list[DishOut] | None = None
    questions: list[QuestionOut] | None = None
    stamp: str | None = None
    taken: TakenOut | None = None
    # This guest's page is not the invitation this browser now holds. The page says so by the name it shows: a request
    # can name any invitation, so these words name none.
    stale: bool | None = None


class ReplyIn(Schema):
    """A reply. A question that the form does not ask, or that was left empty, has no value here."""

    coming: StrictBool | None = None
    household: str | None = None
    headcount: StrictInt | None = None
    names: str | None = None
    dishes: list[str] | None = None
    other_detail: str | None = None
    food_note: str | None = None
    # The answers to the host's own questions, by key. Left out: they stay as they were.
    answers: dict[str, str | None] | None = None
    # The mark of the questions this page has (`questions.stamp`). A reply with an older mark is refused whole.
    stamp: str


class SavedOut(Schema):
    reply: ReplyOut
    table: list[SeatOut]
    # The event and its calendar links as they are now: a page opened before the host changed the day takes the new one.
    event: EventOut
    calendar: CalendarOut


class AnswersIn(Schema):
    answers: dict[str, str | None]
    stamp: str


class AnswersOut(Schema):
    reply: ReplyOut


# Who may call a route. Each of these runs before what was sent is read (`auth=` on the route), so a request
# that may not call a route gets the locked answer whatever it sent. The route finds the event in `request.auth`.


def a_guest(request):
    """A guest, or the host: the event this request may see."""
    event = invitation.event_for(request)
    if event is None:
        raise Locked
    return event


def a_reader(request):
    event = invitation.event_for(request)
    if event is not None:
        return event
    if isinstance(invitation.host_of(request), invitation.Admin):
        raise AtTheList
    raise Locked


class _ListOnly:
    """The admin is on the list. Auth may not return None, so this stands in for no event."""


_LIST_ONLY = _ListOnly()


def _is_host(request) -> bool:
    return invitation.host_of(request) is not None


def _host_or_locked(request) -> invitation.Admin | invitation.HostOfOne:
    """The host this request is from. The host of one invitation whose tab names another is answered as a stranger
    is: the out-of-date words would say the other invitation's name."""
    host = invitation.host_of(request)
    if host is None:
        raise Locked
    tab = access.tab_event_pk(request)
    if isinstance(host, invitation.HostOfOne) and tab is not None and tab != host.event.pk:
        sys.stderr.write(f"host: another invitation refused: {request.method} {request.path}\n")
        raise Locked
    return host


def _tab_fits(request, event) -> None:
    """The one check that a tab acts on the invitation it shows. The selection is one cookie for the whole browser, so
    a tab that another tab moved it under must be refused, and not write to the other invitation."""
    tab = access.tab_event_pk(request)
    if event is not None and tab == event.pk:
        return
    what = "no selection" if event is None else "no id" if tab is None else "another id"
    sys.stderr.write(f"host: stale tab refused: {what}: {request.method} {request.path}\n")
    raise StaleTab(invites.stale_words(tab))


def _guests_tab(request):
    """A guest, whose page must show the invitation that the guest's cookie now names. The cookie is one for the whole
    browser, and a family holds several links. Only after the cookie is checked: a stranger is answered as a stranger."""
    event = a_guest(request)
    tab = access.tab_event_pk(request)
    if tab != event.pk:
        sys.stderr.write(f"guest: stale tab refused: {'no id' if tab is None else 'another id'}: {request.method} {request.path}\n")
        raise StaleTab(invites.GUEST_OUT_OF_DATE, page_says_it=True)
    return event


def a_note(request):
    if not access.from_own_page(request):
        raise Locked
    if not _is_host(request):
        return _guests_tab(request)
    event = invitation.hosts_event(request, _host_or_locked(request))
    if event is None and access.tab_event_pk(request) is None:
        return _LIST_ONLY
    _tab_fits(request, event)
    return event


def a_guest_who_changes(request):
    """The same, for a request that changes something: it must also come from this site's own page, and name the
    invitation its tab shows. In the host's browser a guest route writes to the selected invitation."""
    if not access.from_own_page(request):
        raise Locked
    if not _is_host(request):
        return _guests_tab(request)
    return the_host_who_changes(request)


def the_host(request):
    """A host: the event this request may run. A guest is answered as a stranger is. A first load names no tab yet."""
    event = invitation.hosts_event(request, _host_or_locked(request))
    if access.tab_event_pk(request) is not None:
        _tab_fits(request, event)
    if event is None:
        raise Locked
    return event


def the_host_who_changes(request):
    if not access.from_own_page(request):
        raise Locked
    event = invitation.hosts_event(request, _host_or_locked(request))
    _tab_fits(request, event)
    return event


def the_host_session_who_changes(request):
    """Any host, for what is the browser's and no invitation's: leaving host mode."""
    if not access.from_own_page(request) or not _is_host(request):
        raise Locked
    return True


def the_admin(request):
    """The admin alone: the list, a choice from it, a new invitation, and each invitation's host link."""
    if not isinstance(invitation.host_of(request), invitation.Admin):
        raise Locked
    return True


def the_admin_who_changes(request):
    if not access.from_own_page(request):
        raise Locked
    return the_admin(request)


def the_host_of_one_who_changes(request):
    """The host of one invitation alone, on it: what is that host's own, such as the address for the email about a reply.
    The admin is answered as a stranger is: the admin's email is the switch."""
    if not isinstance(invitation.host_of(request), invitation.HostOfOne):
        raise Locked
    return the_host_who_changes(request)


def the_admin_with_an_invitation_who_changes(request):
    """The admin, on the invitation the tab shows: what mails the site's own address, which is the admin's inbox."""
    the_admin_who_changes(request)
    return the_host_who_changes(request)


def a_browser_with_invitations(request):
    """A browser that opened invitations by their links, a guest's or one invitation's own host link, and still holds
    one that opens: the list of them (`invitation.listed`). Not the admin, whose own list holds every invitation."""
    rows = invitation.listed(request)
    if not rows:
        raise Locked
    return rows


def a_browser_with_invitations_who_changes(request):
    if not access.from_own_page(request):
        raise Locked
    return a_browser_with_invitations(request)


def _card(event) -> dict:
    """The event as a card says it."""
    mark, framing = picture.shown(event)
    return {
        "name": event.name,
        "when_line": words.when_line(event.starts_at, event.time_zone),
        "place_line": event.place_line,
        "reply_line": words.reply_line(event.reply_by),
        "reply_by": event.reply_by,
        "starts_at": event.starts_at,
        "time_zone": event.time_zone,
        "picture": mark,
        "framing": framing,
        "theme": event.theme,
        "meal": event.meal,
        "gathering": event.gathering,
        "town": {"says": event.town_says, "lat": event.town_lat, "lon": event.town_lon, "large": event.town == towns.BUILT_IN},
        "time_of_day": sun.time_of_day(event.starts_at, event.town_lat, event.town_lon),
    }


def _calendar(event, reply=None) -> dict:
    """The links a page shows. `reply`: the guest's own, whose entry says what it brings; none for a host."""
    return {"file": calendar.address(event), "google": calendar.google(event, reply)}


def _saved(event, saved) -> dict:
    """What a guest gets for a saved reply (`SavedOut`)."""
    return {"reply": replies.for_guest(saved), "table": table.of(event, saved.household_key), "event": _card(event), "calendar": _calendar(event, saved)}


@api.get("/invite", auth=a_reader, response={200: InviteOut, 403: ErrorOut}, operation_id="invite", summary="The invitation a guest sees")
def invite(request):
    event = request.auth
    host = _is_host(request)
    # The host's browser is tied to no reply: the host replies for many households.
    mine = None if host else replies.own(event, access.household(request, event.pk))
    return {
        "hosting": event.pk if host else None,
        "invitation": event.pk,
        "event": _card(event),
        "questions": questions.for_guests(event),
        "dishes": menu.for_guests(event),
        "table": table.of(event, mine and mine.household_key, host=host),
        "calendar": _calendar(event, mine),
        "stamp": questions.stamp(event),
        "reply": replies.for_guest(mine),
        "host": host,
        "counting": None if host else settings.COUNTING,
        "opened": len(invitation.listed(request)),
    }


@api.post("/reply", auth=a_guest_who_changes, response={200: SavedOut, 400: RefusedOut, 403: ErrorOut, 409: RefusedOut}, operation_id="reply", summary="Save a household's reply")
def reply(request, response: HttpResponse, sent: ReplyIn):
    a_reply(request)
    event = request.auth
    saved = replies.save(event, sent, access.household(request, event.pk))
    # From here on this browser is the one that may change the reply.
    access.remember_household(response, event.pk, saved.pk, saved.household_key)
    # The reply is saved. Now the host is told, when the host asked for it; the guest waits a few seconds at
    # most, and a mail failure is never the guest's to see.
    hosting.tell(event, hosting.email_for(event, saved, saved.was, site_address(request)))
    return _saved(event, saved)


@api.post("/answers", auth=a_guest_who_changes, response={200: AnswersOut, 400: RefusedOut, 403: ErrorOut, 409: RefusedOut}, operation_id="answers", summary="Save a household's answers to the host's own questions")
def answers(request, sent: AnswersIn):
    event = request.auth
    saved = replies.save_answers(event, sent.answers, access.household(request, event.pk), sent.stamp)
    # An answer is a part of the reply: the host is told of a change to it, as of any other.
    hosting.tell(event, hosting.email_for(event, saved, saved.was, site_address(request)))
    return {"reply": replies.for_guest(saved)}


# ---- The host's routes. Each one answers a guest as it answers a stranger: nothing says that host mode exists. ----


class HostReplyIn(ReplyIn):
    # The reply the host changes, by its key in the host's list. Left out: a new reply. A name that has a reply
    # already is refused then, with the key to view it.
    key: str | None = None


class HostReplyOut(ReplyOut):
    # Its dishes in words, with what it typed for "Other".
    brings: list[str]
    # The day of its last change, where the event is.
    replied: datetime.date


class HouseholdOut(Schema):
    """One household in the host's list: invited, or replied, or both."""

    key: str
    household: str
    invited: bool
    reply: HostReplyOut | None


class TotalsOut(Schema):
    replied: int
    coming: int
    not_coming: int
    # The people at the table: the guests who are coming, and the host's own household once its number is set.
    people: int
    # The guests alone.
    guests: int
    # The households that are coming and gave no number of people.
    no_number: int


class StandingOut(Schema):
    """Where the invitation stands for its host (`standing.py`): its stage, what is still to set, and the whole days to
    the reply-by day and to the party, each None once it has passed."""

    stage: Literal["unfinished", "party_day", "after_party", "replying", "soon", "past_reply_by"]
    missing: list[Literal["name", "dates"]]
    reply_by_in: int | None
    starts_in: int | None


class SaidOut(Schema):
    answer: str
    households: int


class CountOut(Schema):
    """One question with a fixed set of answers: how many households gave each, and how many gave none."""

    key: str
    words: str
    said: list[SaidOut]
    none: int


class HostQuestionOut(Schema):
    """One question in the host's Questions panel, asked or not."""

    key: str
    words: str
    kind: str
    choices: list[str]
    asked: bool
    required: bool
    # How many households answered it (a host's own question).
    answered: int
    # Why its kind and its choices cannot change, in words for the host; nothing when they can.
    locked: str | None
    # What the panel says under it: what its setting means for a reply.
    note: str | None


class OtherLinksOut(Schema):
    site: str
    guest: str
    host: str


class LinksOut(Schema):
    guest: str
    # This invitation's own host link: empty until the admin first shares it.
    host: str
    # The site's own host link, which opens every invitation: for the admin alone, and None for the host of one.
    admin: str | None
    # Where the admin looks at the counts of visits, when the site has such a place.
    numbers: str | None
    # The other site's two links, with its name, when this site was given them. For the admin alone.
    other: OtherLinksOut | None
    # Why the guest link stays locked, in words for the host; and whether the dates are still to be set.
    share_hold: str | None
    dates_set: bool
    # Why no reminder picture can be sent now, in words for the host; None when one can (`reminder.refusal`).
    reminder_hold: str | None


class MessageOut(Schema):
    """The invitation as a message to send: its subject, and its words. The guest link goes after the words."""

    subject: str
    text: str


class MenuDishOut(Schema):
    """One dish in the host's Menu panel: what it is, and the households that bring it."""

    key: str
    label: str
    shared: bool
    host: bool
    on_menu: bool
    group: Literal["thanksgiving", "christmas", "any"] | None
    group_label: str | None
    brought_by: list[str]
    # Only "Other" has these: what each of those households typed for it, in the same order ("" for none).
    typed: list[str]
    # Why the dish cannot leave the menu, in words for the host; nothing when it can.
    held: str | None
    # The dish's picture, by its name; and whether the host picked it (else it follows the dish's name).
    drawing: str
    picked: bool


class EmailOut(Schema):
    """The switch for the email about a reply. `to` has most of the address hidden."""

    ready: bool
    on: bool
    to: str


class ReplyToOut(Schema):
    """The address of the host of one invitation for the email about a reply, with most of it hidden. `state`: none,
    waiting for its owner to confirm it, or confirmed. `expired`: the confirm email's link no longer works."""

    ready: bool
    state: Literal["none", "waiting", "confirmed"]
    to: str
    expired: bool


class ReplyToIn(Schema):
    address: str = Field(max_length=400)


class EmailIn(Schema):
    on: StrictBool


class TestedOut(Schema):
    sent: bool


class OwnOut(Schema):
    """The host's own household: its name, and how many people it is, when the host has set that."""

    household: str
    headcount: int | None
    # A warning, in words for the host, when a reply with this household's name may count it twice.
    twice: str | None


class OwnIn(Schema):
    # How many people the host's own household is. Null takes the number away.
    headcount: StrictInt | None


class ZoneOut(Schema):
    # The zone's own name ("America/Chicago"), and what a person calls it ("Central").
    name: str
    says: str


class EventRecordOut(Schema):
    """The event as the Event panel's form holds it. The day and the time are the event's own, in its zone."""

    name: str
    day: str
    time: str
    time_zone: str
    # The zones a host picks from.
    zones: list[ZoneOut]
    place_line: str
    # The town the opening flight lands on, by its census number (`towns.py`); and by its name.
    town: str
    town_says: str
    # Whether guests' flight has the saved town's pictures: "ready", or "missing" until they are fetched.
    map: Literal["ready", "missing"]
    host_name: str
    host_household: str
    reply_by: str
    last_day: str
    # The day and the time as a guest reads them.
    when_line: str
    # The mark of the host's own picture behind the card; empty while the event shows the built-in one.
    picture: str
    # How that picture is framed on a phone and on a computer; the middle for the built-in one.
    framing: FramingOut
    # The invitation's look (`theme_list.THEMES`).
    theme: str
    # The food (`Event.MEALS`).
    meal: Literal["dinner", "lunch", "brunch", "snacks", "none"]
    # Whom the event is for (`Event.GATHERINGS`).
    gathering: Literal["families", "friends", "one"]


class EventIn(Schema):
    """A change in the Event panel: the fields of its form that the host changed. A field that is left out stays
    as it is. A day is "2031-10-03" and a time is "18:00"; the rules are in `record`."""

    name: str | None = None
    day: str | None = None
    time: str | None = None
    time_zone: str | None = None
    place_line: str | None = None
    # A town's census number, from `/host/towns`.
    town: str | None = None
    host_name: str | None = None
    host_household: str | None = None
    reply_by: str | None = None
    last_day: str | None = None
    theme: str | None = None
    meal: str | None = None
    gathering: str | None = None


class EventTryIn(Schema):
    """A change in the Event panel during a trial: the changes tried before it, and the new one. Nothing is saved."""

    tried: EventIn = EventIn()
    change: EventIn


class EventTriedOut(Schema):
    """The event as it would be with the tried changes: as the Event panel's form holds it, and as a card says it; and
    the form, its mark, and the table as they would be (the food changes them), for the host's card and a practice run."""

    record: EventRecordOut
    event: EventOut
    asked: list[QuestionOut]
    stamp: str
    table: list[SeatOut]


class EventSavedOut(Schema):
    """The host's view as it is now, with what the host's own card is made from: the page follows from this one answer."""

    host: HostOut
    event: EventOut
    calendar: CalendarOut


class EventRefusedOut(Schema):
    error: str
    # The part of the form the words are about: the form says them beside it.
    field: str


class FeedbackNoteOut(Schema):
    """One note as Links shows it: when, who, the text, and the quiet context line."""

    when: str
    who: str
    body: str
    version: str
    panel: str
    size: str
    browser: str


class FeedbackIn(Schema):
    """What the form sends. Who and version are set on the server from cookies and the build."""

    text: str
    panel: str | None = None
    size: Literal["phone", "computer"]
    browser: str | None = None


class FeedbackOut(Schema):
    note: FeedbackNoteOut


class HostOut(Schema):
    id: int
    # The admin, who has the list of every invitation. False for the host of this invitation alone.
    admin: bool
    # How many invitations the admin's list holds. None for the host of one invitation, whose count is the browser's own.
    invitations: int | None
    event: EventRecordOut
    households: list[HouseholdOut]
    own: OwnOut
    # The admin's alone. None for the host of one invitation.
    email: EmailOut | None
    # The host of one invitation sets it; the admin sees it, and can clear it.
    reply_to: ReplyToOut
    totals: TotalsOut
    standing: StandingOut
    # How many households are on the invited list, and which of them have not replied.
    listed: int
    waiting: list[str]
    open_dishes: list[str]
    counts: list[CountOut]
    # Every question, for the Questions panel; and the questions a guest is asked, with their mark, for the form
    # when the host replies for a family.
    questions: list[HostQuestionOut]
    asked: list[QuestionOut]
    stamp: str
    links: LinksOut
    message: MessageOut
    # Which site this is: "prod", "dev", or "local" on a developer's machine.
    site: str
    version: str
    # Notes left for the maker, newest first (capped). Also readable from the Feedback table.
    feedback: list[FeedbackNoteOut]
    table: list[SeatOut]
    # Every dish, for the Menu panel; and the dishes a guest may pick, for the form when the host replies for a family.
    menu: list[MenuDishOut]
    dishes: list[DishOut]
    # The pictures a dish can have, by their names.
    drawings: list[str]


class HostSavedOut(Schema):
    reply: ReplyOut
    # The saved reply's key in the host's list: the page finds it by this, never by the name it shows.
    key: str
    host: HostOut
    event: EventOut
    calendar: CalendarOut


class DeleteIn(Schema):
    key: str


class DeletedOut(Schema):
    deleted: bool
    host: HostOut


class InvitedIn(Schema):
    """One change to the invited list: names to add, or a household to remove, or a household to move one place."""

    add: str | None = None
    remove: str | None = None
    move: str | None = None
    by: Literal[-1, 1] | None = None


class ListedOut(Schema):
    host: HostOut


class MenuChangedOut(ListedOut):
    # A change that was taken, and what the host must still be told about it. Hiding a group can leave dishes on the menu.
    note: str | None


class MenuIn(Schema):
    """One change to the menu. `add` and `rename` take `label`; `share`, `host`, `on_menu`, and `group_on` take `on`;
    `move` and `move_group` take `by`; `picture` takes `drawing` (a picture's name, or an empty text for "follow the
    dish's name"); `group`, `group_on`, and `move_group` take `group`. `add` may also take `group`."""

    change: Literal["add", "rename", "share", "host", "move", "picture", "on_menu", "group", "group_on", "move_group"]
    key: str | None = None
    label: str | None = None
    on: StrictBool | None = None
    by: Literal[-1, 1] | None = None
    drawing: str | None = None
    group: Literal["thanksgiving", "christmas", "any"] | None = None


# What each change to the menu must name, and what it may name besides. A change that leaves one out, or names
# another, is not understood: a missing "on" must not read as "off".
MENU_CHANGE_NEEDS = {
    "add": {"label"},
    "rename": {"key", "label"},
    "share": {"key", "on"},
    "host": {"key", "on"},
    "move": {"key", "by"},
    "picture": {"key", "drawing"},
    "on_menu": {"key", "on"},
    "group": {"key", "group"},
    "group_on": {"group", "on"},
    "move_group": {"group", "by"},
}
MENU_CHANGE_MAY_NAME = {"add": {"group"}}


class QuestionsIn(Schema):
    """One change to the questions. `add` takes `words`, `kind`, and `choices`; `words` takes `words`; `need` takes
    `need`; `ask` and `require` take `on`; `kind` takes `kind` and `choices`; `move` takes `by`; `remove` takes
    `on` (true: with its answers)."""

    change: Literal["add", "words", "need", "ask", "require", "kind", "move", "remove"]
    key: str | None = None
    words: str | None = None
    on: StrictBool | None = None
    need: Literal["required", "optional", "not asked"] | None = None
    kind: Literal["yes_no", "text", "choice"] | None = None
    choices: list[str] | None = None
    by: Literal[-1, 1] | None = None


# What each change to the questions must name, as for the menu.
QUESTIONS_CHANGE_NEEDS = {
    "add": {"words", "kind", "choices"},
    "words": {"key", "words"},
    "need": {"key", "need"},
    "ask": {"key", "on"},
    "require": {"key", "on"},
    "kind": {"key", "kind", "choices"},
    "move": {"key", "by"},
    "remove": {"key", "on"},
}


class LeftOut(Schema):
    left: bool


def hosts_view(request, event) -> dict:
    """Everything the host's panels show, read as one moment: no reply and no change to the menu or the list
    can land between two parts of it, because each of those takes the event's lock."""
    with transaction.atomic():
        # The event as it is now, not as the request first read it: another of the host's tabs may have changed
        # it (the number of the host's own household) between that read and this lock.
        return _hosts_view(request, Event.objects.select_for_update().get(pk=event.pk))


def _other_site() -> dict | None:
    """The other site's links and its name: prod's host is shown dev's, and any other site's host prod's."""
    return settings.OTHER_LINKS and {"site": "prod" if settings.SITE else "dev", **settings.OTHER_LINKS}


def _hosts_view(request, event) -> dict:
    hold = invites.share_hold(event)
    admin = isinstance(invitation.host_of(request), invitation.Admin)
    view = hosting.view(event)
    return {
        "id": event.pk,
        "admin": admin,
        "invitations": Event.objects.shown().count() if admin else None,
        **view,
        # The email goes to the site's own address, the admin's inbox: the host of one invitation has no switch.
        "email": view["email"] if admin else None,
        "event": record.for_host(event),
        "standing": standing.of(event, invitation.now()),
        "links": {
            **access.links(request, None if hold else event.guest_code, event.host_code),
            "admin": access.admin_link(request) if admin else None,
            "numbers": settings.NUMBERS if admin else None,
            "other": _other_site() if admin else None,
            "share_hold": hold,
            "dates_set": event.dates_set,
            "reminder_hold": reminder.refusal(event, invitation.now()),
        },
        "message": invites.message(event),
        "site": settings.SITE or "prod",
        "version": version.line(),
        "feedback": feedback.listed(event),
        "table": table.of(event, host=True),
        "menu": menu.for_host(event),
        "dishes": menu.for_guests(event),
        "drawings": list(drawings.NAMES),
    }


@api.post(
    "/feedback",
    auth=a_note,
    response={200: FeedbackOut, 400: ErrorOut, 403: ErrorOut, 409: RefusedOut},
    operation_id="feedback",
    summary="Leave a short note for the host / developer",
)
def leave_feedback(request, sent: FeedbackIn):
    """Save a note from a guest or the host. Mail is attempted after the save; the person sees success either way.

    A note is kept with one invitation. On the list there is none yet.
    """
    if request.auth is _LIST_ONLY:
        raise feedback.Refused("Choose an invitation first. A note is kept with that invitation.")
    return {"note": feedback.take(request, request.auth, sent.dict())}


@api.get("/host", auth=the_host, response={200: HostOut, 403: ErrorOut, 409: ErrorOut}, operation_id="host", summary="Everything the host's panels show")
def host(request):
    return hosts_view(request, request.auth)


@api.post("/host/reply", auth=the_host_who_changes, response={200: HostSavedOut, 400: RefusedOut, 403: ErrorOut, 409: RefusedOut}, operation_id="host_reply", summary="Reply for a household, as the host")
def host_reply(request, sent: HostReplyIn):
    a_reply(request)
    event = request.auth
    # The host may replace a reply, and the host's browser is not tied to it.
    saved = replies.save(event, sent, None, as_host=True, key=sent.key)
    return {"reply": replies.for_guest(saved), "key": saved.household_key, "host": hosts_view(request, event), "event": _card(event), "calendar": _calendar(event)}


class PracticeIn(ReplyIn):
    # The food of the host's draft, when it differs from the event's (`Event.MEALS`): the run is the form of the draft.
    meal: Literal["dinner", "lunch", "brunch", "snacks", "none"] | None = None
    # Whom the host's draft is for, when it differs from the event's (`Event.GATHERINGS`).
    gathering: Literal["families", "friends", "one"] | None = None


@api.post("/host/practice", auth=the_host_who_changes, response={200: SavedOut, 400: RefusedOut, 403: ErrorOut, 409: RefusedOut}, operation_id="host_practice", summary="A practice run: check a reply as a real one, and save nothing")
def host_practice(request, sent: PracticeIn):
    """What a guest would get for this reply, with the table as it would be. The reply goes through the
    one way a reply is saved, so each refusal is the real one; then everything it wrote is taken back."""
    a_reply(request)
    event = request.auth
    with transaction.atomic():
        # The draft's food and gathering, taken back with the rest.
        if sent.meal:
            Event.objects.filter(pk=event.pk).update(meal=sent.meal)
            event.meal = sent.meal
        if sent.gathering:
            Event.objects.filter(pk=event.pk).update(gathering=sent.gathering)
            event.gathering = sent.gathering
        saved = replies.save(event, sent, None, as_host=True)
        shown = _saved(event, saved)
        transaction.set_rollback(True)
    # No email: a practice run says that nothing happens. "Send a test email" shows the host an email.
    return shown


@api.get("/host/reminder.gif", auth=the_host, response={403: ErrorOut, 409: ErrorOut}, operation_id="host_reminder", summary="The reminder picture the host sends: for every guest, or for one household that said Yes")
def host_reminder(request, key: str | None = None):
    """Made on each request, and kept by no one: a phone saves the picture the host shares, and no other. The log line
    names the invitation alone: never the household or its dishes."""
    event = request.auth
    started = time.process_time()
    try:
        if why := reminder.refusal(event, invitation.now()):
            raise reminder.Refused(why)
        strip = reminder.strip_of(event, reminder.coming(event, key) if key is not None else None)
    except reminder.Refused as refused:
        sys.stderr.write(f"reminder: refused for invitation {event.pk}: {refused}\n")
        return 409, {"error": str(refused)}
    response = HttpResponse(reminder.picture(event.theme, strip), content_type="image/gif")
    response["Cache-Control"] = "private, no-store"
    kind = "one household" if key is not None else "every guest"
    sys.stderr.write(f"reminder: picture for {kind} of invitation {event.pk}, {(time.process_time() - started) * 1000:.0f} ms of CPU\n")
    return response


@api.post("/host/delete", auth=the_host_who_changes, response={200: DeletedOut, 403: ErrorOut, 409: ErrorOut}, operation_id="host_delete", summary="Remove a household's reply")
def host_delete(request, sent: DeleteIn):
    event = request.auth
    deleted = replies.delete(event, sent.key)
    return {"deleted": deleted, "host": hosts_view(request, event)}


@api.post("/host/invited", auth=the_host_who_changes, response={200: ListedOut, 400: RefusedOut, 403: ErrorOut, 409: ErrorOut}, operation_id="host_invited", summary="Change the invited list")
def host_invited(request, sent: InvitedIn):
    event = request.auth
    try:
        if sent.remove:
            invited.remove(event, sent.remove)
        elif sent.move and sent.by:
            invited.move(event, sent.move, sent.by)
        else:
            invited.add(event, sent.add or "")
    except invited.Refused as refused_change:
        raise replies.Refused(str(refused_change)) from refused_change
    return {"host": hosts_view(request, event)}


@api.post("/host/email", auth=the_admin_with_an_invitation_who_changes, response={200: ListedOut, 400: RefusedOut, 403: ErrorOut, 409: ErrorOut}, operation_id="host_email", summary="Switch the email about a reply on or off")
def host_email(request, sent: EmailIn):
    event = request.auth
    try:
        hosting.set_email(event, sent.on, site_address(request))
    except hosting.Refused as refused_change:
        raise replies.Refused(str(refused_change)) from refused_change
    return {"host": hosts_view(request, event)}


@api.post("/host/email/test", auth=the_admin_with_an_invitation_who_changes, response={200: TestedOut, 400: RefusedOut, 403: ErrorOut, 409: ErrorOut}, operation_id="host_email_test", summary="Send the admin one test email")
def host_email_test(request):
    try:
        hosting.send_test(request.auth, site_address(request))
    except hosting.Refused as refused_change:
        raise replies.Refused(str(refused_change)) from refused_change
    return {"sent": True}


@api.post("/host/reply-to", auth=the_host_of_one_who_changes, response={200: ListedOut, 400: RefusedOut, 403: ErrorOut, 409: ErrorOut}, operation_id="host_reply_to", summary="Save the host's own address for the email about a reply, and send it the confirm email")
def host_reply_to(request, sent: ReplyToIn):
    event = request.auth
    try:
        ask_for_address(event, sent.address, site_address(request))
    except hosting.Refused as refused_change:
        raise replies.Refused(str(refused_change)) from refused_change
    return {"host": hosts_view(request, event)}


@api.post("/host/reply-to/clear", auth=the_host_who_changes, response={200: ListedOut, 403: ErrorOut, 409: ErrorOut}, operation_id="host_reply_to_clear", summary="Take away the host's own address for the email about a reply")
def host_reply_to_clear(request):
    event = request.auth
    clear_address(event)
    return {"host": hosts_view(request, event)}


@api.post("/host/own", auth=the_host_who_changes, response={200: ListedOut, 400: RefusedOut, 403: ErrorOut, 409: ErrorOut}, operation_id="host_own", summary="Set how many people the host's own household is")
def host_own(request, sent: OwnIn):
    event = request.auth
    try:
        hosting.set_own(event, sent.headcount)
    except hosting.Refused as refused_change:
        raise replies.Refused(str(refused_change)) from refused_change
    return {"host": hosts_view(request, event)}


@api.post("/host/menu", auth=the_host_who_changes, response={200: MenuChangedOut, 400: RefusedOut, 403: ErrorOut, 409: ErrorOut}, operation_id="host_menu", summary="Change the menu")
def host_menu(request, sent: MenuIn):
    event = request.auth
    named = {name for name in ("key", "label", "on", "by", "drawing", "group") if getattr(sent, name) is not None}
    needs = MENU_CHANGE_NEEDS[sent.change]
    if not needs <= named <= needs | MENU_CHANGE_MAY_NAME.get(sent.change, set()):
        raise replies.Refused(menu.NOT_UNDERSTOOD)
    try:
        note = menu.change(event, sent.change, key=sent.key or "", label=sent.label or "", on=bool(sent.on), by=sent.by or 0, drawing=sent.drawing or "", group=sent.group or "")
    except menu.Refused as refused_change:
        raise replies.Refused(str(refused_change)) from refused_change
    return {"host": hosts_view(request, event), "note": note}


@api.post("/host/questions", auth=the_host_who_changes, response={200: ListedOut, 400: RefusedOut, 403: ErrorOut, 409: ErrorOut}, operation_id="host_questions", summary="Change the questions")
def host_questions(request, sent: QuestionsIn):
    event = request.auth
    named = {name for name in ("key", "words", "on", "need", "kind", "choices", "by") if getattr(sent, name) is not None}
    if named != QUESTIONS_CHANGE_NEEDS[sent.change]:
        raise replies.Refused("The change was not understood. Please reload the page, then try again.")
    try:
        questions.change(event, sent.change, key=sent.key or "", words=sent.words or "", on=bool(sent.on), need=sent.need or "", kind=sent.kind or "", choices=sent.choices or [], by=sent.by or 0)
    except questions.Refused as refused_change:
        raise replies.Refused(str(refused_change)) from refused_change
    return {"host": hosts_view(request, event)}


@api.post("/host/event", auth=the_host_who_changes, response={200: EventSavedOut, 400: EventRefusedOut, 403: ErrorOut, 409: ErrorOut}, operation_id="host_event", summary="Change the event's words and dates")
def host_event(request, sent: EventIn):
    event = request.auth
    try:
        record.change(event, sent.dict())
    except record.Refused as fault:
        return 400, {"error": fault.words, "field": fault.field}
    return {"host": hosts_view(request, event), "event": _card(event), "calendar": _calendar(event)}


@api.post("/host/event/try", auth=the_host_who_changes, response={200: EventTriedOut, 400: EventRefusedOut, 403: ErrorOut, 409: ErrorOut}, operation_id="host_event_try", summary="Try a change to the event's words and dates, and save nothing")
def host_event_try(request, sent: EventTryIn):
    """What the event would be with the host's tried changes, checked as a saved change is. "Use these changes"
    sends them all to `/host/event`, which checks them again against the event as it is then."""
    try:
        would_be = record.tried(request.auth, sent.tried.dict(), sent.change.dict())
    except record.Refused as fault:
        return 400, {"error": fault.words, "field": fault.field}
    return {
        "record": record.for_host(would_be),
        "event": _card(would_be),
        "asked": questions.for_guests(would_be),
        "stamp": questions.stamp(would_be),
        "table": table.of(would_be, host=True),
    }


@api.post("/host/dates", auth=the_host_who_changes, response={200: ListedOut, 400: EventRefusedOut, 403: ErrorOut, 409: ErrorOut}, operation_id="host_dates", summary="Keep the dates a new invitation started with")
def host_dates(request):
    event = request.auth
    try:
        record.keep_dates(event)
    except record.Refused as fault:
        sys.stderr.write(f"event: keeping the dates refused: {fault.field}\n")
        return 400, {"error": fault.words, "field": fault.field}
    return {"host": hosts_view(request, event)}


class FrameIn(Schema):
    """How a chosen picture is framed on one screen. Any such framing fills the screen (`picture.SCREENS`)."""

    model_config = ConfigDict(strict=True, extra="forbid")
    x: float = Field(ge=0, le=1)
    y: float = Field(ge=0, le=1)
    zoom: float = Field(ge=1, le=picture.MOST_ZOOM)


class FramingIn(Schema):
    model_config = ConfigDict(strict=True, extra="forbid")
    phone: FrameIn
    computer: FrameIn


# What "Save changes" sends: the draft's changes, as the JSON of an `EventIn`; its picture, if any, and the JSON of
# that picture's `FramingIn`; or that the built-in picture is back. A picture with no framing is in the middle. A
# framing with no picture frames the picture in use anew, and its file stays as it is.
TRIED_CHANGES = Form(..., alias="changes")
A_TRIED_PICTURE = File(None, alias="picture")
A_TRIED_FRAMING = Form(None, alias="framing")
THE_BUILT_IN_PICTURE = Form(False, alias="built_in")


def _framing_refused():
    sys.stderr.write("event: picture refused: framing\n")
    return 400, {"error": NOT_UNDERSTOOD, "field": "picture"}


def _framing(sent: str) -> dict | None:
    """A framing as the page sends it, or None for one that is not a framing."""
    try:
        return FramingIn.model_validate_json(sent).dict()
    except PydanticError:
        return None


@api.post("/host/event/use", auth=the_host_who_changes, response={200: EventSavedOut, 400: EventRefusedOut, 403: ErrorOut, 409: ErrorOut}, operation_id="host_event_use", summary="Save the draft's changes and its picture, all of them or none")
def host_event_use(request, changes: str = TRIED_CHANGES, sent: UploadedFile | None = A_TRIED_PICTURE, framed: str | None = A_TRIED_FRAMING, built_in: bool = THE_BUILT_IN_PICTURE):
    event = request.auth
    # A form's changes are a JSON object: a schema of this API reads any other value as a form with nothing in it.
    try:
        read = json.loads(changes)
        tried = EventIn.model_validate(read).dict() if isinstance(read, dict) else None
    except (ValueError, PydanticError):
        tried = None
    # One picture: the host's own, or the built-in one. A framing goes with the host's own, and fills the screen.
    framing = None if framed is None else _framing(framed)
    if tried is None or (built_in and sent is not None):
        return 400, {"error": NOT_UNDERSTOOD, "field": ""}
    # With no picture sent, a framing is for the picture in use: never for the built-in one.
    if framed is not None and (built_in or framing is None):
        return _framing_refused()
    try:
        record.use(event, tried, None if sent is None else sent.read(picture.MOST_SENT + 1), built_in, framing)
    except picture.NothingToFrame:
        return _framing_refused()
    except record.Refused as fault:
        return 400, {"error": fault.words, "field": fault.field}
    except picture.Refused as fault:
        return 400, {"error": fault.words, "field": "picture"}
    return {"host": hosts_view(request, event), "event": _card(event), "calendar": _calendar(event)}


class TownSearchIn(Schema):
    typed: str


class TownFoundOut(Schema):
    town: str
    says: str


# What the host typed goes in the request's body, not in its address: an address can be kept in a log.
@api.post("/host/towns", auth=the_host_who_changes, response={200: list[TownFoundOut], 403: ErrorOut, 409: ErrorOut}, operation_id="host_towns", summary="The US towns whose name starts with what the host typed")
def host_towns(request, sent: TownSearchIn):
    """Up to 8 towns, for the Event panel's "Town or city" box; none for fewer than 3 letters."""
    return [{"town": town.town, "says": town.says} for town in towns.search(sent.typed[:100])]


class MapOut(Schema):
    host: HostOut


@api.post("/host/map", auth=the_host_who_changes, response={200: MapOut, 403: ErrorOut, 409: ErrorOut, 502: ErrorOut}, operation_id="host_map", summary="Fetch the flight's pictures of the saved town, once for each town")
def host_map(request):
    """After "Save changes" with a new town: the pictures come from NASA and the USGS, and are kept. A town that
    has them is not fetched again. A fetch that fails keeps nothing; guests' flight goes on without them."""
    event = request.auth
    try:
        townmap.make(event.town, event.town_lat, event.town_lon)
    except townmap.Failed:
        return 502, {"error": townmap.FAILED}
    return {"host": hosts_view(request, event)}


# The one file of the form that the page sends, by its name there.
A_PICTURE = File(..., alias="picture")


@api.post("/host/picture", auth=the_host_who_changes, response={200: EventSavedOut, 400: ErrorOut, 403: ErrorOut, 409: ErrorOut}, operation_id="host_picture", summary="Keep the host's own picture behind the card")
def host_picture(request, sent: UploadedFile = A_PICTURE):
    """The picture as the host's browser made it. What is kept is made anew from it (`picture.keep`)."""
    event = request.auth
    try:
        # No more is read than may be sent: a file that is larger is refused by its first bytes over the limit.
        picture.keep(event, sent.read(picture.MOST_SENT + 1))
    except picture.Refused as fault:
        return 400, {"error": fault.words}
    return {"host": hosts_view(request, event), "event": _card(event), "calendar": _calendar(event)}


@api.post("/host/picture/remove", auth=the_host_who_changes, response={200: EventSavedOut, 403: ErrorOut, 409: ErrorOut}, operation_id="host_picture_remove", summary="Go back to the built-in picture")
def host_picture_remove(request):
    event = request.auth
    picture.remove(event)
    return {"host": hosts_view(request, event), "event": _card(event), "calendar": _calendar(event)}


@api.post("/host/leave", auth=the_host_session_who_changes, response={200: LeftOut, 403: ErrorOut}, operation_id="host_leave", summary="Leave host mode in this browser")
def host_leave(request, response: HttpResponse):
    """Leave host mode, by "See it as a guest". The host of one invitation also loses its entry on Your invitations:
    its host link brings host mode back."""
    access.forget_host(response)
    host = invitation.host_of(request)
    if isinstance(host, invitation.HostOfOne):
        access.keep_opened(response, [entry for entry in access.opened(request) if not (isinstance(entry, access.HostProof) and entry.pk == host.event.pk)])
    return {"left": True}


class ShareOut(Schema):
    """What a host sends from a row of the list: that invitation's guest link, and its words."""

    link: str
    message: MessageOut


class InvitationRowOut(Schema):
    """One row of Your invitations: the name, the day, the look, whether its last day is still to come, and whether its
    guest link can be shared yet."""

    id: int
    name: str
    day: str
    theme: str
    open: bool
    ready: bool
    # Null unless a guest could use the link today: named, with its dates set, and still open.
    share: ShareOut | None
    # The replies so far, as the host's totals count them: the households that replied, the people at the table (the
    # households coming and the host's own), the households that can't come, the households coming that gave no number
    # of people, and the invited households still to reply.
    replied: int
    people: int
    not_coming: int
    no_number: int
    still_to_reply: int
    # Whom it is for: the tile says "family" or "guest" as the Replies panel does.
    gathering: Literal["families", "friends", "one"]


class SuggestionOut(Schema):
    """A dish that a theme's menu suggests. The host keeps it or leaves it out."""

    key: str
    label: str
    shared: bool
    host: bool


class ThemeStartOut(Schema):
    # The group of dishes (`Dish.GROUPS`) that `CreateIn.group` names, and what the host reads.
    group: str
    label: str
    # The look the new invitation wears, and so the picture of this start.
    theme: str
    dishes: list[SuggestionOut]


class HiddenRowOut(Schema):
    """One hidden invitation, under Hidden on the admin's list: what a delete would take, and whether it may go."""

    id: int
    name: str
    day: str
    theme: str
    # The day the admin hid it, in the site's zone.
    hidden_on: datetime.date
    # The households that replied, and the feedback notes.
    replied: int
    feedback: int
    # It has the host's own picture.
    picture: bool
    # A delete first emails the admin a copy: a reply, a feedback note, or the host's own picture exists.
    has_copy: bool
    # The site keeps it (`CLEANUP_KEEP`): it cannot be deleted.
    kept: bool


class InvitationsOut(Schema):
    invitations: list[InvitationRowOut]
    hidden: list[HiddenRowOut]
    suggestions: list[ThemeStartOut]


class SelectIn(Schema):
    id: int


class CreateIn(Schema):
    """A new invitation: a copy of one row, or a theme's menu with the dishes the host kept (`keys`; it may be empty)."""

    model_config = ConfigDict(from_attributes=True, populate_by_name=True)
    source: Literal["copy", "theme", "no food"] = Field(alias="from")
    id: int | None = None
    group: str | None = None
    keys: list[str] | None = None


class CreatedOut(Schema):
    host: HostOut
    invitations: list[InvitationRowOut]


def _not_started(action: str, kind: str, words: str) -> tuple[int, dict]:
    """A refused choice on the list: one line that says what was asked and why, with no name and nothing typed."""
    sys.stderr.write(f"invitations: {action} refused: {kind}\n")
    return 400, {"error": words}


NOT_IN_THE_LIST = "That invitation is not in the list."


@api.get("/host/invitations", auth=the_admin, response={200: InvitationsOut, 403: ErrorOut}, operation_id="host_invitations", summary="The host's invitations")
def host_invitations(request):
    return invites.listing(request, invitation.now())


@api.post("/host/select", auth=the_admin_who_changes, response={200: HostOut, 400: ErrorOut, 403: ErrorOut}, operation_id="host_select", summary="Open one invitation in host mode")
def host_select(request, response: HttpResponse, sent: SelectIn):
    event = Event.objects.filter(pk=sent.id).first()
    if event is None:
        return _not_started("select", "not in the list", NOT_IN_THE_LIST)
    if event.is_hidden:
        return _not_started("select", "hidden", invites.HIDDEN_TO_HOST)
    access.remember_event(response, event.pk)
    return hosts_view(request, event)


@api.post("/host/deselect", auth=the_admin_who_changes, response={200: InvitationsOut, 403: ErrorOut}, operation_id="host_deselect", summary="Back to the list, still in host mode")
def host_deselect(request, response: HttpResponse):
    access.forget_event(response)
    return invites.listing(request, invitation.now())


@api.post("/host/invitations", auth=the_admin_who_changes, response={200: CreatedOut, 400: ErrorOut, 403: ErrorOut}, operation_id="host_invitation_create", summary="Start a new invitation")
def host_invitation_create(request, response: HttpResponse, sent: CreateIn):
    if sent.source == "copy":
        if sent.id is None:
            return _not_started("create", "copy of nothing", NOT_UNDERSTOOD)
        source = Event.objects.filter(pk=sent.id).first()
        if source is None:
            return _not_started("create", "copy not in the list", NOT_IN_THE_LIST)
        if source.is_hidden:
            return _not_started("create", "copy of a hidden one", invites.HIDDEN_TO_HOST)
        event = invites.copy_from(source, now=invitation.now())
    elif sent.source == "no food":
        event = invites.start_without_food(now=invitation.now())
    else:
        if sent.keys is None or sent.group is None or not invites.offers(sent.group):
            return _not_started("create", "theme not offered", NOT_UNDERSTOOD)
        try:
            event = invites.start_from_theme(sent.group, sent.keys, now=invitation.now())
        except menu.Refused as refused_change:
            return _not_started("create", "dish not on the menu", str(refused_change))
    access.remember_event(response, event.pk)
    return {"host": hosts_view(request, event), "invitations": invites.rows(request, invitation.now())}


class HideIn(Schema):
    id: int


class DeleteForGoodIn(Schema):
    id: int
    # What the admin typed to confirm: the invitation's name (`hidden.confirms`).
    name: str = Field(max_length=500)


@api.post("/host/invitations/hide", auth=the_admin_who_changes, response={200: InvitationsOut, 400: ErrorOut, 403: ErrorOut}, operation_id="host_invitation_hide", summary="Hide one invitation: only the admin sees it, until it comes back")
def host_invitation_hide(request, response: HttpResponse, sent: HideIn):
    if not hidden.hide(sent.id):
        return _not_started("hide", "not in the list", NOT_IN_THE_LIST)
    if access.selected_event_pk(request) == sent.id:
        access.forget_event(response)
    sys.stderr.write(f"invitations: hidden {sent.id}\n")
    return invites.listing(request, invitation.now())


@api.post("/host/invitations/show", auth=the_admin_who_changes, response={200: InvitationsOut, 400: ErrorOut, 403: ErrorOut}, operation_id="host_invitation_show", summary="Bring one hidden invitation back")
def host_invitation_show(request, sent: HideIn):
    if not hidden.show(sent.id):
        return _not_started("show", "not in the list", NOT_IN_THE_LIST)
    sys.stderr.write(f"invitations: shown {sent.id}\n")
    return invites.listing(request, invitation.now())


@api.post("/host/invitations/delete", auth=the_admin_who_changes, response={200: InvitationsOut, 400: ErrorOut, 403: ErrorOut}, operation_id="host_invitation_delete", summary="Delete one hidden invitation for good, after its copy goes to the admin's email")
def host_invitation_delete(request, sent: DeleteForGoodIn):
    done = hidden.delete(sent.id, sent.name)
    if isinstance(done, hidden.Refusal):
        return _not_started("delete", done.kind, done.words)
    sys.stderr.write(f"invitations: deleted {sent.id}; copy: {'sent' if done.copy else 'none'}\n")
    return invites.listing(request, invitation.now())


class HostLinkIn(Schema):
    id: int


class HostLinkOut(Schema):
    """One invitation's own host link. It opens host mode of that invitation alone."""

    link: str


def _host_link(request, pk: int, *, new: bool):
    event = Event.objects.filter(pk=pk).first()
    if event is None:
        return _not_started("new host link" if new else "host link", "not in the list", NOT_IN_THE_LIST)
    code = invites.give_host_code(event, new=new)
    if new:
        # No code: the line says only that a link was closed, and which invitation's.
        sys.stderr.write(f"host link: a new one for invitation {event.pk}; the old one is closed\n")
    return {"link": access.links(request, None, code)["host"]}


@api.post("/host/host-link", auth=the_admin_who_changes, response={200: HostLinkOut, 400: ErrorOut, 403: ErrorOut}, operation_id="host_link", summary="One invitation's own host link, made at its first share")
def host_link(request, sent: HostLinkIn):
    return _host_link(request, sent.id, new=False)


@api.post("/host/host-link/new", auth=the_admin_who_changes, response={200: HostLinkOut, 400: ErrorOut, 403: ErrorOut}, operation_id="host_link_new", summary="A new host link for one invitation: the old one stops at once")
def host_link_new(request, sent: HostLinkIn):
    return _host_link(request, sent.id, new=True)


class AwakeOut(Schema):
    ok: bool


@api.get("/keepalive", auth=None, response={200: AwakeOut, 403: ErrorOut}, operation_id="keepalive", summary="The daily call that keeps the database awake")
def keepalive(request):
    """The site's host calls this once a day with the site's secret. It needs no link: the secret is its key.
    One small read is activity enough for a free database, which is paused after about a week with none. Then the
    day's cleanup runs (`cleanup.py`)."""
    secret = settings.DAILY_CALL_SECRET
    sent = request.headers.get("Authorization", "")
    # Compared in constant time, as bytes: a header may hold what is not ASCII.
    if not secret or not secrets.compare_digest(sent.encode(), f"Bearer {secret}".encode()):
        raise Locked
    Event.objects.exists()
    try:
        cleanup.run()
    except Exception as err:  # noqa: BLE001 (the database must stay awake: the call says ok whatever the cleanup did)
        sys.stderr.write(f"cleanup: failed: {type(err).__name__}\n")
    return {"ok": True}


# ---- This browser's own Your invitations: what it opened by the links, a guest's and a host's, and nothing else ----


class RepliedOut(Schema):
    """This browser's own reply to one invitation: coming or not, and how many people. Not its name or its words."""

    coming: bool
    headcount: int


class OpenedRowOut(Schema):
    """One tile of this browser's Your invitations: the name, the day, the look, whether it is over, whether this browser
    hosts it, and this browser's reply. A host's browser is tied to no reply."""

    id: int
    name: str
    day: str
    theme: str
    over: bool
    hosted: bool
    reply: RepliedOut | None


class OpenedOut(Schema):
    invitations: list[OpenedRowOut]


class OpenedIn(Schema):
    id: StrictInt


class ChosenOut(Schema):
    opened: int
    # The tile was a hosted one: the bare address now opens host mode of it.
    hosting: bool


NOT_ON_YOUR_LIST = "That invitation is not on your list. Open the link you were sent for it."


def _opened_rows(request, rows: list[invitation.Listed]) -> dict:
    now = invitation.now()
    shown = []
    for row in rows:
        event = row.event
        mine = None if row.hosted else replies.own(event, access.household(request, event.pk))
        shown.append(
            {
                "id": event.pk,
                "name": event.name,
                "day": words.when_line(event.starts_at, event.time_zone),
                "theme": event.theme,
                "over": not event.still_on(now),
                "hosted": row.hosted,
                "reply": None if mine is None else {"coming": mine.coming, "headcount": mine.headcount},
            }
        )
    return {"invitations": shown}


def _on_the_list(request, pk: int, action: str) -> invitation.Listed | None:
    found = next((row for row in request.auth if row.event.pk == pk), None)
    if found is None:
        # No name and no code: the id can name any invitation.
        sys.stderr.write(f"your invitations: {action} refused: not on the list\n")
    return found


@api.get("/invitations", auth=a_browser_with_invitations, response={200: OpenedOut, 403: ErrorOut}, operation_id="invitations", summary="This browser's own invitations: those it opened by their links")
def your_invitations(request):
    return _opened_rows(request, request.auth)


@api.post("/invitations/open", auth=a_browser_with_invitations_who_changes, response={200: ChosenOut, 400: ErrorOut, 403: ErrorOut}, operation_id="invitation_open", summary="Make one of this browser's own invitations the open one")
def your_invitation_open(request, response: HttpResponse, sent: OpenedIn):
    """The server decides what the tile opens: host mode of it, while its host entry fits the row's host code now, or
    its guest page. Host mode of another invitation is put away: it stays on the list."""
    row = _on_the_list(request, sent.id, "open")
    if row is None:
        return 400, {"error": NOT_ON_YOUR_LIST}
    event = row.event
    host = invitation.host_of(request)
    entries = access.opened(request)
    kept = invitation.put_away(host, entries)
    if kept != entries:
        access.keep_opened(response, kept)
    if row.hosted:
        access.remember_host_of_one(response, event.pk, event.host_code)
    else:
        if isinstance(host, invitation.HostOfOne):
            access.forget_host_of_one(response)
        access.remember_guest(response, event.pk, event.guest_code)
    return {"opened": event.pk, "hosting": row.hosted}


@api.post("/invitations/remove", auth=a_browser_with_invitations_who_changes, response={200: OpenedOut, 403: ErrorOut}, operation_id="invitation_remove", summary="Take one invitation off this browser's own list, in this browser alone")
def your_invitation_remove(request, response: HttpResponse, sent: OpenedIn):
    """Only this browser forgets it, both its entries: the reply stays, and so does the browser's tie to the reply. When
    it is the one open, as a guest or in host mode, this browser no longer opens it either."""
    kept = [row for row in request.auth if row.event.pk != sent.id]
    access.keep_opened(response, [entry for entry in access.opened(request) if entry.pk in {row.event.pk for row in kept}])
    held = access.host_proof(request)
    if held is not None and held.pk == sent.id:
        access.forget_host_of_one(response)
    shown = invitation.guest_row(request)
    if shown is not None and shown.pk == sent.id:
        access.forget_guest(response)
    return _opened_rows(request, kept)
