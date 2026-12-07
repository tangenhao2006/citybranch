from scripts import bench_api


def test_summary_groups_routes_and_counts_expected_and_unexpected_outcomes():
    requests = [
        {"route": "/api/status", "expected_status": 200, "status": 200, "latency_ms": 70},
        {"route": "/api/status", "expected_status": 200, "status": 429, "latency_ms": 20},
        {"route": "/api/future/window", "expected_status": 400, "status": 400, "latency_ms": 10},
        {"route": "/api/status", "expected_status": 200, "status": None, "latency_ms": 100,
         "error": "TimeoutError"},
    ]

    summary = bench_api.summarize(requests)

    assert summary["overall"] == {
        "count": 4,
        "status_counts": {"200": 1, "400": 1, "429": 1},
        "429_count": 1,
        "error_count": 2,
        "transport_errors": {"TimeoutError": 1},
        "latency_ms": {"p50": 20, "p95": 100, "p99": 100, "max": 100},
    }
    assert summary["by_route"]["/api/future/window"]["error_count"] == 0
    assert summary["by_route"]["/api/status"]["latency_ms"]["p50"] == 70
