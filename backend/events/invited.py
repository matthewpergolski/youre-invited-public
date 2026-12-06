"""An event's invited list: the households the host means to invite, in the host's order. It gates nothing."""

from django.db import transaction

from . import names
from .models import Event, InvitedHousehold
from .typed import text

MAX_HOUSEHOLD = 60
MAX_LISTED = 100


class Refused(Exception):
    """A change to the list is not taken. The words say why, for the host."""


def of(event: Event) -> list[InvitedHousehold]:
    return list(event.invited.all())


def _names(typed: str) -> list[str]:
    """The names in what the host typed: one to a line, or with commas between them."""
    found = [" ".join(text(name).split()) for name in typed.replace("\n", ",").split(",")]
    return [name for name in found if name]


def add(event: Event, typed: str) -> None:
    """Add one or more households by their last names, at the end. A household that is on the list is not added twice."""
    wanted = _names(typed)
    if not wanted:
        raise Refused("Type one or more last names.")
    for name in wanted:
        if not names.key(name):
            raise Refused(f'"{name}" is not a name.')
        if len(name) > MAX_HOUSEHOLD or len(names.key(name)) > MAX_HOUSEHOLD:
            raise Refused(f"A last name can have at most {MAX_HOUSEHOLD} characters.")
    with transaction.atomic():
        Event.objects.select_for_update().get(pk=event.pk)
        listed = of(event)
        seen = {row.household_key for row in listed}
        place = max((row.place for row in listed), default=-1)
        new = []
        for name in wanted:
            key = names.key(name)
            if key not in seen:
                seen.add(key)
                place += 1
                new.append(InvitedHousehold(event=event, household=name, household_key=key, place=place))
        if len(seen) > MAX_LISTED:
            raise Refused(f"The list can hold at most {MAX_LISTED} families.")
        InvitedHousehold.objects.bulk_create(new)


def remove(event: Event, household_key: str) -> None:
    """Take a household off the list. Its reply, if it sent one, stays."""
    with transaction.atomic():
        Event.objects.select_for_update().get(pk=event.pk)
        event.invited.filter(household_key=household_key).delete()


def move(event: Event, household_key: str, by: int) -> None:
    """Move a household one place up (-1) or down (1). A move off either end, or of a household that is gone, does nothing."""
    with transaction.atomic():
        Event.objects.select_for_update().get(pk=event.pk)
        listed = of(event)
        at = next((index for index, row in enumerate(listed) if row.household_key == household_key), None)
        if at is None or not 0 <= at + by < len(listed):
            return
        listed[at], listed[at + by] = listed[at + by], listed[at]
        for place, row in enumerate(listed):
            if row.place != place:
                row.place = place
                row.save(update_fields=["place"])
