"""Public weather and transit feeds for the future-event simulator."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from functools import lru_cache
import math
import time
import json
from subprocess import SubprocessError, run
from tempfile import TemporaryFile
from threading import Lock
from urllib.parse import urlencode
from zoneinfo import ZoneInfo

from future_toronto import HORIZON, iso, now, parse_gtfs, protect, source

# Keep these venue coordinates in step with scripts/build_weather.py.
CITIES = {
    "beijing": (39.9929, 116.3964, "Asia/Shanghai"),
    "shanghai": (31.1942, 121.4408, "Asia/Shanghai"),
    "newyork": (40.7571, -73.8458, "America/New_York"),
    "tokyo": (35.6779, 139.7149, "Asia/Tokyo"),
    "paris": (48.9245, 2.3600, "Europe/Paris"),
    "london": (51.5560, -0.2795, "Europe/London"),
    "hongkong": (22.3254, 114.1926, "Asia/Hong_Kong"),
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


def forecast_window(hourly, begin, zone):
    finish = begin + timedelta(minutes=HORIZON)
    result = []
    for time, rain, snow, code in zip(*(hourly[key] for key in ("time", "rain", "snowfall", "weather_code")), strict=True):
        # Forecast rain and snow are preceding-hour accumulations.
        start = datetime.fromisoformat(time).replace(tzinfo=timezone.utc) - timedelta(hours=1)
        if start + timedelta(hours=1) <= begin or start >= finish or None in (rain, snow, code):
            continue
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
        result.append({"at": iso(start.astimezone(zone)), "kind": kind, "rain": rain, "snow": snow})
    overlap = sum(
        (min(finish, timestamp + timedelta(hours=1)) - max(begin, timestamp)).total_seconds()
        for row in result for timestamp in [datetime.fromisoformat(row["at"])]
    )
    status = "outside" if not result else "ok" if overlap >= HORIZON * 60 else "partial"
    return {"status": status, "hours": result,
            "kind": max((hour["kind"] for hour in result), key=WMO.index, default=None)}


def get_forecast(city, begin, zone):
    if begin > now() + timedelta(days=16) or begin < now() - timedelta(days=1):
        return {"status": "outside", "hours": []}
    lat, lon, _ = CITIES[city]
    params = urlencode({"latitude": lat, "longitude": lon, "timezone": "UTC",
                        "forecast_days": 16, "hourly": "rain,snowfall,weather_code"})
    fetched, body = source("https://api.open-meteo.com/v1/forecast?" + params)
    return {**forecast_window(json.loads(body)["hourly"], begin, zone), "fetched": fetched}


@lru_cache(maxsize=1)
def paris_feed(bucket):
    feed = TemporaryFile()
    try:
        run(["curl", "-fLsS", "--max-time", "42", "--max-filesize", "190000000", GTFS["paris"][0]],
            stdout=feed, check=True)
        feed.seek(0)
        return now().isoformat(timespec="seconds"), feed
    except (OSError, SubprocessError):
        feed.close()
        raise


@lru_cache(maxsize=36)
def station_window(city, day, start, end, bucket):
    url, names, route_types, stops = GTFS[city]
    if city == "paris":
        fetched, body = paris_feed(bucket)
    else:
        fetched, body = source(url, 3600)
    schedule = parse_gtfs(body, day, start, end, names, route_types, stops)
    return {**schedule, "fetched": fetched}


def get_gtfs(city, day, start, end):
    bucket = int(time.time()) // 3600
    if city == "paris":
        # Serialize access to the shared archive and reuse any window cached
        # while a duplicate request was waiting.
        with paris_feed_lock:
            return station_window(city, day, start, end, bucket)
    return station_window(city, day, start, end, bucket)

def get_london(day, start, end):
    departures = []
    fetched_at = []
    expected = ["Monday - Thursday"] * 4 + ["Friday", "Saturday", "Sunday"]

    def line_timetable(line, direction):
        url = f"https://api.tfl.gov.uk/Line/{line}/Timetable/940GZZLUWYP?direction={direction}"
        fetched, body = source(url, 3600)
        data = json.loads(body)
        names = {station["id"]: station["name"] for station in data.get("stations", [])}
        seen = {}
        for route in data["timetable"]["routes"]:
            destinations = {item["id"]: names.get(item["intervals"][-1]["stopId"], line.title())
                            for item in route["stationIntervals"] if item["intervals"]}
            for day_offset in range(-1, (end - 1) // 1440 + 1):
                wanted = expected[(day.weekday() + day_offset) % 7]
                for schedule in route["schedules"]:
                    if not schedule["name"].startswith(wanted):
                        continue
                    for item in schedule["knownJourneys"]:
                        minute = day_offset * 1440 + int(item["hour"]) * 60 + int(item["minute"])
                        if start <= minute < end:
                            key = (minute, item["intervalId"])
                            seen[key] = {"minute": minute, "direction": "east" if direction == "outbound" else "west",
                                         "headsign": destinations.get(item["intervalId"], line.title())}
        return fetched, list(seen.values())

    with ThreadPoolExecutor(max_workers=4) as pool:
        calls = [pool.submit(line_timetable, line, direction)
                 for line in ("jubilee", "metropolitan") for direction in ("inbound", "outbound")]
        for future in calls:
            try:
                fetched, trains = future.result()
            except (OSError, ValueError, KeyError, TypeError, SubprocessError):
                continue
            fetched_at.append(fetched)
            departures.extend(trains)
    if not fetched_at:
        return {"status": "unavailable", "departures": []}
    return {"status": "regular" if len(fetched_at) == 4 else "partial",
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
        for item in times.get(label, []):
            if item.get("valid") != "Y":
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
    lat, lon, _ = CITIES["london"]
    items = []
    for restriction in json.loads(body):
        location = restriction.get("geography") or {}
        coordinates = location.get("coordinates")
        if location.get("type") != "Point" or not coordinates:
            continue
        x, y = coordinates[:2]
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


def get_city_window(city, day, start):
    zone = ZoneInfo(CITIES[city][2])
    begin = datetime.combine(day, datetime.min.time(), zone) + timedelta(minutes=start)
    end = begin + timedelta(minutes=HORIZON)
    if begin.utcoffset() != end.utcoffset() or begin.utcoffset() != begin.replace(fold=1).utcoffset():
        raise ValueError("Choose a window outside the local clock change")
    with ThreadPoolExecutor(max_workers=3) as pool:
        rail = pool.submit(protect, rail_window, city, day, start, begin, end, zone)
        weather = pool.submit(protect, get_forecast, city, begin, zone)
        roads = pool.submit(protect, london_roads, begin, end) if city == "london" else None
        return {"rail": rail.result(), "roads": roads.result() if roads else {"status": "unavailable"}, "weather": weather.result(),
                "date": day.isoformat(), "start": start, "horizon": HORIZON}
