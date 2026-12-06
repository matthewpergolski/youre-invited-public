"""Every cookie the site writes stays with its own site.

`access.from_own_page` lets a request that names no page through. That is safe only while another site's page
cannot make a guest's browser send a cookie, so each cookie must be SameSite=Lax (or Strict). Each is also out of
the page's scripts' reach (HttpOnly), and on a site it travels over https only (Secure).
"""

import re
from pathlib import Path

from django.http import HttpResponse
from django.test import SimpleTestCase, override_settings

import access
from config import env
from tests.test_shape import HOSTED

ACCESS = Path(access.__file__)


def each_written(response: HttpResponse) -> HttpResponse:
    access.remember_guest(response, 1, "a-guest-code")
    access.remember_host(response)
    access.remember_host_of_one(response, 1, "a-host-code")
    access.remember_event(response, 1)
    access.keep_opened(response, [access.guest_entry(1, "a-guest-code")])
    access.remember_household(response, 1, 2, "smith")
    return response


def attributes(header: str) -> dict[str, str]:
    """The attributes of one Set-Cookie line, as a browser reads them: names in lower case, a flag as ""."""
    pairs = [part.strip().partition("=") for part in header.split(";")[1:]]
    return {name.lower(): value for name, _, value in pairs}


@override_settings(HOST_CODE="a-host-code-of-the-site", COOKIE_SECURE=env.read(HOSTED, local=False)["COOKIE_SECURE"])
class EveryCookieStaysWithItsSiteTest(SimpleTestCase):
    def setUp(self):
        self.written = {name: attributes(morsel.OutputString()) for name, morsel in each_written(HttpResponse()).cookies.items()}

    def test_each_cookie_in_the_list_is_written_here_and_no_other(self):
        # A cookie of one invitation ends in that invitation's id.
        self.assertEqual({re.sub(r"-\d+$", "", name) for name in self.written}, set(access.WRITTEN))

    def test_each_cookie_is_lax_httponly_and_on_a_site_https_only(self):
        for name, said in self.written.items():
            with self.subTest(name):
                self.assertIn(said.get("samesite", "").lower(), {"lax", "strict"})
                self.assertIn("httponly", said)
                self.assertIn("secure", said)

    def test_no_cookie_is_written_around_the_one_writer(self):
        # A cookie written in another place would not be in the list, and so not in this test.
        self.assertEqual(len(re.findall(r"\.set_(?:signed_)?cookie\(", ACCESS.read_text(encoding="utf-8"))), 1)
