"""The limits on how many emails the site sends in a day: for one invitation, for the whole site, and for feedback.
A full limit skips the email, and what caused it is saved all the same."""

import contextlib
import datetime
import io
import threading
from unittest import mock

from django.db import connection
from django.test import TransactionTestCase, override_settings

from events import mail_limits
from events.mail_limits import (
    DAY_FULL,
    FEEDBACK_A_DAY,
    LAST_FEEDBACK_OF_THE_DAY,
    LAST_OF_THE_DAY,
    LAST_OF_THE_SITES_DAY,
    MAIL_A_DAY,
    MAIL_AN_HOUR,
    SITE_DAY_FULL,
    SITE_MAIL_A_DAY,
)
from events.models import Event, Feedback, Reply, SiteMail

from .test_access import CODE, NOW, AtAKnownTime, a_supper
from .test_feedback import NOTE
from .test_host import HOST, a_host, choose
from .test_mail import ACCOUNT
from .test_new_guest_code import a_guest_of
from .test_replies import YES, a_guest, send

WINTER = "winter-code"
AN_HOUR = datetime.timedelta(hours=1)


def a_winter_tea():
    return a_supper(
        name="Winter Tea",
        starts_at=datetime.datetime(2031, 12, 24, 23, 0, tzinfo=datetime.UTC),
        reply_by=datetime.date(2031, 12, 1),
        last_day=datetime.date(2031, 12, 26),
        guest_code=WINTER,
    )


@override_settings(INVITE_CODE=CODE, HOST_CODE=HOST, MAIL=ACCOUNT, SITE="next", MAIL_STAND_IN="", SITE_URL="")
class MailDayTest(AtAKnownTime):
    def setUp(self):
        super().setUp()
        self.harvest = a_supper()
        Event.objects.update(email_replies=True)
        self.sent = []
        taken = mock.patch("events.mail.deliver", lambda account, message: self.sent.append(message))
        taken.start()
        self.addCleanup(taken.stop)
        errors = contextlib.redirect_stderr(io.StringIO())
        self.log = errors.__enter__()
        self.addCleanup(errors.__exit__, None, None, None)

    def text(self, message):
        return message.get_body(("plain",)).get_content()

    def test_the_101st_email_of_a_day_for_one_invitation_is_skipped_and_the_reply_is_saved(self):
        birch = a_guest()
        headcount = 0
        # The hour lets 30 go: four hours hold the day's 100.
        for hour, emails in enumerate((MAIL_AN_HOUR, MAIL_AN_HOUR, MAIL_AN_HOUR, MAIL_A_DAY - 3 * MAIL_AN_HOUR)):
            self.at(NOW + hour * AN_HOUR)
            for _ in range(emails):
                headcount = headcount % 9 + 1
                self.assertEqual(send(birch, {**YES, "headcount": headcount}).status_code, 200)
        self.assertEqual(len(self.sent), MAIL_A_DAY)
        self.assertIn(LAST_OF_THE_DAY, self.text(self.sent[-1]))
        self.assertNotIn(LAST_OF_THE_DAY, self.text(self.sent[-2]))
        self.assertIn("This is email number 100 for this invitation in one day.", LAST_OF_THE_DAY)
        self.at(NOW + 4 * AN_HOUR)
        answer = send(birch, {**YES, "headcount": 12})
        self.assertEqual((answer.status_code, len(self.sent), Reply.objects.get().headcount), (200, MAIL_A_DAY, 12))
        self.assertIn(f"mail: held back: the limit of a day for this invitation is reached, for invitation {self.harvest.pk}", self.log.getvalue())

    def test_the_201st_email_of_a_day_on_the_whole_site_is_skipped_across_two_invitations(self):
        winter = a_winter_tea()
        Event.objects.update(email_replies=True)
        SiteMail.objects.create(mail_day=NOW, mail_day_count=SITE_MAIL_A_DAY - 1)
        self.assertEqual(send(a_guest(), YES).status_code, 200)
        self.assertEqual(len(self.sent), 1)
        self.assertIn(LAST_OF_THE_SITES_DAY, self.text(self.sent[0]))
        answer = send(a_guest_of(WINTER), {**YES, "household": "Cedar", "dishes": ["rolls"]})
        self.assertEqual((answer.status_code, len(self.sent), Reply.objects.count()), (200, 1, 2))
        self.assertIn("mail: held back: the limit of a day for the whole site is reached", self.log.getvalue())
        # The admin's test email is refused in plain words.
        admin = a_host()
        choose(admin, winter.pk)
        refused = send(admin, {}, "/api/host/email/test")
        self.assertEqual((refused.status_code, refused.json()["error"]), (400, SITE_DAY_FULL))
        self.assertEqual(SITE_DAY_FULL, "The site sent 200 emails in one day, for all invitations together. It sends no more until that day is over.")

    def test_the_11th_feedback_email_of_a_day_is_skipped_and_the_note_is_saved(self):
        guest = a_guest()
        for number in range(FEEDBACK_A_DAY + 1):
            self.assertEqual(send(guest, {**NOTE, "text": f"Note {number}"}, "/api/feedback").status_code, 200)
        self.assertEqual((len(self.sent), Feedback.objects.count()), (FEEDBACK_A_DAY, FEEDBACK_A_DAY + 1))
        self.assertIn(LAST_FEEDBACK_OF_THE_DAY, self.text(self.sent[-1]))
        self.assertNotIn(LAST_FEEDBACK_OF_THE_DAY, self.text(self.sent[-2]))
        self.assertIn("mail: held back: the limit of feedback emails in a day is reached", self.log.getvalue())
        # Feedback has used up its own limit only: a reply still sends its email.
        send(guest, YES)
        self.assertEqual(self.sent[-1]["Subject"], "[next] Harvest Supper: a new reply, coming (2)")

    def test_a_new_day_starts_24_hours_after_its_first_email_and_a_clock_set_back_a_little_starts_none(self):
        Event.objects.update(mail_day=NOW, mail_day_count=MAIL_A_DAY)
        birch = a_guest()
        for headcount, moment in enumerate((NOW + 24 * AN_HOUR - datetime.timedelta(minutes=1), NOW - datetime.timedelta(minutes=5), NOW - 23 * AN_HOUR), start=1):
            self.at(moment)
            send(birch, {**YES, "headcount": headcount})
        self.assertEqual((self.sent, Reply.objects.get().headcount), ([], 3))
        self.at(NOW + 24 * AN_HOUR)
        send(birch, {**YES, "headcount": 11})
        self.assertEqual((len(self.sent), Event.objects.get().mail_day_count), (1, 1))

    def test_a_test_email_is_refused_when_the_invitations_day_is_full(self):
        Event.objects.update(mail_day=NOW, mail_day_count=MAIL_A_DAY)
        refused = send(a_host(), {}, "/api/host/email/test")
        self.assertEqual((refused.status_code, refused.json()["error"], self.sent), (400, DAY_FULL, []))
        self.assertEqual(DAY_FULL, "The site sent 100 emails for this invitation in one day. It sends no more for it until that day is over.")

    def test_every_email_counts_in_the_day_of_its_invitation_and_of_the_site(self):
        winter = a_winter_tea()
        admin = a_host()
        self.assertEqual(send(admin, {}, "/api/host/email/test").status_code, 200)
        send(a_guest(), YES)
        send(a_guest(), NOTE, "/api/feedback")
        send(a_guest_of(WINTER), YES)
        self.assertEqual(len(self.sent), 3)
        days = {event.name: (event.mail_day_count, event.feedback_day_count) for event in Event.objects.all()}
        self.assertEqual(days, {"Harvest Supper": (3, 1), "Winter Tea": (0, 0)})
        self.assertEqual(SiteMail.objects.get().mail_day_count, 3)
        choose(admin, winter.pk)
        self.assertEqual(send(admin, {}, "/api/host/email/test").status_code, 200)
        self.assertEqual((Event.objects.get(pk=winter.pk).mail_day_count, SiteMail.objects.get().mail_day_count), (1, 4))


    def test_emails_that_already_went_are_counted_also_when_the_day_is_full(self):
        # A copy in parts whose last part did not go (`hidden.delete`): its rollback took the count of the parts that went.
        SiteMail.objects.create(mail_day=NOW, mail_day_count=SITE_MAIL_A_DAY)
        self.assertIsInstance(mail_limits.count(None, mail_limits.Kind.COPY, emails=1, went=True), mail_limits.Go)
        self.assertEqual(SiteMail.objects.get().mail_day_count, SITE_MAIL_A_DAY + 1)
        self.assertIsInstance(mail_limits.count(None, mail_limits.Kind.COPY, emails=1), mail_limits.Full)


class MailDayAtOnceTest(TransactionTestCase):
    """Real transactions on the real database: two replies at one instant never pass a full day."""

    def at_once(self, *sends):
        ready = threading.Barrier(len(sends))

        def one(browser, body):
            try:
                ready.wait(timeout=10)
                send(browser, body)
            finally:
                connection.close()

        threads = [threading.Thread(target=one, args=pair) for pair in sends]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join(timeout=30)

    def setUp(self):
        self.sent = []
        self.harvest = a_supper(starts_at=datetime.datetime(2999, 10, 3, 23, 0, tzinfo=datetime.UTC), reply_by=datetime.date(2999, 9, 20), last_day=datetime.date(2999, 10, 4), guest_code=CODE)
        self.winter = a_supper(starts_at=datetime.datetime(2999, 10, 3, 23, 0, tzinfo=datetime.UTC), reply_by=datetime.date(2999, 9, 20), last_day=datetime.date(2999, 10, 4), guest_code=WINTER)
        Event.objects.update(email_replies=True)
        for change in (
            override_settings(INVITE_CODE=CODE, MAIL=ACCOUNT, SITE="next", MAIL_STAND_IN=""),
            mock.patch("events.mail.deliver", lambda account, message: self.sent.append(message["Subject"])),
            contextlib.redirect_stderr(io.StringIO()),
        ):
            change.__enter__()
            self.addCleanup(change.__exit__, None, None, None)

    def test_two_replies_to_two_invitations_with_one_place_left_on_the_site_send_one_email(self):
        SiteMail.objects.create(mail_day=datetime.datetime.now(datetime.UTC), mail_day_count=SITE_MAIL_A_DAY - 1)
        self.at_once((a_guest(), YES), (a_guest_of(WINTER), YES))
        self.assertEqual((Reply.objects.count(), len(self.sent), SiteMail.objects.get().mail_day_count), (2, 1, SITE_MAIL_A_DAY))

    def test_two_replies_with_one_place_left_in_the_invitations_day_send_one_email(self):
        Event.objects.filter(pk=self.harvest.pk).update(mail_day=datetime.datetime.now(datetime.UTC), mail_day_count=MAIL_A_DAY - 1)
        self.at_once((a_guest(), YES), (a_guest(), {**YES, "household": "Cedar", "dishes": ["rolls"]}))
        self.assertEqual((Reply.objects.count(), len(self.sent), Event.objects.get(pk=self.harvest.pk).mail_day_count), (2, 1, MAIL_A_DAY))

    def test_the_first_email_of_the_site_makes_its_one_count_once_when_two_go_at_once(self):
        self.at_once((a_guest(), YES), (a_guest_of(WINTER), YES))
        self.assertEqual((len(self.sent), SiteMail.objects.count(), SiteMail.objects.get().mail_day_count), (2, 1, 2))

    def test_eight_counts_at_once_with_one_place_left_in_the_invitations_day_let_one_go(self):
        # Straight to the counter, past the lock that saving a reply takes: the counter's own lock must hold.
        Event.objects.filter(pk=self.harvest.pk).update(mail_day=datetime.datetime.now(datetime.UTC), mail_day_count=MAIL_A_DAY - 1)
        ready = threading.Barrier(8)
        counted = []

        def one():
            try:
                ready.wait(timeout=10)
                counted.append(mail_limits.count(self.harvest, mail_limits.Kind.REPLY))
            finally:
                connection.close()

        threads = [threading.Thread(target=one) for _ in range(8)]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join(timeout=30)
        gone = [result for result in counted if isinstance(result, mail_limits.Go)]
        self.assertEqual((len(counted), len(gone), Event.objects.get(pk=self.harvest.pk).mail_day_count), (8, 1, MAIL_A_DAY))
