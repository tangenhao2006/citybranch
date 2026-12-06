"""Serve CityBranch and its venue data APIs."""

import argparse
import json
import os
from datetime import date, datetime, timezone
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from future_toronto import get_events, get_window, protect
from future_cities import CITIES, get_city_window

STATIC = Path(__file__).resolve().parent / "dist"
STARTED = datetime.now(timezone.utc).isoformat(timespec="seconds")
# The last status each venue's sources reported, kept from real requests so /api/status
# can show it without fetching anything (Render calls /api/status as its health check).
LAST_SOURCES = {}


def remember_sources(city, window):
    LAST_SOURCES[city] = {
        "at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        **{name: (window.get(name) or {}).get("status") for name in ("rail", "roads", "weather")},
    }


def status():
    commit = os.environ.get("RENDER_GIT_COMMIT", "")
    return {"ok": True, "commit": commit[:12] or None, "started": STARTED, "sources": LAST_SOURCES}


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=STATIC, **kwargs)

    def send_json(self, value, status=200):
        body = json.dumps(value, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        # The GitHub Pages copy reads these public, read-only answers when its static data is missing.
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        url = urlsplit(self.path)
        if url.path == "/api/status":
            self.send_json(status())
        elif url.path == "/api/toronto/events":
            self.send_json(protect(get_events))
        elif url.path in ("/api/toronto/window", "/api/future/window"):
            params = parse_qs(url.query)
            try:
                day = date.fromisoformat(params.get("date", [""])[0])
                minute = int(params.get("start", [""])[0])
                city = "toronto" if url.path == "/api/toronto/window" else params.get("city", [""])[0]
                if not 0 <= minute < 1440 or city not in {"toronto", *CITIES}:
                    raise ValueError
                window = get_window(day, minute) if city == "toronto" else get_city_window(city, day, minute)
            except (ValueError, OverflowError):
                return self.send_json({"error": "Invalid city, date, time, or local clock-change window."}, 400)
            remember_sources(city, window)
            self.send_json(window)
        else:
            super().do_GET()

    def do_POST(self):
        self.send_json({"error": "Endpoint not found."}, 404)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=os.environ.get("PORT", "8765"))
    args = parser.parse_args()
    with ThreadingHTTPServer((args.host, args.port), Handler) as server:
        print(f"CityBranch: http://{args.host}:{server.server_port}", flush=True)
        server.serve_forever()
