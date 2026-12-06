"""A guest's own Your invitations: the invitations this browser opened by their links, and only those, each checked
against its guest code as it is now."""

import contextlib
import datetime
import io
import itertools
import json
import re

from django.http import HttpResponse
from django.test import Client, RequestFactory, override_settings

import access
from events.models import Event, Reply

from .test_access import CODE, LOCKED, AtAKnownTime, _signed_guest, a_supper
from .test_earlier_cookies import OLD_KEY, old_sign
from .test_host import HOST, a_host
from .test_replies import YES, send

WINTER = "winter-tea-code"
SPRING = "spring-picnic-code"
# Past Harvest Supper's last day, and before Winter Tea's.
HARVEST_IS_OVER = datetime.datetime(2031, 11, 1, 18, 0, tzinfo=datetime.UTC)
YOUR_INVITATIONS_LINK = '<a href="/invitations">Your invitations</a>'


def opens(browser: Client, code: str):
    return browser.get("/", {"k": code})


def listed(browser: Client) -> list[str]:
    """The names on this browser's Your invitations, newest first. None when the list is refused."""
    answer = browser.get("/api/invitations")
    return [row["name"] for row in answer.json()["invitations"]] if answer.status_code == 200 else None


def post(browser: Client, path: str, body: dict, **more):
    return browser.post(path, data=json.dumps(body), content_type="application/json", **more)


def shown_at_the_bare_address(browser: Client) -> str | None:
    """The invitation the bare address opens in this browser, by its name, or None."""
    answer = browser.get("/api/invite")
    return answer.json()["event"]["name"] if answer.status_code == 200 else None


def signed_opened(value: str, salt: str = access.OPENED_SALT) -> str:
    """An `invited` cookie as this app signs one, holding `value`."""
    response = HttpResponse()
    response.set_signed_cookie(access.OPENED_COOKIE, value, salt=salt, max_age=access.MAX_AGE)
    return response.cookies[access.OPENED_COOKIE].value


@override_settings(INVITE_CODE=CODE, HOST_CODE=HOST)
class YourInvitationsTest(AtAKnownTime):
    def setUp(self):
        super().setUp()
        self.harvest = a_supper()
        self.winter = a_supper(
            name="Winter Tea",
            starts_at=datetime.datetime(2031, 12, 24, 23, 0, tzinfo=datetime.UTC),
            reply_by=datetime.date(2031, 12, 1),
            last_day=datetime.date(2031, 12, 26),
            guest_code=WINTER,
            theme="christmas-santa",
        )
        self.browser = Client()

    # --- remembering ---

    def test_two_links_in_one_browser_both_open_later_with_no_code(self):
        opens(self.browser, CODE)
        opens(self.browser, WINTER)
        self.assertEqual(listed(self.browser), ["Winter Tea", "Harvest Supper"])
        self.assertEqual(shown_at_the_bare_address(self.browser), "Winter Tea")
        chosen = post(self.browser, "/api/invitations/open", {"id": self.harvest.pk})
        self.assertEqual(chosen.status_code, 200)
        self.assertEqual(shown_at_the_bare_address(self.browser), "Harvest Supper")
        self.assertEqual(listed(self.browser), ["Winter Tea", "Harvest Supper"])

    def test_a_link_opened_again_goes_to_the_top_once(self):
        opens(self.browser, CODE)
        opens(self.browser, WINTER)
        opens(self.browser, CODE)
        self.assertEqual(listed(self.browser), ["Harvest Supper", "Winter Tea"])

    def test_more_than_twenty_keeps_the_newest_twenty(self):
        for number in range(1, 23):
            a_supper(name=f"Supper {number}", guest_code=f"supper-code-{number}")
            opens(self.browser, f"supper-code-{number}")
        self.assertEqual(listed(self.browser), [f"Supper {number}" for number in range(22, 2, -1)])
        dropped = Event.objects.get(name="Supper 1")
        self.assertEqual(post(self.browser, "/api/invitations/open", {"id": dropped.pk}).status_code, 400)

    def test_the_invitation_open_before_this_list_existed_joins_it_at_its_next_visit(self):
        self.browser.cookies[access.COOKIE] = _signed_guest(f"{self.harvest.pk}:{access._mark(access.Who.GUEST, CODE)}")
        self.assertEqual(self.browser.get("/").status_code, 200)
        opens(self.browser, WINTER)
        self.assertEqual(listed(self.browser), ["Winter Tea", "Harvest Supper"])

    def test_a_guest_cookie_from_before_this_list_stays_when_another_invitations_link_opens(self):
        # Each form of guest cookie a browser kept from before the list, with no list: prod's (the mark alone), the one
        # that names the invitation, and the app before's. Another invitation's link, open or over, keeps it.
        mark = access._mark(access.Who.GUEST, CODE)
        forms = {
            "the mark alone": lambda browser: browser.cookies.__setitem__(access.COOKIE, _signed_guest(mark)),
            "its id and mark": lambda browser: browser.cookies.__setitem__(access.COOKIE, _signed_guest(f"{self.harvest.pk}:{mark}")),
            "the app before's": lambda browser: browser.cookies.__setitem__("invite", old_sign(f"link:{CODE}")),
        }
        a_supper(name="Autumn Fair", starts_at=datetime.datetime(2031, 5, 30, 23, 0, tzinfo=datetime.UTC), reply_by=datetime.date(2031, 5, 20), last_day=datetime.date(2031, 6, 1), guest_code=SPRING)
        for form, give in forms.items():
            for link, name in ((WINTER, "Winter Tea"), (SPRING, "Autumn Fair")):
                with self.subTest(form=form, link=name), override_settings(OLD_COOKIE_KEY=OLD_KEY):
                    Reply.objects.all().delete()
                    browser = Client()
                    opens(browser, CODE)
                    self.assertEqual(send(browser, YES).status_code, 200)
                    del browser.cookies[access.OPENED_COOKIE]
                    del browser.cookies[access.COOKIE]
                    give(browser)
                    page = opens(browser, link)
                    if link == SPRING:
                        self.assertContains(page, YOUR_INVITATIONS_LINK, status_code=410)
                    self.assertEqual(listed(browser), [name, "Harvest Supper"])
                    self.assertEqual(post(browser, "/api/invitations/open", {"id": self.harvest.pk}).status_code, 200)
                    self.assertEqual(browser.get("/api/invite").json()["reply"]["household"], "Birch")

    def test_a_link_moves_only_its_own_invitation_when_the_open_one_is_lower_on_the_list(self):
        a_supper(name="Spring Picnic", guest_code=SPRING)
        for code in (CODE, WINTER, SPRING):
            opens(self.browser, code)
        self.assertEqual(post(self.browser, "/api/invitations/open", {"id": self.harvest.pk}).status_code, 200)
        opens(self.browser, WINTER)
        self.assertEqual(listed(self.browser), ["Winter Tea", "Spring Picnic", "Harvest Supper"])

    def test_a_guest_cookie_that_opens_nothing_is_not_put_on_the_list_by_another_link(self):
        stale = access._mark(access.Who.GUEST, "an-old-code")
        for held in (_signed_guest(stale), _signed_guest(f"{self.harvest.pk}:{stale}"), _signed_guest(f"{self.harvest.pk + 99}:{access._mark(access.Who.GUEST, CODE)}")):
            with self.subTest(held=held):
                browser = Client()
                browser.cookies[access.COOKIE] = held
                opens(browser, WINTER)
                self.assertEqual(access.opened(self.request_of(browser)), [access.guest_entry(self.winter.pk, WINTER)])

    def test_a_hidden_invitations_guest_cookie_from_before_this_list_comes_back_with_it(self):
        self.browser.cookies[access.COOKIE] = _signed_guest(f"{self.harvest.pk}:{access._mark(access.Who.GUEST, CODE)}")
        Event.objects.filter(pk=self.harvest.pk).update(hidden_at=datetime.datetime(2031, 6, 1, tzinfo=datetime.UTC))
        opens(self.browser, WINTER)
        self.assertEqual(listed(self.browser), ["Winter Tea"])
        Event.objects.filter(pk=self.harvest.pk).update(hidden_at=None)
        self.assertEqual(listed(self.browser), ["Winter Tea", "Harvest Supper"])

    @staticmethod
    def request_of(browser: Client):
        request = RequestFactory().get("/")
        request.COOKIES = {name: morsel.value for name, morsel in browser.cookies.items()}
        return request

    def test_the_count_on_the_guests_page_is_the_invitations_on_the_list(self):
        opens(self.browser, CODE)
        self.assertEqual(self.browser.get("/api/invite").json()["opened"], 1)
        opens(self.browser, WINTER)
        self.assertEqual(self.browser.get("/api/invite").json()["opened"], 2)

    # --- checked each time ---

    def test_a_replaced_code_drops_its_invitation_and_opens_nothing(self):
        opens(self.browser, CODE)
        opens(self.browser, WINTER)
        Event.objects.filter(pk=self.harvest.pk).update(guest_code="a-new-harvest-code")
        self.assertEqual(listed(self.browser), ["Winter Tea"])
        refused = post(self.browser, "/api/invitations/open", {"id": self.harvest.pk})
        self.assertEqual(refused.status_code, 400)
        self.assertEqual(shown_at_the_bare_address(self.browser), "Winter Tea")

    def test_a_deleted_invitation_drops_out(self):
        opens(self.browser, CODE)
        opens(self.browser, WINTER)
        self.winter.delete()
        self.assertEqual(listed(self.browser), ["Harvest Supper"])

    def test_with_every_code_replaced_the_list_and_its_page_are_locked(self):
        opens(self.browser, CODE)
        Event.objects.update(guest_code=None)
        self.assertEqual(self.browser.get("/api/invitations").json(), {"error": LOCKED})
        self.assertEqual(self.browser.get("/invitations").status_code, 403)

    def test_a_forged_cookie_opens_nothing(self):
        mark = access._mark(access.Who.GUEST, WINTER)
        forged = {
            "not signed": f"{self.winter.pk}:{mark}",
            "signed as another cookie": signed_opened(f"{self.winter.pk}:{mark}", salt=access.SALT),
            "edited after it was signed": signed_opened(f"{self.harvest.pk}:{access._mark(access.Who.GUEST, CODE)}").replace(str(self.harvest.pk), str(self.winter.pk), 1),
            "a mark made from no code": signed_opened(f"{self.winter.pk}:guest:{'0' * 24}"),
            "the guest cookie's own value": _signed_guest(f"{self.winter.pk}:{mark}"),
        }
        for how, value in forged.items():
            with self.subTest(how):
                browser = Client()
                browser.cookies[access.OPENED_COOKIE] = value
                self.assertIsNone(listed(browser))
                self.assertEqual(browser.get("/").status_code, 403)
                self.assertEqual(post(browser, "/api/invitations/open", {"id": self.winter.pk}).status_code, 403)
                self.assertIsNone(shown_at_the_bare_address(browser))

    def test_one_bad_entry_refuses_the_whole_cookie(self):
        good = f"{self.harvest.pk}:{access._mark(access.Who.GUEST, CODE)}"
        self.browser.cookies[access.OPENED_COOKIE] = signed_opened(f"{good}|not-an-entry")
        self.assertIsNone(listed(self.browser))

    # --- the bare address ---

    def test_the_bare_address_with_no_cookie_is_locked_as_before(self):
        answer = self.browser.get("/")
        self.assertEqual(answer.status_code, 403)
        self.assertIn(LOCKED, answer.content.decode())
        self.assertEqual(self.browser.get("/invitations").status_code, 403)
        self.assertIsNone(listed(self.browser))

    def test_the_bare_address_shows_the_list_when_the_open_one_has_closed_its_link(self):
        opens(self.browser, CODE)
        opens(self.browser, WINTER)
        Event.objects.filter(pk=self.winter.pk).update(guest_code="a-new-winter-code")
        answer = self.browser.get("/")
        self.assertEqual((answer.status_code, answer["Location"]), (302, "/invitations"))
        page = self.browser.get("/invitations")
        self.assertEqual(page.status_code, 200)
        self.assertIn("<title>Your invitations</title>", page.content.decode())
        self.assertNotIn("data-occasion", page.content.decode())

    def test_a_browser_with_one_invitation_open_sees_it_at_the_bare_address(self):
        opens(self.browser, CODE)
        self.assertEqual(self.browser.get("/").status_code, 200)
        self.assertEqual(shown_at_the_bare_address(self.browser), "Harvest Supper")

    # --- what a tile says ---

    def test_each_tile_says_this_browsers_own_reply_and_nothing_of_another_household(self):
        spring = a_supper(name="Spring Picnic", guest_code=SPRING)
        other = Client()
        opens(other, WINTER)
        send(other, {**YES, "household": "Rowan", "headcount": 5})
        opens(other, CODE)
        send(other, {"coming": False, "household": "Rowan"})
        opens(self.browser, SPRING)
        opens(self.browser, WINTER)
        send(self.browser, {**YES, "headcount": 3, "dishes": ["rolls"]})
        opens(self.browser, CODE)
        send(self.browser, {"coming": False, "household": "Birch"})
        rows = self.browser.get("/api/invitations").json()["invitations"]
        self.assertEqual(
            [(row["name"], row["reply"]) for row in rows],
            [
                ("Harvest Supper", {"coming": False, "headcount": 0}),
                ("Winter Tea", {"coming": True, "headcount": 3}),
                ("Spring Picnic", None),
            ],
        )
        self.assertEqual(rows[1]["theme"], "christmas-santa")
        self.assertEqual(rows[0]["id"], self.harvest.pk)
        self.assertEqual(rows[2]["id"], spring.pk)
        said = json.dumps(rows)
        for private in (CODE, WINTER, SPRING, HOST, "Rowan", "Birch", "Karl", "?k=", "guest:"):
            self.assertNotIn(private, said)

    def test_an_invitation_that_is_over_is_shown_as_over(self):
        opens(self.browser, CODE)
        opens(self.browser, WINTER)
        self.at(datetime.datetime(2031, 11, 1, 18, 0, tzinfo=datetime.UTC))
        rows = self.browser.get("/api/invitations").json()["invitations"]
        self.assertEqual([(row["name"], row["over"]) for row in rows], [("Winter Tea", False), ("Harvest Supper", True)])

    # --- an invitation that is over ---

    def test_the_bare_address_goes_to_the_list_when_the_open_one_is_over_and_another_is_on_it(self):
        opens(self.browser, WINTER)
        opens(self.browser, CODE)
        self.at(HARVEST_IS_OVER)
        answer = self.browser.get("/")
        self.assertEqual((answer.status_code, answer["Location"]), (302, "/invitations"))
        self.assertEqual(listed(self.browser), ["Harvest Supper", "Winter Tea"])

    def test_a_tap_on_a_tile_that_is_over_shows_its_come_and_gone_page_and_a_plain_visit_still_goes_to_the_list(self):
        opens(self.browser, CODE)
        opens(self.browser, WINTER)
        self.at(HARVEST_IS_OVER)
        self.assertEqual(post(self.browser, "/api/invitations/open", {"id": self.harvest.pk}).status_code, 200)
        page = self.browser.get("/", {"from": "list"})
        self.assertContains(page, "<p>Harvest Supper has come and gone. Thank you for being part of it.</p>", status_code=410)
        self.assertContains(page, YOUR_INVITATIONS_LINK, status_code=410)
        answer = self.browser.get("/")
        self.assertEqual((answer.status_code, answer["Location"]), (302, "/invitations"))

    def test_from_the_list_shows_no_invitation_that_is_off_this_browsers_list(self):
        opens(self.browser, WINTER)
        # A guest cookie of Harvest Supper from before the list was kept: Harvest Supper is not on it.
        self.browser.cookies[access.COOKIE] = _signed_guest(f"{self.harvest.pk}:{access._mark(access.Who.GUEST, CODE)}")
        self.at(HARVEST_IS_OVER)
        answer = self.browser.get("/", {"from": "list"})
        self.assertEqual((answer.status_code, answer["Location"]), (302, "/invitations"))
        stranger = Client().get("/", {"from": "list"})
        self.assertContains(stranger, LOCKED, status_code=403)
        self.assertNotContains(stranger, "Harvest Supper", status_code=403)

    def test_the_one_invitation_over_is_still_come_and_gone_with_no_way_to_a_list_of_only_itself(self):
        opens(self.browser, CODE)
        self.at(HARVEST_IS_OVER)
        for page in (self.browser.get("/"), self.browser.get("/", {"from": "list"}), self.browser.get("/", {"k": CODE})):
            self.assertContains(page, "<p>Harvest Supper has come and gone. Thank you for being part of it.</p>", status_code=410)
            self.assertNotContains(page, "/invitations", status_code=410)

    def test_come_and_gone_by_its_link_shows_the_way_only_to_a_browser_with_a_list(self):
        self.at(HARVEST_IS_OVER)
        stranger = Client().get("/", {"k": CODE})
        self.assertContains(stranger, "Harvest Supper has come and gone", status_code=410)
        self.assertNotContains(stranger, "/invitations", status_code=410)
        opens(self.browser, WINTER)
        page = self.browser.get("/", {"k": CODE})
        self.assertContains(page, "Harvest Supper has come and gone", status_code=410)
        self.assertContains(page, YOUR_INVITATIONS_LINK, status_code=410)

    # --- what never shows ---

    def test_a_link_of_another_invitation_this_browser_did_not_open_is_never_listed(self):
        opens(self.browser, CODE)
        self.assertEqual(listed(self.browser), ["Harvest Supper"])
        refused = post(self.browser, "/api/invitations/open", {"id": self.winter.pk})
        self.assertEqual(refused.status_code, 400)
        self.assertEqual(shown_at_the_bare_address(self.browser), "Harvest Supper")

    def test_a_refused_open_leaves_one_line_that_names_no_invitation_and_no_code(self):
        opens(self.browser, CODE)
        with contextlib.redirect_stderr(io.StringIO()) as log:
            post(self.browser, "/api/invitations/open", {"id": self.winter.pk})
        self.assertEqual(log.getvalue(), "your invitations: open refused: not on the list\n")

    def test_a_host_link_adds_its_invitation_and_the_admin_link_adds_nothing(self):
        admin = a_host()
        self.assertIsNone(listed(admin))
        link = post(admin, "/api/host/host-link", {"id": self.winter.pk}).json()["link"]
        host_of_one = Client()
        host_of_one.get(link)
        self.assertEqual(host_of_one.get("/").status_code, 200)
        self.assertEqual(listed(host_of_one), ["Winter Tea"])
        opens(host_of_one, CODE)
        self.assertEqual(listed(host_of_one), ["Harvest Supper", "Winter Tea"])
        self.assertIsNone(listed(admin))

    def test_another_sites_page_can_neither_open_nor_remove(self):
        opens(self.browser, CODE)
        opens(self.browser, WINTER)
        elsewhere = {"HTTP_ORIGIN": "https://elsewhere.example"}
        self.assertEqual(post(self.browser, "/api/invitations/open", {"id": self.harvest.pk}, **elsewhere).status_code, 403)
        self.assertEqual(post(self.browser, "/api/invitations/remove", {"id": self.harvest.pk}, **elsewhere).status_code, 403)
        self.assertEqual(listed(self.browser), ["Winter Tea", "Harvest Supper"])
        self.assertEqual(shown_at_the_bare_address(self.browser), "Winter Tea")

    # --- forget ---

    def test_remove_takes_it_off_this_list_and_keeps_the_reply(self):
        opens(self.browser, CODE)
        send(self.browser, {**YES, "headcount": 2})
        opens(self.browser, WINTER)
        answer = post(self.browser, "/api/invitations/remove", {"id": self.harvest.pk})
        self.assertEqual(answer.status_code, 200)
        self.assertEqual([row["name"] for row in answer.json()["invitations"]], ["Winter Tea"])
        self.assertEqual(listed(self.browser), ["Winter Tea"])
        self.assertEqual(Reply.objects.filter(event=self.harvest, household="Birch").count(), 1)
        self.assertEqual(post(self.browser, "/api/invitations/open", {"id": self.harvest.pk}).status_code, 400)

    def test_removing_the_open_one_closes_it_in_this_browser(self):
        opens(self.browser, CODE)
        opens(self.browser, WINTER)
        post(self.browser, "/api/invitations/remove", {"id": self.winter.pk})
        self.assertIsNone(shown_at_the_bare_address(self.browser))
        self.assertEqual(self.browser.get("/").status_code, 302)
        self.assertEqual(listed(self.browser), ["Harvest Supper"])

    def test_removing_the_last_one_leaves_the_locked_page(self):
        opens(self.browser, CODE)
        answer = post(self.browser, "/api/invitations/remove", {"id": self.harvest.pk})
        self.assertEqual(answer.json(), {"invitations": []})
        self.assertEqual(self.browser.get("/").status_code, 403)
        self.assertIsNone(listed(self.browser))
        opens(self.browser, CODE)
        self.assertEqual(listed(self.browser), ["Harvest Supper"])


# A mark as `access._mark` makes one: what no page, row, or log line may hold.
A_MARK = re.compile(r"(host|guest):[0-9a-f]{24}")


def rows(browser: Client) -> list[tuple[str, bool]]:
    """Each tile of this browser's Your invitations: its name, and whether this browser hosts it."""
    return [(row["name"], row["hosted"]) for row in browser.get("/api/invitations").json()["invitations"]]


def hosting(browser: Client) -> str | None:
    """The invitation this browser is in host mode of, by its name, or None."""
    answer = browser.get("/api/invite")
    return answer.json()["event"]["name"] if answer.status_code == 200 and answer.json()["hosting"] else None


def tap(browser: Client, event: Event, **more):
    return post(browser, "/api/invitations/open", {"id": event.pk}, **more)


@override_settings(INVITE_CODE=CODE, HOST_CODE=HOST)
class HostedInvitationsTest(AtAKnownTime):
    """One browser hosts some invitations and is a guest of others: each is on its Your invitations, a tap away."""

    def setUp(self):
        super().setUp()
        self.harvest = a_supper()
        self.winter = a_supper(
            name="Winter Tea",
            starts_at=datetime.datetime(2031, 12, 24, 23, 0, tzinfo=datetime.UTC),
            reply_by=datetime.date(2031, 12, 1),
            last_day=datetime.date(2031, 12, 26),
            guest_code=WINTER,
            theme="christmas-santa",
        )
        self.spring = a_supper(name="Spring Picnic", guest_code=SPRING)
        self.admin = a_host()
        self.browser = Client()

    def host_link(self, event: Event) -> str:
        return post(self.admin, "/api/host/host-link", {"id": event.pk}).json()["link"]

    def hosts(self, browser: Client, event: Event):
        return browser.get(self.host_link(event))

    def new_host_link(self, event: Event):
        post(self.admin, "/api/host/host-link/new", {"id": event.pk})

    # --- a guest cannot reach host mode ---

    def test_a_guest_cannot_open_any_invitation_as_hosted(self):
        opens(self.browser, CODE)
        opens(self.browser, WINTER)
        self.assertEqual(rows(self.browser), [("Winter Tea", False), ("Harvest Supper", False)])
        for event in (self.harvest, self.winter):
            chosen = tap(self.browser, event)
            self.assertEqual(chosen.json(), {"opened": event.pk, "hosting": False})
            self.assertNotIn(access.HOST_OF_ONE_COOKIE, chosen.cookies)
            self.assertIsNone(hosting(self.browser))
        refused = tap(self.browser, self.spring)
        self.assertEqual(refused.status_code, 400)
        self.assertNotIn(access.HOST_OF_ONE_COOKIE, refused.cookies)

    def test_the_host_of_one_invitation_cannot_open_another_as_hosted(self):
        self.hosts(self.browser, self.winter)
        refused = tap(self.browser, self.harvest)
        self.assertEqual(refused.status_code, 400)
        self.assertNotIn(access.HOST_OF_ONE_COOKIE, refused.cookies)
        self.assertEqual(hosting(self.browser), "Winter Tea")

    def test_a_forged_or_edited_host_entry_opens_nothing(self):
        self.host_link(self.harvest)
        harvest_code = Event.objects.get(pk=self.harvest.pk).host_code
        forged = {
            "a mark made from no code": signed_opened(f"{self.harvest.pk}:host:{'0' * 24}"),
            "the admin's mark": signed_opened(f"{self.harvest.pk}:{access._mark(access.Who.ADMIN, HOST)}"),
            "its mark under another invitation": signed_opened(f"{self.winter.pk}:{access._mark(access.Who.ADMIN, harvest_code)}"),
            "a host mark as a guest's": signed_opened(f"{self.harvest.pk}:guest:{access._mark(access.Who.ADMIN, harvest_code)[5:]}"),
            "signed as the host cookie": signed_opened(f"{self.harvest.pk}:{access._mark(access.Who.ADMIN, harvest_code)}", salt=access.HOST_OF_ONE_SALT),
        }
        for how, value in forged.items():
            with self.subTest(how):
                browser = Client()
                browser.cookies[access.OPENED_COOKIE] = value
                self.assertIsNone(listed(browser))
                for event in (self.harvest, self.winter):
                    refused = tap(browser, event)
                    self.assertEqual(refused.status_code, 403)
                    self.assertNotIn(access.HOST_OF_ONE_COOKIE, refused.cookies)
                self.assertIsNone(hosting(browser))

    # --- a new host code ends it ---

    def test_a_new_host_code_drops_the_hosted_tile_refuses_its_tap_and_ends_host_mode(self):
        self.hosts(self.browser, self.harvest)
        opens(self.browser, WINTER)
        self.new_host_link(self.harvest)
        self.assertEqual(rows(self.browser), [("Winter Tea", False)])
        with contextlib.redirect_stderr(io.StringIO()) as log:
            refused = tap(self.browser, self.harvest)
        self.assertEqual(refused.status_code, 400)
        self.assertNotIn(access.HOST_OF_ONE_COOKIE, refused.cookies)
        self.assertEqual(log.getvalue(), "your invitations: open refused: not on the list\n")
        self.assertEqual(shown_at_the_bare_address(self.browser), "Winter Tea")
        self.assertIsNone(hosting(self.browser))

    def test_a_new_host_code_leaves_the_guest_tile_of_the_same_invitation(self):
        opens(self.browser, CODE)
        self.hosts(self.browser, self.harvest)
        opens(self.browser, WINTER)
        self.assertEqual(rows(self.browser), [("Winter Tea", False), ("Harvest Supper", True)])
        self.new_host_link(self.harvest)
        self.assertEqual(rows(self.browser), [("Winter Tea", False), ("Harvest Supper", False)])
        self.assertEqual(tap(self.browser, self.harvest).json(), {"opened": self.harvest.pk, "hosting": False})
        self.assertEqual(shown_at_the_bare_address(self.browser), "Harvest Supper")
        self.assertIsNone(hosting(self.browser))

    # --- what never shows ---

    def test_no_row_page_or_log_line_holds_a_code_a_link_or_a_mark(self):
        opens(self.browser, CODE)
        self.hosts(self.browser, self.harvest)
        self.hosts(self.browser, self.winter)
        opens(self.browser, SPRING)
        with contextlib.redirect_stderr(io.StringIO()) as log:
            said = [
                self.browser.get("/api/invitations").content.decode(),
                self.browser.get("/invitations").content.decode(),
                tap(self.browser, self.harvest).content.decode(),
                tap(Client(), self.harvest).content.decode(),
                post(self.browser, "/api/invitations/remove", {"id": self.winter.pk}).content.decode(),
            ]
        codes = [CODE, WINTER, SPRING, HOST, *Event.objects.exclude(host_code=None).values_list("host_code", flat=True)]
        for text in [*said, log.getvalue()]:
            for private in [*codes, "?k=", "?host="]:
                self.assertNotIn(private, text)
            self.assertIsNone(A_MARK.search(text), text)

    def test_another_sites_page_cannot_open_a_hosted_tile(self):
        self.hosts(self.browser, self.harvest)
        opens(self.browser, WINTER)
        refused = tap(self.browser, self.harvest, HTTP_ORIGIN="https://elsewhere.example")
        self.assertEqual(refused.status_code, 403)
        self.assertNotIn(access.HOST_OF_ONE_COOKIE, refused.cookies)
        self.assertEqual(shown_at_the_bare_address(self.browser), "Winter Tea")

    # --- the developer's case: one browser hosts one, and is a guest of two ---

    def test_a_host_link_and_two_guest_links_in_each_order_are_all_listed_and_each_opens(self):
        steps = {"host Harvest": lambda browser: self.hosts(browser, self.harvest), "guest Winter": lambda browser: opens(browser, WINTER), "guest Spring": lambda browser: opens(browser, SPRING)}
        names = {"host Harvest": "Harvest Supper", "guest Winter": "Winter Tea", "guest Spring": "Spring Picnic"}
        for order in itertools.permutations(steps):
            with self.subTest(order):
                browser = Client()
                for step in order:
                    steps[step](browser)
                self.assertEqual(rows(browser), [(names[step], step == "host Harvest") for step in reversed(order)])
                self.assertEqual(tap(browser, self.winter).json(), {"opened": self.winter.pk, "hosting": False})
                self.assertEqual((shown_at_the_bare_address(browser), hosting(browser)), ("Winter Tea", None))
                self.assertEqual(tap(browser, self.harvest).json(), {"opened": self.harvest.pk, "hosting": True})
                self.assertEqual(hosting(browser), "Harvest Supper")
                self.assertEqual(tap(browser, self.spring).json(), {"opened": self.spring.pk, "hosting": False})
                self.assertEqual((shown_at_the_bare_address(browser), hosting(browser)), ("Spring Picnic", None))
                self.assertEqual(sorted(rows(browser)), [("Harvest Supper", True), ("Spring Picnic", False), ("Winter Tea", False)])

    def test_a_guest_link_of_another_invitation_puts_host_mode_away(self):
        self.hosts(self.browser, self.harvest)
        opens(self.browser, WINTER)
        self.assertEqual((shown_at_the_bare_address(self.browser), hosting(self.browser)), ("Winter Tea", None))
        self.assertEqual(rows(self.browser), [("Winter Tea", False), ("Harvest Supper", True)])

    def test_a_guest_link_of_the_same_invitation_keeps_host_mode(self):
        self.hosts(self.browser, self.harvest)
        opens(self.browser, CODE)
        self.assertEqual(hosting(self.browser), "Harvest Supper")
        self.assertEqual(rows(self.browser), [("Harvest Supper", True)])

    # --- a guest link does the same whether its invitation is open or over ---

    def test_a_guest_link_of_another_invitation_that_is_over_puts_host_mode_away(self):
        self.hosts(self.browser, self.winter)
        self.at(HARVEST_IS_OVER)
        page = opens(self.browser, CODE)
        self.assertContains(page, "Harvest Supper has come and gone", status_code=410)
        self.assertContains(page, YOUR_INVITATIONS_LINK, status_code=410)
        self.assertIsNone(hosting(self.browser))
        self.assertEqual(rows(self.browser), [("Harvest Supper", False), ("Winter Tea", True)])
        # The open invitation is over and the list holds another: the bare address gives way to the list, not to host mode.
        answer = self.browser.get("/")
        self.assertEqual((answer.status_code, answer["Location"]), (302, "/invitations"))
        self.assertEqual(tap(self.browser, self.winter).json()["hosting"], True)
        self.assertEqual(hosting(self.browser), "Winter Tea")

    def test_a_guest_link_of_the_same_invitation_that_is_over_keeps_host_mode(self):
        self.hosts(self.browser, self.harvest)
        self.at(HARVEST_IS_OVER)
        self.assertContains(opens(self.browser, CODE), "Harvest Supper has come and gone", status_code=410)
        self.assertEqual(hosting(self.browser), "Harvest Supper")
        self.assertEqual(rows(self.browser), [("Harvest Supper", True)])

    def test_a_guest_link_that_is_over_keeps_the_admins_host_mode(self):
        self.at(HARVEST_IS_OVER)
        page = opens(self.admin, CODE)
        self.assertContains(page, "Harvest Supper has come and gone", status_code=410)
        self.assertNotIn(access.HOST_COOKIE, page.cookies)
        self.assertNotIn(access.HOST_OF_ONE_COOKIE, page.cookies)
        self.assertEqual(self.admin.get("/api/host").status_code, 200)

    def test_a_strangers_guest_link_that_is_over_is_remembered_as_an_open_ones_is(self):
        self.at(HARVEST_IS_OVER)
        self.assertContains(opens(self.browser, CODE), "Harvest Supper has come and gone", status_code=410)
        self.assertEqual(rows(self.browser), [("Harvest Supper", False)])
        # With no list of others, the bare address shows its come-and-gone page again, and never its guest page.
        self.assertContains(self.browser.get("/"), "Harvest Supper has come and gone", status_code=410)
        self.assertIsNone(shown_at_the_bare_address(self.browser))

    def test_two_hosted_invitations_and_a_guest_one_each_open_from_the_list(self):
        self.hosts(self.browser, self.harvest)
        opens(self.browser, SPRING)
        self.hosts(self.browser, self.winter)
        self.assertEqual(rows(self.browser), [("Winter Tea", True), ("Spring Picnic", False), ("Harvest Supper", True)])
        self.assertEqual(hosting(self.browser), "Winter Tea")
        self.assertEqual(tap(self.browser, self.harvest).json()["hosting"], True)
        self.assertEqual(hosting(self.browser), "Harvest Supper")
        self.assertEqual(rows(self.browser), [("Winter Tea", True), ("Spring Picnic", False), ("Harvest Supper", True)])
        self.assertEqual(tap(self.browser, self.winter).json()["hosting"], True)
        self.assertEqual(hosting(self.browser), "Winter Tea")

    def test_a_hosted_tile_that_is_over_still_opens_host_mode(self):
        self.hosts(self.browser, self.harvest)
        opens(self.browser, WINTER)
        self.at(HARVEST_IS_OVER)
        self.assertEqual([(row["name"], row["over"], row["hosted"]) for row in self.browser.get("/api/invitations").json()["invitations"]], [("Winter Tea", False, False), ("Harvest Supper", True, True)])
        self.assertEqual(tap(self.browser, self.harvest).json()["hosting"], True)
        self.assertEqual(hosting(self.browser), "Harvest Supper")

    def test_a_hosted_tile_holds_no_reply(self):
        opens(self.browser, CODE)
        send(self.browser, {**YES, "headcount": 2})
        self.hosts(self.browser, self.harvest)
        self.assertEqual([(row["hosted"], row["reply"]) for row in self.browser.get("/api/invitations").json()["invitations"]], [(True, None)])

    # --- a host cookie from before the list held host links ---

    def test_host_mode_from_before_joins_the_list_at_its_next_visit(self):
        self.browser.cookies[access.HOST_OF_ONE_COOKIE] = self.hosts(Client(), self.harvest).cookies[access.HOST_OF_ONE_COOKIE].value
        opens(self.browser, CODE)
        self.assertEqual(rows(self.browser), [("Harvest Supper", False)])
        self.assertEqual(self.browser.get("/").status_code, 200)
        self.assertEqual(rows(self.browser), [("Harvest Supper", True)])

    def test_a_host_link_puts_away_host_mode_from_before_of_another_invitation(self):
        self.browser.cookies[access.HOST_OF_ONE_COOKIE] = self.hosts(Client(), self.winter).cookies[access.HOST_OF_ONE_COOKIE].value
        self.hosts(self.browser, self.harvest)
        self.assertEqual(rows(self.browser), [("Harvest Supper", True), ("Winter Tea", True)])
        self.assertEqual(hosting(self.browser), "Harvest Supper")

    # --- the way in ---

    def test_the_count_holds_hosted_invitations_and_is_0_for_the_admin(self):
        self.hosts(self.browser, self.harvest)
        self.assertEqual(self.browser.get("/api/invite").json()["opened"], 1)
        opens(self.browser, WINTER)
        self.assertEqual(self.browser.get("/api/invite").json()["opened"], 2)
        tap(self.browser, self.harvest)
        self.assertEqual(self.browser.get("/api/invite").json()["opened"], 2)
        self.assertEqual(self.admin.get("/api/invite").json()["opened"], 0)

    def test_the_bare_address_goes_to_the_list_when_only_a_hosted_one_is_listed(self):
        self.hosts(self.browser, self.harvest)
        self.browser.cookies[access.HOST_OF_ONE_COOKIE] = ""
        answer = self.browser.get("/")
        self.assertEqual((answer.status_code, answer["Location"]), (302, "/invitations"))
        self.assertEqual(self.browser.get("/invitations").status_code, 200)

    def test_come_and_gone_links_to_the_list_when_a_hosted_one_is_on_it(self):
        self.hosts(self.browser, self.winter)
        self.at(HARVEST_IS_OVER)
        page = self.browser.get("/", {"k": CODE})
        self.assertContains(page, "Harvest Supper has come and gone", status_code=410)
        self.assertContains(page, YOUR_INVITATIONS_LINK, status_code=410)

    def test_the_admin_goes_from_the_list_page_to_the_bare_address_and_has_no_list(self):
        self.hosts(self.admin, self.harvest)
        opens(self.admin, WINTER)
        answer = self.admin.get("/invitations")
        self.assertEqual((answer.status_code, answer["Location"]), (302, "/"))
        self.assertEqual(self.admin.get("/api/invitations").json(), {"error": LOCKED})
        self.assertEqual(tap(self.admin, self.winter).status_code, 403)

    # --- the ways out ---

    def test_remove_of_a_hosted_tile_ends_its_host_mode_and_keeps_its_replies(self):
        opens(self.browser, CODE)
        send(self.browser, {**YES, "headcount": 2})
        opens(self.browser, WINTER)
        self.hosts(self.browser, self.harvest)
        answer = post(self.browser, "/api/invitations/remove", {"id": self.harvest.pk})
        self.assertEqual([(row["name"], row["hosted"]) for row in answer.json()["invitations"]], [("Winter Tea", False)])
        self.assertEqual(answer.cookies[access.HOST_OF_ONE_COOKIE].value, "")
        self.assertIsNone(hosting(self.browser))
        self.assertEqual(rows(self.browser), [("Winter Tea", False)])
        self.assertEqual(Reply.objects.filter(event=self.harvest, household="Birch").count(), 1)
        self.assertEqual(tap(self.browser, self.harvest).status_code, 400)
        self.hosts(self.browser, self.harvest)
        self.assertEqual(hosting(self.browser), "Harvest Supper")

    def test_remove_of_a_guest_tile_in_host_mode_forgets_its_guest_cookie_and_keeps_host_mode(self):
        opens(self.browser, WINTER)
        self.hosts(self.browser, self.harvest)
        answer = post(self.browser, "/api/invitations/remove", {"id": self.winter.pk})
        self.assertEqual(answer.cookies[access.COOKIE].value, "")
        self.assertEqual(hosting(self.browser), "Harvest Supper")
        self.assertEqual(rows(self.browser), [("Harvest Supper", True)])

    def test_see_it_as_a_guest_takes_off_the_host_entry_and_keeps_the_guest_one(self):
        opens(self.browser, CODE)
        opens(self.browser, WINTER)
        self.hosts(self.browser, self.harvest)
        left = post(self.browser, "/api/host/leave", {}, HTTP_X_HOSTING_EVENT=str(self.harvest.pk))
        self.assertEqual(left.status_code, 200)
        self.assertEqual(rows(self.browser), [("Winter Tea", False), ("Harvest Supper", False)])
        self.assertIsNone(hosting(self.browser))
