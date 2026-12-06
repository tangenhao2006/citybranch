"""Shared helpers for tests that replay upstream API responses.

The files in tests/fixtures/live follow each provider's published response
shape, trimmed to a few records around the venues. Tests swap
future_toronto.source / future_cities.source for a fake that serves them, so
no test touches the network.
"""
from datetime import datetime, timezone
from pathlib import Path
from urllib.error import HTTPError, URLError

import future_cities
import future_toronto

FIXTURES = Path(__file__).resolve().parent / "fixtures" / "live"
NOW = datetime(2026, 12, 8, 20, tzinfo=timezone.utc)
FETCHED = "2026-12-08T19:58:00+00:00"


def fixture(name):
    return (FIXTURES / name).read_bytes()


def http_error(url, code=503):
    return HTTPError(url, code, "Service Unavailable", {}, None)


def timeout(url):
    return URLError(TimeoutError("timed out"))


class FakeSource:
    """Serve fixtures by URL substring. A value may be bytes, a fixture file
    name, or a callable that takes the URL and returns an exception to raise."""

    def __init__(self, routes):
        self.routes = routes
        self.calls = []

    def __call__(self, url, ttl=600, *, timeout=12):
        self.calls.append(url)
        for needle, value in self.routes.items():
            if needle in url:
                if callable(value):
                    raise value(url)
                return FETCHED, value if isinstance(value, bytes) else fixture(value)
        raise URLError("no route for " + url)

    def hits(self, needle):
        return sum(needle in url for url in self.calls)


def install(test, routes, now=NOW):
    """Patch both modules' source() and now() for the duration of a test."""
    from unittest import mock
    fake = FakeSource(routes)
    saved = dict(future_toronto.GO_FEED)
    future_toronto.GO_FEED.update(fetched=None, body=None, bucket=None, failed=0.0)
    test.addCleanup(future_toronto.GO_FEED.update, saved)
    for target in (future_toronto, future_cities):
        for name, value in (("source", fake), ("now", lambda: now)):
            patcher = mock.patch.object(target, name, value)
            patcher.start()
            test.addCleanup(patcher.stop)
    return fake
