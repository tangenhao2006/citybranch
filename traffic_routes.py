"""Driving time with live and predicted traffic, from the Google Routes API, for the attendee page.

The API key stays on the server (environment variable GOOGLE_ROUTES_KEY); the page never sees
it. Requests are kept inside Google's free monthly allowance for "Compute Routes Pro"
(5,000 calls, Dec 2026) by several limits, any of which turns the answer into
{"status": "off"} so the page falls back to OSRM:
  - only from a stadium's own pickup places (meeting point, car park) to a point in that
    stadium's city (Toronto, London, New York, Paris, Los Angeles, Hong Kong, Tokyo), so the endpoint is not a general routing proxy;
  - answers cached for 15 minutes per place, destination (about 100 m) and quarter hour;
  - at most GOOGLE_ROUTES_DAILY calls a day (default 150) and GOOGLE_ROUTES_MONTHLY a month
    (default 4,500) for all cities together, counted in a small file so a restart does not
    reset them;
  - at most PER_CLIENT calls an hour from one address.
The hard limit is the quota set in Google Cloud; these counters are a second line.
Only duration and distance are asked for (field mask), which keeps calls on the Pro SKU.
"""

import json
import os
import threading
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

URL = "https://routes.googleapis.com/directions/v2:computeRoutes"
FIELDS = "routes.duration,routes.distanceMeters"
# The cities a destination may be in: south, west, north, east.
AREAS = {
    "toronto": (43.40, -79.95, 44.10, -78.90),   # Greater Toronto
    "london": (51.25, -0.56, 51.72, 0.32),        # Greater London
    "newyork": (40.45, -74.30, 41.00, -73.65),    # New York City and the near New Jersey side
    "paris": (48.12, 1.45, 49.24, 3.56),          # Île-de-France
    "losangeles": (33.70, -118.95, 34.35, -117.65),  # Los Angeles County's built-up area
    "hongkong": (22.15, 113.82, 22.57, 114.45),   # Hong Kong
    "tokyo": (35.40, 138.90, 35.95, 140.10),      # Tokyo and the near parts of its neighbours
}
# The places a rider gets into a car, per stadium (dist/trip-route.js and dist/trip-venues.js
# places.meet / places.lot, sent as traffic.meet / traffic.lot): latitude, longitude, city.
PLACES = {
    "meet": (43.6350, -79.40915, "toronto"), "lot": (43.6312, -79.4180, "toronto"),  # BMO Field
    "wembley-meet": (51.5582, -0.2812, "london"), "wembley-lot": (51.5590, -0.2768, "london"),
    "citi-meet": (40.7602, -73.8441, "newyork"), "citi-lot": (40.7584, -73.8492, "newyork"),
    # dist/trip-venues-world.js
    "sdf-meet": (48.9160, 2.3600, "paris"), "sdf-lot": (48.9233, 2.3627, "paris"),  # Stade de France
    "coliseum-meet": (34.0183, -118.2915, "losangeles"), "coliseum-lot": (34.0120, -118.2850, "losangeles"),
    "kaitak-meet": (22.3238, 114.1935, "hongkong"), "kaitak-lot": (22.3215, 114.1990, "hongkong"),  # Kai Tak
    "kokuritsu-meet": (35.6760, 139.7135, "tokyo"), "kokuritsu-lot": (35.6765, 139.7180, "tokyo"),  # National Stadium
    # Each city's second venue (dist/trip-venues-more.js)
    "scotiabank-meet": (43.6427, -79.3822, "toronto"), "scotiabank-lot": (43.6428, -79.3768, "toronto"),  # Scotiabank Arena
    "o2-meet": (51.5000, 0.0018, "london"), "o2-lot": (51.5035, 0.0060, "london"),  # The O2
    "yankee-meet": (40.8300, -73.9290, "newyork"), "yankee-lot": (40.8268, -73.9282, "newyork"),  # Yankee Stadium
    "princes-meet": (48.8395, 2.2598, "paris"), "princes-lot": (48.8432, 2.2515, "paris"),  # Parc des Princes
    "cryptoarena-meet": (34.0452, -118.2688, "losangeles"), "cryptoarena-lot": (34.0425, -118.2650, "losangeles"),  # Crypto.com Arena
    "hkcoliseum-meet": (22.3036, 114.1810, "hongkong"), "hkcoliseum-lot": (22.3022, 114.1832, "hongkong"),  # Hong Kong Coliseum
    "tokyodome-meet": (35.7046, 139.7548, "tokyo"), "tokyodome-lot": (35.7068, 139.7538, "tokyo"),  # Tokyo Dome
}
CACHE_SECONDS = 15 * 60
PER_CLIENT = 20
COUNTS = Path(os.environ.get("GOOGLE_ROUTES_COUNTS", Path(__file__).resolve().parent / ".routes-usage.json"))

_lock = threading.Lock()
_cache = {}
_clients = {}


def limits():
    return int(os.environ.get("GOOGLE_ROUTES_DAILY", "150")), int(os.environ.get("GOOGLE_ROUTES_MONTHLY", "4500"))


def _read_counts(today):
    try:
        counts = json.loads(COUNTS.read_text())
    except (OSError, ValueError):
        counts = {}
    if counts.get("day") != today.isoformat():
        counts.update(day=today.isoformat(), today=0)
    if counts.get("month") != today.strftime("%Y-%m"):
        counts.update(month=today.strftime("%Y-%m"), this_month=0)
    return counts


def usage(now=None):
    """Calls used today and this month (Pacific time, as Google bills), and the limits."""
    today = _billing_day(now)
    with _lock:
        counts = _read_counts(today)
    daily, monthly = limits()
    return {"today": counts["today"], "month": counts["this_month"], "daily": daily, "monthly": monthly,
            "on": bool(os.environ.get("GOOGLE_ROUTES_KEY"))}


def _billing_day(now=None):
    now = now or datetime.now(timezone.utc)
    return (now - timedelta(hours=8)).date()  # Google's monthly allowance resets in Pacific time


def _take_call(client, now_ts, now):
    """Reserve one call, or say which limit stops it."""
    daily, monthly = limits()
    with _lock:
        recent = [t for t in _clients.get(client, []) if now_ts - t < 3600]
        if len(recent) >= PER_CLIENT:
            return "client"
        counts = _read_counts(_billing_day(now))
        if counts["today"] >= daily:
            return "daily"
        if counts["this_month"] >= monthly:
            return "monthly"
        counts["today"] += 1
        counts["this_month"] += 1
        try:
            COUNTS.write_text(json.dumps(counts))
        except OSError:
            pass
        _clients[client] = recent + [now_ts]
    return None


def _parse_seconds(text):
    return float(str(text).rstrip("s"))


def drive_time(place, lat, lon, depart=None, client="", opener=urlopen, now=None):
    """{"status": "ok", "minutes", "km", "traffic": True} or {"status": "off", "reason"}."""
    if place not in PLACES:
        raise ValueError("place")
    lat, lon = float(lat), float(lon)
    south, west, north, east = AREAS[PLACES[place][2]]
    if not (south <= lat <= north and west <= lon <= east):
        raise ValueError("destination")
    now = now or datetime.now(timezone.utc)
    when = now
    if depart:
        when = datetime.fromisoformat(depart.replace("Z", "+00:00"))
        if when.tzinfo is None:
            raise ValueError("depart")
        when = max(when, now + timedelta(minutes=1))  # Google refuses times in the past
        if when - now > timedelta(days=30):
            raise ValueError("depart")
    key = os.environ.get("GOOGLE_ROUTES_KEY")
    if not key:
        return {"status": "off", "reason": "no key"}
    slot = int(when.timestamp() // 900)
    cache_key = (place, round(lat, 3), round(lon, 3), slot)
    now_ts = now.timestamp()
    with _lock:
        hit = _cache.get(cache_key)
        if hit and now_ts - hit[0] < CACHE_SECONDS:
            return {**hit[1], "cached": True}
    stop = _take_call(client, now_ts, now)
    if stop:
        return {"status": "off", "reason": stop}
    origin = PLACES[place][:2]
    body = {
        "origin": {"location": {"latLng": {"latitude": origin[0], "longitude": origin[1]}}},
        "destination": {"location": {"latLng": {"latitude": lat, "longitude": lon}}},
        "travelMode": "DRIVE",
        "routingPreference": "TRAFFIC_AWARE",
    }
    if depart:  # without it Google uses "now"; a time even a second in the past is refused
        body["departureTime"] = when.astimezone(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")
    request = Request(URL, data=json.dumps(body).encode(), method="POST", headers={
        "Content-Type": "application/json", "X-Goog-Api-Key": key, "X-Goog-FieldMask": FIELDS})
    try:
        with opener(request, timeout=10) as response:
            data = json.loads(response.read())
    except HTTPError as error:
        # Google's error code (e.g. PERMISSION_DENIED when the API or billing is off) helps set-up;
        # its message can name the project, so it goes only to the server log.
        try:
            detail = json.loads(error.read()).get("error", {})
        except (OSError, ValueError, AttributeError):
            detail = {}
        print("Routes API", error.code, detail.get("status"), detail.get("message", "")[:300], flush=True)
        return {"status": "off", "reason": "google", "code": error.code, "error": detail.get("status")}
    except (URLError, OSError, ValueError):
        return {"status": "off", "reason": "google"}
    route = (data.get("routes") or [None])[0]
    if not route or "duration" not in route:
        return {"status": "off", "reason": "no route"}
    answer = {"status": "ok", "minutes": int(-(-_parse_seconds(route["duration"]) // 60)),
              "km": round(route.get("distanceMeters", 0) / 1000, 1), "traffic": True, "source": "google"}
    with _lock:
        _cache[cache_key] = (now_ts, answer)
        if len(_cache) > 2000:
            for old in sorted(_cache, key=lambda k: _cache[k][0])[:500]:
                _cache.pop(old, None)
    return answer
