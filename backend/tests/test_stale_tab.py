"""One browser holds one selected invitation, however many tabs it has open. A tab that shows another one writes nothing."""

import contextlib
import datetime
import io
import json

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import Client, override_settings

from events import api as routes
from events.models import (
    Answer,
    Dish,
    Event,
    EventPicture,
    Feedback,
    InvitedHousehold,
    Question,
    Reply,
)

from .test_access import CODE, AtAKnownTime, a_supper
from .test_host import HOST, choose
from .test_invites import entered
from .test_replies import YES, a_guest, send

HEADER = "X-Hosting-Event"
NOTE = {"text": "A note", "size": "phone"}
STAMP = {"stamp": "no matter"}
# Each route of the check, with a body it would take. A new route without a row here fails the test below.
GUARDED = {
    "/host/reply": {**YES, **STAMP, "household": "Spruce"},
    "/host/practice": {**YES, **STAMP, "household": "Spruce"},
    "/host/delete": {"key": "birch"},
    "/host/invited": {"add": "Spruce"},
    "/host/email": {"on": False},
    "/host/email/test": {},
    "/host/own": {"headcount": 7},
    "/host/reply-to/clear": {},
    "/host/dates": {},
    "/host/menu": {"change": "rename", "key": "salad", "label": "Greens"},
    "/host/questions": {"change": "words", "key": "food_note", "words": "Tell us."},
    "/host/event": {"name": "Wrong Name"},
    "/host/event/try": {"tried": {}, "change": {"name": "Wrong Name"}},
    "/host/event/use": None,
    "/host/towns": {"typed": "Green"},
    "/host/map": {},
    "/host/picture": None,
    "/host/picture/remove": {},
}


def everything() -> dict:
    """Every row a host's change could touch."""
    return {
        model.__name__: sorted(map(repr, model.objects.values()))
        for model in (Event, Reply, Answer, Dish, Question, InvitedHousehold, Feedback)
    } | {"pictures": sorted(EventPicture.objects.values_list("event_id", "mark"))}


def guarded_paths() -> list[str]:
    """The routes that name `the_host_who_changes`, or the admin's rule that runs it, as the API itself lists them."""
    return [
        path
        for path, view in routes.api.default_router.path_operations.items()
        for operation in view.operations
        if {routes.the_host_who_changes, routes.the_admin_with_an_invitation_who_changes} & set(operation.auth_callbacks or ())
    ]


@override_settings(INVITE_CODE=CODE, HOST_CODE=HOST)
class StaleTabTest(AtAKnownTime):
    def setUp(self):
        super().setUp()
        self.thanksgiving = a_supper(name="Thanksgiving")
        self.christmas = a_supper(
            name="Christmas",
            starts_at=datetime.datetime(2031, 12, 24, 23, 0, tzinfo=datetime.UTC),
            reply_by=datetime.date(2031, 12, 1),
            last_day=datetime.date(2031, 12, 26),
            guest_code="christmas-code",
        )
        for event in (self.thanksgiving, self.christmas):
            Reply.objects.create(event=event, household="Birch", household_key="birch", coming=True, headcount=2, names="Karl")
            EventPicture.objects.create(event=event, picture=b"own", mark="mark", width=2, height=1)
        self.errors = io.StringIO()
        redirected = contextlib.redirect_stderr(self.errors)
        redirected.__enter__()
        self.addCleanup(redirected.__exit__, None, None, None)

    def post(self, browser: Client, path: str, tab: int | None):
        browser.defaults.pop("HTTP_X_HOSTING_EVENT", None)
        headers = {} if tab is None else {HEADER: str(tab)}
        if path == "/host/event/use":
            return browser.post(f"/api{path}", data={"changes": json.dumps({"name": "Wrong Name"})}, headers=headers)
        if path == "/host/picture":
            return browser.post(f"/api{path}", data={"picture": SimpleUploadedFile("a.jpg", b"not a picture")}, headers=headers)
        return browser.post(f"/api{path}", data=json.dumps(GUARDED[path]), content_type="application/json", headers=headers)

    def test_the_list_of_routes_here_is_every_route_of_the_check(self):
        self.assertCountEqual(guarded_paths(), GUARDED)

    def test_each_route_refuses_a_tab_that_shows_what_another_browser_cookie_does_not_select(self):
        """Two browsers, so two cookie jars. The cookie of the first says Thanksgiving, and the id is the second's."""
        on_thanksgiving = entered()
        on_christmas = entered()
        self.assertEqual(choose(on_thanksgiving, self.thanksgiving.pk).json()["event"]["name"], "Thanksgiving")
        self.assertEqual(choose(on_christmas, self.christmas.pk).json()["event"]["name"], "Christmas")
        before = everything()
        for path in guarded_paths():
            with self.subTest(path):
                answer = self.post(on_thanksgiving, path, self.christmas.pk)
                self.assertEqual(answer.status_code, 409, answer.content)
                self.assertIn("This tab was showing Christmas", answer.json()["error"])
                self.assertIn("Nothing was saved", answer.json()["error"])
                self.assertEqual(everything(), before)

    def test_each_route_refuses_a_page_that_names_no_tab(self):
        browser = entered()
        choose(browser, self.christmas.pk)
        before = everything()
        for path in guarded_paths():
            with self.subTest(path):
                answer = self.post(browser, path, None)
                self.assertEqual((answer.status_code, answer.json()["error"]), (409, "This page is out of date. Nothing was saved. Please reload."))
                self.assertEqual(everything(), before)

    def test_each_route_refuses_a_tab_when_no_invitation_is_selected(self):
        browser = entered()
        before = everything()
        for path in guarded_paths():
            with self.subTest(path):
                self.assertEqual(self.post(browser, path, self.christmas.pk).status_code, 409)
                self.assertEqual(everything(), before)

    def test_an_id_that_cannot_be_one_is_no_id(self):
        browser = entered()
        choose(browser, self.christmas.pk)
        for wrong in ("abc", "²", "-1", "0", "9" * 30, str(self.christmas.pk + 1000)):
            with self.subTest(wrong):
                answer = browser.post("/api/host/delete", data=json.dumps({"key": "birch"}), content_type="application/json", headers={HEADER: wrong})
                self.assertEqual((answer.status_code, answer.json()["error"]), (409, "This page is out of date. Nothing was saved. Please reload."))
        self.assertEqual(self.christmas.replies.count(), 1)

    def test_a_tab_that_fits_writes_to_its_own_invitation_while_another_browser_holds_the_other(self):
        on_thanksgiving = entered()
        on_christmas = entered()
        choose(on_thanksgiving, self.thanksgiving.pk)
        choose(on_christmas, self.christmas.pk)
        self.assertEqual(send(on_christmas, {"key": "birch"}, "/api/host/delete").status_code, 200)
        self.assertEqual((self.christmas.replies.count(), self.thanksgiving.replies.count()), (0, 1))
        self.assertEqual(send(on_thanksgiving, {"headcount": 3}, "/api/host/own").status_code, 200)
        self.assertEqual(Event.objects.get(pk=self.thanksgiving.pk).host_headcount, 3)
        self.assertIsNone(Event.objects.get(pk=self.christmas.pk).host_headcount)

    def test_the_tab_of_a_second_selection_in_one_browser_is_refused_when_the_first_tab_writes(self):
        browser = entered()
        choose(browser, self.christmas.pk)
        send(browser, {"id": self.thanksgiving.pk}, "/api/host/select")
        answer = send(browser, {"key": "birch"}, "/api/host/delete")
        self.assertEqual(answer.status_code, 409)
        self.assertEqual((self.christmas.replies.count(), self.thanksgiving.replies.count()), (1, 1))

    def test_a_nameless_invitation_is_called_new_in_the_words(self):
        browser = entered()
        draft = a_supper(name="", guest_code="draft-code")
        choose(browser, self.christmas.pk)
        said = self.post(browser, "/host/delete", draft.pk).json()["error"]
        self.assertEqual(said, "This tab was showing a new invitation, but another tab opened a different invitation. Nothing was saved. Tap Your invitations and choose it again.")

    def test_the_panels_do_not_swap_when_they_ask_again(self):
        browser = entered()
        choose(browser, self.christmas.pk)
        self.assertEqual(browser.get("/api/host").json()["id"], self.christmas.pk)
        send(browser, {"id": self.thanksgiving.pk}, "/api/host/select")
        moved = browser.get("/api/host")
        self.assertEqual(moved.status_code, 409)
        self.assertIn("This tab was showing Christmas", moved.json()["error"])
        del browser.defaults["HTTP_X_HOSTING_EVENT"]
        self.assertEqual(browser.get("/api/host").json()["id"], self.thanksgiving.pk, "a page's first load names no tab")

    def test_a_guest_route_in_the_hosts_browser_needs_the_tab_too(self):
        guest = a_guest()
        guest.cookies["hosting"] = entered().cookies["hosting"]
        send(guest, {"id": self.christmas.pk}, "/api/host/select")
        before = everything()
        replied = send(guest, {**YES, "household": "Spruce"})
        answered = send(guest, {"answers": {}, "stamp": "no matter"}, "/api/answers")
        noted = send(guest, NOTE, "/api/feedback")
        self.assertEqual((replied.status_code, answered.status_code, noted.status_code), (409, 409, 409))
        self.assertEqual(everything(), before)

    def test_a_note_from_the_list_still_says_to_choose_and_a_stale_tab_is_refused(self):
        browser = entered()
        self.assertEqual(send(browser, NOTE, "/api/feedback").status_code, 400)
        answer = browser.post("/api/feedback", data=json.dumps(NOTE), content_type="application/json", headers={HEADER: str(self.christmas.pk)})
        self.assertEqual(answer.status_code, 409)
        self.assertEqual(Feedback.objects.count(), 0)

    def test_a_guest_gets_no_door_from_a_tab(self):
        guest = a_guest()
        self.assertEqual(send(guest, {**YES, "household": "Spruce"}).status_code, 200)
        answer = guest.post("/api/host/own", data=json.dumps({"headcount": 3}), content_type="application/json", headers={HEADER: str(self.thanksgiving.pk)})
        self.assertEqual(answer.status_code, 403)
        self.assertEqual(guest.get("/api/host", headers={HEADER: str(self.thanksgiving.pk)}).status_code, 403)

    def test_another_sites_page_is_refused_before_the_tab_is_read(self):
        browser = entered()
        choose(browser, self.christmas.pk)
        answer = send(browser, {"key": "birch"}, "/api/host/delete", headers={"Origin": "https://elsewhere.example"})
        self.assertEqual(answer.status_code, 403)

    def test_a_refusal_leaves_one_line_with_no_names(self):
        browser = entered()
        choose(browser, self.christmas.pk)
        send(browser, {"id": self.thanksgiving.pk}, "/api/host/select")
        send(browser, {"key": "birch"}, "/api/host/delete")
        said = [line for line in self.errors.getvalue().splitlines() if "stale tab" in line]
        self.assertEqual(said, ["host: stale tab refused: another id: POST /api/host/delete"])
        for private in ("Christmas", "Thanksgiving", "birch", "Birch"):
            self.assertNotIn(private, said[0])


GUEST_ROUTES = {
    "/reply": {"coming": False, "household": "Birch"},
    "/answers": {"answers": {}},
    "/feedback": NOTE,
}
GUEST_STALE = {
    "error": "This page is out of date. Nothing was changed. Open the link you were sent, then try again.",
    "stale": True,
}


def guest_writes() -> list[str]:
    """The routes a guest's page writes through, as the API itself lists them. Not those of Your invitations: that list
    is the browser's, and no tab's (`test_your_invitations.py`)."""
    return [
        path
        for path, view in routes.api.default_router.path_operations.items()
        for operation in view.operations
        if "POST" in operation.methods and not path.startswith(("/host", "/invitations")) and path != "/keepalive"
    ]


@override_settings(INVITE_CODE=CODE, HOST_CODE=HOST)
class GuestTabTest(AtAKnownTime):
    """A family holds two links in one browser. The guest cookie names the last one opened, whatever an older tab shows."""

    def setUp(self):
        super().setUp()
        self.harvest = a_supper(name="Harvest Supper")
        self.winter = a_supper(
            name="Winter Tea",
            starts_at=datetime.datetime(2031, 12, 24, 23, 0, tzinfo=datetime.UTC),
            reply_by=datetime.date(2031, 12, 1),
            last_day=datetime.date(2031, 12, 26),
            guest_code="winter-code",
        )
        self.errors = io.StringIO()
        redirected = contextlib.redirect_stderr(self.errors)
        redirected.__enter__()
        self.addCleanup(redirected.__exit__, None, None, None)
        # Replies to both from one browser, as the page sends them; the tab for Harvest Supper is then the old one.
        self.family = a_guest()
        self.assertEqual(send(self.family, {**YES, "household": "Birch", "headcount": 2}).status_code, 200)
        self.family.get("/", {"k": "winter-code"})
        self.assertEqual(send(self.family, {**YES, "household": "Birch", "headcount": 5}).status_code, 200)
        self.stamp = self.family.get("/api/invite").json()["stamp"]

    def post(self, browser: Client, path: str, tab: object = None, **headers):
        if tab is not None:
            headers[HEADER] = str(tab)
        sent = {**GUEST_ROUTES[path], "stamp": self.stamp} if path != "/feedback" else GUEST_ROUTES[path]
        return browser.post(f"/api{path}", data=json.dumps(sent), content_type="application/json", headers=headers)

    def test_the_list_of_guest_writes_here_is_every_one(self):
        self.assertCountEqual(guest_writes(), GUEST_ROUTES)

    def test_a_tab_that_shows_the_older_invitation_changes_nothing_on_each_route(self):
        before = everything()
        for path in GUEST_ROUTES:
            answer = self.post(self.family, path, self.harvest.pk)
            self.assertEqual((answer.status_code, answer.json()), (409, GUEST_STALE), path)
        self.assertEqual(everything(), before)

    def test_a_tab_that_shows_the_invitation_the_cookie_names_is_taken_on_each_route(self):
        # A reply of "not coming" last: such a reply takes no answers.
        for path in ("/answers", "/feedback", "/reply"):
            self.assertEqual(self.post(self.family, path, self.winter.pk).status_code, 200, path)
        winter = Reply.objects.get(event=self.winter)
        harvest = Reply.objects.get(event=self.harvest)
        self.assertEqual((winter.coming, harvest.coming, harvest.headcount), (False, True, 2))
        self.assertEqual(Feedback.objects.get().event, self.winter)

    def test_a_new_family_name_from_the_older_tab_makes_no_reply_and_moves_no_cookie(self):
        held = self.family.cookies[f"household-{self.winter.pk}"].value
        sent = {**YES, "household": "Spruce", "stamp": self.stamp}
        answer = self.family.post("/api/reply", data=json.dumps(sent), content_type="application/json", headers={HEADER: str(self.harvest.pk)})
        self.assertEqual(answer.status_code, 409)
        self.assertFalse(Reply.objects.filter(household="Spruce").exists())
        self.assertEqual(self.family.cookies[f"household-{self.winter.pk}"].value, held)

    def test_opening_the_older_link_again_lets_that_tab_write_to_its_own_reply(self):
        self.family.get("/", {"k": CODE})
        self.assertEqual(self.post(self.family, "/reply", self.harvest.pk).status_code, 200)
        harvest = Reply.objects.get(event=self.harvest)
        winter = Reply.objects.get(event=self.winter)
        self.assertEqual((harvest.coming, winter.coming, winter.headcount), (False, True, 5))
        self.assertEqual(self.post(self.family, "/reply", self.winter.pk).status_code, 409)

    def test_a_write_with_no_id_or_a_bad_one_is_refused_alike_also_on_a_site_with_one_invitation(self):
        for sites in ("two invitations", "one invitation"):
            if sites == "one invitation":
                self.harvest.delete()
                self.family.get("/", {"k": "winter-code"})
            before = everything()
            for tab in (None, "", "garbage", "0", "-1", "1.5", "٣", str(2**63), "999999"):
                for path in GUEST_ROUTES:
                    answer = self.post(self.family, path, tab)
                    self.assertEqual((answer.status_code, answer.json()), (409, GUEST_STALE), (sites, tab, path))
            self.assertEqual(everything(), before)

    def test_an_id_that_names_a_locked_draft_says_nothing_of_it(self):
        draft = a_supper(name="Secret Surprise", guest_code="draft-code", dates_set=False)
        known = self.post(self.family, "/reply", draft.pk)
        unknown = self.post(self.family, "/reply", 999999)
        self.assertEqual(known.status_code, 409)
        self.assertEqual(known.content, unknown.content)
        self.assertNotIn(b"Secret", known.content)
        self.assertNotIn(b"Harvest", self.post(self.family, "/reply", self.harvest.pk).content)

    def test_a_stranger_gets_the_same_403_with_an_id_or_without_one(self):
        tampered = Client()
        tampered.cookies["guest"] = "tampered"
        for browser in (Client(), tampered):
            for path in GUEST_ROUTES:
                for tab in (None, self.harvest.pk, "garbage"):
                    answer = self.post(browser, path, tab)
                    self.assertEqual((answer.status_code, answer.json()), (403, {"error": "This invitation opens from its link."}), (path, tab))

    def test_another_sites_page_is_refused_before_the_tab_is_read(self):
        for path in GUEST_ROUTES:
            answer = self.post(self.family, path, self.winter.pk, Origin="https://elsewhere.example")
            self.assertEqual(answer.status_code, 403, path)

    def test_a_refusal_leaves_one_line_with_no_names(self):
        self.post(self.family, "/reply", self.harvest.pk)
        self.post(self.family, "/feedback")
        said = [line for line in self.errors.getvalue().splitlines() if "stale tab" in line]
        self.assertEqual(said, ["guest: stale tab refused: another id: POST /api/reply", "guest: stale tab refused: no id: POST /api/feedback"])
        for private in ("Harvest", "Winter", "birch", "Birch"):
            self.assertNotIn(private, "".join(said))
