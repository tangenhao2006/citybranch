"""The static Future events data must match what the server answers for the same window."""
import json
import sys
import tempfile
import unittest
from datetime import date, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

import build_static_data  # noqa: E402
import future_cities as fc  # noqa: E402
import future_toronto as ft  # noqa: E402
from live_fixtures import NOW, install  # noqa: E402

RECORDED = Path(__file__).resolve().parent / "fixtures" / "recorded"
FEEDS = {
    # recorded file: (station names, route types, stop ids, days around the feed's ends)
    "gtfs_go_exhibition.zip": (("Exhibition GO",), ("2",), (), [date(2026, 12, 2), date(2026, 12, 3), date(2026, 12, 5),
                                                                 date(2026, 12, 6), date(2026, 12, 8), date(2027, 1, 1),
                                                                 date(2027, 1, 2), date(2027, 1, 3)]),
    "gtfs_newyork_mets.zip": (*fc.GTFS["newyork"][1:], [date(2026, 12, 8), date(2026, 12, 12)]),
    "gtfs_tokyo_kokuritsu.zip": (*fc.GTFS["tokyo"][1:], [date(2026, 12, 8), date(2027, 3, 12)]),
    "gtfs_losangeles_expo_park.zip": (*fc.GTFS["losangeles"][1:], [date(2026, 12, 4), date(2026, 12, 5)]),
    "gtfs_paris_porte_de_paris.zip": (*fc.GTFS["paris"][1:], [date(2026, 12, 6), date(2026, 12, 27)]),
}


class SliceTests(unittest.TestCase):
    def test_a_window_cut_from_the_whole_day_equals_reading_that_window(self):
        for name, (names, types, stops, days) in FEEDS.items():
            path = RECORDED / name
            if not path.exists():
                continue
            body = path.read_bytes()
            for day in days:
                try:
                    whole = ft.parse_gtfs(body, day, 0, ft.DAY_SPAN, names, types, stops)
                except ValueError:
                    continue
                for start in range(0, 1440, 75):
                    end = start + ft.HORIZON
                    with self.subTest(feed=name, day=day, start=start):
                        self.assertEqual(ft.slice_gtfs(whole, day, start, end),
                                         ft.parse_gtfs(body, day, start, end, names, types, stops))

    def test_a_day_without_trains_is_still_marked_suspended(self):
        whole = {"status": "ok", "first": "2026-12-01", "last": "2026-12-31", "version": "v",
                 "departures": [], "dayTrains": 0}
        self.assertTrue(ft.slice_gtfs(whole, date(2026, 12, 5), 1320, 1560)["suspended"])
        whole["departures"] = [{"minute": 1500}]
        cut = ft.slice_gtfs(whole, date(2026, 12, 5), 1320, 1560)
        self.assertNotIn("suspended", cut)
        self.assertEqual(cut["departures"], [{"minute": 1500}])


class BuildTests(unittest.TestCase):
    def setUp(self):
        install(self, {
            "GO-GTFS": (RECORDED / "gtfs_go_exhibition.zip").read_bytes(),
            "citypageweather": "eccc_toronto.json",
            "road_restrictions": "toronto_road_restrictions.json",
            "explace": "explace_upcoming_events.html",
            "Line/jubilee/Timetable": "tfl_jubilee_outbound.json",
            "Road/all/Disruption": "tfl_road_disruption.json",
            "api.open-meteo.com": "open_meteo_london.json",
            "api.met.no": "met_no_london.json",
            "getSchedule": "mtr_tml_suw.json",
        })
        fc.station_window.cache_clear()
        self.out = Path(tempfile.mkdtemp())

    def read(self, *parts):
        return json.loads(self.out.joinpath(*parts).read_text())

    def test_every_file_is_the_server_answer_for_that_window(self):
        starts = range(19 * 60, 22 * 60 + 1, 90)
        summary = build_static_data.build(self.out, ("toronto", "london", "hongkong"), 2, starts)
        today = NOW.astimezone(ft.TORONTO).date()
        self.assertEqual(summary["cities"]["toronto"]["files"], 2 * len(starts))
        for day in (today, today + timedelta(days=1)):
            for start in starts:
                with self.subTest(day=day, start=start):
                    saved = self.read("windows", "toronto", day.isoformat(), f"{start}.json")
                    self.assertEqual(saved.pop("generated"), summary["generated"])
                    self.assertEqual(saved, ft.get_window(day, start))
                    saved = self.read("windows", "london", day.isoformat(), f"{start}.json")
                    saved.pop("generated")
                    self.assertEqual(saved, fc.get_city_window("london", day, start))
        hongkong_day = NOW.astimezone(build_static_data.zone_of("hongkong")).date()
        hongkong = self.read("windows", "hongkong", hongkong_day.isoformat(), f"{starts[0]}.json")
        self.assertEqual(hongkong["rail"]["status"], "headway")
        self.assertNotIn("live", hongkong["rail"], "live arrivals would be stale in a static file")
        self.assertEqual(self.read("toronto-events.json")["status"], "ok")
        self.assertEqual(self.read("manifest.json")["starts"], [starts[0], starts[-1], starts.step])

    def test_a_window_across_a_clock_change_is_saved_as_one(self):
        # 2027-03-14 02:00 is the Toronto spring-forward; a window from 00:00 crosses it.
        from unittest import mock
        with mock.patch.object(ft, "now", lambda: NOW.replace(year=2027, month=3, day=13)):
            build_static_data.build(self.out, ("toronto",), 2, range(0, 1, 15))
        self.assertEqual(self.read("windows", "toronto", "2027-03-14", "0.json")["clockChange"], True)


if __name__ == "__main__":
    unittest.main()
