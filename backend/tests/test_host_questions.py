"""The questions behind Edit: what the host changes, and what each setting means for a reply."""

import datetime
import json
import threading

from django.db import connection
from django.test import TransactionTestCase, override_settings

from events import questions, replies
from events.models import Answer, Event, InvitedHousehold, Question, Reply

from .test_access import CODE, AtAKnownTime, a_supper
from .test_host import HOST, a_host
from .test_replies import YES, a_guest, send

BUILT_IN = ["coming", "household", "headcount", "names", "dishes", "food_note"]


@override_settings(INVITE_CODE=CODE, HOST_CODE=HOST)
class HostQuestionsTest(AtAKnownTime):
    def setUp(self):
        super().setUp()
        self.event = a_supper()
        self.host = a_host()

    def change(self, what, **more):
        return send(self.host, {"change": what, **more}, "/api/host/questions")

    def done(self, what, **more):
        answer = self.change(what, **more)
        self.assertEqual(answer.status_code, 200, answer.content)
        return answer.json()["host"]

    def refused(self, what, **more):
        answer = self.change(what, **more)
        self.assertEqual(answer.status_code, 400, answer.content)
        return answer.json()["error"]

    def add(self, words, kind="yes_no", choices=()):
        """Add one of the host's own questions. Its key."""
        return self.done("add", words=words, kind=kind, choices=list(choices))["questions"][-1]["key"]

    def view(self):
        return self.host.get("/api/host").json()

    def rows(self):
        return {row["key"]: row for row in self.view()["questions"]}

    def asked(self):
        return [question["key"] for question in a_guest().get("/api/invite").json()["questions"]]

    def reply_of(self, household):
        return next(row["reply"] for row in self.view()["households"] if row["household"] == household)

    # --- the panel, and each change ---

    def test_the_panel_lists_every_question_with_its_settings_the_built_in_ones_first(self):
        key = self.add("Will you stay over?")
        self.assertEqual([row["key"] for row in self.view()["questions"]], [*BUILT_IN, key])
        self.assertEqual(
            self.rows()["household"],
            {"key": "household", "words": "Last name", "kind": "built_in", "choices": [], "asked": True, "required": True, "answered": 0, "locked": None, "note": None},
        )
        self.assertEqual(
            self.rows()[key],
            {"key": key, "words": "Will you stay over?", "kind": "yes_no", "choices": [], "asked": True, "required": False, "answered": 0, "locked": None, "note": None},
        )
        # The form the host uses to reply for a family has the questions that are asked, and their mark.
        self.assertEqual([question["key"] for question in self.view()["asked"]], [*BUILT_IN, key])
        self.assertEqual(self.view()["stamp"], a_guest().get("/api/invite").json()["stamp"])

    def test_a_change_that_does_not_name_exactly_what_it_needs_is_not_understood(self):
        key = self.add("Will you stay over?")
        # A change that leaves out what it needs, or names more: a missing "on" must not read as "off".
        for body in (
            {"change": "ask", "key": key},
            {"change": "words", "key": key},
            {"change": "words", "key": key, "words": "Staying?", "on": True},
            {"change": "add", "words": "A pet?", "kind": "yes_no"},
            {"change": "kind", "key": key, "kind": "text"},
            {"change": "remove", "key": key},
        ):
            answer = send(self.host, body, "/api/host/questions")
            self.assertEqual((answer.status_code, answer.json()["error"]), (400, "The change was not understood. Please reload the page, then try again."), body)
        # A value of the wrong sort.
        for body in (
            {"change": "require", "key": key, "on": "yes"},
            {"change": "add", "words": "A pet?", "kind": "a number", "choices": []},
            {"change": "move", "key": key, "by": 2},
            {"change": "burn", "key": key},
        ):
            answer = send(self.host, body, "/api/host/questions")
            self.assertEqual((answer.status_code, answer.json()["error"]), (400, "The reply was not understood. Please reload the page, then try again."), body)
        self.assertEqual(Question.objects.count(), 7)
        self.assertEqual(self.rows()[key]["words"], "Will you stay over?")

    def test_any_question_can_be_reworded_and_the_form_has_the_new_words(self):
        key = self.add("Will you stay over?")
        self.done("words", key="household", words="  Family name ")
        self.done("words", key=key, words="Do you stay the night?")
        said = {question["key"]: question["words"] for question in a_guest().get("/api/invite").json()["questions"]}
        self.assertEqual((said["household"], said[key]), ("Family name", "Do you stay the night?"))
        self.assertEqual(self.refused("words", key=key, words="   "), "Please type the question.")
        self.assertEqual(self.refused("words", key=key, words="x" * 81), "A question can have at most 80 characters.")
        self.assertEqual(self.refused("words", key="no such", words="Hello?"), "That question is no longer in the list.")

    def test_a_question_that_is_not_asked_leaves_the_form_and_stays_in_the_panel(self):
        key = self.add("Will you stay over?")
        self.done("ask", key=key, on=False)
        self.done("ask", key="names", on=False)
        self.assertEqual(self.asked(), ["coming", "household", "headcount", "dishes", "food_note"])
        self.assertEqual([(row["key"], row["asked"]) for row in self.view()["questions"] if not row["asked"]], [("names", False), (key, False)])
        self.done("ask", key="names", on=True)
        self.assertEqual(self.asked(), BUILT_IN)

    def test_the_host_adds_questions_of_three_kinds_at_the_end_each_optional_and_asked(self):
        stay = self.add("Will you stay over?")
        drink = self.add("What do you drink?", "text")
        meal = self.add("Which meal?", "choice", [" Fish ", "Beef", "", "No  meat"])
        rows = self.rows()
        self.assertEqual([(rows[key]["kind"], rows[key]["choices"], rows[key]["required"], rows[key]["asked"]) for key in (stay, drink, meal)], [("yes_no", [], False, True), ("text", [], False, True), ("choice", ["Fish", "Beef", "No meat"], False, True)])
        self.assertEqual(list(rows)[-3:], [stay, drink, meal])
        # A key is never made from the words, and no two are the same.
        self.assertEqual(len({stay, drink, meal}), 3)
        self.assertTrue(all(key.startswith("q-") and "stay" not in key for key in (stay, drink, meal)))
        # A guest gets the choices to pick from.
        self.assertEqual(a_guest().get("/api/invite").json()["questions"][-1], {"key": meal, "words": "Which meal?", "kind": "choice", "required": False, "choices": ["Fish", "Beef", "No meat"]})

    def test_what_a_new_question_needs(self):
        self.assertEqual(self.refused("add", words=" ", kind="text", choices=[]), "Please type the question.")
        for choices in ([], ["Fish"], [f"Choice {number}" for number in range(9)]):
            self.assertEqual(self.refused("add", words="Which meal?", kind="choice", choices=choices), "A multiple-choice question needs 2 to 8 choices, one on a line.")
        self.assertEqual(self.refused("add", words="Which meal?", kind="choice", choices=["Fish", "x" * 41]), "A choice can have at most 40 characters.")
        self.assertEqual(self.refused("add", words="Which meal?", kind="choice", choices=["Fish", "fish"]), "Two choices are the same.")
        self.assertEqual(Question.objects.count(), 6)
        # Only a multiple-choice question has choices.
        pet = self.add("A pet?", "yes_no", ["Dog", "Cat"])
        self.assertEqual(self.rows()[pet]["choices"], [])

    def test_an_event_has_at_most_ten_questions_of_the_hosts_own(self):
        for number in range(10):
            self.add(f"Question {number}?")
        self.assertEqual(self.refused("add", words="One more?", kind="yes_no", choices=[]), "There can be at most 10 questions of your own.")
        self.assertEqual(Question.objects.count(), 16)

    def test_the_host_moves_any_question_but_the_first_one_place_and_the_ends_stay(self):
        stay, pet = self.add("Will you stay over?"), self.add("A pet?")
        # A new question goes to the end.
        self.assertEqual(self.asked(), [*BUILT_IN, stay, pet])
        # One of the host's own goes up between two built-in questions.
        self.done("move", key=stay, by=-1)
        self.done("move", key=stay, by=-1)
        self.assertEqual(self.asked(), ["coming", "household", "headcount", "names", stay, "dishes", "food_note", pet])
        # A built-in question moves too.
        self.done("move", key="names", by=-1)
        self.done("move", key="food_note", by=1)
        self.assertEqual(self.asked(), ["coming", "household", "names", "headcount", stay, "dishes", pet, "food_note"])
        # The panel and the form the host replies with have the same order.
        self.assertEqual([row["key"] for row in self.view()["questions"]], self.asked())
        self.assertEqual([question["key"] for question in self.view()["asked"]], self.asked())
        # The ends stay: the second place is the highest, because "Can you make it?" is first.
        self.done("move", key="household", by=-1)
        self.done("move", key="food_note", by=1)
        self.assertEqual(self.asked(), ["coming", "household", "names", "headcount", stay, "dishes", pet, "food_note"])
        # A question that is not asked keeps its place, and has it again when it is asked.
        self.done("need", key="names", need="not asked")
        self.done("move", key="headcount", by=-1)
        self.assertEqual([row["key"] for row in self.view()["questions"]][:4], ["coming", "household", "headcount", "names"])
        # A question that is not asked moves as any other does.
        self.done("move", key="names", by=-1)
        self.assertEqual([row["key"] for row in self.view()["questions"]][:4], ["coming", "household", "names", "headcount"])
        self.done("need", key="names", need="required")
        self.assertEqual(self.asked()[:4], ["coming", "household", "names", "headcount"])

    def test_can_you_make_it_stays_first(self):
        self.assertEqual(self.refused("move", key="coming", by=1), '"Can you make it?" stays first: a No ends the form there.')
        self.assertEqual(self.asked(), BUILT_IN)

    def test_a_reply_does_not_depend_on_the_order_of_the_questions(self):
        key = self.add("Will you stay over?")
        for _ in range(5):
            self.done("move", key=key, by=-1)
        self.done("move", key="household", by=1)
        self.assertEqual(self.asked()[:4], ["coming", key, "headcount", "household"])
        saved = send(a_guest(), {**YES, "answers": {key: "yes"}}).json()["reply"]
        self.assertEqual((saved["household"], saved["headcount"], saved["answers"]), ("Birch", 2, {key: "yes"}))
        # A No needs the last name, wherever that question stands, and nothing else.
        self.assertEqual(send(a_guest(), {"coming": False, "household": "Rowan"}).json()["reply"]["coming"], False)
        self.assertEqual(send(a_guest(), {"coming": False}).json()["error"], "Please type your last name.")

    def test_one_word_sets_whether_a_question_is_asked_and_whether_it_must_be_answered(self):
        key = self.add("Will you stay over?")
        settings = lambda which: [self.rows()[which][name] for name in ("asked", "required")]
        self.done("need", key=key, need="required")
        self.assertEqual(settings(key), [True, True])
        self.done("need", key="names", need="optional")
        self.assertEqual(settings("names"), [True, False])
        # A question that is not asked keeps whether it must be answered, for when it is asked again.
        self.done("need", key=key, need="not asked")
        self.assertEqual(settings(key), [False, True])
        self.done("need", key=key, need="optional")
        self.assertEqual(settings(key), [True, False])
        for body in ({"change": "need", "key": key}, {"change": "need", "key": key, "need": "required", "on": True}):
            self.assertEqual(send(self.host, body, "/api/host/questions").json()["error"], "The change was not understood. Please reload the page, then try again.", body)
        self.assertEqual(send(self.host, {"change": "need", "key": key, "need": "sometimes"}, "/api/host/questions").status_code, 400)
        self.assertEqual(settings(key), [True, False])

    def test_a_built_in_question_keeps_its_kind_and_cannot_be_removed(self):
        words = "A built-in question can be reworded, moved, and switched off. Its kind cannot change, and it cannot be removed."
        self.assertEqual(self.refused("kind", key="names", kind="yes_no", choices=[]), words)
        self.assertEqual(self.refused("remove", key="names", on=True), words)
        self.assertEqual(self.asked(), BUILT_IN)

    def test_a_question_that_families_answered_keeps_its_kind_and_says_why(self):
        key = self.add("Which meal?", "choice", ["Fish", "Beef"])
        self.assertEqual(self.done("kind", key=key, kind="choice", choices=["Fish", "Beef", "Beans"])["questions"][-1]["choices"], ["Fish", "Beef", "Beans"])
        send(a_guest(), {**YES, "answers": {key: "Beans"}})
        send(a_guest(), {**YES, "household": "Cedar", "dishes": ["rolls"], "answers": {key: "Fish"}})
        why = "2 families answered this question. Remove it to change its kind."
        self.assertEqual((self.rows()[key]["answered"], self.rows()[key]["locked"]), (2, why))
        self.assertEqual(self.refused("kind", key=key, kind="text", choices=[]), why)
        self.assertEqual(self.refused("kind", key=key, kind="choice", choices=["Fish", "Beef"]), why)
        self.assertEqual(self.rows()[key]["choices"], ["Fish", "Beef", "Beans"])
        # Its words and its two switches can still change.
        self.done("words", key=key, words="Which main dish?")
        self.done("require", key=key, on=True)
        self.done("ask", key=key, on=False)
        self.assertEqual([self.rows()[key][name] for name in ("words", "required", "asked")], ["Which main dish?", True, False])

    def test_a_question_with_no_answers_goes_at_once_and_one_with_answers_only_when_the_host_means_it(self):
        empty, answered = self.add("A pet?"), self.add("Will you stay over?")
        send(a_guest(), {**YES, "answers": {answered: "yes"}})
        self.done("remove", key=empty, on=False)
        self.assertEqual(self.refused("remove", key=answered, on=False), "1 family answered this question. Press Remove again to remove it with their answers.")
        self.assertEqual(Answer.objects.count(), 1)
        self.done("remove", key=answered, on=True)
        self.assertEqual((self.asked(), Answer.objects.count()), (BUILT_IN, 0))
        # The household's reply stays.
        self.assertEqual(self.reply_of("Birch")["answers"], {})

    def test_the_panel_says_what_a_setting_means_for_a_reply(self):
        self.done("ask", key="coming", on=False)
        self.done("require", key="household", on=False)
        self.done("ask", key="headcount", on=False)
        self.done("ask", key="dishes", on=False)
        notes = {row["key"]: row["note"] for row in self.view()["questions"]}
        self.assertEqual(
            notes,
            {
                "coming": "A reply then means yes: guests have no way to say no.",
                "household": 'A reply with no last name is saved as "Guest".',
                "headcount": "The total of people then says how many families gave no number.",
                "names": None,
                "dishes": "The table then shows your dishes only.",
                "food_note": None,
            },
        )

    # --- what a setting means for a reply ---

    def test_can_you_make_it_not_asked_or_left_empty_means_yes(self):
        self.done("ask", key="coming", on=False)
        # What is sent for a question that is not asked is ignored.
        self.assertEqual(send(a_guest(), {**YES, "coming": False}).json()["reply"]["coming"], True)
        self.done("ask", key="coming", on=True)
        self.done("require", key="coming", on=False)
        left_empty = {name: value for name, value in YES.items() if name != "coming"}
        self.assertEqual(send(a_guest(), {**left_empty, "household": "Cedar", "dishes": ["rolls"]}).json()["reply"]["coming"], True)
        self.assertEqual(send(a_guest(), {"coming": False, "household": "Maple"}).json()["reply"]["coming"], False)

    def test_a_reply_with_no_last_name_is_a_guest_with_a_number_of_its_own(self):
        self.done("ask", key="household", on=False)
        InvitedHousehold.objects.create(event=self.event, household="Guest", household_key="guest", place=0)
        first, second = a_guest(), a_guest()
        # A name that is sent all the same is ignored.
        self.assertEqual(send(first, {**YES, "household": "Birch"}).json()["reply"]["household"], "Guest")
        self.assertEqual(send(second, {**YES, "household": None, "dishes": ["rolls"]}).json()["reply"]["household"], "Guest 2")
        # Only the browser that sent it changes it: the same browser again is the same reply.
        self.assertEqual(send(first, {**YES, "headcount": 5}).json()["reply"], {**send(first, {**YES, "headcount": 5}).json()["reply"], "household": "Guest", "headcount": 5})
        self.assertEqual(Reply.objects.count(), 2)
        # The invited list cannot match it: a family named Guest on the list has not replied.
        self.assertEqual([(row["household"], row["invited"], bool(row["reply"])) for row in self.view()["households"]], [("Guest", True, False), ("Guest", False, True), ("Guest 2", False, True)])
        # And a family that types the name Guest is another household.
        self.done("ask", key="household", on=True)
        self.assertEqual(send(a_guest(), {**YES, "household": "Guest", "dishes": ["dessert"]}).status_code, 200)
        self.assertEqual(Reply.objects.count(), 3)

    def test_the_host_replies_for_views_and_removes_a_reply_with_no_name(self):
        self.done("ask", key="household", on=False)
        send(a_guest(), YES)
        send(a_guest(), {**YES, "dishes": ["rolls"]})
        # The host names the reply by its key in the list, also when the form asks for no name.
        key = next(row["key"] for row in self.view()["households"] if row["household"] == "Guest 2")
        changed = send(self.host, {**YES, "household": None, "key": key, "headcount": 7, "dishes": ["rolls"]}, "/api/host/reply")
        self.assertEqual((changed.status_code, changed.json()["reply"]["household"], changed.json()["reply"]["headcount"]), (200, "Guest 2", 7))
        self.assertEqual(Reply.objects.count(), 2)
        # With no name, the host makes a new one.
        self.assertEqual(send(self.host, {**YES, "household": None, "dishes": ["dessert"]}, "/api/host/reply").json()["reply"]["household"], "Guest 3")
        key = next(row["key"] for row in self.view()["households"] if row["household"] == "Guest 2")
        self.assertEqual(send(self.host, {"key": key}, "/api/host/delete").json()["deleted"], True)
        self.assertEqual([row["household"] for row in self.view()["households"]], ["Guest", "Guest 3"])
        # A number is not given twice while its reply is there: the next one is after the highest.
        self.assertEqual(send(a_guest(), {**YES, "dishes": ["drinks"]}).json()["reply"]["household"], "Guest 4")

    def test_the_host_changes_the_one_reply_it_opened_when_two_show_the_same_name(self):
        # A reply with no name shows "Guest"; a family can be named Guest too.
        self.done("ask", key="household", on=False)
        send(a_guest(), YES)
        self.done("ask", key="household", on=True)
        send(a_guest(), {**YES, "household": "Guest", "dishes": ["rolls"]})
        rows = [row for row in self.view()["households"] if row["household"] == "Guest"]
        self.assertEqual([row["reply"]["dishes"] for row in rows], [["salad"], ["rolls"]])
        no_name, named = (row["key"] for row in rows)
        # The answer names the reply that was saved by its key: the page shows that one after the save.
        self.assertEqual(send(self.host, {**YES, "household": "Guest", "key": named, "headcount": 8, "dishes": ["rolls"]}, "/api/host/reply").json()["key"], named)
        self.assertEqual(send(self.host, {**YES, "household": "Guest", "key": no_name, "headcount": 9}, "/api/host/reply").json()["key"], no_name)
        self.assertEqual({row["key"]: row["reply"]["headcount"] for row in self.view()["households"]}, {no_name: 9, named: 8})
        # Another spelling of the family's name is taken; another name is not: a reply keeps its family.
        self.assertEqual(send(self.host, {**YES, "household": "GUEST", "key": named, "dishes": ["rolls"]}, "/api/host/reply").json()["reply"]["household"], "GUEST")
        words = "A reply keeps its family. To give it another name, delete it, then reply for the family again."
        for key, dishes in ((named, ["rolls"]), (no_name, ["salad"])):
            self.assertEqual(send(self.host, {**YES, "household": "Miller", "key": key, "dishes": dishes}, "/api/host/reply").json()["error"], words)
        self.assertEqual(Reply.objects.count(), 2)
        # A reply that was removed in the meantime is not made again.
        send(self.host, {"key": named}, "/api/host/delete")
        gone = send(self.host, {**YES, "household": "Guest", "key": named, "dishes": ["rolls"]}, "/api/host/reply")
        self.assertEqual((gone.status_code, gone.json()["error"]), (409, "That reply is no longer there."))
        # A guest cannot name a reply by a key: only the host's route reads it.
        other = a_guest()
        send(other, {**YES, "household": "Cedar", "key": no_name, "headcount": 1, "dishes": ["dessert"]})
        self.assertEqual({row["household"]: row["reply"]["headcount"] for row in self.view()["households"]}, {"Guest": 9, "Cedar": 1})

    def test_a_last_name_that_may_be_left_empty(self):
        self.done("require", key="household", on=False)
        browser = a_guest()
        self.assertEqual(send(browser, {**YES, "household": " "}).json()["reply"]["household"], "Guest")
        self.assertEqual(send(a_guest(), {**YES, "household": "Cedar", "dishes": ["rolls"]}).json()["reply"]["household"], "Cedar")
        # The household gives its name later, from its own browser: its reply takes the name.
        self.assertEqual(send(browser, {**YES, "household": "Birch"}).json()["reply"]["household"], "Birch")
        self.assertEqual(sorted(Reply.objects.values_list("household", flat=True)), ["Birch", "Cedar"])
        # And from then on that browser changes the reply under its name.
        self.assertEqual(send(browser, {**YES, "household": "Birch", "headcount": 4}).json()["reply"]["headcount"], 4)
        # A name that another household has is still another household's.
        self.assertEqual(send(a_guest(), {**YES, "household": "Birch"}).status_code, 409)

    def test_no_number_of_people_is_counted_as_a_family_that_gave_none(self):
        self.done("require", key="headcount", on=False)
        send(a_guest(), {**YES, "headcount": None})
        send(a_guest(), {**YES, "household": "Cedar", "headcount": 3, "dishes": ["rolls"]})
        self.assertEqual(self.view()["totals"], {"replied": 2, "coming": 2, "not_coming": 0, "people": 3, "guests": 3, "no_number": 1})
        # A number that is typed must still be a number of people.
        self.assertEqual(send(a_guest(), {**YES, "household": "Maple", "headcount": 0, "dishes": ["dessert"]}).json()["error"], "Please type how many are coming, as a number.")
        self.done("ask", key="headcount", on=False)
        self.assertEqual(send(a_guest(), {**YES, "household": "Maple", "headcount": 6, "dishes": ["dessert"]}).json()["reply"]["headcount"], 0)

    def test_no_names_and_no_dish(self):
        self.done("require", key="names", on=False)
        self.done("require", key="dishes", on=False)
        saved = send(a_guest(), {"coming": True, "household": "Birch", "headcount": 2}).json()
        self.assertEqual((saved["reply"]["names"], saved["reply"]["dishes"]), (None, []))
        # A household that brings nothing has a seat at the table all the same: the page draws its mark there.
        self.assertEqual([(seat["household"], len(seat["dishes"])) for seat in saved["table"]], [("Alder", 2), ("Birch", 0)])
        with_dish = send(a_guest(), {"coming": True, "household": "Cedar", "headcount": 2, "dishes": ["rolls"]}).json()
        self.assertEqual([(seat["household"], seat["names"]) for seat in with_dish["table"]], [("Alder", None), ("Birch", None), ("Cedar", None)])

    def test_when_the_dishes_are_not_asked_the_table_has_the_hosts_dishes_only_and_a_reply_keeps_what_it_had(self):
        birch = a_guest()
        send(birch, YES)
        self.done("ask", key="dishes", on=False)
        self.assertEqual([(seat["household"], len(seat["dishes"])) for seat in a_guest().get("/api/invite").json()["table"]], [("Alder", 2), ("Birch", 0)])
        # The household changes its reply: what it sends for the dishes is ignored, and its dish stays its own.
        self.assertEqual(send(birch, {**YES, "headcount": 3, "dishes": ["rolls"]}).status_code, 200)
        self.assertEqual(self.reply_of("Birch")["dishes"], ["salad"])
        # A new reply has no dish.
        self.assertEqual(send(a_guest(), {**YES, "household": "Cedar", "dishes": ["rolls"]}).json()["reply"]["dishes"], [])
        self.done("ask", key="dishes", on=True)
        self.assertEqual([(seat["household"], len(seat["dishes"])) for seat in a_guest().get("/api/invite").json()["table"]], [("Alder", 2), ("Birch", 1), ("Cedar", 0)])

    def test_a_question_that_is_not_asked_keeps_what_a_reply_had(self):
        birch = a_guest()
        send(birch, {**YES, "food_note": "No nuts"})
        self.done("ask", key="names", on=False)
        self.done("ask", key="food_note", on=False)
        send(birch, {**YES, "names": "Somebody else", "food_note": "Nothing", "headcount": 3})
        reply = self.reply_of("Birch")
        self.assertEqual((reply["names"], reply["food_note"], reply["headcount"]), ("Karl and Ute", "No nuts", 3))

    def test_the_note_for_the_cook_can_be_made_a_must(self):
        self.done("require", key="food_note", on=True)
        self.assertEqual(send(a_guest(), YES).json()["error"], "Please type the note for the cook.")
        self.assertEqual(send(a_guest(), {**YES, "food_note": "None"}).status_code, 200)

    def test_a_question_of_the_hosts_own_that_must_be_answered(self):
        key = self.add("Will you stay over?")
        birch = a_guest()
        send(birch, YES)
        self.done("require", key=key, on=True)
        refused = send(a_guest(), {**YES, "household": "Cedar", "dishes": ["rolls"], "answers": {key: None}}).json()
        self.assertEqual((refused["error"], refused["field"]), ('Please answer "Will you stay over?".', key))
        # Answers that are left out are checked all the same: the reply has none for it.
        self.assertEqual(send(birch, {**YES, "headcount": 3}).json()["error"], 'Please answer "Will you stay over?".')
        self.assertEqual(self.reply_of("Birch")["headcount"], 2)
        self.assertEqual(send(birch, {**YES, "headcount": 3, "answers": {key: "yes"}}).status_code, 200)
        # Now it has one, and a page that sends no answers leaves it.
        self.assertEqual(send(birch, {**YES, "headcount": 4}).json()["reply"]["answers"], {key: "yes"})
        # It cannot be cleared from the thanks page.
        self.assertEqual(send(birch, {"answers": {key: None}}, "/api/answers").json()["error"], 'Please answer "Will you stay over?".')
        # A No needs no answer.
        self.assertEqual(send(a_guest(), {"coming": False, "household": "Maple"}).status_code, 200)

    def test_a_multiple_choice_answer_is_one_of_the_choices_and_each_choice_is_counted(self):
        key = self.add("Which meal?", "choice", ["Fish", "Beef", "Beans"])
        self.assertEqual(send(a_guest(), {**YES, "answers": {key: "Lamb"}}).json()["error"], 'The answer to "Which meal?" must be one of its choices.')
        send(a_guest(), {**YES, "answers": {key: "Fish"}})
        send(a_guest(), {**YES, "household": "Cedar", "dishes": ["rolls"], "answers": {key: "Fish"}})
        send(a_guest(), {**YES, "household": "Maple", "dishes": ["dessert"], "answers": {key: "Beans"}})
        send(a_guest(), {**YES, "household": "Rowan", "dishes": ["drinks"]})
        self.assertEqual(
            self.view()["counts"],
            [{"key": key, "words": "Which meal?", "said": [{"answer": "Fish", "households": 2}, {"answer": "Beef", "households": 0}, {"answer": "Beans", "households": 1}], "none": 1}],
        )

    # --- a page that was opened before the questions changed ---

    def test_a_reply_from_a_page_with_older_questions_is_refused_whole_with_the_questions_as_they_are_now(self):
        page = a_guest()
        seen = page.get("/api/invite").json()["stamp"]
        key = self.add("Will you stay over?")
        answer = send(page, {**YES, "stamp": seen})
        self.assertEqual((answer.status_code, answer.json()["error"]), (409, "The questions have just changed. Please look at your answers, then send again."))
        self.assertEqual(Reply.objects.count(), 0)
        now = page.get("/api/invite").json()
        self.assertEqual((answer.json()["questions"], answer.json()["stamp"]), (now["questions"], now["stamp"]))
        self.assertEqual(answer.json()["questions"][-1]["key"], key)
        # With the questions as they are now, the reply is taken.
        self.assertEqual(send(page, {**YES, "stamp": now["stamp"]}).status_code, 200)
        # The same holds for the answers alone, and for each kind of change.
        # A question in other words is a change too: the guest must see the words that the answer is to.
        for what, more in (
            ("words", {"key": "names", "words": "Who is at your table?"}),
            ("require", {"key": key, "on": True}),
            ("kind", {"key": key, "kind": "text", "choices": []}),
            ("ask", {"key": key, "on": False}),
            ("ask", {"key": "food_note", "on": False}),
        ):
            before = self.view()["stamp"]
            self.done(what, **more)
            self.assertNotEqual(self.view()["stamp"], before, what)
            self.assertEqual(send(page, {"answers": {}, "stamp": before}, "/api/answers").status_code, 409, what)
            self.assertEqual(send(page, {**YES, "headcount": 5, "stamp": before}).status_code, 409, what)
        # A question that is not asked can change without a new mark: no form has it.
        before = self.view()["stamp"]
        self.done("words", key=key, words="Do you stay the night?")
        self.assertEqual(self.view()["stamp"], before)
        # What is sent with no mark at all is not a reply from this site's page.
        for path, body in (("/api/reply", YES), ("/api/answers", {"answers": {}}), ("/api/host/reply", YES)):
            tab = {} if "host" in path else {"X-Hosting-Event": str(page.get("/api/invite").json()["invitation"])}
            answer = (self.host if "host" in path else page).post(path, data=json.dumps(body), content_type="application/json", headers=tab)
            self.assertEqual((answer.status_code, answer.json()["error"]), (400, "The reply was not understood. Please reload the page, then try again."), path)
        self.assertEqual(self.reply_of("Birch")["headcount"], 2)

    def test_the_host_replies_for_a_family_by_the_same_settings(self):
        key = self.add("Will you stay over?")
        self.done("require", key=key, on=True)
        self.done("ask", key="names", on=False)
        self.assertEqual(send(self.host, YES, "/api/host/reply").json()["error"], 'Please answer "Will you stay over?".')
        saved = send(self.host, {**YES, "answers": {key: "no"}, "stamp": self.view()["stamp"]}, "/api/host/reply").json()
        self.assertEqual((saved["reply"]["names"], saved["reply"]["answers"]), (None, {key: "no"}))
        self.assertEqual(send(self.host, {**YES, "household": "Cedar", "dishes": ["rolls"], "stamp": "an older mark"}, "/api/host/reply").status_code, 409)


class QuestionsAndRepliesAtOnceTest(TransactionTestCase):
    """Real transactions on the real database."""

    def run_both(self, first, second):
        outcome = {}
        ready = threading.Barrier(2)

        def run(name, act):
            try:
                ready.wait(timeout=10)
                outcome[name] = act()
            finally:
                connection.close()

        threads = [threading.Thread(target=run, args=("first", first)), threading.Thread(target=run, args=("second", second))]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join(timeout=30)
        return outcome

    def an_event(self) -> Event:
        return a_supper(starts_at=datetime.datetime(2999, 10, 3, 23, 0, tzinfo=datetime.UTC), reply_by=datetime.date(2999, 9, 20), last_day=datetime.date(2999, 10, 4), guest_code=CODE)

    def test_two_replies_with_no_name_in_the_same_instant_get_two_numbers(self):
        event = self.an_event()
        questions.change(event, "ask", key="household", on=False)
        with override_settings(INVITE_CODE=CODE):
            one, two = a_guest(), a_guest()
            outcome = self.run_both(lambda: send(one, YES).json()["reply"]["household"], lambda: send(two, {**YES, "dishes": ["rolls"]}).json()["reply"]["household"])
        self.assertEqual(sorted(outcome.values()), ["Guest", "Guest 2"])
        self.assertEqual(sorted(Reply.objects.values_list("household_key", flat=True)), [f"{replies.NO_NAME}1", f"{replies.NO_NAME}2"])

    def test_a_reply_is_checked_against_the_questions_before_a_change_or_after_it_never_half(self):
        event = self.an_event()
        Question.objects.create(event=event, key="stay", words="Will you stay over?", kind=Question.YES_NO, place=6)
        with override_settings(INVITE_CODE=CODE):
            guest = a_guest()
            seen = guest.get("/api/invite").json()["stamp"]

            def require():
                questions.change(event, "require", key="stay", on=True)
                return "changed"

            outcome = self.run_both(require, lambda: send(guest, {**YES, "stamp": seen}).status_code)
        # The reply was first and is saved, or the change was first and the reply is refused for its older questions.
        self.assertIn(outcome["second"], (200, 409))
        self.assertEqual(Reply.objects.count(), 1 if outcome["second"] == 200 else 0)
        self.assertTrue(Question.objects.get(key="stay").required)
