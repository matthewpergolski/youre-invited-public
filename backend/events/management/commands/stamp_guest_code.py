"""Copy the site guest code onto the one event that has none yet.

    uv run python manage.py stamp_guest_code

Run after `loaddata thanksgiving_dinner` (that fixture leaves the code empty). Migration 0012
does the same stamp when the event already exists at migrate time. harvest_supper already
carries its browser-test code, so skip this after that fixture.
"""

import importlib

from django.apps import apps
from django.core.management.base import BaseCommand, CommandError

from events.models import Event

stamp_guest_code = importlib.import_module("events.migrations.0012_the_events_guest_code").stamp_guest_code


class Command(BaseCommand):
    help = "Copy the site guest code onto the one event with none."

    def handle(self, *args, **options):
        before = list(Event.objects.filter(guest_code__isnull=True).values_list("pk", flat=True))
        stamp_guest_code(apps)
        if len(before) != 1:
            raise CommandError(
                "Need exactly one event with no guest code, and a non-empty site guest code that no event already holds."
            )
        event = Event.objects.get(pk=before[0])
        if not event.guest_code:
            raise CommandError(
                "Need exactly one event with no guest code, and a non-empty site guest code that no event already holds."
            )
        self.stdout.write(f"Set guest code on {event.name}.")
