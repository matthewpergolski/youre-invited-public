"""A browser that the app before this one knew is still known: its three cookies are read, and answered with this app's own."""

import hashlib
import hmac

from django.test import Client, SimpleTestCase, override_settings

from config import env
from events.models import Reply

from .test_access import CODE, AtAKnownTime, a_supper
from .test_host import a_host
from .test_replies import YES, a_guest, send
from .test_reply_cookie import holds

HOST = "made-up-host-code"
OLD_KEY = "made-up-key-of-the-app-before"


def old_sign(message: str, key: str = OLD_KEY) -> str:
    """As the app before signs (`sign` in invite/app.py): HMAC-SHA256 with its own key, in hex."""
    return hmac.new(key.encode(), message.encode(), hashlib.sha256).hexdigest()


def old_browser(*, link: bool = True, host: bool = False, family: str = "", code: str = CODE, key: str = OLD_KEY) -> Client:
    """A browser with the cookies that the app before gave it: for the link, for the host link, for its reply."""
    browser = Client()
    if link:
        browser.cookies["invite"] = old_sign("link:" + code, key)
    if host:
        browser.cookies["host"] = old_sign("host:" + HOST, key)
    if family:
        browser.cookies["family"] = family.encode().hex() + "." + old_sign(f"family:{code}:{family}", key)
    return browser


@override_settings(INVITE_CODE=CODE, HOST_CODE=HOST, OLD_COOKIE_KEY=OLD_KEY)
class EarlierCookiesTest(AtAKnownTime):
    def setUp(self):
        super().setUp()
        self.event = a_supper()
        # A reply as the copy brings it in: no browser of this app sent it.
        self.birch = Reply.objects.create(event=self.event, household="Birch", household_key="birch", coming=True, headcount=2, names="Karl and Ute")

    def test_a_guest_of_the_app_before_gets_the_page_without_the_link(self):
        guest = old_browser()
        was = guest.cookies["invite"].value
        self.assertEqual(guest.get("/").status_code, 200)
        card = guest.get("/api/invite")
        self.assertEqual((card.status_code, card.json()["host"], card.json()["reply"]), (200, False, None))
        # The old cookie is left as it is: if the site goes back to the app before, the browser is known there.
        self.assertEqual(guest.cookies["invite"].value, was)

    def test_a_family_that_replied_opens_on_its_own_reply_and_can_change_it(self):
        family = old_browser(family="birch")
        self.assertEqual(family.get("/").status_code, 200)
        self.assertEqual(family.get("/api/invite").json()["reply"]["household"], "Birch")
        changed = send(family, {**YES, "headcount": 3})
        self.assertEqual((changed.status_code, Reply.objects.get(pk=self.birch.pk).headcount), (200, 3))
        self.assertIn("family", family.cookies)

    def test_the_family_cookie_takes_the_new_form_and_owns_no_reply_that_gets_its_name_after_a_delete(self):
        family = old_browser(family="birch")
        self.assertEqual(family.get("/").status_code, 200)
        self.assertEqual(family.get("/api/invite").json()["reply"]["household"], "Birch")
        host = a_host()
        self.assertTrue(send(host, {"key": "birch"}, "/api/host/delete").json()["deleted"])
        self.assertEqual(send(a_guest(), {**YES, "headcount": 7}).status_code, 200)
        self.assertEqual(family.get("/").status_code, 200)
        self.assertIsNone(family.get("/api/invite").json()["reply"])
        self.assertEqual(send(family, {**YES, "headcount": 9}).status_code, 409)
        self.assertEqual(Reply.objects.get().headcount, 7)

    def test_a_family_cookie_whose_reply_is_gone_owns_no_reply_that_gets_its_name_later(self):
        family = old_browser(family="birch")
        self.assertTrue(send(a_host(), {"key": "birch"}, "/api/host/delete").json()["deleted"])
        self.assertEqual(family.get("/").status_code, 200)
        self.assertEqual(send(a_guest(), {**YES, "headcount": 7}).status_code, 200)
        self.assertEqual(family.get("/").status_code, 200)
        self.assertIsNone(family.get("/api/invite").json()["reply"])
        self.assertEqual(send(family, {**YES, "headcount": 9}).status_code, 409)
        self.assertEqual(Reply.objects.get().headcount, 7)

    def test_a_family_cookie_left_beside_a_key_alone_cookie_owns_no_reply_that_gets_its_name_after_a_delete(self):
        # As the release before left a browser of the app before: its household-{pk} cookie holds the family key alone.
        family = old_browser(family="birch")
        holds(family, f"household-{self.event.pk}", "birch")
        self.assertTrue(send(a_host(), {"key": "birch"}, "/api/host/delete").json()["deleted"])
        self.assertEqual(family.get("/").status_code, 200)
        self.assertEqual(send(a_guest(), {**YES, "headcount": 7}).status_code, 200)
        self.assertEqual(family.get("/").status_code, 200)
        self.assertIsNone(family.get("/api/invite").json()["reply"])
        self.assertEqual(send(family, {**YES, "headcount": 9}).status_code, 409)
        self.assertEqual(Reply.objects.get().headcount, 7)

    def test_a_family_cookie_whose_reply_is_here_takes_the_row_when_the_key_alone_cookie_fits_no_reply(self):
        family = old_browser(family="birch")
        holds(family, f"household-{self.event.pk}", "oak")
        self.assertEqual(family.get("/").status_code, 200)
        self.assertEqual(family.get("/api/invite").json()["reply"]["household"], "Birch")
        self.assertTrue(send(a_host(), {"key": "birch"}, "/api/host/delete").json()["deleted"])
        self.assertEqual(send(a_guest(), {**YES, "headcount": 7}).status_code, 200)
        self.assertIsNone(family.get("/api/invite").json()["reply"])
        self.assertEqual(send(family, {**YES, "headcount": 9}).status_code, 409)
        self.assertEqual(Reply.objects.get().headcount, 7)

    def test_a_family_cookie_is_left_as_it_is_when_the_key_alone_cookie_fits_a_reply(self):
        family = old_browser(family="birch")
        holds(family, f"household-{self.event.pk}", "birch")
        was = family.cookies["family"].value
        self.assertEqual(family.get("/").status_code, 200)
        self.assertEqual(family.get("/api/invite").json()["reply"]["household"], "Birch")
        self.assertEqual(family.cookies["family"].value, was)

    def test_a_browser_that_did_not_send_the_reply_still_cannot_change_it(self):
        other = old_browser()
        other.get("/")
        self.assertEqual(send(other, {**YES, "headcount": 9}).status_code, 409)

    def test_the_host_of_the_app_before_is_the_host(self):
        host = old_browser(host=True)
        self.assertEqual(host.get("/").status_code, 200)
        self.assertEqual(host.get("/api/host").status_code, 403)
        self.assertEqual(host.get("/api/host/invitations").status_code, 200)
        send(host, {"id": self.event.pk}, "/api/host/select")
        self.assertEqual(host.get("/api/host").status_code, 200)
        # The old host cookie alone is the host too, as this app's own is.
        alone = old_browser(link=False, host=True)
        self.assertEqual(alone.get("/").status_code, 200)
        self.assertEqual((alone.get("/api/host/invitations").status_code, alone.get("/api/host").status_code), (200, 403))

    def test_a_host_who_leaves_host_mode_stays_out(self):
        host = old_browser(host=True)
        host.get("/")
        self.assertEqual(host.post("/api/host/leave", data="{}", content_type="application/json").status_code, 200)
        # The page opens for the guest that the host also is, and does not make a host of the browser again.
        self.assertEqual((host.get("/").status_code, host.get("/api/host").status_code), (200, 403))

    def test_the_cookies_are_given_once(self):
        family = old_browser(host=True, family="birch")
        self.assertEqual(sorted(family.get("/").cookies), ["hosting"])
        self.assertEqual(len(family.get("/").cookies), 0)
        send(family, {"id": self.event.pk}, "/api/host/select")
        self.assertEqual(sorted(family.get("/").cookies), [f"household-{self.event.pk}"])
        self.assertEqual(len(family.get("/").cookies), 0)

    def test_a_reply_sent_on_this_app_is_not_put_back_by_the_old_cookie(self):
        family = old_browser(family="birch")
        family.get("/")
        self.assertEqual(send(family, {**YES, "household": "Cedar", "dishes": ["rolls"]}).status_code, 200)
        family.get("/")
        self.assertEqual(family.get("/api/invite").json()["reply"]["household"], "Cedar")

    def test_a_cookie_that_the_app_before_did_not_make_opens_nothing(self):
        forged = {
            "another key": old_browser(host=True, family="birch", key="another-key"),
            "another code": old_browser(family="birch", code="another-code"),
            "no key at all": old_browser(host=True, family="birch", key=""),
        }
        cut = old_browser()
        cut.cookies["invite"] = cut.cookies["invite"].value[:-1]
        for what, browser in {**forged, "one character short": cut, "nothing": Client()}.items():
            page = browser.get("/")
            self.assertEqual((page.status_code, len(page.cookies)), (403, 0), what)
            self.assertEqual(browser.get("/api/invite").status_code, 403, what)

    def test_a_forged_family_cookie_names_no_reply(self):
        for forged in (b"birch".hex() + "." + old_sign("family:another-code:birch"), "zz." + old_sign(f"family:{CODE}:birch"), "ff." + old_sign(f"family:{CODE}:birch"), "birch", ""):
            guest = old_browser()
            guest.cookies["family"] = forged
            guest.get("/")
            self.assertIsNone(guest.get("/api/invite").json()["reply"], forged)
            self.assertEqual(send(guest, {**YES, "headcount": 9}).status_code, 409, forged)

    @override_settings(OLD_COOKIE_KEY="")
    def test_a_site_with_no_key_of_the_app_before_knows_no_old_cookie(self):
        # Also not one that is signed with an empty key.
        for browser in (old_browser(host=True, family="birch"), old_browser(host=True, family="birch", key="")):
            page = browser.get("/")
            self.assertEqual((page.status_code, len(page.cookies)), (403, 0))

    def test_a_guest_who_taps_the_link_again_keeps_the_reply(self):
        family = old_browser(link=False, family="birch")
        self.assertEqual(family.get("/").status_code, 403)
        self.assertEqual(family.get("/", {"k": CODE}).status_code, 200)
        self.assertEqual(family.get("/").status_code, 200)
        self.assertEqual(family.get("/api/invite").json()["reply"]["household"], "Birch")


class TheKeyOfTheAppBeforeTest(SimpleTestCase):
    def test_it_is_the_setting_that_the_app_before_used(self):
        self.assertEqual(env.read({"COOKIE_SECRET": " the-old-key "}, local=True)["OLD_COOKIE_KEY"], "the-old-key")
        # A site starts without it, and then knows no old cookie.
        self.assertEqual(env.read({}, local=True)["OLD_COOKIE_KEY"], "")
