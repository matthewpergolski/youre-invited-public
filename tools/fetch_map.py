# /// script
# requires-python = ">=3.11"
# dependencies = ["pillow"]
# ///
"""Download backend/events/private/map/, the ground pictures for the flight down to the city.

Run with `uv run tools/fetch_map.py`. It asks NASA's GIBS service (far out) and the USGS
National Map (close up) for the map tiles around the city, and joins them into one picture
per zoom level, in three sizes: s for a phone, m for a tablet or laptop, l for a large
desktop window. The page then loads them from this site, so the flight needs no outside
service. The centre is the city, as in the page; no house-level location is used.

For a different town on a live site, the host's Event panel fetches pictures itself. This
tool is for rebuilding the built-in Decatur set checked into the repo.
"""

from __future__ import annotations

import io
import math
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.request import Request, urlopen

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
TARGET = ROOT / "backend" / "events" / "private" / "map"

# These match the built-in Decatur flight: the place, the zoom levels, and how many
# 256 px tiles each size reaches left-and-right and up-and-down of the middle tile.
LAT, LON = 34.57, -86.99
LEVELS = (0, 2, 4, 6, 8, 10, 12, 14)
SIZES = {"s": (1, 2), "m": (3, 3), "l": (5, 3)}
TILE = 256
QUALITY = 78


def middle(z: int) -> tuple[int, int, int]:
    """The tile that holds the city at zoom z, and how many tiles the world is across."""
    n = 2**z
    x = (LON + 180) / 360 * n
    s = math.sin(math.radians(LAT))
    y = (0.5 - math.log((1 + s) / (1 - s)) / (4 * math.pi)) * n
    return math.floor(x), math.floor(y), n


def tile_url(z: int, x: int, y: int) -> str:
    if z <= 8:
        return f"https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_NextGeneration/default/GoogleMapsCompatible_Level8/{z}/{y}/{x}.jpeg"
    return f"https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/{z}/{y}/{x}"


def fetch(z: int, x: int, y: int) -> Image.Image:
    for attempt in range(4):
        try:
            req = Request(tile_url(z, x, y), headers={"User-Agent": "invitation-flight-pictures/1.0"})
            with urlopen(req, timeout=30) as res:
                return Image.open(io.BytesIO(res.read())).convert("RGB")
        except OSError:
            if attempt == 3:
                raise
            time.sleep(1.5 * (attempt + 1))
    raise AssertionError("unreachable")


def rows(cy: int, n: int, reach: int) -> range:
    """The tile rows a size covers. The world does not repeat up and down, so they stop at its edge."""
    return range(max(0, cy - reach), min(n - 1, cy + reach) + 1)


def main() -> None:
    reach_x = max(rx for rx, _ in SIZES.values())
    reach_y = max(ry for _, ry in SIZES.values())
    total = 0
    for z in LEVELS:
        cx, cy, n = middle(z)
        # The world repeats sideways, so a far-out picture holds the same tile more than once.
        wanted = {(x % n, y) for x in range(cx - reach_x, cx + reach_x + 1) for y in rows(cy, n, reach_y)}
        with ThreadPoolExecutor(max_workers=4) as pool:
            tiles = dict(zip(wanted, pool.map(lambda xy, z=z: fetch(z, *xy), wanted), strict=True))
        for size, (rx, ry) in SIZES.items():
            span = rows(cy, n, ry)
            picture = Image.new("RGB", ((2 * rx + 1) * TILE, len(span) * TILE))
            for col, x in enumerate(range(cx - rx, cx + rx + 1)):
                for row, y in enumerate(span):
                    picture.paste(tiles[(x % n, y)], (col * TILE, row * TILE))
            out = TARGET / size / f"{z}.jpg"
            out.parent.mkdir(parents=True, exist_ok=True)
            picture.save(out, "JPEG", quality=QUALITY, optimize=True, progressive=True)
            total += out.stat().st_size
            print(f"{out.relative_to(ROOT)}  {picture.width}x{picture.height}  {out.stat().st_size // 1024} KB")
    print(f"total {total / 1e6:.1f} MB")


if __name__ == "__main__":
    main()
