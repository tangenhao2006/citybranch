"""Public weather and transit feeds for the future-event simulator."""
from concurrent.futures import ThreadPoolExecutor
from csv import DictWriter
from datetime import datetime, timedelta, timezone
from functools import lru_cache
from io import TextIOWrapper
from os import environ, fstat
import math
import re
import time
import json
import logging
from pathlib import Path
from subprocess import SubprocessError, run
from tempfile import NamedTemporaryFile, TemporaryFile
from threading import Lock, Thread
from urllib.error import HTTPError
from urllib.parse import urlencode
from zoneinfo import ZoneInfo
from zipfile import BadZipFile, ZipFile, ZIP_DEFLATED

from future_toronto import HORIZON, iso, now, parse_gtfs, protect, rows, source

# Keep these venue coordinates in step with scripts/build_weather.py.
CITIES = {
    "beijing": (39.9929, 116.3964, "Asia/Shanghai"),
    "shanghai": (31.1942, 121.4408, "Asia/Shanghai"),
    "newyork": (40.7571, -73.8458, "America/New_York"),
    "tokyo": (35.6779, 139.7149, "Asia/Tokyo"),
    "paris": (48.9245, 2.3600, "Europe/Paris"),
    "london": (51.5560, -0.2795, "Europe/London"),
    "hongkong": (22.3222, 114.1974, "Asia/Hong_Kong"),
    "losangeles": (34.0131, -118.2849, "America/Los_Angeles"),
}

GTFS = {
    "tokyo": ("https://api-public.odpt.org/api/v4/files/Toei/data/Toei-Train-GTFS.zip",
              ("国立競技場",), ("1",), ("426",)),
    "newyork": ("https://rrgtfsfeeds.s3.amazonaws.com/gtfs_subway.zip",
                ("Mets-Willets Point",), ("1",), ("702",)),
    "losangeles": ("https://gitlab.com/LACMTA/gtfs_rail/-/raw/master/gtfs_rail.zip",
                   ("Expo Park / USC Station",), ("0", "1", "2"), ("80125S",)),
    "paris": ("https://eu.ftp.opendatasoft.com/stif/GTFS/IDFM-gtfs.zip",
              ("Saint-Denis - Porte de Paris",), ("1", "401", "402"), ("IDFM:72285",)),
}
WMO = ["dry", "light", "flurries", "rain", "snow"]
paris_feed_lock = Lock()
PARIS_FEED = Path(environ.get("PARIS_FEED_PATH", Path(__file__).resolve().parent / ".generated" / "paris-station.zip"))
paris_refresh_attempt = None
log = logging.getLogger(__name__)


def covered_forecast(hours, begin, zone):
    finish = begin.astimezone(timezone.utc) + timedelta(minutes=HORIZON)
    begin = begin.astimezone(timezone.utc)
    result, minutes = [], 0
    for start, kind, measurements in hours:
        until = start + timedelta(hours=1)
        if until <= begin or start >= finish:
            continue
        minutes += (min(finish, until) - max(begin, start)).total_seconds() / 60
        result.append({"at": iso(start.astimezone(zone)), "kind": kind, **measurements})
    status = "outside" if not result else "ok" if minutes >= HORIZON else "partial"
    return {"status": status, "hours": result,
            "kind": max((hour["kind"] for hour in result), key=WMO.index, default=None)}


def forecast_window(hourly, begin, zone):
    hours = []
    for time, rain, snow, code in zip(*(hourly[key] for key in ("time", "rain", "snowfall", "weather_code")), strict=True):
        if None in (rain, snow, code):
            continue
        # Open-Meteo precipitation describes the preceding hour.
        start = datetime.fromisoformat(time).replace(tzinfo=timezone.utc) - timedelta(hours=1)
        if snow >= 1 or code in (56, 57, 66, 67, 75, 77, 86):
            kind = "snow"
        elif snow > 0 or code in (71, 73, 85):
            kind = "flurries"
        elif rain >= 5 or code in (65, 82, 95, 96, 99):
            kind = "rain"
        elif rain > 0 or code in (51, 53, 55, 61, 63, 80, 81):
            kind = "light"
        else:
            kind = "dry"
        hours.append((start, kind, {"rain": rain, "snow": snow}))
    return covered_forecast(hours, begin, zone)


def met_forecast_window(times, begin, zone):
    hours = []
    for point in times:
        forecast = point["data"].get("next_1_hours")
        if not forecast:
            continue
        # MET Norway's precipitation describes the hour beginning at this time.
        start = datetime.fromisoformat(point["time"])
        amount = forecast["details"]["precipitation_amount"]
        symbol = forecast["summary"]["symbol_code"]
        if "snow" in symbol or "sleet" in symbol:
            kind = "flurries" if "light" in symbol else "snow"
        elif amount >= 5 or "heavyrain" in symbol or "thunder" in symbol:
            kind = "rain"
        else:
            kind = "light" if amount > 0 else "dry"
        hours.append((start, kind, {"precipitation": amount}))
    return covered_forecast(hours, begin, zone)


def get_forecast(city, begin, zone):
    if begin > now() + timedelta(days=16) or begin < now() - timedelta(days=1):
        return {"status": "outside", "hours": []}
    lat, lon, _ = CITIES[city]
    params = urlencode({"latitude": lat, "longitude": lon, "timezone": "UTC",
                        "forecast_days": 16, "hourly": "rain,snowfall,weather_code"})
    attempts = [
        ("open-meteo", "https://api.open-meteo.com/v1/forecast?" + params,
         lambda payload: forecast_window(payload["hourly"], begin, zone)),
        ("met-no", "https://api.met.no/weatherapi/locationforecast/2.0/compact?"
         + urlencode({"lat": round(lat, 4), "lon": round(lon, 4)}),
         lambda payload: met_forecast_window(payload["properties"]["timeseries"], begin, zone)),
    ]
    best = {"status": "unavailable", "hours": []}
    for provider, url, parse in attempts:
        try:
            fetched, body = source(url, 1800, timeout=6)
            window = {**parse(json.loads(body)), "fetched": fetched, "provider": provider}
        except (OSError, SubprocessError, ValueError, KeyError, TypeError) as error:
            reason = f"HTTP {error.code}" if isinstance(error, HTTPError) else type(error).__name__
            log.warning("%s weather %s: %s", city, provider, reason)
            continue
        if window["status"] == "ok":
            return window
        if best["status"] == "unavailable" or len(window["hours"]) > len(best["hours"]):
            best = window
    return best


def compact_paris_feed(source_file, output_file):
    _, _, route_types, stop_ids = GTFS["paris"]
    with ZipFile(source_file) as source_zip, ZipFile(output_file, "w", ZIP_DEFLATED) as output_zip:
        # Keep the official service calendar and stop metadata for window and
        # direction checks. Only station-serving rail trips need stop times.
        for name in ("feed_info.txt", "calendar.txt", "calendar_dates.txt", "stops.txt", "routes.txt"):
            if name in source_zip.namelist():
                output_zip.writestr(name, source_zip.read(name))
        stations = set(stop_ids)
        platforms = stations | {r["stop_id"] for r in rows(source_zip, "stops", column="parent_station", values=stations)}
        boarding_trips = {r["trip_id"] for r in rows(source_zip, "stop_times", column="stop_id", values=platforms)}
        routes = {r["route_id"] for r in rows(source_zip, "routes", column="route_type", values=route_types)}
        trips = [r for r in rows(source_zip, "trips", column="trip_id", values=boarding_trips) if r["route_id"] in routes]
        if not trips:
            raise ValueError("No rail trips found at Saint-Denis – Porte de Paris")
        trip_ids = {r["trip_id"] for r in trips}
        for name, records in (("trips", iter(trips)),
                              ("stop_times", rows(source_zip, "stop_times", column="trip_id", values=trip_ids))):
            with output_zip.open(name + ".txt", "w") as target, TextIOWrapper(target, encoding="utf-8", newline="") as stream:
                first = next(records)
                writer = DictWriter(stream, fieldnames=list(first))
                writer.writeheader()
                writer.writerow(first)
                writer.writerows(records)


def refresh_paris_feed(path=PARIS_FEED):
    path.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryFile() as feed:
        run(["curl", "-fLsS", "--max-time", "90", "--max-filesize", "190000000", GTFS["paris"][0]],
            stdout=feed, check=True)
        with NamedTemporaryFile(dir=path.parent, delete=False) as output:
            temporary = Path(output.name)
        try:
            compact_paris_feed(feed, temporary)
            temporary.replace(path)
        finally:
            temporary.unlink(missing_ok=True)


def refresh_paris_if_stale(path, stamp):
    global paris_refresh_attempt
    with paris_feed_lock:
        current = time.time()
        if current - stamp < 24*3600 or (paris_refresh_attempt is not None and current - paris_refresh_attempt < 3600):
            return
        paris_refresh_attempt = current

    def refresh():
        try:
            refresh_paris_feed(path)
        except (OSError, ValueError, BadZipFile, SubprocessError):
            log.exception("Paris timetable refresh failed")

    Thread(target=refresh, name="paris-timetable-refresh", daemon=True).start()


@lru_cache(maxsize=36)
def station_window(city, day, start, end, bucket):
    url, names, route_types, stops = GTFS[city]
    fetched, body = source(url, 3600)
    schedule = parse_gtfs(body, day, start, end, names, route_types, stops)
    return {**schedule, "fetched": fetched}


def get_gtfs(city, day, start, end):
    bucket = int(time.time()) // 3600
    if city == "paris":
        if environ.get("AWS_LAMBDA_FUNCTION_NAME"):
            return {"status": "unavailable", "departures": []}
        try:
            feed = PARIS_FEED.open("rb")
        except FileNotFoundError:
            refresh_paris_if_stale(PARIS_FEED, 0)
            return {"status": "updating", "departures": []}
        with feed:
            stamp = fstat(feed.fileno()).st_mtime
            refresh_paris_if_stale(PARIS_FEED, stamp)
            _, names, types, stops = GTFS["paris"]
            schedule = parse_gtfs(feed, day, start, end, names, types, stops)
        return {**schedule, "fetched": iso(datetime.fromtimestamp(stamp, timezone.utc))}
    return station_window(city, day, start, end, bucket)

WEEKDAYS = ("monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday")


def schedule_days(name):
    """Weekdays (0 = Monday) a TfL schedule name covers, e.g. "Monday - Thursday",
    "Saturdays and Public Holidays" or "Saturday (also Good Friday)"."""
    text = name.split("(")[0].lower()
    found = list(re.finditer("|".join(WEEKDAYS), text))
    days = [WEEKDAYS.index(match.group()) for match in found]
    if len(found) == 2 and re.search(r"-|–|\bto\b", text[found[0].end():found[1].start()]):
        return set(range(days[0], days[1] + 1))
    return set(days)


def get_london(day, start, end):
    departures = []
    fetched_at = []

    def line_timetable(line, direction):
        url = f"https://api.tfl.gov.uk/Line/{line}/Timetable/940GZZLUWYP?direction={direction}"
        fetched, body = source(url, 3600)
        data = json.loads(body)
        # TfL lists stop names under "stations" or "stops" depending on the line.
        names = {stop["id"]: stop["name"] for key in ("stops", "stations") for stop in data.get(key, [])}
        seen = {}
        covered = set()
        for route in data["timetable"]["routes"]:
            destinations = {item["id"]: names.get(item["intervals"][-1]["stopId"], line.title())
                            for item in route["stationIntervals"] if item["intervals"]}
            for day_offset in range(-1, (end - 1) // 1440 + 1):
                weekday = (day.weekday() + day_offset) % 7
                schedule = next((s for s in route["schedules"] if weekday in schedule_days(s["name"])), None)
                if schedule is None:
                    continue
                covered.add(day_offset)
                for item in schedule["knownJourneys"]:
                    minute = day_offset * 1440 + int(item["hour"]) * 60 + int(item["minute"])
                    if start <= minute < end:
                        # TfL sends stationIntervals ids as strings and intervalId as a number.
                        interval = str(item["intervalId"])
                        seen[(minute, interval)] = {"minute": minute, "direction": "east" if direction == "outbound" else "west",
                                                    "headsign": destinations.get(interval, line.title()),
                                                    "line": line}
        # A timetable without a schedule for the event day (TfL sometimes
        # publishes only the weekend one) does not count as a loaded line.
        complete = all(offset in covered for offset in range(start // 1440, (end - 1) // 1440 + 1))
        return fetched, list(seen.values()), complete

    with ThreadPoolExecutor(max_workers=4) as pool:
        calls = [pool.submit(line_timetable, line, direction)
                 for line in ("jubilee", "metropolitan") for direction in ("inbound", "outbound")]
        complete = 0
        for future in calls:
            try:
                fetched, trains, whole = future.result()
            except (OSError, ValueError, KeyError, TypeError, SubprocessError):
                continue
            fetched_at.append(fetched)
            departures.extend(trains)
            complete += whole
    if not departures and not complete:
        return {"status": "unavailable", "departures": []}
    return {"status": "regular" if complete == 4 else "partial",
            "kind": "regular", "fetched": min(fetched_at),
            "departures": sorted(departures, key=lambda item: item["minute"])}


def get_mtr_arrivals(begin, end, zone):
    current = now().astimezone(zone)
    if begin > current + timedelta(hours=1) or end <= current:
        return {"status": "outside", "departures": []}
    fetched, body = source("https://rt.data.gov.hk/v1/transport/mtr/getSchedule.php?line=TML&sta=SUW", 60)
    data = json.loads(body)
    if not data.get("data") or str(data.get("status")) == "0":
        return {"status": "unavailable", "departures": []}
    times = data["data"]["TML-SUW"]
    departures = []
    for label, direction in (("UP", "east"), ("DOWN", "west")):
        arrivals = times.get(label)
        if not isinstance(arrivals, list):
            continue
        for item in arrivals:
            if not isinstance(item, dict) or item.get("valid") != "Y":
                continue
            at = datetime.fromisoformat(item["time"]).replace(tzinfo=zone)
            if begin <= at < end:
                minute = (at.date() - begin.date()).days * 1440 + at.hour * 60 + at.minute
                departures.append({"minute": minute, "direction": direction, "headsign": item["dest"]})
    return {"status": "partial", "kind": "live", "fetched": fetched,
            "departures": sorted(departures, key=lambda train: train["minute"])}


def get_hongkong(begin, end, zone, start):
    # MTR publishes a 06:10 first train and three destination-specific last
    # times. Use the earliest last train for a conservative two-way window.
    # For an event, use the upper non-peak headway rounded up, and MTR's
    # published early/late headway upper bound. These are simulated departures.
    stop = start + HORIZON
    departures = []
    for offset in range(-1, (stop - 1) // 1440 + 1):
        for first, last, gap in ((370, 420, 12), (420, 1320, 8), (1320, 1465, 12)):
            for at in range(offset * 1440 + first, offset * 1440 + last, gap):
                if start <= at < stop:
                    departures.extend({"minute": at, "direction": direction, "headsign": "Tuen Ma Line"}
                                      for direction in ("east", "west"))
    live = protect(get_mtr_arrivals, begin, end, zone)
    return {"status": "headway", "kind": "headway", "departures": departures,
            "live": live.get("departures", [])}


def london_roads(begin, end):
    fetched, body = source("https://api.tfl.gov.uk/Road/all/Disruption")
    restrictions = json.loads(body)
    if not isinstance(restrictions, list):
        raise ValueError("TfL road disruptions must be a JSON array")
    lat, lon, _ = CITIES["london"]
    items = []
    for restriction in restrictions:
        if not isinstance(restriction, dict):
            continue
        location = restriction.get("geography")
        if not isinstance(location, dict):
            continue
        coordinates = location.get("coordinates")
        if location.get("type") != "Point" or not coordinates:
            continue
        x, y = coordinates[:2]
        if not (-180 <= x <= 180 and -90 <= y <= 90):
            raise ValueError("TfL road disruption coordinates out of range")
        if math.hypot((x-lon)*69, (y-lat)*111) > 2:
            continue
        first, last = restriction.get("startDateTime"), restriction.get("endDateTime")
        if not first or not last:
            continue
        left, right = max(begin, datetime.fromisoformat(first)), min(end, datetime.fromisoformat(last))
        if left >= right:
            continue
        items.append({"name": restriction.get("location"), "description": restriction.get("comments"),
                      "intervals": [[iso(left), iso(right)]]})
    return {"status": "ok", "fetched": fetched, "kind": "context", "items": items}


def rail_window(city, day, start, begin, end, zone):
    if city in GTFS:
        return get_gtfs(city, day, start, start+HORIZON)
    if city == "london":
        return get_london(day, start, start+HORIZON)
    if city == "hongkong":
        return get_hongkong(begin, end, zone, start)
    return {"status": "unavailable", "departures": []}


def get_city_window(city, day, start, rail=None):
    """rail(city, day, start, begin, end, zone) replaces rail_window; the static data build uses it."""
    zone = ZoneInfo(CITIES[city][2])
    begin = datetime.combine(day, datetime.min.time(), zone) + timedelta(minutes=start)
    end = begin + timedelta(minutes=HORIZON)
    if begin.utcoffset() != end.utcoffset() or begin.utcoffset() != begin.replace(fold=1).utcoffset():
        raise ValueError("Choose a window outside the local clock change")
    with ThreadPoolExecutor(max_workers=3) as pool:
        rail = pool.submit(protect, rail or rail_window, city, day, start, begin, end, zone)
        weather = pool.submit(protect, get_forecast, city, begin, zone)
        roads = pool.submit(protect, london_roads, begin, end) if city == "london" else None
        return {"rail": rail.result(), "roads": roads.result() if roads else {"status": "unavailable"}, "weather": weather.result(),
                "date": day.isoformat(), "start": start, "horizon": HORIZON}
