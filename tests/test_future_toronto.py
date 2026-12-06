import io
import tempfile
import unittest
import zipfile
from datetime import date, datetime

from future_toronto import TORONTO, active_intervals, parse_gtfs


def gtfs():
    files = {
        "feed_info": "feed_start_date,feed_end_date,feed_version\n20261204,20261208,example\n",
        "routes": "route_id,route_type\nL,2\nB,3\n",
        "calendar": "service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\nbase,1,1,1,1,1,1,1,20261204,20261208\n",
        "calendar_dates": "service_id,date,exception_type\nbase,20261206,2\nspecial,20261205,1\n",
        "stops": "stop_id,stop_name,stop_lon,parent_station\nE,Exhibition GO,-79.42,\nEP,Platform,-79.42,E\nU,Union Station,-79.37,\nW,Mimico,-79.49,\n",
        "trips": "trip_id,route_id,service_id,trip_headsign\nregular,L,base,Mimico\nlate,L,special,Union\nno_pickup,L,special,Union\nnot_rail,B,special,Union\n",
        "stop_times": (
            "trip_id,stop_sequence,stop_id,departure_time,pickup_type\n"
            "regular,1,E,23:55:00,0\nregular,2,W,24:15:00,0\n"
            "late,2,U,24:19:00,0\nlate,1,EP,24:10:00,0\n"
            "no_pickup,1,EP,24:15:00,1\nno_pickup,2,U,24:24:00,0\n"
            "not_rail,1,EP,24:20:00,0\nnot_rail,2,U,24:29:00,0\n"
        ),
    }
    body = io.BytesIO()
    with zipfile.ZipFile(body, "w") as archive:
        for name, content in files.items():
            archive.writestr(name + ".txt", content)
    return body.getvalue()


class FutureTorontoTests(unittest.TestCase):
    def test_gtfs_can_read_a_disk_backed_archive(self):
        with tempfile.TemporaryFile() as feed:
            feed.write(gtfs())
            schedule = parse_gtfs(feed, date(2026, 12, 5), 23*60, 25*60)
        self.assertEqual([item["minute"] for item in schedule["departures"]], [1435, 1450])

    def test_gtfs_midnight_exceptions_directions_and_boarding(self):
        service = parse_gtfs(gtfs(), date(2026, 12, 5), 23*60, 25*60)
        self.assertEqual(service["status"], "ok")
        self.assertEqual(
            [(item["minute"], item["direction"], item["serviceDate"]) for item in service["departures"]],
            [(1435, "west", "2026-12-05"), (1450, "east", "2026-12-05")],
        )
        cancelled = parse_gtfs(gtfs(), date(2026, 12, 6), 23*60, 25*60)
        self.assertEqual(cancelled["departures"], [])
        carried_over = parse_gtfs(gtfs(), date(2026, 12, 6), 0, 60)
        self.assertEqual([item["minute"] for item in carried_over["departures"]], [10])

    def test_coverage_distinguishes_unpublished_service_from_an_empty_published_window(self):
        self.assertEqual(parse_gtfs(gtfs(), date(2027, 2, 1), 0, 120)["status"], "outside")
        self.assertEqual(parse_gtfs(gtfs(), date(2026, 12, 8), 1380, 1500)["status"], "partial")
        self.assertEqual(parse_gtfs(gtfs(), date(2026, 12, 6), 1380, 1500)["status"], "ok")

    def test_a_day_with_no_trains_at_the_station_is_marked_suspended(self):
        # 2026-12-06 removes the only regular service, like GO's Lakeshore West weekend closures.
        closed = parse_gtfs(gtfs(), date(2026, 12, 6), 17*60, 21*60)
        self.assertEqual((closed["status"], closed["departures"], closed["dayTrains"]), ("ok", [], 0))
        self.assertTrue(closed.get("suspended"))
        served = parse_gtfs(gtfs(), date(2026, 12, 5), 17*60, 21*60)
        self.assertEqual((served["departures"], served["dayTrains"]), ([], 2))
        self.assertNotIn("suspended", served)
        # A train carried over from the previous service day still runs, so this is not a closure.
        self.assertNotIn("suspended", parse_gtfs(gtfs(), date(2026, 12, 6), 0, 60))

    def test_closure_uses_local_weekday_and_overnight_hours(self):
        start = datetime(2026, 12, 4, 0, tzinfo=TORONTO)
        end = datetime(2026, 12, 10, 0, tzinfo=TORONTO)
        closure = {"startTime": int(start.timestamp()*1000), "endTime": int(end.timestamp()*1000),
                   "scheduleFriday": "23:00-01:00"}
        late = datetime(2026, 12, 5, 0, 30, tzinfo=TORONTO)
        self.assertEqual(active_intervals(closure, late, late.replace(hour=2)), [
            ["2026-12-05T00:30-05:00", "2026-12-05T01:00-05:00"]
        ])
        self.assertEqual(active_intervals(closure, late.replace(hour=2), late.replace(hour=4)), [])
