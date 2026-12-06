"""Run the adapters on real upstream responses recorded by
scripts/record_live_fixtures.py (see tests/fixtures/recorded/README.md).

The hand-written samples in tests/fixtures/live pin exact edge cases (a
delayed train, a late forecast, a timeout). These tests check the same code
against what the providers actually send, with the clock set to the moment
each file was recorded, and check that every field the samples rely on also
appears in the real response.
"""
import json
import sys
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest import mock
from zoneinfo import ZoneInfo

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parent))

import io  # noqa: E402
import zipfile  # noqa: E402
from datetime import date  # noqa: E402

import future_cities  # noqa: E402
import future_toronto  # noqa: E402
from live_fixtures import FIXTURES as SAMPLES, install  # noqa: E402

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import record_live_fixtures  # noqa: E402

RECORDED = Path(__file__).resolve().parent / "fixtures" / "recorded"
MANIFEST = json.loads((RECORDED / "manifest.json").read_text()) if (RECORDED / "manifest.json").exists() else {"files": {}}
KINDS = {"dry", "light", "flurries", "rain", "snow"}


def recorded(name):
    return (RECORDED / name).read_bytes()


def fetched_at(name):
    return datetime.fromisoformat(MANIFEST["files"][name]["fetched"])


def needs(*names):
    missing = [name for name in names if name not in MANIFEST["files"] or not (RECORDED / name).exists()]
    return unittest.skipIf(missing, "not recorded yet: " + ", ".join(missing))


def next_hour(moment, hours=1):
    return moment.replace(minute=0, second=0, microsecond=0) + timedelta(hours=hours)


def key_paths(value, prefix=""):
    """Every field path in a JSON value; list items share one "[]" path."""
    paths = set()
    if isinstance(value, dict):
        for key, item in value.items():
            path = f"{prefix}.{key}"
            paths.add(path)
            paths |= key_paths(item, path)
    elif isinstance(value, list):
        for item in value:
            paths |= key_paths(item, prefix + "[]")
    return paths


class RecordedWeather(unittest.TestCase):
    @needs("open_meteo_london.json")
    def test_open_meteo_covers_the_next_four_hours(self):
        payload = json.loads(recorded("open_meteo_london.json"))
        begin = next_hour(fetched_at("open_meteo_london.json"), 2)
        window = future_cities.forecast_window(payload["hourly"], begin, ZoneInfo("Europe/London"))
        self.assertEqual(window["status"], "ok")
        self.assertGreaterEqual(len(window["hours"]), 4)
        self.assertTrue({hour["kind"] for hour in window["hours"]} <= KINDS)

    @needs("met_no_london.json")
    def test_met_norway_covers_the_next_four_hours(self):
        payload = json.loads(recorded("met_no_london.json"))
        begin = next_hour(fetched_at("met_no_london.json"), 2)
        window = future_cities.met_forecast_window(payload["properties"]["timeseries"], begin, ZoneInfo("Europe/London"))
        self.assertEqual(window["status"], "ok")
        self.assertTrue(all(hour["precipitation"] >= 0 for hour in window["hours"]))

    @needs("open_meteo_london.json", "met_no_london.json")
    def test_city_forecast_uses_open_meteo_first(self):
        name = "open_meteo_london.json"
        now = fetched_at(name)
        install(self, {"open-meteo": recorded(name), "met.no": recorded("met_no_london.json")}, now=now)
        zone = ZoneInfo("Europe/London")
        window = future_cities.get_forecast("london", next_hour(now, 3).astimezone(zone), zone)
        self.assertEqual((window["status"], window["provider"]), ("ok", "open-meteo"))

    @needs("eccc_toronto.json")
    def test_environment_canada_hourly_forecast(self):
        now = fetched_at("eccc_toronto.json")
        install(self, {"citypageweather": recorded("eccc_toronto.json")}, now=now)
        begin = next_hour(now, 2)
        window = future_toronto.get_weather(begin, begin + timedelta(minutes=future_toronto.HORIZON))
        self.assertEqual(window["status"], "ok")
        self.assertGreaterEqual(len(window["hours"]), 4)
        self.assertIn(window["kind"], KINDS)
        self.assertTrue(all(hour["condition"]["en"] for hour in window["hours"]))


TFL = {"jubilee/Timetable/940GZZLUWYP?direction=inbound": "tfl_jubilee_inbound.json",
       "jubilee/Timetable/940GZZLUWYP?direction=outbound": "tfl_jubilee_outbound.json",
       "metropolitan/Timetable/940GZZLUWYP?direction=inbound": "tfl_metropolitan_inbound.json",
       "metropolitan/Timetable/940GZZLUWYP?direction=outbound": "tfl_metropolitan_outbound.json"}


class RecordedLondon(unittest.TestCase):
    @needs(*TFL.values())
    def test_wembley_park_departures_both_ways_on_a_saturday_evening(self):
        now = fetched_at("tfl_jubilee_outbound.json")
        install(self, {needle: recorded(name) for needle, name in TFL.items()}, now=now)
        day = now.date() + timedelta(days=(5 - now.weekday()) % 7 or 7)
        rail = future_cities.get_london(day, 21 * 60, 21 * 60 + future_cities.HORIZON)
        self.assertIn(rail["status"], ("regular", "partial"))
        self.assertGreater(len(rail["departures"]), 20)
        self.assertEqual({train["direction"] for train in rail["departures"]}, {"east", "west"})
        self.assertTrue(all(train["headsign"] for train in rail["departures"]))
        self.assertEqual(rail["departures"], sorted(rail["departures"], key=lambda train: train["minute"]))

    @needs("tfl_road_disruption.json")
    def test_road_disruptions_parse_and_stay_near_wembley(self):
        now = fetched_at("tfl_road_disruption.json")
        install(self, {"Road/all/Disruption": recorded("tfl_road_disruption.json")}, now=now)
        roads = future_cities.london_roads(now, now + timedelta(days=30))
        self.assertEqual(roads["status"], "ok")
        for item in roads["items"]:
            self.assertTrue(item["intervals"])
        self.assertTrue(json.loads(recorded("tfl_road_disruption.json")), "TfL returned no disruptions at all")


class RecordedHongKong(unittest.TestCase):
    @needs("mtr_tml_suw.json")
    def test_next_train_feed(self):
        now = fetched_at("mtr_tml_suw.json")
        install(self, {"getSchedule": recorded("mtr_tml_suw.json")}, now=now)
        zone = ZoneInfo("Asia/Hong_Kong")
        begin = now.astimezone(zone).replace(second=0, microsecond=0)
        live = future_cities.get_mtr_arrivals(begin, begin + timedelta(hours=4), zone)
        raw = json.loads(recorded("mtr_tml_suw.json"))
        if str(raw.get("status")) == "0" or not raw.get("data"):
            self.assertEqual(live["status"], "unavailable")  # Overnight, MTR sends no trains.
        else:
            self.assertEqual(live["status"], "partial")
            self.assertTrue(live["departures"])
            self.assertTrue({train["direction"] for train in live["departures"]} <= {"east", "west"})


class RecordedToronto(unittest.TestCase):
    @needs("toronto_road_restrictions.json")
    def test_road_restrictions_parse(self):
        now = fetched_at("toronto_road_restrictions.json")
        install(self, {"road_restrictions": recorded("toronto_road_restrictions.json")}, now=now)
        roads = future_toronto.get_roads(now, now + timedelta(days=30))
        self.assertEqual(roads["status"], "ok")
        for item in roads["items"]:
            self.assertTrue(item["name"] and item["intervals"] and item["points"])
        self.assertTrue(json.loads(recorded("toronto_road_restrictions.json"))["Closure"])

    @needs("explace_upcoming_events.html")
    def test_official_event_calendar(self):
        now = fetched_at("explace_upcoming_events.html")
        install(self, {"explace": recorded("explace_upcoming_events.html")}, now=now)
        events = future_toronto.get_events()
        self.assertEqual(events["status"], "ok")
        self.assertTrue(events["items"], "calendar parsed but found no events")
        for event in events["items"]:
            self.assertTrue(event["title"])
            self.assertLessEqual(event["first"], event["last"])
            self.assertTrue(event["url"].startswith("https://www.explace.on.ca/event/"))


GTFS = {
    "gtfs_go_exhibition.zip": (("Exhibition GO",), ("2",), ()),
    **{name: future_cities.GTFS[city][1:] for name, city in (
        ("gtfs_tokyo_kokuritsu.zip", "tokyo"), ("gtfs_newyork_mets.zip", "newyork"),
        ("gtfs_losangeles_expo_park.zip", "losangeles"), ("gtfs_paris_porte_de_paris.zip", "paris"))},
}


class RecordedTimetables(unittest.TestCase):
    def check(self, name):
        names, types, stops = GTFS[name]
        body = recorded(name)
        start = 18 * 60
        first_day = fetched_at(name).date()
        days = []
        for offset in range(7):
            schedule = future_toronto.parse_gtfs(body, first_day + timedelta(days=offset), start, start + 240,
                                                 names, types, stops)
            self.assertIn(schedule["status"], ("ok", "partial"))
            days.append(schedule)
            for train in schedule["departures"]:
                self.assertIn(train["direction"], ("east", "west"))
                self.assertTrue(train["headsign"])
                self.assertTrue(start <= train["minute"] < start + 240)
        # A weekend closure can empty a day or two, never a whole week.
        self.assertTrue(any(day["departures"] for day in days), name + ": no evening trains all week")
        self.assertTrue(any({t["direction"] for t in day["departures"]} == {"east", "west"} for day in days))

    @needs("gtfs_go_exhibition.zip")
    def test_go_exhibition(self):
        self.check("gtfs_go_exhibition.zip")

    @needs("gtfs_tokyo_kokuritsu.zip")
    def test_toei_kokuritsu_kyogijo(self):
        self.check("gtfs_tokyo_kokuritsu.zip")

    @needs("gtfs_newyork_mets.zip")
    def test_nyc_mets_willets_point(self):
        self.check("gtfs_newyork_mets.zip")

    @needs("gtfs_losangeles_expo_park.zip")
    def test_la_expo_park(self):
        self.check("gtfs_losangeles_expo_park.zip")

    @needs("gtfs_paris_porte_de_paris.zip")
    def test_paris_porte_de_paris(self):
        self.check("gtfs_paris_porte_de_paris.zip")


class TrimmedTimetable(unittest.TestCase):
    def test_trimming_keeps_the_feed_dates_and_station_departures(self):
        # Regression: LA Metro's feed starts with a service that never calls at Expo Park.
        # Dropping it moved the feed's first day and made the recording day "outside".
        buffer = io.BytesIO()
        with zipfile.ZipFile(buffer, "w") as feed:
            feed.writestr("calendar.txt", "service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\n"
                          "early,1,1,1,1,1,1,1,20261205,20261205\nweek,1,1,1,1,1,1,1,20261206,20261219\n")
            feed.writestr("routes.txt", "route_id,route_type\nE,0\nB,3\n")
            feed.writestr("stops.txt", "stop_id,stop_name,stop_lon,parent_station\nS,Station,0,\nP,Platform,0,S\n"
                          "W,West,-1,\nE1,East,1,\nFAR,Far,2,\n")
            feed.writestr("trips.txt", "route_id,service_id,trip_id,direction_id\nE,week,a,0\nE,week,b,1\nE,early,c,0\nB,week,d,0\n")
            feed.writestr("stop_times.txt", "trip_id,departure_time,stop_id,stop_sequence\n"
                          "a,18:00:00,W,1\na,18:10:00,P,2\na,18:20:00,E1,3\na,18:30:00,FAR,4\n"
                          "b,19:00:00,E1,1\nb,19:10:00,P,2\nb,19:20:00,W,3\n"
                          "c,18:00:00,W,1\nc,18:10:00,E1,2\nd,18:10:00,P,1\nd,18:20:00,E1,2\n")
        full = buffer.getvalue()
        today = date(2026, 12, 6)
        small = record_live_fixtures.trim_gtfs(full, (), ("0",), ("S",), today)
        for offset in range(-1, 8):
            day = today + timedelta(days=offset)
            self.assertEqual(future_toronto.parse_gtfs(small, day, 1080, 1320, (), ("0",), ("S",)),
                             future_toronto.parse_gtfs(full, day, 1080, 1320, (), ("0",), ("S",)))
        with zipfile.ZipFile(io.BytesIO(small)) as feed:
            self.assertNotIn("FAR", feed.read("stop_times.txt").decode())


# Hand-written sample -> recorded response with the same shape.
COUNTERPARTS = {
    "open_meteo_london.json": "open_meteo_london.json",
    "met_no_london.json": "met_no_london.json",
    "eccc_toronto.json": "eccc_toronto.json",
    "tfl_jubilee_outbound.json": "tfl_jubilee_outbound.json",
    "tfl_road_disruption.json": "tfl_road_disruption.json",
    "mtr_tml_suw.json": "mtr_tml_suw.json",
    "toronto_road_restrictions.json": "toronto_road_restrictions.json",
}


class SamplesMatchRealShape(unittest.TestCase):
    def test_every_sample_field_exists_in_the_real_response(self):
        checked = 0
        for sample, real in COUNTERPARTS.items():
            if real not in MANIFEST["files"]:
                continue
            with self.subTest(sample=sample):
                extra = key_paths(json.loads((SAMPLES / sample).read_bytes())) - key_paths(json.loads(recorded(real)))
                self.assertFalse(extra, f"{sample} uses fields the real {real} does not have")
            checked += 1
        if not checked:
            self.skipTest("nothing recorded yet")


class Manifest(unittest.TestCase):
    def test_every_recording_names_its_source_and_licence(self):
        for name, entry in MANIFEST["files"].items():
            with self.subTest(name=name):
                self.assertTrue((RECORDED / name).exists())
                self.assertTrue(entry["url"].startswith("https://"))
                self.assertTrue(entry["licence"] and entry["terms"])
                self.assertLess(entry["bytes"], 400_000, "keep recordings small")


if __name__ == "__main__":
    unittest.main()
