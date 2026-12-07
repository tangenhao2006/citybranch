"""Download the OpenStreetMap Map API extracts for the planner maps of each city's second venue.

The planner's district map (scripts/build_future_maps.py) covers about 1.9 km by 1.2 km round the
venue and its main station. This script asks the OpenStreetMap Map API (api/0.6/map) for that box
plus a margin, in tiles small enough for the API's node limit, and saves them as
<dir>/<venue>/<n>.osm. Cloud sandboxes cannot reach the API; the "Venue street maps" workflow
(.github/workflows/venue-maps.yml) runs this and then build_future_maps.py --more.
    python3 scripts/fetch_future_extracts.py --dir /tmp/osm [venue ...]
Data © OpenStreetMap contributors, ODbL (https://www.openstreetmap.org/copyright).
"""
import argparse
import sys
import time
from math import cos, radians
from pathlib import Path
from urllib.request import Request, urlopen

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_future_maps import MORE  # noqa: E402

API = "https://api.openstreetmap.org/api/0.6/map?bbox="
COLUMNS = 3  # tiles across, so dense city centres stay under the API's 50,000-node answer limit
ROWS = 2


def box(field, station, margin=250):
    """west, south, east, north round the planner's view (build_future_maps.view) with a margin in metres."""
    lat = (field[0] + station[0]) / 2
    lon = (field[1] + station[1]) / 2
    width = max(1848, abs(field[0] - station[0]) * 111320 * 1.52 * 840 / 510)
    height = width * 510 / 840
    half_lon = (width / 2 + margin) / (111320 * cos(radians(lat)))
    half_lat = (height / 2 + margin) / 111320
    return lon - half_lon, lat - half_lat, lon + half_lon, lat + half_lat


def tiles(bounds):
    west, south, east, north = bounds
    dx, dy = (east - west) / COLUMNS, (north - south) / ROWS
    for row in range(ROWS):
        for column in range(COLUMNS):
            yield (west + column * dx, south + row * dy, west + (column + 1) * dx, south + (row + 1) * dy)


def fetch(tile):
    url = API + ",".join(f"{value:.5f}" for value in tile)
    for attempt in range(4):
        try:
            with urlopen(Request(url, headers={"User-Agent": "citybranch-future-maps"}), timeout=120) as response:
                return response.read()
        except OSError:
            if attempt == 3:
                raise
            time.sleep(15 * (attempt + 1))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dir", type=Path, required=True)
    parser.add_argument("venues", nargs="*")
    args = parser.parse_args()
    for venue in args.venues or MORE:
        field, station = MORE[venue]
        folder = args.dir / venue
        folder.mkdir(parents=True, exist_ok=True)
        for number, tile in enumerate(tiles(box(field, station)), 1):
            body = fetch(tile)
            (folder / f"{number}.osm").write_bytes(body)
            print(venue, number, len(body), "bytes")
            time.sleep(1)


if __name__ == "__main__":
    main()
