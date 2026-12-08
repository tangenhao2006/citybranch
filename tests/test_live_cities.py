"""Other-city live-data adapters replayed against recorded-shape responses."""
import io
import json
import os
import tempfile
import time
import unittest
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from unittest import mock
from zipfile import ZipFile
from zoneinfo import ZoneInfo

import future_cities as fc
from live_fixtures import FETCHED, NOW, fixture, http_error, install, timeout

LONDON = ZoneInfo("Europe/London")
HONG_KONG = ZoneInfo("Asia/Hong_Kong")
OPEN_METEO, MET = "api.open-meteo.com", "api.met.no"


def london_window(minute=20 * 60, day=date(2026, 12, 8)):
    begin = datetime.combine(day, datetime.min.time(), LONDON) + timedelta(minutes=minute)
    return begin, begin + timedelta(minutes=fc.HORIZON)


class ForecastFallbackTests(unittest.TestCase):
    def setUp(self):
        self.begin, _ = london_window()

    def test_open_meteo_full_window_is_used_without_asking_met_norway(self):
        fake = install(self, {OPEN_METEO: "open_meteo_london.json", MET: "met_no_london.json"})
        result = fc.get_forecast("london", self.begin, LONDON)
        self.assertEqual((result["status"], result["provider"], result["fetched"]), ("ok", "open-meteo", FETCHED))
        self.assertEqual([h["kind"] for h in result["hours"]], ["dry", "light", "rain", "dry"])
        self.assertEqual(result["hours"][0]["at"], "2026-12-08T20:00+00:00")
        self.assertEqual(result["kind"], "rain")
        self.assertEqual(fake.hits(MET), 0)

    def test_open_meteo_outage_falls_back_to_met_norway(self):
        for name, failure in (("http 503", http_error), ("timeout", timeout), ("html", b"<html>502</html>")):
            with self.subTest(name):
                install(self, {OPEN_METEO: failure, MET: "met_no_london.json"})
                with self.assertLogs(fc.log, "WARNING") as logs:
                    result = fc.get_forecast("london", self.begin, LONDON)
                self.assertEqual((result["status"], result["provider"]), ("ok", "met-no"))
                self.assertEqual([h["kind"] for h in result["hours"]], ["dry", "light", "rain", "flurries"])
                self.assertIn("london weather open-meteo", logs.output[0])

    def test_http_failures_log_the_status_code(self):
        install(self, {OPEN_METEO: http_error, MET: "met_no_london.json"})
        with self.assertLogs(fc.log, "WARNING") as logs:
            fc.get_forecast("london", self.begin, LONDON)
        self.assertEqual(logs.output, ["WARNING:future_cities:london weather open-meteo: HTTP 503"])

    def test_late_hours_from_open_meteo_are_completed_by_met_norway(self):
        install(self, {OPEN_METEO: "open_meteo_london_late.json", MET: "met_no_london.json"})
        result = fc.get_forecast("london", self.begin, LONDON)
        self.assertEqual((result["status"], result["provider"]), ("ok", "met-no"))

    def test_when_both_are_partial_the_longer_forecast_wins(self):
        met = json.loads(fixture("met_no_london.json"))
        met["properties"]["timeseries"] = met["properties"]["timeseries"][:4]  # 19–22 UTC: three hours in window.
        install(self, {OPEN_METEO: "open_meteo_london_late.json", MET: json.dumps(met).encode()})
        result = fc.get_forecast("london", self.begin, LONDON)
        self.assertEqual((result["status"], result["provider"], len(result["hours"])), ("partial", "met-no", 3))

    def test_a_partial_forecast_is_kept_when_the_fallback_fails(self):
        install(self, {OPEN_METEO: "open_meteo_london_late.json", MET: timeout})
        with self.assertLogs(fc.log, "WARNING"):
            result = fc.get_forecast("london", self.begin, LONDON)
        self.assertEqual((result["status"], result["provider"]), ("partial", "open-meteo"))
        self.assertEqual(result["hours"], [{"at": "2026-12-08T20:00+00:00", "kind": "dry", "rain": 0.0, "snow": 0.0}])

    def test_both_providers_down_is_unavailable(self):
        install(self, {OPEN_METEO: timeout, MET: http_error})
        with self.assertLogs(fc.log, "WARNING") as logs:
            self.assertEqual(fc.get_forecast("london", self.begin, LONDON), {"status": "unavailable", "hours": []})
        self.assertEqual(len(logs.output), 2)

    def test_dates_beyond_16_days_or_in_the_past_skip_the_network(self):
        fake = install(self, {})
        for begin in (NOW + timedelta(days=17), NOW - timedelta(days=2)):
            self.assertEqual(fc.get_forecast("london", begin, LONDON), {"status": "outside", "hours": []})
        self.assertEqual(fake.calls, [])

    def test_open_meteo_arrays_of_unequal_length_are_rejected(self):
        payload = json.loads(fixture("open_meteo_london.json"))
        payload["hourly"]["rain"].pop()
        install(self, {OPEN_METEO: json.dumps(payload).encode(), MET: "met_no_london.json"})
        with self.assertLogs(fc.log, "WARNING"):
            self.assertEqual(fc.get_forecast("london", self.begin, LONDON)["provider"], "met-no")


class LondonTransitTests(unittest.TestCase):
    TIMETABLE = "tfl_jubilee_outbound.json"

    def test_tfl_timetable_uses_the_weekday_schedule_and_named_destinations(self):
        install(self, {"jubilee": self.TIMETABLE, "metropolitan": self.TIMETABLE})
        result = fc.get_london(date(2026, 12, 8), 20 * 60, 24 * 60)  # A Tuesday.
        self.assertEqual((result["status"], result["fetched"]), ("regular", FETCHED))
        east = [(d["minute"], d["headsign"]) for d in result["departures"] if d["direction"] == "east"]
        # Regression: stationIntervals ids are strings and knownJourneys intervalId is a number.
        self.assertEqual(sorted(set(east)), [
            (1204, "Stratford Underground Station"), (1211, "North Greenwich Underground Station"),
            (1438, "Stratford Underground Station"),
        ])

    def test_after_midnight_window_reads_the_previous_days_late_trains(self):
        install(self, {"jubilee": self.TIMETABLE, "metropolitan": self.TIMETABLE})
        result = fc.get_london(date(2026, 12, 9), 0, 240)
        self.assertEqual({d["minute"] for d in result["departures"]}, {10})

    def test_friday_and_saturday_schedules_are_matched_by_name_prefix(self):
        install(self, {"jubilee": self.TIMETABLE, "metropolitan": self.TIMETABLE})
        friday = fc.get_london(date(2026, 12, 11), 20 * 60, 21 * 60)
        saturday = fc.get_london(date(2026, 12, 12), 20 * 60, 21 * 60)
        self.assertEqual({d["minute"] for d in friday["departures"]}, {1205})
        self.assertEqual({d["minute"] for d in saturday["departures"]}, {1206})

    def test_one_line_down_is_partial(self):
        install(self, {"jubilee": self.TIMETABLE, "metropolitan": http_error})
        result = fc.get_london(date(2026, 12, 8), 20 * 60, 24 * 60)
        self.assertEqual(result["status"], "partial")
        self.assertEqual(len(result["departures"]), 6)

    def test_destination_names_listed_under_stops_are_used(self):
        # Live TfL responses (Dec 2026) put Jubilee destinations under "stops", not "stations".
        data = json.loads(fixture(self.TIMETABLE))
        data["stops"], data["stations"] = data.pop("stations"), []
        install(self, {"jubilee": json.dumps(data).encode(), "metropolitan": self.TIMETABLE})
        result = fc.get_london(date(2026, 12, 8), 20 * 60, 24 * 60)
        self.assertNotIn("Jubilee", {d["headsign"] for d in result["departures"]})
        self.assertIn("Stratford Underground Station", {d["headsign"] for d in result["departures"]})

    def test_line_without_a_schedule_for_the_event_day_is_partial(self):
        # Live TfL Metropolitan timetables (Dec 2026) only carry "Saturdays and Public Holidays".
        data = json.loads(fixture(self.TIMETABLE))
        for route in data["timetable"]["routes"]:
            route["schedules"] = [dict(route["schedules"][-1], name="Saturdays and Public Holidays")]
        install(self, {"jubilee": self.TIMETABLE, "metropolitan": json.dumps(data).encode()})
        tuesday = fc.get_london(date(2026, 12, 8), 20 * 60, 24 * 60)
        self.assertEqual(tuesday["status"], "partial")
        self.assertEqual(len(tuesday["departures"]), 6)
        self.assertEqual(fc.get_london(date(2026, 12, 12), 20 * 60, 21 * 60)["status"], "regular")

    def test_schedule_names_map_to_weekdays(self):
        self.assertEqual(fc.schedule_days("Monday - Thursday"), {0, 1, 2, 3})
        self.assertEqual(fc.schedule_days("Monday - Friday"), {0, 1, 2, 3, 4})
        self.assertEqual(fc.schedule_days("Saturday (also Good Friday)"), {5})
        self.assertEqual(fc.schedule_days("Saturdays and Public Holidays"), {5})
        self.assertEqual(fc.schedule_days("Sunday"), {6})

    def test_all_lines_down_is_unavailable(self):
        install(self, {"jubilee": timeout, "metropolitan": b"{}"})
        self.assertEqual(fc.get_london(date(2026, 12, 8), 1200, 1440), {"status": "unavailable", "departures": []})

    def test_road_disruptions_near_wembley_are_clipped_to_the_window(self):
        install(self, {"Road/all/Disruption": "tfl_road_disruption.json"})
        result = fc.london_roads(*london_window())
        self.assertEqual(result["items"], [{
            "name": "[A406] North Circular Road (NW10) (Brent)", "description": "Lane closed for resurfacing.",
            "intervals": [["2026-12-08T20:00+00:00", "2026-12-09T00:00+00:00"]],
        }])

    def test_road_disruptions_require_a_json_array(self):
        install(self, {"Road/all/Disruption": b'{"$type": "ApiError", "message": "Too many requests"}'})
        with self.assertRaises(ValueError):
            fc.london_roads(*london_window())

    def test_road_disruptions_skip_entries_without_usable_geography(self):
        valid = json.loads(fixture("tfl_road_disruption.json"))[0]
        entries = ["invalid entry", dict(valid, geography="invalid geography"), valid]
        install(self, {"Road/all/Disruption": json.dumps(entries).encode()})
        result = fc.london_roads(*london_window())
        self.assertEqual(result["status"], "ok")
        self.assertEqual([item["name"] for item in result["items"]],
                         ["[A406] North Circular Road (NW10) (Brent)"])


class HongKongTransitTests(unittest.TestCase):
    def window(self, minute):
        begin = datetime(2026, 12, 9, tzinfo=HONG_KONG) + timedelta(minutes=minute)
        return begin, begin + timedelta(minutes=fc.HORIZON)

    def test_live_arrivals_keep_valid_trains_inside_the_window(self):
        install(self, {"getSchedule": "mtr_tml_suw.json"})  # Now is 04:00 in Hong Kong.
        result = fc.get_mtr_arrivals(*self.window(4 * 60), HONG_KONG)
        self.assertEqual(result["status"], "partial")
        self.assertEqual([(d["minute"], d["direction"], d["headsign"]) for d in result["departures"]],
                         [(243, "east", "WKS"), (247, "west", "TUM"), (320, "east", "WKS")])

    def test_delay_notice_is_unavailable(self):
        install(self, {"getSchedule": "mtr_tml_suw_delayed.json"})
        self.assertEqual(fc.get_mtr_arrivals(*self.window(4 * 60), HONG_KONG),
                         {"status": "unavailable", "departures": []})

    def test_malformed_mtr_arrivals_preserve_valid_live_trains(self):
        payload = json.loads(fixture("mtr_tml_suw.json"))
        times = payload["data"]["TML-SUW"]
        times["UP"] = {"message": "Unavailable"}
        times["DOWN"].insert(0, "invalid arrival")
        install(self, {"getSchedule": json.dumps(payload).encode()})
        begin, end = self.window(4 * 60)
        result = fc.get_hongkong(begin, end, HONG_KONG, 4 * 60)
        self.assertEqual(result["status"], "headway")
        self.assertEqual([train["minute"] for train in result["live"]], [247])

    def test_windows_more_than_an_hour_ahead_skip_the_live_feed(self):
        fake = install(self, {"getSchedule": "mtr_tml_suw.json"})
        self.assertEqual(fc.get_mtr_arrivals(*self.window(6 * 60), HONG_KONG)["status"], "outside")
        self.assertEqual(fake.calls, [])

    def test_headway_timetable_survives_a_live_feed_outage(self):
        install(self, {"getSchedule": timeout})
        begin, end = self.window(4 * 60)
        result = fc.get_hongkong(begin, end, HONG_KONG, 4 * 60)
        self.assertEqual((result["status"], result["live"]), ("headway", []))
        self.assertEqual(result["departures"][0], {"minute": 370, "direction": "east", "headsign": "Tuen Ma Line"})


class CityWindowTests(unittest.TestCase):
    def test_london_window_merges_all_three_sources(self):
        install(self, {OPEN_METEO: "open_meteo_london.json", "Line/": "tfl_jubilee_outbound.json",
                       "Road/all/Disruption": "tfl_road_disruption.json"})
        result = fc.get_city_window("london", date(2026, 12, 8), 20 * 60)
        self.assertEqual([result[key]["status"] for key in ("rail", "roads", "weather")], ["regular", "ok", "ok"])

    def test_tfl_road_error_object_only_degrades_roads(self):
        install(self, {OPEN_METEO: "open_meteo_london.json", "Line/": "tfl_jubilee_outbound.json",
                       "Road/all/Disruption": b'{"$type": "ApiError", "message": "Too many requests"}'})
        result = fc.get_city_window("london", date(2026, 12, 8), 20 * 60)
        self.assertEqual(result["roads"], {"status": "unavailable"})
        self.assertEqual((result["rail"]["status"], result["weather"]["status"]), ("regular", "ok"))

    def test_malformed_tfl_road_coordinates_degrade_roads(self):
        restriction = json.loads(fixture("tfl_road_disruption.json"))[0]
        for coordinates in (["west", 51.552], [-0.27], [10**400, 51.552]):
            with self.subTest(coordinates=coordinates):
                restriction["geography"]["coordinates"] = coordinates
                install(self, {"Road/all/Disruption": json.dumps([restriction]).encode()})
                result = fc.get_city_window("london", date(2026, 12, 8), 20 * 60)
                self.assertEqual(result["roads"], {"status": "unavailable"})

    def test_every_source_failing_still_returns_a_complete_shape(self):
        install(self, {})
        with self.assertLogs(fc.log, "WARNING"):
            result = fc.get_city_window("london", date(2026, 12, 8), 20 * 60)
        self.assertEqual(result["rail"], {"status": "unavailable", "departures": []})
        self.assertEqual(result["roads"], {"status": "unavailable"})
        self.assertEqual(result["weather"], {"status": "unavailable", "hours": []})

    def test_cities_without_road_feeds_report_roads_unavailable(self):
        install(self, {OPEN_METEO: "open_meteo_london.json"})
        result = fc.get_city_window("shanghai", date(2026, 12, 8), 20 * 60)
        self.assertEqual(result["roads"], {"status": "unavailable"})
        self.assertEqual(result["rail"], {"status": "unavailable", "departures": []})

    def test_clock_change_window_is_rejected(self):
        with self.assertRaises(ValueError):
            fc.get_city_window("newyork", date(2026, 11, 1), 0)


def paris_feed():
    archive = io.BytesIO()
    with ZipFile(archive, "w") as feed:
        feed.writestr("calendar_dates.txt", "service_id,date,exception_type\ns,20261208,1\n")
        feed.writestr("routes.txt", "route_id,route_type\nr,1\n")
        feed.writestr("trips.txt", "route_id,service_id,trip_id,direction_id,trip_headsign\nr,s,t,0,Paris\n")
        feed.writestr("stops.txt", "stop_id,stop_name,parent_station\nIDFM:72285,Porte de Paris,\nplat,Quai,IDFM:72285\nnext,Next,\n")
        feed.writestr("stop_times.txt", "trip_id,departure_time,stop_sequence,stop_id,pickup_type\nt,22:10:00,1,plat,0\nt,22:14:00,2,next,0\n")
    return archive.getvalue()


class ParisFeedTests(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.directory = Path(temporary.name)
        self.feed = self.directory / "paris-station.zip"
        self.threads = []
        for name, value in (("PARIS_FEED", self.feed), ("paris_refresh_attempt", None),
                            ("Thread", lambda **kwargs: self.threads.append(kwargs) or mock.Mock())):
            patcher = mock.patch.object(fc, name, value)
            patcher.start()
            self.addCleanup(patcher.stop)

    def test_missing_feed_reports_updating_and_starts_one_refresh(self):
        self.assertEqual(fc.get_gtfs("paris", date(2026, 12, 8), 1320, 1440), {"status": "updating", "departures": []})
        self.assertEqual(fc.get_gtfs("paris", date(2026, 12, 8), 1320, 1440)["status"], "updating")
        self.assertEqual(len(self.threads), 1, "A failed or running refresh is retried at most hourly")
        self.assertTrue(self.threads[0]["daemon"])

    def test_fresh_feed_is_served_without_a_refresh(self):
        self.feed.write_bytes(paris_feed())
        result = fc.get_gtfs("paris", date(2026, 12, 8), 1320, 1440)
        self.assertEqual([(d["minute"], d["direction"]) for d in result["departures"]], [(1330, "east")])
        self.assertEqual(self.threads, [])

    def test_stale_feed_is_still_served_while_refreshing(self):
        self.feed.write_bytes(paris_feed())
        old = time.time() - 2 * 86400
        os.utime(self.feed, (old, old))
        result = fc.get_gtfs("paris", date(2026, 12, 8), 1320, 1440)
        self.assertEqual(len(result["departures"]), 1)
        self.assertEqual(result["fetched"], datetime.fromtimestamp(old, timezone.utc).isoformat(timespec="minutes"))
        self.assertEqual(len(self.threads), 1)

    def test_refresh_streams_to_disk_with_a_size_cap(self):
        def curl(args, stdout, check):
            stdout.write(paris_feed())
            self.args = args

        with mock.patch.object(fc, "run", curl):
            fc.refresh_paris_feed(self.feed)
        self.assertEqual(self.args[self.args.index("--max-filesize") + 1], "190000000")
        self.assertIn("--max-time", self.args)
        self.assertEqual(sorted(p.name for p in self.directory.iterdir()), ["paris-station.zip"])
        with ZipFile(self.feed) as feed:
            self.assertIn("stop_times.txt", feed.namelist())

    def test_failed_refresh_keeps_the_previous_feed_and_leaves_no_temp_files(self):
        self.feed.write_bytes(b"previous")
        for body in (b"<html>quota exceeded</html>", b""):
            with self.subTest(body=body):
                with mock.patch.object(fc, "run", lambda args, stdout, check: stdout.write(body)):
                    with self.assertRaises(Exception):
                        fc.refresh_paris_feed(self.feed)
                self.assertEqual(self.feed.read_bytes(), b"previous")
                self.assertEqual([p.name for p in self.directory.iterdir()], ["paris-station.zip"])

    def test_station_windows_are_a_bounded_cache(self):
        self.assertEqual(fc.station_window.cache_info().maxsize, 36)


if __name__ == "__main__":
    unittest.main()
