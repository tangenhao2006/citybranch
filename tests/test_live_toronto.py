"""Toronto live-data adapters replayed against recorded-shape responses."""
import subprocess
import unittest
from datetime import date, datetime, timedelta
from unittest import mock
from urllib.error import URLError

import future_toronto as ft
from live_fixtures import NOW, FETCHED, fixture, http_error, install, timeout


def window(day, minute):
    begin = datetime.combine(day, datetime.min.time(), ft.TORONTO) + timedelta(minutes=minute)
    return begin, begin + timedelta(minutes=ft.HORIZON)


EVENING = window(date(2026, 12, 8), 19 * 60)  # 19:00–23:00 EST, 00:00–04:00 UTC.


class TorontoWeatherTests(unittest.TestCase):
    def test_full_forecast_covers_the_window_and_reports_the_worst_hour(self):
        install(self, {"citypageweather": "eccc_toronto.json"})
        result = ft.get_weather(*EVENING)
        self.assertEqual(result["status"], "ok")
        self.assertEqual(result["fetched"], FETCHED)
        self.assertEqual(result["issued"], "2026-12-08T20:00:00Z")
        self.assertEqual([h["at"] for h in result["hours"]],
                         ["2026-12-08T19:00-05:00", "2026-12-08T20:00-05:00",
                          "2026-12-08T21:00-05:00", "2026-12-08T22:00-05:00"])
        self.assertEqual([h["kind"] for h in result["hours"]], ["dry", "light", "light", "flurries"])
        self.assertEqual(result["kind"], "flurries")

    def test_forecast_that_ends_inside_the_window_is_partial(self):
        install(self, {"citypageweather": "eccc_toronto.json"})
        result = ft.get_weather(*window(date(2026, 12, 8), 21 * 60))
        self.assertEqual(result["status"], "partial")
        self.assertEqual(len(result["hours"]), 3)
        self.assertEqual(result["kind"], "snow")

    def test_window_beyond_the_26_hour_forecast_is_outside_without_a_request(self):
        fake = install(self, {"citypageweather": "eccc_toronto.json"})
        self.assertEqual(ft.get_weather(*window(date(2026, 12, 10), 19 * 60)),
                         {"status": "outside", "hours": []})
        self.assertEqual(fake.calls, [])

    def test_forecast_that_has_already_passed_is_outside(self):
        install(self, {"citypageweather": "eccc_toronto.json"})
        result = ft.get_weather(*window(date(2026, 12, 8), 6 * 60))
        self.assertEqual((result["status"], result["hours"]), ("outside", []))
        self.assertEqual(result["fetched"], FETCHED)

    def test_slow_failed_or_reshaped_feed_degrades_to_unavailable(self):
        for name, value in (("timeout", timeout), ("http 503", http_error),
                            ("reshaped", b'{"properties": {}}'), ("not json", b"<html>maintenance</html>")):
            with self.subTest(name):
                install(self, {"citypageweather": value})
                self.assertEqual(ft.protect(ft.get_weather, *EVENING), {"status": "unavailable"})


class TorontoRoadTests(unittest.TestCase):
    def test_keeps_only_active_nearby_closures_and_skips_broken_rows(self):
        install(self, {"road_restrictions": "toronto_road_restrictions.json"})
        result = ft.get_roads(*EVENING)
        self.assertEqual(result["status"], "ok")
        self.assertEqual(result["items"], [{
            "name": "Lake Shore Blvd W", "description": "Lane closure for event load-out",
            "closed": True, "planned": True,
            "intervals": [["2026-12-08T19:00-05:00", "2026-12-08T23:00-05:00"]],
            "points": [[-79.42, 43.634], [-79.415, 43.635]],
        }])

    def test_daytime_schedule_appears_only_in_its_hours(self):
        install(self, {"road_restrictions": "toronto_road_restrictions.json"})
        items = ft.get_roads(*window(date(2026, 12, 8), 10 * 60))["items"]
        self.assertEqual([item["name"] for item in items], ["Lake Shore Blvd W", "Dufferin St"])
        self.assertEqual(items[1]["intervals"], [["2026-12-08T10:00-05:00", "2026-12-08T14:00-05:00"]])
        self.assertFalse(items[1]["closed"])


class TorontoWindowTests(unittest.TestCase):
    def test_a_failed_source_does_not_hide_the_other_two(self):
        fake = install(self, {"citypageweather": "eccc_toronto.json",
                              "road_restrictions": "toronto_road_restrictions.json",
                              "GO-GTFS": timeout})
        result = ft.get_window(date(2026, 12, 8), 19 * 60)
        self.assertEqual(result["rail"], {"status": "unavailable"})
        self.assertEqual(result["roads"]["status"], "ok")
        self.assertEqual(result["weather"]["status"], "ok")
        self.assertEqual((result["date"], result["start"], result["horizon"]), ("2026-12-08", 1140, 240))
        self.assertEqual(fake.hits("GO-GTFS"), 1)

    def test_every_source_missing_still_returns_a_complete_shape(self):
        install(self, {})
        result = ft.get_window(date(2026, 12, 8), 19 * 60)
        for key in ("rail", "roads", "weather"):
            self.assertEqual(result[key], {"status": "unavailable"})

    def test_clock_change_window_is_rejected_before_any_request(self):
        fake = install(self, {})
        with self.assertRaises(ValueError):
            ft.get_window(date(2026, 11, 1), 0)
        self.assertEqual(fake.calls, [])

    def test_corrupt_gtfs_archive_is_unavailable(self):
        install(self, {"GO-GTFS": b"PK\x03\x04 truncated"})
        self.assertEqual(ft.protect(ft.get_rail, date(2026, 12, 8), 1140, 1380), {"status": "unavailable"})


class GoFeedCacheTests(unittest.TestCase):
    def test_a_failed_refresh_keeps_the_last_feed_and_waits_before_retrying(self):
        from test_future_toronto import gtfs
        feed = gtfs()
        install(self, {"GO-GTFS": feed})
        first = ft.get_rail(date(2026, 12, 5), 23*60, 25*60)
        self.assertNotIn("stale", first)
        self.assertEqual(len(first["departures"]), 2)
        fake = install(self, {"GO-GTFS": timeout})
        ft.GO_FEED.update(fetched=FETCHED, body=feed, bucket=0, failed=0.0)  # an hour-old copy
        stale = ft.get_rail(date(2026, 12, 5), 23*60, 25*60)
        self.assertTrue(stale["stale"])
        self.assertEqual(stale["departures"], first["departures"])
        ft.get_rail(date(2026, 12, 5), 23*60, 25*60)
        self.assertEqual(fake.hits("GO-GTFS"), 1)

    def test_the_archive_is_not_held_in_the_shared_cache(self):
        with mock.patch.object(ft, "download", return_value=b"zip") as download:
            ft.source(ft.GO, 3600, timeout=60)
            ft.source(ft.GO, 3600, timeout=60)
        self.assertEqual(download.call_count, 2)


class TorontoEventTests(unittest.TestCase):
    def test_calendar_keeps_current_events_and_wraps_year_end(self):
        install(self, {"explace": "explace_upcoming_events.html"})
        result = ft.get_events()
        self.assertEqual(result["items"], [
            {"title": "One of a Kind Show & Sale", "first": "2026-12-03", "last": "2026-12-09",
             "url": "https://www.explace.on.ca/event/one-of-a-kind/"},
            {"title": "New Year Run", "first": "2026-12-30", "last": "2027-01-02",
             "url": "https://www.explace.on.ca/event/new-year-run/"},
        ])

    def test_calendar_redesign_is_reported_not_returned_empty(self):
        install(self, {"explace": b"<html><div class='event-tile'>New layout</div></html>"})
        self.assertEqual(ft.protect(ft.get_events), {"status": "unavailable"})


class Response:
    def __init__(self, body):
        self.body, self.requested = body, []

    def read(self, size=-1):
        self.requested.append(size)
        return self.body if size < 0 else self.body[:size]

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False


class DownloadLimitTests(unittest.TestCase):
    def setUp(self):
        ft.cached.cache_clear()
        self.addCleanup(ft.cached.cache_clear)

    def test_reads_at_most_one_byte_past_the_limit_then_refuses(self):
        response = Response(b"x" * 5000)
        with mock.patch.object(ft, "urlopen", return_value=response):
            with self.assertRaisesRegex(ValueError, "size limit"):
                ft.download("https://example.test/feed", limit=1000)
        self.assertEqual(response.requested, [1001])

    def test_body_at_the_limit_is_accepted(self):
        with mock.patch.object(ft, "urlopen", return_value=Response(b"x" * 1000)):
            self.assertEqual(len(ft.download("https://example.test/feed", limit=1000)), 1000)

    def test_curl_fallback_carries_the_same_size_and_time_limits(self):
        completed = subprocess.CompletedProcess([], 0, stdout=b"{}")
        with mock.patch.object(ft, "urlopen", side_effect=URLError("certificate verify failed")), \
             mock.patch.object(ft.subprocess, "run", return_value=completed) as run:
            self.assertEqual(ft.download("https://example.test/feed", limit=1000, timeout=6), b"{}")
        args = run.call_args.args[0]
        self.assertEqual(args[args.index("--max-filesize") + 1], "1000")
        self.assertEqual(args[args.index("--max-time") + 1], "6")
        self.assertTrue(run.call_args.kwargs["check"])

    def test_curl_body_over_the_limit_is_still_refused(self):
        # curl cannot enforce --max-filesize when the server omits Content-Length.
        completed = subprocess.CompletedProcess([], 0, stdout=b"x" * 1001)
        with mock.patch.object(ft, "urlopen", side_effect=URLError("offline")), \
             mock.patch.object(ft.subprocess, "run", return_value=completed):
            with self.assertRaises(ValueError):
                ft.download("https://example.test/feed", limit=1000)

    def test_missing_curl_preserves_original_download_failure(self):
        with mock.patch.dict("os.environ") as env:
            env.pop("AWS_LAMBDA_FUNCTION_NAME", None)
            with mock.patch.object(ft, "urlopen", side_effect=URLError("offline")), \
                 mock.patch.object(ft.subprocess, "run", side_effect=FileNotFoundError("curl")):
                with self.assertRaisesRegex(URLError, "offline"):
                    ft.download("https://example.test/feed")

    def test_lambda_go_timeout_degrades_without_running_curl(self):
        with mock.patch.dict("os.environ", {"AWS_LAMBDA_FUNCTION_NAME": "citybranch-api"}), \
             mock.patch.dict(ft.GO_FEED, fetched=None, body=None, bucket=None, failed=0.0), \
             mock.patch.object(ft, "urlopen", side_effect=TimeoutError("GO unavailable")) as opener, \
             mock.patch.object(ft.subprocess, "run") as run:
            self.assertEqual(ft.protect(ft.go_feed), {"status": "unavailable"})
        opener.assert_called_once()
        self.assertEqual(opener.call_args.kwargs["timeout"], 20)
        run.assert_not_called()

    def test_http_errors_do_not_retry_through_curl(self):
        with mock.patch.object(ft, "urlopen", side_effect=http_error("https://example.test")), \
             mock.patch.object(ft.subprocess, "run") as run:
            with self.assertRaises(ft.HTTPError):
                ft.download("https://example.test/feed")
        run.assert_not_called()

    def test_source_reuses_a_download_within_its_ttl_and_retries_after_failure(self):
        calls = []

        def download(url, limit=None, timeout=12):
            calls.append(url)
            if len(calls) == 1:
                raise URLError("late")
            return b"body"

        with mock.patch.object(ft, "download", download), mock.patch.object(ft.time, "time", return_value=7200):
            with self.assertRaises(URLError):
                ft.source("https://example.test/a")
            first = ft.source("https://example.test/a")
            self.assertEqual(ft.source("https://example.test/a"), first)
        self.assertEqual(len(calls), 2, "A failure must not be cached, a success must be")
        with mock.patch.object(ft, "download", download), mock.patch.object(ft.time, "time", return_value=7200 + 600):
            ft.source("https://example.test/a")
        self.assertEqual(len(calls), 3, "A new TTL bucket refetches")

    def test_cached_feed_bodies_are_bounded(self):
        # 24 cached bodies at the 32 MB default cap bound this cache's memory.
        self.assertEqual(ft.cached.cache_info().maxsize, 24)
        with mock.patch.object(ft, "download", lambda url, timeout=12: url.encode()):
            for index in range(40):
                ft.cached(f"https://example.test/{index}", 0, 12)
        self.assertEqual(ft.cached.cache_info().currsize, 24)


if __name__ == "__main__":
    unittest.main()
