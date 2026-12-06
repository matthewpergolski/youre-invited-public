"""Give one invitation a new guest code, to close a link that went where it should not.

    uv run python manage.py new_guest_code                the site's one event
    uv run python manage.py new_guest_code --event 4      this event, when the site has more than one

It names the database (host and schema) first, so a wrong DATABASE_URL is plain before anything changes.
The old link opens nothing after this, and every browser that came in by it is a stranger again: a guest cookie
holds the mark of the code it was made with (`access`), and the site's guest setting from before no longer
names a row. The host keeps every reply.
A reply sent in this app stays its sender's: the browser keeps it by the invitation's id, not its code. The
invitation that the site's guest setting names is different. A browser that replied in the app before this one, and has not
opened that invitation here since, owns its reply only while the invitation keeps that code. After a new code it
can no longer see or change that reply, and the opening it saw in that app no longer counts as seen. On that
invitation the command says so and changes nothing without --yes.
The command never prints a code: the host copies the new link from the Links panel.
"""

from django.core.management.base import BaseCommand, CommandError
from django.db import IntegrityError, connection, transaction

from events import invitation, invites
from events.models import Event

SITE_SETTINGS_INVITATION = (
    "This is the invitation that the site's guest setting names. A browser that replied in the app before this one, "
    "and has not opened the invitation here since, owns its reply only while the invitation keeps its code. "
    "After a new code it can no longer see or change that reply, and the opening it saw in that app no longer counts as seen. "
    "The host still sees every reply."
)


def _called(event: Event) -> str:
    return event.name.strip() or "no name yet"


def _database() -> str:
    """The server and schema the command acts on. Never the address: it holds the password."""
    with connection.cursor() as cursor:
        cursor.execute("select current_schema()")
        (schema,) = cursor.fetchone()
    return f"Database: host {connection.connection.info.host}, schema {schema or 'none'}."


def _which(pk: int | None) -> Event:
    if pk is not None:
        event = Event.objects.filter(pk=pk).first()
        if event is None:
            raise CommandError(f"No event has the id {pk}.")
        return event
    every = list(Event.objects.order_by("starts_at", "id"))
    if len(every) == 1:
        return every[0]
    if not every:
        raise CommandError("This site has no event, so there is nothing to change.")
    listed = ", ".join(f"{event.pk} ({_called(event)})" for event in every)
    raise CommandError(f"This site has {len(every)} events, so no code was changed. Name one with --event <id>. The ids: {listed}.")


def _give_new_code(event: Event) -> None:
    """As `invites._new_event`: a code another event holds is made again. The database's own error is dropped,
    because its detail quotes the row's values, the code among them."""
    for _ in range(8):
        event.guest_code = invites.mint_guest_code()
        try:
            with transaction.atomic():
                event.save(update_fields=["guest_code"])
            return
        except IntegrityError:
            if not Event.objects.filter(guest_code=event.guest_code).exists():
                raise CommandError("The database refused the new guest code. Nothing was changed.") from None
    raise CommandError("Every new guest code was one another event holds. Nothing was changed.")


class Command(BaseCommand):
    help = "Give one invitation a new guest code. The old guest link, and every browser it let in, stop."

    def add_arguments(self, parser):
        parser.add_argument("--event", type=int, help="the event's id, when the site has more than one")
        parser.add_argument("--yes", action="store_true", help="go on with the invitation that the site's guest setting names, after its warning")

    def handle(self, *args, event=None, yes=False, **options):
        self.stdout.write(_database())
        chosen = _which(event)
        self.stdout.write(f"Event {chosen.pk}: {_called(chosen)}.")
        if invitation.holds_the_site_code(chosen):
            self.stdout.write(SITE_SETTINGS_INVITATION)
            if not yes:
                raise CommandError("Nothing was changed. To go on, run the command again with --yes.")
        _give_new_code(chosen)
        self.stdout.write(f"Made a new guest code for {_called(chosen)}. The old link no longer opens it. Copy the new link from the Links panel in host mode.")
