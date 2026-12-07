"""Future events road exit times: Google / AMap traffic on the planner's own exit route."""
import io
import json
import math
import os
import shutil
import subprocess
import tempfile
import unittest
from datetime import date, datetime, timezone
from pathlib import Path
from unittest import mock
from urllib.parse import parse_qs, urlsplit

import amap_routes
import future_roads as F
import traffic_routes

ROOT = Path(__file__).resolve().parents[1]
NOW = datetime(2026, 12, 7, 6, 0, tzinfo=timezone.utc)


class Answer(io.BytesIO):
    def __enter__(self):
        return self

    def __exit__(self, *args):
        return False


class FutureRoadTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        for patch in (
            mock.patch.object(traffic_routes, "COUNTS", Path(folder.name) / "g.json"),
            mock.patch.object(amap_routes, "COUNTS", Path(folder.name) / "a.json"),
            mock.patch.dict(os.environ, {"GOOGLE_ROUTES_KEY": "g", "AMAP_KEY": "a",
                                         "GOOGLE_ROUTES_DAILY": "4", "AMAP_DAILY": "4"}),
        ):
            patch.start()
            self.addCleanup(patch.stop)
        for cache in (F._cache, traffic_routes._cache, traffic_routes._clients, amap_routes._cache, amap_routes._clients):
            cache.clear()
        self.requests = []

    def google(self, request, timeout):
        self.requests.append(json.loads(request.data))
        seconds = [190, 250][len(self.requests) - 1]
        return Answer(json.dumps({"routes": [{"duration": f"{seconds}s", "distanceMeters": 770}]}).encode())

    def amap(self, url, timeout):
        self.requests.append(parse_qs(urlsplit(url).query))
        return Answer(json.dumps({"status": "1", "route": {"paths": [{"duration": "300", "distance": "800"}]}}).encode())

    def test_google_times_both_ways_on_the_exit_route(self):
        answer = F.exit_times("london", date(2026, 12, 12), 22 * 60, opener=self.google, now=NOW)
        self.assertEqual((answer["status"], answer["outbound"], answer["return"], answer["source"]), ("ok", 4, 5, "google"))
        self.assertFalse(answer["standIn"])
        self.assertEqual(answer["depart"], "2026-12-12T22:00:00Z")
        out, back = self.requests
        self.assertEqual(out["origin"]["location"]["latLng"]["latitude"], F.ROUTES["london"][0][0])
        self.assertEqual(out["destination"]["location"]["latLng"]["latitude"], F.ROUTES["london"][1][0])
        self.assertEqual(back["origin"]["location"]["latLng"]["latitude"], F.ROUTES["london"][1][0])
        self.assertEqual(back["departureTime"], "2026-12-12T22:04:00Z")
        again = F.exit_times("london", date(2026, 12, 12), 22 * 60, opener=self.google, now=NOW)
        self.assertTrue(again["cached"])
        self.assertEqual(len(self.requests), 2)

    def test_a_far_evening_asks_for_the_same_weekday_and_time_next_week(self):
        day = date(2027, 6, 11)  # a Friday, 21:30 in New York (summer time)
        depart, stand_in = F.asked_time("newyork", day, 21 * 60 + 30, NOW)
        self.assertTrue(stand_in)
        local = depart.astimezone(F.ZoneInfo("America/New_York"))
        self.assertEqual((local.weekday(), local.hour, local.minute), (4, 21, 30))
        self.assertTrue(NOW < depart <= NOW + F.timedelta(days=8))

    def test_amap_only_within_two_hours(self):
        later = F.exit_times("beijing", date(2026, 12, 12), 21 * 60, opener=self.amap, now=NOW)
        self.assertEqual((later["status"], later["reason"]), ("off", "later"))
        soon = F.exit_times("shanghai", date(2026, 12, 7), 14 * 60 + 30, opener=self.amap, now=NOW)  # 06:30 UTC
        self.assertEqual((soon["status"], soon["outbound"], soon["source"]), ("ok", 5, "amap"))

    def test_shared_daily_limit_turns_it_off(self):
        traffic_routes.COUNTS.write_text(json.dumps({"day": "2026-12-06", "today": 4, "month": "2026-12", "this_month": 4}))
        answer = F.exit_times("tokyo", date(2026, 12, 12), 21 * 60, opener=self.google, now=NOW)
        self.assertEqual((answer["status"], answer["reason"]), ("off", "daily"))

    @unittest.skipUnless(shutil.which("node"), "node is needed to read the map data")
    def test_routes_match_the_district_maps(self):
        script = ("global.window={};const d=require('./dist/future-map-data.js');const o={};"
                  "for(const [k,v] of Object.entries(d))o[k]={w:v.width,o:[v.outgoing[0],v.outgoing.at(-1)]};"
                  "console.log(JSON.stringify(o))")
        maps = json.loads(subprocess.check_output(["node", "-e", script], cwd=ROOT))
        import sys
        sys.path.insert(0, str(ROOT / "scripts"))
        from build_future_maps import ANCHORS
        for city, (field, station) in ANCHORS.items():
            width = maps[city]["w"]
            height = width * 510 / 840
            center = tuple((a + b) / 2 for a, b in zip(field, station))
            per_lon = 111320 * math.cos(math.radians(center[0]))
            points = [(center[0] - (y - height / 2) / 111320, center[1] + (x - width / 2) / per_lon) for x, y in maps[city]["o"]]
            for expected, actual in zip(points, F.ROUTES[city][:2]):
                with self.subTest(city):
                    self.assertAlmostEqual(expected[0], actual[0], places=4)
                    self.assertAlmostEqual(expected[1], actual[1], places=4)

    def test_second_venue_routes_match_their_maps(self):
        # dist/future-map-more.js (built by the venue maps workflow): unprojected about each map's own centre.
        script = ("const d=require('./dist/future-map-more.js');const o={};"
                  "for(const [k,v] of Object.entries(d))if(k.includes('-'))o[k]={w:v.width,f:v.field,l:v.location,o:[v.outgoing[0],v.outgoing.at(-1)]};"
                  "console.log(JSON.stringify(o))")
        maps = json.loads(subprocess.check_output(["node", "-e", script], cwd=ROOT))
        for venue, item in maps.items():
            width = item["w"]
            height = width * 510 / 840
            lat = item["l"][0] + (item["f"][1] - height / 2) / 111320
            per_lon = 111320 * math.cos(math.radians(lat))
            lon = item["l"][1] - (item["f"][0] - width / 2) / per_lon
            points = [(lat - (y - height / 2) / 111320, lon + (x - width / 2) / per_lon) for x, y in item["o"]]
            for expected, actual in zip(points, F.ROUTES[venue][:2]):
                with self.subTest(venue):
                    self.assertAlmostEqual(expected[0], actual[0], places=4)
                    self.assertAlmostEqual(expected[1], actual[1], places=4)

    def test_second_venues_use_their_city_traffic_service(self):
        self.assertEqual(F.city_of("beijing-wukesong"), "beijing")
        self.assertEqual(F.city_of("london"), "london")
        self.assertEqual(amap_routes.PLACES["future-beijing-wukesong-pickup"][2], "beijing")
        self.assertEqual(traffic_routes.PLACES["future-tokyo-dome-exit"][2], "tokyo")
        self.assertNotIn("future-tokyo-dome-exit", amap_routes.PLACES)


if __name__ == "__main__":
    unittest.main()
