"""Whom an event is for: families, friends, or one person. For one person, the form asks no number and no names."""

import contextlib
import io
import re

from django.db import connection
from django.db.migrations.executor import MigrationExecutor
from django.test import TransactionTestCase, override_settings

from events.models import Event, Reply

from .test_access import CODE, AtAKnownTime, a_supper
from .test_host import HOST, a_host
from .test_menu import AN_OLD_EVENT
from .test_practice_page import an_admin_on_the_list
from .test_replies import YES, a_guest, send

PARTY = ("headcount", "names")
ONE_NOTE = "Not asked while Who's invited is Just one person (Event panel)."


def keys(questions) -> list[str]:
    return [question["key"] for question in questions]


def root_says(page) -> str | None:
    """The page root's gathering, or None when it has none."""
    found = re.search(r'<html[^>]*\sdata-gathering="([^"]*)"', page.content.decode())
    return found and found.group(1)


def seats(table) -> list[tuple]:
    """Each seat as a guest reads it: the household, whether it is the host's, its number, and its dishes."""
    return [(seat["household"], seat["host"], seat["number"], [dish["label"] for dish in seat["dishes"]]) for seat in table]


@override_settings(INVITE_CODE=CODE, HOST_CODE=HOST)
class GatheringTest(AtAKnownTime):
    def setUp(self):
        super().setUp()
        self.event = a_supper()
        self.host = a_host()

    def change(self, **fields):
        with contextlib.redirect_stderr(io.StringIO()):
            answer = send(self.host, fields, "/api/host/event")
        self.assertEqual(answer.status_code, 200, answer.content)
        return answer.json()

    def test_a_new_event_is_for_families_and_the_database_holds_that_default_too(self):
        self.assertEqual(self.event.gathering, "families")
        self.assertEqual(self.host.get("/api/host").json()["event"]["gathering"], "families")
        self.assertEqual(a_guest().get("/api/invite").json()["event"]["gathering"], "families")
        with connection.cursor() as cursor:
            cursor.execute("select column_default from information_schema.columns where table_name = 'events_event' and column_name = 'gathering'")
            self.assertIn("families", cursor.fetchone()[0])

    def test_the_host_sets_each_gathering_a_word_that_is_none_is_refused_and_a_theme_keeps_it(self):
        for gathering in ("friends", "one", "families", "one"):
            saved = self.change(gathering=gathering)
            self.assertEqual((saved["event"]["gathering"], saved["host"]["event"]["gathering"]), (gathering, gathering))
            self.assertEqual(Event.objects.get().gathering, gathering)
        with contextlib.redirect_stderr(io.StringIO()):
            answer = send(self.host, {"gathering": "couples"}, "/api/host/event")
        self.assertEqual((answer.status_code, answer.json()), (400, {"error": "Please pick one of the choices for who is invited.", "field": "gathering"}))
        self.change(theme="date")
        self.assertEqual(Event.objects.get().gathering, "one")

    def test_for_one_person_the_form_the_stamp_and_the_reply_check_leave_out_how_many_and_who(self):
        families = a_guest().get("/api/invite").json()
        self.assertTrue(set(PARTY) <= set(keys(families["questions"])))
        self.change(gathering="one")
        one = a_guest().get("/api/invite").json()
        self.assertEqual(keys(one["questions"]), [key for key in keys(families["questions"]) if key not in PARTY])
        # A page with the older questions is refused whole, once.
        self.assertNotEqual(one["stamp"], families["stamp"])
        self.assertEqual(send(a_guest(), {**YES, "stamp": families["stamp"]}).status_code, 409)
        view = self.host.get("/api/host").json()
        self.assertEqual((keys(view["asked"]), view["stamp"]), (keys(one["questions"]), one["stamp"]))
        # The rows keep their settings, and the Questions panel says why they are not asked.
        rows = {row["key"]: row for row in view["questions"]}
        self.assertEqual([(rows[key]["asked"], rows[key]["note"]) for key in PARTY], [(True, ONE_NOTE), (True, ONE_NOTE)])

    def test_for_one_person_a_coming_reply_saves_one_person_and_no_names(self):
        self.change(gathering="one")
        sent = send(a_guest(), {"coming": True, "household": "Rowan", "headcount": 5, "names": "Rowan and Sky", "dishes": ["salad"]})
        self.assertEqual(sent.status_code, 200, sent.content)
        self.assertEqual((sent.json()["reply"]["headcount"], sent.json()["reply"]["names"]), (1, None))
        self.assertEqual((Reply.objects.get().headcount, Reply.objects.get().names), (1, ""))
        # A No is no one.
        self.assertEqual(send(a_guest(), {"coming": False, "household": "Birch"}).json()["reply"]["headcount"], 0)
        # The host's reply for a guest counts one person too.
        by_host = send(self.host, {"coming": True, "household": "Cedar", "dishes": ["rolls"]}, "/api/host/reply")
        self.assertEqual((by_host.status_code, Reply.objects.get(household="Cedar").headcount), (200, 1), by_host.content)

    def test_for_friends_every_built_in_question_is_asked_as_for_families(self):
        families = a_guest().get("/api/invite").json()
        self.change(gathering="friends")
        friends = a_guest().get("/api/invite").json()
        self.assertEqual((friends["questions"], friends["stamp"]), (families["questions"], families["stamp"]))
        sent = send(a_guest(), YES)
        self.assertEqual((sent.json()["reply"]["headcount"], sent.json()["reply"]["names"]), (2, "Karl and Ute"))

    def test_the_host_has_a_seat_with_no_dish_numbered_0_and_the_households_number_from_1(self):
        send(a_guest(), YES)
        send(a_guest(), {"coming": False, "household": "Cedar"})
        send(a_guest(), {**YES, "household": "Dogwood", "dishes": ["rolls"]})
        # With the host's dishes: as before, the host's plates and no number.
        self.assertEqual(seats(a_guest().get("/api/invite").json()["table"])[0], ("Alder", True, None, ["Roast chicken", "Gravy"]))
        for gathering in ("families", "friends", "one"):
            self.change(meal="none", gathering=gathering)
            for table in (a_guest().get("/api/invite").json()["table"], self.host.get("/api/host").json()["table"]):
                self.assertEqual(seats(table), [("Alder", True, 0, []), ("Birch", False, 1, []), ("Dogwood", False, 3, [])])
        # With food and no dish of the host's, the host has the seat with no dish all the same.
        self.change(meal="lunch", gathering="families")
        self.event.dishes.filter(host=True).update(host=False)
        self.assertEqual(seats(a_guest().get("/api/invite").json()["table"])[0], ("Alder", True, 0, []))

    def test_a_refusal_names_a_household_as_a_family_only_for_families(self):
        send(a_guest(), YES)
        said = {}
        for gathering in ("families", "friends", "one"):
            self.change(gathering=gathering)
            again = send(a_guest(), {**YES, "dishes": ["rolls"]})
            taken = send(a_guest(), {**YES, "household": "Dogwood"})
            host = send(self.host, {"coming": True, "household": "Birch", "headcount": 1, "names": "Ann", "dishes": ["rolls"]}, "/api/host/reply")
            self.assertEqual((again.status_code, taken.status_code, host.status_code), (409, 409, 409))
            said[gathering] = (again.json()["error"], taken.json()["error"], host.json()["error"])
        tail = "To change that reply, use the phone or computer that sent it, or ask Ann Alder."
        self.assertEqual(
            said["families"],
            (f"The Birch family has already replied. {tail}", "Salad is already taken by the Birch family. Please pick something else.", "The Birch family has a reply already."),
        )
        for gathering in ("friends", "one"):
            self.assertEqual(said[gathering], (f"Birch has already replied. {tail}", "Salad is already taken by Birch. Please pick something else.", "Birch has a reply already."))
        hosts = send(a_guest(), {**YES, "household": "Elm", "dishes": ["gravy"]})
        self.assertEqual(hosts.json()["error"], "Gravy is already taken by Alder. Please pick something else.")

    def test_the_page_root_has_the_saved_gathering_for_a_guest_and_for_the_host(self):
        guest = a_guest()
        for gathering in ("one", "friends", "families"):
            Event.objects.update(gathering=gathering)
            self.assertEqual((root_says(guest.get("/")), root_says(self.host.get("/"))), (gathering, gathering))

    def test_the_list_and_practice_have_none(self):
        Event.objects.update(gathering="one")
        admin = an_admin_on_the_list()
        self.assertEqual((root_says(admin.get("/")), root_says(admin.get("/practice"))), (None, None))

    def test_a_copy_keeps_the_gathering(self):
        Event.objects.update(gathering="one")
        copied = send(self.host, {"from": "copy", "id": self.event.pk}, "/api/host/invitations")
        self.assertEqual((copied.status_code, copied.json()["host"]["event"]["gathering"]), (200, "one"), copied.content)

    def test_a_try_takes_the_gathering_and_a_practice_run_of_it_saves_nothing(self):
        send(a_guest(), YES)
        with contextlib.redirect_stderr(io.StringIO()):
            answer = send(self.host, {"tried": {"meal": "none"}, "change": {"gathering": "one"}}, "/api/host/event/try")
        self.assertEqual(answer.status_code, 200, answer.content)
        tried = answer.json()
        self.assertEqual((tried["record"]["gathering"], tried["event"]["gathering"]), ("one", "one"))
        self.assertEqual([key for key in keys(tried["asked"]) if key in PARTY], [])
        self.assertEqual(seats(tried["table"]), [("Alder", True, 0, []), ("Birch", False, 1, [])])
        self.assertEqual(Event.objects.get().gathering, "families")
        body = {"coming": True, "household": "Rowan", "stamp": tried["stamp"], "meal": "none", "gathering": "one"}
        practiced = send(self.host, body, "/api/host/practice")
        self.assertEqual(practiced.status_code, 200, practiced.content)
        self.assertEqual(practiced.json()["reply"]["headcount"], 1)
        self.assertEqual(seats(practiced.json()["table"]), [("Alder", True, 0, []), ("Birch", False, 1, []), ("Rowan", False, 2, [])])
        self.assertEqual((Reply.objects.count(), Event.objects.get().gathering, Event.objects.get().meal), (1, "families", "dinner"))


THE_ONE = ("events", "0021_the_events_gathering")


class TheGatheringMigrationTest(TransactionTestCase):
    def migrate(self, target):
        MigrationExecutor(connection).migrate(target)
        return MigrationExecutor(connection).loader.project_state(target).apps

    def tearDown(self):
        with override_settings(INVITE_CODE=CODE):
            self.migrate(MigrationExecutor(connection).loader.graph.leaf_nodes())

    def test_every_row_from_before_reads_families(self):
        old = self.migrate([("events", "0020_the_events_meal")])
        old.get_model("events", "Event").objects.create(**AN_OLD_EVENT, guest_code="a-code")
        self.migrate([THE_ONE])
        self.assertEqual(list(Event.objects.values_list("gathering", flat=True)), ["families"])
