"""The command that closes a leaked guest link: its invitation gets a new code, and every browser that came in by
the old one is a stranger again. The new link is only in the host's Links panel; the command never prints a code."""

import datetime
import io
from unittest import mock
from urllib.parse import parse_qs, urlsplit

from django.core.management import call_command
from django.core.management.base import CommandError
from django.db import connection
from django.test import Client, override_settings

import access
from events.models import Event, Reply

from .test_access import CODE, AtAKnownTime, _signed_guest, a_supper
from .test_earlier_cookies import OLD_KEY, old_browser
from .test_host import HOST, a_host
from .test_replies import YES, send

WINTER = "winter-tea-code"


def a_guest_of(code: str) -> Client:
    browser = Client()
    browser.get("/", {"k": code})
    return browser


OPEN, REFUSED = (200, 200), (403, 403)


def seen(browser: Client) -> tuple[int, int]:
    """What the browser gets: the page, and the invitation the page reads."""
    return browser.get("/").status_code, browser.get("/api/invite").status_code


def link_in_the_panel() -> str:
    """The guest link's code, as the host copies it from the Links panel."""
    guest = a_host().get("/api/host").json()["links"]["guest"]
    return parse_qs(urlsplit(guest).query)["k"][0]


@override_settings(INVITE_CODE=CODE, HOST_CODE=HOST, OLD_COOKIE_KEY=OLD_KEY)
class NewGuestCodeTest(AtAKnownTime):
    def setUp(self):
        super().setUp()
        self.supper = a_supper()

    def run_command(self, *arguments) -> str:
        said, warned = io.StringIO(), io.StringIO()
        try:
            call_command("new_guest_code", *arguments, stdout=said, stderr=warned)
        finally:
            self.printed = said.getvalue() + warned.getvalue()
        return self.printed

    def test_the_old_link_and_its_cookie_stop_and_the_new_link_opens(self):
        guest = a_guest_of(CODE)
        self.assertEqual(seen(guest), OPEN)
        printed = self.run_command("--yes")
        self.assertEqual(seen(guest), REFUSED)
        self.assertEqual(seen(a_guest_of(CODE)), REFUSED)
        new = link_in_the_panel()
        self.assertNotEqual(new, CODE)
        self.assertEqual(seen(a_guest_of(new)), OPEN)
        self.assertIn("Harvest Supper", printed)
        self.assertNotIn(CODE, printed)
        self.assertNotIn(new, printed)

    def test_the_cookies_of_the_site_settings_invitation_stop_too(self):
        mark_only = Client()
        mark_only.cookies[access.COOKIE] = _signed_guest(access._mark(access.Who.GUEST, CODE))
        earlier_app = old_browser()
        self.assertEqual(seen(mark_only), OPEN)
        self.assertEqual(seen(earlier_app), OPEN)
        self.run_command("--yes")
        self.assertEqual(seen(mark_only), REFUSED)
        self.assertEqual(seen(earlier_app), REFUSED)

    def test_with_two_invitations_it_changes_nothing_until_it_is_told_which(self):
        winter = a_supper(name="Winter Tea", guest_code=WINTER)
        with self.assertRaisesMessage(CommandError, f"This site has 2 events, so no code was changed. Name one with --event <id>. The ids: {self.supper.pk} (Harvest Supper), {winter.pk} (Winter Tea)."):
            self.run_command()
        self.assertEqual(sorted(Event.objects.values_list("guest_code", flat=True)), sorted([CODE, WINTER]))
        self.run_command("--event", str(winter.pk))
        self.assertIn("Winter Tea", self.printed)
        self.assertNotIn(WINTER, self.printed)
        self.assertEqual(seen(a_guest_of(WINTER)), REFUSED)
        self.assertEqual(seen(a_guest_of(CODE)), OPEN)

    def test_an_unknown_id_changes_nothing(self):
        with self.assertRaisesMessage(CommandError, "No event has the id"):
            self.run_command("--event", str(self.supper.pk + 50))
        self.assertEqual(seen(a_guest_of(CODE)), OPEN)

    def test_a_closed_invitation_gets_a_new_code_too(self):
        Event.objects.filter(pk=self.supper.pk).update(last_day=datetime.date(2020, 1, 1))
        self.run_command("--yes")
        self.assertNotEqual(Event.objects.get().guest_code, CODE)

    def test_on_the_site_settings_invitation_it_changes_nothing_without_yes(self):
        Reply.objects.create(event=self.supper, household="Birch", household_key="birch", coming=True, headcount=2, names="Karl and Ute")
        with self.assertRaisesMessage(CommandError, "Nothing was changed. To go on, run the command again with --yes."):
            self.run_command()
        self.assertIn("This is the invitation that the site's guest setting names.", self.printed)
        self.assertIn("can no longer see or change that reply", self.printed)
        self.assertEqual(Event.objects.get().guest_code, CODE)
        self.assertEqual(seen(a_guest_of(CODE)), OPEN)
        stayed_away = old_browser(family="birch")
        stayed_away.get("/")
        self.assertEqual(stayed_away.get("/api/invite").json()["reply"]["household"], "Birch")

    def test_what_it_says_of_the_site_settings_invitation_is_true(self):
        Reply.objects.create(event=self.supper, household="Birch", household_key="birch", coming=True, headcount=2, names="Karl and Ute")
        came_since, stayed_away = old_browser(family="birch"), old_browser(family="birch")
        came_since.get("/")
        sent_here = a_guest_of(CODE)
        self.assertEqual(send(sent_here, {**YES, "household": "Cedar", "dishes": ["rolls"]}).status_code, 200)
        self.run_command("--yes")
        new = link_in_the_panel()
        for browser in (came_since, stayed_away, sent_here):
            browser.get("/", {"k": new})
        self.assertEqual(came_since.get("/api/invite").json()["reply"]["household"], "Birch")
        self.assertEqual(sent_here.get("/api/invite").json()["reply"]["household"], "Cedar")
        self.assertIsNone(stayed_away.get("/api/invite").json()["reply"])
        self.assertEqual(sorted(row["household"] for row in a_host().get("/api/host").json()["households"]), ["Birch", "Cedar"])

    def test_another_invitation_needs_no_yes(self):
        winter = a_supper(name="Winter Tea", guest_code=WINTER)
        self.run_command("--event", str(winter.pk))
        self.assertNotIn("guest setting", self.printed)
        self.assertNotEqual(Event.objects.get(pk=winter.pk).guest_code, WINTER)

    def test_with_no_event_there_is_nothing_to_change(self):
        Event.objects.all().delete()
        with self.assertRaisesMessage(CommandError, "This site has no event, so there is nothing to change."):
            self.run_command()

    def test_it_names_the_database_before_it_acts(self):
        with connection.cursor() as cursor:
            cursor.execute("select current_schema()")
            (schema,) = cursor.fetchone()
        self.run_command("--yes")
        first = self.printed.splitlines()[0]
        self.assertTrue(first.startswith("Database: host "), first)
        self.assertIn(f"schema {schema}.", first)
        Event.objects.all().delete()
        with self.assertRaises(CommandError):
            self.run_command()
        self.assertIn(f"schema {schema}.", self.printed)

    def test_a_code_that_another_invitation_holds_is_made_again(self):
        winter = a_supper(name="Winter Tea", guest_code=WINTER)
        with mock.patch("events.invites.mint_guest_code", side_effect=[CODE, "a-fresh-made-up-code"]):
            self.run_command("--event", str(winter.pk))
        self.assertEqual(Event.objects.get(pk=winter.pk).guest_code, "a-fresh-made-up-code")
        self.assertNotIn(CODE, self.printed)

    def test_when_no_code_will_save_the_error_quotes_no_code(self):
        winter = a_supper(name="Winter Tea", guest_code=WINTER)
        with mock.patch("events.invites.mint_guest_code", return_value=CODE), self.assertRaises(CommandError) as stopped:
            self.run_command("--event", str(winter.pk))
        self.assertIn("Nothing was changed.", str(stopped.exception))
        self.assertNotIn(CODE, str(stopped.exception) + self.printed)
        self.assertEqual(Event.objects.get(pk=winter.pk).guest_code, WINTER)
