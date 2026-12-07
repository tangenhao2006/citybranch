"""Quota storage contracts shared by both providers."""
import json
import threading
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timezone
from types import SimpleNamespace
from unittest.mock import Mock

import pytest


class TransactionCanceled(Exception):
    def __init__(self, reasons):
        self.response = {"Error": {"Code": "TransactionCanceledException"},
                         "CancellationReasons": [{"Code": reason} for reason in reasons]}


class FakeDynamo:
    exceptions = SimpleNamespace(TransactionCanceledException=TransactionCanceled)

    def __init__(self):
        self.lock = threading.Lock()
        self.rows = {}
        self.conflicts = 0
        self.read_keys = []

    def get_item(self, *, TableName, Key, ConsistentRead):
        assert TableName == "quotas" and ConsistentRead
        with self.lock:
            key = Key["period"]["S"]
            self.read_keys.append(key)
            return {"Item": self.rows[key].copy()} if key in self.rows else {}

    def transact_write_items(self, *, TransactItems):
        with self.lock:
            if self.conflicts:
                self.conflicts -= 1
                raise TransactionCanceled(["TransactionConflict", "None"])
            reasons, pending = [], {}
            for action in TransactItems:
                update = action["Update"]
                assert update["TableName"] == "quotas"
                assert update["UpdateExpression"] == "SET expires_at = :ttl ADD #count :one"
                assert update["ConditionExpression"] == "attribute_not_exists(#count) OR #count < :limit"
                assert update["ExpressionAttributeNames"] == {"#count": "count"}
                key = update["Key"]["period"]["S"]
                values = update["ExpressionAttributeValues"]
                count = int(self.rows.get(key, {}).get("count", {"N": "0"})["N"])
                reasons.append("ConditionalCheckFailed" if count >= int(values[":limit"]["N"]) else "None")
                pending[key] = {"count": {"N": str(count + int(values[":one"]["N"]))}, "expires_at": values[":ttl"]}
            if reasons != ["None", "None"]:
                raise TransactionCanceled(reasons)
            self.rows.update(pending)


def test_dynamo_reservation_is_atomic_under_concurrency_and_expires():
    from quota_store import DynamoCounterStore

    client = FakeDynamo()
    stores = [DynamoCounterStore("quotas", "google", client), DynamoCounterStore("quotas", "google", client)]
    day = date(2026, 12, 30)

    def reserve(index):
        return stores[index % 2].take(day, 5, 6)

    client.conflicts = 1
    with ThreadPoolExecutor(max_workers=16) as pool:
        results = list(pool.map(reserve, range(40)))
    assert results.count(None) == 5
    assert results.count("daily") == 35
    assert stores[0].read(day) == (5, 5)
    assert DynamoCounterStore("quotas", "amap", client).read(day) == (0, 0)
    assert stores[1].take(day, 100, 5) == "monthly"
    assert stores[1].take(day, 0, 6) == "daily"
    assert stores[0].read(day) == (5, 5)
    assert stores[1].take(date(2026, 12, 31), 5, 5) == "monthly"
    assert stores[1].read(date(2026, 12, 31)) == (0, 5)
    assert set(client.rows) == {"google#2026-12-30", "google#2026-12"}
    for key, day_of_expiry in (("google#2026-12-30", 2), ("google#2026-12", 3)):
        expires = datetime.fromtimestamp(int(client.rows[key]["expires_at"]["N"]), timezone.utc)
        assert expires == datetime(2027, 1, day_of_expiry, tzinfo=timezone.utc)
    assert stores[0].read(date(2027, 1, 1)) == (0, 0)


@pytest.mark.parametrize("module,provider", [("traffic_routes", "GOOGLE_ROUTES"), ("amap_routes", "AMAP")])
def test_file_counter_preserves_legacy_format_and_rollovers(tmp_path, monkeypatch, module, provider):
    from importlib import import_module

    routes = import_module(module)
    path = tmp_path / "quota.json"
    monkeypatch.setattr(routes, "COUNTS", path)
    monkeypatch.delenv("QUOTA_TABLE", raising=False)
    monkeypatch.setenv(provider + "_DAILY", "3")
    monkeypatch.setenv(provider + "_MONTHLY", "10")
    monkeypatch.setenv(provider + "_KEY", "test-key")
    path.write_text('{"day":"2026-12-30","today":3,"month":"2026-12","this_month":8}')
    now = datetime(2026, 12, 31, 12, tzinfo=timezone.utc)
    assert routes.usage(now) == {"today": 0, "month": 8, "daily": 3, "monthly": 10, "on": True}
    # Existing on-disk contents survive read-only usage requests.
    assert json.loads(path.read_text())["today"] == 3
    assert routes.usage(datetime(2027, 1, 1, 12, tzinfo=timezone.utc))["month"] == 0


def test_configured_table_supplies_usage_for_both_providers(monkeypatch):
    import amap_routes
    import quota_store
    import traffic_routes

    client = FakeDynamo()
    monkeypatch.setenv("QUOTA_TABLE", "quotas")
    monkeypatch.setattr(quota_store, "_dynamo_client", lambda: client)
    now = datetime(2026, 12, 31, 12, tzinfo=timezone.utc)
    for provider, count in (("google", 1), ("amap", 2)):
        store = quota_store.DynamoCounterStore("quotas", provider, client)
        for _ in range(count):
            assert store.take(now.date(), 5, 10) is None
    for routes, count in ((traffic_routes, 1), (amap_routes, 2)):
        used = routes.usage(now)
        assert (used["today"], used["month"]) == (count, count)


@pytest.mark.parametrize("monthly", [0, -1])
@pytest.mark.parametrize("daily_used,expected", [(0, "monthly"), (1, "daily")])
def test_disabled_month_checks_only_daily_precedence(monthly, daily_used, expected):
    from quota_store import DynamoCounterStore

    client = FakeDynamo()
    store = DynamoCounterStore("quotas", "google", client)
    day = date(2026, 12, 30)
    if daily_used:
        assert store.take(day, 1, 5) is None

    assert store.take(day, 1, monthly) == expected
    assert client.read_keys == ["google#2026-12-30"]
    assert store.read(day) == (daily_used, daily_used)


def test_daily_limit_wins_when_both_conditions_fail():
    from quota_store import DynamoCounterStore

    store = DynamoCounterStore("quotas", "google", FakeDynamo())
    day = date(2026, 12, 30)
    assert store.take(day, 1, 1) is None
    assert store.take(day, 1, 1) == "daily"
    assert store.read(day) == (1, 1)


def test_five_transaction_conflicts_fail_closed(monkeypatch):
    import quota_store

    client = FakeDynamo()
    client.conflicts = 5
    store = quota_store.DynamoCounterStore("quotas", "google", client)
    day = date(2026, 12, 30)
    sleep = Mock()
    monkeypatch.setattr(quota_store.time, "sleep", sleep)

    with pytest.raises(TransactionCanceled):
        store.take(day, 1, 1)

    assert client.conflicts == 0
    assert sleep.call_count == 4
    assert store.read(day) == (0, 0)


def test_nonretryable_cancellation_raises_immediately(monkeypatch):
    import quota_store

    client = FakeDynamo()
    error = TransactionCanceled(["ValidationError", "None"])
    transaction = Mock(side_effect=error)
    monkeypatch.setattr(client, "transact_write_items", transaction)
    sleep = Mock()
    monkeypatch.setattr(quota_store.time, "sleep", sleep)
    store = quota_store.DynamoCounterStore("quotas", "google", client)
    day = date(2026, 12, 30)

    with pytest.raises(TransactionCanceled) as caught:
        store.take(day, 1, 1)

    assert caught.value is error
    transaction.assert_called_once()
    sleep.assert_not_called()
    assert store.read(day) == (0, 0)
