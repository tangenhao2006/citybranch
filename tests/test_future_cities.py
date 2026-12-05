import io
import unittest
from datetime import date, datetime, timezone
from zipfile import ZipFile

from future_cities import forecast_window, met_forecast_window, compact_paris_feed
from future_toronto import parse_gtfs


class FutureCityDataTests(unittest.TestCase):
    def test_met_precipitation_describes_the_following_hour(self):
        begin = datetime(2026, 12, 8, 22, tzinfo=timezone.utc)
        times = [{"time": begin.isoformat(), "data": {
            "next_1_hours": {"summary": {"symbol_code": "snow"}, "details": {"precipitation_amount": 2}}
        }}]
        result = met_forecast_window(times, begin, timezone.utc)
        self.assertEqual(result["status"], "partial")
        self.assertEqual(result["hours"][0]["at"], "2026-12-08T22:00+00:00")
        self.assertEqual(result["kind"], "snow")

    def test_compact_paris_feed_preserves_station_departures(self):
        archive = io.BytesIO()
        with ZipFile(archive, "w") as feed:
            feed.writestr("calendar_dates.txt", "service_id,date,exception_type\ns,20261208,1\n")
            feed.writestr("routes.txt", "route_id,route_type\nr,1\n")
            feed.writestr("trips.txt", "route_id,service_id,trip_id,direction_id,trip_headsign\nr,s,t,1,Paris\nr,s,u,0,Other\n")
            feed.writestr("stops.txt", "stop_id,stop_name,parent_station\nIDFM:72285,Porte de Paris,\nplat,Platform,IDFM:72285\nother,Next station,\n")
            feed.writestr("stop_times.txt", "trip_id,departure_time,stop_sequence,stop_id,pickup_type\nt,22:10:00,1,plat,0\nt,22:14:00,2,other,0\nu,22:14:00,1,other,0\n")
        output = io.BytesIO()
        compact_paris_feed(archive, output)
        args = (date(2026, 12, 8), 1320, 1440, (), ("1",), ("IDFM:72285",))
        self.assertEqual(parse_gtfs(output, *args), parse_gtfs(archive, *args))
        with ZipFile(output) as feed:
            self.assertNotIn(b"\nu,", feed.read("stop_times.txt"))

    def test_uncovered_forecast_and_partial_forecast_are_distinct(self):
        begin = datetime(2026, 12, 8, 22, 30, tzinfo=timezone.utc)
        populated = {
            "time": ["2026-12-08T23:00", "2026-12-09T00:00", "2026-12-09T01:00"],
            "rain": [0, 0, 7], "snowfall": [0, 0.2, 0], "weather_code": [0, 71, 65],
        }
        result = forecast_window(populated, begin, timezone.utc)
        self.assertEqual(result["status"], "partial")
        self.assertEqual([hour["kind"] for hour in result["hours"]], ["dry", "flurries", "rain"])
        self.assertEqual(forecast_window(populated, begin.replace(day=9), timezone.utc)["status"], "outside")

    def test_non_toronto_station_uses_its_own_stop_and_service_calendar(self):
        archive = io.BytesIO()
        with ZipFile(archive, "w") as feed:
            feed.writestr("calendar_dates.txt", "service_id,date,exception_type\ns,20261208,1\ns,20261209,1\n")
            feed.writestr("routes.txt", "route_id,route_type\nr,1\n")
            feed.writestr("trips.txt", "route_id,service_id,trip_id,direction_id,trip_headsign\nr,s,t,1,Queens\n")
            feed.writestr("stops.txt", "stop_id,stop_name,parent_station\nhub,Venue station,\nplat,Platform,hub\nother,Next station,\n")
            feed.writestr("stop_times.txt", "trip_id,departure_time,stop_sequence,stop_id,pickup_type\nt,22:10:00,1,plat,0\nt,22:14:00,2,other,0\n")
        result = parse_gtfs(archive.getvalue(), date(2026,12,8), 1320, 1440,
                            station_names=("Venue station",), route_types=("1",))
        self.assertEqual(result["status"], "ok")
        self.assertEqual([(x["minute"], x["direction"]) for x in result["departures"]], [(1330, "west")])
