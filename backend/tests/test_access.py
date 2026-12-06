"""Who may open what: the guest link, the cookie it leaves, and the locked page."""

import datetime
import importlib
import tempfile
from pathlib import Path
from unittest import mock

from django.apps import apps
from django.conf import settings
from django.core.management import call_command
from django.db import DataError, connection, transaction
from django.db.migrations.executor import MigrationExecutor
from django.http import HttpResponse
from django.test import RequestFactory, TestCase, TransactionTestCase, override_settings

import access
from events import pages
from events.models import Dish, Event

stamp_guest_code = importlib.import_module("events.migrations.0012_the_events_guest_code").stamp_guest_code

CODE = "made-up-guest-code"
LOCKED = "This invitation opens from its link."
# The page of a link whose code opens no invitation now (spec 2026-11-24-hide-and-delete, item 8).
OPENS_NOTHING = "This link does not open an invitation now. It may be closed, or part of the link may be missing. Open the link from the host's message again, or ask the host for yours."
# The page of a browser with no link: the one step a guest takes (UX review 2026-11-25, item 17).
LOCKED_PAGE = f"{LOCKED} Open the host's message and tap the link again. If it still does not open, ask the host for yours."
# The moment the tests happen at: a summer afternoon, months before the made-up event.
NOW = datetime.datetime(2031, 6, 15, 18, 0, tzinfo=datetime.UTC)


class AtAKnownTime(TestCase):
    """The tests set the clock, so that none of them depends on the hour it is run at."""

    def setUp(self):
        self.at(NOW)

    def at(self, moment):
        patch = mock.patch("events.invitation.now", return_value=moment)
        patch.start()
        self.addCleanup(patch.stop)


def an_event(**change):
    """A made-up event that is open at NOW.

    Its guest code is the site setting, when that setting is set. A second event in one test passes another
    code, or None.
    """
    fields = {
        "name": "Harvest Supper",
        "starts_at": datetime.datetime(2031, 10, 3, 23, 0, tzinfo=datetime.UTC),
        "time_zone": "America/Chicago",
        "place_line": "At the Alder home in Maple Grove.",
        "host_name": "Ann Alder",
        "host_household": "Alder",
        "reply_by": datetime.date(2031, 9, 20),
        "last_day": datetime.date(2031, 10, 4),
    }
    if "guest_code" not in change:
        fields["guest_code"] = settings.INVITE_CODE or None
    return Event.objects.create(**{**fields, **change})


# The made-up event's menu: the key, the label, and what kind of dish it is.
MENU = (
    ("roast chicken", "Roast chicken", "host"),
    ("gravy", "Gravy", "host"),
    ("mashed potatoes", "Mashed potatoes", ""),
    ("salad", "Salad", ""),
    ("rolls", "Rolls and butter", ""),
    ("pumpkin pie", "Pumpkin pie", ""),
    ("dessert", "Another dessert", "shared"),
    ("drinks", "Drinks", "shared"),
)


def _signed_guest(value: str) -> str:
    """A guest cookie as this app signs one, holding `value` and nothing else."""
    response = HttpResponse()
    response.set_signed_cookie(access.COOKIE, value, salt=access.SALT, max_age=access.MAX_AGE, httponly=True, samesite="Lax", path="/")
    return response.cookies[access.COOKIE].value


def _proof(client):
    """The guest proof in this browser, or None."""
    request = RequestFactory().get("/")
    morsel = client.cookies.get(access.COOKIE)
    if morsel is None:
        return None
    request.COOKIES[access.COOKIE] = morsel.value
    return access.guest_proof(request)


def a_supper(**change):
    """The made-up event with its menu: two dishes of the host's, four for one household each, two that several may bring."""
    event = an_event(**change)
    Dish.objects.bulk_create(Dish(event=event, key=key, label=label, host=kind == "host", shared=kind == "shared", place=place) for place, (key, label, kind) in enumerate(MENU))
    return event


@override_settings(INVITE_CODE=CODE)
class GuestLinkTest(AtAKnownTime):
    def setUp(self):
        super().setUp()
        an_event()

    def test_the_guest_link_opens_the_page_and_leaves_no_code_in_the_address(self):
        first = self.client.get("/", {"k": CODE})
        self.assertEqual(first.status_code, 200)
        self.assertContains(first, 'location.replace("/")')
        self.assertNotContains(first, CODE)
        page = self.client.get("/")
        self.assertEqual(page.status_code, 200)
        self.assertContains(page, 'id="root"')
        self.assertNotContains(page, CODE)

    def test_the_page_sets_its_look_in_the_head_before_anything_is_drawn(self):
        self.client.get("/", {"k": CODE})
        page = self.client.get("/").content.decode()
        head = page[: page.index("</head>")]
        # The saved choice, or else the device's own setting; before the page's own files, and inside the head.
        self.assertIn('localStorage.getItem("look")', head)
        self.assertIn("prefers-color-scheme: dark", head)
        self.assertLess(head.index('localStorage.getItem("look")'), head.index("</title>") + 400)
        # The locked page follows the device with no script: it has no script at all.
        self.assertNotIn("<script", self.client_class().get("/").content.decode())

    def test_the_house_photo_is_behind_the_link(self):
        # A stranger gets the locked answer, not the picture.
        stranger = self.client_class().get("/api/photo")
        self.assertEqual((stranger.status_code, stranger["Content-Type"].split(";")[0]), (403, "text/html"))
        self.assertNotIn(b"JFIF", stranger.content)
        self.client.get("/", {"k": CODE})
        photo = self.client.get("/api/photo")
        self.assertEqual((photo.status_code, photo["Content-Type"]), (200, "image/jpeg"))
        self.assertEqual(photo.content[:3], b"\xff\xd8\xff")
        # Kept by nobody: a browser that has lost the link must not still have the photo in its own cache.
        self.assertEqual(photo["Cache-Control"], "no-store")
        # The same browser after the link is gone (a new code, or the last day is past): the locked answer.
        self.client.cookies.clear()
        self.assertEqual(self.client.get("/api/photo").status_code, 403)

    def test_the_flights_pictures_are_behind_the_link_and_kept_by_no_cache(self):
        every = ["/api/earth.jpg"] + [f"/api/map/{size}/{level}.jpg" for size in "sml" for level in (0, 2, 4, 6, 8, 10, 12, 14)]
        self.assertEqual(len(every), 25)
        # A stranger gets the locked answer for each, also for a name that is no picture's.
        stranger = self.client_class()
        for path in (*every, "/api/map/x/0.jpg", "/api/map/m/1.jpg"):
            self.assertEqual(stranger.get(path).status_code, 403, path)
        self.client.get("/", {"k": CODE})
        for path in every:
            picture = self.client.get(path)
            self.assertEqual((picture.status_code, picture["Content-Type"], picture["Cache-Control"], picture.content[:3]), (200, "image/jpeg", "no-store", b"\xff\xd8\xff"), path)
        # A size or a level that the flight does not have is not found. No name reaches the folder but these.
        for path in ("/api/map/x/0.jpg", "/api/map/m/1.jpg", "/api/map/m/16.jpg", "/api/map/../0.jpg", "/api/map/m/0.png"):
            self.assertEqual(self.client.get(path).status_code, 404, path)

    def test_a_picture_that_the_site_does_not_have_is_not_found(self):
        with tempfile.TemporaryDirectory() as empty, mock.patch.object(pages, "PICTURES", Path(empty)):
            # A stranger still gets the locked answer: nothing is learned about what the site has.
            self.assertEqual(self.client_class().get("/api/earth.jpg").status_code, 403)
            self.client.get("/", {"k": CODE})
            for path in ("/api/earth.jpg", "/api/photo", "/api/map/m/8.jpg"):
                self.assertEqual(self.client.get(path).status_code, 404, path)

    def test_without_the_link_the_page_is_locked(self):
        page = self.client.get("/")
        self.assertEqual(page.status_code, 403)
        self.assertContains(page, f"<p>{LOCKED_PAGE}</p>", status_code=403)
        self.assertNotContains(page, 'id="root"', status_code=403)

    def test_a_wrong_code_is_locked_and_leaves_no_cookie(self):
        for wrong in ("nope", CODE + "x", CODE[:-1], "", CODE.upper()):
            page = self.client.get("/", {"k": wrong})
            self.assertEqual(page.status_code, 403, wrong)
            self.assertEqual(len(page.cookies), 0, wrong)
        self.assertEqual(self.client.get("/").status_code, 403)

    def test_a_guest_code_with_a_control_character_is_an_unknown_code(self):
        for wrong in ("a\x00b", CODE + "\x00", CODE[:5] + "\x00" + CODE[5:], "\x00", CODE + "\x1f", "\x7f"):
            page = self.client_class().get("/", {"k": wrong})
            self.assertContains(page, OPENS_NOTHING, status_code=403)
            self.assertEqual(len(page.cookies), 0)

    def test_a_wrong_code_leaves_a_cookie_the_browser_already_holds(self):
        self.client.get("/", {"k": CODE})
        denied = self.client.get("/", {"k": "nope"})
        self.assertEqual(denied.status_code, 403)
        self.assertEqual(len(denied.cookies), 0)
        self.assertEqual(self.client.get("/api/invite").json()["event"]["name"], "Harvest Supper")

    def test_two_open_events_stay_apart(self):
        an_event(name="Winter Tea", starts_at=datetime.datetime(2031, 12, 14, 21, 0, tzinfo=datetime.UTC), last_day=datetime.date(2031, 12, 15), guest_code="winter-tea-code")
        self.client.get("/", {"k": CODE})
        self.assertEqual(self.client.get("/api/invite").json()["event"]["name"], "Harvest Supper")
        kept = _proof(self.client)
        self.assertEqual(kept.pk, Event.objects.get(name="Harvest Supper").pk)
        other = self.client_class()
        self.assertEqual(other.get("/", {"k": "winter-tea-code"}).status_code, 200)
        self.assertEqual(other.get("/api/invite").json()["event"]["name"], "Winter Tea")
        # The first browser is still on its own event.
        self.assertEqual(self.client.get("/api/invite").json()["event"]["name"], "Harvest Supper")
        self.assertEqual(self.client.get("/", {"k": "winter-tea-code"}).status_code, 200)
        self.assertEqual(self.client.get("/api/invite").json()["event"]["name"], "Winter Tea")

    def test_a_cookie_that_names_another_event_or_a_missing_one_opens_nothing(self):
        winter = an_event(name="Winter Tea", starts_at=datetime.datetime(2031, 12, 14, 21, 0, tzinfo=datetime.UTC), last_day=datetime.date(2031, 12, 15), guest_code="winter-tea-code")
        harvest = Event.objects.get(name="Harvest Supper")
        # The mark of one event, on the other's id: not a search for a row the mark might fit.
        self.client.cookies[access.COOKIE] = _signed_guest(f"{winter.pk}:{access._mark(access.Who.GUEST, harvest.guest_code)}")
        self.assertEqual(self.client.get("/").status_code, 403)
        self.client.cookies[access.COOKIE] = _signed_guest(f"{winter.pk + harvest.pk}:{access._mark(access.Who.GUEST, harvest.guest_code)}")
        self.assertEqual(self.client.get("/api/invite").status_code, 403)

    def test_a_made_up_event_uses_the_site_code_unless_the_test_passes_one(self):
        self.assertEqual(Event.objects.get().guest_code, CODE)
        self.assertIsNone(an_event(name="No code", guest_code=None).guest_code)
        self.assertIsNone(an_event(name="Blank", guest_code="").guest_code)
        self.assertEqual(an_event(name="Other", guest_code="other-code").guest_code, "other-code")

    def test_a_link_with_two_codes_is_locked_whatever_their_order(self):
        # Which of two values counts must not depend on where each one stands.
        for address in (f"/?k=wrong&k={CODE}", f"/?k={CODE}&k=wrong", f"/?k={CODE}&k={CODE}"):
            page = self.client.get(address)
            self.assertEqual((page.status_code, len(page.cookies)), (403, 0), address)

    def test_a_forged_cookie_is_refused(self):
        self.client.get("/", {"k": CODE})
        # The guest cookie alone: with Your invitations kept beside it, the bare address shows that list.
        del self.client.cookies[access.OPENED_COOKIE]
        (name,) = self.client.cookies.keys()
        good = self.client.cookies[name].value
        for forged in ("guest", good[:-2] + "xx", good + "a", ""):
            self.client.cookies[name] = forged
            self.assertEqual(self.client.get("/").status_code, 403, forged)
        self.client.cookies[name] = good
        self.assertEqual(self.client.get("/").status_code, 200)

    def test_the_cookie_cannot_be_read_by_scripts_and_is_not_sent_from_other_sites(self):
        cookie = next(iter(self.client.get("/", {"k": CODE}).cookies.values()))
        self.assertTrue(cookie["httponly"])
        self.assertEqual(cookie["samesite"], "Lax")
        self.assertEqual(cookie["path"], "/")

    def test_a_cookie_signed_with_another_key_is_refused(self):
        self.client.get("/", {"k": CODE})
        with override_settings(SECRET_KEY="another-key-entirely"):
            self.assertEqual(self.client.get("/").status_code, 403)

    def test_the_page_is_never_stored_by_a_browser_or_a_cache(self):
        for response in (self.client.get("/"), self.client.get("/", {"k": CODE}), self.client.get("/")):
            self.assertIn("no-store", response["Cache-Control"])


class NoCodeSetTest(AtAKnownTime):
    @override_settings(INVITE_CODE="")
    def test_a_site_with_no_code_opens_for_nobody(self):
        an_event()
        for code in ("", "anything"):
            self.assertEqual(self.client.get("/", {"k": code}).status_code, 403)


@override_settings(INVITE_CODE=CODE)
class LastDayTest(AtAKnownTime):
    def test_the_link_opens_through_the_last_day_and_not_after_it(self):
        an_event(last_day=datetime.date(2031, 10, 4))
        # The last minute of the last day, where the event is: 11:59 pm in Chicago is already the next day in UTC.
        self.at(datetime.datetime(2031, 10, 5, 4, 59, tzinfo=datetime.UTC))
        self.assertEqual(self.client.get("/", {"k": CODE}).status_code, 200)
        self.assertEqual(self.client.get("/").status_code, 200)
        # Two minutes on, it is the day after. The cookie from before does not keep it open, and the link does not
        # open it again: the browser is told that the event is over, and gets no invitation.
        self.at(datetime.datetime(2031, 10, 5, 5, 1, tzinfo=datetime.UTC))
        self.assertEqual(self.client.get("/").status_code, 410)
        self.assertEqual(self.client.get("/", {"k": CODE}).status_code, 410)
        page = self.client.get("/")
        self.assertContains(page, "<p>Harvest Supper has come and gone. Thank you for being part of it.</p>", status_code=410)
        self.assertNotContains(page, 'id="root"', status_code=410)
        self.assertEqual(self.client.get("/api/invite").status_code, 403)
        # A stranger gets the locked page, as before.
        self.assertContains(self.client_class().get("/"), f"<p>{LOCKED_PAGE}</p>", status_code=403)

    def test_the_day_is_the_events_own_day_east_of_utc_too(self):
        an_event(time_zone="Pacific/Auckland", last_day=datetime.date(2031, 10, 4))
        # Noon UTC on the 4th is already the 5th in Auckland.
        self.at(datetime.datetime(2031, 10, 4, 12, 0, tzinfo=datetime.UTC))
        self.assertEqual(self.client.get("/", {"k": CODE}).status_code, 410)
        self.at(datetime.datetime(2031, 10, 4, 10, 0, tzinfo=datetime.UTC))
        self.assertEqual(self.client.get("/", {"k": CODE}).status_code, 200)

    def test_a_guest_sees_the_event_their_code_names_not_the_next_open_one(self):
        an_event(name="Summer Picnic", starts_at=datetime.datetime(2031, 8, 1, 18, 0, tzinfo=datetime.UTC), last_day=datetime.date(2031, 8, 2), guest_code="picnic-code")
        an_event()
        # The earlier open event is not the one the code names.
        self.client.get("/", {"k": CODE})
        self.assertEqual(self.client.get("/api/invite").json()["event"]["name"], "Harvest Supper")

    def test_a_closed_event_is_named_on_its_own_page_while_another_is_open(self):
        an_event(name="Spring Brunch", starts_at=datetime.datetime(2031, 4, 6, 16, 0, tzinfo=datetime.UTC), last_day=datetime.date(2031, 6, 20), guest_code="spring-code")
        an_event(guest_code="harvest-code")
        guest = self.client_class()
        self.assertEqual(guest.get("/", {"k": "spring-code"}).status_code, 200)
        self.assertEqual(guest.get("/api/invite").json()["event"]["name"], "Spring Brunch")
        self.at(datetime.datetime(2031, 6, 21, 18, 0, tzinfo=datetime.UTC))
        page = guest.get("/")
        self.assertContains(page, "<p>Spring Brunch has come and gone. Thank you for being part of it.</p>", status_code=410)
        refused = guest.get("/api/invite")
        self.assertEqual(refused.status_code, 403)
        self.assertNotIn("Spring Brunch", refused.content.decode())
        link = self.client_class().get("/", {"k": "spring-code"})
        self.assertContains(link, "Spring Brunch has come and gone", status_code=410)
        # Its link is remembered as an open one's is: the guest cookie, and the browser's Your invitations.
        self.assertEqual(sorted(link.cookies), sorted([access.COOKIE, access.OPENED_COOKIE]))
        stranger = self.client_class().get("/")
        self.assertNotContains(stranger, "Spring Brunch", status_code=403)
        harvest = self.client_class()
        self.assertEqual(harvest.get("/", {"k": "harvest-code"}).status_code, 200)
        self.assertEqual(harvest.get("/api/invite").json()["event"]["name"], "Harvest Supper")

    def test_a_mark_only_cookie_opens_the_stamped_event_and_is_rewritten(self):
        event = an_event(guest_code=None)
        with override_settings(INVITE_CODE=CODE):
            stamp_guest_code(apps, None)
        event.refresh_from_db()
        self.assertEqual(event.guest_code, CODE)
        self.client.cookies[access.COOKIE] = _signed_guest(access._mark(access.Who.GUEST, CODE))
        self.assertIsNone(_proof(self.client).pk)
        page = self.client.get("/")
        self.assertEqual(page.status_code, 200)
        self.assertContains(page, "Harvest Supper")
        self.assertEqual(_proof(self.client).pk, event.pk)
        with override_settings(INVITE_CODE="another-setting"):
            self.assertEqual(self.client.get("/api/invite").json()["event"]["name"], "Harvest Supper")
        Event.objects.filter(pk=event.pk).update(guest_code="rotated-code")
        self.assertEqual(self.client.get("/").status_code, 403)
        self.assertEqual(self.client.get("/api/invite").status_code, 403)

    def test_an_event_with_a_time_zone_that_does_not_exist_breaks_nothing(self):
        # Rows can arrive without a check (a fixture, a hand at the database). The page must still answer.
        an_event(time_zone="America/Chciago")
        self.assertEqual(self.client.get("/").status_code, 403)
        self.assertEqual(self.client.get("/", {"k": CODE}).status_code, 200)
        card = self.client.get("/api/invite")
        self.assertEqual(card.status_code, 200)
        # The time is then said in UTC, and says so: wrong for the guest, but plain to see, and not a broken page.
        self.assertEqual(card.json()["event"]["when_line"], "Friday, October 3, 2031, at 11 pm UTC")

    def test_a_time_zone_that_does_not_exist_is_refused_when_an_event_is_checked(self):
        from django.core.exceptions import ValidationError

        for bad in ("America/Chciago", "", "../etc/passwd", "Central"):
            with self.assertRaises(ValidationError, msg=bad) as refused:
                an_event(time_zone=bad, guest_code=None).full_clean()
            self.assertIn("time_zone", refused.exception.message_dict, bad)
        an_event(time_zone="Europe/Berlin", guest_code=None).full_clean()

    def test_a_site_with_no_event_is_locked(self):
        self.assertEqual(self.client.get("/", {"k": CODE}).status_code, 403)


class StampGuestCodeTest(TestCase):
    """The migration copies the site setting onto one blank event, and only then."""

    def test_one_blank_event_takes_the_setting(self):
        an_event(guest_code=None)
        with override_settings(INVITE_CODE="stamped-code"):
            stamp_guest_code(apps, None)
        self.assertEqual(Event.objects.get().guest_code, "stamped-code")

    def test_an_empty_setting_writes_nothing(self):
        an_event(guest_code=None)
        with override_settings(INVITE_CODE=""):
            stamp_guest_code(apps, None)
        self.assertIsNone(Event.objects.get().guest_code)

    def test_no_event_writes_nothing(self):
        with override_settings(INVITE_CODE="stamped-code"):
            stamp_guest_code(apps, None)
        self.assertEqual(Event.objects.count(), 0)

    def test_a_code_already_equal_to_the_setting_is_left_and_a_blank_stays_blank(self):
        an_event(guest_code="stamped-code")
        blank = an_event(name="Other", guest_code=None)
        with override_settings(INVITE_CODE="stamped-code"):
            stamp_guest_code(apps, None)
        self.assertEqual(Event.objects.get(guest_code="stamped-code").name, "Harvest Supper")
        self.assertIsNone(Event.objects.get(pk=blank.pk).guest_code)

    def test_two_blank_events_are_left_blank(self):
        an_event(name="One", guest_code=None)
        an_event(name="Two", guest_code=None)
        with override_settings(INVITE_CODE="stamped-code"):
            stamp_guest_code(apps, None)
        self.assertEqual(set(Event.objects.values_list("guest_code", flat=True)), {None})

    def test_a_code_that_is_set_is_not_replaced(self):
        an_event(guest_code="already-set")
        with override_settings(INVITE_CODE="stamped-code"):
            stamp_guest_code(apps, None)
        self.assertEqual(Event.objects.get().guest_code, "already-set")

    def test_a_code_longer_than_the_column_is_not_cut_short(self):
        an_event(guest_code=None)
        with override_settings(INVITE_CODE="x" * 201), self.assertRaises(DataError), transaction.atomic():
            stamp_guest_code(apps, None)
        self.assertIsNone(Event.objects.get().guest_code)

    def test_the_command_stamps_after_a_fixture_with_no_code(self):
        call_command("loaddata", "thanksgiving_dinner", verbosity=0)
        self.assertIsNone(Event.objects.get().guest_code)
        with override_settings(INVITE_CODE="fixture-stamp"):
            call_command("stamp_guest_code", verbosity=0)
        self.assertEqual(Event.objects.get().guest_code, "fixture-stamp")


class GuestCodeMigrationTest(TransactionTestCase):
    """0012 stamps through Django's migration plan, not only the live apps registry."""

    def test_migrate_from_0011_stamps_the_existing_row(self):
        executor = MigrationExecutor(connection)
        executor.migrate([("events", "0011_the_feedbacks_note")])
        old_apps = executor.loader.project_state([("events", "0011_the_feedbacks_note")]).apps
        Event = old_apps.get_model("events", "Event")
        Event.objects.all().delete()
        Event.objects.create(
            name="Harvest Supper",
            starts_at=datetime.datetime(2031, 10, 3, 23, 0, tzinfo=datetime.UTC),
            time_zone="America/Chicago",
            place_line="At the Alder home.",
            host_name="Ann Alder",
            host_household="Alder",
            reply_by=datetime.date(2031, 9, 20),
            last_day=datetime.date(2031, 10, 4),
        )
        with override_settings(INVITE_CODE="migrated-code"):
            executor.loader.build_graph()
            executor.migrate([("events", "0012_the_events_guest_code")])
        new_apps = executor.loader.project_state([("events", "0012_the_events_guest_code")]).apps
        stamped = new_apps.get_model("events", "Event").objects.get()
        self.assertEqual(stamped.guest_code, "migrated-code")
        executor.loader.build_graph()
        executor.migrate(executor.loader.graph.leaf_nodes())


@override_settings(INVITE_CODE="migrated-code")
class DatesSetMigrationTest(TransactionTestCase):
    def tearDown(self):
        executor = MigrationExecutor(connection)
        executor.migrate(executor.loader.graph.leaf_nodes())

    def test_a_row_from_before_the_column_keeps_its_link_open(self):
        before = [("events", "0013_the_dishes_on_menu")]
        executor = MigrationExecutor(connection)
        executor.migrate(before)
        Old = executor.loader.project_state(before).apps.get_model("events", "Event")
        Old.objects.all().delete()
        Old.objects.create(
            name="Thanksgiving",
            starts_at=datetime.datetime(2031, 10, 3, 23, 0, tzinfo=datetime.UTC),
            time_zone="America/Chicago",
            place_line="At the Alder home.",
            host_name="Ann Alder",
            host_household="Alder",
            reply_by=datetime.date(2031, 9, 20),
            last_day=datetime.date(2031, 10, 4),
            guest_code="migrated-code",
        )
        executor = MigrationExecutor(connection)
        executor.migrate(executor.loader.graph.leaf_nodes())
        self.assertTrue(Event.objects.get().dates_set)
        with mock.patch("events.invitation.now", return_value=NOW):
            page = self.client.get("/", {"k": "migrated-code"})
        self.assertContains(page, 'location.replace("/")')
