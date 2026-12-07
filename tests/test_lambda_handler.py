"""Check the API Gateway v2 adapter without AWS or live upstreams."""
import json
import threading
from http.client import HTTPConnection
from http.server import ThreadingHTTPServer
from urllib.parse import urlsplit
from unittest.mock import Mock

import pytest

import server


def event(url, method="GET", **fields):
    parts = urlsplit(url)
    return {
        "version": "2.0",
        "rawPath": parts.path,
        "rawQueryString": parts.query,
        "headers": {},
        "requestContext": {"http": {"method": method, "sourceIp": "192.0.2.42"}},
        **fields,
    }


@pytest.fixture
def http_get():
    with ThreadingHTTPServer(("127.0.0.1", 0), server.Handler) as httpd:
        thread = threading.Thread(target=httpd.serve_forever)
        thread.start()

        def get(url):
            conn = HTTPConnection("127.0.0.1", httpd.server_port, timeout=5)
            try:
                conn.request("GET", url)
                response = conn.getresponse()
                return response.status, dict(response.getheaders()), response.read()
            finally:
                conn.close()

        try:
            yield get
        finally:
            httpd.shutdown()
            thread.join()


def test_http_and_lambda_return_identical_status_body_and_api_headers(http_get, monkeypatch):
    import api
    from lambda_handler import handler

    for key in ("GOOGLE_ROUTES_KEY", "AMAP_KEY", "QUOTA_TABLE", "DEPLOYED_COMMIT"):
        monkeypatch.delenv(key, raising=False)
    monkeypatch.setattr(api, "LAST_SOURCES", {})
    monkeypatch.setattr(api, "get_events", lambda: {"name": "Île-de-France"})
    monkeypatch.setattr(api, "get_window", lambda *_: {"rail": {"status": "ok"}})
    monkeypatch.setattr(api, "get_city_window", lambda *_: {"weather": {"status": "ok"}})
    monkeypatch.setattr(api.live_alerts, "get_alerts", lambda kind: {"kind": kind})
    routes = {
        "/api/status": 200,
        "/api/toronto/events": 200,
        "/api/toronto/window?date=2026-12-08&start=60": 200,
        "/api/future/window?city=london&date=2026-12-08&start=60": 200,
        "/api/drive?place=meet&lat=43.78&lon=-79.41": 200,
        "/api/future/drive?city=london&date=2099-06-12&start=1290": 200,
        "/api/transit?city=beijing&from=39.9914,116.3903&to=39.914,116.4105&time=2026-12-12T14:30:00Z": 200,
        "/api/drive/usage": 200,
        **{f"/api/alerts/{kind}": 200 for kind in api.live_alerts.KINDS},
        "/api/alerts/unknown": 404,
        "/api/future/window": 400,
        "/api/toronto/window": 400,
        "/api/drive": 400,
        "/api/transit": 400,
        "/api/future/drive": 400,
    }
    for url, expected in routes.items():
        status, headers, body = http_get(url)
        result = handler(event(url), None)
        assert result["statusCode"] == status == expected, url
        assert result["body"].encode() == body, url
        assert result["headers"] == {
            "Content-Type": "application/json; charset=utf-8",
            "Content-Length": str(len(body)),
            "Cache-Control": "no-store",
            "Access-Control-Allow-Origin": "*",
        }
        assert all(headers[name] == value for name, value in result["headers"].items())


def test_maps_gateway_query_and_client_metadata(monkeypatch):
    import api
    from lambda_handler import handler

    drive = Mock(return_value={"status": "off"})
    monkeypatch.setattr(api.traffic_routes, "drive_time", drive)
    path = "/api/drive?place=meet&place=lot&lat=43.78&lon=-79.41"
    result = handler(event(path, headers={"X-Forwarded-For": " 198.51.100.1, 192.0.2.42"},
                           queryStringParameters={"place": "meet,lot"}), None)
    assert result["statusCode"] == 200
    drive.assert_called_once_with("meet", "43.78", "-79.41", None, client="198.51.100.1")

    mapped_event = event("/api/drive", queryStringParameters={"place": "meet", "lat": "43.78", "lon": "-79.41"})
    del mapped_event["rawQueryString"]
    drive.reset_mock()
    handler(mapped_event, None)
    drive.assert_called_once_with("meet", "43.78", "-79.41", None, client="192.0.2.42")


def test_logs_only_route_template_status_timing_and_cold_start(monkeypatch, capsys):
    import lambda_handler

    monkeypatch.setattr(lambda_handler, "_cold_start", True)
    requests = [event("/api/alerts/token?key=secret", headers={"Authorization": "secret"}),
                event("/private/token"), event("/api/status", method="POST")]
    for request in requests:
        response = lambda_handler.handler(request, None)
        assert response["statusCode"] == 404
        assert "error" in json.loads(response["body"])
        assert response["headers"]["Access-Control-Allow-Origin"] == "*"

    logs = capsys.readouterr().out.splitlines()
    assert len(logs) == len(requests)
    for line, route, cold_start in zip(logs, ("/api/alerts/{kind}", "/{unknown}", "/api/status"), (True, False, False)):
        log = json.loads(line)
        assert log.pop("duration_ms") >= 0
        assert log == {"route": route, "status": 404, "cold_start": cold_start}


def test_reports_deployed_commit_when_render_git_commit_is_also_present(monkeypatch):
    from lambda_handler import handler

    monkeypatch.setenv("DEPLOYED_COMMIT", "1122334455667788")
    monkeypatch.setenv("RENDER_GIT_COMMIT", "0123456789abcdef")
    assert json.loads(handler(event("/api/status"), None)["body"])["commit"] == "112233445566"


def test_paris_request_schedules_refresh_in_configured_writable_directory(tmp_path):
    import os
    from pathlib import Path
    import subprocess
    import sys

    feed = tmp_path / "paris" / "station.zip"
    subprocess.run([sys.executable, "-c", """
from datetime import date
from pathlib import Path
from unittest.mock import patch
import os
import future_cities

with patch.object(future_cities, "refresh_paris_if_stale") as refresh:
    assert future_cities.get_gtfs("paris", date(2026, 12, 8), 60, 300)["status"] == "updating"
    refresh.assert_called_once_with(Path(os.environ["PARIS_FEED_PATH"]), 0)
"""], cwd=Path(__file__).resolve().parents[1], env={**os.environ, "PARIS_FEED_PATH": str(feed)}, check=True)


def test_unexpected_failure_is_counted_without_exposing_the_exception(monkeypatch, capsys):
    import api
    from lambda_handler import handler

    monkeypatch.setattr(api.traffic_routes, "usage", Mock(side_effect=OSError("secret 192.0.2.42")))
    with pytest.raises(RuntimeError, match="^CityBranch request failed$") as failure:
        handler(event("/api/drive/usage"), None)
    assert failure.value.__suppress_context__
    line = capsys.readouterr().out
    assert "secret" not in line
    assert "192.0.2.42" not in line
    assert json.loads(line)["status"] == 500
