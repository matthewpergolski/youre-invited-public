"""Host mode: who gets in, what the host sees, and what the host can change."""

import datetime
import json
import re
import threading
from unittest import mock

from django.db import connection
from django.test import Client, TransactionTestCase, override_settings

from events import invited, version
from events.models import Dish, Event, InvitedHousehold, Question, Reply

from .test_access import CODE, LOCKED, OPENS_NOTHING, AtAKnownTime, a_supper
from .test_replies import YES, a_guest, send
from .test_route_rules import routes

HOST = "made-up-host-code"
HOST_ROUTES = tuple((method, path) for method, path, _ in routes() if path.startswith("/api/host"))


def holds_number(node, number: int) -> bool:
    """Whether a JSON answer holds the number anywhere: as a value, in a key, or as a word in a text ("147" is another
    number)."""
    if isinstance(node, dict):
        return any(holds_number(name, number) or holds_number(child, number) for name, child in node.items())
    if isinstance(node, list):
        return any(holds_number(child, number) for child in node)
    if isinstance(node, str):
        return re.search(rf"(?<!\w){number}(?!\w)", node) is not None
    return node == number


def a_number_none_holds(*answers) -> int:
    """A number of people for the host that none of these answers holds yet. The database gives the ids, and an id or a
    step of a path such as /api/calendar/47/ can equal any number."""
    return next(number for number in range(47, 100) if not any(holds_number(answer, number) for answer in answers))


def choose(browser: Client, pk: int):
    """Select one invitation, as a tap on its row does. The page then loads again, and its tab names that invitation."""
    answer = send(browser, {"id": pk}, "/api/host/select")
    browser.defaults["HTTP_X_HOSTING_EVENT"] = str(pk)
    return answer


def a_host() -> Client:
    browser = Client()
    browser.get("/", {"host": HOST})
    opened = [row for row in browser.get("/api/host/invitations").json()["invitations"] if row["open"]]
    choose(browser, opened[0]["id"])
    return browser


@override_settings(INVITE_CODE=CODE, HOST_CODE=HOST)
class HostModeTest(AtAKnownTime):
    def setUp(self):
        super().setUp()
        self.event = a_supper()
        self.host = a_host()

    def view(self):
        return self.host.get("/api/host").json()

    def listed(self):
        return [(row["household"], row["invited"], row["reply"] and ("coming" if row["reply"]["coming"] else "not coming")) for row in self.view()["households"]]

    def invite(self, **change):
        return send(self.host, change, "/api/host/invited")

    # --- who gets in ---

    def test_the_host_link_opens_the_page_marks_the_browser_and_leaves_no_code_in_the_address(self):
        first = Client().get("/", {"host": HOST})
        self.assertEqual((first.status_code, first["Location"]), (302, "/"))
        cookie = first.cookies["hosting"]
        self.assertTrue(cookie["httponly"])
        self.assertEqual(cookie["samesite"], "Lax")
        page = self.host.get("/")
        self.assertEqual(page.status_code, 200)
        self.assertNotContains(page, HOST)
        self.assertTrue(self.host.get("/api/invite").json()["host"])

    def test_a_wrong_host_code_gets_the_page_of_a_link_that_opens_nothing_and_no_cookie(self):
        for codes in ({"host": HOST + "x"}, {"host": ""}, {"host": [HOST, "other"]}, {"host": CODE}):
            answer = Client().get("/", codes)
            self.assertEqual(answer.status_code, 403, codes)
            self.assertContains(answer, OPENS_NOTHING, status_code=403)
            self.assertNotIn("host", answer.cookies)

    def test_a_new_host_code_ends_the_host_mode_of_every_browser_that_came_by_the_old_one(self):
        self.assertEqual(self.host.get("/api/host").status_code, 200)
        with override_settings(HOST_CODE="another-host-code"):
            self.assertEqual(self.host.get("/api/host").status_code, 403)
            self.assertEqual(send(self.host, {"key": "birch"}, "/api/host/delete").status_code, 403)
            self.assertFalse(Client().get("/", {"host": HOST}).has_header("Location"))
        # The same for a guest, by a new code on the event. The site setting is not that switch.
        guest = a_guest()
        self.assertEqual(guest.get("/api/invite").status_code, 200)
        Event.objects.filter(pk=self.event.pk).update(guest_code="another-guest-code")
        self.assertEqual(guest.get("/api/invite").status_code, 403)
        self.assertEqual(guest.get("/").status_code, 403)
        self.assertEqual(Client().get("/", {"k": CODE}).status_code, 403)
        self.assertEqual(Client().get("/", {"k": "another-guest-code"}).status_code, 200)

    def test_a_link_with_both_codes_is_neither_link(self):
        for codes in ({"host": HOST, "k": CODE}, {"host": HOST, "k": "wrong"}, {"host": "wrong", "k": CODE}):
            answer = Client().get("/", codes)
            self.assertEqual(answer.status_code, 403, codes)
            self.assertEqual(sorted(answer.cookies), [])

    def test_a_forged_host_cookie_is_refused(self):
        forged = a_guest()
        forged.cookies["host"] = "host"
        self.assertEqual(forged.get("/api/host").status_code, 403)
        self.assertFalse(forged.get("/api/invite").json()["host"])

    def test_a_guest_and_a_stranger_are_refused_on_every_host_address_in_the_same_words(self):
        for browser in (a_guest(), Client()):
            for how, path in HOST_ROUTES:
                answer = browser.get(path) if how == "GET" else send(browser, {**YES, "key": "salad", "add": "Birch", "change": "remove"}, path)
                self.assertEqual((answer.status_code, answer.json()), (403, {"error": LOCKED}), path)
        self.assertEqual((Reply.objects.count(), InvitedHousehold.objects.count(), Dish.objects.count()), (0, 0, 8))

    def test_who_may_call_is_checked_before_what_was_sent_is_read(self):
        # A body that no route understands gets the locked answer too: a stranger learns nothing from it.
        for browser in (a_guest(), Client()):
            for how, path in HOST_ROUTES:
                if how == "POST":
                    for body in ({}, [], "x"):
                        self.assertEqual(send(browser, body, path).status_code, 403, (path, body))
        for path in ("/api/reply", "/api/answers"):
            self.assertEqual(send(Client(), {}, path).status_code, 403)
        # The host's own bad body is told that it was not understood.
        self.assertEqual(send(self.host, {}, "/api/host/reply").status_code, 400)

    def test_a_guest_is_not_told_that_it_is_the_host(self):
        self.assertFalse(a_guest().get("/api/invite").json()["host"])

    @override_settings(HOST_CODE="")
    def test_a_site_with_no_host_code_has_no_host_mode(self):
        self.assertEqual(Client().get("/", {"host": ""}).status_code, 403)
        # Not even for a browser that was the host's before the code was taken away.
        self.assertEqual(self.host.get("/api/host").status_code, 403)

    def test_leaving_host_mode_removes_the_cookie(self):
        left = send(self.host, {}, "/api/host/leave")
        self.assertEqual((left.status_code, left.json(), left.cookies["host"].value), (200, {"left": True}, ""))
        self.assertEqual(self.host.get("/api/host").status_code, 403)

    def test_a_change_must_come_from_this_sites_own_page(self):
        elsewhere = {"headers": {"Origin": "https://elsewhere.example"}}
        self.assertEqual(send(self.host, YES, "/api/host/reply", **elsewhere).status_code, 403)
        self.assertEqual(send(self.host, {"add": "Birch"}, "/api/host/invited", **elsewhere).status_code, 403)
        self.assertEqual(send(self.host, {"headcount": 4}, "/api/host/own", **elsewhere).status_code, 403)
        self.assertEqual(send(self.host, YES, "/api/host/practice", **elsewhere).status_code, 403)
        self.assertEqual(send(self.host, {"change": "add", "label": "Apple pie"}, "/api/host/menu", **elsewhere).status_code, 403)
        self.assertEqual(send(self.host, {"change": "add", "words": "A pet?", "kind": "yes_no", "choices": []}, "/api/host/questions", **elsewhere).status_code, 403)
        self.assertEqual(send(self.host, {}, "/api/host/leave", **elsewhere).status_code, 403)
        self.assertEqual((Reply.objects.count(), InvitedHousehold.objects.count()), (0, 0))
        view = self.host.get("/api/host")
        self.assertEqual((view.status_code, view.json()["own"]["headcount"], len(view.json()["menu"]), len(view.json()["questions"])), (200, None, 9, 6))

    # --- what the host sees ---

    def test_only_the_host_sees_notes_for_the_cook_and_the_links(self):
        send(a_guest(), {**YES, "food_note": "No nuts"})
        view = self.view()
        self.assertEqual(view["households"][0]["reply"]["food_note"], "No nuts")
        self.assertEqual(view["links"], {"guest": f"http://testserver/?k={CODE}", "host": "", "admin": f"http://testserver/?host={HOST}", "numbers": None, "other": None, "share_hold": None, "dates_set": True, "reminder_hold": None})
        seen = json.dumps(a_guest().get("/api/invite").json())
        for secret in ("No nuts", CODE, HOST):
            self.assertNotIn(secret, seen)

    def test_the_message_to_send_says_what_where_when_and_by_when_in_full_sentences_and_holds_no_link(self):
        self.assertEqual(
            self.view()["message"],
            {"subject": "Harvest Supper", "text": "You're invited to Harvest Supper at the Alder home in Maple Grove on Friday, October 3, 2031, at 6 pm Central. Kindly reply here by September 20:"},
        )

    def test_a_place_that_does_not_fit_the_sentence_keeps_a_line_of_its_own(self):
        Event.objects.filter(pk=self.event.pk).update(place_line="In the garden.")
        self.assertTrue(self.view()["message"]["text"].startswith("You're invited to Harvest Supper in the garden on Friday, October 3, 2031, at 6 pm Central. "))
        Event.objects.filter(pk=self.event.pk).update(place_line="The lake house, past the second bridge.")
        self.assertEqual(self.view()["message"]["text"], "You're invited to Harvest Supper on Friday, October 3, 2031, at 6 pm Central. The lake house, past the second bridge. Kindly reply here by September 20:")

    def test_the_host_sees_the_version_and_where_the_site_was_built_from(self):
        self.assertEqual(self.view()["version"], f"v{version.number()} · local")
        with override_settings(COMMIT="5915efc"):
            self.assertEqual(self.view()["version"], f"v{version.number()} · 5915efc")
        with override_settings(COMMIT="not-one"):
            self.assertEqual(version.line(), f"v{version.number()} · local")
        self.assertRegex(version.number(), r"^\d+\.\d+\.\d+$")

    def test_the_hosts_own_plates_are_the_hosts_own_on_the_table(self):
        self.assertEqual([seat["yours"] for seat in self.host.get("/api/invite").json()["table"]], [True])
        self.assertEqual([seat["yours"] for seat in self.view()["table"]], [True])
        self.assertIsNone(self.host.get("/api/invite").json()["reply"])

    def test_each_household_is_in_the_list_once_invited_first_then_those_that_replied_unasked(self):
        self.invite(add="Cedar, Birch\nMaple")
        send(a_guest(), YES)  # Birch, invited
        send(a_guest(), {"coming": False, "household": "Rowan"})  # not on the list
        self.assertEqual(self.listed(), [("Cedar", True, None), ("Birch", True, "coming"), ("Maple", True, None), ("Rowan", False, "not coming")])
        view = self.view()
        self.assertEqual(view["totals"], {"replied": 2, "coming": 1, "not_coming": 1, "people": 2, "guests": 2, "no_number": 0})
        self.assertEqual((view["listed"], view["waiting"]), (3, ["Cedar", "Maple"]))

    def test_a_reply_shows_in_full_with_its_dishes_in_words(self):
        send(a_guest(), {**YES, "dishes": ["salad", "other"], "other_detail": "Glazed ham", "food_note": "No nuts"})
        reply = self.view()["households"][0]["reply"]
        self.assertEqual(
            reply,
            {
                "household": "Birch",
                "coming": True,
                "headcount": 2,
                "names": "Karl and Ute",
                "dishes": ["salad", "other"],
                "other_detail": "Glazed ham",
                "food_note": "No nuts",
                "answers": {},
                "brings": ["Salad", "Glazed ham"],
                "replied": reply["replied"],
            },
        )

    def test_a_reply_says_the_day_of_its_last_change_where_the_event_is_and_a_guest_is_not_told(self):
        guest = a_guest()
        send(guest, YES)
        saved = Reply.objects.get(household="Birch")
        # 03:30 in UTC on October 13 is still October 12 in Chicago.
        Reply.objects.filter(pk=saved.pk).update(updated_at=datetime.datetime(2026, 10, 13, 3, 30, tzinfo=datetime.UTC))
        self.assertEqual(self.view()["households"][0]["reply"]["replied"], "2026-10-12")
        self.assertNotIn("replied", guest.get("/api/invite").json()["reply"])

    def test_the_count_of_open_dishes_is_the_number_of_menu_cards_with_no_home(self):
        # The Menu panel shows the count, and on a tap the cards that are open: the two must name the same dishes.
        def by_the_cards():
            return [dish["label"] for dish in self.view()["menu"] if dish["key"] != "other" and dish["on_menu"] and not dish["host"] and not dish["brought_by"]]

        self.assertEqual(self.view()["open_dishes"], by_the_cards())
        # A dish that several households may bring and that one brings; a household that is not coming; "Other".
        send(a_guest(), {**YES, "dishes": ["drinks", "other"], "other_detail": "Cider"})
        send(a_guest(), {"coming": False, "household": "Cedar"})
        self.assertEqual(self.view()["open_dishes"], by_the_cards())
        self.assertNotIn("Drinks", by_the_cards())

    def test_the_open_dishes_leave_out_the_hosts_own_and_what_a_household_brings(self):
        self.assertEqual(self.view()["open_dishes"], ["Mashed potatoes", "Salad", "Rolls and butter", "Pumpkin pie", "Another dessert", "Drinks"])
        send(a_guest(), {**YES, "dishes": ["salad", "drinks"]})
        self.assertEqual(self.view()["open_dishes"], ["Mashed potatoes", "Rolls and butter", "Pumpkin pie", "Another dessert"])

    def test_the_answers_to_a_yes_or_no_question_are_counted_for_households_that_are_coming(self):
        Question.objects.create(event=self.event, key="stay", words="Will you stay over?", kind=Question.YES_NO, place=6)
        Question.objects.create(event=self.event, key="drink", words="What do you drink?", kind=Question.TEXT, place=7)
        send(a_guest(), {**YES, "answers": {"stay": "yes", "drink": "Cider"}})
        send(a_guest(), {**YES, "household": "Cedar", "dishes": ["rolls"], "answers": {"stay": "no"}})
        send(a_guest(), {**YES, "household": "Maple", "dishes": ["dessert"]})
        gone = a_guest()
        send(gone, {**YES, "household": "Rowan", "dishes": ["drinks"], "answers": {"stay": "yes"}})
        send(gone, {"coming": False, "household": "Rowan"})
        self.assertEqual(self.view()["counts"], [{"key": "stay", "words": "Will you stay over?", "said": [{"answer": "yes", "households": 1}, {"answer": "no", "households": 1}], "none": 1}])
        self.assertEqual(self.view()["households"][0]["reply"]["answers"], {"stay": "yes", "drink": "Cider"})

    # --- the host's own household ---

    def own(self, headcount):
        return send(self.host, {"headcount": headcount}, "/api/host/own")

    def assert_own_saved(self, headcount):
        """Set the host's own number, and check that the host's view now has it: a test that a guest never gets the
        number proves nothing when the number was not saved."""
        answer = self.own(headcount)
        self.assertEqual(answer.status_code, 200, answer.content)
        self.assertEqual(answer.json()["host"]["own"]["headcount"], headcount)

    def test_the_hosts_own_household_is_counted_at_the_table_once_its_number_is_set(self):
        send(a_guest(), YES)
        send(a_guest(), {**YES, "household": "Cedar", "headcount": 3, "dishes": ["rolls"]})
        view = self.view()
        # Until it is set, the people at the table are the guests alone, and the view says that it is not set.
        self.assertEqual((view["own"], view["totals"]["people"], view["totals"]["guests"]), ({"household": "Alder", "headcount": None, "twice": None}, 5, 5))
        view = self.own(4).json()["host"]
        self.assertEqual((view["own"], view["totals"]["people"], view["totals"]["guests"]), ({"household": "Alder", "headcount": 4, "twice": None}, 9, 5))
        # It is not a reply: it is not in the list, and not among those that replied or are coming.
        self.assertEqual(([row["household"] for row in view["households"]], view["totals"]["replied"], view["totals"]["coming"]), (["Birch", "Cedar"], 2, 2))
        self.assertEqual(self.view()["totals"]["people"], 9)
        # The number can change, and can be taken away.
        self.assertEqual(self.own(2).json()["host"]["totals"]["people"], 7)
        self.assertEqual(self.own(None).json()["host"]["totals"]["people"], 5)
        self.assertEqual(self.view()["own"]["headcount"], None)

    def test_the_answer_to_a_change_has_the_number_as_it_is_now_also_when_another_tab_changed_it_meanwhile(self):
        # Two of the host's tabs: this one saves 4; before its answer is read, the other saves 5.
        def and_the_other_tab_saves_five(event, headcount):
            Event.objects.filter(pk=event.pk).update(host_headcount=5)
            event.host_headcount = headcount

        with mock.patch("events.hosting.set_own", and_the_other_tab_saves_five):
            view = self.own(4).json()["host"]
        self.assertEqual((view["own"]["headcount"], view["totals"]["people"]), (5, 5))

    def test_a_reply_with_the_hosts_own_name_is_flagged_when_it_may_count_the_household_twice(self):
        def twice():
            return self.view()["own"]["twice"]

        words = "The Älder reply (3 people) has your own household's name. If it is your own household, it is counted twice: take your own number away, or delete that reply."
        relative = a_guest()
        # Another spelling of the host's name (a mark over a letter, small letters) is the same name. A relative of that
        # name is a real guest: not refused.
        self.assertEqual(send(relative, {**YES, "household": "Älder", "headcount": 3}).status_code, 200)
        # No warning while the host's own number is not set: the household is counted once.
        self.assertIsNone(twice())
        self.own(4)
        self.assertEqual(twice(), words)
        # Nothing is taken out of the count: the site cannot tell a guest of that name from the host.
        self.assertEqual(self.view()["totals"]["people"], 7)
        # A guest never gets the warning or the host's number: not with the invitation, and not in the answer to a reply.
        def answers():
            return relative.get("/api/invite"), send(relative, {**YES, "household": "Älder", "headcount": 3})

        number = a_number_none_holds(*(answer.json() for answer in answers()))
        self.assert_own_saved(number)
        for answer in answers():
            self.assertNotIn("counted twice", answer.content.decode())
            self.assertFalse(holds_number(answer.json(), number))
            self.assertNotIn("own", answer.json())
        self.own(4)
        # A reply that is not coming counts nobody twice.
        send(relative, {"coming": False, "household": "Älder"})
        self.assertIsNone(twice())
        send(relative, {**YES, "household": "Älder", "headcount": 1})
        self.assertEqual(twice(), words.replace("3 people", "1 person"))
        # Neither does one that is coming and gave no number of people.
        Reply.objects.filter(household_key="alder").update(headcount=0)
        self.assertIsNone(twice())
        # Another family's reply is no reason for it, and neither is the number taken away.
        send(self.host, {"key": "alder"}, "/api/host/delete")
        send(a_guest(), {**YES, "household": "Cedar", "dishes": ["rolls"]})
        self.assertIsNone(twice())

    def test_the_warning_of_a_count_twice_says_no_household_word_to_a_host_of_just_one_person(self):
        Event.objects.filter(pk=self.event.pk).update(gathering=Event.ONE)
        self.assertEqual(send(a_guest(), {**YES, "household": "Älder"}).status_code, 200)
        self.own(1)
        self.assertEqual(
            self.view()["own"]["twice"],
            "The Älder reply (1 person) has your own name. If it is you, you are counted twice: take your own number away, or delete that reply.",
        )

    def test_the_warning_of_a_count_twice_says_no_household_word_to_a_host_of_friends(self):
        Event.objects.filter(pk=self.event.pk).update(gathering=Event.FRIENDS)
        self.assertEqual(send(a_guest(), {**YES, "household": "Älder"}).status_code, 200)
        self.own(2)
        self.assertEqual(
            self.view()["own"]["twice"],
            "The Älder reply (2 people) has your own name. If it is you, you are counted twice: take your own number away, or delete that reply.",
        )

    def test_the_hosts_own_number_is_from_one_to_ninety_nine(self):
        for number in (0, -1, 100):
            answer = self.own(number)
            self.assertEqual((answer.status_code, answer.json()["error"]), (400, "Please type a number of people from 1 to 99."), number)
        for body in ({}, {"headcount": "4"}, {"headcount": 2.5}, {"headcount": True}):
            answer = send(self.host, body, "/api/host/own")
            self.assertEqual((answer.status_code, answer.json()["error"]), (400, "The reply was not understood. Please reload the page, then try again."), body)
        self.assertEqual(self.own(99).status_code, 200)
        self.assertEqual(self.view()["own"]["headcount"], 99)

    def test_a_guest_never_gets_the_hosts_own_number(self):
        guest = a_guest()
        send(guest, YES)
        pk = guest.get("/api/invite").json()["invitation"]

        def what_a_guest_gets():
            # The invitation; a reply refused because the menu changed, which holds the table as it is now; the answers
            # to the host's questions; the browser's own list of invitations; and the calendar file.
            answers = (
                (guest.get("/api/invite"), 200),
                (send(guest, {**YES, "dishes": ["salad", "moon pie"]}), 409),
                (send(guest, {"answers": {}}, "/api/answers"), 200),
                (guest.get("/api/invitations"), 200),
                (guest.get(f"/api/calendar/{pk}/calendar.ics"), 200),
            )
            for answer, status in answers:
                self.assertEqual(answer.status_code, status, answer.request["PATH_INFO"])
            return [answer.json() if answer["Content-Type"].startswith("application/json") else answer.content.decode() for answer, _ in answers]

        number = a_number_none_holds(*what_a_guest_gets())
        self.assert_own_saved(number)
        got = what_a_guest_gets()
        self.assertNotIn("own", got[0])
        # Nowhere in what a guest gets: not in a field or a key, not in the dinner table's seat of the host, and not in a text.
        for answer in got:
            self.assertFalse(holds_number(answer, number), answer)

    # --- the host replies for a household ---

    def test_the_host_replies_for_several_households_and_changes_one_by_its_key_never_by_its_name(self):
        for household in ("Birch", "Cedar"):
            saved = send(self.host, {**YES, "household": household, "dishes": ["dessert"]}, "/api/host/reply")
            self.assertEqual(saved.status_code, 200)
            # The host's browser is tied to no reply.
            self.assertNotIn("household", saved.cookies)
        guest = a_guest()
        send(guest, {**YES, "household": "Maple", "dishes": ["rolls"]})
        # By its name, the host's reply replaces nothing (the host, 2026-10-23): the household may have replied while
        # the host's form was open. The host is asked as a guest is, with the key to view that reply.
        by_name = send(self.host, {**YES, "household": "maple", "headcount": 7, "dishes": ["rolls"]}, "/api/host/reply")
        self.assertEqual(by_name.status_code, 409)
        self.assertEqual(by_name.json()["taken"], {"household": "Maple", "names": "Karl and Ute", "host": "Ann Alder", "key": "maple"})
        self.assertEqual(guest.get("/api/invite").json()["reply"]["headcount"], 2)
        # By its key, from the household's view, the host changes it.
        by_key = send(self.host, {**YES, "household": "Maple", "headcount": 7, "dishes": ["rolls"], "key": "maple"}, "/api/host/reply")
        self.assertEqual((by_key.status_code, by_key.json()["reply"]["headcount"]), (200, 7))
        self.assertEqual([row["household"] for row in by_key.json()["host"]["households"]], ["Birch", "Cedar", "Maple"])
        # The household's own browser still holds its reply.
        self.assertEqual(guest.get("/api/invite").json()["reply"]["headcount"], 7)
        self.assertIsNone(self.host.get("/api/invite").json()["reply"])

    def test_the_hosts_reply_and_a_practice_run_answer_with_the_event_as_it_is_now(self):
        Event.objects.filter(pk=self.event.pk).update(starts_at=datetime.datetime(2031, 10, 6, 23, 0, tzinfo=datetime.UTC), last_day=datetime.date(2031, 10, 7))
        for path in ("/api/host/practice", "/api/host/reply"):
            answer = send(self.host, YES, path).json()
            self.assertEqual(answer["event"]["when_line"], "Monday, October 6, 2031, at 6 pm Central", path)
            self.assertIn("dates=20311006T230000Z", answer["calendar"]["google"], path)

    def test_a_practice_run_with_a_name_that_has_a_reply_is_asked_about_and_saves_nothing(self):
        send(a_guest(), YES)
        tried = send(self.host, {**YES, "dishes": ["rolls"]}, "/api/host/practice")
        self.assertEqual((tried.status_code, tried.json()["taken"]["household"]), (409, "Birch"))
        self.assertEqual(Reply.objects.get().dishes.get().key, "salad")

    def test_a_reply_by_the_host_is_checked_as_a_guests_is(self):
        send(a_guest(), YES)
        late = send(self.host, {**YES, "household": "Cedar"}, "/api/host/reply")
        self.assertEqual((late.status_code, late.json()["error"]), (409, "Salad is already taken by the Birch family. Please pick something else."))
        self.assertEqual(send(self.host, {**YES, "household": "Cedar", "dishes": ["rolls"], "names": ""}, "/api/host/reply").json()["error"], "Please type who is coming.")

    def test_a_deleted_reply_frees_its_dishes_and_a_reply_that_is_not_there_is_not_deleted(self):
        send(a_guest(), YES)
        gone = send(self.host, {"key": "birch"}, "/api/host/delete")
        self.assertEqual((gone.status_code, gone.json()["deleted"], gone.json()["host"]["households"]), (200, True, []))
        self.assertEqual(send(a_guest(), {**YES, "household": "Cedar"}).status_code, 200)
        self.assertFalse(send(self.host, {"key": "birch"}, "/api/host/delete").json()["deleted"])

    # --- the invited list ---

    def test_the_host_adds_households_by_name_and_a_name_is_not_added_twice(self):
        self.assertEqual(self.invite(add=" Schröder ,  O'Neil-Smith ").status_code, 200)
        self.invite(add="schroeder\nBirch")
        self.assertEqual(self.listed(), [("Schröder", True, None), ("O'Neil-Smith", True, None), ("Birch", True, None)])

    def test_a_sign_that_is_not_text_is_dropped_from_what_was_typed(self):
        # The database holds no NUL in text. A name with one is saved without it, and is not an error.
        self.assertEqual(self.invite(add="Bir\u0000ch").status_code, 200)
        saved = send(a_guest(), {**YES, "household": "Ce\u0000dar", "names": "Ann\u0000 and Tom", "dishes": ["other"], "other_detail": "Ham\u0000", "food_note": "\u0000"})
        self.assertEqual(saved.status_code, 200)
        reply = saved.json()["reply"]
        self.assertEqual((reply["household"], reply["names"], reply["other_detail"], reply["food_note"]), ("Cedar", "Ann and Tom", "Ham", None))
        self.assertEqual([row[0] for row in self.listed()], ["Birch", "Cedar"])

    def test_bad_names_are_refused_and_nothing_is_added(self):
        for typed, why in (("", "Type one or more last names."), (" , ", "Type one or more last names."), ("Birch, --", '"--" is not a name.'), ("x" * 61, "A last name can have at most 60 characters.")):
            answer = self.invite(add=typed)
            self.assertEqual((answer.status_code, answer.json()["error"]), (400, why), typed)
        self.assertEqual(InvitedHousehold.objects.count(), 0)

    def test_the_list_holds_a_hundred_households_at_most(self):
        self.invite(add=",".join(f"House{number}" for number in range(100)))
        answer = self.invite(add="Onemore")
        self.assertEqual((answer.status_code, answer.json()["error"]), (400, "The list can hold at most 100 families."))
        self.assertEqual(InvitedHousehold.objects.count(), 100)

    def test_the_list_gates_nothing(self):
        self.invite(add="Birch")
        self.assertEqual(send(a_guest(), {**YES, "household": "Cedar"}).status_code, 200)

    def test_a_household_moves_one_place_at_a_time_and_the_order_is_kept(self):
        self.invite(add="Birch, Cedar, Maple")
        self.invite(move="maple", by=-1)
        self.assertEqual([row[0] for row in self.listed()], ["Birch", "Maple", "Cedar"])
        self.invite(move="birch", by=1)
        self.assertEqual([row[0] for row in self.listed()], ["Maple", "Birch", "Cedar"])
        # A move off either end, or of a household that is not there, changes nothing.
        for move in ({"move": "maple", "by": -1}, {"move": "cedar", "by": 1}, {"move": "rowan", "by": 1}):
            self.assertEqual(self.invite(**move).status_code, 200)
        self.assertEqual([row[0] for row in self.listed()], ["Maple", "Birch", "Cedar"])
        # A new household goes to the end.
        self.invite(add="Rowan")
        self.assertEqual([row[0] for row in self.listed()], ["Maple", "Birch", "Cedar", "Rowan"])

    def test_a_move_that_makes_no_sense_is_refused(self):
        self.invite(add="Birch, Cedar")
        for move in ({"move": "birch", "by": 2}, {"move": "birch", "by": 0}, {"move": "birch", "by": "down"}):
            self.assertEqual(self.invite(**move).status_code, 400, move)
        self.assertEqual([row[0] for row in self.listed()], ["Birch", "Cedar"])

    def test_removing_a_household_and_deleting_a_reply_do_not_touch_each_other(self):
        self.invite(add="Birch, Cedar")
        send(a_guest(), YES)
        self.invite(remove="birch")
        # Off the list, its reply stays: it is now a household that replied without being on the list.
        self.assertEqual(self.listed(), [("Cedar", True, None), ("Birch", False, "coming")])
        self.invite(add="Birch")
        send(self.host, {"key": "birch"}, "/api/host/delete")
        self.assertEqual(self.listed(), [("Cedar", True, None), ("Birch", True, None)])


class MovesAtOnceTest(TransactionTestCase):
    """Real transactions on the real database: a change to the list is one step."""

    def test_moves_and_a_removal_in_the_same_instant_are_not_lost_and_leave_no_gap(self):
        event = a_supper(starts_at=datetime.datetime(2999, 10, 3, 23, 0, tzinfo=datetime.UTC), reply_by=datetime.date(2999, 9, 20), last_day=datetime.date(2999, 10, 4))
        invited.add(event, "A, B, C, D, E, F")
        ready = threading.Barrier(3)

        def change(run):
            try:
                ready.wait(timeout=10)
                run()
            finally:
                connection.close()

        # A goes down one, F goes up one, and C leaves: three changes that do not depend on each other's order.
        changes = (lambda: invited.move(event, "a", 1), lambda: invited.move(event, "f", -1), lambda: invited.remove(event, "c"))
        threads = [threading.Thread(target=change, args=(run,)) for run in changes]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join(timeout=30)
        now = [row.household for row in invited.of(event)]
        self.assertEqual(sorted(now), ["A", "B", "D", "E", "F"])
        self.assertLess(now.index("B"), now.index("A"))
        self.assertLess(now.index("F"), now.index("E"))
