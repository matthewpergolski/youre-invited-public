"""The reminder picture the host sends from their own phone: the look's moving email picture, with a strip under it
that names the event and its day and time, and, for one household that said Yes, what it brings.

Nothing is stored: a picture is made on each request, from the event and the household's reply. The strip is drawn once
and goes into the first frame alone. Every other frame keeps the look's own bytes, so the picture moves, and is timed,
as the email's does, and it costs little more than the look's file.
"""

import datetime
import io
import struct
import unicodedata
from dataclasses import dataclass
from functools import cache
from typing import TYPE_CHECKING

from . import invites, mail, zones
from .mail_colours import COLOURS
from .models import Event, Reply
from .theme_list import THEMES

if TYPE_CHECKING:
    from PIL import Image, ImageFont


@dataclass(frozen=True)
class Bringing:
    """The dishes a household brings, by the labels of the host's menu. Never a guest's own words."""

    dishes: tuple[str, ...]


@dataclass(frozen=True)
class Strip:
    """What the strip under the picture says: the event's name, its day and time, and for one household its own line."""

    name: str
    when: str
    household: Bringing | str = ""


class Refused(Exception):
    """No reminder now. The words say why, to the host."""


NOT_READY = "Set the name and dates before you send a reminder."
OVER = "This invitation is over. A reminder is for an invitation still to come."
NO_YES = "This household has no Yes reply now. A reminder is for a household that is coming."


def refusal(event: Event, now: datetime.datetime) -> str | None:
    """Why this invitation may have no reminder now, or None. The guest link must be ready to share, and the invitation
    still to come."""
    if not invites.ready_to_share(event):
        return NOT_READY
    if not event.still_on(now):
        return OVER
    return None


def coming(event: Event, key: str) -> Reply:
    """The household's reply, when it says Yes. A No, a removed reply, and another invitation's household are refused."""
    reply = event.replies.filter(household_key=key, coming=True).prefetch_related("dishes").first()
    if reply is None:
        raise Refused(NO_YES)
    return reply


def when_words(starts_at: datetime.datetime, time_zone: str) -> str:
    """ "Friday, October 3 · 6 PM": the start, in the event's own zone."""
    local = starts_at.astimezone(zones.of(time_zone))
    minutes = f":{local.minute:02d}" if local.minute else ""
    return f"{local:%A}, {local:%B} {local.day} · {local.hour % 12 or 12}{minutes} {'AM' if local.hour < 12 else 'PM'}"


def down_for(event: Event, reply: Reply) -> str:
    """A Yes on a return visit, in the gathering's words. The picture says the number: it has no "Your reply" lines, as
    the thanks has (frontend/src/reply-lines.ts)."""
    if event.gathering == Event.ONE:
        return "It's a date!"
    people = reply.headcount
    return f"We have you down for {people} {'person' if people == 1 else 'people'}" if people else "We have you down"


def strip_of(event: Event, reply: Reply | None = None) -> Strip:
    """The strip for the whole invitation, or for one household that said Yes. With no food, the household's line is
    the gathering's words: a dish kept from before is not asked for."""
    household: Bringing | str = ""
    if reply is not None:
        dishes = tuple(dish.label for dish in reply.dishes.all()) if event.meal != Event.NO_FOOD else ()
        household = Bringing(dishes) if dishes else down_for(event, reply)
    return Strip(event.name.strip(), when_words(event.starts_at, event.time_zone), household)


BRINGING = "You're bringing: "


def bringing_line(dishes: tuple[str, ...], fits) -> str:
    """ "You're bringing: Pie, Rolls", or, when that does not fit, as many dishes as fit and "… and 2 more"."""
    whole = BRINGING + ", ".join(dishes)
    if fits(whole):
        return whole
    for shown in range(len(dishes) - 1, 0, -1):
        line = f"{BRINGING}{', '.join(dishes[:shown])}… and {len(dishes) - shown} more"
        if fits(line):
            return line
    # Not even the first dish fits whole: as much of it as fits, and still the count of the rest.
    return _shortened(BRINGING + dishes[0], fits, f"… and {len(dishes) - 1} more" if len(dishes) > 1 else "…")


def cut(words: str, fits) -> str:
    """The words as they are when they fit; else as much of them as fits, then "…"."""
    return words if fits(words) else _shortened(words, fits, "…")


def _shortened(words: str, fits, ending: str) -> str:
    kept = words
    while kept and not fits(kept.rstrip() + ending):
        kept = kept[:-1]
    return kept.rstrip() + ending


# The strip, for a picture 900 pixels wide: its margin, its type sizes, and the room each line takes.
MARGIN = 36
LINES = ((50, 64), (36, 52), (30, 52))
TOP = 22


@cache
def _font(size: int) -> ImageFont.FreeTypeFont:
    # Pillow's own font: the site's server has no fonts of the system's. Pillow loads only when a picture is made, so
    # that a cold start of the routes stays light.
    from PIL import ImageFont

    return ImageFont.load_default(size)


def drawable(words: str, font: ImageFont.FreeTypeFont) -> str:
    """The words in the letters the font has. Pillow's own font has plain letters alone: "Crème" is drawn "Creme", and
    a character with no plain letter in it (an emoji) is left out, since an empty box says nothing."""
    missing = font.getmask("\ufffe").getbbox()

    def has(ch: str) -> bool:
        return ch.isspace() or font.getmask(ch).getbbox() != missing

    kept = "".join(ch if has(ch) else "".join(part for part in unicodedata.normalize("NFKD", ch) if has(part) and not unicodedata.combining(part)) for ch in words)
    return " ".join(kept.split())


def colours(look: str) -> tuple[str, str]:
    """The strip's ground and words: the ground of the look's link picture and its words there."""
    colour = COLOURS[THEMES[look]["occasion"]]
    return colour["ground"], colour["groundText"]


def strip_picture(strip: Strip, width: int, look: str) -> Image.Image:
    from PIL import Image, ImageDraw

    lines = [strip.name, strip.when, strip.household]
    lines = [line for line in lines if line != ""]
    height = TOP * 2 + sum(room for _, room in LINES[: len(lines)])
    ground, ink = colours(look)
    picture = Image.new("RGB", (width, height), ground)
    draw = ImageDraw.Draw(picture)
    y = TOP
    for at, (line, (size, room)) in enumerate(zip(lines, LINES, strict=False)):
        font = _font(size)
        fits = lambda words, font=font: draw.textlength(words, font=font) <= width - 2 * MARGIN
        if isinstance(line, Bringing):
            words = bringing_line(tuple(drawable(dish, font) or "a dish" for dish in line.dishes), fits)
        else:
            words = cut(drawable(line, font), fits)
        # The name is the strip's title: drawn a little heavier.
        draw.text((width // 2, y + room // 2), words, font=font, fill=ink, anchor="mm", stroke_width=1 if at == 0 else 0, stroke_fill=ink)
        y += room
    return picture


def _after_blocks(gif: bytes, at: int) -> int:
    """Where a run of a GIF's data blocks ends: each block starts with its length, and an empty one ends the run."""
    while gif[at]:
        at += gif[at] + 1
    return at + 1


def _colour_table(flags: int) -> int:
    return 3 << ((flags & 7) + 1) if flags & 0x80 else 0


def _first_image(gif: bytes) -> tuple[int, int]:
    """Where the first frame's image starts and ends: its descriptor, its own colours if any, and its data."""
    at = 13 + _colour_table(gif[10])
    while gif[at] == 0x21:
        at = _after_blocks(gif, at + 2)
    if gif[at] != 0x2C:
        raise ValueError("A GIF with no frame.")
    start = at
    at += 10 + _colour_table(gif[at + 9])
    return start, _after_blocks(gif, at + 1)


def under(gif: bytes, strip: Image.Image) -> bytes:
    """The GIF with the strip under it. The screen grows by the strip's height; the first frame is drawn again with the
    strip, in the GIF's own colours; every later frame keeps its bytes, and draws only above the strip."""
    from PIL import Image

    first = Image.open(io.BytesIO(gif))
    width, height = first.size
    whole = Image.new("P", (width, height + strip.height))
    whole.putpalette(first.getpalette())
    whole.paste(first, (0, 0))
    whole.paste(strip.quantize(palette=first, dither=Image.Dither.NONE), (0, height))
    drawn = io.BytesIO()
    whole.save(drawn, "GIF", optimize=False)
    drawn = drawn.getvalue()
    # The new frame brings its colours with it, as its own table: the frames after it keep the GIF's.
    table = drawn[13 : 13 + _colour_table(drawn[10])]
    start, end = _first_image(drawn)
    descriptor = drawn[start : start + 9] + bytes([(drawn[start + 9] & 0x40) | 0x80 | (drawn[10] & 7)])
    image = descriptor + table + drawn[start + 10 + _colour_table(drawn[start + 9]) : end]
    old_start, old_end = _first_image(gif)
    return gif[:6] + struct.pack("<HH", width, height + strip.height) + gif[10:old_start] + image + gif[old_end:]


def picture(look: str, strip: Strip) -> bytes:
    from PIL import Image

    gif = (mail.MOVING / f"{look}.gif").read_bytes()
    return under(gif, strip_picture(strip, Image.open(io.BytesIO(gif)).width, look))
