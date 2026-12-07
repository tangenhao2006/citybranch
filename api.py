"""CityBranch JSON routes shared by the HTTP server and API Gateway."""

import json
import os
from datetime import date, datetime, timezone

from future_toronto import get_events, get_window, protect
from future_cities import CITIES, get_city_window
import amap_routes
import future_roads
import live_alerts
import traffic_routes

STARTED = datetime.now(timezone.utc).isoformat(timespec="seconds")
# The last status each venue's sources reported, kept from real requests so /api/status
# can show it without fetching anything (Render calls /api/status as its health check).
LAST_SOURCES = {}
EXACT_ROUTES = frozenset({
    "/api/status", "/api/toronto/events", "/api/toronto/window", "/api/future/window",
    "/api/drive", "/api/future/drive", "/api/transit", "/api/drive/usage",
})
ALERTS_ROUTE = "/api/alerts/{kind}"


def route_template(path):
    if path in EXACT_ROUTES:
        return path
    if path.startswith("/api/alerts/"):
        return ALERTS_ROUTE
    return "/{unknown}"


def remember_sources(city, window):
    LAST_SOURCES[city] = {
        "at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        **{name: (window.get(name) or {}).get("status") for name in ("rail", "roads", "weather")},
    }


def status():
    commit = os.environ.get("DEPLOYED_COMMIT") or os.environ.get("RENDER_GIT_COMMIT", "")
    return {"ok": True, "commit": commit[:12] or None, "started": STARTED, "sources": LAST_SOURCES}


def json_response(value):
    body = json.dumps(value, ensure_ascii=False).encode()
    return body, {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Length": str(len(body)),
        "Cache-Control": "no-store",
        "Access-Control-Allow-Origin": "*",  # The GitHub Pages copy reads these answers.
    }


def client_address(headers, client_ip):
    forwarded = next((value for name, value in headers.items() if name.lower() == "x-forwarded-for"), "")
    return (forwarded or client_ip).split(",")[0].strip()


def handle(path, params, headers, client_ip):
    """Return the status and JSON value, or None for a path outside the API routes."""
    route = route_template(path)
    if route == "/api/status":
        return 200, status()
    elif route == "/api/toronto/events":
        return 200, protect(get_events)
    elif route in ("/api/toronto/window", "/api/future/window"):
        try:
            day = date.fromisoformat(params.get("date", [""])[0])
            minute = int(params.get("start", [""])[0])
            city = "toronto" if path == "/api/toronto/window" else params.get("city", [""])[0]
            if not 0 <= minute < 1440 or city not in {"toronto", *CITIES}:
                raise ValueError
            window = get_window(day, minute) if city == "toronto" else get_city_window(city, day, minute)
        except (ValueError, OverflowError):
            return 400, {"error": "Invalid city, date, time, or local clock-change window."}
        remember_sources(city, window)
        return 200, window
    elif route == "/api/drive":
        # Driving time with traffic for the attendee page (Google, key kept here); "off" → OSRM.
        client = client_address(headers, client_ip)
        place = params.get("place", [""])[0]
        # Beijing and Shanghai pickup places ask AMap (Google has no mainland traffic).
        routes = amap_routes if place in amap_routes.PLACES else traffic_routes
        try:
            answer = routes.drive_time(
                place, params.get("lat", [""])[0], params.get("lon", [""])[0],
                params.get("depart", [None])[0], client=client)
        except (ValueError, TypeError, OverflowError):
            return 400, {"error": "Invalid place, destination or time."}
        return 200, answer
    elif route == "/api/future/drive":
        # Road exit times with traffic for Future events (Google / AMap, same limits); "off" → the planner's estimate.
        client = client_address(headers, client_ip)
        try:
            answer = future_roads.exit_times(
                params.get("city", [""])[0], date.fromisoformat(params.get("date", [""])[0]),
                int(params.get("start", [""])[0]), client=client)
        except (ValueError, TypeError, OverflowError):
            return 400, {"error": "Invalid city, date or time."}
        return 200, answer
    elif route == "/api/transit":
        # Transit routes in Beijing and Shanghai for the attendee page (AMap, key kept here); "off" → crowd model.
        client = client_address(headers, client_ip)
        try:
            answer = amap_routes.transit(
                params.get("city", [""])[0], params.get("from", [""])[0], params.get("to", [""])[0],
                params.get("time", [""])[0], walk=params.get("walk", [""])[0] == "1", client=client)
        except (ValueError, TypeError, OverflowError):
            return 400, {"error": "Invalid city, places or time."}
        return 200, answer
    elif route == ALERTS_ROUTE:
        # LA Metro and Île-de-France Mobilités alerts for the attendee page (no CORS / key kept here).
        kind = path.rsplit("/", 1)[1]
        if kind not in live_alerts.KINDS:
            return 404, {"error": "Unknown alerts source."}
        return 200, live_alerts.get_alerts(kind)
    elif route == "/api/drive/usage":
        return 200, {**traffic_routes.usage(), "amap": amap_routes.usage()}
    return None
