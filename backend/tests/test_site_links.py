"""Which site the host is on, and the other site's two links: only the host is told, and only safe addresses count."""

from django.test import SimpleTestCase, override_settings

from config import env

from .test_access import CODE, AtAKnownTime, a_supper
from .test_host import HOST, a_host
from .test_replies import a_guest

OTHER = {"guest": "https://other.example.com/?k=made-up-other-guest", "host": "https://other.example.com/?host=made-up-other-host"}


@override_settings(INVITE_CODE=CODE, HOST_CODE=HOST, SITE="dev", OTHER_LINKS=OTHER)
class TheHostsSitesTest(AtAKnownTime):
    def setUp(self):
        super().setUp()
        self.event = a_supper()

    def view(self):
        return a_host().get("/api/host").json()

    def test_the_host_is_told_which_site_this_is(self):
        self.assertEqual(self.view()["site"], "dev")
        with override_settings(SITE="local"):
            self.assertEqual(self.view()["site"], "local")
        # Prod has no name of its own in an email's subject. The host is still told that this is prod.
        with override_settings(SITE=""):
            self.assertEqual(self.view()["site"], "prod")

    def test_the_host_gets_the_other_sites_two_links_with_its_name(self):
        self.assertEqual(self.view()["links"]["other"], {"site": "prod", **OTHER})
        with override_settings(SITE=""):
            self.assertEqual(self.view()["links"]["other"], {"site": "dev", **OTHER})

    @override_settings(OTHER_LINKS=None)
    def test_a_site_that_was_not_given_them_shows_none(self):
        self.assertIsNone(self.view()["links"]["other"])

    def test_a_guest_is_told_none_of_it(self):
        guest = a_guest()
        seen = guest.get("/api/invite").content.decode() + guest.get("/").content.decode()
        for secret in ("other.example.com", "made-up-other-guest", "made-up-other-host"):
            self.assertNotIn(secret, seen)
        self.assertEqual(guest.get("/api/host").status_code, 403)


BOTH = {"OTHER_GUEST_LINK": f" {OTHER['guest']} ", "OTHER_HOST_LINK": OTHER["host"]}


class OtherLinksSettingsTest(SimpleTestCase):
    def test_both_settings_or_neither(self):
        self.assertEqual(env.other_links(BOTH), OTHER)
        for settings in ({}, {"OTHER_GUEST_LINK": OTHER["guest"]}, {"OTHER_HOST_LINK": OTHER["host"]}):
            self.assertIsNone(env.other_links(settings), settings)

    def test_a_value_that_is_not_safe_in_a_page_counts_as_none(self):
        for address in ("http://other.example.com/?k=x", "javascript:alert(1)", 'https://other.example.com/"><script>', "https://other.example.com/a b", "//other.example.com/"):
            self.assertIsNone(env.other_links({**BOTH, "OTHER_GUEST_LINK": address}), address)
            self.assertIsNone(env.other_links({**BOTH, "OTHER_HOST_LINK": address}), address)

    def test_a_site_starts_without_them(self):
        site = {"SECRET_KEY": "k" * 50, "DATABASE_URL": "postgresql://u:p@db.example.com/d", "INVITE_CODE": "a-code-for-guests"}
        self.assertIsNone(env.read(site, local=False)["OTHER_LINKS"])
        self.assertEqual(env.read({**site, **BOTH}, local=False)["OTHER_LINKS"], OTHER)
