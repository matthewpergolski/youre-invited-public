"""The questions a guest meets, and a household's answers to the host's own."""

from django.test import override_settings

from events import questions
from events.models import Answer, Question, Reply

from .test_access import CODE, AtAKnownTime, a_supper
from .test_replies import YES, a_guest, send


@override_settings(INVITE_CODE=CODE)
class QuestionsTest(AtAKnownTime):
    def setUp(self):
        super().setUp()
        self.event = a_supper()
        self.guest = a_guest()

    def ask(self, words, kind=Question.YES_NO, **more):
        place = self.event.questions.count()
        return Question.objects.create(event=self.event, key=f"q{place}", words=words, kind=kind, place=place, **more)

    def asked(self):
        return self.guest.get("/api/invite").json()["questions"]

    def answers(self, sent, browser=None):
        return send(browser or self.guest, {"answers": sent}, "/api/answers")

    # --- the questions ---

    def test_a_new_event_starts_with_the_six_built_in_questions(self):
        self.assertEqual(
            self.asked(),
            [
                {"key": "coming", "words": "Can you make it?", "kind": "built_in", "required": True, "choices": []},
                {"key": "household", "words": "Last name", "kind": "built_in", "required": True, "choices": []},
                {"key": "headcount", "words": "How many people, including you?", "kind": "built_in", "required": True, "choices": []},
                {"key": "names", "words": "Who's coming?", "kind": "built_in", "required": True, "choices": []},
                {"key": "dishes", "words": "What is your family bringing?", "kind": "built_in", "required": True, "choices": []},
                {"key": "food_note", "words": "Allergies, or anything the cook should know?", "kind": "built_in", "required": False, "choices": []},
            ],
        )

    def test_the_form_asks_the_questions_by_their_places_with_can_you_make_it_first_whatever_its_place(self):
        # A No ends the form at "Can you make it?", so it stays first. Every other question has its place.
        Question.objects.filter(event=self.event, key="names").update(place=1)
        Question.objects.filter(event=self.event, key="household").update(place=3)
        Question.objects.filter(event=self.event, key="coming").update(place=9)
        self.ask("Will you stay over?")
        self.assertEqual([question["key"] for question in self.asked()], ["coming", "names", "headcount", "household", "dishes", "food_note", "q6"])

    def test_the_form_takes_a_questions_words_from_its_row(self):
        Question.objects.filter(event=self.event, key="names").update(words="Who is at your table?")
        self.assertEqual(self.asked()[3]["words"], "Who is at your table?")

    def test_the_hosts_own_questions_come_after_the_built_in_ones_in_the_hosts_order(self):
        self.ask("Will you stay over?")
        self.ask("What do you drink?", Question.TEXT)
        self.assertEqual([(q["words"], q["kind"]) for q in self.asked()[6:]], [("Will you stay over?", "yes_no"), ("What do you drink?", "text")])

    def test_a_question_that_is_not_asked_is_not_shown_and_takes_no_answer(self):
        self.ask("Will you stay over?", asked=False)
        self.assertEqual(len(self.asked()), 6)
        answer = send(self.guest, {**YES, "answers": {"q6": "yes"}})
        self.assertEqual((answer.status_code, answer.json()["error"]), (400, "One of the questions is no longer asked. Please reload the page, then answer again."))
        self.assertEqual(Reply.objects.count(), 0)

    # --- answers with a reply ---

    def test_a_reply_carries_its_answers(self):
        self.ask("Will you stay over?")
        self.ask("What do you drink?", Question.TEXT)
        reply = send(self.guest, {**YES, "answers": {"q6": "no", "q7": "  Cider "}}).json()["reply"]
        self.assertEqual(reply["answers"], {"q6": "no", "q7": "Cider"})
        self.assertEqual(self.guest.get("/api/invite").json()["reply"]["answers"], {"q6": "no", "q7": "Cider"})

    def test_a_wrong_answer_is_refused_in_the_questions_own_words_and_nothing_is_saved(self):
        self.ask("Will you stay over?")
        self.ask("What do you drink?", Question.TEXT)
        for sent, why in (({"q6": "maybe"}, 'The answer to "Will you stay over?" must be yes or no.'), ({"q7": "x" * 201}, 'The answer to "What do you drink?" can have at most 200 characters.')):
            answer = send(self.guest, {**YES, "answers": sent})
            self.assertEqual((answer.status_code, answer.json()["error"]), (400, why))
        self.assertEqual(Reply.objects.count(), 0)

    def test_a_household_that_is_not_coming_has_no_answers(self):
        self.ask("Will you stay over?")
        answer = send(self.guest, {"coming": False, "household": "Birch", "answers": {"q6": "yes"}})
        self.assertEqual((answer.status_code, answer.json()["error"]), (400, "A family that is not coming has no answers."))

    def test_a_page_that_sends_no_answers_leaves_them_as_they_were(self):
        self.ask("Will you stay over?")
        send(self.guest, {**YES, "answers": {"q6": "yes"}})
        self.assertEqual(send(self.guest, {**YES, "headcount": 5}).json()["reply"]["answers"], {"q6": "yes"})

    def test_a_question_that_is_skipped_in_a_new_reply_loses_its_answer(self):
        self.ask("Will you stay over?")
        send(self.guest, {**YES, "answers": {"q6": "yes"}})
        self.assertEqual(send(self.guest, {**YES, "answers": {"q6": ""}}).json()["reply"]["answers"], {})

    def test_a_household_that_is_not_coming_keeps_its_answers_out_of_sight_and_gets_them_back(self):
        self.ask("Will you stay over?")
        self.ask("What do you drink?", Question.TEXT)
        send(self.guest, {**YES, "answers": {"q6": "yes", "q7": "Cider"}})
        self.assertEqual(send(self.guest, {"coming": False, "household": "Birch"}).json()["reply"]["answers"], {})
        self.assertEqual(Answer.objects.count(), 2)
        back = send(self.guest, {**YES, "answers": {"q7": "Tea"}}).json()["reply"]
        self.assertEqual(back["answers"], {"q6": "yes", "q7": "Tea"})

    # --- answers alone ---

    def test_a_question_added_later_is_answered_alone_by_the_household_that_replied(self):
        send(self.guest, {**YES, "food_note": "No nuts"})
        self.ask("Will you stay over?")
        saved = self.answers({"q6": "yes"})
        self.assertEqual((saved.status_code, saved.json()["reply"]["answers"]), (200, {"q6": "yes"}))
        reply = Reply.objects.get()
        self.assertEqual((reply.headcount, reply.food_note, [dish.key for dish in reply.dishes.all()]), (2, "No nuts", ["salad"]))

    def test_an_answer_can_be_changed_and_cleared_later(self):
        self.ask("Will you stay over?")
        self.ask("What do you drink?", Question.TEXT)
        send(self.guest, {**YES, "answers": {"q6": "yes", "q7": "Cider"}})
        self.assertEqual(self.answers({"q6": "no"}).json()["reply"]["answers"], {"q6": "no"})

    def test_another_browser_cannot_add_answers_to_a_households_reply(self):
        self.ask("Will you stay over?")
        send(self.guest, YES)
        answer = self.answers({"q6": "yes"}, a_guest())
        self.assertEqual((answer.status_code, answer.json()["error"]), (409, "Send your reply first. It is the phone or computer that sent it that adds answers to it."))
        self.assertEqual(Answer.objects.count(), 0)

    def test_answers_alone_are_checked_like_a_replys_and_need_a_household_that_is_coming(self):
        self.ask("Will you stay over?")
        send(self.guest, YES)
        self.assertEqual(self.answers({"q6": "maybe"}).status_code, 400)
        self.assertEqual(self.answers({"q9": "yes"}).status_code, 400)
        send(self.guest, {"coming": False, "household": "Birch"})
        self.assertEqual(self.answers({"q6": "yes"}).json()["error"], "A family that is not coming has no answers.")

    def test_a_question_taken_off_the_list_hides_its_answer_and_keeps_it(self):
        question = self.ask("Will you stay over?")
        send(self.guest, {**YES, "answers": {"q6": "yes"}})
        Question.objects.filter(pk=question.pk).update(asked=False)
        self.assertEqual(self.guest.get("/api/invite").json()["reply"]["answers"], {})
        Question.objects.filter(pk=question.pk).update(asked=True)
        self.assertEqual(self.guest.get("/api/invite").json()["reply"]["answers"], {"q6": "yes"})
        self.assertEqual(questions.shown(Reply.objects.get(), questions.own(self.event)), {"q6": "yes"})
