"""An event's menu: its dishes, which of them a guest may pick, which the host brings, and how the host changes it.

Each rule of the menu is here, and only here. A change takes the lock a reply is saved under (the event's row),
so a change to the menu and a guest's reply cannot cross.
"""

import json
import unicodedata
from collections.abc import Iterable
from pathlib import Path
from typing import NamedTuple

from django.db import transaction

from . import drawings, typed
from .models import Dish, Event

MAX_DISHES = 20
MAX_LABEL = 40
MAX_KEY = 50  # the column holds 60: room for " 2", " 3", and so on, behind a key that is taken

# Every menu ends with "Other". It is not a row: a household types what it is, and any number may bring one.
OTHER = "other"
OTHER_LABEL = "Other"


def of(event: Event) -> list[Dish]:
    """Every dish of the event, in the host's order."""
    return list(event.dishes.all())


def offered(dish: Dish) -> bool:
    """May a guest pick it? A dish that only the host brings is not offered."""
    return dish.shared or not dish.host


def on_the_menu(event: Event) -> list[Dish]:
    return [dish for dish in of(event) if dish.on_menu]


def for_guests(event: Event) -> list[dict]:
    """The menu as a guest's form shows it, with "Other" last. A dish that only the host brings is in the list too,
    marked `host`: the form shows it as taken, and a guest cannot pick it (`offered`)."""
    dishes = [{"key": dish.key, "label": dish.label, "shared": dish.shared, "host": not offered(dish)} for dish in on_the_menu(event)]
    return [*dishes, {"key": OTHER, "label": OTHER_LABEL, "shared": True, "host": False}]


class Refused(Exception):
    """A change to the menu is not taken. The words say why, for the host. Nothing was changed."""


def _folded(label: str) -> str:
    """Two names that look the same are the same name, however they are typed."""
    return unicodedata.normalize("NFKC", label).casefold()


def _label(typed_words: str, others: list[Dish]) -> str:
    """A dish's name as it is kept: its spaces tidied, not empty, not too long, not "Other", and not another dish's."""
    label = unicodedata.normalize("NFC", " ".join(typed.text(typed_words).split()))
    if not label:
        raise Refused("Every dish needs a name.")
    if len(label) > MAX_LABEL:
        raise Refused(f"A dish name can have at most {MAX_LABEL} characters.")
    if _folded(label) == _folded(OTHER_LABEL):
        raise Refused(f'"{OTHER_LABEL}" is always on the list.')
    if any(_folded(other.label) == _folded(label) for other in others):
        raise Refused(f'Two dishes are named "{label}".')
    return label


def _new_key(label: str, taken: set[str]) -> str:
    """A key for a new dish, from its first name. A later rename keeps the key, so it keeps every reply."""
    text = unicodedata.normalize("NFKD", label.casefold())
    # Some letters come apart into several here, so a name of 40 can give more. A key needs only to be the dish's own.
    base = " ".join("".join(ch if ch.isalnum() else " " for ch in text).split())[:MAX_KEY].strip() or "dish"
    key, number = base, 2
    while key in taken or key == OTHER:
        key, number = f"{base} {number}", number + 1
    return key


def bringing(dish: Dish) -> list[str]:
    """The households that are coming and bring this dish, in the order they replied."""
    return [reply.household for reply in dish.replies.filter(coming=True)]


def held(dish: Dish) -> str | None:
    """Why this dish cannot leave the menu; None when it can. The Menu panel shows the same words before the host
    tries: the rule is here, and the page has none of its own."""
    holders = bringing(dish)
    return f"The {holders[0]} family is bringing {dish.label}. Change or delete their reply first." if holders else None


def _fits(dish: Dish) -> None:
    """A dish must fit the replies that have it: the host cannot take a dish a household brings, and a dish two
    households bring stays open to several."""
    holders = bringing(dish)
    if not holders or dish.shared:
        return
    if dish.host:
        raise Refused(f"{dish.label} is already taken by the {holders[0]} family.")
    if len(holders) > 1:
        raise Refused(f"More than one family is bringing {dish.label}. Leave it open to several families.")


def _one(event: Event, key: str) -> Dish:
    dish = event.dishes.filter(key=key).first()
    if dish is None:
        raise Refused("That dish is no longer on the list.")
    return dish


def _in_order(dishes: list[Dish]) -> None:
    """Give the dishes the places 0, 1, 2, and so on, in the order of the list. Only a dish whose place changed is saved."""
    for place, dish in enumerate(dishes):
        if dish.place != place:
            dish.place = place
            dish.save(update_fields=["place"])


NOT_UNDERSTOOD = "The change was not understood. Please reload the page, then try again."
NO_DISHES = "That group has no dishes."
OUT_OF_ORDER = "The menu's groups are out of order."
_GROUP_LABELS = dict(Dish.GROUPS)
_DISH_CHANGES = {"rename", "share", "host", "move", "picture", "on_menu", "group"}


def _known_group(group: str) -> str:
    if group not in _GROUP_LABELS:
        raise Refused("That group is not one of the groups.")
    return group


def _blocks(dishes: list[Dish]) -> list[list[Dish]]:
    """Each group's dishes, in list order. Every writer keeps a group in one block, so a group that appears twice is refused."""
    blocks: list[list[Dish]] = []
    seen: set[str] = set()
    for dish in dishes:
        if blocks and blocks[-1][0].group == dish.group:
            blocks[-1].append(dish)
            continue
        if dish.group in seen:
            raise Refused(OUT_OF_ORDER)
        seen.add(dish.group)
        blocks.append([dish])
    return blocks


def _end_of(dishes: list[Dish], group: str) -> int:
    for block in _blocks(dishes):
        if block[0].group == group:
            return dishes.index(block[-1]) + 1
    return len(dishes)


def _block(dishes: list[Dish], group: str) -> list[Dish]:
    for block in _blocks(dishes):
        if block[0].group == group:
            return block
    raise Refused(NO_DISHES)


def _past_the_limit(dishes: list[Dish], joining: int) -> int:
    """A hidden dish takes no place, because no dish can be deleted."""
    return sum(dish.on_menu for dish in dishes) + joining - MAX_DISHES if joining else 0


def _room_for(dishes: list[Dish], joining: int) -> None:
    over = _past_the_limit(dishes, joining)
    if over > 0:
        raise Refused(f'A menu can show at most {MAX_DISHES} dishes besides "{OTHER_LABEL}". Hide {over} {"dish" if over == 1 else "dishes"} first, then try again.')


def _room_for_group(dishes: list[Dish], block: list[Dish]) -> None:
    """The limit when a whole group comes on. Hiding a dish of that group does not help, because it comes on again with
    the rest: only dishes in other groups can make room, and a group over the limit by itself can never all come on."""
    over = _past_the_limit(dishes, sum(not dish.on_menu for dish in block))
    if over <= 0:
        return
    if len(block) > MAX_DISHES:
        raise Refused(f'The {_GROUP_LABELS[block[0].group]} group has {len(block)} dishes, and a menu can show at most {MAX_DISHES} besides "{OTHER_LABEL}". Open each dish you want and turn on "On this menu".')
    where = "1 dish in another group" if over == 1 else f"{over} dishes in other groups"
    raise Refused(f'A menu can show at most {MAX_DISHES} dishes besides "{OTHER_LABEL}". Hide {where} first, then try again.')


def _add(event: Event, dishes: list[Dish], label: str, group: str) -> None:
    _room_for(dishes, 1)
    chosen = _known_group(group or Dish.ANY)
    name = _label(label, dishes)
    _in_order(dishes)
    dish = Dish.objects.create(event=event, key=_new_key(name, {one.key for one in dishes}), label=name, place=len(dishes), on_menu=True, group=chosen)
    dishes.insert(_end_of(dishes, chosen), dish)
    _in_order(dishes)


def _group_on(dishes: list[Dish], group: str, on: bool) -> str | None:
    """Show or hide a group's dishes. A dish a household brings stays on the menu: the answer says which, and why."""
    block = _block(dishes, group)
    if on:
        _room_for_group(dishes, block)
    stayed = [] if on else [dish for dish in block if dish.on_menu and bringing(dish)]
    for dish in block:
        if dish.on_menu != on and dish not in stayed:
            dish.on_menu = on
            dish.save(update_fields=["on_menu"])
    if not stayed:
        return None
    named = ", ".join(f"{dish.label} ({', '.join(bringing(dish))})" for dish in stayed)
    return f"Still on the menu, because a family is bringing it: {named}. To hide a dish, change or delete that family's reply first."


def _move_group(dishes: list[Dish], group: str, by: int) -> None:
    if by not in (-1, 1):
        return
    blocks = _blocks(dishes)
    index = next((at for at, block in enumerate(blocks) if block[0].group == group), None)
    if index is None:
        raise Refused(NO_DISHES)
    neighbor = index + by
    if not 0 <= neighbor < len(blocks):
        return
    blocks[index], blocks[neighbor] = blocks[neighbor], blocks[index]
    _in_order([dish for block in blocks for dish in block])


def _set_group(dishes: list[Dish], dish: Dish, group: str) -> None:
    chosen = _known_group(group)
    if dish.group == chosen:
        return
    rest = [other for other in dishes if other.pk != dish.pk]
    dish.group = chosen
    dish.save(update_fields=["group"])
    rest.insert(_end_of(rest, chosen), dish)
    _in_order(rest)


def _move(dishes: list[Dish], dish: Dish, by: int) -> None:
    at = next(index for index, other in enumerate(dishes) if other.pk == dish.pk)
    neighbor = at + by
    if 0 <= neighbor < len(dishes) and dishes[neighbor].group == dish.group:
        dishes[at], dishes[neighbor] = dishes[neighbor], dishes[at]
        _in_order(dishes)


def change(event: Event, what: str, *, key: str = "", label: str = "", on: bool = False, by: int = 0, drawing: str = "", group: str = "") -> str | None:
    """One change to the menu, as one step. The answer is what the host must still be told, when the change was taken."""
    with transaction.atomic():
        Event.objects.select_for_update().get(pk=event.pk)
        dishes = of(event)
        if what == "add":
            _add(event, dishes, label, group)
            return None
        if what == "group_on":
            return _group_on(dishes, group, on)
        if what == "move_group":
            _move_group(dishes, group, by)
            return None
        if what not in _DISH_CHANGES:
            raise Refused(NOT_UNDERSTOOD)
        dish = _one(event, key)
        if what == "rename":
            dish.label = _label(label, [other for other in dishes if other.pk != dish.pk])
            dish.save(update_fields=["label"])
        elif what == "share":
            dish.shared = on
            _fits(dish)
            dish.save(update_fields=["shared"])
        elif what == "host":
            dish.host = on
            _fits(dish)
            dish.save(update_fields=["host"])
        elif what == "move":
            _move(dishes, dish, by)
        elif what == "picture":
            if drawing and drawing not in drawings.NAMES:
                raise Refused("That picture is not one of the pictures.")
            # A pick stays through a rename. Empty: the picture follows the name again.
            dish.drawing = drawing
            dish.save(update_fields=["drawing"])
        elif what == "on_menu":
            if not on and (why := held(dish)):
                raise Refused(why)
            if dish.on_menu != on:
                _room_for(dishes, int(on))
                dish.on_menu = on
                dish.save(update_fields=["on_menu"])
        elif what == "group":
            _set_group(dishes, dish, group)
    return None


def _host_dish(dish: Dish) -> dict:
    return {
        "key": dish.key,
        "label": dish.label,
        "shared": dish.shared,
        "host": dish.host,
        "on_menu": dish.on_menu,
        "group": dish.group,
        "group_label": _GROUP_LABELS[dish.group],
        "brought_by": bringing(dish),
        "typed": [],
        "held": held(dish),
        "drawing": drawings.of(dish),
        "picked": dish.drawing in drawings.NAMES,
    }


def for_host(event: Event) -> list[dict]:
    """Every dish, hidden ones included, in order, with who brings it; then "Other"."""
    rows = [_host_dish(dish) for dish in of(event)]
    others = list(event.replies.filter(coming=True, other=True))
    other = {
        "key": OTHER,
        "label": OTHER_LABEL,
        "shared": True,
        "host": False,
        "on_menu": True,
        "group": None,
        "group_label": None,
        "brought_by": [reply.household for reply in others],
        "typed": [reply.other_detail for reply in others],
        "held": None,
        "drawing": drawings.COVERED,
        "picked": False,
    }
    return [*rows, other]


class Starter(NamedTuple):
    key: str
    label: str
    shared: bool
    host: bool


_CHRISTMAS = (
    Starter("ham", "Ham", False, True),
    Starter("scalloped potatoes", "Scalloped potatoes", False, False),
    Starter("green beans", "Green beans", False, False),
    Starter("dinner rolls", "Dinner rolls", False, False),
    Starter("cranberry sauce", "Cranberry sauce", False, False),
    Starter("pecan pie", "Pecan pie", False, False),
    Starter("christmas cookies", "Christmas cookies", True, False),
    Starter("eggnog", "Eggnog", True, False),
)


def _thanksgiving() -> tuple[Starter, ...]:
    """The fixture holds these dishes, and is the only list of them."""
    rows = json.loads((Path(__file__).parent / "fixtures" / "thanksgiving_dinner.json").read_text())
    dishes = (row["fields"] for row in rows if row["model"] == "events.dish")
    return tuple(Starter(dish["key"], dish["label"], dish["shared"], dish["host"]) for dish in sorted(dishes, key=lambda dish: dish["place"]))


def starters(group: str) -> tuple[Starter, ...]:
    if group == Dish.THANKSGIVING:
        return _thanksgiving()
    if group == Dish.CHRISTMAS:
        return _CHRISTMAS
    return ()


def plant(event: Event, group: str, keys: Iterable[str]) -> None:
    """Add the group's starters that `keys` names and this event does not have yet, on the menu, in the starters' order.
    A key that is already there is left alone, even hidden or in another group, so a second call adds nothing. A key
    that is not a starter refuses the whole call. Does not read event.theme."""
    with transaction.atomic():
        Event.objects.select_for_update().get(pk=event.pk)
        _known_group(group)
        wanted = set(keys)
        if wanted - {starter.key for starter in starters(group)}:
            raise Refused("That dish is not one of this menu's dishes.")
        rows = [starter for starter in starters(group) if starter.key in wanted]
        if not rows:
            return
        dishes = of(event)
        keys = {dish.key for dish in dishes}
        labels = {_folded(dish.label) for dish in dishes}
        fresh: list[Starter] = []
        for starter in rows:
            if starter.key in keys:
                continue
            if _folded(starter.label) in labels:
                raise Refused(f'Two dishes are named "{starter.label}".')
            fresh.append(starter)
            labels.add(_folded(starter.label))
            keys.add(starter.key)
        _room_for(dishes, len(fresh))
        for starter in fresh:
            dish = Dish.objects.create(
                event=event,
                key=starter.key,
                label=starter.label,
                shared=starter.shared,
                host=starter.host,
                place=len(dishes),
                on_menu=True,
                group=group,
            )
            dishes.insert(_end_of(dishes, group), dish)
        _in_order(dishes)
