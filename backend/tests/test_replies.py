"""A household's reply: what it needs, who may change it, and who gets a dish."""

import datetime
import io
import json
import threading

from django.core.management import call_command
from django.core.management.base import CommandError
from django.db import connection
from django.http import HttpResponse
from django.test import Client, SimpleTestCase, TransactionTestCase, override_settings

from events import menu, names
from events.models import Dish, Event, Reply

from .test_access import CODE, AtAKnownTime, a_supper

YES = {"coming": True, "household": "Birch", "headcount": 2, "names": "Karl and Ute", "dishes": ["salad"]}


def a_guest() -> Client:
    """A browser that opened the guest link."""
    browser = Client()
    browser.get("/", {"k": CODE})
    return browser


def send(browser: Client, body, path="/api/reply", **more):
    """Send what a page sends. A reply or answers go with the mark of the questions as they are now, as from a
    page that was just opened; a test of an older page gives its own. A guest's page names its invitation too."""
    now = browser.get("/api/invite")
    shown = now.json() if now.status_code == 200 else None
    if shown and isinstance(body, dict) and "stamp" not in body and path in ("/api/reply", "/api/answers", "/api/host/reply", "/api/host/practice"):
        body = {**body, "stamp": shown["stamp"]}
    if shown and shown["hosting"] is None:
        more["headers"] = {"X-Hosting-Event": str(shown["invitation"]), **more.get("headers", {})}
    return browser.post(path, data=json.dumps(body), content_type="application/json", **more)


class NameKeyTest(SimpleTestCase):
    def test_spellings_of_one_household_match(self):
        self.assertEqual({names.key(name) for name in ("Schröder", "Schroeder", "schroder", "SCHRODER")}, {"schroder"})

    def test_punctuation_and_spaces_are_ignored(self):
        self.assertEqual(names.key(" O'Neil-Smith "), names.key("oneilsmith"))

    def test_different_households_differ(self):
        self.assertNotEqual(names.key("Birch"), names.key("Burch"))

    def test_a_name_with_no_letter_has_no_key(self):
        self.assertEqual(names.key(" - ' "), "")


@override_settings(INVITE_CODE=CODE)
class ReplyTest(AtAKnownTime):
    def setUp(self):
        super().setUp()
        self.event = a_supper()
        self.guest = a_guest()

    def refused(self, body, status=400):
        answer = send(self.guest, body)
        self.assertEqual(answer.status_code, status, answer.content)
        return answer.json()["error"]

    # --- what a reply needs ---

    def test_a_no_needs_only_a_last_name(self):
        answer = send(self.guest, {"coming": False, "household": "Birch"})
        self.assertEqual(answer.status_code, 200)
        self.assertEqual(answer.json()["reply"], {"household": "Birch", "coming": False, "headcount": 0, "names": None, "dishes": [], "other_detail": None, "food_note": None, "answers": {}})

    def test_a_no_drops_anything_else_sent(self):
        reply = send(self.guest, {**YES, "coming": False, "food_note": "No nuts"}).json()["reply"]
        self.assertEqual((reply["headcount"], reply["names"], reply["dishes"], reply["food_note"]), (0, None, [], None))

    def test_a_last_name_is_required_and_has_a_limit(self):
        for name in ("", "   ", " - "):
            self.assertEqual(self.refused({"coming": False, "household": name}), "Please type your last name.")
        self.assertEqual(self.refused({"coming": False, "household": "x" * 61}), "A last name can have at most 60 characters.")
        self.assertEqual(send(self.guest, {"coming": False, "household": "x" * 60}).status_code, 200)
        # One letter that folds to three: sixty of them are within the limit as typed, and over it as a key.
        self.assertEqual(self.refused({"coming": False, "household": "\ufb03" * 60}), "A last name can have at most 60 characters.")
        self.assertEqual(send(a_guest(), {"coming": False, "household": "\ufb03" * 20}).status_code, 200)

    def test_a_body_that_is_not_a_reply_is_refused_in_plain_words(self):
        for body in ([], "yes", 7, None, {**YES, "coming": "yes"}, {**YES, "headcount": "2"}, {**YES, "headcount": 2.5}, {**YES, "headcount": True}):
            self.assertEqual(self.refused(body), "The reply was not understood. Please reload the page, then try again.", body)
        self.assertEqual(Reply.objects.count(), 0)

    def test_a_reply_with_too_little_in_it_says_what_is_missing(self):
        # Each box may be left out of what is sent, because the host can switch its question off. The settings say what must be there.
        self.assertEqual(self.refused({"household": "Birch"}), "Please choose Yes or No.")
        self.assertEqual(self.refused({}), "Please type your last name.")
        self.assertEqual(Reply.objects.count(), 0)

    def test_a_yes_needs_a_headcount_from_one_to_ninety_nine(self):
        for count in (None, 0, -1):
            self.assertEqual(self.refused({**YES, "headcount": count}), "Please type how many are coming, as a number.")
        self.assertEqual(self.refused({**YES, "headcount": 100}), "Please type a number of people from 1 to 99.")

    def test_a_yes_needs_the_names_of_who_is_coming(self):
        self.assertEqual(self.refused({**YES, "names": "  "}), "Please type who is coming.")

    def test_a_yes_needs_at_least_one_dish(self):
        self.assertEqual(self.refused({**YES, "dishes": []}), "Please pick what your family is bringing.")

    def test_a_dish_that_is_not_on_the_menu_means_the_menu_changed(self):
        answer = send(self.guest, {**YES, "dishes": ["salad", "moon pie"]})
        self.assertEqual((answer.status_code, answer.json()["error"]), (409, "The list of dishes has just changed. Please pick again."))
        self.assertEqual([dish["key"] for dish in answer.json()["dishes"]], ["roast chicken", "gravy", "mashed potatoes", "salad", "rolls", "pumpkin pie", "dessert", "drinks", "other"])

    def test_several_dishes_are_kept_once_each_in_the_menus_order(self):
        reply = send(self.guest, {**YES, "dishes": ["other", "rolls", "salad", "rolls"], "other_detail": " Glazed ham "}).json()["reply"]
        self.assertEqual((reply["dishes"], reply["other_detail"]), (["salad", "rolls", "other"], "Glazed ham"))

    def test_what_other_is_is_kept_only_with_other(self):
        self.assertIsNone(send(self.guest, {**YES, "other_detail": "Glazed ham"}).json()["reply"]["other_detail"])

    def test_long_text_is_refused(self):
        self.assertEqual(self.refused({**YES, "names": "x" * 201}), "The names can have at most 200 characters.")
        self.assertEqual(self.refused({**YES, "dishes": ["other"], "other_detail": "x" * 101}), "What you are bringing can have at most 100 characters.")
        self.assertEqual(self.refused({**YES, "food_note": "x" * 501}), "The note for the cook can have at most 500 characters.")

    def test_a_refusal_names_the_question_it_is_about_so_that_the_form_can_go_back_to_it(self):
        def field(body, browser=None):
            return send(browser or a_guest(), body).json().get("field")

        self.assertEqual(field({"household": "Birch"}), "coming")
        self.assertEqual(field({"coming": False, "household": " "}), "household")
        self.assertEqual(field({**YES, "headcount": 123}), "headcount")
        self.assertEqual(field({**YES, "headcount": 0}), "headcount")
        self.assertEqual(field({**YES, "names": "  "}), "names")
        self.assertEqual(field({**YES, "dishes": []}), "dishes")
        self.assertEqual(field({**YES, "dishes": ["other"], "other_detail": "x" * 101}), "dishes")
        self.assertEqual(field({**YES, "food_note": "x" * 501}), "food_note")
        # Something changed under the guest: a dish another family took, the menu, a family that replied.
        send(self.guest, YES)
        self.assertEqual(field({**YES, "household": "Cedar"}), "dishes")
        self.assertEqual(field({**YES, "household": "Cedar", "dishes": ["moon pie"]}), "dishes")
        self.assertEqual(field({**YES, "dishes": ["rolls"]}), "household")
        # A reply that is not understood is about no one question.
        self.assertIsNone(field({**YES, "headcount": "2"}))

    def test_a_blank_note_for_the_cook_is_no_note(self):
        self.assertIsNone(send(self.guest, {**YES, "food_note": "   "}).json()["reply"]["food_note"])

    def test_a_saved_reply_answers_with_the_event_as_it_is_now(self):
        # The guest's page holds the old day; the host moves the event three days on before the guest replies.
        Event.objects.filter(pk=self.event.pk).update(starts_at=datetime.datetime(2031, 10, 6, 23, 0, tzinfo=datetime.UTC), last_day=datetime.date(2031, 10, 7))
        answer = send(self.guest, {"coming": False, "household": "Rowan"}).json()
        self.assertEqual(answer["event"]["when_line"], "Monday, October 6, 2031, at 6 pm Central")
        self.assertIn("dates=20311006T230000Z", answer["calendar"]["google"])
        now = self.guest.get("/api/invite").json()
        self.assertEqual((answer["event"], answer["calendar"]), (now["event"], now["calendar"]))

    # --- who may change a reply ---

    def test_the_browser_that_replied_can_change_its_reply_and_sees_it_on_a_return_visit(self):
        send(self.guest, YES)
        changed = send(self.guest, {**YES, "household": "birch", "headcount": 3, "dishes": ["rolls"]})
        self.assertEqual((changed.status_code, changed.json()["reply"]["headcount"], changed.json()["reply"]["dishes"]), (200, 3, ["rolls"]))
        self.assertEqual(Reply.objects.count(), 1)
        self.assertEqual(self.guest.get("/api/invite").json()["reply"]["headcount"], 3)

    def test_another_browser_cannot_change_or_read_a_households_reply(self):
        send(self.guest, {**YES, "food_note": "No nuts"})
        other = a_guest()
        self.assertIsNone(other.get("/api/invite").json()["reply"])
        answer = send(other, {**YES, "household": "BIRCH", "headcount": 9})
        self.assertEqual(answer.status_code, 409)
        self.assertEqual(answer.json()["error"], "The Birch family has already replied. To change that reply, use the phone or computer that sent it, or ask Ann Alder.")
        # The page asks whether this is that household: with the names every guest sees on the table, and the
        # host's name. A guest gets no key of the reply.
        self.assertEqual(answer.json()["taken"], {"household": "Birch", "names": "Karl and Ute", "host": "Ann Alder", "key": None})
        self.assertEqual(Reply.objects.get().headcount, 2)
        self.assertNotIn("No nuts", json.dumps(other.get("/api/invite").json()))

    # The host, 2026-10-23: "I invited two sets of [one surname], how would I know which said yes?"
    def test_a_household_not_on_the_table_is_asked_about_with_no_names(self):
        send(self.guest, {"coming": False, "household": "Birch"})
        answer = send(a_guest(), {**YES, "household": "birch"})
        self.assertEqual((answer.status_code, answer.json()["taken"]), (409, {"household": "Birch", "names": None, "host": "Ann Alder", "key": None}))

    def test_another_household_of_one_last_name_replies_with_its_first_names_as_its_own(self):
        send(self.guest, YES)
        other = a_guest()
        saved = send(other, {**YES, "household": "Birch (Tom and Ann)", "names": "Tom and Ann", "dishes": ["rolls"]})
        self.assertEqual((saved.status_code, saved.json()["reply"]["household"]), (200, "Birch (Tom and Ann)"))
        self.assertEqual(sorted(Reply.objects.values_list("household", flat=True)), ["Birch", "Birch (Tom and Ann)"])
        self.assertEqual([seat["household"] for seat in saved.json()["table"] if not seat["host"]], ["Birch", "Birch (Tom and Ann)"])
        # Each browser holds its own.
        self.assertEqual(other.get("/api/invite").json()["reply"]["household"], "Birch (Tom and Ann)")
        self.assertEqual(self.guest.get("/api/invite").json()["reply"]["household"], "Birch")

    def test_a_forged_mark_of_a_household_is_refused(self):
        send(self.guest, YES)
        other = a_guest()
        other.cookies["household"] = f"{self.event.pk}:birch"
        self.assertEqual(send(other, {**YES, "headcount": 9}).status_code, 409)
        self.assertIsNone(other.get("/api/invite").json()["reply"])

    def winter(self):
        """A second invitation, and this browser's reply to the first one."""
        send(self.guest, YES)
        return a_supper(name="Winter Tea", guest_code="winter-tea-code")

    def opens(self, browser, code):
        self.assertEqual(browser.get("/", {"k": code}).status_code, 200)
        return browser.get("/api/invite").json()

    def test_a_family_that_replies_to_two_invitations_on_one_phone_keeps_both_replies(self):
        self.winter()
        self.assertIsNone(self.opens(self.guest, "winter-tea-code")["reply"])
        self.assertEqual(send(self.guest, {**YES, "headcount": 4}).status_code, 200)
        # Back at the first invitation: its reply is this phone's, and this phone can change it.
        back = self.opens(self.guest, CODE)
        self.assertEqual((back["reply"]["household"], back["reply"]["headcount"]), ("Birch", 2))
        self.assertEqual(send(self.guest, {**YES, "headcount": 3}).status_code, 200)
        # And the second's too, with its own number.
        self.assertEqual(self.opens(self.guest, "winter-tea-code")["reply"]["headcount"], 4)
        self.assertEqual(sorted(Reply.objects.values_list("event__name", "headcount")), [("Harvest Supper", 3), ("Winter Tea", 4)])

    def old_cookie(self, browser, value):
        """A `household` cookie as a guest's phone holds it from the release before: one, naming its event."""
        made = HttpResponse()
        made.set_signed_cookie("household", value, salt="access.household")
        browser.cookies["household"] = made.cookies["household"].value

    def test_a_cookie_from_before_still_finds_its_reply_and_a_second_reply_does_not_lose_it(self):
        first = Event.objects.get()
        send(self.guest, YES)
        phone = a_guest()
        self.old_cookie(phone, f"{first.pk}:birch")
        self.assertEqual(phone.get("/api/invite").json()["reply"]["household"], "Birch")
        a_supper(name="Winter Tea", guest_code="winter-tea-code")
        self.assertIsNone(self.opens(phone, "winter-tea-code")["reply"])
        self.assertEqual(send(phone, {**YES, "headcount": 4}).status_code, 200)
        self.assertEqual(self.opens(phone, CODE)["reply"]["headcount"], 2)
        self.assertEqual(send(phone, {**YES, "headcount": 3}).status_code, 200)
        self.assertEqual(Reply.objects.get(event=first).headcount, 3)

    def test_a_cookie_from_before_names_only_its_own_event(self):
        first = Event.objects.get()
        winter = self.winter()
        phone = a_guest()
        self.old_cookie(phone, f"{winter.pk}:birch")
        self.assertIsNone(phone.get("/api/invite").json()["reply"])
        self.assertEqual(send(phone, YES).status_code, 409)
        self.assertEqual(Reply.objects.get(event=first).names, YES["names"])

    def test_the_cookie_of_one_invitation_does_not_open_a_reply_of_another(self):
        first = Event.objects.get()
        winter = self.winter()
        Reply.objects.create(event=winter, household="Birch", household_key="birch", coming=True, headcount=9)
        self.guest.cookies[f"household-{winter.pk}"] = self.guest.cookies[f"household-{first.pk}"].value
        self.assertIsNone(self.opens(self.guest, "winter-tea-code")["reply"])

    def test_each_invitation_has_a_cookie_of_its_own_and_the_longest_name_fits_the_browsers_limit(self):
        first = Event.objects.get()
        winter = a_supper(name="Winter Tea", guest_code="winter-tea-code")
        # The name that makes the largest cookie that is usual: each letter is kept, and is three bytes, each quoted.
        longest = "\u9f8d" * 60
        self.assertEqual(send(self.guest, {**YES, "household": longest}).status_code, 200)
        self.opens(self.guest, "winter-tea-code")
        self.assertEqual(send(self.guest, {**YES, "household": longest}).status_code, 200)
        cookies = {name: morsel.OutputString() for name, morsel in self.guest.cookies.items() if name.startswith("household")}
        self.assertEqual(sorted(cookies), sorted([f"household-{first.pk}", f"household-{winter.pk}"]))
        self.assertLess(max(len(cookie) for cookie in cookies.values()), 4096)
        self.assertEqual(self.guest.get("/api/invite").json()["reply"]["household"], longest)
        self.assertEqual(self.opens(self.guest, CODE)["reply"]["household"], longest)

    def test_the_mark_of_one_event_does_not_open_a_reply_of_another(self):
        send(self.guest, YES)
        a_supper(name="Winter Tea", guest_code="winter-tea-code")
        other = Client()
        other.get("/", {"k": "winter-tea-code"})
        send(other, YES)
        # This browser's reply belongs to the first event. The second event's link does not carry it over.
        self.guest.get("/", {"k": "winter-tea-code"})
        self.assertIsNone(self.guest.get("/api/invite").json()["reply"])
        self.assertEqual(send(self.guest, YES).status_code, 409)

    def test_a_change_must_come_from_this_sites_own_page(self):
        self.assertEqual(send(self.guest, YES, headers={"Origin": "https://elsewhere.example"}).status_code, 403)
        self.assertEqual(Reply.objects.count(), 0)
        self.assertEqual(send(self.guest, YES, headers={"Origin": "http://testserver"}).status_code, 200)

    def test_without_the_link_nothing_is_saved(self):
        self.assertEqual(send(Client(), YES).status_code, 403)
        self.assertEqual(send(Client(), {"answers": {}}, "/api/answers").status_code, 403)
        self.assertEqual(Reply.objects.count(), 0)

    # --- the dishes and the dinner table ---

    def test_the_form_gets_the_whole_menu_in_the_hosts_order_with_the_hosts_own_marked_and_other_last(self):
        self.assertEqual(
            self.guest.get("/api/invite").json()["dishes"],
            [
                {"key": "roast chicken", "label": "Roast chicken", "shared": False, "host": True},
                {"key": "gravy", "label": "Gravy", "shared": False, "host": True},
                {"key": "mashed potatoes", "label": "Mashed potatoes", "shared": False, "host": False},
                {"key": "salad", "label": "Salad", "shared": False, "host": False},
                {"key": "rolls", "label": "Rolls and butter", "shared": False, "host": False},
                {"key": "pumpkin pie", "label": "Pumpkin pie", "shared": False, "host": False},
                {"key": "dessert", "label": "Another dessert", "shared": True, "host": False},
                {"key": "drinks", "label": "Drinks", "shared": True, "host": False},
                {"key": "other", "label": "Other", "shared": True, "host": False},
            ],
        )

    def test_each_household_sees_what_the_others_bring_and_never_a_note(self):
        saved = send(self.guest, {**YES, "dishes": ["salad", "other"], "other_detail": "Glazed ham", "food_note": "No nuts"}).json()
        table = a_guest().get("/api/invite").json()["table"]
        self.assertEqual(
            table,
            [
                {"household": "Alder", "host": True, "yours": False, "number": None, "names": None, "dishes": [{"key": "roast chicken", "label": "Roast chicken", "drawing": "covered dish"}, {"key": "gravy", "label": "Gravy", "drawing": "covered dish"}]},
                {"household": "Birch", "host": False, "yours": False, "number": 0, "names": "Karl and Ute", "dishes": [{"key": "salad", "label": "Salad", "drawing": "salad"}, {"key": "other", "label": "Glazed ham", "drawing": "covered dish"}]},
            ],
        )
        # The household that replied sees the same table, with its own seat marked: at once, and on a return visit.
        own = [table[0], {**table[1], "yours": True}]
        self.assertEqual(saved["table"], own)
        self.assertEqual(self.guest.get("/api/invite").json()["table"], own)

    def test_other_with_nothing_typed_is_on_the_table_as_other(self):
        table = send(self.guest, {**YES, "dishes": ["other"]}).json()["table"]
        self.assertEqual(table[1]["dishes"], [{"key": "other", "label": "Other", "drawing": "covered dish"}])

    def test_a_no_is_not_on_the_table(self):
        table = send(self.guest, {"coming": False, "household": "Birch"}).json()["table"]
        self.assertEqual([seat["household"] for seat in table], ["Alder"])

    def test_a_dish_goes_to_the_first_household_that_picks_it(self):
        send(self.guest, YES)
        late = send(a_guest(), {**YES, "household": "Cedar"})
        self.assertEqual((late.status_code, late.json()["error"]), (409, "Salad is already taken by the Birch family. Please pick something else."))
        self.assertEqual([(seat["household"], seat["yours"]) for seat in late.json()["table"]], [("Alder", False), ("Birch", False)])
        self.assertEqual(Reply.objects.count(), 1)

    def test_a_household_that_changes_its_dish_or_is_not_coming_frees_the_dish(self):
        send(self.guest, YES)
        send(self.guest, {**YES, "dishes": ["rolls"]})
        self.assertEqual(send(a_guest(), {**YES, "household": "Cedar"}).status_code, 200)
        send(self.guest, {"coming": False, "household": "Birch"})
        self.assertEqual(send(a_guest(), {**YES, "household": "Maple", "dishes": ["rolls"]}).status_code, 200)

    def test_a_dish_that_several_may_bring_stays_open(self):
        for household in ("Birch", "Cedar", "Maple"):
            self.assertEqual(send(a_guest(), {**YES, "household": household, "dishes": ["dessert", "other"]}).status_code, 200)

    def test_a_dish_that_only_the_host_brings_is_not_a_guests_to_pick(self):
        self.assertEqual(self.refused({**YES, "dishes": ["gravy"]}, 409), "Gravy is already taken by the Alder family. Please pick something else.")

    def test_a_dish_the_host_shares_is_open_to_guests(self):
        Dish.objects.filter(key="gravy").update(shared=True)
        self.assertIn("gravy", [dish["key"] for dish in menu.for_guests(self.event)])
        self.assertEqual(send(self.guest, {**YES, "dishes": ["gravy"]}).status_code, 200)

    # --- the command that removes a reply ---

    def test_a_reply_is_removed_by_its_name_and_its_dish_is_free_again(self):
        send(self.guest, {**YES, "household": "Zztest"})
        said = io.StringIO()
        call_command("remove_reply", "zztest", stdout=said)
        self.assertEqual(said.getvalue(), f"Event {Event.objects.get().pk}: Harvest Supper.\nRemoved the reply of the Zztest household from Harvest Supper.\n")
        self.assertEqual(Reply.objects.count(), 0)
        self.assertEqual(send(a_guest(), {**YES, "household": "Cedar"}).status_code, 200)
        with self.assertRaises(CommandError):
            call_command("remove_reply", "Zztest", stdout=said)

    def test_with_a_blank_draft_beside_it_the_command_removes_nothing_until_it_is_told_which(self):
        send(self.guest, {**YES, "household": "Zztest"})
        draft = a_supper(name="", guest_code="draft-code", starts_at=datetime.datetime(2031, 7, 1, 18, 0, tzinfo=datetime.UTC), reply_by=datetime.date(2031, 6, 20), last_day=datetime.date(2031, 7, 2))
        supper = Event.objects.exclude(pk=draft.pk).get()
        with self.assertRaisesMessage(CommandError, f"This site has 2 events, so nothing was removed. Name one with --event <id>. The ids: {draft.pk} (no name yet), {supper.pk} (Harvest Supper)."):
            call_command("remove_reply", "Zztest", stdout=io.StringIO())
        self.assertEqual(Reply.objects.count(), 1)
        with self.assertRaisesMessage(CommandError, " has no reply from a household named Zztest."):
            call_command("remove_reply", "Zztest", "--event", str(draft.pk), stdout=io.StringIO())
        self.assertEqual(Reply.objects.count(), 1)
        call_command("remove_reply", "Zztest", "--event", str(supper.pk), stdout=io.StringIO())
        self.assertEqual(Reply.objects.count(), 0)

    def test_with_one_event_closed_and_one_open_the_command_does_not_pick_the_open_one(self):
        winter = a_supper(name="Winter Tea", guest_code="winter-tea-code")
        Reply.objects.create(event=winter, household="Birch", household_key="birch", coming=True, headcount=2)
        Event.objects.exclude(pk=winter.pk).update(last_day=datetime.date(2020, 1, 1))
        with self.assertRaisesMessage(CommandError, "This site has 2 events, so nothing was removed."):
            call_command("remove_reply", "Birch", stdout=io.StringIO())
        self.assertEqual(Reply.objects.count(), 1)

    def test_the_command_says_which_event_before_it_finds_no_reply_and_when_an_id_is_unknown(self):
        supper = Event.objects.get()
        with self.assertRaisesMessage(CommandError, "No event has the id"):
            call_command("remove_reply", "Zztest", "--event", str(supper.pk + 50), stdout=io.StringIO())
        said = io.StringIO()
        with self.assertRaisesMessage(CommandError, "Harvest Supper has no reply from a household named Zztest."):
            call_command("remove_reply", "Zztest", stdout=said)
        self.assertEqual(said.getvalue(), f"Event {supper.pk}: Harvest Supper.\n")


@override_settings(INVITE_CODE=CODE)
class ManyAtOnceTest(TransactionTestCase):
    """Real transactions on the real database: the dish check and the save are one step."""

    def test_only_one_household_gets_a_dish_when_many_ask_in_the_same_instant(self):
        # No clock is set here (the threads would not see it): the event is far in the future, so it is open.
        a_supper(starts_at=datetime.datetime(2999, 10, 3, 23, 0, tzinfo=datetime.UTC), reply_by=datetime.date(2999, 9, 20), last_day=datetime.date(2999, 10, 4))
        results = {}
        ready = threading.Barrier(8)

        def ask(number):
            try:
                browser = a_guest()
                ready.wait(timeout=10)
                results[number] = send(browser, {**YES, "household": f"House{number}"}).status_code
            finally:
                connection.close()

        threads = [threading.Thread(target=ask, args=(number,)) for number in range(8)]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join(timeout=30)
        self.assertEqual(sorted(results.values()), [200] + [409] * 7)
        self.assertEqual(Dish.objects.get(key="salad").replies.count(), 1)
        self.assertEqual(Reply.objects.count(), 1)


class StartingMenusTest(AtAKnownTime):
    def test_this_thanksgiving_starts_with_eleven_dishes_for_guests_and_the_hosts_four(self):
        call_command("loaddata", "thanksgiving_dinner", verbosity=0)
        event = Event.objects.get()
        self.assertEqual(event.name, "Thanksgiving")
        # Fixture omits the secret; stamp_guest_code after loaddata (see README) sets it from INVITE_CODE.
        self.assertIsNone(event.guest_code)
        # The form's list is the whole menu: eleven that a guest may pick, with "Other", and the host's four.
        self.assertEqual([dish["host"] for dish in menu.for_guests(event)].count(False), 11)
        self.assertEqual([dish["label"] for dish in menu.for_guests(event) if dish["host"]], ["Turkey", "Stuffing", "Cranberries", "Gravy"])
        self.assertEqual([dish.label for dish in menu.of(event) if dish.host], ["Turkey", "Stuffing", "Cranberries", "Gravy"])
        self.assertEqual(event.questions.count(), 6)

    def test_the_made_up_event_of_the_browser_tests_loads_with_its_menu_and_questions(self):
        call_command("loaddata", "harvest_supper", verbosity=0)
        event = Event.objects.get()
        self.assertEqual((event.dishes.count(), event.questions.count(), event.guest_code), (8, 6, "made-up-code-for-the-browser-tests"))
