#!/usr/bin/env python3
"""Download and bundle Open-Meteo ERA5 historical liquid rain, no API key.

City coordinates identify the approximate venue district. The provider's grid
centers (not the venue sensors) are recorded separately. Network calls run
only at build time. Usage: python3 scripts/build_weather.py [--cache-dir PATH].
"""

import argparse
import concurrent.futures
import datetime as dt
import hashlib
import json
import math
from pathlib import Path
import time
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[1]
START = dt.date(2024, 1, 1)
END = dt.date(2024, 12, 31)
UTC = dt.timezone.utc
BASE = "https://archive-api.open-meteo.com/v1/archive"
VENUES = {
    "toronto": (43.6326, -79.4177, "America/Toronto"),
    "beijing": (39.9929, 116.3964, "Asia/Shanghai"),
    "shanghai": (31.1942, 121.4408, "Asia/Shanghai"),
    "newyork": (40.7571, -73.8458, "America/New_York"),
    "tokyo": (35.6779, 139.7149, "Asia/Tokyo"),
    "paris": (48.9245, 2.3600, "Europe/Paris"),
    "london": (51.5560, -0.2795, "Europe/London"),
    "hongkong": (22.3222, 114.1974, "Asia/Hong_Kong"),
    "losangeles": (34.0131, -118.2849, "America/Los_Angeles"),
}
SOURCE = {
    "name": "Open-Meteo Historical Weather API",
    "url": "https://open-meteo.com/en/docs/historical-weather-api",
    "model": "ERA5",
    "modelUrl": "https://cds.climate.copernicus.eu/datasets/reanalysis-era5-single-levels-timeseries",
    "variable": "rain",
    "unit": "mm",
    "interval": "Hourly liquid rain total; bin h runs from local h:00 inclusive to (h+1):00 exclusive.",
    "rangeStart": START.isoformat(),
    "rangeEnd": END.isoformat(),
    "license": "CC BY 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/4.0/",
    "attribution": "Weather data by Open-Meteo; based on ECMWF ERA5 reanalysis (Copernicus Climate Change Service).",
    "quality": "Gridded historical reanalysis (~0.25°, not a sensor reading or an exact venue measurement). Open-Meteo preceding-hour values were shifted one hour back, converted from UTC to venue-local time, and regrouped. No missing values are filled; null denotes missing. Local dates with 23 or 25 clock hours are omitted.",
}


def api_url(lat, lon):
    return BASE + "?" + urlencode({
        "latitude": lat, "longitude": lon, "models": "era5",
        "start_date": START - dt.timedelta(days=1),
        "end_date": END + dt.timedelta(days=1),
        "hourly": "rain", "precipitation_unit": "mm",
        "timezone": "GMT", "timeformat": "unixtime", "cell_selection": "nearest",
    })


def midnight(date, tz):
    return dt.datetime.combine(date, dt.time(0), tzinfo=tz)


def parse_city(doc, lat, lon, tz_name, url):
    tz = ZoneInfo(tz_name)
    if doc.get("utc_offset_seconds") != 0 or doc.get("hourly_units") != {"time": "unixtime", "rain": "mm"}:
        raise ValueError("Unexpected Open-Meteo time or rain units")
    hourly = doc["hourly"]
    ending, rain = hourly["time"], hourly["rain"]
    if not ending or len(ending) != len(rain):
        raise ValueError("Malformed or empty hourly arrays")
    if any(type(stamp) is not int or stamp % 3600 for stamp in ending):
        raise ValueError("Open-Meteo timestamps must be hourly UTC Unix seconds")
    if any(a >= b for a, b in zip(ending, ending[1:])):
        raise ValueError("Duplicate or non-increasing Open-Meteo timestamps")
    if any(mm is not None and (type(mm) not in (int, float) or not math.isfinite(mm) or mm < 0) for mm in rain):
        raise ValueError("Invalid Open-Meteo rain value")

    data = {}
    day = START
    while day <= END:
        tomorrow = day + dt.timedelta(days=1)
        elapsed = midnight(tomorrow, tz).timestamp() - midnight(day, tz).timestamp()
        if elapsed == 86400:
            data[day.isoformat()] = [None] * 24
        day = tomorrow

    for stamp, mm in zip(ending, rain):
        local = dt.datetime.fromtimestamp(stamp - 3600, UTC).astimezone(tz)
        bins = data.get(local.date().isoformat())
        if bins is not None:
            bins[local.hour] = int(mm) if mm is not None and int(mm) == mm else mm

    if not any(mm for bins in data.values() for mm in bins):
        raise ValueError("No wet hours in the returned coverage")
    checksum = hashlib.sha256(json.dumps(hourly, separators=(",", ":"), sort_keys=True).encode()).hexdigest()
    return {
        "tz": tz_name, "lat": lat, "lon": lon, "gridLat": doc["latitude"],
        "gridLon": doc["longitude"], "requestUrl": url, "hourlySha256": checksum, "days": data,
    }


def fetch_city(city_id, venue, cache_dir):
    lat, lon, tz = venue
    url = api_url(lat, lon)
    cache = cache_dir / f"{city_id}.json" if cache_dir else None
    if cache and cache.exists():
        cached = json.loads(cache.read_text())
        if cached.get("url") == url:
            return parse_city(cached["response"], lat, lon, tz, url)
    for attempt in range(3):
        try:
            req = Request(url, headers={"User-Agent": "CityBranch/1.0 (build-time historical weather)"})
            with urlopen(req, timeout=25) as response:
                doc = json.load(response)
            city = parse_city(doc, lat, lon, tz, url)
            if cache:
                cache.parent.mkdir(parents=True, exist_ok=True)
                cache.write_text(json.dumps({"url": url, "response": doc}, separators=(",", ":")))
            return city
        except (OSError, ValueError, KeyError) as error:
            if attempt == 2:
                raise RuntimeError(f"Could not retrieve validated ERA5 data for {city_id}: {error}") from error
            time.sleep(2 ** attempt)


def serialize(cities):
    compact = lambda value: json.dumps(value, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    lines = [
        "'use strict';", "",
        "// Generated by scripts/build_weather.py. Do not edit the data by hand.",
        "const CityWeatherData={", "  source:" + compact(SOURCE) + ",", "  cities:{",
    ]
    for cid, city in cities.items():
        details = {key: value for key, value in city.items() if key != "days"}
        lines.extend((f'    {compact(cid)}:{{', "      " + compact(details)[1:-1] + ",", "      days:{"))
        for date, bins in city["days"].items():
            lines.append("        " + compact(date) + ":" + compact(bins) + ",")
        lines.extend(("      },", "    },"))
    lines.extend(("  },", "};", "if(typeof module!=='undefined')module.exports=CityWeatherData;", ""))
    return "\n".join(lines)


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--cache-dir", type=Path, help="Optional local cache of original provider responses")
    cli.add_argument("--output", type=Path, default=ROOT / "dist" / "weather-data.js")
    args = cli.parse_args()
    cities = {}
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
        jobs = [(cid, pool.submit(fetch_city, cid, venue, args.cache_dir)) for cid, venue in VENUES.items()]
        for cid, job in jobs:
            city = job.result()
            cities[cid] = city
            days = list(city["days"].values())
            wet = sum(any(mm for mm in bins) for bins in days)
            missing = sum(mm is None for bins in days for mm in bins)
            print(f"{cid}: {len(days)} hosted dates; {wet} wet dates; {missing} missing hours", flush=True)

    artifact = serialize(cities)
    tmp = args.output.with_suffix(".tmp")
    tmp.write_text(artifact, encoding="utf-8")
    tmp.replace(args.output)


if __name__ == "__main__":
    main()
