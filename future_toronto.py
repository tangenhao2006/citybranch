"""Public-data adapters for the Exhibition Place dispersal model."""
import csv
import io
import json
import re
import subprocess
import time
import zipfile
import unicodedata
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta, timezone
from functools import lru_cache
from html import unescape
from os import environ
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo

TORONTO = ZoneInfo("America/Toronto")
GO = "https://assets.metrolinx.com/raw/upload/Documents/Metrolinx/Open%20Data/GO-GTFS.zip"
ROAD = "https://secure.toronto.ca/opendata/cart/road_restrictions/v3?format=json"
WEATHER = "https://api.weather.gc.ca/collections/citypageweather-realtime/items/on-143?f=json"
CALENDAR = "https://www.explace.on.ca/upcoming-events/"
BOUNDS = (-79.431, 43.625, -79.403, 43.645)
HORIZON = 240
SNAPSHOT_PATH = Path(__file__).resolve().parent / "dist" / "toronto-streets.js"


def now():
    return datetime.now(timezone.utc)


def download(url, limit=80_000_000, timeout=12):
    user_agent = "CityBranch/1.0 https://github.com/tangenhao2006/citybranch"
    req = Request(url, headers={"User-Agent": user_agent})
    try:
        with urlopen(req, timeout=timeout) as response:
            body = response.read(limit + 1)
    except HTTPError:
        raise
    except OSError as error:
        if environ.get("AWS_LAMBDA_FUNCTION_NAME"):
            raise
        # curl can use the operating system trust store when Python's differs.
        try:
            body = subprocess.run(
                ["curl", "-fLsS", "--user-agent", user_agent, "--max-time", str(timeout),
                 "--max-filesize", str(limit), url],
                check=True, capture_output=True
            ).stdout
        except FileNotFoundError:
            raise error from None
    if len(body) > limit:
        raise ValueError("Upstream response exceeded its size limit")
    return body


@lru_cache(maxsize=24)
def cached(url, bucket, timeout):
    return now().isoformat(timespec="seconds"), download(url, timeout=timeout)


def source(url, ttl=600, *, timeout=12):
    if url == GO:
        # go_feed() keeps the one copy of this large archive.
        return now().isoformat(timespec="seconds"), download(url, timeout=timeout)
    return cached(url, (ttl, int(time.time()) // ttl), timeout)


def rows(archive, name, *, column=None, values=None):
    with archive.open(name + ".txt") as file:
        reader = csv.reader(io.TextIOWrapper(file, encoding="utf-8-sig", newline=""))
        header = next(reader, [])
        index = header.index(column) if column is not None else None
        for row in reader:
            if row and (index is None or (len(row) > index and row[index] in values)):
                yield dict(zip(header, row))


def feed_date(value):
    return datetime.strptime(value, "%Y%m%d").date()


def iso(value):
    return value.isoformat(timespec="minutes")


def parse_gtfs(body, day, start, end, station_names=("Exhibition GO",), route_types=("2",), stop_ids=()):
    def seconds(value):
        hour, minute, second = map(int, value.split(":"))
        return hour * 3600 + minute * 60 + second

    def station_key(value):
        return "".join(char for char in unicodedata.normalize("NFKD", value.casefold()) if char.isalnum())

    with zipfile.ZipFile(io.BytesIO(body) if isinstance(body, bytes) else body) as archive:
        members = set(archive.namelist())
        info = next(rows(archive, "feed_info"), {}) if "feed_info.txt" in members else {}
        calendar = list(rows(archive, "calendar")) if "calendar.txt" in members else []
        exceptions = list(rows(archive, "calendar_dates")) if "calendar_dates.txt" in members else []
        begins = [r["start_date"] for r in calendar] + [r["date"] for r in exceptions if r["exception_type"] == "1"]
        ends = [r["end_date"] for r in calendar] + [r["date"] for r in exceptions if r["exception_type"] == "1"]
        first = feed_date(info.get("feed_start_date") or min(begins))
        last = feed_date(info.get("feed_end_date") or max(ends))
        last_day = day + timedelta(days=(end - 1) // 1440)
        result = {"status": "outside", "first": first.isoformat(), "last": last.isoformat(),
                  "version": info.get("feed_version"), "departures": []}
        if last_day < first or day > last + timedelta(days=1):
            return result
        result["status"] = "ok" if first <= day and last_day <= last else "partial"
        valid_days = [day + timedelta(days=i) for i in range(-1, (end - 1) // 1440 + 1)]
        dates = {value.strftime("%Y%m%d"): value for value in valid_days if first <= value <= last}
        active = {key: set() for key in dates}
        if calendar:
            weekdays = ("monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday")
            for row in calendar:
                for key, value in dates.items():
                    if row["start_date"] <= key <= row["end_date"] and row[weekdays[value.weekday()]] == "1":
                        active[key].add(row["service_id"])
        if exceptions:
            for row in exceptions:
                if row["date"] in active:
                    services = active[row["date"]]
                    if row["exception_type"] == "1":
                        services.add(row["service_id"])
                    else:
                        services.discard(row["service_id"])
        offsets = {}
        for key, services in active.items():
            for service in services:
                offsets.setdefault(service, []).append((dates[key] - day).days * 86400)
        rail = {row["route_id"] for row in rows(archive, "routes") if row["route_type"] in route_types}
        stops = {r["stop_id"]: r for r in rows(archive, "stops")}
        names = {station_key(name) for name in station_names}
        stations = {key for key, r in stops.items()
                    if key in stop_ids or (not stop_ids and station_key(r["stop_name"]) in names)}
        if not stations:
            raise ValueError("The selected station is missing from the feed")
        platforms = stations | {key for key, r in stops.items() if r.get("parent_station") in stations}
        day_offsets = [(value - day).days * 86400 for value in dates.values()]
        boarding = {}
        station_trips = set()
        for row in rows(archive, "stop_times", column="stop_id", values=platforms):
            if row.get("pickup_type", "") in ("", "0") and row["departure_time"]:
                station_trips.add(row["trip_id"])
                at = seconds(row["departure_time"])
                if any(start * 60 <= at + offset < end * 60 for offset in day_offsets):
                    boarding.setdefault(row["trip_id"], []).append(row)
        day_key = day.strftime("%Y%m%d")
        same_day = active.get(day_key, set())
        all_trips = {r["trip_id"]: r for r in rows(archive, "trips", column="trip_id", values=station_trips)
                     if r["route_id"] in rail}
        # Count the trains that stop here at any time on the event's service day. None at all
        # means the operator has suspended the station that day (for example a weekend closure).
        result["dayTrains"] = sum(1 for r in all_trips.values() if r["service_id"] in same_day)
        trips = {key: r for key, r in all_trips.items() if key in boarding and r["service_id"] in offsets}
        times = {trip: boarding[trip] for trip in trips}
        if times:
            for row in rows(archive, "stop_times", column="trip_id", values=times):
                if row["stop_id"] not in platforms:
                    times[row["trip_id"]].append(row)
        for trip, entries in times.items():
            entries.sort(key=lambda row: int(row["stop_sequence"]))
            for index, row in enumerate(entries[:-1]):
                stop = row["stop_id"]
                if stop not in platforms or row.get("pickup_type", "") not in ("", "0"):
                    continue
                next_stop = next((entry["stop_id"] for entry in entries[index+1:] if entry["stop_id"] not in platforms), None)
                if next_stop is None or not row["departure_time"]:
                    continue
                trip_info = trips[trip]
                if station_names == ("Exhibition GO",) or trip_info.get("direction_id") not in ("0", "1"):
                    direction = "east" if float(stops[next_stop]["stop_lon"]) > float(stops[stop]["stop_lon"]) else "west"
                else:
                    direction = "east" if trip_info["direction_id"] == "0" else "west"
                for offset in offsets[trips[trip]["service_id"]]:
                    departure = offset + seconds(row["departure_time"])
                    if start * 60 <= departure < end * 60:
                        result["departures"].append({
                            "minute": departure // 60, "time": row["departure_time"],
                            "direction": direction, "headsign": trip_info.get("trip_headsign") or stops[next_stop]["stop_name"],
                            "serviceDate": (day + timedelta(days=offset//86400)).isoformat(),
                        })
        result["departures"].sort(key=lambda item: item["minute"])
        if result["status"] == "ok" and day_key in dates and not result["dayTrains"] and not result["departures"]:
            result["suspended"] = True
        return result


GO_FEED = {"fetched": None, "body": None, "bucket": None, "failed": 0.0}
GO_TTL = 3600
GO_RETRY = 300


def go_feed():
    """Return the GO feed, keeping one copy in memory.

    The archive is tens of megabytes, so it is not kept in the shared LRU cache, which could
    hold several hourly copies at once on a small server. A failed refresh keeps serving the
    last archive that downloaded and waits a few minutes before it tries again.
    """
    bucket = int(time.time()) // GO_TTL
    if GO_FEED["body"] is not None and (GO_FEED["bucket"] == bucket or time.time() - GO_FEED["failed"] < GO_RETRY):
        return GO_FEED["fetched"], GO_FEED["body"], GO_FEED["bucket"] != bucket
    try:
        timeout = 20 if environ.get("AWS_LAMBDA_FUNCTION_NAME") else 60
        fetched, body = source(GO, GO_TTL, timeout=timeout)
        zipfile.ZipFile(io.BytesIO(body)).close()
    except (OSError, ValueError, zipfile.BadZipFile, subprocess.SubprocessError):
        GO_FEED["failed"] = time.time()
        if GO_FEED["body"] is None:
            raise
        return GO_FEED["fetched"], GO_FEED["body"], True
    GO_FEED.update(fetched=fetched, body=body, bucket=bucket, failed=0.0)
    return fetched, body, False


def get_rail(day, start, end):
    fetched, body, stale = go_feed()
    schedule = {**parse_gtfs(body, day, start, end), "fetched": fetched}
    if stale:
        schedule["stale"] = True
    return schedule


# A GTFS service day read once, from midnight to the end of the last window that can start
# that day, so the static data build can cut every window from it without rereading the feed.
DAY_SPAN = 1440 + HORIZON


def slice_gtfs(whole, day, start, end):
    """Return what parse_gtfs(body, day, start, end) returns, cut from parse_gtfs(body, day, 0, DAY_SPAN)."""
    first, last = date.fromisoformat(whole["first"]), date.fromisoformat(whole["last"])
    result = {"status": "outside", "first": whole["first"], "last": whole["last"],
              "version": whole.get("version"), "departures": []}
    last_day = day + timedelta(days=(end - 1) // 1440)
    if last_day < first or day > last + timedelta(days=1):
        return result
    result["status"] = "ok" if first <= day and last_day <= last else "partial"
    result["dayTrains"] = whole["dayTrains"]
    result["departures"] = [train for train in whole["departures"] if start <= train["minute"] < end]
    if result["status"] == "ok" and not result["dayTrains"] and not result["departures"]:
        result["suspended"] = True
    return result


def inside(lon, lat):
    west, south, east, north = BOUNDS
    return west <= lon <= east and south <= lat <= north


def active_intervals(row, begin, end):
    lower = max(begin, datetime.fromtimestamp(int(row["startTime"])/1000, TORONTO))
    upper = min(end, datetime.fromtimestamp(int(row["endTime"])/1000, TORONTO))
    if lower >= upper:
        return []
    weekdays = ("Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday")
    has_schedule = row.get("scheduleEveryday") or any(row.get("schedule" + day) for day in weekdays)
    if not has_schedule:
        return [[iso(lower), iso(upper)]]
    windows = []
    day = lower.date() - timedelta(days=1)
    while day <= upper.date():
        spec = row.get("schedule" + weekdays[day.weekday()]) or row.get("scheduleEveryday") or ""
        slots = re.findall(r"(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})", spec)
        midnight = datetime.combine(day, datetime.min.time(), TORONTO)
        if spec and not slots:
            slots = [("0", "0", "24", "0")]
        for h1, m1, h2, m2 in slots:
            left = midnight + timedelta(hours=int(h1), minutes=int(m1))
            right = midnight + timedelta(hours=int(h2), minutes=int(m2))
            if right <= left:
                right += timedelta(days=1)
            overlap = [max(lower, left), min(upper, right)]
            if overlap[0] < overlap[1]:
                windows.append([iso(point) for point in overlap])
        day += timedelta(days=1)
    return windows


def get_roads(begin, end):
    fetched, body = source(ROAD)
    local = []
    for row in json.loads(body)["Closure"]:
        try:
            lon, lat = float(row["longitude"]), float(row["latitude"])
            paths = json.loads("[" + (row.get("geoPolyline") or "") + "]") or [[lon, lat]]
            if isinstance(paths[0], (float, int)):
                paths = [paths]
            if not inside(lon, lat) and not any(inside(*point) for point in paths):
                continue
            intervals = active_intervals(row, begin, end)
        except (KeyError, ValueError, TypeError):
            continue
        if intervals:
            local.append({"name": row["road"], "description": row.get("name"),
                          "closed": row.get("type") == "ROAD_CLOSED", "planned": bool(int(row.get("planned") or 0)),
                          "intervals": intervals, "points": paths})
    return {"status": "ok", "fetched": fetched, "items": local}


def weather_kind(condition):
    text = condition.casefold()
    if re.search(r"heavy snow|freezing|ice pellet|blizzard", text):
        return "snow"
    if re.search(r"snow|flurries", text):
        return "flurries"
    if re.search(r"heavy rain|thunderstorm|heavy shower", text):
        return "rain"
    if re.search(r"rain|drizzle|shower", text):
        return "light"
    return "dry"


def get_weather(begin, end):
    if begin > now() + timedelta(hours=26):
        return {"status": "outside", "hours": []}
    fetched, body = source(WEATHER)
    group = json.loads(body)["properties"]["hourlyForecastGroup"]
    valid = []
    for hour in group["hourlyForecasts"]:
        stamp = datetime.fromisoformat(hour["timestamp"]).astimezone(timezone.utc)
        if stamp > begin - timedelta(hours=1) and stamp < end:
            valid.append({"at": iso(stamp.astimezone(TORONTO)), "condition": hour["condition"],
                          "kind": weather_kind(hour["condition"]["en"])})
    if not valid:
        return {"status": "outside", "fetched": fetched, "hours": []}
    ranking = ["dry", "light", "flurries", "rain", "snow"]
    covered = sum(1 for i in range(HORIZON // 60) if any(
        datetime.fromisoformat(hour["at"]) <= begin + timedelta(hours=i)
        < datetime.fromisoformat(hour["at"]) + timedelta(hours=1) for hour in valid
    ))
    return {"status": "ok" if covered == HORIZON // 60 else "partial", "fetched": fetched,
            "issued": group["timestamp"]["en"], "kind": max((hour["kind"] for hour in valid),key=ranking.index),
            "hours": valid}


def protect(fetch, *args):
    try:
        return fetch(*args)
    except (OSError, ValueError, KeyError, TypeError, IndexError, StopIteration, zipfile.BadZipFile,
            subprocess.SubprocessError):
        return {"status": "unavailable"}


def get_window(day, start, rail=None):
    """rail(day, start, end) replaces the GO lookup; the static data build passes a cut of a whole day."""
    begin = datetime.combine(day, datetime.min.time(), TORONTO) + timedelta(minutes=start)
    end = begin + timedelta(minutes=HORIZON)
    if begin.utcoffset() != end.utcoffset() or begin.utcoffset() != begin.replace(fold=1).utcoffset():
        raise ValueError("Choose a window outside the Toronto clock change")
    with ThreadPoolExecutor(max_workers=3) as pool:
        rail = pool.submit(protect, rail or get_rail, day, start, start+HORIZON)
        roads = pool.submit(protect, get_roads, begin, end)
        weather = pool.submit(protect, get_weather, begin, end)
        return {"rail": rail.result(), "roads": roads.result(), "weather": weather.result(),
                "date": day.isoformat(), "start": start, "horizon": HORIZON}


def get_events():
    fetched, body = source(CALENDAR, 3600)
    text = body.decode("utf-8")
    cards = re.split(r'<div class="card-events">', text)
    if len(cards) < 2:
        raise ValueError("Official calendar card format changed")
    events = []
    for card in cards[1:]:
        title = re.search(r"<h6>(.*?)</h6>", card, re.S)
        label = re.search(r'fa-calendar-alt"></i>\s*([^<]+)', card)
        url = re.search(r'href="(https://www\.explace\.on\.ca/event/[^"]+)"', card)
        if not (title and label and url):
            continue
        dates = re.search(r"([A-Za-z]+)\s+(\d{1,2})(?:\s*[–-]\s*(?:([A-Za-z]+)\s+)?(\d{1,2}))?,\s*(\d{4})",
                          unescape(label[1]))
        if not dates:
            continue
        month, number, end_month, end_number, year = dates.groups()
        try:
            first = datetime.strptime(f"{month} {number} {year}", "%B %d %Y").date()
            last = datetime.strptime(f"{end_month or month} {end_number or number} {year}", "%B %d %Y").date()
        except ValueError:
            continue
        if last < first:
            first = first.replace(year=first.year-1)
        if last >= now().astimezone(TORONTO).date():
            events.append({"title": unescape(re.sub("<[^>]*>", "", title[1])).strip(),
                           "first": first.isoformat(), "last": last.isoformat(), "url": url[1]})
    return {"status": "ok", "fetched": fetched, "items": sorted(events, key=lambda event: event["first"])}
