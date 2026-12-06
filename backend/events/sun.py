"""The event's time of day: day or evening, from the sun at the event's town.

Sunrise and sunset come from the equations of NOAA's Solar Calculator (NOAA Global Monitoring Laboratory, after Meeus,
"Astronomical Algorithms"), with the sun's place taken again at the time of the sunrise or the sunset, not at noon.
They land within a minute of the US Naval Observatory's published times (`tests/test_sun.py`). The horizon is flat and
at sea level, as the Observatory's is.
"""

import datetime
import math
from dataclasses import dataclass
from typing import Literal

# The sun's centre is 0.833 degrees below the horizon at sunrise and sunset: its radius, and the bend of its light in
# the air.
ZENITH = math.radians(90.833)

# A café turns its string lights on before full dark: an event that starts this close to sunset is spent in dusk and
# dark. The developer's number (2026-11-23).
LIGHTS_ON_BEFORE_SUNSET = datetime.timedelta(minutes=30)

TimeOfDay = Literal["day", "evening"]


@dataclass(frozen=True)
class RiseAndSet:
    """A day's sunrise and sunset, as UTC instants."""

    rise: datetime.datetime
    sets: datetime.datetime


# "up": the sun does not set that day (polar day). "down": it does not rise (polar night).
SunDay = RiseAndSet | Literal["up", "down"]


def _sun(day: datetime.date, minutes_utc: float) -> tuple[float, float]:
    """The equation of time, in minutes, and the sun's declination, in radians, this many minutes after 00:00 UTC of
    `day`."""
    t = (day.toordinal() + 1721424.5 + minutes_utc / 1440 - 2451545.0) / 36525
    l0 = math.radians((280.46646 + t * (36000.76983 + t * 0.0003032)) % 360)
    m = math.radians(357.52911 + t * (35999.05029 - 0.0001537 * t))
    e = 0.016708634 - t * (0.000042037 + 0.0000001267 * t)
    centre = (
        math.sin(m) * (1.914602 - t * (0.004817 + 0.000014 * t))
        + math.sin(2 * m) * (0.019993 - 0.000101 * t)
        + math.sin(3 * m) * 0.000289
    )
    omega = math.radians(125.04 - 1934.136 * t)
    apparent = math.radians(math.degrees(l0) + centre - 0.00569 - 0.00478 * math.sin(omega))
    obliquity = math.radians(23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60 + 0.00256 * math.cos(omega))
    declination = math.asin(math.sin(obliquity) * math.sin(apparent))
    y = math.tan(obliquity / 2) ** 2
    equation_of_time = 4 * math.degrees(
        y * math.sin(2 * l0)
        - 2 * e * math.sin(m)
        + 4 * e * y * math.sin(m) * math.cos(2 * l0)
        - 0.5 * y * y * math.sin(4 * l0)
        - 1.25 * e * e * math.sin(2 * m)
    )
    return equation_of_time, declination


def _crossing(day: datetime.date, lat: float, lon: float, sign: int) -> float | Literal["up", "down"]:
    """Minutes after 00:00 UTC of `day` of the sunrise (`sign` +1) or the sunset (-1). It starts from the sun at the
    place's noon, then takes the sun again at each answer's time."""
    minutes = 720 - 4 * lon
    phi = math.radians(lat)
    for _ in range(3):
        equation_of_time, declination = _sun(day, minutes)
        cos_hour_angle = math.cos(ZENITH) / (math.cos(phi) * math.cos(declination)) - math.tan(phi) * math.tan(declination)
        if cos_hour_angle > 1:
            return "down"
        if cos_hour_angle < -1:
            return "up"
        minutes = 720 - 4 * (lon + sign * math.degrees(math.acos(cos_hour_angle))) - equation_of_time
    return minutes


def sun_day(day: datetime.date, lat: float, lon: float) -> SunDay:
    """The sun on the solar date `day` at this point, in degrees, north and east positive."""
    rise, sets = _crossing(day, lat, lon, +1), _crossing(day, lat, lon, -1)
    if isinstance(rise, str):
        return rise
    if isinstance(sets, str):
        return sets
    midnight = datetime.datetime.combine(day, datetime.time(), tzinfo=datetime.UTC)
    return RiseAndSet(midnight + datetime.timedelta(minutes=rise), midnight + datetime.timedelta(minutes=sets))


def time_of_day(starts_at: datetime.datetime, lat: float, lon: float) -> TimeOfDay:
    """Day from sunrise until `LIGHTS_ON_BEFORE_SUNSET` before sunset, at the event's town; evening the rest. A polar
    day is day at every hour, and a polar night evening.

    The sunrise and the sunset are those of the town's solar date: the UTC start moved by the town's longitude. So a
    1 am start is before that day's sunrise, and an 11:30 pm start after its sunset. Every value is a UTC instant, so
    neither a change of the clocks nor the event's time zone enters."""
    solar_date = (starts_at.astimezone(datetime.UTC) + datetime.timedelta(hours=lon / 15)).date()
    match sun_day(solar_date, lat, lon):
        case "up":
            return "day"
        case "down":
            return "evening"
        case RiseAndSet(rise, sets):
            return "day" if rise <= starts_at < sets - LIGHTS_ON_BEFORE_SUNSET else "evening"
