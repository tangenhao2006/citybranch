import datetime as dt
import unittest

from scripts.build_weather import parse_city


class WeatherImportTests(unittest.TestCase):
    def test_shifts_provider_ending_hour_and_converts_through_toronto_dst(self):
        stamps = [
            # Each original provider value ends one hour after these local starts.
            dt.datetime(2024, 1, 1, 6, tzinfo=dt.timezone.utc),  # Jan 1 00:00 EST.
            dt.datetime(2024, 3, 10, 7, tzinfo=dt.timezone.utc),  # Omitted DST day.
            dt.datetime(2024, 7, 15, 21, tzinfo=dt.timezone.utc),  # Jul 15 16:00 EDT.
            dt.datetime(2024, 7, 15, 22, tzinfo=dt.timezone.utc),
            dt.datetime(2024, 7, 16, 4, tzinfo=dt.timezone.utc),  # Jul 15 23:00 EDT.
            dt.datetime(2024, 7, 16, 5, tzinfo=dt.timezone.utc),  # Jul 16 00:00 EDT.
        ]
        result = parse_city({
            "latitude": 43.75,
            "longitude": -79.5,
            "utc_offset_seconds": 0,
            "hourly_units": {"time": "unixtime", "rain": "mm"},
            "hourly": {"time": [int(x.timestamp()) for x in stamps], "rain": [0, 10, 8.3, None, 2, 3]},
        }, 43.6326, -79.4177, "America/Toronto", "http://example.test")
        self.assertEqual(result["days"]["2024-01-01"][:2], [0, None])
        self.assertNotIn("2024-03-10", result["days"])
        self.assertEqual(result["days"]["2024-07-15"][15:19], [None, 8.3, None, None])
        self.assertEqual(result["days"]["2024-07-15"][23], 2)
        self.assertEqual(result["days"]["2024-07-16"][0], 3)


if __name__ == "__main__":
    unittest.main()
