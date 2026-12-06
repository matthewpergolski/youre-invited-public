"""The invitation's data: one typed route, behind the same check as the page."""

import datetime

from django.test import SimpleTestCase, override_settings

from events import words

from .test_access import CODE, AtAKnownTime, an_event


@override_settings(INVITE_CODE=CODE)
class InviteRouteTest(AtAKnownTime):
    def test_without_the_link_the_data_is_refused(self):
        an_event()
        response = self.client.get("/api/invite")
        self.assertEqual(response.status_code, 403)
        self.assertEqual(response.json(), {"error": "This invitation opens from its link."})

    def test_a_guest_gets_the_events_card(self):
        an_event()  # it starts at 23:00 UTC: 6 pm in Chicago
        self.client.get("/", {"k": CODE})
        response = self.client.get("/api/invite")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.json()["event"],
            {
                "name": "Harvest Supper",
                "when_line": "Friday, October 3, 2031, at 6 pm Central",
                "place_line": "At the Alder home in Maple Grove.",
                "reply_line": "Kindly reply by September 20.",
                # The same day, for the days left to reply that the page counts.
                "reply_by": "2031-09-20",
                "starts_at": "2031-10-03T23:00:00Z",
                "time_zone": "America/Chicago",
                # The built-in picture behind the card (`test_picture.py` has the host's own).
                "picture": "",
                # It has no framing of the host's: the middle on each screen (`test_event_record.py`).
                "framing": {"phone": {"x": 0.5, "y": 0.5, "zoom": 1.0}, "computer": {"x": 0.5, "y": 0.5, "zoom": 1.0}},
                # The look, until the host picks another (`test_event_record.py`).
                "theme": "thanksgiving",
                "meal": "dinner",
                "gathering": "families",
                # The flight's town, until the host picks another (`test_townmap.py`): Decatur, with its large pictures.
                "town": {"says": "Decatur, Alabama", "lat": 34.57, "lon": -86.99, "large": True},
                # 6 pm, after the lights come on at 5:59 pm in Decatur (`test_time_of_day.py`).
                "time_of_day": "evening",
            },
        )
        self.assertEqual(sorted(response.json()), ["calendar", "counting", "dishes", "event", "host", "hosting", "invitation", "opened", "questions", "reply", "stamp", "table"])

    def test_a_guest_is_told_which_invitation_the_page_shows_and_is_not_told_of_hosting(self):
        event = an_event()
        self.client.get("/", {"k": CODE})
        said = self.client.get("/api/invite").json()
        self.assertIsNone(said["hosting"])
        self.assertEqual(said["invitation"], event.pk)

    def test_the_data_is_not_stored_by_a_browser_or_a_cache(self):
        an_event()
        self.client.get("/", {"k": CODE})
        self.assertIn("no-store", self.client.get("/api/invite")["Cache-Control"])

    def test_after_the_last_day_the_data_is_refused_too(self):
        an_event()
        self.client.get("/", {"k": CODE})
        self.assertEqual(self.client.get("/api/invite").status_code, 200)
        self.at(datetime.datetime(2031, 10, 5, 5, 1, tzinfo=datetime.UTC))
        self.assertEqual(self.client.get("/api/invite").status_code, 403)


class WordsTest(SimpleTestCase):
    def test_the_time_is_said_as_people_say_it_in_the_events_own_zone(self):
        def at(*parts, zone="America/Chicago"):
            return words.when_line(datetime.datetime(*parts, tzinfo=datetime.UTC), zone)

        self.assertEqual(at(2026, 11, 26, 19, 0), "Thursday, November 26, 2026, at 1 pm Central")
        self.assertEqual(at(2026, 11, 26, 19, 30), "Thursday, November 26, 2026, at 1:30 pm Central")
        self.assertEqual(at(2026, 7, 4, 17, 0), "Saturday, July 4, 2026, at noon Central")
        self.assertEqual(at(2026, 7, 5, 5, 0), "Sunday, July 5, 2026, at midnight Central")
        self.assertEqual(at(2026, 7, 4, 14, 5), "Saturday, July 4, 2026, at 9:05 am Central")
        # Late on one day in UTC is still the day before in the event's zone.
        self.assertEqual(at(2026, 1, 1, 2, 0), "Wednesday, December 31, 2025, at 8 pm Central")
        self.assertEqual(at(2026, 11, 26, 19, 0, zone="America/New_York"), "Thursday, November 26, 2026, at 2 pm Eastern")
        # A zone with no everyday name here says its own short name.
        self.assertEqual(at(2026, 11, 26, 19, 0, zone="Europe/Berlin"), "Thursday, November 26, 2026, at 8 pm CET")

    def test_the_reply_line(self):
        self.assertEqual(words.reply_line(datetime.date(2026, 11, 1)), "Kindly reply by November 1.")
