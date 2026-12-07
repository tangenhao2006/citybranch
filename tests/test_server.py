"""HTTP tests for server.py against a real local server with stubbed feeds."""
import json
import threading
import unittest
from datetime import date
from http.client import HTTPConnection
from http.server import ThreadingHTTPServer
from unittest import mock
from urllib.error import URLError

import api
import server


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
        patcher = mock.patch.object(api, name, value)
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

    # Data windows

    def test_status_is_the_health_check(self):
        self.patch("LAST_SOURCES", {})
        with mock.patch.dict("os.environ", {"RENDER_GIT_COMMIT": "0123456789abcdef0123"}):
            status, data, response = self.call("GET", "/api/status")
        self.assertEqual(status, 200)
        self.assertEqual((data["ok"], data["commit"], data["sources"]), (True, "0123456789ab", {}))
        self.assertEqual(response.getheader("Cache-Control"), "no-store")

    def test_api_answers_can_be_read_by_the_github_pages_copy(self):
        _, _, response = self.call("GET", "/api/status", headers={"Origin": "https://tangenhao2006.github.io"})
        self.assertEqual(response.getheader("Access-Control-Allow-Origin"), "*")

    def test_status_reports_the_last_source_statuses_without_fetching(self):
        self.patch("LAST_SOURCES", {})
        self.patch("get_city_window", mock.Mock(return_value={
            "rail": {"status": "regular"}, "roads": {"status": "ok"}, "weather": {"status": "unavailable"}}))
        self.call("GET", "/api/future/window?city=london&date=2026-12-08&start=1200")
        _, data, _ = self.call("GET", "/api/status")
        london = data["sources"]["london"]
        self.assertEqual((london["rail"], london["roads"], london["weather"]), ("regular", "ok", "unavailable"))
        self.assertIn("at", london)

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

    # Other requests

    def test_post_requests_are_404(self):
        for path in ("/api/parse", "/api/other"):
            with self.subTest(path):
                self.assertEqual(self.call("POST", path, b"{}")[0], 404)


    def test_drive_time_answers_off_without_a_key_and_rejects_other_places(self):
        with mock.patch.dict("os.environ", {"GOOGLE_ROUTES_KEY": ""}):
            status, data, response = self.call("GET", "/api/drive?place=meet&lat=43.78&lon=-79.41")
        self.assertEqual((status, data), (200, {"status": "off", "reason": "no key"}))
        self.assertEqual(response.getheader("Access-Control-Allow-Origin"), "*")
        status, _, _ = self.call("GET", "/api/drive?place=home&lat=43.78&lon=-79.41")
        self.assertEqual(status, 400)
        status, _, _ = self.call("GET", "/api/drive?place=meet&lat=x&lon=-79.41")
        self.assertEqual(status, 400)
        status, data, _ = self.call("GET", "/api/drive/usage")
        self.assertEqual(status, 200)
        self.assertIn("monthly", data)
        self.assertNotIn("key", json.dumps(data).replace('"on"', ""))


    def test_beijing_and_shanghai_ask_amap_for_transit_and_traffic(self):
        with mock.patch.dict("os.environ", {"AMAP_KEY": ""}):
            status, data, _ = self.call("GET", "/api/transit?city=beijing&from=39.9914,116.3903&to=39.914,116.4105&time=2026-12-12T14:30:00Z")
            self.assertEqual((status, data), (200, {"status": "off", "reason": "no key"}))
            status, data, _ = self.call("GET", "/api/drive?place=birdsnest-meet&lat=39.914&lon=116.4105")
            self.assertEqual((status, data), (200, {"status": "off", "reason": "no key"}))
        status, _, _ = self.call("GET", "/api/transit?city=beijing&from=39.9914,116.3903&to=31.2,121.4&time=2026-12-12T14:30:00Z")
        self.assertEqual(status, 400)
        status, _, _ = self.call("GET", "/api/transit?city=london&from=51.5,-0.2&to=51.5,-0.1&time=2026-12-12T14:30:00Z")
        self.assertEqual(status, 400)
        status, data, _ = self.call("GET", "/api/drive/usage")
        self.assertIn("amap", data)

    def test_future_drive_answers_off_without_keys_and_rejects_bad_input(self):
        with mock.patch.dict("os.environ", {"GOOGLE_ROUTES_KEY": "", "AMAP_KEY": ""}):
            api.future_roads._cache.clear()
            status, data, _ = self.call("GET", "/api/future/drive?city=london&date=2099-06-12&start=1290")
            self.assertEqual((status, data["status"], data["reason"]), (200, "off", "no key"))
        for query in ("city=atlantis&date=2099-06-12&start=1290", "city=london&date=x&start=1290",
                      "city=london&date=2099-06-12&start=1440"):
            with self.subTest(query):
                self.assertEqual(self.call("GET", "/api/future/drive?" + query)[0], 400)

    def test_alerts_only_for_the_two_known_sources(self):
        self.patch("live_alerts", mock.Mock(KINDS=("lametro", "idfm", "odpt"), get_alerts=lambda kind: {"status": "ok", "kind": kind}))
        status, data, response = self.call("GET", "/api/alerts/lametro")
        self.assertEqual((status, data), (200, {"status": "ok", "kind": "lametro"}))
        self.assertEqual(response.getheader("Access-Control-Allow-Origin"), "*")
        status, _, _ = self.call("GET", "/api/alerts/example.com")
        self.assertEqual(status, 404)


if __name__ == "__main__":
    unittest.main()
