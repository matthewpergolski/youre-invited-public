"""The email to the host about a reply: the switch, when an email goes and when none does, and what it says."""

import contextlib
import datetime
import hashlib
import io
import re
import smtplib
import tempfile
import threading
import time
from html.parser import HTMLParser
from pathlib import Path
from unittest import mock

from django.db import connection
from django.test import SimpleTestCase, TransactionTestCase, override_settings

from config import env
from events import mail, pages, replies
from events.mail_colours import COLOURS
from events.mail_limits import MAIL_AN_HOUR
from events.models import Event, Question, Reply
from events.theme_list import THEMES

from .test_access import CODE, NOW, AtAKnownTime, a_supper
from .test_host import HOST, a_host
from .test_replies import YES, a_guest, send


def moving_picture(key: str) -> str:
    """The address an email names for this look's moving picture: with the mark of the committed file's bytes, so that a
    mail app's proxy that keeps an old picture by its address never shows it for a new one."""
    mark = hashlib.sha256((pages.PUBLIC / "themes" / f"{key}.gif").read_bytes()).hexdigest()[:8]
    return f"http://testserver/preview/{key}.gif?v={mark}"


ACCOUNT = {"host": "mail.example.com", "port": 587, "user": "host@example.com", "password": "a-made-up-app-password", "from": "host@example.com", "to": "host@example.com"}


class Shown(HTMLParser):
    """What a mail app shows of an email's HTML: each piece of text, in order, and each address it fetches or links to."""

    def __init__(self, html: str):
        super().__init__()
        self.pieces, self.addresses, self.tags, self.hidden = [], [], [], 0
        self.feed(html)

    def handle_starttag(self, tag, attrs):
        self.tags.append(tag)
        self.hidden += tag in ("head", "style", "title", "script")
        self.addresses += [value for name, value in attrs if name in ("src", "href", "background", "srcset", "action")]

    def handle_endtag(self, tag):
        self.hidden -= tag in ("head", "style", "title", "script")

    def handle_data(self, data):
        if not self.hidden and data.strip():
            self.pieces.append(" ".join(data.split()))


def words(text: str) -> list[str]:
    """The words a person reads, without the colon or the stop that ends one: the HTML puts a label and its answer in
    two cells where the text puts them on one line."""
    return [word.rstrip(":.") for word in text.split() if word.rstrip(":.")]


@override_settings(INVITE_CODE=CODE, HOST_CODE=HOST, MAIL=ACCOUNT, SITE="next", MAIL_STAND_IN="")
class ReplyEmailTest(AtAKnownTime):
    def setUp(self):
        super().setUp()
        self.event = a_supper()
        self.host = a_host()
        # A mail server that only records. `fails` makes it refuse, as a real one can.
        self.sent, self.fails = [], None
        taken = mock.patch("events.mail.deliver", self.deliver)
        taken.start()
        self.addCleanup(taken.stop)

    def deliver(self, account, message):
        if self.fails:
            raise self.fails
        self.sent.append(message)

    def switch(self, on):
        return send(self.host, {"on": on}, "/api/host/email")

    def on(self):
        """The switch on, with its test email put aside, and the hour it was counted in."""
        self.assertEqual(self.switch(True).status_code, 200)
        self.sent.clear()
        Event.objects.update(mail_hour=None, mail_count=0)

    def view(self):
        return self.host.get("/api/host").json()["email"]

    def subjects(self):
        return [message["Subject"] for message in self.sent]

    def text(self, message=None):
        return (message or self.sent[-1]).get_body(("plain",)).get_content()

    def html(self, message=None):
        return (message or self.sent[-1]).get_body(("html",)).get_content()

    # --- the switch ---

    def test_the_switch_starts_off_and_shows_where_the_mail_goes_with_the_address_hidden(self):
        self.assertEqual(self.view(), {"ready": True, "on": False, "to": "h•••@example.com"})

    def test_turning_it_on_sends_a_test_email_first_and_off_is_at_once(self):
        answer = self.switch(True)
        self.assertEqual((answer.status_code, answer.json()["host"]["email"]["on"]), (200, True))
        self.assertEqual(self.subjects(), ["[next] Test: Harvest Supper: a new reply, coming (4)"])
        self.assertEqual((self.sent[0]["To"], self.sent[0]["From"]), ("host@example.com", "host@example.com"))
        self.assertTrue(self.text().startswith("This is a test. Nobody replied; a real email looks like this."))
        self.assertTrue(Event.objects.get().email_replies)
        self.assertEqual(self.switch(False).json()["host"]["email"]["on"], False)
        self.assertEqual(len(self.sent), 1)

    def test_a_test_email_that_fails_keeps_the_switch_off_and_says_why_in_plain_words(self):
        for error, words in (
            (smtplib.SMTPAuthenticationError(535, b"5.7.8 host@example.com a-made-up-app-password"), "The mail server refused the user name or the password."),
            (smtplib.SMTPRecipientsRefused({}), "The mail server refused the email."),
            (TimeoutError("timed out"), "The mail server did not answer."),
        ):
            self.fails = error
            log = io.StringIO()
            with contextlib.redirect_stderr(log):
                answer = self.switch(True)
                tried = send(self.host, {}, "/api/host/email/test")
            self.assertEqual((answer.status_code, answer.json()["error"], tried.json()["error"]), (400, words, words))
            self.assertEqual(self.view()["on"], False)
            # The log has the kind of error only: never the server's own text, which can hold an address or a password.
            self.assertEqual(set(log.getvalue().splitlines()), {f"mail: not sent: {type(error).__name__}"})

    def test_send_a_test_email_works_at_any_time(self):
        answer = send(self.host, {}, "/api/host/email/test")
        self.assertEqual((answer.status_code, answer.json()), (200, {"sent": True}))
        self.assertEqual((self.subjects(), self.view()["on"]), (["[next] Test: Harvest Supper: a new reply, coming (4)"], False))

    def test_a_site_with_no_mail_settings_has_the_switch_locked_and_sends_nothing(self):
        Event.objects.update(email_replies=True)
        with override_settings(MAIL=None):
            self.assertEqual(self.view(), {"ready": False, "on": False, "to": ""})
            for path, body in (("/api/host/email", {"on": True}), ("/api/host/email/test", {})):
                answer = send(self.host, body, path)
                self.assertEqual((answer.status_code, answer.json()["error"]), (400, "Email is not set up on this site."))
            self.assertEqual(send(a_guest(), YES).status_code, 200)
        self.assertEqual(self.sent, [])

    def test_no_answer_of_the_hosts_addresses_holds_a_setting(self):
        self.on()
        for answer in (self.host.get("/api/host"), self.switch(True), send(self.host, {}, "/api/host/email/test")):
            for secret in ("a-made-up-app-password", "host@example.com", "mail.example.com"):
                self.assertNotIn(secret, answer.content.decode())

    def test_a_guest_cannot_reach_the_switch(self):
        for path, body in (("/api/host/email", {"on": True}), ("/api/host/email/test", {})):
            self.assertEqual(send(a_guest(), body, path).status_code, 403)
        self.assertEqual((self.sent, Event.objects.get().email_replies), ([], False))

    # --- the email ---

    def test_a_new_reply_from_a_guest_sends_one_email_with_what_the_family_said(self):
        Question.objects.create(event=self.event, key="stay", words="Will you stay over?", kind=Question.YES_NO, place=6)
        Question.objects.create(event=self.event, key="drink", words="What do you drink", kind=Question.TEXT, place=7)
        self.on()
        body = {**YES, "dishes": ["salad", "other"], "other_detail": "Glazed ham", "food_note": "No nuts", "answers": {"stay": "yes", "drink": "Cider"}}
        self.assertEqual(send(a_guest(), body).status_code, 200)
        self.assertEqual(self.subjects(), ["[next] Harvest Supper: a new reply, coming (2)"])
        self.assertEqual(
            self.text(),
            "New reply to Harvest Supper: coming (2).\n\nName: Birch\nWho is coming: Karl and Ute\nBringing: Salad, Glazed ham\nAllergies: No nuts\nWill you stay over? Yes\nWhat do you drink: Cider\n\nEvery reply is in host mode, under Replies.\n",
        )
        # No link, no code, no address of the site.
        for never in (CODE, HOST, "http", "testserver"):
            self.assertNotIn(never, self.text())

    def test_with_no_food_the_email_has_no_bringing_and_no_allergies(self):
        birch = a_guest()
        send(birch, {**YES, "food_note": "No nuts"})
        Event.objects.update(meal="none")
        self.on()
        self.assertEqual(send(birch, {**YES, "headcount": 3}).status_code, 200)
        self.assertEqual(self.text(), "Changed reply to Harvest Supper: coming (3).\n\nName: Birch\nWho is coming: Karl and Ute\n\nEvery reply is in host mode, under Replies.\n")
        self.assertNotIn("Bringing", self.html())

    def test_a_changed_reply_says_so_and_a_save_that_changes_nothing_sends_none(self):
        self.on()
        birch = a_guest()
        send(birch, YES)
        send(birch, YES)
        self.assertEqual(self.subjects(), ["[next] Harvest Supper: a new reply, coming (2)"])
        send(birch, {**YES, "headcount": 3})
        send(birch, {"coming": False, "household": "Birch"})
        self.assertEqual(self.subjects()[1:], ["[next] Harvest Supper: a changed reply, coming (3)", "[next] Harvest Supper: a changed reply, not coming"])
        self.assertEqual(self.text(), "Changed reply to Harvest Supper: not coming.\n\nName: Birch\n\nEvery reply is in host mode, under Replies.\n")
        # A family that says no from the start.
        send(a_guest(), {"coming": False, "household": "Rowan"})
        self.assertEqual(self.subjects()[-1], "[next] Harvest Supper: a new reply, not coming")

    def test_a_question_that_is_not_asked_or_left_empty_has_no_line(self):
        for key in ("headcount", "names", "dishes"):
            Question.objects.filter(event=self.event, key=key).update(asked=False)
        self.on()
        send(a_guest(), YES)
        self.assertEqual(self.subjects(), ["[next] Harvest Supper: a new reply, coming"])
        self.assertEqual(self.text(), "New reply to Harvest Supper: coming.\n\nName: Birch\n\nEvery reply is in host mode, under Replies.\n")

    def test_an_answer_given_or_changed_on_the_thanks_page_tells_the_host_too(self):
        Question.objects.create(event=self.event, key="stay", words="Will you stay over?", kind=Question.YES_NO, place=6)
        self.on()
        birch = a_guest()
        send(birch, YES)
        send(birch, {"answers": {"stay": "yes"}}, "/api/answers")
        send(birch, {"answers": {"stay": "yes"}}, "/api/answers")
        send(birch, {"answers": {"stay": "no"}}, "/api/answers")
        self.assertEqual(self.subjects(), ["[next] Harvest Supper: a new reply, coming (2)", "[next] Harvest Supper: a changed reply, coming (2)", "[next] Harvest Supper: a changed reply, coming (2)"])
        self.assertIn("Will you stay over? No", self.text())

    def test_the_site_sends_only_so_many_emails_in_an_hour_so_that_a_guest_cannot_fill_the_hosts_inbox(self):
        self.on()
        flooder = a_guest()
        with contextlib.redirect_stderr(io.StringIO()) as log:
            # One browser changes its reply again and again, and others reply under new names.
            for number in range(1, 26):
                self.assertEqual(send(flooder, {**YES, "headcount": number}).status_code, 200)
            for number in range(10):
                self.assertEqual(send(a_guest(), {"coming": False, "household": f"Family {number}"}).status_code, 200)
        self.assertEqual(len(self.sent), 30)
        # The last one of the hour says that it is the last. Every reply is saved all the same.
        self.assertIn("This is email number 30 in one hour. The site sends no more until that hour is over.", self.text())
        self.assertNotIn("email number", self.text(self.sent[-2]))
        self.assertEqual((Reply.objects.count(), Reply.objects.get(household="Birch").headcount), (11, 25))
        self.assertEqual(log.getvalue().count("mail: held back: the limit of an hour is reached"), 5)
        # With the hour full, a test email is not sent either: it counts in the invitation's hour like any email.
        self.assertEqual(send(self.host, {}, "/api/host/email/test").status_code, 400)
        self.assertEqual((len(self.sent), Event.objects.get().mail_count), (30, 30))
        # When the hour is over, the site sends again.
        self.sent.clear()
        self.at(NOW + datetime.timedelta(minutes=61))
        send(flooder, {**YES, "headcount": 2})
        self.assertEqual(self.subjects(), ["[next] Harvest Supper: a changed reply, coming (2)"])

    def test_every_email_about_a_reply_is_counted_in_the_hour_an_answer_too_and_a_practice_run_is_not(self):
        Question.objects.create(event=self.event, key="stay", words="Will you stay over?", kind=Question.YES_NO, place=6)
        self.on()
        birch = a_guest()
        send(birch, YES)
        send(birch, {"answers": {"stay": "yes"}}, "/api/answers")
        # A practice run sends none, so it is not counted.
        send(self.host, {**YES, "household": "Rowan", "dishes": ["rolls"]}, "/api/host/practice")
        self.assertEqual((len(self.sent), Event.objects.get().mail_count, Reply.objects.count()), (2, 2, 1))
        # A save that sends none is not counted.
        send(birch, {"answers": {"stay": "yes"}}, "/api/answers")
        self.assertEqual(Event.objects.get().mail_count, 2)

    def test_the_test_emails_count_in_the_hour_and_none_goes_once_it_is_full(self):
        tried = [send(self.host, {}, "/api/host/email/test") for _ in range(MAIL_AN_HOUR + 5)]
        self.assertEqual([answer.status_code for answer in tried], [200] * MAIL_AN_HOUR + [400] * 5)
        self.assertEqual(tried[-1].json()["error"], "The site sent 30 emails in this hour. It sends no more until that hour is over.")
        answer = self.switch(True)
        self.assertEqual((answer.status_code, answer.json()["error"]), (400, "The site sent 30 emails in this hour. It sends no more until that hour is over."))
        self.assertEqual((len(self.sent), self.view()["on"]), (MAIL_AN_HOUR, False))
        self.at(NOW + datetime.timedelta(minutes=60))
        self.assertEqual(send(self.host, {}, "/api/host/email/test").status_code, 200)

    def test_a_new_hour_starts_an_hour_after_the_first_email_and_a_clock_set_back_a_little_starts_none(self):
        self.on()
        Event.objects.update(mail_hour=NOW, mail_count=30)
        birch = a_guest()
        with contextlib.redirect_stderr(io.StringIO()):
            for minutes in (0, 59, -5, -59):
                self.at(NOW + datetime.timedelta(minutes=minutes))
                send(birch, {**YES, "headcount": 10 + abs(minutes)})
        self.assertEqual(self.sent, [])
        self.at(NOW + datetime.timedelta(minutes=60))
        send(birch, {**YES, "headcount": 3})
        self.assertEqual((len(self.sent), Event.objects.get().mail_count), (1, 1))

    def test_no_email_for_the_hosts_own_changes_for_a_check_of_the_site_or_with_the_switch_off(self):
        # The switch is off: a guest's reply sends none.
        send(a_guest(), {**YES, "household": "Cedar", "dishes": ["rolls"]})
        self.on()
        # The host replies for a family, changes that reply, and deletes one.
        send(self.host, YES, "/api/host/reply")
        send(self.host, {**YES, "headcount": 5}, "/api/host/reply")
        send(self.host, {"key": "cedar"}, "/api/host/delete")
        # A check of the site replies under a name that starts with "Zztest".
        send(a_guest(), {**YES, "household": "Zztest family", "dishes": ["dessert"]})
        self.assertEqual(self.sent, [])
        self.assertEqual(sorted(Reply.objects.values_list("household", flat=True)), ["Birch", "Zztest family"])

    def test_with_two_invitations_each_reply_email_names_its_own_in_the_subject_and_the_text(self):
        self.on()
        a_supper(name="Winter Tea", guest_code="winter-tea-code")
        Event.objects.update(email_replies=True)
        birch = a_guest()
        send(birch, YES)
        birch.get("/", {"k": "winter-tea-code"})
        send(birch, YES)
        self.assertEqual(self.subjects(), ["[next] Harvest Supper: a new reply, coming (2)", "[next] Winter Tea: a new reply, coming (2)"])
        self.assertTrue(self.text().startswith("New reply to Winter Tea: coming (2).\n"))
        send(birch, {**YES, "headcount": 3})
        self.assertEqual(self.subjects()[-1], "[next] Winter Tea: a changed reply, coming (3)")
        self.assertTrue(self.text().startswith("Changed reply to Winter Tea: coming (3).\n"))

    def test_an_invitation_with_no_name_yet_sends_a_test_email_that_reads_as_it_did(self):
        Event.objects.update(name="  ")
        self.assertEqual(self.switch(True).status_code, 200)
        self.assertEqual(self.subjects(), ["[next] Test: A new reply: coming (4)"])
        self.assertIn("\n\nNew reply: coming (4).\n\nName: Sample\n", self.text())

    def test_a_name_with_a_line_break_stays_on_one_line_in_the_subject(self):
        self.on()
        Event.objects.update(name="Winter\r\nBcc: someone@example.com")
        send(a_guest(), YES)
        self.assertEqual(self.subjects(), ["[next] Winter Bcc: someone@example.com: a new reply, coming (2)"])
        self.assertIsNone(self.sent[0]["Bcc"])

    def test_the_subject_is_one_line_whatever_a_guest_types_as_a_name(self):
        self.on()
        send(a_guest(), {**YES, "household": "Birch\r\nBcc: someone@example.com"})
        self.assertEqual(len(self.sent), 1)
        self.assertNotIn("\n", self.subjects()[0])
        self.assertIsNone(self.sent[0]["Bcc"])

    def test_on_prod_the_subject_has_no_site_name(self):
        self.on()
        with override_settings(SITE=""):
            send(a_guest(), YES)
        self.assertEqual(self.subjects(), ["Harvest Supper: a new reply, coming (2)"])

    # --- what the host reads, in the text and in the HTML ---

    def test_the_subject_and_the_first_line_never_put_the_name_box_inside_a_sentence(self):
        self.on()
        typed = "Your aunt! I can't wait!"
        send(a_guest(), {**YES, "household": typed})
        self.assertEqual(self.subjects(), ["[next] Harvest Supper: a new reply, coming (2)"])
        lines = self.text().splitlines()
        self.assertEqual(lines[0], "New reply to Harvest Supper: coming (2).")
        self.assertEqual([line for line in lines if typed in line], [f"Name: {typed}"])
        # In the HTML it is a cell of its own, beside its label.
        shown = Shown(self.html()).pieces
        self.assertEqual([piece for piece in shown if typed in piece], [typed])
        self.assertEqual(shown[shown.index(typed) - 1], "Name")

    def test_each_look_wears_its_own_colours_and_its_own_moving_picture(self):
        worn = {}
        for key, listed in THEMES.items():
            Event.objects.update(theme=key, mail_hour=None, mail_count=0)
            self.assertEqual(send(self.host, {}, "/api/host/email/test").status_code, 200)
            html, colours = self.html(), COLOURS[listed["occasion"]]
            for look in ("light", "dark"):
                for part in ("card", "ink", "accentText", "softText"):
                    self.assertIn(colours[look][part], html, f"{key}: {look} {part}")
            for colour in (colours["ground"], colours["groundText"], colours["button"]["ground"], colours["button"]["words"]):
                self.assertIn(colour, html, key)
            self.assertEqual(Shown(html).addresses, [moving_picture(key)])
            worn[listed["occasion"]] = html
        # No two occasions share one email, and each picture is there for anyone, with no code.
        self.assertEqual(len(set(worn.values())), len(COLOURS))
        for key in THEMES:
            picture = self.client_class().get(f"/preview/{key}.gif")
            self.assertEqual((picture.status_code, picture["Content-Type"]), (200, "image/gif"), key)

    def test_the_pictures_mark_follows_its_bytes_and_the_server_answers_with_or_without_it(self):
        for key in THEMES:
            plain = self.client_class().get(f"/preview/{key}.gif")
            marked = self.client_class().get(moving_picture(key).removeprefix("http://testserver"))
            self.assertEqual((marked.status_code, marked.content), (200, plain.content), key)
        with tempfile.TemporaryDirectory() as folder:
            picture = Path(folder) / "look.gif"
            picture.write_bytes(b"one picture")
            before = mail.mark_of(picture)
            picture.write_bytes(b"another picture")
            self.assertNotEqual(mail.mark_of(picture), before)
            self.assertEqual(mail.mark_of(picture), hashlib.sha256(b"another picture").hexdigest()[:8])

    def test_a_reply_email_wears_its_invitations_look_and_a_key_that_is_no_look_wears_the_page_own(self):
        self.on()
        Event.objects.update(theme="halloween")
        send(a_guest(), YES)
        self.assertEqual(Shown(self.html()).addresses, [moving_picture("halloween")])
        self.assertIn(COLOURS["halloween"]["light"]["card"], self.html())
        Event.objects.update(theme="no-such-look")
        send(a_guest(), {**YES, "household": "Cedar", "dishes": ["rolls"]})
        self.assertEqual(Shown(self.html()).addresses, [moving_picture("thanksgiving")])

    def test_a_name_with_markup_shows_as_text_in_the_html(self):
        Question.objects.create(event=self.event, key="drink", words="<i>Drink</i>", kind=Question.TEXT, place=7)
        Event.objects.update(name="<u>Supper</u>")
        self.on()
        send(a_guest(), {**YES, "household": "<b>Birch</b>", "names": '<img src="x" onerror="alert(1)">', "answers": {"drink": "<a href='https://example.com'>Cider</a>"}})
        html = self.html()
        shown = Shown(html)
        for typed in ("<b>Birch</b>", '<img src="x" onerror="alert(1)">', "<a href='https://example.com'>Cider</a>", "<i>Drink</i>", "<u>Supper</u>"):
            self.assertIn(typed, shown.pieces)
        self.assertEqual(set(shown.tags) & {"b", "i", "u", "a", "script"}, set())
        self.assertEqual(shown.addresses, [moving_picture("thanksgiving")])
        self.assertIn("&lt;b&gt;Birch&lt;/b&gt;", html)
        self.assertIn("Name: <b>Birch</b>", self.text())

    def test_no_code_and_no_link_with_a_code_in_either_part(self):
        Event.objects.update(host_code="made-up-code-of-its-host")
        Question.objects.create(event=self.event, key="stay", words="Will you stay over?", kind=Question.YES_NO, place=6)
        self.on()
        send(a_guest(), {**YES, "answers": {"stay": "yes"}})
        send(self.host, {}, "/api/host/email/test")
        self.assertEqual(len(self.sent), 2)
        for message in self.sent:
            text, html = self.text(message), self.html(message)
            for part in (text, html):
                for never in (CODE, HOST, "made-up-code-of-its-host", "?k=", "host=", "/host", "/api"):
                    self.assertNotIn(never, part)
            self.assertNotIn("http", text)
            # The one address in the HTML is its picture; nothing else is fetched or linked to.
            self.assertEqual(Shown(html).addresses, [moving_picture("thanksgiving")])
            self.assertEqual(re.findall(r"https?://[^\s\"'<>)]+", html), [moving_picture("thanksgiving")])

    def test_the_html_runs_nothing_and_loads_no_font_and_the_text_comes_first(self):
        self.on()
        send(a_guest(), YES)
        message = self.sent[-1]
        self.assertEqual([part.get_content_type() for part in message.iter_parts()], ["text/plain", "text/html"])
        html = self.html().lower()
        for never in ("<script", "javascript:", " on", "@import", "@font-face", "<link", "<iframe", "<form", "<video", "url("):
            self.assertNotIn(never, re.sub(r'"[^"]*"', '""', html) if never == " on" else html)
        self.assertEqual(html.count("<img"), 1)

    def test_the_text_and_the_html_say_the_same_things_in_the_same_order(self):
        Question.objects.create(event=self.event, key="stay", words="Will you stay over?", kind=Question.YES_NO, place=6)
        Question.objects.create(event=self.event, key="drink", words="What do you drink", kind=Question.TEXT, place=7)
        self.on()
        send(a_guest(), {**YES, "dishes": ["salad", "other"], "other_detail": "Glazed ham", "food_note": "No nuts", "answers": {"stay": "yes", "drink": "Cider"}})
        send(self.host, {}, "/api/host/email/test")
        Event.objects.update(name="  ")
        send(self.host, {}, "/api/host/email/test")
        Event.objects.update(name="Harvest Supper", mail_count=MAIL_AN_HOUR - 1)
        send(a_guest(), {"coming": False, "household": "Rowan"})
        self.assertEqual(len(self.sent), 4)
        self.assertIn("This is email number 30 in one hour.", self.text())
        for message in self.sent:
            self.assertEqual(words(" ".join(Shown(self.html(message)).pieces)), words(self.text(message)), message["Subject"])

    # --- a practice run ---

    def test_a_practice_run_sends_no_email_with_the_switch_off_or_on(self):
        # The host has "Send a test email" for a look at the email. A practice run says that nothing happens.
        self.assertEqual(send(self.host, YES, "/api/host/practice").status_code, 200)
        self.assertEqual((self.sent, Event.objects.get().mail_count), ([], 0))
        self.on()
        self.assertEqual(send(self.host, YES, "/api/host/practice").status_code, 200)
        self.assertEqual((self.sent, Event.objects.get().mail_count, Reply.objects.count()), ([], 0, 0))
        # Under a family that replied, it is asked about, and still no email. The real reply sent one.
        send(a_guest(), YES)
        self.sent.clear()
        self.assertEqual(send(self.host, {**YES, "headcount": 6}, "/api/host/practice").status_code, 409)
        self.assertEqual((self.sent, Event.objects.get().mail_count, Reply.objects.get().headcount), ([], 1, 2))

    # --- the order on a guest's save, and a mail failure ---

    def test_a_mail_failure_never_reaches_the_guest_and_the_reply_is_saved(self):
        self.on()
        self.fails = smtplib.SMTPAuthenticationError(535, b"refused")
        with contextlib.redirect_stderr(io.StringIO()):
            answer = send(a_guest(), YES)
        self.assertEqual((answer.status_code, "error" in answer.json()), (200, False))
        self.assertEqual(Reply.objects.get().household, "Birch")

    def test_the_guest_waits_only_so_long_for_a_slow_mail_server(self):
        self.on()
        order = []
        save = replies.save

        def saved(*args, **more):
            reply = save(*args, **more)
            order.append("the reply is saved")
            return reply

        def slow(account, message):
            order.append("the email is tried")
            time.sleep(0.6)

        with (
            mock.patch("events.replies.save", saved),
            mock.patch("events.mail.deliver", slow),
            mock.patch("events.mail.WAIT", 0.1),
            contextlib.redirect_stderr(io.StringIO()) as log,
        ):
            started = time.monotonic()
            answer = send(a_guest(), YES)
            waited = time.monotonic() - started
            time.sleep(0.7)
        self.assertEqual(answer.status_code, 200)
        self.assertLess(waited, 0.5)
        self.assertIn("mail: slow", log.getvalue())
        # The reply was saved before the email was tried, and it is there.
        self.assertEqual(order, ["the reply is saved", "the email is tried"])
        self.assertEqual(Reply.objects.get().household, "Birch")

    # --- the help page ---

    def test_only_the_host_gets_the_help_page(self):
        page = self.host.get("/host/email-setup")
        self.assertEqual(page.status_code, 200)
        self.assertContains(page, "Set up the email")
        self.assertEqual(a_guest().get("/host/email-setup").status_code, 403)
        self.assertEqual(self.client.get("/host/email-setup").status_code, 403)


def brightness(hex_colour: str) -> float:
    parts = [int(hex_colour[at : at + 2], 16) / 255 for at in (1, 3, 5)]
    r, g, b = (part / 12.92 if part <= 0.03928 else ((part + 0.055) / 1.055) ** 2.4 for part in parts)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def ratio(one: str, two: str) -> float:
    high, low = sorted((brightness(one), brightness(two)), reverse=True)
    return (high + 0.05) / (low + 0.05)


class MailColoursTest(SimpleTestCase):
    def test_every_word_of_a_reply_email_reads_at_4_5_to_1_in_every_look_light_and_dark(self):
        low = []
        for occasion, colours in COLOURS.items():
            pairs = [("the answer on its button", colours["button"]["words"], colours["button"]["ground"]), ("a line on the ground", colours["groundText"], colours["ground"])]
            for look in ("light", "dark"):
                card = colours[look]["card"]
                pairs += [(f"{look}: {part} on the card", colours[look][part], card) for part in ("ink", "accentText", "softText")]
            low += [f"{occasion}: {what} is {ratio(one, two):.2f}" for what, one, two in pairs if ratio(one, two) < 4.5]
        self.assertEqual(low, [])

    def test_every_look_has_its_colours_for_an_email(self):
        self.assertEqual({listed["occasion"] for listed in THEMES.values()}, set(COLOURS))


FULL = {"SMTP_HOST": "smtp.example.com", "SMTP_USER": "host@example.com", "SMTP_PASSWORD": "secret"}


class MailSettingsTest(SimpleTestCase):
    def test_a_site_with_the_three_settings_can_send_and_the_rest_have_their_usual_values(self):
        self.assertEqual(
            env.mail_account(FULL),
            {"host": "smtp.example.com", "port": 587, "user": "host@example.com", "password": "secret", "from": "host@example.com", "to": "host@example.com"},
        )
        self.assertEqual(env.mail_account({**FULL, "SMTP_PORT": "465", "SMTP_TO": "me@example.org"})["to"], "me@example.org")

    def test_a_site_with_no_settings_or_with_one_that_cannot_be_used_sends_nothing(self):
        for settings in ({}, {"SMTP_HOST": "smtp.example.com"}, {**FULL, "SMTP_PORT": "mail"}, {**FULL, "SMTP_PORT": "70000"}, {**FULL, "SMTP_TO": "me@example.org\nBcc: x@example.org"}, {**FULL, "SMTP_USER": "not an address"}):
            self.assertIsNone(env.mail_account(settings), settings)

    def test_a_site_that_is_not_prod_names_itself_in_a_subject(self):
        self.assertEqual(env.site_name({"VERCEL_GIT_COMMIT_REF": "next"}, hosted=True), "next")
        self.assertEqual(env.site_name({"VERCEL_GIT_COMMIT_REF": "main"}, hosted=True), "")
        self.assertEqual(env.site_name({}, hosted=False), "local")

    def test_the_stand_in_for_the_mail_server_is_for_a_developers_machine_only(self):
        site = {"SECRET_KEY": "k" * 50, "DATABASE_URL": "postgresql://u:p@db.example.com/d", "INVITE_CODE": "a-code-for-guests", "MAIL_STAND_IN": "/tmp/mail"}
        self.assertEqual(env.read(site, local=False)["MAIL_STAND_IN"], "")
        # Nor the stand-in for the map tiles: a hosted site always asks NASA and the USGS.
        self.assertIs(env.read({**site, "MAP_STAND_IN": "1"}, local=False)["MAP_STAND_IN"], False)
        self.assertIs(env.read({**site, "MAP_STAND_IN": "1"}, local=True)["MAP_STAND_IN"], True)
        self.assertEqual(env.read({"MAIL_STAND_IN": "/tmp/mail"}, local=True)["MAIL_STAND_IN"], "/tmp/mail")

    def test_a_reply_under_a_name_that_starts_with_zztest_is_a_check(self):
        self.assertEqual([mail.is_a_check(name) for name in ("Zztest", "zztest family", " ZZTEST 2", "Birch", "A Zztest")], [True, True, True, False, False])


class MailLimitAtOnceTest(TransactionTestCase):
    """Real transactions on the real database: the count of the hour cannot be passed by two replies at one instant."""

    def test_two_replies_in_the_same_instant_with_one_place_left_in_the_hour_send_one_email(self):
        sent = []
        event = a_supper(starts_at=datetime.datetime(2999, 10, 3, 23, 0, tzinfo=datetime.UTC), reply_by=datetime.date(2999, 9, 20), last_day=datetime.date(2999, 10, 4), guest_code=CODE)
        Event.objects.filter(pk=event.pk).update(email_replies=True, mail_hour=datetime.datetime.now(datetime.UTC), mail_count=29)
        ready = threading.Barrier(2)

        def reply(browser, body):
            try:
                ready.wait(timeout=10)
                send(browser, body)
            finally:
                connection.close()

        with (
            override_settings(INVITE_CODE=CODE, MAIL=ACCOUNT, SITE="next", MAIL_STAND_IN=""),
            mock.patch("events.mail.deliver", lambda account, message: sent.append(message["Subject"])),
            contextlib.redirect_stderr(io.StringIO()),
        ):
            one, two = a_guest(), a_guest()
            threads = [threading.Thread(target=reply, args=(one, YES)), threading.Thread(target=reply, args=(two, {**YES, "household": "Cedar", "dishes": ["rolls"]}))]
            for thread in threads:
                thread.start()
            for thread in threads:
                thread.join(timeout=30)
        # Both replies are saved; one email went, and it is the last of the hour.
        self.assertEqual((Reply.objects.count(), len(sent), Event.objects.get().mail_count), (2, 1, 30))


A_SITE = {"SECRET_KEY": "k" * 50, "DATABASE_URL": "postgresql://u:p@db.example.com/d", "INVITE_CODE": "a-code-for-guests"}


class SiteAddressTest(SimpleTestCase):
    """The email's picture names the site by its own address, never by what a request says it is called."""

    def test_a_hosted_site_takes_its_address_from_vercel(self):
        from config import env

        read = env.read({**A_SITE, "VERCEL_PROJECT_PRODUCTION_URL": " my-invites-dev.vercel.app "}, local=False)
        self.assertEqual(read["SITE_URL"], "https://my-invites-dev.vercel.app/")

    def test_an_address_that_is_not_a_plain_host_is_not_used(self):
        from config import env

        for bad in ("", "evil.example/x", "https://x.vercel.app", "a b.vercel.app", "x.vercel.app?y"):
            self.assertEqual(env.read({**A_SITE, "VERCEL_PROJECT_PRODUCTION_URL": bad}, local=False)["SITE_URL"], "", bad)

    def test_a_forged_host_does_not_reach_the_email(self):
        from django.test import RequestFactory, override_settings

        from events import api

        request = RequestFactory().get("/", HTTP_HOST="attacker-site.vercel.app")
        with override_settings(SITE_URL="https://my-invites-dev.vercel.app/", ALLOWED_HOSTS=[".vercel.app"]):
            self.assertEqual(api.site_address(request), "https://my-invites-dev.vercel.app/")
        with override_settings(SITE_URL="", ALLOWED_HOSTS=["testserver", "localhost"]):
            self.assertEqual(api.site_address(RequestFactory().get("/", HTTP_HOST="localhost")), "http://localhost/")
