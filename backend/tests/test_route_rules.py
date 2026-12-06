"""Every address of the site says who may call it. A route of the API that says nothing refuses everyone."""

import json
import os
import subprocess
import sys
from pathlib import Path

from django.http import HttpResponse
from django.test import SimpleTestCase
from django.urls import URLPattern, include, path

from config.urls import urlpatterns
from events import invitation
from events.api import (
    a_browser_with_invitations,
    a_browser_with_invitations_who_changes,
    a_guest_who_changes,
    a_note,
    a_reader,
    api,
    the_admin,
    the_admin_who_changes,
    the_admin_with_an_invitation_who_changes,
    the_host,
    the_host_of_one_who_changes,
    the_host_session_who_changes,
    the_host_who_changes,
)

BACKEND = Path(__file__).resolve().parent.parent

# A request that changes something must also come from the site's own page, so a POST takes a rule that checks it.
RULES = {"GET": {a_reader, a_browser_with_invitations, the_host, the_admin}, "POST": {a_guest_who_changes, a_browser_with_invitations_who_changes, a_note, the_host_who_changes, the_host_session_who_changes, the_admin_who_changes, the_admin_with_an_invitation_who_changes, the_host_of_one_who_changes}}
OPEN = {
    ("GET", "/api/keepalive"): "The site's host calls it daily with no link. The route checks the site's secret itself.",
}
# The addresses of `config/urls.py` that are not routes of the API. Each checks in its own view, so its rule is named here.
PAGES = {
    "": "the page decides",
    "invitations": "a browser with invitations",
    "api/calendar/<int:pk>/calendar.ics": "a guest of that invitation",
    "api/photo": "a browser with an invitation open",
    "api/earth.jpg": "a browser with an invitation open",
    "api/map/<str:size>/<int:level>.jpg": "a browser with an invitation open",
    "host/email-setup": "the admin, with an invitation open",
    "practice": "the admin",
    "practice/email": "the admin",
    "email/confirm": "the holder of a confirm code",
    "preview.png": "anyone",
    "preview/<str:key>.png": "anyone",
    "preview/<str:key>.gif": "anyone",
    "robots.txt": "anyone",
}
# The pages that take a POST too: the refusal table tries each with both methods.
PAGE_POSTS = {"email/confirm"}
THE_API = "api/"


def routes():
    """Each route of the API as it runs: its method, its address, and its operation."""
    # The bound routers, and not `openapi.json`: the description leaves out a route with `include_in_schema=False`.
    for router in api._get_bound_routers():
        for address, view in router.path_operations.items():
            for operation in view.operations:
                for method in operation.methods:
                    yield method, f"/api{router.prefix}{address}", operation


def rule_of(operation, method: str, address: str) -> str:
    """The rule a route of the API runs, by name."""
    if (method, address) in OPEN:
        return "the site's secret"
    return " and ".join(rule.__name__ for rule in operation.auth_callbacks) or "none"


def problems(patterns=urlpatterns) -> list[str]:
    found = []
    seen = set()
    for method, address, operation in routes():
        where = (method, address)
        seen.add(where)
        rules = set(operation.auth_callbacks)
        if where in OPEN:
            if rules:
                found.append(f"{method} {address} is on the open list, and has a rule")
        elif not rules:
            found.append(f"{method} {address} is open, and is not on the open list")
        elif not rules <= RULES.get(method, set()):
            found.append(f"{method} {address} names no rule of the kind a {method} takes")
    found += [f"{method} {address} is on the open list, and is no route" for method, address in OPEN.keys() - seen]
    pages = set()
    apis = 0
    for pattern in patterns:
        address = str(pattern.pattern)
        if not isinstance(pattern, URLPattern):
            # Only the API's own mount is read, through `routes()`: any other group of addresses is unread.
            if address == THE_API and getattr(pattern, "namespace", None) == api.urls_namespace:
                apis += 1
            else:
                found.append(f"/{address} holds addresses that this test cannot read")
        elif address in PAGES:
            pages.add(address)
        else:
            found.append(f"/{address} names no rule in PAGES")
    found += [f"/{address} is in PAGES, and is no address" for address in PAGES.keys() - pages]
    if apis != 1:
        found.append(f"the API is mounted {apis} times, and must be once")
    return found


PLANTED = """
import json
import os
os.environ["INVITATIONS_LOCAL"] = "1"
import django
django.setup()
from django.test import Client
from events.api import api

@api.get("/planted")
def planted(request):
    return {"opened": True}

from tests.test_route_rules import problems

answer = Client(headers={"host": "localhost"}).get("/api/planted")
print(json.dumps({"status": answer.status_code, "body": answer.json(), "problems": problems()}))
"""


class RouteRulesTest(SimpleTestCase):
    def test_each_address_has_a_rule_of_its_kind_or_is_on_the_short_open_list(self):
        self.assertEqual(problems(), [])

    def test_a_route_that_names_no_rule_is_refused_and_this_test_names_it(self):
        # Routers take no new route once the addresses are built, so the route is planted in a process of its own.
        done = subprocess.run(
            [sys.executable, "-c", PLANTED],
            cwd=BACKEND,
            capture_output=True,
            text=True,
            env={**os.environ, "INVITATIONS_LOCAL": "1", "DJANGO_SETTINGS_MODULE": "config.settings"},
            check=False,
        )
        self.assertEqual(done.returncode, 0, done.stdout + done.stderr)
        seen = json.loads(done.stdout)
        self.assertEqual((seen["status"], seen["body"]), (403, {"error": invitation.LOCKED}))
        self.assertEqual(seen["problems"], ["GET /api/planted names no rule of the kind a GET takes"])

    def test_a_page_that_names_no_rule_is_named(self):
        # A view of `config/urls.py` runs no rule of the API. It is open unless it checks, so it must be on the list.
        planted = path("planted", lambda request: HttpResponse("opened"))
        self.assertEqual(problems([*urlpatterns, planted]), ["/planted names no rule in PAGES"])

    def test_a_second_group_at_the_apis_address_is_named(self):
        # Another `include()` at "api/" would serve addresses that `routes()` never reads.
        planted = path("api/", include([path("leak", lambda request: HttpResponse("opened"))]))
        self.assertEqual(problems([*urlpatterns, planted]), ["/api/ holds addresses that this test cannot read"])
