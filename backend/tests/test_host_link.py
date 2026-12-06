"""A host link for one invitation: the admin makes it, its host sees and changes that invitation alone, and a new
one closes the old one at once. The tests compare a link as a yes or no where they can, so that a failure prints
as little of a code as it can."""

import contextlib
import datetime
import io
import json
import re
from unittest import mock

from django.db import connection
from django.test import Client, override_settings
from django.test.utils import CaptureQueriesContext

from events import invites
from events.models import Event

from .test_access import CODE, LOCKED, OPENS_NOTHING, AtAKnownTime, a_supper
from .test_host import HOST, a_host, choose
from .test_link_card import tag
from .test_mail import ACCOUNT
from .test_replies import send

WINTER = "winter-code"


def post(browser: Client, path: str, body: dict | None = None):
    return browser.post(path, data=json.dumps(body or {}), content_type="application/json")


def code_of(link: str) -> str:
    return link.rpartition("?host=")[2]


def marks(browser: Client, path: str = "/") -> str | None:
    """The names of the opening's marks that the page's head gives, or None when the page opens with no opening."""
    found = re.search(r'<meta name="flight-marks" content="([^"]*)">', browser.get(path).content.decode())
    return found and found.group(1)


def a_host_of(link: str) -> Client:
    """A browser that opened one invitation's host link, as the person it was sent to."""
    browser = Client()
    browser.get(link)
    shown = browser.get("/api/invite").json()
    browser.defaults["HTTP_X_HOSTING_EVENT"] = str(shown["hosting"])
    return browser


@override_settings(INVITE_CODE=CODE, HOST_CODE=HOST)
class HostLinkTest(AtAKnownTime):
    def setUp(self):
        super().setUp()
        self.harvest = a_supper(name="Harvest Supper")
        self.winter = a_supper(
            name="Winter Tea",
            theme="christmas-santa",
            starts_at=datetime.datetime(2031, 12, 24, 23, 0, tzinfo=datetime.UTC),
            reply_by=datetime.date(2031, 12, 1),
            last_day=datetime.date(2031, 12, 26),
            guest_code=WINTER,
        )
        self.admin = a_host()
        choose(self.admin, self.winter.pk)
        errors = contextlib.redirect_stderr(io.StringIO())
        self.log = errors.__enter__()
        self.addCleanup(errors.__exit__, None, None, None)

    def share(self, pk: int | None = None) -> str:
        answer = post(self.admin, "/api/host/host-link", {"id": pk or self.winter.pk})
        self.assertEqual(answer.status_code, 200)
        return answer.json()["link"]

    # --- the admin ---

    def test_an_invitation_has_no_host_link_until_the_admin_shares_it_and_then_it_keeps_the_one_it_has(self):
        self.assertEqual(self.admin.get("/api/host").json()["links"]["host"], "")
        link = self.share()
        self.assertTrue(link.startswith("http://testserver/?host="))
        self.assertEqual(self.share(), link, "a second share makes a new link")
        self.assertEqual(self.admin.get("/api/host").json()["links"]["host"], link)
        self.assertEqual(Event.objects.get(pk=self.harvest.pk).host_code, None)
        self.assertNotEqual(code_of(link), HOST)

    def test_the_admin_sees_its_own_link_apart_from_the_invitations_and_keeps_every_route(self):
        view = self.admin.get("/api/host").json()
        self.assertTrue(view["admin"])
        self.assertEqual(view["links"]["admin"], f"http://testserver/?host={HOST}")
        self.share()
        self.assertEqual(self.admin.get("/api/host/invitations").status_code, 200)
        self.assertEqual(choose(self.admin, self.harvest.pk).status_code, 200)
        self.assertEqual(self.admin.get("/api/host").json()["id"], self.harvest.pk)
        self.assertEqual(self.admin.get("/host/email-setup").status_code, 200)

    def test_a_new_host_link_closes_the_old_one_at_once_and_its_host_is_a_stranger_again(self):
        old = self.share()
        host = a_host_of(old)
        self.assertEqual(host.get("/api/host").status_code, 200)
        answer = post(self.admin, "/api/host/host-link/new", {"id": self.winter.pk})
        self.assertEqual(answer.status_code, 200)
        new = answer.json()["link"]
        self.assertNotEqual(new, old)
        self.assertEqual(self.share(), new)
        self.assertEqual(host.get("/api/host").status_code, 403)
        self.assertFalse(host.get("/api/invite").json().get("host"))
        self.assertContains(Client().get(old), OPENS_NOTHING, status_code=403)
        self.assertEqual(a_host_of(new).get("/api/host").json()["id"], self.winter.pk)
        self.assertIn(f"host link: a new one for invitation {self.winter.pk}", self.log.getvalue())
        self.assertNotIn(code_of(new), self.log.getvalue())

    def test_a_host_link_is_made_again_when_its_new_code_is_one_another_invitation_holds(self):
        taken = code_of(self.share(self.harvest.pk))
        with mock.patch("events.invites.mint_host_code", side_effect=[taken, "a-fresh-made-up-host-code"]):
            self.assertEqual(code_of(self.share()), "a-fresh-made-up-host-code")

    def test_the_admin_counts_the_invitations_on_the_admins_list_and_the_host_of_one_has_no_such_count(self):
        self.assertEqual(self.admin.get("/api/host").json()["invitations"], 2)
        a_supper(name="Spring Picnic", guest_code="spring-code")
        self.assertEqual(self.admin.get("/api/host").json()["invitations"], 3)
        self.assertEqual(send(self.admin, {"from": "theme", "group": "christmas", "keys": []}, "/api/host/invitations").status_code, 200)
        started = Event.objects.latest("pk")
        self.assertFalse(started.dates_set)
        self.admin.defaults["HTTP_X_HOSTING_EVENT"] = str(started.pk)
        self.assertEqual(self.admin.get("/api/host").json()["invitations"], 4)
        self.assertEqual(len(self.admin.get("/api/host/invitations").json()["invitations"]), 4)
        host = a_host_of(self.share())
        host.get("/?k=spring-code")
        host.get(self.share())
        self.assertIsNone(host.get("/api/host").json()["invitations"])

    def test_the_admins_count_takes_as_many_queries_for_four_invitations_as_for_two(self):
        with CaptureQueriesContext(connection) as two:
            self.admin.get("/api/host")
        a_supper(name="Spring Picnic", guest_code="spring-code")
        a_supper(name="Summer Fair", guest_code="summer-code")
        with CaptureQueriesContext(connection) as four:
            self.assertEqual(self.admin.get("/api/host").json()["invitations"], 4)
        self.assertEqual(len(four), len(two))

    def test_the_admin_can_name_no_invitation_that_is_not_in_the_list(self):
        for path in ("/api/host/host-link", "/api/host/host-link/new"):
            answer = post(self.admin, path, {"id": 999999})
            self.assertEqual((answer.status_code, answer.json()), (400, {"error": "That invitation is not in the list."}), path)

    def test_a_copy_of_an_invitation_has_no_host_link_of_its_own_yet(self):
        self.share()
        copy = invites.copy_from(Event.objects.get(pk=self.winter.pk), now=datetime.datetime(2031, 6, 15, tzinfo=datetime.UTC))
        self.assertIsNone(copy.host_code)

    # --- the host of one invitation ---

    def test_the_host_link_opens_that_invitation_in_host_mode_and_leaves_no_code_in_the_address(self):
        link = self.share()
        browser = Client()
        first = browser.get(link)
        self.assertEqual(first.status_code, 200)
        cookie = first.cookies["hosting-one"]
        self.assertTrue(cookie["httponly"])
        self.assertEqual(cookie["samesite"], "Lax")
        self.assertIn('location.replace("/")', first.content.decode())
        shown = browser.get("/api/invite").json()
        self.assertEqual((shown["host"], shown["hosting"], shown["event"]["name"]), (True, self.winter.pk, "Winter Tea"))
        page = browser.get("/")
        self.assertEqual(page.status_code, 200)
        self.assertNotContains(page, code_of(link))

    def test_the_link_preview_of_a_host_link_shows_that_invitation(self):
        answer = Client().get(self.share())
        self.assertEqual(tag(answer, "og:title"), "Winter Tea · Wednesday, December 24")
        self.assertEqual(tag(answer, "og:image"), "http://testserver/preview/christmas-santa.png")

    def test_the_host_of_one_invitation_sees_its_guest_link_and_its_own_host_link_and_no_other(self):
        link = self.share()
        view = a_host_of(link).get("/api/host").json()
        self.assertFalse(view["admin"])
        self.assertEqual((view["id"], view["event"]["name"]), (self.winter.pk, "Winter Tea"))
        self.assertEqual(view["links"]["host"], link)
        self.assertTrue(view["links"]["guest"].endswith(f"?k={WINTER}"))
        self.assertEqual((view["links"]["admin"], view["links"]["other"], view["links"]["numbers"]), (None, None, None))
        self.assertNotIn(HOST, json.dumps(view))

    @override_settings(OTHER_LINKS={"guest": "https://other.example/?k=a", "host": "https://other.example/?host=b"}, NUMBERS="https://counts.example/x")
    def test_the_other_sites_links_and_the_counts_are_the_admins_alone(self):
        self.assertIsNotNone(self.admin.get("/api/host").json()["links"]["other"])
        view = a_host_of(self.share()).get("/api/host").json()
        self.assertEqual((view["links"]["other"], view["links"]["numbers"]), (None, None))

    def test_the_host_of_one_invitation_changes_it(self):
        host = a_host_of(self.share())
        answer = send(host, {"headcount": 3}, "/api/host/own")
        self.assertEqual(answer.status_code, 200)
        self.assertEqual(Event.objects.get(pk=self.winter.pk).host_headcount, 3)

    def test_the_host_of_one_invitation_has_no_list_no_other_invitation_and_no_new_one(self):
        host = a_host_of(self.share())
        before = Event.objects.count()
        self.assertEqual(host.get("/api/host/invitations").status_code, 403)
        for path, body in (
            ("/api/host/select", {"id": self.harvest.pk}),
            ("/api/host/select", {"id": self.winter.pk}),
            ("/api/host/deselect", {}),
            ("/api/host/invitations", {"from": "copy", "id": self.winter.pk}),
            ("/api/host/host-link", {"id": self.winter.pk}),
            ("/api/host/host-link/new", {"id": self.winter.pk}),
        ):
            answer = post(host, path, body)
            self.assertEqual((answer.status_code, answer.json()), (403, {"error": LOCKED}), path)
        self.assertEqual(Event.objects.count(), before)
        self.assertEqual(host.get("/host/email-setup").status_code, 403)
        self.assertEqual(host.get("/api/host").json()["id"], self.winter.pk)

    @override_settings(MAIL=ACCOUNT, MAIL_STAND_IN="")
    def test_the_email_switch_and_the_test_email_are_the_admins_and_the_host_of_one_invitation_sends_no_mail(self):
        # Both mail the site's own address: the admin's inbox, not this host's.
        sent = []
        with mock.patch("events.mail.deliver", lambda account, message: sent.append(message)):
            host = a_host_of(self.share())
            self.assertIsNone(host.get("/api/host").json()["email"])
            for path, body in (("/api/host/email", {"on": True}), ("/api/host/email/test", {})):
                answer = post(host, path, body)
                self.assertEqual((answer.status_code, answer.json()), (403, {"error": LOCKED}), path)
            self.assertEqual((sent, Event.objects.get(pk=self.winter.pk).email_replies), ([], False))
            self.assertEqual(self.admin.get("/api/host").json()["email"]["to"], "h•••@example.com")
            self.assertEqual(post(self.admin, "/api/host/email/test").status_code, 200)
            self.assertEqual(post(self.admin, "/api/host/email", {"on": True}).status_code, 200)
        self.assertEqual((len(sent), Event.objects.get(pk=self.winter.pk).email_replies), (2, True))

    def test_a_host_code_with_a_control_character_is_an_unknown_code(self):
        code = code_of(self.share())
        for wrong in ("a\x00b", code + "\x00", code[:5] + "\x00" + code[5:], "\x00", code + "\x1f", "\x7f", HOST + "\x00"):
            page = Client().get("/", {"host": wrong})
            self.assertContains(page, OPENS_NOTHING, status_code=403)
            self.assertEqual(len(page.cookies), 0)

    def test_a_host_whose_tab_names_another_invitation_is_answered_as_a_stranger_and_hears_no_name(self):
        host = a_host_of(self.share())
        host.defaults["HTTP_X_HOSTING_EVENT"] = str(self.harvest.pk)
        for answer in (host.get("/api/host"), send(host, {"headcount": 3}, "/api/host/own")):
            self.assertEqual((answer.status_code, answer.json()), (403, {"error": LOCKED}))
        self.assertIn("host: another invitation refused: POST /api/host/own", self.log.getvalue())

    def test_the_host_of_one_invitation_keeps_host_mode_after_its_last_day(self):
        link = self.share()
        self.at(datetime.datetime(2032, 1, 10, tzinfo=datetime.UTC))
        self.assertEqual(a_host_of(link).get("/api/host").json()["id"], self.winter.pk)

    def test_leave_host_mode_ends_the_host_of_one_invitation_in_this_browser(self):
        host = a_host_of(self.share())
        self.assertEqual(post(host, "/api/host/leave").status_code, 200)
        self.assertEqual(host.get("/api/host").status_code, 403)

    def test_a_browser_that_holds_both_links_acts_as_the_admin_and_opens_on_the_invitation_of_the_link(self):
        choose(self.admin, self.harvest.pk)
        self.admin.get(self.share())
        self.admin.defaults["HTTP_X_HOSTING_EVENT"] = str(self.winter.pk)
        view = self.admin.get("/api/host").json()
        self.assertEqual((view["admin"], view["id"]), (True, self.winter.pk))
        self.assertEqual(self.admin.get("/api/host/invitations").status_code, 200)
        self.assertEqual(choose(self.admin, self.harvest.pk).status_code, 200)

    # --- the opening ---

    def test_the_host_of_one_invitation_opens_with_an_opening_of_its_own_and_the_admin_with_none(self):
        host = a_host_of(self.share())
        self.assertEqual(marks(host), f"flight-host:{self.winter.pk}")
        guest = Client()
        guest.get("/", {"k": WINTER})
        self.assertEqual(marks(guest), f"flight:{self.winter.pk}", "the guest's opening is the guest's own")
        self.assertIsNone(marks(self.admin))
        # A browser that holds both links' cookies is the admin.
        choose(self.admin, self.harvest.pk)
        self.admin.get(self.share())
        self.admin.defaults["HTTP_X_HOSTING_EVENT"] = str(self.winter.pk)
        self.assertIsNone(marks(self.admin))

    def test_the_host_of_the_sites_first_invitation_gets_its_opening_also_in_a_browser_that_saw_the_guests_before(self):
        # Harvest Supper is the invitation of the site's INVITE_CODE: its guests' old mark "flight" counts for its guests.
        host = a_host_of(self.share(self.harvest.pk))
        self.assertEqual(marks(host), f"flight-host:{self.harvest.pk}")

    def test_a_host_code_opens_no_guest_link_and_a_guest_code_no_host_mode(self):
        code = code_of(self.share())
        self.assertContains(Client().get("/", {"k": code}), OPENS_NOTHING, status_code=403)
        self.assertContains(Client().get("/", {"host": WINTER}), OPENS_NOTHING, status_code=403)
        self.assertContains(Client().get("/", {"host": code, "k": WINTER}), OPENS_NOTHING, status_code=403)
