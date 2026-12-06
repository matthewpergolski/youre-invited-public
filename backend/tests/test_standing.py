"""Where an invitation stands for its host: the event's time (`phase.py`), and the host's stage in it (`standing.py`).

The made-up event starts Friday, October 3, 2031, at 6 pm in Chicago (23:00 UTC), with replies due September 20 and
its last day October 4. Chicago is UTC-5 then: from 7 pm on, UTC is a day ahead.
"""

import datetime
from unittest import mock

from django.test import TestCase, override_settings

from events import phase, standing

from .test_access import CODE, NOW, a_supper, an_event
from .test_host import HOST, a_host


def utc(month, day, hour, minute=0):
    return datetime.datetime(2031, month, day, hour, minute, tzinfo=datetime.UTC)


class PhaseTest(TestCase):
    def setUp(self):
        self.event = an_event()

    def test_each_phase_begins_at_its_edge(self):
        cases = [
            # The day before the party, at 11:59 pm in Chicago: UTC is October 3 already.
            (utc(10, 3, 4, 59), phase.Phase.BEFORE),
            # Midnight in Chicago: the party's day.
            (utc(10, 3, 5, 0), phase.Phase.TODAY),
            (utc(10, 3, 22, 59), phase.Phase.TODAY),
            (utc(10, 3, 23, 0), phase.Phase.UNDER_WAY),
            # The start plus the length of the calendar entry, three hours.
            (utc(10, 4, 1, 59), phase.Phase.UNDER_WAY),
            (utc(10, 4, 2, 0), phase.Phase.AFTER),
            # The end of the last day, October 4, in Chicago.
            (utc(10, 5, 4, 59), phase.Phase.AFTER),
            (utc(10, 5, 5, 0), phase.Phase.OVER),
        ]
        for now, expected in cases:
            self.assertEqual(phase.phase(self.event, now), expected, now)


class StandingTest(TestCase):
    def setUp(self):
        self.event = an_event()

    def at(self, now):
        return standing.of(self.event, now)

    def test_the_reply_by_day_itself_is_open_to_replies_also_when_utc_is_a_day_ahead(self):
        found = self.at(utc(9, 21, 4, 30))
        self.assertEqual((found.stage, found.reply_by_in, found.starts_in), (standing.Stage.REPLYING, 0, 13))

    def test_months_before_the_party_replies_are_open_with_the_days_counted(self):
        found = self.at(utc(6, 15, 18))
        self.assertEqual((found.stage, found.reply_by_in, found.starts_in, found.missing), (standing.Stage.REPLYING, 97, 110, ()))

    def test_the_day_after_the_reply_by_day_replies_were_due_while_the_party_is_more_than_a_week_away(self):
        found = self.at(utc(9, 21, 17))
        self.assertEqual((found.stage, found.reply_by_in, found.starts_in), (standing.Stage.PAST_REPLY_BY, None, 12))
        self.assertEqual(self.at(utc(9, 25, 17)).stage, standing.Stage.PAST_REPLY_BY)

    def test_a_week_or_less_before_the_party_it_is_soon(self):
        found = self.at(utc(9, 26, 17))
        self.assertEqual((found.stage, found.starts_in), (standing.Stage.SOON, 7))
        # 11:30 pm on the day before, in Chicago.
        self.assertEqual(self.at(utc(10, 3, 4, 30)).starts_in, 1)
        self.assertEqual(self.at(utc(10, 3, 4, 30)).stage, standing.Stage.SOON)

    def test_a_reply_by_day_in_the_last_week_keeps_replies_open_until_it_passes(self):
        self.event.reply_by = datetime.date(2031, 10, 1)
        found = self.at(utc(9, 30, 17))
        self.assertEqual((found.stage, found.reply_by_in, found.starts_in), (standing.Stage.REPLYING, 1, 3))
        self.assertEqual(self.at(utc(10, 2, 17)).stage, standing.Stage.SOON)

    def test_the_partys_day_is_the_party_day_in_the_events_zone_also_when_utc_is_a_day_ahead(self):
        self.assertEqual(self.at(utc(10, 3, 5, 0)).stage, standing.Stage.PARTY_DAY)
        self.assertEqual((self.at(utc(10, 3, 17)).stage, self.at(utc(10, 3, 17)).starts_in), (standing.Stage.PARTY_DAY, 0))
        # Under way: from 6 pm to 9 pm in Chicago, which is October 4 in UTC from 7 pm.
        self.assertEqual(self.at(utc(10, 4, 1, 30)).stage, standing.Stage.PARTY_DAY)

    def test_after_the_party_and_after_its_last_day_it_is_after_the_party(self):
        for now in (utc(10, 4, 2, 0), utc(10, 4, 17), utc(10, 5, 5, 0), utc(12, 1, 12)):
            found = self.at(now)
            self.assertEqual((found.stage, found.reply_by_in, found.starts_in), (standing.Stage.AFTER_PARTY, None, None), now)

    def test_an_invitation_with_no_name_or_no_dates_is_unfinished_on_any_day(self):
        self.event.name = "  "
        self.event.dates_set = False
        for now in (utc(6, 15, 18), utc(10, 3, 17), utc(10, 6, 17)):
            found = self.at(now)
            self.assertEqual((found.stage, found.missing), (standing.Stage.UNFINISHED, ("name", "dates")), now)
        self.event.name = "Harvest Supper"
        self.assertEqual(self.at(utc(6, 15, 18)).missing, ("dates",))


@override_settings(INVITE_CODE=CODE, HOST_CODE=HOST)
class HostsStandingTest(TestCase):
    def test_the_hosts_answer_holds_where_the_invitation_stands(self):
        a_supper()
        with mock.patch("events.invitation.now", return_value=NOW):
            answer = a_host().get("/api/host").json()
        self.assertEqual(answer["standing"], {"stage": "replying", "missing": [], "reply_by_in": 97, "starts_in": 110})
