"""Tests for scripts/health_check.py: judging live data windows and syncing the alert issue."""
import unittest
from datetime import datetime, timedelta, timezone
from urllib.error import URLError

from scripts import health_check as hc

NOW = datetime(2026, 12, 6, 15, 0, tzinfo=timezone.utc)
HEALTHY = {"rail": {"status": "ok"}, "roads": {"status": "ok"}, "weather": {"status": "ok"}}


def levels(found):
    return [(level, source) for level, source, _ in found]


class JudgeTests(unittest.TestCase):
    def test_healthy_windows_pass(self):
        self.assertEqual(hc.judge("toronto", HEALTHY), [])
        # Roads are only real data in Toronto and London; elsewhere "unavailable" is normal.
        self.assertEqual(hc.judge("tokyo", {**HEALTHY, "roads": {"status": "unavailable"}}), [])
        self.assertEqual(hc.judge("hongkong", {**HEALTHY, "rail": {"status": "headway"}}), [])
        self.assertEqual(hc.judge("london", {**HEALTHY, "rail": {"status": "regular"}}), [])
        # Beijing and Shanghai have no rail feed adapter, so "unavailable" rail is by design there.
        self.assertEqual(hc.judge("beijing", {**HEALTHY, "rail": {"status": "unavailable"}}), [])

    def test_missing_sources_fail(self):
        found = hc.judge("toronto", {"rail": {"status": "unavailable"}, "roads": {"status": "unavailable"},
                                     "weather": {"status": "unavailable"}})
        self.assertEqual(levels(found), [("fail", "rail"), ("fail", "weather"), ("fail", "roads")])
        self.assertEqual(levels(hc.judge("paris", {"weather": {"status": "ok"}, "rail": {"status": "updating"}})),
                         [("fail", "rail")])

    def test_degraded_sources_warn(self):
        found = hc.judge("toronto", {**HEALTHY, "rail": {"status": "ok", "stale": True, "suspended": True},
                                     "weather": {"status": "partial"}})
        self.assertEqual(levels(found), [("warn", "rail"), ("warn", "rail"), ("warn", "weather")])

    def test_events_and_deploy(self):
        self.assertEqual(hc.judge_events({"status": "ok", "items": []}), [])
        self.assertEqual(levels(hc.judge_events({"status": "unavailable"})), [("fail", "events")])
        status = {"commit": "aaaaaaaaaaaa"}
        self.assertEqual(hc.judge_deploy(status, "aaaaaaaaaaaa1234", NOW - timedelta(hours=3), NOW), [])
        self.assertEqual(hc.judge_deploy(status, "bbbbbbbb", NOW - timedelta(minutes=10), NOW), [])
        self.assertEqual(levels(hc.judge_deploy(status, "bbbbbbbb", NOW - timedelta(hours=2), NOW)),
                         [("fail", "deploy")])
        self.assertEqual(hc.judge_deploy({"commit": None}, "bbbbbbbb", NOW - timedelta(hours=2), NOW), [])


class RunTests(unittest.TestCase):
    def fake(self, responses):
        calls = []

        def fetch(url, timeout):
            calls.append(url)
            for key, value in responses.items():
                if key in url:
                    result = value(len([c for c in calls if key in c])) if callable(value) else value
                    if isinstance(result, Exception):
                        raise result
                    return result
            return HEALTHY
        return fetch, calls

    def test_asks_each_venue_for_its_local_now(self):
        fetch, calls = self.fake({"/api/status": {"ok": True}, "/api/toronto/events": {"status": "ok"}})
        report = hc.run("https://x", fetch=fetch, sleep=lambda s: None, clock=lambda: NOW)
        self.assertEqual(hc.failures(report), [])
        self.assertIn("https://x/api/future/window?city=toronto&date=2026-12-06&start=600", calls)
        self.assertIn("https://x/api/future/window?city=tokyo&date=2026-12-07&start=0", calls)
        self.assertEqual(len([c for c in calls if "window" in c]), 9)

    def test_retries_a_failing_venue_once(self):
        bad = {"rail": {"status": "unavailable"}, "weather": {"status": "ok"}}
        fetch, calls = self.fake({"/api/status": {"ok": True}, "/api/toronto/events": {"status": "ok"},
                                  "city=newyork": lambda n: bad if n == 1 else HEALTHY})
        waits = []
        report = hc.run("https://x", fetch=fetch, sleep=waits.append, clock=lambda: NOW)
        self.assertEqual(hc.failures(report), [])
        self.assertEqual(waits, [60])

        fetch, _ = self.fake({"/api/status": {"ok": True}, "/api/toronto/events": {"status": "ok"},
                              "city=newyork": bad})
        report = hc.run("https://x", fetch=fetch, sleep=lambda s: None, clock=lambda: NOW)
        self.assertEqual(len(hc.failures(report)), 1)
        self.assertTrue(hc.failures(report)[0].startswith("newyork/rail"))

    def test_waits_for_a_sleeping_server_then_gives_up(self):
        fetch, _ = self.fake({"/api/status": lambda n: URLError("timed out") if n < 3 else {"ok": True},
                              "/api/toronto/events": {"status": "ok"}})
        waits = []
        report = hc.run("https://x", fetch=fetch, sleep=waits.append, clock=lambda: NOW)
        self.assertEqual((hc.failures(report), waits), ([], [20, 20]))

        fetch, _ = self.fake({"/api/status": URLError("refused")})
        report = hc.run("https://x", fetch=fetch, sleep=lambda s: None, clock=lambda: NOW)
        self.assertEqual(list(report["results"]), ["server"])
        self.assertIn("refused", hc.render(report))


class FakeGitHub:
    def __init__(self, issues=(), comments=()):
        self.issues, self.comments, self.calls = list(issues), list(comments), []

    def call(self, method, path, body=None):
        self.calls.append((method, path, body))
        if method == "GET" and path.startswith("/issues?"):
            return self.issues
        if method == "GET" and path.endswith("/comments?per_page=100"):
            return self.comments
        return {}


class IssueTests(unittest.TestCase):
    ok = {"base": "b", "status": {}, "results": {"toronto": []}}
    bad = {"base": "b", "status": {}, "results": {"toronto": [("fail", "rail", "x")]}}
    worse = {"base": "b", "status": {}, "results": {"toronto": [("fail", "rail", "x"), ("fail", "weather", "y")]}}

    def test_opens_once_comments_on_change_and_closes_on_recovery(self):
        github = FakeGitHub()
        self.assertEqual(hc.sync_issue(github, self.ok, hc.render(self.ok)), "healthy")
        self.assertEqual(hc.sync_issue(github, self.bad, hc.render(self.bad), "tony"), "opened")
        posted = github.calls[-1]
        self.assertEqual((posted[0], posted[1], posted[2]["labels"], posted[2]["assignees"]),
                         ("POST", "/issues", ["health-check"], ["tony"]))

        github = FakeGitHub([{"number": 7, "body": hc.render(self.bad)}])
        self.assertEqual(hc.sync_issue(github, self.bad, hc.render(self.bad)), "unchanged")
        self.assertEqual(hc.sync_issue(github, self.worse, hc.render(self.worse)), "updated")
        github = FakeGitHub([{"number": 7, "body": hc.render(self.bad)}], [{"body": hc.render(self.worse)}])
        self.assertEqual(hc.sync_issue(github, self.worse, hc.render(self.worse)), "unchanged")

        self.assertEqual(hc.sync_issue(github, self.ok, hc.render(self.ok)), "closed")
        self.assertEqual(github.calls[-1], ("PATCH", "/issues/7", {"state": "closed"}))


if __name__ == "__main__":
    unittest.main()
