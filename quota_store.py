"""Read and reserve provider quota in a file or DynamoDB."""
import json
import os
import random
import time
from datetime import datetime, time as clock_time, timedelta, timezone
from functools import lru_cache


class FileCounterStore:
    # Callers serialize file access with their existing provider lock.
    def __init__(self, path):
        self.path = path

    def _read(self, day):
        try:
            counts = json.loads(self.path.read_text())
        except (OSError, ValueError):
            counts = {}
        if counts.get("day") != day.isoformat():
            counts.update(day=day.isoformat(), today=0)
        if counts.get("month") != day.strftime("%Y-%m"):
            counts.update(month=day.strftime("%Y-%m"), this_month=0)
        return counts

    def read(self, day):
        counts = self._read(day)
        return counts["today"], counts["this_month"]

    def take(self, day, daily, monthly):
        counts = self._read(day)
        if counts["today"] >= daily:
            return "daily"
        if counts["this_month"] >= monthly:
            return "monthly"
        counts["today"] += 1
        counts["this_month"] += 1
        try:
            self.path.write_text(json.dumps(counts))
        except OSError:
            pass
        return None


class DynamoCounterStore:
    def __init__(self, table, provider, client):
        self.table = table
        self.provider = provider
        self.client = client

    def _key(self, period):
        return {"period": {"S": f"{self.provider}#{period}"}}

    def _count(self, period):
        result = self.client.get_item(TableName=self.table, Key=self._key(period), ConsistentRead=True)
        return int(result.get("Item", {}).get("count", {"N": "0"})["N"])

    def read(self, day):
        return self._count(day.isoformat()), self._count(day.strftime("%Y-%m"))

    def _update(self, period, limit, end):
        # Keep expired periods for two extra days to cover the provider's billing time zone.
        expires = datetime.combine(end + timedelta(days=2), clock_time.min, timezone.utc)
        return {"Update": {
            "TableName": self.table,
            "Key": self._key(period),
            "UpdateExpression": "SET expires_at = :ttl ADD #count :one",
            "ConditionExpression": "attribute_not_exists(#count) OR #count < :limit",
            "ExpressionAttributeNames": {"#count": "count"},
            "ExpressionAttributeValues": {
                ":one": {"N": "1"}, ":limit": {"N": str(limit)}, ":ttl": {"N": str(int(expires.timestamp()))},
            },
        }}

    def take(self, day, daily, monthly):
        if daily <= 0:
            return "daily"
        if monthly <= 0:
            # Preserve daily limit precedence even when monthly quota is disabled.
            return "daily" if self._count(day.isoformat()) >= daily else "monthly"

        next_month = (day.replace(day=28) + timedelta(days=4)).replace(day=1)
        updates = [
            self._update(day.isoformat(), daily, day + timedelta(days=1)),
            self._update(day.strftime("%Y-%m"), monthly, next_month),
        ]
        for attempt in range(5):
            try:
                self.client.transact_write_items(TransactItems=updates)
                return None
            except self.client.exceptions.TransactionCanceledException as error:
                reasons = [reason["Code"] for reason in error.response.get("CancellationReasons", [])]
                if "ConditionalCheckFailed" in reasons:
                    return ("daily", "monthly")[reasons.index("ConditionalCheckFailed")]
                if "TransactionConflict" not in reasons or attempt == 4:
                    raise
                time.sleep(random.uniform(0, 0.02 * 2**attempt))


@lru_cache(maxsize=1)
def _dynamo_client():
    import boto3
    from botocore.config import Config

    return boto3.client("dynamodb", config=Config(connect_timeout=2, read_timeout=2,
                                                  retries={"total_max_attempts": 3, "mode": "standard"}))


def counter_store(provider, path):
    table = os.environ.get("QUOTA_TABLE")
    return DynamoCounterStore(table, provider, _dynamo_client()) if table else FileCounterStore(path)
