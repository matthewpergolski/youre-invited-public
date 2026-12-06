"""A browser's reply cookie names the reply's row: a reply the host deleted is owned by no browser, also when a new
household gets its name or its "Guest" number."""

from django.http import HttpResponse
from django.test import Client, override_settings

from events.models import Event, Reply

from .test_access import CODE, AtAKnownTime, a_supper
from .test_host import HOST, a_host
from .test_replies import YES, a_guest, send

NO_NAME = {**YES, "household": None}


def mine(browser: Client) -> dict | None:
    return browser.get("/api/invite").json()["reply"]


def my_seats(browser: Client) -> list[str]:
    return [seat["household"] for seat in browser.get("/api/invite").json()["table"] if seat["yours"]]


def holds(browser: Client, name: str, value: str) -> None:
    """A reply cookie of a form this app gave before, signed as this app signs it."""
    made = HttpResponse()
    made.set_signed_cookie(name, value, salt="access.household")
    browser.cookies[name] = made.cookies[name].value


@override_settings(INVITE_CODE=CODE, HOST_CODE=HOST)
class ReplyCookieTest(AtAKnownTime):
    def setUp(self):
        super().setUp()
        self.event = a_supper()
        self.host = a_host()

    def ask(self, change: str, on: bool) -> None:
        self.assertEqual(send(self.host, {"change": change, "key": "household", "on": on}, "/api/host/questions").status_code, 200)

    def delete(self, household: str) -> None:
        key = next(row["key"] for row in self.host.get("/api/host").json()["households"] if row["household"] == household)
        self.assertTrue(send(self.host, {"key": key}, "/api/host/delete").json()["deleted"])

    def test_a_deleted_guest_number_given_again_is_not_the_old_browsers(self):
        self.ask("ask", on=False)
        send(a_guest(), NO_NAME)
        old = a_guest()
        self.assertEqual(send(old, {**NO_NAME, "dishes": ["rolls"]}).json()["reply"]["household"], "Guest 2")
        self.delete("Guest 2")
        new = a_guest()
        self.assertEqual(send(new, {**NO_NAME, "headcount": 4, "dishes": ["rolls"]}).json()["reply"]["household"], "Guest 2")
        self.assertIsNone(mine(old))
        self.assertEqual(my_seats(old), [])
        self.assertEqual(send(old, {"answers": {}}, "/api/answers").status_code, 409)
        self.assertEqual(send(old, {**NO_NAME, "headcount": 9, "dishes": ["dessert"]}).json()["reply"]["household"], "Guest 3")
        self.assertEqual(Reply.objects.get(household="Guest 2").headcount, 4)
        self.assertEqual((mine(new)["headcount"], my_seats(new)), (4, ["Guest 2"]))

    def test_a_deleted_family_name_replied_again_is_not_the_old_browsers(self):
        old = a_guest()
        send(old, YES)
        self.delete("Birch")
        new = a_guest()
        self.assertEqual(send(new, {**YES, "headcount": 5, "names": "Tom and Ann"}).status_code, 200)
        self.assertIsNone(mine(old))
        self.assertEqual(my_seats(old), [])
        self.assertIsNone(old.get("/api/invitations").json()["invitations"][0]["reply"])
        self.assertEqual(send(old, {**YES, "headcount": 9}).status_code, 409)
        self.assertEqual(send(old, {"answers": {}}, "/api/answers").status_code, 409)
        self.assertEqual((Reply.objects.get().headcount, Reply.objects.get().names), (5, "Tom and Ann"))
        self.assertEqual(new.get("/api/invitations").json()["invitations"][0]["reply"], {"coming": True, "headcount": 5})

    def test_a_reply_with_no_name_that_takes_a_name_stays_this_browsers(self):
        self.ask("require", on=False)
        guest = a_guest()
        self.assertEqual(send(guest, NO_NAME).json()["reply"]["household"], "Guest")
        self.assertEqual(send(guest, YES).json()["reply"]["household"], "Birch")
        self.assertEqual(send(guest, {**YES, "headcount": 6}).status_code, 200)
        self.assertEqual((Reply.objects.get().household, Reply.objects.get().headcount), ("Birch", 6))
        self.assertEqual(mine(guest)["headcount"], 6)

    def upgraded_on_the_next_visit(self, old: Client) -> None:
        """An old cookie owns the reply it names today. After the next visit, with no reply sent, that browser owns that
        reply's row alone."""
        self.assertEqual(mine(old)["household"], "Birch")
        self.assertEqual(old.get("/").status_code, 200)
        self.assertEqual(mine(old)["household"], "Birch")
        self.delete("Birch")
        send(a_guest(), {**YES, "headcount": 7})
        self.assertIsNone(mine(old))
        self.assertEqual(send(old, {**YES, "headcount": 9}).status_code, 409)
        self.assertEqual(Reply.objects.get().headcount, 7)

    def test_a_cookie_that_holds_the_key_alone_takes_the_new_form_at_the_next_visit(self):
        send(a_guest(), YES)
        old = a_guest()
        holds(old, f"household-{self.event.pk}", "birch")
        self.upgraded_on_the_next_visit(old)

    def test_the_one_cookie_of_the_release_before_takes_the_new_form_at_the_next_visit(self):
        send(a_guest(), YES)
        old = a_guest()
        holds(old, "household", f"{self.event.pk}:birch")
        self.upgraded_on_the_next_visit(old)

    def forgotten_at_the_next_visit(self, old: Client) -> None:
        """An old cookie whose reply is deleted fits no reply at the next visit, so it owns no reply that later gets its key."""
        self.delete("Birch")
        self.assertEqual(old.get("/").status_code, 200)
        self.assertEqual(send(a_guest(), {**YES, "headcount": 7}).status_code, 200)
        self.assertEqual(old.get("/").status_code, 200)
        self.assertIsNone(mine(old))
        self.assertEqual(send(old, {**YES, "headcount": 9}).status_code, 409)
        self.assertEqual(Reply.objects.get().headcount, 7)

    def test_a_cookie_that_holds_the_key_alone_and_fits_no_reply_is_forgotten_at_the_next_visit(self):
        send(a_guest(), YES)
        old = a_guest()
        holds(old, f"household-{self.event.pk}", "birch")
        self.forgotten_at_the_next_visit(old)

    def test_the_one_cookie_of_the_release_before_that_fits_no_reply_is_forgotten_at_the_next_visit(self):
        send(a_guest(), YES)
        old = a_guest()
        holds(old, "household", f"{self.event.pk}:birch")
        self.forgotten_at_the_next_visit(old)

    def test_an_old_cookie_that_has_not_visited_since_cannot_tell_a_reused_key_from_its_own(self):
        # Accepted in the spec, as before this fix: such a cookie names a key alone.
        send(a_guest(), YES)
        old = a_guest()
        holds(old, f"household-{self.event.pk}", "birch")
        self.delete("Birch")
        send(a_guest(), {**YES, "headcount": 7})
        self.assertEqual(mine(old)["headcount"], 7)

    def test_a_cookie_of_the_new_form_from_another_invitation_owns_nothing_here(self):
        winter = a_supper(name="Winter Tea", guest_code="winter-tea-code")
        guest = a_guest()
        send(guest, YES)
        here = Event.objects.get(name="Harvest Supper")
        guest.get("/", {"k": "winter-tea-code"})
        Reply.objects.create(event=winter, household="Birch", household_key="birch", coming=True, headcount=9)
        guest.cookies[f"household-{winter.pk}"] = guest.cookies[f"household-{here.pk}"].value
        self.assertIsNone(mine(guest))

    def test_the_one_cookie_that_names_another_reply_here_is_kept_when_the_key_alone_cookie_fits_no_reply(self):
        send(a_guest(), YES)
        send(a_guest(), {**YES, "household": "Oak", "dishes": ["rolls"]})
        old = a_guest()
        holds(old, "household", f"{self.event.pk}:birch")
        holds(old, f"household-{self.event.pk}", "oak")
        self.delete("Oak")
        self.assertEqual(old.get("/").status_code, 200)
        self.assertEqual(send(old, {**YES, "headcount": 6}).status_code, 200)
        self.assertEqual(Reply.objects.get(household="Birch").headcount, 6)

    def test_the_one_cookie_that_names_another_invitation_is_kept_at_a_visit_here(self):
        winter = a_supper(name="Winter Tea", guest_code="winter-tea-code")
        Reply.objects.create(event=winter, household="Birch", household_key="birch", coming=True, headcount=9)
        guest = a_guest()
        holds(guest, "household", f"{winter.pk}:birch")
        self.assertEqual(guest.get("/").status_code, 200)
        guest.get("/", {"k": "winter-tea-code"})
        self.assertEqual(mine(guest)["headcount"], 9)
