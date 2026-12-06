"""The admin hides an invitation, brings it back, and deletes a hidden one for good (spec 2026-11-24-hide-and-delete).

A hidden invitation is closed to all but the admin, as if deleted, and nothing is lost. A delete is the second step,
from Hidden only: the typed name confirms it, the copy goes to the admin's email first, and a refusal or a failed send
changes nothing."""

import contextlib
import datetime
import io
import json
import tempfile
import threading
from unittest import mock

from django.db import DatabaseError, connection, transaction
from django.test import Client, TransactionTestCase, override_settings

import access
from events import cleanup, hidden, invitation, shell
from events.models import (
    Answer,
    CleanupNotice,
    Dish,
    Event,
    EventPicture,
    Feedback,
    InvitedHousehold,
    Question,
    Reply,
    SiteMail,
    TownPicture,
)

from .test_access import (
    CODE,
    LOCKED,
    LOCKED_PAGE,
    OPENS_NOTHING,
    AtAKnownTime,
    a_supper,
)
from .test_cleanup import (
    DUE,
    NAMED_TOWN,
    UNDER,
    Mailbox,
    a_dinner,
    a_picture,
    attached,
    body,
    rules,
    town_pictures,
)
from .test_host import HOST, choose
from .test_mail import ACCOUNT
from .test_stale_tab import everything
from .test_your_invitations import YOUR_INVITATIONS_LINK, listed

WINTER = "winter-tea-code"
CLOSED = "Harvest Supper is no longer open. Ask the host if you have a question."
GONE_BY = "Harvest Supper has come and gone. Thank you for being part of it."
HIDDEN_NOW = "Harvest Supper is hidden now. Nothing was saved. Tap Your invitations."
NOT_TO_OPEN = "That invitation is hidden. Bring it back to open it."
AFTER_ITS_LAST_DAY = datetime.datetime(2031, 11, 1, 18, 0, tzinfo=datetime.UTC)
REFUSED = {
    "not hidden": "Hide it first. Then delete it from Hidden.",
    "kept": "This site keeps that invitation. It cannot be deleted.",
    "name": "The name you typed does not match. Nothing was deleted.",
    "no mail": "This site cannot send email, so it cannot send you a copy first. Nothing was deleted.",
    "day full": "The site sent all its emails for today. Try again tomorrow. Nothing was deleted.",
    "not sent": "The copy did not go. Nothing was deleted. Try again later.",
    "gone": "That invitation is not in the list.",
}


def post(browser: Client, path: str, body: dict, **more):
    return browser.post(path, data=json.dumps(body), content_type="application/json", **more)


def an_admin() -> Client:
    browser = Client()
    browser.get("/", {"host": HOST})
    return browser


def hide(admin: Client, event: Event):
    return post(admin, "/api/host/invitations/hide", {"id": event.pk})


def show(admin: Client, event: Event):
    return post(admin, "/api/host/invitations/show", {"id": event.pk})


def delete(admin: Client, event: Event | int, name: str = "Harvest Supper"):
    return post(admin, "/api/host/invitations/delete", {"id": getattr(event, "pk", event), "name": name})


def host_of_one(admin: Client, event: Event) -> tuple[Client, str]:
    """A browser that came in by the invitation's own host link, and that link."""
    link = post(admin, "/api/host/host-link", {"id": event.pk}).json()["link"]
    browser = Client()
    browser.get(link)
    return browser, link


def a_guest(code: str = CODE) -> Client:
    browser = Client()
    browser.get("/", {"k": code})
    return browser


def words_of(answer) -> str:
    return answer.content.decode()


def tiles(answer) -> list[str]:
    return [row["name"] for row in answer.json()["invitations"]]


def hidden_rows(answer) -> list[str]:
    return [row["name"] for row in answer.json()["hidden"]]


class HideTest(AtAKnownTime):
    def setUp(self):
        super().setUp()
        settings = override_settings(INVITE_CODE=CODE, HOST_CODE=HOST)
        settings.enable()
        self.addCleanup(settings.disable)
        self.log = contextlib.redirect_stderr(io.StringIO())
        self.errors = self.log.__enter__()
        self.addCleanup(self.log.__exit__, None, None, None)
        self.harvest = a_supper(name="Harvest Supper")
        self.winter = a_supper(name="Winter Tea", guest_code=WINTER)
        self.admin = an_admin()

    def test_a_hidden_invitations_guest_link_shows_one_line_and_sets_no_cookie(self):
        hide(self.admin, self.harvest)
        answer = Client().get("/", {"k": CODE})
        self.assertEqual(answer.status_code, 410)
        self.assertIn(CLOSED, words_of(answer))
        self.assertEqual(list(answer.cookies), [])

    def test_a_guests_cookie_of_a_hidden_invitation_shows_the_same_line(self):
        guest = a_guest()
        hide(self.admin, self.harvest)
        answer = guest.get("/")
        self.assertEqual(answer.status_code, 410)
        self.assertIn(CLOSED, words_of(answer))

    def test_its_host_link_and_its_hosts_cookie_show_the_same_line_and_set_no_cookie(self):
        host, link = host_of_one(self.admin, self.harvest)
        hide(self.admin, self.harvest)
        by_link = Client().get(link)
        self.assertEqual((by_link.status_code, list(by_link.cookies)), (410, []))
        self.assertIn(CLOSED, words_of(by_link))
        by_cookie = host.get("/")
        self.assertEqual(by_cookie.status_code, 410)
        self.assertIn(CLOSED, words_of(by_cookie))

    def test_after_its_last_day_a_hidden_invitation_shows_the_page_of_one_that_has_come_and_gone(self):
        guest = a_guest()
        hide(self.admin, self.harvest)
        self.at(AFTER_ITS_LAST_DAY)
        for answer in (Client().get("/", {"k": CODE}), guest.get("/")):
            self.assertEqual(answer.status_code, 410)
            self.assertIn(GONE_BY, words_of(answer))

    def test_the_guests_and_its_hosts_routes_refuse_with_the_locked_words(self):
        guest = a_guest()
        host, _ = host_of_one(self.admin, self.harvest)
        guest.defaults["HTTP_X_HOSTING_EVENT"] = host.defaults["HTTP_X_HOSTING_EVENT"] = str(self.harvest.pk)
        hide(self.admin, self.harvest)
        for answer in (guest.get("/api/invite"), post(guest, "/api/reply", {}), host.get("/api/host"), post(host, "/api/host/own", {"headcount": 3})):
            self.assertEqual((answer.status_code, answer.json()), (403, {"error": LOCKED}))

    def test_your_invitations_leaves_its_tile_out_and_bring_back_brings_the_tile_back(self):
        guest = a_guest()
        guest.get("/", {"k": WINTER})
        self.assertEqual(listed(guest), ["Winter Tea", "Harvest Supper"])
        hide(self.admin, self.harvest)
        self.assertEqual(listed(guest), ["Winter Tea"])
        show(self.admin, self.harvest)
        self.assertEqual(listed(guest), ["Winter Tea", "Harvest Supper"])

    def test_the_admins_list_moves_it_to_hidden_and_its_count_leaves_it_out(self):
        answer = hide(self.admin, self.harvest)
        self.assertEqual(answer.status_code, 200)
        self.assertEqual((tiles(answer), hidden_rows(answer)), (["Winter Tea"], ["Harvest Supper"]))
        self.assertEqual(hidden_rows(self.admin.get("/api/host/invitations")), ["Harvest Supper"])
        choose(self.admin, self.winter.pk)
        self.assertEqual(self.admin.get("/api/host").json()["invitations"], 1)

    def test_a_hidden_row_says_when_it_was_hidden_and_what_a_delete_would_take(self):
        Reply.objects.create(event=self.harvest, household="Birch", household_key="birch", coming=True, headcount=2)
        Feedback.objects.create(event=self.harvest, body="Lovely", from_host=False, household="Birch", version="1", size="phone", browser="made-up")
        row = hide(self.admin, self.harvest).json()["hidden"][0]
        self.assertEqual(
            {key: row[key] for key in ("name", "hidden_on", "replied", "feedback", "picture", "has_copy", "kept")},
            {"name": "Harvest Supper", "hidden_on": "2031-06-15", "replied": 1, "feedback": 1, "picture": False, "has_copy": True, "kept": False},
        )

    def test_the_day_it_was_hidden_is_the_day_where_the_event_is(self):
        # 8 pm on November 25 in Chicago is already November 26 in UTC, the site's own zone.
        self.at(datetime.datetime(2026, 11, 26, 2, 0, tzinfo=datetime.UTC))
        self.assertEqual(hide(self.admin, self.harvest).json()["hidden"][0]["hidden_on"], "2026-11-25")

    def test_its_own_picture_alone_is_a_copy_to_send(self):
        EventPicture.objects.create(event=self.harvest, picture=a_picture(1000, self.harvest.pk), mark="m", width=10, height=10)
        row = hide(self.admin, self.harvest).json()["hidden"][0]
        self.assertEqual({key: row[key] for key in ("replied", "feedback", "picture", "has_copy")}, {"replied": 0, "feedback": 0, "picture": True, "has_copy": True})

    def test_hidden_lists_the_last_one_hidden_first(self):
        hide(self.admin, self.winter)
        self.at(AFTER_ITS_LAST_DAY)
        self.assertEqual(hidden_rows(hide(self.admin, self.harvest)), ["Harvest Supper", "Winter Tea"])

    def test_the_closed_page_escapes_the_name(self):
        Event.objects.filter(pk=self.harvest.pk).update(name='Tea & <b>bold</b>')
        hide(self.admin, self.harvest)
        page = words_of(Client().get("/", {"k": CODE}))
        self.assertIn("Tea &amp; &lt;b&gt;bold&lt;/b&gt; is no longer open.", page)
        self.assertNotIn("<b>bold", page)

    def test_the_closed_page_wears_its_look_and_shows_the_way_to_the_others_only_to_a_browser_with_a_list(self):
        Event.objects.filter(pk=self.harvest.pk).update(theme="christmas-santa")
        guest = a_guest()
        guest.get("/", {"k": WINTER})
        hide(self.admin, self.harvest)
        page = words_of(guest.get("/", {"k": CODE}))
        self.assertIn(shell.icon("christmas-santa"), page)
        self.assertNotEqual(shell.icon("christmas-santa"), shell.icon(None))
        self.assertIn(YOUR_INVITATIONS_LINK, page)
        self.assertNotIn("/invitations", words_of(Client().get("/", {"k": CODE})))

    def test_the_admin_cannot_open_or_copy_it(self):
        hide(self.admin, self.harvest)
        opened = post(self.admin, "/api/host/select", {"id": self.harvest.pk})
        copied = post(self.admin, "/api/host/invitations", {"from": "copy", "id": self.harvest.pk})
        for answer in (opened, copied):
            self.assertEqual((answer.status_code, answer.json()), (400, {"error": NOT_TO_OPEN}))
        self.assertEqual(Event.objects.count(), 2)

    def test_the_admins_selection_of_it_is_forgotten_and_another_tab_gets_the_hidden_words(self):
        choose(self.admin, self.harvest.pk)
        other_tab = an_admin()
        choose(other_tab, self.harvest.pk)
        answer = hide(self.admin, self.harvest)
        self.assertEqual(answer.cookies["hosting-event"].value, "")
        self.assertEqual(self.admin.get("/api/invite").status_code, 204)
        before = everything()
        for refused in (other_tab.get("/api/host"), post(other_tab, "/api/host/own", {"headcount": 3})):
            self.assertEqual((refused.status_code, refused.json()["error"]), (409, HIDDEN_NOW))
        self.assertEqual(everything(), before)

    def test_bring_back_opens_each_link_cookie_and_route_again(self):
        guest = a_guest()
        host, link = host_of_one(self.admin, self.harvest)
        hide(self.admin, self.harvest)
        answer = show(self.admin, self.harvest)
        self.assertEqual((tiles(answer), hidden_rows(answer)), (["Harvest Supper", "Winter Tea"], []))
        self.assertEqual(Client().get("/", {"k": CODE}).status_code, 200)
        self.assertEqual(Client().get(link).status_code, 200)
        self.assertEqual(guest.get("/api/invite").json()["event"]["name"], "Harvest Supper")
        self.assertEqual(host.get("/api/host").status_code, 200)
        self.assertEqual(post(self.admin, "/api/host/select", {"id": self.harvest.pk}).status_code, 200)

    def test_hide_and_bring_back_are_idempotent_and_refuse_an_id_not_in_the_list(self):
        hide(self.admin, self.harvest)
        first = Event.objects.get(pk=self.harvest.pk).hidden_at
        self.at(AFTER_ITS_LAST_DAY)
        self.assertEqual(hide(self.admin, self.harvest).status_code, 200)
        self.assertEqual(Event.objects.get(pk=self.harvest.pk).hidden_at, first)
        show(self.admin, self.harvest)
        self.assertEqual(show(self.admin, self.harvest).status_code, 200)
        for answer in (post(self.admin, "/api/host/invitations/hide", {"id": 999}), post(self.admin, "/api/host/invitations/show", {"id": 999})):
            self.assertEqual((answer.status_code, answer.json()), (400, {"error": REFUSED["gone"]}))

    def test_each_change_leaves_one_line_with_the_id_and_no_name_or_code(self):
        hide(self.admin, self.harvest)
        show(self.admin, self.harvest)
        log = self.errors.getvalue()
        self.assertIn(f"invitations: hidden {self.harvest.pk}\n", log)
        self.assertIn(f"invitations: shown {self.harvest.pk}\n", log)
        for private in ("Harvest Supper", CODE, HOST):
            self.assertNotIn(private, log)

    def test_only_the_admin_from_the_sites_own_page_may_hide_bring_back_or_delete(self):
        host, _ = host_of_one(self.admin, self.harvest)
        hide(self.admin, self.winter)
        callers = {
            "the host of one": host,
            "a guest": a_guest(),
            "a stranger": Client(),
            "the admin, through another site's page": an_admin(),
        }
        callers["the admin, through another site's page"].defaults["HTTP_ORIGIN"] = "https://elsewhere.example"
        before = everything()
        for who, browser in callers.items():
            for answer in (hide(browser, self.harvest), show(browser, self.winter), delete(browser, self.winter, "Winter Tea")):
                self.assertEqual((answer.status_code, answer.json()), (403, {"error": LOCKED}), who)
        self.assertEqual(everything(), before)


@override_settings(MAIL=ACCOUNT, SITE="next")
class HiddenCleanupTest(AtAKnownTime):
    def test_the_daily_cleanup_still_warns_of_a_due_hidden_invitation(self):
        mailbox = Mailbox(self)
        dinner = a_dinner()
        Event.objects.filter(pk=dinner.pk).update(hidden_at=datetime.datetime(2031, 10, 5, tzinfo=datetime.UTC))
        with override_settings(MAIL_STAND_IN=str(mailbox.folder), CLEANUP=rules()), mock.patch("events.cleanup.clock", return_value=DUE), contextlib.redirect_stderr(io.StringIO()):
            cleanup.run(measured=UNDER)
        self.assertEqual(set(CleanupNotice.objects.values_list("step", "event_id")), {("details", dinner.pk)})
        self.assertEqual(len(mailbox.emails()), 1)


class DeleteTest(AtAKnownTime):
    def setUp(self):
        super().setUp()
        self.mailbox = Mailbox(self)
        settings = override_settings(INVITE_CODE=CODE, HOST_CODE=HOST, MAIL=ACCOUNT, SITE="next", MAIL_STAND_IN=str(self.mailbox.folder), CLEANUP=rules())
        settings.enable()
        self.addCleanup(settings.disable)
        log = contextlib.redirect_stderr(io.StringIO())
        self.errors = log.__enter__()
        self.addCleanup(log.__exit__, None, None, None)
        self.dinner = a_dinner(name="Harvest Supper")
        InvitedHousehold.objects.create(event=self.dinner, household="Birch", household_key="birch", place=0)
        CleanupNotice.objects.create(step=CleanupNotice.DETAILS, event=self.dinner, town="", why="due", sent_at=invitation.now())
        town_pictures(NAMED_TOWN)
        self.admin = an_admin()
        self.guest = a_guest()
        hide(self.admin, self.dinner)

    def left(self) -> dict:
        """Each row the delete takes, of this invitation."""
        pk = self.dinner.pk
        return {
            "event": Event.objects.filter(pk=pk).count(),
            "dishes": Dish.objects.filter(event_id=pk).count(),
            "questions": Question.objects.filter(event_id=pk).count(),
            "replies": Reply.objects.filter(event_id=pk).count(),
            "answers": Answer.objects.filter(reply__event_id=pk).count(),
            "invited": InvitedHousehold.objects.filter(event_id=pk).count(),
            "feedback": Feedback.objects.filter(event_id=pk).count(),
            "picture": EventPicture.objects.filter(event_id=pk).count(),
            "notices": CleanupNotice.objects.filter(event_id=pk).count(),
        }

    def site_mail(self) -> int:
        row = SiteMail.objects.first()
        return row.mail_day_count if row else 0

    def refused(self, answer, kind: str):
        self.assertEqual((answer.status_code, answer.json()), (400, {"error": REFUSED[kind]}))

    def assert_nothing_changed(self, before: dict, mail_before: int = 0):
        self.assertEqual(everything(), before)
        self.assertEqual(self.left()["event"], 1)
        self.assertEqual(self.mailbox.emails(), [])
        self.assertEqual(self.site_mail(), mail_before)

    def test_the_typed_name_deletes_it_and_every_row_of_it_after_the_copy_goes_to_the_admin(self):
        answer = delete(self.admin, self.dinner, "  harvest SUPPER ")
        self.assertEqual(answer.status_code, 200)
        self.assertEqual(hidden_rows(answer), [])
        self.assertEqual(set(self.left().values()), {0})
        self.assertEqual(TownPicture.objects.filter(town=NAMED_TOWN).count(), 2)
        (sent,) = self.mailbox.emails()
        self.assertEqual(sent["To"], ACCOUNT["to"])
        files = attached(sent)
        self.assertEqual(set(files), {f"event-{self.dinner.pk}-details.csv", f"event-{self.dinner.pk}-picture.jpg"})
        details = files[f"event-{self.dinner.pk}-details.csv"].decode("utf-8-sig")
        for kept in ("Birch", "Karl and Ute", "no nuts", "yes please", "Lovely evening"):
            self.assertIn(kept, details)
        self.assertTrue(files[f"event-{self.dinner.pk}-picture.jpg"].startswith(b"\xff\xd8"))
        self.assertIn("Harvest Supper", body(sent))
        self.assertEqual(self.site_mail(), 1)

    def test_after_a_delete_its_links_open_nothing_with_the_new_words_and_the_bare_address_keeps_its_own(self):
        _, link = host_of_one(self.admin, Event.objects.get(pk=self.dinner.pk))
        delete(self.admin, self.dinner)
        for answer in (Client().get("/", {"k": CODE}), Client().get(link)):
            self.assertEqual(answer.status_code, 403)
            self.assertIn(OPENS_NOTHING, words_of(answer))
        bare = self.guest.get("/")
        self.assertEqual(bare.status_code, 403)
        self.assertIn(LOCKED_PAGE, words_of(bare))
        self.assertNotIn(OPENS_NOTHING, words_of(bare))

    def test_after_the_last_invitation_goes_the_admin_link_still_enters_a_new_browser_on_the_empty_list(self):
        delete(self.admin, self.dinner)
        self.assertFalse(Event.objects.exists())
        browser = Client()
        entered = browser.get("/", {"host": HOST})
        self.assertEqual((entered.status_code, entered["Location"]), (302, "/"))
        self.assertTrue(entered.cookies[access.HOST_COOKIE].value)
        self.assertEqual(browser.get("/").status_code, 200)
        listing = browser.get("/api/host/invitations").json()
        self.assertEqual((listing["invitations"], listing["hidden"]), ([], []))
        self.assertEqual(post(browser, "/api/host/invitations", {"from": "no food"}).status_code, 200)
        self.assertEqual(Event.objects.count(), 1)

    def test_on_a_site_with_no_invitation_a_link_with_both_codes_or_a_wrong_host_code_still_opens_nothing(self):
        delete(self.admin, self.dinner)
        for link in ({"host": HOST, "k": CODE}, {"host": "not-the-host-code"}):
            answer = Client().get("/", link)
            self.assertEqual((answer.status_code, list(answer.cookies)), (403, []), link)
            self.assertIn(OPENS_NOTHING, words_of(answer))

    def test_an_invitation_with_its_own_picture_alone_sends_the_picture_before_its_delete(self):
        picnic = a_supper(name="Spring Picnic", guest_code="spring-code")
        EventPicture.objects.create(event=picnic, picture=a_picture(1000, picnic.pk), mark="m", width=10, height=10)
        hide(self.admin, picnic)
        self.assertEqual(delete(self.admin, picnic, "Spring Picnic").status_code, 200)
        (sent,) = self.mailbox.emails()
        self.assertEqual(set(attached(sent)), {f"event-{picnic.pk}-picture.jpg"})
        self.assertFalse(Event.objects.filter(pk=picnic.pk).exists())
        self.assertIn(f"invitations: deleted {picnic.pk}; copy: sent\n", self.errors.getvalue())

    def test_an_invitation_with_nothing_to_copy_is_deleted_with_no_email(self):
        bare = a_supper(name="Spring Picnic", guest_code="spring-code")
        hide(self.admin, bare)
        with override_settings(MAIL=None):
            answer = delete(self.admin, bare, "Spring Picnic")
        self.assertEqual(answer.status_code, 200)
        self.assertFalse(Event.objects.filter(pk=bare.pk).exists())
        self.assertEqual(self.mailbox.emails(), [])
        self.assertIn(f"invitations: deleted {bare.pk}; copy: none\n", self.errors.getvalue())

    def test_an_unnamed_invitation_is_confirmed_by_the_words_new_invitation(self):
        unnamed = a_supper(name="", guest_code=None)
        hide(self.admin, unnamed)
        self.refused(delete(self.admin, unnamed, ""), "name")
        self.assertEqual(delete(self.admin, unnamed, "new invitation").status_code, 200)
        self.assertFalse(Event.objects.filter(pk=unnamed.pk).exists())

    def test_a_shown_invitation_is_refused(self):
        show(self.admin, self.dinner)
        before = everything()
        self.refused(delete(self.admin, self.dinner), "not hidden")
        self.assert_nothing_changed(before)

    def test_a_kept_invitation_is_refused(self):
        before = everything()
        with override_settings(CLEANUP=rules(keep=frozenset({self.dinner.pk}))):
            self.refused(delete(self.admin, self.dinner), "kept")
            self.assertTrue(self.admin.get("/api/host/invitations").json()["hidden"][0]["kept"])
        self.assert_nothing_changed(before)

    def test_a_wrong_keep_setting_keeps_every_invitation(self):
        before = everything()
        with override_settings(CLEANUP=rules(keep=frozenset(), wrong=("CLEANUP_KEEP",))):
            self.refused(delete(self.admin, self.dinner), "kept")
            self.assertTrue(self.admin.get("/api/host/invitations").json()["hidden"][0]["kept"])
        self.assert_nothing_changed(before)

    def test_another_wrong_setting_does_not_keep_it(self):
        with override_settings(CLEANUP=rules(wrong=("CLEANUP",))):
            self.assertEqual(delete(self.admin, self.dinner).status_code, 200)

    def test_a_name_that_does_not_match_is_refused(self):
        before = everything()
        for typed in ("Harvest", "Harvest  Supper", "", "Winter Tea"):
            self.refused(delete(self.admin, self.dinner, typed), "name")
        self.assert_nothing_changed(before)

    def test_a_site_with_no_mail_account_is_refused_when_there_is_a_copy(self):
        before = everything()
        with override_settings(MAIL=None):
            self.refused(delete(self.admin, self.dinner), "no mail")
        self.assert_nothing_changed(before)

    def test_a_full_day_of_mail_is_refused(self):
        SiteMail.objects.create(mail_day=invitation.now(), mail_day_count=200)
        before = everything()
        self.refused(delete(self.admin, self.dinner), "day full")
        self.assert_nothing_changed(before, mail_before=200)

    def test_a_copy_that_did_not_go_deletes_nothing_and_counts_nothing(self):
        self.mailbox.refuse()
        before = everything()
        self.refused(delete(self.admin, self.dinner), "not sent")
        self.assert_nothing_changed(before)

    def test_a_copy_in_two_parts_whose_second_did_not_go_deletes_nothing_and_counts_the_part_that_went(self):
        real_send = hidden.mail.send

        def the_second_is_refused(*args, **kwargs):
            went = real_send(*args, **kwargs)
            self.mailbox.refuse()
            return went

        before = everything()
        with mock.patch("events.cleanup.ATTACHED_BYTES", 10), mock.patch("events.hidden.mail.send", the_second_is_refused):
            self.refused(delete(self.admin, self.dinner), "not sent")
        self.assertEqual(everything(), before)
        self.assertEqual(self.left()["event"], 1)
        (sent,) = self.mailbox.emails()
        self.assertIn("part 1 of 2", sent["Subject"])
        self.assertEqual(self.site_mail(), 1)

    def test_an_id_not_in_the_list_is_refused(self):
        self.refused(delete(self.admin, 999), "gone")

    def test_each_outcome_leaves_one_line_with_the_id_and_no_name_code_or_typed_text(self):
        delete(self.admin, self.dinner, "Typed Words")
        delete(self.admin, self.dinner)
        log = self.errors.getvalue()
        self.assertIn("invitations: delete refused: name\n", log)
        self.assertIn(f"invitations: deleted {self.dinner.pk}; copy: sent\n", log)
        for private in ("Harvest Supper", "Typed Words", CODE, HOST, "Birch"):
            self.assertNotIn(private, log)


class DeleteLockTest(TransactionTestCase):
    def test_the_row_stays_locked_from_the_check_until_the_delete_and_the_delete_waits_for_the_copy(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        dinner = a_dinner(name="Harvest Supper", hidden_at=datetime.datetime(2031, 10, 5, tzinfo=datetime.UTC))
        sending, finish = threading.Event(), threading.Event()
        outcome = {}
        real_send = hidden.mail.send

        def a_slow_send(*args, **kwargs):
            sending.set()
            finish.wait(10)
            return real_send(*args, **kwargs)

        def the_delete():
            try:
                outcome["result"] = hidden.delete(dinner.pk, "Harvest Supper")
            finally:
                sending.set()
                connection.close()

        with override_settings(MAIL=ACCOUNT, SITE="next", MAIL_STAND_IN=folder.name, CLEANUP=rules()), contextlib.redirect_stderr(io.StringIO()), mock.patch("events.hidden.mail.send", a_slow_send):
            worker = threading.Thread(target=the_delete)
            worker.start()
            self.assertTrue(sending.wait(10))
            with self.assertRaises(DatabaseError), transaction.atomic():
                Event.objects.select_for_update(nowait=True).get(pk=dinner.pk)
            self.assertTrue(Event.objects.filter(pk=dinner.pk).exists())
            finish.set()
            worker.join(10)
        self.assertEqual(outcome["result"], hidden.Deleted(copy=True))
        self.assertFalse(Event.objects.filter(pk=dinner.pk).exists())
