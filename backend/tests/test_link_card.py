"""What an app that shows a link as a card receives. Such a fetcher keeps no cookie, runs no script, and may say that it
is a browser, so each test here asks as a new client with nothing but the address."""

import datetime
import io
import re
import struct
from html import unescape

from django.test import override_settings
from PIL import GifImagePlugin, Image, ImageChops

import access
from events import pages
from events.models import Event
from events.theme_list import MOTION_HOLD_SECONDS, MOTION_SECONDS, THEMES

from .test_access import CODE, AtAKnownTime, an_event

HOST = "made-up-host-code"
AFTER = datetime.datetime(2031, 10, 5, 18, 0, tzinfo=datetime.UTC)
NEUTRAL_TITLE = "You're invited"
NEUTRAL_PICTURE = "http://testserver/preview.png"
AGENTS = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_11_1) AppleWebKit/601.2.4 (KHTML, like Gecko) Version/9.0.1 Safari/601.2.4 facebookexternalhit/1.1 Facebot Twitterbot/1.0",
    "Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)",
    "WhatsApp/2.23.20.0 A",
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
)


def tag(answer, name: str) -> str:
    return unescape(re.search(rf'<meta (?:property|name)="{name}" content="([^"]*)">', answer.content.decode())[1])


@override_settings(INVITE_CODE=CODE, HOST_CODE=HOST)
class LinkCardTest(AtAKnownTime):
    def setUp(self):
        super().setUp()
        an_event(
            name="Harvest Supper",
            theme="christmas-santa",
            place_line="At the Alder home in Maple Grove.",
            host_name="Rowan Alder",
            host_household="Alder",
            starts_at=datetime.datetime(2031, 10, 4, 3, 0, tzinfo=datetime.UTC),
            last_day=datetime.date(2031, 10, 4),
        )

    def fetch(self, agent=AGENTS[0], **query):
        return self.client_class(headers={"user-agent": agent}).get("/", query)

    def assert_neutral(self, answer):
        self.assertEqual(tag(answer, "og:title"), NEUTRAL_TITLE)
        self.assertEqual(tag(answer, "og:image"), NEUTRAL_PICTURE)
        for word in ("Harvest Supper", "October", "santa"):
            self.assertNotIn(word, tag(answer, "og:title") + tag(answer, "og:image"))

    def test_a_known_code_answers_every_client_at_once_with_the_events_card(self):
        for agent in AGENTS:
            answer = self.fetch(agent, k=CODE)
            self.assertEqual(answer.status_code, 200, agent)
            self.assertEqual(tag(answer, "og:title"), "Harvest Supper · Friday, October 3", agent)
            self.assertEqual(tag(answer, "og:image"), "http://testserver/preview/christmas-santa.png", agent)

    def test_the_date_is_the_events_own_day_in_its_own_zone(self):
        # 3 am on the fourth in UTC is the evening of the third in Chicago.
        self.assertIn("October 3", tag(self.fetch(k=CODE), "og:title"))
        Event.objects.update(time_zone="UTC")
        self.assertIn("Saturday, October 4", tag(self.fetch(k=CODE), "og:title"))

    def test_the_answer_sets_the_cookie_sends_a_person_on_and_holds_nothing_private(self):
        browser = self.client_class()
        answer = browser.get("/", {"k": CODE})
        text = answer.content.decode()
        self.assertIn('<script>location.replace("/");</script>', text)
        self.assertNotIn('http-equiv="refresh"', text)
        self.assertEqual(answer["Cache-Control"], "no-store")
        for private in (CODE, HOST, "Maple Grove", "Rowan", "Alder"):
            self.assertNotIn(private, text, private)
        self.assertEqual(browser.get("/api/invite").json()["event"]["name"], "Harvest Supper")

    def test_a_person_who_goes_on_has_the_same_card_where_the_browser_lands(self):
        browser = self.client_class()
        browser.get("/", {"k": CODE})
        page = browser.get("/")
        self.assertContains(page, 'id="root"')
        self.assertEqual(tag(page, "og:title"), "Harvest Supper · Friday, October 3")
        self.assertEqual(tag(page, "og:image"), "http://testserver/preview/christmas-santa.png")

    def test_a_name_with_a_sign_of_html_stays_text(self):
        Event.objects.update(name='Tea & "<script>x</script>')
        text = self.fetch(k=CODE).content.decode()
        self.assertNotIn("<script>x", text)
        self.assertIn("Tea &amp; &quot;&lt;script&gt;", text)

    def test_a_name_that_looks_like_a_slot_of_the_page_stays_the_name(self):
        for name in ("{title}", "{card}", "$title", "$card"):
            Event.objects.update(name=name)
            answer = self.fetch(k=CODE)
            self.assertEqual(tag(answer, "og:title"), f"{name} · Friday, October 3")
            self.assertIn(f"<title>{name} Invitation</title>", answer.content.decode())

    def test_both_pages_a_guest_gets_carry_the_cards_line_and_its_large_picture(self):
        browser = self.client_class()
        for page in (browser.get("/", {"k": CODE}), browser.get("/")):
            self.assertEqual(page.status_code, 200)
            self.assertEqual(tag(page, "og:description"), "Tap to open your invitation.")
            self.assertEqual(tag(page, "twitter:card"), "summary_large_image")

    def test_the_wait_is_never_white_and_needs_nothing_from_outside(self):
        text = self.fetch(k=CODE).content.decode()
        self.assertIn('<meta name="color-scheme" content="dark">', text)
        self.assertLess(text.index("html { background: #07080c; }"), text.index("<script>"))
        self.assertNotRegex(text, r'(src|href)="https?:|<script src|@import|url\(')

    def test_an_event_with_no_name_gets_the_plain_card_on_the_link_and_on_the_cookie(self):
        guest = self.client_class()
        guest.get("/", {"k": CODE})
        Event.objects.update(name="  ")
        page = guest.get("/")
        self.assertContains(page, 'id="root"')
        self.assertContains(page, "<title>New Invitation</title>")
        self.assert_neutral(page)
        link = self.fetch(k=CODE)
        self.assertEqual(link.status_code, 403)
        self.assert_neutral(link)

    def test_a_day_the_host_has_not_set_stays_off_the_card_of_a_guest_with_the_cookie(self):
        guest = self.client_class()
        guest.get("/", {"k": CODE})
        Event.objects.update(dates_set=False)
        page = guest.get("/")
        self.assertContains(page, 'id="root"')
        self.assertEqual(tag(page, "og:title"), "Harvest Supper")
        self.assertEqual(tag(page, "og:image"), "http://testserver/preview/christmas-santa.png")

    def test_a_theme_key_with_no_picture_keeps_the_neutral_picture(self):
        Event.objects.update(theme="no-such-theme")
        answer = self.fetch(k=CODE)
        self.assertEqual(tag(answer, "og:title"), "Harvest Supper · Friday, October 3")
        self.assertEqual(tag(answer, "og:image"), NEUTRAL_PICTURE)

    def test_an_unknown_code_and_a_stranger_get_the_neutral_card(self):
        for answer in (self.fetch(k="wrong"), self.fetch(), self.fetch(k=CODE, host=HOST)):
            self.assertEqual(answer.status_code, 403)
            self.assert_neutral(answer)
            self.assertNotIn("Harvest Supper", answer.content.decode())

    def test_an_invitation_not_ready_to_share_gets_the_neutral_card(self):
        Event.objects.update(dates_set=False)
        answer = self.fetch(k=CODE)
        self.assertEqual(answer.status_code, 403)
        self.assert_neutral(answer)

    def test_a_closed_event_gets_the_neutral_card(self):
        self.at(AFTER)
        answer = self.fetch(k=CODE)
        self.assertEqual(answer.status_code, 410)
        self.assert_neutral(answer)
        # A guest link that is over writes what an open one writes (pages._guest_link). A fetcher keeps none of it.
        self.assertEqual(sorted(answer.cookies), sorted([access.COOKIE, access.OPENED_COOKIE]))

    def test_the_host_link_names_no_event_at_any_step(self):
        first = self.fetch(host=HOST)
        self.assertEqual((first.status_code, first["Location"]), (302, "/"))
        self.assert_neutral(self.fetch())
        host = self.client_class()
        host.get("/", {"host": HOST})
        self.assert_neutral(host.get("/"))
        pk = Event.objects.get().pk
        self.assertEqual(host.post("/api/host/select", {"id": pk}, content_type="application/json").status_code, 200)
        page = host.get("/")
        self.assertContains(page, "Harvest Supper Invitation")
        self.assert_neutral(page)

    def test_no_address_on_a_card_carries_a_code(self):
        for answer in (self.fetch(k=CODE), self.fetch(k="wrong"), self.fetch(host=HOST)):
            if answer.status_code == 302:
                continue
            self.assertNotRegex(tag(answer, "og:image"), r"\?|made-up|wrong")
            self.assertNotIn(CODE, answer.content.decode())


@override_settings(INVITE_CODE=CODE, HOST_CODE=HOST)
class ThemePictureTest(AtAKnownTime):
    def test_every_theme_has_its_picture_open_to_anyone_at_the_cards_size(self):
        self.assertEqual(sorted(path.stem for path in (pages.PUBLIC / "themes").glob("*.png")), sorted(THEMES))
        for key in THEMES:
            picture = self.client_class().get(f"/preview/{key}.png")
            self.assertEqual((picture.status_code, picture["Content-Type"], picture["Cache-Control"]), (200, "image/png", "public, max-age=0, must-revalidate"), key)
            self.assertEqual(picture.content[:8], b"\x89PNG\r\n\x1a\n", key)
            self.assertEqual(struct.unpack(">II", picture.content[16:24]), (1200, 630), key)
            # WhatsApp asks for less than 600 KB; other fetchers drop a picture sooner.
            self.assertLess(len(picture.content), 300_000, key)

    def test_the_plain_picture_is_no_themes_picture_and_thanksgiving_has_its_own(self):
        plain = (pages.PUBLIC / "preview.png").read_bytes()
        for key in THEMES:
            self.assertNotEqual((pages.PUBLIC / "themes" / f"{key}.png").read_bytes(), plain, key)

    def test_a_name_that_is_no_theme_finds_no_file(self):
        for key in ("no-such-theme", "..", "preview", "THANKSGIVING"):
            for kind in ("png", "gif"):
                self.assertEqual(self.client_class().get(f"/preview/{key}.{kind}").status_code, 404, (key, kind))


# The email's moving picture (`tests/browser/preview.mjs` makes it from the theme's `motion`).
EMAIL_WIDTH = 600
# A pixel whose colour differs by more than this, of 255, in any of red, green, or blue, is one a person sees change.
# A GIF's 256 colours alone change almost none.
SEEN = 40
# Under this share of such pixels, a person sees one picture; over the other, a mascot that moved.
SAME = 0.001
MOVED = 0.01


def frames(content: bytes) -> list[tuple[Image.Image, int]]:
    """Each frame of a GIF as it shows, with its time in thousandths of a second. Every frame is read in RGB: by
    default Pillow reads the first through its palette and the others in RGB, and the two can differ by a few levels
    where a mail app shows no difference."""
    before = GifImagePlugin.LOADING_STRATEGY
    GifImagePlugin.LOADING_STRATEGY = GifImagePlugin.LoadingStrategy.RGB_ALWAYS
    try:
        picture = Image.open(io.BytesIO(content))
        shown = []
        for nth in range(picture.n_frames):
            picture.seek(nth)
            shown.append((picture.convert("RGB"), picture.info["duration"]))
        return shown
    finally:
        GifImagePlugin.LOADING_STRATEGY = before


def apart(one: Image.Image, other: Image.Image) -> float:
    """The share of the pixels of `one` that a person sees differ from `other`, at the size of `one`."""
    red, green, blue = ImageChops.difference(one, other.resize(one.size, Image.Resampling.LANCZOS)).split()
    most = ImageChops.lighter(ImageChops.lighter(red, green), blue)
    return most.point(lambda part: 255 if part > SEEN else 0).histogram()[255] / (one.width * one.height)


@override_settings(INVITE_CODE=CODE, HOST_CODE=HOST)
class MovingPictureTest(AtAKnownTime):
    def test_every_theme_has_its_moving_picture_open_to_anyone_small_and_sharp_enough_for_an_email(self):
        self.assertEqual(sorted(path.stem for path in (pages.PUBLIC / "themes").glob("*.gif")), sorted(THEMES))
        for key in THEMES:
            picture = self.client_class().get(f"/preview/{key}.gif")
            self.assertEqual((picture.status_code, picture["Content-Type"], picture["Cache-Control"]), (200, "image/gif", "public, max-age=0, must-revalidate"), key)
            self.assertLessEqual(len(picture.content), 1_000_000, key)
            width, height = Image.open(io.BytesIO(picture.content)).size
            # A phone draws the email's 600 pixels with two or three of its own: half as many again stays sharp.
            self.assertGreaterEqual(width, EMAIL_WIDTH * 3 // 2, key)
            self.assertAlmostEqual(width / height, 1200 / 630, places=2, msg=key)

    def test_it_plays_once_for_5_seconds_or_less(self):
        for key in THEMES:
            content = (pages.PUBLIC / "themes" / f"{key}.gif").read_bytes()
            # A GIF with no count of loops plays once, and then shows its last frame.
            self.assertNotIn("loop", Image.open(io.BytesIO(content)).info, key)
            self.assertLessEqual(sum(time for _, time in frames(content)), MOTION_SECONDS * 1000, key)

    def test_it_holds_its_link_picture_still_a_moment_before_anything_moves(self):
        # A move waits for its start: no move and no fade in its first moments (the generator holds every look to it).
        for key in THEMES:
            shown = frames((pages.PUBLIC / "themes" / f"{key}.gif").read_bytes())
            first, waited = shown[0][0], 0
            for frame, time in shown:
                if waited >= MOTION_HOLD_SECONDS * 1000:
                    break
                self.assertIsNone(ImageChops.difference(frame, first).getbbox(), f"{key} at {waited} ms")
                waited += time

    def test_it_starts_and_stops_on_its_link_picture_and_the_mascot_moves_between(self):
        for key in THEMES:
            still = Image.open(pages.PUBLIC / "themes" / f"{key}.png").convert("RGB")
            shown = [frame for frame, _ in frames((pages.PUBLIC / "themes" / f"{key}.gif").read_bytes())]
            # A mail app that shows only the first frame shows the link picture.
            self.assertLess(apart(shown[0], still), SAME, key)
            self.assertLess(apart(shown[-1], still), SAME, key)
            self.assertGreater(max(apart(frame, still) for frame in shown), MOVED, key)
