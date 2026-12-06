"""The admin's practice invitation: the page and its sample email open for the admin alone, and neither writes anything."""

import re

from django.test import Client, override_settings

from events import record
from events.models import Event, Reply

from .test_access import CODE, LOCKED, AtAKnownTime, a_supper
from .test_host import HOST
from .test_host_link import a_host_of, post


def an_admin_on_the_list() -> Client:
    browser = Client()
    browser.get("/", {"host": HOST})
    return browser


@override_settings(INVITE_CODE=CODE, HOST_CODE=HOST)
class PracticePageTest(AtAKnownTime):
    def setUp(self):
        super().setUp()
        self.event = a_supper(name="Harvest Supper")

    def everything(self):
        """What the database holds that a guest's visit could change."""
        return (list(Event.objects.values()), list(Reply.objects.values()))

    def test_the_admin_gets_the_practice_page_with_no_cookie_and_no_invitation_in_it(self):
        admin = an_admin_on_the_list()
        before = self.everything()
        page = admin.get("/practice")
        self.assertEqual(page.status_code, 200)
        html = page.content.decode()
        self.assertIn('<div id="root">', html)
        # No cookie is written, and the page names no invitation of the site: no name, no flight marks, no photo.
        self.assertEqual(page.cookies, {})
        self.assertNotIn("Harvest Supper", html)
        self.assertNotIn("flight-marks", html)
        self.assertIn("--photo:none", html)
        self.assertEqual(self.everything(), before)

    def test_a_stranger_a_guest_and_the_host_of_one_invitation_get_the_locked_page(self):
        guest = Client()
        guest.get("/", {"k": CODE})
        admin = an_admin_on_the_list()
        link = post(admin, "/api/host/host-link", {"id": self.event.pk}).json()["link"]
        host_of_one = a_host_of(link)
        for who, browser in (("a stranger", Client()), ("a guest", guest), ("the host of one", host_of_one)):
            for address in ("/practice", "/practice/email?look=wedding"):
                with self.subTest(who=who, address=address):
                    page = browser.get(address)
                    self.assertEqual(page.status_code, 403)
                    self.assertIn(LOCKED, page.content.decode())

    def test_the_sample_email_wears_the_chosen_look_and_may_be_framed_by_this_site_alone(self):
        admin = an_admin_on_the_list()
        before = self.everything()
        page = admin.get("/practice/email", {"look": "halloween", "name": "Practice Party"})
        self.assertEqual(page.status_code, 200)
        html = page.content.decode()
        self.assertRegex(html, r'<img src="http://testserver/preview/halloween\.gif\?v=[0-9a-f]*"')
        self.assertIn("Practice Party", html)
        self.assertIn("This is a test. Nobody replied", html)
        self.assertEqual((page["Content-Security-Policy"], page["X-Frame-Options"]), ("frame-ancestors 'self'", "SAMEORIGIN"))
        self.assertEqual(page.cookies, {})
        self.assertEqual(self.everything(), before)

    def test_the_sample_email_of_a_practice_with_no_food_has_no_bringing_and_no_allergies(self):
        admin = an_admin_on_the_list()
        self.assertIn("Bringing", admin.get("/practice/email", {"meal": "dinner"}).content.decode())
        html = admin.get("/practice/email", {"meal": "none"}).content.decode()
        self.assertNotIn("Bringing", html)
        self.assertNotIn("Allergies", html)

    def test_a_look_that_is_no_theme_wears_the_pages_own_look(self):
        html = an_admin_on_the_list().get("/practice/email", {"look": "no-such-look"}).content.decode()
        self.assertRegex(html, r"/preview/thanksgiving\.gif")
        # An email with no name names no invitation.
        self.assertIsNone(re.search(r"<h1", html))

    def test_every_other_page_may_still_be_framed_by_no_one(self):
        page = an_admin_on_the_list().get("/practice")
        self.assertEqual((page["Content-Security-Policy"], page["X-Frame-Options"]), ("frame-ancestors 'none'", "DENY"))

    def test_the_sample_emails_name_is_never_longer_than_an_invitations_name(self):
        name = "n" * record.LONGEST["name"]
        html = an_admin_on_the_list().get("/practice/email", {"name": f"{name}Overflow"}).content.decode()
        self.assertIn(name, html)
        self.assertNotIn("Overflow", html)
