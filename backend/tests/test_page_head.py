"""What the page says in its head, the two files that are open to anyone, what every answer carries, and the
page after the event's last day. Each is what the app before this one does."""

import datetime
import json
import re
import tempfile
from pathlib import Path
from unittest import mock

from django.conf import settings
from django.test import override_settings

import access
from events import pages, shell
from events.theme_list import THEMES

from .test_access import (
    CODE,
    LOCKED_PAGE,
    OPENS_NOTHING,
    AtAKnownTime,
    _signed_guest,
    an_event,
)
from .test_earlier_cookies import OLD_KEY, old_browser
from .test_host import choose

HOST = "made-up-host-code"
LINK = shell.LinkCard("A", "http://testserver/p.png")
CARD = (
    '<meta property="og:title" content="You&#x27;re invited">',
    '<meta property="og:description" content="Tap to open your invitation.">',
    '<meta property="og:image" content="http://testserver/preview.png">',
    '<meta name="twitter:card" content="summary_large_image">',
)
OVER = "Harvest Supper has come and gone. Thank you for being part of it."
# The day after the made-up event's last day, where the event is.
AFTER = datetime.datetime(2031, 10, 5, 18, 0, tzinfo=datetime.UTC)


@override_settings(INVITE_CODE=CODE, HOST_CODE=HOST)
class PageHeadTest(AtAKnownTime):
    def setUp(self):
        super().setUp()
        an_event()

    def head(self, page) -> str:
        text = page.content.decode()
        return text[: text.index("</head>")]

    def test_a_page_with_no_cookie_shows_the_plain_card(self):
        locked = self.client_class().get("/")
        self.assertEqual(locked.status_code, 403)
        for line in CARD:
            self.assertIn(line, self.head(locked))
        # The card says nothing of the event, and the locked page still does not name it.
        self.assertNotIn("Harvest Supper", locked.content.decode())

    def test_a_page_names_the_marks_of_its_own_opening(self):
        from events.models import Event

        event = Event.objects.get()
        self.client.get("/", {"k": CODE})
        # The site's first invitation: a browser's old mark counts, from before each invitation had its own.
        self.assertIn(f'<meta name="flight-marks" content="flight:{event.pk} flight">', self.head(self.client.get("/")))
        # Another invitation has only its own mark.
        Event.objects.update(guest_code="another-code", dates_set=True)
        self.client.get("/", {"k": "another-code"})
        self.assertIn(f'<meta name="flight-marks" content="flight:{event.pk}">', self.head(self.client.get("/")))
        Event.objects.update(guest_code=CODE)

        # A stranger's page has none. It must not say which invitation exists.
        self.assertNotIn("flight-marks", self.client_class().get("/").content.decode())

        host = self.client_class()
        host.get("/", {"host": HOST})
        # The list has no opening: it is the host's own workspace, and wears no theme.
        self.assertNotIn("flight-marks", self.head(host.get("/")))
        choose(host, event.pk)
        self.assertNotIn("flight-marks", self.head(host.get("/")))

    def test_a_guest_who_came_before_each_invitation_had_its_own_mark_keeps_the_old_mark(self):
        from events.models import Event

        event = Event.objects.get()
        marks = f'<meta name="flight-marks" content="flight:{event.pk} flight">'

        # What prod gives a guest today: the mark alone, with no event's id. The page then rewrites it with the id.
        marked = self.client_class()
        marked.cookies[access.COOKIE] = _signed_guest(access._mark(access.Who.GUEST, CODE))
        self.assertIn(marks, self.head(marked.get("/")))
        self.assertIn(marks, self.head(marked.get("/")))

        with override_settings(OLD_COOKIE_KEY=OLD_KEY):
            older = old_browser()
            self.assertIn(marks, self.head(older.get("/")))
            self.assertIn(marks, self.head(older.get("/")))

    def test_the_tab_has_the_events_name_and_the_turkey(self):
        self.client.get("/", {"k": CODE})
        head = self.head(self.client.get("/"))
        self.assertIn("<title>Harvest Supper Invitation</title>", head)
        self.assertIn('<link rel="icon" href="data:image/svg+xml,', head)
        self.assertIn("%F0%9F%A6%83", head)  # 🦃 Thanksgiving
        self.assertIn('<link rel="icon" href="data:image/svg+xml,', self.head(self.client_class().get("/")))
        self.assertIn("<title>An invitation</title>", self.head(self.client_class().get("/")))

    def test_the_tabs_icon_follows_the_events_theme(self):
        from events.models import Event

        def favicon(page) -> str:
            head = self.head(page)
            start = head.index('<link rel="icon" href="')
            return head[start : head.index(">", start)]

        Event.objects.update(theme="christmas-santa", name="Christmas Eve")
        self.client.get("/", {"k": CODE})
        link = favicon(self.client.get("/"))
        self.assertIn("<title>Christmas Eve Invitation</title>", self.head(self.client.get("/")))
        self.assertIn("%F0%9F%8E%85", link)  # 🎅
        self.assertNotIn("%F0%9F%A6%83", link)
        Event.objects.update(theme="christmas-angel")
        link = favicon(self.client.get("/"))
        self.assertIn("%F0%9F%91%BC", link)  # 👼
        self.assertNotIn("%F0%9F%8E%85", link)
        # A stranger's locked page has the envelope: it must suggest no occasion, and not name the theme.
        locked = favicon(self.client_class().get("/"))
        self.assertIn("%E2%9C%89%EF%B8%8F", locked)
        self.assertNotIn("%F0%9F%A6%83", locked)
        self.assertNotIn("%F0%9F%91%BC", locked)

    def test_every_theme_in_the_list_gets_its_own_tab_and_the_server_draws_its_colours(self):
        from events.models import Event

        self.client.get("/", {"k": CODE})
        for key, listed in THEMES.items():
            Event.objects.update(theme=key)
            head = self.head(self.client.get("/"))
            encoded = "".join(f"%{byte:02X}" for byte in listed["tab"].encode())
            icon_at = head.index('<link rel="icon" href="')
            self.assertIn(encoded, head[icon_at : head.index(">", icon_at)], key)
            self.assertIn(f'<html lang="en" data-occasion="{listed["occasion"]}" data-event-theme="{key}"', self.client.get("/").content.decode(), key)

    def test_an_ended_page_keeps_its_own_tab_and_wears_no_colours_of_a_theme(self):
        from django.test import RequestFactory

        from events.models import Event
        from events.pages import over

        event = Event.objects.first()
        event.theme = "christmas-santa"
        page = over(RequestFactory().get("/"), event)
        self.assertEqual(page.status_code, 410)
        self.assertIn("%F0%9F%8E%85", self.head(page))  # 🎅
        self.assertNotIn("data-occasion", page.content.decode())

    def test_an_invitation_whose_key_is_no_theme_wears_the_pages_own_look(self):
        self.assertIn("%F0%9F%A6%83", shell.icon("no-such-theme"))
        page = shell.html("Harvest Supper Invitation", shell.LinkCard("You're invited", "/preview.png"), "no-such-theme")
        self.assertIn('<html lang="en" data-occasion="thanksgiving" data-event-theme="thanksgiving">', page)

    def test_the_lists_tab_is_no_themes_and_the_list_draws_no_colours_and_no_picture(self):
        self.assertNotIn(shell.NO_THEME_TAB, {listed["tab"] for listed in THEMES.values()})
        page = shell.html("Your invitations", shell.LinkCard("You're invited", "/preview.png"))
        self.assertIn("%E2%9C%89%EF%B8%8F", page)  # the envelope
        self.assertIn('<html lang="en">', page)

    def test_only_a_hosts_page_names_the_kept_draft_of_its_own_event(self):
        from events.models import Event

        event = Event.objects.get()
        host = self.client_class()
        host.get("/", {"host": HOST})
        listed = host.get("/").content.decode()
        self.assertNotIn("sessionStorage", listed)
        choose(host, event.pk)
        hosts = host.get("/").content.decode()
        self.assertIn(f'sessionStorage.getItem("event-draft:{event.pk}")', hosts)

        self.client.get("/", {"k": CODE})
        guests = self.client.get("/").content.decode()
        self.assertNotIn("sessionStorage", guests)
        self.assertNotIn("event-draft", guests)
        self.assertNotIn("christmas", guests)
        self.assertEqual(hosts[: hosts.index("<head>")], guests[: guests.index("<head>")])

        locked = self.client_class().get("/").content.decode()
        self.assertNotIn("sessionStorage", locked)
        event.last_day = datetime.date(2000, 1, 1)
        event.save(update_fields=["last_day"])
        over = self.client.get("/").content.decode()
        self.assertIn("come and gone", over)
        self.assertNotIn("sessionStorage", over)

    def built(self) -> tempfile.TemporaryDirectory:
        """A made-up build. Each theme's art is one file, and Christmas's also has a file it shares with Easter."""
        manifest = {
            shell.ENTRY: {"file": "assets/main.js", "imports": ["_vendor.js"]},
            "_vendor.js": {"file": "assets/vendor.js"},
            "_shared.js": {"file": "assets/shared.js", "imports": [shell.ENTRY]},
            **{f"src/themes/{listed['occasion']}/index.tsx": {"file": f"assets/{listed['occasion']}.js", "isDynamicEntry": True, "imports": [shell.ENTRY, "_vendor.js"]} for listed in THEMES.values()},
        }
        manifest["src/themes/christmas/index.tsx"]["imports"].append("_shared.js")
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        (Path(folder.name) / "manifest.json").write_text(json.dumps(manifest), encoding="utf-8")
        return folder

    def preloaded(self, page: str) -> list[str]:
        return re.findall(r'<link rel="modulepreload" href="/static/assets/([^"]+)\.js">', page)

    def test_the_head_asks_for_the_art_of_its_own_theme_and_of_no_other(self):
        with override_settings(WEB_BUILD=Path(self.built().name)):
            self.assertEqual(self.preloaded(shell.html("A", LINK, "christmas-santa")), ["shared", "christmas"])
            for key, listed in THEMES.items():
                if listed["occasion"] != "christmas":
                    self.assertEqual(self.preloaded(shell.html("A", LINK, key)), [listed["occasion"]], key)
            # The list wears no theme, and asks for no theme's art. A key that is no theme wears the page's own look.
            self.assertEqual(self.preloaded(shell.html("A", LINK)), [])
            self.assertEqual(self.preloaded(shell.html("A", LINK, "no-such-theme")), ["thanksgiving"])
            page = shell.html("A", LINK, "easter-spring")
        self.assertLess(page.index("modulepreload"), page.index('<script type="module"'))

    def test_the_hosts_list_has_the_page_code_and_no_theme_no_art_no_picture_and_no_opening(self):
        host = self.client_class()
        with override_settings(WEB_BUILD=Path(self.built().name)):
            host.get("/", {"host": HOST})
            answer = host.get("/")
        page = answer.content.decode()
        self.assertIn("<title>Your invitations</title>", page)
        self.assertIn('<script type="module"', page)
        self.assertIn("%E2%9C%89%EF%B8%8F", self.head(answer))  # the envelope
        for worn in ("data-occasion", "data-event-theme", "modulepreload", "--photo", "flight-marks"):
            self.assertNotIn(worn, page, worn)

    def test_a_strangers_locked_page_and_an_ended_page_ask_for_no_art_and_no_code(self):
        from events.models import Event

        with override_settings(WEB_BUILD=Path(self.built().name)):
            self.client.get("/", {"k": CODE})
            self.assertTrue(self.preloaded(self.client.get("/").content.decode()))
            locked = self.client_class().get("/")
            event = Event.objects.get()
            event.last_day = datetime.date(2000, 1, 1)
            event.save(update_fields=["last_day"])
            over = self.client.get("/")
        self.assertEqual((locked.status_code, over.status_code), (403, 410))
        for page in (locked, over):
            self.assertNotIn("modulepreload", page.content.decode())
            self.assertNotIn('<script type="module"', page.content.decode())

    def test_a_hosts_page_knows_the_art_of_each_theme_a_kept_draft_can_have(self):
        with override_settings(WEB_BUILD=Path(self.built().name)):
            script = shell.kept_draft(7, json.loads((settings.WEB_BUILD / "manifest.json").read_text(encoding="utf-8")))
        table = json.loads(script[script.index("var themes = ") + len("var themes = ") : script.index(";\n  var theme = null")])
        self.assertEqual(table["easter-spring"]["art"], ["/static/assets/easter.js"])
        self.assertEqual(table["christmas-angel"]["art"], ["/static/assets/shared.js", "/static/assets/christmas.js"])

    def test_the_own_look_is_the_first_theme_and_its_art_goes_by_its_occasion_not_its_key(self):
        listed = {"plain-day": {"occasion": "plain", "tab": "x"}}
        manifest = {shell.ENTRY: {"file": "assets/main.js"}, "src/themes/plain/index.tsx": {"file": "assets/plain.js", "imports": [shell.ENTRY]}}
        with tempfile.TemporaryDirectory() as folder, override_settings(WEB_BUILD=Path(folder)), mock.patch.object(shell, "THEMES", listed):
            (Path(folder) / "manifest.json").write_text(json.dumps(manifest), encoding="utf-8")
            self.assertEqual(self.preloaded(shell.html("A", LINK, "no-such-theme")), ["plain"])

    def test_a_manifest_that_makes_no_sense_leaves_a_page_that_says_so(self):
        art = "src/themes/easter/index.tsx"
        for why, manifest in {
            "not a table": [],
            "the main entry is not one": {shell.ENTRY: "main.js"},
            "the main entry names no file": {shell.ENTRY: {}},
            "the art names no file": {shell.ENTRY: {"file": "m.js"}, art: {"imports": []}},
            "the art's imports are not names": {shell.ENTRY: {"file": "m.js"}, art: {"file": "e.js", "imports": 3}},
            "the art imports itself": {shell.ENTRY: {"file": "m.js"}, art: {"file": "e.js", "imports": [art]}},
        }.items():
            with self.subTest(why), tempfile.TemporaryDirectory() as folder, override_settings(WEB_BUILD=Path(folder)):
                (Path(folder) / "manifest.json").write_text(json.dumps(manifest), encoding="utf-8")
                for page in (shell.html("A", LINK, "easter-spring"), shell.html("A", LINK, "thanksgiving", hosting=7)):
                    self.assertIn("is not built", page)
                self.assertIn("sessionStorage", shell.html("A", LINK, "thanksgiving", hosting=7))

    def test_a_name_with_a_sign_of_html_stays_text(self):
        an_event(name='Tea & <script>alert("x")</script>', starts_at=datetime.datetime(2031, 8, 1, 18, 0, tzinfo=datetime.UTC), last_day=datetime.date(2031, 8, 2), guest_code="tea-code")
        self.client.get("/", {"k": "tea-code"})
        page = self.client.get("/").content.decode()
        self.assertIn("<title>Tea &amp; &lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; Invitation</title>", page)
        self.assertNotIn("<script>alert", page)

    def test_the_page_asks_not_to_be_listed_or_followed(self):
        self.client.get("/", {"k": CODE})
        for page in (self.client.get("/"), self.client_class().get("/")):
            self.assertIn('<meta name="robots" content="noindex, nofollow">', self.head(page))

    def test_the_cards_picture_is_open_to_anyone(self):
        picture = self.client_class().get("/preview.png")
        self.assertEqual((picture.status_code, picture["Content-Type"], picture.content[:4]), (200, "image/png", b"\x89PNG"))
        # A fetcher may keep it: it is the same for everyone, and says nothing of the event.
        self.assertEqual(picture["Cache-Control"], "public, max-age=0, must-revalidate")

    def test_a_site_that_was_built_without_the_picture_says_not_found(self):
        with tempfile.TemporaryDirectory() as empty, mock.patch.object(pages, "PUBLIC", Path(empty)):
            self.assertEqual(self.client_class().get("/preview.png").status_code, 404)
            # The pages still answer, and still name the picture's address.
            self.assertEqual(self.client_class().get("/").status_code, 403)

    def test_robots_txt_is_open_to_anyone_and_lets_nothing_be_listed(self):
        file = self.client_class().get("/robots.txt")
        self.assertEqual((file.status_code, file["Content-Type"], file.content.decode()), (200, "text/plain; charset=utf-8", "User-agent: *\nDisallow: /\n"))

    def test_every_answer_says_no_frame_and_no_listing(self):
        self.client.get("/", {"k": CODE})
        for path in ("/", "/api/invite", "/api/photo", "/preview.png", "/robots.txt", "/no-such-address"):
            for browser in (self.client, self.client_class()):
                answer = browser.get(path)
                self.assertEqual(
                    (answer["X-Robots-Tag"], answer["Content-Security-Policy"], answer["X-Frame-Options"], answer["X-Content-Type-Options"], answer["Referrer-Policy"]),
                    ("noindex, nofollow", "frame-ancestors 'none'", "DENY", "nosniff", "no-referrer"),
                    path,
                )


@override_settings(INVITE_CODE=CODE, HOST_CODE=HOST, OLD_COOKIE_KEY=OLD_KEY)
class AfterTheLastDayTest(AtAKnownTime):
    def setUp(self):
        super().setUp()
        an_event()

    def over(self, answer):
        self.assertEqual(answer.status_code, 410)
        self.assertContains(answer, f"<p>{OVER}</p>", status_code=410)
        self.assertNotContains(answer, 'id="root"', status_code=410)

    def test_a_browser_that_came_by_the_link_is_thanked(self):
        self.client.get("/", {"k": CODE})
        host = self.client_class()
        host.get("/", {"host": HOST})
        self.at(AFTER)
        self.over(self.client.get("/"))
        page = host.get("/")
        self.assertEqual(page.status_code, 200)
        self.assertContains(page, "Your invitations")
        self.assertEqual(host.get("/api/host/invitations").json()["invitations"][0]["open"], False)
        self.assertEqual((self.client.get("/api/invite").status_code, host.get("/api/host").status_code), (403, 403))

    def test_the_link_itself_is_thanked_and_remembered_as_an_open_link_is(self):
        self.at(AFTER)
        guest = self.client_class().get("/", {"k": CODE})
        self.over(guest)
        self.assertEqual(sorted(guest.cookies), sorted([access.COOKIE, access.OPENED_COOKIE]))
        # The host link still opens after the last day: the list has the closed invitation.
        host = self.client_class().get("/", {"host": HOST})
        self.assertEqual(host.status_code, 302)
        self.assertIn("hosting", host.cookies)

    def test_a_browser_that_the_app_before_knew_is_thanked(self):
        self.at(AFTER)
        self.over(old_browser(family="birch").get("/"))
        page = old_browser(link=False, host=True).get("/")
        self.assertEqual(page.status_code, 200)
        self.assertContains(page, "Your invitations")

    def test_a_stranger_and_a_wrong_code_get_a_locked_page_which_names_no_event(self):
        self.at(AFTER)
        self.assertContains(self.client_class().get("/"), f"<p>{LOCKED_PAGE}</p>", status_code=403)
        self.assertNotContains(self.client_class().get("/"), "Harvest Supper", status_code=403)
        for answer in (self.client_class().get("/", {"k": "wrong"}), self.client_class().get("/", {"host": "wrong"}), self.client_class().get("/", {"k": CODE, "host": HOST})):
            self.assertContains(answer, f"<p>{OPENS_NOTHING}</p>", status_code=403)
            self.assertNotContains(answer, "Harvest Supper", status_code=403)

    def test_the_locked_page_and_a_link_that_opens_nothing_draw_an_envelope_over_the_words_and_fetch_nothing(self):
        for answer in (self.client_class().get("/"), self.client_class().get("/", {"k": "wrong"})):
            page = answer.content.decode()
            body = page[page.index("<body>") :]
            drawings = re.findall(r"<svg\b[^>]*>", body)
            self.assertEqual(answer.status_code, 403)
            self.assertEqual(len(drawings), 1, body)
            self.assertIn('aria-hidden="true"', drawings[0])
            self.assertLess(body.index("<svg"), body.index("<p>"))
            for fetched in ("src=", "url(", "<script", "<img", "@import", "data-occasion"):
                self.assertNotIn(fetched, page, fetched)
            self.assertEqual([href for href in re.findall(r'<link\b[^>]*href="([^"]*)"', page) if not href.startswith("data:")], [])

    def test_with_two_events_past_it_is_the_later_one_that_is_named(self):
        an_event(name="Spring Brunch", starts_at=datetime.datetime(2031, 4, 6, 16, 0, tzinfo=datetime.UTC), last_day=datetime.date(2031, 4, 7), guest_code=None)
        self.client.get("/", {"k": CODE})
        self.at(AFTER)
        self.over(self.client.get("/"))

    def test_a_site_with_no_event_at_all_is_locked(self):
        from events.models import Event

        self.client.get("/", {"k": CODE})
        Event.objects.all().delete()
        self.assertEqual(self.client.get("/").status_code, 403)
