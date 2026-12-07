"""Build offline venue map extracts from OpenStreetMap Map API .osm downloads."""
import argparse
from collections import defaultdict
from datetime import date
from heapq import heappop, heappush
import json
from math import cos, dist, radians
from pathlib import Path
from xml.etree import ElementTree

# Field and station anchors in latitude, longitude, checked against the local
# OpenStreetMap extract. Bboxes for refreshing each extract are in docs/GUIDE.md.
ANCHORS = {
    "beijing": ((39.99141, 116.39029), (39.98413, 116.38758)),
    "shanghai": ((31.18334, 121.43737), (31.18415, 121.43222)),
    "newyork": ((40.75704, -73.84586), (40.75461, -73.84566)),
    "tokyo": ((35.67788, 139.71493), (35.68010, 139.71394)),
    "paris": ((48.92447, 2.36013), (48.92991, 2.35621)),
    "london": ((51.55597, -0.27962), (51.56363, -0.28005)),
    "hongkong": ((22.32221, 114.19736), (22.32590, 114.19133)),
    "losangeles": ((34.01275, -118.28409), (34.01824, -118.28570)),
}
# Each city's second venue (dist/trip-venues-more.js): field and main station. These go to
# dist/future-map-more.js (--more), downloaded by scripts/fetch_future_extracts.py in the
# "Venue street maps" workflow, so the eight bundled extracts above stay as they are.
MORE = {
    "toronto-scotiabank": ((43.6435, -79.3791), (43.6455, -79.3806)),
    "london-o2": ((51.5030, 0.0032), (51.5004, 0.0040)),
    "newyork-yankee": ((40.8296, -73.9262), (40.8280, -73.9258)),
    "paris-princes": ((48.8414, 2.2530), (48.8379, 2.2567)),
    "losangeles-arena": ((34.0430, -118.2673), (34.0407, -118.2663)),
    "hongkong-coliseum": ((22.3015, 114.1820), (22.3030, 114.1819)),
    "tokyo-dome": ((35.7056, 139.7519), (35.7021, 139.7533)),
    "beijing-wukesong": ((39.9100, 116.2747), (39.9073, 116.2738)),
    "shanghai-mbarena": ((31.1913, 121.4894), (31.1872, 121.4925)),
}
MAJOR = {"motorway", "trunk", "primary", "secondary", "tertiary"}
DRIVE = {"primary", "secondary", "tertiary", "unclassified", "residential", "living_street", "service"}
FOOT = {"footway", "path", "pedestrian", "steps", "cycleway", "track"}
TRACK = {"rail", "subway", "light_rail", "tram", "monorail", "narrow_gauge"}


def get_extract(paths):
    nodes = {}
    ways = {}
    for path in paths:
        root = ElementTree.parse(path).getroot()
        if root.tag != "osm" or root.get("copyright") != "OpenStreetMap and contributors":
            raise ValueError(f"Expected an OpenStreetMap Map API extract: {path}")
        for item in root.findall("node"):
            nodes[item.get("id")] = (float(item.get("lat")), float(item.get("lon")))
        for item in root.findall("way"):
            ways[item.get("id")] = ([ref.get("ref") for ref in item.findall("nd")],
                                    {tag.get("k"): tag.get("v") for tag in item.findall("tag")})
    return nodes, ways.values()


def view(field, station):
    center = tuple((a + b) / 2 for a, b in zip(field, station))
    metres_lon = 111320 * cos(radians(center[0]))
    width = max(1848, round(abs(field[0] - station[0]) * 111320 * 1.52 * 840 / 510))
    height = width * 510 / 840

    def project(point):
        lat, lon = point
        return (round(width / 2 + (lon - center[1]) * metres_lon),
                round(height / 2 - (lat - center[0]) * 111320))

    def inside(point, padding=0):
        x, y = point
        return padding <= x <= width - padding and padding <= y <= height - padding

    return width, project, inside


def map_layer(tags):
    highway = tags.get("highway", "").removesuffix("_link")
    if highway in MAJOR:
        return "major"
    if highway in DRIVE:
        return "road"
    if highway in FOOT or highway == "corridor":
        if tags.get("indoor") != "yes" and tags.get("tunnel") != "yes":
            return "path"
    if tags.get("railway") in TRACK:
        return "tunnel" if tags.get("tunnel") == "yes" or tags.get("location") == "underground" else "rail"
    if tags.get("natural") == "water" or tags.get("waterway") in {"riverbank", "dock"}:
        return "water"
    if tags.get("leisure") in {"park", "garden", "pitch", "recreation_ground"} or tags.get("landuse") in {"grass", "recreation_ground", "forest"}:
        return "green"
    if tags.get("leisure") == "stadium" or tags.get("building") == "stadium":
        return "stadium"
    if tags.get("building"):
        return "building"
    return None


def polygon_area(path):
    return abs(sum(x0*y1-x1*y0 for (x0, y0), (x1, y1) in zip(path, path[1:]))) / 2


def add_road(graph, refs, points, tags):
    highway = tags.get("highway", "").removesuffix("_link")
    access = next((tags[k] for k in ("bus", "psv", "motor_vehicle", "vehicle", "access") if k in tags), "")
    if highway not in DRIVE or access in {"private", "no", "customers", "destination", "permit", "delivery"}:
        return
    if tags.get("service") in {"driveway", "parking_aisle", "drive-through"}:
        return
    forward = tags.get("oneway", "yes" if tags.get("junction") in {"roundabout", "circular"} else "no")
    for first, second in zip(refs, refs[1:]):
        weight = max(1, dist(points[first], points[second]))
        if forward != "-1":
            graph[first].append((second, weight))
        if forward not in {"yes", "true", "1"}:
            graph[second].append((first, weight))


def distances(graph, source, inside, points):
    best = {source: 0}
    prior = {}
    queue = [(0, source)]
    while queue:
        travel, here = heappop(queue)
        if travel != best[here]:
            continue
        for there, weight in graph.get(here, ()):
            total = travel + weight
            if inside(points[there], 28) and total <= 2000 and total < best.get(there, float("inf")):
                best[there] = total
                prior[there] = here
                heappush(queue, (total, there))
    return best, prior


def outbound_route(graph, points, field, inside):
    reverse = defaultdict(list)
    for source, edges in graph.items():
        for target, weight in edges:
            reverse[target].append((source, weight))
    candidates = sorted((node for node in graph if inside(points[node], 35)),
                        key=lambda node: dist(points[node], field))
    for start in candidates[:120]:
        best, prior = distances(graph, start, inside, points)
        back, _ = distances(reverse, start, inside, points)
        exits = [end for end in best if end in back and 480 <= dist(points[start], points[end]) <= 1000]
        if not exits:
            continue
        end = min(exits, key=lambda node: abs(best[node] - 770) + best[node] - dist(points[start], points[node]))
        path = [points[end]]
        while end != start:
            end = prior[end]
            path.append(points[end])
        return path[::-1]
    raise ValueError("No connected outbound shuttle route in extract")


def simplify(path, tolerance=2):
    # Retain meaningful bends while discarding intermediate vertices on straights.
    if len(path) < 3:
        return path
    start, end = path[0], path[-1]
    dx, dy = end[0] - start[0], end[1] - start[1]
    denom = dx*dx + dy*dy

    def error(point):
        x, y = point[0] - start[0], point[1] - start[1]
        along = max(0, min(1, (x*dx + y*dy) / denom)) if denom else 0
        return (x - along*dx)**2 + (y - along*dy)**2

    index = max(range(1, len(path) - 1), key=lambda i: error(path[i]))
    if error(path[index]) <= tolerance*tolerance:
        return [start, end]
    return simplify(path[:index + 1], tolerance)[:-1] + simplify(path[index:], tolerance)


def build_city(paths, field, station, collected):
    nodes, ways = get_extract(paths)
    width, project, inside = view(field, station)
    points = {key: project(point) for key, point in nodes.items()}
    origin = project(field)
    graph = defaultdict(list)
    layers = defaultdict(list)
    names = defaultdict(list)
    for refs, tags in ways:
        layer = map_layer(tags)
        if not layer or len(refs) < 2 or any(ref not in points for ref in refs):
            continue
        path = [points[node] for node in refs]
        if layer in {"water", "green", "stadium", "building"}:
            if refs[0] != refs[-1]:
                continue
            area = polygon_area(path)
            if area < (300 if layer == "building" else 450):
                continue
        # Retain ways spanning the viewport as well as ways with visible vertices.
        xs, ys = zip(*path)
        height = width * 510 / 840
        if max(xs) < 0 or min(xs) > width or max(ys) < 0 or min(ys) > height:
            continue
        if layer in {"road", "major"}:
            add_road(graph, refs, points, tags)
            if layer == "major" and tags.get("name"):
                names[tags["name"]].append(path)
        layers[layer].append(simplify(path))
    outgoing = outbound_route(graph, points, origin, inside)
    labels = []
    for name, paths in names.items():
        length = sum(dist(a, b) for path in paths for a, b in zip(path, path[1:]))
        candidates = [(((a[0]+b[0])//2, (a[1]+b[1])//2), dist(a, b))
                      for path in paths for a, b in zip(path, path[1:]) if dist(a, b) >= 27]
        candidates = [(point, size) for point, size in candidates if inside(point, 105)]
        if candidates:
            position, _ = min(candidates, key=lambda item: dist(item[0], origin) - min(120, item[1]))
            labels.append((length, name, position))
    return {
        "collected": collected, "width": width, "location": field,
        "field": origin, "rail": project(station), "outgoing": outgoing,
        "layers": layers, "labels": [[name, point] for _, name, point in sorted(labels, reverse=True)[:14]],
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--raw-dir", type=Path, required=True)
    parser.add_argument("--collected", type=date.fromisoformat, required=True)
    parser.add_argument("--output", type=Path)
    parser.add_argument("--more", action="store_true", help="build the second venues into dist/future-map-more.js")
    args = parser.parse_args()
    data = {}
    for city, (field, station) in (MORE if args.more else ANCHORS).items():
        # A second venue's tiles sit in a folder of their own: <raw-dir>/<venue>/*.osm.
        tiles = sorted(args.raw_dir.glob(f"{city}/*.osm" if args.more else f"{city}-*.osm"))
        data[city] = build_city(tiles or [args.raw_dir / f"{city}.osm"], field, station, args.collected.isoformat())
    rows = (json.dumps(k) + ":" + json.dumps(v, ensure_ascii=False, separators=(",", ":")) for k, v in data.items())
    if args.more:
        (args.output or Path("dist/future-map-more.js")).write_text(
            "'use strict';\n\n"
            "// © OpenStreetMap contributors · https://www.openstreetmap.org/copyright\n"
            "// Map extracts are available under ODbL 1.0 · https://opendatacommons.org/licenses/odbl/1-0/\n"
            "// Generated by scripts/build_future_maps.py --more (each city's second venue); loads after future-map-data.js.\n"
            "var CityFutureMapData=globalThis.CityFutureMapData||(typeof module!=='undefined'?require('./future-map-data.js'):{});\n"
            "Object.assign(CityFutureMapData,{\n" + ",\n".join(rows) + "\n});\n"
            "if(typeof module!=='undefined')module.exports=CityFutureMapData;\n",
            encoding="utf-8",
        )
        return
    (args.output or Path("dist/future-map-data.js")).write_text(
        "'use strict';\n\n"
        "// © OpenStreetMap contributors · https://www.openstreetmap.org/copyright\n"
        "// Map extracts are available under ODbL 1.0 · https://opendatacommons.org/licenses/odbl/1-0/\n"
        "// Generated by scripts/build_future_maps.py.\n"
        "const CityFutureMapData={\n" + ",\n".join(rows) + "\n};\n"
        "if(typeof module!=='undefined')module.exports=CityFutureMapData;\n",
        encoding="utf-8",
    )


if __name__ == "__main__":
    main()
