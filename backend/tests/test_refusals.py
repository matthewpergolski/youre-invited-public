"""Each rule refuses the callers that may not call its addresses, on every address that names it. The addresses come
from the route table (`test_route_rules.py`), so a new address under a rule is checked here with no new line."""

import contextlib
import datetime
import io
import json

from django.test import Client, override_settings

from access import HOST_OF_ONE_COOKIE

from .test_access import CODE, LOCKED, AtAKnownTime, a_supper
from .test_host import HOST, choose
from .test_route_rules import PAGE_POSTS, PAGES, routes, rule_of
from .test_stale_tab import GUEST_STALE, everything

WINTER = "winter-code"
OLD_HOST = "an-old-host-code"
TAB = "HTTP_X_HOSTING_EVENT"

# Each address of a page, as a browser calls it. `{pk}` is Harvest Supper's.
CALLED_AS = {
    "": "/",
    "invitations": "/invitations",
    "api/calendar/<int:pk>/calendar.ics": "/api/calendar/{pk}/calendar.ics",
    "api/photo": "/api/photo",
    "api/earth.jpg": "/api/earth.jpg",
    "api/map/<str:size>/<int:level>.jpg": "/api/map/s/0.jpg",
    "host/email-setup": "/host/email-setup",
    "practice": "/practice",
    "practice/email": "/practice/email?look=thanksgiving",
    "email/confirm": "/email/confirm",
    "preview.png": "/preview.png",
    "preview/<str:key>.png": "/preview/thanksgiving.png",
    "preview/<str:key>.gif": "/preview/thanksgiving.gif",
    "robots.txt": "/robots.txt",
}

# What a caller gets. Each caller's page shows Harvest Supper.
LOCKED_OUT = "the locked answer"
HOST_TAB_OUT_OF_DATE = "the host's tab is out of date"
GUEST_TAB_OUT_OF_DATE = "the guest's tab is out of date"
OPENED = "opened"
TO_THE_BARE_ADDRESS = "sent to the bare address"

STRANGER = "a stranger"
GUEST = "a guest of Harvest Supper"
OTHER_GUEST = "a guest of Winter Tea only"
OLD_HOST_COOKIE = "a host cookie of an old host code"
OLD_TAB = "the host's old tab, after another tab chose Winter Tea"
ELSEWHERE = "the host, through another site's page"
GUEST_ELSEWHERE = "a guest of Harvest Supper, through another site's page"
OTHER_HOST = "the host of Winter Tea only, by its own host link"
OWN_HOST = "the host of Harvest Supper only, by its own host link"
OWN_HOST_ELSEWHERE = "the host of Harvest Supper only, through another site's page"
OWN_HOST_REPLACED = "the host of Harvest Supper only, by its host link before a new one"
# The host of Harvest Supper alone has these rights; a leaked host link must lose them when it is replaced, and another
# site's page must not use them.
HOST_OF_ONE_OUT = {OWN_HOST_ELSEWHERE: LOCKED_OUT, OWN_HOST_REPLACED: LOCKED_OUT}

WRITER = {
    STRANGER: LOCKED_OUT,
    OTHER_GUEST: GUEST_TAB_OUT_OF_DATE,
    OLD_HOST_COOKIE: LOCKED_OUT,
    OLD_TAB: HOST_TAB_OUT_OF_DATE,
    ELSEWHERE: LOCKED_OUT,
    GUEST_ELSEWHERE: LOCKED_OUT,
    OTHER_HOST: LOCKED_OUT,
}
HOST_ONLY = {STRANGER: LOCKED_OUT, GUEST: LOCKED_OUT, OTHER_GUEST: LOCKED_OUT, OLD_HOST_COOKIE: LOCKED_OUT}
ADMIN_ONLY = {**HOST_ONLY, OTHER_HOST: LOCKED_OUT, OWN_HOST: LOCKED_OUT}
# Only what this browser opened by a guest link or by one invitation's own host link: a stranger's browser holds none,
# a replaced host link fits none, and the admin's browser (an old tab, another site's page) has the admin's list instead.
NO_LIST = {who: LOCKED_OUT for who in (STRANGER, OLD_HOST_COOKIE, OWN_HOST_REPLACED, OLD_TAB, ELSEWHERE)}
# For each rule, the callers it refuses and how. A caller not named has the right, as the GET rules leave out another
# site's page (it cannot read the answer) and the host's list leaves out an old tab (the list is the browser's, not a tab's).
# The host of Winter Tea reads Winter Tea, and leaves host mode: neither names Harvest Supper. The host of Harvest Supper
# has every right on it but the admin's.
REFUSED = {
    "a_reader": {STRANGER: LOCKED_OUT, OLD_HOST_COOKIE: LOCKED_OUT},
    "a_guest_who_changes": WRITER,
    "a_note": WRITER,
    "a_browser_with_invitations": NO_LIST,
    "a_browser_with_invitations_who_changes": {**NO_LIST, GUEST_ELSEWHERE: LOCKED_OUT, OWN_HOST_ELSEWHERE: LOCKED_OUT},
    "the_host": {**HOST_ONLY, OLD_TAB: HOST_TAB_OUT_OF_DATE, OTHER_HOST: LOCKED_OUT},
    "the_host_who_changes": {**HOST_ONLY, OLD_TAB: HOST_TAB_OUT_OF_DATE, ELSEWHERE: LOCKED_OUT, OTHER_HOST: LOCKED_OUT, **HOST_OF_ONE_OUT},
    "the_host_session_who_changes": {**HOST_ONLY, ELSEWHERE: LOCKED_OUT},
    "the_admin": ADMIN_ONLY,
    "the_admin_who_changes": {**ADMIN_ONLY, ELSEWHERE: LOCKED_OUT},
    "the_admin_with_an_invitation_who_changes": {**ADMIN_ONLY, OLD_TAB: HOST_TAB_OUT_OF_DATE, ELSEWHERE: LOCKED_OUT},
    # The host of Harvest Supper alone has the right: the admin's email is the admin's switch.
    "the_host_of_one_who_changes": {**HOST_ONLY, OLD_TAB: LOCKED_OUT, ELSEWHERE: LOCKED_OUT, OTHER_HOST: LOCKED_OUT, **HOST_OF_ONE_OUT},
    "the site's secret": {STRANGER: LOCKED_OUT, GUEST: LOCKED_OUT, OLD_TAB: LOCKED_OUT},
    "the page decides": {STRANGER: LOCKED_OUT, OLD_HOST_COOKIE: LOCKED_OUT},
    "a browser with invitations": {**NO_LIST, OLD_TAB: TO_THE_BARE_ADDRESS, ELSEWHERE: TO_THE_BARE_ADDRESS},
    "a guest of that invitation": {STRANGER: LOCKED_OUT, OTHER_GUEST: GUEST_TAB_OUT_OF_DATE, OLD_HOST_COOKIE: LOCKED_OUT, OLD_TAB: HOST_TAB_OUT_OF_DATE, OTHER_HOST: HOST_TAB_OUT_OF_DATE},
    "a browser with an invitation open": {STRANGER: LOCKED_OUT, OLD_HOST_COOKIE: LOCKED_OUT},
    "the admin, with an invitation open": ADMIN_ONLY,
    "the admin": ADMIN_ONLY,
    # A cookie is no key here: only the code from the confirm email is, and none of these callers sends one.
    "the holder of a confirm code": {who: LOCKED_OUT for who in (STRANGER, GUEST, OTHER_GUEST, OLD_HOST_COOKIE, OLD_TAB, ELSEWHERE, OTHER_HOST, OWN_HOST)},
    "anyone": {STRANGER: OPENED, OLD_HOST_COOKIE: OPENED},
}


def addresses():
    """Each address with its method and its rule, from the route table: the API's routes, then the pages."""
    for method, address, operation in routes():
        yield method, address, rule_of(operation, method, address), True
    for pattern, rule in PAGES.items():
        for method in ("GET", "POST") if pattern in PAGE_POSTS else ("GET",):
            yield method, CALLED_AS[pattern], rule, False


@override_settings(INVITE_CODE=CODE, HOST_CODE=HOST, DAILY_CALL_SECRET="made-up-daily-secret")
class RefusalTest(AtAKnownTime):
    def setUp(self):
        super().setUp()
        self.harvest = a_supper(name="Harvest Supper")
        self.winter = a_supper(
            name="Winter Tea",
            starts_at=datetime.datetime(2031, 12, 24, 23, 0, tzinfo=datetime.UTC),
            reply_by=datetime.date(2031, 12, 1),
            last_day=datetime.date(2031, 12, 26),
            guest_code=WINTER,
        )
        errors = contextlib.redirect_stderr(io.StringIO())
        errors.__enter__()
        self.addCleanup(errors.__exit__, None, None, None)

    def caller(self, who: str) -> Client:
        browser = Client()
        if who in (GUEST, OTHER_GUEST, GUEST_ELSEWHERE):
            browser.get("/", {"k": WINTER if who == OTHER_GUEST else CODE})
        elif who == OLD_HOST_COOKIE:
            with override_settings(HOST_CODE=OLD_HOST):
                browser.get("/", {"host": OLD_HOST})
                choose(browser, self.harvest.pk)
        elif who in (OTHER_HOST, OWN_HOST, OWN_HOST_ELSEWHERE, OWN_HOST_REPLACED):
            admin = Client()
            admin.get("/", {"host": HOST})
            of = self.winter if who == OTHER_HOST else self.harvest
            browser.get(admin.post("/api/host/host-link", data=json.dumps({"id": of.pk}), content_type="application/json").json()["link"])
            if who == OWN_HOST_REPLACED:
                admin.post("/api/host/host-link/new", data=json.dumps({"id": of.pk}), content_type="application/json")
        elif who in (OLD_TAB, ELSEWHERE):
            browser.get("/", {"host": HOST})
            choose(browser, self.winter.pk if who == OLD_TAB else self.harvest.pk)
        if who in (ELSEWHERE, GUEST_ELSEWHERE, OWN_HOST_ELSEWHERE):
            browser.defaults["HTTP_ORIGIN"] = "https://elsewhere.example"
        browser.defaults[TAB] = str(self.harvest.pk)
        return browser

    def check(self, answer, expected: str, api: bool, where: str):
        if expected == OPENED:
            self.assertEqual(answer.status_code, 200, where)
        elif expected == TO_THE_BARE_ADDRESS:
            self.assertEqual((answer.status_code, answer.get("Location")), (302, "/"), where)
        elif expected == LOCKED_OUT:
            self.assertEqual((answer.status_code, answer.json() if api else None), (403, {"error": LOCKED} if api else None), where)
        elif expected == GUEST_TAB_OUT_OF_DATE:
            self.assertEqual((answer.status_code, answer.json() if api else None), (409, GUEST_STALE if api else None), where)
        else:
            self.assertEqual(answer.status_code, 409, where)
            if api:
                self.assertIn("Harvest Supper", answer.json()["error"], where)
                self.assertNotIn("stale", answer.json(), where)

    def test_each_rule_in_use_says_whom_it_refuses(self):
        self.assertEqual({rule for _, _, rule, _ in addresses()}, set(REFUSED))

    def test_each_caller_without_the_right_is_refused_on_each_address_of_the_rule_and_nothing_changes(self):
        # The replaced host link comes first: the new link that replaces it is the one every later host of Harvest Supper gets.
        callers = {who: self.caller(who) for who in (OWN_HOST_REPLACED, STRANGER, GUEST, OTHER_GUEST, OLD_HOST_COOKIE, OLD_TAB, ELSEWHERE, GUEST_ELSEWHERE, OTHER_HOST, OWN_HOST, OWN_HOST_ELSEWHERE)}
        before = everything()
        for method, address, rule, api in addresses():
            for who, expected in REFUSED[rule].items():
                where = f"{rule}: {who}: {method} {address}"
                path = address.format(pk=self.harvest.pk)
                answer = callers[who].get(path) if method == "GET" else callers[who].post(path, data="{}", content_type="application/json")
                self.check(answer, expected, api, where)
        self.assertEqual(everything(), before)

    def test_only_the_host_of_harvest_supper_opens_its_tile_as_hosted(self):
        # A tap on a tile is one route for both kinds: the server decides the kind from the entry that fits now.
        expected = {
            OWN_HOST_REPLACED: 403,
            STRANGER: 403,
            GUEST: 200,
            OTHER_GUEST: 400,
            OLD_HOST_COOKIE: 403,
            OLD_TAB: 403,
            ELSEWHERE: 403,
            GUEST_ELSEWHERE: 403,
            OTHER_HOST: 400,
            OWN_HOST_ELSEWHERE: 403,
            OWN_HOST: 200,
        }
        callers = {who: self.caller(who) for who in expected}
        before = everything()
        for who, status in expected.items():
            answer = callers[who].post("/api/invitations/open", data=json.dumps({"id": self.harvest.pk}), content_type="application/json")
            self.assertEqual(answer.status_code, status, who)
            self.assertEqual(answer.status_code == 200 and answer.json()["hosting"], who == OWN_HOST, who)
            self.assertEqual(HOST_OF_ONE_COOKIE in answer.cookies, who == OWN_HOST, who)
        self.assertEqual(everything(), before)
