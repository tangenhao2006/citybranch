"""Transit routes and driving time with traffic in Beijing and Shanghai, from AMap (Gaode).

Transitous has no mainland China timetables and Google has no mainland traffic, so the attendee
page's Bird's Nest and Shanghai Stadium venues ask this server instead (dist/trip-venues-china.js
transitApi, and /api/drive for their pickup places). The key stays here (environment variable
AMAP_KEY, a "Web服务" key from lbs.amap.com, set in the Render dashboard); the page never sees it.

- /api/transit answers in the shape the page already reads from Transitous (MOTIS "plan"):
  itineraries with legs, ISO start and end times, walking paths as [[lon, lat], ...]. AMap gives
  usual ride times, not a timetable, so times are the requested start plus each step's duration.
- AMap works in GCJ-02 ("Mars") coordinates; the page, its OpenStreetMap maps and Photon search
  are WGS-84. Points are converted on the way in and back on the way out (a few hundred metres
  otherwise).
- Limits, any of which turns the answer into {"status": "off"} (the page then uses the crowd
  model and OSRM): both ends inside the two cities; answers cached for 15 minutes per start,
  end (about 100 m) and quarter hour; at most AMAP_DAILY calls a day (default 300) and
  AMAP_MONTHLY a month (default 4,500) for all AMap calls together, counted in a small file
  (Beijing time, as AMap counts); at most PER_CLIENT calls an hour from one address. Set the
  limits under the quota shown in the AMap console.
- Driving: AMap's estimate uses traffic now, not later, so it is used only for departures in the
  next two hours; a later evening answers "off" (reason "later") and the page uses OSRM.
"""

import json
import math
import os
import re
import threading
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.error import URLError
from urllib.parse import urlencode
from urllib.request import urlopen
from zoneinfo import ZoneInfo

BASE = "https://restapi.amap.com/v3/direction/"
CHINA = ZoneInfo("Asia/Shanghai")
# south, west, north, east (WGS-84)
AREAS = {
    "beijing": (39.44, 115.42, 41.06, 117.50),
    "shanghai": (30.67, 120.85, 31.88, 122.20),
}
CITY_CODES = {"beijing": "010", "shanghai": "021"}
# Pickup places (dist/trip-venues-china.js places.meet / places.lot, sent as traffic.meet / .lot).
PLACES = {
    "birdsnest-meet": (39.9880, 116.3950, "beijing"), "birdsnest-lot": (39.9950, 116.3960, "beijing"),
    "shstadium-meet": (31.1828, 121.4402, "shanghai"), "shstadium-lot": (31.1803, 121.4370, "shanghai"),
    # The second venues (dist/trip-venues-more.js): Wukesong Arena and Mercedes-Benz Arena.
    "wukesong-meet": (39.9105, 116.2780, "beijing"), "wukesong-lot": (39.9118, 116.2725, "beijing"),
    "mbarena-meet": (31.1892, 121.4880, "shanghai"), "mbarena-lot": (31.1925, 121.4910, "shanghai"),
}
CACHE_SECONDS = 15 * 60
PER_CLIENT = 120
NOW_ONLY = timedelta(hours=2)
COUNTS = Path(os.environ.get("AMAP_COUNTS", Path(__file__).resolve().parent / ".amap-usage.json"))
# AMap infocodes that mean the key's quota or rights are used up: stop asking this visit.
QUOTA_CODES = {"10003", "10004", "10014", "10019", "10020", "10021", "10044", "10045"}

_lock = threading.Lock()
_cache = {}
_clients = {}


# Coordinates ------------------------------------------------------------------------------
_A, _EE = 6378245.0, 0.00669342162296594323


def _delta(lat, lon):
    x, y = lon - 105.0, lat - 35.0
    dlat = (-100.0 + 2.0*x + 3.0*y + 0.2*y*y + 0.1*x*y + 0.2*math.sqrt(abs(x))
            + (20.0*math.sin(6.0*x*math.pi) + 20.0*math.sin(2.0*x*math.pi)) * 2.0/3.0
            + (20.0*math.sin(y*math.pi) + 40.0*math.sin(y/3.0*math.pi)) * 2.0/3.0
            + (160.0*math.sin(y/12.0*math.pi) + 320*math.sin(y*math.pi/30.0)) * 2.0/3.0)
    dlon = (300.0 + x + 2.0*y + 0.1*x*x + 0.1*x*y + 0.1*math.sqrt(abs(x))
            + (20.0*math.sin(6.0*x*math.pi) + 20.0*math.sin(2.0*x*math.pi)) * 2.0/3.0
            + (20.0*math.sin(x*math.pi) + 40.0*math.sin(x/3.0*math.pi)) * 2.0/3.0
            + (150.0*math.sin(x/12.0*math.pi) + 300.0*math.sin(x/30.0*math.pi)) * 2.0/3.0)
    rad = lat / 180.0 * math.pi
    magic = 1 - _EE * math.sin(rad)**2
    sqrt_magic = math.sqrt(magic)
    dlat = (dlat * 180.0) / ((_A * (1 - _EE)) / (magic * sqrt_magic) * math.pi)
    dlon = (dlon * 180.0) / (_A / sqrt_magic * math.cos(rad) * math.pi)
    return dlat, dlon


def to_gcj(lat, lon):
    """WGS-84 → GCJ-02 (the standard published transform)."""
    dlat, dlon = _delta(lat, lon)
    return lat + dlat, lon + dlon


def to_wgs(lat, lon):
    """GCJ-02 → WGS-84, by iterating the forward transform (well under a metre)."""
    wlat, wlon = lat, lon
    for _ in range(4):
        glat, glon = to_gcj(wlat, wlon)
        wlat, wlon = wlat - (glat - lat), wlon - (glon - lon)
    return wlat, wlon


def _amap_point(lat, lon):
    glat, glon = to_gcj(lat, lon)
    return f"{glon:.6f},{glat:.6f}"


def _wgs_point(text):
    """AMap "lon,lat" (GCJ-02) → [lon, lat] WGS-84, rounded to about a metre."""
    lon, lat = (float(v) for v in str(text).split(","))
    wlat, wlon = to_wgs(lat, lon)
    return [round(wlon, 5), round(wlat, 5)]


def _path(polylines):
    points = []
    for line in polylines:
        for pair in str(line or "").split(";"):
            if "," in pair:
                point = _wgs_point(pair)
                if not points or points[-1] != point:
                    points.append(point)
    return points


# Limits -----------------------------------------------------------------------------------
def limits():
    return int(os.environ.get("AMAP_DAILY", "300")), int(os.environ.get("AMAP_MONTHLY", "4500"))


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


def _billing_day(now):
    return now.astimezone(CHINA).date()


def usage(now=None):
    now = now or datetime.now(timezone.utc)
    with _lock:
        counts = _read_counts(_billing_day(now))
    daily, monthly = limits()
    return {"today": counts["today"], "month": counts["this_month"], "daily": daily, "monthly": monthly,
            "on": bool(os.environ.get("AMAP_KEY"))}


def _take_call(client, now):
    daily, monthly = limits()
    now_ts = now.timestamp()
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


def _cached(key, now):
    with _lock:
        hit = _cache.get(key)
        if hit and now.timestamp() - hit[0] < CACHE_SECONDS:
            return hit[1]
    return None


def _store(key, now, answer):
    with _lock:
        _cache[key] = (now.timestamp(), answer)
        if len(_cache) > 3000:
            for old in sorted(_cache, key=lambda k: _cache[k][0])[:600]:
                _cache.pop(old, None)


def _ask(kind, params, opener):
    """AMap's JSON answer, or {"status": "off", ...} when it refuses."""
    query = urlencode({**params, "key": os.environ["AMAP_KEY"], "output": "JSON"})
    try:
        with opener(BASE + kind + "?" + query, timeout=10) as response:
            data = json.loads(response.read())
    except (URLError, OSError, ValueError):
        return {"status": "off", "reason": "amap"}
    if str(data.get("status")) != "1":
        code = str(data.get("infocode", ""))
        print("AMap", kind, code, str(data.get("info", ""))[:120], flush=True)  # never the key
        return {"status": "off", "reason": "daily" if code in QUOTA_CODES else "amap", "code": code}
    return data


def _inside(city, lat, lon):
    south, west, north, east = AREAS[city]
    return south <= lat <= north and west <= lon <= east


def _parse_point(text):
    lat, lon = (float(v) for v in str(text).split(","))
    if not (math.isfinite(lat) and math.isfinite(lon)):
        raise ValueError("point")
    return lat, lon


# Transit ----------------------------------------------------------------------------------
def _text(value):
    """AMap writes an empty field as []: read it as ''."""
    return value if isinstance(value, str) else ""


def _line(busline):
    """(mode, route, headsign) from an AMap busline: 地铁8号线(朱辛庄--瀛海) → SUBWAY, 8, 瀛海."""
    name, kind = _text(busline.get("name")), _text(busline.get("type"))
    base, _, ends = name.partition("(")
    headsign = ends.rstrip(")").split("--")[-1] if "--" in ends else ""
    if "地铁" in kind or "地铁" in base or "磁悬浮" in kind:
        number = re.search(r"(\d+)号线", base)
        return "SUBWAY", number.group(1) if number else base.replace("地铁", "").strip(), headsign
    if "有轨电车" in kind:  # a tram; 无轨电车 (trolleybus) is a bus to riders
        return "TRAM", base.replace("有轨电车", "").strip(), headsign
    return "BUS", re.sub(r"路$", "", base.strip()), headsign


def _iso(moment):
    return moment.isoformat(timespec="seconds")


def read_transit(data, start):
    """AMap transit answer → MOTIS-like {"itineraries": [...]}, times counted from `start`."""
    itineraries = []
    for transit in (data.get("route") or {}).get("transits") or []:
        legs, at, ok = [], start, True
        place = None  # where the rider is: {"name", "lat", "lon"}
        for segment in transit.get("segments") or []:
            if isinstance(segment.get("railway"), dict) and segment["railway"].get("id"):
                ok = False  # an intercity train: not a way home from the stadium
                break
            walking = segment.get("walking") if isinstance(segment.get("walking"), dict) else {}
            buslines = (segment.get("bus") or {}).get("buslines") if isinstance(segment.get("bus"), dict) else []
            ride = buslines[0] if buslines else None
            if walking.get("duration"):
                seconds = int(float(walking["duration"]))
                path = _path(step.get("polyline") for step in walking.get("steps") or [])
                end_at = at + timedelta(seconds=seconds)
                target = None
                if ride:
                    stop = _wgs_point(ride["departure_stop"]["location"])
                    target = {"name": _text(ride["departure_stop"].get("name")), "lon": stop[0], "lat": stop[1]}
                elif path:
                    target = {"name": None, "lon": path[-1][0], "lat": path[-1][1]}
                legs.append({"mode": "WALK", "startTime": _iso(at), "endTime": _iso(end_at), "path": path or None,
                             "from": place or {"name": None, "lon": path[0][0] if path else None, "lat": path[0][1] if path else None},
                             "to": target or {"name": None}, "distance": float(walking.get("distance") or 0)})
                at = end_at
            if ride:
                mode, route, headsign = _line(ride)
                origin, dest = _wgs_point(ride["departure_stop"]["location"]), _wgs_point(ride["arrival_stop"]["location"])
                seconds = int(float(ride.get("duration") or 0))
                end_at = at + timedelta(seconds=seconds)
                legs.append({"mode": mode, "startTime": _iso(at), "endTime": _iso(end_at), "routeShortName": route,
                             "headsign": headsign, "agencyName": "",
                             "from": {"name": _text(ride["departure_stop"].get("name")), "lon": origin[0], "lat": origin[1]},
                             "to": {"name": _text(ride["arrival_stop"].get("name")), "lon": dest[0], "lat": dest[1]},
                             "distance": float(ride.get("distance") or 0)})
                place = legs[-1]["to"]
                at = end_at
        rides = [leg for leg in legs if leg["mode"] != "WALK"]
        if not ok or not rides:
            continue
        itineraries.append({"startTime": legs[0]["startTime"], "endTime": legs[-1]["endTime"],
                            "duration": int((at - start).total_seconds()), "transfers": len(rides) - 1, "legs": legs})
    return {"itineraries": itineraries, "direct": [], "source": "amap"}


def transit(city, origin, destination, when, walk=False, client="", opener=urlopen, now=None):
    """origin, destination: "lat,lon" (WGS-84); when: ISO time. MOTIS-like plan or {"status": "off"}."""
    if city not in AREAS:
        raise ValueError("city")
    (olat, olon), (dlat, dlon) = _parse_point(origin), _parse_point(destination)
    if not (_inside(city, olat, olon) and _inside(city, dlat, dlon)):
        raise ValueError("place")
    now = now or datetime.now(timezone.utc)
    start = datetime.fromisoformat(str(when).replace("Z", "+00:00"))
    if start.tzinfo is None or abs(start - now) > timedelta(days=60):
        raise ValueError("time")
    start = start.astimezone(CHINA)
    if not os.environ.get("AMAP_KEY"):
        return {"status": "off", "reason": "no key"}
    key = ("transit", city, round(olat, 3), round(olon, 3), round(dlat, 3), round(dlon, 3),
           int(start.timestamp() // 900), bool(walk))
    hit = _cached(key, now)
    if hit:
        # The cached plan was for a time in the same quarter hour: move it to this one.
        shift = start - datetime.fromisoformat(hit["asked"])
        return _shifted(hit, shift)
    stop = _take_call(client, now)
    if stop:
        return {"status": "off", "reason": stop}
    data = _ask("transit/integrated", {"origin": _amap_point(olat, olon), "destination": _amap_point(dlat, dlon),
                                       "city": CITY_CODES[city], "cityd": CITY_CODES[city], "strategy": "0", "nightflag": "1",
                                       "date": start.strftime("%Y-%m-%d"), "time": start.strftime("%H:%M")}, opener)
    if data.get("status") == "off":
        return data
    answer = read_transit(data, start)
    if walk:
        distance = float((data.get("route") or {}).get("distance") or 0)
        if 0 < distance <= 7000 and not _take_call(client, now):
            walked = _ask("walking", {"origin": _amap_point(olat, olon), "destination": _amap_point(dlat, dlon)}, opener)
            paths = (walked.get("route") or {}).get("paths") or [] if walked.get("status") != "off" else []
            if paths and float(paths[0].get("duration") or 0) <= 5400:
                seconds = int(float(paths[0]["duration"]))
                answer["direct"] = [{"duration": seconds, "legs": [{"mode": "WALK"}]}]
    answer.update(status="ok", asked=_iso(start))
    _store(key, now, answer)
    return answer


def _shifted(plan, shift):
    if not shift:
        return {**plan, "cached": True}
    move = lambda text: _iso(datetime.fromisoformat(text) + shift)
    itineraries = [{**item, "startTime": move(item["startTime"]), "endTime": move(item["endTime"]),
                    "legs": [{**leg, "startTime": move(leg["startTime"]), "endTime": move(leg["endTime"])} for leg in item["legs"]]}
                   for item in plan["itineraries"]]
    return {**plan, "itineraries": itineraries, "cached": True}


# Driving ----------------------------------------------------------------------------------
def drive_time(place, lat, lon, depart=None, client="", opener=urlopen, now=None):
    """{"status": "ok", "minutes", "km", "traffic": True, "source": "amap"} or {"status": "off", "reason"}."""
    if place not in PLACES:
        raise ValueError("place")
    lat, lon = float(lat), float(lon)
    city = PLACES[place][2]
    if not _inside(city, lat, lon):
        raise ValueError("destination")
    now = now or datetime.now(timezone.utc)
    when = now
    if depart:
        when = datetime.fromisoformat(depart.replace("Z", "+00:00"))
        if when.tzinfo is None:
            raise ValueError("depart")
    if when - now > NOW_ONLY:
        return {"status": "off", "reason": "later"}  # AMap's traffic is for now: OSRM instead
    if not os.environ.get("AMAP_KEY"):
        return {"status": "off", "reason": "no key"}
    key = ("drive", place, round(lat, 3), round(lon, 3), int(max(when, now).timestamp() // 900))
    hit = _cached(key, now)
    if hit:
        return {**hit, "cached": True}
    stop = _take_call(client, now)
    if stop:
        return {"status": "off", "reason": stop}
    origin = PLACES[place][:2]
    # strategy 4: avoid congestion, so the time reflects the traffic now.
    data = _ask("driving", {"origin": _amap_point(*origin), "destination": _amap_point(lat, lon),
                            "strategy": "4", "extensions": "base"}, opener)
    if data.get("status") == "off":
        return data
    paths = (data.get("route") or {}).get("paths") or []
    if not paths or not paths[0].get("duration"):
        return {"status": "off", "reason": "no route"}
    answer = {"status": "ok", "minutes": int(-(-float(paths[0]["duration"]) // 60)),
              "km": round(float(paths[0].get("distance") or 0) / 1000, 1), "traffic": True, "source": "amap"}
    _store(key, now, answer)
    return answer
