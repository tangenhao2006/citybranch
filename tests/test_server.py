"""HTTP tests for server.py against a real local server with stubbed feeds."""
import io
import json
import threading
import unittest
from datetime import date
from http.client import HTTPConnection
from http.server import ThreadingHTTPServer
from unittest import mock
from urllib.error import URLError

import server


class Upstream:
    def __init__(self, payload):
        self.body = json.dumps(payload).encode()

    def __enter__(self):
        return io.BytesIO(self.body)

    def __exit__(self, *exc):
        return False


def llm_reply(value):
    return Upstream({"output": [{"type": "message", "content": [
        {"type": "output_text", "text": json.dumps(value)}]}]})


class ServerTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        quiet = mock.patch.object(server.Handler, "log_message", lambda *args: None)
        quiet.start()
        cls.addClassCleanup(quiet.stop)
        cls.httpd = ThreadingHTTPServer(("127.0.0.1", 0), server.Handler)
        threading.Thread(target=cls.httpd.serve_forever, daemon=True).start()
        cls.addClassCleanup(cls.httpd.server_close)
        cls.addClassCleanup(cls.httpd.shutdown)
        cls.host = "127.0.0.1:%d" % cls.httpd.server_port

    def patch(self, name, value):
        patcher = mock.patch.object(server, name, value)
        patcher.start()
        self.addCleanup(patcher.stop)
        return value

    def call(self, method, path, body=None, headers=None):
        connection = HTTPConnection(self.host, timeout=5)
        self.addCleanup(connection.close)
        connection.request(method, path, body=body, headers=headers or {})
        response = connection.getresponse()
        raw = response.read()
        data = json.loads(raw) if response.getheader("Content-Type", "").startswith("application/json") else raw
        return response.status, data, response

    def post(self, payload, **headers):
        body = payload if isinstance(payload, bytes) else json.dumps(payload).encode()
        return self.call("POST", "/api/parse", body, {"Content-Type": "application/json", **headers})

    # Data windows

    def test_status_reports_whether_the_llm_is_configured(self):
        self.patch("KEY", None)
        status, data, response = self.call("GET", "/api/status")
        self.assertEqual((status, data), (200, {"llm": False}))
        self.assertEqual(response.getheader("Cache-Control"), "no-store")

    def test_toronto_and_city_windows_route_to_their_adapters(self):
        toronto = self.patch("get_window", mock.Mock(return_value={"rail": {"status": "ok"}}))
        city = self.patch("get_city_window", mock.Mock(return_value={"rail": {"status": "regular"}}))
        self.assertEqual(self.call("GET", "/api/toronto/window?date=2026-12-08&start=1140")[:2],
                         (200, {"rail": {"status": "ok"}}))
        toronto.assert_called_once_with(date(2026, 12, 8), 1140)
        self.assertEqual(self.call("GET", "/api/future/window?city=toronto&date=2026-12-08&start=0")[0], 200)
        self.assertEqual(toronto.call_count, 2)
        self.assertEqual(self.call("GET", "/api/future/window?city=london&date=2026-12-08&start=1200")[:2],
                         (200, {"rail": {"status": "regular"}}))
        city.assert_called_once_with("london", date(2026, 12, 8), 1200)

    def test_invalid_window_requests_are_400_without_fetching(self):
        toronto = self.patch("get_window", mock.Mock())
        city = self.patch("get_city_window", mock.Mock())
        for query in ("/api/toronto/window?date=2026-12-08&start=1440",
                      "/api/toronto/window?date=2026-12-08&start=-1",
                      "/api/toronto/window?date=tomorrow&start=60",
                      "/api/toronto/window?start=60",
                      "/api/toronto/window?date=2026-12-08&start=9e99",
                      "/api/future/window?city=atlantis&date=2026-12-08&start=60",
                      "/api/future/window?date=2026-12-08&start=60"):
            with self.subTest(query):
                status, data, _ = self.call("GET", query)
                self.assertEqual(status, 400)
                self.assertIn("Invalid", data["error"])
        toronto.assert_not_called()
        city.assert_not_called()

    def test_clock_change_window_is_400(self):
        with mock.patch("future_toronto.source", side_effect=AssertionError("no fetch expected")):
            status, data, _ = self.call("GET", "/api/toronto/window?date=2026-11-01&start=0")
        self.assertEqual(status, 400)

    def test_window_with_every_feed_down_is_still_200(self):
        with mock.patch("future_toronto.source", side_effect=URLError("offline")):
            status, data, _ = self.call("GET", "/api/toronto/window?date=2026-12-08&start=1140")
        self.assertEqual(status, 200)
        self.assertEqual(data["rail"], {"status": "unavailable"})
        self.assertEqual(data["roads"], {"status": "unavailable"})

    def test_events_outage_is_reported_as_unavailable(self):
        self.patch("get_events", mock.Mock(side_effect=URLError("timed out")))
        self.assertEqual(self.call("GET", "/api/toronto/events")[:2], (200, {"status": "unavailable"}))

    def test_static_files_are_served_from_dist(self):
        status, body, _ = self.call("GET", "/index.html")
        self.assertEqual(status, 200)
        self.assertIn(b"<html", body.lower())
        self.assertEqual(self.call("GET", "/../server.py")[0], 404)

    # Natural-language parsing

    def payload(self, **changes):
        return {"kind": "intervention", "text": "add a bus at the north gate", "base": {"people": 800},
                "language": "en", **changes}

    def test_parse_without_a_key_is_503(self):
        self.patch("KEY", None)
        self.assertEqual(self.post(self.payload())[0], 503)

    def test_unknown_post_path_is_404(self):
        self.assertEqual(self.call("POST", "/api/other", b"{}")[0], 404)

    def test_parse_rejects_cross_origin_and_malformed_payloads(self):
        self.patch("KEY", "test-key")
        upstream = mock.Mock()
        with mock.patch.object(server.request, "urlopen", upstream):
            self.assertEqual(self.post(self.payload(), Origin="https://evil.test")[0], 403)
            for name, body in (("too long", self.payload(text="x" * 241)),
                               ("oversized", b"{" + b" " * 4096 + b"}"),
                               ("empty", b""),
                               ("not json", b"add a bus"),
                               ("bad kind", self.payload(kind="delete")),
                               ("bad language", self.payload(language="de")),
                               ("base not object", self.payload(base=[]))):
                with self.subTest(name):
                    self.assertEqual(self.post(body)[0], 400)
        upstream.assert_not_called()

    def test_parse_returns_the_model_config(self):
        self.patch("KEY", "test-key")
        config = {"people": 800, "start": 79200, "rain": False, "rainIntensity": 0, "metro": True,
                  "capacity": 50, "fleet": [4, 2, 3]}
        with mock.patch.object(server.request, "urlopen", return_value=llm_reply({"config": config, "error": None})) as upstream:
            status, data, _ = self.post(self.payload(), Origin="http://" + self.host)
        self.assertEqual((status, data), (200, {"config": config}))
        sent = upstream.call_args.args[0]
        self.assertEqual(sent.get_header("Authorization"), "Bearer test-key")
        self.assertEqual(upstream.call_args.kwargs["timeout"], 12)
        body = json.loads(sent.data)
        self.assertFalse(body["store"])
        self.assertEqual(json.loads(body["input"])["text"], "add a bus at the north gate")

    def test_parse_reports_unsupported_requests_as_422(self):
        self.patch("KEY", "test-key")
        reply = llm_reply({"config": {}, "error": "Teleporting buses is not supported."})
        with mock.patch.object(server.request, "urlopen", return_value=reply):
            self.assertEqual(self.post(self.payload())[:2],
                             (422, {"code": "unsupported", "error": "Teleporting buses is not supported."}))

    def test_parse_upstream_failures_are_502(self):
        self.patch("KEY", "test-key")
        for name, effect in (("timeout", TimeoutError()), ("offline", URLError("offline")),
                             ("no text", Upstream({"output": [{"content": [{"type": "refusal"}]}]})),
                             ("bad shape", Upstream({"error": {"message": "invalid model"}})),
                             ("bad json", Upstream({"output": [{"content": [{"type": "output_text", "text": "{"}]}]}))):
            with self.subTest(name):
                kwargs = {"side_effect": effect} if isinstance(effect, BaseException) else {"return_value": effect}
                with mock.patch.object(server.request, "urlopen", **kwargs):
                    status, data, _ = self.post(self.payload())
                self.assertEqual(status, 502)
                self.assertIn("LLM service", data["error"])


if __name__ == "__main__":
    unittest.main()
