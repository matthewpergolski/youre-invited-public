"""The sun at the event's town, and the time of day it gives: day from sunrise until 30 minutes before sunset."""

import datetime
from zoneinfo import ZoneInfo

from django.test import SimpleTestCase

from events import towns
from events.sun import RiseAndSet, sun_day, time_of_day

# Sunrise and sunset as the US Naval Observatory publishes them, copied here so that no test fetches. The source:
# https://aa.usno.navy.mil/api/rstt/oneday?date=<day>&coords=<lat>,<lon>&tz=<offset>&dst=false (version 4.0.1, fetched
# 2026-11-23). It gives the minute, on the place's standard offset with no daylight saving. "up": the sun stays above
# the horizon all day; "down": below it all day.
USNO = (
    # place, day, lat, lon, offset in hours, sunrise, sunset: why this row
    ("Chicago", "2026-06-21", 41.88, -87.63, -6, "04:16", "19:29"),  # the June solstice
    ("Chicago", "2026-12-21", 41.88, -87.63, -6, "07:15", "16:23"),  # the December solstice
    ("New York", "2026-03-20", 40.71, -74.01, -5, "05:59", "18:08"),  # the March equinox
    ("Denver", "2026-03-07", 39.74, -104.99, -7, "06:24", "17:59"),  # the day before daylight saving starts
    ("Denver", "2026-03-09", 39.74, -104.99, -7, "06:21", "18:01"),  # the day after
    ("Los Angeles", "2026-10-31", 34.05, -118.24, -8, "06:12", "17:01"),  # the day before daylight saving ends
    ("Los Angeles", "2026-11-02", 34.05, -118.24, -8, "06:14", "16:59"),  # the day after
    ("Decatur", "2026-11-26", 34.57, -86.99, -6, "06:32", "16:38"),  # a late-November day in the built-in town (fetched 2026-12-06)
    ("Honolulu", "2026-06-21", 21.32, -157.85, -10, "05:50", "19:16"),  # no daylight saving
    ("Sydney", "2026-06-21", -33.87, 151.21, 10, "07:00", "16:54"),  # south and east
    ("Fairbanks", "2026-06-21", 64.84, -147.65, -9, "01:57", "23:47"),  # a sunset after midnight, daylight saving time
    ("Fairbanks", "2026-12-21", 64.84, -147.65, -9, "10:58", "14:40"),  # a short day
    ("Utqiagvik", "2026-01-23", 71.26, -156.75, -9, "12:56", "14:23"),  # 87 minutes of sun, at the polar edge
    ("Utqiagvik", "2026-06-21", 71.26, -156.75, -9, "up", "up"),  # polar day
    ("Utqiagvik", "2026-12-21", 71.26, -156.75, -9, "down", "down"),  # polar night
)
# USNO's minute, and its rounding: the formula must land within this of every published time.
WITHIN = datetime.timedelta(minutes=2)
# The rule, as the developer set it (2026-11-23): the lights come on 30 minutes before sunset.
LIGHTS_ON = datetime.timedelta(minutes=30)

CHICAGO = ZoneInfo("America/Chicago")
ALASKA = ZoneInfo("America/Anchorage")


def point(says: str) -> tuple[float, float]:
    """A town's point from the census list: the place the host picks for the flight."""
    town = towns.search(says)[0]
    return town.lat, town.lon


def at(zone: ZoneInfo, *moment: int, fold: int = 0) -> datetime.datetime:
    """A wall-clock time in a zone, as the UTC instant the host's save makes of it."""
    return datetime.datetime(*moment, tzinfo=zone, fold=fold).astimezone(datetime.UTC)


class SunDayTest(SimpleTestCase):
    def test_sunrise_and_sunset_are_within_two_minutes_of_the_naval_observatory(self):
        for place, day, lat, lon, offset, rise, sets, *_ in USNO:
            with self.subTest(place=place, day=day):
                got = sun_day(datetime.date.fromisoformat(day), lat, lon)
                if rise in ("up", "down"):
                    self.assertEqual(got, rise)
                    continue
                self.assertIsInstance(got, RiseAndSet)
                standard = datetime.timezone(datetime.timedelta(hours=offset))
                for said, computed in ((rise, got.rise), (sets, got.sets)):
                    published = datetime.datetime.combine(datetime.date.fromisoformat(day), datetime.time.fromisoformat(said), tzinfo=standard)
                    self.assertLessEqual(abs(computed - published), WITHIN, f"{said} published, {computed.astimezone(standard):%H:%M:%S} computed")

    def test_at_the_polar_edge_the_sun_is_taken_at_the_time_it_crosses_the_horizon_not_at_noon(self):
        # Utqiaġvik, where the sun at noon is about 9 minutes off. Published as above, fetched 2026-11-23: the sunset at
        # 00:46 on May 10 ends the solar day of May 9; the sunrise at 02:10 on August 2 starts its own.
        utqiagvik, standard = (71.26, -156.75), datetime.timezone(datetime.timedelta(hours=-9))
        may_9, august_2 = sun_day(datetime.date(2026, 5, 9), *utqiagvik), sun_day(datetime.date(2026, 8, 2), *utqiagvik)
        self.assertLessEqual(abs(may_9.sets - datetime.datetime(2026, 5, 10, 0, 46, tzinfo=standard)), WITHIN)
        self.assertLessEqual(abs(august_2.rise - datetime.datetime(2026, 8, 2, 2, 10, tzinfo=standard)), WITHIN)


class TimeOfDayTest(SimpleTestCase):
    def test_the_edge_is_30_minutes_before_sunset_and_the_day_starts_at_sunrise(self):
        chicago = point("Chicago, Illinois")
        # Sunset is 8:29 pm.
        self.assertEqual(time_of_day(at(CHICAGO, 2026, 6, 21, 19, 30), *chicago), "day")
        self.assertEqual(time_of_day(at(CHICAGO, 2026, 6, 21, 20, 0), *chicago), "evening")
        sun = sun_day(datetime.date(2026, 6, 21), *chicago)
        second = datetime.timedelta(seconds=1)
        edge = sun.sets - LIGHTS_ON
        self.assertEqual(
            [time_of_day(moment, *chicago) for moment in (sun.rise - second, sun.rise + second, edge - second, edge + second)],
            ["evening", "day", "day", "evening"],
        )

    def test_a_change_of_the_clocks_moves_the_edge_on_the_wall_clock(self):
        chicago = point("Chicago, Illinois")
        # Daylight saving starts on March 8: sunset is 5:48 pm on the 7th, and 6:50 pm on the 9th.
        self.assertEqual(time_of_day(at(CHICAGO, 2026, 3, 7, 18, 0), *chicago), "evening")
        self.assertEqual(time_of_day(at(CHICAGO, 2026, 3, 9, 18, 0), *chicago), "day")
        # It ends on November 1: sunset is 5:46 pm on October 31, and 4:43 pm on November 2.
        self.assertEqual(time_of_day(at(CHICAGO, 2026, 10, 31, 17, 0), *chicago), "day")
        self.assertEqual(time_of_day(at(CHICAGO, 2026, 11, 2, 17, 0), *chicago), "evening")
        # November 1 has two 1 ams, an hour apart. Each is before that day's sunrise.
        self.assertEqual([time_of_day(at(CHICAGO, 2026, 11, 1, 1, 0, fold=fold), *chicago) for fold in (0, 1)], ["evening", "evening"])

    def test_before_sunrise_and_late_at_night_are_evening(self):
        chicago = point("Chicago, Illinois")
        self.assertEqual(time_of_day(at(CHICAGO, 2026, 6, 21, 1, 0), *chicago), "evening")
        self.assertEqual(time_of_day(at(CHICAGO, 2026, 6, 21, 23, 30), *chicago), "evening")
        self.assertEqual(time_of_day(at(CHICAGO, 2026, 12, 21, 1, 0), *chicago), "evening")
        self.assertEqual(time_of_day(at(CHICAGO, 2026, 12, 21, 23, 30), *chicago), "evening")

    def test_the_sun_that_does_not_set_is_day_and_the_sun_that_does_not_rise_is_evening(self):
        utqiagvik, fairbanks = point("Utqiaġvik, Alaska"), point("Fairbanks, Alaska")
        self.assertEqual(time_of_day(at(ALASKA, 2026, 12, 21, 12, 0), *utqiagvik), "evening")
        self.assertEqual(time_of_day(at(ALASKA, 2026, 6, 21, 23, 0), *utqiagvik), "day")
        # That night's sunset is 12:47 am, so 12:30 am is past the edge.
        self.assertEqual(time_of_day(at(ALASKA, 2026, 6, 22, 0, 30), *fairbanks), "evening")

    def test_the_built_in_town_on_a_late_november_day_at_1_pm_is_day_and_at_4_30_pm_is_evening(self):
        decatur = towns.BUILT_IN_POINT
        # Sunset is 4:38 pm, so the lights come on at 4:08 pm.
        self.assertEqual(time_of_day(at(CHICAGO, 2026, 11, 26, 13, 0), *decatur), "day")
        self.assertEqual(time_of_day(at(CHICAGO, 2026, 11, 26, 16, 30), *decatur), "evening")
