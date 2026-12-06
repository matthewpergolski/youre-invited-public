"""The host's own picture behind the card: what may be kept, and how it is kept.

The host's browser sends the picture as the host made it: shrunk, with the evening look and the hidden spots in
its pixels. Nothing of what is sent is trusted. It is read in full, and made anew as a JPEG with nothing beside
its pixels, so that what a guest's browser gets holds no place, no camera, and no words. One row beside the
event holds it; an event with no such row shows the built-in picture.
"""

import hashlib
import io
import sys

from django.db import transaction

from .models import Event, EventPicture

# The most that a browser may send: the page shrinks a picture before it sends it.
MOST_SENT = 3_000_000
MOST_SIDE = 2400
LEAST_SIDE = 200
# The most that is kept, and that each guest's browser loads.
MOST_KEPT = 350_000

# How the picture is framed behind the card, on each screen. A window taller than it is wide is a phone's; any
# other is a computer's (styles.css). `x` and `y` say where the picture sits across the room it has to move, from
# 0 (its left or top edge) to 1 (its right or bottom edge); `zoom`, how many times larger than the size that just
# fills the screen. Any such framing fills the screen: none can show a gap. The middle is the look from before.
SCREENS = ("phone", "computer")
MOST_ZOOM = 3.0
MIDDLE = {"x": 0.5, "y": 0.5, "zoom": 1.0}
FRAMING = tuple(f"{screen}_{part}" for screen in SCREENS for part in MIDDLE)

NOT_A_PICTURE = "That file is not a picture this site can read. Please choose another one."
TOO_LARGE = "That picture is too large."
TOO_SMALL = f"That picture is too small: it needs {LEAST_SIDE} points on each side at least."


class Refused(Exception):
    """A picture is not kept. The words are for the host; `kind` is what the log says, and never more."""

    def __init__(self, kind: str, said: str):
        super().__init__(said)
        self.kind = kind
        self.words = said


def _read(sent: bytes):
    """The picture that was sent, read in full, upright, in plain colours."""
    # Pillow is heavy: load it only when a picture is kept, not on every cold start.
    # No Image type on the signature: that name exists only after this import.
    from PIL import Image, ImageOps

    if len(sent) > MOST_SENT:
        raise Refused("too large", TOO_LARGE)
    try:
        # The header alone says the size: a picture that is too large is refused before any of it is unpacked.
        picture = Image.open(io.BytesIO(sent), formats=["JPEG"])
        width, height = picture.size
    except Exception:  # noqa: BLE001 (whatever the reader of a stranger's bytes trips on, the file is not a picture)
        raise Refused("not a picture", NOT_A_PICTURE) from None
    if max(width, height) > MOST_SIDE:
        raise Refused("too large", TOO_LARGE)
    if min(width, height) < LEAST_SIDE:
        raise Refused("too small", TOO_SMALL)
    try:
        # A camera that was turned says so beside the pixels: the turn is made in the pixels.
        upright = ImageOps.exif_transpose(picture).convert("RGB")
    except Exception:  # noqa: BLE001 (the same: the pixels are unpacked here, and a broken file fails here)
        raise Refused("not a picture", NOT_A_PICTURE) from None
    # A new picture with those pixels and nothing else. What was read beside them (a place, a camera, a comment,
    # a colour profile) stays behind: the library would write some of it again.
    alone = Image.new("RGB", upright.size)
    alone.paste(upright)
    return alone


def _made(picture) -> tuple[bytes, tuple[int, int]]:
    """The picture as it is kept: a JPEG of its pixels alone, of `MOST_KEPT` bytes at most. It is made less
    fine first, and smaller only when that is not enough."""
    from PIL import Image

    quality = 82
    while True:
        out = io.BytesIO()
        picture.save(out, "JPEG", quality=quality, optimize=True, progressive=True)
        if out.tell() <= MOST_KEPT:
            return out.getvalue(), picture.size
        if quality > 58:
            quality -= 8
        else:
            picture = picture.resize((picture.width * 85 // 100, picture.height * 85 // 100), Image.Resampling.LANCZOS)
            quality = 74


def made(sent: bytes) -> tuple[bytes, tuple[int, int]]:
    """What is kept of the picture that the host sent, and its size; or the refusal, with words for the host."""
    try:
        return _made(_read(sent))
    except Refused as fault:
        sys.stderr.write(f"event: picture refused: {fault.kind}\n")
        raise


def _framed(framing: dict | None) -> dict:
    """A framing as the columns hold it. None, from a page that frames nothing, is the middle on each screen."""
    framing = framing or {screen: MIDDLE for screen in SCREENS}
    return {f"{screen}_{part}": float(framing[screen][part]) for screen in SCREENS for part in MIDDLE}


def put(event: Event, kept: tuple[bytes, tuple[int, int]], framing: dict | None = None) -> None:
    """Keep a picture that `made` made as the event's own, in place of the one before it, with its framing: a new
    picture with none starts in the middle. It takes the event's lock, as every change does: two pictures sent at
    once are kept one after the other. The line names the framing's numbers, which say nothing of a person."""
    data, (width, height) = kept
    columns = _framed(framing)
    with transaction.atomic():
        Event.objects.select_for_update().get(pk=event.pk)
        EventPicture.objects.update_or_create(
            event=event,
            defaults={"picture": data, "mark": hashlib.sha256(data).hexdigest()[:12], "width": width, "height": height, **columns},
        )
    sys.stderr.write(f"event: picture kept: {len(data)} bytes, {width}x{height}, {_numbers(columns)}\n")


def _numbers(columns: dict) -> str:
    """A framing as a line of the log says it: three numbers for each screen."""
    return ", ".join(f"{screen} {columns[f'{screen}_x']:.2f} {columns[f'{screen}_y']:.2f} {columns[f'{screen}_zoom']:.2f}" for screen in SCREENS)


class NothingToFrame(Exception):
    """A framing came for the picture in use, and the event shows the built-in one."""


def reframe(event: Event, framing: dict) -> None:
    """Frame the picture in use anew. Its file and its mark stay as they are: only the six numbers change. It takes
    the event's lock, as `put` does."""
    columns = _framed(framing)
    with transaction.atomic():
        Event.objects.select_for_update().get(pk=event.pk)
        if not EventPicture.objects.filter(event=event).update(**columns):
            raise NothingToFrame
    sys.stderr.write(f"event: picture framed: {_numbers(columns)}\n")


def keep(event: Event, sent: bytes) -> None:
    """Keep the picture that the host sent as the event's own, in place of the one before it."""
    put(event, made(sent))


def remove(event: Event) -> None:
    """The built-in picture is the event's again."""
    removed, _ = EventPicture.objects.filter(event=event).delete()
    if removed:
        sys.stderr.write("event: picture removed\n")


def of(event: Event) -> bytes | None:
    """The event's own picture, or None when it shows the built-in one."""
    kept = EventPicture.objects.filter(event=event).values_list("picture", flat=True).first()
    return None if kept is None else bytes(kept)


def shown(event: Event) -> tuple[str, dict]:
    """The mark of the picture in use and its framing on each screen, in one read: "" and the middle for the
    built-in picture. The picture itself is not read for it."""
    row = EventPicture.objects.filter(event=event).values_list("mark", *FRAMING).first()
    if row is None:
        return "", {screen: dict(MIDDLE) for screen in SCREENS}
    columns = dict(zip(FRAMING, row[1:], strict=True))
    return row[0], {screen: {part: columns[f"{screen}_{part}"] for part in MIDDLE} for screen in SCREENS}


def framed(framing: dict) -> str:
    """The framing of the picture on each screen, as the root's style gives it to the page (`--phone-at`, styles.css):
    a screen in the middle needs none. frontend/src/picture.ts's `frameRoot` writes the same after a change."""
    return "".join(
        f";--{screen}-at:{one['x'] * 100:.2f}% {one['y'] * 100:.2f}%;--{screen}-zoom:{one['zoom']:.3f}"
        for screen, one in framing.items()
        if one != MIDDLE
    )

