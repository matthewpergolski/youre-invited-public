"""Leave feedback: save, email, list under Links, and who may send."""

import contextlib
import io
import smtplib
from unittest import mock

from django.test import Client, override_settings

from events import feedback, mail_limits, version
from events.models import Event, Feedback

from .test_access import CODE, NOW, AtAKnownTime, a_supper
from .test_host import HOST, a_host
from .test_host_link import a_host_of, post
from .test_mail import ACCOUNT
from .test_replies import YES, a_guest, send

NOTE = {"text": "The reply button was hard to find.", "panel": "links", "size": "phone", "browser": "Safari/605.1"}


@override_settings(INVITE_CODE=CODE, HOST_CODE=HOST, MAIL=ACCOUNT, SITE="next", MAIL_STAND_IN="")
class FeedbackTest(AtAKnownTime):
    def setUp(self):
        super().setUp()
        self.event = a_supper()
        self.host = a_host()
        self.guest = a_guest()
        self.sent, self.fails = [], None
        taken = mock.patch("events.mail.deliver", self.deliver)
        taken.start()
        self.addCleanup(taken.stop)

    def deliver(self, account, message):
        if self.fails:
            raise self.fails
        self.sent.append(message)

    def leave(self, browser, body=NOTE, path="/api/feedback"):
        return send(browser, body, path)

    def subjects(self):
        return [message["Subject"] for message in self.sent]

    def rows(self):
        return self.host.get("/api/host").json()["feedback"]

    # --- save ---

    def test_a_guest_saves_a_note_and_the_server_fills_version(self):
        answer = self.leave(self.guest, {**NOTE, "panel": "event"})
        self.assertEqual(answer.status_code, 200, answer.content)
        note = answer.json()["note"]
        self.assertEqual(note["who"], "a guest")
        self.assertEqual(note["body"], NOTE["text"])
        self.assertEqual(note["version"], version.line())
        self.assertEqual(note["panel"], "none")  # guest door: panel is ignored
        self.assertEqual(note["size"], "phone")
        self.assertEqual(note["browser"], "Safari/605.1")
        self.assertEqual(Feedback.objects.count(), 1)
        self.assertEqual(Feedback.objects.get().from_host, False)

    def test_a_guest_with_a_household_cookie_names_the_family(self):
        send(self.guest, YES)
        answer = self.leave(self.guest, {**NOTE, "text": "Thanks for the invite."})
        self.assertEqual(answer.status_code, 200)
        self.assertEqual(answer.json()["note"]["who"], "Birch")
        self.assertEqual(Feedback.objects.get().household, "Birch")

    def test_a_forged_who_in_the_body_is_ignored(self):
        send(self.guest, YES)
        answer = self.leave(self.guest, {**NOTE, "who": "host mode", "household": "Zztest", "from_host": True})
        self.assertEqual(answer.status_code, 200)
        row = Feedback.objects.get()
        self.assertEqual((row.from_host, row.household, answer.json()["note"]["who"]), (False, "Birch", "Birch"))

    def test_the_host_saves_from_host_mode_with_the_open_panel(self):
        answer = self.leave(self.host, {**NOTE, "panel": "menu", "size": "computer"})
        self.assertEqual(answer.status_code, 200)
        note = answer.json()["note"]
        self.assertEqual((note["who"], note["panel"], note["size"]), ("host mode", "menu", "computer"))
        self.assertEqual(Feedback.objects.get().household, "")

    def test_empty_and_over_long_notes_are_refused(self):
        for body in ("", "   ", "\n\t"):
            answer = self.leave(self.guest, {**NOTE, "text": body})
            self.assertEqual((answer.status_code, answer.json()["error"]), (400, "Please write something."))
        answer = self.leave(self.guest, {**NOTE, "text": "x" * (feedback.MAX_BODY + 1)})
        self.assertEqual(answer.status_code, 400)
        self.assertIn(str(feedback.MAX_BODY), answer.json()["error"])
        self.assertEqual(Feedback.objects.count(), 0)
        self.assertEqual(self.leave(self.guest, {**NOTE, "text": "x" * feedback.MAX_BODY}).status_code, 200)

    def test_a_multiline_note_keeps_newlines_and_internal_spaces(self):
        # Ends trimmed only; newlines and runs of spaces inside stay for the multiline box and Links' pre-wrap.
        typed = "  Line one.\n\nLine   two.  "
        kept = "Line one.\n\nLine   two."
        answer = self.leave(self.guest, {**NOTE, "text": typed})
        self.assertEqual(answer.status_code, 200, answer.content)
        self.assertEqual(answer.json()["note"]["body"], kept)
        self.assertEqual(Feedback.objects.get().body, kept)
        self.assertEqual(self.rows()[0]["body"], kept)
        mail_body = self.sent[0].get_content()
        self.assertTrue(mail_body.startswith(kept + "\n"), mail_body)

    def test_a_stranger_is_locked_and_a_guest_cannot_get_the_list(self):
        stranger = Client()
        self.assertEqual(self.leave(stranger).status_code, 403)
        self.assertEqual(self.guest.get("/api/host").status_code, 403)
        self.assertEqual(stranger.get("/api/host").status_code, 403)

    # --- email ---

    def test_email_subject_and_body_shape_for_host_family_and_guest(self):
        self.leave(self.host, {**NOTE, "text": "Host note."})
        send(self.guest, YES)
        self.leave(self.guest, {**NOTE, "text": "Family note."})
        other = a_guest()
        self.leave(other, {**NOTE, "text": "Guest note."})
        self.assertEqual(
            self.subjects(),
            [
                "[next] Feedback from host mode about Harvest Supper",
                "[next] Feedback from the Birch family about Harvest Supper",
                "[next] Feedback from a guest about Harvest Supper",
            ],
        )
        body = self.sent[1].get_content()
        self.assertIn("Family note.", body)
        self.assertIn("Invitation: Harvest Supper\n", body)
        self.assertIn("Who: Birch", body)
        self.assertIn("Version: ", body)
        self.assertIn("Panel: none", body)
        self.assertIn("Size: phone", body)
        self.assertIn("Browser: Safari/605.1", body)
        self.assertIn("When: ", body)
        self.assertNotIn(CODE, body)
        self.assertNotIn(HOST, body)

    def test_the_subject_names_the_household_as_a_family_only_for_families(self):
        send(self.guest, YES)
        for gathering in ("friends", "one", "families"):
            Event.objects.update(gathering=gathering)
            self.leave(self.guest, {**NOTE, "text": f"A note, {gathering}."})
        self.assertEqual(
            self.subjects(),
            ["[next] Feedback from Birch about Harvest Supper", "[next] Feedback from Birch about Harvest Supper", "[next] Feedback from the Birch family about Harvest Supper"],
        )

    def test_the_email_tells_the_host_of_one_invitation_from_the_admin(self):
        link = post(self.host, "/api/host/host-link", {"id": self.event.pk}).json()["link"]
        self.leave(a_host_of(link), {**NOTE, "text": "From the host of one."})
        self.leave(self.host, {**NOTE, "text": "From the admin."})
        self.assertEqual(self.subjects(), ["[next] Feedback from the host of one invitation about Harvest Supper", "[next] Feedback from host mode about Harvest Supper"])
        self.assertIn("Who: the host of one invitation\n", self.sent[0].get_content())
        self.assertIn("Who: host mode\n", self.sent[1].get_content())

    def test_email_is_attempted_with_the_replies_switch_off_when_mail_is_ready(self):
        self.assertFalse(self.event.email_replies)
        self.leave(self.guest)
        self.assertEqual(len(self.sent), 1)
        self.assertEqual(Feedback.objects.count(), 1)

    def test_no_email_when_mail_is_not_ready_but_the_row_exists(self):
        with override_settings(MAIL=None):
            answer = self.leave(self.guest)
        self.assertEqual(answer.status_code, 200)
        self.assertEqual((len(self.sent), Feedback.objects.count()), (0, 1))

    def test_feedback_shares_the_hourly_cap_with_reply_mail(self):
        Event.objects.filter(pk=self.event.pk).update(email_replies=True, mail_count=mail_limits.MAIL_AN_HOUR - 1, mail_hour=NOW)
        # One reply email fills the hour; feedback is then held back but still saved.
        send(self.guest, YES)
        self.assertEqual(len(self.sent), 1)
        log = io.StringIO()
        with contextlib.redirect_stderr(log):
            self.leave(self.host, {**NOTE, "text": "Still saved."})
        self.assertEqual(Feedback.objects.count(), 1)
        self.assertEqual(len(self.sent), 1)
        self.assertIn("the limit of an hour is reached", log.getvalue())
        self.assertNotIn("Still saved.", log.getvalue())

    def test_a_zztest_household_is_saved_and_listed_but_sends_no_email(self):
        send(self.guest, {**YES, "household": "Zztest"})
        answer = self.leave(self.guest, {**NOTE, "text": "Check note."})
        self.assertEqual(answer.status_code, 200)
        self.assertEqual(len(self.sent), 0)
        self.assertEqual(self.rows()[0]["who"], "Zztest")
        self.assertEqual(self.rows()[0]["body"], "Check note.")

    def test_mail_failure_still_answers_success_and_logs_the_kind_only(self):
        self.fails = smtplib.SMTPAuthenticationError(535, b"secret-password")
        log = io.StringIO()
        with contextlib.redirect_stderr(log):
            answer = self.leave(self.guest, {**NOTE, "text": "Keep this."})
        self.assertEqual(answer.status_code, 200)
        self.assertEqual(Feedback.objects.get().body, "Keep this.")
        self.assertIn("SMTPAuthenticationError", log.getvalue())
        self.assertNotIn("Keep this.", log.getvalue())
        self.assertNotIn("secret-password", log.getvalue())

    # --- host list ---

    def test_the_host_list_is_newest_first_and_starts_empty(self):
        self.assertEqual(self.rows(), [])
        self.leave(self.guest, {**NOTE, "text": "First."})
        self.leave(self.host, {**NOTE, "text": "Second.", "panel": "replies"})
        who = [row["who"] for row in self.rows()]
        bodies = [row["body"] for row in self.rows()]
        self.assertEqual(bodies, ["Second.", "First."])
        self.assertEqual(who, ["host mode", "a guest"])
        self.assertEqual(self.rows()[0]["panel"], "replies")
