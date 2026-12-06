from django.db import connection

"""The Event panel: the host changes the event's words and dates, and the rules of a change."""

import contextlib
import datetime
import io
import json

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import Client, override_settings

from events.api import NOT_UNDERSTOOD
from events.models import Event, EventPicture
from events.theme_list import THEMES

from .test_access import CODE, LOCKED, AtAKnownTime, a_supper
from .test_host import HOST, a_host
from .test_picture import a_jpeg
from .test_replies import YES, a_guest, send

# The made-up event as the form holds it. The tests happen on June 15, 2031.
AS_IT_IS = {
    "name": "Harvest Supper",
    "day": "2031-10-03",
    "time": "18:00",
    "time_zone": "America/Chicago",
    "place_line": "At the Alder home in Maple Grove.",
    "host_name": "Ann Alder",
    "host_household": "Alder",
    "reply_by": "2031-09-20",
    "last_day": "2031-10-04",
}


@override_settings(INVITE_CODE=CODE, HOST_CODE=HOST)
class EventRecordTest(AtAKnownTime):
    def setUp(self):
        super().setUp()
        self.event = a_supper()
        self.host = a_host()

    def change(self, **fields):
        """Send a change: the fields that differ, as the form does. The rest stay as they are."""
        with contextlib.redirect_stderr(io.StringIO()) as log:
            answer = send(self.host, fields, "/api/host/event")
        self.log = log.getvalue()
        return answer

    def refused(self, field, words, **fields):
        before = Event.objects.values().get()
        answer = self.change(**fields)
        self.assertEqual((answer.status_code, answer.json()), (400, {"error": words, "field": field}), fields)
        # One fault refuses the whole change: nothing is saved.
        self.assertEqual(Event.objects.values().get(), before)

    def test_the_host_sees_the_event_as_the_form_holds_it(self):
        shown = self.host.get("/api/host").json()["event"]
        self.assertEqual({name: shown[name] for name in AS_IT_IS}, AS_IT_IS)
        self.assertEqual(shown["when_line"], "Friday, October 3, 2031, at 6 pm Central")
        # The zones a host picks from, by their everyday names.
        self.assertEqual(
            shown["zones"],
            [
                {"name": "America/New_York", "says": "Eastern"},
                {"name": "America/Chicago", "says": "Central"},
                {"name": "America/Denver", "says": "Mountain"},
                {"name": "America/Los_Angeles", "says": "Pacific"},
            ],
        )

    def test_a_change_is_saved_and_everything_made_from_the_event_follows(self):
        new = {
            "name": "  Autumn Feast ",
            "day": "2031-10-10",
            "time": "13:30",
            "time_zone": "America/New_York",
            "place_line": "At the Birch barn in Oak Hollow.",
            "host_name": "Ben Birch",
            "host_household": "Birch",
            "reply_by": "2031-10-01",
            "last_day": "2031-10-12",
        }
        answer = self.change(**new)
        self.assertEqual(answer.status_code, 200)
        host = answer.json()["host"]
        self.assertEqual({name: host["event"][name] for name in new}, {**new, "name": "Autumn Feast"})
        self.assertEqual(host["event"]["when_line"], "Friday, October 10, 2031, at 1:30 pm Eastern")
        # The message the host sends, the dinner table, and a guest's card.
        self.assertEqual(host["message"]["text"], "You're invited to Autumn Feast at the Birch barn in Oak Hollow on Friday, October 10, 2031, at 1:30 pm Eastern. Kindly reply here by October 1:")
        self.assertEqual(host["own"]["household"], "Birch")
        card = a_guest().get("/api/invite").json()["event"]
        self.assertEqual((card["name"], card["when_line"], card["place_line"], card["reply_line"]), ("Autumn Feast", "Friday, October 10, 2031, at 1:30 pm Eastern", "At the Birch barn in Oak Hollow.", "Kindly reply by October 1."))
        # The moment itself: half past one in New York is half past five in the evening in UTC, in October.
        saved = Event.objects.get()
        self.assertEqual(saved.starts_at, datetime.datetime(2031, 10, 10, 17, 30, tzinfo=datetime.UTC))
        self.assertEqual((saved.reply_by, saved.last_day), (datetime.date(2031, 10, 1), datetime.date(2031, 10, 12)))
        # The answer has the card and the calendar links too: the host's page follows from this one answer.
        self.assertEqual(answer.json()["event"], card)
        self.assertIn("dates=20311010T173000Z", answer.json()["calendar"]["google"])

    def test_a_change_names_only_what_it_changes_so_two_tabs_do_not_undo_each_other(self):
        # One tab changes the name. Another tab, which still shows the old name, changes only the place.
        self.assertEqual(self.change(name="Autumn Feast").status_code, 200)
        other_tab = a_host()
        self.assertEqual(send(other_tab, {"place_line": "At the Birch barn in Oak Hollow."}, "/api/host/event").status_code, 200)
        saved = Event.objects.get()
        self.assertEqual((saved.name, saved.place_line), ("Autumn Feast", "At the Birch barn in Oak Hollow."))
        # A change is checked against the event as it is now, not as that tab saw it: the day moved earlier in
        # one tab, and the other tab's day to reply by is then after the event.
        self.assertEqual(self.change(day="2031-09-25", reply_by="2031-09-20").status_code, 200)
        self.refused("reply_by", "The day to reply by is after the event. Please pick the event's day or an earlier one.", reply_by="2031-09-28")

    def test_each_text_has_its_limits(self):
        for field, most, missing in (
            ("name", 120, "Please type the event's name."),
            ("place_line", 200, "Please type where it is, in words for a guest."),
            ("host_name", 120, "Please type the host's name."),
            ("host_household", 60, "Please type the host's family name."),
        ):
            self.refused(field, missing, **{field: "   "})
            self.refused(field, f"That is too long: {most} characters at most.", **{field: "x" * (most + 1)})
            self.assertEqual(self.change(**{field: "x" * most}).status_code, 200, field)
        # A family name with no letter or number in it names no family.
        self.refused("host_household", "Please type the host's family name.", host_household="...")

    def test_the_family_rows_refusal_names_the_row_as_the_panel_does_for_each_gathering(self):
        # The Event panel calls the row "Your name at the table" under Friends and Just one person (#264).
        for gathering, words in (
            (Event.FAMILIES, "Please type the host's family name."),
            (Event.FRIENDS, "Please type your name at the table."),
            (Event.ONE, "Please type your name at the table."),
        ):
            Event.objects.update(gathering=gathering)
            for empty in ("   ", "..."):
                self.refused("host_household", words, host_household=empty)
            # A change of the gathering in the same change: the words are the new gathering's.
            Event.objects.update(gathering=Event.FRIENDS if gathering == Event.FAMILIES else Event.FAMILIES)
            self.refused("host_household", words, host_household="   ", gathering=gathering)

    def test_the_day_the_time_and_the_zone_must_be_real(self):
        self.refused("day", "Please pick the day.", day="")
        self.refused("day", "Please pick the day.", day="2031-02-30")
        self.refused("time", "Please pick the time.", time="")
        # A time is an hour and a minute, as the form's box gives them: no seconds, no zone of its own.
        for not_a_time in ("25:00", "18:60", "18:00:30", "18:00+02:00", "6pm", "1800"):
            self.refused("time", "Please pick the time.", time=not_a_time)
        for not_a_day in ("20311003", "2031-W40-5", "2031-10-03T18:00", "October 3"):
            self.refused("day", "Please pick the day.", day=not_a_day)
        self.refused("time_zone", "Please pick one of the time zones.", time_zone="Mars/Olympus_Mons")
        # A zone that is none of the four is kept only by an event that has it already.
        self.refused("time_zone", "Please pick one of the time zones.", time_zone="Europe/Berlin")
        Event.objects.update(time_zone="Europe/Berlin")
        self.assertEqual(self.change(time_zone="Europe/Berlin").status_code, 200)
        self.assertEqual(self.host.get("/api/host").json()["event"]["zones"][-1], {"name": "Europe/Berlin", "says": "Europe/Berlin"})

    def test_a_time_that_the_clocks_skip_is_refused_and_one_they_repeat_is_the_first_of_the_two(self):
        # On March 9, 2031, the clocks in Chicago go from 2:00 to 3:00: half past two does not happen.
        spring = {"day": "2031-03-09", "reply_by": "2031-03-01", "last_day": "2031-06-15"}
        self.refused("time", "That time does not happen on that day: the clocks go forward over it. Please pick another time.", time="02:30", **spring)
        self.assertEqual(self.change(time="03:30", **spring).status_code, 200)
        # On November 2, 2031, half past one happens twice. The first one is taken: 6:30 in UTC, not 7:30.
        self.assertEqual(self.change(day="2031-11-02", time="01:30", reply_by="2031-11-01", last_day="2031-11-03").status_code, 200)
        self.assertEqual(Event.objects.get().starts_at, datetime.datetime(2031, 11, 2, 6, 30, tzinfo=datetime.UTC))
        self.assertEqual(self.host.get("/api/host").json()["event"]["time"], "01:30")

    def test_the_reply_by_date_is_on_the_events_day_or_before_it(self):
        self.refused("reply_by", "Please pick a day to reply by.", reply_by="")
        self.refused("reply_by", "The day to reply by is after the event. Please pick the event's day or an earlier one.", reply_by="2031-10-04")
        self.assertEqual(self.change(reply_by="2031-10-03").status_code, 200)

    def test_the_last_day_is_on_the_events_day_or_after_it_and_not_before_today(self):
        self.refused("last_day", "Please pick the invitation's last day.", last_day="")
        self.refused("last_day", "The invitation's last day is before the event. Please pick the event's day or a later one.", last_day="2031-10-02")
        self.assertEqual(self.change(last_day="2031-10-03").status_code, 200)
        # An event that is over, with a last day that is over too: the link would open nothing, for the host too.
        self.refused("last_day", "That day is past: the link would open nothing, for you too. Please pick today or a later day.", day="2031-06-01", reply_by="2031-06-01", last_day="2031-06-14")
        # Today is June 15 in Chicago: the last day may be today.
        self.assertEqual(self.change(day="2031-06-01", reply_by="2031-06-01", last_day="2031-06-15").status_code, 200)

    def test_two_dates_that_disagree_are_refused_at_the_date_that_was_changed_with_what_to_change_first(self):
        # The panel saves one box at a time: the host who moves the day reads at the day what stands in its way.
        self.refused("day", "The invitation's last day, October 4, is before this day. Change the last day first.", day="2031-10-05")
        self.refused("day", "The day to reply by, September 20, is after this day. Change that day first.", day="2031-09-19")
        # In that order, each step is taken.
        self.assertEqual(self.change(last_day="2031-10-06").status_code, 200)
        self.assertEqual(self.change(day="2031-10-05").status_code, 200)
        # A change that names both dates is about the other one, as before.
        self.refused("last_day", "The invitation's last day is before the event. Please pick the event's day or a later one.", day="2031-10-08", last_day="2031-10-07")

    def test_the_day_with_the_other_dates_moved_as_far_is_one_change_checked_together(self):
        # The panel moves reply by and the last day with the day (the host, 2026-10-18): the three come in one change,
        # and the day may pass both of the old dates.
        self.assertEqual(self.change(day="2031-12-24", reply_by="2031-12-11", last_day="2031-12-25").status_code, 200)
        self.assertEqual((Event.objects.get().reply_by, Event.objects.get().last_day), (datetime.date(2031, 12, 11), datetime.date(2031, 12, 25)))

    def test_a_last_day_moved_with_the_day_into_the_past_is_refused_at_the_day(self):
        # Today is June 15. The day moves 124 days back, and the last day with it, to June 2: the host is at the
        # day's box, and the last day moved by itself.
        self.refused("day", "The last day would be past. Pick a later day, or change the last day first.", day="2031-06-01", reply_by="2031-05-19", last_day="2031-06-02")
        # A last day that the host typed is refused at its own box, as before.
        self.refused("last_day", "That day is past: the link would open nothing, for you too. Please pick today or a later day.", day="2031-06-01", reply_by="2031-06-01", last_day="2031-06-14")

    def test_a_guest_and_a_stranger_are_refused_and_so_is_a_request_from_another_page(self):
        for browser in (a_guest(), Client()):
            answer = send(browser, AS_IT_IS, "/api/host/event")
            self.assertEqual((answer.status_code, answer.json()), (403, {"error": LOCKED}))
        forged = send(self.host, {**AS_IT_IS, "name": "Not this"}, "/api/host/event", headers={"Origin": "https://elsewhere.example"})
        self.assertEqual(forged.status_code, 403)
        self.assertEqual(Event.objects.get().name, "Harvest Supper")

    def test_a_change_leaves_one_line_with_the_fields_names_and_never_what_was_typed(self):
        new = {"name": "A secret supper", "place_line": "At a place nobody knows."}
        self.change(**new)
        self.assertEqual(self.log, "event: changed: name, place_line\n")
        # The same form sent again changes nothing.
        self.change(**new)
        self.assertEqual(self.log, "event: changed: nothing\n")
        self.change(name="", place_line="At another place.")
        self.assertEqual(self.log, "event: change refused: name\n")
        # The day and the time are named as the form names them.
        self.change(time="19:15")
        self.assertEqual(self.log, "event: changed: time\n")
        self.change(day="2031-10-02", time="18:00", time_zone="America/Denver")
        self.assertEqual(self.log, "event: changed: day, time, time_zone\n")
        # A field that is sent with the words it has already is no change.
        self.change(name="A secret supper", host_name="Cara Cedar")
        self.assertEqual(self.log, "event: changed: host_name\n")

    def test_a_reply_made_before_a_change_of_the_day_is_kept(self):
        send(a_guest(), YES)
        self.assertEqual(self.change(day="2031-10-17", last_day="2031-10-18").status_code, 200)
        self.assertEqual(self.host.get("/api/host").json()["totals"]["replied"], 1)


@override_settings(INVITE_CODE=CODE, HOST_CODE=HOST)
class EventTrialTest(AtAKnownTime):
    """A trial: the host tries changes to the event, and each is checked as a saved change is. Nothing is saved
    until the host uses them, and then all of them are saved, or none."""

    def setUp(self):
        super().setUp()
        self.event = a_supper()
        self.host = a_host()

    def tried(self, change, tried=None, browser=None):
        with contextlib.redirect_stderr(io.StringIO()) as log:
            answer = send(browser or self.host, {"tried": tried or {}, "change": change}, "/api/host/event/try")
        self.log = log.getvalue()
        return answer

    def test_a_tried_change_is_checked_and_shown_as_a_saved_one_and_nothing_is_saved(self):
        before = Event.objects.values().get()
        guest = a_guest()
        card = guest.get("/api/invite").json()["event"]
        answer = self.tried({"name": "Autumn Feast", "day": "2031-10-10", "time": "13:30", "time_zone": "America/New_York", "reply_by": "2031-10-01", "last_day": "2031-10-12"})
        self.assertEqual(answer.status_code, 200)
        shown = answer.json()
        # The form as it would be, and the card as a guest would read it.
        self.assertEqual((shown["record"]["name"], shown["record"]["day"], shown["record"]["when_line"]), ("Autumn Feast", "2031-10-10", "Friday, October 10, 2031, at 1:30 pm Eastern"))
        self.assertEqual(
            (shown["event"]["name"], shown["event"]["when_line"], shown["event"]["reply_line"], shown["event"]["reply_by"], shown["event"]["starts_at"]),
            ("Autumn Feast", "Friday, October 10, 2031, at 1:30 pm Eastern", "Kindly reply by October 1.", "2031-10-01", "2031-10-10T17:30:00Z"),
        )
        # Nothing is saved: the database, a guest's card, and the host's own view are as they were.
        self.assertEqual(Event.objects.values().get(), before)
        self.assertEqual(guest.get("/api/invite").json()["event"], card)
        self.assertEqual(self.host.get("/api/host").json()["event"]["name"], "Harvest Supper")
        self.assertEqual(self.log, "event: tried: name, day, time, time_zone, reply_by, last_day\n")

    def test_a_tried_change_is_refused_with_the_words_and_the_field_of_a_saved_one(self):
        for field, words, change in (
            ("name", "Please type the event's name.", {"name": "   "}),
            ("time", "Please pick the time.", {"time": "25:00"}),
            ("reply_by", "The day to reply by is after the event. Please pick the event's day or an earlier one.", {"reply_by": "2031-10-04"}),
            ("day", "The invitation's last day, October 4, is before this day. Change the last day first.", {"day": "2031-10-05"}),
        ):
            answer = self.tried(change)
            self.assertEqual((answer.status_code, answer.json()), (400, {"error": words, "field": field}), change)
            self.assertEqual(self.log, f"event: try refused: {field}\n")

    def test_a_tried_family_row_is_named_by_the_drafts_gathering(self):
        # The panel names the row by the draft's gathering, so a draft that picked Friends gets the words of Friends.
        for tried, words in (
            ({}, "Please type the host's family name."),
            ({"gathering": Event.FRIENDS}, "Please type your name at the table."),
            ({"gathering": Event.ONE}, "Please type your name at the table."),
        ):
            answer = self.tried({"host_household": "   "}, tried=tried)
            self.assertEqual((answer.status_code, answer.json()), (400, {"error": words, "field": "host_household"}), tried)

    def test_tried_changes_build_on_each_other_and_the_new_one_alone_is_named(self):
        # The last day was tried first: then the later day is taken.
        answer = self.tried({"day": "2031-10-05"}, tried={"last_day": "2031-10-06"})
        self.assertEqual(answer.status_code, 200)
        self.assertEqual((answer.json()["record"]["day"], answer.json()["record"]["last_day"]), ("2031-10-05", "2031-10-06"))
        # A refusal is said at the box of the new change, with what to change first, as for a saved change.
        answer = self.tried({"day": "2031-10-08"}, tried={"last_day": "2031-10-06"})
        self.assertEqual(answer.json(), {"error": "The invitation's last day, October 6, is before this day. Change the last day first.", "field": "day"})
        self.assertEqual(Event.objects.get().last_day, datetime.date(2031, 10, 4))

    def use(self, changes, a_picture=None, browser=None, built_in=False, framing=None, **more):
        """ "Save changes": every change of the draft, and its picture with its framing when there is one, or the
        built-in picture, in one request."""
        sent = {"changes": json.dumps(changes)}
        if a_picture is not None:
            sent["picture"] = SimpleUploadedFile("picture.jpg", a_picture, "image/jpeg")
        if framing is not None:
            sent["framing"] = framing if isinstance(framing, str) else json.dumps(framing)
        if built_in:
            sent["built_in"] = "true"
        with contextlib.redirect_stderr(io.StringIO()) as log:
            answer = (browser or self.host).post("/api/host/event/use", sent, **more)
        self.log = log.getvalue()
        return answer

    def test_the_tried_changes_are_used_all_at_once_with_the_tried_picture(self):
        answer = self.use({"name": "Autumn Feast", "day": "2031-10-05", "last_day": "2031-10-06"}, a_jpeg())
        self.assertEqual(answer.status_code, 200)
        saved = Event.objects.get()
        self.assertEqual((saved.name, saved.last_day), ("Autumn Feast", datetime.date(2031, 10, 6)))
        self.assertTrue(EventPicture.objects.exists())
        # The answer is a saved change's: the host's view, the card, and the calendar links.
        self.assertEqual(answer.json()["event"]["name"], "Autumn Feast")
        self.assertEqual(answer.json()["event"]["picture"], answer.json()["host"]["event"]["picture"])
        self.assertNotEqual(answer.json()["event"]["picture"], "")
        # Words alone, and a picture alone, are used too.
        self.assertEqual(self.use({"name": "Winter Feast"}).status_code, 200)
        self.assertEqual(Event.objects.get().name, "Winter Feast")
        self.assertEqual(self.use({}, a_jpeg(colour=(10, 20, 30))).status_code, 200)

    def test_nothing_is_used_when_one_part_is_refused(self):
        # A picture that cannot be read: the words are not saved either.
        answer = self.use({"name": "Autumn Feast"}, b"not a picture")
        self.assertEqual((answer.status_code, answer.json()), (400, {"error": "That file is not a picture this site can read. Please choose another one.", "field": "picture"}))
        self.assertEqual(Event.objects.get().name, "Harvest Supper")
        # Words that the event as it is now refuses: the picture is not kept either. The day to reply by was good
        # when it was tried; then another tab moved the day before it.
        self.assertEqual(send(a_host(), {"day": "2031-09-25"}, "/api/host/event").status_code, 200)
        answer = self.use({"name": "Autumn Feast", "reply_by": "2031-09-28"}, a_jpeg())
        self.assertEqual(answer.json(), {"error": "The day to reply by is after the event. Please pick the event's day or an earlier one.", "field": "reply_by"})
        self.assertEqual(Event.objects.get().name, "Harvest Supper")
        self.assertFalse(EventPicture.objects.exists())
        # Changes that are not a form's changes are not understood.
        self.assertEqual(self.use("not a form").status_code, 400)
        self.assertEqual(self.use({"name": 7}).status_code, 400)

    def test_the_built_in_picture_is_saved_with_the_words_or_not_at_all(self):
        self.assertEqual(self.use({}, a_jpeg()).status_code, 200)
        # Words that are refused: the host's own picture stays.
        answer = self.use({"name": "   "}, built_in=True)
        self.assertEqual(answer.json()["field"], "name")
        self.assertTrue(EventPicture.objects.exists())
        # Good words: both are saved, and the card asks for the built-in picture.
        answer = self.use({"name": "Autumn Feast"}, built_in=True)
        self.assertEqual(answer.status_code, 200)
        self.assertEqual((Event.objects.get().name, answer.json()["event"]["picture"]), ("Autumn Feast", ""))
        self.assertFalse(EventPicture.objects.exists())
        # A picture and the built-in picture at once is not understood.
        self.assertEqual(self.use({}, a_jpeg(), built_in=True).json()["error"], NOT_UNDERSTOOD)
        self.assertFalse(EventPicture.objects.exists())

    def test_a_picture_is_saved_with_its_framing_and_every_guest_gets_it_framed_from_the_first_paint(self):
        framing = {"phone": {"x": 0.2, "y": 0.5, "zoom": 1.8}, "computer": {"x": 0.5, "y": 0.75, "zoom": 1}}
        answer = self.use({"name": "Autumn Feast"}, a_jpeg(), framing=framing)
        self.assertEqual(answer.status_code, 200, answer.content)
        self.assertEqual(answer.json()["event"]["framing"], framing)
        kept = EventPicture.objects.get()
        self.assertEqual((kept.phone_x, kept.phone_zoom, kept.computer_y), (0.2, 1.8, 0.75))
        self.assertIn(", phone 0.20 0.50 1.80, computer 0.50 0.75 1.00\n", self.log)
        guest = a_guest()
        self.assertEqual(guest.get("/api/invite").json()["event"]["framing"], framing)
        # The page itself has it, beside the picture's address: the first paint is framed. A screen in the middle
        # needs nothing; a screen out of it gets both its numbers.
        self.assertContains(guest.get("/"), f'style="--photo:url(/api/photo?v={kept.mark});--phone-at:20.00% 50.00%;--phone-zoom:1.800;--computer-at:50.00% 75.00%;--computer-zoom:1.000">')
        # A new picture with no framing, from a page from before, starts in the middle.
        self.assertEqual(self.use({}, a_jpeg(colour=(10, 20, 30))).status_code, 200)
        self.assertEqual(guest.get("/api/invite").json()["event"]["framing"], {screen: {"x": 0.5, "y": 0.5, "zoom": 1.0} for screen in ("phone", "computer")})
        self.assertContains(guest.get("/"), f'style="--photo:url(/api/photo?v={EventPicture.objects.get().mark})">')
        # The built-in picture takes the row away, and its framing with it.
        self.assertEqual(self.use({}, built_in=True).status_code, 200)
        self.assertEqual(guest.get("/api/invite").json()["event"]["framing"]["phone"], {"x": 0.5, "y": 0.5, "zoom": 1.0})

    def test_a_framing_that_could_show_a_gap_or_has_no_picture_is_refused_and_nothing_is_saved(self):
        middle = {"x": 0.5, "y": 0.5, "zoom": 1}
        wrong = [
            {"phone": {**middle, "zoom": 0.9}, "computer": middle},
            {"phone": {**middle, "zoom": 3.5}, "computer": middle},
            {"phone": {**middle, "x": -0.1}, "computer": middle},
            {"phone": middle, "computer": {**middle, "y": 1.2}},
            {"phone": {**middle, "x": "0.5"}, "computer": middle},
            {"phone": middle},
            {"phone": middle, "computer": middle, "tablet": middle},
            '{"phone": {"x": NaN, "y": 0.5, "zoom": 1}, "computer": {"x": 0.5, "y": 0.5, "zoom": 1}}',
            "not a framing",
        ]
        for framing in wrong:
            answer = self.use({"name": "Autumn Feast"}, a_jpeg(), framing=framing)
            self.assertEqual((answer.status_code, answer.json()), (400, {"error": NOT_UNDERSTOOD, "field": "picture"}), framing)
            self.assertEqual(self.log, "event: picture refused: framing\n")
        # A framing with no picture of its own frames nothing.
        answer = self.use({"name": "Autumn Feast"}, framing={"phone": middle, "computer": middle})
        self.assertEqual(answer.status_code, 400)
        self.assertEqual(Event.objects.get().name, "Harvest Supper")
        self.assertFalse(EventPicture.objects.exists())

    def test_the_picture_in_use_is_framed_anew_with_no_file_sent_and_its_file_stays_as_it_was(self):
        self.assertEqual(self.use({}, a_jpeg()).status_code, 200)
        before = EventPicture.objects.get()
        framing = {"phone": {"x": 1, "y": 0.5, "zoom": 1}, "computer": {"x": 0.25, "y": 0.4, "zoom": 2}}
        answer = self.use({"name": "Autumn Feast"}, framing=framing)
        self.assertEqual(answer.status_code, 200, answer.content)
        self.assertEqual(answer.json()["event"]["framing"], framing)
        self.assertEqual(answer.json()["host"]["event"]["framing"], framing)
        self.assertEqual(answer.json()["event"]["picture"], before.mark)
        self.assertEqual(self.log, "event: changed: name\nevent: picture framed: phone 1.00 0.50 1.00, computer 0.25 0.40 2.00\n")
        after = EventPicture.objects.get()
        self.assertEqual((bytes(after.picture), after.mark, after.width, after.height), (bytes(before.picture), before.mark, before.width, before.height))
        self.assertEqual(Event.objects.get().name, "Autumn Feast")
        guest = a_guest()
        self.assertEqual(guest.get("/api/invite").json()["event"]["framing"], framing)
        self.assertContains(guest.get("/"), f'style="--photo:url(/api/photo?v={before.mark});--phone-at:100.00% 50.00%;--phone-zoom:1.000;--computer-at:25.00% 40.00%;--computer-zoom:2.000">')
        # A framing that is not one, or one sent with the built-in picture, saves nothing: words, file, or framing.
        for wrong, built_in in (({"phone": framing["phone"], "computer": {"x": 0.5, "y": 0.5, "zoom": 4}}, False), (framing, True)):
            answer = self.use({"name": "Winter Feast"}, framing=wrong, built_in=built_in)
            self.assertEqual((answer.status_code, answer.json()), (400, {"error": NOT_UNDERSTOOD, "field": "picture"}), wrong)
            self.assertEqual(self.log, "event: picture refused: framing\n")
            self.assertEqual(Event.objects.get().name, "Autumn Feast")
            self.assertEqual(guest.get("/api/invite").json()["event"]["framing"], framing)

    def test_a_framing_with_the_built_in_picture_in_use_frames_nothing_and_saves_nothing(self):
        middle = {"x": 0.5, "y": 0.5, "zoom": 1}
        answer = self.use({"name": "Autumn Feast"}, framing={"phone": {**middle, "zoom": 2}, "computer": middle})
        self.assertEqual((answer.status_code, answer.json()), (400, {"error": NOT_UNDERSTOOD, "field": "picture"}))
        # The change is checked first, and then given up with the framing.
        self.assertTrue(self.log.endswith("event: picture refused: framing\n"), self.log)
        self.assertEqual(Event.objects.get().name, "Harvest Supper")
        self.assertFalse(EventPicture.objects.exists())

    def test_code_from_before_the_framing_keeps_a_picture_in_the_middle(self):
        # The columns arrive on a site before the code that knows them: an insert that names none of them.
        with connection.cursor() as cursor:
            cursor.execute("insert into events_eventpicture (event_id, picture, mark, width, height, changed_at) values (%s, %s, 'abc123', 800, 600, now())", [Event.objects.get().pk, b"jpeg"])
        kept = EventPicture.objects.get()
        self.assertEqual([kept.phone_x, kept.phone_y, kept.phone_zoom, kept.computer_x, kept.computer_y, kept.computer_zoom], [0.5, 0.5, 1.0, 0.5, 0.5, 1.0])

    def test_a_theme_is_tried_as_any_change_and_saved_only_with_the_draft(self):
        guest = a_guest()
        self.assertEqual(guest.get("/api/invite").json()["event"]["theme"], "thanksgiving")
        answer = self.tried({"theme": "christmas-santa"})
        self.assertEqual((answer.status_code, answer.json()["record"]["theme"], answer.json()["event"]["theme"]), (200, "christmas-santa", "christmas-santa"))
        self.assertEqual(Event.objects.get().theme, "thanksgiving")
        self.assertEqual(self.log, "event: tried: theme\n")
        # A theme there is not.
        for wrong in ("no-such-theme", "", "Christmas-Santa"):
            refused = self.tried({"theme": wrong})
            self.assertEqual((refused.status_code, refused.json()), (400, {"error": "Please pick one of the themes.", "field": "theme"}), wrong)
        # Saved with the draft: the host's view and a guest's card say it.
        self.assertEqual(self.use({"theme": "christmas-angel", "name": "Christmas"}).status_code, 200)
        self.assertEqual(Event.objects.get().theme, "christmas-angel")
        self.assertEqual(guest.get("/api/invite").json()["event"]["theme"], "christmas-angel")
        self.assertEqual(self.host.get("/api/host").json()["event"]["theme"], "christmas-angel")

    def test_every_theme_in_the_list_can_be_tried_and_fits_its_column(self):
        for key in THEMES:
            self.assertEqual(self.tried({"theme": key}).status_code, 200, key)
            Event.objects.update(theme=key)

    def test_the_database_itself_gives_an_event_thanksgiving(self):
        # The column arrives on a site before the code that knows it: the older code names no theme.
        Event.objects.update(theme="christmas-angel")
        with connection.cursor() as cursor:
            cursor.execute("update events_event set theme = default")
        self.assertEqual(Event.objects.get().theme, "thanksgiving")

    def test_only_the_host_uses_changes_and_not_from_another_sites_page(self):
        for browser in (a_guest(), Client()):
            self.assertEqual(self.use({"name": "Not this"}, browser=browser).status_code, 403)
        self.assertEqual(self.use({"name": "Not this"}, HTTP_ORIGIN="https://elsewhere.example").status_code, 403)
        self.assertEqual(Event.objects.get().name, "Harvest Supper")

    def test_a_guest_and_a_stranger_are_refused_and_so_is_a_request_from_another_page(self):
        for browser in (a_guest(), Client()):
            answer = self.tried({"name": "Not this"}, browser=browser)
            self.assertEqual((answer.status_code, answer.json()), (403, {"error": LOCKED}))
        forged = send(self.host, {"tried": {}, "change": {"name": "Not this"}}, "/api/host/event/try", headers={"Origin": "https://elsewhere.example"})
        self.assertEqual(forged.status_code, 403)
