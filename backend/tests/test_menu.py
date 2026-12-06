"""The menu in host mode: what the host can change, what is refused, and what guests then see."""

import datetime
import importlib
import itertools
import json
import threading
import time
from pathlib import Path

from django.apps import apps
from django.db import connection, transaction
from django.db.migrations.executor import MigrationExecutor
from django.test import TransactionTestCase, override_settings

from events import drawings, menu
from events.models import Dish, Event, Reply

_on_menu = importlib.import_module("events.migrations.0013_the_dishes_on_menu")
THANKSGIVING_KEYS = _on_menu.THANKSGIVING_KEYS
tag_thanksgiving_fixture = _on_menu.tag_thanksgiving_fixture

from .test_access import CODE, AtAKnownTime, a_supper, an_event
from .test_host import HOST, a_host
from .test_replies import YES, a_guest, send

FULL_BY_ONE = 'A menu can show at most 20 dishes besides "Other". Hide 1 dish first, then try again.'
FULL_BY_THREE_ELSEWHERE = 'A menu can show at most 20 dishes besides "Other". Hide 3 dishes in other groups first, then try again.'
TOO_BIG_TO_SHOW = 'The Any occasion group has 21 dishes, and a menu can show at most 20 besides "Other". Open each dish you want and turn on "On this menu".'
OUT_OF_ORDER = "The menu's groups are out of order."

def every_key(group: str) -> list[str]:
    return [starter.key for starter in menu.starters(group)]


BEFORE_0013 = [("events", "0012_the_events_guest_code")]
AN_OLD_EVENT = {
    "name": "Harvest Supper",
    "starts_at": datetime.datetime(2999, 10, 3, 23, 0, tzinfo=datetime.UTC),
    "time_zone": "America/Chicago",
    "place_line": "At the Alder home in Maple Grove.",
    "host_name": "Ann Alder",
    "host_household": "Alder",
    "reply_by": datetime.date(2999, 9, 20),
    "last_day": datetime.date(2999, 10, 4),
}


@override_settings(INVITE_CODE=CODE, HOST_CODE=HOST)
class MenuTest(AtAKnownTime):
    def setUp(self):
        super().setUp()
        self.event = a_supper()
        self.host = a_host()

    def change(self, what, **more):
        return send(self.host, {"change": what, **more}, "/api/host/menu")

    def refused(self, what, **more):
        answer = self.change(what, **more)
        self.assertEqual(answer.status_code, 400, answer.content)
        return answer.json()["error"]

    def listed(self):
        return [dish["label"] for dish in self.host.get("/api/host").json()["menu"]]

    def offered(self):
        """The dishes a guest may pick, in the order of the form. The form's list holds the host's own too, marked."""
        return [dish["key"] for dish in a_guest().get("/api/invite").json()["dishes"] if not dish["host"]]

    def in_the_form(self):
        """Every dish of the form's list in its order, with a mark on the host's own."""
        return [dish["key"] + (" (host)" if dish["host"] else "") for dish in a_guest().get("/api/invite").json()["dishes"]]

    # --- what the host sees ---

    def test_the_panel_lists_every_dish_in_order_with_who_brings_it_and_other_last(self):
        send(a_guest(), {**YES, "dishes": ["salad", "dessert", "other"], "other_detail": "Glazed ham"})
        send(a_guest(), {**YES, "household": "Cedar", "dishes": ["dessert"]})
        send(a_guest(), {"coming": False, "household": "Maple"})
        # Rowan brings an "Other" too, and typed nothing for what it is.
        send(a_guest(), {**YES, "household": "Rowan", "dishes": ["other"]})
        rows = self.host.get("/api/host").json()["menu"]
        # What each family typed for its "Other", beside the families; a dish with a name of its own has none.
        self.assertEqual([row["typed"] for row in rows], [[]] * 8 + [["Glazed ham", ""]])
        # The host's menu, with this field, is not a part of what a guest gets.
        self.assertNotIn('"typed"', a_guest().get("/api/invite").content.decode())
        self.assertIsNone(rows[-1]["group"])
        self.assertIsNone(rows[-1]["group_label"])
        self.assertTrue(rows[-1]["on_menu"])
        self.assertEqual({row["group"] for row in rows[:-1]}, {"any"})
        self.assertEqual(set(a_guest().get("/api/invite").json()["dishes"][0]), {"key", "label", "shared", "host"})
        self.assertEqual(
            [(row["label"], row["host"], row["shared"], row["brought_by"]) for row in rows],
            [
                ("Roast chicken", True, False, []),
                ("Gravy", True, False, []),
                ("Mashed potatoes", False, False, []),
                ("Salad", False, False, ["Birch"]),
                ("Rolls and butter", False, False, []),
                ("Pumpkin pie", False, False, []),
                ("Another dessert", False, True, ["Birch", "Cedar"]),
                ("Drinks", False, True, []),
                ("Other", False, True, ["Birch", "Rowan"]),
            ],
        )

    # --- add and rename ---

    def test_the_host_adds_a_dish_at_the_end_and_guests_are_offered_it(self):
        added = self.change("add", label="  Sweet   potatoes ")
        self.assertEqual(added.status_code, 200)
        self.assertEqual(
            added.json()["host"]["menu"][-2],
            {"key": "sweet potatoes", "label": "Sweet potatoes", "shared": False, "host": False, "on_menu": True, "group": "any", "group_label": "Any occasion", "brought_by": [], "typed": [], "held": None, "drawing": "sweet potatoes", "picked": False},
        )
        self.assertEqual(self.offered()[-2:], ["sweet potatoes", "other"])
        self.assertEqual(send(a_guest(), {**YES, "dishes": ["sweet potatoes"]}).status_code, 200)

    def test_new_dishes_get_keys_that_do_not_collide(self):
        self.change("add", label="Pie!")
        self.change("rename", key="pie", label="Apple pie")
        self.change("add", label="Pie")  # the first key is still in use, under its new name
        self.change("add", label="Other things")
        self.change("add", label="¡¿")  # no letter or digit at all
        keys = list(Dish.objects.filter(event=self.event).order_by("place").values_list("key", flat=True))[-4:]
        self.assertEqual(keys, ["pie", "pie 2", "other things", "dish"])

    def test_a_renamed_dish_stays_on_the_replies_that_have_it(self):
        guest = a_guest()
        send(guest, YES)
        self.assertEqual(self.change("rename", key="salad", label="Green salad").status_code, 200)
        self.assertEqual(guest.get("/api/invite").json()["reply"]["dishes"], ["salad"])
        self.assertEqual(guest.get("/api/invite").json()["table"][1]["dishes"], [{"key": "salad", "label": "Green salad", "drawing": "salad"}])
        self.assertEqual(self.host.get("/api/host").json()["households"][0]["reply"]["brings"], ["Green salad"])

    def test_a_bad_name_is_refused_and_nothing_changes(self):
        before = self.listed()
        for label, why in (
            ("", "Every dish needs a name."),
            ("   ", "Every dish needs a name."),
            ("x" * 41, "A dish name can have at most 40 characters."),
            ("other", '"Other" is always on the list.'),
            ("  SALAD ", 'Two dishes are named "SALAD".'),
            ("Ｓalad", 'Two dishes are named "Ｓalad".'),  # a wide letter that looks the same
        ):
            self.assertEqual(self.refused("add", label=label), why, label)
            self.assertEqual(self.refused("rename", key="gravy", label=label), why, label)
        # A dish may keep its own name, typed another way.
        self.assertEqual(self.change("rename", key="salad", label="SALAD").status_code, 200)
        self.assertEqual(self.listed(), [label if label != "Salad" else "SALAD" for label in before])

    def test_a_menu_shows_twenty_dishes_at_most_besides_other(self):
        for number in range(12):
            self.assertEqual(self.change("add", label=f"Dish {number}").status_code, 200)
        self.assertEqual(self.refused("add", label="One more"), FULL_BY_ONE)
        self.assertEqual(Dish.objects.filter(event=self.event).count(), 20)

    def test_a_hidden_dish_takes_no_place_on_the_menu(self):
        for number in range(12):
            self.change("add", label=f"Dish {number}")
        self.change("on_menu", key="salad", on=False)
        self.change("on_menu", key="rolls", on=False)
        self.assertEqual(self.change("add", label="One more").status_code, 200)
        self.assertEqual(self.change("add", label="And another").status_code, 200)
        self.assertEqual(Dish.objects.filter(event=self.event).count(), 22)
        self.assertEqual(Dish.objects.filter(event=self.event, on_menu=True).count(), 20)
        self.assertEqual(self.refused("add", label="Too many"), FULL_BY_ONE)

    def test_a_dish_that_would_pass_the_limit_cannot_come_back_on_the_menu(self):
        self.change("on_menu", key="salad", on=False)
        for number in range(13):
            self.assertEqual(self.change("add", label=f"Dish {number}").status_code, 200)
        self.assertEqual(self.refused("on_menu", key="salad", on=True), FULL_BY_ONE)
        self.assertFalse(Dish.objects.get(key="salad").on_menu)
        # A dish that is on the menu already asks for no place.
        self.assertEqual(self.change("on_menu", key="rolls", on=True).status_code, 200)
        self.change("on_menu", key="rolls", on=False)
        self.assertEqual(self.change("on_menu", key="salad", on=True).status_code, 200)

    def test_a_dish_that_is_gone_and_a_change_that_is_no_change_are_refused(self):
        self.assertEqual(self.refused("rename", key="moon pie", label="Sun pie"), "That dish is no longer on the list.")
        self.assertEqual(self.refused("on_menu", key="other", on=False), "That dish is no longer on the list.")
        for body in ({"change": "paint"}, {"change": "move", "key": "salad", "by": 2}, {"change": "share", "key": "salad", "on": "yes"}, {}):
            self.assertEqual(send(self.host, body, "/api/host/menu").status_code, 400, body)

    def test_a_change_must_name_what_it_needs_and_nothing_else(self):
        before = self.host.get("/api/host").json()["menu"]
        for body in (
            {"change": "host", "key": "gravy"},  # no "on": it must not read as "off"
            {"change": "share", "key": "drinks"},
            {"change": "move", "key": "salad"},
            {"change": "move", "key": "salad", "by": 0},
            {"change": "on_menu"},
            {"change": "on_menu", "key": "salad"},
            {"change": "add"},
            {"change": "rename", "key": "salad"},
            {"change": "on_menu", "key": "rolls", "on": False, "label": "Rolls"},
            {"change": "add", "label": "Apple pie", "on": True},
            {"change": "add", "label": "Apple pie", "group": "any", "on": True},
            {"change": "group", "key": "salad"},
            {"change": "group_on", "group": "any"},
            {"change": "move_group", "group": "any"},
            {"change": "remove", "key": "rolls"},
            {"change": "picture", "key": "salad"},
            {"change": "picture", "key": "salad", "drawing": "corn", "label": "Corn"},
        ):
            answer = send(self.host, body, "/api/host/menu")
            self.assertEqual(answer.status_code, 400, body)
        self.assertEqual(self.host.get("/api/host").json()["menu"], before)

    def test_a_name_whose_letters_come_apart_still_gets_a_key_that_fits(self):
        # Forty Korean syllables are 120 signs once each is taken apart. The key is cut to fit; the name is kept whole.
        self.assertEqual(self.change("add", label="각" * 40).status_code, 200)
        self.assertEqual(self.change("add", label="각" * 39).status_code, 200)
        added = list(Dish.objects.filter(event=self.event).order_by("place"))[-2:]
        self.assertEqual([len(dish.label) for dish in added], [40, 39])
        self.assertTrue(all(len(dish.key) <= 60 for dish in added))
        self.assertNotEqual(added[0].key, added[1].key)

    def test_the_places_stay_zero_to_the_count_after_a_move_and_an_add(self):
        self.change("move", key="rolls", by=-1)
        self.change("add", label="Apple pie")
        self.change("group", key="drinks", group="christmas")
        self.change("add", label="Cheese")
        places = list(Dish.objects.filter(event=self.event).order_by("place").values_list("place", flat=True))
        self.assertEqual(places, list(range(10)))
        self.assertEqual(self.listed()[-4:], ["Apple pie", "Cheese", "Drinks", "Other"])

    def test_an_add_closes_a_gap_in_the_places(self):
        # A menu whose places have a gap (one made before the places were kept from 0 to the count, or by hand).
        for dish in Dish.objects.filter(event=self.event, place__gte=2):
            dish.place += 5
            dish.save(update_fields=["place"])
        before = self.listed()
        self.assertEqual(self.change("add", label="Apple pie").status_code, 200)
        self.assertEqual(self.listed(), [*before[:-1], "Apple pie", "Other"])
        places = list(Dish.objects.filter(event=self.event).order_by("place").values_list("place", flat=True))
        self.assertEqual(places, list(range(len(places))))

    # --- who brings what ---

    def test_a_dish_that_several_may_bring_is_open_to_more_than_one_household(self):
        send(a_guest(), YES)
        self.assertEqual(send(a_guest(), {**YES, "household": "Cedar"}).status_code, 409)
        self.assertEqual(self.change("share", key="salad", on=True).status_code, 200)
        self.assertEqual(send(a_guest(), {**YES, "household": "Cedar"}).status_code, 200)

    def test_a_dish_two_households_bring_stays_open_to_several(self):
        for household in ("Birch", "Cedar"):
            send(a_guest(), {**YES, "household": household, "dishes": ["drinks"]})
        self.assertEqual(self.refused("share", key="drinks", on=False), "More than one family is bringing Drinks. Leave it open to several families.")
        self.assertTrue(Dish.objects.get(key="drinks").shared)
        # With one household left, it can be for one household again.
        send(self.host, {"key": "cedar"}, "/api/host/delete")
        self.assertEqual(self.change("share", key="drinks", on=False).status_code, 200)

    def test_the_host_takes_a_dish_as_his_own_and_guests_are_no_longer_offered_it(self):
        self.assertEqual(self.change("host", key="salad", on=True).status_code, 200)
        self.assertNotIn("salad", self.offered())
        self.assertEqual([dish["label"] for dish in a_guest().get("/api/invite").json()["table"][0]["dishes"]], ["Roast chicken", "Gravy", "Salad"])
        self.assertEqual(send(a_guest(), YES).json()["error"], "Salad is already taken by the Alder family. Please pick something else.")
        # And gives it back.
        self.change("host", key="salad", on=False)
        self.assertEqual(send(a_guest(), YES).status_code, 200)

    def test_the_host_cannot_take_a_dish_that_a_household_brings(self):
        send(a_guest(), YES)
        self.assertEqual(self.refused("host", key="salad", on=True), "Salad is already taken by the Birch family.")
        self.assertFalse(Dish.objects.get(key="salad").host)

    def test_a_dish_the_host_shares_is_the_hosts_and_open_to_guests(self):
        self.change("share", key="gravy", on=True)
        self.assertIn("gravy", self.offered())
        self.assertEqual(send(a_guest(), {**YES, "dishes": ["gravy"]}).status_code, 200)
        # A guest brings it now: the host cannot make it the host's alone again.
        self.assertEqual(self.refused("share", key="gravy", on=False), "Gravy is already taken by the Birch family.")

    def test_a_dish_a_household_brings_cannot_leave_the_menu_and_one_nobody_brings_can(self):
        guest = a_guest()
        send(guest, YES)
        self.assertEqual(self.refused("on_menu", key="salad", on=False), "The Birch family is bringing Salad. Change or delete their reply first.")
        self.assertTrue(Dish.objects.get(key="salad").on_menu)
        self.assertEqual(self.change("on_menu", key="rolls", on=False).status_code, 200)
        self.assertNotIn("rolls", self.offered())
        self.assertIn("Rolls and butter", self.listed())
        self.assertFalse(Dish.objects.get(key="rolls").on_menu)
        self.assertEqual(self.change("on_menu", key="rolls", on=False).status_code, 200)
        send(guest, {"coming": False, "household": "Birch"})
        self.assertEqual(self.change("on_menu", key="salad", on=False).status_code, 200)
        self.assertFalse(Dish.objects.get(key="salad").on_menu)
        self.assertEqual(Reply.objects.count(), 1)

    def test_the_panel_is_told_why_a_dish_cannot_leave_the_menu_in_the_words_of_the_refusal(self):
        send(a_guest(), {**YES, "dishes": ["salad", "drinks", "other"]})
        held = {row["key"]: row["held"] for row in self.host.get("/api/host").json()["menu"]}
        self.assertEqual(held["salad"], "The Birch family is bringing Salad. Change or delete their reply first.")
        self.assertEqual(held["drinks"], "The Birch family is bringing Drinks. Change or delete their reply first.")
        self.assertEqual({key for key, why in held.items() if why}, {"salad", "drinks"})
        # The same words come back when the host tries all the same.
        self.assertEqual(self.refused("on_menu", key="salad", on=False), held["salad"])

    # --- a dish's picture ---

    def pictures(self):
        return {row["label"]: (row["drawing"], row["picked"]) for row in self.host.get("/api/host").json()["menu"]}

    def test_a_dishs_picture_follows_the_words_of_its_present_name(self):
        self.assertEqual(
            {label: drawing for label, (drawing, _picked) in self.pictures().items()},
            {
                "Roast chicken": "covered dish",
                "Gravy": "covered dish",
                "Mashed potatoes": "mashed potatoes",
                "Salad": "salad",
                "Rolls and butter": "rolls",
                "Pumpkin pie": "pumpkin pie",
                "Another dessert": "dessert",
                "Drinks": "drinks",
                "Other": "covered dish",
            },
        )
        for label, drawing in (("Sweet Potato mash", "sweet potatoes"), ("Corn or another vegetable", "corn"), ("Green bean casserole", "green bean casserole"), ("Cranberry sauce", "cranberries"), ("Cheese board", "appetizer"), ("Brussels sprouts", "covered dish")):
            self.assertEqual(drawings.from_name(label), drawing, label)

    def test_a_renamed_dish_gets_the_picture_of_its_new_name_and_not_of_its_first(self):
        # The fault this guards: a picture that hung on the name a dish was first given.
        self.change("rename", key="salad", label="Brussels sprouts")
        self.assertEqual(self.pictures()["Brussels sprouts"], ("covered dish", False))
        self.change("rename", key="salad", label="Apple pie")
        self.assertEqual(self.pictures()["Apple pie"], ("pumpkin pie", False))
        # The dinner table that guests see has the same picture.
        send(a_guest(), YES)
        self.assertEqual(a_guest().get("/api/invite").json()["table"][1]["dishes"], [{"key": "salad", "label": "Apple pie", "drawing": "pumpkin pie"}])

    def test_the_host_picks_a_picture_and_the_pick_stays_through_a_rename_until_it_is_given_back(self):
        self.assertEqual(self.change("picture", key="gravy", drawing="mashed potatoes").status_code, 200)
        self.assertEqual(self.pictures()["Gravy"], ("mashed potatoes", True))
        self.change("rename", key="gravy", label="Corn gravy")
        self.assertEqual(self.pictures()["Corn gravy"], ("mashed potatoes", True))
        # An empty pick gives the choice back to the name.
        self.assertEqual(self.change("picture", key="gravy", drawing="").status_code, 200)
        self.assertEqual(self.pictures()["Corn gravy"], ("corn", False))

    def test_code_from_before_the_picture_can_still_add_a_dish(self):
        # The column arrives on a site before the code that knows it. The older code names no picture for a new dish.
        with connection.cursor() as cursor:
            cursor.execute(
                "insert into events_dish (event_id, key, label, shared, host, place) values (%s, 'cider', 'Cider', false, false, 99)",
                [Event.objects.get().pk],
            )
        self.assertEqual(self.pictures()["Cider"], ("drinks", False))
        cider = Dish.objects.get(key="cider")
        self.assertTrue(cider.on_menu)
        self.assertEqual(cider.group, Dish.ANY)

    def test_a_picture_that_is_not_one_is_refused_and_the_panel_is_told_which_there_are(self):
        self.assertEqual(self.refused("picture", key="gravy", drawing="a rubber duck"), "That picture is not one of the pictures.")
        self.assertEqual(self.pictures()["Gravy"], ("covered dish", False))
        self.assertEqual(self.host.get("/api/host").json()["drawings"], list(drawings.NAMES))
        self.assertEqual((len(drawings.NAMES), drawings.NAMES[-1]), (13, "covered dish"))

    def test_a_reply_that_was_made_for_an_older_menu_is_refused_with_the_menu_as_it_is_now(self):
        self.change("on_menu", key="salad", on=False)
        late = send(a_guest(), YES)
        self.assertEqual((late.status_code, late.json()["error"]), (409, "The list of dishes has just changed. Please pick again."))
        self.assertNotIn("salad", [dish["key"] for dish in late.json()["dishes"]])

    # --- the order ---

    def test_the_host_puts_the_dishes_in_another_order_and_guests_get_it(self):
        self.change("move", key="drinks", by=-1)
        self.change("move", key="mashed potatoes", by=1)
        self.assertEqual(self.offered(), ["salad", "mashed potatoes", "rolls", "pumpkin pie", "drinks", "dessert", "other"])
        # The form's list is the whole menu in the host's order: the host's own dishes stand where the host put them.
        self.assertEqual(self.in_the_form()[-1], "other")
        self.assertEqual([key for key in self.in_the_form() if not key.endswith("(host)")], self.offered())
        self.assertEqual([key for key in self.in_the_form() if key.endswith("(host)")], [f"{dish['key']} (host)" for dish in self.host.get("/api/host").json()["menu"] if dish["host"] and not dish["shared"]])
        # A move off either end changes nothing.
        self.assertEqual(self.change("move", key="roast chicken", by=-1).status_code, 200)
        self.assertEqual(self.change("move", key="dessert", by=1).status_code, 200)
        self.assertEqual(self.listed(), ["Roast chicken", "Gravy", "Salad", "Mashed potatoes", "Rolls and butter", "Pumpkin pie", "Drinks", "Another dessert", "Other"])

    def test_the_hosts_view_gives_the_same_list_of_dishes_as_a_guests_form_gets(self):
        self.change("host", key="salad", on=True)
        for_the_form = [dish["key"] + (" (host)" if dish["host"] else "") for dish in self.host.get("/api/host").json()["dishes"]]
        self.assertEqual(for_the_form, self.in_the_form())
        self.assertIn("salad (host)", for_the_form)

    def test_a_dish_off_the_menu_is_absent_for_guests_and_a_save_that_names_it_is_refused(self):
        Dish.objects.filter(key="rolls").update(on_menu=False)
        self.assertNotIn("rolls", self.in_the_form())
        self.assertIn("Rolls and butter", self.listed())
        self.assertIn("gravy (host)", self.in_the_form())
        Dish.objects.filter(key="gravy").update(on_menu=False)
        form = a_guest().get("/api/invite").json()
        self.assertNotIn("gravy", [dish["key"] for dish in form["dishes"]])
        self.assertNotIn("Gravy", [dish["label"] for dish in form["table"][0]["dishes"]])
        self.assertNotIn("Rolls and butter", self.host.get("/api/host").json()["open_dishes"])
        late = send(a_guest(), {**YES, "dishes": ["rolls"]})
        self.assertEqual((late.status_code, late.json()["error"]), (409, "The list of dishes has just changed. Please pick again."))
        self.assertNotIn("rolls", [dish["key"] for dish in late.json()["dishes"]])

    def test_a_guest_cannot_change_the_menu(self):
        answer = send(a_guest(), {"change": "on_menu", "key": "salad", "on": False}, "/api/host/menu")
        self.assertEqual(answer.status_code, 403)
        self.assertEqual(Dish.objects.filter(event=self.event).count(), 8)


@override_settings(INVITE_CODE=CODE)
class OneChangeAtATimeTest(TransactionTestCase):
    """Real transactions on the real database. This test holds the event's lock, and sees the other side wait for it,
    so each order is forced: a writer that does not take the lock fails here, whatever the timing."""

    def setUp(self):
        self.event = a_supper(starts_at=datetime.datetime(2999, 10, 3, 23, 0, tzinfo=datetime.UTC), reply_by=datetime.date(2999, 9, 20), last_day=datetime.date(2999, 10, 4), guest_code=CODE)

    def waits_for(self, first, then):
        answer = []

        def run():
            try:
                answer.append(then())
            finally:
                connection.close()

        waiting = threading.Thread(target=run)
        try:
            with transaction.atomic():
                Event.objects.select_for_update().get(pk=self.event.pk)
                waiting.start()
                self.assert_it_waits_for_this_connection(waiting)
                first()
        finally:
            waiting.join(timeout=30)
        return answer[0]

    def assert_it_waits_for_this_connection(self, thread):
        deadline = time.monotonic() + 30
        while thread.is_alive() and time.monotonic() < deadline:
            with connection.cursor() as cursor:
                cursor.execute("SELECT count(*) FROM pg_locks WHERE NOT granted AND pg_backend_pid() = ANY(pg_blocking_pids(pid))")
                if cursor.fetchone()[0]:
                    return
            time.sleep(0.01)
        self.fail("It did not wait for the event's lock.")

    def hide_salad(self):
        try:
            menu.change(self.event, "on_menu", key="salad", on=False)
            return "hidden"
        except menu.Refused as refused:
            return str(refused)

    def test_a_hide_that_comes_after_a_reply_is_refused(self):
        guest = a_guest()
        sent = []
        answer = self.waits_for(lambda: sent.append(send(guest, YES).status_code), self.hide_salad)
        self.assertEqual(sent, [200])
        self.assertEqual(answer, "The Birch family is bringing Salad. Change or delete their reply first.")
        self.assertTrue(Dish.objects.get(key="salad").on_menu)
        self.assertEqual(Reply.objects.count(), 1)

    def test_a_reply_that_comes_after_a_hide_is_refused(self):
        guest = a_guest()
        stamp = guest.get("/api/invite").json()["stamp"]
        hidden = []
        answer = self.waits_for(lambda: hidden.append(self.hide_salad()), lambda: send(guest, {**YES, "stamp": stamp}).status_code)
        self.assertEqual(hidden, ["hidden"])
        self.assertEqual(answer, 409)
        self.assertFalse(Dish.objects.get(key="salad").on_menu)
        self.assertEqual(Reply.objects.count(), 0)

    def test_two_adds_at_nineteen_dishes_take_the_last_place_once(self):
        for number in range(11):
            menu.change(self.event, "add", label=f"Dish {number}")

        def add_too():
            try:
                menu.change(self.event, "add", label="Second")
                return "added"
            except menu.Refused as refused:
                return str(refused)

        answer = self.waits_for(lambda: menu.change(self.event, "add", label="First"), add_too)
        self.assertEqual(answer, FULL_BY_ONE)
        self.assertEqual(Dish.objects.filter(event=self.event, on_menu=True).count(), 20)
        self.assertFalse(Dish.objects.filter(key="second").exists())


@override_settings(INVITE_CODE=CODE, HOST_CODE=HOST)
class TheMigrationOverRowsThatExistTest(TransactionTestCase):
    """The real migration, on rows made before it: the host could move any dish anywhere, so a group can be split."""

    def migrate(self, target):
        MigrationExecutor(connection).migrate(target)
        return MigrationExecutor(connection).loader.project_state(target).apps

    def migrate_to_the_code(self):
        """Past this migration too: a test here reads the rows through the models as they are now."""
        return self.migrate(MigrationExecutor(connection).loader.graph.leaf_nodes())

    def tearDown(self):
        executor = MigrationExecutor(connection)
        executor.migrate(executor.loader.graph.leaf_nodes())

    def event_with(self, old, keys, **change):
        event = old.get_model("events", "Event").objects.create(**{**AN_OLD_EVENT, **change})
        for place, key in enumerate(keys):
            # Places with a gap, as a menu from before the places were kept from 0 to the count can have.
            old.get_model("events", "Dish").objects.create(event=event, key=key, label=key.capitalize(), place=place * 2)
        return event.pk

    def order(self, pk):
        return [(dish.place, dish.key, dish.group) for dish in Dish.objects.filter(event_id=pk).order_by("place", "id")]

    def assert_one_block_for_each_group(self, pk):
        rows = self.order(pk)
        self.assertEqual([place for place, _key, _group in rows], list(range(len(rows))))
        groups = [group for _place, _key, group in rows]
        self.assertEqual(len(list(itertools.groupby(groups))), len(set(groups)), rows)

    def test_a_split_order_becomes_blocks_in_order_of_first_appearance_for_each_event(self):
        old = self.migrate(BEFORE_0013)
        split = self.event_with(old, ["turkey", "deviled eggs", "stuffing", "cider", "gravy"], guest_code=CODE)
        any_first = self.event_with(old, ["cheese", "turkey", "crackers", "gravy"], guest_code=None, name="Second supper")
        self.migrate_to_the_code()
        self.assertEqual(
            self.order(split),
            [(0, "turkey", "thanksgiving"), (1, "stuffing", "thanksgiving"), (2, "gravy", "thanksgiving"), (3, "deviled eggs", "any"), (4, "cider", "any")],
        )
        self.assertEqual(
            self.order(any_first),
            [(0, "cheese", "any"), (1, "crackers", "any"), (2, "turkey", "thanksgiving"), (3, "gravy", "thanksgiving")],
        )
        self.assertTrue(all(dish.on_menu for dish in Dish.objects.all()))

    def test_after_it_the_host_can_add_change_a_group_and_move_a_group(self):
        pk = self.event_with(self.migrate(BEFORE_0013), ["turkey", "deviled eggs", "stuffing", "cider", "gravy"], guest_code=CODE)
        self.migrate_to_the_code()
        host = a_host()
        for body in (
            {"change": "add", "label": "Apple pie"},
            {"change": "group", "key": "cider", "group": "christmas"},
            {"change": "move_group", "group": "christmas", "by": -1},
            {"change": "group_on", "group": "any", "on": False},
        ):
            answer = send(host, body, "/api/host/menu")
            self.assertEqual(answer.status_code, 200, (body, answer.content))
            self.assert_one_block_for_each_group(pk)
        self.assertEqual(
            [key for _place, key, _group in self.order(pk)],
            ["turkey", "stuffing", "gravy", "cider", "deviled eggs", "apple pie"],
        )
        self.assertEqual(host.get("/api/host").json()["menu"][-1]["key"], menu.OTHER)

    def test_a_reply_keeps_its_dishes_across_it_and_back(self):
        old = self.migrate(BEFORE_0013)
        pk = self.event_with(old, ["turkey", "deviled eggs", "stuffing", "cider"], guest_code=CODE)
        picks = old.get_model("events", "Dish").objects.filter(event_id=pk, key__in=["deviled eggs", "stuffing"])
        reply = old.get_model("events", "Reply").objects.create(event_id=pk, household="Birch", household_key="birch", coming=True, headcount=2)
        reply.dishes.add(*picks)

        self.migrate_to_the_code()
        self.assertEqual(sorted(Reply.objects.get(pk=reply.pk).dishes.values_list("key", flat=True)), ["deviled eggs", "stuffing"])
        self.assertEqual(menu.bringing(Dish.objects.get(event_id=pk, key="stuffing")), ["Birch"])
        with self.assertRaises(menu.Refused):
            menu.change(Event.objects.get(pk=pk), "on_menu", key="stuffing", on=False)

        back = self.migrate(BEFORE_0013)
        kept = back.get_model("events", "Reply").objects.get(pk=reply.pk)
        self.assertEqual(sorted(kept.dishes.values_list("key", flat=True)), ["deviled eggs", "stuffing"])

    def test_dishes_that_share_a_place_keep_the_order_they_were_added_in(self):
        old = self.migrate(BEFORE_0013)
        event = old.get_model("events", "Event").objects.create(**AN_OLD_EVENT, guest_code=CODE)
        for key in ("turkey", "cider", "gravy", "cheese", "stuffing"):
            old.get_model("events", "Dish").objects.create(event=event, key=key, label=key.capitalize(), place=3)
        self.migrate_to_the_code()
        self.assertEqual(
            self.order(event.pk),
            [(0, "turkey", "thanksgiving"), (1, "gravy", "thanksgiving"), (2, "stuffing", "thanksgiving"), (3, "cider", "any"), (4, "cheese", "any")],
        )

    def test_an_event_with_no_dishes_stays_as_it_is_and_can_add_one(self):
        old = self.migrate(BEFORE_0013)
        empty = self.event_with(old, [], guest_code=CODE)
        self.event_with(old, ["turkey", "cider", "gravy"], guest_code=None, name="Second supper")
        self.migrate_to_the_code()
        self.assertEqual(self.order(empty), [])
        menu.change(Event.objects.get(pk=empty), "add", label="Apple pie")
        self.assertEqual(self.order(empty), [(0, "apple pie", "any")])

    def test_a_menu_of_one_group_keeps_its_order_and_closes_its_gaps(self):
        old = self.migrate(BEFORE_0013)
        thanksgiving = self.event_with(old, ["gravy", "turkey", "stuffing"], guest_code=CODE)
        any_occasion = self.event_with(old, ["cider", "cheese"], guest_code=None, name="Second supper")
        self.migrate_to_the_code()
        self.assertEqual(self.order(thanksgiving), [(0, "gravy", "thanksgiving"), (1, "turkey", "thanksgiving"), (2, "stuffing", "thanksgiving")])
        self.assertEqual(self.order(any_occasion), [(0, "cider", "any"), (1, "cheese", "any")])


@override_settings(INVITE_CODE=CODE, HOST_CODE=HOST)
class ThanksgivingGroupTest(AtAKnownTime):
    def test_the_fixture_names_that_group_and_the_backfill_tags_only_those_keys(self):
        fixture = json.loads(Path("events/fixtures/thanksgiving_dinner.json").read_text())
        dishes = [row["fields"] for row in fixture if row["model"] == "events.dish"]
        self.assertEqual([row["key"] for row in dishes], list(THANKSGIVING_KEYS))
        self.assertEqual({row["group"] for row in dishes}, {"thanksgiving"})
        event = an_event(name="Second supper", guest_code=None)
        Dish.objects.create(event=event, key="turkey", label="Turkey", place=0)
        Dish.objects.create(event=event, key="cider", label="Cider", place=1)
        supper = a_supper()
        tag_thanksgiving_fixture(apps, None)
        self.assertEqual(Dish.objects.get(event=event, key="turkey").group, Dish.THANKSGIVING)
        self.assertEqual(Dish.objects.get(event=event, key="cider").group, Dish.ANY)
        self.assertTrue(Dish.objects.get(event=event, key="cider").on_menu)
        self.assertEqual(Dish.objects.get(event=supper, key="gravy").group, Dish.THANKSGIVING)
        self.assertEqual(Dish.objects.get(event=supper, key="roast chicken").group, Dish.ANY)


@override_settings(INVITE_CODE=CODE, HOST_CODE=HOST)
class MenuGroupTest(AtAKnownTime):
    def setUp(self):
        super().setUp()
        self.event = a_supper()
        self.host = a_host()

    def change(self, what, **more):
        return send(self.host, {"change": what, **more}, "/api/host/menu")

    def refused(self, what, **more):
        answer = self.change(what, **more)
        self.assertEqual(answer.status_code, 400, answer.content)
        return answer.json()["error"]

    def keys(self):
        return list(Dish.objects.filter(event=self.event).order_by("place").values_list("key", flat=True))

    def test_the_groups_a_change_may_name_are_the_dish_groups(self):
        from typing import get_args

        from events.api import MenuIn

        named = {value for part in get_args(MenuIn.model_fields["group"].annotation) for value in get_args(part)}
        self.assertEqual(named, {key for key, _label in Dish.GROUPS})

    def test_a_dish_moves_only_inside_its_group_and_a_group_swaps_with_the_neighbor_block(self):
        self.assertEqual(self.change("group", key="drinks", group="christmas").status_code, 200)
        self.assertEqual(self.change("group", key="dessert", group="christmas").status_code, 200)
        self.assertEqual(self.keys()[-2:], ["drinks", "dessert"])
        self.change("move", key="dessert", by=-1)
        self.assertEqual(self.keys()[-2:], ["dessert", "drinks"])
        stayed = self.keys()
        self.change("move", key="drinks", by=1)
        any_last = [key for key in stayed if Dish.objects.get(event=self.event, key=key).group == Dish.ANY][-1]
        self.change("move", key=any_last, by=1)
        self.assertEqual(self.keys(), stayed)
        self.change("group", key="drinks", group="christmas")
        self.assertEqual(self.keys(), stayed)
        self.change("move_group", group="christmas", by=-1)
        self.assertEqual(self.keys()[:2], ["dessert", "drinks"])
        swapped = self.keys()
        self.change("move_group", group="christmas", by=-1)
        self.change("move_group", group="any", by=1)
        self.assertEqual(self.keys(), swapped)

    def test_a_new_dish_joins_the_end_of_its_group(self):
        self.change("group", key="drinks", group="christmas")
        self.assertEqual(self.change("add", label="Ham", group="christmas").status_code, 200)
        self.assertEqual(self.keys()[-2:], ["drinks", "ham"])
        self.assertEqual(Dish.objects.get(key="ham").group, Dish.CHRISTMAS)
        self.assertTrue(Dish.objects.get(key="ham").on_menu)
        self.change("add", label="Cheese")
        keys = self.keys()
        self.assertEqual(keys[-2:], ["drinks", "ham"])
        self.assertEqual(keys[keys.index("drinks") - 1], "cheese")
        self.assertEqual(Dish.objects.get(key="cheese").group, Dish.ANY)

    def test_hiding_a_group_hides_what_it_can_and_says_which_dishes_stayed_and_why(self):
        for key in ("salad", "drinks", "rolls"):
            self.change("group", key=key, group="christmas")
        guest = a_guest()
        send(guest, {**YES, "dishes": ["salad", "drinks"]})
        send(a_guest(), {**YES, "household": "Cedar", "dishes": ["drinks"]})
        hidden = self.change("group_on", group="christmas", on=False)
        self.assertEqual(hidden.status_code, 200, hidden.content)
        self.assertEqual(
            hidden.json()["note"],
            "Still on the menu, because a family is bringing it: Salad (Birch), Drinks (Birch, Cedar). To hide a dish, change or delete that family's reply first.",
        )
        self.assertFalse(Dish.objects.get(key="rolls").on_menu)
        self.assertTrue(Dish.objects.get(key="salad").on_menu)
        self.assertTrue(Dish.objects.get(key="drinks").on_menu)
        # What the panel draws from the same answer.
        rows = {row["key"]: row for row in hidden.json()["host"]["menu"]}
        self.assertEqual((rows["rolls"]["on_menu"], rows["salad"]["on_menu"]), (False, True))
        # The replies still read, for the guest and for the host, and guests may no longer pick the hidden dish.
        self.assertEqual(guest.get("/api/invite").json()["reply"]["dishes"], ["salad", "drinks"])
        households = {row["household"]: row["reply"]["brings"] for row in self.host.get("/api/host").json()["households"]}
        self.assertEqual(households, {"Birch": ["Salad", "Drinks"], "Cedar": ["Drinks"]})
        self.assertNotIn("rolls", [dish["key"] for dish in a_guest().get("/api/invite").json()["dishes"]])

    def test_a_change_that_leaves_every_dish_as_asked_has_no_note(self):
        self.assertIsNone(self.change("group_on", group="any", on=False).json()["note"])
        self.assertIsNone(self.change("group_on", group="any", on=True).json()["note"])
        self.assertIsNone(self.change("rename", key="salad", label="Green salad").json()["note"])
        # A dish that was hidden before anyone could bring it is not said to have stayed.
        self.change("group", key="rolls", group="christmas")
        self.change("group_on", group="christmas", on=False)
        self.assertIsNone(self.change("group_on", group="christmas", on=False).json()["note"])

    def test_showing_a_group_that_would_pass_the_limit_shows_none_of_it(self):
        for key in ("salad", "rolls", "drinks"):
            self.change("group", key=key, group="christmas")
        self.change("group_on", group="christmas", on=False)
        for number in range(15):
            self.assertEqual(self.change("add", label=f"Dish {number}").status_code, 200)
        self.assertEqual(Dish.objects.filter(event=self.event, on_menu=True).count(), 20)
        self.assertEqual(self.refused("group_on", group="christmas", on=True), FULL_BY_THREE_ELSEWHERE)
        self.assertEqual(Dish.objects.filter(event=self.event, group=Dish.CHRISTMAS, on_menu=True).count(), 0)
        # Room for all three: they all come on.
        for number in range(3):
            self.change("on_menu", key=f"dish {number}", on=False)
        self.assertEqual(self.change("group_on", group="christmas", on=True).status_code, 200)
        self.assertEqual(Dish.objects.filter(event=self.event, on_menu=True).count(), 20)

    def on_menu(self):
        return Dish.objects.filter(event=self.event, on_menu=True).count()

    def test_a_group_shown_over_the_limit_is_helped_only_by_hiding_dishes_in_another_group(self):
        for number in range(12):
            self.assertEqual(self.change("add", label=f"Dish {number}", group="christmas").status_code, 200)
        for number in range(4):
            self.change("on_menu", key=f"dish {number}", on=False)
        for number in (12, 13):
            self.assertEqual(self.change("add", label=f"Dish {number}", group="christmas").status_code, 200)
        self.assertEqual(self.on_menu(), 18)
        full_by_two = 'A menu can show at most 20 dishes besides "Other". Hide 2 dishes in other groups first, then try again.'
        self.assertEqual(self.refused("group_on", group="christmas", on=True), full_by_two)
        for number in (4, 5):
            self.change("on_menu", key=f"dish {number}", on=False)
        self.assertEqual(self.refused("group_on", group="christmas", on=True), full_by_two)
        for key in ("rolls", "dessert"):
            self.assertEqual(self.change("on_menu", key=key, on=False).status_code, 200)
        self.assertEqual(self.change("group_on", group="christmas", on=True).status_code, 200)
        self.assertEqual(Dish.objects.filter(event=self.event, group=Dish.CHRISTMAS, on_menu=False).count(), 0)
        self.assertEqual(self.on_menu(), 20)

    def test_a_group_one_dish_over_the_limit_says_so_in_the_singular(self):
        for number in range(12):
            self.change("add", label=f"Dish {number}", group="christmas")
        self.change("on_menu", key="dish 0", on=False)
        self.change("add", label="Dish 12", group="christmas")
        self.assertEqual(self.refused("group_on", group="christmas", on=True), 'A menu can show at most 20 dishes besides "Other". Hide 1 dish in another group first, then try again.')
        self.assertEqual(self.change("on_menu", key="rolls", on=False).status_code, 200)
        self.assertEqual(self.change("group_on", group="christmas", on=True).status_code, 200)

    def test_a_group_of_more_than_twenty_says_to_turn_dishes_on_one_by_one_and_that_works(self):
        for number in range(12):
            self.change("add", label=f"Dish {number}")
        self.change("on_menu", key="salad", on=False)
        self.change("add", label="Dish 12")
        self.assertEqual(Dish.objects.filter(event=self.event, group=Dish.ANY).count(), 21)
        self.assertEqual(self.refused("group_on", group="any", on=True), TOO_BIG_TO_SHOW)
        self.assertEqual(self.change("group_on", group="any", on=False).status_code, 200)
        self.assertEqual(self.on_menu(), 0)
        self.assertEqual(self.refused("group_on", group="any", on=True), TOO_BIG_TO_SHOW)
        keys = list(Dish.objects.filter(event=self.event).order_by("place").values_list("key", flat=True))
        for key in keys[:20]:
            self.assertEqual(self.change("on_menu", key=key, on=True).status_code, 200)
        self.assertEqual(self.on_menu(), 20)
        self.assertEqual(self.refused("on_menu", key=keys[20], on=True), FULL_BY_ONE)
        self.assertEqual(self.change("on_menu", key=keys[0], on=False).status_code, 200)
        self.assertEqual(self.change("on_menu", key=keys[20], on=True).status_code, 200)

    def test_a_group_that_is_all_on_or_all_off_can_be_set_again(self):
        self.assertEqual(self.change("group_on", group="any", on=True).status_code, 200)
        self.change("group_on", group="any", on=False)
        self.assertEqual([dish["key"] for dish in a_guest().get("/api/invite").json()["dishes"]], ["other"])
        self.assertEqual(self.change("group_on", group="any", on=False).status_code, 200)
        self.change("group_on", group="any", on=True)
        self.assertIn("salad", [dish["key"] for dish in a_guest().get("/api/invite").json()["dishes"]])

    def test_a_group_with_no_dishes_cannot_be_switched_or_moved(self):
        self.assertEqual(self.refused("group_on", group="christmas", on=True), "That group has no dishes.")
        self.assertEqual(self.refused("move_group", group="christmas", by=1), "That group has no dishes.")
        with self.assertRaises(menu.Refused) as caught:
            menu.change(self.event, "group", key="salad", group="nope")
        self.assertEqual(str(caught.exception), "That group is not one of the groups.")
        self.assertEqual(Dish.objects.get(key="salad").group, Dish.ANY)

    def test_a_group_that_appears_twice_refuses_each_change_of_groups_and_nothing_is_written(self):
        Dish.objects.filter(key="salad").update(group=Dish.CHRISTMAS)
        def rows():
            return list(Dish.objects.filter(event=self.event).order_by("id").values_list("key", "group", "place", "on_menu"))

        before = rows()
        for what, more in (
            ("add", {"label": "Apple pie"}),
            ("group", {"key": "rolls", "group": "thanksgiving"}),
            ("group_on", {"group": "christmas", "on": False}),
            ("move_group", {"group": "christmas", "by": -1}),
        ):
            self.assertEqual(self.refused(what, **more), OUT_OF_ORDER, what)
            self.assertEqual(rows(), before, what)

    def test_christmas_starters_plant_once_and_a_full_menu_refuses_them_whole(self):
        empty = an_event(name="Christmas supper", guest_code="christmas-code")
        self.assertEqual([starter.label for starter in menu.starters("christmas")], ["Ham", "Scalloped potatoes", "Green beans", "Dinner rolls", "Cranberry sauce", "Pecan pie", "Christmas cookies", "Eggnog"])
        self.assertEqual(menu.starters("any"), ())
        menu.plant(empty, "christmas", every_key("christmas"))
        planted = list(Dish.objects.filter(event=empty).order_by("place"))
        self.assertEqual(
            [(dish.key, dish.label, dish.shared, dish.host) for dish in planted],
            [
                ("ham", "Ham", False, True),
                ("scalloped potatoes", "Scalloped potatoes", False, False),
                ("green beans", "Green beans", False, False),
                ("dinner rolls", "Dinner rolls", False, False),
                ("cranberry sauce", "Cranberry sauce", False, False),
                ("pecan pie", "Pecan pie", False, False),
                ("christmas cookies", "Christmas cookies", True, False),
                ("eggnog", "Eggnog", True, False),
            ],
        )
        self.assertTrue(all(dish.group == Dish.CHRISTMAS and dish.on_menu for dish in planted))
        menu.plant(empty, "christmas", every_key("christmas"))
        self.assertEqual(Dish.objects.filter(event=empty).count(), 8)
        with self.assertRaises(menu.Refused) as caught:
            menu.plant(empty, "christmas-santa", every_key("christmas-santa"))
        self.assertEqual(str(caught.exception), "That group is not one of the groups.")
        ham = Dish.objects.get(event=empty, key="ham")
        ham.on_menu = False
        ham.group = Dish.ANY
        ham.save(update_fields=["on_menu", "group"])
        menu.plant(empty, "christmas", every_key("christmas"))
        ham.refresh_from_db()
        self.assertFalse(ham.on_menu)
        self.assertEqual(ham.group, Dish.ANY)
        self.assertEqual(Dish.objects.filter(event=empty, key="ham").count(), 1)
        Dish.objects.filter(event=self.event).delete()
        Dish.objects.create(event=self.event, key="glazed ham", label="HAM", place=0)
        with self.assertRaises(menu.Refused) as folded:
            menu.plant(self.event, "christmas", every_key("christmas"))
        self.assertEqual(str(folded.exception), 'Two dishes are named "Ham".')
        self.assertEqual(list(Dish.objects.filter(event=self.event).values_list("key", flat=True)), ["glazed ham"])
        Dish.objects.filter(event=self.event).delete()
        Dish.objects.bulk_create(Dish(event=self.event, key=f"dish {number}", label=f"Dish {number}", place=number) for number in range(14))
        with self.assertRaises(menu.Refused) as full:
            menu.plant(self.event, "christmas", every_key("christmas"))
        self.assertEqual(str(full.exception), 'A menu can show at most 20 dishes besides "Other". Hide 2 dishes first, then try again.')
        self.assertEqual(Dish.objects.filter(event=self.event).count(), 14)
        # Hidden dishes take no place, so the same starters fit once two are hidden.
        Dish.objects.filter(event=self.event, key__in=("dish 0", "dish 1")).update(on_menu=False)
        menu.plant(self.event, "christmas", every_key("christmas"))
        self.assertEqual(Dish.objects.filter(event=self.event).count(), 22)
        self.assertEqual(Dish.objects.filter(event=self.event, on_menu=True).count(), 20)

    def test_only_the_keys_it_names_are_planted_in_the_starters_order(self):
        empty = an_event(name="Christmas supper", guest_code="christmas-code")
        menu.plant(empty, "christmas", ["eggnog", "ham", "ham"])
        self.assertEqual(list(Dish.objects.filter(event=empty).order_by("place").values_list("key", "place", "host", "shared")), [("ham", 0, True, False), ("eggnog", 1, False, True)])

    def test_no_keys_plant_nothing_and_an_unknown_key_refuses_the_whole_call(self):
        empty = an_event(name="Christmas supper", guest_code="christmas-code")
        menu.plant(empty, "christmas", [])
        self.assertEqual(Dish.objects.filter(event=empty).count(), 0)
        with self.assertRaises(menu.Refused) as caught:
            menu.plant(empty, "christmas", ["ham", "turkey"])
        self.assertEqual(str(caught.exception), "That dish is not one of this menu's dishes.")
        self.assertEqual(Dish.objects.filter(event=empty).count(), 0)

    def test_thanksgiving_starters_come_from_the_fixture_and_plant_with_their_group(self):
        fixture = json.loads(Path("events/fixtures/thanksgiving_dinner.json").read_text())
        rows = [row["fields"] for row in fixture if row["model"] == "events.dish"]
        self.assertEqual(
            [tuple(starter) for starter in menu.starters("thanksgiving")],
            [(row["key"], row["label"], row["shared"], row["host"]) for row in rows],
        )
        self.assertEqual(len(rows), 14)
        empty = an_event(name="Thanksgiving supper", guest_code="thanksgiving-code")
        menu.plant(empty, "thanksgiving", every_key("thanksgiving"))
        planted = list(Dish.objects.filter(event=empty).order_by("place"))
        self.assertEqual([dish.key for dish in planted], [row["key"] for row in rows])
        self.assertEqual([dish.place for dish in planted], list(range(14)))
        self.assertTrue(all(dish.group == Dish.THANKSGIVING and dish.on_menu for dish in planted))
        menu.plant(empty, "thanksgiving", every_key("thanksgiving"))
        self.assertEqual(Dish.objects.filter(event=empty).count(), 14)
        # The picture of section 24: both sets on one event, with one set hidden.
        with self.assertRaises(menu.Refused):
            menu.plant(empty, "christmas", every_key("christmas"))
        menu.change(empty, "group_on", group="thanksgiving", on=False)
        menu.plant(empty, "christmas", every_key("christmas"))
        self.assertEqual(Dish.objects.filter(event=empty).count(), 22)
        self.assertEqual(set(Dish.objects.filter(event=empty, on_menu=True).values_list("group", flat=True)), {Dish.CHRISTMAS})
