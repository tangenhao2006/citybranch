"""Google traffic driving times stay behind the server, cached and within the free allowance."""
import io
import json
import os
import tempfile
import unittest
from datetime import datetime, timezone
from pathlib import Path
from unittest import mock
from urllib.error import HTTPError

import traffic_routes as T

NOW = datetime(2026, 12, 12, 20, 0, tzinfo=timezone.utc)


class Answer(io.BytesIO):
    def __enter__(self):
        return self

    def __exit__(self, *args):
        return False


class TrafficTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        for patch in (
            mock.patch.object(T, "COUNTS", Path(folder.name) / "usage.json"),
            mock.patch.dict(os.environ, {"GOOGLE_ROUTES_KEY": "test-key", "GOOGLE_ROUTES_DAILY": "3",
                                         "GOOGLE_ROUTES_MONTHLY": "100"}),
        ):
            patch.start()
            self.addCleanup(patch.stop)
        T._cache.clear()
        T._clients.clear()
        self.requests = []

    def opener(self, request, timeout):
        self.requests.append(request)
        return Answer(json.dumps({"routes": [{"duration": "1821s", "distanceMeters": 29383}]}).encode())

    def ask(self, lat=43.7804, lon=-79.4153, place="meet", depart="2026-12-13T03:30:00Z", client="a", now=NOW):
        return T.drive_time(place, lat, lon, depart, client=client, opener=self.opener, now=now)

    def test_asks_google_for_traffic_with_a_minimal_field_mask(self):
        answer = self.ask()
        self.assertEqual(answer, {"status": "ok", "minutes": 31, "km": 29.4, "traffic": True, "source": "google"})
        request = self.requests[0]
        self.assertEqual(request.full_url, T.URL)
        self.assertEqual(request.get_header("X-goog-api-key"), "test-key")
        self.assertEqual(request.get_header("X-goog-fieldmask"), "routes.duration,routes.distanceMeters")
        body = json.loads(request.data)
        self.assertEqual(body["routingPreference"], "TRAFFIC_AWARE")
        self.assertEqual(body["departureTime"], "2026-12-13T03:30:00Z")
        self.assertEqual(body["origin"]["location"]["latLng"]["latitude"], T.PLACES["meet"][0])

    def test_same_trip_in_the_same_quarter_hour_is_cached(self):
        self.ask()
        again = self.ask(lat=43.78041, depart="2026-12-13T03:40:00Z", client="b")
        self.assertTrue(again["cached"])
        self.assertEqual(len(self.requests), 1)
        self.assertEqual(T.usage(NOW)["today"], 1)

    def test_daily_and_client_limits_turn_it_off(self):
        for i in range(3):
            self.assertEqual(self.ask(lon=-79.40 - i / 100)["status"], "ok")
        self.assertEqual(self.ask(lon=-79.30), {"status": "off", "reason": "daily"})
        self.assertEqual(len(self.requests), 3)
        with mock.patch.dict(os.environ, {"GOOGLE_ROUTES_DAILY": "1000"}):
            T._clients["x"] = [NOW.timestamp()] * T.PER_CLIENT
            self.assertEqual(self.ask(lon=-79.31, client="x"), {"status": "off", "reason": "client"})

    def test_counts_survive_a_restart_and_the_month_limit_holds(self):
        T.COUNTS.write_text(json.dumps({"day": "2026-12-12", "today": 0, "month": "2026-12", "this_month": 100}))
        self.assertEqual(self.ask(), {"status": "off", "reason": "monthly"})
        T.COUNTS.write_text(json.dumps({"day": "2026-12-11", "today": 3, "month": "2026-11", "this_month": 100}))
        self.assertEqual(self.ask()["status"], "ok", "a new day and month start from zero")

    def test_no_key_or_google_error_means_off_and_the_page_uses_osrm(self):
        with mock.patch.dict(os.environ, {"GOOGLE_ROUTES_KEY": ""}):
            self.assertEqual(self.ask(), {"status": "off", "reason": "no key"})
        def broken(request, timeout):
            raise HTTPError(T.URL, 403, "denied", {}, io.BytesIO(
                b'{"error": {"code": 403, "status": "PERMISSION_DENIED", "message": "Routes API has not been used in project 123"}}'))
        with mock.patch("builtins.print"):
            answer = T.drive_time("meet", 43.78, -79.41, None, opener=broken, now=NOW)
        self.assertEqual(answer, {"status": "off", "reason": "google", "code": 403, "error": "PERMISSION_DENIED"})

    def test_only_stadium_pickups_to_toronto_area_destinations(self):
        with self.assertRaises(ValueError):
            self.ask(place="anywhere")
        with self.assertRaises(ValueError):
            self.ask(lat=40.71, lon=-74.0)  # New York
        with self.assertRaises(ValueError):
            self.ask(depart="2027-03-01T00:00:00Z")
        self.assertEqual(self.requests, [])

    def test_past_departure_becomes_now(self):
        self.ask(depart="2026-12-01T00:00:00Z")
        self.assertEqual(json.loads(self.requests[0].data)["departureTime"], "2026-12-12T20:01:00Z")
        self.ask(lon=-79.30, depart=None)
        self.assertNotIn("departureTime", json.loads(self.requests[1].data), "no time means now, not a past second")


if __name__ == "__main__":
    unittest.main()
