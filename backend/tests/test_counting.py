"""Counting visits (who is given the counting values), and the daily call that keeps the database awake."""

from unittest import mock

from django.test import Client, SimpleTestCase, override_settings

from config import env
from events.invitation import LOCKED

from .test_access import CODE, AtAKnownTime, a_supper
from .test_host import HOST, a_host
from .test_replies import a_guest

COUNTING = {"script": "https://counts.example.com/script.js", "website": "made-up-site-id"}
NUMBERS = "https://counts.example.com/share/made-up"
SECRET = "a-made-up-secret-for-the-daily-call"


@override_settings(INVITE_CODE=CODE, HOST_CODE=HOST, COUNTING=COUNTING, NUMBERS=NUMBERS)
class WhoIsCountedTest(AtAKnownTime):
    def setUp(self):
        super().setUp()
        self.event = a_supper()

    def test_a_guests_page_is_given_the_counting_values_and_the_hosts_page_is_given_none(self):
        self.assertEqual(a_guest().get("/api/invite").json()["counting"], COUNTING)
        # The host is never counted: the host's browser is not told where the counts go.
        host = a_host()
        self.assertIsNone(host.get("/api/invite").json()["counting"])
        # A browser that was a guest's and then opened the host link is the host's.
        both = a_guest()
        both.get("/", {"host": HOST})
        self.assertEqual(both.get("/api/invite").status_code, 204)

    def test_the_locked_page_and_a_stranger_get_nothing_of_it(self):
        for answer in (Client().get("/"), Client().get("/api/invite"), Client().get("/", {"k": "a-wrong-code"})):
            self.assertEqual(answer.status_code, 403)
            self.assertNotIn("counts.example.com", answer.content.decode())
            self.assertNotIn("made-up-site-id", answer.content.decode())
        # The page a guest gets holds no script from another address: the page's own code adds it later.
        self.assertNotIn("counts.example.com", a_guest().get("/").content.decode())

    @override_settings(COUNTING=None)
    def test_a_site_with_no_counting_gives_a_guest_none(self):
        self.assertIsNone(a_guest().get("/api/invite").json()["counting"])

    def test_the_host_gets_the_link_to_the_numbers_and_a_guest_does_not(self):
        self.assertEqual(a_host().get("/api/host").json()["links"]["numbers"], NUMBERS)
        self.assertNotIn("share/made-up", a_guest().get("/api/invite").content.decode())
        with override_settings(NUMBERS=None):
            self.assertIsNone(a_host().get("/api/host").json()["links"]["numbers"])


FULL = {"UMAMI_SCRIPT_URL": "https://counts.example.com/script.js", "UMAMI_WEBSITE_ID": "made-up-site-id"}


class CountingSettingsTest(SimpleTestCase):
    def test_both_settings_or_neither(self):
        self.assertEqual(env.counting(FULL), COUNTING)
        self.assertEqual(env.counting({key: f"  {value} " for key, value in FULL.items()}), COUNTING)
        for settings in ({}, {"UMAMI_SCRIPT_URL": FULL["UMAMI_SCRIPT_URL"]}, {"UMAMI_WEBSITE_ID": "made-up-site-id"}):
            self.assertIsNone(env.counting(settings), settings)

    def test_a_value_that_is_not_safe_in_a_page_counts_as_none(self):
        for script in (
            "http://counts.example.com/script.js",
            "//counts.example.com/script.js",
            "javascript:alert(1)",
            'https://counts.example.com/script.js" onload="x',
            "https://counts.example.com/script.js?k=1",
            "https://counts.example.com/<script>",
            "https://counts.example.com/a b",
        ):
            self.assertIsNone(env.counting({**FULL, "UMAMI_SCRIPT_URL": script}), script)
        for website in ("", "an id", 'id"><script>', "x" * 65):
            self.assertIsNone(env.counting({**FULL, "UMAMI_WEBSITE_ID": website}), website)

    def test_the_link_to_the_numbers_is_an_https_address_or_none(self):
        self.assertEqual(env.numbers({"UMAMI_DASHBOARD_URL": f" {NUMBERS} "}), NUMBERS)
        for address in ("", "http://counts.example.com/share/x", "javascript:alert(1)", 'https://counts.example.com/"><script>', "https://counts.example.com/a b"):
            self.assertIsNone(env.numbers({"UMAMI_DASHBOARD_URL": address}), address)

    def test_a_site_starts_with_none_of_these_settings(self):
        site = {"SECRET_KEY": "k" * 50, "DATABASE_URL": "postgresql://u:p@db.example.com/d", "INVITE_CODE": "a-code-for-guests"}
        read = env.read(site, local=False)
        self.assertEqual((read["COUNTING"], read["NUMBERS"], read["DAILY_CALL_SECRET"]), (None, None, ""))
        self.assertEqual(env.read({**site, "CRON_SECRET": f" {SECRET} "}, local=False)["DAILY_CALL_SECRET"], SECRET)


@override_settings(INVITE_CODE=CODE, HOST_CODE=HOST, DAILY_CALL_SECRET=SECRET)
class DailyCallTest(AtAKnownTime):
    def call(self, sent=None, browser=None):
        return (browser or Client()).get("/api/keepalive", headers={"Authorization": sent} if sent is not None else {})

    def test_the_call_with_the_sites_secret_reads_the_database_runs_the_cleanup_and_says_ok(self):
        a_supper()
        with mock.patch("events.cleanup.run") as cleanup, self.assertNumQueries(1):
            answer = self.call(f"Bearer {SECRET}")
        self.assertEqual((answer.status_code, answer.json()), (200, {"ok": True}))
        cleanup.assert_called_once_with()

    def test_it_says_ok_with_no_event_at_all(self):
        # The call keeps the database awake before an event is set up, and after its last day.
        self.assertEqual(self.call(f"Bearer {SECRET}").status_code, 200)

    def test_any_other_call_gets_the_usual_refusal_and_reads_nothing(self):
        a_supper()
        for sent in (None, "", SECRET, f"Bearer {SECRET}x", f"Bearer {SECRET[:-1]}", f"bearer {SECRET}", "Bearer ", "Bearer é"):
            with self.assertNumQueries(0):
                answer = self.call(sent)
            self.assertEqual((answer.status_code, answer.json()), (403, {"error": LOCKED}), sent)

    def test_a_guest_and_the_host_have_no_key_to_it(self):
        a_supper()
        for browser in (a_guest(), a_host()):
            self.assertEqual(self.call(browser=browser).status_code, 403)

    @override_settings(DAILY_CALL_SECRET="")
    def test_a_site_with_no_secret_refuses_everyone(self):
        for sent in (None, "", "Bearer ", "Bearer", f"Bearer {SECRET}"):
            self.assertEqual(self.call(sent).status_code, 403, sent)
