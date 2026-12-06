"""The reminder picture the host sends: the look's moving picture with a strip under it, who may get one, and when."""

import contextlib
import datetime
import io

from django.test import Client, SimpleTestCase, override_settings
from PIL import Image, ImageSequence

from events import mail, reminder
from events.models import Dish, Event, Reply
from events.theme_list import THEMES

from .test_access import CODE, LOCKED, NOW, AtAKnownTime, a_supper
from .test_hide_and_delete import HIDDEN_NOW, hide
from .test_host import HOST, a_host, choose
from .test_host_link import a_host_of, post
from .test_replies import YES, a_guest, send

# Texts to an Android phone refuse a larger picture.
MOST_BYTES = 1_000_000
NOTE = "No nuts, please"
OWN_WORDS = "Grandma's secret stuffing"


def frames(gif: bytes) -> list[tuple[Image.Image, int]]:
    """Each frame as a person sees it, with how long it stays."""
    return [(frame.convert("RGB"), frame.info["duration"]) for frame in ImageSequence.Iterator(Image.open(io.BytesIO(gif)))]


def luminance(colour: tuple[int, int, int]) -> float:
    def channel(value: int) -> float:
        value /= 255
        return value / 12.92 if value <= 0.03928 else ((value + 0.055) / 1.055) ** 2.4

    red, green, blue = (channel(value) for value in colour)
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue


def contrast(one, other) -> float:
    light, dark = sorted((luminance(one), luminance(other)), reverse=True)
    return (light + 0.05) / (dark + 0.05)


LONGEST = reminder.Strip("W" * 120, "Wednesday, September 30 · 12:45 PM", reminder.Bringing(tuple("W" * 40 for _ in range(12))))


class PictureTest(SimpleTestCase):
    def test_the_picture_moves_as_the_looks_picture_does_with_the_strip_under_every_frame(self):
        for look in ("thanksgiving", "bridal-shower"):
            with self.subTest(look):
                own = frames((mail.MOVING / f"{look}.gif").read_bytes())
                made = frames(reminder.picture(look, reminder.Strip("Harvest Supper", "Thursday, November 26 · 4 PM")))
                self.assertEqual([duration for _, duration in made], [duration for _, duration in own])
                width, height = own[0][0].size
                self.assertEqual(made[0][0].width, width)
                self.assertGreater(made[0][0].height, height)
                strip = made[0][0].crop((0, height, width, made[0][0].height)).tobytes()
                for (shown, _), (theirs, _) in zip(made, own, strict=True):
                    self.assertEqual(shown.crop((0, 0, width, height)).tobytes(), theirs.tobytes())
                    self.assertEqual(shown.crop((0, height, width, shown.height)).tobytes(), strip)

    def test_every_look_stays_at_or_under_a_megabyte_with_the_longest_strip(self):
        for look in THEMES:
            with self.subTest(look):
                self.assertLessEqual(len(reminder.picture(look, LONGEST)), MOST_BYTES)

    def test_the_strips_words_can_be_read_in_every_look(self):
        for look in THEMES:
            with self.subTest(look):
                made = frames(reminder.picture(look, reminder.Strip("Harvest Supper", "Thursday, November 26 · 4 PM")))[0][0]
                own = Image.open(mail.MOVING / f"{look}.gif")
                strip = made.crop((0, own.height, made.width, made.height))
                shown = sorted(strip.getcolors(made.width * made.height), reverse=True)
                ground, words = shown[0][1], max(shown, key=lambda pair: contrast(pair[1], shown[0][1]))[1]
                self.assertGreaterEqual(contrast(ground, words), 4.5)

    def test_a_long_dish_list_ends_with_the_count_of_the_rest(self):
        dishes = ("Pumpkin pie", "Rolls and butter", "Mashed potatoes", "Salad")
        self.assertEqual(reminder.bringing_line(dishes, lambda words: True), "You're bringing: Pumpkin pie, Rolls and butter, Mashed potatoes, Salad")
        self.assertEqual(reminder.bringing_line(dishes, lambda words: len(words) <= 60), "You're bringing: Pumpkin pie, Rolls and butter… and 2 more")
        self.assertEqual(reminder.bringing_line(dishes, lambda words: len(words) <= 33), "You're bringing: Pump… and 3 more")
        self.assertEqual(reminder.bringing_line(("Pumpkin pie",), lambda words: len(words) <= 24), "You're bringing: Pumpki…")

    def test_a_long_name_ends_with_an_ellipsis(self):
        self.assertEqual(reminder.cut("Harvest Supper at the lake", lambda words: len(words) <= 15), "Harvest Supper…")

    def test_a_letter_the_font_cannot_draw_is_drawn_plain_and_an_emoji_is_left_out(self):
        self.assertEqual(reminder.drawable("Harvest 🦃 Supper", reminder._font(40)), "Harvest Supper")
        self.assertEqual(reminder.drawable("Crème brûlée · Zoë’s pie…", reminder._font(40)), "Creme brulee · Zoe’s pie…")

    def test_the_day_and_time_are_the_events_own(self):
        start = datetime.datetime(2026, 11, 26, 22, 0, tzinfo=datetime.UTC)
        self.assertEqual(reminder.when_words(start, "America/Chicago"), "Thursday, November 26 · 4 PM")
        self.assertEqual(reminder.when_words(start, "America/New_York"), "Thursday, November 26 · 5 PM")
        self.assertEqual(reminder.when_words(start.replace(hour=17, minute=30), "America/Chicago"), "Thursday, November 26 · 11:30 AM")


@override_settings(INVITE_CODE=CODE, HOST_CODE=HOST)
class StripWordsTest(AtAKnownTime):
    def setUp(self):
        super().setUp()
        self.event = a_supper(starts_at=datetime.datetime(2031, 10, 3, 23, 0, tzinfo=datetime.UTC))

    def reply(self, dishes=(), headcount=2, **change) -> Reply:
        """The Birch household's reply, as saved: a Yes may have no dish when the host made the question optional."""
        reply, _ = Reply.objects.update_or_create(event=self.event, household_key="birch", defaults={"household": "Birch", "coming": True, "headcount": headcount, **change})
        reply.dishes.set(Dish.objects.filter(event=self.event, key__in=dishes))
        return reply

    def gathering(self, gathering: str, meal: str = Event.DINNER):
        Event.objects.filter(pk=self.event.pk).update(gathering=gathering, meal=meal)
        self.event.refresh_from_db()

    def test_the_general_strip_holds_the_name_and_the_day_and_time_only(self):
        self.assertEqual(reminder.strip_of(self.event), reminder.Strip("Harvest Supper", "Friday, October 3 · 6 PM"))

    def test_a_household_with_dishes_gets_the_menus_labels_and_never_its_own_words(self):
        reply = self.reply(dishes=["salad", "rolls"], other=True, other_detail=OWN_WORDS, food_note=NOTE)
        strip = reminder.strip_of(self.event, reply)
        self.assertEqual(strip.household, reminder.Bringing(("Salad", "Rolls and butter")))
        self.assertNotIn(NOTE, repr(strip))
        self.assertNotIn(OWN_WORDS, repr(strip))

    def test_the_food_note_and_the_households_own_dish_change_no_pixel(self):
        reply = self.reply(dishes=["salad"], other=True, other_detail=OWN_WORDS, food_note=NOTE)
        with_words = reminder.picture(self.event.theme, reminder.strip_of(self.event, reply))
        reply = self.reply(dishes=["salad"], other=False, other_detail="", food_note="")
        self.assertEqual(reminder.picture(self.event.theme, reminder.strip_of(self.event, reply)), with_words)

    def test_a_yes_with_no_dishes_gets_the_gatherings_words(self):
        reply = self.reply(dishes=[], headcount=4)
        self.assertEqual(reminder.strip_of(self.event, reply).household, "We have you down for 4 people")
        self.gathering(Event.FRIENDS)
        self.assertEqual(reminder.strip_of(self.event, self.reply(dishes=[], headcount=1)).household, "We have you down for 1 person")
        self.gathering(Event.ONE)
        self.assertEqual(reminder.strip_of(self.event, self.reply(dishes=["salad"])).household, reminder.Bringing(("Salad",)))
        self.assertEqual(reminder.strip_of(self.event, self.reply(dishes=[])).household, "It's a date!")

    def test_with_no_food_a_kept_dish_is_not_said(self):
        reply = self.reply(dishes=["salad"], headcount=3)
        self.gathering(Event.FAMILIES, Event.NO_FOOD)
        self.assertEqual(reminder.strip_of(self.event, reply).household, "We have you down for 3 people")
        self.gathering(Event.ONE, Event.NO_FOOD)
        self.assertEqual(reminder.strip_of(self.event, reply).household, "It's a date!")


@override_settings(INVITE_CODE=CODE, HOST_CODE=HOST)
class ReminderRouteTest(AtAKnownTime):
    ADDRESS = "/api/host/reminder.gif"

    def setUp(self):
        super().setUp()
        self.harvest = a_supper()
        self.winter = a_supper(
            name="Winter Tea",
            theme="christmas-santa",
            starts_at=datetime.datetime(2031, 12, 24, 23, 0, tzinfo=datetime.UTC),
            reply_by=datetime.date(2031, 12, 1),
            last_day=datetime.date(2031, 12, 26),
            guest_code="winter-code",
        )
        self.guest = a_guest()
        send(self.guest, {**YES, "food_note": NOTE})
        self.key = Reply.objects.get(event=self.harvest).household_key
        self.admin = a_host()
        choose(self.admin, self.harvest.pk)
        errors = contextlib.redirect_stderr(io.StringIO())
        self.log = errors.__enter__()
        self.addCleanup(errors.__exit__, None, None, None)

    def get(self, browser: Client, key: str | None = None):
        return browser.get(self.ADDRESS, {"key": key} if key is not None else {})

    def host_of(self, event: Event) -> Client:
        choose(self.admin, event.pk)
        link = post(self.admin, "/api/host/host-link", {"id": event.pk}).json()["link"]
        choose(self.admin, self.harvest.pk)
        return a_host_of(link)

    def test_the_admin_gets_the_general_picture_and_a_yes_households_picture_kept_by_no_one(self):
        for key in (None, self.key):
            answer = self.get(self.admin, key)
            self.assertEqual((answer.status_code, answer["Content-Type"], answer["Cache-Control"]), (200, "image/gif", "private, no-store"))
            self.assertEqual(answer.content[:6], b"GIF89a")
        self.assertIsNone(self.admin.get("/api/host").json()["links"]["reminder_hold"])

    def test_each_picture_leaves_one_line_that_names_the_invitation_alone(self):
        self.get(self.admin)
        self.get(self.admin, self.key)
        lines = [line for line in self.log.getvalue().splitlines() if line.startswith("reminder:")]
        self.assertEqual(len(lines), 2)
        self.assertTrue(all(f"invitation {self.harvest.pk}," in line for line in lines), lines)
        for private in ("Birch", "Karl", self.key, "Salad", NOTE):
            self.assertNotIn(private, self.log.getvalue())

    def test_the_invitations_own_host_gets_it_and_the_host_of_another_does_not(self):
        own = self.host_of(self.harvest)
        self.assertEqual(self.get(own, self.key).status_code, 200)
        other = self.host_of(self.winter)
        other.defaults["HTTP_X_HOSTING_EVENT"] = str(self.harvest.pk)
        self.assertEqual(self.get(other).status_code, 403)
        self.assertEqual(self.get(other, self.key).status_code, 403)
        # On its own invitation, the other host has no household of this one.
        other.defaults["HTTP_X_HOSTING_EVENT"] = str(self.winter.pk)
        self.assertEqual(self.get(other, self.key).status_code, 409)

    def test_a_guest_and_a_stranger_get_none(self):
        for browser in (self.guest, Client()):
            answer = self.get(browser)
            self.assertEqual(answer.status_code, 403)
            self.assertNotEqual(answer.content[:3], b"GIF")

    def test_a_no_a_removed_reply_and_an_unknown_household_are_refused(self):
        send(self.guest, {**YES, "coming": False})
        self.assertEqual(self.get(self.admin, self.key).json(), {"error": reminder.NO_YES})
        send(self.admin, {"key": self.key}, "/api/host/delete")
        self.assertEqual(self.get(self.admin, self.key).status_code, 409)
        self.assertEqual(self.get(self.admin, "nobody").status_code, 409)
        self.assertIn(f"reminder: refused for invitation {self.harvest.pk}", self.log.getvalue())

    def test_an_invitation_that_is_over_or_not_ready_is_refused(self):
        self.at(datetime.datetime(2031, 10, 5, 12, 0, tzinfo=datetime.UTC))
        self.assertEqual(self.get(self.admin).json(), {"error": reminder.OVER})
        self.assertEqual(self.admin.get("/api/host").json()["links"]["reminder_hold"], reminder.OVER)
        self.at(NOW)
        Event.objects.filter(pk=self.harvest.pk).update(dates_set=False)
        self.assertEqual(self.get(self.admin, self.key).json(), {"error": reminder.NOT_READY})
        self.assertEqual(self.admin.get("/api/host").json()["links"]["reminder_hold"], reminder.NOT_READY)

    def test_a_hidden_invitation_gets_no_picture_and_its_host_page_offers_no_reminder(self):
        own = self.host_of(self.harvest)
        other_tab = a_host()
        choose(other_tab, self.harvest.pk)
        self.assertEqual(hide(self.admin, self.harvest).status_code, 200)
        for browser, refused in ((self.admin, (409, HIDDEN_NOW)), (other_tab, (409, HIDDEN_NOW)), (own, (403, LOCKED))):
            # The reminder buttons come from the host page's links: no page, no button.
            for answer in (self.get(browser), self.get(browser, self.key), browser.get("/api/host")):
                self.assertEqual((answer.status_code, answer.json()), (refused[0], {"error": refused[1]}))
        self.assertNotIn("reminder: picture", self.log.getvalue())

    def test_the_picture_is_the_invitations_look(self):
        made = self.get(self.admin).content
        self.assertEqual(frames(made)[-1][0].crop((0, 0, 900, 473)).tobytes(), frames((mail.MOVING / "thanksgiving.gif").read_bytes())[-1][0].tobytes())
