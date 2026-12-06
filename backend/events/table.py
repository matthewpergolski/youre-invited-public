"""The table: each household that is coming, and what it brings. Every guest sees it."""

from . import drawings, menu, questions
from .models import Event, Reply


def dishes_of(reply: Reply) -> list[dict]:
    """Each thing a household brings, in the menu's order, with "Other" last under the words the household typed."""
    brought = [{"key": dish.key, "label": dish.label, "drawing": drawings.of(dish)} for dish in reply.dishes.all()]
    if reply.other:
        brought.append({"key": menu.OTHER, "label": reply.other_detail or menu.OTHER_LABEL, "drawing": drawings.COVERED})
    return brought


def of(event: Event, mine: str | None = None, *, host: bool = False) -> list[dict]:
    """The host first, then each household that is coming, in the order they replied.

    A guest sees a household's name, who is coming, and its dishes. Never its note for the cook.
    When the form does not ask what a household brings, the table has the host's dishes only. With no food, it has no dish.
    The host is at every table: with the host's dishes, or, with none, as a seat with no dish and the number 0.
    A household's number is its place among every reply, oldest first, after the host's 0 when the host has one: the
    page draws the mark of that number on a seat with no dish. A reload gives the same marks.
    `mine` is the household the asking browser replied as: its seat is marked as its own.
    `host`: the host is asking, and the host's seat is the one that is its own.
    """
    seats = []
    food = event.meal != Event.NO_FOOD
    hosts = [{"key": dish.key, "label": dish.label, "drawing": drawings.of(dish)} for dish in menu.on_the_menu(event) if dish.host] if food else []
    seats.append({"household": event.host_household, "host": True, "yours": host, "number": None if hosts else 0, "names": None, "dishes": hosts})
    dishes_asked, _required = questions.built_in(event)["dishes"]
    for number, reply in enumerate(event.replies.prefetch_related("dishes"), start=0 if hosts else 1):
        if reply.coming:
            brought = dishes_of(reply) if dishes_asked else []
            seats.append({"household": reply.household, "host": False, "yours": reply.household_key == mine, "number": number, "names": reply.names or None, "dishes": brought})
    return seats
