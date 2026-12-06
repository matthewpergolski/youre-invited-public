# /// script
# requires-python = ">=3.12"
# dependencies = ["pillow"]
# ///
"""Build backend/events/private/house.jpg, the built-in picture behind the card.

Run with `uv run tools/make_house_art.py`. The picture is drawn here, from shapes and colours, so it has no
photographer, no place, and no licence to carry: a dusk sky, hills, a cottage with its windows lit, and a lawn.
A host's own picture, set in the Event panel, replaces it for that invitation.
"""

import math
import random
from itertools import pairwise
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
TARGET = ROOT / "backend" / "events" / "private" / "house.jpg"

SIZE = (2000, 1500)
SCALE = 2  # drawn at twice the size, then reduced, so every edge is smooth

# Sky, top to horizon: (row, colour). Deep blue overhead, a warm band low in the sky.
SKY = [
    (0, (44, 56, 112)),
    (420, (122, 100, 150)),
    (700, (246, 160, 120)),
    (860, (252, 196, 140)),
]
HORIZON = 860
WARM = (255, 214, 130)


def blend(a: tuple[int, ...], b: tuple[int, ...], t: float) -> tuple[int, int, int]:
    return tuple(round(x + (y - x) * t) for x, y in zip(a, b, strict=True))  # type: ignore[return-value]


def sky(size: tuple[int, int]) -> Image.Image:
    width, height = size
    image = Image.new("RGB", size)
    draw = ImageDraw.Draw(image)
    stops = [(row * SCALE, colour) for row, colour in SKY]
    for y in range(height):
        for (y0, c0), (y1, c1) in pairwise(stops):
            if y0 <= y <= y1:
                draw.line([(0, y), (width, y)], fill=blend(c0, c1, (y - y0) / (y1 - y0)))
                break
        else:
            draw.line([(0, y), (width, y)], fill=stops[-1][1])
    return image


def stars(image: Image.Image) -> None:
    draw = ImageDraw.Draw(image)
    rng = random.Random(7)
    for _ in range(140):
        x, y = rng.randrange(image.width), rng.randrange(int(430 * SCALE))
        fade = 1 - y / (430 * SCALE)
        size = rng.choice((1, 1, 2, 3)) * SCALE // 2 or 1
        shade = round(150 + 105 * fade)
        draw.ellipse([x, y, x + size, y + size], fill=(shade, shade, min(255, shade + 20)))
    # The moon: a disc with a second disc cut out of it, so the sky shows through.
    cx, cy, r = 1560 * SCALE, 250 * SCALE, 52 * SCALE
    mask = Image.new("L", image.size, 0)
    cut = ImageDraw.Draw(mask)
    cut.ellipse([cx - r, cy - r, cx + r, cy + r], fill=255)
    cut.ellipse([cx - r + 26 * SCALE, cy - r - 8 * SCALE, cx + r + 26 * SCALE, cy + r - 8 * SCALE], fill=0)
    image.paste((250, 244, 220), mask=mask)


def hills(image: Image.Image) -> None:
    draw = ImageDraw.Draw(image)
    width = image.width
    layers = [(HORIZON - 40, 90, 0.0030, 0.7, (112, 96, 138)), (HORIZON + 10, 70, 0.0045, 2.1, (84, 78, 116)), (HORIZON + 50, 50, 0.0060, 4.0, (58, 62, 90))]
    for base, amp, freq, phase, colour in layers:
        points = [(x, (base + amp * math.sin(x / SCALE * freq + phase) + amp * 0.4 * math.sin(x / SCALE * freq * 2.3 + phase * 1.7)) * SCALE) for x in range(0, width + 8, 8)]
        draw.polygon([*points, (width, image.height), (0, image.height)], fill=colour)


def lawn(image: Image.Image) -> None:
    draw = ImageDraw.Draw(image)
    top = 1010 * SCALE
    for y in range(top, image.height):
        t = (y - top) / (image.height - top)
        draw.line([(0, y), (image.width, y)], fill=blend((56, 74, 78), (30, 44, 52), t))
    path = [(880 * SCALE, 1074 * SCALE), (1140 * SCALE, 1074 * SCALE), (1330 * SCALE, image.height), (670 * SCALE, image.height)]
    draw.polygon(path, fill=(120, 108, 112))


def tree(draw: ImageDraw.ImageDraw, x: int, base: int, height: int, colour: tuple[int, int, int]) -> None:
    x, base, height = x * SCALE, base * SCALE, height * SCALE
    draw.rectangle([x - 10 * SCALE, base - height * 0.25, x + 10 * SCALE, base], fill=(40, 34, 44))
    for i, (dx, dy, r) in enumerate([(0, 0.55, 0.30), (-0.14, 0.40, 0.24), (0.14, 0.40, 0.24), (0, 0.80, 0.22)]):
        cx, cy, radius = x + dx * height, base - height * dy, r * height
        draw.ellipse([cx - radius, cy - radius, cx + radius, cy + radius], fill=blend(colour, (colour[0] + 8, colour[1] + 10, colour[2] + 8), i / 3))


def cottage(image: Image.Image) -> None:
    draw = ImageDraw.Draw(image)
    s = SCALE
    left, right, floor, eaves = 640 * s, 1380 * s, 1040 * s, 760 * s
    # Walls
    draw.rectangle([left, eaves, right, floor], fill=(176, 150, 132))
    for y in range(eaves, floor, 22 * s):
        draw.line([(left, y), (right, y)], fill=(160, 136, 120), width=2)
    # Chimney
    draw.rectangle([1170 * s, 500 * s, 1240 * s, 700 * s], fill=(122, 90, 84))
    draw.rectangle([1160 * s, 490 * s, 1250 * s, 512 * s], fill=(96, 70, 70))
    # Roof, with a gable above the door
    draw.polygon([(left - 60 * s, eaves + 6 * s), (1010 * s, 560 * s), (right + 60 * s, eaves + 6 * s)], fill=(88, 64, 86))
    draw.polygon([(left - 60 * s, eaves + 6 * s), (1010 * s, 560 * s), (1010 * s, 580 * s), (left - 20 * s, eaves + 14 * s)], fill=(104, 78, 100))
    draw.rectangle([left - 60 * s, eaves, right + 60 * s, eaves + 14 * s], fill=(70, 52, 70))
    # The porch
    draw.polygon([(900 * s, 872 * s), (1120 * s, 872 * s), (1150 * s, 900 * s), (870 * s, 900 * s)], fill=(78, 58, 78))
    for x in (900, 1100):
        draw.rectangle([x * s, 900 * s, (x + 14) * s, floor], fill=(220, 206, 196))
    draw.rectangle([860 * s, floor, 1160 * s, floor + 18 * s], fill=(138, 122, 124))
    draw.rectangle([880 * s, floor + 18 * s, 1140 * s, floor + 34 * s], fill=(120, 106, 110))
    # The door
    draw.rectangle([940 * s, 900 * s, 1060 * s, floor], fill=(72, 70, 112))
    draw.rectangle([952 * s, 914 * s, 1048 * s, 990 * s], fill=(92, 90, 136))
    draw.ellipse([1034 * s, 976 * s, 1044 * s, 986 * s], fill=WARM)
    # Windows, lit from inside
    windows = [(700, 850, 820, 990), (1180, 850, 1300, 990)]
    glow = Image.new("RGB", image.size)
    glow_draw = ImageDraw.Draw(glow)
    for x0, y0, x1, y1 in windows:
        glow_draw.rectangle([(x0 - 40) * s, (y0 - 40) * s, (x1 + 40) * s, (y1 + 40) * s], fill=(120, 70, 20))
    glow = glow.filter(ImageFilter.GaussianBlur(40 * s))
    image.paste(ImageChops.add(image, glow))
    draw = ImageDraw.Draw(image)
    for x0, y0, x1, y1 in windows:
        draw.rectangle([(x0 - 8) * s, (y0 - 8) * s, (x1 + 8) * s, (y1 + 8) * s], fill=(226, 212, 204))
        draw.rectangle([x0 * s, y0 * s, x1 * s, y1 * s], fill=WARM)
        draw.line([((x0 + x1) // 2 * s, y0 * s), ((x0 + x1) // 2 * s, y1 * s)], fill=(226, 212, 204), width=6 * s)
        draw.line([(x0 * s, (y0 + y1) // 2 * s), (x1 * s, (y0 + y1) // 2 * s)], fill=(226, 212, 204), width=6 * s)
        draw.rectangle([(x0 - 14) * s, (y1 + 8) * s, (x1 + 14) * s, (y1 + 20) * s], fill=(214, 198, 192))
    # A round attic window in the gable
    draw.ellipse([980 * s, 650 * s, 1040 * s, 710 * s], fill=(226, 212, 204))
    draw.ellipse([988 * s, 658 * s, 1032 * s, 702 * s], fill=WARM)


def build() -> Image.Image:
    size = (SIZE[0] * SCALE, SIZE[1] * SCALE)
    image = sky(size)
    stars(image)
    hills(image)
    lawn(image)
    draw = ImageDraw.Draw(image)
    for x, base, height, colour in [(250, 1030, 360, (36, 58, 70)), (430, 1040, 280, (42, 64, 76)), (1640, 1030, 400, (36, 58, 70)), (1830, 1045, 300, (44, 66, 78))]:
        tree(draw, x, base, height, colour)
    cottage(image)
    return image.resize(SIZE, Image.Resampling.LANCZOS)


def main() -> None:
    TARGET.parent.mkdir(parents=True, exist_ok=True)
    build().save(TARGET, "JPEG", quality=84, optimize=True, progressive=True)
    print(f"{TARGET.relative_to(ROOT)}  {TARGET.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
