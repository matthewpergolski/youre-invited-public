"""Make backend/events/towns.tsv.gz, the US towns a host picks the flight's place from.

Run with `uv run tools/make_towns.py`. It downloads the US Census Bureau's list of places (the Gazetteer file,
public domain) and keeps, for each town: its census number, its name without the kind of place ("Decatur",
not "Decatur city"), its state, its centre point rounded to 2 decimals (about 1 km: the town, never a street),
and its land area, which puts the larger of two towns with one name first. Run it again for a newer year's list.
"""

from __future__ import annotations

import csv
import gzip
import io
import re
import zipfile
from pathlib import Path
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parent.parent
TARGET = ROOT / "backend" / "events" / "towns.tsv.gz"
YEAR = 2024
SOURCE = f"https://www2.census.gov/geo/docs/maps-data/data/gazetteer/{YEAR}_Gazetteer/{YEAR}_Gaz_place_national.zip"

STATES = {
    "AL": "Alabama", "AK": "Alaska", "AZ": "Arizona", "AR": "Arkansas", "CA": "California", "CO": "Colorado",
    "CT": "Connecticut", "DE": "Delaware", "DC": "District of Columbia", "FL": "Florida", "GA": "Georgia",
    "HI": "Hawaii", "ID": "Idaho", "IL": "Illinois", "IN": "Indiana", "IA": "Iowa", "KS": "Kansas",
    "KY": "Kentucky", "LA": "Louisiana", "ME": "Maine", "MD": "Maryland", "MA": "Massachusetts", "MI": "Michigan",
    "MN": "Minnesota", "MS": "Mississippi", "MO": "Missouri", "MT": "Montana", "NE": "Nebraska", "NV": "Nevada",
    "NH": "New Hampshire", "NJ": "New Jersey", "NM": "New Mexico", "NY": "New York", "NC": "North Carolina",
    "ND": "North Dakota", "OH": "Ohio", "OK": "Oklahoma", "OR": "Oregon", "PA": "Pennsylvania", "PR": "Puerto Rico",
    "RI": "Rhode Island", "SC": "South Carolina", "SD": "South Dakota", "TN": "Tennessee", "TX": "Texas",
    "UT": "Utah", "VT": "Vermont", "VA": "Virginia", "WA": "Washington", "WV": "West Virginia", "WI": "Wisconsin",
    "WY": "Wyoming",
}

# The words at the end of a place's name that say its kind, by the census code of that kind. A place of no
# kind ("00") keeps its name, as "Carson City" does, but for the words of a city-county government.
KINDS = {
    "21": "borough", "25": "city", "35": "metro township", "37": "municipality", "43": "town", "47": "village",
    "53": "city and borough", "55": "comunidad", "57": "CDP", "62": "zona urbana", "CG": "consolidated government",
    "CN": "corporation", "MG": "metropolitan government", "UC": "urban county", "UG": "unified government",
}
GOVERNMENT = re.compile(r" (city|unified government|consolidated government|metro government|metropolitan government)$")


def name_of(name: str, kind: str) -> str:
    name = name.removesuffix(" (balance)")
    if kind == "00":
        return GOVERNMENT.sub("", name)
    return name.removesuffix(" " + KINDS[kind])


def main() -> None:
    with urlopen(Request(SOURCE, headers={"User-Agent": "invitation-towns/1.0"}), timeout=120) as res:
        packed = zipfile.ZipFile(io.BytesIO(res.read()))
    text = packed.read(packed.namelist()[0]).decode("utf-8")
    kept: dict[tuple[str, str], tuple[str, str, str, str, str, int]] = {}
    for row in csv.DictReader(io.StringIO(text), delimiter="\t"):
        row = {key.strip(): value.strip() for key, value in row.items()}
        town = (row["GEOID"], name_of(row["NAME"], row["LSAD"]), STATES[row["USPS"]], f"{float(row['INTPTLAT']):.2f}", f"{float(row['INTPTLONG']):.2f}", round(int(row["ALAND"]) / 1e6))
        # Two places of one name in one state (a city and the CDP beside it): the larger is the one a host means.
        same = (town[1], town[2])
        if same not in kept or kept[same][5] < town[5]:
            kept[same] = town
    out = io.BytesIO()
    # No time in the file's header: the same list makes the same file.
    with gzip.GzipFile(fileobj=out, mode="wb", mtime=0) as packed_out:
        packed_out.write("".join("\t".join(map(str, town)) + "\n" for town in sorted(kept.values())).encode("utf-8"))
    TARGET.write_bytes(out.getvalue())
    print(f"{TARGET.relative_to(ROOT)}  {len(kept)} towns  {len(out.getvalue()) // 1024} KB")


if __name__ == "__main__":
    main()
