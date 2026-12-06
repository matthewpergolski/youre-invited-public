"""The flight's place: the host picks the town in the Event panel, and its pictures are fetched once, after Save.

No test calls NASA or the USGS: a stand-in gives each map tile.
"""

import contextlib
import io
from unittest import mock

from django.test import override_settings
from PIL import Image

from events import townmap
from events.models import Event, TownPicture

from .test_access import CODE, AtAKnownTime, a_supper, an_event
from .test_host import HOST, a_host
from .test_replies import a_guest, send

WAUSAU = "5584475"


def a_tile(z, x, y):
    """A stand-in for one map tile: a plain square."""
    return Image.new("RGB", (townmap.TILE, townmap.TILE), (40, 90, 60))


@override_settings(INVITE_CODE=CODE, HOST_CODE=HOST)
class FlightPlaceTest(AtAKnownTime):
    def setUp(self):
        super().setUp()
        self.event = a_supper()
        self.host = a_host()

    def quietly(self, run):
        with contextlib.redirect_stderr(io.StringIO()) as log:
            answer = run()
        self.log = log.getvalue()
        return answer

    def save_town(self, town=WAUSAU):
        return self.quietly(lambda: send(self.host, {"town": town}, "/api/host/event"))

    def fetch(self, tile=a_tile):
        with mock.patch.object(townmap, "_tile", side_effect=tile) as stand_in:
            answer = self.quietly(lambda: self.host.post("/api/host/map"))
        return answer, stand_in.call_count

    def test_the_host_searches_the_towns_and_no_one_else_can(self):
        def search(browser, typed, **more):
            return send(browser, {"typed": typed}, "/api/host/towns", **more)

        found = search(self.host, "Wausau").json()
        self.assertEqual(found[:2], [{"town": WAUSAU, "says": "Wausau, Wisconsin"}, {"town": "1275450", "says": "Wausau, Florida"}])
        self.assertEqual(search(self.host, "Wa").json(), [])
        self.assertLessEqual(len(search(self.host, "Spr").json()), 8)
        for browser in (a_guest(), self.client_class()):
            self.assertEqual(search(browser, "Wausau").status_code, 403)
        self.assertEqual(search(self.host, "Wausau", HTTP_ORIGIN="https://elsewhere.example").status_code, 403)
        # What the host typed is in no address: an address can be kept in a log.
        self.assertEqual(self.host.get("/api/host/towns", {"typed": "Wausau"}).status_code, 405)

    def test_the_event_starts_on_decatur_with_its_pictures(self):
        shown = self.host.get("/api/host").json()["event"]
        self.assertEqual((shown["town"], shown["town_says"], shown["map"]), ("0120104", "Decatur, Alabama", "ready"))

    def test_a_town_from_the_list_is_saved_with_its_name_and_its_point_rounded(self):
        answer = self.save_town()
        self.assertEqual(answer.status_code, 200)
        shown = answer.json()["host"]["event"]
        # Its pictures are not fetched by Save: they are missing until the page asks for them.
        self.assertEqual((shown["town"], shown["town_says"], shown["map"]), (WAUSAU, "Wausau, Wisconsin", "missing"))
        self.assertEqual(answer.json()["event"]["town"], {"says": "Wausau, Wisconsin", "lat": 44.96, "lon": -89.65, "large": False})
        saved = Event.objects.get()
        self.assertEqual((saved.town, saved.town_says, saved.town_lat, saved.town_lon), (WAUSAU, "Wausau, Wisconsin", 44.96, -89.65))
        # The log names the field, never the town.
        self.assertIn("event: changed: town", self.log)
        self.assertNotIn("Wausau", self.log)

    def test_a_town_that_is_not_on_the_list_is_refused(self):
        for town in ("0000000", "Wausau", "Wausau, Wisconsin", "44.96,-89.65"):
            answer = self.save_town(town)
            self.assertEqual((answer.status_code, answer.json()), (400, {"error": "Please pick a town from the list.", "field": "town"}), town)
        self.assertEqual(Event.objects.get().town, "0120104")

    def test_a_tried_town_is_in_the_draft_and_saves_nothing(self):
        answer = self.quietly(lambda: send(self.host, {"tried": {}, "change": {"town": WAUSAU}}, "/api/host/event/try"))
        self.assertEqual(answer.json()["record"]["town_says"], "Wausau, Wisconsin")
        self.assertEqual(Event.objects.get().town, "0120104")

    def test_the_pictures_are_fetched_once_for_a_town_and_two_events_share_them(self):
        self.save_town()
        answer, tiles = self.fetch()
        self.assertEqual(answer.status_code, 200)
        self.assertEqual(answer.json()["host"]["event"]["map"], "ready")
        self.assertGreater(tiles, 100)
        # 8 heights in 2 sizes, each a JPEG: the large size is Decatur's alone.
        kept = TownPicture.objects.filter(town=WAUSAU)
        self.assertEqual(sorted((one.size, one.level) for one in kept), sorted((size, level) for size in "sm" for level in townmap.LEVELS))
        self.assertTrue(all(bytes(one.picture)[:3] == b"\xff\xd8\xff" for one in kept))
        self.assertRegex(self.log, r"map: fetched 16 pictures, \d+ KB, in \d+ s\n")
        # Asked again: nothing is fetched.
        self.assertEqual(self.fetch()[1], 0)
        # Another event with the same town has its pictures already (several invitations, later).
        other = an_event(name="Winter Supper", guest_code=None)
        other.town = WAUSAU
        other.save()
        self.assertTrue(townmap.ready(WAUSAU))

    def test_a_fetch_that_fails_keeps_nothing_and_says_so(self):
        self.save_town()
        calls = []

        def down_after_a_while(z, x, y):
            calls.append(z)
            if len(calls) > 40:
                raise OSError("the service is down")
            return a_tile(z, x, y)

        answer, _ = self.fetch(down_after_a_while)
        self.assertEqual((answer.status_code, answer.json()), (502, {"error": "The map pictures could not be fetched. Try again later."}))
        self.assertEqual(TownPicture.objects.count(), 0)
        self.assertEqual(self.host.get("/api/host").json()["event"]["map"], "missing")
        self.assertRegex(self.log, r"map: fetch failed: OSError after \d+ s\n")
        self.assertNotIn("Wausau", self.log)
        # The next try fetches them.
        self.assertEqual(self.fetch()[0].status_code, 200)

    def test_only_the_host_from_the_page_itself_asks_for_the_pictures(self):
        self.save_town()
        with mock.patch.object(townmap, "_tile", side_effect=a_tile) as stand_in:
            for browser in (a_guest(), self.client_class()):
                self.assertEqual(browser.post("/api/host/map").status_code, 403)
            self.assertEqual(self.host.post("/api/host/map", HTTP_ORIGIN="https://elsewhere.example").status_code, 403)
        self.assertEqual(stand_in.call_count, 0)

    def test_a_guest_gets_the_saved_towns_pictures_after_the_link_check(self):
        guest = a_guest()
        # Decatur's come from the site's own files, in three sizes.
        decatur = guest.get("/api/map/l/14.jpg").content
        self.assertEqual(decatur[:3], b"\xff\xd8\xff")
        self.save_town()
        # Until they are fetched, none is found: the flight goes on without them.
        self.assertEqual(guest.get("/api/map/s/14.jpg").status_code, 404)
        self.fetch()
        picture = guest.get("/api/map/s/14.jpg")
        self.assertEqual((picture.status_code, picture["Content-Type"], picture["Cache-Control"]), (200, "image/jpeg", "no-store"))
        self.assertEqual(picture.content, bytes(TownPicture.objects.get(town=WAUSAU, size="s", level=14).picture))
        self.assertNotEqual(picture.content, decatur)
        # A fetched town has no large size; a stranger gets the locked answer.
        self.assertEqual(guest.get("/api/map/l/14.jpg").status_code, 404)
        self.assertEqual(self.client_class().get("/api/map/s/14.jpg").status_code, 403)
        self.assertEqual(a_guest().get("/api/invite").json()["event"]["town"]["says"], "Wausau, Wisconsin")
