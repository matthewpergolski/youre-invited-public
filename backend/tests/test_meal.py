"""The food at an event: dinner, lunch, brunch, snacks, or no food. With no food, the two food questions are not asked."""

import contextlib
import io

from django.db import connection
from django.db.migrations.executor import MigrationExecutor
from django.test import TransactionTestCase, override_settings

from events.models import Event, Reply

from .test_access import CODE, AtAKnownTime, a_supper
from .test_host import HOST, a_host
from .test_menu import AN_OLD_EVENT
from .test_replies import YES, a_guest, send

FOOD = ("dishes", "food_note")
NO_FOOD_NOTE = "Not asked while Food is No food (Event panel)."


def keys(questions) -> list[str]:
    return [question["key"] for question in questions]


def seats(table) -> list[tuple]:
    """Each seat as a guest reads it: the household, its number, and the dishes on it."""
    return [(seat["household"], seat["number"], [dish["label"] for dish in seat["dishes"]]) for seat in table]


@override_settings(INVITE_CODE=CODE, HOST_CODE=HOST)
class MealTest(AtAKnownTime):
    def setUp(self):
        super().setUp()
        self.event = a_supper()
        self.host = a_host()

    def food(self, meal):
        with contextlib.redirect_stderr(io.StringIO()):
            answer = send(self.host, {"meal": meal}, "/api/host/event")
        self.assertEqual(answer.status_code, 200, answer.content)
        return answer.json()

    def dishes_of(self, household):
        return sorted(Reply.objects.get(household=household).dishes.values_list("key", flat=True))

    def test_a_new_event_has_dinner_and_the_database_holds_that_default_too(self):
        self.assertEqual(self.event.meal, "dinner")
        self.assertEqual(self.host.get("/api/host").json()["event"]["meal"], "dinner")
        self.assertEqual(a_guest().get("/api/invite").json()["event"]["meal"], "dinner")
        # Code from before the column adds a row with no value for it.
        with connection.cursor() as cursor:
            cursor.execute("select column_default from information_schema.columns where table_name = 'events_event' and column_name = 'meal'")
            self.assertIn("dinner", cursor.fetchone()[0])

    def test_the_host_sets_each_meal_and_a_word_that_is_no_meal_is_refused(self):
        for meal in ("lunch", "brunch", "snacks", "none", "dinner"):
            self.assertEqual(self.food(meal)["event"]["meal"], meal)
            self.assertEqual(Event.objects.get().meal, meal)
        with contextlib.redirect_stderr(io.StringIO()):
            answer = send(self.host, {"meal": "supper"}, "/api/host/event")
        self.assertEqual((answer.status_code, answer.json()), (400, {"error": "Please pick one of the choices for the food.", "field": "meal"}))
        self.assertEqual(Event.objects.get().meal, "dinner")

    def test_a_change_of_theme_keeps_the_food(self):
        self.food("brunch")
        with contextlib.redirect_stderr(io.StringIO()):
            send(self.host, {"theme": "birthday"}, "/api/host/event")
        self.assertEqual(Event.objects.get().meal, "brunch")

    def test_with_no_food_the_form_the_stamp_and_the_reply_check_leave_out_both_food_questions(self):
        with_food = a_guest().get("/api/invite").json()
        self.assertTrue(set(FOOD) <= set(keys(with_food["questions"])))
        self.food("none")
        without = a_guest().get("/api/invite").json()
        self.assertEqual(keys(without["questions"]), [key for key in keys(with_food["questions"]) if key not in FOOD])
        # A page that has the food questions has an older mark, and its reply is refused whole.
        self.assertNotEqual(without["stamp"], with_food["stamp"])
        self.assertEqual(send(a_guest(), {**YES, "stamp": with_food["stamp"]}).status_code, 409)
        # The host's form, for a reply for a family, asks the same.
        view = self.host.get("/api/host").json()
        self.assertEqual((keys(view["asked"]), view["stamp"]), (keys(without["questions"]), without["stamp"]))

    def test_with_no_food_a_reply_that_sends_dishes_is_not_refused_and_its_dishes_are_ignored(self):
        # The dishes question must be answered with food: with none, a reply with no dish is taken.
        self.food("none")
        plain = send(a_guest(), {"coming": True, "household": "Birch", "headcount": 2, "names": "Karl and Ute"})
        self.assertEqual((plain.status_code, plain.json()["reply"]["dishes"]), (200, []))
        sent = send(a_guest(), {**YES, "household": "Cedar", "dishes": ["rolls"], "food_note": "No nuts"})
        self.assertEqual(sent.status_code, 200, sent.content)
        self.assertEqual((sent.json()["reply"]["dishes"], sent.json()["reply"]["food_note"]), ([], None))
        self.assertEqual(self.dishes_of("Cedar"), [])

    def test_kept_dishes_stay_through_food_off_and_on_again(self):
        birch = a_guest()
        send(birch, {**YES, "food_note": "No nuts"})
        self.food("none")
        self.assertEqual(seats(a_guest().get("/api/invite").json()["table"]), [("Alder", 0, []), ("Birch", 1, [])])
        # The household changes its reply during no food: what it sends for the dishes is ignored, and its dish stays held.
        self.assertEqual(send(birch, {**YES, "headcount": 3, "dishes": ["rolls"]}).status_code, 200)
        self.assertEqual(self.dishes_of("Birch"), ["salad"])
        self.assertEqual(Reply.objects.get(household="Birch").food_note, "No nuts")
        # Another household cannot take the held dish when food comes back.
        self.food("dinner")
        self.assertEqual(seats(a_guest().get("/api/invite").json()["table"]), [("Alder", None, ["Roast chicken", "Gravy"]), ("Birch", 0, ["Salad"])])
        taken = send(a_guest(), {**YES, "household": "Cedar"})
        self.assertEqual((taken.status_code, taken.json()["error"]), (409, "Salad is already taken by the Birch family. Please pick something else."))

    def test_each_seat_has_its_number_in_reply_order_and_a_household_with_no_dish_has_a_seat(self):
        Event.objects.update(meal="lunch")
        self.event.questions.filter(key="dishes").update(required=False)
        send(a_guest(), {**YES, "household": "Birch"})
        send(a_guest(), {"coming": False, "household": "Cedar"})
        send(a_guest(), {"coming": True, "household": "Dogwood", "headcount": 1, "names": "Dee"})
        send(a_guest(), {**YES, "household": "Elm", "dishes": ["drinks"]})
        table = a_guest().get("/api/invite").json()["table"]
        # The number is the place among every reply, oldest first: one that is not coming takes a number, and has no seat.
        self.assertEqual(seats(table), [("Alder", None, ["Roast chicken", "Gravy"]), ("Birch", 0, ["Salad"]), ("Dogwood", 2, []), ("Elm", 3, ["Drinks"])])
        # A reload gives the same numbers; a removed earlier reply moves the later ones.
        self.assertEqual(a_guest().get("/api/invite").json()["table"], table)
        send(self.host, {"key": "birch"}, "/api/host/delete")
        self.assertEqual([seat["number"] for seat in a_guest().get("/api/invite").json()["table"]], [None, 1, 2])

    def test_with_no_food_no_dish_shows_and_the_host_has_a_seat_with_no_dish(self):
        send(a_guest(), YES)
        self.food("none")
        for table in (a_guest().get("/api/invite").json()["table"], self.host.get("/api/host").json()["table"]):
            self.assertEqual(seats(table), [("Alder", 0, []), ("Birch", 1, [])])

    def test_the_questions_panel_says_why_the_food_questions_are_not_asked_and_keeps_their_settings(self):
        self.food("none")
        rows = {row["key"]: row for row in self.host.get("/api/host").json()["questions"]}
        self.assertEqual([(rows[key]["asked"], rows[key]["note"]) for key in FOOD], [(True, NO_FOOD_NOTE), (True, NO_FOOD_NOTE)])
        # Their switches still work: they set what happens when food comes back.
        send(self.host, {"change": "need", "key": "dishes", "need": "not asked"}, "/api/host/questions")
        self.food("dinner")
        rows = {row["key"]: row for row in self.host.get("/api/host").json()["questions"]}
        self.assertEqual((rows["dishes"]["asked"], rows["dishes"]["note"]), (False, "The table then shows your dishes only."))
        self.assertEqual(keys(a_guest().get("/api/invite").json()["questions"]).count("food_note"), 1)

    def test_a_try_takes_the_food_and_saves_nothing(self):
        send(a_guest(), YES)
        with contextlib.redirect_stderr(io.StringIO()):
            answer = send(self.host, {"tried": {}, "change": {"meal": "none"}}, "/api/host/event/try")
        self.assertEqual(answer.status_code, 200, answer.content)
        tried = answer.json()
        self.assertEqual((tried["record"]["meal"], tried["event"]["meal"]), ("none", "none"))
        # The form, its mark, and the table, as they would be: what a practice run of the draft uses.
        self.assertEqual([key for key in keys(tried["asked"]) if key in FOOD], [])
        self.assertEqual(seats(tried["table"]), [("Alder", 0, []), ("Birch", 1, [])])
        self.assertEqual(Event.objects.get().meal, "dinner")
        self.assertTrue(set(FOOD) <= set(keys(a_guest().get("/api/invite").json()["questions"])))

    def test_a_practice_run_of_a_draft_with_no_food_asks_no_dish_and_saves_nothing(self):
        with contextlib.redirect_stderr(io.StringIO()):
            tried = send(self.host, {"tried": {}, "change": {"meal": "none"}}, "/api/host/event/try").json()
        body = {"coming": True, "household": "Birch", "headcount": 2, "names": "Karl and Ute", "stamp": tried["stamp"], "meal": "none"}
        answer = send(self.host, body, "/api/host/practice")
        self.assertEqual(answer.status_code, 200, answer.content)
        self.assertEqual(seats(answer.json()["table"]), [("Alder", 0, []), ("Birch", 1, [])])
        self.assertEqual((Reply.objects.count(), Event.objects.get().meal), (0, "dinner"))
        # Without the draft's food, the practice run is the real form, which asks for a dish.
        real = send(self.host, {key: value for key, value in body.items() if key not in ("meal", "stamp")}, "/api/host/practice")
        self.assertEqual(real.json()["error"], "Please pick what your family is bringing.")

    def test_a_copy_keeps_the_food_and_a_start_with_no_food_has_no_dishes(self):
        Event.objects.update(meal="brunch")
        copied = send(self.host, {"from": "copy", "id": self.event.pk}, "/api/host/invitations")
        self.assertEqual((copied.status_code, copied.json()["host"]["event"]["meal"]), (200, "brunch"), copied.content)
        started = send(self.host, {"from": "no food"}, "/api/host/invitations")
        self.assertEqual(started.status_code, 200, started.content)
        made = Event.objects.get(pk=started.json()["host"]["id"])
        self.assertEqual((made.meal, made.dishes.count()), ("none", 0))
        for group in ("thanksgiving", "christmas"):
            from_menu = send(self.host, {"from": "theme", "group": group, "keys": []}, "/api/host/invitations").json()
            self.assertEqual(from_menu["host"]["event"]["meal"], "dinner")


THE_ONE = ("events", "0020_the_events_meal")


class TheMealMigrationTest(TransactionTestCase):
    def migrate(self, target):
        MigrationExecutor(connection).migrate(target)
        return MigrationExecutor(connection).loader.project_state(target).apps

    def tearDown(self):
        with override_settings(INVITE_CODE=CODE):
            self.migrate(MigrationExecutor(connection).loader.graph.leaf_nodes())

    def test_every_row_from_before_reads_dinner(self):
        old = self.migrate([("events", "0019_the_cleanup_notices")])
        old.get_model("events", "Event").objects.create(**AN_OLD_EVENT, guest_code="a-code")
        self.migrate([THE_ONE])
        self.assertEqual(list(Event.objects.values_list("meal", flat=True)), ["dinner"])
