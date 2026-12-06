"""Write the Future events data as static JSON for GitHub Pages.

The page reads dist/data/windows/<city>/<date>/<start>.json first and only asks the
Render server when a file is missing or old, so a visitor does not wait for the free
server to wake up. Each file is exactly what /api/future/window?city=&date=&start=
returns for that window, plus "generated". GitHub Actions runs this every 30 minutes
(.github/workflows/static-data.yml) and on every deploy (ci.yml).

Every rail timetable is read once per city and day, and each window is cut from it.
"""
import argparse
import json
import logging
import sys
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

root = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(root))

import future_cities  # noqa: E402
import future_toronto  # noqa: E402

OUT = root / "dist" / "data"
DAYS = 10
FIRST_START, LAST_START, STEP = 6 * 60, 23 * 60 + 45, 15
CITIES = ("toronto", *future_cities.CITIES)
log = logging.getLogger("static-data")


def gtfs_day_toronto():
    """Return rail(day, start, end) that reads the GO feed once per day."""
    days = {}

    def rail(day, start, end):
        if day not in days:
            fetched, body, stale = future_toronto.go_feed()
            whole = future_toronto.parse_gtfs(body, day, 0, future_toronto.DAY_SPAN)
            days[day] = (whole, {"fetched": fetched, **({"stale": True} if stale else {})})
        whole, extra = days[day]
        return {**future_toronto.slice_gtfs(whole, day, start, end), **extra}
    return rail


def gtfs_day_city():
    """Return a rail_window replacement that reads each GTFS feed once per day."""
    days = {}

    def whole_day(city, day):
        if (city, day) not in days:
            url, names, route_types, stops = future_cities.GTFS[city]
            if city == "paris":
                path = future_cities.PARIS_FEED
                body = path.read_bytes()
                fetched = future_toronto.iso(datetime.fromtimestamp(path.stat().st_mtime, timezone.utc))
            else:
                fetched, body = future_cities.source(url, 3600)
            days[(city, day)] = (future_toronto.parse_gtfs(body, day, 0, future_toronto.DAY_SPAN, names, route_types, stops),
                                 fetched)
        return days[(city, day)]

    def rail(city, day, start, begin, end, zone):
        if city not in future_cities.GTFS:
            window = future_cities.rail_window(city, day, start, begin, end, zone)
            # Live MTR arrivals would be up to half an hour old in a static file.
            window.pop("live", None)
            return window
        whole, fetched = whole_day(city, day)
        return {**future_toronto.slice_gtfs(whole, day, start, start + future_toronto.HORIZON), "fetched": fetched}
    return rail


def zone_of(city):
    return future_toronto.TORONTO if city == "toronto" else ZoneInfo(future_cities.CITIES[city][2])


def write(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


def build(out=OUT, cities=CITIES, days=DAYS, starts=range(FIRST_START, LAST_START + 1, STEP)):
    generated = future_toronto.now().isoformat(timespec="seconds")
    summary = {"generated": generated, "days": days, "starts": [starts[0], starts[-1], starts.step], "cities": {}}
    toronto_rail, city_rail = gtfs_day_toronto(), gtfs_day_city()
    for city in cities:
        began = time.monotonic()
        today = future_toronto.now().astimezone(zone_of(city)).date()
        counts = {"files": 0, "rail": {}, "weather": {}, "roads": {}}
        for offset in range(days):
            day = today + timedelta(days=offset)
            for start in starts:
                try:
                    if city == "toronto":
                        window = future_toronto.get_window(day, start, toronto_rail)
                    else:
                        window = future_cities.get_city_window(city, day, start, city_rail)
                except ValueError:
                    # The local clock changes inside this window: the server answers 400.
                    window = {"clockChange": True}
                window["generated"] = generated
                write(out / "windows" / city / day.isoformat() / f"{start}.json", window)
                counts["files"] += 1
                for name in ("rail", "weather", "roads"):
                    status = (window.get(name) or {}).get("status", "clockChange")
                    counts[name][status] = counts[name].get(status, 0) + 1
        counts["seconds"] = round(time.monotonic() - began, 1)
        summary["cities"][city] = counts
        log.info("%s: %s", city, counts)
    events = future_toronto.protect(future_toronto.get_events)
    write(out / "toronto-events.json", {**events, "generated": generated})
    summary["events"] = events.get("status")
    write(out / "manifest.json", summary)
    return summary


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--out", type=Path, default=OUT)
    parser.add_argument("--days", type=int, default=DAYS)
    parser.add_argument("cities", nargs="*", default=list(CITIES))
    options = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    print(json.dumps(build(options.out, options.cities, options.days), indent=1))
