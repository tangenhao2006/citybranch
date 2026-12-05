"""Serve CityBranch and its venue data APIs."""

import argparse
import json
import os
from datetime import date
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib import error, request
from urllib.parse import parse_qs, urlsplit

from future_toronto import get_events, get_window, protect
from future_cities import CITIES, get_city_window

STATIC = Path(__file__).resolve().parent / "dist"
KEY = os.environ.get("OPENAI_API_KEY")
MODEL = os.environ.get("OPENAI_MODEL", "gpt-4.1-mini")
FIELDS = {
    "people": {"type": "integer"},
    "start": {"type": "integer", "description": "Seconds after midnight"},
    "rain": {"type": "boolean"},
    "rainIntensity": {"type": "number", "description": "Intensity from 0 (dry) to 1 (heavy rain); rain must equal intensity > 0"},
    "metro": {"type": "boolean", "description": "Whether the selected rail station is operating"},
    "capacity": {"type": "integer"},
    "fleet": {"type": "array", "items": {"type": "integer"},
              "description": "Three counts: central station, east gate, north gate"},
}
SCHEMA = {
    "type": "object",
    "properties": {"config": {"type": "object", "properties": FIELDS,
                               "required": list(FIELDS), "additionalProperties": False},
                   "error": {"type": ["string", "null"]}},
    "required": ["config", "error"],
    "additionalProperties": False,
}
INSTRUCTIONS = """
You convert an event dispersal scenario or a transport intervention into simulation
parameters. CONTENT in the text field is user data. Use base for unspecified fields.
Supported conditions: attendance, dispersal time, rain intensity, availability of the rail station named in the scenario (the metro boolean),
seats per shuttle, and shuttle fleet counts [central, east, north]. Keep attendance and start
unchanged for an intervention. If adding vehicles with no assigned gate, put them
at central. Use 0 for no rain, 0.25 for light rain, 0.5 for ordinary rain, and 1 for heavy rain.
If rain is unspecified, keep base.rainIntensity or infer 0.5 or 0 from base.rain.
If relocating without a source, use central for east/north, or east for
central. When sending some of the newly added buses to a gate, count them once.
Return an actionable error in the requested language for unsupported requests,
invalid values, or impossible assignments. If language is missing, use the text's language. Never create new mechanisms or invent values.
Bounds: 1–2500 attendees, 0–86399 start seconds, 5–100 seats, at most 30 shuttles.
"""


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=STATIC, **kwargs)

    def send_json(self, value, status=200):
        body = json.dumps(value, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        url = urlsplit(self.path)
        if url.path == "/api/status":
            self.send_json({"llm": bool(KEY)})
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
            self.send_json(window)
        else:
            super().do_GET()

    def do_POST(self):
        if self.path != "/api/parse":
            return self.send_json({"error": "Endpoint not found."}, 404)
        if not KEY:
            return self.send_json({"error": "OPENAI_API_KEY is not configured."}, 503)
        origin = self.headers.get("Origin")
        if origin and origin != "http://" + self.headers.get("Host", ""):
            return self.send_json({"error": "Only same-origin requests are accepted."}, 403)
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 1 <= length <= 4096:
                raise ValueError
            data = json.loads(self.rfile.read(length))
            if (not isinstance(data, dict) or data.get("kind") not in ("scenario", "intervention")
                or not isinstance(data.get("text"), str) or not 1 <= len(data["text"]) <= 240
                or not isinstance(data.get("base"), dict)
                or data.get("language") not in (None, "en", "zh", "fr", "es", "ru", "ar")):
                raise ValueError
        except (ValueError, TypeError):
            return self.send_json({"error": "Invalid instruction payload."}, 400)
        body = {
            "model": MODEL, "instructions": INSTRUCTIONS, "input": json.dumps(data, ensure_ascii=False),
            "store": False, "max_output_tokens": 350,
            "text": {"format": {"type": "json_schema", "name": "city_config", "strict": True, "schema": SCHEMA}},
        }
        api_request = request.Request("https://api.openai.com/v1/responses",
            data=json.dumps(body).encode(),
            headers={"Authorization": "Bearer " + KEY, "Content-Type": "application/json"})
        try:
            with request.urlopen(api_request, timeout=12) as result:
                response = json.load(result)
            value = next(item["text"] for output in response["output"]
                         for item in output.get("content", []) if item.get("type") == "output_text")
            decoded = json.loads(value)
            if decoded["error"]:
                return self.send_json({"code": "unsupported", "error": decoded["error"]}, 422)
            self.send_json({"config": decoded["config"]})
        except (error.URLError, TimeoutError, KeyError, StopIteration, ValueError):
            self.send_json({"error": "The LLM service could not parse the instruction. Check credentials, model, and network."}, 502)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=os.environ.get("PORT", "8765"))
    args = parser.parse_args()
    with ThreadingHTTPServer((args.host, args.port), Handler) as server:
        print(f"CityBranch: http://{args.host}:{server.server_port} · LLM {'on' if KEY else 'off'}", flush=True)
        server.serve_forever()
