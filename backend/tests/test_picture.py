"""The host's own picture behind the card: who may send one, what is kept of it, and who gets it."""

import contextlib
import io

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import Client, override_settings
from PIL import Image

from events import pages, picture
from events.models import EventPicture

from .test_access import CODE, LOCKED, AtAKnownTime, a_supper
from .test_host import HOST, a_host
from .test_replies import a_guest


def a_jpeg(width=800, height=600, colour=(90, 120, 60), **more) -> bytes:
    """A made-up picture, as a browser sends one."""
    out = io.BytesIO()
    Image.new("RGB", (width, height), colour).save(out, "JPEG", **more)
    return out.getvalue()


def with_a_place(width=800, height=600) -> bytes:
    """A picture as a phone's camera writes it: with where it was taken, and with what took it."""
    exif = Image.Exif()
    exif[0x010F] = "Made-up Camera Works"
    # The place: north 44 and a half degrees, west 88.
    exif.get_ifd(0x8825).update({1: "N", 2: (44.0, 30.0, 0.0), 3: "W", 4: (88.0, 0.0, 0.0)})
    return a_jpeg(width, height, exif=exif, comment=b"taken at the made-up house")


@override_settings(INVITE_CODE=CODE, HOST_CODE=HOST)
class PictureTest(AtAKnownTime):
    def setUp(self):
        super().setUp()
        self.event = a_supper()
        self.host = a_host()

    def send(self, data: bytes, browser=None, path="/api/host/picture", **more):
        with contextlib.redirect_stderr(io.StringIO()) as log:
            answer = (browser or self.host).post(path, {"picture": SimpleUploadedFile("anything.jpg", data, "image/jpeg")}, **more)
        self.log = log.getvalue()
        return answer

    def remove(self, browser=None, **more):
        with contextlib.redirect_stderr(io.StringIO()) as log:
            answer = (browser or self.host).post("/api/host/picture/remove", data="{}", content_type="application/json", **more)
        self.log = log.getvalue()
        return answer

    def refused(self, words, kind, data):
        answer = self.send(data)
        self.assertEqual((answer.status_code, answer.json()), (400, {"error": words}))
        self.assertEqual(self.log, f"event: picture refused: {kind}\n")
        self.assertFalse(EventPicture.objects.exists())

    def test_an_event_with_no_picture_of_its_own_shows_the_built_in_one(self):
        built_in = (pages.PICTURES / "house.jpg").read_bytes()
        for browser in (self.host, a_guest()):
            answer = browser.get("/api/photo")
            self.assertEqual((answer.status_code, answer["Content-Type"], answer.content), (200, "image/jpeg", built_in))
            # The page asks for the picture by this mark: none means the built-in one.
            self.assertEqual(browser.get("/api/invite").json()["event"]["picture"], "")
        self.assertEqual(self.host.get("/api/host").json()["event"]["picture"], "")

    def test_the_host_sends_a_picture_and_the_host_and_every_guest_get_it(self):
        answer = self.send(a_jpeg(1200, 900))
        self.assertEqual(answer.status_code, 200, answer.content)
        kept = EventPicture.objects.get()
        self.assertEqual((kept.event, kept.width, kept.height), (self.event, 1200, 900))
        # The answer is what the page follows: the host's view, and the card with the picture's mark.
        mark = answer.json()["event"]["picture"]
        self.assertEqual((mark, answer.json()["host"]["event"]["picture"]), (kept.mark, kept.mark))
        self.assertRegex(mark, r"^[0-9a-f]{12}$")
        for browser in (self.host, a_guest()):
            got = browser.get("/api/photo")
            self.assertEqual((got.status_code, got["Content-Type"], got["Cache-Control"]), (200, "image/jpeg", "no-store"))
            self.assertEqual(got.content, bytes(kept.picture))
            self.assertEqual(browser.get("/api/invite").json()["event"]["picture"], mark)
        self.assertEqual(Image.open(io.BytesIO(bytes(kept.picture))).size, (1200, 900))
        self.assertEqual(self.log, f"event: picture kept: {len(kept.picture)} bytes, 1200x900, phone 0.50 0.50 1.00, computer 0.50 0.50 1.00\n")
        # Another picture takes its place, with another mark: one row for the event.
        self.assertEqual(self.send(a_jpeg(900, 1200, (10, 20, 30))).status_code, 200)
        self.assertEqual(EventPicture.objects.count(), 1)
        self.assertNotEqual(EventPicture.objects.get().mark, mark)

    def test_what_is_kept_holds_nothing_beside_its_pixels(self):
        sent = with_a_place()
        self.assertIn(b"Exif", sent)
        self.assertEqual(self.send(sent).status_code, 200)
        kept = bytes(EventPicture.objects.get().picture)
        again = Image.open(io.BytesIO(kept))
        # No place, no camera, no words: a guest's browser gets the pixels alone.
        self.assertEqual((dict(again.getexif()), again.info.get("comment"), again.info.get("icc_profile")), ({}, None, None))
        for left_in in (b"Exif", b"Made-up Camera", b"made-up house", b"http://ns.adobe.com"):
            self.assertNotIn(left_in, kept)

    def test_a_picture_that_a_camera_wrote_lying_on_its_side_is_kept_upright(self):
        exif = Image.Exif()
        exif[0x0112] = 6  # the camera was turned: the picture is to be shown a quarter turn to the right
        self.assertEqual(self.send(a_jpeg(800, 600, exif=exif)).status_code, 200)
        kept = EventPicture.objects.get()
        self.assertEqual((kept.width, kept.height), (600, 800))

    def test_what_is_kept_is_small_also_when_what_was_sent_is_not(self):
        # Noise is the hardest picture to make small: every point differs from the next.
        import random

        noise = Image.frombytes("RGB", (2000, 1500), random.Random(1).randbytes(2000 * 1500 * 3))
        out = io.BytesIO()
        noise.save(out, "JPEG", quality=60)
        self.assertGreater(out.tell(), picture.MOST_KEPT)
        self.assertEqual(self.send(out.getvalue()).status_code, 200)
        kept = EventPicture.objects.get()
        self.assertLessEqual(len(kept.picture), picture.MOST_KEPT)
        # It was made smaller, in its own shape.
        self.assertAlmostEqual(kept.width / kept.height, 2000 / 1500, places=1)

    def test_a_file_that_is_not_such_a_picture_is_refused_with_words_and_nothing_is_kept(self):
        png = io.BytesIO()
        Image.new("RGB", (800, 600)).save(png, "PNG")
        not_a_picture = "That file is not a picture this site can read. Please choose another one."
        for data in (b"", b"<html><script>alert(1)</script></html>", a_jpeg()[:300], png.getvalue()):
            self.refused(not_a_picture, "not a picture", data)
        self.refused("That picture is too large.", "too large", a_jpeg(2401, 600))
        self.refused("That picture is too large.", "too large", a_jpeg(600, 2401))
        self.refused("That picture is too large.", "too large", a_jpeg() + b"\0" * picture.MOST_SENT)
        self.refused("That picture is too small: it needs 200 points on each side at least.", "too small", a_jpeg(199, 600))
        self.assertEqual(self.send(a_jpeg(200, 200)).status_code, 200)
        self.assertEqual(self.send(a_jpeg(2400, 2400)).status_code, 200)

    def test_only_the_host_sends_or_removes_a_picture_and_not_from_another_sites_page(self):
        guest = a_guest()
        for browser in (guest, Client()):
            self.assertEqual(self.send(a_jpeg(), browser).json(), {"error": LOCKED})
        self.assertEqual(self.send(a_jpeg(), HTTP_ORIGIN="https://elsewhere.example").status_code, 403)
        self.assertFalse(EventPicture.objects.exists())
        self.assertEqual(self.send(a_jpeg()).status_code, 200)
        for browser in (guest, Client()):
            self.assertEqual(self.remove(browser).json(), {"error": LOCKED})
        self.assertEqual(self.remove(HTTP_ORIGIN="https://elsewhere.example").status_code, 403)
        self.assertTrue(EventPicture.objects.exists())
        # A stranger gets the locked page for the picture, as for the built-in one.
        self.assertEqual(Client().get("/api/photo").status_code, 403)

    def test_the_host_removes_the_picture_and_the_built_in_one_is_back(self):
        self.send(a_jpeg())
        answer = self.remove()
        self.assertEqual((answer.status_code, answer.json()["event"]["picture"], answer.json()["host"]["event"]["picture"]), (200, "", ""))
        self.assertEqual(self.log, "event: picture removed\n")
        self.assertFalse(EventPicture.objects.exists())
        self.assertEqual(a_guest().get("/api/photo").content, (pages.PICTURES / "house.jpg").read_bytes())
        # With none to remove, the answer is the same, and nothing is said in the log.
        self.assertEqual(self.remove().status_code, 200)
        self.assertEqual(self.log, "")
