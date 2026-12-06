"""Download backend/events/private/earth.jpg, the picture wrapped around the globe at the start of the flight.

Run with `uv run tools/fetch_earth.py`. It asks NASA's GIBS service for one
whole-Earth Blue Marble picture, 4096 x 2048, as a flat (equirectangular) map.
The page then serves it from this site, so the globe needs no outside service.
"""

from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parent.parent
TARGET = ROOT / "backend" / "events" / "private" / "earth.jpg"
SERVICE = "https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi"
QUERY = {
    "SERVICE": "WMS",
    "REQUEST": "GetMap",
    "VERSION": "1.1.1",
    "LAYERS": "BlueMarble_NextGeneration",
    "STYLES": "",
    "SRS": "EPSG:4326",
    "BBOX": "-180,-90,180,90",
    "WIDTH": "4096",
    "HEIGHT": "2048",
    "FORMAT": "image/jpeg",
}


def main() -> None:
    with urlopen(f"{SERVICE}?{urlencode(QUERY)}", timeout=120) as res:
        picture = res.read()
    if picture[:2] != b"\xff\xd8":
        raise SystemExit("The service did not send a JPEG picture.")
    TARGET.write_bytes(picture)
    print(f"wrote {TARGET.relative_to(ROOT)} ({len(picture) // 1024} KB)")


if __name__ == "__main__":
    main()
