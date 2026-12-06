"""Write the API's own description to a file, for the frontend's types.

    uv run python manage.py export_api ../frontend/src/api/openapi.json

The frontend's TypeScript types are generated from this file, so a route and the code that calls it cannot
disagree without a check failing.
"""

import json
from pathlib import Path

from django.core.management.base import BaseCommand

from events.api import api


class Command(BaseCommand):
    help = "Write the API's description (OpenAPI) to a file."

    def add_arguments(self, parser):
        parser.add_argument("file")

    def handle(self, *args, file, **options):
        described = json.dumps(api.get_openapi_schema(), indent=2, sort_keys=True) + "\n"
        Path(file).write_text(described, encoding="utf-8")
        self.stdout.write(f"Wrote {file}")
