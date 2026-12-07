"""Print the rail stations, stops and venue outlines OpenStreetMap has round each second venue.

A check for the hand-placed positions in dist/trip-venues-more.js: the "Venue street maps"
workflow runs it and the log lists each station with its position, so a place that is off can be
corrected. Prints only; nothing is written.
    python3 scripts/check_venue_stations.py
"""
import json
import sys
import time
from math import cos, hypot, radians
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_future_maps import MORE  # noqa: E402

OVERPASS = "https://overpass.private.coffee/api/interpreter"  # a public mirror: the main instance is often busy


def main():
    for venue, (field, _) in MORE.items():
        lat, lon = field
        query = (f'[out:json][timeout:60];('
                 f'nwr["railway"~"^(station|halt|subway_entrance)$"](around:1600,{lat},{lon});'
                 f'nwr["public_transport"="station"](around:1600,{lat},{lon});'
                 f'nwr["amenity"="ferry_terminal"](around:1600,{lat},{lon});'
                 f'nwr["leisure"~"^(stadium|sports_centre)$"]["name"](around:600,{lat},{lon});'
                 f'nwr["building"]["name"~"Arena|Stadium|Dome|Coliseum|體育館|体育馆|文化中心|ドーム|Princes|O2"](around:600,{lat},{lon});'
                 f');out center tags;')
        request = Request(OVERPASS, data=urlencode({"data": query}).encode(), headers={"User-Agent": "citybranch-station-check"})
        try:
            with urlopen(request, timeout=90) as response:
                elements = json.loads(response.read())["elements"]
        except OSError as error:
            print(venue, "failed:", error)
            continue
        print(f"== {venue} field {lat},{lon}")
        rows = []
        for item in elements:
            at = (item.get("lat"), item.get("lon")) if "lat" in item else (item["center"]["lat"], item["center"]["lon"])
            metres = hypot((at[0] - lat) * 111320, (at[1] - lon) * 111320 * cos(radians(lat)))
            tags = item.get("tags", {})
            kind = tags.get("railway") or tags.get("public_transport") or tags.get("amenity") or tags.get("leisure") or "building"
            name = tags.get("name:en") or tags.get("name", "")
            rows.append((round(metres), kind, name, tags.get("name", ""), round(at[0], 5), round(at[1], 5)))
        for row in sorted(set(rows)):
            print("  %5d m  %-16s %s / %s  [%s, %s]  (lon,lat: [%s,%s])" % (row + (row[5], row[4])))
        time.sleep(5)


if __name__ == "__main__":
    main()
