"""Road exit times with traffic for Future events (the planner version).

The planner models every shuttle, ride-hail car and private car leaving the venue by the same
road route: from the pickup point to the edge of the venue's district map (about 770 m,
dist/future-map-data.js "outgoing", dist/future-streets.js for Toronto). Without data that time
is the planner's own guess ("Road exit travel", 10 minutes by default). This module asks the
attendee page's traffic services for that same route instead:

- Google Routes with predicted traffic (traffic_routes.py) for Toronto, London, New York,
  Paris, Los Angeles, Hong Kong and Tokyo. Google takes departure times up to 30 days ahead;
  an evening further away is asked for the same weekday and local time within the next week,
  which is what Google's prediction rests on anyway (typical traffic at that hour).
- AMap (amap_routes.py) for Beijing and Shanghai. AMap's driving time is traffic now, so it is
  used only when the release starts within two hours; later evenings answer "off".

Both ways out and back are asked (two calls). The calls count against the same daily and
monthly limits as the attendee page, and answers are kept for six hours per city and quarter
hour, since a prediction for a later evening hardly changes within a day. Any "off" answer means
the planner keeps its own estimate.
"""

import threading
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

import amap_routes
import traffic_routes

# Pickup point and district exit (latitude, longitude, WGS-84), unprojected from
# dist/future-map-data.js (first and last point of "outgoing") and dist/future-streets.js
# (Toronto: pickup and the east exit its street graph picks). tests/test_future_roads.py
# checks them against the map data.
ROUTES = {
    "toronto": ((43.6324, -79.4191), (43.63929, -79.41085), "America/Toronto"),
    "beijing": ((39.99001, 116.39265), (39.98944, 116.39921), "Asia/Shanghai"),
    "shanghai": ((31.18469, 121.43684), (31.18416, 121.43085), "Asia/Shanghai"),
    "newyork": ((40.75774, -73.84446), (40.75379, -73.84839), "America/New_York"),
    "tokyo": ((35.67714, 139.71609), (35.67825, 139.7232), "Asia/Tokyo"),
    "paris": ((48.92455, 2.36255), (48.92597, 2.35478), "Europe/Paris"),
    "london": ((51.556, -0.27827), (51.5591, -0.27298), "Europe/London"),
    "hongkong": ((22.3227, 114.19577), (22.32426, 114.18975), "Asia/Hong_Kong"),
    "losangeles": ((34.0137, -118.28352), (34.01205, -118.2759), "America/Los_Angeles"),
}
# Each city's second venue (dist/trip-venues-more.js, "<city>-<name>"), unprojected from
# dist/future-map-more.js the same way: pickup, exit, zone and the city its traffic is bounded to.
SECOND = {
    "toronto-scotiabank": ((43.64393, -79.37829), (43.64021, -79.38531), "America/Toronto", "toronto"),
    "london-o2": ((51.50284, 0.00599), (51.49751, 0.00961), "Europe/London", "london"),
    "newyork-yankee": ((40.82947, -73.92497), (40.82407, -73.92815), "America/New_York", "newyork"),
    "paris-princes": ((48.84139, 2.25164), (48.83588, 2.25436), "Europe/Paris", "paris"),
    "losangeles-arena": ((34.04226, -118.26766), (34.03869, -118.26107), "America/Los_Angeles", "losangeles"),
    "hongkong-coliseum": ((22.30187, 114.1818), (22.30338, 114.17473), "Asia/Hong_Kong", "hongkong"),
    "tokyo-dome": ((35.70459, 139.75142), (35.70257, 139.7447), "Asia/Tokyo", "tokyo"),
    "beijing-wukesong": ((39.91039, 116.27339), (39.90661, 116.27729), "Asia/Shanghai", "beijing"),
    "shanghai-mbarena": ((31.19039, 121.49024), (31.18766, 121.48325), "Asia/Shanghai", "shanghai"),
}
ROUTES.update({venue: route[:3] for venue, route in SECOND.items()})
AMAP = {"beijing", "shanghai"}


def city_of(venue):
    """The city a planner venue id belongs to (a first venue's id is its city's)."""
    return SECOND[venue][3] if venue in SECOND else venue
CACHE_SECONDS = 6 * 3600
GOOGLE_AHEAD = timedelta(days=29)

# The pickup and exit become places the traffic modules accept as a start (the routes stay
# bounded to their city like the attendee page's).
for _venue, (_pickup, _exit, _) in ROUTES.items():
    _city = city_of(_venue)
    _module = amap_routes if _city in AMAP else traffic_routes
    _module.PLACES[f"future-{_venue}-pickup"] = (*_pickup, _city)
    _module.PLACES[f"future-{_venue}-exit"] = (*_exit, _city)

_lock = threading.Lock()
_cache = {}


def asked_time(city, day, start, now):
    """The departure to ask about, and whether it is a stand-in (same weekday and time, next week)."""
    zone = ZoneInfo(ROUTES[city][2])
    depart = (datetime.combine(day, datetime.min.time(), zone) + timedelta(minutes=start)).astimezone(timezone.utc)
    if city_of(city) in AMAP or depart <= now + GOOGLE_AHEAD:
        return depart, False
    local = depart.astimezone(zone)
    weeks = (local.date() - now.astimezone(zone).date()).days // 7
    stand_in = local - timedelta(weeks=weeks)
    while stand_in.astimezone(timezone.utc) <= now + timedelta(minutes=30):
        stand_in += timedelta(weeks=1)
    return stand_in.astimezone(timezone.utc), True


def _iso(moment):
    return moment.astimezone(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")


def exit_times(city, day, start, client="", opener=None, now=None):
    """{"status": "ok", "outbound", "return", "source", "depart", "standIn"} or {"status": "off", "reason"}."""
    if city not in ROUTES:
        raise ValueError("city")
    if not 0 <= int(start) < 1440:
        raise ValueError("start")
    now = now or datetime.now(timezone.utc)
    depart, stand_in = asked_time(city, day, int(start), now)
    if depart < now - timedelta(hours=6):
        return {"status": "off", "reason": "past"}
    key = (city, int(depart.timestamp() // 900))
    with _lock:
        hit = _cache.get(key)
        if hit and now.timestamp() - hit[0] < CACHE_SECONDS:
            return {**hit[1], "cached": True}
    amap = city_of(city) in AMAP
    module = amap_routes if amap else traffic_routes
    extra = {"opener": opener} if opener else {}
    pickup, exit_point, _ = ROUTES[city]
    out = module.drive_time(f"future-{city}-pickup", *exit_point, _iso(depart), client=client, now=now, **extra)
    if out.get("status") != "ok":
        return {"status": "off", "reason": out.get("reason", "off"), "source": out.get("source", "amap" if amap else "google")}
    back_at = max(depart, now) + timedelta(minutes=out["minutes"])
    back = module.drive_time(f"future-{city}-exit", *pickup, _iso(back_at), client=client, now=now, **extra)
    if back.get("status") != "ok":
        return {"status": "off", "reason": back.get("reason", "off"), "source": out["source"]}
    answer = {"status": "ok", "outbound": out["minutes"], "return": back["minutes"], "km": out["km"],
              "source": out["source"], "depart": _iso(depart), "standIn": stand_in,
              "fetched": _iso(now)}
    with _lock:
        _cache[key] = (now.timestamp(), answer)
        if len(_cache) > 500:
            for old in sorted(_cache, key=lambda k: _cache[k][0])[:100]:
                _cache.pop(old, None)
    return answer
