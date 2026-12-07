#!/usr/bin/env python3
"""Run a paced, low-rate benchmark against the CityBranch HTTP API."""

import argparse
from collections import Counter, defaultdict
from concurrent.futures import FIRST_COMPLETED, ThreadPoolExecutor, wait
from datetime import date, datetime, timedelta, timezone
from http.client import HTTPException
import json
import math
from pathlib import Path
import random
import re
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener


def utc_now():
    return datetime.now(timezone.utc)


def request_mix(day):
    def window(route, start, **params):
        return route + "?" + urlencode({"date": day, "start": start, **params})

    return [
        (40, "/api/status", 200),
        (18, "/api/toronto/events", 200),
        (8, window("/api/future/window", 1140, city="london"), 200),
        (7, window("/api/future/window", 1290, city="tokyo"), 200),
        (7, window("/api/future/window", 1200, city="beijing"), 200),
        (2, window("/api/toronto/window", 1170), 200),
        (8, "/api/alerts/lametro", 200),
        (8, "/api/drive/usage", 200),
        (1, "/api/future/window?date=invalid", 400),
        (1, "/api/benchmark-unknown", 404),
    ]


def request_sequence(mix, seed):
    rng = random.Random(seed)
    block = [(path, status) for count, path, status in mix for _ in range(count)]
    while True:
        shuffled = block.copy()
        rng.shuffle(shuffled)
        yield from shuffled


def summarize_group(records):
    latencies = sorted(record["latency_ms"] for record in records)
    count = len(latencies)
    # Nearest rank: the smallest sample at or above the requested rank.
    latency_ms = {
        f"p{percent}": latencies[math.ceil(count * percent / 100) - 1] if count else None
        for percent in (50, 95, 99)
    }
    latency_ms["max"] = latencies[-1] if count else None
    statuses = Counter(str(record["status"]) for record in records if record["status"] is not None)
    return {
        "count": count,
        "latency_ms": latency_ms,
        "status_counts": dict(sorted(statuses.items())),
        "429_count": statuses["429"],
        "error_count": sum(record["status"] != record["expected_status"] for record in records),
        "transport_errors": dict(Counter(record["error"] for record in records if "error" in record)),
    }


def summarize(records):
    by_route = defaultdict(list)
    for record in records:
        by_route[record["route"]].append(record)
    return {
        "overall": summarize_group(records),
        "by_route": {route: summarize_group(group) for route, group in sorted(by_route.items())},
    }


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def fetch(base_url, path, expected_status):
    record = {"path": path, "route": path.partition("?")[0], "expected_status": expected_status,
              "status": None}
    opener = build_opener(NoRedirect)
    request = Request(base_url + path, headers={"Accept": "application/json"})
    started = time.perf_counter()
    try:
        try:
            response = opener.open(request, timeout=35)
        except HTTPError as error:
            response = error
        with response:
            body = response.read()
            record["status"] = response.code
    except (OSError, HTTPException) as error:
        cause = error.reason if isinstance(error, URLError) else error
        record["error"] = type(cause).__name__
    record["latency_ms"] = round((time.perf_counter() - started) * 1000, 3)

    if path == "/api/status" and record["status"] == 200:
        try:
            payload = json.loads(body)
            commit = payload.get("commit") if isinstance(payload, dict) else None
            if isinstance(commit, str) and re.fullmatch(r"[0-9a-f]{12,40}", commit):
                record["deployed_commit"] = commit
        except (ValueError, UnicodeError):
            pass
    return record


def run(args):
    mix = request_mix(args.date)
    sequence = request_sequence(mix, args.seed)
    started = utc_now()
    start_tick = time.monotonic()
    deadline = start_tick + args.duration if args.duration is not None else math.inf
    next_send = start_tick
    pending = set()
    futures = []
    with ThreadPoolExecutor(max_workers=args.concurrency) as pool:
        while args.count is None or len(futures) < args.count:
            now = time.monotonic()
            if max(now, next_send) >= deadline:
                break
            if len(pending) == args.concurrency:
                _, pending = wait(pending, timeout=deadline - now if args.duration else None,
                                  return_when=FIRST_COMPLETED)
                continue
            if next_send > now:
                time.sleep(next_send - now)
                continue
            path, status = next(sequence)
            future = pool.submit(fetch, args.base_url, path, status)
            next_send = now + 1 / args.rate
            pending.add(future)
            futures.append(future)
    finished = utc_now()
    records = [future.result() for future in futures]
    return {
        "base_url": args.base_url,
        "started_at_utc": started.isoformat(),
        "finished_at_utc": finished.isoformat(),
        "requested_count": args.count,
        "requested_duration_seconds": args.duration,
        "target_rate_rps": args.rate,
        "concurrency": args.concurrency,
        "seed": args.seed,
        "window_date": args.date.isoformat(),
        "deployed_commits": sorted({record["deployed_commit"] for record in records
                                    if "deployed_commit" in record}),
        "mix": [{"count_per_100": count, "path": path, "expected_status": status}
                for count, path, status in mix],
        **summarize(records),
        "requests": records,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base-url", required=True, help="API origin, e.g. https://example.com")
    parser.add_argument("--rate", type=float, default=4, help="request starts per second (max 4)")
    size = parser.add_mutually_exclusive_group()
    size.add_argument("--count", type=int, help="number of requests (default 1200)")
    size.add_argument("--duration", type=float, help="stop starting requests after this many seconds")
    parser.add_argument("--concurrency", type=int, default=4, help="in-flight limit (max 4)")
    parser.add_argument("--seed", type=int, default=20261207)
    parser.add_argument("--date", type=date.fromisoformat, default=utc_now().date() + timedelta(days=1),
                        help="event window date in YYYY-MM-DD (default tomorrow in UTC)")
    parser.add_argument("--output", type=Path, default=Path("bench-api.json"))
    args = parser.parse_args()

    origin = urlsplit(args.base_url)
    if (origin.scheme not in {"http", "https"} or not origin.hostname or origin.username is not None
            or origin.password is not None or origin.path not in {"", "/"} or origin.query
            or origin.fragment):
        parser.error("--base-url must be an HTTP(S) origin without credentials")
    args.base_url = args.base_url.rstrip("/")
    if not 0 < args.rate <= 4 or not 1 <= args.concurrency <= 4:
        parser.error("--rate must be above 0 and at most 4, and --concurrency must be 1–4")
    if args.count is not None and args.count < 1:
        parser.error("--count must be positive")
    if args.duration is not None and not 0 < args.duration < math.inf:
        parser.error("--duration must be finite and positive")
    if args.count is None and args.duration is None:
        args.count = 1200

    args.output.parent.mkdir(parents=True, exist_ok=True)
    result = run(args)
    args.output.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({key: value for key, value in result.items() if key != "requests"}, indent=2))


if __name__ == "__main__":
    main()
