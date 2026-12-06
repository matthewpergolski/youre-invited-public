"""Today's plan of the daily cleanup, or the day's work at once.

    uv run python manage.py cleanup                                  print today's plan, each item with its notice
    uv run python manage.py cleanup --apply --schema invites_dev_2   do the day's work now, as with CLEANUP=on
    ... --apply --schema invites_dev_2 --yes                         the same, with no question (a run with no terminal)

It runs the code of the daily job (`events/cleanup.py`): the same notices, and the same 7 days. A site's login owns
its own schema, but the project's admin login reaches each site's schema, and a wrong DATABASE_URL looks like a right
one (docs/decisions/0008). So `--apply` names the schema, and it refuses any but its own.
It also refuses while the mail stand-in is on, and it prints the database's host and, mostly hidden, the address the
notices go to: a notice that went to the wrong place would still start the 7 days. Then it asks for a typed yes, and
with no terminal to ask at, it refuses unless `--yes` is given.
"""

import sys

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import connection

from events import cleanup, mail


class Command(BaseCommand):
    help = "Print today's plan of the daily cleanup, or do the day's work at once."
    # Tests hand in what a person types; `createsuperuser` does the same.
    stealth_options = ("stdin",)

    def add_arguments(self, parser):
        parser.add_argument("--apply", action="store_true", help="do the day's work now, as with CLEANUP=on")
        parser.add_argument("--schema", help="with --apply: the schema this command is connected to")
        parser.add_argument("--yes", action="store_true", help="with --apply: go on without asking")

    def handle(self, *args, apply=False, schema=None, yes=False, **options):
        if yes and not apply:
            raise CommandError("Nothing was changed. --yes goes only with --apply: it answers the question that --apply asks.")
        measured = cleanup.measure()
        self.stdout.write(f"Schema {measured.name}.")
        if apply and schema != measured.name:
            raise CommandError(f"Nothing was changed. --apply needs --schema {measured.name}, the schema this command is connected to.")
        if not apply:
            for line in cleanup.preview(measured):
                self.stdout.write(line)
            return
        if settings.MAIL_STAND_IN:
            raise CommandError("Nothing was changed. --apply does not run while MAIL_STAND_IN is set: a notice must reach the site's admin, not a folder on this machine.")
        self.stdout.write(f"Database host {connection.settings_dict['HOST'] or 'local socket'}.")
        self.stdout.write(f"Notices go to {mail.hidden_to() or 'nobody: this site has no mail account'}.")
        if not yes:
            stdin = options.get("stdin", sys.stdin)
            if not stdin.isatty():
                raise CommandError("Nothing was changed. --apply asks for a typed yes, and this run has no terminal. Add --yes to go on without asking.")
            self.stdout.write("Type yes to go on: ", ending="")
            self.stdout.flush()
            if stdin.readline().strip().lower() != "yes":
                raise CommandError("Nothing was changed.")
        outcome = cleanup.run(act=True, measured=measured)
        self.stdout.write(f"Noticed {len(outcome.noticed)}, removed {len(outcome.removed)}. {outcome.summary}")
