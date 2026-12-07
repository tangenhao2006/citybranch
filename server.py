"""Serve CityBranch and its venue data APIs."""

import argparse
import os
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

import api

STATIC = Path(__file__).resolve().parent / "dist"


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=STATIC, **kwargs)

    def send_json(self, value, status=200):
        body, headers = api.json_response(value)
        self.send_response(status)
        for header, value in headers.items():
            self.send_header(header, value)
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        url = urlsplit(self.path)
        answer = api.handle(url.path, parse_qs(url.query), self.headers, self.client_address[0])
        if answer is None:
            super().do_GET()
            return
        status, value = answer
        self.send_json(value, status)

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
