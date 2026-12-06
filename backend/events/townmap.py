"""The flight's ground pictures of a town: fetched once for each town, after the host saves it, and kept.

The map tiles around the town come from NASA's GIBS service (far out) and the USGS National Map (close up), as
`tools/fetch_map.py` fetched Decatur's; they are joined into one picture for each height, in two sizes: s for a
phone, m for anything larger. Decatur keeps its pictures in the site's own files, in three sizes. The centre is
the town's own point from the census list: no house-level location is used.
"""

import io
import math
import sys
import time

from django.conf import settings
from django.db import transaction

from . import towns
from .models import TownPicture

# These match the flight in frontend/src/flight.ts: the zoom levels, and how many 256 px tiles each size reaches
# left-and-right and up-and-down of the middle tile.
LEVELS = (0, 2, 4, 6, 8, 10, 12, 14)
SIZES = {"s": (1, 2), "m": (3, 3)}
TILE = 256
QUALITY = 78
# The fetch is done well inside the time a request may take on the host's service (300 seconds).
DEADLINE = 200
TRIES = 3

FAILED = "The map pictures could not be fetched. Try again later."


class Failed(Exception):
    """The pictures of a town were not made. Nothing of them is kept."""


def ready(town: str) -> bool:
    """Whether a guest's flight has this town's pictures."""
    return town == towns.BUILT_IN or TownPicture.objects.filter(town=town).count() == len(LEVELS) * len(SIZES)


def picture(town: str, size: str, level: int) -> bytes | None:
    kept = TownPicture.objects.filter(town=town, size=size, level=level).values_list("picture", flat=True).first()
    return None if kept is None else bytes(kept)


def _middle(lat: float, lon: float, z: int) -> tuple[int, int, int]:
    """The tile that holds the town at zoom z, and how many tiles the world is across."""
    n = 2**z
    x = (lon + 180) / 360 * n
    s = math.sin(math.radians(lat))
    y = (0.5 - math.log((1 + s) / (1 - s)) / (4 * math.pi)) * n
    return math.floor(x), math.floor(y), n


def _tile_url(z: int, x: int, y: int) -> str:
    if z <= 8:
        return f"https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_NextGeneration/default/GoogleMapsCompatible_Level8/{z}/{y}/{x}.jpeg"
    return f"https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/{z}/{y}/{x}"


def _tile(z: int, x: int, y: int):
    """One map tile, from the outside service. A test puts a stand-in here: no test calls them. The browser tests
    run with `MAP_STAND_IN`: a plain square."""
    # Pillow and the fetch helpers load only when a town's pictures are made, not on every cold start.
    # No Image type on the signature: that name exists only after this import.
    from urllib.request import Request, urlopen

    from PIL import Image

    if settings.MAP_STAND_IN:
        return Image.new("RGB", (TILE, TILE), (60, 110, 70))
    for attempt in range(TRIES):
        try:
            with urlopen(Request(_tile_url(z, x, y), headers={"User-Agent": "invitation-flight-pictures/1.0"}), timeout=20) as res:
                return Image.open(io.BytesIO(res.read())).convert("RGB")
        except OSError:
            if attempt == TRIES - 1:
                raise
            time.sleep(1.5 * (attempt + 1))
    raise AssertionError("unreachable")


def _rows(cy: int, n: int, reach: int) -> range:
    """The tile rows a size covers. The world does not repeat up and down, so they stop at its edge."""
    return range(max(0, cy - reach), min(n - 1, cy + reach) + 1)


def _made(lat: float, lon: float) -> list[TownPicture]:
    """Every picture of a town, made from its tiles; or Failed, when a tile does not come in time."""
    from concurrent.futures import ThreadPoolExecutor

    from PIL import Image

    reach_x = max(rx for rx, _ in SIZES.values())
    reach_y = max(ry for _, ry in SIZES.values())
    began = time.monotonic()
    made = []
    pool = ThreadPoolExecutor(max_workers=8)
    try:
        for z in LEVELS:
            cx, cy, n = _middle(lat, lon, z)
            # The world repeats sideways, so a far-out picture holds the same tile more than once.
            wanted = sorted({(x % n, y) for x in range(cx - reach_x, cx + reach_x + 1) for y in _rows(cy, n, reach_y)})
            left = DEADLINE - (time.monotonic() - began)
            try:
                tiles = dict(zip(wanted, pool.map(lambda xy, z=z: _tile(z, *xy), wanted, timeout=max(left, 0)), strict=True))
            except Exception as fault:  # noqa: BLE001 (any fault of an outside service, or of its tile, is a failed fetch)
                raise Failed(type(fault).__name__) from None
            for size, (rx, ry) in SIZES.items():
                span = _rows(cy, n, ry)
                joined = Image.new("RGB", ((2 * rx + 1) * TILE, len(span) * TILE))
                for col, x in enumerate(range(cx - rx, cx + rx + 1)):
                    for row, y in enumerate(span):
                        joined.paste(tiles[(x % n, y)], (col * TILE, row * TILE))
                out = io.BytesIO()
                joined.save(out, "JPEG", quality=QUALITY, optimize=True, progressive=True)
                made.append(TownPicture(size=size, level=z, picture=out.getvalue()))
    finally:
        # A fetch that failed waits for none of its tiles that are still on their way.
        pool.shutdown(wait=False, cancel_futures=True)
    return made


def make(town: str, lat: float, lon: float) -> None:
    """Fetch the pictures of a town that has none, and keep them all, or none. A town that has them is left as it
    is: two requests at once keep one set. What happened leaves one line: how long it took and how much it kept,
    never the town."""
    if ready(town):
        return
    began = time.monotonic()
    try:
        made = _made(lat, lon)
    except Failed as fault:
        sys.stderr.write(f"map: fetch failed: {fault} after {time.monotonic() - began:.0f} s\n")
        raise
    with transaction.atomic():
        for one in made:
            one.town = town
        TownPicture.objects.bulk_create(made, ignore_conflicts=True)
    size = sum(len(one.picture) for one in made)
    sys.stderr.write(f"map: fetched {len(made)} pictures, {size // 1024} KB, in {time.monotonic() - began:.0f} s\n")
