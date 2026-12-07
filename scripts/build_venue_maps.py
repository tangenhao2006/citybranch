"""Street maps around the attendee page's stadiums (Wembley, Citi Field, Stade de France, the LA
Coliseum, Kai Tak, the Japan National Stadium, the Bird's Nest, Shanghai Stadium), from OpenStreetMap.

The Toronto map (dist/trip-map-data.js) is cut from the City of Toronto centrelines by
scripts/build_trip_map.py. The other cities have no such city file here, so this script asks
the Overpass API for the roads, footpaths, railways, water and stadium outlines in a small box
around each stadium, keeps what a rider needs to find their way, simplifies the lines to a few
metres and writes dist/trip-map-<venue>.js. The page loads only the chosen venue's file.

Overpass is not reachable from every machine (cloud sandboxes block it); the GitHub Actions
workflow .github/workflows/venue-maps.yml runs this script and commits the result.
    python3 scripts/build_venue_maps.py            # fetch from Overpass
    python3 scripts/build_venue_maps.py --from F   # a saved Overpass answer (JSON per venue)
    python3 scripts/build_venue_maps.py london-o2  # only these venues
When every Overpass mirror is busy, the same streets come from the OpenStreetMap Map API instead.
Data © OpenStreetMap contributors, ODbL (https://www.openstreetmap.org/copyright).
"""
import json
import math
import sys
import time
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from xml.etree import ElementTree

root = Path(__file__).resolve().parent.parent
OVERPASS = "https://overpass-api.de/api/interpreter"
# Public mirrors, tried in turn when the main instance cannot be reached (GitHub runners sometimes cannot).
MAP_API = "https://api.openstreetmap.org/api/0.6/map?bbox="
MIRRORS = (OVERPASS, "https://overpass.private.coffee/api/interpreter", "https://maps.mail.ru/osm/tools/overpass/api/interpreter")
# west, south, east, north: the stadium, its stations, pickup places and car parks, with a margin.
BOXES = {
    "london": (-0.3005, 51.5485, -0.2715, 51.5665),
    "newyork": (-73.8535, 40.7480, -73.8375, 40.7635),
    "paris": (2.3460, 48.9130, 2.3670, 48.9330),          # Stade de France
    "losangeles": (-118.2960, 34.0090, -118.2700, 34.0250),  # LA Memorial Coliseum
    "hongkong": (114.1875, 22.3185, 114.2030, 22.3330),   # Kai Tak Stadium
    "tokyo": (139.7080, 35.6680, 139.7210, 35.6840),      # Japan National Stadium
    # Mainland China: OpenStreetMap is WGS-84 there too, like the page (AMap's GCJ-02 is converted on the server).
    "beijing": (116.3820, 39.9735, 116.4030, 40.0035),    # National Stadium (Bird's Nest), Olympic Park to Beitucheng
    "shanghai": (121.4290, 31.1785, 121.4445, 31.1895),   # Shanghai Stadium
    # Each city's second venue (dist/trip-venues-more.js).
    "toronto-scotiabank": (-79.3882, 43.6387, -79.3708, 43.6530),  # Scotiabank Arena
    "london-o2": (-0.0042, 51.4960, 0.0120, 51.5075),  # The O2
    "newyork-yankee": (-73.9360, 40.8214, -73.9194, 40.8340),  # Yankee Stadium
    "paris-princes": (2.2329, 48.8339, 2.2674, 48.8488),  # Parc des Princes
    "losangeles-arena": (-118.2748, 34.0367, -118.2530, 34.0526),  # Crypto.com Arena
    "hongkong-coliseum": (114.1695, 22.2913, 114.1892, 22.3076),  # Hong Kong Coliseum
    "tokyo-dome": (139.7454, 35.6981, 139.7608, 35.7116),  # Tokyo Dome
    "beijing-wukesong": (116.2665, 39.9032, 116.3010, 39.9158),  # Wukesong Arena
    "shanghai-mbarena": (121.4780, 31.1832, 121.4985, 31.1965),  # Mercedes-Benz Arena
}
KINDS = {
    "motorway": "highway", "trunk": "highway", "motorway_link": "highway", "trunk_link": "highway",
    "primary": "major", "primary_link": "major", "secondary": "major", "secondary_link": "major",
    "tertiary": "major", "residential": "street", "unclassified": "street", "living_street": "street",
    "pedestrian": "path", "footway": "path", "rail": "rail", "subway": "rail",
}
ORDER = ["water", "venue", "highway", "major", "street", "path", "rail"]  # drawn bottom to top
TOLERANCE = 4  # metres
SHORTEST = 25  # metres: shorter bits are noise at this scale
VENUE_NAMES = ("Wembley Stadium", "OVO Arena", "Wembley Arena", "Citi Field", "Arthur Ashe Stadium", "Louis Armstrong Stadium",
               "Stade de France", "Los Angeles Memorial Coliseum", "BMO Stadium", "啟德主場館", "国立競技場", "国家体育场", "上海体育场",
               "Scotiabank Arena", "The O2", "The O2 Arena", "Yankee Stadium", "Parc des Princes", "Crypto.com Arena",
               "紅磡體育館", "香港體育館", "東京ドーム", "五棵松体育馆", "凯迪拉克中心", "华熙LIVE·五棵松", "梅赛德斯-奔驰文化中心")


def query(box):
    west, south, east, north = box
    b = f"{south},{west},{north},{east}"
    highways = "|".join(KINDS)
    return (f'[out:json][timeout:90];('
            f'way["highway"~"^({highways})$"]({b});'
            f'way["railway"~"^(rail|subway|light_rail)$"]({b});'
            f'way["natural"="water"]({b});'
            f'way["leisure"="stadium"]({b});'
            f'way["building"]["name"]({b});'
            f');out tags geom;')


def fetch_overpass(box, attempts=3):
    body = urlencode({"data": query(box)}).encode()
    for attempt in range(attempts):
        url = MIRRORS[attempt % len(MIRRORS)]
        try:
            request = Request(url, data=body, headers={"User-Agent": "citybranch-venue-maps"})
            with urlopen(request, timeout=90) as response:
                return json.loads(response.read())
        except (OSError, ValueError) as error:  # unreachable, busy (an HTML "rate limited" page), cut off
            print("Overpass", url, "failed:", type(error).__name__, error, flush=True)
            if attempt == attempts - 1:
                raise
            time.sleep(10 * (attempt + 1))


def wanted(tags):
    """The same ways the Overpass query asks for."""
    return (tags.get("highway") in KINDS or tags.get("railway") in ("rail", "subway", "light_rail")
            or tags.get("natural") == "water" or tags.get("leisure") == "stadium"
            or ("building" in tags and "name" in tags))


def from_osm_xml(documents):
    """OpenStreetMap Map API answers (XML) → the Overpass "out tags geom" shape lines_for reads."""
    nodes, ways = {}, {}
    for text in documents:
        root_element = ElementTree.fromstring(text)
        for item in root_element.findall("node"):
            nodes[item.get("id")] = {"lat": float(item.get("lat")), "lon": float(item.get("lon"))}
        for item in root_element.findall("way"):
            tags = {tag.get("k"): tag.get("v") for tag in item.findall("tag")}
            if wanted(tags):
                ways[item.get("id")] = ([ref.get("ref") for ref in item.findall("nd")], tags)
    elements = []
    for refs, tags in ways.values():
        geometry = [nodes[ref] for ref in refs if ref in nodes]
        if len(geometry) >= 2:
            elements.append({"type": "way", "tags": tags, "geometry": geometry})
    return {"elements": elements}


def fetch_map_api(box, columns=2, rows=2):
    """The same box from the OpenStreetMap Map API, in tiles (its answers are capped at 50,000 nodes)."""
    west, south, east, north = box
    dx, dy = (east - west) / columns, (north - south) / rows
    documents = []
    for row in range(rows):
        for column in range(columns):
            tile = (west + column * dx, south + row * dy, west + (column + 1) * dx, south + (row + 1) * dy)
            url = MAP_API + ",".join(f"{value:.5f}" for value in tile)
            for attempt in range(4):
                try:
                    with urlopen(Request(url, headers={"User-Agent": "citybranch-venue-maps"}), timeout=120) as response:
                        documents.append(response.read())
                    break
                except OSError as error:
                    print("Map API failed:", type(error).__name__, error, flush=True)
                    if attempt == 3:
                        raise
                    time.sleep(10 * (attempt + 1))
    return from_osm_xml(documents)


def fetch(box):
    """Overpass first; when every mirror is busy or unreachable, the OpenStreetMap Map API."""
    try:
        return fetch_overpass(box)
    except (OSError, ValueError):
        return fetch_map_api(box)


def simplify(path, metres_per_lon):
    if len(path) < 3:
        return path
    first, last = path[0], path[-1]
    best, index = 0, 0
    x, y = (last[0]-first[0])*metres_per_lon, (last[1]-first[1])*111000
    length = x*x + y*y or 1
    for i, point in enumerate(path[1:-1], 1):
        dx, dy = (point[0]-first[0])*metres_per_lon, (point[1]-first[1])*111000
        t = max(0, min(1, (dx*x + dy*y)/length))
        distance = math.hypot(dx - x*t, dy - y*t)
        if distance > best:
            best, index = distance, i
    if best <= TOLERANCE:
        return [first, last]
    return simplify(path[:index+1], metres_per_lon)[:-1] + simplify(path[index:], metres_per_lon)


def length(path, metres_per_lon):
    return sum(math.hypot((b[0]-a[0])*metres_per_lon, (b[1]-a[1])*111000) for a, b in zip(path, path[1:]))


def classify(tags):
    """(kind, name) to draw, or None to leave the way out."""
    name = tags.get("name", "")
    if "highway" in tags:
        kind = KINDS.get(tags["highway"])
        # Pavements, crossings and unnamed paths would cover the map; named walks stay.
        if tags["highway"] == "footway" and (tags.get("footway") or not name):
            return None
        return (kind, name) if kind else None
    if "railway" in tags:
        if tags.get("service"):  # sidings, yards, crossovers
            return None
        return ("rail", "")
    if tags.get("natural") == "water":
        return ("water", "")
    if tags.get("leisure") == "stadium" or name in VENUE_NAMES:  # exact: not "Premier Inn London Wembley Stadium"
        return ("venue", name)
    return None


def lines_for(data, box):
    west, south, east, north = box
    metres_per_lon = 111320 * math.cos(math.radians((south + north) / 2))
    margin = 0.0008
    inside = lambda p: west-margin <= p[0] <= east+margin and south-margin <= p[1] <= north+margin
    lines, seen = [], set()
    for element in data.get("elements", []):
        geometry = element.get("geometry")
        found = classify(element.get("tags", {})) if geometry else None
        if not found:
            continue
        kind, name = found
        points = [[round(p["lon"], 5), round(p["lat"], 5)] for p in geometry]
        closed = kind in ("water", "venue")
        runs, run = [], []
        for point in points:
            if closed or inside(point):
                run.append(point)
            elif run:
                runs.append(run)
                run = []
        if run:
            runs.append(run)
        for run in runs:
            if len(run) < 2:
                continue
            simple = simplify(run, metres_per_lon)
            if not closed and length(simple, metres_per_lon) < SHORTEST:
                continue
            key = json.dumps(simple)
            if key in seen:
                continue
            seen.add(key)
            lines.append([kind, name if kind in ("highway", "major", "street", "path", "venue") else "", simple])
    lines.sort(key=lambda line: ORDER.index(line[0]))
    return lines


def write(venue, lines, box, out_dir=root / "dist"):
    data = {"box": list(box), "lines": lines}
    text = ("'use strict';\n"
            f"// Generated by scripts/build_venue_maps.py from OpenStreetMap (Overpass API), {time.strftime('%Y-%m-%d')}.\n"
            "// Data © OpenStreetMap contributors, ODbL: https://www.openstreetmap.org/copyright\n"
            "var CityTripMaps=globalThis.CityTripMaps||(globalThis.CityTripMaps={});\n"
            f"CityTripMaps[{json.dumps(venue)}]=" + json.dumps(data, separators=(",", ":"), ensure_ascii=False) + ";\n"
            f"if(typeof module!=='undefined')module.exports=CityTripMaps[{json.dumps(venue)}];\n")
    path = out_dir / f"trip-map-{venue}.js"
    path.write_text(text, encoding="utf-8")
    return path, len(text)


def main(argv):
    saved = None
    if len(argv) >= 2 and argv[0] == "--from":
        saved = json.loads(Path(argv[1]).read_text())
        argv = argv[2:]
    # Venue names after the options build only those (the workflow's "venues" input).
    chosen = {venue: BOXES[venue] for venue in argv} if argv else BOXES
    for number, (venue, box) in enumerate(chosen.items()):
        if number and not saved:
            time.sleep(10)  # Overpass asks clients not to send queries back to back
        data = saved[venue] if saved else fetch(box)
        lines = lines_for(data, box)
        if len(lines) < 50:
            raise SystemExit(f"{venue}: only {len(lines)} lines, the Overpass answer looks wrong")
        path, size = write(venue, lines, box)
        print(venue, len(lines), "lines,", size, "bytes ->", path.relative_to(root))


if __name__ == "__main__":
    main(sys.argv[1:])
