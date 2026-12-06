"""The practice run: the host tries the reply form, each check is the real one, and nothing is saved."""

import datetime
import threading

from django.db import connection
from django.test import TransactionTestCase, override_settings

from events.models import Answer, Question, Reply

from .test_access import CODE, AtAKnownTime, a_supper
from .test_host import HOST, a_host
from .test_replies import YES, a_guest, send


def practice(host, body):
    return send(host, body, "/api/host/practice")


@override_settings(INVITE_CODE=CODE, HOST_CODE=HOST)
class PracticeRunTest(AtAKnownTime):
    def setUp(self):
        super().setUp()
        self.event = a_supper()
        self.host = a_host()

    def saved(self):
        """Everything a reply writes, as it is in the database now."""
        return (
            sorted(Reply.objects.values_list("household", "coming", "headcount", "names", "other_detail")),
            sorted(Answer.objects.values_list("reply__household", "question__key", "value")),
            sorted(Reply.dishes.through.objects.values_list("reply__household", "dish__key")),
        )

    def test_a_practice_run_answers_as_a_real_reply_does_and_saves_nothing(self):
        Question.objects.create(event=self.event, key="stay", words="Will you stay over?", kind=Question.YES_NO, place=6)
        body = {**YES, "dishes": ["salad", "other"], "other_detail": "Glazed ham", "answers": {"stay": "yes"}}
        answer = practice(self.host, body)
        self.assertEqual(answer.status_code, 200, answer.content)
        # What a guest would get: the reply, and the dinner table with the practice family's plates on it as its own.
        self.assertEqual(
            answer.json()["reply"],
            {"household": "Birch", "coming": True, "headcount": 2, "names": "Karl and Ute", "dishes": ["salad", "other"], "other_detail": "Glazed ham", "food_note": None, "answers": {"stay": "yes"}},
        )
        self.assertEqual([(seat["household"], seat["yours"], [dish["label"] for dish in seat["dishes"]]) for seat in answer.json()["table"]], [("Alder", False, ["Roast chicken", "Gravy"]), ("Birch", True, ["Salad", "Glazed ham"])])
        # Nothing is saved, and nothing changed for anyone else.
        self.assertEqual(self.saved(), ([], [], []))
        view = self.host.get("/api/host").json()
        self.assertEqual((view["households"], view["totals"]["replied"], [seat["household"] for seat in view["table"]]), ([], 0, ["Alder"]))
        self.assertEqual([seat["household"] for seat in a_guest().get("/api/invite").json()["table"]], ["Alder"])
        # The dish is still free: a real guest takes it.
        self.assertEqual(send(a_guest(), {**YES, "household": "Cedar"}).status_code, 200)

    def test_each_refusal_is_the_real_one_in_the_same_words(self):
        Question.objects.create(event=self.event, key="stay", words="Will you stay over?", kind=Question.YES_NO, required=True, place=6)
        send(a_guest(), {**YES, "household": "Cedar", "answers": {"stay": "no"}})
        before = self.saved()
        for body in (
            {**YES, "household": " ", "dishes": ["rolls"], "answers": {"stay": "yes"}},
            {**YES, "dishes": ["salad"], "answers": {"stay": "yes"}},
            {**YES, "dishes": ["no such dish"], "answers": {"stay": "yes"}},
            {**YES, "dishes": ["rolls"], "headcount": 0, "answers": {"stay": "yes"}},
            {**YES, "dishes": ["rolls"]},
            {**YES, "dishes": ["rolls"], "answers": {"stay": "yes"}, "stamp": "an older mark"},
            {"household": "Birch"},
        ):
            # The same body as a real reply from a guest, on a browser of its own.
            real, tried = send(a_guest(), body), practice(self.host, body)
            self.assertNotEqual(real.status_code, 200, body)
            self.assertEqual((tried.status_code, tried.json()["error"]), (real.status_code, real.json()["error"]), body)
        self.assertEqual(self.saved(), before)
        # What is not a reply at all is not understood, as on the real address.
        self.assertEqual(practice(self.host, "yes").json()["error"], "The reply was not understood. Please reload the page, then try again.")

    def test_a_practice_run_under_a_name_that_has_a_reply_is_asked_about_as_a_guest_is_and_saves_nothing(self):
        # As a real reply by the host (the host, 2026-10-23): a name that has a reply is asked about, not replaced.
        send(a_guest(), {**YES, "food_note": "No nuts"})
        before = self.saved()
        for sent in ({**YES, "headcount": 5, "names": "All of us", "dishes": ["rolls"]}, {"coming": False, "household": "Birch"}):
            answer = practice(self.host, sent)
            self.assertEqual((answer.status_code, answer.json()["taken"]["household"]), (409, "Birch"), sent)
        self.assertEqual(self.saved(), before)
        self.assertEqual(self.host.get("/api/host").json()["households"][0]["reply"]["headcount"], 2)

    def test_a_practice_run_with_no_last_name_uses_up_no_guest_number(self):
        Question.objects.filter(event=self.event, key="household").update(asked=False)
        self.assertEqual(practice(self.host, YES).json()["reply"]["household"], "Guest")
        self.assertEqual(practice(self.host, YES).json()["reply"]["household"], "Guest")
        # The first real reply with no name is still "Guest".
        self.assertEqual(send(a_guest(), YES).json()["reply"]["household"], "Guest")

    def test_only_the_host_can_do_a_practice_run(self):
        self.assertEqual(practice(a_guest(), YES).status_code, 403)
        self.assertEqual(self.saved(), ([], [], []))


class PracticeRunsAtOnceTest(TransactionTestCase):
    """Real transactions on the real database: what a practice run writes is taken back, also beside a real reply."""

    def test_a_practice_run_and_a_real_reply_for_one_dish_in_the_same_instant(self):
        a_supper(starts_at=datetime.datetime(2999, 10, 3, 23, 0, tzinfo=datetime.UTC), reply_by=datetime.date(2999, 9, 20), last_day=datetime.date(2999, 10, 4), guest_code=CODE)
        outcome = {}
        ready = threading.Barrier(2)

        def run(name, act):
            try:
                ready.wait(timeout=10)
                outcome[name] = act()
            finally:
                connection.close()

        with override_settings(INVITE_CODE=CODE, HOST_CODE=HOST):
            host, guest = a_host(), a_guest()
            threads = [
                threading.Thread(target=run, args=("practice", lambda: practice(host, {**YES, "household": "Practice"}).status_code)),
                threading.Thread(target=run, args=("guest", lambda: send(guest, YES).status_code)),
            ]
            for thread in threads:
                thread.start()
            for thread in threads:
                thread.join(timeout=30)
        # The real reply is saved whichever came first: a practice run holds no dish once it is over.
        self.assertEqual(outcome["guest"], 200)
        # The practice run was first (the dish was free), or second (the real family has it now).
        self.assertIn(outcome["practice"], (200, 409))
        self.assertEqual(list(Reply.objects.values_list("household", flat=True)), ["Birch"])
