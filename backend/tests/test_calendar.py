"""The event as a calendar entry. It never holds an address."""

from urllib.parse import parse_qs, urlparse

from django.test import Client, override_settings

from events import calendar
from events.invites import OLD_TAB_CALENDAR
from events.models import Dish, Event

from .test_access import CODE, AtAKnownTime, a_supper, an_event
from .test_host import HOST, choose
from .test_invites import entered
from .test_replies import YES, a_guest, send

NOTE = "No nuts, please"
OWN_WORDS = "Grandma's secret stuffing"
NAMES = "Karl and Ute"


@override_settings(INVITE_CODE=CODE)
class CalendarTest(AtAKnownTime):
    def test_the_file_opens_only_with_the_link(self):
        address = calendar.address(an_event())
        self.assertEqual(self.client.get(address).status_code, 403)
        self.client.get("/", {"k": CODE})
        answer = self.client.get(address)
        self.assertEqual((answer.status_code, answer["Content-Type"]), (200, "text/calendar; charset=utf-8"))

    def test_the_entry_is_the_event_for_three_hours_with_no_address(self):
        event = an_event()  # it starts at 23:00 UTC
        lines = calendar.file(event).split("\r\n")
        self.assertEqual((lines[0], lines[-2], lines[-1]), ("BEGIN:VCALENDAR", "END:VCALENDAR", ""))
        self.assertIn("DTSTART:20311003T230000Z", lines)
        self.assertIn("DTEND:20311004T020000Z", lines)
        self.assertIn("SUMMARY:Harvest Supper", lines)
        self.assertEqual(lines.count("BEGIN:VEVENT"), lines.count("END:VEVENT"))
        location = next(line for line in lines if line.startswith("LOCATION:"))
        self.assertEqual(location, "LOCATION:At the Alder home in Maple Grove")
        self.assertFalse(any(ch.isdigit() for ch in location))

    def test_the_entry_has_one_alarm_the_day_before_its_start(self):
        lines = calendar.file(an_event()).split("\r\n")
        self.assertEqual(lines.count("BEGIN:VALARM"), 1)
        alarm = lines[lines.index("BEGIN:VALARM") : lines.index("END:VALARM") + 1]
        self.assertLess(lines.index("END:VALARM"), lines.index("END:VEVENT"))
        self.assertIn("TRIGGER:-P1D", alarm)
        self.assertIn("ACTION:DISPLAY", alarm)
        self.assertIn("DESCRIPTION:Harvest Supper", alarm)

    def test_a_long_or_marked_name_keeps_the_file_well_formed(self):
        event = an_event(name="Birch, Rowan; and Cedar\nat the lake " + "x" * 70)
        lines = calendar.file(event).split("\r\n")
        self.assertTrue(all(len(line.encode()) <= 75 for line in lines))
        # A line that goes on starts with a space. Joined again, the name is whole, with its marks escaped.
        whole = "\r\n".join(lines).replace("\r\n ", "").split("\r\n")
        self.assertIn("SUMMARY:Birch" + chr(92) + ", Rowan" + chr(92) + "; and Cedar at the lake " + "x" * 70, whole)

    def test_each_link_names_the_invitation_its_page_shows_and_an_older_tab_gets_no_other(self):
        """A family opened Harvest Supper, then Winter Tea, in one browser. The guest cookie names Winter Tea now."""
        harvest = an_event()
        winter = an_event(name="Winter Tea", guest_code="winter-code")
        family = Client()
        family.get("/", {"k": CODE})
        harvest_file = family.get("/api/invite").json()["calendar"]["file"]
        family.get("/", {"k": "winter-code"})
        winter_file = family.get("/api/invite").json()["calendar"]["file"]
        self.assertNotEqual(harvest_file, winter_file)
        self.assertIn(f"SUMMARY:{winter.name}", family.get(winter_file).content.decode())
        old_tab = family.get(harvest_file)
        self.assertEqual(old_tab.status_code, 409)
        self.assertNotIn(b"Winter Tea", old_tab.content)
        self.assertNotIn(b"BEGIN:VCALENDAR", old_tab.content)
        self.assertIn(OLD_TAB_CALENDAR.encode(), old_tab.content)
        # Opened again, the first link is the cookie's again, and its file is its own.
        family.get("/", {"k": CODE})
        self.assertIn(f"SUMMARY:{harvest.name}", family.get(harvest_file).content.decode())
        self.assertEqual(family.get(winter_file).status_code, 409)

    def test_a_file_address_opens_nothing_for_a_stranger_or_for_an_invitation_the_browser_has_no_code_for(self):
        an_event()
        hidden = an_event(name="Secret Tea", guest_code="secret-code")
        address = f"/api/calendar/{hidden.pk}/calendar.ics"
        stranger = self.client.get(address)
        self.assertEqual(stranger.status_code, 403)
        self.assertNotIn(b"Secret Tea", stranger.content)
        guest = Client()
        guest.get("/", {"k": CODE})
        for asked in (address, f"/api/calendar/{hidden.pk + 1000}/calendar.ics"):
            answer = guest.get(asked)
            self.assertEqual(answer.status_code, 409, asked)
            self.assertNotIn(b"Secret Tea", answer.content)
            self.assertNotIn(b"BEGIN:VCALENDAR", answer.content)
        self.assertEqual(guest.get("/api/calendar.ics").status_code, 404)

    @override_settings(HOST_CODE=HOST)
    def test_the_hosts_tab_gets_the_file_of_the_invitation_it_shows_and_no_other(self):
        """The host's practice reply and "See it as a guest" show the same links as the page they are on."""
        harvest = an_event()
        winter = an_event(name="Winter Tea", guest_code="winter-code")
        host = entered()
        choose(host, harvest.pk)
        harvest_file = host.get("/api/invite").json()["calendar"]["file"]
        self.assertIn(b"SUMMARY:Harvest Supper", host.get(harvest_file).content)
        # Another tab of this browser chooses Winter Tea.
        choose(host, winter.pk)
        old_tab = host.get(harvest_file)
        self.assertEqual(old_tab.status_code, 409)
        self.assertNotIn(b"BEGIN:VCALENDAR", old_tab.content)
        self.assertIn(OLD_TAB_CALENDAR.encode(), old_tab.content)
        self.assertIn(b"SUMMARY:Winter Tea", host.get(host.get("/api/invite").json()["calendar"]["file"]).content)

    def test_the_google_link_holds_the_same_times_and_place(self):
        asked = parse_qs(urlparse(calendar.google(an_event())).query)
        self.assertEqual(asked, {"action": ["TEMPLATE"], "text": ["Harvest Supper"], "dates": ["20311003T230000Z/20311004T020000Z"], "location": ["At the Alder home in Maple Grove"]})


def _unfolded(text: str) -> list[str]:
    return text.replace("\r\n ", "").split("\r\n")


def _description(text: str) -> str | None:
    """The entry's own description, not its alarm's."""
    lines = _unfolded(text)
    found = [line.removeprefix("DESCRIPTION:") for line in lines[: lines.index("BEGIN:VALARM")] if line.startswith("DESCRIPTION:")]
    return found[0] if found else None


@override_settings(INVITE_CODE=CODE)
class WhatYouBringTest(AtAKnownTime):
    """The entry of a household that is coming says what it brings and how many come: the menu's labels and the
    number, never the names, the note for the cook, or the household's own words for "Other"."""

    def setUp(self):
        super().setUp()
        self.event = a_supper()
        self.family = a_guest()

    def reply(self, **change):
        answer = send(self.family, {**YES, "names": NAMES, "food_note": NOTE, **change})
        self.assertEqual(answer.status_code, 200, answer.content)
        return answer.json()

    def entry(self) -> tuple[str, dict]:
        """The file and the Google link that this browser's page gets now."""
        links = self.family.get("/api/invite").json()["calendar"]
        return self.family.get(links["file"]).content.decode(), parse_qs(urlparse(links["google"]).query)

    def test_a_household_with_dishes_gets_its_dishes_and_its_number(self):
        saved = self.reply(headcount=3, dishes=["salad", "rolls", "other"], other_detail=OWN_WORDS)
        said = "You're bringing: Salad, Rolls and butter · 3 coming"
        text, google = self.entry()
        # The file escapes its own marks (`_text`); Google's link holds the words as they are.
        self.assertEqual(_description(text), said.replace(",", "\\,"))
        self.assertEqual(google["details"], [said])
        # The page gets the same link at once, with the saved reply.
        self.assertEqual(parse_qs(urlparse(saved["calendar"]["google"]).query)["details"], [said])
        for private in (NAMES, NOTE, OWN_WORDS):
            self.assertNotIn(private, " ".join(_unfolded(text)))
            self.assertNotIn(private, str(google))

    def test_with_no_food_a_household_gets_its_number(self):
        # The dishes picked before the host chose no food stay with the reply; the entry does not ask for them.
        self.reply(headcount=3, dishes=["salad"])
        Event.objects.filter(pk=self.event.pk).update(meal=Event.NO_FOOD)
        text, google = self.entry()
        self.assertEqual(_description(text), "3 coming")
        self.assertEqual(google["details"], ["3 coming"])

    def test_one_person_gets_the_dishes_and_no_number(self):
        Event.objects.filter(pk=self.event.pk).update(gathering=Event.ONE)
        self.reply(dishes=["salad"])
        text, google = self.entry()
        self.assertEqual(_description(text), "You're bringing: Salad")
        self.assertEqual(google["details"], ["You're bringing: Salad"])

    def test_no_reply_and_a_no_get_no_description(self):
        text, google = self.entry()
        self.assertIsNone(_description(text))
        self.assertNotIn("details", google)
        # A Yes with dishes, changed to a No.
        self.reply(headcount=3, dishes=["salad"])
        self.reply(coming=False, headcount=0, names="", dishes=[])
        text, google = self.entry()
        self.assertIsNone(_description(text))
        self.assertNotIn("details", google)

    @override_settings(HOST_CODE=HOST)
    def test_the_hosts_browser_gets_no_households_description(self):
        """Not even when the host replied from this browser as a guest first: the host replies for many households."""
        self.reply(dishes=["salad"])
        for host in (entered(), self.family):
            host.get("/", {"host": HOST})
            choose(host, self.event.pk)
            links = host.get("/api/invite").json()["calendar"]
            self.assertIsNone(_description(host.get(links["file"]).content.decode()))
            self.assertNotIn("details", parse_qs(urlparse(links["google"]).query))

    def test_a_label_with_the_files_marks_is_escaped(self):
        Dish.objects.filter(event=self.event, key="salad").update(label="Salad, green; fresh")
        self.reply(headcount=2, dishes=["salad"])
        text, _ = self.entry()
        self.assertEqual(_description(text), "You're bringing: Salad\\, green\\; fresh · 2 coming")
