"""Remove one household's reply from one event, by its name. Its dishes are free again.

    uv run python manage.py remove_reply Zztest               from the site's one event
    uv run python manage.py remove_reply Zztest --event 4     from this event, when the site has more than one

For a reply made to check a site. With more than one event it removes nothing until it is told which: the same
families reply to each, and a closed event's reply is real too. It says which event before it removes anything.
"""

from django.core.management.base import BaseCommand, CommandError

from events import names, replies
from events.models import Event, Reply


def _called(event: Event) -> str:
    return event.name.strip() or "no name yet"


def _which(pk: int | None) -> Event:
    if pk is not None:
        event = Event.objects.filter(pk=pk).first()
        if event is None:
            raise CommandError(f"No event has the id {pk}.")
        return event
    every = list(Event.objects.order_by("starts_at", "id"))
    if len(every) == 1:
        return every[0]
    listed = ", ".join(f"{event.pk} ({_called(event)})" for event in every) or "none"
    raise CommandError(f"This site has {len(every)} events, so nothing was removed. Name one with --event <id>. The ids: {listed}.")


class Command(BaseCommand):
    help = "Remove one household's reply from one event."

    def add_arguments(self, parser):
        parser.add_argument("household")
        parser.add_argument("--event", type=int, help="the event's id, when the site has more than one")

    def handle(self, *args, household, event=None, **options):
        chosen = _which(event)
        self.stdout.write(f"Event {chosen.pk}: {_called(chosen)}.")
        reply = Reply.objects.filter(event=chosen, household_key=names.key(household)).first()
        if reply is None:
            raise CommandError(f"{_called(chosen)} has no reply from a household named {household}.")
        replies.delete(chosen, reply.household_key)
        self.stdout.write(f"Removed the reply of the {reply.household} household from {_called(chosen)}.")
