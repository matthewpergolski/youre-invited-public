import contextlib
import datetime
import io
import json
from unittest import mock

from django.db import IntegrityError, connection
from django.test import Client, override_settings
from django.test.utils import CaptureQueriesContext

from events import invites, menu, record, zones
from events.models import (
    Dish,
    Event,
    EventPicture,
    Feedback,
    InvitedHousehold,
    Question,
    Reply,
)

from .test_access import CODE, NOW, AtAKnownTime, a_supper, an_event
from .test_host import HOST, a_host, choose
from .test_menu import every_key
from .test_replies import send

HOLD = "Set the name and dates before you share this link."
NOTE = {"text": "The list had no invitation open.", "size": "phone"}


def entered() -> Client:
    browser = Client()
    browser.get("/", {"host": HOST})
    return browser


@override_settings(INVITE_CODE=CODE, HOST_CODE=HOST)
class ANewEventsCodeTest(AtAKnownTime):
    def fill_with(self, fault):
        calls = []

        def fill(event):
            calls.append(event.guest_code)
            fault(len(calls))

        return fill, calls

    def test_another_fault_while_it_is_made_is_not_taken_for_a_code_that_was_in_use(self):
        def fault(_call):
            raise IntegrityError("a dish with this key is there already")

        fill, calls = self.fill_with(fault)
        with self.assertRaisesMessage(IntegrityError, "a dish with this key"):
            invites._new_event(NOW, "America/Chicago", fill)
        self.assertEqual((len(calls), Event.objects.count()), (1, 0))

    def test_a_code_that_is_in_use_gets_a_new_one(self):
        taken = a_supper()
        with mock.patch("events.invites.mint_guest_code", side_effect=[taken.guest_code, "a-new-code"]):
            made = invites._new_event(NOW, "America/Chicago", lambda event: None)
        self.assertEqual(made.guest_code, "a-new-code")


@override_settings(INVITE_CODE=CODE, HOST_CODE=HOST)
class InvitationsTest(AtAKnownTime):
    def setUp(self):
        super().setUp()
        self.event = a_supper()

    def listed(self, browser):
        answer = browser.get("/api/host/invitations")
        self.assertEqual(answer.status_code, 200, answer.content)
        return answer.json()["invitations"]

    def test_the_host_link_opens_on_the_list_and_the_panels_stay_shut(self):
        browser = entered()
        page = browser.get("/")
        self.assertEqual(page.status_code, 200)
        self.assertContains(page, "<title>Your invitations</title>")
        self.assertContains(page, 'id="root"')
        invite = browser.get("/api/invite")
        self.assertEqual((invite.status_code, invite.content), (204, b""))
        self.assertEqual(browser.get("/api/host").status_code, 403)
        rows = self.listed(browser)
        self.assertEqual(
            rows[0],
            {
                "id": self.event.pk,
                "name": "Harvest Supper",
                "day": "Friday, October 3, 2031, at 6 pm Central",
                "theme": "thanksgiving",
                "open": True,
                "ready": True,
                "share": {
                    "link": f"http://testserver/?k={CODE}",
                    "message": {"subject": "Harvest Supper", "text": "You're invited to Harvest Supper at the Alder home in Maple Grove on Friday, October 3, 2031, at 6 pm Central. Kindly reply here by September 20:"},
                },
                "replied": 0,
                "people": 0,
                "not_coming": 0,
                "still_to_reply": 0,
                "no_number": 0,
                "gathering": "families",
            },
        )

    def test_a_row_shares_what_links_sends_and_never_the_host_link(self):
        browser = entered()
        with contextlib.redirect_stderr(io.StringIO()) as errors:
            answer = browser.get("/api/host/invitations")
        self.assertFalse(HOST in answer.content.decode(), "the list holds the host code")
        self.assertFalse(CODE in errors.getvalue(), "a log line holds the guest code")
        share = answer.json()["invitations"][0]["share"]
        choose(browser, self.event.pk)
        panel = browser.get("/api/host").json()
        self.assertTrue(share["link"] == panel["links"]["guest"], "the row's link is not the one Links gives")
        self.assertEqual(share["message"], panel["message"])

    def test_each_row_shares_its_own_link(self):
        an_event(name="New Year", guest_code="later-guest-code")
        links = {row["name"]: row["share"]["link"] for row in self.listed(entered())}
        self.assertEqual(sorted(links), ["Harvest Supper", "New Year"])
        self.assertTrue(links["New Year"].endswith("?k=later-guest-code"), "the second row has another link")
        self.assertTrue(links["Harvest Supper"].endswith(f"?k={CODE}"), "the first row has another link")

    def test_a_row_a_guest_could_not_use_holds_no_link(self):
        last_week = (NOW - datetime.timedelta(days=7)).date()
        for why, change in (
            ("no name", {"name": " ", "guest_code": "held-code"}),
            ("no dates", {"name": "No Dates", "dates_set": False, "guest_code": "held-code"}),
            ("closed", {"name": "Over", "last_day": last_week, "guest_code": "held-code"}),
            ("no code", {"name": "No Code", "guest_code": None}),
        ):
            with self.subTest(why):
                held = an_event(**change)
                answer = entered().get("/api/host/invitations")
                self.assertFalse("held-code" in answer.content.decode(), "a held row's code left the server")
                self.assertIsNone(next(row for row in answer.json()["invitations"] if row["id"] == held.pk)["share"])
                held.delete()

    def test_a_copy_gets_its_link_only_after_its_dates_are_set(self):
        browser = entered()
        made = send(browser, {"from": "copy", "id": self.event.pk}, "/api/host/invitations")
        new = Event.objects.get(pk=made.json()["host"]["id"])
        new.name = "Winter Tea"
        new.save(update_fields=["name"])
        row = lambda: next(row for row in self.listed(browser) if row["id"] == new.pk)
        self.assertIsNone(row()["share"])
        new.dates_set = True
        new.save(update_fields=["dates_set"])
        self.assertTrue(row()["share"]["link"].endswith(f"?k={new.guest_code}"), "the row has another link")

    def test_a_guest_and_a_stranger_get_no_code_from_the_list(self):
        guest = Client()
        guest.get("/", {"k": CODE})
        for who, browser in (("guest", guest), ("stranger", Client())):
            with self.subTest(who):
                answer = browser.get("/api/host/invitations")
                self.assertEqual(answer.status_code, 403)
                self.assertFalse(CODE in answer.content.decode(), "a refusal holds the guest code")

    def test_the_lists_own_page_holds_no_code_and_keeps_the_plain_card(self):
        page = entered().get("/")
        self.assertContains(page, "<title>Your invitations</title>")
        self.assertNotContains(page, "og:title\" content=\"Harvest Supper")
        self.assertFalse(CODE in page.content.decode(), "the page holds the guest code")

    def test_choosing_an_invitation_opens_its_panels_and_names_it(self):
        browser = entered()
        chosen = choose(browser, self.event.pk)
        self.assertEqual(chosen.status_code, 200, chosen.content)
        self.assertEqual(chosen.json()["id"], self.event.pk)
        self.assertEqual(chosen.json()["event"]["name"], "Harvest Supper")
        cookie = chosen.cookies["hosting-event"]
        self.assertTrue(cookie["httponly"])
        self.assertEqual(cookie["samesite"], "Lax")
        self.assertIn("hosting", browser.cookies)
        self.assertEqual(browser.get("/api/host").json()["id"], self.event.pk)
        self.assertTrue(browser.get("/api/invite").json()["host"])

    def test_back_to_the_list_stays_in_host_mode(self):
        browser = a_host()
        back = send(browser, {}, "/api/host/deselect")
        self.assertEqual(back.status_code, 200, back.content)
        self.assertEqual(back.json()["invitations"][0]["id"], self.event.pk)
        self.assertEqual(browser.cookies["hosting-event"].value, "")
        self.assertEqual(browser.get("/api/host").status_code, 409)
        del browser.defaults["HTTP_X_HOSTING_EVENT"]
        self.assertEqual(browser.get("/api/host").status_code, 403)
        self.assertEqual(browser.get("/").status_code, 200)
        self.assertContains(browser.get("/"), "Your invitations")
        self.assertEqual(browser.get("/api/host/invitations").status_code, 200)

    def test_the_host_link_opens_the_list_again_after_a_selection(self):
        browser = a_host()
        self.assertTrue(browser.cookies["hosting-event"].value)
        self.assertEqual(browser.cookies["hosting-event"]["max-age"], "", "the selection ends with the browser's session")
        del browser.defaults["HTTP_X_HOSTING_EVENT"]
        self.assertEqual(browser.get("/api/host").status_code, 200)
        again = browser.get("/", {"host": HOST})
        self.assertEqual((again.status_code, browser.cookies["hosting-event"].value), (302, ""))
        self.assertEqual(browser.get("/api/host").status_code, 403)
        self.assertContains(browser.get("/"), "<title>Your invitations</title>")

    def test_the_list_asks_for_no_picture_and_each_invitation_asks_by_its_own(self):
        later = a_supper(name="New Year", guest_code="later-guest-code")
        EventPicture.objects.create(event=later, picture=b"own", mark="abc123", width=2, height=1)
        browser = entered()
        self.assertNotContains(browser.get("/"), "--photo")
        choose(browser, self.event.pk)
        self.assertContains(browser.get("/"), 'style="--photo:url(/api/photo?v=built-in)">')
        choose(browser, later.pk)
        self.assertContains(browser.get("/"), 'style="--photo:url(/api/photo?v=abc123)">')
        guest = Client()
        guest.get("/", {"k": CODE})
        self.assertContains(guest.get("/"), 'style="--photo:url(/api/photo?v=built-in)">')

    def test_a_nameless_invitation_has_a_title_that_reads(self):
        browser, _ = self.started()
        self.assertContains(browser.get("/"), "<title>New Invitation</title>")

    def test_a_forged_selection_is_the_list(self):
        browser = entered()
        browser.cookies["hosting-event"] = "1"
        self.assertEqual(browser.get("/api/host").status_code, 403)
        self.assertEqual(self.listed(browser)[0]["name"], "Harvest Supper")

    def test_an_unknown_invitation_is_refused_and_a_change_must_come_from_this_page(self):
        browser = entered()
        elsewhere = {"headers": {"Origin": "https://elsewhere.example"}}
        missing = send(browser, {"id": self.event.pk + 50}, "/api/host/select")
        self.assertEqual((missing.status_code, missing.json()), (400, {"error": "That invitation is not in the list."}))
        self.assertEqual(send(browser, {"id": self.event.pk}, "/api/host/select", **elsewhere).status_code, 403)
        self.assertEqual(send(browser, {"from": "copy", "id": self.event.pk}, "/api/host/invitations", **elsewhere).status_code, 403)
        self.assertEqual(browser.get("/api/host").status_code, 403)

    def test_two_open_invitations_do_not_share_one_set_of_panels(self):
        later = a_supper(
            name="New Year",
            starts_at=datetime.datetime(2031, 12, 31, 23, 0, tzinfo=datetime.UTC),
            reply_by=datetime.date(2031, 12, 20),
            last_day=datetime.date(2032, 1, 1),
            guest_code="later-guest-code",
        )
        browser = entered()
        self.assertEqual(browser.get("/api/host").status_code, 403)
        self.assertEqual([row["name"] for row in self.listed(browser)], ["Harvest Supper", "New Year"])
        chosen = choose(browser, later.pk)
        self.assertEqual((chosen.status_code, chosen.json()["event"]["name"], chosen.json()["id"]), (200, "New Year", later.pk))
        renamed = send(browser, {"change": "rename", "key": "salad", "label": "Greens"}, "/api/host/menu")
        self.assertEqual(renamed.status_code, 200, renamed.content)
        send(browser, {"headcount": 5}, "/api/host/own")
        self.assertEqual(Dish.objects.get(event=self.event, key="salad").label, "Salad")
        self.assertEqual(Dish.objects.get(event=later, key="salad").label, "Greens")
        self.assertIsNone(Event.objects.get(pk=self.event.pk).host_headcount)
        self.assertEqual(Event.objects.get(pk=later.pk).host_headcount, 5)
        for code, name in (("later-guest-code", "New Year"), (CODE, "Harvest Supper")):
            guest = Client()
            self.assertContains(guest.get("/", {"k": code}), 'location.replace("/")')
            self.assertEqual(guest.get("/api/invite").json()["event"]["name"], name, "the cookie names that code's event")

    def test_a_closed_invitation_can_be_opened_by_the_host_and_not_by_its_guest(self):
        closed = an_event(
            name="Spring Brunch",
            starts_at=datetime.datetime(2031, 4, 6, 16, 0, tzinfo=datetime.UTC),
            reply_by=datetime.date(2031, 3, 20),
            last_day=datetime.date(2031, 4, 7),
            guest_code="spring-code",
        )
        browser = entered()
        row = next(item for item in self.listed(browser) if item["id"] == closed.pk)
        self.assertFalse(row["open"])
        send(browser, {"id": closed.pk}, "/api/host/select")
        page = browser.get("/")
        self.assertEqual(page.status_code, 200)
        self.assertContains(page, "<title>Spring Brunch Invitation</title>")
        self.assertNotContains(page, "has come and gone")
        self.assertEqual(browser.get("/api/invite").json()["event"]["name"], "Spring Brunch")
        guest = Client().get("/", {"k": "spring-code"})
        self.assertEqual(guest.status_code, 410)
        self.assertContains(guest, "Spring Brunch has come and gone", status_code=410)

    def test_a_note_on_the_list_asks_for_an_invitation_first(self):
        browser = entered()
        answer = send(browser, NOTE, "/api/feedback")
        self.assertEqual(answer.status_code, 400, answer.content)
        self.assertEqual(answer.json()["error"], "Choose an invitation first. A note is kept with that invitation.")
        self.assertEqual(Feedback.objects.count(), 0)

    def test_a_copy_keeps_the_menu_and_starts_again_on_the_name_and_the_guest_link(self):
        source = self.event
        source.email_replies = True
        source.mail_hour = NOW
        source.mail_count = 4
        source.host_headcount = 3
        source.town = "2700144"
        source.town_says = "Maple Grove, Minnesota"
        source.town_lat = 45.072
        source.town_lon = -93.455
        source.time_zone = "America/Chicago"
        source.save()
        Question.objects.filter(event=source, key="food_note").update(words="Anything we should know?")
        Question.objects.create(event=source, key="stay", words="Will you stay over?", kind="yes_no", choices="", asked=True, required=False, place=6)
        Dish.objects.filter(event=source, key="salad").update(drawing="leaf")
        EventPicture.objects.create(event=source, picture=b"the-house-jpeg", mark="abc123", width=20, height=10, phone_x=0.25, computer_zoom=2.0)
        Reply.objects.create(event=source, household="Birch", household_key="birch", coming=True, headcount=2, names="Karl")
        InvitedHousehold.objects.create(event=source, household="Birch", household_key="birch", place=0)
        Feedback.objects.create(event=source, body="Lovely", from_host=True, household="", version="v0", panel="", size="phone", browser="")
        before = Event.objects.values().get(pk=source.pk)

        browser = entered()
        made = send(browser, {"from": "copy", "id": source.pk}, "/api/host/invitations")
        self.assertEqual(made.status_code, 200, made.content)
        body = made.json()
        new = Event.objects.exclude(pk=source.pk).get()
        self.assertEqual(body["host"]["id"], new.pk)
        self.assertEqual(body["host"]["event"]["name"], "")
        self.assertEqual([row["id"] for row in body["invitations"]], [new.pk, source.pk])
        self.assertNotEqual(new.guest_code, source.guest_code)
        self.assertRegex(new.guest_code, r"^[A-Za-z0-9_-]{20,}$")
        self.assertEqual(new.name, "")
        self.assertEqual(new.starts_at, datetime.datetime(2031, 6, 29, 18, 0, tzinfo=zones.of("America/Chicago")))
        self.assertEqual((new.reply_by, new.last_day), (datetime.date(2031, 6, 22), datetime.date(2031, 6, 29)))
        self.assertEqual((new.mail_hour, new.mail_count), (None, 0))
        self.assertEqual(new.email_replies, True)
        self.assertEqual((new.host_name, new.host_household, new.host_headcount, new.place_line), ("Ann Alder", "Alder", 3, "At the Alder home in Maple Grove."))
        self.assertEqual((new.town, new.town_says, new.town_lat, new.town_lon, new.time_zone, new.theme), ("2700144", "Maple Grove, Minnesota", 45.072, -93.455, "America/Chicago", "thanksgiving"))
        self.assertEqual(new.replies.count(), 0)
        self.assertEqual(new.invited.count(), 0)
        self.assertEqual(new.feedback.count(), 0)
        self.assertEqual(
            list(new.questions.order_by("place").values_list("key", "words")),
            [
                ("coming", "Can you make it?"),
                ("household", "Last name"),
                ("headcount", "How many people, including you?"),
                ("names", "Who's coming?"),
                ("dishes", "What is your family bringing?"),
                ("food_note", "Anything we should know?"),
                ("stay", "Will you stay over?"),
            ],
        )
        self.assertEqual(
            list(new.dishes.order_by("place").values_list("key", "label", "drawing")),
            list(source.dishes.order_by("place").values_list("key", "label", "drawing")),
        )
        self.assertEqual(bytes(new.own_picture.picture), b"the-house-jpeg")
        self.assertEqual((new.own_picture.phone_x, new.own_picture.phone_zoom, new.own_picture.computer_zoom), (0.25, 1.0, 2.0))
        self.assertEqual(Event.objects.values().get(pk=source.pk), before)
        self.assertEqual(source.replies.count(), 1)
        links = body["host"]["links"]
        self.assertEqual((links["guest"], links["share_hold"]), ("", HOLD))
        self.assertEqual((links["host"], links["admin"]), ("", f"http://testserver/?host={HOST}"))
        self.assertEqual(Client().get("/", {"k": new.guest_code}).status_code, 403)
        browser.defaults["HTTP_X_HOSTING_EVENT"] = str(new.pk)

    def test_the_guest_link_stays_locked_until_the_name_and_a_date_are_set(self):
        browser, new = self.started({"from": "copy", "id": self.event.pk})
        code = new.guest_code
        with contextlib.redirect_stderr(io.StringIO()):
            named = send(browser, {"name": "Christmas Eve"}, "/api/host/event")
        self.assertEqual(named.status_code, 200, named.content)
        links = named.json()["host"]["links"]
        self.assertEqual((links["guest"], links["share_hold"], links["dates_set"]), ("", "Set the dates before you share this link.", False))
        self.assertEqual(Client().get("/", {"k": code}).status_code, 403)
        self.assertEqual(named.json()["host"]["event"]["name"], "Christmas Eve")
        with contextlib.redirect_stderr(io.StringIO()):
            tried = self.tried(browser, {"day": "2031-06-28"})
        self.assertEqual(tried.status_code, 200)
        self.assertFalse(Event.objects.get(pk=new.pk).dates_set, "a trial sets nothing")
        with contextlib.redirect_stderr(io.StringIO()):
            dated = send(browser, {"day": "2031-11-03", "reply_by": "2031-10-20", "last_day": "2031-11-04"}, "/api/host/event")
        self.assertEqual(dated.status_code, 200, dated.content)
        links = dated.json()["host"]["links"]
        self.assertEqual((links["guest"], links["share_hold"], links["dates_set"]), (f"http://testserver/?k={code}", None, True))
        self.assertEqual(Client().get("/", {"k": code}).status_code, 200)
        Event.objects.filter(pk=new.pk).update(name="   ")
        links = browser.get("/api/host").json()["links"]
        self.assertEqual((links["guest"], links["share_hold"]), ("", "Set the name before you share this link."))
        self.assertEqual(Client().get("/", {"k": code}).status_code, 403)

    def test_other_boxes_of_the_form_do_not_set_the_dates(self):
        browser, new = self.started({"from": "copy", "id": self.event.pk})
        with contextlib.redirect_stderr(io.StringIO()):
            send(browser, {"name": "Christmas Eve", "time": "19:00", "reply_by": "2031-06-20"}, "/api/host/event")
        self.assertFalse(Event.objects.get(pk=new.pk).dates_set)

    def test_a_host_keeps_the_dates_it_started_with_with_a_name_saved(self):
        browser, new = self.started({"from": "copy", "id": self.event.pk})
        with contextlib.redirect_stderr(io.StringIO()):
            send(browser, {"name": "Christmas Eve"}, "/api/host/event")
        kept = send(browser, {}, "/api/host/dates")
        self.assertEqual(kept.status_code, 200, kept.content)
        links = kept.json()["host"]["links"]
        self.assertEqual((links["guest"], links["share_hold"], links["dates_set"]), (f"http://testserver/?k={new.guest_code}", None, True))
        self.assertEqual(Client().get("/", {"k": new.guest_code}).status_code, 200)

    def test_keeping_the_dates_with_no_name_leaves_the_link_locked(self):
        browser, new = self.started()
        kept = send(browser, {}, "/api/host/dates")
        self.assertEqual(kept.status_code, 200, kept.content)
        links = kept.json()["host"]["links"]
        self.assertEqual((links["guest"], links["share_hold"], links["dates_set"]), ("", "Set the name before you share this link.", True))
        self.assertEqual(Client().get("/", {"k": new.guest_code}).status_code, 403)

    def test_dates_that_have_passed_cannot_be_kept(self):
        browser, new = self.started()
        self.at(NOW + datetime.timedelta(days=60))
        with contextlib.redirect_stderr(io.StringIO()):
            kept = send(browser, {}, "/api/host/dates")
        self.assertEqual((kept.status_code, kept.json()["field"]), (400, "last_day"))
        self.assertFalse(Event.objects.get(pk=new.pk).dates_set)

    def test_only_a_new_invitation_waits_for_its_dates(self):
        self.assertTrue(Event.objects.get(pk=self.event.pk).dates_set)
        self.assertEqual(Client().get("/", {"k": CODE}).status_code, 200)
        browser = a_host()
        self.assertTrue(browser.get("/api/host").json()["links"]["dates_set"])

    def test_a_copy_of_an_unknown_invitation_is_refused(self):
        browser = entered()
        refused = (
            ({"from": "copy"}, "copy of nothing"),
            ({"from": "copy", "id": self.event.pk + 50}, "copy not in the list"),
            ({"from": "theme"}, "theme not offered"),
            ({"from": "theme", "group": "thanksgiving"}, "theme not offered"),
            ({"from": "theme", "group": "easter", "keys": []}, "theme not offered"),
            ({"from": "theme", "group": "any", "keys": []}, "theme not offered"),
            ({"from": "theme", "group": "christmas", "keys": ["ham", "turkey"]}, "dish not on the menu"),
        )
        for body, kind in refused:
            errors = io.StringIO()
            with contextlib.redirect_stderr(errors):
                answer = send(browser, body, "/api/host/invitations")
            self.assertEqual(answer.status_code, 400, body)
            self.assertEqual(errors.getvalue(), f"invitations: create refused: {kind}\n")
        self.assertEqual(Event.objects.count(), 1, "a dish that is not on the menu leaves no new invitation")
        self.assertEqual(browser.get("/api/host").status_code, 403, "nothing was selected")

    def test_a_refused_selection_leaves_one_line_with_no_id(self):
        browser = entered()
        errors = io.StringIO()
        with contextlib.redirect_stderr(errors):
            send(browser, {"id": self.event.pk + 50}, "/api/host/select")
        self.assertEqual(errors.getvalue(), "invitations: select refused: not in the list\n")

    def test_the_checklist_keeps_only_the_ticked_dishes_and_may_keep_none(self):
        browser = entered()
        kept = [key for key in every_key("christmas") if key != "ham"]
        made = send(browser, {"from": "theme", "group": "christmas", "keys": kept}, "/api/host/invitations")
        self.assertEqual(list(Event.objects.get(pk=made.json()["host"]["id"]).dishes.order_by("place").values_list("key", flat=True)), kept)
        bare = send(browser, {"from": "theme", "group": "christmas", "keys": []}, "/api/host/invitations")
        self.assertEqual(bare.status_code, 200, bare.content)
        self.assertEqual(Event.objects.get(pk=bare.json()["host"]["id"]).dishes.count(), 0)

    def test_the_list_suggests_each_themes_dishes_and_each_start_gets_a_look_that_exists(self):
        browser = entered()
        suggestions = browser.get("/api/host/invitations").json()["suggestions"]
        self.assertEqual([(start["group"], start["label"], len(start["dishes"])) for start in suggestions], [("thanksgiving", "Thanksgiving", 14), ("christmas", "Christmas", 8)])
        self.assertEqual(suggestions[1]["dishes"][0], {"key": "ham", "label": "Ham", "shared": False, "host": True})
        for start in suggestions:
            made = send(browser, {"from": "theme", "group": start["group"], "keys": []}, "/api/host/invitations")
            self.assertIn(Event.objects.get(pk=made.json()["host"]["id"]).theme, record.THEMES)

    def test_a_theme_with_no_starting_dishes_is_not_offered(self):
        browser = entered()
        starters = menu.starters
        with mock.patch("events.menu.starters", side_effect=lambda group: () if group == "christmas" else starters(group)):
            self.assertEqual([start["group"] for start in browser.get("/api/host/invitations").json()["suggestions"]], ["thanksgiving"])
            with contextlib.redirect_stderr(io.StringIO()):
                self.assertEqual(send(browser, {"from": "theme", "group": "christmas", "keys": []}, "/api/host/invitations").status_code, 400)

    def test_a_row_says_whether_its_guest_link_can_be_shared(self):
        browser, new = self.started({"from": "copy", "id": self.event.pk})
        rows = {row["id"]: row for row in self.listed(browser)}
        self.assertEqual((rows[new.pk]["ready"], rows[new.pk]["open"], rows[self.event.pk]["ready"]), (False, True, True))

    def replied(self, event, household, *, coming, headcount=0):
        Reply.objects.create(event=event, household=household, household_key=household.lower(), coming=coming, headcount=headcount)

    def test_a_row_counts_the_people_coming_and_the_households_that_cannot_come(self):
        self.replied(self.event, "Birch", coming=True, headcount=3)
        self.replied(self.event, "Cedar", coming=True, headcount=2)
        self.replied(self.event, "Dogwood", coming=False)
        self.replied(self.event, "Elm", coming=False, headcount=4)
        row = self.listed(entered())[0]
        self.assertEqual((row["people"], row["not_coming"]), (5, 2))

    def test_a_rows_people_are_the_people_at_the_table_with_the_hosts_own_household_as_replies_counts_them(self):
        self.replied(self.event, "Birch", coming=True, headcount=3)
        Event.objects.filter(pk=self.event.pk).update(host_headcount=4)
        self.assertEqual(self.listed(entered())[0]["people"], 7)

    def test_a_row_counts_the_invited_households_still_to_reply(self):
        for place, name in enumerate(("Birch", "Cedar", "Dogwood")):
            InvitedHousehold.objects.create(event=self.event, household=name, household_key=name.lower(), place=place)
        self.replied(self.event, "Birch", coming=True, headcount=3)
        # A reply from a household not on the list is no one's still to reply.
        self.replied(self.event, "Elm", coming=False)
        other = an_event(name="New Year", guest_code="later-guest-code")
        InvitedHousehold.objects.create(event=other, household="Cedar", household_key="cedar", place=0)
        rows = {row["name"]: (row["replied"], row["still_to_reply"], row["people"]) for row in self.listed(entered())}
        self.assertEqual(rows, {"Harvest Supper": (2, 2, 3), "New Year": (0, 1, 0)})

    def test_a_row_counts_only_its_own_invitations_replies(self):
        other = an_event(name="New Year", guest_code="later-guest-code")
        self.replied(self.event, "Birch", coming=True, headcount=3)
        self.replied(other, "Birch", coming=True, headcount=6)
        self.replied(other, "Cedar", coming=False)
        rows = {row["name"]: (row["people"], row["not_coming"]) for row in self.listed(entered())}
        self.assertEqual(rows, {"Harvest Supper": (3, 0), "New Year": (6, 1)})

    def test_a_row_with_no_reply_counts_nobody(self):
        row = self.listed(entered())[0]
        self.assertEqual((row["replied"], row["people"], row["not_coming"], row["no_number"], row["still_to_reply"]), (0, 0, 0, 0, 0))

    def test_a_coming_reply_with_no_number_is_a_reply_that_gave_no_number(self):
        self.replied(self.event, "Birch", coming=True)
        self.replied(self.event, "Cedar", coming=True, headcount=2)
        self.replied(self.event, "Dogwood", coming=False)
        row = self.listed(entered())[0]
        self.assertEqual((row["replied"], row["people"], row["not_coming"], row["no_number"]), (3, 2, 1, 1))

    def test_a_row_says_whom_its_invitation_is_for(self):
        Event.objects.filter(pk=self.event.pk).update(gathering="friends")
        self.assertEqual(self.listed(entered())[0]["gathering"], "friends")

    def test_the_list_asks_the_database_as_often_for_many_rows_as_for_one(self):
        browser = entered()

        def asked() -> int:
            with CaptureQueriesContext(connection) as queries:
                self.listed(browser)
            return len(queries)

        self.replied(self.event, "Birch", coming=True, headcount=3)
        one = asked()
        for number in range(5):
            more = an_event(name=f"Supper {number}", guest_code=f"code-{number}")
            self.replied(more, "Birch", coming=True, headcount=2)
            self.replied(more, "Cedar", coming=False)
        self.assertEqual(asked(), one)

    def test_each_start_names_the_look_its_new_invitation_wears(self):
        browser = entered()
        for start in browser.get("/api/host/invitations").json()["suggestions"]:
            made = send(browser, {"from": "theme", "group": start["group"], "keys": []}, "/api/host/invitations")
            self.assertEqual(start["theme"], Event.objects.get(pk=made.json()["host"]["id"]).theme)

    def test_a_guest_link_in_the_hosts_browser_changes_no_selection(self):
        later = a_supper(name="New Year", guest_code="later-guest-code")
        browser = a_host()
        selected = browser.get("/api/host").json()["id"]
        self.assertNotEqual(selected, later.pk)
        self.assertEqual(browser.get("/", {"k": "later-guest-code"}).status_code, 200)
        self.assertEqual(browser.get("/api/host").json()["id"], selected)
        self.assertEqual(browser.get("/api/invite").json()["event"]["name"], "Harvest Supper")

    def test_a_theme_start_seeds_its_starting_dishes_on_the_menu_in_its_group(self):
        browser = entered()
        made = send(browser, {"from": "theme", "group": "thanksgiving", "keys": every_key("thanksgiving")}, "/api/host/invitations")
        self.assertEqual(made.status_code, 200, made.content)
        feast = Event.objects.exclude(pk=self.event.pk).get()
        self.assertEqual(feast.theme, "thanksgiving")
        self.assertEqual(feast.name, "")
        self.assertEqual((feast.host_name, feast.place_line, feast.email_replies), ("", "", False))
        self.assertEqual(feast.town_says, "Decatur, Alabama")
        self.assertFalse(EventPicture.objects.filter(event=feast).exists())
        self.assertEqual(feast.replies.count(), 0)
        self.assertEqual(
            list(feast.dishes.order_by("place").values_list("key", "label", "host", "shared", "on_menu", "group")),
            [(starter.key, starter.label, starter.host, starter.shared, True, "thanksgiving") for starter in menu.starters("thanksgiving")],
        )
        self.assertEqual(feast.questions.count(), 6)
        self.assertEqual(made.json()["host"]["links"]["share_hold"], HOLD)
        again = send(browser, {"from": "theme", "group": "christmas", "keys": every_key("christmas")}, "/api/host/invitations")
        self.assertEqual(again.status_code, 200, again.content)
        eve = Event.objects.get(pk=again.json()["host"]["id"])
        self.assertEqual(eve.theme, "christmas-santa")
        self.assertEqual(list(eve.dishes.order_by("place").values_list("key", flat=True)), [starter.key for starter in menu.starters("christmas")])
        self.assertEqual(set(eve.dishes.values_list("group", "on_menu")), {("christmas", True)})
        self.assertEqual(eve.questions.count(), 6)
        self.assertEqual(next(row["theme"] for row in again.json()["invitations"] if row["id"] == eve.pk), "christmas-santa")

    def test_a_copy_keeps_a_hidden_dish_hidden_and_each_dish_in_its_group(self):
        Dish.objects.filter(event=self.event, key="salad").update(on_menu=False, group="christmas")
        browser = entered()
        made = send(browser, {"from": "copy", "id": self.event.pk}, "/api/host/invitations")
        copied = Dish.objects.get(event_id=made.json()["host"]["id"], key="salad")
        self.assertEqual((copied.on_menu, copied.group), (False, "christmas"))
        self.assertEqual(Dish.objects.filter(event_id=made.json()["host"]["id"], on_menu=True).count(), Dish.objects.filter(event=self.event, on_menu=True).count())

    def tried(self, browser, change, earlier=None):
        with contextlib.redirect_stderr(io.StringIO()):
            return send(browser, {"tried": earlier or {}, "change": change}, "/api/host/event/try")

    def started(self, body=None) -> tuple[Client, Event]:
        browser = entered()
        made = send(browser, body or {"from": "theme", "group": "thanksgiving", "keys": ["turkey"]}, "/api/host/invitations")
        event = Event.objects.get(pk=made.json()["host"]["id"])
        browser.defaults["HTTP_X_HOSTING_EVENT"] = str(event.pk)
        return browser, event

    def test_a_theme_start_can_be_filled_one_box_at_a_time_and_saved(self):
        browser, event = self.started()
        tried = {}
        for change in ({"place_line": "At the Alder home."}, {"name": "Harvest Two"}, {"host_name": "Ann Alder"}, {"host_household": "Alder"}):
            answer = self.tried(browser, change, tried)
            self.assertEqual(answer.status_code, 200, answer.content)
            tried |= change
        self.assertEqual(answer.json()["record"]["name"], "Harvest Two")
        self.assertEqual(Event.objects.get(pk=event.pk).name, "", "a trial saves nothing")
        with contextlib.redirect_stderr(io.StringIO()):
            saved = browser.post("/api/host/event/use", data={"changes": json.dumps(tried)})
        self.assertEqual(saved.status_code, 200, saved.content)
        self.assertEqual(Event.objects.get(pk=event.pk).host_household, "Alder")

    def test_a_box_that_is_named_and_empty_is_still_refused_in_a_trial(self):
        browser, _ = self.started()
        for change, field in (({"name": ""}, "name"), ({"host_household": "   "}, "host_household"), ({"host_household": "!!!"}, "host_household")):
            answer = self.tried(browser, change)
            self.assertEqual((answer.status_code, answer.json()["field"]), (400, field), change)

    def test_a_box_too_long_is_refused_in_a_trial_when_another_box_is_named(self):
        browser, _ = self.started()
        answer = self.tried(browser, {"name": "Short"}, {"place_line": "x" * 201})
        self.assertEqual((answer.status_code, answer.json()["field"]), (400, "place_line"))

    def test_saving_a_theme_start_needs_all_four_boxes(self):
        browser, event = self.started()
        with contextlib.redirect_stderr(io.StringIO()):
            named = send(browser, {"name": "Only A Name"}, "/api/host/event")
            used = browser.post("/api/host/event/use", data={"changes": json.dumps({"name": "Only A Name"})})
        self.assertEqual((named.status_code, named.json()["field"]), (400, "place_line"))
        self.assertEqual(used.status_code, 400)
        self.assertEqual(Event.objects.get(pk=event.pk).name, "")

    def test_on_a_copy_the_place_can_be_tried_before_the_name(self):
        browser, _ = self.started({"from": "copy", "id": self.event.pk})
        answer = self.tried(browser, {"place_line": "At the new barn."})
        self.assertEqual(answer.status_code, 200, answer.content)
        self.assertEqual(answer.json()["record"]["place_line"], "At the new barn.")

    def test_leaving_host_mode_forgets_the_chosen_invitation(self):
        browser = a_host()
        left = send(browser, {}, "/api/host/leave")
        self.assertEqual(left.status_code, 200)
        self.assertEqual(browser.cookies["hosting-event"].value, "")
        self.assertEqual(browser.get("/api/host/invitations").status_code, 403)
