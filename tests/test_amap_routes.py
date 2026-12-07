"""Beijing and Shanghai routes from AMap stay behind the server, in WGS-84, cached and limited."""
import io
import json
import os
import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest import mock
from urllib.parse import parse_qs, urlsplit

import amap_routes as A

NOW = datetime(2026, 12, 12, 13, 0, tzinfo=timezone.utc)  # 21:00 in Beijing
EVENING = "2026-12-12T14:30:00Z"  # 22:30 in Beijing
FIELD = "39.99140,116.39030"
WANGFUJING = "39.91400,116.41050"


class Answer(io.BytesIO):
    def __enter__(self):
        return self

    def __exit__(self, *args):
        return False


def gcj(lat, lon):
    glat, glon = A.to_gcj(lat, lon)
    return f"{glon:.6f},{glat:.6f}"


# A cut-down AMap transit answer: walk to Olympic Sports Center, Line 8 to Wangfujing, walk out.
TRANSIT = {"status": "1", "info": "OK", "route": {"distance": "9800", "transits": [
    {"duration": "2160", "segments": [
        {"walking": {"distance": "850", "duration": "660", "steps": [
            {"polyline": gcj(39.9914, 116.3903) + ";" + gcj(39.9885, 116.3920)},
            {"polyline": gcj(39.9885, 116.3920) + ";" + gcj(39.9841, 116.3876)}]},
         "bus": {"buslines": [{"name": "地铁8号线(朱辛庄--瀛海)", "type": "地铁线路", "duration": "1380", "distance": "9000",
                               "departure_stop": {"name": "奥体中心", "location": gcj(39.9841, 116.3876)},
                               "arrival_stop": {"name": "王府井", "location": gcj(39.9130, 116.4100)}}]},
         "railway": {"spaces": []}},
        {"walking": {"distance": "120", "duration": "120", "steps": [{"polyline": gcj(39.9130, 116.4100) + ";" + gcj(39.9140, 116.4105)}]},
         "bus": {"buslines": []}, "railway": {"spaces": []}}]},
    {"duration": "3000", "segments": [
        {"walking": [], "bus": {"buslines": [{"name": "特8路(甲--乙)", "type": "普通公交线路", "duration": "1500",
                                             "departure_stop": {"name": "奥体东门", "location": gcj(39.9880, 116.3985)},
                                             "arrival_stop": {"name": "东单", "location": gcj(39.9100, 116.4180)}}]}}]},
]}}
WALK = {"status": "1", "route": {"paths": [{"distance": "9900", "duration": "8100"}]}}
DRIVE = {"status": "1", "route": {"paths": [{"distance": "12400", "duration": "1730"}]}}


class AmapTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        for patch in (
            mock.patch.object(A, "COUNTS", Path(folder.name) / "usage.json"),
            mock.patch.dict(os.environ, {"AMAP_KEY": "test-key", "AMAP_DAILY": "5", "AMAP_MONTHLY": "100"}),
        ):
            patch.start()
            self.addCleanup(patch.stop)
        A._cache.clear()
        A._clients.clear()
        self.urls = []
        self.answers = {"transit/integrated": TRANSIT, "walking": WALK, "driving": DRIVE}

    def opener(self, url, timeout):
        self.urls.append(url)
        kind = urlsplit(url).path.split("/direction/")[1]
        return Answer(json.dumps(self.answers[kind]).encode())

    def test_gcj_conversion_moves_beijing_a_few_hundred_metres_and_comes_back(self):
        glat, glon = A.to_gcj(39.9914, 116.3903)
        self.assertAlmostEqual(glon - 116.3903, 0.0062, delta=0.0005)
        self.assertAlmostEqual(glat - 39.9914, 0.0013, delta=0.0005)
        wlat, wlon = A.to_wgs(glat, glon)
        self.assertAlmostEqual(wlat, 39.9914, places=6)
        self.assertAlmostEqual(wlon, 116.3903, places=6)

    def test_transit_answers_in_the_page_shape_in_wgs84(self):
        plan = A.transit("beijing", FIELD, WANGFUJING, EVENING, opener=self.opener, now=NOW)
        self.assertEqual(plan["status"], "ok")
        query = parse_qs(urlsplit(self.urls[0]).query)
        self.assertEqual(query["city"], ["010"])
        self.assertEqual((query["date"], query["time"]), (["2026-12-12"], ["22:30"]), "Beijing local time")
        self.assertEqual(query["origin"], [gcj(39.9914, 116.3903)], "GCJ-02 on the way in")
        first = plan["itineraries"][0]
        walk, ride, out = first["legs"]
        self.assertEqual(walk["mode"], "WALK")
        self.assertEqual(walk["path"][0], [116.3903, 39.9914], "WGS-84 on the way out")
        self.assertEqual(walk["path"][-1], [116.3876, 39.9841])
        self.assertEqual((ride["mode"], ride["routeShortName"], ride["headsign"]), ("SUBWAY", "8", "瀛海"))
        self.assertEqual((ride["from"]["name"], ride["from"]["lon"], ride["from"]["lat"]), ("奥体中心", 116.3876, 39.9841))
        self.assertEqual(ride["startTime"], "2026-12-12T22:41:00+08:00")
        self.assertEqual(ride["endTime"], "2026-12-12T23:04:00+08:00")
        self.assertEqual(out["endTime"], "2026-12-12T23:06:00+08:00")
        self.assertEqual(first["transfers"], 0)
        self.assertEqual(A._line({"name": "108路(安慧桥北--米市大街)", "type": "无轨电车线路"})[:2], ("BUS", "108"), "a trolleybus is a bus")
        bus = plan["itineraries"][1]["legs"]
        self.assertEqual([(leg["mode"], leg.get("routeShortName")) for leg in bus], [("BUS", "特8")], "AMap's empty [] walking is skipped")

    def test_walk_asks_for_the_walking_time_too(self):
        plan = A.transit("beijing", FIELD, WANGFUJING, EVENING, walk=True, opener=self.opener, now=NOW)
        self.assertEqual(len(self.urls), 1, "9.8 km: too far to walk, not asked")
        self.answers["transit/integrated"] = {**TRANSIT, "route": {**TRANSIT["route"], "distance": "5000"}}
        A._cache.clear()
        plan = A.transit("beijing", FIELD, WANGFUJING, EVENING, walk=True, opener=self.opener, now=NOW)
        self.assertEqual(len(self.urls), 3)
        self.assertEqual(plan["direct"], [], "a walk over 90 minutes is left out")
        self.answers["walking"] = {"status": "1", "route": {"paths": [{"duration": "3000"}]}}
        A._cache.clear()
        plan = A.transit("beijing", FIELD, WANGFUJING, EVENING, walk=True, opener=self.opener, now=NOW)
        self.assertEqual(plan["direct"][0]["duration"], 3000)

    def test_same_trip_in_the_same_quarter_hour_is_cached_and_moved_to_the_asked_time(self):
        A.transit("beijing", FIELD, WANGFUJING, EVENING, opener=self.opener, now=NOW)
        later = A.transit("beijing", FIELD, WANGFUJING, "2026-12-12T14:35:00Z", opener=self.opener, now=NOW)
        self.assertEqual(len(self.urls), 1)
        self.assertTrue(later["cached"])
        self.assertEqual(later["itineraries"][0]["legs"][1]["startTime"], "2026-12-12T22:46:00+08:00")

    def test_limits_no_key_and_amap_refusals_turn_it_off(self):
        for minute in range(5):
            when = (datetime(2026, 12, 12, 14, 0, tzinfo=timezone.utc) + timedelta(minutes=15 * minute)).isoformat()
            self.assertEqual(A.transit("beijing", FIELD, WANGFUJING, when, opener=self.opener, now=NOW)["status"], "ok")
        self.assertEqual(A.transit("beijing", FIELD, "39.9,116.4", EVENING, opener=self.opener, now=NOW),
                         {"status": "off", "reason": "daily"})
        self.assertEqual(json.loads(A.COUNTS.read_text())["today"], 5, "counted in a file that survives a restart")
        A.COUNTS.unlink()
        self.answers["transit/integrated"] = {"status": "0", "info": "DAILY_QUERY_OVER_LIMIT", "infocode": "10003"}
        self.assertEqual(A.transit("shanghai", "31.1833,121.4374", "31.2317,121.4737", EVENING, opener=self.opener, now=NOW)["reason"], "daily")
        self.assertNotIn("test-key", json.dumps(A.usage(NOW)))
        with mock.patch.dict(os.environ, {"AMAP_KEY": ""}):
            self.assertEqual(A.transit("beijing", FIELD, WANGFUJING, EVENING, opener=self.opener, now=NOW),
                             {"status": "off", "reason": "no key"})

    def test_only_inside_the_two_cities(self):
        with self.assertRaises(ValueError):
            A.transit("beijing", FIELD, "31.2317,121.4737", EVENING, opener=self.opener, now=NOW)
        with self.assertRaises(ValueError):
            A.transit("tokyo", FIELD, WANGFUJING, EVENING, opener=self.opener, now=NOW)
        with self.assertRaises(ValueError):
            A.drive_time("shstadium-meet", 39.91, 116.41, opener=self.opener, now=NOW)
        with self.assertRaises(ValueError):
            A.drive_time("meet", 39.91, 116.41, opener=self.opener, now=NOW)
        self.assertEqual(self.urls, [])

    def test_driving_uses_traffic_now_only(self):
        answer = A.drive_time("birdsnest-meet", 39.914, 116.4105, "2026-12-12T13:30:00Z", opener=self.opener, now=NOW)
        self.assertEqual(answer, {"status": "ok", "minutes": 29, "km": 12.4, "traffic": True, "source": "amap"})
        self.assertEqual(parse_qs(urlsplit(self.urls[0]).query)["origin"], [gcj(39.9880, 116.3950)])
        later = A.drive_time("birdsnest-meet", 39.914, 116.4105, "2026-12-13T14:30:00Z", opener=self.opener, now=NOW)
        self.assertEqual(later, {"status": "off", "reason": "later"})
        self.assertEqual(len(self.urls), 1)


if __name__ == "__main__":
    unittest.main()
