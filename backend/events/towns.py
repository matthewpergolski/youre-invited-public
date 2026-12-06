"""The towns a host picks the flight's place from: the US Census list of places (`towns.tsv.gz`, made by
`tools/make_towns.py`). A town is its census number, its name with its state, and its centre point rounded to 2
decimals: the town, never a street or a house.
"""

import functools
import gzip
import unicodedata
from dataclasses import dataclass
from pathlib import Path

LIST = Path(__file__).parent / "towns.tsv.gz"
# Decatur, Alabama: the town of every event before this list, with its pictures in the site's own files
# (`backend/events/private/map/`). They were made from this point, so it keeps this point.
BUILT_IN = "0120104"
BUILT_IN_POINT = (34.57, -86.99)
# The fewest letters that are searched for, and the most towns a search lists.
FEWEST = 3
MOST = 8


@dataclass(frozen=True)
class Town:
    town: str
    says: str
    lat: float
    lon: float


def _folded(words: str) -> str:
    """Words as a search compares them: no accents, no case, one space between words."""
    plain = "".join(letter for letter in unicodedata.normalize("NFKD", words) if not unicodedata.combining(letter))
    return " ".join(plain.casefold().split())


@functools.cache
def _all() -> tuple[list[tuple[str, str, int, Town]], dict[str, Town]]:
    """Each town with its name and state as a search compares them, and its land area; and each by its number."""
    listed = []
    for line in gzip.decompress(LIST.read_bytes()).decode("utf-8").splitlines():
        number, name, state, lat, lon, area = line.split("\t")
        point = BUILT_IN_POINT if number == BUILT_IN else (float(lat), float(lon))
        listed.append((_folded(name), _folded(state), int(area), Town(number, f"{name}, {state}", *point)))
    return listed, {town.town: town for *_, town in listed}


def search(typed: str) -> list[Town]:
    """The towns whose name starts with what the host typed: the same name first, then the larger. After a comma,
    the start of a state: "Springfield, Ill"."""
    name, _, state = (_folded(part) for part in typed.partition(","))
    if len(name) < FEWEST:
        return []
    found = [(town_name != name, -area, town.says, town) for town_name, town_state, area, town in _all()[0] if town_name.startswith(name) and town_state.startswith(state)]
    return [town for *_, town in sorted(found, key=lambda one: one[:3])[:MOST]]


def find(number: str) -> Town | None:
    """The town of this census number, or None when the list has no such town."""
    return _all()[1].get(number)
