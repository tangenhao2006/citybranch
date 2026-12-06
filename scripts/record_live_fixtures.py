"""Record real upstream responses as trimmed test fixtures.

Run where the public APIs are reachable (the "Record live fixtures" GitHub
workflow does this). Each source is downloaded with the server's own
download(), trimmed to what the adapters read around the venues, and written
to tests/fixtures/recorded/ with an entry in manifest.json (URL, time,
licence). A source that fails keeps its previous recording and is listed under
"failed" in the manifest, so one outage does not wipe the others.

    python scripts/record_live_fixtures.py            # every source
    python scripts/record_live_fixtures.py tfl mtr    # only names containing these words
"""
import csv
import io
import json
import math
import re
import sys
import unicodedata
import zipfile
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urlencode

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

import future_cities  # noqa: E402
import future_toronto  # noqa: E402

OUT = ROOT / "tests" / "fixtures" / "recorded"
MANIFEST = OUT / "manifest.json"
GTFS_DAYS = (-1, 13)  # Service days kept around the recording date.

LICENCES = {
    "open-meteo": ("Open-Meteo, CC BY 4.0", "https://open-meteo.com/en/license"),
    "met-no": ("MET Norway, CC BY 4.0 / NLOD", "https://api.met.no/doc/License"),
    "eccc": ("Environment and Climate Change Canada, Open Government Licence – Canada",
             "https://eccc-msc.github.io/open-data/licence/readme_en/"),
    "tfl": ("Powered by TfL Open Data. Contains OS data © Crown copyright and database rights",
            "https://tfl.gov.uk/corporate/terms-and-conditions/transport-data-service"),
    "mtr": ("MTR Corporation via DATA.GOV.HK", "https://data.gov.hk/en/terms-and-conditions"),
    "toronto": ("Contains information licensed under the Open Government Licence – Toronto",
                "https://open.toronto.ca/open-data-license/"),
    "metrolinx": ("Metrolinx GO Transit open data", "https://www.metrolinx.com/en/about-us/open-data"),
    "explace": ("Exhibition Place public events page, trimmed to event titles, dates and links",
                "https://www.explace.on.ca/upcoming-events/"),
    "toei": ("Bureau of Transportation, Tokyo Metropolitan Government via ODPT",
             "https://developer.odpt.org/terms"),
    "mta": ("MTA New York City Transit", "https://new.mta.info/developers/terms-and-conditions"),
    "lametro": ("Los Angeles County Metropolitan Transportation Authority",
                "https://developer.metro.net/"),
    "idfm": ("Île-de-France Mobilités, Open Database License (ODbL)",
             "https://prim.iledefrance-mobilites.fr/fr/licences"),
}


def dumps(value):
    return (json.dumps(value, ensure_ascii=False, separators=(",", ":")) + "\n").encode()


def near(lat, lon, venue, km):
    return math.hypot((lon - venue[1]) * 111 * math.cos(math.radians(venue[0])), (lat - venue[0]) * 111) <= km


# --- weather -----------------------------------------------------------------

def open_meteo(city):
    lat, lon, _ = future_cities.CITIES[city]
    params = urlencode({"latitude": lat, "longitude": lon, "timezone": "UTC",
                        "forecast_days": 16, "hourly": "rain,snowfall,weather_code"})
    url = "https://api.open-meteo.com/v1/forecast?" + params
    return url, future_toronto.download(url, timeout=30), lambda body: body


def met_no(city):
    lat, lon, _ = future_cities.CITIES[city]
    url = ("https://api.met.no/weatherapi/locationforecast/2.0/compact?"
           + urlencode({"lat": round(lat, 4), "lon": round(lon, 4)}))

    def trim(body):
        data = json.loads(body)
        # Hourly steps cover the first ~2.5 days; keep those plus a few 6-hourly ones.
        data["properties"]["timeseries"] = data["properties"]["timeseries"][:72]
        return dumps(data)
    return url, future_toronto.download(url, timeout=30), trim


def eccc():
    def trim(body):
        data = json.loads(body)
        properties = data["properties"]
        keep = {key: properties[key] for key in ("name", "lastUpdated", "hourlyForecastGroup") if key in properties}
        return dumps({"type": data.get("type"), "id": data.get("id"), "properties": keep})
    return future_toronto.WEATHER, future_toronto.download(future_toronto.WEATHER, timeout=30), trim


# --- London -------------------------------------------------------------------

def tfl_timetable(line, direction):
    url = f"https://api.tfl.gov.uk/Line/{line}/Timetable/940GZZLUWYP?direction={direction}"

    def trim(body):
        data = json.loads(body)
        routes = data["timetable"]["routes"]
        ends = set()
        for route in routes:
            for item in route["stationIntervals"]:
                # get_london() only reads the last interval of each pattern (its destination).
                item["intervals"] = item["intervals"][-1:]
                ends.update(interval["stopId"] for interval in item["intervals"])
        for key in ("stops", "stations"):
            if key in data:
                data[key] = [stop for stop in data[key] if stop.get("id") in ends or stop.get("id") == "940GZZLUWYP"]
                for stop in data[key]:
                    for heavy in ("lines", "modes", "children", "lineModeGroups", "additionalProperties"):
                        stop.pop(heavy, None)
        return dumps(data)
    return url, future_toronto.download(url, timeout=30), trim


def tfl_roads():
    url = "https://api.tfl.gov.uk/Road/all/Disruption"
    lat, lon, _ = future_cities.CITIES["london"]

    def trim(body):
        data = json.loads(body)
        local, other = [], []
        for item in data:
            point = (item.get("geography") or {}).get("coordinates") or []
            (local if len(point) >= 2 and near(point[1], point[0], (lat, lon), 5) else other).append(item)
        kept = local + other[:12]
        for item in kept:
            for heavy in ("geometry", "streets", "roadDisruptionLines", "roadDisruptionImpactAreas", "roadProjects"):
                item.pop(heavy, None)
        return dumps(kept)
    return url, future_toronto.download(url, timeout=60), trim


# --- Hong Kong ------------------------------------------------------------------

def mtr():
    url = "https://rt.data.gov.hk/v1/transport/mtr/getSchedule.php?line=TML&sta=SUW"
    return url, future_toronto.download(url, timeout=30), lambda body: dumps(json.loads(body))


# --- Toronto ---------------------------------------------------------------------

def toronto_roads():
    west, south, east, north = future_toronto.BOUNDS

    def trim(body):
        data = json.loads(body)
        local, other = [], []
        for row in data["Closure"]:
            try:
                lon, lat = float(row["longitude"]), float(row["latitude"])
            except (KeyError, TypeError, ValueError):
                other.append(row)
                continue
            margin = 0.01
            inside = west - margin <= lon <= east + margin and south - margin <= lat <= north + margin
            (local if inside else other).append(row)
        data["Closure"] = local + other[:12]
        return dumps(data)
    return future_toronto.ROAD, future_toronto.download(future_toronto.ROAD, timeout=60), trim


def explace():
    def trim(body):
        text = body.decode("utf-8")
        cards = re.split(r'(?=<div class="card-events">)', text)
        if len(cards) < 2:
            raise ValueError("No event cards on the calendar page")
        kept = []
        for card in cards[1:]:
            card = re.sub(r"<(script|style|svg|noscript)\b.*?</\1>", "", card, flags=re.S)
            card = re.sub(r"<img\b[^>]*>", "", card)
            card = re.sub(r"\s+", " ", card)
            # Stop each card before the page footer that follows the last one.
            kept.append(card.split("<footer")[0][:1500])
        return ("<!doctype html><html><body>\n" + "\n".join(kept) + "\n</body></html>\n").encode()
    return future_toronto.CALENDAR, future_toronto.download(future_toronto.CALENDAR, timeout=30), trim


# --- GTFS --------------------------------------------------------------------------

def read_rows(archive, name):
    if name + ".txt" not in archive.namelist():
        return None, []
    with archive.open(name + ".txt") as file:
        reader = csv.DictReader(io.TextIOWrapper(file, encoding="utf-8-sig", newline=""))
        return reader.fieldnames, list(reader)


def write_rows(archive, name, header, records):
    stream = io.StringIO()
    writer = csv.DictWriter(stream, fieldnames=header, extrasaction="ignore", lineterminator="\n")
    writer.writeheader()
    writer.writerows(records)
    archive.writestr(name + ".txt", stream.getvalue())


def trim_gtfs(body, station_names, route_types, stop_ids, today):
    """Keep only rail trips that board at the station within GTFS_DAYS of today,
    with the station call and the call after it (what parse_gtfs reads)."""
    def key(value):
        return "".join(c for c in unicodedata.normalize("NFKD", value.casefold()) if c.isalnum())

    window = [today + timedelta(days=offset) for offset in range(GTFS_DAYS[0], GTFS_DAYS[1] + 1)]
    stamps = {day.strftime("%Y%m%d"): day for day in window}
    weekdays = ("monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday")
    source = zipfile.ZipFile(io.BytesIO(body) if isinstance(body, bytes) else body)
    with source:
        stops_header, stops = read_rows(source, "stops")
        names = {key(name) for name in station_names}
        stations = {s["stop_id"] for s in stops if s["stop_id"] in stop_ids or (not stop_ids and key(s["stop_name"]) in names)}
        if not stations:
            raise ValueError("Station missing from feed")
        platforms = stations | {s["stop_id"] for s in stops if s.get("parent_station") in stations}

        calendar_header, calendar = read_rows(source, "calendar")
        dates_header, exceptions = read_rows(source, "calendar_dates")
        active = set()
        for row in calendar:
            if any(row["start_date"] <= stamp <= row["end_date"] and row[weekdays[day.weekday()]] == "1"
                   for stamp, day in stamps.items()):
                active.add(row["service_id"])
        active |= {row["service_id"] for row in exceptions if row["date"] in stamps and row["exception_type"] == "1"}

        routes_header, routes = read_rows(source, "routes")
        rail = {r["route_id"] for r in routes if r["route_type"] in route_types}

        station_trips = {r["trip_id"] for r in future_toronto.rows(source, "stop_times", column="stop_id", values=platforms)}
        trips_header, all_trips = read_rows(source, "trips")
        trips = [t for t in all_trips if t["trip_id"] in station_trips and t["route_id"] in rail and t["service_id"] in active]
        if not trips:
            raise ValueError("No rail trips at the station in the recording window")
        trip_ids = {t["trip_id"] for t in trips}

        calls = {}
        times_header = None
        with source.open("stop_times.txt") as file:
            reader = csv.DictReader(io.TextIOWrapper(file, encoding="utf-8-sig", newline=""))
            times_header = reader.fieldnames
            for row in reader:
                if row["trip_id"] in trip_ids:
                    calls.setdefault(row["trip_id"], []).append(row)
        kept_times, next_stops, seen = [], set(), set()
        for entries in calls.values():
            entries.sort(key=lambda row: int(row["stop_sequence"]))
            for index, row in enumerate(entries):
                if row["stop_id"] in platforms:
                    after = next((e for e in entries[index + 1:] if e["stop_id"] not in platforms), None)
                    for call in (row, after):
                        if call is not None and id(call) not in seen:
                            seen.add(id(call))
                            kept_times.append(call)
                    if after is not None:
                        next_stops.add(after["stop_id"])
        kept_times.sort(key=lambda row: (row["trip_id"], int(row["stop_sequence"])))
        used_stops = platforms | next_stops
        used_stops |= {s.get("parent_station") for s in stops if s["stop_id"] in used_stops and s.get("parent_station")}
        services = {t["service_id"] for t in trips}
        # parse_gtfs() takes the feed's first and last day from the earliest and latest calendar
        # entries when feed_info has none. Keep those rows too so the trimmed feed spans the same days.
        bounds = set()
        if calendar:
            bounds |= {min(calendar, key=lambda r: r["start_date"])["service_id"],
                       max(calendar, key=lambda r: r["end_date"])["service_id"]}
        added = [r for r in exceptions if r["exception_type"] == "1"]
        edge_dates = [min(added, key=lambda r: r["date"]), max(added, key=lambda r: r["date"])] if added else []
        route_ids = {t["route_id"] for t in trips}

        output = io.BytesIO()
        with zipfile.ZipFile(output, "w", zipfile.ZIP_DEFLATED) as target:
            info_header, info = read_rows(source, "feed_info")
            if info_header:
                write_rows(target, "feed_info", info_header, info)
            if calendar_header:
                write_rows(target, "calendar", calendar_header,
                           [r for r in calendar if r["service_id"] in services | bounds])
            if dates_header:
                write_rows(target, "calendar_dates", dates_header,
                           [r for r in exceptions if (r["service_id"] in services and r["date"] in stamps)
                            or any(r is edge for edge in edge_dates)])
            write_rows(target, "routes", routes_header, [r for r in routes if r["route_id"] in route_ids])
            write_rows(target, "stops", stops_header, [s for s in stops if s["stop_id"] in used_stops])
            write_rows(target, "trips", trips_header, trips)
            write_rows(target, "stop_times", times_header, kept_times)
        return output.getvalue()


def gtfs(city):
    if city == "toronto":
        url, names, types, ids = future_toronto.GO, ("Exhibition GO",), ("2",), ()
    else:
        url, names, types, ids = future_cities.GTFS[city]
    today = datetime.now(timezone.utc).date()

    def trim(body):
        small = trim_gtfs(body, names, types, ids, today)
        # The trimmed feed must give exactly the schedule the full feed gives.
        for offset in (0, 1, 6):
            day = today + timedelta(days=offset)
            full, cut = (future_toronto.parse_gtfs(feed, day, 1080, 1320, names, types, ids) for feed in (body, small))
            if full != cut:
                raise ValueError(f"Trimmed feed differs from the full feed on {day}")
        return small
    return url, future_toronto.download(url, limit=400_000_000, timeout=600), trim


SOURCES = {
    "open_meteo_london.json": ("open-meteo", lambda: open_meteo("london")),
    "met_no_london.json": ("met-no", lambda: met_no("london")),
    "eccc_toronto.json": ("eccc", eccc),
    "tfl_jubilee_inbound.json": ("tfl", lambda: tfl_timetable("jubilee", "inbound")),
    "tfl_jubilee_outbound.json": ("tfl", lambda: tfl_timetable("jubilee", "outbound")),
    "tfl_metropolitan_inbound.json": ("tfl", lambda: tfl_timetable("metropolitan", "inbound")),
    "tfl_metropolitan_outbound.json": ("tfl", lambda: tfl_timetable("metropolitan", "outbound")),
    "tfl_road_disruption.json": ("tfl", tfl_roads),
    "mtr_tml_suw.json": ("mtr", mtr),
    "toronto_road_restrictions.json": ("toronto", toronto_roads),
    "explace_upcoming_events.html": ("explace", explace),
    "gtfs_go_exhibition.zip": ("metrolinx", lambda: gtfs("toronto")),
    "gtfs_tokyo_kokuritsu.zip": ("toei", lambda: gtfs("tokyo")),
    "gtfs_newyork_mets.zip": ("mta", lambda: gtfs("newyork")),
    "gtfs_losangeles_expo_park.zip": ("lametro", lambda: gtfs("losangeles")),
    "gtfs_paris_porte_de_paris.zip": ("idfm", lambda: gtfs("paris")),
}


def main(filters):
    OUT.mkdir(parents=True, exist_ok=True)
    manifest = json.loads(MANIFEST.read_text()) if MANIFEST.exists() else {"files": {}}
    manifest["failed"] = {}
    for name, (provider, fetch) in SOURCES.items():
        if filters and not any(word in name for word in filters):
            continue
        fetched = datetime.now(timezone.utc).isoformat(timespec="seconds")
        try:
            url, body, trim = fetch()
            data = trim(body)
        except Exception as error:  # Keep going: one upstream outage must not stop the rest.
            manifest["failed"][name] = f"{type(error).__name__}: {error}"[:300]
            print(f"FAILED {name}: {manifest['failed'][name]}", flush=True)
            continue
        (OUT / name).write_bytes(data)
        licence, terms = LICENCES[provider]
        manifest["files"][name] = {"url": url, "fetched": fetched, "originalBytes": len(body),
                                   "bytes": len(data), "licence": licence, "terms": terms}
        print(f"ok {name}: {len(body):,} -> {len(data):,} bytes", flush=True)
    manifest["files"] = dict(sorted(manifest["files"].items()))
    MANIFEST.write_text(json.dumps(manifest, ensure_ascii=False, indent=1) + "\n")
    return 1 if manifest["failed"] and not manifest["files"] else 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
