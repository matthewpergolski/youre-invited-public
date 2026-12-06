"""The reply email for the host of one invitation: an address of the host's own, confirmed by its owner by email
before any reply goes there. Every address here is made up (".example")."""

import contextlib
import datetime
import io
import json
import re
from unittest import mock

from django.test import Client, override_settings

from events import host_email
from events.mail_limits import (
    DAY_FULL,
    HOUR_FULL,
    MAIL_A_DAY,
    MAIL_AN_HOUR,
    SITE_MAIL_A_DAY,
)
from events.models import Event, SiteMail

from .test_access import CODE, NOW, AtAKnownTime, a_supper
from .test_host import HOST, a_host, choose
from .test_host_link import a_host_of, post
from .test_mail import ACCOUNT, moving_picture
from .test_replies import YES, a_guest, send
from .test_stale_tab import everything

WINTER = "winter-code"
AUNT = "aunt@family.example"
UNCLE = "uncle@family.example"
NO_LONGER = "Replies to Winter Tea no longer come here."
CONFIRM_SUBJECT = "[next] Confirm that reply emails come here"
AN_HOUR = datetime.timedelta(hours=1)
THIS_WAS_NOT_ME = "No, this was not me"
# After a confirm, the way out says what it does: the owner said yes, so "not me" would be false.
STOP_THESE = "Stop these emails"


def a_winter_guest() -> Client:
    browser = Client()
    browser.get("/", {"k": WINTER})
    return browser


@override_settings(INVITE_CODE=CODE, HOST_CODE=HOST, MAIL=ACCOUNT, SITE="next", MAIL_STAND_IN="", SITE_URL="")
class HostEmailTest(AtAKnownTime):
    def setUp(self):
        super().setUp()
        self.harvest = a_supper(name="Harvest Supper")
        self.winter = a_supper(
            name="Winter Tea",
            starts_at=datetime.datetime(2031, 12, 24, 23, 0, tzinfo=datetime.UTC),
            reply_by=datetime.date(2031, 12, 1),
            last_day=datetime.date(2031, 12, 26),
            guest_code=WINTER,
        )
        self.admin = a_host()
        choose(self.admin, self.winter.pk)
        self.host = a_host_of(post(self.admin, "/api/host/host-link", {"id": self.winter.pk}).json()["link"])
        self.sent = []
        taken = mock.patch("events.mail.deliver", lambda account, message: self.sent.append(message))
        taken.start()
        self.addCleanup(taken.stop)
        errors = contextlib.redirect_stderr(io.StringIO())
        self.log = errors.__enter__()
        self.addCleanup(errors.__exit__, None, None, None)

    # --- helpers ---

    def to(self, address: str) -> list:
        return [message for message in self.sent if message["To"] == address]

    def ask(self, address: str, browser: Client | None = None):
        return send(browser or self.host, {"address": address}, "/api/host/reply-to")

    def link_in(self, message) -> str:
        text = message.get_body(preferencelist=("plain",)).get_content()
        found = re.search(r"https?://\S+/email/confirm\?code=\S+", text)
        self.assertIsNotNone(found, "the confirm email holds the confirm link")
        return found.group(0)

    def code_in(self, message) -> str:
        return self.link_in(message).rpartition("code=")[2]

    def confirmed(self, address: str = AUNT) -> str:
        """The host saves the address, and its owner confirms it. The code of that confirm."""
        self.assertEqual(self.ask(address).status_code, 200)
        code = self.code_in(self.to(address)[-1])
        self.assertEqual(Client().post("/email/confirm", {"code": code, "choice": "yes"}).status_code, 200)
        self.sent.clear()
        return code

    def view(self, browser: Client | None = None) -> dict:
        return (browser or self.host).get("/api/host").json()

    def a_reply(self, household: str = "Birch"):
        # A shared dish: one dish of the host's menu goes to one household, and these households are several.
        answer = send(a_winter_guest(), {**YES, "household": household, "dishes": ["drinks"]})
        self.assertEqual(answer.status_code, 200)

    # --- set, and nothing until it is confirmed ---

    def test_saving_an_address_sends_one_confirm_email_there_with_no_guest_data_and_nothing_else(self):
        self.a_reply("Birch")
        self.assertEqual(self.ask(AUNT).status_code, 200)
        [message] = self.sent
        self.assertEqual((message["To"], message["Subject"]), (AUNT, CONFIRM_SUBJECT))
        everything_in_it = message.as_string()
        for guest_data in ("Birch", "Karl", "Drinks", WINTER, CODE, HOST, "?k=", "host="):
            self.assertNotIn(guest_data, everything_in_it)
        self.assertEqual(self.view()["reply_to"], {"ready": True, "state": "waiting", "to": "a•••@family.example", "expired": False})
        # A reply now goes to nobody: the address is not confirmed.
        self.sent.clear()
        self.a_reply("Cedar")
        self.assertEqual(self.sent, [])

    def test_the_confirm_email_shows_its_invitations_moving_picture_and_reads_without_it(self):
        Event.objects.filter(pk=self.winter.pk).update(theme="christmas-santa")
        self.assertEqual(self.ask(AUNT).status_code, 200)
        html = self.to(AUNT)[-1].get_body(("html",)).get_content()
        self.assertEqual(re.findall(r'<img src="([^"]+)"', html), [moving_picture("christmas-santa")])
        # With pictures off, the picture says nothing that the words do not.
        self.assertIn('alt=""', html)

    def test_an_address_that_is_not_one_is_refused_and_nothing_is_sent_or_saved(self):
        before = everything()
        for typed in ("", "aunt", "aunt@", "@family.example", "aunt@family", "aunt@family.example\nBcc: x@y.example", "a b@family.example", "Aunt <aunt@family.example>", "a" * 250 + "@family.example"):
            answer = self.ask(typed)
            self.assertEqual(answer.status_code, 400, typed)
            self.assertEqual(answer.json()["error"], host_email.NOT_AN_ADDRESS, typed)
        self.assertEqual((self.sent, everything()), ([], before))

    def test_a_site_with_no_mail_account_takes_no_address(self):
        with override_settings(MAIL=None):
            answer = self.ask(AUNT)
            self.assertEqual((answer.status_code, answer.json()["error"]), (400, "Email is not set up on this site."))
            self.assertEqual(self.view()["reply_to"]["ready"], False)
        self.assertEqual(self.sent, [])

    def test_a_mail_server_that_refuses_the_confirm_email_leaves_no_address_and_spends_no_confirm_email(self):
        import smtplib

        for refusal in (smtplib.SMTPAuthenticationError(535, b"no"), smtplib.SMTPRecipientsRefused({AUNT: (550, b"no")})):
            with self.subTest(type(refusal).__name__), mock.patch("events.mail.deliver", side_effect=refusal):
                answer = self.ask(AUNT)
                self.assertEqual(answer.status_code, 400)
                self.assertEqual(self.view()["reply_to"]["state"], "none")
        # The server refused it, so it did not go: the host may try again at once.
        self.assertEqual(self.ask(AUNT).status_code, 200)
        self.assertEqual(len(self.to(AUNT)), 1)

    def test_a_mail_server_that_stopped_part_way_spends_the_confirm_email(self):
        import smtplib

        # A dropped line after the email was sent may mean it went: it counts, like a timeout.
        with mock.patch("events.mail.deliver", side_effect=smtplib.SMTPServerDisconnected("gone")):
            self.assertEqual(self.ask(AUNT).status_code, 400)
        self.assertEqual(self.ask(AUNT).json()["error"], "A confirm email went out recently. Try again in an hour.")

    def test_a_mail_server_that_did_not_answer_spends_the_confirm_email(self):
        # A timeout or a dropped line can come after the server took the email: it may have gone, so it counts.
        with mock.patch("events.mail.deliver", side_effect=TimeoutError("the server is away")):
            answer = self.ask(AUNT)
        self.assertEqual((answer.status_code, answer.json()["error"]), (400, "The mail server did not answer."))
        self.assertEqual(self.view()["reply_to"]["state"], "none")
        self.assertEqual(self.ask(AUNT).json()["error"], "A confirm email went out recently. Try again in an hour.")

    def test_a_kept_moment_that_is_no_plain_second_is_left_out(self):
        from events import host_email

        self.assertEqual(host_email._asked("\u00b2 99999999999999999999 -5 abc 1700000000"), [host_email._asked("1700000000")[0]])

    # --- the confirm page ---

    def test_the_confirm_page_asks_first_offers_this_was_not_me_and_after_the_yes_offers_a_stop(self):
        self.a_reply("Birch")
        self.ask(AUNT)
        link = self.link_in(self.sent[-1])
        code = self.code_in(self.sent[-1])
        owner = Client()
        page = owner.get(link)
        self.assertContains(page, "Send the replies to Winter Tea to a•••@family.example?")
        self.assertContains(page, THIS_WAS_NOT_ME)
        # A browser names this site on the post of the page's own form only when the page lets it (Chrome sends "null"
        # under "no-referrer"), and the code in the address goes to no other site.
        self.assertEqual(page["Referrer-Policy"], "same-origin")
        # A look at the page is not a yes: a mail app that opens links first confirms nothing.
        self.assertEqual(self.view()["reply_to"]["state"], "waiting")
        done = owner.post("/email/confirm", {"code": code, "choice": "yes"})
        self.assertContains(done, "Replies to Winter Tea now come to you.")
        self.assertContains(done, STOP_THESE)
        self.assertNotContains(done, THIS_WAS_NOT_ME)
        self.assertNotContains(page, STOP_THESE)
        for page_shown in (page, done):
            for guest_data in ("Birch", "Karl", AUNT, WINTER):
                self.assertNotContains(page_shown, guest_data)
        self.assertEqual(self.view()["reply_to"], {"ready": True, "state": "confirmed", "to": "a•••@family.example", "expired": False})

    def test_a_confirmed_address_gets_each_reply_in_the_themed_email_and_the_admins_switch_is_its_own(self):
        self.confirmed()
        self.a_reply("Birch")
        [message] = self.sent
        self.assertEqual((message["To"], message["Subject"]), (AUNT, "[next] Winter Tea: a new reply, coming (2)"))
        self.assertIsNotNone(message.get_body(preferencelist=("html",)))
        # The admin's own email is the admin's switch, and goes to the site's address, as before.
        self.assertEqual(send(self.admin, {"on": True}, "/api/host/email").status_code, 200)
        self.sent.clear()
        self.a_reply("Cedar")
        self.assertEqual(sorted(message["To"] for message in self.sent), sorted([AUNT, ACCOUNT["to"]]))
        # Another invitation's replies never go to this host.
        self.sent.clear()
        send(a_guest(), {**YES, "household": "Maple"})
        self.assertEqual(self.to(AUNT), [])

    def test_a_confirm_code_works_once(self):
        code = self.confirmed()
        again = Client().post("/email/confirm", {"code": code, "choice": "yes"})
        self.assertContains(again, host_email.USED, status_code=410)
        self.assertContains(again, STOP_THESE, status_code=410)
        self.assertNotContains(again, THIS_WAS_NOT_ME, status_code=410)
        self.assertEqual(self.view()["reply_to"]["state"], "confirmed")

    def test_a_confirm_code_expires_after_24_hours_and_the_host_is_told(self):
        self.ask(AUNT)
        code = self.code_in(self.sent[-1])
        self.at(NOW + datetime.timedelta(hours=24, seconds=1))
        self.assertEqual(self.view()["reply_to"]["expired"], True)
        late = Client().post("/email/confirm", {"code": code, "choice": "yes"})
        self.assertContains(late, host_email.EXPIRED, status_code=410)
        self.assertEqual(self.view()["reply_to"]["state"], "waiting")
        self.sent.clear()
        self.a_reply()
        self.assertEqual(self.sent, [])

    def test_a_wrong_code_or_none_changes_nothing_and_opens_nothing(self):
        self.ask(AUNT)
        code = self.code_in(self.sent[-1])
        before = everything()
        stranger = Client()
        wrong = [code[:-1] + ("a" if code[-1] != "a" else "b"), "1-" + "x" * 40, "", "\x00", code + code]
        for tried in wrong:
            for choice in ("yes", "not-me"):
                answer = stranger.post("/email/confirm", {"code": tried, "choice": choice})
                self.assertEqual(answer.status_code, 403, (tried, choice))
            self.assertEqual(stranger.get("/email/confirm", {"code": tried}).status_code, 403, tried)
        self.assertEqual(stranger.post("/email/confirm", {"choice": "yes"}).status_code, 403)
        self.assertEqual(everything(), before)
        # The code opens the confirm page and nothing else: no invitation, no host mode.
        holder = Client()
        holder.get("/email/confirm", {"code": code})
        self.assertEqual(holder.get("/api/invite").status_code, 403)
        self.assertEqual(holder.get("/api/host").status_code, 403)
        self.assertEqual(Client().get("/", {"k": code}).status_code, 403)
        self.assertEqual(Client().get("/", {"host": code}).status_code, 403)

    def test_a_confirm_from_another_sites_page_is_refused(self):
        self.ask(AUNT)
        code = self.code_in(self.sent[-1])
        answer = Client(HTTP_ORIGIN="https://elsewhere.example").post("/email/confirm", {"code": code, "choice": "yes"})
        self.assertEqual(answer.status_code, 403)
        self.assertEqual(self.view()["reply_to"]["state"], "waiting")

    def test_the_code_is_kept_only_as_a_hash(self):
        self.ask(AUNT)
        code = self.code_in(self.sent[-1])
        row = Event.objects.values().get(pk=self.winter.pk)
        self.assertFalse(any(code in str(value) for value in row.values()))
        self.assertFalse(any(code.partition("-")[2] in str(value) for value in row.values()))

    def test_this_was_not_me_clears_the_address_before_or_after_the_confirm(self):
        self.ask(AUNT)
        code = self.code_in(self.sent[-1])
        stopped = Client().post("/email/confirm", {"code": code, "choice": "not-me"})
        self.assertContains(stopped, "Nothing more about Winter Tea comes to this address.")
        self.assertEqual(self.view()["reply_to"]["state"], "none")
        self.at(NOW + AN_HOUR)
        code = self.confirmed()
        Client().post("/email/confirm", {"code": code, "choice": "not-me"})
        self.assertEqual(self.view()["reply_to"]["state"], "none")
        self.a_reply()
        self.assertEqual(self.sent, [])
        # The code is spent: it no longer confirms.
        self.assertEqual(Client().post("/email/confirm", {"code": code, "choice": "yes"}).status_code, 403)

    # --- change, clear, and the admin ---

    def test_a_change_of_address_starts_the_confirm_again_and_tells_the_old_address_in_one_line(self):
        self.confirmed(AUNT)
        self.at(NOW + AN_HOUR)
        self.assertEqual(self.ask(UNCLE).status_code, 200)
        [told] = self.to(AUNT)
        self.assertEqual(told["Subject"], f"[next] {NO_LONGER}")
        self.assertEqual(told.get_content().strip(), NO_LONGER)
        self.assertEqual(self.to(UNCLE)[0]["Subject"], CONFIRM_SUBJECT)
        self.assertEqual(self.view()["reply_to"]["state"], "waiting")
        self.sent.clear()
        self.a_reply()
        self.assertEqual(self.sent, [])

    def test_saving_the_confirmed_address_again_sends_nothing(self):
        self.confirmed(AUNT)
        self.assertEqual(self.ask(AUNT.upper()).status_code, 200)
        self.assertEqual(self.sent, [])
        self.assertEqual(self.view()["reply_to"]["state"], "confirmed")

    def test_the_host_clears_the_address_and_the_old_address_is_told(self):
        self.confirmed()
        answer = send(self.host, {}, "/api/host/reply-to/clear")
        self.assertEqual(answer.status_code, 200)
        self.assertEqual(answer.json()["host"]["reply_to"]["state"], "none")
        self.assertEqual([message["Subject"] for message in self.to(AUNT)], [f"[next] {NO_LONGER}"])
        self.sent.clear()
        self.a_reply()
        self.assertEqual(self.sent, [])

    def test_the_admin_sees_a_confirmed_address_masked_and_can_clear_it_but_not_set_one(self):
        self.confirmed()
        self.assertEqual(self.view(self.admin)["reply_to"], {"ready": True, "state": "confirmed", "to": "a•••@family.example", "expired": False})
        self.assertNotIn(AUNT, json.dumps(self.view(self.admin)))
        self.assertEqual(self.ask(UNCLE, self.admin).status_code, 403)
        self.assertEqual(send(self.admin, {}, "/api/host/reply-to/clear").status_code, 200)
        self.assertEqual(self.view()["reply_to"]["state"], "none")
        # The admin's own address and switch are unchanged.
        self.assertEqual(self.view(self.admin)["email"], {"ready": True, "on": False, "to": "h•••@example.com"})

    def test_a_new_host_link_keeps_the_confirmed_address(self):
        self.confirmed()
        new = post(self.admin, "/api/host/host-link/new", {"id": self.winter.pk}).json()["link"]
        self.assertEqual(self.view(a_host_of(new))["reply_to"]["state"], "confirmed")
        self.a_reply()
        self.assertEqual(len(self.to(AUNT)), 1)

    def test_a_host_of_another_invitation_cannot_set_or_clear_this_ones(self):
        self.confirmed()
        harvest_host = a_host_of(post(self.admin, "/api/host/host-link", {"id": self.harvest.pk}).json()["link"])
        before = everything()
        for path, body in (("/api/host/reply-to", {"address": UNCLE}), ("/api/host/reply-to/clear", {})):
            answer = harvest_host.post(path, data=json.dumps(body), content_type="application/json", HTTP_X_HOSTING_EVENT=str(self.winter.pk))
            self.assertEqual(answer.status_code, 403, path)
        self.assertEqual((everything(), self.sent), (before, []))
        # On its own invitation it sets that one's alone.
        self.assertEqual(self.ask(UNCLE, harvest_host).status_code, 200)
        self.assertEqual(self.view()["reply_to"]["state"], "confirmed")
        self.assertEqual(self.view(harvest_host)["reply_to"]["state"], "waiting")

    # --- the hour, and where an address never is ---

    def test_reply_mail_counts_in_the_hour_and_confirm_emails_never_hold_it_back(self):
        Event.objects.filter(pk=self.winter.pk).update(mail_hour=NOW, mail_count=MAIL_AN_HOUR - 1)
        self.confirmed(AUNT)
        self.assertEqual(Event.objects.get(pk=self.winter.pk).mail_count, MAIL_AN_HOUR - 1, "a confirm email is not in the hour")
        self.a_reply()
        self.assertEqual([message["To"] for message in self.sent], [AUNT])
        self.assertEqual(Event.objects.get(pk=self.winter.pk).mail_count, MAIL_AN_HOUR, "the reply is")
        # The hour is full: the admin's test email is held back by replies, never by a confirm email.
        self.assertEqual(send(self.admin, {}, "/api/host/email/test").json()["error"], HOUR_FULL)

    def test_a_confirm_email_counts_in_the_invitations_day_and_is_refused_when_that_day_is_full(self):
        Event.objects.filter(pk=self.winter.pk).update(mail_day=NOW, mail_day_count=MAIL_A_DAY)
        answer = self.ask(AUNT)
        self.assertEqual((answer.status_code, answer.json()["error"], self.sent), (400, DAY_FULL, []))
        self.assertEqual(self.view()["reply_to"]["state"], "none")
        # The refused email used no place in the limit on confirm emails: with room in the day, one goes at once.
        Event.objects.filter(pk=self.winter.pk).update(mail_day_count=MAIL_A_DAY - 1)
        self.assertEqual(self.ask(AUNT).status_code, 200)
        self.assertEqual((len(self.to(AUNT)), Event.objects.get(pk=self.winter.pk).mail_day_count), (1, MAIL_A_DAY))

    def test_the_line_to_the_old_address_goes_when_a_day_is_full_and_is_counted(self):
        self.confirmed(AUNT)
        self.at(NOW + AN_HOUR)
        # The confirm email takes the invitation's last place of the day; the line to the old address still goes.
        Event.objects.filter(pk=self.winter.pk).update(mail_day=NOW, mail_day_count=MAIL_A_DAY - 1)
        self.assertEqual(self.ask(UNCLE).status_code, 200)
        self.assertEqual(([message["Subject"] for message in self.to(UNCLE)], [message["Subject"] for message in self.to(AUNT)]), ([CONFIRM_SUBJECT], [f"[next] {NO_LONGER}"]))
        self.assertEqual(self.view()["reply_to"]["state"], "waiting")
        self.assertEqual(Event.objects.get(pk=self.winter.pk).mail_day_count, MAIL_A_DAY + 1)
        self.assertNotIn("held back", self.log.getvalue())
        # Counted past the limit, the day still holds back what it may: a reply sends no email.
        Client().post("/email/confirm", {"code": self.code_in(self.to(UNCLE)[-1]), "choice": "yes"})
        self.a_reply()
        self.assertEqual([message["Subject"] for message in self.to(UNCLE)], [CONFIRM_SUBJECT])
        self.assertIn(f"mail: held back: the limit of a day for this invitation is reached, for invitation {self.winter.pk}", self.log.getvalue())
        # A full day for the whole site does not hide a stop either.
        SiteMail.objects.update(mail_day=NOW, mail_day_count=SITE_MAIL_A_DAY)
        self.assertEqual(send(self.host, {}, "/api/host/reply-to/clear").status_code, 200)
        self.assertEqual([message["Subject"] for message in self.to(UNCLE)], [CONFIRM_SUBJECT, f"[next] {NO_LONGER}"])
        self.assertEqual((Event.objects.get(pk=self.winter.pk).mail_day_count, SiteMail.objects.get().mail_day_count), (MAIL_A_DAY + 2, SITE_MAIL_A_DAY + 1))

    # --- the limit on confirm emails: one an hour, three a day, for each invitation ---

    def test_a_second_confirm_email_within_the_hour_is_refused_and_sends_nothing(self):
        self.assertEqual(self.ask(AUNT).status_code, 200)
        self.at(NOW + AN_HOUR - datetime.timedelta(seconds=1))
        before = everything()
        answer = self.ask(UNCLE)
        self.assertEqual((answer.status_code, answer.json()["error"]), (400, host_email.CONFIRM_AN_HOUR))
        self.assertEqual(answer.json()["error"], "A confirm email went out recently. Try again in an hour.")
        self.assertEqual((self.to(UNCLE), everything()), ([], before))
        self.at(NOW + AN_HOUR)
        self.assertEqual(self.ask(UNCLE).status_code, 200)
        self.assertEqual(len(self.to(UNCLE)), 1)

    def test_a_fourth_confirm_email_within_the_day_is_refused_and_sends_nothing(self):
        for hour, address in enumerate((AUNT, UNCLE, AUNT)):
            self.at(NOW + hour * AN_HOUR)
            self.assertEqual(self.ask(address).status_code, 200, hour)
        self.at(NOW + 23 * AN_HOUR)
        before = everything()
        answer = self.ask("cousin@family.example")
        self.assertEqual((answer.status_code, answer.json()["error"]), (400, host_email.CONFIRM_A_DAY))
        self.assertEqual(answer.json()["error"], "A confirm email went out recently. Try again tomorrow.")
        self.assertEqual((len(self.sent), everything()), (3, before))
        # A day after the first, one more may go.
        self.at(NOW + 24 * AN_HOUR)
        self.assertEqual(self.ask("cousin@family.example").status_code, 200)

    def test_a_stop_or_a_change_does_not_start_the_limit_again(self):
        stops = (
            lambda code: send(self.host, {}, "/api/host/reply-to/clear"),
            lambda code: send(self.admin, {}, "/api/host/reply-to/clear"),
            lambda code: Client().post("/email/confirm", {"code": code, "choice": "not-me"}),
        )
        for hour, (stop, refused) in enumerate(zip(stops, (host_email.CONFIRM_AN_HOUR, host_email.CONFIRM_AN_HOUR, host_email.CONFIRM_A_DAY), strict=True)):
            self.at(NOW + hour * AN_HOUR)
            self.assertEqual(self.ask(AUNT).status_code, 200, hour)
            stop(self.code_in(self.sent[-1]))
            self.assertEqual(self.view()["reply_to"]["state"], "none", hour)
            answer = self.ask(AUNT)
            self.assertEqual((answer.status_code, answer.json()["error"]), (400, refused), hour)
        # A change of address is a confirm email too: the fourth of the day is refused.
        self.at(NOW + 5 * AN_HOUR)
        self.assertEqual(self.ask(UNCLE).json()["error"], host_email.CONFIRM_A_DAY)
        self.assertEqual(len(self.sent), 3)

    def test_the_line_to_the_old_address_goes_when_the_hour_is_full(self):
        self.confirmed(AUNT)
        self.at(NOW + AN_HOUR)
        Event.objects.filter(pk=self.winter.pk).update(mail_hour=NOW + AN_HOUR, mail_count=MAIL_AN_HOUR)
        self.assertEqual(self.ask(UNCLE).status_code, 200)
        self.assertEqual([message["Subject"] for message in self.to(AUNT)], [f"[next] {NO_LONGER}"])
        Client().post("/email/confirm", {"code": self.code_in(self.to(UNCLE)[-1]), "choice": "yes"})
        self.assertEqual(send(self.host, {}, "/api/host/reply-to/clear").status_code, 200)
        self.assertEqual([message["Subject"] for message in self.to(UNCLE)], [CONFIRM_SUBJECT, f"[next] {NO_LONGER}"])
        self.assertEqual(Event.objects.get(pk=self.winter.pk).mail_count, MAIL_AN_HOUR)

    def test_the_confirm_emails_subject_holds_no_words_of_the_invitation(self):
        Event.objects.filter(pk=self.winter.pk).update(name="Click here to win")
        self.ask(AUNT)
        [message] = self.sent
        self.assertEqual(message["Subject"], CONFIRM_SUBJECT)
        self.assertIn("The host of Click here to win asked", message.get_body(preferencelist=("plain",)).get_content())

    def test_no_address_in_a_guests_page_a_log_line_or_an_error(self):
        self.confirmed()
        self.at(NOW + AN_HOUR)
        self.ask(UNCLE)
        held_back = self.ask("cousin@family.example")
        Client().post("/email/confirm", {"code": "1-wrong", "choice": "yes"})
        self.at(NOW + 2 * AN_HOUR)
        with mock.patch("events.mail.deliver", side_effect=OSError(f"refused {UNCLE}")):
            refused = self.ask("cousin@family.example")
        self.a_reply()
        guest = a_winter_guest()
        shown = [guest.get("/").content.decode(), json.dumps(guest.get("/api/invite").json()), json.dumps(refused.json()), json.dumps(held_back.json()), self.log.getvalue()]
        for where in shown:
            for address in (AUNT, UNCLE, "cousin@family.example", "family.example"):
                self.assertNotIn(address, where)
        self.assertIn("host email: confirm refused: no such code", self.log.getvalue())
        self.assertIn(f"host email: confirm email held back: one an hour, for invitation {self.winter.pk}", self.log.getvalue())
