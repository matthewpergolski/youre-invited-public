"""The event's time of day travels with its card and in its page's root, from its start and its town."""

import contextlib
import datetime
import io
import re

from django.test import override_settings

from events import towns
from events.models import Event

from .test_access import CODE, AtAKnownTime, a_supper
from .test_host import HOST, a_host
from .test_practice_page import an_admin_on_the_list
from .test_replies import a_guest, send

# The made-up event's day, October 3, 2031, in Chicago (daylight saving time): 8 pm is after Decatur's sunset at
# 6:29 pm, and 1 pm well before it. The made-up event's own 6 pm is evening by one minute.
AT_8_PM = datetime.datetime(2031, 10, 4, 1, 0, tzinfo=datetime.UTC)
AT_1_PM = datetime.datetime(2031, 10, 3, 18, 0, tzinfo=datetime.UTC)
# Amarillo, Texas, far west in the Central zone: sunset at 7:28 pm, so 6 pm is day there.
AMARILLO = "4803000"


def root_says(page) -> str | None:
    """The page root's time of day, or None when it has none."""
    found = re.search(r'<html[^>]*\sdata-time-of-day="([^"]*)"', page.content.decode())
    return found and found.group(1)


@override_settings(INVITE_CODE=CODE, HOST_CODE=HOST)
class TimeOfDayTest(AtAKnownTime):
    def setUp(self):
        super().setUp()
        self.event = a_supper(starts_at=AT_8_PM)
        self.host = a_host()

    def quietly(self, act):
        with contextlib.redirect_stderr(io.StringIO()):
            return act()

    def test_a_guest_a_save_and_a_try_each_answer_the_time_of_day(self):
        self.assertEqual(a_guest().get("/api/invite").json()["event"]["time_of_day"], "evening")
        saved = self.quietly(lambda: send(self.host, {"time": "13:00"}, "/api/host/event"))
        self.assertEqual(saved.json()["event"]["time_of_day"], "day")
        tried = self.quietly(lambda: send(self.host, {"tried": {}, "change": {"time": "20:00"}}, "/api/host/event/try"))
        self.assertEqual(tried.json()["event"]["time_of_day"], "evening")

    def test_a_try_follows_the_drafts_time_and_saves_nothing(self):
        before = Event.objects.values().get()
        tried = self.quietly(lambda: send(self.host, {"tried": {}, "change": {"time": "13:00"}}, "/api/host/event/try"))
        self.assertEqual(tried.json()["event"]["time_of_day"], "day")
        self.assertEqual(Event.objects.values().get(), before)
        self.assertEqual(a_guest().get("/api/invite").json()["event"]["time_of_day"], "evening")

    def test_a_try_follows_the_drafts_town(self):
        Event.objects.update(starts_at=datetime.datetime(2031, 10, 3, 23, 0, tzinfo=datetime.UTC))
        self.assertEqual(a_guest().get("/api/invite").json()["event"]["time_of_day"], "evening")
        tried = self.quietly(lambda: send(self.host, {"tried": {}, "change": {"town": AMARILLO}}, "/api/host/event/try"))
        self.assertEqual(tried.json()["event"]["time_of_day"], "day")

    def test_the_events_time_zone_never_enters_only_its_instant_and_its_town(self):
        for zone in ("America/Chicago", "Asia/Tokyo", "Not/A_Zone"):
            Event.objects.update(time_zone=zone, starts_at=AT_8_PM)
            self.assertEqual(a_guest().get("/api/invite").json()["event"]["time_of_day"], "evening", zone)
            Event.objects.update(starts_at=AT_1_PM)
            self.assertEqual(a_guest().get("/api/invite").json()["event"]["time_of_day"], "day", zone)

    def test_the_page_root_has_the_time_of_day_for_a_guest_and_for_the_host(self):
        guest = a_guest()
        self.assertEqual((root_says(guest.get("/")), root_says(self.host.get("/"))), ("evening", "evening"))
        Event.objects.update(starts_at=AT_1_PM)
        self.assertEqual((root_says(guest.get("/")), root_says(self.host.get("/"))), ("day", "day"))
        # 6 pm is evening in Decatur and day in Amarillo: the root reads the event's town.
        Event.objects.update(starts_at=datetime.datetime(2031, 10, 3, 23, 0, tzinfo=datetime.UTC))
        self.assertEqual(root_says(guest.get("/")), "evening")
        amarillo = towns.find(AMARILLO)
        Event.objects.update(town=amarillo.town, town_says=amarillo.says, town_lat=amarillo.lat, town_lon=amarillo.lon)
        self.assertEqual(root_says(guest.get("/")), "day")

    def test_the_list_and_practice_have_none(self):
        admin = an_admin_on_the_list()
        self.assertEqual((root_says(admin.get("/")), root_says(admin.get("/practice"))), (None, None))
