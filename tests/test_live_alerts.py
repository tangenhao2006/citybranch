"""live_alerts.py: LA Metro and Île-de-France Mobilités alerts, cut to the stadium lines, cached."""
import io
import json
import os
import unittest
from datetime import datetime
from unittest import mock
from zoneinfo import ZoneInfo

import live_alerts as L


class Answer(io.BytesIO):
    def __enter__(self):
        return self

    def __exit__(self, *args):
        return False


LAMETRO = [
    {"activePeriod": {"start": 1, "end": None}, "headerText": "E LINE", "descriptionText": "Every 20 minutes.",
     "effect": "MODIFIED_SERVICE", "cause": "MAINTENANCE", "informedEntities": [{"routeId": "804"}, {"routeId": "801"}]},
    {"activePeriod": {"start": 1, "end": None}, "headerText": "LINE 76 DETOUR", "descriptionText": "Detour.",
     "effect": "DETOUR", "cause": "ACCIDENT", "informedEntities": [{"routeId": "76", "stopId": "12268"}]},
]
IDFM = {
    "lines": [{"id": "line:IDFM:C01743", "name": "B", "impactedObjects": [{"type": "line", "id": "x", "disruptionIds": ["b1"]}]},
              {"id": "line:IDFM:C01371", "name": "1", "impactedObjects": [{"type": "line", "id": "y", "disruptionIds": ["m1"]}]}],
    "disruptions": [
        {"id": "b1", "applicationPeriods": [{"begin": "20261212T200000", "end": "20261213T020000"}], "severity": "BLOQUANTE",
         "cause": "PERTURBATION", "title": "RER B", "message": "<p>Trafic interrompu.</p>", "tags": ["x"]},
        {"id": "m1", "applicationPeriods": [{"begin": "20261212T200000", "end": "20261213T020000"}], "severity": "BLOQUANTE",
         "cause": "PERTURBATION", "title": "Métro 1", "message": "Ailleurs."},
    ],
}


class LiveAlertTests(unittest.TestCase):
    def setUp(self):
        L._cache.clear()
        self.requests = []

    def opener(self, payload):
        def open_(request, timeout):
            self.requests.append(request)
            return Answer(json.dumps(payload).encode())
        return open_

    def test_la_metro_keeps_only_the_e_and_j_lines_and_is_cached(self):
        answer = L.get_alerts("lametro", opener=self.opener(LAMETRO), now=1000)
        self.assertEqual(answer["status"], "ok")
        self.assertEqual([alert["headerText"] for alert in answer["alerts"]], ["E LINE"])
        self.assertEqual(answer["alerts"][0]["informedEntities"], [{"routeId": "804"}])
        self.assertEqual(self.requests[0].full_url, L.LAMETRO_URL)
        L.get_alerts("lametro", opener=self.opener(LAMETRO), now=1000 + 60)
        self.assertEqual(len(self.requests), 1, "five minutes of cache")
        L.get_alerts("lametro", opener=self.opener(LAMETRO), now=1000 + 301)
        self.assertEqual(len(self.requests), 2)

    def test_idfm_needs_the_key_and_sends_it_only_to_prim(self):
        with mock.patch.dict(os.environ, {"IDFM_PRIM_KEY": ""}):
            self.assertEqual(L.get_alerts("idfm", opener=self.opener(IDFM)), {"status": "off", "reason": "no key"})
        self.assertEqual(self.requests, [])
        with mock.patch.dict(os.environ, {"IDFM_PRIM_KEY": "test-key"}):
            answer = L.get_alerts("idfm", opener=self.opener(IDFM), now=1000)
        self.assertEqual(self.requests[0].full_url, L.IDFM_URL)
        self.assertEqual(self.requests[0].get_header("Apikey"), "test-key")
        self.assertEqual([line["id"] for line in answer["lines"]], ["line:IDFM:C01743"])
        self.assertEqual([item["id"] for item in answer["disruptions"]], ["b1"], "other lines' messages are dropped")
        start = datetime(2026, 12, 12, 20, 0, tzinfo=ZoneInfo("Europe/Paris")).timestamp() * 1000
        self.assertEqual(answer["disruptions"][0]["periods"][0][0], start, "Paris time, in milliseconds")
        self.assertNotIn("test-key", json.dumps(answer))

    def test_odpt_needs_the_key_and_keeps_only_the_stadium_lines(self):
        jr = [{"odpt:railway": "odpt.Railway:JR-East.ChuoSobuLocal", "odpt:operator": "odpt.Operator:JR-East",
               "odpt:trainInformationStatus": {"ja": "運転見合わせ"}, "odpt:trainInformationText": {"ja": "全線で運転見合わせ"}, "extra": 1},
              {"odpt:railway": "odpt.Railway:JR-East.ChuoRapid", "odpt:operator": "odpt.Operator:JR-East"},
              {"odpt:railway": "odpt.Railway:JR-East.Yamanote", "odpt:operator": "odpt.Operator:JR-East"}]
        metro = [{"odpt:railway": "odpt.Railway:TokyoMetro.Ginza", "odpt:operator": "odpt.Operator:TokyoMetro"},
                 {"odpt:railway": "odpt.Railway:TokyoMetro.Marunouchi", "odpt:operator": "odpt.Operator:TokyoMetro"}]
        with mock.patch.dict(os.environ, {"ODPT_KEY": ""}):
            self.assertEqual(L.get_alerts("odpt", opener=self.opener(jr)), {"status": "off", "reason": "no key"})
        self.assertEqual(self.requests, [])

        def opener(request, timeout):
            self.requests.append(request)
            return Answer(json.dumps(jr if "JR-East" in request.full_url else metro).encode())
        with mock.patch.dict(os.environ, {"ODPT_KEY": "test-key"}):
            answer = L.get_alerts("odpt", opener=opener, now=1000)
        self.assertEqual(len(self.requests), 2, "one call per operator")
        self.assertTrue(all(r.full_url.startswith(L.ODPT_URL + "?") and "acl%3AconsumerKey=test-key" in r.full_url for r in self.requests))
        self.assertEqual([item["odpt:railway"] for item in answer["items"]],
                         ["odpt.Railway:JR-East.ChuoSobuLocal", "odpt.Railway:TokyoMetro.Ginza"])
        self.assertNotIn("extra", answer["items"][0])
        self.assertNotIn("test-key", json.dumps(answer))

    def test_odpt_one_operator_down_still_answers_both_down_is_unavailable(self):
        def half(request, timeout):
            if "TokyoMetro" in request.full_url:
                raise OSError("down")
            return Answer(b"[]")
        with mock.patch.dict(os.environ, {"ODPT_KEY": "test-key"}):
            self.assertEqual(L.get_alerts("odpt", opener=half, now=1000), {"status": "ok", "items": []})
            L._cache.clear()

            def broken(request, timeout):
                raise OSError("down")
            self.assertEqual(L.get_alerts("odpt", opener=broken, now=2000), {"status": "unavailable"})

    def test_a_failed_source_is_unavailable_and_unknown_kinds_are_refused(self):
        def broken(request, timeout):
            raise OSError("down")
        self.assertEqual(L.get_alerts("lametro", opener=broken), {"status": "unavailable"})
        with self.assertRaises(ValueError):
            L.get_alerts("https://example.com")


if __name__ == "__main__":
    unittest.main()
